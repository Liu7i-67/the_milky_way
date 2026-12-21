// ============================================================================
// 升级版 WebGL 真实物理湖面着色器
// 多层方向涌浪 + 双层干涉焦散 + 菲涅尔反射 + 24 路物理涟漪 + 柔和色调映射
// ============================================================================

export const VERTEX_SHADER_SRC = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

export const FRAGMENT_SHADER_SRC = `
  precision highp float;

  uniform vec2 u_resolution;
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

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // 更柔和自然的 Voronoi 干涉焦散网格（比单层噪声更有阳光穿透水波的质感）
  float causticPattern(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float minDist1 = 1.0;
    float minDist2 = 1.0;

    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 neighbor = vec2(float(x), float(y));
        float seed = hash21(i + neighbor);
        vec2 point = neighbor + 0.5 + 0.42 * sin(t * 0.65 + 6.2831 * vec2(seed, fract(seed * 17.3)));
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
    return pow(1.0 - smoothstep(0.0, 0.34, edge), 2.8);
  }

  // 多层方向水波与 24 路交互涟漪共同组成的高度场
  float waterHeight(vec2 uv, float aspect) {
    vec2 p = vec2(uv.x * aspect, uv.y);
    float t = u_time;

    // 1. 宏观涌浪与中频交错波纹
    float h = 0.0;
    h += sin(dot(p, vec2(4.0, 7.2)) + t * 1.1) * 0.015;
    h += sin(dot(p, vec2(-5.4, 9.0)) + t * 1.42) * 0.012;
    h += sin(dot(p, vec2(10.8, 15.2)) - t * 1.8) * 0.008;
    h += sin(dot(p, vec2(-13.8, 18.4)) + t * 2.18) * 0.0055;

    // 2. 高频细碎微风涟漪（营造自然微风吹拂的波光粼粼）
    vec2 flow1 = p * vec2(16.0, 26.0) + vec2(t * 0.52, -t * 0.34);
    vec2 flow2 = p * vec2(29.0, 45.0) + vec2(-t * 0.68, t * 0.44);
    h += (noise2D(flow1) - 0.5) * 0.013;
    h += (noise2D(flow2) - 0.5) * 0.0085;

    // 3. 点击、鼠标滑过与小黄鸭尾流产生的物理同心涟漪
    for (int i = 0; i < 24; i++) {
      vec4 rp = u_ripples[i];
      if (rp.z >= 0.0 && rp.z < 5.6) {
        vec2 dVec = vec2((uv.x - rp.x) * aspect, (uv.y - rp.y) * 1.3);
        float dist = length(dVec);
        float radius = rp.z * 0.235;
        float diff = dist - radius;
        // 双波包结构：主波峰 + 柔和余波
        float envelope = exp(-diff * diff * 175.0) * exp(-rp.z * 0.72) * rp.w;
        float wave = sin(diff * 80.0 - rp.z * 5.2);
        h += wave * envelope * 0.025;
      }
    }

    return h;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);

    // 透视缩放：越靠近屏幕上方（远景），波纹越细密
    float perspective = mix(0.7, 1.72, uv.y);
    vec2 sampleUv = vec2(uv.x, uv.y * perspective * 0.78);

    // 有限差分计算 3D 水面法线
    float eps = 0.0021;
    float hC = waterHeight(uv, aspect);
    float hX = waterHeight(uv + vec2(eps, 0.0), aspect);
    float hY = waterHeight(uv + vec2(0.0, eps), aspect);

    vec3 normal = normalize(vec3((hC - hX) / eps * 0.44, (hC - hY) / eps * 0.44, 1.0));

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

    // 升级版双层干涉焦散纹理（日间阳光波纹网尤为晶莹）
    if (u_causticsStrength > 0.005) {
      vec2 cUv = sampleUv * vec2(aspect * 5.2, 7.6) + normal.xy * 0.45;
      float c1 = causticPattern(cUv + vec2(u_time * 0.12, -u_time * 0.08), u_time);
      float c2 = causticPattern(cUv * 1.48 - vec2(u_time * 0.09, u_time * 0.11), u_time * 0.9);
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

    // 阳光 / 月光在波面的柔和光路与细腻碎光闪烁
    vec3 lightDir = normalize(u_sunDir);
    vec3 halfVec = normalize(lightDir + viewDir);
    float specBase = max(dot(normal, halfVec), 0.0);

    // 宽光柱倒影
    float sunColumn = exp(-pow((uv.x - (0.5 + u_sunDir.x * 0.35)) * 2.65, 2.0));
    float broadSpec = pow(specBase, 26.0) * (0.24 + 0.58 * sunColumn);
    color += u_sunColor * broadSpec * 0.24;

    // 细腻轻盈的波光碎光（不刺眼、有层次）
    float glitterNoise = noise2D(vec2(uv.x * aspect, uv.y) * vec2(54.0, 92.0) + vec2(u_time * 0.6, -u_time * 0.45));
    float sharpGlitter = pow(specBase, u_glitterSharpness) * (0.3 + 0.95 * glitterNoise);
    color += u_sparkleColor * sharpGlitter * (0.42 + sunColumn * 0.48);

    // 夜间与黄昏初上星光倒影
    if (u_starStrength > 0.01) {
      vec2 starGrid = vec2(uv.x * aspect, uv.y) * 62.0 + normal.xy * 1.9;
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
