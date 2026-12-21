import { create } from 'zustand';
import type { ThemePreference, TimeMode } from '@/types';
import {
  THEME_STORAGE_KEY,
  readStoredThemePreference,
  resolveTimeMode,
} from '@/lib/timeMode';

interface ThemeState {
  /** 用户选择的主题偏好（auto 随本地时间自动变化） */
  themePreference: ThemePreference;
  /** 当前实际生效的昼夜模式 */
  timeMode: TimeMode;
  setThemePreference: (preference: ThemePreference) => void;
  /** 定时同步 auto 模式下的昼夜光影 */
  syncClockMode: () => void;
}

const initialPreference = readStoredThemePreference();

export const useThemeStore = create<ThemeState>((set, get) => ({
  themePreference: initialPreference,
  timeMode: resolveTimeMode(initialPreference),

  setThemePreference: (preference) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
    set({
      themePreference: preference,
      timeMode: resolveTimeMode(preference),
    });
  },

  syncClockMode: () => {
    const { themePreference, timeMode } = get();
    if (themePreference !== 'auto') return;
    const next = resolveTimeMode('auto');
    if (next !== timeMode) {
      set({ timeMode: next });
    }
  },
}));
