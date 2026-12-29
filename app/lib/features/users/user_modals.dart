import 'package:flutter/material.dart';
import '../../core/network/api_error.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/auth_models.dart';
import '../../models/rbac_models.dart';
import '../../services/users_api.dart';

/// 新建或编辑人员底部表单弹窗
Future<bool> showUserFormSheet(
  BuildContext context, {
  UserInfo? editingUser,
  required List<RoleDTO> availableRoles,
  List<String> initialRoleIds = const [],
}) async {
  final result = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (ctx) => _UserFormSheet(
      editingUser: editingUser,
      availableRoles: availableRoles,
      initialRoleIds: initialRoleIds,
    ),
  );
  return result == true;
}

class _UserFormSheet extends StatefulWidget {
  final UserInfo? editingUser;
  final List<RoleDTO> availableRoles;
  final List<String> initialRoleIds;

  const _UserFormSheet({
    this.editingUser,
    required this.availableRoles,
    required this.initialRoleIds,
  });

  @override
  State<_UserFormSheet> createState() => _UserFormSheetState();
}

class _UserFormSheetState extends State<_UserFormSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _usernameCtrl;
  late final TextEditingController _passwordCtrl;
  late final TextEditingController _nicknameCtrl;
  late final TextEditingController _emailCtrl;
  late final TextEditingController _phoneCtrl;
  late String _status;
  late Set<String> _selectedRoleIds;
  bool _submitting = false;

  bool get _isEdit => widget.editingUser != null;
  bool get _isEditingAdmin => widget.editingUser?.isAdmin == true;

  @override
  void initState() {
    super.initState();
    final u = widget.editingUser;
    _usernameCtrl = TextEditingController(text: u?.username ?? '');
    _passwordCtrl = TextEditingController();
    _nicknameCtrl = TextEditingController(text: u?.nickname ?? '');
    _emailCtrl = TextEditingController(text: u?.email ?? '');
    _phoneCtrl = TextEditingController(text: u?.phone ?? '');
    _status = u?.status ?? 'active';
    if (_isEdit) {
      _selectedRoleIds = {...widget.initialRoleIds};
    } else {
      // 新建时默认勾选默认角色
      _selectedRoleIds = widget.availableRoles
          .where((r) => r.isDefault && !r.isSystem && r.isEnabled)
          .map((r) => r.id)
          .toSet();
    }
  }

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    _nicknameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      if (_isEdit) {
        await UsersApi.updateUser(
          widget.editingUser!.id,
          nickname: _nicknameCtrl.text,
          email: _emailCtrl.text,
          phone: _phoneCtrl.text,
          status: _isEditingAdmin ? null : _status,
          roleIds: _isEditingAdmin ? null : _selectedRoleIds.toList(),
        );
        if (mounted) {
          showAppToast(context, '人员信息已更新');
          Navigator.of(context).pop(true);
        }
      } else {
        await UsersApi.createUser(
          username: _usernameCtrl.text,
          password: _passwordCtrl.text,
          nickname: _nicknameCtrl.text,
          email: _emailCtrl.text,
          phone: _phoneCtrl.text,
          status: _status,
          roleIds: _selectedRoleIds.isEmpty ? null : _selectedRoleIds.toList(),
        );
        if (mounted) {
          showAppToast(context, '人员账号已创建');
          Navigator.of(context).pop(true);
        }
      }
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final assignableRoles =
        widget.availableRoles.where((r) => !r.isSystem && r.isEnabled).toList();

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + bottomInset),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                _isEdit
                    ? '编辑人员（@${widget.editingUser!.username}）'
                    : '新建普通人员',
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 16),
              if (!_isEdit) ...[
                TextFormField(
                  controller: _usernameCtrl,
                  decoration: const InputDecoration(
                    labelText: '登录用户名 *',
                    hintText: '字母、数字或下划线',
                  ),
                  validator: (v) =>
                      (v == null || v.trim().length < 2) ? '请输入至少 2 位用户名' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _passwordCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: '初始密码 *',
                    hintText: '至少 8 位',
                  ),
                  validator: (v) =>
                      (v == null || v.length < 8) ? '密码长度不能少于 8 位' : null,
                ),
                const SizedBox(height: 12),
              ],
              TextFormField(
                controller: _nicknameCtrl,
                decoration: const InputDecoration(labelText: '昵称'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: '邮箱'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: '手机号'),
              ),
              if (!_isEditingAdmin) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _status,
                  decoration: const InputDecoration(labelText: '账号状态'),
                  items: const [
                    DropdownMenuItem(value: 'active', child: Text('启用')),
                    DropdownMenuItem(value: 'disabled', child: Text('停用')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _status = v);
                  },
                ),
                if (assignableRoles.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  const Text(
                    '绑定业务角色',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: assignableRoles.map((role) {
                      final selected = _selectedRoleIds.contains(role.id);
                      return FilterChip(
                        label: Text(
                          role.isDefault ? '${role.name}（默认）' : role.name,
                        ),
                        selected: selected,
                        onSelected: (checked) {
                          setState(() {
                            if (checked) {
                              _selectedRoleIds.add(role.id);
                            } else {
                              _selectedRoleIds.remove(role.id);
                            }
                          });
                        },
                      );
                    }).toList(),
                  ),
                ],
              ],
              const SizedBox(height: 20),
              SizedBox(
                height: 46,
                child: FilledButton(
                  onPressed: _submitting ? null : _submit,
                  child: _submitting
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(_isEdit ? '保存修改' : '创建账号'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// 重置人员密码弹窗
Future<void> showResetPasswordDialog(
  BuildContext context,
  UserInfo user,
) async {
  final formKey = GlobalKey<FormState>();
  final passwordCtrl = TextEditingController();
  bool submitting = false;

  await showDialog<void>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        title: Text(
          '重置密码（@${user.username}）',
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        ),
        content: Form(
          key: formKey,
          child: TextFormField(
            controller: passwordCtrl,
            obscureText: true,
            autofocus: true,
            decoration: const InputDecoration(
              labelText: '新密码',
              hintText: '至少 8 位',
            ),
            validator: (v) =>
                (v == null || v.length < 8) ? '新密码长度不能少于 8 位' : null,
          ),
        ),
        actions: [
          TextButton(
            onPressed: submitting ? null : () => Navigator.of(ctx).pop(),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: submitting
                ? null
                : () async {
                    if (!formKey.currentState!.validate()) return;
                    setState(() => submitting = true);
                    try {
                      await UsersApi.resetPassword(user.id, passwordCtrl.text);
                      if (ctx.mounted) Navigator.of(ctx).pop();
                      if (context.mounted) {
                        showAppToast(context, '密码已重置，该账号旧会话已失效');
                      }
                    } catch (err) {
                      setState(() => submitting = false);
                      if (context.mounted) {
                        showAppToast(
                          context,
                          formatApiErrorMessage(err),
                          isError: true,
                        );
                      }
                    }
                  },
            child: const Text('确认重置'),
          ),
        ],
      ),
    ),
  );
  passwordCtrl.dispose();
}
