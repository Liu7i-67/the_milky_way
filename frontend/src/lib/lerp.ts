/** 标量线性插值 */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 三维向量线性插值（返回新数组） */
export const lerpVec3 = (
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** 原地三维向量线性插值（高频 rAF 循环零分配，避免 GC 抖动） */
export const lerpVec3Into = (
  out: [number, number, number],
  target: [number, number, number],
  t: number
): void => {
  out[0] += (target[0] - out[0]) * t;
  out[1] += (target[1] - out[1]) * t;
  out[2] += (target[2] - out[2]) * t;
};

/** 数值钳制到指定区间 */
export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));
