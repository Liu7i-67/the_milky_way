import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { AppEnv } from '../config/env.schema.js';

interface RequestWithUser {
  user?: { id?: string };
  ip?: string;
}

// 必须在 AuthenticationModule 之后导入，确保执行限流时 request.user 已完成填充
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
        ],
        getTracker: (req: Record<string, unknown>) => {
          const typed = req as RequestWithUser;
          return typed.user?.id
            ? `user:${typed.user.id}`
            : `ip:${typed.ip ?? 'unknown'}`;
        },
      }),
    }),
  ],
  providers: [
    ThrottlerGuard,
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
  ],
})
export class RateLimitModule {}
