import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/management_models.dart';
import '../../services/families_api.dart';
import '../../stores/auth_store.dart';
import 'family_invitations_tab.dart';
import 'family_members_tab.dart';
import 'family_modals.dart';
import 'family_settings_tab.dart';

/// 家庭管理主页面（多家庭切换、创建/加入/编辑/删除、成员/邀请码/设置三 Tab）
class FamiliesScreen extends StatefulWidget {
  const FamiliesScreen({super.key});

  @override
  State<FamiliesScreen> createState() => _FamiliesScreenState();
}

class _FamiliesScreenState extends State<FamiliesScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  FamilyDetail? _detail;
  List<FamilyMember> _members = [];
  List<FamilyInvitation> _invitations = [];
  List<FamilySetting> _settings = [];
  bool _loading = false;
  String? _loadedFamilyId;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _refreshAll();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _refreshAll({String? targetFamilyId}) async {
    final auth = context.read<AuthStore>();
    setState(() => _loading = true);
    try {
      final families = await auth.refreshFamilies();
      final familyId = targetFamilyId ?? auth.activeFamily?.id ?? families.firstOrNull?.id;
      if (familyId == null) {
        if (!mounted) return;
        setState(() {
          _detail = null;
          _members = [];
          _invitations = [];
          _settings = [];
          _loadedFamilyId = null;
        });
        return;
      }
      if (familyId != auth.currentFamilyId) {
        await auth.setCurrentFamilyId(familyId);
      }

      final detail = await FamiliesApi.fetchFamilyDetail(familyId);
      final results = await Future.wait([
        FamiliesApi.fetchMembers(familyId).catchError((_) => <FamilyMember>[]),
        FamiliesApi.fetchInvitations(familyId)
            .catchError((_) => <FamilyInvitation>[]),
        FamiliesApi.fetchSettings(familyId).catchError((_) => <FamilySetting>[]),
      ]);

      if (!mounted) return;
      setState(() {
        _detail = detail;
        _members = results[0] as List<FamilyMember>;
        _invitations = results[1] as List<FamilyInvitation>;
        _settings = results[2] as List<FamilySetting>;
        _loadedFamilyId = familyId;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _deleteCurrentFamily() async {
    final detail = _detail;
    if (detail == null) return;
    final ok = await showConfirmDialog(
      context,
      title: '删除家庭',
      content: '确认删除「${detail.name}」吗？该操作不可恢复。',
      confirmText: '确认删除',
      destructive: true,
    );
    if (!ok) return;
    try {
      await FamiliesApi.deleteFamily(detail.id);
      if (mounted) {
        showAppToast(context, '家庭已删除');
        await _refreshAll();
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
    final families = auth.families;
    final canCreate = auth.hasPermission('families', 'create');
    final canJoin = auth.hasPermission('families', 'join_by_code');
    final canEdit = auth.hasPermission('families', 'edit_family');
    final canDelete = auth.hasPermission('families', 'delete_family');

    final isOwnerOrAdmin =
        auth.isSuperAdmin || _detail?.myRole == 'owner' || _detail?.myRole == 'admin';
    final isOwner = auth.isSuperAdmin || _detail?.myRole == 'owner';

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('家庭管理'),
        actions: [
          if (canJoin)
            IconButton(
              tooltip: '邀请码加入',
              onPressed: () async {
                final joined = await showJoinFamilyDialog(context);
                if (joined != null && context.mounted) {
                  showAppToast(context, '已加入「${joined.name}」');
                  await _refreshAll(targetFamilyId: joined.id);
                }
              },
              icon: const Icon(Icons.group_add_outlined),
            ),
          if (canCreate)
            IconButton(
              tooltip: '创建家庭',
              onPressed: () async {
                final created = await showFamilyFormDialog(context);
                if (created != null && context.mounted) {
                  showAppToast(context, '已创建「${created.name}」');
                  await _refreshAll(targetFamilyId: created.id);
                }
              },
              icon: const Icon(Icons.add_home_outlined),
            ),
          IconButton(
            tooltip: '刷新',
            onPressed: _loading ? null : () => _refreshAll(),
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: Column(
        children: [
          // 家庭切换与详情卡片
          if (families.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: GlassCard(
                padding: const EdgeInsets.all(12),
                borderRadius: 18,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    DropdownButtonFormField<String>(
                      initialValue: families.any((f) => f.id == _loadedFamilyId)
                          ? _loadedFamilyId
                          : families.first.id,
                      decoration: const InputDecoration(
                        labelText: '当前家庭',
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                      ),
                      items: families
                          .map((f) => DropdownMenuItem(
                                value: f.id,
                                child: Text(
                                  '${f.name}（${f.myRoleLabel} · ${f.memberCount}人）',
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ))
                          .toList(),
                      onChanged: (id) {
                        if (id != null && id != _loadedFamilyId) {
                          _refreshAll(targetFamilyId: id);
                        }
                      },
                    ),
                    if (_detail != null) ...[
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              _detail!.description?.isNotEmpty == true
                                  ? _detail!.description!
                                  : '共 ${_detail!.memberCount} 位成员 · 我的角色：${_detail!.myRole == 'owner' ? '房主' : _detail!.myRole == 'admin' ? '管理员' : '成员'}',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: palette.textSecondary,
                              ),
                            ),
                          ),
                          if (canEdit && isOwnerOrAdmin)
                            IconButton(
                              tooltip: '编辑家庭',
                              visualDensity: VisualDensity.compact,
                              onPressed: () async {
                                final updated = await showFamilyFormDialog(
                                  context,
                                  editing: _detail,
                                );
                                if (updated != null && context.mounted) {
                                  showAppToast(context, '家庭信息已更新');
                                  await _refreshAll(targetFamilyId: updated.id);
                                }
                              },
                              icon: Icon(
                                Icons.edit_outlined,
                                size: 19,
                                color: palette.accent,
                              ),
                            ),
                          if (canDelete && isOwner)
                            IconButton(
                              tooltip: '删除家庭',
                              visualDensity: VisualDensity.compact,
                              onPressed: _deleteCurrentFamily,
                              icon: Icon(
                                Icons.delete_outline_rounded,
                                size: 19,
                                color: palette.danger,
                              ),
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ),

          if (_detail == null)
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : EmptyStateView(
                      icon: Icons.home_work_outlined,
                      message: '你还没有加入任何家庭，点击右上角创建或使用邀请码加入',
                      action: Wrap(
                        spacing: 10,
                        children: [
                          if (canCreate)
                            FilledButton.icon(
                              onPressed: () async {
                                final created = await showFamilyFormDialog(context);
                                if (created != null && mounted) {
                                  await _refreshAll(targetFamilyId: created.id);
                                }
                              },
                              icon: const Icon(Icons.add_rounded),
                              label: const Text('创建家庭'),
                            ),
                          if (canJoin)
                            OutlinedButton.icon(
                              onPressed: () async {
                                final joined = await showJoinFamilyDialog(context);
                                if (joined != null && mounted) {
                                  await _refreshAll(targetFamilyId: joined.id);
                                }
                              },
                              icon: const Icon(Icons.group_add_outlined),
                              label: const Text('邀请码加入'),
                            ),
                        ],
                      ),
                    ),
            )
          else ...[
            TabBar(
              controller: _tabController,
              tabs: [
                Tab(text: '成员 (${_members.length})'),
                Tab(text: '邀请码 (${_invitations.length})'),
                Tab(text: '设置 (${_settings.length})'),
              ],
            ),
            Expanded(
              child: _loading && _detail == null
                  ? const Center(child: CircularProgressIndicator())
                  : TabBarView(
                      controller: _tabController,
                      children: [
                        FamilyMembersTab(
                          family: _detail!,
                          members: _members,
                          onRefresh: _refreshAll,
                        ),
                        FamilyInvitationsTab(
                          family: _detail!,
                          invitations: _invitations,
                          onRefresh: _refreshAll,
                        ),
                        FamilySettingsTab(
                          family: _detail!,
                          settings: _settings,
                          onRefresh: _refreshAll,
                        ),
                      ],
                    ),
            ),
          ],
        ],
      ),
    );
  }
}
