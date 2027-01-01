import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/rbac_models.dart';
import '../../stores/auth_store.dart';
import '../data_dict/data_dict_screen.dart';
import '../diary/diary_screen.dart';
import '../families/families_screen.dart';
import '../gallery/gallery_screen.dart';
import '../gift_ledger/gift_ledger_screen.dart';
import '../password_book/password_book_screen.dart';
import '../dev_plan/dev_plan_screen.dart';
import '../profile/profile_screen.dart';
import '../rbac/permissions_screen.dart';
import '../rbac/roles_screen.dart';
import '../users/users_screen.dart';
import 'module_registry.dart';

/// 系统功能菜单主页（搜索栏、模块网格、常驻底部 Dock「我的」入口与最近访问快捷图标）
class SystemMenuScreen extends StatefulWidget {
  const SystemMenuScreen({super.key});

  @override
  State<SystemMenuScreen> createState() => _SystemMenuScreenState();
}

class _SystemMenuScreenState extends State<SystemMenuScreen> {
  final _searchController = TextEditingController();
  String _keyword = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<MenuModuleDTO> _resolveVisibleModules(AuthStore auth) {
    if (auth.access != null) {
      return auth.access!.menus;
    }
    if (auth.isSuperAdmin) {
      return ModuleRegistry.fallbackModules;
    }
    return const [];
  }

  Future<void> _openModule(MenuModuleDTO mod) async {
    final auth = context.read<AuthStore>();
    // 异步上报最近访问记录，不阻塞页面跳转
    auth.recordModuleVisit(mod.code);

    Widget? target;
    switch (mod.code) {
      case 'users':
        target = const UsersScreen();
        break;
      case 'families':
        target = const FamiliesScreen();
        break;
      case 'roles':
        target = const RolesScreen();
        break;
      case 'permissions':
        target = const PermissionsScreen();
        break;
      case 'data_dict':
        target = const DataDictScreen();
        break;
      case 'diary':
        target = const DiaryScreen();
        break;
      case 'gift_ledger':
        target = const GiftLedgerScreen();
        break;
      case 'password_book':
        target = const PasswordBookScreen();
        break;
      case 'dev_plan':
        target = const DevPlanScreen();
        break;
      case 'gallery':
        target = const GalleryScreen();
        break;
      default:
        showAppToast(context, '模块「${mod.name}」暂未在 APP 端实现');
        return;
    }

    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => target!),
    );
  }

  Future<void> _openProfile() async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => const ProfileScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final user = auth.user;

    final allModules = _resolveVisibleModules(auth);
    final q = _keyword.trim().toLowerCase();
    final filtered = q.isEmpty
        ? allModules
        : allModules
            .where((m) =>
                m.name.toLowerCase().contains(q) ||
                m.description.toLowerCase().contains(q) ||
                m.code.toLowerCase().contains(q))
            .toList();

    final dockItems = auth.recentModules.take(3).toList();

    return LakeScaffold(
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              children: [
                // 保留首页搜索框
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                  child: TextField(
                    controller: _searchController,
                    onChanged: (v) => setState(() => _keyword = v),
                    decoration: InputDecoration(
                      hintText: '搜索菜单功能模块...',
                      prefixIcon: const Icon(Icons.search_rounded, size: 20),
                      suffixIcon: _keyword.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.close_rounded, size: 18),
                              onPressed: () {
                                _searchController.clear();
                                setState(() => _keyword = '');
                              },
                            )
                          : null,
                    ),
                  ),
                ),

                // 模块卡片网格（底部留白固定 108，避免被常驻 Dock 遮挡）
                Expanded(
                  child: RefreshIndicator(
                    onRefresh: () async {
                      await Future.wait([
                        auth.refreshAccess(),
                        auth.refreshFamilies(),
                      ]);
                    },
                    child: filtered.isEmpty
                        ? ListView(
                            children: [
                              const SizedBox(height: 80),
                              EmptyStateView(
                                icon: Icons.apps_outage_rounded,
                                message: _keyword.trim().isNotEmpty
                                    ? '未找到匹配「${_keyword.trim()}」的功能模块'
                                    : '当前账号暂无可访问的菜单模块，请联系超级管理员配置权限',
                              ),
                            ],
                          )
                        : GridView.builder(
                            padding: const EdgeInsets.fromLTRB(16, 8, 16, 108),
                            gridDelegate:
                                const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 3,
                              mainAxisSpacing: 12,
                              crossAxisSpacing: 12,
                              childAspectRatio: 0.96,
                            ),
                            itemCount: filtered.length,
                            itemBuilder: (context, index) => _ModuleTile(
                              module: filtered[index],
                              onTap: () => _openModule(filtered[index]),
                            ),
                          ),
                  ),
                ),
              ],
            ),

            // 常驻底部拓展坞：左侧固定「我的」个人页入口，右侧为最多 3 个最近访问模块快捷图标
            Positioned(
              left: 16,
              right: 16,
              bottom: 14,
              child: Center(
                child: GlassCard(
                  borderRadius: 26,
                  padding: EdgeInsets.symmetric(
                    horizontal: dockItems.isEmpty ? 20 : 14,
                    vertical: 8,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _ProfileDockButton(
                        avatarUrl: user?.avatar,
                        palette: palette,
                        onTap: _openProfile,
                      ),
                      if (dockItems.isNotEmpty) ...[
                        Container(
                          width: 1,
                          height: 26,
                          margin: const EdgeInsets.symmetric(horizontal: 10),
                          color: palette.divider,
                        ),
                        ...dockItems.map((item) {
                          final assetPath =
                              ModuleRegistry.assetPathFor(item.moduleCode);
                          return Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(14),
                              onTap: () => _openModule(item.module),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 6,
                                  vertical: 2,
                                ),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    SizedBox(
                                      width: 36,
                                      height: 36,
                                      child: assetPath != null
                                          ? Image.asset(
                                              assetPath,
                                              fit: BoxFit.contain,
                                              errorBuilder: (_, _, _) => Icon(
                                                ModuleRegistry.iconFor(
                                                  item.module.icon,
                                                ),
                                                color: palette.accent,
                                              ),
                                            )
                                          : Icon(
                                              ModuleRegistry.iconFor(
                                                item.module.icon,
                                              ),
                                              color: palette.accent,
                                            ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      item.module.name,
                                      style: TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w600,
                                        color: palette.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        }),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// 底部 Dock 左侧「我的」个人页入口按钮
class _ProfileDockButton extends StatelessWidget {
  final String? avatarUrl;
  final LakePalette palette;
  final VoidCallback onTap;

  const _ProfileDockButton({
    required this.avatarUrl,
    required this.palette,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final hasNetworkAvatar = avatarUrl != null &&
        (avatarUrl!.startsWith('http://') || avatarUrl!.startsWith('https://'));

    Widget fallbackAvatar() => Image.asset(
          'assets/icons/app-icon.png',
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => Icon(
            Icons.person_rounded,
            size: 20,
            color: palette.accent,
          ),
        );

    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 36,
              height: 36,
              padding: const EdgeInsets.all(2),
              decoration: BoxDecoration(
                color: palette.inputFill,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: palette.glassBorder),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(9),
                child: hasNetworkAvatar
                    ? Image.network(
                        avatarUrl!,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => fallbackAvatar(),
                      )
                    : fallbackAvatar(),
              ),
            ),
            const SizedBox(height: 2),
            Text(
              '我的',
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w600,
                color: palette.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ModuleTile extends StatelessWidget {
  final MenuModuleDTO module;
  final VoidCallback onTap;

  const _ModuleTile({required this.module, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final assetPath = ModuleRegistry.assetPathFor(module.code);
    final colors = ModuleRegistry.gradientFor(module.code);

    return GlassCard(
      onTap: onTap,
      borderRadius: 24,
      padding: const EdgeInsets.fromLTRB(10, 10, 10, 10),
      child: Column(
        children: [
          Expanded(
            child: Center(
              child: assetPath != null
                  ? Image.asset(
                      assetPath,
                      fit: BoxFit.contain,
                      errorBuilder: (_, _, _) => _GradientIcon(
                        colors: colors,
                        icon: ModuleRegistry.iconFor(module.icon),
                      ),
                    )
                  : _GradientIcon(
                      colors: colors,
                      icon: ModuleRegistry.iconFor(module.icon),
                    ),
            ),
          ),
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
            decoration: BoxDecoration(
              color: palette.chipBg,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              module.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: palette.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _GradientIcon extends StatelessWidget {
  final List<Color> colors;
  final IconData icon;

  const _GradientIcon({required this.colors, required this.icon});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 64,
      height: 64,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: colors,
        ),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Icon(icon, size: 32, color: Colors.white),
    );
  }
}
