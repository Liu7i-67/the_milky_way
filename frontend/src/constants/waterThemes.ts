import type { TimeMode, WaterThemeUniforms } from '@/types';

/** 点击湖面涟漪池上限（与着色器 u_ripples[24] 一一对应） */
export const MAX_RIPPLES = 24;

/** 小黄鸭游动尾流涟漪池上限（与着色器 u_duckWakes[16] 一一对应，独立于点击波纹以免互相覆盖） */
export const MAX_DUCK_WAKES = 16;

/** 单条小黄鸭尾流涟漪的存活时长（秒），在身后拖出约 2 个身位的精致小涟漪串 */
export const DUCK_WAKE_LIFETIME = 3.6;

/** 小黄鸭尾流涟漪的最小生成间距（CSS 像素） */
export const DUCK_WAKE_STEP_PX = 14;

/** 昼夜三档水体与光影主题配置 */
export const WATER_THEMES: Record<TimeMode, WaterThemeUniforms> = {
  day: {
    deepColor: [0.018, 0.24, 0.42],
    shallowColor: [0.055, 0.54, 0.7],
    skyColor: [0.36, 0.76, 0.96],
    horizonColor: [0.78, 0.94, 0.99],
    sunColor: [1.0, 0.98, 0.9],
    sparkleColor: [1.0, 0.99, 0.95],
    sunDir: [0.18, 0.52, 0.83],
    causticsStrength: 0.34,
    starStrength: 0.0,
    glitterSharpness: 145.0,
    underwaterVisibility: 0.94,
    underwaterTint: [0.84, 0.98, 0.96],
    particleColor: [1.0, 0.98, 0.86],
    particleOpacity: 0.52,
  },
  dusk: {
    deepColor: [0.11, 0.09, 0.24],
    shallowColor: [0.38, 0.19, 0.34],
    skyColor: [0.72, 0.33, 0.42],
    horizonColor: [0.99, 0.65, 0.37],
    sunColor: [1.0, 0.72, 0.34],
    sparkleColor: [1.0, 0.88, 0.6],
    sunDir: [-0.22, 0.25, 0.94],
    causticsStrength: 0.1,
    starStrength: 0.16,
    glitterSharpness: 92.0,
    underwaterVisibility: 0.75,
    underwaterTint: [0.85, 0.68, 0.74],
    particleColor: [1.0, 0.82, 0.52],
    particleOpacity: 0.78,
  },
  night: {
    deepColor: [0.014, 0.042, 0.105],
    shallowColor: [0.032, 0.115, 0.23],
    skyColor: [0.036, 0.085, 0.2],
    horizonColor: [0.12, 0.21, 0.36],
    sunColor: [0.76, 0.89, 1.0],
    sparkleColor: [0.88, 0.96, 1.0],
    sunDir: [0.24, 0.42, 0.87],
    causticsStrength: 0.03,
    starStrength: 0.92,
    glitterSharpness: 188.0,
    underwaterVisibility: 0.62,
    underwaterTint: [0.42, 0.58, 0.78],
    particleColor: [0.86, 0.99, 0.56],
    particleOpacity: 0.95,
  },
};
