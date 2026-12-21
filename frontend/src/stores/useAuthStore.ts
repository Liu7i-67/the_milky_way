import { create } from 'zustand';
import type {
  AuthSessionResponse,
  FamilySummary,
  LoginPayload,
  UserIdentityInfo,
  UserInfo,
} from '@/types';
import {
  checkApiHealth,
  fetchCurrentUser,
  loginByPassword,
  logoutSession,
} from '@/api/auth';
import {
  ApiError,
  clearStoredTokens,
  formatApiErrorMessage,
  readStoredTokens,
  saveStoredTokens,
} from '@/api/client';

export type ApiHealthStatus = 'idle' | 'checking' | 'online' | 'offline';

interface AuthErrorDetail {
  message: string;
  statusCode?: number;
  requestId?: string;
}

interface AuthState {
  user: UserInfo | null;
  identities: UserIdentityInfo[];
  families: FamilySummary[];
  isAuthenticated: boolean;
  isLoading: boolean;
  isHydrating: boolean;
  error: AuthErrorDetail | null;

  /** 后端连通性调试状态 */
  apiStatus: ApiHealthStatus;
  apiLatencyMs: number | null;
  apiTimestamp: string | null;

  clearError: () => void;
  checkHealth: () => Promise<void>;
  hydrateSession: () => Promise<void>;
  login: (payload: LoginPayload) => Promise<AuthSessionResponse | null>;
  logout: () => Promise<void>;
}

const toErrorDetail = (err: unknown): AuthErrorDetail => {
  if (err instanceof ApiError) {
    return {
      message: formatApiErrorMessage(err),
      statusCode: err.statusCode,
      requestId: err.requestId,
    };
  }
  return {
    message: formatApiErrorMessage(err),
  };
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  identities: [],
  families: [],
  isAuthenticated: false,
  isLoading: false,
  isHydrating: false,
  error: null,

  apiStatus: 'idle',
  apiLatencyMs: null,
  apiTimestamp: null,

  clearError: () => set({ error: null }),

  checkHealth: async () => {
    set({ apiStatus: 'checking' });
    try {
      const { data, latencyMs } = await checkApiHealth();
      set({
        apiStatus: data.status === 'ok' ? 'online' : 'offline',
        apiLatencyMs: latencyMs,
        apiTimestamp: data.timestamp,
      });
    } catch {
      set({
        apiStatus: 'offline',
        apiLatencyMs: null,
        apiTimestamp: null,
      });
    }
  },

  hydrateSession: async () => {
    const tokens = readStoredTokens();
    if (!tokens?.accessToken) {
      set({ isHydrating: false });
      return;
    }

    set({ isHydrating: true });
    try {
      const me = await fetchCurrentUser();
      set({
        user: me.user,
        identities: me.identities,
        families: me.families,
        isAuthenticated: true,
        isHydrating: false,
        error: null,
      });
    } catch {
      clearStoredTokens();
      set({
        user: null,
        identities: [],
        families: [],
        isAuthenticated: false,
        isHydrating: false,
      });
    }
  },

  login: async (payload) => {
    set({ isLoading: true, error: null });
    try {
      const session = await loginByPassword(payload);
      saveStoredTokens(session);
      set({
        user: session.user,
        families: session.families,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
      return session;
    } catch (err) {
      set({
        isLoading: false,
        error: toErrorDetail(err),
      });
      return null;
    }
  },

  logout: async () => {
    const tokens = readStoredTokens();
    clearStoredTokens();
    set({
      user: null,
      identities: [],
      families: [],
      isAuthenticated: false,
      error: null,
    });
    if (tokens?.refreshToken) {
      try {
        await logoutSession(tokens.refreshToken);
      } catch {
        // 退出接口失败时不阻塞前端登出态清理
      }
    }
  },
}));
