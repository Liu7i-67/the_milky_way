import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/glass_card.dart';
import '../../stores/auth_store.dart';
import 'duck_lake_view.dart';

/// 湖畔毛玻璃登录页：保留网页端小黄鸭游动动画与水波纹交互，点击小黄鸭展开登录弹窗
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _usernameController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _rememberMe = false;
  bool _showLoginCard = false;

  @override
  void initState() {
    super.initState();
    _restoreSavedCredentials();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        context.read<AuthStore>().checkHealth();
      }
    });
  }

  /// 恢复上次登录的账号，以及勾选「记住我」时保存的密码
  Future<void> _restoreSavedCredentials() async {
    final prefs = await SharedPreferences.getInstance();
    final savedUsername = prefs.getString(AppConfig.lastUsernameStorageKey);
    final rememberMe = prefs.getBool(AppConfig.rememberMeStorageKey) ?? false;
    final savedPassword =
        rememberMe ? prefs.getString(AppConfig.savedPasswordStorageKey) : null;
    if (!mounted) return;
    if (savedUsername != null && savedUsername.isNotEmpty) {
      _usernameController.text = savedUsername;
    }
    if (savedPassword != null && savedPassword.isNotEmpty) {
      _passwordController.text = savedPassword;
    }
    if (_rememberMe != rememberMe) {
      setState(() => _rememberMe = rememberMe);
    }
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    final auth = context.read<AuthStore>();
    auth.clearError();
    if (!_formKey.currentState!.validate()) return;
    await auth.login(
      username: _usernameController.text,
      password: _passwordController.text,
      rememberMe: _rememberMe,
    );
  }

  void _openLoginCard() {
    context.read<AuthStore>().clearError();
    setState(() => _showLoginCard = true);
  }

  void _closeLoginCard() {
    FocusScope.of(context).unfocus();
    setState(() => _showLoginCard = false);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final themeStore = context.watch<ThemeStore>();
    final palette = themeStore.palette;

    return Scaffold(
      backgroundColor: const Color(0xFF020617),
      body: Stack(
        children: [
          // 全屏真实物理湖面与写实小黄鸭动画（点击湖面生涟漪，点击小黄鸭展开登录框）
          Positioned.fill(
            child: DuckLakeCanvas(
              timeMode: themeStore.timeMode,
              isExpanded: _showLoginCard,
              onDuckTap: _openLoginCard,
            ),
          ),

          // 右上角磨砂玻璃分段切换器（1:1 复刻网页端 默认 / 日间 / 黄昏 / 夜间）
          SafeArea(
            child: Align(
              alignment: Alignment.topRight,
              child: Padding(
                padding: const EdgeInsets.only(top: 16, right: 16),
                child: _PondThemeSwitcher(
                  timeMode: themeStore.timeMode,
                  preference: themeStore.preference,
                  onSelect: (next) => themeStore.setPreference(next),
                ),
              ),
            ),
          ),

          // 底部正中 ICP 备案号（收起态显示，与网页端 LakeHint 保持一致）
          if (!_showLoginCard)
            SafeArea(
              child: Align(
                alignment: Alignment.bottomCenter,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 24),
                  child: Text(
                    AppConfig.icpFilingNumber,
                    style: TextStyle(
                      fontSize: 12.5,
                      letterSpacing: 0.4,
                      color: Colors.white.withValues(alpha: 0.88),
                      shadows: const [
                        Shadow(
                          color: Color(0x73000000),
                          blurRadius: 4,
                          offset: Offset(0, 1),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),

          // 展开态毛玻璃登录卡片
          if (_showLoginCard)
            Positioned.fill(
              child: GestureDetector(
                onTap: _closeLoginCard,
                child: Container(
                  color: Colors.black.withValues(
                    alpha: palette.isDay ? 0.18 : 0.36,
                  ),
                  child: SafeArea(
                    child: Center(
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 20,
                          vertical: 28,
                        ),
                        child: GestureDetector(
                          onTap: () {},
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 420),
                            child: GlassCard(
                              padding: const EdgeInsets.all(24),
                              borderRadius: 28,
                              child: Form(
                                key: _formKey,
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    Align(
                                      alignment: Alignment.topRight,
                                      child: IconButton(
                                        tooltip: '返回湖面',
                                        visualDensity: VisualDensity.compact,
                                        onPressed: _closeLoginCard,
                                        icon: const Icon(Icons.close_rounded),
                                      ),
                                    ),
                                    Center(
                                      child: Container(
                                        width: 68,
                                        height: 68,
                                        padding: const EdgeInsets.all(6),
                                        decoration: BoxDecoration(
                                          color: palette.inputFill,
                                          borderRadius:
                                              BorderRadius.circular(20),
                                          border: Border.all(
                                            color: palette.glassBorder,
                                          ),
                                        ),
                                        child: ClipRRect(
                                          borderRadius:
                                              BorderRadius.circular(14),
                                          child: Image.asset(
                                            'assets/icons/app-icon.png',
                                            fit: BoxFit.cover,
                                            errorBuilder: (_, _, _) => Icon(
                                              Icons.waves_rounded,
                                              size: 34,
                                              color: palette.accent,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 14),
                                    Text(
                                      '银河 · 家庭空间',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 22,
                                        fontWeight: FontWeight.w800,
                                        color: palette.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      '登录以访问全部家庭管理功能模块',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 13,
                                        color: palette.textSecondary,
                                      ),
                                    ),
                                    const SizedBox(height: 22),
                                    TextFormField(
                                      controller: _usernameController,
                                      textInputAction: TextInputAction.next,
                                      autofillHints: const [
                                        AutofillHints.username,
                                      ],
                                      decoration: const InputDecoration(
                                        labelText: '用户名',
                                        hintText: '请输入账号用户名',
                                        prefixIcon: Icon(
                                          Icons.person_outline_rounded,
                                        ),
                                      ),
                                      validator: (v) =>
                                          (v == null || v.trim().isEmpty)
                                              ? '请输入用户名'
                                              : null,
                                    ),
                                    const SizedBox(height: 14),
                                    TextFormField(
                                      controller: _passwordController,
                                      obscureText: _obscurePassword,
                                      textInputAction: TextInputAction.done,
                                      autofillHints: const [
                                        AutofillHints.password,
                                      ],
                                      onFieldSubmitted: (_) => _handleLogin(),
                                      decoration: InputDecoration(
                                        labelText: '密码',
                                        hintText: '请输入登录密码',
                                        prefixIcon: const Icon(
                                          Icons.lock_outline_rounded,
                                        ),
                                        suffixIcon: IconButton(
                                          icon: Icon(
                                            _obscurePassword
                                                ? Icons.visibility_off_outlined
                                                : Icons.visibility_outlined,
                                          ),
                                          onPressed: () => setState(
                                            () => _obscurePassword =
                                                !_obscurePassword,
                                          ),
                                        ),
                                      ),
                                      validator: (v) =>
                                          (v == null || v.isEmpty)
                                              ? '请输入密码'
                                              : null,
                                    ),
                                    const SizedBox(height: 8),
                                    InkWell(
                                      borderRadius: BorderRadius.circular(8),
                                      onTap: () => setState(
                                        () => _rememberMe = !_rememberMe,
                                      ),
                                      child: Padding(
                                        padding: const EdgeInsets.symmetric(
                                          vertical: 4,
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            SizedBox(
                                              width: 22,
                                              height: 22,
                                              child: Checkbox(
                                                value: _rememberMe,
                                                materialTapTargetSize:
                                                    MaterialTapTargetSize
                                                        .shrinkWrap,
                                                visualDensity:
                                                    VisualDensity.compact,
                                                onChanged: (v) => setState(
                                                  () =>
                                                      _rememberMe = v ?? false,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Text(
                                              '记住我（记住账号和密码）',
                                              style: TextStyle(
                                                fontSize: 13,
                                                color: palette.textSecondary,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    if (auth.errorMessage != null) ...[
                                      const SizedBox(height: 12),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 12,
                                          vertical: 10,
                                        ),
                                        decoration: BoxDecoration(
                                          color: palette.danger
                                              .withValues(alpha: 0.14),
                                          borderRadius:
                                              BorderRadius.circular(12),
                                          border: Border.all(
                                            color: palette.danger
                                                .withValues(alpha: 0.35),
                                          ),
                                        ),
                                        child: Row(
                                          children: [
                                            Icon(
                                              Icons.error_outline_rounded,
                                              size: 18,
                                              color: palette.danger,
                                            ),
                                            const SizedBox(width: 8),
                                            Expanded(
                                              child: Text(
                                                auth.errorMessage!,
                                                style: TextStyle(
                                                  fontSize: 12.5,
                                                  color: palette.danger,
                                                  fontWeight: FontWeight.w500,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                    const SizedBox(height: 20),
                                    SizedBox(
                                      height: 48,
                                      child: FilledButton(
                                        onPressed: auth.isLoading
                                            ? null
                                            : _handleLogin,
                                        child: auth.isLoading
                                            ? const SizedBox(
                                                width: 20,
                                                height: 20,
                                                child:
                                                    CircularProgressIndicator(
                                                  strokeWidth: 2.2,
                                                  color: Colors.white,
                                                ),
                                              )
                                            : const Text(
                                                '登 录',
                                                style: TextStyle(
                                                  fontSize: 15,
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                      ),
                                    ),
                                    const SizedBox(height: 16),
                                    InkWell(
                                      borderRadius: BorderRadius.circular(12),
                                      onTap: auth.apiStatus ==
                                              ApiHealthStatus.checking
                                          ? null
                                          : () => auth.checkHealth(),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 12,
                                          vertical: 8,
                                        ),
                                        decoration: BoxDecoration(
                                          color: palette.chipBg,
                                          borderRadius:
                                              BorderRadius.circular(12),
                                        ),
                                        child: Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.center,
                                          children: [
                                            _HealthDot(status: auth.apiStatus),
                                            const SizedBox(width: 8),
                                            Flexible(
                                              child: Text(
                                                _healthLabel(auth),
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(
                                                  fontSize: 11.5,
                                                  color: palette.textSecondary,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  String _healthLabel(AuthStore auth) {
    final host = AppConfig.normalizedApiBaseUrl.replaceFirst(
      RegExp(r'^https?://'),
      '',
    );
    switch (auth.apiStatus) {
      case ApiHealthStatus.checking:
        return '正在检测 $host ...';
      case ApiHealthStatus.online:
        return '服务在线 · $host (${auth.apiLatencyMs ?? '-'}ms)';
      case ApiHealthStatus.offline:
        return '无法连接 $host · 点击重试';
      case ApiHealthStatus.idle:
        return '点击检测服务状态 ($host)';
    }
  }
}

class _HealthDot extends StatelessWidget {
  final ApiHealthStatus status;

  const _HealthDot({required this.status});

  @override
  Widget build(BuildContext context) {
    final color = switch (status) {
      ApiHealthStatus.online => const Color(0xFF10B981),
      ApiHealthStatus.offline => const Color(0xFFE11D48),
      ApiHealthStatus.checking => const Color(0xFFF59E0B),
      ApiHealthStatus.idle => Colors.grey,
    };
    return Container(
      width: 8,
      height: 8,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(color: color.withValues(alpha: 0.45), blurRadius: 6),
        ],
      ),
    );
  }
}

/// 湖面右上角磨砂分段主题切换器（1:1 复刻 frontend/src/components/theme/ThemeSwitcher.tsx）
class _PondThemeSwitcher extends StatelessWidget {
  final TimeMode timeMode;
  final ThemePreference preference;
  final ValueChanged<ThemePreference> onSelect;

  const _PondThemeSwitcher({
    required this.timeMode,
    required this.preference,
    required this.onSelect,
  });

  static const _options = <(ThemePreference, String, IconData)>[
    (ThemePreference.auto, '默认', Icons.schedule_rounded),
    (ThemePreference.day, '日间', Icons.wb_sunny_outlined),
    (ThemePreference.dusk, '黄昏', Icons.wb_twilight_rounded),
    (ThemePreference.night, '夜间', Icons.dark_mode_outlined),
  ];

  @override
  Widget build(BuildContext context) {
    final containerBg = switch (timeMode) {
      TimeMode.day => const Color.fromRGBO(255, 255, 255, 0.48),
      TimeMode.dusk => const Color.fromRGBO(76, 5, 25, 0.38),
      TimeMode.night => const Color.fromRGBO(15, 23, 42, 0.48),
    };
    final containerBorder = switch (timeMode) {
      TimeMode.day => const Color.fromRGBO(255, 255, 255, 0.68),
      TimeMode.dusk => const Color.fromRGBO(253, 230, 138, 0.28),
      TimeMode.night => const Color.fromRGBO(148, 163, 184, 0.22),
    };

    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
        child: Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: containerBg,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: containerBorder),
            boxShadow: [
              BoxShadow(
                color: timeMode == TimeMode.day
                    ? const Color.fromRGBO(12, 74, 110, 0.10)
                    : const Color.fromRGBO(0, 0, 0, 0.30),
                blurRadius: 14,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: _options.map((opt) {
              final (id, label, icon) = opt;
              final active = preference == id;

              Color? activeBg;
              Color activeFg;
              Color? activeRing;

              if (id == ThemePreference.auto) {
                switch (timeMode) {
                  case TimeMode.day:
                    activeBg = const Color.fromRGBO(255, 255, 255, 0.95);
                    activeFg = const Color(0xFF0369A1);
                  case TimeMode.dusk:
                    activeBg = const Color.fromRGBO(252, 211, 77, 0.28);
                    activeFg = const Color(0xFFFEF3C7);
                    activeRing = const Color.fromRGBO(253, 230, 138, 0.35);
                  case TimeMode.night:
                    activeBg = const Color.fromRGBO(226, 232, 240, 0.22);
                    activeFg = const Color(0xFFE0F2FE);
                    activeRing = const Color.fromRGBO(186, 230, 253, 0.30);
                }
              } else if (id == ThemePreference.day) {
                activeBg = const Color.fromRGBO(255, 255, 255, 0.95);
                activeFg = const Color(0xFF0369A1);
              } else if (id == ThemePreference.dusk) {
                activeBg = const Color.fromRGBO(251, 191, 36, 0.30);
                activeFg = const Color(0xFFFEF3C7);
                activeRing = const Color.fromRGBO(253, 230, 138, 0.40);
              } else {
                activeBg = const Color.fromRGBO(129, 140, 248, 0.30);
                activeFg = const Color(0xFFE0E7FF);
                activeRing = const Color.fromRGBO(199, 210, 254, 0.30);
              }

              final inactiveFg = timeMode == TimeMode.day
                  ? const Color.fromRGBO(8, 47, 73, 0.72)
                  : const Color.fromRGBO(255, 255, 255, 0.72);

              return GestureDetector(
                onTap: () => onSelect(id),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 260),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: active ? activeBg : Colors.transparent,
                    borderRadius: BorderRadius.circular(999),
                    border: active && activeRing != null
                        ? Border.all(color: activeRing)
                        : null,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        icon,
                        size: 13.5,
                        color: active ? activeFg : inactiveFg,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: active ? activeFg : inactiveFg,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),
        ),
      ),
    );
  }
}
