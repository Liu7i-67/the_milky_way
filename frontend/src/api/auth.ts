import type {
  AuthMeResponse,
  AuthSessionResponse,
  HealthResponse,
  LoginPayload,
  TokenPairResponse,
} from '@/types';
import { apiRequest } from './client';

/** 后端服务健康检查（用于登录弹窗连通性调试） */
export async function checkApiHealth(): Promise<{ data: HealthResponse; latencyMs: number }> {
  const start = performance.now();
  const data = await apiRequest<HealthResponse>('/health', {
    method: 'GET',
    auth: false,
  });
  return {
    data,
    latencyMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

/** 账号密码登录 */
export function loginByPassword(payload: LoginPayload): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('/api/v1/auth/login', {
    method: 'POST',
    auth: false,
    body: payload,
  });
}

/** 刷新访问令牌 */
export function refreshAuthToken(refreshToken: string): Promise<TokenPairResponse> {
  return apiRequest<TokenPairResponse>('/api/v1/auth/refresh', {
    method: 'POST',
    auth: false,
    body: { refreshToken },
  });
}

/** 获取当前登录用户信息、第三方绑定及所属家庭 */
export function fetchCurrentUser(): Promise<AuthMeResponse> {
  return apiRequest<AuthMeResponse>('/api/v1/auth/me', {
    method: 'GET',
    auth: true,
  });
}

/** 退出当前会话（吊销 refreshToken） */
export function logoutSession(refreshToken: string): Promise<void> {
  return apiRequest<void>('/api/v1/auth/logout', {
    method: 'POST',
    auth: false,
    body: { refreshToken },
  });
}
