import type { ThemePreference, TimeMode } from '@/types';

/** 根据本地时间计算默认昼夜模式：06:00~17:00 日间，17:00~19:30 黄昏，其余夜间 */
export const getTimeModeFromClock = (date: Date = new Date()): TimeMode => {
  const hourFloat = date.getHours() + date.getMinutes() / 60;
  if (hourFloat >= 6 && hourFloat < 17) return 'day';
  if (hourFloat >= 17 && hourFloat < 19.5) return 'dusk';
  return 'night';
};

/** 主题偏好解析为当前生效的昼夜模式 */
export const resolveTimeMode = (preference: ThemePreference): TimeMode =>
  preference === 'auto' ? getTimeModeFromClock() : preference;

/** 主题偏好持久化键名 */
export const THEME_STORAGE_KEY = 'milky_way_theme_preference';

export const readStoredThemePreference = (): ThemePreference => {
  if (typeof window === 'undefined') return 'auto';
  const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (raw === 'day' || raw === 'dusk' || raw === 'night' || raw === 'auto') {
    return raw;
  }
  return 'auto';
};
