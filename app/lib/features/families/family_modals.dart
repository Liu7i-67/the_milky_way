import 'package:flutter/material.dart';
import '../../core/network/api_error.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/management_models.dart';
import '../../services/families_api.dart';

/// 创建或编辑家庭弹窗，返回新建/更新后的家庭详情
Future<FamilyDetail?> showFamilyFormDialog(
  BuildContext context, {
  FamilyDetail? editing,
}) async {
  final formKey = GlobalKey<FormState>();
  final nameCtrl = TextEditingController(text: editing?.name ?? '');
  final descCtrl = TextEditingController(text: editing?.description ?? '');
  bool submitting = false;

  final result = await showDialog<FamilyDetail>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        title: Text(
          editing != null ? '编辑家庭信息' : '创建新家庭',
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
        ),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: nameCtrl,
                autofocus: true,
                decoration: const InputDecoration(
                  labelText: '家庭名称 *',
                  hintText: '例如：温暖的小家',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? '请输入家庭名称' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: descCtrl,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: '家庭简介',
                  hintText: '可选',
                ),
              ),
            ],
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
                      final saved = editing != null
                          ? await FamiliesApi.updateFamily(
                              editing.id,
                              name: nameCtrl.text,
                              description: descCtrl.text,
                            )
                          : await FamiliesApi.createFamily(
                              name: nameCtrl.text,
                              description: descCtrl.text,
                            );
                      if (ctx.mounted) Navigator.of(ctx).pop(saved);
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
            child: Text(editing != null ? '保存' : '创建'),
          ),
        ],
      ),
    ),
  );

  nameCtrl.dispose();
  descCtrl.dispose();
  return result;
}

/// 通过邀请码加入家庭弹窗
Future<FamilyDetail?> showJoinFamilyDialog(BuildContext context) async {
  final formKey = GlobalKey<FormState>();
  final codeCtrl = TextEditingController();
  final aliasCtrl = TextEditingController();
  bool submitting = false;

  final result = await showDialog<FamilyDetail>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        title: const Text(
          '通过邀请码加入家庭',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
        ),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: codeCtrl,
                autofocus: true,
                decoration: const InputDecoration(
                  labelText: '邀请码 *',
                  hintText: '输入家庭邀请码',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? '请输入邀请码' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: aliasCtrl,
                decoration: const InputDecoration(
                  labelText: '家庭别名/称呼',
                  hintText: '可选，如：爸爸 / 妈妈',
                ),
              ),
            ],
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
                      final joined = await FamiliesApi.joinByCode(
                        code: codeCtrl.text,
                        alias: aliasCtrl.text,
                      );
                      if (ctx.mounted) Navigator.of(ctx).pop(joined);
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
            child: const Text('加入家庭'),
          ),
        ],
      ),
    ),
  );

  codeCtrl.dispose();
  aliasCtrl.dispose();
  return result;
}
