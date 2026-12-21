import type { CSSProperties } from 'react';
import type { MorphState } from '@/types';

/** 弹窗展开锚点（小黄鸭被点击时的湖面坐标） */
export interface MorphAnchor {
  x: number;
  y: number;
}

/**
 * 核心形变容器的几何样式：
 * 小黄鸭圆形 ↔ 居中登录弹窗 ↔ 接近全屏功能菜单 ↔ 关闭回收至锚点
 */
export const getMorphContainerStyle = (
  morphState: MorphState,
  duckPos: { x: number; y: number },
  anchorPos: MorphAnchor
): CSSProperties => {
  switch (morphState) {
    case 'swimming':
      return {
        left: `${duckPos.x}px`,
        top: `${duckPos.y}px`,
        width: '116px',
        height: '116px',
        borderRadius: '9999px',
        transform: 'translate(-50%, -50%)',
      };
    case 'open':
      return {
        left: '50%',
        top: '50%',
        width: 'min(92vw, 408px)',
        height: 'min(90vh, 468px)',
        borderRadius: '28px',
        transform: 'translate(-50%, -50%)',
      };
    case 'menu':
      return {
        left: '50%',
        top: '50%',
        width: 'calc(100vw - clamp(36px, 7vw, 116px))',
        height: 'calc(100vh - clamp(96px, 13vh, 140px))',
        borderRadius: '32px',
        transform: 'translate(-50%, -50%)',
      };
    default:
      return {
        left: `${anchorPos.x}px`,
        top: `${anchorPos.y}px`,
        width: '116px',
        height: '116px',
        borderRadius: '9999px',
        transform: 'translate(-50%, -50%)',
      };
  }
};
