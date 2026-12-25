import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';

dayjs.locale('zh-cn');
import type { DuckPhysics, SystemModule } from '@/types';
import { isModuleImplemented } from '@/constants/systemModules';
import { useLakeEngine } from '@/hooks/useLakeEngine';
import { getMorphContainerStyle } from '@/lib/morphContainer';
import { getAntdThemeConfig } from '@/lib/antdTheme';
import {
  getMenuModalThemeClasses,
  getModalThemeClasses,
} from '@/lib/themeStyles';
import { useThemeStore } from '@/stores/useThemeStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLakeStore } from '@/stores/useLakeStore';
import { LakeCanvas } from '@/components/lake/LakeCanvas';
import { DuckRippleFilterDefs } from '@/components/lake/DuckRippleFilterDefs';
import { DuckSwimmer } from '@/components/duck/DuckSwimmer';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';
import { LakeHint } from '@/components/hint/LakeHint';
import { ModalBackdrop } from '@/components/modal/ModalBackdrop';
import { LoginPanel } from '@/components/login/LoginPanel';
import { SystemMenuPanel } from '@/components/menu/SystemMenuPanel';

function LakeExperience() {
  const { message } = AntdApp.useApp();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const duckWrapperRef = useRef<HTMLDivElement | null>(null);
  const duckVisualRef = useRef<HTMLDivElement | null>(null);
  // 菜单展开保护期截止时间戳，防止双击小黄鸭时穿透误触进入功能模块
  const menuReadyAtRef = useRef<number>(0);
  const duckPhysicsRef = useRef<DuckPhysics>({
    x: typeof window !== 'undefined' ? window.innerWidth * 0.45 : 420,
    y: typeof window !== 'undefined' ? window.innerHeight * 0.56 : 360,
    vx: 0.72,
    vy: 0.3,
    angle: 0.35,
    bankAngle: 0,
    facingRight: true,
    lastWakeTime: 0,
    curiosity: 0,
  });

  // 主题状态（Zustand）
  const themePreference = useThemeStore((s) => s.themePreference);
  const timeMode = useThemeStore((s) => s.timeMode);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);
  const syncClockMode = useThemeStore((s) => s.syncClockMode);

  // 认证与权限状态（Zustand）
  const user = useAuthStore((s) => s.user);
  const access = useAuthStore((s) => s.access);
  const recentModules = useAuthStore((s) => s.recentModules);
  const families = useAuthStore((s) => s.families);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const recordModuleVisit = useAuthStore((s) => s.recordModuleVisit);
  const logout = useAuthStore((s) => s.logout);
  const checkHealth = useAuthStore((s) => s.checkHealth);

  // 形变与界面状态（Zustand）
  const morphState = useLakeStore((s) => s.morphState);
  const anchorPos = useLakeStore((s) => s.anchorPos);
  const isHovered = useLakeStore((s) => s.isHovered);
  const activeModuleId = useLakeStore((s) => s.activeModuleId);
  const setMorphState = useLakeStore((s) => s.setMorphState);
  const setAnchorPos = useLakeStore((s) => s.setAnchorPos);
  const setIsHovered = useLakeStore((s) => s.setIsHovered);
  const setActiveModuleId = useLakeStore((s) => s.setActiveModuleId);

  // 应用启动时：恢复本地登录态并探测后端服务健康状况
  useEffect(() => {
    void hydrateSession();
    void checkHealth();
  }, [hydrateSession, checkHealth]);

  // 自动模式下每分钟同步一次本地时间光影
  useEffect(() => {
    if (themePreference !== 'auto') return;
    const timer = window.setInterval(syncClockMode, 60_000);
    return () => window.clearInterval(timer);
  }, [themePreference, syncClockMode]);

  // 湖面渲染引擎（WebGL 水体折射 + 荷叶睡莲氛围层 + 小黄鸭自主游动物理）
  const { spawnRipple } = useLakeEngine({
    canvasRef,
    overlayCanvasRef,
    duckWrapperRef,
    duckVisualRef,
    duckPhysicsRef,
    morphState,
    timeMode,
  });

  // 点击湖面产生双层涟漪
  const handleLakeClick = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    if (morphState !== 'swimming' && morphState !== 'menu') return;
    spawnRipple(e.clientX, e.clientY, 1.0);
  };

  // 点击小黄鸭 -> 未登录展开登录弹窗，已登录直接展开功能菜单（始终回到菜单主页）
  const handleDuckClick = (e: ReactMouseEvent) => {
    e.stopPropagation();
    if (morphState !== 'swimming') return;

    const { x, y } = duckPhysicsRef.current;
    spawnRipple(x, y + 16, 0.92);
    setAnchorPos({ x, y });
    setIsHovered(false);
    setActiveModuleId(null);

    if (isAuthenticated) {
      menuReadyAtRef.current = performance.now() + 550;
      setMorphState('menu');
    } else {
      setMorphState('open');
    }
  };

  // 关闭弹窗 -> 平滑回收至小黄鸭继续游动，同时重置已选中的模块
  const handleCloseModal = useCallback(() => {
    if (morphState !== 'open' && morphState !== 'menu') return;
    setActiveModuleId(null);
    setMorphState('closing');

    window.setTimeout(() => {
      setMorphState('swimming');
    }, 520);
  }, [morphState, setActiveModuleId, setMorphState]);

  // 退出登录 -> 调用后端吊销 refreshToken 并返回湖面
  const handleLogout = useCallback(async () => {
    await logout();
    setActiveModuleId(null);
    message.success('已退出登录');
    setMorphState('closing');

    window.setTimeout(() => {
      setMorphState('swimming');
    }, 520);
  }, [logout, message, setActiveModuleId, setMorphState]);

  const handleBackToMenu = useCallback(() => {
    setActiveModuleId(null);
  }, [setActiveModuleId]);

  // 监听 ESC：
  // - 若存在打开的重叠弹窗/抽屉或事件已被内部消费，则交由弹窗/抽屉自行关闭
  // - 若处于任意功能模块且无重叠弹窗/抽屉，则返回菜单
  // - 否则关闭当前菜单/登录弹窗返回湖面
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (morphState !== 'open' && morphState !== 'menu') return;

      const hasOpenOverlay = Boolean(
        document.querySelector(
          '.ant-modal-wrap:not([style*="display: none"]) .ant-modal, .ant-drawer-open'
        )
      );
      if (hasOpenOverlay) return;

      if (morphState === 'menu' && activeModuleId) {
        handleBackToMenu();
        return;
      }

      handleCloseModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [morphState, activeModuleId, handleBackToMenu, handleCloseModal]);

  const handleAuthSuccess = (displayName: string) => {
    message.success(`欢迎回来，${displayName}！`);
    setActiveModuleId(null);
    menuReadyAtRef.current = performance.now() + 550;
    setMorphState('menu');
  };

  const handleModuleClick = (mod: SystemModule) => {
    // 菜单展开动画尚未完成或模块未实现时，忽略点击以防误触
    if (performance.now() < menuReadyAtRef.current) return;
    if (!isModuleImplemented(mod.id)) return;
    setActiveModuleId(mod.id);
    // 记录最近访问到后端数据库，成功后自动更新底部拓展坞
    void recordModuleVisit(mod.id);
  };

  const isLoginOpen = morphState === 'open';
  const isMenuOpen = morphState === 'menu';
  const isExpanded = isLoginOpen || isMenuOpen;
  const isTransitioning = morphState === 'open' || morphState === 'menu' || morphState === 'closing';

  const containerStyle = getMorphContainerStyle(
    morphState,
    duckPhysicsRef.current,
    anchorPos
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-slate-950 font-sans">
      <DuckRippleFilterDefs />

      {/* 全屏双层湖面画布（WebGL 真实水体 + 荷叶睡莲氛围微粒） */}
      <LakeCanvas
        canvasRef={canvasRef}
        overlayCanvasRef={overlayCanvasRef}
        onClick={handleLakeClick}
      />

      {/* 右上角：默认 / 日间 / 黄昏 / 夜间 磨砂分段切换器 */}
      <nav
        aria-label="湖面时间光影切换"
        className={`fixed top-5 right-5 sm:top-7 sm:right-8 z-40 transition-all duration-400 ${
          isMenuOpen
            ? 'opacity-0 -translate-y-2 pointer-events-none'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        <ThemeSwitcher
          timeMode={timeMode}
          themePreference={themePreference}
          onSelect={setThemePreference}
        />
      </nav>

      {/* 底部居中 ICP 备案号 */}
      <LakeHint isExpanded={isExpanded} />

      {/* 登录弹窗展开时的背景遮罩层 */}
      <ModalBackdrop visible={isLoginOpen} onClick={handleCloseModal} />

      {/* 核心形变容器：小黄鸭 ↔ 登录弹窗 ↔ 系统功能菜单 */}
      <div
        ref={duckWrapperRef}
        style={containerStyle}
        onClick={morphState === 'swimming' ? handleDuckClick : undefined}
        onMouseEnter={() => {
          if (morphState === 'swimming') {
            setIsHovered(true);
            duckPhysicsRef.current.curiosity = 0.85;
          }
        }}
        onMouseLeave={() => setIsHovered(false)}
        role={morphState === 'swimming' ? 'button' : 'dialog'}
        aria-modal={isLoginOpen || undefined}
        aria-label={
          morphState === 'swimming'
            ? isAuthenticated
              ? '点击小黄鸭打开系统功能菜单'
              : '点击小黄鸭打开登录弹窗'
            : isMenuOpen
            ? '系统功能模块菜单'
            : '湖畔登录弹窗'
        }
        className={`fixed z-30 flex items-center justify-center ${
          isTransitioning
            ? 'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : ''
        } ${
          isMenuOpen
            ? `backdrop-blur-2xl border overflow-hidden ${getMenuModalThemeClasses(timeMode)}`
            : isLoginOpen
            ? `backdrop-blur-2xl border overflow-hidden ${getModalThemeClasses(timeMode)}`
            : 'bg-transparent border border-transparent shadow-none overflow-visible cursor-pointer'
        }`}
      >
        {/* 形态 A：湖面游动的小黄鸭 + 动态波纹倒影 */}
        <DuckSwimmer
          duckVisualRef={duckVisualRef}
          timeMode={timeMode}
          morphState={morphState}
          isHovered={isHovered}
          isExpanded={isExpanded}
          isLoggedIn={isAuthenticated}
          displayName={user?.nickname || user?.username}
        />

        {/* 形态 B：Ant Design 6 登录弹窗（内置 api.llylq.cn 调试，不开放公开注册） */}
        <LoginPanel
          timeMode={timeMode}
          visible={isLoginOpen}
          onSuccess={handleAuthSuccess}
          onClose={handleCloseModal}
        />

        {/* 形态 C：接近全屏的磨砂功能模块菜单弹窗 */}
        <SystemMenuPanel
          timeMode={timeMode}
          visible={isMenuOpen}
          user={user}
          access={access}
          recentModules={recentModules}
          families={families}
          activeModuleId={activeModuleId}
          themePreference={themePreference}
          onSelectTheme={setThemePreference}
          onModuleClick={handleModuleClick}
          onBackToMenu={handleBackToMenu}
          onLogout={() => void handleLogout()}
          onClose={handleCloseModal}
        />
      </div>
    </div>
  );
}

export default function App() {
  const timeMode = useThemeStore((s) => s.timeMode);
  const antdTheme = useMemo(() => getAntdThemeConfig(timeMode), [timeMode]);

  return (
    <ConfigProvider locale={zhCN} theme={antdTheme}>
      <AntdApp>
        <LakeExperience />
      </AntdApp>
    </ConfigProvider>
  );
}
