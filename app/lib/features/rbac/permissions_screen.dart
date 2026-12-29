import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/rbac_models.dart';
import '../../services/rbac_api.dart';
import '../../stores/auth_store.dart';
import 'permission_matrix_sheet.dart';

/// 权限管理主页面（人员角色绑定、直授数据权限与直授菜单/操作权限）
class PermissionsScreen extends StatefulWidget {
  const PermissionsScreen({super.key});

  @override
  State<PermissionsScreen> createState() => _PermissionsScreenState();
}

class _PermissionsScreenState extends State<PermissionsScreen> {
  final _searchCtrl = TextEditingController();
  List<RbacUserSummary> _users = [];
  List<RoleDTO> _roles = [];
  List<MenuModuleDTO> _modules = [];
  bool _loading = false;
  String _keyword = '';

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        RbacApi.fetchRbacUsers(),
        RbacApi.fetchRoles().catchError((_) => <RoleDTO>[]),
        RbacApi.fetchAllMenuModules().catchError((_) => <MenuModuleDTO>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _users = results[0] as List<RbacUserSummary>;
        _roles = results[1] as List<RoleDTO>;
        _modules = results[2] as List<MenuModuleDTO>;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openAccessEditor(RbacUserSummary user) async {
    final canUpdate = context.read<AuthStore>().hasPermission('permissions', 'update');
    final readOnly = user.isSuperAdmin || !canUpdate;

    var selectedRoleIds = user.roles.map((r) => r.id).toSet();
    String? directDataScope = user.directDataScope;
    var draftPerms = {
      for (final p in user.directPermissions) p.moduleCode: p,
    };
    bool saving = false;

    final assignableRoles = _roles.where((r) => !r.isSystem).toList();

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.85,
          minChildSize: 0.5,
          maxChildSize: 0.95,
          builder: (_, scrollCtrl) => Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '权限配置 · ${user.displayName}',
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            user.isSuperAdmin
                                ? '超级管理员默认拥有全部权限（不可修改）'
                                : '@${user.username}',
                            style: const TextStyle(fontSize: 12),
                          ),
                        ],
                      ),
                    ),
                    if (!readOnly)
                      FilledButton(
                        onPressed: saving
                            ? null
                            : () async {
                                setState(() => saving = true);
                                try {
                                  await RbacApi.saveUserAccess(
                                    user.id,
                                    roleIds: selectedRoleIds.toList(),
                                    directDataScope: directDataScope,
                                    includeDirectDataScope: true,
                                    directPermissions:
                                        normalizePermissionsPayload(draftPerms),
                                  );
                                  if (ctx.mounted) Navigator.of(ctx).pop(true);
                                } catch (err) {
                                  setState(() => saving = false);
                                  if (ctx.mounted) {
                                    showAppToast(
                                      ctx,
                                      formatApiErrorMessage(err),
                                      isError: true,
                                    );
                                  }
                                }
                              },
                        child: Text(saving ? '保存中...' : '保存'),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: ListView(
                  controller: scrollCtrl,
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                  children: [
                    const Text(
                      '绑定业务角色',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 8),
                    if (assignableRoles.isEmpty)
                      const Text('暂无可分配的业务角色')
                    else
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        children: assignableRoles.map((r) {
                          final selected = selectedRoleIds.contains(r.id);
                          return FilterChip(
                            label: Text(r.name),
                            selected: selected,
                            onSelected: readOnly
                                ? null
                                : (checked) {
                                    setState(() {
                                      if (checked) {
                                        selectedRoleIds.add(r.id);
                                      } else {
                                        selectedRoleIds.remove(r.id);
                                      }
                                    });
                                  },
                          );
                        }).toList(),
                      ),
                    const SizedBox(height: 16),
                    DropdownButtonFormField<String?>(
                      initialValue: directDataScope,
                      decoration: const InputDecoration(
                        labelText: '直授数据范围（覆盖角色）',
                      ),
                      items: const [
                        DropdownMenuItem<String?>(
                          value: null,
                          child: Text('跟随所属角色'),
                        ),
                        DropdownMenuItem<String?>(
                          value: 'self',
                          child: Text('我创建的'),
                        ),
                        DropdownMenuItem<String?>(
                          value: 'all',
                          child: Text('全部数据'),
                        ),
                      ],
                      onChanged: readOnly
                          ? null
                          : (v) => setState(() => directDataScope = v),
                    ),
                    const SizedBox(height: 18),
                    const Text(
                      '直授菜单与操作权限',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 8),
                    PermissionMatrixEditor(
                      modules: _modules,
                      draftMap: draftPerms,
                      readOnly: readOnly,
                      onChanged: (next) => setState(() => draftPerms = next),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );

    if (saved == true) {
      if (mounted) showAppToast(context, '人员权限已保存');
      await _loadData();
      if (mounted) await context.read<AuthStore>().refreshAccess();
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final q = _keyword.trim().toLowerCase();
    final filtered = q.isEmpty
        ? _users
        : _users
            .where((u) =>
                u.displayName.toLowerCase().contains(q) ||
                u.username.toLowerCase().contains(q))
            .toList();

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('权限管理'),
        actions: [
          Builder(
            builder: (ctx) => FilterDrawerButton(
              hasActiveFilters: _keyword.trim().isNotEmpty,
              onPressed: () => Scaffold.of(ctx).openEndDrawer(),
            ),
          ),
          IconButton(
            tooltip: '刷新',
            onPressed: _loading ? null : _loadData,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '人员筛选',
        onReset: () {
          _searchCtrl.clear();
          setState(() => _keyword = '');
        },
        onApply: () => setState(() => _keyword = _searchCtrl.text),
        children: [
          TextField(
            controller: _searchCtrl,
            textInputAction: TextInputAction.search,
            decoration: const InputDecoration(
              labelText: '关键字',
              hintText: '搜索用户名或昵称...',
              prefixIcon: Icon(Icons.search_rounded, size: 20),
            ),
          ),
        ],
      ),
      body: _loading && _users.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadData,
              child: filtered.isEmpty
                  ? ListView(
                      children: const [
                        SizedBox(height: 80),
                        EmptyStateView(message: '未找到匹配的人员'),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                      itemCount: filtered.length,
                      itemBuilder: (context, index) {
                        final u = filtered[index];
                        return GlassCard(
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(14),
                          borderRadius: 18,
                          onTap: () => _openAccessEditor(u),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      '${u.displayName}（@${u.username}）',
                                      style: TextStyle(
                                        fontSize: 14.5,
                                        fontWeight: FontWeight.w700,
                                        color: palette.textPrimary,
                                      ),
                                    ),
                                  ),
                                  StatusBadge(
                                    label: u.isSuperAdmin
                                        ? '超级管理员'
                                        : '生效：${u.effectiveDataScope == 'all' ? '全部' : '我创建的'}',
                                    color: u.isSuperAdmin
                                        ? const Color(0xFFD97706)
                                        : palette.accent,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: u.roles.isEmpty
                                    ? [
                                        Text(
                                          '未绑定角色 · 直授模块 ${u.directPermissions.length} 个',
                                          style: TextStyle(
                                            fontSize: 12,
                                            color: palette.textSecondary,
                                          ),
                                        ),
                                      ]
                                    : [
                                        ...u.roles.map((r) => StatusBadge(
                                              label: r.name,
                                              color: palette.success,
                                            )),
                                        StatusBadge(
                                          label:
                                              '直授 ${u.directPermissions.length} 项',
                                          color: palette.textSecondary,
                                        ),
                                      ],
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            ),
    );
  }
}
