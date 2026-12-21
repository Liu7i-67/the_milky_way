/** 写实小黄鸭水面倒影的动态波纹扭曲滤镜（feTurbulence + feDisplacementMap） */
export const DuckRippleFilterDefs = () => (
  <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
    <defs>
      <filter id="duck-water-ripple" x="-15%" y="-15%" width="130%" height="130%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.025 0.085"
          numOctaves="2"
          seed="2"
          result="noise"
        >
          <animate
            attributeName="baseFrequency"
            values="0.022 0.08;0.032 0.11;0.022 0.08"
            dur="4.2s"
            repeatCount="indefinite"
          />
        </feTurbulence>
        <feDisplacementMap
          in="SourceGraphic"
          in2="noise"
          scale="5.8"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);
