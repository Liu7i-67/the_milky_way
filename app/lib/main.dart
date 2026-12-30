import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';
import 'core/config/app_config.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_store.dart';
import 'core/widgets/glass_card.dart';
import 'features/login/login_screen.dart';
import 'features/menu/system_menu_screen.dart';
import 'stores/auth_store.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MilkyWayApp());
}

/// 银河 APP 根组件：注入主题状态与认证状态，按登录态切换入口页面
class MilkyWayApp extends StatefulWidget {
  const MilkyWayApp({super.key});

  @override
  State<MilkyWayApp> createState() => _MilkyWayAppState();
}

class _MilkyWayAppState extends State<MilkyWayApp> {
  late final ThemeStore _themeStore;
  late final AuthStore _authStore;

  @override
  void initState() {
    super.initState();
    _themeStore = ThemeStore()..init();
    _authStore = AuthStore()..hydrateSession();
  }

  @override
  void dispose() {
    _themeStore.dispose();
    _authStore.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<ThemeStore>.value(value: _themeStore),
        ChangeNotifierProvider<AuthStore>.value(value: _authStore),
      ],
      child: Consumer<ThemeStore>(
        builder: (context, themeStore, _) => MaterialApp(
          title: AppConfig.appName,
          debugShowCheckedModeBanner: false,
          theme: buildLakeTheme(themeStore.timeMode),
          // 全局启用简体中文本地化，确保日期选择器等 Material/Cupertino 弹窗显示中文
          locale: const Locale('zh', 'CN'),
          supportedLocales: const [
            Locale('zh', 'CN'),
            Locale('en', 'US'),
          ],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: const _AuthGate(),
        ),
      ),
    );
  }
}

/// 会话启动闸门：恢复中显示加载页，已登录进入功能菜单，未登录进入登录页
class _AuthGate extends StatelessWidget {
  const _AuthGate();

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    if (auth.isHydrating) {
      return const LakeScaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircularProgressIndicator(),
              SizedBox(height: 14),
              Text('正在恢复登录状态...'),
            ],
          ),
        ),
      );
    }
    return auth.isAuthenticated
        ? const SystemMenuScreen()
        : const LoginScreen();
  }
}
