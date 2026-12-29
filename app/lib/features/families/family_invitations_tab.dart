import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/management_models.dart';
import '../../services/families_api.dart';
import '../../stores/auth_store.dart';

/// 家庭邀请码管理 Tab
class FamilyInvitationsTab extends StatelessWidget {
  final FamilyDetail family;
  final List<FamilyInvitation> invitations;
  final Future<void> Function() onRefresh;

  const FamilyInvitationsTab({
    super.key,
    required this.family,
    required this.invitations,
    required this.onRefresh,
  });

  Future<void> _showCreateDialog(BuildContext context) async {
    String role = 'member';
    final maxUsesCtrl = TextEditingController();
    final hoursCtrl = TextEditingController(text: '24');

    final created = await showDialog<FamilyInvitation>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text(
            '生成家庭邀请码',
            style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: role,
                decoration: const InputDecoration(labelText: '加入后角色'),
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
                controller: maxUsesCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: '最大使用次数',
                  hintText: '留空表示不限次数',
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: hoursCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: '有效期（小时）',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('取消'),
            ),
            FilledButton(
              onPressed: () async {
                final hours = int.tryParse(hoursCtrl.text.trim()) ?? 24;
                final maxUsesText = maxUsesCtrl.text.trim();
                final maxUses =
                    maxUsesText.isEmpty ? null : int.tryParse(maxUsesText);
                try {
                  final inv = await FamiliesApi.createInvitation(
                    family.id,
                    role: role,
                    maxUses: maxUses,
                    expiresInHours: hours < 1 ? 1 : hours,
                  );
                  if (ctx.mounted) Navigator.of(ctx).pop(inv);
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
              child: const Text('生成'),
            ),
          ],
        ),
      ),
    );
    maxUsesCtrl.dispose();
    hoursCtrl.dispose();

    if (created != null) {
      if (context.mounted) {
        await Clipboard.setData(ClipboardData(text: created.code));
        if (context.mounted) {
          showAppToast(context, '已生成并复制邀请码：${created.code}');
        }
      }
      await onRefresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final canCreate = auth.hasPermission('families', 'create_invitation');
    final canRevoke = auth.hasPermission('families', 'revoke_invitation');
    final isManager =
        auth.isSuperAdmin || family.myRole == 'owner' || family.myRole == 'admin';

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 32),
        children: [
          if (canCreate && isManager)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Align(
                alignment: Alignment.centerRight,
                child: FilledButton.icon(
                  onPressed: () => _showCreateDialog(context),
                  icon: const Icon(Icons.qr_code_rounded, size: 18),
                  label: const Text('生成邀请码'),
                ),
              ),
            ),
          if (invitations.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: EmptyStateView(message: '暂无家庭邀请码记录'),
            )
          else
            ...invitations.map((inv) {
              final color = inv.isUsable ? palette.success : palette.danger;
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
                          child: SelectableText(
                            inv.code,
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 1.2,
                              color: palette.textPrimary,
                            ),
                          ),
                        ),
                        StatusBadge(label: inv.statusLabel, color: color),
                        IconButton(
                          tooltip: '复制邀请码',
                          visualDensity: VisualDensity.compact,
                          onPressed: () async {
                            await Clipboard.setData(
                              ClipboardData(text: inv.code),
                            );
                            if (context.mounted) {
                              showAppToast(context, '已复制邀请码');
                            }
                          },
                          icon: Icon(
                            Icons.copy_rounded,
                            size: 18,
                            color: palette.accent,
                          ),
                        ),
                        if (canRevoke && isManager && inv.isUsable)
                          IconButton(
                            tooltip: '撤销邀请码',
                            visualDensity: VisualDensity.compact,
                            onPressed: () async {
                              final ok = await showConfirmDialog(
                                context,
                                title: '撤销邀请码',
                                content: '确认撤销邀请码「${inv.code}」吗？',
                                confirmText: '撤销',
                                destructive: true,
                              );
                              if (!ok) return;
                              try {
                                await FamiliesApi.revokeInvitation(
                                  family.id,
                                  inv.id,
                                );
                                if (context.mounted) {
                                  showAppToast(context, '邀请码已撤销');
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
                            },
                            icon: Icon(
                              Icons.cancel_outlined,
                              size: 19,
                              color: palette.danger,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '角色：${inv.role == 'admin' ? '管理员' : '普通成员'} · 已用 ${inv.usedCount}/${inv.maxUses ?? '不限'} · 过期时间：${formatLocalDateTime(inv.expiresAt)}',
                      style: TextStyle(
                        fontSize: 12,
                        color: palette.textSecondary,
                      ),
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
