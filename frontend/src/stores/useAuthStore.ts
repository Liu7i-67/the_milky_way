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

const CURRENT_FAMILY_STORAGE_KEY = 'milky_way_current_family_id';

/** 读取本地缓存的当前选中家庭 ID */
const readStoredCurrentFamilyId = (): string | null => {
  try {
    return window.localStorage.getItem(CURRENT_FAMILY_STORAGE_KEY);
  } catch {
    return null;
  }
};

/** 持久化或清除当前选中家庭 ID */
const saveStoredCurrentFamilyId = (familyId: string | null): void => {
  try {
    if (familyId) {
      window.localStorage.setItem(CURRENT_FAMILY_STORAGE_KEY, familyId);
    } else {
      window.localStorage.removeItem(CURRENT_FAMILY_STORAGE_KEY);
    }
  } catch {
    // 忽略浏览器存储异常（如隐私模式受限）
  }
};

/** 依据可用家庭列表解析有效的当前家庭 ID（失效时回退到列表首个家庭） */
const resolveCurrentFamilyId = (
  families: FamilySummary[],
  candidateId?: string | null,
): string | null => {
  if (candidateId && families.some((f) => f.id === candidateId)) {
    return candidateId;
  }
  return families[0]?.id ?? null;
};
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
  /** 当前正在查看的家庭 ID（支持多家庭快速切换并本地持久化） */
  currentFamilyId: string | null;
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
  setCurrentFamilyId: (familyId: string | null) => void;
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
  currentFamilyId: null,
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

  setFamilies: (families) => {
    const currentFamilyId = resolveCurrentFamilyId(
      families,
      get().currentFamilyId ?? readStoredCurrentFamilyId(),
    );
    saveStoredCurrentFamilyId(currentFamilyId);
    set({ families, currentFamilyId });
  },

  setCurrentFamilyId: (familyId) => {
    const nextId = resolveCurrentFamilyId(get().families, familyId);
    saveStoredCurrentFamilyId(nextId);
    set({ currentFamilyId: nextId });
  },

  refreshFamilies: async () => {
    try {
      const families = await fetchMyFamilies();
      const currentFamilyId = resolveCurrentFamilyId(
        families,
        get().currentFamilyId ?? readStoredCurrentFamilyId(),
      );
      saveStoredCurrentFamilyId(currentFamilyId);
      set({ families, currentFamilyId });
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
      const currentFamilyId = resolveCurrentFamilyId(
        me.families,
        readStoredCurrentFamilyId(),
      );
      saveStoredCurrentFamilyId(currentFamilyId);
      set({
        user: me.user,
        identities: me.identities,
        families: me.families,
        currentFamilyId,
        isAuthenticated: true,
        isHydrating: false,
        error: null,
      });
      await get().refreshAccess();
    } catch {
      clearStoredTokens();
      saveStoredCurrentFamilyId(null);
      set({
        user: null,
        identities: [],
        families: [],
        currentFamilyId: null,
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
      const currentFamilyId = resolveCurrentFamilyId(
        session.families,
        readStoredCurrentFamilyId(),
      );
      saveStoredCurrentFamilyId(currentFamilyId);
      set({
        user: session.user,
        families: session.families,
        currentFamilyId,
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
    saveStoredCurrentFamilyId(null);
    set({
      user: null,
      identities: [],
      families: [],
      currentFamilyId: null,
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
