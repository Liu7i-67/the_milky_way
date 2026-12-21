import type { TimeMode } from '@/types';

/** 根据昼夜模式适配小黄鸭整体投影深度 */
export const getDuckShadowFilter = (timeMode: TimeMode): string =>
  timeMode === 'day'
    ? 'drop-shadow(0 8px 14px rgba(7, 89, 133, 0.28))'
    : timeMode === 'dusk'
    ? 'drop-shadow(0 8px 16px rgba(49, 20, 56, 0.45))'
    : 'drop-shadow(0 8px 18px rgba(2, 6, 23, 0.7))';

/** 根据昼夜模式适配登录弹窗的毛玻璃与对比度样式 */
export const getModalThemeClasses = (timeMode: TimeMode): string =>
  timeMode === 'night'
    ? 'bg-slate-900/76 border-slate-300/22 text-slate-100 shadow-[0_28px_72px_-12px_rgba(2,6,23,0.78),inset_0_1px_0_rgba(255,255,255,0.12)]'
    : timeMode === 'dusk'
    ? 'bg-rose-950/64 border-amber-200/32 text-amber-50 shadow-[0_28px_72px_-12px_rgba(45,15,45,0.58),inset_0_1px_0_rgba(255,235,200,0.2)]'
    : 'bg-white/82 border-white/80 text-slate-800 shadow-[0_28px_68px_-14px_rgba(8,47,73,0.38),inset_0_1px_0_rgba(255,255,255,0.9)]';

/** 根据昼夜模式适配接近全屏功能菜单的通透磨砂材质样式 */
export const getMenuModalThemeClasses = (timeMode: TimeMode): string =>
  timeMode === 'night'
    ? 'bg-slate-900/56 border-slate-300/20 text-slate-100 shadow-[0_32px_88px_-16px_rgba(2,6,23,0.74),inset_0_1px_0_rgba(255,255,255,0.1)]'
    : timeMode === 'dusk'
    ? 'bg-rose-950/48 border-amber-200/28 text-amber-50 shadow-[0_32px_88px_-16px_rgba(45,15,45,0.52),inset_0_1px_0_rgba(255,235,200,0.16)]'
    : 'bg-white/58 border-white/75 text-slate-800 shadow-[0_32px_88px_-16px_rgba(8,47,73,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]';

/** 根据昼夜模式适配登录按钮渐变样式 */
export const getButtonThemeClasses = (timeMode: TimeMode): string =>
  timeMode === 'day'
    ? 'from-sky-500 to-cyan-500 hover:from-sky-600 hover:to-cyan-600 shadow-sky-500/25'
    : timeMode === 'dusk'
    ? 'from-amber-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 shadow-rose-500/25'
    : 'from-indigo-500 to-sky-500 hover:from-indigo-400 hover:to-sky-400 shadow-indigo-500/30';
