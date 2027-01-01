import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { envSchema, type AppEnv } from './config/env.schema.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { FamiliesModule } from './families/families.module.js';
import { HealthModule } from './health/health.module.js';
import { RateLimitModule } from './rate-limit/rate-limit.module.js';
import { RbacModule } from './rbac/rbac.module.js';
import { DataDictModule } from './data-dict/data-dict.module.js';
import { DiaryModule } from './diary/diary.module.js';
import { GiftLedgerModule } from './gift-ledger/gift-ledger.module.js';
import { GalleryModule } from './gallery/gallery.module.js';
import { PasswordBookModule } from './password-book/password-book.module.js';
import { DevPlanModule } from './dev-plan/dev-plan.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
    }),
    DatabaseModule,
    // 必须在 AuthorizationModule 和 RateLimitModule 之前导入 AuthenticationModule，以确保 request.user 已注入
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          issuer: config.get('JWT_ISSUER', { infer: true }),
          audience: config.get('JWT_AUDIENCE', { infer: true }),
          ttl: config.get('JWT_ACCESS_TTL', { infer: true }) as `${number}${'s' | 'm' | 'h' | 'd'}`,
        },
        refreshToken: {
          ttl: config.get('JWT_REFRESH_TTL', { infer: true }) as `${number}${'s' | 'm' | 'h' | 'd'}`,
        },
      }),
    }),
    AuthorizationModule.forRoot(),
    RateLimitModule,
    HealthModule,
    UsersModule,
    FamiliesModule,
    RbacModule,
    AuthModule,
    DataDictModule,
    DiaryModule,
    GiftLedgerModule,
    GalleryModule,
    PasswordBookModule,
    DevPlanModule,
  ],
})
export class AppModule {}
