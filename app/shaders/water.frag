#include <flutter/runtime_effect.glsl>

// ============================================================================
// 真实物理湖面片段着色器（1:1 复刻 frontend/src/shaders/waterShaders.ts）
// 解析法线多向旋转涌浪 + 五次平滑噪声 + 双层 Voronoi 焦散 + 24 路物理涟漪
// + 16 路小黄鸭尾流涟漪 + 菲涅尔反射 + 阳光/月光碎光闪烁 + 夜间星光 + 柔和色调映射
// ============================================================================

uniform vec2 u_resolution;
uniform vec2 u_viewportSize;
uniform float u_time;
uniform vec3 u_deepColor;
uniform vec3 u_shallowColor;
uniform vec3 u_skyColor;
uniform vec3 u_horizonColor;
uniform vec3 u_sunColor;
uniform vec3 u_sparkleColor;
uniform vec3 u_sunDir;
uniform float u_causticsStrength;
uniform float u_starStrength;
uniform float u_glitterSharpness;
uniform float u_underwaterVisibility;
uniform vec3 u_underwaterTint;

// 24 路点击物理涟漪 (u, v, age, strength) 与 16 路小黄鸭尾流 (u, v, age, strength)
uniform vec4 u_ripples[24];
uniform vec4 u_duckWakes[16];

// 离屏渲染的水下生态纹理（鹅卵石 + 摇曳水草 + 游动金鱼 + 上升气泡）
uniform sampler2D u_underwaterTex;

out vec4 fragColor;

// 固定旋转变换，打破噪声与焦散的 X/Y 轴对齐，防止出现横线/竖线网格伪影
vec2 rot1(vec2 p) {
  return vec2(0.80 * p.x + 0.60 * p.y, -0.60 * p.x + 0.80 * p.y);
}
vec2 rot2(vec2 p) {
  return vec2(0.54 * p.x - 0.84 * p.y, 0.84 * p.x + 0.54 * p.y);
}

// 抗移动端精度退化的无 sin 哈希函数（小系数 + 坐标折叠，兼容 FP16/FP32）
float hash21(vec2 p) {
  p = mod(p, 256.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 五次平滑插值噪声（C2 连续，杜绝三次插值在格子边界产生的折痕条纹）
float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// 柔和自然的 Voronoi 干涉焦散网格（输入已旋转坐标避免横竖规律线）
float causticPattern(vec2 p, float t) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float minDist1 = 1.0;
  float minDist2 = 1.0;

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 neighbor = vec2(float(x), float(y));
      float seed = hash21(i + neighbor);
      float phase = fract(seed * 13.7);
      vec2 point = neighbor + 0.5 + 0.40 * sin(t * 0.62 + 6.2831853 * vec2(seed, phase));
      float d = length(point - f);
      if (d < minDist1) {
        minDist2 = minDist1;
        minDist1 = d;
      } else if (d < minDist2) {
        minDist2 = d;
      }
    }
  }

  float edge = clamp(minDist2 - minDist1, 0.0, 1.0);
  return pow(1.0 - smoothstep(0.0, 0.36, edge), 2.6);
}

// 累加单层方向涌浪的高度与解析梯度（完全消除有限差分 eps 放大误差）
void addWave(vec2 p, vec2 dir, float amp, float speed, float t, inout float h, inout vec2 grad) {
  float phase = dot(p, dir) + t * speed;
  h += sin(phase) * amp;
  grad += cos(phase) * amp * dir;
}

// 计算水面高度场、解析梯度以及小黄鸭尾流波峰高光
float waterSurface(vec2 uv, float aspect, out vec2 grad, out float wakeGlow) {
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = u_time;

  float h = 0.0;
  grad = vec2(0.0);
  wakeGlow = 0.0;

  // 1. 宏观涌浪与中频交错波纹
  addWave(p, vec2(4.1, 7.3), 0.015, 1.08, t, h, grad);
  addWave(p, vec2(-5.7, 8.9), 0.012, 1.37, t, h, grad);
  addWave(p, vec2(10.3, 14.6), 0.008, -1.73, t, h, grad);
  addWave(p, vec2(-13.4, 17.8), 0.0055, 2.11, t, h, grad);

  // 2. 高频细碎微风涟漪
  addWave(p, vec2(19.7, 13.3), 0.0034, 2.43, t, h, grad);
  addWave(p, vec2(-22.1, 15.9), 0.0026, -2.79, t, h, grad);
  addWave(p, vec2(11.9, -27.4), 0.0019, 3.07, t, h, grad);
  addWave(p, vec2(-16.3, -24.8), 0.0015, -3.31, t, h, grad);

  // 3. 点击湖面产生的大范围物理同心扩散波纹（解析求导）
  for (int i = 0; i < 24; i++) {
    vec4 rp = u_ripples[i];
    if (rp.z >= 0.0 && rp.z < 5.6) {
      vec2 dVec = vec2((uv.x - rp.x) * aspect, (uv.y - rp.y) * 1.3);
      float dist = length(dVec);
      float radius = rp.z * 0.235;
      float diff = dist - radius;
      float expEnv = exp(-diff * diff * 175.0);
      float decay = exp(-rp.z * 0.72) * rp.w;
      float envelope = expEnv * decay;
      float arg = diff * 80.0 - rp.z * 5.2;
      float s = sin(arg);
      float c = cos(arg);
      h += s * envelope * 0.025;

      float dWave = (80.0 * c - 350.0 * diff * s) * envelope * 0.025;
      vec2 dir = dist > 0.0005 ? (dVec / dist) : vec2(0.0);
      grad += dir * dWave * vec2(1.0, 1.3);
    }
  }

  // 4. 小黄鸭移动时的精致小尾流（恒定逻辑像素尺度，在身后拉成一串窄尾纹）
  for (int j = 0; j < 16; j++) {
    vec4 wp = u_duckWakes[j];
    if (wp.z >= 0.0 && wp.z < 3.6) {
      vec2 dPx = (uv - wp.xy) * u_viewportSize;
      vec2 ePx = vec2(dPx.x, dPx.y * 2.2);
      if (dot(ePx, ePx) < 3600.0) {
        float dist = length(ePx);
        float age = wp.z;
        float radius = 5.5 + age * 10.5;
        float diff = dist - radius;
        float expEnv = exp(-diff * diff * 0.028);
        float fadeIn = smoothstep(0.0, 0.2, age);
        float fadeOut = exp(-age * 0.72) * (1.0 - smoothstep(2.6, 3.6, age));
        float env = expEnv * fadeIn * fadeOut * wp.w;

        float arg = diff * 0.62 - age * 2.4;
        float s = sin(arg);
        float c = cos(arg);
        h += s * env * 0.004;

        float dWave = (0.62 * c - 0.056 * diff * s) * env * 0.56;
        vec2 dir = dist > 0.001 ? (ePx / dist) : vec2(0.0);
        grad += dir * dWave * vec2(1.0, 2.2);

        float crest = max(0.0, s);
        wakeGlow += crest * crest * env * 0.48;
      }
    }
  }

  wakeGlow = min(wakeGlow, 0.92);
  return h;
}

void main() {
  // FlutterFragCoord 原点在左上角，翻转为与 WebGL 一致的左下角原点坐标系
  vec2 rawUv = FlutterFragCoord().xy / max(u_resolution.xy, vec2(1.0));
  vec2 uv = vec2(rawUv.x, 1.0 - rawUv.y);
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  // 竖屏下收敛焦散与远景缩放，避免比例过度拉伸
  float causticScale = clamp(aspect, 0.72, 1.8);

  // 透视缩放：越靠近屏幕上方（远景），波纹越细密
  float perspective = mix(0.7, 1.72, uv.y);
  vec2 sampleUv = vec2(uv.x, uv.y * perspective * 0.78);

  // 解析计算 3D 水面法线
  vec2 grad;
  float wakeGlow;
  float hC = waterSurface(uv, aspect, grad, wakeGlow);
  vec3 normal = normalize(vec3(-grad.x * 0.44, -grad.y * 0.44, 1.0));

  // 视线向量（略微俯视湖面的自然视角）
  vec3 viewDir = normalize(vec3((uv.x - 0.5) * 0.45, -(0.28 + (1.0 - uv.y) * 0.58), 0.78));

  // 菲涅尔反射系数
  float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 3.35);
  fresnel = clamp(fresnel * 0.5 + uv.y * 0.19, 0.05, 0.66);

  // 水体底色（近浅远深过渡）
  vec3 waterBase = mix(u_deepColor, u_shallowColor, clamp(1.0 - uv.y * 0.84 + hC * 3.6, 0.0, 1.0));

  // 水下生态层折射采样（ui.Image 为左上原点，采样前翻转 Y）
  vec2 refractUv = clamp(uv + normal.xy * 0.031, 0.002, 0.998);
  vec3 underwaterSample = texture(u_underwaterTex, vec2(refractUv.x, 1.0 - refractUv.y)).rgb * u_underwaterTint;

  // 双层旋转干涉焦散纹理
  if (u_causticsStrength > 0.005) {
    vec2 baseCUv = sampleUv * vec2(aspect * 5.0 / causticScale * 1.1, 7.2) + normal.xy * 0.42;
    vec2 cUv1 = rot1(baseCUv) + vec2(u_time * 0.11, -u_time * 0.07);
    vec2 cUv2 = rot2(baseCUv * 1.42) - vec2(u_time * 0.08, u_time * 0.10);
    float c1 = causticPattern(cUv1, u_time);
    float c2 = causticPattern(cUv2, u_time * 0.88);
    float caustic = c1 * 0.62 + c2 * 0.38;
    float depthFade = 1.15 - uv.y * 0.66;
    waterBase += u_shallowColor * caustic * u_causticsStrength * 0.68 * depthFade;
    underwaterSample += u_sunColor * caustic * u_causticsStrength * 0.58 * depthFade;
  }

  // 近景清澈可见水底，远景自然过渡为深水薄雾
  float depthClarity = smoothstep(0.98, 0.07, uv.y) * u_underwaterVisibility;
  waterBase = mix(waterBase, underwaterSample, depthClarity);

  // 天空与晚霞倒影
  float skyGrad = clamp(uv.y * 1.14 + normal.y * 0.22, 0.0, 1.0);
  vec3 skyReflect = mix(u_skyColor, u_horizonColor, smoothstep(0.14, 0.98, skyGrad));

  // 合成基础折射与反射
  vec3 color = mix(waterBase, skyReflect, fresnel * 0.6);

  // 叠加小黄鸭尾流波峰水光
  if (wakeGlow > 0.002) {
    vec3 wakeTint = mix(u_sparkleColor, vec3(0.98, 1.0, 1.0), 0.3);
    color += wakeTint * wakeGlow * 0.28;
  }

  // 阳光 / 月光在波面的柔和光路与细腻碎光闪烁
  vec3 lightDir = normalize(u_sunDir);
  vec3 halfVec = normalize(lightDir + viewDir);
  float specBase = max(dot(normal, halfVec), 0.0);

  // 宽光柱倒影
  float sunColumn = exp(-pow((uv.x - (0.5 + u_sunDir.x * 0.35)) * 2.65, 2.0));
  float broadSpec = pow(specBase, 26.0) * (0.24 + 0.58 * sunColumn);
  color += u_sunColor * broadSpec * 0.24;

  // 旋转平滑双层碎光闪烁
  vec2 gPos = vec2(uv.x * aspect, uv.y);
  float g1 = noise2D(rot1(gPos) * 26.0 + vec2(u_time * 0.48, -u_time * 0.36));
  float g2 = noise2D(rot2(gPos) * 41.0 + vec2(-u_time * 0.34, u_time * 0.42));
  float glitterNoise = g1 * 0.55 + g2 * 0.45;
  float sharpGlitter = pow(specBase, u_glitterSharpness) * (0.35 + 0.92 * glitterNoise);
  color += u_sparkleColor * sharpGlitter * (0.42 + sunColumn * 0.48);

  // 夜间与黄昏星光倒影
  if (u_starStrength > 0.01) {
    vec2 starGrid = rot1(vec2(uv.x * aspect, uv.y) * 56.0) + normal.xy * 1.8;
    vec2 starId = floor(starGrid);
    vec2 starUv = fract(starGrid) - 0.5;
    float rnd = hash21(starId);
    if (rnd > 0.962) {
      float twinkle = 0.5 + 0.5 * sin(u_time * (2.2 + rnd * 4.2) + rnd * 31.0);
      float starDot = smoothstep(0.22, 0.0, length(starUv)) * twinkle;
      color += vec3(0.86, 0.94, 1.0) * starDot * u_starStrength * (0.35 + uv.y * 0.85);
    }
  }

  // 顶部远景薄雾柔化与四周柔和暗角
  color = mix(color, u_horizonColor, smoothstep(0.85, 1.02, uv.y) * 0.16);
  float vignette = 1.0 - dot((uv - 0.5) * vec2(0.76, 0.66), (uv - 0.5) * vec2(0.76, 0.66));
  color *= clamp(vignette + 0.15, 0.78, 1.0);

  // 柔和色调映射防止高光发白过曝
  color = color / (color + vec3(0.95)) * 1.33;

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
