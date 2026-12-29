import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/diary_models.dart';
import '../../services/diary_api.dart';
import 'diary_detail_screen.dart';

/// 个人日记主页面（进入后仅展示月历，点击日期跳转至日记详情/编辑页）
class DiaryScreen extends StatefulWidget {
  const DiaryScreen({super.key});

  @override
  State<DiaryScreen> createState() => _DiaryScreenState();
}

class _DiaryScreenState extends State<DiaryScreen> {
  static const List<String> _weekdays = ['一', '二', '三', '四', '五', '六', '日'];

  late DateTime _today;
  late DateTime _currentMonth;

  List<DiaryEntryDTO> _entries = [];
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _today = DateTime(now.year, now.month, now.day);
    _currentMonth = DateTime(now.year, now.month, 1);
    _loadMonth();
  }

  String _formatDate(DateTime dt) =>
      '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';

  String _formatMonth(DateTime dt) =>
      '${dt.year}-${dt.month.toString().padLeft(2, '0')}';

  DiaryEntryDTO? _findEntry(String dateStr) {
    for (final e in _entries) {
      if (e.date == dateStr) return e;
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

  Future<void> _loadMonth({DateTime? targetMonth}) async {
    final month = targetMonth ?? _currentMonth;
    setState(() => _loading = true);
    try {
      final res = await DiaryApi.fetchByMonth(_formatMonth(month));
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

  void _shiftMonth(int delta) {
    final next = DateTime(_currentMonth.year, _currentMonth.month + delta, 1);
    setState(() => _currentMonth = next);
    _loadMonth(targetMonth: next);
  }

  void _goToday() {
    final isCurrentMonth =
        _currentMonth.year == _today.year && _currentMonth.month == _today.month;
    if (isCurrentMonth) return;
    final next = DateTime(_today.year, _today.month, 1);
    setState(() => _currentMonth = next);
    _loadMonth(targetMonth: next);
  }

  /// 点击日期：若为跨月日期则先切换月份并拉取数据，再跳转到详情/编辑页
  Future<void> _openDate(DateTime date) async {
    final nextMonth = DateTime(date.year, date.month, 1);
    final dateStr = _formatDate(date);

    if (nextMonth != _currentMonth) {
      setState(() => _currentMonth = nextMonth);
      await _loadMonth(targetMonth: nextMonth);
      if (!mounted) return;
    }

    final initialEntry = _findEntry(dateStr);
    final monthKey = _formatMonth(nextMonth);

    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => DiaryDetailScreen(
          date: dateStr,
          initialEntry: initialEntry,
          onSaved: (saved) {
            if (!mounted || !saved.date.startsWith(monthKey)) return;
            if (_formatMonth(_currentMonth) != monthKey) return;
            setState(() {
              final exists = _entries.any((e) => e.id == saved.id);
              if (exists) {
                _entries = _entries
                    .map((e) => e.id == saved.id ? saved : e)
                    .toList();
              } else {
                _entries = [..._entries, saved]
                  ..sort((a, b) => a.date.compareTo(b.date));
              }
            });
          },
          onDeleted: (deletedId) {
            if (!mounted) return;
            setState(() {
              _entries = _entries.where((e) => e.id != deletedId).toList();
            });
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final cells = _buildCalendarCells();
    final map = _entryMap;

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
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            GestureDetector(
              onHorizontalDragEnd: (details) {
                final v = details.primaryVelocity ?? 0;
                if (v < -300) {
                  _shiftMonth(1);
                } else if (v > 300) {
                  _shiftMonth(-1);
                }
              },
              child: GlassCard(
                padding: const EdgeInsets.fromLTRB(14, 16, 14, 16),
                borderRadius: 22,
                child: Column(
                  children: [
                    // 顶部月份切换栏
                    Row(
                      children: [
                        Icon(
                          Icons.calendar_month_rounded,
                          color: palette.accent,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '${_currentMonth.year}年 ${_currentMonth.month}月',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: palette.textPrimary,
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: '上个月',
                          onPressed: () => _shiftMonth(-1),
                          icon: const Icon(Icons.chevron_left_rounded),
                        ),
                        IconButton(
                          tooltip: '下个月',
                          onPressed: () => _shiftMonth(1),
                          icon: const Icon(Icons.chevron_right_rounded),
                        ),
                      ],
                    ),
                    // 加载进度细条（不改变布局高度）
                    SizedBox(
                      height: 2,
                      child: _loading
                          ? ClipRRect(
                              borderRadius: BorderRadius.circular(2),
                              child: const LinearProgressIndicator(minHeight: 2),
                            )
                          : null,
                    ),
                    const SizedBox(height: 12),
                    // 星期表头
                    Row(
                      children: _weekdays
                          .map(
                            (w) => Expanded(
                              child: Center(
                                child: Text(
                                  w,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: palette.textSecondary,
                                  ),
                                ),
                              ),
                            ),
                          )
                          .toList(),
                    ),
                    const SizedBox(height: 8),
                    // 月历网格
                    GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      gridDelegate:
                          const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 7,
                        mainAxisSpacing: 8,
                        crossAxisSpacing: 6,
                        childAspectRatio: 0.85,
                      ),
                      itemCount: cells.length,
                      itemBuilder: (_, idx) {
                        final cell = cells[idx];
                        final key = _formatDate(cell.date);
                        final hasDiary = cell.inMonth && map.containsKey(key);
                        final isToday = cell.date == _today;

                        return InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => _openDate(cell.date),
                          child: Container(
                            decoration: BoxDecoration(
                              color: hasDiary
                                  ? palette.accentSoft
                                  : isToday
                                      ? palette.accent.withValues(alpha: 0.08)
                                      : Colors.transparent,
                              borderRadius: BorderRadius.circular(14),
                              border: isToday
                                  ? Border.all(color: palette.accent, width: 1.5)
                                  : null,
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(
                                  '${cell.date.day}',
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: isToday || hasDiary
                                        ? FontWeight.w700
                                        : FontWeight.w500,
                                    color: isToday
                                        ? palette.accent
                                        : cell.inMonth
                                            ? palette.textPrimary
                                            : palette.textSecondary
                                                .withValues(alpha: 0.4),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                SizedBox(
                                  height: 6,
                                  child: hasDiary
                                      ? Container(
                                          width: 6,
                                          height: 6,
                                          decoration: BoxDecoration(
                                            color: palette.accent,
                                            shape: BoxShape.circle,
                                          ),
                                        )
                                      : null,
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                    const SizedBox(height: 14),
                    Divider(
                      height: 1,
                      color: palette.textSecondary.withValues(alpha: 0.14),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: BoxDecoration(
                            color: palette.accent,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            '圆点表示已写日记，点击日期查看或编写',
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              color: palette.textSecondary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          '本月 ${_entries.length} 篇',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: palette.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
