import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuthRefreshTokenEntity,
  AuthRevokedTokenFamilyEntity,
} from '../database/entities/auth-refresh-token.entity.js';
import { FamiliesModule } from '../families/families.module.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { TypeOrmRefreshTokenStore } from './refresh-token.store.js';
import { WechatOauthService } from './wechat-oauth.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AuthRefreshTokenEntity,
      AuthRevokedTokenFamilyEntity,
    ]),
    UsersModule,
    FamiliesModule,
    RbacModule,
  ],
  controllers: [AuthController],
  providers: [
    TypeOrmRefreshTokenStore,
    JwtAuthProvider,
    WechatOauthService,
    AuthService,
  ],
  exports: [AuthService],
})
export class AuthModule {}
