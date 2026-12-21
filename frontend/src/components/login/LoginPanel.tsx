import { useEffect } from 'react';
import { Form, Input, Tooltip } from 'antd';
import {
  User,
  Lock,
  X,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { TimeMode } from '@/types';
import { RealisticDuckSVG } from '@/components/duck/RealisticDuckSVG';
import { getButtonThemeClasses } from '@/lib/themeStyles';
import { useAuthStore } from '@/stores/useAuthStore';
import { API_TARGET_LABEL } from '@/api/client';

export interface LoginPanelProps {
  timeMode: TimeMode;
  visible: boolean;
  onSuccess: (displayName: string) => void;
  onClose: () => void;
}

interface LoginFormValues {
  username: string;
  password: string;
}

/** 形态 B：自适应昼夜主题的 Ant Design 6 毛玻璃登录弹窗（仅开放登录，不开放公开注册） */
export const LoginPanel = ({
  timeMode,
  visible,
  onSuccess,
  onClose,
}: LoginPanelProps) => {
  const [form] = Form.useForm<LoginFormValues>();
  const buttonThemeClasses = getButtonThemeClasses(timeMode);

  const isLoading = useAuthStore((s) => s.isLoading);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const login = useAuthStore((s) => s.login);
  const apiStatus = useAuthStore((s) => s.apiStatus);
  const apiLatencyMs = useAuthStore((s) => s.apiLatencyMs);
  const checkHealth = useAuthStore((s) => s.checkHealth);

  useEffect(() => {
    if (visible) {
      clearError();
      if (apiStatus === 'idle') {
        void checkHealth();
      }
    }
  }, [visible, apiStatus, checkHealth, clearError]);

  const handleFinish = async (values: LoginFormValues) => {
    const session = await login({
      username: values.username.trim(),
      password: values.password,
    });
    if (session) {
      form.resetFields(['password']);
      onSuccess(session.user.nickname || session.user.username);
    }
  };

  const statusDotClass =
    apiStatus === 'online'
      ? 'bg-emerald-400'
      : apiStatus === 'offline'
      ? 'bg-rose-400'
      : apiStatus === 'checking'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-slate-400';

  const statusText =
    apiStatus === 'online'
      ? `在线 · ${apiLatencyMs ?? '-'}ms`
      : apiStatus === 'offline'
      ? '连接失败'
      : apiStatus === 'checking'
      ? '探测中...'
      : '未检测';

  return (
    <div
      className={`absolute inset-0 w-full h-full p-7 sm:p-8 flex flex-col justify-between transition-all duration-300 ${
        visible
          ? 'opacity-100 scale-100 delay-150 pointer-events-auto'
          : 'opacity-0 scale-90 pointer-events-none'
      }`}
    >
      {/* 右上角关闭按钮 */}
      <button
        type="button"
        onClick={onClose}
        aria-label="关闭登录弹窗"
        className={`absolute top-4 right-4 p-2 rounded-full transition-colors cursor-pointer ${
          timeMode === 'day'
            ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/60'
            : 'text-white/60 hover:text-white hover:bg-white/15'
        }`}
      >
        <X className="w-5 h-5" />
      </button>

      {/* 顶部小黄鸭徽章与标题 */}
      <div className="flex flex-col items-center text-center mt-1 shrink-0">
        <div
          className={`w-14 h-14 rounded-2xl border shadow-inner flex items-center justify-center mb-3 ${
            timeMode === 'day'
              ? 'bg-gradient-to-br from-sky-100 to-amber-50 border-white'
              : 'bg-white/10 border-white/20'
          }`}
        >
          <RealisticDuckSVG className="w-12 h-12" timeMode={timeMode} />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">湖畔登录</h2>
        <p
          className={`text-sm mt-1 ${
            timeMode === 'day' ? 'text-slate-500' : 'text-white/65'
          }`}
        >
          欢迎回到银河，输入账号开启宁静之旅
        </p>
      </div>

      {/* Ant Design 6 登录表单 */}
      <div className="mt-5 flex-1 flex flex-col justify-center">
        <Form<LoginFormValues>
          form={form}
          layout="vertical"
          onFinish={handleFinish}
          onValuesChange={() => {
            if (error) clearError();
          }}
          requiredMark={false}
          autoComplete="on"
        >
          <Form.Item
            name="username"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input
              size="large"
              prefix={
                <User
                  className={`w-4 h-4 mr-1 ${
                    timeMode === 'day' ? 'text-slate-400' : 'text-white/50'
                  }`}
                />
              }
              placeholder="用户名"
              autoComplete="username"
              allowClear
            />
          </Form.Item>

          <Form.Item
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              size="large"
              prefix={
                <Lock
                  className={`w-4 h-4 mr-1 ${
                    timeMode === 'day' ? 'text-slate-400' : 'text-white/50'
                  }`}
                />
              }
              placeholder="密码"
              autoComplete="current-password"
            />
          </Form.Item>

          {/* 错误反馈与调试信息（HTTP 状态码 + Request-Id） */}
          {error && (
            <div
              className={`mb-3 rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                timeMode === 'day'
                  ? 'bg-rose-50/90 border-rose-200 text-rose-700'
                  : 'bg-rose-950/55 border-rose-400/35 text-rose-200'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-medium leading-snug">{error.message}</div>
                {(error.statusCode !== undefined || error.requestId) && (
                  <div className="opacity-75 mt-0.5 font-mono text-[10px] truncate">
                    {error.statusCode !== undefined ? `HTTP ${error.statusCode}` : ''}
                    {error.requestId ? ` · ID: ${error.requestId.slice(0, 8)}` : ''}
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className={`w-full py-3 rounded-xl bg-gradient-to-r active:scale-[0.985] text-white font-semibold text-sm shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-65 disabled:cursor-not-allowed ${buttonThemeClasses}`}
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isLoading ? '正在登录...' : '登录'}</span>
          </button>
        </Form>
      </div>

      {/* 底部：后端连通性状态指示 + 快捷键提示 */}
      <div className="mt-3 pt-2.5 border-t border-current/10 flex items-center justify-between gap-2 text-[11px] shrink-0">
        <Tooltip title={`点击重新探测后端 /health（目标：${API_TARGET_LABEL}）`}>
          <button
            type="button"
            onClick={() => void checkHealth()}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full transition-colors cursor-pointer ${
              timeMode === 'day'
                ? 'text-slate-500 hover:bg-slate-200/60'
                : 'text-white/60 hover:bg-white/10'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
            <span className="truncate max-w-[160px]">{API_TARGET_LABEL}</span>
            <span className="opacity-80">{statusText}</span>
            <RefreshCw
              className={`w-3 h-3 opacity-70 ${apiStatus === 'checking' ? 'animate-spin' : ''}`}
            />
          </button>
        </Tooltip>

        <span
          className={timeMode === 'day' ? 'text-slate-400' : 'text-white/45'}
        >
          ESC 返回湖面
        </span>
      </div>
    </div>
  );
};
