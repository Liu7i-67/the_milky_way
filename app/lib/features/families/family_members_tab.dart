import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/management_models.dart';
import '../../services/families_api.dart';
import '../../stores/auth_store.dart';

/// 家庭成员管理 Tab（含用户名校验 lookup、添加成员、改角色/别名、移除、转让房主）
class FamilyMembersTab extends StatelessWidget {
  final FamilyDetail family;
  final List<FamilyMember> members;
  final Future<void> Function() onRefresh;

  const FamilyMembersTab({
    super.key,
    required this.family,
    required this.members,
    required this.onRefresh,
  });

  Future<void> _showAddMemberSheet(BuildContext context) async {
    final usernameCtrl = TextEditingController();
    final aliasCtrl = TextEditingController();
    String role = 'member';
    FamilyMemberLookupResult? lookup;
    bool checking = false;
    bool submitting = false;

    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) {
          final bottomInset = MediaQuery.of(ctx).viewInsets.bottom;
          return Padding(
            padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + bottomInset),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  '添加家庭成员',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: usernameCtrl,
                        decoration: const InputDecoration(
                          labelText: '目标用户名 *',
                          hintText: '输入用户名并点击查询',
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton.tonal(
                      onPressed: checking
                          ? null
                          : () async {
                              final u = usernameCtrl.text.trim();
                              if (u.isEmpty) return;
                              setState(() => checking = true);
                              try {
                                final res = await FamiliesApi.lookupMember(
                                  family.id,
                                  username: u,
                                );
                                setState(() => lookup = res);
                              } catch (err) {
                                if (context.mounted) {
                                  showAppToast(
                                    context,
                                    formatApiErrorMessage(err),
                                    isError: true,
                                  );
                                }
                              } finally {
                                setState(() => checking = false);
                              }
                            },
                      child: checking
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('查询'),
                    ),
                  ],
                ),
                if (lookup != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    !lookup!.found
                        ? '未找到对应启用账号'
                        : lookup!.alreadyMember
                            ? '「${lookup!.nickname ?? lookup!.username}」已是本家庭成员'
                            : '已找到：${lookup!.nickname ?? ''}（@${lookup!.username}）',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: lookup!.found && !lookup!.alreadyMember
                          ? const Color(0xFF059669)
                          : const Color(0xFFE11D48),
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: role,
                  decoration: const InputDecoration(labelText: '家庭角色'),
                  items: const [
                    DropdownMenuItem(value: 'member', child: Text('普通成员')),
                    DropdownMenuItem(value: 'admin', child: Text('管理员')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => role = v);
                  },
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: aliasCtrl,
                  decoration: const InputDecoration(
                    labelText: '家庭别名',
                    hintText: '可选',
                  ),
                ),
                const SizedBox(height: 18),
                SizedBox(
                  height: 46,
                  child: FilledButton(
                    onPressed: submitting
                        ? null
                        : () async {
                            final u = usernameCtrl.text.trim();
                            if (u.isEmpty) {
                              showAppToast(context, '请输入用户名', isError: true);
                              return;
                            }
                            setState(() => submitting = true);
                            try {
                              await FamiliesApi.addMember(
                                family.id,
                                userId: lookup?.userId,
                                username: lookup?.userId == null ? u : null,
                                role: role,
                                alias: aliasCtrl.text,
                              );
                              if (ctx.mounted) Navigator.of(ctx).pop(true);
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
                    child: const Text('确认添加'),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );

    usernameCtrl.dispose();
    aliasCtrl.dispose();
    if (added == true) {
      if (context.mounted) showAppToast(context, '成员已添加');
      await onRefresh();
    }
  }

  Future<void> _showEditMemberDialog(
    BuildContext context,
    FamilyMember member,
  ) async {
    final aliasCtrl = TextEditingController(text: member.alias ?? '');
    String role = member.role;
    final isOwner = member.role == 'owner';

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: Text(
            '编辑成员（${member.displayName}）',
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!isOwner) ...[
                DropdownButtonFormField<String>(
                  initialValue: role,
                  decoration: const InputDecoration(labelText: '家庭角色'),
                  items: const [
                    DropdownMenuItem(value: 'member', child: Text('成员')),
                    DropdownMenuItem(value: 'admin', child: Text('管理员')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => role = v);
                  },
                ),
                const SizedBox(height: 12),
              ],
              TextField(
                controller: aliasCtrl,
                decoration: const InputDecoration(labelText: '家庭别名/称呼'),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('取消'),
            ),
            FilledButton(
              onPressed: () async {
                try {
                  await FamiliesApi.updateMember(
                    family.id,
                    member.userId,
                    role: isOwner ? null : role,
                    alias: aliasCtrl.text,
                  );
                  if (ctx.mounted) Navigator.of(ctx).pop(true);
                } catch (err) {
                  if (context.mounted) {
                    showAppToast(
                      context,
                      formatApiErrorMessage(err),
                      isError: true,
                    );
                  }
                }
              },
              child: const Text('保存'),
            ),
          ],
        ),
      ),
    );
    aliasCtrl.dispose();
    if (saved == true) {
      if (context.mounted) showAppToast(context, '成员信息已更新');
      await onRefresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final canAdd = auth.hasPermission('families', 'add_member');
    final canEdit = auth.hasPermission('families', 'edit_member');
    final canRemove = auth.hasPermission('families', 'remove_member');
    final canTransfer = auth.hasPermission('families', 'transfer_ownership');
    final isFamilyManager =
        auth.isSuperAdmin || family.myRole == 'owner' || family.myRole == 'admin';
    final isOwnerOrAdmin = auth.isSuperAdmin || family.myRole == 'owner';

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 32),
        children: [
          if (canAdd && isFamilyManager)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Align(
                alignment: Alignment.centerRight,
                child: FilledButton.icon(
                  onPressed: () => _showAddMemberSheet(context),
                  icon: const Icon(Icons.person_add_alt_1_rounded, size: 18),
                  label: const Text('添加成员'),
                ),
              ),
            ),
          if (members.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: EmptyStateView(message: '当前家庭暂无成员'),
            )
          else
            ...members.map((m) {
              final roleColor = m.role == 'owner'
                  ? const Color(0xFFD97706)
                  : m.role == 'admin'
                      ? palette.accent
                      : palette.textSecondary;
              return GlassCard(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                borderRadius: 18,
                child: Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: roleColor.withValues(alpha: 0.16),
                      child: Text(
                        m.displayName.characters.first,
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: roleColor,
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
                                  m.displayName,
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
                              StatusBadge(label: m.roleLabel, color: roleColor),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '@${m.username} · 加入于 ${formatLocalDateTime(m.joinedAt)}',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: palette.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if ((canEdit && isFamilyManager) ||
                        (canRemove && isFamilyManager && m.role != 'owner') ||
                        (canTransfer && isOwnerOrAdmin && m.role != 'owner'))
                      PopupMenuButton<String>(
                        onSelected: (action) async {
                          if (action == 'edit') {
                            await _showEditMemberDialog(context, m);
                          } else if (action == 'transfer') {
                            final ok = await showConfirmDialog(
                              context,
                              title: '转让房主',
                              content:
                                  '确认将「${family.name}」的房主身份转让给「${m.displayName}」吗？',
                              confirmText: '确认转让',
                              destructive: true,
                            );
                            if (!ok) return;
                            try {
                              await FamiliesApi.transferOwnership(
                                family.id,
                                m.userId,
                              );
                              if (context.mounted) {
                                showAppToast(context, '房主已转让');
                              }
                              await onRefresh();
                            } catch (err) {
                              if (context.mounted) {
                                showAppToast(
                                  context,
                                  formatApiErrorMessage(err),
                                  isError: true,
                                );
                              }
                            }
                          } else if (action == 'remove') {
                            final ok = await showConfirmDialog(
                              context,
                              title: '移除成员',
                              content: '确认将「${m.displayName}」移出本家庭吗？',
                              confirmText: '移除',
                              destructive: true,
                            );
                            if (!ok) return;
                            try {
                              await FamiliesApi.removeMember(
                                family.id,
                                m.userId,
                              );
                              if (context.mounted) {
                                showAppToast(context, '成员已移除');
                              }
                              await onRefresh();
                            } catch (err) {
                              if (context.mounted) {
                                showAppToast(
                                  context,
                                  formatApiErrorMessage(err),
                                  isError: true,
                                );
                              }
                            }
                          }
                        },
                        itemBuilder: (_) => [
                          if (canEdit && isFamilyManager)
                            const PopupMenuItem(
                              value: 'edit',
                              child: Text('编辑角色/别名'),
                            ),
                          if (canTransfer && isOwnerOrAdmin && m.role != 'owner')
                            const PopupMenuItem(
                              value: 'transfer',
                              child: Text('转让房主'),
                            ),
                          if (canRemove && isFamilyManager && m.role != 'owner')
                            const PopupMenuItem(
                              value: 'remove',
                              child: Text(
                                '移除成员',
                                style: TextStyle(color: Color(0xFFE11D48)),
                              ),
                            ),
                        ],
                      ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }
}
