import {
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { enforceHttpsMiddleware } from './common/middleware/https-enforce.middleware.js';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import type { AppEnv } from './config/env.schema.js';

export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  const corsOrigins = config.get('CORS_ORIGINS', { infer: true });
  const nodeEnv = config.get('NODE_ENV', { infer: true });

  if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
  }

  app.use(requestIdMiddleware);
  // 生产环境且位于反向代理后时，拒绝代理透传的明文 HTTP 业务请求
  if (nodeEnv === 'production' && trustProxy > 0) {
    app.use(enforceHttpsMiddleware);
  }
  app.use(
    helmet({
      // 显式开启一年期 HSTS（含子域名），强制浏览器后续直接走 HTTPS
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
    }),
  );
  app.useBodyParser('json', { limit: '2mb' });

  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : nodeEnv !== 'production',
    credentials: true,
  });

  app.setGlobalPrefix('api', {
    exclude: ['health', 'ready'],
  });

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new GlobalHttpExceptionFilter());

  if (nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('The Milky Way API')
      .setDescription(
        '银河家庭多端应用后端服务（NestJS 12 + TypeORM + PostgreSQL）',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const documentFactory = () => {
      const document = SwaggerModule.createDocument(app, swaggerConfig);
      document.paths['/docs-json'] = {
        get: {
          summary: 'OpenAPI JSON document',
          responses: {
            '200': { description: 'The OpenAPI specification document' },
          },
        },
      };
      return document;
    };

    SwaggerModule.setup('docs', app, documentFactory);
  }
}
