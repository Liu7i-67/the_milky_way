import 'package:flutter/material.dart';
import '../../core/network/api_error.dart';
import '../../core/widgets/common_widgets.dart';
import '../../models/data_dict_models.dart';
import '../../services/data_dict_api.dart';

/// 新增或编辑数据字典项底部表单弹窗（支持分类自动补全）
Future<bool> showDataDictItemSheet(
  BuildContext context, {
  DataDictItemDTO? editing,
  required List<DataDictFamilyOption> families,
  required List<DataDictCategoryDTO> categories,
}) async {
  final saved = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (ctx) => _DataDictItemSheet(
      editing: editing,
      families: families,
      categories: categories,
    ),
  );
  return saved == true;
}

class _DataDictItemSheet extends StatefulWidget {
  final DataDictItemDTO? editing;
  final List<DataDictFamilyOption> families;
  final List<DataDictCategoryDTO> categories;

  const _DataDictItemSheet({
    this.editing,
    required this.families,
    required this.categories,
  });

  @override
  State<_DataDictItemSheet> createState() => _DataDictItemSheetState();
}

class _DataDictItemSheetState extends State<_DataDictItemSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _categoryCtrl;
  late final TextEditingController _titleCtrl;
  late final TextEditingController _valueCtrl;
  late final TextEditingController _remarkCtrl;
  late final TextEditingController _sortCtrl;
  String? _selectedFamilyId;
  late bool _isEnabled;
  bool _submitting = false;

  bool get _isEdit => widget.editing != null;

  @override
  void initState() {
    super.initState();
    final item = widget.editing;
    _categoryCtrl = TextEditingController(text: item?.categoryName ?? '');
    _titleCtrl = TextEditingController(text: item?.title ?? '');
    _valueCtrl = TextEditingController(text: item?.value ?? '');
    _remarkCtrl = TextEditingController(text: item?.remark ?? '');
    _sortCtrl = TextEditingController(text: (item?.sortOrder ?? 0).toString());
    _selectedFamilyId = item?.familyId;
    _isEnabled = item?.isEnabled ?? true;
  }

  @override
  void dispose() {
    _categoryCtrl.dispose();
    _titleCtrl.dispose();
    _valueCtrl.dispose();
    _remarkCtrl.dispose();
    _sortCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    final sortOrder = int.tryParse(_sortCtrl.text.trim()) ?? 0;

    try {
      if (_isEdit) {
        await DataDictApi.updateItem(
          widget.editing!.id,
          categoryName: _categoryCtrl.text,
          title: _titleCtrl.text,
          value: _valueCtrl.text,
          remark: _remarkCtrl.text,
          sortOrder: sortOrder,
          isEnabled: _isEnabled,
        );
      } else {
        await DataDictApi.createItem(
          familyId: _selectedFamilyId,
          categoryName: _categoryCtrl.text,
          title: _titleCtrl.text,
          value: _valueCtrl.text,
          remark: _remarkCtrl.text,
          sortOrder: sortOrder,
          isEnabled: _isEnabled,
        );
      }
      if (mounted) {
        showAppToast(context, _isEdit ? '字典项已更新' : '字典项已创建');
        Navigator.of(context).pop(true);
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
    final existingCategoryNames =
        widget.categories.map((c) => c.name).toSet().toList();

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
                _isEdit ? '编辑字典项' : '新增字典项',
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 14),
              if (!_isEdit) ...[
                DropdownButtonFormField<String?>(
                  initialValue: _selectedFamilyId,
                  decoration: const InputDecoration(labelText: '作用域 / 所属家庭'),
                  items: [
                    const DropdownMenuItem<String?>(
                      value: null,
                      child: Text('系统全局'),
                    ),
                    ...widget.families.map(
                      (f) => DropdownMenuItem<String?>(
                        value: f.id,
                        child: Text(f.isActive ? f.name : '${f.name}（已停用）'),
                      ),
                    ),
                  ],
                  onChanged: (v) => setState(() => _selectedFamilyId = v),
                ),
                const SizedBox(height: 12),
              ],
              TextFormField(
                controller: _categoryCtrl,
                decoration: const InputDecoration(
                  labelText: '分类名称 *',
                  hintText: '不存在时将自动创建分类',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? '请输入分类名称' : null,
              ),
              if (existingCategoryNames.isNotEmpty) ...[
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: existingCategoryNames.take(10).map((name) {
                    return ActionChip(
                      label: Text(name, style: const TextStyle(fontSize: 11.5)),
                      visualDensity: VisualDensity.compact,
                      onPressed: () => setState(() => _categoryCtrl.text = name),
                    );
                  }).toList(),
                ),
              ],
              const SizedBox(height: 12),
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: '标题 *',
                  hintText: '同一分类内唯一',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? '请输入标题' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _valueCtrl,
                maxLines: 3,
                minLines: 1,
                decoration: const InputDecoration(labelText: '参数值'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _remarkCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: '备注说明'),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _sortCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: '排序权重',
                        hintText: '越小越靠前',
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('启用状态', style: TextStyle(fontSize: 14)),
                      value: _isEnabled,
                      onChanged: (v) => setState(() => _isEnabled = v),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              SizedBox(
                height: 46,
                child: FilledButton(
                  onPressed: _submitting ? null : _submit,
                  child: Text(_submitting ? '保存中...' : (_isEdit ? '保存修改' : '创建字典项')),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
