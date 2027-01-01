import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/dev_plan_models.dart';
import '../../services/dev_plan_api.dart';
import '../../stores/auth_store.dart';
import 'dev_plan_draft_store.dart';

/// 开发计划详情 / 编辑页（交互逻辑参考日记详情页）
///
/// - 传入的 [initialEntry] 为空时，直接进入编辑模式
/// - 传入的 [initialEntry] 非空时，进入详情查看模式，支持一键复制正文、快速切换状态、编辑与删除
class DevPlanDetailScreen extends StatefulWidget {
  final DevPlanEntryDTO? initialEntry;
  final ValueChanged<DevPlanEntryDTO>? onSaved;
  final ValueChanged<String>? onDeleted;

  const DevPlanDetailScreen({
    super.key,
    this.initialEntry,
    this.onSaved,
    this.onDeleted,
  });

  @override
  State<DevPlanDetailScreen> createState() => _DevPlanDetailScreenState();
}

class _DevPlanDetailScreenState extends State<DevPlanDetailScreen> {
  DevPlanEntryDTO? _entry;
  bool _isEditing = false;
  bool _isCompleted = false;
  bool _saving = false;
  bool _togglingStatus = false;
  bool _deleting = false;

  final _titleCtrl = TextEditingController();
  final _contentCtrl = TextEditingController();
  Timer? _autoSaveTimer;
  String? _lastAutoSavedAt;
  bool _pendingDraftPrompt = false;
  int _contentLength = 0;

  String get _draftKey => _entry?.id ?? 'new';

  @override
  void initState() {
    super.initState();
    _entry = widget.initialEntry;
    _isCompleted = _entry?.isCompleted ?? false;
    _contentCtrl.addListener(_onContentChanged);

    // 新增时直接进入沉浸式编辑模式
    if (_entry == null) {
      _isEditing = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _startAutoSave();
        _promptRestoreDraft();
      });
    }
  }

  @override
  void dispose() {
    _stopAutoSave();
    _contentCtrl.removeListener(_onContentChanged);
    _titleCtrl.dispose();
    _contentCtrl.dispose();
    super.dispose();
  }

  void _onContentChanged() {
    final nextLen = _contentCtrl.text.length;
    if (nextLen != _contentLength) {
      setState(() => _contentLength = nextLen);
    }
  }

  void _stopAutoSave() {
    _autoSaveTimer?.cancel();
    _autoSaveTimer = null;
    _pendingDraftPrompt = false;
  }

  void _startAutoSave() {
    _stopAutoSave();
    final userId = context.read<AuthStore>().user?.id;
    final key = _draftKey;
    _autoSaveTimer = Timer.periodic(const Duration(seconds: 5), (_) async {
      if (!_isEditing || _pendingDraftPrompt) return;
      if (_titleCtrl.text.trim().isEmpty && _contentCtrl.text.trim().isEmpty) {
        return;
      }
      final nowIso = DateTime.now().toIso8601String();
      final ok = await DevPlanDraftStore.save(
        userId,
        key,
        DevPlanDraft(
          title: _titleCtrl.text,
          content: _contentCtrl.text,
          isCompleted: _isCompleted,
          savedAt: nowIso,
        ),
      );
      if (ok && mounted) {
        final now = DateTime.now();
        setState(() {
          _lastAutoSavedAt =
              '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}:${now.second.toString().padLeft(2, '0')}';
        });
      }
    });
  }

  Future<void> _promptRestoreDraft() async {
    final userId = context.read<AuthStore>().user?.id;
    final key = _draftKey;
    final cached = await DevPlanDraftStore.read(userId, key);
    if (cached == null || !mounted) return;

    _pendingDraftPrompt = true;
    final restore = await showConfirmDialog(
      context,
      title: '检测到本地编辑缓存',
      content: '存在未保存的本地草稿（${formatLocalDateTime(cached.savedAt)}），是否回填到当前编辑器？',
      confirmText: '回填草稿',
      cancelText: '忽略并清除',
    );
    if (!mounted) return;
    if (restore) {
      setState(() {
        _titleCtrl.text = cached.title;
        _contentCtrl.text = cached.content;
        _isCompleted = cached.isCompleted;
        _contentLength = cached.content.length;
      });
      showAppToast(context, '已回填本地草稿');
    } else {
      await DevPlanDraftStore.remove(userId, key);
    }
    _pendingDraftPrompt = false;
  }

  void _startEdit() {
    final entry = _entry;
    if (entry == null) return;
    _titleCtrl.text = entry.title;
    _contentCtrl.text = entry.content;
    setState(() {
      _isCompleted = entry.isCompleted;
      _contentLength = entry.content.length;
      _isEditing = true;
      _lastAutoSavedAt = null;
    });
    _startAutoSave();
    _promptRestoreDraft();
  }

  void _cancelEdit() {
    _stopAutoSave();
    setState(() {
      _isCompleted = _entry?.isCompleted ?? false;
      _isEditing = false;
      _lastAutoSavedAt = null;
    });
  }

  Future<void> _copyContent() async {
    final entry = _entry;
    if (entry == null) return;
    await Clipboard.setData(ClipboardData(text: entry.content));
    if (!mounted) return;
    showAppToast(context, '已复制开发计划内容');
  }

  Future<void> _toggleStatusInDetail() async {
    final entry = _entry;
    if (entry == null || _togglingStatus) return;
    final next = !entry.isCompleted;
    setState(() => _togglingStatus = true);
    try {
      final updated = await DevPlanApi.toggleStatus(entry.id, next);
      widget.onSaved?.call(updated);
      if (!mounted) return;
      setState(() {
        _entry = updated;
        _isCompleted = updated.isCompleted;
      });
      showAppToast(context, next ? '已标记为完成' : '已移回未完成');
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _togglingStatus = false);
    }
  }

  Future<void> _savePlan() async {
    final content = _contentCtrl.text.trim();
    if (content.isEmpty) {
      showAppToast(context, '请输入开发计划内容', isError: true);
      return;
    }
    final userId = context.read<AuthStore>().user?.id;
    final key = _draftKey;
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    try {
      final existing = _entry;
      DevPlanEntryDTO saved;
      if (existing != null) {
        saved = await DevPlanApi.update(
          existing.id,
          title: _titleCtrl.text,
          content: content,
          isCompleted: _isCompleted,
        );
        if (!mounted) return;
        showAppToast(context, '开发计划已更新');
      } else {
        saved = await DevPlanApi.create(
          title: _titleCtrl.text,
          content: content,
          isCompleted: _isCompleted,
        );
        if (!mounted) return;
        showAppToast(context, '开发计划已保存');
      }
      await DevPlanDraftStore.remove(userId, key);
      _stopAutoSave();
      widget.onSaved?.call(saved);
      if (mounted) {
        setState(() {
          _entry = saved;
          _isCompleted = saved.isCompleted;
          _isEditing = false;
          _lastAutoSavedAt = null;
        });
      }
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deletePlan() async {
    final entry = _entry;
    if (entry == null) return;
    final userId = context.read<AuthStore>().user?.id;
    final ok = await showConfirmDialog(
      context,
      title: '删除开发计划',
      content: '确定删除这条开发计划吗？删除后无法恢复。',
      confirmText: '删除',
      destructive: true,
    );
    if (!ok || !mounted) return;
    setState(() => _deleting = true);
    try {
      await DevPlanApi.delete(entry.id);
      await DevPlanDraftStore.remove(userId, entry.id);
      widget.onDeleted?.call(entry.id);
      if (!mounted) return;
      showAppToast(context, '开发计划已删除');
      Navigator.of(context).pop();
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _deleting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final entry = _entry;

    return LakeScaffold(
      appBar: AppBar(
        title: Text(
          _isEditing
              ? (entry == null ? '新增开发计划' : '编辑开发计划')
              : '开发计划详情',
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        ),
        actions: [
          if (_isEditing) ...[
            if (entry != null)
              TextButton(
                onPressed: _saving ? null : _cancelEdit,
                child: const Text('取消'),
              ),
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                ),
                onPressed: _saving ? null : _savePlan,
                icon: _saving
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.check_rounded, size: 17),
                label: Text(_saving ? '保存中' : '保存'),
              ),
            ),
          ] else if (entry != null) ...[
            IconButton(
              tooltip: '复制计划内容',
              onPressed: _copyContent,
              icon: Icon(Icons.copy_rounded, color: palette.accent),
            ),
            IconButton(
              tooltip: '编辑',
              onPressed: _startEdit,
              icon: Icon(Icons.edit_outlined, color: palette.accent),
            ),
            IconButton(
              tooltip: '删除',
              onPressed: _deleting ? null : _deletePlan,
              icon: Icon(
                Icons.delete_outline_rounded,
                color: palette.danger,
              ),
            ),
          ],
        ],
      ),
      body: SafeArea(
        child: _isEditing
            ? _buildEditorBody(palette)
            : entry != null
                ? _buildDetailBody(entry, palette)
                : const EmptyStateView(
                    icon: Icons.fact_check_outlined,
                    message: '暂无开发计划内容',
                  ),
      ),
    );
  }

  /// 详情查看模式主体（参考日记大字号舒适阅读体验，附带状态切换与快捷复制）
  Widget _buildDetailBody(DevPlanEntryDTO entry, LakePalette palette) {
    final statusColor = entry.isCompleted
        ? const Color(0xFF10B981)
        : palette.accent;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      child: GlassCard(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
        borderRadius: 22,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: _togglingStatus ? null : _toggleStatusInDetail,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: statusColor.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: statusColor.withValues(alpha: 0.4),
                      ),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          entry.isCompleted
                              ? Icons.check_circle_rounded
                              : Icons.radio_button_unchecked_rounded,
                          size: 16,
                          color: statusColor,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          entry.isCompleted ? '已完成' : '未完成',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: statusColor,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const Spacer(),
                TextButton.icon(
                  onPressed: _copyContent,
                  icon: const Icon(Icons.copy_rounded, size: 16),
                  label: const Text('复制内容'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (entry.title.isNotEmpty) ...[
              Text(
                entry.title,
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  height: 1.35,
                  color: palette.textPrimary,
                ),
              ),
              const SizedBox(height: 10),
            ],
            Row(
              children: [
                Text(
                  '字数：${entry.content.length}',
                  style: TextStyle(
                    fontSize: 12,
                    color: palette.textSecondary,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    '更新于 ${formatLocalDateTime(entry.updatedAt)}',
                    textAlign: TextAlign.right,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12,
                      color: palette.textSecondary,
                    ),
                  ),
                ),
              ],
            ),
            const Divider(height: 28),
            SelectableText(
              entry.content,
              style: TextStyle(
                fontSize: 15.5,
                height: 1.85,
                color: palette.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// 沉浸式编辑模式主体（参考日记编辑器：标题 + 状态切换 + 正文占满剩余高度 + 底部字数与自动暂存提示）
  Widget _buildEditorBody(LakePalette palette) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 6, 16, 12),
      child: Column(
        children: [
          Expanded(
            child: GlassCard(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
              borderRadius: 22,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: _titleCtrl,
                    maxLength: 200,
                    textInputAction: TextInputAction.next,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: palette.textPrimary,
                    ),
                    decoration: InputDecoration(
                      hintText: '标题（可选）',
                      hintStyle: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                        color: palette.textSecondary.withValues(alpha: 0.65),
                      ),
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: InputBorder.none,
                      filled: false,
                      counterText: '',
                      contentPadding: const EdgeInsets.symmetric(vertical: 8),
                    ),
                  ),
                  Divider(
                    height: 10,
                    color: palette.textSecondary.withValues(alpha: 0.16),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      children: [
                        Text(
                          '完成状态',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            color: palette.textSecondary,
                          ),
                        ),
                        const SizedBox(width: 10),
                        ChoiceChip(
                          label: const Text('未完成'),
                          selected: !_isCompleted,
                          visualDensity: VisualDensity.compact,
                          onSelected: (_) => setState(() => _isCompleted = false),
                        ),
                        const SizedBox(width: 8),
                        ChoiceChip(
                          label: const Text('已完成'),
                          selected: _isCompleted,
                          visualDensity: VisualDensity.compact,
                          onSelected: (_) => setState(() => _isCompleted = true),
                        ),
                      ],
                    ),
                  ),
                  Divider(
                    height: 10,
                    color: palette.textSecondary.withValues(alpha: 0.16),
                  ),
                  Expanded(
                    child: TextField(
                      controller: _contentCtrl,
                      maxLines: null,
                      expands: true,
                      textAlignVertical: TextAlignVertical.top,
                      autofocus: _entry == null,
                      style: TextStyle(
                        fontSize: 15.5,
                        height: 1.75,
                        color: palette.textPrimary,
                      ),
                      decoration: InputDecoration(
                        hintText: '详细写下需要实现的功能、改动点或验收要求...',
                        hintStyle: TextStyle(
                          fontSize: 15.5,
                          color: palette.textSecondary.withValues(alpha: 0.65),
                        ),
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        filled: false,
                        contentPadding: const EdgeInsets.only(top: 8, bottom: 12),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '字数：$_contentLength',
                  style: TextStyle(
                    fontSize: 11.5,
                    color: palette.textSecondary,
                  ),
                ),
                Text(
                  _lastAutoSavedAt != null
                      ? '已暂存至本地：$_lastAutoSavedAt'
                      : '每 5 秒自动暂存至本地',
                  style: TextStyle(
                    fontSize: 11.5,
                    color: palette.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
