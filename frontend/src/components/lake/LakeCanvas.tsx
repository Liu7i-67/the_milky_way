import type { MouseEvent as ReactMouseEvent, RefObject } from 'react';

export interface LakeCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  onClick: (e: ReactMouseEvent<HTMLCanvasElement>) => void;
}

/** 全屏湖面双层画布：底层 WebGL 水体折射 + 顶层荷叶睡莲与氛围粒子 */
export const LakeCanvas = ({
  canvasRef,
  overlayCanvasRef,
  onClick,
}: LakeCanvasProps) => (
  <>
    <canvas
      ref={canvasRef}
      onClick={onClick}
      className="fixed inset-0 w-full h-full cursor-pointer block"
      aria-label="可点击产生涟漪的湖面"
    />
    <canvas
      ref={overlayCanvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none block z-10"
      aria-hidden="true"
    />
  </>
);
