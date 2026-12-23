import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type {
  DuckPhysics,
  DuckWakeData,
  MorphState,
  RippleData,
  TimeMode,
  WaterThemeUniforms,
} from '@/types';
import {
  DUCK_WAKE_LIFETIME,
  DUCK_WAKE_STEP_PX,
  MAX_DUCK_WAKES,
  MAX_RIPPLES,
  WATER_THEMES,
} from '@/constants/waterThemes';
import { lerp, lerpVec3Into } from '@/lib/lerp';
import {
  FRAGMENT_SHADER_SRC,
  VERTEX_SHADER_SRC,
} from '@/shaders/waterShaders';
import {
  createUnderwaterScene,
  renderStaticPondBed,
  renderSurfaceOverlayCanvas,
  renderUnderwaterCanvas,
} from '@/scene/underwaterScene';

export interface LakeEngineParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  duckWrapperRef: RefObject<HTMLDivElement | null>;
  duckVisualRef: RefObject<HTMLDivElement | null>;
  duckPhysicsRef: RefObject<DuckPhysics>;
  morphState: MorphState;
  timeMode: TimeMode;
}

export interface LakeEngine {
  /** 向湖面注入一条点击扩散波纹 */
  spawnRipple: (clientX: number, clientY: number, strength?: number) => void;
}

/**
 * 湖面渲染引擎：
 * - 底层：WebGL 真实物理湖面着色器（失败自动降级 Canvas 2D），折射离屏水下生态画布
 * - 顶层：轻量 2D 氛围叠加层（漂浮荷叶睡莲 + 昼夜微粒/萤火虫）
 * - 物理：驱动小黄鸭自主游动、压弯倾角与 V 形尾流涟漪
 */
export const useLakeEngine = (params: LakeEngineParams): LakeEngine => {
  const {
    canvasRef,
    overlayCanvasRef,
    duckWrapperRef,
    duckVisualRef,
    duckPhysicsRef,
    morphState,
    timeMode,
  } = params;

  const morphStateRef = useRef<MorphState>(morphState);
  const targetModeRef = useRef<TimeMode>(timeMode);
  const startTimeRef = useRef<number>(performance.now() * 0.001);
  const ripplesRef = useRef<RippleData[]>([]);
  const duckWakesRef = useRef<DuckWakeData[]>([]);
  const lastWakePosRef = useRef<{ x: number; y: number } | null>(null);
  const underwaterSceneRef = useRef<ReturnType<typeof createUnderwaterScene> | null>(null);

  const currentUniformsRef = useRef<WaterThemeUniforms | null>(null);
  if (!currentUniformsRef.current) {
    const initialTheme = WATER_THEMES[timeMode];
    currentUniformsRef.current = {
      ...initialTheme,
      deepColor: [...initialTheme.deepColor],
      shallowColor: [...initialTheme.shallowColor],
      skyColor: [...initialTheme.skyColor],
      horizonColor: [...initialTheme.horizonColor],
      sunColor: [...initialTheme.sunColor],
      sparkleColor: [...initialTheme.sparkleColor],
      sunDir: [...initialTheme.sunDir],
      underwaterTint: [...initialTheme.underwaterTint],
      particleColor: [...initialTheme.particleColor],
    };
  }

  // 必须使用 useLayoutEffect 同步：确保点击小黄鸭展开弹窗的同一帧，rAF 不会用 swimming 旧坐标覆写 style.left/top
  useLayoutEffect(() => {
    morphStateRef.current = morphState;
  }, [morphState]);

  useEffect(() => {
    targetModeRef.current = timeMode;
  }, [timeMode]);

  const spawnRipple = useCallback((clientX: number, clientY: number, strength = 1.0) => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const nowSec = performance.now() * 0.001 - startTimeRef.current;

    const u = clientX / w;
    const v = 1.0 - clientY / h;

    ripplesRef.current.push({ u, v, startTime: nowSec, strength });
    if (ripplesRef.current.length > MAX_RIPPLES) {
      ripplesRef.current.shift();
    }

    const scene = underwaterSceneRef.current;
    if (!scene) return;

    // 较强点击时，惊扰附近金鱼并轻轻推开附近荷叶
    if (strength >= 0.65) {
      const clickNx = clientX / w;
      const clickNy = clientY / h;

      for (const fish of scene.fishes) {
        const dx = fish.x - clickNx;
        const dy = fish.y - clickNy;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.24 && dist > 0.001) {
          fish.angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.45;
          fish.boost = Math.min(1.0, fish.boost + (1.0 - dist / 0.24) * 1.0);
        }
      }

      for (const pad of scene.lotusPads) {
        const dx = pad.nx - clickNx;
        const dy = pad.ny - clickNy;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.22 && dist > 0.001) {
          const push = (1.0 - dist / 0.22) * 14 * strength;
          pad.driftX += (dx / dist) * push;
          pad.driftY += (dy / dist) * push;
        }
      }
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const overlayCanvas = overlayCanvasRef.current;
    const overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;

    if (!underwaterSceneRef.current) {
      underwaterSceneRef.current = createUnderwaterScene();
    }
    const underwaterScene = underwaterSceneRef.current;

    const underwaterCanvas = document.createElement('canvas');
    const underwaterCtx = underwaterCanvas.getContext('2d');
    const staticBedCanvas = document.createElement('canvas');
    const staticBedCtx = staticBedCanvas.getContext('2d');

    let animationFrameId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastFrameTime = performance.now();
    let frameCount = 0;
    let textureAllocated = false;
    let isPaused = document.hidden;

    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vertexBuffer: WebGLBuffer | null = null;
    let vertexShader: WebGLShader | null = null;
    let fragmentShader: WebGLShader | null = null;
    let underwaterTexture: WebGLTexture | null = null;
    let uniforms: Record<string, WebGLUniformLocation | null> = {};
    let useWebGL = false;

    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
      });

      if (gl) {
        const compileShader = (type: number, src: string) => {
          if (!gl) return null;
          const shader = gl.createShader(type);
          if (!shader) return null;
          gl.shaderSource(shader, src);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            gl.deleteShader(shader);
            return null;
          }
          return shader;
        };

        const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
        const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
        vertexShader = vs;
        fragmentShader = fs;

        if (vs && fs) {
          const prog = gl.createProgram();
          if (prog) {
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
              program = prog;
              useWebGL = true;

              vertexBuffer = gl.createBuffer();
              gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
              gl.bufferData(
                gl.ARRAY_BUFFER,
                new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
                gl.STATIC_DRAW
              );

              const posLoc = gl.getAttribLocation(prog, 'a_position');
              gl.enableVertexAttribArray(posLoc);
              gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

              uniforms = {
                u_resolution: gl.getUniformLocation(prog, 'u_resolution'),
                u_viewportSize: gl.getUniformLocation(prog, 'u_viewportSize'),
                u_time: gl.getUniformLocation(prog, 'u_time'),
                u_deepColor: gl.getUniformLocation(prog, 'u_deepColor'),
                u_shallowColor: gl.getUniformLocation(prog, 'u_shallowColor'),
                u_skyColor: gl.getUniformLocation(prog, 'u_skyColor'),
                u_horizonColor: gl.getUniformLocation(prog, 'u_horizonColor'),
                u_sunColor: gl.getUniformLocation(prog, 'u_sunColor'),
                u_sparkleColor: gl.getUniformLocation(prog, 'u_sparkleColor'),
                u_sunDir: gl.getUniformLocation(prog, 'u_sunDir'),
                u_causticsStrength: gl.getUniformLocation(prog, 'u_causticsStrength'),
                u_starStrength: gl.getUniformLocation(prog, 'u_starStrength'),
                u_glitterSharpness: gl.getUniformLocation(prog, 'u_glitterSharpness'),
                u_underwaterVisibility: gl.getUniformLocation(prog, 'u_underwaterVisibility'),
                u_underwaterTint: gl.getUniformLocation(prog, 'u_underwaterTint'),
                u_underwaterTex: gl.getUniformLocation(prog, 'u_underwaterTex'),
                u_ripples:
                  gl.getUniformLocation(prog, 'u_ripples[0]') ||
                  gl.getUniformLocation(prog, 'u_ripples'),
                u_duckWakes:
                  gl.getUniformLocation(prog, 'u_duckWakes[0]') ||
                  gl.getUniformLocation(prog, 'u_duckWakes'),
              };

              underwaterTexture = gl.createTexture();
              gl.bindTexture(gl.TEXTURE_2D, underwaterTexture);
              gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            }
          }
        }
      }
    } catch {
      useWebGL = false;
    }

    const ctx2d = !useWebGL ? canvas.getContext('2d') : null;
    const rippleUniformArray = new Float32Array(MAX_RIPPLES * 4);
    const duckWakeUniformArray = new Float32Array(MAX_DUCK_WAKES * 4);

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      // 限制 DPR <= 1.5：高分屏像素填充量下降 ~44%，画面依然清晰流畅
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (overlayCanvas) {
        overlayCanvas.width = Math.floor(width * dpr);
        overlayCanvas.height = Math.floor(height * dpr);
        overlayCanvas.style.width = `${width}px`;
        overlayCanvas.style.height = `${height}px`;
        if (overlayCtx) {
          overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }

      // 离屏水下层经折射与焦散柔化后无需超高分辨率，限制宽度 <= 960px 可大幅降低 CPU 与纹理上传开销
      const uwScale = Math.min(1, 960 / Math.max(width, 1));
      const uwW = Math.max(320, Math.floor(width * uwScale));
      const uwH = Math.max(200, Math.floor(height * uwScale));
      underwaterCanvas.width = uwW;
      underwaterCanvas.height = uwH;
      staticBedCanvas.width = uwW;
      staticBedCanvas.height = uwH;
      textureAllocated = false;

      if (staticBedCtx) {
        renderStaticPondBed(staticBedCtx, uwW, uwH, underwaterScene);
      }

      if (useWebGL && gl) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      } else if (ctx2d) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const margin = 84;
      duckPhysicsRef.current.x = Math.min(
        Math.max(duckPhysicsRef.current.x, margin),
        Math.max(margin, width - margin)
      );
      duckPhysicsRef.current.y = Math.min(
        Math.max(duckPhysicsRef.current.y, margin),
        Math.max(margin, height - margin)
      );
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const render = (nowMs: number) => {
      if (isPaused) {
        animationFrameId = 0;
        return;
      }

      const dt = Math.min((nowMs - lastFrameTime) * 0.001, 0.05);
      lastFrameTime = nowMs;
      const elapsedSec = nowMs * 0.001 - startTimeRef.current;
      frameCount += 1;

      // 1. 昼夜光影参数原地线性插值（每帧零数组分配，避免 GC 抖动）
      const target = WATER_THEMES[targetModeRef.current];
      const cur = currentUniformsRef.current as WaterThemeUniforms;
      const blend = 1.0 - Math.exp(-dt * 3.1);

      lerpVec3Into(cur.deepColor, target.deepColor, blend);
      lerpVec3Into(cur.shallowColor, target.shallowColor, blend);
      lerpVec3Into(cur.skyColor, target.skyColor, blend);
      lerpVec3Into(cur.horizonColor, target.horizonColor, blend);
      lerpVec3Into(cur.sunColor, target.sunColor, blend);
      lerpVec3Into(cur.sparkleColor, target.sparkleColor, blend);
      lerpVec3Into(cur.sunDir, target.sunDir, blend);
      cur.causticsStrength = lerp(cur.causticsStrength, target.causticsStrength, blend);
      cur.starStrength = lerp(cur.starStrength, target.starStrength, blend);
      cur.glitterSharpness = lerp(cur.glitterSharpness, target.glitterSharpness, blend);
      cur.underwaterVisibility = lerp(cur.underwaterVisibility, target.underwaterVisibility, blend);
      lerpVec3Into(cur.underwaterTint, target.underwaterTint, blend);

      // 2. 弹窗展开时降低水下离屏层刷新频率至约 30fps，节省后台 GPU/CPU 消耗
      const isModalOpen =
        morphStateRef.current === 'open' || morphStateRef.current === 'menu';
      const shouldUpdateUnderwater = !textureAllocated || !isModalOpen || frameCount % 2 === 0;

      if (underwaterCtx && shouldUpdateUnderwater) {
        renderUnderwaterCanvas(
          underwaterCtx,
          underwaterCanvas.width,
          underwaterCanvas.height,
          elapsedSec,
          isModalOpen ? dt * 2 : dt,
          underwaterScene,
          staticBedCanvas
        );
      }

      // 3. 清理过期涟漪并打包点击波纹与小黄鸭尾流 Uniform 数组
      const activeRipples = ripplesRef.current;
      for (let i = activeRipples.length - 1; i >= 0; i--) {
        if (elapsedSec - activeRipples[i].startTime > 5.8) {
          activeRipples.splice(i, 1);
        }
      }

      for (let i = 0; i < MAX_RIPPLES; i++) {
        const idx = i * 4;
        if (i < activeRipples.length) {
          const r = activeRipples[i];
          rippleUniformArray[idx] = r.u;
          rippleUniformArray[idx + 1] = r.v;
          rippleUniformArray[idx + 2] = elapsedSec - r.startTime;
          rippleUniformArray[idx + 3] = r.strength;
        } else {
          rippleUniformArray[idx] = 0;
          rippleUniformArray[idx + 1] = 0;
          rippleUniformArray[idx + 2] = -1.0;
          rippleUniformArray[idx + 3] = 0;
        }
      }

      const activeWakes = duckWakesRef.current;
      for (let i = activeWakes.length - 1; i >= 0; i--) {
        if (elapsedSec - activeWakes[i].startTime > DUCK_WAKE_LIFETIME) {
          activeWakes.splice(i, 1);
        }
      }

      for (let i = 0; i < MAX_DUCK_WAKES; i++) {
        const idx = i * 4;
        if (i < activeWakes.length) {
          const wk = activeWakes[i];
          duckWakeUniformArray[idx] = wk.u;
          duckWakeUniformArray[idx + 1] = wk.v;
          duckWakeUniformArray[idx + 2] = elapsedSec - wk.startTime;
          duckWakeUniformArray[idx + 3] = wk.strength;
        } else {
          duckWakeUniformArray[idx] = 0;
          duckWakeUniformArray[idx + 1] = 0;
          duckWakeUniformArray[idx + 2] = -1.0;
          duckWakeUniformArray[idx + 3] = 0;
        }
      }

      // 4. 渲染 WebGL 湖面（或 2D 优雅降级）
      if (useWebGL && gl && program) {
        gl.useProgram(program);

        if (underwaterTexture) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, underwaterTexture);
          if (shouldUpdateUnderwater) {
            if (!textureAllocated) {
              gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RGBA,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                underwaterCanvas
              );
              textureAllocated = true;
            } else {
              // 原地更新纹理像素，避免每帧重新分配 GPU 纹理内存
              gl.texSubImage2D(
                gl.TEXTURE_2D,
                0,
                0,
                0,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                underwaterCanvas
              );
            }
          }
          gl.uniform1i(uniforms.u_underwaterTex, 0);
        }

        gl.uniform2f(
          uniforms.u_resolution,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight
        );
        gl.uniform2f(uniforms.u_viewportSize, Math.max(width, 1), Math.max(height, 1));
        gl.uniform1f(uniforms.u_time, elapsedSec);
        gl.uniform3fv(uniforms.u_deepColor, cur.deepColor);
        gl.uniform3fv(uniforms.u_shallowColor, cur.shallowColor);
        gl.uniform3fv(uniforms.u_skyColor, cur.skyColor);
        gl.uniform3fv(uniforms.u_horizonColor, cur.horizonColor);
        gl.uniform3fv(uniforms.u_sunColor, cur.sunColor);
        gl.uniform3fv(uniforms.u_sparkleColor, cur.sparkleColor);
        gl.uniform3fv(uniforms.u_sunDir, cur.sunDir);
        gl.uniform1f(uniforms.u_causticsStrength, cur.causticsStrength);
        gl.uniform1f(uniforms.u_starStrength, cur.starStrength);
        gl.uniform1f(uniforms.u_glitterSharpness, cur.glitterSharpness);
        gl.uniform1f(uniforms.u_underwaterVisibility, cur.underwaterVisibility);
        gl.uniform3fv(uniforms.u_underwaterTint, cur.underwaterTint);
        if (uniforms.u_ripples) {
          gl.uniform4fv(uniforms.u_ripples, rippleUniformArray);
        }
        if (uniforms.u_duckWakes) {
          gl.uniform4fv(uniforms.u_duckWakes, duckWakeUniformArray);
        }

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        ctx2d.drawImage(underwaterCanvas, 0, 0, width, height);

        const toRgba = (c: [number, number, number], a: number) =>
          `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a})`;
        const grad = ctx2d.createLinearGradient(0, 0, 0, height);
        grad.addColorStop(0, toRgba(cur.horizonColor, 0.72));
        grad.addColorStop(0.45, toRgba(cur.shallowColor, 0.42));
        grad.addColorStop(1, toRgba(cur.deepColor, 0.35));
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, width, height);

        activeRipples.forEach((r) => {
          const age = elapsedSec - r.startTime;
          const radius = age * 95;
          const alpha = Math.max(0, (1 - age / 4.8) * 0.55 * r.strength);
          ctx2d.beginPath();
          ctx2d.ellipse(r.u * width, (1 - r.v) * height, radius, radius * 0.72, 0, 0, Math.PI * 2);
          ctx2d.strokeStyle = `rgba(255,255,255,${alpha})`;
          ctx2d.lineWidth = 1.6;
          ctx2d.stroke();
        });

        // 2D 降级模式同步绘制小黄鸭身后的精致椭圆小涟漪串
        activeWakes.forEach((wk) => {
          const age = elapsedSec - wk.startTime;
          const rx = 5.5 + age * 10.5;
          const ry = rx / 2.2;
          const fadeIn = Math.min(1, age / 0.2);
          const fadeOut = Math.exp(-age * 0.72) * Math.max(0, 1 - Math.max(0, age - 2.6) / 1.0);
          const alpha = fadeIn * fadeOut * 0.45 * wk.strength;
          if (alpha <= 0.005) return;
          ctx2d.beginPath();
          ctx2d.ellipse(wk.u * width, (1 - wk.v) * height, rx, ry, 0, 0, Math.PI * 2);
          ctx2d.strokeStyle = `rgba(255,255,255,${alpha})`;
          ctx2d.lineWidth = 1.1;
          ctx2d.stroke();
        });
      }

      // 5. 绘制顶层荷叶睡莲与昼夜氛围微粒（萤火虫 / 暖光尘 / 花粉）
      if (overlayCtx) {
        renderSurfaceOverlayCanvas(
          overlayCtx,
          width,
          height,
          elapsedSec,
          dt,
          underwaterScene,
          targetModeRef.current
        );
      }

      // 6. 更新小黄鸭自主游动物理（平滑压弯倾角 + 双侧 V 形尾流）
      if (morphStateRef.current === 'swimming') {
        const duck = duckPhysicsRef.current;
        const margin = 104;
        const prevAngle = duck.angle;
        const speed = 0.7 + duck.curiosity * 0.25;
        duck.curiosity = Math.max(0, duck.curiosity - dt * 0.8);

        duck.angle += Math.sin(elapsedSec * 0.62) * 0.011 + Math.cos(elapsedSec * 0.31) * 0.008;

        let steerX = Math.cos(duck.angle);
        let steerY = Math.sin(duck.angle);

        if (duck.x < margin) steerX += 0.09;
        if (duck.x > width - margin) steerX -= 0.09;
        if (duck.y < margin) steerY += 0.09;
        if (duck.y > height - margin) steerY -= 0.09;

        duck.angle = Math.atan2(steerY, steerX);
        const turnDelta = duck.angle - prevAngle;
        duck.bankAngle = lerp(duck.bankAngle, Math.max(-4.5, Math.min(4.5, turnDelta * 45)), 0.08);

        duck.vx = Math.cos(duck.angle) * speed;
        duck.vy = Math.sin(duck.angle) * speed;

        duck.x = Math.max(64, Math.min(width - 64, duck.x + duck.vx));
        duck.y = Math.max(64, Math.min(height - 64, duck.y + duck.vy));

        if (duck.vx > 0.06) duck.facingRight = true;
        else if (duck.vx < -0.06) duck.facingRight = false;

        if (duckWrapperRef.current) {
          duckWrapperRef.current.style.left = `${duck.x}px`;
          duckWrapperRef.current.style.top = `${duck.y}px`;
        }

        if (duckVisualRef.current) {
          const bobY = Math.sin(elapsedSec * 2.7) * 3.4;
          const tilt = Math.sin(elapsedSec * 2.0) * 2.4 + duck.bankAngle;
          const flipX = duck.facingRight ? 1 : -1;
          duckVisualRef.current.style.transform = `translateY(${bobY.toFixed(2)}px) scaleX(${flipX}) rotate(${tilt.toFixed(2)}deg)`;
        }

        // 小黄鸭身后按移动距离连续留下一串精致小涟漪（独立于点击扩散波纹）
        const wakeX = duck.x - Math.cos(duck.angle) * 18;
        const wakeY = duck.y + 27 - Math.sin(duck.angle) * 6;
        const prevWake = lastWakePosRef.current;
        const distFromLast = prevWake
          ? Math.hypot(wakeX - prevWake.x, wakeY - prevWake.y)
          : Infinity;

        if (distFromLast >= DUCK_WAKE_STEP_PX || elapsedSec - duck.lastWakeTime > 0.38) {
          duck.lastWakeTime = elapsedSec;
          lastWakePosRef.current = { x: wakeX, y: wakeY };

          const wakeStrength = 0.88 + Math.min(0.2, duck.curiosity * 0.2);
          activeWakes.push({
            u: wakeX / Math.max(width, 1),
            v: 1.0 - wakeY / Math.max(height, 1),
            startTime: elapsedSec,
            strength: wakeStrength,
          });
          if (activeWakes.length > MAX_DUCK_WAKES) {
            activeWakes.shift();
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    // 标签页切到后台时自动暂停 rAF 循环，恢复时重置帧间隔，后台零 CPU/GPU 占用
    const handleVisibilityChange = () => {
      isPaused = document.hidden;
      if (!isPaused && !animationFrameId) {
        lastFrameTime = performance.now();
        animationFrameId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!isPaused) {
      animationFrameId = requestAnimationFrame(render);
    }

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      // 彻底释放 WebGL 显存与离屏画布内存
      if (gl) {
        if (underwaterTexture) gl.deleteTexture(underwaterTexture);
        if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
        if (program) gl.deleteProgram(program);
        if (vertexShader) gl.deleteShader(vertexShader);
        if (fragmentShader) gl.deleteShader(fragmentShader);
      }
      underwaterCanvas.width = 0;
      underwaterCanvas.height = 0;
      staticBedCanvas.width = 0;
      staticBedCanvas.height = 0;
    };
  }, [spawnRipple, canvasRef, overlayCanvasRef, duckWrapperRef, duckVisualRef, duckPhysicsRef]);

  return { spawnRipple };
};
