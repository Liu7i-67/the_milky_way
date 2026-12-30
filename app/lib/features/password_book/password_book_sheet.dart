import 'dart:math';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/password_book_models.dart';
import '../../services/password_book_api.dart';

/// 密码本新增 / 编辑底部弹窗
Future<bool?> showPasswordBookSheet(
  BuildContext context, {
  PasswordBookEntryDTO? editingEntry,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _PasswordBookSheet(editingEntry: editingEntry),
  );
}

class _PasswordBookSheet extends StatefulWidget {
  final PasswordBookEntryDTO? editingEntry;

  const _PasswordBookSheet({this.editingEntry});

  @override
  State<_PasswordBookSheet> createState() => _PasswordBookSheetState();
}

class _PasswordBookSheetState extends State<_PasswordBookSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameController;
  late final TextEditingController _accountController;
  late final TextEditingController _passwordController;
  late final TextEditingController _loginUrlController;
  late final TextEditingController _remarkController;
  bool _obscurePassword = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    final entry = widget.editingEntry;
    _nameController = TextEditingController(text: entry?.name ?? '');
    _accountController = TextEditingController(text: entry?.account ?? '');
    _passwordController = TextEditingController(text: entry?.password ?? '');
    _loginUrlController = TextEditingController(text: entry?.loginUrl ?? '');
    _remarkController = TextEditingController(text: entry?.remark ?? '');
  }

  @override
  void dispose() {
    _nameController.dispose();
    _accountController.dispose();
    _passwordController.dispose();
    _loginUrlController.dispose();
    _remarkController.dispose();
    super.dispose();
  }

  void _generatePassword() {
    const charset =
        'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#\$%^&*()-_=+';
    final rand = Random.secure();
    final generated =
        List.generate(16, (_) => charset[rand.nextInt(charset.length)]).join();
    setState(() {
      _passwordController.text = generated;
      _obscurePassword = false;
    });
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _submitting = true);
    try {
      final editing = widget.editingEntry;
      if (editing != null) {
        await PasswordBookApi.update(
          editing.id,
          name: _nameController.text,
          account: _accountController.text,
          password: _passwordController.text,
          loginUrl: _loginUrlController.text,
          remark: _remarkController.text,
        );
      } else {
        await PasswordBookApi.create(
          name: _nameController.text,
          account: _accountController.text,
          password: _passwordController.text,
          loginUrl: _loginUrlController.text,
          remark: _remarkController.text,
        );
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      showAppToast(context, formatApiErrorMessage(e), isError: true);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final isEdit = widget.editingEntry != null;

    return Container(
      margin: const EdgeInsets.only(top: 48),
      decoration: BoxDecoration(
        color: palette.isDay ? const Color(0xFFF6FBFE) : const Color(0xFF0F1D35),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: Padding(
        padding: EdgeInsets.fromLTRB(18, 14, 18, 18 + bottomInset),
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: palette.divider,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  isEdit ? '编辑密码记录' : '新增密码记录',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: palette.textPrimary,
                  ),
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _nameController,
                  maxLength: 200,
                  decoration: const InputDecoration(
                    labelText: '名称',
                    hintText: '例如：GitHub、公司邮箱',
                    counterText: '',
                  ),
                  validator: (v) =>
                      (v == null || v.trim().isEmpty) ? '请输入名称' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _accountController,
                  maxLength: 500,
                  decoration: const InputDecoration(
                    labelText: '账号',
                    hintText: '用户名、邮箱或手机号',
                    counterText: '',
                  ),
                  validator: (v) =>
                      (v == null || v.trim().isEmpty) ? '请输入账号' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _passwordController,
                  obscureText: _obscurePassword,
                  maxLength: 1000,
                  decoration: InputDecoration(
                    labelText: '密码',
                    hintText: '请输入密码',
                    counterText: '',
                    suffixIcon: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: '生成强密码',
                          onPressed: _generatePassword,
                          icon: const Icon(Icons.auto_fix_high_rounded, size: 19),
                        ),
                        IconButton(
                          tooltip: _obscurePassword ? '显示密码' : '隐藏密码',
                          onPressed: () => setState(
                            () => _obscurePassword = !_obscurePassword,
                          ),
                          icon: Icon(
                            _obscurePassword
                                ? Icons.visibility_rounded
                                : Icons.visibility_off_rounded,
                            size: 19,
                          ),
                        ),
                      ],
                    ),
                  ),
                  validator: (v) =>
                      (v == null || v.isEmpty) ? '请输入密码' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _loginUrlController,
                  maxLength: 1000,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(
                    labelText: '登录地址（可选）',
                    hintText: '例如：https://github.com/login',
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _remarkController,
                  maxLength: 2000,
                  minLines: 2,
                  maxLines: 4,
                  decoration: const InputDecoration(
                    labelText: '备注（可选）',
                    hintText: '记录用途、密保提示或绑定手机号',
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed:
                            _submitting ? null : () => Navigator.of(context).pop(),
                        child: const Text('取消'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: FilledButton(
                        onPressed: _submitting ? null : _submit,
                        child: Text(_submitting
                            ? '保存中...'
                            : (isEdit ? '保存修改' : '确认新增')),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
