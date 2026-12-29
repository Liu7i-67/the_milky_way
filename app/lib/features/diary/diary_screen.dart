import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/diary_models.dart';
import '../../services/diary_api.dart';
import '../../stores/auth_store.dart';
import 'diary_draft_store.dart';

/// 个人日记主页面（月历打卡标记、日期详情、编辑保存、删除、5 秒本地草稿暂存）
class DiaryScreen extends StatefulWidget {
  const DiaryScreen({super.key});

  @override
  State<DiaryScreen> createState() => _DiaryScreenState();
}

class _DiaryScreenState extends State<DiaryScreen> {
  static const List<String> _weekdays = ['一', '二', '三', '四', '五', '六', '日'];

  late DateTime _today;
  late DateTime _currentMonth;
  late String _selectedDate;

  List<DiaryEntryDTO> _entries = [];
  bool _loading = false;
  bool _saving = false;
  bool _deleting = false;
  bool _isEditing = false;

  final _titleCtrl = TextEditingController();
  final _contentCtrl = TextEditingController();
  Timer? _autoSaveTimer;
  String? _lastAutoSavedAt;
  bool _pendingDraftPrompt = false;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _today = DateTime(now.year, now.month, now.day);
    _currentMonth = DateTime(now.year, now.month, 1);
    _selectedDate = _formatDate(_today);
    _loadMonth();
  }

  @override
  void dispose() {
    _autoSaveTimer?.cancel();
    _titleCtrl.dispose();
    _contentCtrl.dispose();
    super.dispose();
  }

  String _formatDate(DateTime dt) =>
      '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';

  String _formatMonth(DateTime dt) =>
      '${dt.year}-${dt.month.toString().padLeft(2, '0')}';

  DiaryEntryDTO? get _selectedEntry {
    for (final e in _entries) {
      if (e.date == _selectedDate) return e;
    }
    return null;
  }

  Map<String, DiaryEntryDTO> get _entryMap => {
        for (final e in _entries) e.date: e,
      };

  List<({DateTime date, bool inMonth})> _buildCalendarCells() {
    final firstDay = DateTime(_currentMonth.year, _currentMonth.month, 1);
    final startOffset = (firstDay.weekday - 1) % 7; // 周一=0 ... 周日=6
    final gridStart = firstDay.subtract(Duration(days: startOffset));
    final daysInMonth =
        DateTime(_currentMonth.year, _currentMonth.month + 1, 0).day;
    final totalCells = ((startOffset + daysInMonth + 6) ~/ 7) * 7;

    return List.generate(totalCells, (idx) {
      final date = gridStart.add(Duration(days: idx));
      return (
        date: date,
        inMonth: date.month == _currentMonth.month &&
            date.year == _currentMonth.year,
      );
    });
  }

  Future<void> _loadMonth() async {
    setState(() => _loading = true);
    try {
      final res = await DiaryApi.fetchByMonth(_formatMonth(_currentMonth));
      if (!mounted) return;
      setState(() => _entries = res.items);
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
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
    _autoSaveTimer = Timer.periodic(const Duration(seconds: 5), (_) async {
      if (!_isEditing || _pendingDraftPrompt) return;
      if (_titleCtrl.text.trim().isEmpty && _contentCtrl.text.trim().isEmpty) {
        return;
      }
      final nowIso = DateTime.now().toIso8601String();
      final ok = await DiaryDraftStore.save(
        userId,
        _selectedDate,
        DiaryDraft(
          title: _titleCtrl.text,
          content: _contentCtrl.text,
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
    final cached = await DiaryDraftStore.read(userId, _selectedDate);
    if (cached == null || !mounted) return;

    _pendingDraftPrompt = true;
    final restore = await showConfirmDialog(
      context,
      title: '检测到本地编辑缓存',
      content: '该日期存在未保存的本地草稿（${formatLocalDateTime(cached.savedAt)}），是否回填到当前编辑器？',
      confirmText: '回填草稿',
      cancelText: '忽略并清除',
    );
    if (!mounted) return;
    if (restore) {
      setState(() {
        _titleCtrl.text = cached.title;
        _contentCtrl.text = cached.content;
      });
      showAppToast(context, '已回填本地草稿');
    } else {
      await DiaryDraftStore.remove(userId, _selectedDate);
    }
    _pendingDraftPrompt = false;
  }

  void _selectDate(DateTime date) {
    final nextMonth = DateTime(date.year, date.month, 1);
    final monthChanged = nextMonth != _currentMonth;
    _stopAutoSave();
    setState(() {
      _selectedDate = _formatDate(date);
      _currentMonth = nextMonth;
      _isEditing = false;
      _lastAutoSavedAt = null;
    });
    if (monthChanged) _loadMonth();
  }

  void _shiftMonth(int delta) {
    final next = DateTime(_currentMonth.year, _currentMonth.month + delta, 1);
    _stopAutoSave();
    setState(() {
      _currentMonth = next;
      _isEditing = false;
      _lastAutoSavedAt = null;
      _selectedDate =
          (next.year == _today.year && next.month == _today.month)
              ? _formatDate(_today)
              : _formatDate(next);
    });
    _loadMonth();
  }

  void _goToday() {
    final monthChanged =
        _currentMonth.year != _today.year || _currentMonth.month != _today.month;
    _stopAutoSave();
    setState(() {
      _currentMonth = DateTime(_today.year, _today.month, 1);
      _selectedDate = _formatDate(_today);
      _isEditing = false;
      _lastAutoSavedAt = null;
    });
    if (monthChanged) _loadMonth();
  }

  void _startCreate() {
    _titleCtrl.clear();
    _contentCtrl.clear();
    setState(() {
      _isEditing = true;
      _lastAutoSavedAt = null;
    });
    _startAutoSave();
    _promptRestoreDraft();
  }

  void _startEdit() {
    final entry = _selectedEntry;
    if (entry == null) return;
    _titleCtrl.text = entry.title;
    _contentCtrl.text = entry.content;
    setState(() {
      _isEditing = true;
      _lastAutoSavedAt = null;
    });
    _startAutoSave();
    _promptRestoreDraft();
  }

  void _cancelEdit() {
    _stopAutoSave();
    setState(() {
      _isEditing = false;
      _lastAutoSavedAt = null;
    });
  }

  Future<void> _saveDiary() async {
    final content = _contentCtrl.text.trim();
    if (content.isEmpty) {
      showAppToast(context, '请输入日记内容', isError: true);
      return;
    }
    final userId = context.read<AuthStore>().user?.id;
    setState(() => _saving = true);
    try {
      final entry = _selectedEntry;
      if (entry != null) {
        final updated = await DiaryApi.update(
          entry.id,
          title: _titleCtrl.text,
          content: content,
        );
        if (!mounted) return;
        setState(() {
          _entries = _entries
              .map((e) => e.id == updated.id ? updated : e)
              .toList();
        });
        showAppToast(context, '日记已更新');
      } else {
        final created = await DiaryApi.create(
          date: _selectedDate,
          title: _titleCtrl.text,
          content: content,
        );
        if (!mounted) return;
        setState(() {
          _entries = [..._entries, created]
            ..sort((a, b) => a.date.compareTo(b.date));
        });
        showAppToast(context, '日记已保存');
      }
      await DiaryDraftStore.remove(userId, _selectedDate);
      _stopAutoSave();
      if (mounted) {
        setState(() {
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

  Future<void> _deleteDiary() async {
    final entry = _selectedEntry;
    if (entry == null) return;
    final userId = context.read<AuthStore>().user?.id;
    final ok = await showConfirmDialog(
      context,
      title: '删除日记',
      content: '确定删除 $_selectedDate 的日记吗？删除后无法恢复。',
      confirmText: '删除',
      destructive: true,
    );
    if (!ok || !mounted) return;
    setState(() => _deleting = true);
    try {
      await DiaryApi.delete(entry.id);
      await DiaryDraftStore.remove(userId, _selectedDate);
      if (!mounted) return;
      setState(() {
        _entries = _entries.where((e) => e.id != entry.id).toList();
        _isEditing = false;
      });
      showAppToast(context, '日记已删除');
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
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final canCreate = auth.hasPermission('diary', 'create');
    final canUpdate = auth.hasPermission('diary', 'update');
    final canDelete = auth.hasPermission('diary', 'delete');
    final cells = _buildCalendarCells();
    final map = _entryMap;
    final entry = _selectedEntry;

    return LakeScaffold(
      appBar: AppBar(
        title: const Text('日记'),
        actions: [
          TextButton(
            onPressed: _goToday,
            child: const Text('今天'),
          ),
          IconButton(
            tooltip: '刷新当月日记',
            onPressed: _loading ? null : _loadMonth,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadMonth,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          children: [
            // 月历卡片
            GlassCard(
              padding: const EdgeInsets.all(14),
              borderRadius: 20,
              child: Column(
                children: [
                  Row(
                    children: [
                      Icon(Icons.calendar_month_rounded, color: palette.accent),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '${_currentMonth.year}年 ${_currentMonth.month}月',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: palette.textPrimary,
                          ),
                        ),
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        onPressed: () => _shiftMonth(-1),
                        icon: const Icon(Icons.chevron_left_rounded),
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        onPressed: () => _shiftMonth(1),
                        icon: const Icon(Icons.chevron_right_rounded),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: _weekdays
                        .map((w) => Expanded(
                              child: Center(
                                child: Text(
                                  w,
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: palette.textSecondary,
                                  ),
                                ),
                              ),
                            ))
                        .toList(),
                  ),
                  const SizedBox(height: 6),
                  GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 7,
                      mainAxisSpacing: 4,
                      crossAxisSpacing: 4,
                      childAspectRatio: 1,
                    ),
                    itemCount: cells.length,
                    itemBuilder: (_, idx) {
                      final cell = cells[idx];
                      final key = _formatDate(cell.date);
                      final hasDiary = cell.inMonth && map.containsKey(key);
                      final isSelected = key == _selectedDate;
                      final isToday = cell.date == _today;

                      return InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => _selectDate(cell.date),
                        child: Container(
                          decoration: BoxDecoration(
                            color: isSelected
                                ? palette.accent
                                : hasDiary
                                    ? palette.accentSoft
                                    : Colors.transparent,
                            borderRadius: BorderRadius.circular(12),
                            border: isToday && !isSelected
                                ? Border.all(color: palette.accent, width: 1.2)
                                : null,
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                '${cell.date.day}',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: isSelected || hasDiary
                                      ? FontWeight.w700
                                      : FontWeight.w500,
                                  color: isSelected
                                      ? Colors.white
                                      : cell.inMonth
                                          ? palette.textPrimary
                                          : palette.textSecondary
                                              .withValues(alpha: 0.45),
                                ),
                              ),
                              if (hasDiary)
                                Container(
                                  margin: const EdgeInsets.only(top: 2),
                                  width: 5,
                                  height: 5,
                                  decoration: BoxDecoration(
                                    color: isSelected
                                        ? Colors.white
                                        : palette.accent,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        '圆点表示已写日记',
                        style: TextStyle(
                          fontSize: 11.5,
                          color: palette.textSecondary,
                        ),
                      ),
                      Text(
                        '本月已记录 ${_entries.length} 篇',
                        style: TextStyle(
                          fontSize: 11.5,
                          color: palette.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            const SizedBox(height: 14),

            // 详情 / 编辑卡片
            GlassCard(
              padding: const EdgeInsets.all(16),
              borderRadius: 20,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          _selectedDate,
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: palette.textPrimary,
                          ),
                        ),
                      ),
                      if (_isEditing) ...[
                        TextButton(
                          onPressed: _saving ? null : _cancelEdit,
                          child: const Text('取消'),
                        ),
                        const SizedBox(width: 6),
                        FilledButton.icon(
                          onPressed: _saving ? null : _saveDiary,
                          icon: const Icon(Icons.save_outlined, size: 17),
                          label: Text(_saving ? '保存中...' : '保存'),
                        ),
                      ] else if (entry != null) ...[
                        if (canUpdate)
                          IconButton(
                            tooltip: '编辑',
                            onPressed: _startEdit,
                            icon: Icon(
                              Icons.edit_outlined,
                              color: palette.accent,
                            ),
                          ),
                        if (canDelete)
                          IconButton(
                            tooltip: '删除',
                            onPressed: _deleting ? null : _deleteDiary,
                            icon: Icon(
                              Icons.delete_outline_rounded,
                              color: palette.danger,
                            ),
                          ),
                      ] else if (canCreate)
                        FilledButton.icon(
                          onPressed: _startCreate,
                          icon: const Icon(Icons.edit_note_rounded, size: 18),
                          label: const Text('写日记'),
                        ),
                    ],
                  ),
                  const Divider(height: 20),
                  if (_isEditing) ...[
                    TextField(
                      controller: _titleCtrl,
                      maxLength: 200,
                      decoration: const InputDecoration(
                        labelText: '标题（可选）',
                        hintText: '例如：晴朗的周末',
                        counterText: '',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _contentCtrl,
                      maxLines: 10,
                      minLines: 6,
                      decoration: const InputDecoration(
                        labelText: '正文内容 *',
                        hintText: '写下今天发生的事、想法或心情...',
                        alignLabelWithHint: true,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '每 5 秒自动暂存至本地',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: palette.textSecondary,
                          ),
                        ),
                        if (_lastAutoSavedAt != null)
                          Text(
                            '上次暂存：$_lastAutoSavedAt',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: palette.textSecondary,
                            ),
                          ),
                      ],
                    ),
                  ] else if (entry != null) ...[
                    if (entry.title.isNotEmpty) ...[
                      Text(
                        entry.title,
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: palette.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                    SelectableText(
                      entry.content,
                      style: TextStyle(
                        fontSize: 14.5,
                        height: 1.7,
                        color: palette.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '字数：${entry.content.length}',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: palette.textSecondary,
                          ),
                        ),
                        Text(
                          '最后更新：${formatLocalDateTime(entry.updatedAt)}',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: palette.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ] else
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 28),
                      child: EmptyStateView(
                        icon: Icons.auto_stories_outlined,
                        message: '这一天还没有写日记',
                        action: canCreate
                            ? FilledButton.icon(
                                onPressed: _startCreate,
                                icon: const Icon(Icons.add_rounded),
                                label: const Text('开始写日记'),
                              )
                            : null,
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
