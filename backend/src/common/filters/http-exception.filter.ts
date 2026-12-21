import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string;
  requestId?: string;
  path: string;
  timestamp: string;
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { requestId?: string }>();
    const res = http.getResponse<Response>();

    const requestId = req.requestId ?? (res.getHeader('X-Request-Id') as string | undefined);
    const timestamp = new Date().toISOString();
    const path = req.originalUrl ?? req.url;

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const raw = exception.getResponse();

      let message = exception.message;
      let error = HttpStatus[statusCode] ?? 'HTTP_ERROR';

      if (typeof raw === 'string') {
        message = raw;
      } else if (raw && typeof raw === 'object') {
        const obj = raw as {
          message?: string | string[];
          error?: string;
          errorCode?: string;
        };
        if (obj.message !== undefined) {
          message = Array.isArray(obj.message)
            ? obj.message.join('; ')
            : obj.message;
        }
        if (obj.errorCode) {
          error = obj.errorCode;
        } else if (obj.error) {
          error = obj.error;
        }
      }

      const body: ErrorResponseBody = {
        statusCode,
        error,
        message,
        ...(requestId ? { requestId } : {}),
        path,
        timestamp,
      };
      res.status(statusCode).json(body);
      return;
    }

    this.logger.error('Unhandled exception', {
      path,
      requestId,
      err:
        exception instanceof Error
          ? { name: exception.name, message: exception.message, stack: exception.stack }
          : String(exception),
    });

    const body: ErrorResponseBody = {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
      ...(requestId ? { requestId } : {}),
      path,
      timestamp,
    };
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
