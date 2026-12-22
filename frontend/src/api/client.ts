import type { ApiErrorBody, TokenPairResponse } from '@/types';

/** 后端接口基础地址（本地开发走 proxy，留空即可；生产环境可通过 PUBLIC_API_BASE_URL 覆盖） */
export const API_BASE_URL = (import.meta.env.PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');

/** 生产环境校验传输协议，禁止向非本地地址发起明文 HTTP 请求 */
function assertSecureTransport(url: string, path: string): void {
  if (!import.meta.env.PROD || !/^http:\/\//i.test(url)) return;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return;
    }
  } catch {
    return;
  }
  throw new ApiError({
    statusCode: 0,
    error: 'INSECURE_TRANSPORT',
    message: '安全拦截：生产环境禁止通过明文 HTTP 传输数据，请使用 HTTPS',
    path,
  });
}

/** 展示用接口地址标签（用于调试面板） */
export const API_TARGET_LABEL =
  API_BASE_URL || (import.meta.env.DEV ? 'api.llylq.cn（代理）' : window.location.host);

/** 本地持久化 Token 键名 */
export const TOKEN_STORAGE_KEY = 'milky_way_auth_tokens';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  /** 过期时间戳（毫秒） */
  expiresAt: number;
}

/** 读取本地存储的令牌 */
export const readStoredTokens = (): StoredTokens | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTokens>;
    if (
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string' &&
      typeof parsed.expiresAt === 'number'
    ) {
      return parsed as StoredTokens;
    }
    return null;
  } catch {
    return null;
  }
};

/** 写入本地令牌 */
export const saveStoredTokens = (pair: TokenPairResponse): StoredTokens => {
  const tokens: StoredTokens = {
    accessToken: pair.accessToken,
    refreshToken: pair.refreshToken,
    expiresAt: Date.now() + Math.max(0, pair.expiresIn - 10) * 1000,
  };
  window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  return tokens;
};

/** 清除本地令牌 */
export const clearStoredTokens = (): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
};

/** 统一 API 错误类，保留 HTTP 状态码与 X-Request-Id 便于联调排障 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;
  readonly requestId?: string;
  readonly path?: string;

  constructor(body: ApiErrorBody, fallbackRequestId?: string) {
    super(body.message || '请求失败');
    this.name = 'ApiError';
    this.statusCode = body.statusCode;
    this.errorCode = body.error;
    this.requestId = body.requestId ?? fallbackRequestId;
    this.path = body.path;
  }
}

/** 常见后端错误信息的简体中文友好映射 */
export const formatApiErrorMessage = (err: unknown): string => {
  if (err instanceof ApiError) {
    const raw = err.message;
    if (err.statusCode === 0) return '网络异常，请检查网络连接或服务器状态';
    if (err.statusCode === 429) return '请求过于频繁，请稍后再试';
    if (raw === 'Invalid username or password') return '用户名或密码不正确';
    if (raw === 'Invalid or expired refresh token') return '登录状态已过期，请重新登录';
    if (raw === 'Account is disabled or unavailable') return '该账号已被禁用或暂不可用';
    if (err.statusCode === 409) return '用户名或关联信息已存在';
    return raw;
  }
  if (err instanceof Error) return err.message;
  return '发生未知错误，请稍后重试';
};

// 单飞刷新锁：避免并发请求触发多次 refreshToken 轮换
let refreshingPromise: Promise<StoredTokens | null> | null = null;

async function requestRefreshToken(): Promise<StoredTokens | null> {
  const current = readStoredTokens();
  if (!current?.refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });
    if (!res.ok) {
      clearStoredTokens();
      return null;
    }
    const pair = (await res.json()) as TokenPairResponse;
    return saveStoredTokens(pair);
  } catch {
    return null;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** 是否自动携带 Bearer Token，默认 true */
  auth?: boolean;
  /** 内部重试标记，防止 refresh 死循环 */
  _retried?: boolean;
}

/**
 * 统一请求封装：
 * - 自动拼接 API_BASE_URL
 * - 自动注入 Authorization: Bearer <accessToken>
 * - 遇到 401 自动尝试 refreshToken 单飞续期并重放一次请求
 * - 保留后端 X-Request-Id 与标准错误结构
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = true, headers, _retried = false, ...rest } = options;

  const finalHeaders = new Headers(headers);
  if (body !== undefined && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }

  if (auth) {
    const tokens = readStoredTokens();
    if (tokens?.accessToken) {
      finalHeaders.set('Authorization', `Bearer ${tokens.accessToken}`);
    }
  }

  const targetUrl = `${API_BASE_URL}${path}`;
  assertSecureTransport(targetUrl, path);

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      ...rest,
      headers: finalHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError({
      statusCode: 0,
      error: 'NETWORK_ERROR',
      message: '网络请求失败，无法连接到服务器',
      path,
    });
  }

  const headerRequestId = response.headers.get('X-Request-Id') ?? undefined;

  // 若已登录请求返回 401，尝试一次单飞刷新令牌并重放原请求
  if (response.status === 401 && auth && !_retried) {
    if (!refreshingPromise) {
      refreshingPromise = requestRefreshToken().finally(() => {
        refreshingPromise = null;
      });
    }
    const refreshed = await refreshingPromise;
    if (refreshed) {
      return apiRequest<T>(path, { ...options, _retried: true });
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    if (isJson) {
      const errBody = (await response.json()) as ApiErrorBody;
      throw new ApiError(errBody, headerRequestId);
    }
    const text = await response.text();
    throw new ApiError(
      {
        statusCode: response.status,
        error: `HTTP_${response.status}`,
        message: text || response.statusText || '请求失败',
        path,
      },
      headerRequestId
    );
  }

  return (isJson ? await response.json() : await response.text()) as T;
}
