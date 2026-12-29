import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/glass_card.dart';
import '../../core/widgets/theme_switcher.dart';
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
  bool _showLoginCard = false;

  @override
  void initState() {
    super.initState();
    _restoreLastUsername();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        context.read<AuthStore>().checkHealth();
      }
    });
  }

  Future<void> _restoreLastUsername() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(AppConfig.lastUsernameStorageKey);
    if (saved != null && saved.isNotEmpty && mounted) {
      _usernameController.text = saved;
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

    return LakeScaffold(
      body: Stack(
        children: [
          // 背景湖面与游动小黄鸭动画（点击湖面生涟漪，点击小黄鸭展开登录框）
          Positioned.fill(
            child: DuckLakeCanvas(
              timeMode: themeStore.timeMode,
              isExpanded: _showLoginCard,
              onDuckTap: _openLoginCard,
            ),
          ),

          // 右上角昼夜主题切换器
          const SafeArea(
            child: Align(
              alignment: Alignment.topRight,
              child: Padding(
                padding: EdgeInsets.only(top: 12, right: 16),
                child: ThemeSwitcherButton(),
              ),
            ),
          ),

          // 底部极简提示（收起态显示）
          if (!_showLoginCard)
            SafeArea(
              child: Align(
                alignment: Alignment.bottomCenter,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 26),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        '银河 · 家庭空间',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: palette.textPrimary.withValues(alpha: 0.9),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: palette.glassFill.withValues(alpha: 0.65),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: palette.glassBorder),
                        ),
                        child: Text(
                          '点击湖面轻起涟漪 · 点击小黄鸭登录',
                          style: TextStyle(
                            fontSize: 12,
                            color: palette.textSecondary,
                          ),
                        ),
                      ),
                    ],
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
