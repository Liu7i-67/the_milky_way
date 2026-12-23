import { create } from 'zustand';
import type {
  AuthSessionResponse,
  FamilySummary,
  LoginPayload,
  PermissionAction,
  RecentModuleAccessDTO,
  UserAccessContext,
  UserIdentityInfo,
  UserInfo,
} from '@/types';
import {
  checkApiHealth,
  fetchCurrentUser,
  loginByPassword,
  logoutSession,
} from '@/api/auth';
import { fetchMyFamilies } from '@/api/families';
import { fetchMyAccess, recordMenuAccess } from '@/api/rbac';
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
  /** 当前用户的菜单、操作权限、数据权限与角色聚合上下文 */
  access: UserAccessContext | null;
  /** 最近访问的 3 个功能模块（持久化在后端数据库，驱动底部拓展坞） */
  recentModules: RecentModuleAccessDTO[];
  isAuthenticated: boolean;
  isLoading: boolean;
  isHydrating: boolean;
  isAccessLoading: boolean;
  error: AuthErrorDetail | null;

  /** 后端连通性调试状态 */
  apiStatus: ApiHealthStatus;
  apiLatencyMs: number | null;
  apiTimestamp: string | null;

  clearError: () => void;
  setFamilies: (families: FamilySummary[]) => void;
  refreshFamilies: () => Promise<FamilySummary[]>;
  checkHealth: () => Promise<void>;
  refreshAccess: () => Promise<UserAccessContext | null>;
  recordModuleVisit: (moduleCode: string) => Promise<void>;
  hasPermission: (moduleCode: string, action?: PermissionAction) => boolean;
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

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  identities: [],
  families: [],
  access: null,
  recentModules: [],
  isAuthenticated: false,
  isLoading: false,
  isHydrating: false,
  isAccessLoading: false,
  error: null,

  apiStatus: 'idle',
  apiLatencyMs: null,
  apiTimestamp: null,

  clearError: () => set({ error: null }),

  setFamilies: (families) => set({ families }),

  refreshFamilies: async () => {
    try {
      const families = await fetchMyFamilies();
      set({ families });
      return families;
    } catch {
      return get().families;
    }
  },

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

  refreshAccess: async () => {
    const tokens = readStoredTokens();
    if (!tokens?.accessToken) return null;

    set({ isAccessLoading: true });
    try {
      const access = await fetchMyAccess();
      set({
        access,
        recentModules: access.recentModules ?? [],
        isAccessLoading: false,
      });
      return access;
    } catch {
      set({ isAccessLoading: false });
      return null;
    }
  },

  recordModuleVisit: async (moduleCode: string) => {
    try {
      const recent = await recordMenuAccess(moduleCode);
      set((state) => ({
        recentModules: recent,
        access: state.access
          ? { ...state.access, recentModules: recent }
          : state.access,
      }));
    } catch {
      // 记录失败时不阻断当前模块切换
    }
  },

  hasPermission: (moduleCode: string, action: PermissionAction = 'view') => {
    const { access, user } = get();
    // 超级管理员自动具备所有菜单与最高操作权限
    if (access?.isSuperAdmin || user?.role === 'admin') return true;
    const perm = access?.permissions?.[moduleCode];
    if (!perm) return false;
    if (action === 'view') {
      return perm.canView;
    }
    const actions = perm.actions ?? [];
    if (actions.includes(action)) {
      return true;
    }
    switch (action) {
      case 'create':
        return perm.canCreate;
      case 'update':
        return perm.canUpdate;
      case 'delete':
        return perm.canDelete;
      default:
        return false;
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
      await get().refreshAccess();
    } catch {
      clearStoredTokens();
      set({
        user: null,
        identities: [],
        families: [],
        access: null,
        recentModules: [],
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
      // 登录成功后立即拉取当前用户可见菜单、操作权限、数据权限与最近访问记录
      await get().refreshAccess();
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
      access: null,
      recentModules: [],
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
