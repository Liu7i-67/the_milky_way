import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../core/widgets/theme_switcher.dart';
import '../../models/rbac_models.dart';
import '../../stores/auth_store.dart';
import '../data_dict/data_dict_screen.dart';
import '../diary/diary_screen.dart';
import '../families/families_screen.dart';
import '../rbac/permissions_screen.dart';
import '../rbac/roles_screen.dart';
import '../users/users_screen.dart';
import 'module_registry.dart';

/// 系统功能菜单主页（搜索、家庭切换、权限标签、模块网格、底部最近访问 Dock）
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
      default:
        showAppToast(context, '模块「${mod.name}」暂未在 APP 端实现');
        return;
    }

    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => target!),
    );
  }

  Future<void> _confirmLogout() async {
    final ok = await showConfirmDialog(
      context,
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      confirmText: '退出',
      destructive: true,
    );
    if (ok && mounted) {
      await context.read<AuthStore>().logout();
    }
  }

  Future<void> _showFamilyPicker() async {
    final auth = context.read<AuthStore>();
    final palette = context.read<ThemeStore>().palette;
    if (auth.families.length <= 1) return;
    final activeId = auth.activeFamily?.id;

    final selected = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 4, 20, 12),
              child: Text(
                '切换当前家庭',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
              ),
            ),
            ...auth.families.map((family) {
              final isCurrent = family.id == activeId;
              return ListTile(
                leading: CircleAvatar(
                  backgroundColor: palette.accentSoft,
                  child: Icon(Icons.home_rounded, color: palette.accent),
                ),
                title: Text(
                  family.name,
                  style: TextStyle(
                    fontWeight: isCurrent ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
                subtitle: Text('${family.myRoleLabel} · ${family.memberCount} 位成员'),
                trailing: isCurrent
                    ? Icon(Icons.check_circle_rounded, color: palette.accent)
                    : null,
                onTap: () => Navigator.of(ctx).pop(family.id),
              );
            }),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );

    if (selected != null && selected != activeId && mounted) {
      final target = auth.families.firstWhere((f) => f.id == selected);
      await auth.setCurrentFamilyId(selected, touch: true);
      if (mounted) {
        showAppToast(context, '已切换至「${target.name}」');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final user = auth.user;
    final access = auth.access;
    final activeFamily = auth.activeFamily;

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
                // 顶部用户信息与操作栏
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  child: GlassCard(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    borderRadius: 20,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              padding: const EdgeInsets.all(4),
                              decoration: BoxDecoration(
                                color: palette.inputFill,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: palette.glassBorder),
                              ),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(10),
                                child: Image.asset(
                                  'assets/icons/app-icon.png',
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, _, _) => Icon(
                                    Icons.waves_rounded,
                                    color: palette.accent,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '你好，${user?.displayName ?? '湖畔访客'}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                      color: palette.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '可见 ${allModules.length} 个功能模块',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: palette.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const ThemeSwitcherButton(),
                            const SizedBox(width: 6),
                            IconButton(
                              tooltip: '退出登录',
                              onPressed: _confirmLogout,
                              icon: Icon(
                                Icons.logout_rounded,
                                size: 20,
                                color: palette.textPrimary,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            StatusBadge(
                              label: auth.isSuperAdmin ? '超级管理员' : '普通用户',
                              color: auth.isSuperAdmin
                                  ? const Color(0xFFD97706)
                                  : palette.textSecondary,
                              icon: auth.isSuperAdmin
                                  ? Icons.workspace_premium_rounded
                                  : Icons.person_rounded,
                            ),
                            if (access != null)
                              StatusBadge(
                                label:
                                    '数据：${access.dataScope == 'all' ? '全部' : '我创建的'}',
                                color: palette.accent,
                              ),
                            if (activeFamily != null)
                              GestureDetector(
                                onTap: auth.families.length > 1
                                    ? _showFamilyPicker
                                    : null,
                                child: StatusBadge(
                                  label: auth.families.length > 1
                                      ? '${activeFamily.name} ▾'
                                      : activeFamily.name,
                                  color: palette.success,
                                  icon: Icons.home_rounded,
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),

                // 搜索框
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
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

                // 模块卡片网格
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
                        : LayoutBuilder(
                            builder: (context, constraints) {
                              final width = constraints.maxWidth;
                              final crossAxisCount = width >= 900
                                  ? 5
                                  : width >= 640
                                      ? 4
                                      : width >= 420
                                          ? 3
                                          : 2;
                              return GridView.builder(
                                padding: EdgeInsets.fromLTRB(
                                  16,
                                  8,
                                  16,
                                  dockItems.isNotEmpty ? 108 : 24,
                                ),
                                gridDelegate:
                                    SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: crossAxisCount,
                                  mainAxisSpacing: 12,
                                  crossAxisSpacing: 12,
                                  childAspectRatio: 0.96,
                                ),
                                itemCount: filtered.length,
                                itemBuilder: (context, index) => _ModuleTile(
                                  module: filtered[index],
                                  onTap: () => _openModule(filtered[index]),
                                ),
                              );
                            },
                          ),
                  ),
                ),
              ],
            ),

            // 底部最近访问拓展坞（最多 3 个）
            if (dockItems.isNotEmpty)
              Positioned(
                left: 16,
                right: 16,
                bottom: 14,
                child: Center(
                  child: GlassCard(
                    borderRadius: 26,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 8,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          '最近访问',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: palette.textSecondary,
                          ),
                        ),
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
