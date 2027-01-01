import { useEffect, useMemo, useState } from 'react';
import { App as AntdApp, Dropdown, Empty, Tag, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import { ArrowLeft, Check, ChevronDown, Crown, Home, LogOut, Search, X } from 'lucide-react';
import { touchFamily } from '@/api/families';
import { useAuthStore } from '@/stores/useAuthStore';
import type {
  FamilyRole,
  FamilySummary,
  RecentModuleAccessDTO,
  SystemModule,
  ThemePreference,
  TimeMode,
  UserAccessContext,
  UserInfo,
} from '@/types';
import {
  SYSTEM_MODULES,
  isModuleImplemented,
  mapMenuModuleToSystemModule,
  resolveModuleIcon,
  resolveModuleImageIcon,
} from '@/constants/systemModules';
import { RealisticDuckSVG } from '@/components/duck/RealisticDuckSVG';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';
import { RoleManagementPanel } from '@/components/rbac/RoleManagementPanel';
import { PermissionManagementPanel } from '@/components/rbac/PermissionManagementPanel';
import { UsersManagementPanel } from '@/components/users/UsersManagementPanel';
import { FamilyManagementPanel } from '@/components/families/FamilyManagementPanel';
import { DataDictPanel } from '@/components/dataDict/DataDictPanel';
import { DiaryPanel } from '@/components/diary/DiaryPanel';
import { GiftLedgerPanel } from '@/components/giftLedger/GiftLedgerPanel';
import { GalleryPanel } from '@/components/gallery/GalleryPanel';
import { PasswordBookPanel } from '@/components/passwordBook/PasswordBookPanel';
import { DevPlanPanel } from '@/components/devPlan/DevPlanPanel';

/** 家庭角色简称映射（用于顶部家庭切换菜单） */
const FAMILY_ROLE_LABELS: Record<FamilyRole, string> = {
  owner: '房主',
  admin: '管理员',
  member: '成员',
};

export interface SystemMenuPanelProps {
  timeMode: TimeMode;
  visible: boolean;
  user: UserInfo | null;
  access: UserAccessContext | null;
  recentModules: RecentModuleAccessDTO[];
  families: FamilySummary[];
  activeModuleId: string | null;
  themePreference: ThemePreference;
  onSelectTheme: (id: ThemePreference) => void;
  onModuleClick: (mod: SystemModule) => void;
  onBackToMenu: () => void;
  onLogout: () => void;
  onClose: () => void;
}

/**
 * 形态 C：登录成功后的全屏磨砂功能模块菜单弹窗
 * - 全宽平铺自适应换行布局（取消两端过多留白）
 * - 顶部内置菜单搜索框
 * - 根据后端权限上下文过滤可见菜单
 * - 内置「人员管理」「家庭管理」「角色管理」「权限管理」「数据字典」「日记」「礼记」模块工作区
 * - 激活菜单后底部展示磨砂拓展坞，呈现后端持久化记录的最近 3 个访问模块
 */
export const SystemMenuPanel = ({
  timeMode,
  visible,
  user,
  access,
  recentModules,
  families,
  activeModuleId,
  themePreference,
  onSelectTheme,
  onModuleClick,
  onBackToMenu,
  onLogout,
  onClose,
}: SystemMenuPanelProps) => {
  const [keyword, setKeyword] = useState('');
  // 菜单展开动画完成后再开启点击交互，防止双击小黄鸭时穿透误触功能模块
  const [isContentInteractive, setIsContentInteractive] = useState(false);

  useEffect(() => {
    if (!visible) {
      setIsContentInteractive(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsContentInteractive(true);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [visible]);

  const { message } = AntdApp.useApp();
  const currentFamilyId = useAuthStore((s) => s.currentFamilyId);
  const setCurrentFamilyId = useAuthStore((s) => s.setCurrentFamilyId);
  const isDay = timeMode === 'day';
  const displayName = user?.nickname || user?.username || '湖畔访客';
  const activeFamily = useMemo(
    () => families.find((f) => f.id === currentFamilyId) ?? families[0] ?? null,
    [families, currentFamilyId],
  );
  const isSuperAdmin = access?.isSuperAdmin || user?.role === 'admin';

  // 多家庭场景下构建顶部快捷切换下拉菜单项
  const familyMenuItems = useMemo<MenuProps['items']>(() => {
    if (families.length <= 1) return [];
    return families.map((family) => {
      const isCurrent = family.id === activeFamily?.id;
      return {
        key: family.id,
        label: (
          <div className="flex items-center justify-between gap-4 min-w-[180px] py-0.5">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-medium truncate">
                {family.name}
              </div>
              <div className="text-[11px] opacity-60">
                {FAMILY_ROLE_LABELS[family.myRole]} · {family.memberCount} 位成员
              </div>
            </div>
            {isCurrent && <Check className="w-4 h-4 text-sky-500 shrink-0" />}
          </div>
        ),
      };
    });
  }, [families, activeFamily?.id]);

  const handleSwitchFamily: MenuProps['onClick'] = ({ key }) => {
    if (key === activeFamily?.id) return;
    const target = families.find((f) => f.id === key);
    if (!target) return;
    setCurrentFamilyId(target.id);
    // 静默上报最近访问家庭，失败不阻断前端切换
    touchFamily(target.id).catch(() => {});
    message.success(`已切换至「${target.name}」`);
  };

  // 直接渲染后端 /api/v1/auth/access 返回的可见菜单
  const availableModules = useMemo<SystemModule[]>(() => {
    if (access) {
      return access.menus.map(mapMenuModuleToSystemModule);
    }
    // 权限上下文加载瞬间：仅超级管理员兜底显示内置模块，普通用户不越权预展示
    if (user?.role === 'admin') {
      return SYSTEM_MODULES;
    }
    return [];
  }, [access, user?.role]);

  // 搜索框实时过滤
  const filteredModules = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return availableModules;
    return availableModules.filter(
      (mod) =>
        mod.name.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q) ||
        mod.id.toLowerCase().includes(q)
    );
  }, [availableModules, keyword]);

  const activeModule = useMemo(
    () => availableModules.find((m) => m.id === activeModuleId) ?? null,
    [availableModules, activeModuleId]
  );

  // 当前是否进入内置子模块页面（仅限已实现模块）
  const isEmbeddedModuleOpen = isModuleImplemented(activeModuleId);

  // 底部拓展坞仅在菜单主页展示（进入功能模块后隐藏），最多展示最近 3 个访问过的模块
  const dockItems = useMemo(() => recentModules.slice(0, 3), [recentModules]);
  const showDock = visible && !isEmbeddedModuleOpen && dockItems.length > 0;

  return (
    <div
      className={`absolute inset-0 w-full h-full flex flex-col transition-all duration-400 ${
        visible
          ? `opacity-100 scale-100 delay-150 ${
              isContentInteractive ? 'pointer-events-auto' : 'pointer-events-none'
            }`
          : 'opacity-0 scale-95 pointer-events-none'
      }`}
    >
      {/* 顶部栏：标题与账号信息 + 菜单搜索框 + 主题切换 + 退出/收起 */}
      <header
        className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b shrink-0 ${
          isDay ? 'border-slate-900/10' : 'border-white/12'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {isEmbeddedModuleOpen ? (
            <button
              type="button"
              onClick={onBackToMenu}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-all cursor-pointer shrink-0 ${
                isDay
                  ? 'bg-white/70 hover:bg-white border-slate-200/80 text-slate-700'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white/90'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>返回菜单</span>
            </button>
          ) : (
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-inner shrink-0 ${
                isDay
                  ? 'bg-white/75 border-white'
                  : 'bg-white/10 border-white/20'
              }`}
            >
              <RealisticDuckSVG className="w-8 h-8" timeMode={timeMode} />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                {isEmbeddedModuleOpen && activeModule
                  ? activeModule.name
                  : '系统功能菜单'}
              </h2>
              {isSuperAdmin ? (
                <Tag color="gold" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                  <Crown className="w-3 h-3 inline mr-1 -mt-0.5" />
                  超级管理员
                </Tag>
              ) : (
                <Tag color="default" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                  普通用户
                </Tag>
              )}
              {access && (
                <Tag
                  color={access.dataScope === 'all' ? 'blue' : 'cyan'}
                  variant="filled"
                  className="!m-0 !rounded-full !text-[11px]"
                >
                  数据：{access.dataScope === 'all' ? '全部' : '我创建的'}
                </Tag>
              )}
              {activeFamily &&
                (families.length > 1 ? (
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      items: familyMenuItems,
                      selectedKeys: [activeFamily.id],
                      onClick: handleSwitchFamily,
                    }}
                  >
                    <button
                      type="button"
                      aria-label="切换当前家庭"
                      className="inline-flex items-center cursor-pointer bg-transparent border-0 p-0 shrink-0"
                    >
                      <Tag
                        color={isDay ? 'cyan' : 'blue'}
                        variant="filled"
                        className="!m-0 !rounded-full !text-[11px] !inline-flex !items-center !gap-1 !whitespace-nowrap !leading-none !py-1 hover:opacity-85 transition-opacity"
                      >
                        <Home className="w-3 h-3 shrink-0" />
                        <span className="max-w-[140px] truncate">{activeFamily.name}</span>
                        <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
                      </Tag>
                    </button>
                  </Dropdown>
                ) : (
                  <Tooltip title={`当前家庭共 ${activeFamily.memberCount} 位成员`}>
                    <Tag
                      color={isDay ? 'cyan' : 'blue'}
                      variant="filled"
                      className="!m-0 !rounded-full !text-[11px] !inline-flex !items-center !gap-1 !whitespace-nowrap !leading-none !py-1 shrink-0"
                    >
                      <Home className="w-3 h-3 shrink-0" />
                      <span className="max-w-[140px] truncate">{activeFamily.name}</span>
                    </Tag>
                  </Tooltip>
                ))}
            </div>
            <p
              className={`text-xs truncate ${
                isDay ? 'text-slate-600' : 'text-white/65'
              }`}
            >
              你好，{displayName}
              {user?.username && user.username !== displayName ? `（@${user.username}）` : ''}
              {' · '}可见 {availableModules.length} 个功能模块
            </p>
          </div>
        </div>

        {/* 顶部搜索框（菜单模式下展示） */}
        {!isEmbeddedModuleOpen && (
          <div className="order-3 lg:order-2 w-full lg:w-72 xl:w-80">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${
                isDay
                  ? 'bg-white/70 focus-within:bg-white border-slate-300/70 focus-within:border-sky-400 text-slate-800'
                  : 'bg-white/10 focus-within:bg-white/15 border-white/18 focus-within:border-sky-300/70 text-white'
              }`}
            >
              <Search
                className={`w-4 h-4 shrink-0 ${
                  isDay ? 'text-slate-500' : 'text-white/60'
                }`}
              />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索菜单功能模块..."
                aria-label="搜索菜单功能模块"
                className={`w-full bg-transparent text-xs sm:text-sm outline-none placeholder:text-current/50`}
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  aria-label="清空搜索"
                  className="p-0.5 rounded-md opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="order-2 lg:order-3 flex flex-wrap items-center gap-2">
          <ThemeSwitcher
            inModal
            timeMode={timeMode}
            themePreference={themePreference}
            onSelect={onSelectTheme}
          />

          <button
            type="button"
            onClick={onLogout}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
              isDay
                ? 'bg-white/60 hover:bg-white/90 border-slate-200/80 text-slate-700'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white/90'
            }`}
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">退出登录</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="收起菜单返回湖面"
            title="收起并返回湖面"
            className={`p-2 rounded-xl border transition-all cursor-pointer ${
              isDay
                ? 'bg-white/60 hover:bg-white/90 border-slate-200/80 text-slate-600 hover:text-slate-900'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white/75 hover:text-white'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* 主体区域：为底部拓展坞预留空间（日记页在桌面端改为内部滚动，避免产生页面级滚动条） */}
      <div
        className={`flex-1 min-h-0 px-4 sm:px-6 pt-4 sm:pt-5 ${
          activeModuleId === 'diary' || activeModuleId === 'gift_ledger'
            ? 'overflow-y-auto lg:overflow-hidden lg:flex lg:flex-col'
            : 'overflow-y-auto'
        } ${showDock ? 'pb-28' : 'pb-6'}`}
      >
        {isEmbeddedModuleOpen ? (
          activeModuleId === 'users' ? (
            <UsersManagementPanel timeMode={timeMode} />
          ) : activeModuleId === 'families' ? (
            <FamilyManagementPanel timeMode={timeMode} />
          ) : activeModuleId === 'roles' ? (
            <RoleManagementPanel timeMode={timeMode} />
          ) : activeModuleId === 'data_dict' ? (
            <DataDictPanel timeMode={timeMode} />
          ) : activeModuleId === 'diary' ? (
            <DiaryPanel timeMode={timeMode} />
          ) : activeModuleId === 'gift_ledger' ? (
            <GiftLedgerPanel timeMode={timeMode} />
          ) : activeModuleId === 'password_book' ? (
            <PasswordBookPanel timeMode={timeMode} />
          ) : activeModuleId === 'dev_plan' ? (
            <DevPlanPanel timeMode={timeMode} />
          ) : activeModuleId === 'gallery' ? (
            <GalleryPanel timeMode={timeMode} />
          ) : (
            <PermissionManagementPanel timeMode={timeMode} />
          )
        ) : filteredModules.length === 0 ? (
          <div className="h-full min-h-[260px] flex items-center justify-center">
            <Empty
              description={
                keyword.trim()
                  ? `未找到匹配「${keyword.trim()}」的功能模块`
                  : '当前账号暂无可访问的菜单模块，请联系超级管理员配置权限'
              }
            />
          </div>
        ) : (
          /* 取消两端过多留白，采用全宽平铺自适应换行网格 */
          <div className="grid grid-cols-[repeat(auto-fill,minmax(122px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3 sm:gap-4 w-full">
            {filteredModules.map((mod) => {
              const Icon = mod.icon;
              const customIconUrl = resolveModuleImageIcon(mod.id);
              const isActive = activeModuleId === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onModuleClick(mod)}
                  className={`group relative aspect-square overflow-hidden flex items-center justify-center rounded-2xl sm:rounded-3xl border transition-all duration-300 cursor-pointer ${
                    isActive
                      ? isDay
                        ? 'bg-white/88 border-sky-400/80 shadow-lg scale-[1.02]'
                        : 'bg-white/22 border-sky-300/65 shadow-lg scale-[1.02]'
                      : isDay
                      ? 'bg-white/46 hover:bg-white/82 border-white/65 hover:border-white shadow-sm hover:shadow-xl'
                      : 'bg-white/7 hover:bg-white/16 border-white/12 hover:border-white/28 hover:shadow-xl'
                  }`}
                >
                  {customIconUrl ? (
                    <img
                      src={customIconUrl}
                      alt={mod.name}
                      draggable={false}
                      className="w-full h-full object-contain p-1 select-none transition-transform duration-300 group-hover:scale-106 drop-shadow-[0_6px_14px_rgba(15,23,42,0.18)]"
                    />
                  ) : (
                    <div
                      className={`w-full h-full bg-gradient-to-br ${mod.gradient} ${mod.glow} flex items-center justify-center text-white pb-6 transition-transform duration-300 group-hover:scale-106`}
                    >
                      <Icon className="w-12 h-12 sm:w-14 sm:h-14 stroke-[1.6]" />
                    </div>
                  )}
                  <span
                    className={`absolute bottom-2 left-1/2 -translate-x-1/2 max-w-[calc(100%-16px)] truncate px-2.5 py-0.5 rounded-full backdrop-blur-md text-xs sm:text-sm font-semibold tracking-wide shadow-sm border transition-all duration-300 ${
                      customIconUrl
                        ? isDay
                          ? 'bg-white/80 text-slate-800 border-white/80 group-hover:bg-white/95 group-hover:text-sky-700'
                          : 'bg-slate-900/65 text-white/95 border-white/20 group-hover:bg-slate-900/80'
                        : 'bg-black/25 text-white border-white/25'
                    }`}
                  >
                    {mod.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 底部拓展坞（Dock）：激活菜单后显示，展示后端记录的最近三个访问模块 */}
      {showDock && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-3">
          <div
            role="navigation"
            aria-label="最近访问的功能模块拓展坞"
            className={`${
              isContentInteractive ? 'pointer-events-auto' : 'pointer-events-none'
            } flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-3xl border backdrop-blur-2xl shadow-2xl transition-all duration-300 ${
              isDay
                ? 'bg-white/72 border-white/90 shadow-slate-900/15'
                : 'bg-slate-900/68 border-white/18 shadow-black/40'
            }`}
          >
            <span
              className={`hidden sm:inline text-[11px] font-medium px-1.5 select-none ${
                isDay ? 'text-slate-500' : 'text-white/55'
              }`}
            >
              最近访问
            </span>
            <div
              className={`hidden sm:block w-px h-7 ${
                isDay ? 'bg-slate-900/12' : 'bg-white/15'
              }`}
            />
            {dockItems.map((item) => {
              const Icon = resolveModuleIcon(item.module.icon);
              const customIconUrl = resolveModuleImageIcon(item.moduleCode);
              const isActive = activeModuleId === item.moduleCode;
              const modObj = mapMenuModuleToSystemModule(item.module);
              return (
                <button
                  key={item.moduleCode}
                  type="button"
                  onClick={() => onModuleClick(modObj)}
                  className={`group relative flex flex-col items-center gap-1 px-2 py-1 rounded-2xl transition-all duration-200 cursor-pointer hover:-translate-y-1.5 ${
                    isActive
                      ? isDay
                        ? 'bg-sky-100/80'
                        : 'bg-white/18'
                      : 'hover:bg-white/10'
                  }`}
                >
                  {customIconUrl ? (
                    <div className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
                      <img
                        src={customIconUrl}
                        alt={item.module.name}
                        draggable={false}
                        className="w-full h-full object-contain select-none drop-shadow-[0_4px_8px_rgba(15,23,42,0.22)]"
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br ${item.module.gradient} ${item.module.glow} shadow-md flex items-center justify-center text-white ring-1 ring-white/35 transition-transform duration-200 group-hover:scale-108`}
                    >
                      <Icon className="w-5 h-5 stroke-[1.9]" />
                    </div>
                  )}
                  <span
                    className={`text-[10px] font-medium max-w-[60px] truncate ${
                      isDay ? 'text-slate-700' : 'text-white/85'
                    }`}
                  >
                    {item.module.name}
                  </span>
                  {isActive && (
                    <span
                      className={`absolute -bottom-0.5 w-1.5 h-1.5 rounded-full ${
                        isDay ? 'bg-sky-500' : 'bg-sky-300'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
