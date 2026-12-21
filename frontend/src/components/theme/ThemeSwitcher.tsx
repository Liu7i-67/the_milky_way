import type { ThemePreference, TimeMode } from '@/types';
import { MODE_OPTIONS } from '@/constants/modeOptions';

export interface ThemeSwitcherProps {
  timeMode: TimeMode;
  themePreference: ThemePreference;
  onSelect: (id: ThemePreference) => void;
  /** 是否嵌入在系统功能菜单顶部栏（影响容器背景与阴影） */
  inModal?: boolean;
}

/** 默认 / 日间 / 黄昏 / 夜间 磨砂玻璃分段切换器 */
export const ThemeSwitcher = ({
  timeMode,
  themePreference,
  onSelect,
  inModal = false,
}: ThemeSwitcherProps) => (
  <div
    className={`flex items-center gap-0.5 p-1 rounded-full backdrop-blur-xl border transition-all duration-500 ${
      inModal
        ? timeMode === 'day'
          ? 'bg-white/60 border-slate-200/80'
          : 'bg-white/10 border-white/15'
        : timeMode === 'day'
        ? 'bg-white/48 border-white/68 shadow-lg shadow-sky-900/10'
        : timeMode === 'dusk'
        ? 'bg-rose-950/38 border-amber-200/28 shadow-lg shadow-black/25'
        : 'bg-slate-900/48 border-slate-400/22 shadow-lg shadow-black/35'
    }`}
  >
    {MODE_OPTIONS.map((opt) => {
      const Icon = opt.icon;
      const active = themePreference === opt.id;
      const activeCls =
        opt.id === 'auto'
          ? timeMode === 'day'
            ? 'bg-white/95 text-sky-700 shadow-sm'
            : timeMode === 'dusk'
            ? 'bg-amber-300/28 text-amber-100 shadow-sm ring-1 ring-amber-200/35'
            : 'bg-slate-200/22 text-sky-100 shadow-sm ring-1 ring-sky-200/30'
          : opt.id === 'day'
          ? 'bg-white/95 text-sky-700 shadow-sm'
          : opt.id === 'dusk'
          ? 'bg-amber-400/30 text-amber-100 shadow-sm ring-1 ring-amber-200/40'
          : 'bg-indigo-400/30 text-indigo-100 shadow-sm ring-1 ring-indigo-200/30';
      const inactiveCls =
        timeMode === 'day'
          ? 'text-sky-950/70 hover:text-sky-950 hover:bg-white/40'
          : 'text-white/70 hover:text-white hover:bg-white/10';

      return (
        <button
          key={opt.id}
          type="button"
          onClick={() => onSelect(opt.id)}
          aria-pressed={active}
          title={opt.id === 'auto' ? '默认（按本地时间自动切换昼夜光影）' : opt.label}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-300 cursor-pointer ${
            active ? activeCls : inactiveCls
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          <span className={inModal ? 'hidden md:inline' : ''}>{opt.label}</span>
        </button>
      );
    })}
  </div>
);
