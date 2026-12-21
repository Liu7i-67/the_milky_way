import { theme } from 'antd';
import type { ThemeConfig } from 'antd';
import type { TimeMode } from '@/types';

/**
 * 生成与湖面昼夜主题联动的 Ant Design 6 主题配置
 * 使 Input / Button / Tabs / Tooltip / Tag 等组件自然融入毛玻璃材质
 */
export const getAntdThemeConfig = (timeMode: TimeMode): ThemeConfig => {
  const isDark = timeMode !== 'day';
  const primary =
    timeMode === 'day' ? '#0284c7' : timeMode === 'dusk' ? '#f59e0b' : '#38bdf8';

  return {
    algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: primary,
      borderRadius: 12,
      fontFamily:
        'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
      colorBgContainer:
        timeMode === 'day'
          ? 'rgba(255, 255, 255, 0.86)'
          : timeMode === 'dusk'
          ? 'rgba(255, 255, 255, 0.11)'
          : 'rgba(2, 6, 23, 0.52)',
      colorBorder:
        timeMode === 'day'
          ? 'rgba(203, 213, 225, 0.9)'
          : timeMode === 'dusk'
          ? 'rgba(253, 230, 138, 0.28)'
          : 'rgba(148, 163, 184, 0.28)',
      colorText:
        timeMode === 'day' ? '#0f172a' : timeMode === 'dusk' ? '#fffbeb' : '#f1f5f9',
      colorTextPlaceholder:
        timeMode === 'day'
          ? '#94a3b8'
          : timeMode === 'dusk'
          ? 'rgba(254, 243, 199, 0.5)'
          : 'rgba(148, 163, 184, 0.65)',
    },
    components: {
      Input: {
        paddingBlock: 9,
        paddingInline: 12,
        activeShadow:
          timeMode === 'day'
            ? '0 0 0 3px rgba(56, 189, 248, 0.2)'
            : timeMode === 'dusk'
            ? '0 0 0 3px rgba(245, 158, 11, 0.25)'
            : '0 0 0 3px rgba(56, 189, 248, 0.22)',
      },
      Form: {
        itemMarginBottom: 14,
        verticalLabelPadding: '0 0 5px',
      },
      Button: {
        controlHeightLG: 44,
        fontWeight: 600,
      },
    },
  };
};
