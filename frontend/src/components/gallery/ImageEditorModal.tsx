import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal, Segmented } from 'antd';
import {
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-react';

/** 归一化裁切框（0~1 相对比例） */
interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type AspectPreset = 'free' | '1:1' | '4:3' | '16:9' | '3:4';

const ASPECT_VALUE_MAP: Record<AspectPreset, number | null> = {
  free: null,
  '1:1': 1,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
  '3:4': 3 / 4,
};

export interface ImageEditorModalProps {
  open: boolean;
  /** 待编辑的原始 File 对象 */
  file: File | null;
  /** 关闭回调 */
  onCancel: () => void;
  /** 确认导出编辑后的 File 回调 */
  onConfirm: (editedFile: File, width: number, height: number) => void;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

/**
 * 上传前单图编辑器弹窗
 * 基于原生 HTML5 Canvas 实现，支持：
 * - 顺/逆时针 90° 旋转
 * - 水平/垂直镜像翻转
 * - 可拖拽移动与缩放的裁切框（支持自由 / 1:1 / 4:3 / 16:9 / 3:4 比例）
 */
export const ImageEditorModal = ({
  open,
  file,
  onCancel,
  onConfirm,
}: ImageEditorModalProps) => {
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [aspectPreset, setAspectPreset] = useState<AspectPreset>('free');
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [saving, setSaving] = useState(false);
  const [transformedSize, setTransformedSize] = useState({ w: 0, h: 0 });
  // 图片加载完成递增版本号，确保 img.onload 后可靠触发预览画布重绘
  const [imageVersion, setImageVersion] = useState(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
  } | null>(null);

  // 加载原始图片
  useEffect(() => {
    if (!open || !file) return;
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setAspectPreset('free');
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
    setTransformedSize({ w: 0, h: 0 });
    setImageVersion(0);

    let cancelled = false;
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setTransformedSize({ w: img.naturalWidth, h: img.naturalHeight });
      setImageVersion((v) => v + 1);
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
      imgRef.current = null;
    };
  }, [open, file]);

  // 将当前旋转/翻转状态绘制到完整离屏 Canvas
  const renderTransformedCanvas = useCallback((): HTMLCanvasElement | null => {
    const img = imgRef.current;
    if (!img) return null;

    const rad = ((rotation % 360) + 360) % 360;
    const isQuarter = rad === 90 || rad === 270;
    const outW = isQuarter ? img.naturalHeight : img.naturalWidth;
    const outH = isQuarter ? img.naturalWidth : img.naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((rad * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    return canvas;
  }, [rotation, flipH, flipV]);

  // 刷新预览画布（依赖 imageVersion，保证原图加载完毕后立即首帧绘制）
  useEffect(() => {
    if (!open || imageVersion === 0) return;
    const srcCanvas = renderTransformedCanvas();
    const preview = previewCanvasRef.current;
    if (!srcCanvas || !preview) return;

    setTransformedSize((prev) =>
      prev.w === srcCanvas.width && prev.h === srcCanvas.height
        ? prev
        : { w: srcCanvas.width, h: srcCanvas.height },
    );

    const maxDisplayW = 680;
    const maxDisplayH = 420;
    const scale = Math.min(1, maxDisplayW / srcCanvas.width, maxDisplayH / srcCanvas.height);
    const dw = Math.max(1, Math.round(srcCanvas.width * scale));
    const dh = Math.max(1, Math.round(srcCanvas.height * scale));

    preview.width = dw;
    preview.height = dh;
    const ctx = preview.getContext('2d');
    ctx?.drawImage(srcCanvas, 0, 0, dw, dh);
  }, [open, imageVersion, renderTransformedCanvas, file]);

  // 切换裁切比例预设时居中重置裁切框
  const handleAspectChange = (preset: AspectPreset) => {
    setAspectPreset(preset);
    const ratio = ASPECT_VALUE_MAP[preset];
    if (!ratio || transformedSize.w === 0 || transformedSize.h === 0) {
      setCrop({ x: 0, y: 0, w: 1, h: 1 });
      return;
    }

    const imgRatio = transformedSize.w / transformedSize.h;
    if (imgRatio > ratio) {
      // 图片更宽：满高裁宽
      const w = ratio / imgRatio;
      setCrop({ x: (1 - w) / 2, y: 0, w, h: 1 });
    } else {
      // 图片更高：满宽裁高
      const h = imgRatio / ratio;
      setCrop({ x: 0, y: (1 - h) / 2, w: 1, h });
    }
  };

  // 开始拖拽裁切框
  const startDrag = (mode: DragMode, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
    };
  };

  useEffect(() => {
    if (!open) return;

    const handleMove = (e: MouseEvent) => {
      const state = dragStateRef.current;
      const box = containerRef.current;
      if (!state || !box || !state.mode) return;

      const rect = box.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - state.startX) / rect.width;
      const dy = (e.clientY - state.startY) / rect.height;
      const minSize = 0.08;
      const s = state.startCrop;
      let next: CropRect = { ...s };

      if (state.mode === 'move') {
        next.x = Math.max(0, Math.min(1 - s.w, s.x + dx));
        next.y = Math.max(0, Math.min(1 - s.h, s.y + dy));
      } else {
        if (state.mode.includes('w')) {
          const maxLeft = s.x + s.w - minSize;
          const nx = Math.max(0, Math.min(maxLeft, s.x + dx));
          next.w = s.w - (nx - s.x);
          next.x = nx;
        }
        if (state.mode.includes('e')) {
          next.w = Math.max(minSize, Math.min(1 - s.x, s.w + dx));
        }
        if (state.mode.includes('n')) {
          const maxTop = s.y + s.h - minSize;
          const ny = Math.max(0, Math.min(maxTop, s.y + dy));
          next.h = s.h - (ny - s.y);
          next.y = ny;
        }
        if (state.mode.includes('s')) {
          next.h = Math.max(minSize, Math.min(1 - s.y, s.h + dy));
        }

        // 锁定比例时按当前宽度反推高度
        const targetRatio = ASPECT_VALUE_MAP[aspectPreset];
        if (targetRatio && transformedSize.w > 0 && transformedSize.h > 0) {
          const imgRatio = transformedSize.w / transformedSize.h;
          const desiredH = (next.w * imgRatio) / targetRatio;
          if (next.y + desiredH <= 1 && desiredH >= minSize) {
            next.h = desiredH;
          } else {
            const clampedH = Math.min(1 - next.y, Math.max(minSize, desiredH));
            next.h = clampedH;
            next.w = Math.min(1 - next.x, (clampedH * targetRatio) / imgRatio);
          }
        }
      }

      setCrop(next);
    };

    const handleUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [open, aspectPreset, transformedSize]);

  const handleReset = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setAspectPreset('free');
    setCrop({ x: 0, y: 0, w: 1, h: 1 });
  };

  const handleConfirm = async () => {
    if (!file) return;
    const srcCanvas = renderTransformedCanvas();
    if (!srcCanvas) return;

    setSaving(true);
    try {
      const sx = Math.round(crop.x * srcCanvas.width);
      const sy = Math.round(crop.y * srcCanvas.height);
      const sw = Math.max(1, Math.round(crop.w * srcCanvas.width));
      const sh = Math.max(1, Math.round(crop.h * srcCanvas.height));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = sw;
      outCanvas.height = sh;
      const ctx = outCanvas.getContext('2d');
      ctx?.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const outputMime =
        file.type === 'image/png' || file.type === 'image/webp'
          ? file.type
          : 'image/jpeg';

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, outputMime, 0.92),
      );
      if (!blob) return;

      const editedFile = new File([blob], file.name, {
        type: outputMime,
        lastModified: Date.now(),
      });
      onConfirm(editedFile, sw, sh);
    } finally {
      setSaving(false);
    }
  };

  const cropPixelW = Math.max(1, Math.round(crop.w * transformedSize.w));
  const cropPixelH = Math.max(1, Math.round(crop.h * transformedSize.h));

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      title="编辑图片（裁切 / 旋转 / 镜像）"
      width={760}
      destroyOnHidden
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            输出尺寸：{cropPixelW} × {cropPixelH} px
          </span>
          <div className="flex items-center gap-2">
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" loading={saving} onClick={() => void handleConfirm()}>
              应用修改
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {/* 工具栏：旋转、镜像与裁切比例（平铺展示） */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="small"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={() => {
                setRotation((r) => r - 90);
                setCrop({ x: 0, y: 0, w: 1, h: 1 });
              }}
            >
              左转 90°
            </Button>
            <Button
              size="small"
              icon={<RotateCw className="w-3.5 h-3.5" />}
              onClick={() => {
                setRotation((r) => r + 90);
                setCrop({ x: 0, y: 0, w: 1, h: 1 });
              }}
            >
              右转 90°
            </Button>
            <Button
              size="small"
              type={flipH ? 'primary' : 'default'}
              icon={<FlipHorizontal2 className="w-3.5 h-3.5" />}
              onClick={() => setFlipH((v) => !v)}
            >
              水平镜像
            </Button>
            <Button
              size="small"
              type={flipV ? 'primary' : 'default'}
              icon={<FlipVertical2 className="w-3.5 h-3.5" />}
              onClick={() => setFlipV((v) => !v)}
            >
              垂直镜像
            </Button>
            <Button
              size="small"
              icon={<Undo2 className="w-3.5 h-3.5" />}
              onClick={handleReset}
            >
              还原
            </Button>
          </div>

          <Segmented<AspectPreset>
            size="small"
            value={aspectPreset}
            onChange={handleAspectChange}
            options={[
              { label: '自由', value: 'free' },
              { label: '1:1', value: '1:1' },
              { label: '4:3', value: '4:3' },
              { label: '16:9', value: '16:9' },
              { label: '3:4', value: '3:4' },
            ]}
          />
        </div>

        {/* 交互裁切画布区域 */}
        <div className="flex items-center justify-center rounded-xl bg-slate-900/90 p-4 min-h-[300px] max-h-[460px] overflow-hidden select-none">
          <div ref={containerRef} className="relative inline-block leading-none">
            <canvas ref={previewCanvasRef} className="block rounded" />

            {/* 裁切框外暗幕（用 box-shadow 实现清爽遮罩） */}
            <div
              onMouseDown={(e) => startDrag('move', e)}
              className="absolute border-2 border-white/95 cursor-move shadow-[0_0_0_9999px_rgba(0,0,0,0.52)]"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
            >
              {/* 三分辅助线 */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                <div className="border-r border-b border-white" />
                <div className="border-r border-b border-white" />
                <div className="border-b border-white" />
                <div className="border-r border-b border-white" />
                <div className="border-r border-b border-white" />
                <div className="border-b border-white" />
                <div className="border-r border-white" />
                <div className="border-r border-white" />
                <div />
              </div>

              {/* 四角拖拽控制点 */}
              <div
                onMouseDown={(e) => startDrag('nw', e)}
                className="absolute -left-1.5 -top-1.5 w-3.5 h-3.5 bg-white border border-slate-700 rounded-sm cursor-nwse-resize"
              />
              <div
                onMouseDown={(e) => startDrag('ne', e)}
                className="absolute -right-1.5 -top-1.5 w-3.5 h-3.5 bg-white border border-slate-700 rounded-sm cursor-nesw-resize"
              />
              <div
                onMouseDown={(e) => startDrag('sw', e)}
                className="absolute -left-1.5 -bottom-1.5 w-3.5 h-3.5 bg-white border border-slate-700 rounded-sm cursor-nesw-resize"
              />
              <div
                onMouseDown={(e) => startDrag('se', e)}
                className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-white border border-slate-700 rounded-sm cursor-nwse-resize"
              />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
