// ============================================================================
// 升级版 WebGL 真实物理湖面着色器
// 解析法线多向旋转涌浪 + 五次平滑噪声 + 抗精度退化哈希 + 24 路物理涟漪 + 柔和色调映射
// 专门优化移动端 GPU（消除轴对齐网格噪声与有限差分求导引起的横/竖移动条纹）
// ============================================================================

export const VERTEX_SHADER_SRC = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

export const FRAGMENT_SHADER_SRC = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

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
  uniform sampler2D u_underwaterTex;
  uniform vec4 u_ripples[24];
  uniform vec4 u_duckWakes[16];

  // 固定旋转变换，用于打破噪声与焦散的 X/Y 轴对齐，防止出现横线/竖线网格伪影
  // 使用内联函数而非 const mat2，确保低版本 WebGL 1.0 / 移动端 WebView 100% 兼容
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

  // 计算水面高度场、解析梯度以及小黄鸭尾流波峰高光（8 层非轴对齐涌浪 + 24 路点击涟漪 + 16 路尾流小涟漪）
  float waterSurface(vec2 uv, float aspect, out vec2 grad, out float wakeGlow) {
    vec2 p = vec2(uv.x * aspect, uv.y);
    float t = u_time;

    float h = 0.0;
    grad = vec2(0.0);
    wakeGlow = 0.0;

    // 1. 宏观涌浪与中频交错波纹（各方向斜交且频率非整倍数，无横竖条纹）
    addWave(p, vec2(4.1, 7.3), 0.015, 1.08, t, h, grad);
    addWave(p, vec2(-5.7, 8.9), 0.012, 1.37, t, h, grad);
    addWave(p, vec2(10.3, 14.6), 0.008, -1.73, t, h, grad);
    addWave(p, vec2(-13.4, 17.8), 0.0055, 2.11, t, h, grad);

    // 2. 高频细碎微风涟漪（使用斜向正弦波群代替轴对齐格子噪声，彻底消灭移动网格线）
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

        // 对 dist 求导：d(sin(arg)*expEnv)/d(dist)
        float dWave = (80.0 * c - 350.0 * diff * s) * envelope * 0.025;
        vec2 dir = dist > 0.0005 ? (dVec / dist) : vec2(0.0);
        // 换算回 uv.x (乘 aspect) 与 uv.y (乘 1.3) 对应的等比例梯度空间
        grad += dir * dWave * vec2(1.0, 1.3);
      }
    }

    // 4. 小黄鸭移动时的精致小尾流（CSS 像素恒定尺度，半径极小、缓慢扩散、在身后拉成一串窄尾纹）
    for (int j = 0; j < 16; j++) {
      vec4 wp = u_duckWakes[j];
      if (wp.z >= 0.0 && wp.z < 3.6) {
        vec2 dPx = (uv - wp.xy) * u_viewportSize;
        // 俯视视角纵向压扁 2.2 倍，贴合小黄鸭水面吃水线轮廓
        vec2 ePx = vec2(dPx.x, dPx.y * 2.2);
        // 包围圆快速剔除（最大半径 ~43px + 包络余量 ≈ 60px），绝大多数像素零三角函数开销
        if (dot(ePx, ePx) < 3600.0) {
          float dist = length(ePx);
          float age = wp.z;
          // 半径从 5.5px 极缓慢增至约 43px，始终克制在小鸭子身形比例内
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

          // 柔和解析法线扰动（保持涟漪细腻灵动，不喧宾夺主）
          float dWave = (0.62 * c - 0.056 * diff * s) * env * 0.56;
          vec2 dir = dist > 0.001 ? (ePx / dist) : vec2(0.0);
          grad += dir * dWave * vec2(1.0, 2.2);

          // 极细波峰弯月高光（提升日间亮水与夜间暗水下的尾流辨识度）
          float crest = max(0.0, s);
          wakeGlow += crest * crest * env * 0.48;
        }
      }
    }

    wakeGlow = min(wakeGlow, 0.92);
    return h;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / max(u_resolution.xy, vec2(1.0));
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    // 竖屏下略微收敛焦散与远景缩放，避免比例过度拉伸
    float causticScale = clamp(aspect, 0.72, 1.8);

    // 透视缩放：越靠近屏幕上方（远景），波纹越细密
    float perspective = mix(0.7, 1.72, uv.y);
    vec2 sampleUv = vec2(uv.x, uv.y * perspective * 0.78);

    // 解析计算 3D 水面法线（平滑连续，无有限差分量化噪点与网格线）
    vec2 grad;
    float wakeGlow;
    float hC = waterSurface(uv, aspect, grad, wakeGlow);
    vec3 normal = normalize(vec3(-grad.x * 0.44, -grad.y * 0.44, 1.0));

    // 视线向量（略微俯视湖面的自然视角）
    vec3 viewDir = normalize(vec3((uv.x - 0.5) * 0.45, -(0.28 + (1.0 - uv.y) * 0.58), 0.78));

    // 菲涅尔反射系数（清澈通透，远景自然增强反射）
    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 3.35);
    fresnel = clamp(fresnel * 0.5 + uv.y * 0.19, 0.05, 0.66);

    // 水体底色（近浅远深过渡）
    vec3 waterBase = mix(u_deepColor, u_shallowColor, clamp(1.0 - uv.y * 0.84 + hC * 3.6, 0.0, 1.0));

    // 水下生态层折射采样（水草、石块、锦鲤随水波与涟漪真实折射扭曲）
    vec2 refractUv = clamp(uv + normal.xy * 0.031, 0.002, 0.998);
    vec3 underwaterSample = texture2D(u_underwaterTex, refractUv).rgb * u_underwaterTint;

    // 升级版双层旋转干涉焦散纹理（日间阳光波纹网晶莹柔和）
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

    // 叠加小黄鸭尾流波峰的细腻水光（随昼夜主题色自然适配，日间略提亮以防被云影淹没）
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

    // 旋转平滑双层碎光闪烁（消除手机竖屏下高频正交格子带来的摩尔纹）
    vec2 gPos = vec2(uv.x * aspect, uv.y);
    float g1 = noise2D(rot1(gPos) * 26.0 + vec2(u_time * 0.48, -u_time * 0.36));
    float g2 = noise2D(rot2(gPos) * 41.0 + vec2(-u_time * 0.34, u_time * 0.42));
    float glitterNoise = g1 * 0.55 + g2 * 0.45;
    float sharpGlitter = pow(specBase, u_glitterSharpness) * (0.35 + 0.92 * glitterNoise);
    color += u_sparkleColor * sharpGlitter * (0.42 + sunColumn * 0.48);

    // 夜间与黄昏初上星光倒影（旋转网格避免星点排成横竖阵列）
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

    // 顶部远景薄雾柔化与四周柔和暗角，让画面更具电影景深
    color = mix(color, u_horizonColor, smoothstep(0.85, 1.02, uv.y) * 0.16);
    float vignette = 1.0 - dot((uv - 0.5) * vec2(0.76, 0.66), (uv - 0.5) * vec2(0.76, 0.66));
    color *= clamp(vignette + 0.15, 0.78, 1.0);

    // 柔和色调映射防止高光发白过曝
    color = color / (color + vec3(0.95)) * 1.33;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;
