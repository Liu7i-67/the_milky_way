import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { IdentityProvider } from '../common/types/domain.types.js';
import { UserPolicy } from '../users/user.policy.js';
import { AuthService } from './auth.service.js';
import {
  identityProviderParamSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  wechatCodeSchema,
  wechatLoginAndBindSchema,
  type LoginInput,
  type RefreshTokenInput,
  type RegisterInput,
  type WechatCodeInput,
  type WechatLoginAndBindInput,
} from './auth.schemas.js';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiBearerAuth()
  @Can(UserPolicy, 'manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(@Body({ schema: registerSchema }) body: RegisterInput) {
    return this.authService.register(body);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) body: LoginInput) {
    return this.authService.login(body);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshTokenSchema }) body: RefreshTokenInput) {
    return this.authService.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Body({ schema: refreshTokenSchema }) body: RefreshTokenInput) {
    await this.authService.logout(body.refreshToken);
  }

  @ApiBearerAuth()
  @Can.Anyone()
  @Post('logout-all')
  @HttpCode(204)
  async logoutAll() {
    await this.authService.logoutAll();
  }

  @ApiBearerAuth()
  @Can.Anyone()
  @Get('me')
  getMe() {
    return this.authService.getMe();
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('wechat/login')
  @HttpCode(200)
  wechatLogin(@Body({ schema: wechatCodeSchema }) body: WechatCodeInput) {
    return this.authService.wechatLogin(body);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('wechat/login-and-bind')
  @HttpCode(200)
  wechatLoginAndBind(
    @Body({ schema: wechatLoginAndBindSchema }) body: WechatLoginAndBindInput,
  ) {
    return this.authService.wechatLoginAndBind(body);
  }

  @ApiBearerAuth()
  @Can.Anyone()
  @Post('wechat/bind')
  @HttpCode(200)
  bindWechat(@Body({ schema: wechatCodeSchema }) body: WechatCodeInput) {
    return this.authService.bindWechatToCurrentUser(body);
  }

  @ApiBearerAuth()
  @Can.Anyone()
  @Delete('identities/:provider')
  @HttpCode(204)
  async unbindIdentity(
    @Param('provider', { schema: identityProviderParamSchema })
    provider: IdentityProvider,
  ) {
    await this.authService.unbindIdentity(provider);
  }
}
