import type { ComponentType } from 'react';
import { Clock, Sun, Sunset, Moon } from 'lucide-react';
import type { ThemePreference } from '@/types';

/** 主题分段切换器选项（默认 / 日间 / 黄昏 / 夜间） */
export const MODE_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'auto', label: '默认', icon: Clock },
  { id: 'day', label: '日间', icon: Sun },
  { id: 'dusk', label: '黄昏', icon: Sunset },
  { id: 'night', label: '夜间', icon: Moon },
];
