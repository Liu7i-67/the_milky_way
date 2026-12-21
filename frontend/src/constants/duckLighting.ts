import type { DuckLightingTable } from '@/types';

/** 小黄鸭昼夜三档光照配色（本体渐变 / 边缘光 / 鸭喙 / 眼眸反光 / 吃水线） */
export const DUCK_LIGHTING: DuckLightingTable = {
  day: {
    crownHighlight: '#FFFDF0',
    bodyMid: '#FBD34D',
    bodyShadow: '#CA8A04',
    rimLight: '#FFFBEB',
    waterBounce: '#7DD3FC',
    aoColor: '#713F12',
    billTop: '#FDBA74',
    billMid: '#EA580C',
    billDark: '#9A3412',
    eyeReflect: '#E0F2FE',
    meniscusColor: 'rgba(224, 242, 254, 0.78)',
  },
  dusk: {
    crownHighlight: '#FEF3C7',
    bodyMid: '#F59E0B',
    bodyShadow: '#7C2D12',
    rimLight: '#FDBA74',
    waterBounce: '#C084FC',
    aoColor: '#4A1D4A',
    billTop: '#FDBA74',
    billMid: '#DC2626',
    billDark: '#7C2D12',
    eyeReflect: '#FDE68A',
    meniscusColor: 'rgba(253, 186, 116, 0.68)',
  },
  night: {
    crownHighlight: '#CBD5E1',
    bodyMid: '#A18A3A',
    bodyShadow: '#1E293B',
    rimLight: '#BAE6FD',
    waterBounce: '#38BDF8',
    aoColor: '#0F172A',
    billTop: '#94A3B8',
    billMid: '#9A4A2E',
    billDark: '#331D1A',
    eyeReflect: '#BAE6FD',
    meniscusColor: 'rgba(186, 230, 253, 0.6)',
  },
};
