import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/management_models.dart';
import '../../services/families_api.dart';
import '../../stores/auth_store.dart';

/// 家庭自定义键值设置 Tab
class FamilySettingsTab extends StatelessWidget {
  final FamilyDetail family;
  final List<FamilySetting> settings;
  final Future<void> Function() onRefresh;

  const FamilySettingsTab({
    super.key,
    required this.family,
    required this.settings,
    required this.onRefresh,
  });

  String _prettyValue(dynamic value) {
    try {
      if (value is String) return value;
      return const JsonEncoder.withIndent('  ').convert(value);
    } catch (_) {
      return value?.toString() ?? '';
    }
  }

  Future<void> _showUpsertDialog(
    BuildContext context, {
    FamilySetting? editing,
  }) async {
    final keyCtrl = TextEditingController(text: editing?.key ?? '');
    final valueCtrl = TextEditingController(
      text: editing != null ? _prettyValue(editing.value) : '',
    );

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          editing != null ? '编辑家庭设置' : '新增家庭设置',
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: keyCtrl,
                enabled: editing == null,
                decoration: const InputDecoration(
                  labelText: '键名 (Key) *',
                  hintText: '例如：theme_color',
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: valueCtrl,
                maxLines: 5,
                decoration: const InputDecoration(
                  labelText: '值（支持 JSON 或纯文本）',
                  hintText: '例如：{"enabled": true} 或直接输入文本',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () async {
              final key = keyCtrl.text.trim();
              if (key.isEmpty) {
                showAppToast(context, '请输入设置键名', isError: true);
                return;
              }
              final rawVal = valueCtrl.text.trim();
              dynamic parsedVal = rawVal;
              if (rawVal.isNotEmpty) {
                try {
                  parsedVal = jsonDecode(rawVal);
                } catch (_) {
                  parsedVal = rawVal;
                }
              }
              try {
                await FamiliesApi.upsertSetting(family.id, key, parsedVal);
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
    );
    keyCtrl.dispose();
    valueCtrl.dispose();

    if (saved == true) {
      if (context.mounted) showAppToast(context, '家庭设置已保存');
      await onRefresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final canCreate = auth.hasPermission('families', 'create_setting');
    final canEdit = auth.hasPermission('families', 'edit_setting');
    final canDelete = auth.hasPermission('families', 'delete_setting');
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
                  onPressed: () => _showUpsertDialog(context),
                  icon: const Icon(Icons.add_rounded, size: 18),
                  label: const Text('新增设置'),
                ),
              ),
            ),
          if (settings.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 60),
              child: EmptyStateView(message: '当前家庭暂无自定义设置'),
            )
          else
            ...settings.map((s) {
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
                            s.key,
                            style: TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w700,
                              color: palette.textPrimary,
                            ),
                          ),
                        ),
                        if (canEdit && isManager)
                          IconButton(
                            tooltip: '编辑',
                            visualDensity: VisualDensity.compact,
                            onPressed: () => _showUpsertDialog(context, editing: s),
                            icon: Icon(
                              Icons.edit_outlined,
                              size: 18,
                              color: palette.accent,
                            ),
                          ),
                        if (canDelete && isManager)
                          IconButton(
                            tooltip: '删除',
                            visualDensity: VisualDensity.compact,
                            onPressed: () async {
                              final ok = await showConfirmDialog(
                                context,
                                title: '删除设置',
                                content: '确认删除设置项「${s.key}」吗？',
                                confirmText: '删除',
                                destructive: true,
                              );
                              if (!ok) return;
                              try {
                                await FamiliesApi.deleteSetting(family.id, s.key);
                                if (context.mounted) {
                                  showAppToast(context, '设置已删除');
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
                              Icons.delete_outline_rounded,
                              size: 18,
                              color: palette.danger,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: palette.chipBg,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: SelectableText(
                        _prettyValue(s.value),
                        style: TextStyle(
                          fontSize: 12.5,
                          fontFamily: 'monospace',
                          color: palette.textPrimary,
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '更新于：${formatLocalDateTime(s.updatedAt)}',
                      style: TextStyle(
                        fontSize: 11,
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
