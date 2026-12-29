import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/auth_models.dart';
import '../../models/rbac_models.dart';
import '../../services/rbac_api.dart';
import '../../services/users_api.dart';
import '../../stores/auth_store.dart';
import 'user_modals.dart';

/// 人员管理页面（游标分页、多条件筛选、新建/编辑/重置密码/启停）
class UsersScreen extends StatefulWidget {
  const UsersScreen({super.key});

  @override
  State<UsersScreen> createState() => _UsersScreenState();
}

class _UsersScreenState extends State<UsersScreen> {
  final _searchCtrl = TextEditingController();
  String _statusFilter = ''; // '' | 'active' | 'disabled'
  String _roleFilter = ''; // '' | 'user' | 'admin'

  bool get _hasActiveFilters =>
      _searchCtrl.text.trim().isNotEmpty ||
      _statusFilter.isNotEmpty ||
      _roleFilter.isNotEmpty;

  List<UserInfo> _users = [];
  List<RoleDTO> _roles = [];
  Map<String, List<String>> _userRoleIdsMap = {};
  String? _nextCursor;
  bool _loading = false;
  bool _loadingMore = false;

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadInitial() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        UsersApi.fetchUsers(
          limit: 20,
          status: _statusFilter.isEmpty ? null : _statusFilter,
          role: _roleFilter.isEmpty ? null : _roleFilter,
          search: _searchCtrl.text,
        ),
        RbacApi.fetchRoles().catchError((_) => <RoleDTO>[]),
        RbacApi.fetchRbacUsers().catchError((_) => <RbacUserSummary>[]),
      ]);
      final page = results[0] as dynamic;
      final roles = results[1] as List<RoleDTO>;
      final rbacUsers = results[2] as List<RbacUserSummary>;

      if (!mounted) return;
      setState(() {
        _users = page.items as List<UserInfo>;
        _nextCursor = page.nextCursor as String?;
        _roles = roles;
        _userRoleIdsMap = {
          for (final ru in rbacUsers) ru.id: ru.roles.map((r) => r.id).toList(),
        };
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadMore() async {
    if (_nextCursor == null || _loadingMore) return;
    setState(() => _loadingMore = true);
    try {
      final page = await UsersApi.fetchUsers(
        limit: 20,
        cursor: _nextCursor,
        status: _statusFilter.isEmpty ? null : _statusFilter,
        role: _roleFilter.isEmpty ? null : _roleFilter,
        search: _searchCtrl.text,
      );
      if (!mounted) return;
      setState(() {
        _users = [..._users, ...page.items];
        _nextCursor = page.nextCursor;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  Future<void> _toggleStatus(UserInfo user) async {
    final nextStatus = user.isActive ? 'disabled' : 'active';
    final label = nextStatus == 'active' ? '启用' : '停用';
    final ok = await showConfirmDialog(
      context,
      title: '$label账号',
      content: '确认$label「${user.displayName}（@${user.username}）」吗？',
      confirmText: label,
      destructive: nextStatus == 'disabled',
    );
    if (!ok) return;
    try {
      await UsersApi.updateUser(user.id, status: nextStatus);
      if (mounted) {
        showAppToast(context, '已$label账号');
        await _loadInitial();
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
    final canCreate = auth.hasPermission('users', 'create');
    final canUpdate = auth.hasPermission('users', 'update');
    final canResetPwd = auth.hasPermission('users', 'reset_password');
    final canToggle = auth.hasPermission('users', 'toggle_status');

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('人员管理'),
        actions: [
          Builder(
            builder: (ctx) => FilterDrawerButton(
              hasActiveFilters: _hasActiveFilters,
              onPressed: () => Scaffold.of(ctx).openEndDrawer(),
            ),
          ),
          IconButton(
            tooltip: '刷新',
            onPressed: _loading ? null : _loadInitial,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '人员筛选',
        onReset: () {
          _searchCtrl.clear();
          setState(() {
            _statusFilter = '';
            _roleFilter = '';
          });
          _loadInitial();
        },
        onApply: _loadInitial,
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
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(
            initialValue: _statusFilter,
            decoration: const InputDecoration(labelText: '账号状态'),
            items: const [
              DropdownMenuItem(value: '', child: Text('全部状态')),
              DropdownMenuItem(value: 'active', child: Text('启用')),
              DropdownMenuItem(value: 'disabled', child: Text('停用')),
            ],
            onChanged: (v) => setState(() => _statusFilter = v ?? ''),
          ),
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(
            initialValue: _roleFilter,
            decoration: const InputDecoration(labelText: '账号类型'),
            items: const [
              DropdownMenuItem(value: '', child: Text('全部类型')),
              DropdownMenuItem(value: 'user', child: Text('普通用户')),
              DropdownMenuItem(value: 'admin', child: Text('超级管理员')),
            ],
            onChanged: (v) => setState(() => _roleFilter = v ?? ''),
          ),
        ],
      ),
      floatingActionButton: canCreate
          ? FloatingActionButton.extended(
              onPressed: () async {
                final created = await showUserFormSheet(
                  context,
                  availableRoles: _roles,
                );
                if (created) await _loadInitial();
              },
              icon: const Icon(Icons.person_add_rounded),
              label: const Text('新建人员'),
            )
          : null,
      body: _loading && _users.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadInitial,
              child: _users.isEmpty
                  ? ListView(
                      children: const [
                        SizedBox(height: 80),
                        EmptyStateView(message: '暂无符合条件的人员记录'),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 92),
                      itemCount: _users.length + (_nextCursor != null ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (index == _users.length) {
                          return Padding(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            child: Center(
                              child: OutlinedButton(
                                onPressed: _loadingMore ? null : _loadMore,
                                child: _loadingMore
                                    ? const SizedBox(
                                        width: 16,
                                        height: 16,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : const Text('加载更多'),
                              ),
                            ),
                          );
                        }
                        final user = _users[index];
                        return _UserCard(
                          user: user,
                          palette: palette,
                          canUpdate: canUpdate,
                          canResetPwd: canResetPwd,
                          canToggle: canToggle && !user.isAdmin,
                          onEdit: () async {
                            final updated = await showUserFormSheet(
                              context,
                              editingUser: user,
                              availableRoles: _roles,
                              initialRoleIds:
                                  _userRoleIdsMap[user.id] ?? const [],
                            );
                            if (updated) await _loadInitial();
                          },
                          onResetPwd: () =>
                              showResetPasswordDialog(context, user),
                          onToggleStatus: () => _toggleStatus(user),
                        );
                      },
                    ),
            ),
    );
  }
}

class _UserCard extends StatelessWidget {
  final UserInfo user;
  final dynamic palette;
  final bool canUpdate;
  final bool canResetPwd;
  final bool canToggle;
  final VoidCallback onEdit;
  final VoidCallback onResetPwd;
  final VoidCallback onToggleStatus;

  const _UserCard({
    required this.user,
    required this.palette,
    required this.canUpdate,
    required this.canResetPwd,
    required this.canToggle,
    required this.onEdit,
    required this.onResetPwd,
    required this.onToggleStatus,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      borderRadius: 18,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: palette.accentSoft,
                child: Text(
                  user.displayName.characters.first,
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: palette.accent,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            user.displayName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: palette.textPrimary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        StatusBadge(
                          label: user.isActive ? '启用' : '停用',
                          color: user.isActive
                              ? palette.success
                              : palette.danger,
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '@${user.username}${user.isAdmin ? ' · 超级管理员' : ' · 普通用户'}',
                      style: TextStyle(
                        fontSize: 12,
                        color: palette.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if ((user.email?.isNotEmpty ?? false) ||
              (user.phone?.isNotEmpty ?? false)) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 12,
              runSpacing: 4,
              children: [
                if (user.email?.isNotEmpty ?? false)
                  Text(
                    '邮箱：${user.email}',
                    style: TextStyle(fontSize: 12, color: palette.textSecondary),
                  ),
                if (user.phone?.isNotEmpty ?? false)
                  Text(
                    '电话：${user.phone}',
                    style: TextStyle(fontSize: 12, color: palette.textSecondary),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: Text(
                  '最近登录：${formatLocalDateTime(user.lastLoginAt)}',
                  style: TextStyle(fontSize: 11.5, color: palette.textSecondary),
                ),
              ),
              if (canUpdate)
                IconButton(
                  tooltip: '编辑人员',
                  visualDensity: VisualDensity.compact,
                  onPressed: onEdit,
                  icon: Icon(Icons.edit_outlined, size: 19, color: palette.accent),
                ),
              if (canResetPwd)
                IconButton(
                  tooltip: '重置密码',
                  visualDensity: VisualDensity.compact,
                  onPressed: onResetPwd,
                  icon: Icon(
                    Icons.lock_reset_rounded,
                    size: 19,
                    color: palette.warning,
                  ),
                ),
              if (canToggle)
                IconButton(
                  tooltip: user.isActive ? '停用账号' : '启用账号',
                  visualDensity: VisualDensity.compact,
                  onPressed: onToggleStatus,
                  icon: Icon(
                    user.isActive
                        ? Icons.block_rounded
                        : Icons.check_circle_outline_rounded,
                    size: 19,
                    color: user.isActive ? palette.danger : palette.success,
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
