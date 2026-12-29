import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/gift_ledger_models.dart';
import '../../services/gift_ledger_api.dart';

/// 格式化日期为 YYYY-MM-DD
String _formatYmd(DateTime dt) =>
    '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';

/// 弹出新增/编辑联系人底部表单；返回 true 表示已保存
Future<bool?> showGiftContactSheet(
  BuildContext context, {
  required String familyId,
  GiftContactDTO? editing,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _GiftContactSheet(familyId: familyId, editing: editing),
  );
}

class _GiftContactSheet extends StatefulWidget {
  final String familyId;
  final GiftContactDTO? editing;

  const _GiftContactSheet({required this.familyId, this.editing});

  @override
  State<_GiftContactSheet> createState() => _GiftContactSheetState();
}

class _GiftContactSheetState extends State<_GiftContactSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl;
  late final TextEditingController _phoneCtrl;
  late final TextEditingController _relationCtrl;
  late final TextEditingController _remarkCtrl;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.editing?.name ?? '');
    _phoneCtrl = TextEditingController(text: widget.editing?.phone ?? '');
    _relationCtrl = TextEditingController(text: widget.editing?.relation ?? '');
    _remarkCtrl = TextEditingController(text: widget.editing?.remark ?? '');
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _relationCtrl.dispose();
    _remarkCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      if (widget.editing != null) {
        await GiftLedgerApi.updateContact(
          widget.editing!.id,
          familyId: widget.familyId,
          name: _nameCtrl.text,
          phone: _phoneCtrl.text,
          relation: _relationCtrl.text,
          remark: _remarkCtrl.text,
        );
      } else {
        await GiftLedgerApi.createContact(
          familyId: widget.familyId,
          name: _nameCtrl.text,
          phone: _phoneCtrl.text,
          relation: _relationCtrl.text,
          remark: _remarkCtrl.text,
        );
      }
      if (!mounted) return;
      showAppToast(context, widget.editing != null ? '联系人已更新' : '联系人已新增');
      Navigator.of(context).pop(true);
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
    final palette = context.watch<ThemeStore>().palette;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      padding: EdgeInsets.fromLTRB(20, 14, 20, bottomInset + 20),
      decoration: BoxDecoration(
        color: palette.isDay ? const Color(0xFFF6FBFE) : const Color(0xFF0F1D35),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: palette.divider,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                widget.editing != null ? '编辑联系人' : '新增联系人',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  color: palette.textPrimary,
                ),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _nameCtrl,
                decoration: const InputDecoration(
                  labelText: '联系人姓名 *',
                  hintText: '请输入联系人姓名',
                ),
                validator: (v) {
                  if (v == null || v.trim().isEmpty) return '联系人姓名不能为空';
                  if (v.trim().length > 100) return '姓名最多 100 个字符';
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: '手机号（可选）',
                  hintText: '请输入手机号',
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _relationCtrl,
                decoration: const InputDecoration(
                  labelText: '关系（可选）',
                  hintText: '如：亲戚、朋友、同事',
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _remarkCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: '备注（可选）',
                  hintText: '可填写备注信息',
                ),
              ),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: _submitting
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(widget.editing != null ? '保存修改' : '确认创建'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// 弹出新增/编辑人情往来记录底部表单；返回 true 表示已保存
Future<bool?> showGiftRecordSheet(
  BuildContext context, {
  required String familyId,
  required List<GiftContactDTO> contacts,
  String? presetContactId,
  GiftRecordDTO? editing,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _GiftRecordSheet(
      familyId: familyId,
      contacts: contacts,
      presetContactId: presetContactId,
      editing: editing,
    ),
  );
}

class _GiftRecordSheet extends StatefulWidget {
  final String familyId;
  final List<GiftContactDTO> contacts;
  final String? presetContactId;
  final GiftRecordDTO? editing;

  const _GiftRecordSheet({
    required this.familyId,
    required this.contacts,
    this.presetContactId,
    this.editing,
  });

  @override
  State<_GiftRecordSheet> createState() => _GiftRecordSheetState();
}

class _GiftRecordSheetState extends State<_GiftRecordSheet> {
  final _formKey = GlobalKey<FormState>();
  late String? _contactId;
  late String _direction;
  late String _event;
  late DateTime _date;
  late final TextEditingController _amountCtrl;
  late final TextEditingController _remarkCtrl;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    final e = widget.editing;
    _contactId = e?.contactId ??
        widget.presetContactId ??
        (widget.contacts.isNotEmpty ? widget.contacts.first.id : null);
    _direction = e?.direction ?? 'received';
    _event = e?.event ?? 'wedding';
    _date = e != null
        ? (DateTime.tryParse(e.date) ?? DateTime.now())
        : DateTime.now();
    _amountCtrl = TextEditingController(
      text: e != null ? formatGiftAmount(e.amount) : '',
    );
    _remarkCtrl = TextEditingController(text: e?.remark ?? '');
  }

  @override
  void dispose() {
    _amountCtrl.dispose();
    _remarkCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (picked != null && mounted) {
      setState(() => _date = picked);
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_contactId == null || _contactId!.isEmpty) {
      showAppToast(context, '请选择联系人', isError: true);
      return;
    }
    final amount = double.tryParse(_amountCtrl.text.trim());
    if (amount == null || amount <= 0) {
      showAppToast(context, '请输入大于 0 的有效金额', isError: true);
      return;
    }
    setState(() => _submitting = true);
    try {
      if (widget.editing != null) {
        await GiftLedgerApi.updateRecord(
          widget.editing!.id,
          familyId: widget.familyId,
          contactId: _contactId,
          amount: amount,
          date: _formatYmd(_date),
          direction: _direction,
          event: _event,
          remark: _remarkCtrl.text,
        );
      } else {
        await GiftLedgerApi.createRecord(
          familyId: widget.familyId,
          contactId: _contactId!,
          amount: amount,
          date: _formatYmd(_date),
          direction: _direction,
          event: _event,
          remark: _remarkCtrl.text,
        );
      }
      if (!mounted) return;
      showAppToast(context, widget.editing != null ? '记录已更新' : '记录已新增');
      Navigator.of(context).pop(true);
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
    final palette = context.watch<ThemeStore>().palette;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      padding: EdgeInsets.fromLTRB(20, 14, 20, bottomInset + 20),
      decoration: BoxDecoration(
        color: palette.isDay ? const Color(0xFFF6FBFE) : const Color(0xFF0F1D35),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: palette.divider,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                widget.editing != null ? '编辑往来记录' : '新增往来记录',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  color: palette.textPrimary,
                ),
              ),
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                initialValue: _contactId,
                decoration: const InputDecoration(labelText: '联系人 *'),
                items: widget.contacts
                    .map(
                      (c) => DropdownMenuItem(
                        value: c.id,
                        child: Text(
                          c.relation.isNotEmpty
                              ? '${c.name}（${c.relation}）'
                              : c.name,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: (v) => setState(() => _contactId = v),
              ),
              const SizedBox(height: 12),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(
                    value: 'received',
                    label: Text('收到'),
                    icon: Icon(Icons.south_west_rounded, size: 16),
                  ),
                  ButtonSegment(
                    value: 'given',
                    label: Text('送出'),
                    icon: Icon(Icons.north_east_rounded, size: 16),
                  ),
                ],
                selected: {_direction},
                onSelectionChanged: (set) =>
                    setState(() => _direction = set.first),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _amountCtrl,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(
                        labelText: '金额（元）*',
                        hintText: '0.00',
                      ),
                      validator: (v) {
                        final parsed = double.tryParse((v ?? '').trim());
                        if (parsed == null || parsed <= 0) return '请输入有效金额';
                        return null;
                      },
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: InkWell(
                      onTap: _pickDate,
                      borderRadius: BorderRadius.circular(12),
                      child: InputDecorator(
                        decoration: const InputDecoration(
                          labelText: '日期 *',
                          suffixIcon: Icon(Icons.calendar_today_rounded, size: 18),
                        ),
                        child: Text(_formatYmd(_date)),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _event,
                decoration: const InputDecoration(labelText: '事件 *'),
                items: giftEventOrder
                    .map(
                      (code) => DropdownMenuItem(
                        value: code,
                        child: Text(giftEventLabels[code] ?? code),
                      ),
                    )
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _event = v);
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _remarkCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: '备注（可选）',
                  hintText: '可填写备注说明',
                ),
              ),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: _submitting
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(widget.editing != null ? '保存修改' : '确认新增'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
