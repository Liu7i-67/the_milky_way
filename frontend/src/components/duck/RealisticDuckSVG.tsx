import { useId } from 'react';
import type { FC } from 'react';
import type { TimeMode } from '@/types';
import { DUCK_LIGHTING } from '@/constants/duckLighting';

export interface RealisticDuckProps {
  className?: string;
  timeMode: TimeMode;
  /** 是否漂浮在水面（渲染吃水线接触阴影与渐隐遮罩） */
  inWater?: boolean;
  /** 是否为水面倒影（禁用眨眼动画） */
  isReflection?: boolean;
}

/** 写实小黄鸭 SVG 组件（含多层绒毛质感、动态昼夜光影、自然眨眼与水面吃水线） */
export const RealisticDuckSVG: FC<RealisticDuckProps> = ({
  className = 'w-28 h-28',
  timeMode,
  inWater = false,
  isReflection = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const light = DUCK_LIGHTING[timeMode];

  return (
    <svg
      viewBox="0 0 140 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-body`} cx="46%" cy="28%" r="68%" fx="42%" fy="22%">
          <stop offset="0%" stopColor={light.crownHighlight} />
          <stop offset="42%" stopColor={light.bodyMid} />
          <stop offset="82%" stopColor={light.bodyShadow} />
          <stop offset="100%" stopColor={light.aoColor} stopOpacity="0.92" />
        </radialGradient>

        <radialGradient id={`${uid}-chest`} cx="62%" cy="32%" r="65%">
          <stop offset="0%" stopColor={light.crownHighlight} />
          <stop offset="55%" stopColor={light.bodyMid} />
          <stop offset="100%" stopColor={light.bodyShadow} />
        </radialGradient>

        <radialGradient id={`${uid}-head`} cx="44%" cy="26%" r="65%">
          <stop offset="0%" stopColor={light.crownHighlight} />
          <stop offset="48%" stopColor={light.bodyMid} />
          <stop offset="88%" stopColor={light.bodyShadow} />
          <stop offset="100%" stopColor={light.aoColor} stopOpacity="0.88" />
        </radialGradient>

        <linearGradient id={`${uid}-wing`} x1="20%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stopColor={light.crownHighlight} stopOpacity="0.95" />
          <stop offset="45%" stopColor={light.bodyMid} />
          <stop offset="100%" stopColor={light.bodyShadow} />
        </linearGradient>

        <linearGradient id={`${uid}-bill`} x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor={light.billTop} />
          <stop offset="50%" stopColor={light.billMid} />
          <stop offset="100%" stopColor={light.billDark} />
        </linearGradient>

        <linearGradient id={`${uid}-waterBounce`} x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor={light.waterBounce} stopOpacity="0.52" />
          <stop offset="45%" stopColor={light.waterBounce} stopOpacity="0.14" />
          <stop offset="100%" stopColor={light.waterBounce} stopOpacity="0" />
        </linearGradient>

        <linearGradient id={`${uid}-submerge`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="82%" stopColor="white" stopOpacity="1" />
          <stop offset="93%" stopColor="white" stopOpacity="0.45" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={`${uid}-waterMask`}>
          <rect x="0" y="0" width="140" height="124" fill={`url(#${uid}-submerge)`} />
        </mask>

        <filter id={`${uid}-softGlow`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="0.9" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* 水面吃水线接触阴影与弯月形水膜高光 */}
      {inWater && !isReflection && (
        <g>
          <ellipse
            cx="65"
            cy="97"
            rx="44"
            ry="7.5"
            fill={light.aoColor}
            opacity={timeMode === 'night' ? 0.56 : 0.34}
          />
          <path
            d="M20 96.5 Q45 101.5 68 100.5 Q92 99.5 109 94.5"
            stroke={light.meniscusColor}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.88"
          />
          <path
            d="M28 99.5 Q62 103.5 98 98.5"
            stroke={light.meniscusColor}
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity="0.58"
          />
        </g>
      )}

      {/* 小黄鸭主体组 */}
      <g mask={inWater && !isReflection ? `url(#${uid}-waterMask)` : undefined}>
        <path
          d="M26 70 C18 64, 15 56, 20 53 C25 51, 31 56, 37 61 Z"
          fill={`url(#${uid}-body)`}
        />
        <path
          d="M23 65 C18 61, 17 57, 20 55"
          stroke={light.rimLight}
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.72"
        />

        <path
          d="M24 72 C24 58, 38 54, 54 55 C68 56, 76 49, 82 54 C96 59, 106 72, 104 84 C102 95, 86 101, 64 101 C41 101, 24 92, 24 72 Z"
          fill={`url(#${uid}-body)`}
        />

        <path
          d="M72 56 C86 58, 100 68, 100 81 C99 90, 88 96, 74 96 C64 96, 62 74, 72 56 Z"
          fill={`url(#${uid}-chest)`}
          opacity="0.78"
        />

        <path
          d="M27 83 C36 96, 86 99, 101 85 C98 95, 84 101, 64 101 C42 101, 29 94, 27 83 Z"
          fill={`url(#${uid}-waterBounce)`}
        />

        <path
          d="M71 53 C77 56, 86 56, 92 52 C88 58, 78 60, 70 57 Z"
          fill={light.aoColor}
          opacity="0.28"
        />

        <path
          d="M36 69 C45 62, 68 62, 77 73 C80 79, 73 88, 56 89 C42 89, 32 80, 36 69 Z"
          fill={light.aoColor}
          opacity="0.22"
          transform="translate(1, 2.5)"
        />
        <path
          d="M35 67 C45 60, 68 60, 76 71 C79 77, 72 86, 55 87 C41 87, 31 78, 35 67 Z"
          fill={`url(#${uid}-wing)`}
        />
        <path
          d="M41 72 C51 68, 63 69, 71 75"
          stroke={light.crownHighlight}
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M44 78 C53 75, 62 76, 68 80"
          stroke={light.bodyShadow}
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.35"
        />
        <path
          d="M39 75 C46 73, 54 73, 60 76"
          stroke={light.crownHighlight}
          strokeWidth="0.9"
          strokeLinecap="round"
          opacity="0.4"
        />

        <path
          d="M66 56 C64 43, 68 25, 83 22 C96 20, 105 29, 105 41 C105 51, 97 58, 86 59 C77 60, 68 60, 66 56 Z"
          fill={`url(#${uid}-head)`}
        />

        <path
          d="M72 28 C78 22, 91 21, 99 28"
          stroke={light.rimLight}
          strokeWidth="2"
          strokeLinecap="round"
          opacity={timeMode === 'night' ? 0.68 : 0.84}
          filter={`url(#${uid}-softGlow)`}
        />
        <path
          d="M29 61 C38 55, 53 54, 65 56"
          stroke={light.rimLight}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity={timeMode === 'night' ? 0.45 : 0.68}
        />

        <g stroke={light.crownHighlight} strokeLinecap="round" opacity="0.58">
          <path d="M77 24 L75 21.5" strokeWidth="1.1" />
          <path d="M82 22.5 L81 19.8" strokeWidth="1.1" />
          <path d="M87 22.8 L87.5 20.2" strokeWidth="1.0" />
          <path d="M92 24.5 L93.5 22.5" strokeWidth="0.9" />
          <path d="M71 42 C73 44, 76 45, 79 44.5" strokeWidth="1.0" opacity="0.45" />
          <path d="M94 67 C96 70, 97 74, 96 77" strokeWidth="1.1" opacity="0.5" />
        </g>

        <path
          d="M101 38 C108 37.5, 118 39.5, 123 43.2 C125 44.8, 124.2 47.6, 120.5 48.6 C114 50.2, 106 49.6, 100.5 47.5 C99 45.2, 99.5 40.5, 101 38 Z"
          fill={`url(#${uid}-bill)`}
        />
        <path
          d="M105 40 C111 39.8, 117 41, 120.5 43"
          stroke="#FFF7ED"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M102 45.2 C109 46.4, 117 46.2, 122.5 45.2"
          stroke={light.billDark}
          strokeWidth="1.05"
          strokeLinecap="round"
          opacity="0.75"
        />
        <ellipse cx="122" cy="44.8" rx="1.6" ry="1.1" fill={light.billTop} opacity="0.65" />
        <ellipse
          cx="109.5"
          cy="42"
          rx="1.6"
          ry="0.9"
          fill={light.billDark}
          opacity="0.72"
          transform="rotate(8 109.5 42)"
        />
        <path
          d="M100.5 38.5 C99.5 41.5, 99.5 45, 101 47.5"
          stroke={light.bodyMid}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.85"
        />

        <g
          className={isReflection ? undefined : 'duck-eye-blink'}
          style={{ transformOrigin: '93.5px 36.5px' }}
        >
          <circle cx="93.5" cy="36.5" r="5.3" fill={light.bodyShadow} opacity="0.32" />
          <circle cx="93.5" cy="36.5" r="4.3" fill="#1C1917" />
          <circle cx="93.2" cy="37.2" r="3.1" fill="#451A03" opacity="0.55" />
          <circle cx="93.5" cy="36.5" r="2.2" fill="#09090B" />
          <ellipse
            cx="94.9"
            cy="34.9"
            rx="1.45"
            ry="1.1"
            fill={light.eyeReflect}
            transform="rotate(-22 94.9 34.9)"
          />
          <circle cx="92.1" cy="38.1" r="0.65" fill="#FFFFFF" opacity="0.76" />
        </g>
      </g>
    </svg>
  );
};
