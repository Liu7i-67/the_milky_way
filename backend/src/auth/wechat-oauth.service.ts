import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.schema.js';

export interface WechatSession {
  openId: string;
  unionId: string | null;
}

interface WechatCode2SessionResponse {
  openid?: string;
  unionid?: string;
  errcode?: number;
  errmsg?: string;
}

@Injectable()
export class WechatOauthService {
  private readonly logger = new Logger(WechatOauthService.name);

  constructor(private readonly config: ConfigService<AppEnv, true>) {}

  async exchangeCode(code: string): Promise<WechatSession> {
    const appId = this.config.get('WECHAT_APP_ID', { infer: true });
    const appSecret = this.config.get('WECHAT_APP_SECRET', { infer: true });

    if (!appId || !appSecret) {
      throw new ServiceUnavailableException(
        'WeChat OAuth is not configured on this server',
      );
    }

    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', appSecret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');

    let payload: WechatCode2SessionResponse;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        this.logger.warn('WeChat jscode2session HTTP error', {
          status: response.status,
        });
        throw new ServiceUnavailableException('WeChat OAuth service error');
      }
      payload = (await response.json()) as WechatCode2SessionResponse;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.warn('WeChat jscode2session request failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ServiceUnavailableException('Failed to reach WeChat OAuth service');
    }

    if (payload.errcode || !payload.openid) {
      this.logger.warn('WeChat jscode2session rejected code', {
        errcode: payload.errcode,
        errmsg: payload.errmsg,
      });
      throw new UnauthorizedException('Invalid WeChat login code');
    }

    return {
      openId: payload.openid,
      unionId: payload.unionid ?? null,
    };
  }
}
