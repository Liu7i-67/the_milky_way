import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/rbac_models.dart';
import '../../services/rbac_api.dart';
import '../../stores/auth_store.dart';
import 'permission_matrix_sheet.dart';

/// 角色管理主页面（新建/编辑/删除角色、默认角色标识、配置菜单与细粒度操作权限）
class RolesScreen extends StatefulWidget {
  const RolesScreen({super.key});

  @override
  State<RolesScreen> createState() => _RolesScreenState();
}

class _RolesScreenState extends State<RolesScreen> {
  List<RoleDTO> _roles = [];
  List<MenuModuleDTO> _modules = [];
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        RbacApi.fetchRoles(),
        RbacApi.fetchAllMenuModules().catchError((_) => <MenuModuleDTO>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _roles = results[0] as List<RoleDTO>;
        _modules = results[1] as List<MenuModuleDTO>;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _showRoleFormSheet({RoleDTO? editing}) async {
    final formKey = GlobalKey<FormState>();
    final codeCtrl = TextEditingController(text: editing?.code ?? '');
    final nameCtrl = TextEditingController(text: editing?.name ?? '');
    final descCtrl = TextEditingController(text: editing?.description ?? '');
    String dataScope = editing?.dataScope ?? 'self';
    bool isEnabled = editing?.isEnabled ?? true;
    bool isDefault = editing?.isDefault ?? false;
    bool submitting = false;

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) {
          final bottomInset = MediaQuery.of(ctx).viewInsets.bottom;
          return Padding(
            padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + bottomInset),
            child: SingleChildScrollView(
              child: Form(
                key: formKey,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      editing != null ? '编辑角色（${editing.name}）' : '新建业务角色',
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 14),
                    if (editing == null) ...[
                      TextFormField(
                        controller: codeCtrl,
                        decoration: const InputDecoration(
                          labelText: '角色编码 *',
                          hintText: '英文小写与下划线，例如：family_editor',
                        ),
                        validator: (v) => (v == null || v.trim().length < 2)
                            ? '请输入至少 2 位角色编码'
                            : null,
                      ),
                      const SizedBox(height: 12),
                    ],
                    TextFormField(
                      controller: nameCtrl,
                      decoration: const InputDecoration(
                        labelText: '角色名称 *',
                        hintText: '例如：家庭编辑',
                      ),
                      validator: (v) => (v == null || v.trim().isEmpty)
                          ? '请输入角色名称'
                          : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: descCtrl,
                      maxLines: 2,
                      decoration: const InputDecoration(labelText: '角色描述'),
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      initialValue: dataScope,
                      decoration: const InputDecoration(labelText: '数据范围'),
                      items: const [
                        DropdownMenuItem(value: 'self', child: Text('我创建的')),
                        DropdownMenuItem(value: 'all', child: Text('全部数据')),
                      ],
                      onChanged: (v) {
                        if (v != null) setState(() => dataScope = v);
                      },
                    ),
                    const SizedBox(height: 8),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('启用角色'),
                      value: isEnabled,
                      onChanged: (v) => setState(() => isEnabled = v),
                    ),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('设为默认角色'),
                      subtitle: const Text(
                        '新建普通人员未显式指定角色时自动绑定',
                        style: TextStyle(fontSize: 12),
                      ),
                      value: isDefault,
                      onChanged: (v) => setState(() => isDefault = v),
                    ),
                    const SizedBox(height: 14),
                    SizedBox(
                      height: 46,
                      child: FilledButton(
                        onPressed: submitting
                            ? null
                            : () async {
                                if (!formKey.currentState!.validate()) return;
                                setState(() => submitting = true);
                                try {
                                  if (editing != null) {
                                    await RbacApi.updateRole(
                                      editing.id,
                                      name: nameCtrl.text,
                                      description: descCtrl.text,
                                      dataScope: dataScope,
                                      isEnabled: isEnabled,
                                      isDefault: isDefault,
                                    );
                                  } else {
                                    await RbacApi.createRole(
                                      code: codeCtrl.text,
                                      name: nameCtrl.text,
                                      description: descCtrl.text,
                                      dataScope: dataScope,
                                      isEnabled: isEnabled,
                                      isDefault: isDefault,
                                    );
                                  }
                                  if (ctx.mounted) Navigator.of(ctx).pop(true);
                                } catch (err) {
                                  setState(() => submitting = false);
                                  if (ctx.mounted) {
                                    showAppToast(
                                      ctx,
                                      formatApiErrorMessage(err),
                                      isError: true,
                                    );
                                  }
                                }
                              },
                        child: Text(editing != null ? '保存修改' : '创建角色'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
    codeCtrl.dispose();
    nameCtrl.dispose();
    descCtrl.dispose();

    if (saved == true) {
      if (mounted) {
        showAppToast(context, editing != null ? '角色已更新' : '角色已创建');
      }
      await _loadData();
    }
  }

  Future<void> _showRolePermissionsSheet(RoleDTO role) async {
    var draft = {
      for (final p in role.permissions) p.moduleCode: p,
    };
    bool saving = false;

    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.78,
          minChildSize: 0.5,
          maxChildSize: 0.94,
          builder: (_, scrollCtrl) => Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        '配置权限 · ${role.name}',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    if (!role.isSystem)
                      FilledButton(
                        onPressed: saving
                            ? null
                            : () async {
                                setState(() => saving = true);
                                try {
                                  await RbacApi.saveRolePermissions(
                                    role.id,
                                    normalizePermissionsPayload(draft),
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
                    PermissionMatrixEditor(
                      modules: _modules,
                      draftMap: draft,
                      readOnly: role.isSystem,
                      onChanged: (next) => setState(() => draft = next),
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
      if (mounted) showAppToast(context, '角色权限已保存');
      await _loadData();
      if (mounted) await context.read<AuthStore>().refreshAccess();
    }
  }

  Future<void> _deleteRole(RoleDTO role) async {
    final ok = await showConfirmDialog(
      context,
      title: '删除角色',
      content: '确认删除业务角色「${role.name}」吗？',
      confirmText: '删除',
      destructive: true,
    );
    if (!ok) return;
    try {
      await RbacApi.deleteRole(role.id);
      if (mounted) {
        showAppToast(context, '角色已删除');
        await _loadData();
      }
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final canCreate = auth.hasPermission('roles', 'create');
    final canUpdate = auth.hasPermission('roles', 'update');
    final canDelete = auth.hasPermission('roles', 'delete');

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('角色管理'),
        actions: [
          IconButton(
            tooltip: '刷新',
            onPressed: _loading ? null : _loadData,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              onPressed: () => _showRoleFormSheet(),
              icon: const Icon(Icons.add_moderator_rounded),
              label: const Text('新建角色'),
            )
          : null,
      body: _loading && _roles.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadData,
              child: _roles.isEmpty
                  ? ListView(
                      children: const [
                        SizedBox(height: 80),
                        EmptyStateView(message: '暂无可查看的角色'),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 92),
                      itemCount: _roles.length,
                      itemBuilder: (context, index) {
                        final role = _roles[index];
                        return GlassCard(
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(14),
                          borderRadius: 18,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      role.name,
                                      style: TextStyle(
                                        fontSize: 15.5,
                                        fontWeight: FontWeight.w700,
                                        color: palette.textPrimary,
                                      ),
                                    ),
                                  ),
                                  if (role.isSystem)
                                    const StatusBadge(
                                      label: '系统内置',
                                      color: Color(0xFFD97706),
                                    ),
                                  if (role.isDefault) ...[
                                    const SizedBox(width: 6),
                                    StatusBadge(
                                      label: '默认角色',
                                      color: palette.accent,
                                    ),
                                  ],
                                  const SizedBox(width: 6),
                                  StatusBadge(
                                    label: role.isEnabled ? '启用' : '停用',
                                    color: role.isEnabled
                                        ? palette.success
                                        : palette.danger,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                '编码：${role.code} · 数据范围：${role.dataScope == 'all' ? '全部' : '我创建的'} · ${role.memberCount} 位成员',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: palette.textSecondary,
                                ),
                              ),
                              if (role.description?.isNotEmpty == true) ...[
                                const SizedBox(height: 4),
                                Text(
                                  role.description!,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    color: palette.textSecondary,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 10),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.end,
                                children: [
                                  TextButton.icon(
                                    onPressed: () =>
                                        _showRolePermissionsSheet(role),
                                    icon: const Icon(
                                      Icons.vpn_key_outlined,
                                      size: 16,
                                    ),
                                    label: Text(
                                      role.isSystem ? '查看权限' : '配置权限',
                                    ),
                                  ),
                                  if (canUpdate && !role.isSystem)
                                    IconButton(
                                      tooltip: '编辑角色',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () =>
                                          _showRoleFormSheet(editing: role),
                                      icon: Icon(
                                        Icons.edit_outlined,
                                        size: 19,
                                        color: palette.accent,
                                      ),
                                    ),
                                  if (canDelete && !role.isSystem)
                                    IconButton(
                                      tooltip: '删除角色',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () => _deleteRole(role),
                                      icon: Icon(
                                        Icons.delete_outline_rounded,
                                        size: 19,
                                        color: palette.danger,
                                      ),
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
