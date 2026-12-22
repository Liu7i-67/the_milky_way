import type { NextFunction, Request, Response } from 'express';

/** 不参与强制 HTTPS 校验的内部探针路径 */
const HEALTH_PATHS = new Set(['/health', '/ready']);

/**
 * 生产环境强制 HTTPS 校验中间件。
 * 在反向代理（如雷池 WAF / Nginx）后，若代理明确透传 X-Forwarded-Proto 为 http，
 * 则拒绝处理业务请求并返回 426 Upgrade Required，防止凭据经明文 HTTP 传输。
 */
export function enforceHttpsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (HEALTH_PATHS.has(req.path)) {
    next();
    return;
  }

  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto?.split(',')[0]?.trim().toLowerCase();

  if (proto === 'http') {
    res.status(426).json({
      statusCode: 426,
      error: 'Upgrade Required',
      message: '请使用 HTTPS 加密连接访问该接口',
      path: req.originalUrl,
    });
    return;
  }

  next();
}
