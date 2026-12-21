// ============================================================================
// 升级版水下生态与湖面点缀场景
// 鹅卵石块 + 摇曳水草 + 锦鲤金鱼群 + 上升微气泡 + 边角睡莲与荷叶投影
// ============================================================================

import type {
  AmbientParticle,
  BubbleData,
  GoldfishData,
  LotusPadData,
  StoneData,
  TimeMode,
  WeedBlade,
  WeedCluster,
} from '@/types';

export interface UnderwaterSceneData {
  stones: StoneData[];
  weeds: WeedCluster[];
  fishes: GoldfishData[];
  bubbles: BubbleData[];
  lotusPads: LotusPadData[];
  particles: AmbientParticle[];
}

/** 生成水下与水面氛围生态场景 */
export const createUnderwaterScene = (): UnderwaterSceneData => {
  const stones: StoneData[] = [
    { nx: 0.1, ny: 0.84, rx: 46, ry: 30, rotation: 0.25, baseColor: '#4a5550', highlightColor: '#76847b', shadowColor: '#1f2926', hasMoss: true },
    { nx: 0.16, ny: 0.9, rx: 32, ry: 21, rotation: -0.35, baseColor: '#5c5850', highlightColor: '#8b8579', shadowColor: '#272622', hasMoss: false },
    { nx: 0.07, ny: 0.65, rx: 28, ry: 19, rotation: 0.6, baseColor: '#485258', highlightColor: '#6f7c84', shadowColor: '#1c2327', hasMoss: true },
    { nx: 0.24, ny: 0.78, rx: 22, ry: 15, rotation: 0.1, baseColor: '#635d54', highlightColor: '#91897c', shadowColor: '#2b2824', hasMoss: false },
    { nx: 0.33, ny: 0.89, rx: 38, ry: 24, rotation: -0.18, baseColor: '#4e5954', highlightColor: '#788880', shadowColor: '#202926', hasMoss: true },
    { nx: 0.41, ny: 0.93, rx: 24, ry: 16, rotation: 0.42, baseColor: '#5c635f', highlightColor: '#88918b', shadowColor: '#252b29', hasMoss: false },
    { nx: 0.56, ny: 0.86, rx: 34, ry: 22, rotation: -0.28, baseColor: '#525852', highlightColor: '#7f877d', shadowColor: '#222722', hasMoss: true },
    { nx: 0.64, ny: 0.92, rx: 20, ry: 14, rotation: 0.5, baseColor: '#665f55', highlightColor: '#948b7e', shadowColor: '#2d2924', hasMoss: false },
    { nx: 0.78, ny: 0.83, rx: 50, ry: 32, rotation: -0.22, baseColor: '#47534e', highlightColor: '#70827a', shadowColor: '#1c2421', hasMoss: true },
    { nx: 0.86, ny: 0.89, rx: 35, ry: 22, rotation: 0.3, baseColor: '#5c584f', highlightColor: '#8c8679', shadowColor: '#262420', hasMoss: false },
    { nx: 0.92, ny: 0.72, rx: 30, ry: 20, rotation: -0.5, baseColor: '#4b5759', highlightColor: '#728285', shadowColor: '#1e2527', hasMoss: true },
    { nx: 0.82, ny: 0.56, rx: 24, ry: 16, rotation: 0.18, baseColor: '#555d59', highlightColor: '#808b85', shadowColor: '#232826', hasMoss: false },
    { nx: 0.29, ny: 0.54, rx: 20, ry: 13, rotation: -0.4, baseColor: '#525a57', highlightColor: '#7a8681', shadowColor: '#212725', hasMoss: false },
    { nx: 0.68, ny: 0.62, rx: 26, ry: 17, rotation: 0.32, baseColor: '#4c5752', highlightColor: '#75857d', shadowColor: '#1f2623', hasMoss: true },
    { nx: 0.48, ny: 0.68, rx: 19, ry: 13, rotation: -0.15, baseColor: '#5f5b53', highlightColor: '#8c867a', shadowColor: '#282622', hasMoss: false },
  ];

  const weedAnchors = [
    { nx: 0.08, ny: 0.88, count: 8, scale: 1.15 },
    { nx: 0.14, ny: 0.72, count: 6, scale: 0.95 },
    { nx: 0.22, ny: 0.94, count: 7, scale: 1.05 },
    { nx: 0.36, ny: 0.95, count: 6, scale: 0.9 },
    { nx: 0.58, ny: 0.92, count: 6, scale: 0.88 },
    { nx: 0.76, ny: 0.89, count: 8, scale: 1.12 },
    { nx: 0.88, ny: 0.93, count: 7, scale: 1.05 },
    { nx: 0.93, ny: 0.68, count: 6, scale: 0.9 },
    { nx: 0.06, ny: 0.52, count: 5, scale: 0.78 },
  ];

  const weedPalette = [
    'rgba(20, 88, 62, 0.82)',
    'rgba(30, 114, 76, 0.78)',
    'rgba(44, 136, 88, 0.72)',
    'rgba(16, 68, 50, 0.85)',
  ];

  const weeds: WeedCluster[] = weedAnchors.map((anchor, clusterIdx) => {
    const blades: WeedBlade[] = [];
    for (let i = 0; i < anchor.count; i++) {
      const spread = (i / Math.max(anchor.count - 1, 1) - 0.5) * 1.15;
      blades.push({
        angleOffset: spread,
        length: (62 + ((clusterIdx * 19 + i * 29) % 58)) * anchor.scale,
        width: (5.5 + ((i * 3) % 4)) * anchor.scale,
        phase: clusterIdx * 1.3 + i * 0.75,
        swayAmp: 12 + ((clusterIdx * 7 + i * 11) % 14),
        color: weedPalette[(clusterIdx + i) % weedPalette.length],
      });
    }
    return { nx: anchor.nx, ny: anchor.ny, blades };
  });

  const variants: Array<'orange' | 'calico' | 'gold'> = [
    'orange',
    'calico',
    'gold',
    'orange',
    'calico',
    'gold',
    'orange',
    'calico',
  ];

  const fishes: GoldfishData[] = variants.map((variant, i) => ({
    x: 0.14 + ((i * 0.115) % 0.74),
    y: 0.32 + ((i * 0.105) % 0.54),
    angle: (i * 1.05) % (Math.PI * 2),
    speed: 0.02 + (i % 3) * 0.006,
    baseSpeed: 0.02 + (i % 3) * 0.006,
    turnSpeed: 0.34 + (i % 4) * 0.11,
    size: 14 + (i % 3) * 4.5,
    phase: i * 1.7,
    tailFreq: 5.2 + (i % 3) * 1.25,
    variant,
    boost: 0,
  }));

  // 上升微气泡（增添水体生机）
  const bubbles: BubbleData[] = Array.from({ length: 18 }, (_, i) => ({
    x: 0.08 + ((i * 0.052) % 0.84),
    y: 0.35 + ((i * 0.17) % 0.62),
    radius: 1.4 + (i % 4) * 0.7,
    speed: 0.022 + (i % 5) * 0.008,
    phase: i * 1.2,
    alpha: 0.22 + (i % 3) * 0.1,
  }));

  // 分布在湖面边角的睡莲与荷叶（自然框景，不遮挡中央小黄鸭与弹窗）
  const lotusPads: LotusPadData[] = [
    { nx: 0.09, ny: 0.83, radius: 42, rotation: 0.6, phase: 0.2, notchAngle: 0.35, hasFlower: true, flowerColor: 'pink', driftX: 0, driftY: 0 },
    { nx: 0.16, ny: 0.88, radius: 28, rotation: 2.1, phase: 1.4, notchAngle: 0.28, hasFlower: false, flowerColor: 'pink', driftX: 0, driftY: 0 },
    { nx: 0.05, ny: 0.74, radius: 24, rotation: -0.9, phase: 2.5, notchAngle: 0.32, hasFlower: false, flowerColor: 'cream', driftX: 0, driftY: 0 },
    { nx: 0.89, ny: 0.78, radius: 46, rotation: 2.8, phase: 0.8, notchAngle: 0.36, hasFlower: true, flowerColor: 'cream', driftX: 0, driftY: 0 },
    { nx: 0.82, ny: 0.85, radius: 30, rotation: 1.2, phase: 2.1, notchAngle: 0.3, hasFlower: false, flowerColor: 'pink', driftX: 0, driftY: 0 },
    { nx: 0.94, ny: 0.66, radius: 22, rotation: -1.8, phase: 3.1, notchAngle: 0.3, hasFlower: false, flowerColor: 'pink', driftX: 0, driftY: 0 },
    { nx: 0.08, ny: 0.22, radius: 30, rotation: 0.3, phase: 1.9, notchAngle: 0.3, hasFlower: false, flowerColor: 'cream', driftX: 0, driftY: 0 },
    { nx: 0.91, ny: 0.26, radius: 26, rotation: -2.2, phase: 0.4, notchAngle: 0.32, hasFlower: false, flowerColor: 'pink', driftX: 0, driftY: 0 },
  ];

  // 湖面氛围粒子（日间花粉 / 黄昏暖尘 / 夜间萤火虫）
  const particles: AmbientParticle[] = Array.from({ length: 24 }, (_, i) => ({
    x: (i * 0.137 + 0.06) % 1,
    y: (i * 0.291 + 0.1) % 1,
    vx: (Math.sin(i * 3.1) * 0.008),
    vy: (Math.cos(i * 2.7) * 0.006) - 0.003,
    size: 1.6 + (i % 3) * 0.9,
    phase: i * 0.9,
    twinkleSpeed: 1.4 + (i % 5) * 0.45,
  }));

  return { stones, weeds, fishes, bubbles, lotusPads, particles };
};

/** 绘制一条写实俯视金鱼 / 锦鲤 */
export const drawGoldfish = (
  ctx: CanvasRenderingContext2D,
  fish: GoldfishData,
  width: number,
  height: number,
  elapsedSec: number
) => {
  const px = fish.x * width;
  const py = fish.y * height;
  const s = fish.size * Math.max(0.75, Math.min(1.25, width / 1100));
  const tailWag = Math.sin(elapsedSec * (fish.tailFreq + fish.boost * 9.0) + fish.phase);
  const midWag = tailWag * 0.24 * s;
  const finWag = tailWag * 0.56 * s;

  // 1. 投射在湖底的柔和鱼影
  ctx.save();
  ctx.translate(px + s * 0.65, py + s * 0.85);
  ctx.rotate(fish.angle);
  ctx.fillStyle = 'rgba(4, 18, 28, 0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 1.05, s * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. 金鱼本体
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(fish.angle);

  const finColor =
    fish.variant === 'calico'
      ? 'rgba(255, 245, 238, 0.7)'
      : fish.variant === 'gold'
      ? 'rgba(254, 240, 138, 0.7)'
      : 'rgba(255, 168, 92, 0.68)';

  const pecSway = Math.sin(elapsedSec * 4.2 + fish.phase) * 0.2;
  ctx.fillStyle = finColor;
  ctx.beginPath();
  ctx.ellipse(s * 0.15, -s * 0.42, s * 0.46, s * 0.18, -0.55 + pecSway, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s * 0.15, s * 0.42, s * 0.46, s * 0.18, 0.55 - pecSway, 0, Math.PI * 2);
  ctx.fill();

  // 飘逸双叶纱尾鳍
  ctx.fillStyle = finColor;
  ctx.beginPath();
  ctx.moveTo(-s * 0.82, midWag * 0.55);
  ctx.quadraticCurveTo(-s * 1.48, finWag - s * 0.52, -s * 2.02, finWag - s * 0.34);
  ctx.quadraticCurveTo(-s * 1.62, finWag * 0.8, -s * 1.56, finWag * 0.85);
  ctx.quadraticCurveTo(-s * 1.62, finWag * 0.9, -s * 2.02, finWag + s * 0.34);
  ctx.quadraticCurveTo(-s * 1.48, finWag + s * 0.52, -s * 0.82, midWag * 0.55);
  ctx.closePath();
  ctx.fill();

  // 鱼身主体渐变
  const bodyGrad = ctx.createLinearGradient(s * 0.95, 0, -s * 1.0, 0);
  if (fish.variant === 'orange') {
    bodyGrad.addColorStop(0, '#ff9f4d');
    bodyGrad.addColorStop(0.45, '#f24b24');
    bodyGrad.addColorStop(1, '#c92a14');
  } else if (fish.variant === 'gold') {
    bodyGrad.addColorStop(0, '#fef08a');
    bodyGrad.addColorStop(0.45, '#f59e0b');
    bodyGrad.addColorStop(1, '#d97706');
  } else {
    bodyGrad.addColorStop(0, '#fff7ed');
    bodyGrad.addColorStop(0.6, '#f8fafc');
    bodyGrad.addColorStop(1, '#e2e8f0');
  }

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.98, 0);
  ctx.bezierCurveTo(s * 0.85, -s * 0.44, -s * 0.1, -s * 0.38, -s * 0.98, midWag * 0.62);
  ctx.bezierCurveTo(-s * 0.1, s * 0.38, s * 0.85, s * 0.44, s * 0.98, 0);
  ctx.closePath();
  ctx.fill();

  // 红白锦鲤斑纹
  if (fish.variant === 'calico') {
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.ellipse(s * 0.45, -s * 0.04, s * 0.3, s * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-s * 0.22, midWag * 0.2 + s * 0.05, s * 0.26, s * 0.16, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 背脊柔和反光
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = Math.max(1.2, s * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.65, 0);
  ctx.quadraticCurveTo(0, midWag * 0.15, -s * 0.65, midWag * 0.42);
  ctx.stroke();

  // 鱼眼细节
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(s * 0.68, -s * 0.19, Math.max(1.2, s * 0.085), 0, Math.PI * 2);
  ctx.arc(s * 0.68, s * 0.19, Math.max(1.2, s * 0.085), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
};

/** 绘制漂浮的荷叶与睡莲（带水下柔和阴影、叶脉与昼夜光照适应） */
const drawLotusPad = (
  ctx: CanvasRenderingContext2D,
  pad: LotusPadData,
  width: number,
  height: number,
  elapsedSec: number,
  scaleFactor: number,
  timeMode: TimeMode
) => {
  const swayX = Math.sin(elapsedSec * 0.65 + pad.phase) * 4 + pad.driftX;
  const swayY = Math.cos(elapsedSec * 0.55 + pad.phase) * 3 + pad.driftY;
  const rot = pad.rotation + Math.sin(elapsedSec * 0.35 + pad.phase) * 0.05;
  const px = pad.nx * width + swayX;
  const py = pad.ny * height + swayY;
  const r = pad.radius * scaleFactor;

  // 1. 荷叶水下投影
  ctx.save();
  ctx.translate(px + 6 * scaleFactor, py + 9 * scaleFactor);
  ctx.rotate(rot);
  ctx.fillStyle = timeMode === 'night' ? 'rgba(2, 8, 18, 0.46)' : 'rgba(6, 30, 38, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, pad.notchAngle * 0.5, Math.PI * 2 - pad.notchAngle * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. 荷叶本体
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(rot);

  const grad = ctx.createRadialGradient(-r * 0.22, -r * 0.22, r * 0.08, 0, 0, r * 1.05);
  if (timeMode === 'day') {
    grad.addColorStop(0, 'rgba(92, 178, 108, 0.92)');
    grad.addColorStop(0.65, 'rgba(42, 128, 72, 0.92)');
    grad.addColorStop(1, 'rgba(22, 82, 48, 0.92)');
  } else if (timeMode === 'dusk') {
    grad.addColorStop(0, 'rgba(116, 134, 82, 0.88)');
    grad.addColorStop(0.65, 'rgba(54, 84, 58, 0.9)');
    grad.addColorStop(1, 'rgba(28, 46, 38, 0.92)');
  } else {
    grad.addColorStop(0, 'rgba(48, 92, 84, 0.86)');
    grad.addColorStop(0.65, 'rgba(20, 52, 54, 0.9)');
    grad.addColorStop(1, 'rgba(10, 26, 32, 0.92)');
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, pad.notchAngle * 0.5, Math.PI * 2 - pad.notchAngle * 0.5);
  ctx.closePath();
  ctx.fill();

  // 辐射叶脉
  ctx.strokeStyle =
    timeMode === 'night'
      ? 'rgba(148, 210, 198, 0.18)'
      : 'rgba(218, 252, 210, 0.26)';
  ctx.lineWidth = Math.max(0.8, scaleFactor * 0.9);
  for (let i = 0; i < 9; i++) {
    const a = pad.notchAngle * 0.7 + ((Math.PI * 2 - pad.notchAngle * 1.4) * i) / 8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
    ctx.stroke();
  }

  // 叶缘轻盈高光
  ctx.strokeStyle =
    timeMode === 'night'
      ? 'rgba(186, 230, 253, 0.2)'
      : timeMode === 'dusk'
      ? 'rgba(253, 186, 116, 0.28)'
      : 'rgba(236, 253, 245, 0.36)';
  ctx.lineWidth = Math.max(1, scaleFactor * 1.2);
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, pad.notchAngle * 0.55, Math.PI * 2 - pad.notchAngle * 0.55);
  ctx.stroke();

  // 盛开的睡莲花朵
  if (pad.hasFlower) {
    const fr = r * 0.36;
    const petalCount = 8;
    for (let layer = 0; layer < 2; layer++) {
      const layerRadius = layer === 0 ? fr : fr * 0.7;
      const offset = layer === 0 ? 0 : Math.PI / petalCount;
      for (let p = 0; p < petalCount; p++) {
        const angle = (p * Math.PI * 2) / petalCount + offset;
        ctx.save();
        ctx.translate(-r * 0.16, -r * 0.14);
        ctx.rotate(angle);
        ctx.fillStyle =
          pad.flowerColor === 'pink'
            ? layer === 0
              ? timeMode === 'night'
                ? 'rgba(216, 132, 168, 0.88)'
                : 'rgba(251, 182, 206, 0.96)'
              : timeMode === 'night'
              ? 'rgba(244, 198, 218, 0.9)'
              : 'rgba(255, 241, 242, 0.96)'
            : layer === 0
            ? timeMode === 'night'
              ? 'rgba(203, 213, 225, 0.86)'
              : 'rgba(254, 243, 199, 0.96)'
            : 'rgba(255, 251, 235, 0.98)';
        ctx.beginPath();
        ctx.ellipse(layerRadius * 0.55, 0, layerRadius * 0.62, layerRadius * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    // 金黄花蕊
    ctx.fillStyle = timeMode === 'night' ? '#fde047' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(-r * 0.16, -r * 0.14, fr * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
};

/** 预渲染静态湖底缓存（沙床渐变 + 鹅卵石与青苔阴影），避免每帧重复计算径向渐变 */
export const renderStaticPondBed = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: UnderwaterSceneData
) => {
  const bedGrad = ctx.createLinearGradient(0, 0, 0, height);
  bedGrad.addColorStop(0, '#0a2536');
  bedGrad.addColorStop(0.45, '#123e4e');
  bedGrad.addColorStop(1, '#1d4f58');
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, 0, width, height);

  const scaleFactor = Math.max(0.65, Math.min(1.2, width / 1150));

  for (const stone of scene.stones) {
    const sx = stone.nx * width;
    const sy = stone.ny * height;
    const rx = stone.rx * scaleFactor;
    const ry = stone.ry * scaleFactor;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(stone.rotation);

    ctx.fillStyle = 'rgba(5, 18, 26, 0.42)';
    ctx.beginPath();
    ctx.ellipse(rx * 0.12, ry * 0.22, rx * 1.06, ry * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();

    const stoneGrad = ctx.createRadialGradient(-rx * 0.28, -ry * 0.3, rx * 0.1, 0, 0, rx * 1.15);
    stoneGrad.addColorStop(0, stone.highlightColor);
    stoneGrad.addColorStop(0.55, stone.baseColor);
    stoneGrad.addColorStop(1, stone.shadowColor);

    ctx.fillStyle = stoneGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    if (stone.hasMoss) {
      ctx.fillStyle = 'rgba(42, 112, 74, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.18, -ry * 0.18, rx * 0.56, ry * 0.44, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
};

/** 每帧渲染离屏水下画布：复用静态湖底缓存 → 摆动水草 → 金鱼 → 上升气泡 */
export const renderUnderwaterCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedSec: number,
  dt: number,
  scene: UnderwaterSceneData,
  staticBedCanvas?: HTMLCanvasElement | null
) => {
  // 1. 优先复用预渲染的静态湖底缓存（避免每帧重绘 15 个径向渐变鹅卵石）
  if (staticBedCanvas && staticBedCanvas.width === width && staticBedCanvas.height === height) {
    ctx.drawImage(staticBedCanvas, 0, 0);
  } else {
    renderStaticPondBed(ctx, width, height, scene);
  }

  const scaleFactor = Math.max(0.65, Math.min(1.2, width / 1150));

  // 2. 随水流柔顺摆动的成簇水草
  for (const cluster of scene.weeds) {
    const baseX = cluster.nx * width;
    const baseY = cluster.ny * height;

    for (const blade of cluster.blades) {
      const len = blade.length * scaleFactor;
      const w = blade.width * scaleFactor;
      const sway1 = Math.sin(elapsedSec * 1.35 + blade.phase) * blade.swayAmp * scaleFactor;
      const sway2 = Math.cos(elapsedSec * 0.9 + blade.phase * 1.4) * (blade.swayAmp * 0.45) * scaleFactor;

      const tipX = baseX + Math.sin(blade.angleOffset) * len * 0.6 + sway1 + sway2;
      const tipY = baseY - Math.cos(blade.angleOffset) * len;
      const ctrlX = baseX + Math.sin(blade.angleOffset) * len * 0.28 + sway1 * 0.48;
      const ctrlY = baseY - Math.cos(blade.angleOffset) * len * 0.52;

      ctx.fillStyle = blade.color;
      ctx.beginPath();
      ctx.moveTo(baseX - w * 0.5, baseY);
      ctx.quadraticCurveTo(ctrlX - w * 0.35, ctrlY, tipX, tipY);
      ctx.quadraticCurveTo(ctrlX + w * 0.35, ctrlY, baseX + w * 0.5, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 4. 更新并绘制水中游动的锦鲤金鱼
  for (const fish of scene.fishes) {
    fish.boost = Math.max(0, fish.boost - dt * 1.25);
    const currentSpeed = fish.baseSpeed * (1.0 + fish.boost * 2.4);

    fish.angle +=
      Math.sin(elapsedSec * fish.turnSpeed + fish.phase) * 0.42 * dt +
      Math.cos(elapsedSec * 0.24 + fish.phase * 1.6) * 0.25 * dt;

    let vx = Math.cos(fish.angle);
    let vy = Math.sin(fish.angle);
    if (fish.x < 0.08) vx += 1.8 * dt;
    if (fish.x > 0.92) vx -= 1.8 * dt;
    if (fish.y < 0.22) vy += 1.8 * dt;
    if (fish.y > 0.9) vy -= 1.8 * dt;

    fish.angle = Math.atan2(vy, vx);
    const aspect = width / Math.max(height, 1);
    fish.x = Math.max(
      0.04,
      Math.min(0.96, fish.x + (Math.cos(fish.angle) * currentSpeed * dt) / Math.max(aspect * 0.65, 0.7))
    );
    fish.y = Math.max(0.18, Math.min(0.94, fish.y + Math.sin(fish.angle) * currentSpeed * dt));

    drawGoldfish(ctx, fish, width, height, elapsedSec);
  }

  // 5. 上升的柔和微气泡
  for (const b of scene.bubbles) {
    b.y -= b.speed * dt;
    if (b.y < 0.14) {
      b.y = 0.96;
      b.x = (b.x + 0.17) % 0.88 + 0.06;
    }
    const bx = (b.x + Math.sin(elapsedSec * 1.4 + b.phase) * 0.008) * width;
    const by = b.y * height;
    const br = b.radius * scaleFactor;
    ctx.strokeStyle = `rgba(224, 247, 255, ${b.alpha})`;
    ctx.lineWidth = Math.max(0.8, scaleFactor * 0.8);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 255, 255, ${b.alpha * 0.7})`;
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
};

/**
 * 渲染覆盖在 WebGL 水面之上的轻量氛围层：
 * - 边角漂浮荷叶与睡莲（带水下阴影与随波轻摇）
 * - 昼夜氛围粒子（日间花粉 / 黄昏暖光尘 / 夜间萤火虫与水面微光）
 */
export const renderSurfaceOverlayCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedSec: number,
  dt: number,
  scene: UnderwaterSceneData,
  timeMode: TimeMode
) => {
  ctx.clearRect(0, 0, width, height);
  const scaleFactor = Math.max(0.68, Math.min(1.18, width / 1280));

  // 1. 荷叶与睡莲
  for (const pad of scene.lotusPads) {
    // 荷叶漂移回弹阻尼
    pad.driftX *= Math.pow(0.18, dt);
    pad.driftY *= Math.pow(0.18, dt);
    drawLotusPad(ctx, pad, width, height, elapsedSec, scaleFactor, timeMode);
  }

  // 2. 氛围粒子（使用双层半透明同心圆代替每帧创建 24 个径向渐变，显著降低开销）
  const baseRgb =
    timeMode === 'night'
      ? '217, 255, 138' // 萤火虫黄绿微光
      : timeMode === 'dusk'
      ? '255, 206, 130' // 黄昏暖光尘
      : '255, 251, 224'; // 日间花粉微光

  for (const p of scene.particles) {
    p.x += (p.vx + Math.sin(elapsedSec * 0.45 + p.phase) * 0.004) * dt;
    p.y += (p.vy + Math.cos(elapsedSec * 0.38 + p.phase) * 0.003) * dt;
    if (p.x < -0.04) p.x = 1.04;
    if (p.x > 1.04) p.x = -0.04;
    if (p.y < -0.04) p.y = 1.04;
    if (p.y > 1.04) p.y = -0.04;

    const twinkle = 0.45 + 0.55 * Math.sin(elapsedSec * p.twinkleSpeed + p.phase);
    const alpha =
      timeMode === 'night'
        ? 0.25 + twinkle * 0.7
        : timeMode === 'dusk'
        ? 0.16 + twinkle * 0.48
        : 0.12 + twinkle * 0.3;

    const px = p.x * width;
    const py = p.y * height;
    const radius = p.size * scaleFactor * (timeMode === 'night' ? 1.4 : 1.0);

    // 外圈柔光晕（低开销双圆叠加）
    ctx.fillStyle = `rgba(${baseRgb}, ${(alpha * 0.18).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, radius * 4.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(${baseRgb}, ${(alpha * 0.36).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, radius * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 粒子亮点核心
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.15).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
};
