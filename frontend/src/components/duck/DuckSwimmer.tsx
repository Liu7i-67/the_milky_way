import type { RefObject } from 'react';
import type { MorphState, TimeMode } from '@/types';
import { RealisticDuckSVG } from './RealisticDuckSVG';
import { getDuckShadowFilter } from '@/lib/themeStyles';

export interface DuckSwimmerProps {
  /** rAF 循环直接写入起伏/翻转/倾斜 transform 的视觉层 */
  duckVisualRef: RefObject<HTMLDivElement | null>;
  timeMode: TimeMode;
  morphState: MorphState;
  isHovered: boolean;
  /** 登录弹窗或功能菜单展开时淡出小黄鸭形态 */
  isExpanded: boolean;
  isLoggedIn: boolean;
  displayName?: string;
}

/** 形态 A：湖面游动的小黄鸭 + 动态水面倒影 + 悬停气泡提示 */
export const DuckSwimmer = ({
  duckVisualRef,
  timeMode,
  morphState,
  isHovered,
  isExpanded,
  isLoggedIn,
  displayName,
}: DuckSwimmerProps) => (
  <div
    className={`absolute inset-0 flex items-center justify-center transition-all duration-300 ${
      isExpanded
        ? 'opacity-0 scale-50 pointer-events-none'
        : 'opacity-100 scale-100 pointer-events-auto'
    }`}
  >
    {/* 悬停极简气泡提示 */}
    <div
      className={`absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap px-3.5 py-1.5 rounded-full backdrop-blur-md text-xs font-medium shadow-lg border transition-all duration-300 pointer-events-none flex items-center gap-1.5 ${
        timeMode === 'day'
          ? 'bg-white/92 text-sky-900 border-white/80'
          : timeMode === 'dusk'
          ? 'bg-rose-950/78 text-amber-50 border-amber-200/30'
          : 'bg-slate-900/80 text-sky-50 border-slate-400/25'
      } ${
        isHovered && morphState === 'swimming'
          ? 'opacity-100 -translate-y-1 scale-100'
          : 'opacity-0 translate-y-1 scale-95'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isLoggedIn ? 'bg-emerald-400' : 'bg-amber-400'
        } pond-pulse`}
      />
      <span>{isLoggedIn ? `${displayName || '已登录'} · 打开菜单` : '点击登录'}</span>
    </div>

    {/* 随游动方向翻转与上下起伏的写实小黄鸭主体及动态波纹水面倒影 */}
    <div ref={duckVisualRef} className="relative will-change-transform">
      <div
        className={`relative transition-transform duration-300 ease-out ${
          isHovered && morphState === 'swimming' ? 'scale-108 -translate-y-1.5' : 'scale-100'
        }`}
      >
        <div
          className="relative z-10 transition-[filter] duration-700"
          style={{ filter: getDuckShadowFilter(timeMode) }}
        >
          <RealisticDuckSVG className="w-[116px] h-[116px]" timeMode={timeMode} inWater />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-[73%] w-[116px] h-[116px] -scale-y-[0.58] opacity-40 transition-opacity duration-700"
          style={{
            filter: 'url(#duck-water-ripple) blur(0.6px)',
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0) 76%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0) 76%)',
          }}
        >
          <RealisticDuckSVG className="w-[116px] h-[116px]" timeMode={timeMode} isReflection />
        </div>
      </div>
    </div>
  </div>
);
