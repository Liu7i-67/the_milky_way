import { Tag, Tooltip } from 'antd';
import { Home, LogOut, X } from 'lucide-react';
import type { FamilySummary, SystemModule, ThemePreference, TimeMode, UserInfo } from '@/types';
import { SYSTEM_MODULES } from '@/constants/systemModules';
import { RealisticDuckSVG } from '@/components/duck/RealisticDuckSVG';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';

export interface SystemMenuPanelProps {
  timeMode: TimeMode;
  visible: boolean;
  user: UserInfo | null;
  families: FamilySummary[];
  activeModuleId: string | null;
  themePreference: ThemePreference;
  onSelectTheme: (id: ThemePreference) => void;
  onModuleClick: (mod: SystemModule) => void;
  onLogout: () => void;
  onClose: () => void;
}

/** 形态 C：登录成功后的接近全屏磨砂功能模块菜单弹窗（无遮罩层，四周留白） */
export const SystemMenuPanel = ({
  timeMode,
  visible,
  user,
  families,
  activeModuleId,
  themePreference,
  onSelectTheme,
  onModuleClick,
  onLogout,
  onClose,
}: SystemMenuPanelProps) => {
  const displayName = user?.nickname || user?.username || '湖畔访客';
  const primaryFamily = families[0];

  return (
    <div
      className={`absolute inset-0 w-full h-full flex flex-col transition-all duration-400 ${
        visible
          ? 'opacity-100 scale-100 delay-150 pointer-events-auto'
          : 'opacity-0 scale-95 pointer-events-none'
      }`}
    >
      {/* 顶部栏：欢迎信息 + 当前家庭标签 + 主题切换器 + 退出 / 返回湖面 */}
      <header
        className={`flex flex-wrap items-center justify-between gap-3 px-6 sm:px-9 py-4 sm:py-5 border-b shrink-0 ${
          timeMode === 'day' ? 'border-slate-900/10' : 'border-white/12'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-inner shrink-0 ${
              timeMode === 'day'
                ? 'bg-white/75 border-white'
                : 'bg-white/10 border-white/20'
            }`}
          >
            <RealisticDuckSVG className="w-9 h-9" timeMode={timeMode} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">系统功能菜单</h2>
              {user?.role === 'admin' && (
                <Tag color="gold" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                  管理员
                </Tag>
              )}
              {primaryFamily && (
                <Tooltip title={`当前家庭共 ${primaryFamily.memberCount} 位成员`}>
                  <Tag
                    icon={<Home className="w-3 h-3 inline mr-1 -mt-0.5" />}
                    color={timeMode === 'day' ? 'cyan' : 'blue'}
                    variant="filled"
                    className="!m-0 !rounded-full !text-[11px]"
                  >
                    {primaryFamily.name}
                  </Tag>
                </Tooltip>
              )}
            </div>
            <p
              className={`text-xs sm:text-sm truncate ${
                timeMode === 'day' ? 'text-slate-600' : 'text-white/65'
              }`}
            >
              你好，{displayName}
              {user?.username && user.username !== displayName ? `（@${user.username}）` : ''}
              {' · '}共 {SYSTEM_MODULES.length} 个功能模块
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <ThemeSwitcher
            inModal
            timeMode={timeMode}
            themePreference={themePreference}
            onSelect={onSelectTheme}
          />

          <button
            type="button"
            onClick={onLogout}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
              timeMode === 'day'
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
              timeMode === 'day'
                ? 'bg-white/60 hover:bg-white/90 border-slate-200/80 text-slate-600 hover:text-slate-900'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white/75 hover:text-white'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* 主体区域：平铺展示所有功能模块 */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-7 sm:py-9">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5 max-w-6xl mx-auto">
          {SYSTEM_MODULES.map((mod) => {
            const Icon = mod.icon;
            const isActive = activeModuleId === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onModuleClick(mod)}
                className={`group flex flex-col items-center justify-center py-5 px-3 rounded-3xl border transition-all duration-300 cursor-pointer ${
                  isActive
                    ? timeMode === 'day'
                      ? 'bg-white/85 border-sky-400/75 shadow-lg scale-[1.02]'
                      : 'bg-white/20 border-sky-300/60 shadow-lg scale-[1.02]'
                    : timeMode === 'day'
                    ? 'bg-white/44 hover:bg-white/80 border-white/65 hover:border-white shadow-sm hover:shadow-xl'
                    : 'bg-white/6 hover:bg-white/15 border-white/10 hover:border-white/25 hover:shadow-xl'
                }`}
              >
                <div
                  className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl sm:rounded-3xl bg-gradient-to-br ${mod.gradient} ${mod.glow} shadow-lg flex items-center justify-center text-white mb-3 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:scale-108 ring-1 ring-white/35`}
                >
                  <Icon className="w-8 h-8 sm:w-9 sm:h-9 stroke-[1.8]" />
                </div>
                <span
                  className={`text-sm sm:text-[15px] font-semibold tracking-wide text-center transition-colors ${
                    timeMode === 'day'
                      ? 'text-slate-800 group-hover:text-sky-700'
                      : 'text-white/92 group-hover:text-white'
                  }`}
                >
                  {mod.name}
                </span>
                <span
                  className={`text-[11px] mt-1 text-center leading-tight line-clamp-1 ${
                    timeMode === 'day' ? 'text-slate-500' : 'text-white/55'
                  }`}
                >
                  {mod.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
