import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/gift_ledger_models.dart';
import '../../services/gift_ledger_api.dart';
import 'gift_ledger_sheets.dart';

/// 礼记联系人详情页（宽屏左右分栏：左侧联系人信息，右侧往来明细；窄屏上下排布）
/// 筛选条件统一收进 endDrawer，避免在列表顶部常驻平铺筛选栏。
class GiftLedgerDetailScreen extends StatefulWidget {
  final String familyId;
  final GiftContactDTO initialContact;
  final List<GiftContactDTO> allContacts;

  const GiftLedgerDetailScreen({
    super.key,
    required this.familyId,
    required this.initialContact,
    required this.allContacts,
  });

  @override
  State<GiftLedgerDetailScreen> createState() => _GiftLedgerDetailScreenState();
}

class _GiftLedgerDetailScreenState extends State<GiftLedgerDetailScreen> {
  final _keywordCtrl = TextEditingController();

  late GiftContactDTO _contact;
  List<GiftRecordDTO> _records = [];
  bool _loading = false;

  String _directionFilter = 'all'; // 'all' | 'received' | 'given'
  String _eventFilter = 'all';

  bool get _hasActiveFilters =>
      _directionFilter != 'all' ||
      _eventFilter != 'all' ||
      _keywordCtrl.text.trim().isNotEmpty;

  @override
  void initState() {
    super.initState();
    _contact = widget.initialContact;
    _reload();
  }

  @override
  void dispose() {
    _keywordCtrl.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        GiftLedgerApi.fetchContactById(
          familyId: widget.familyId,
          id: _contact.id,
        ),
        GiftLedgerApi.fetchRecords(
          familyId: widget.familyId,
          contactId: _contact.id,
          direction: _directionFilter,
          event: _eventFilter,
          keyword: _keywordCtrl.text,
        ),
      ]);
      if (!mounted) return;
      setState(() {
        _contact = results[0] as GiftContactDTO;
        _records = (results[1] as GiftRecordListResponse).items;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _editContact() async {
    final saved = await showGiftContactSheet(
      context,
      familyId: widget.familyId,
      editing: _contact,
    );
    if (saved == true) await _reload();
  }

  Future<void> _deleteContact() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('删除联系人'),
        content: Text(
          '删除「${_contact.name}」将同时删除其 ${_contact.recordCount} 条往来记录，确定继续吗？',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(ctx).colorScheme.error,
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('删除'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await GiftLedgerApi.deleteContact(
        familyId: widget.familyId,
        id: _contact.id,
      );
      if (!mounted) return;
      showAppToast(context, '联系人已删除');
      Navigator.of(context).pop(true);
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  Future<void> _openRecordSheet({GiftRecordDTO? editing}) async {
    final contacts = widget.allContacts.any((c) => c.id == _contact.id)
        ? widget.allContacts
        : [_contact, ...widget.allContacts];
    final saved = await showGiftRecordSheet(
      context,
      familyId: widget.familyId,
      contacts: contacts,
      presetContactId: _contact.id,
      editing: editing,
    );
    if (saved == true) await _reload();
  }

  Future<void> _deleteRecord(GiftRecordDTO record) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('删除记录'),
        content: Text(
          '确定删除 ${record.date} ${record.eventLabel}（¥${formatGiftAmount(record.amount)}）吗？',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('取消'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(ctx).colorScheme.error,
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('删除'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await GiftLedgerApi.deleteRecord(
        familyId: widget.familyId,
        id: record.id,
      );
      if (!mounted) return;
      showAppToast(context, '记录已删除');
      await _reload();
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    }
  }

  Color _netColor(double net, bool isDay) {
    if (net > 0) return isDay ? const Color(0xFF059669) : const Color(0xFF34D399);
    if (net < 0) return isDay ? const Color(0xFFE11D48) : const Color(0xFFFB7185);
    return isDay ? const Color(0xFF64748B) : Colors.white70;
  }

  String _netText(double net) {
    if (net > 0) return '+¥${formatGiftAmount(net)}';
    if (net < 0) return '-¥${formatGiftAmount(net)}';
    return '¥0';
  }

  Widget _buildContactInfoCard() {
    final palette = context.watch<ThemeStore>().palette;
    final netColor = _netColor(_contact.netAmount, palette.isDay);

    return GlassCard(
      borderRadius: 20,
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFFFB7185), Color(0xFFF59E0B)],
                  ),
                  borderRadius: BorderRadius.circular(16),
                ),
                alignment: Alignment.center,
                child: Text(
                  _contact.name.isNotEmpty ? _contact.name.characters.first : '?',
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _contact.name,
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: palette.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      _contact.relation.isNotEmpty
                          ? _contact.relation
                          : '未填写关系',
                      style: TextStyle(
                        fontSize: 12.5,
                        color: palette.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: '编辑联系人',
                onPressed: _editContact,
                icon: const Icon(Icons.edit_outlined, size: 20),
              ),
              IconButton(
                tooltip: '删除联系人',
                onPressed: _deleteContact,
                icon: Icon(
                  Icons.delete_outline_rounded,
                  size: 20,
                  color: palette.danger,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: palette.inputFill,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '来往净差额',
                  style: TextStyle(fontSize: 12, color: palette.textSecondary),
                ),
                const SizedBox(height: 2),
                Text(
                  _netText(_contact.netAmount),
                  style: TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w900,
                    color: netColor,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        '收到 +¥${formatGiftAmount(_contact.totalReceived)}',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: _netColor(1, palette.isDay),
                        ),
                      ),
                    ),
                    Expanded(
                      child: Text(
                        '送出 -¥${formatGiftAmount(_contact.totalGiven)}',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: _netColor(-1, palette.isDay),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          if (_contact.phone.isNotEmpty) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Icon(Icons.phone_outlined, size: 16, color: palette.textSecondary),
                const SizedBox(width: 6),
                Text(
                  _contact.phone,
                  style: TextStyle(fontSize: 13, color: palette.textPrimary),
                ),
              ],
            ),
          ],
          if (_contact.remark.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              '备注：${_contact.remark}',
              style: TextStyle(fontSize: 12.5, color: palette.textSecondary),
            ),
          ],
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: () => _openRecordSheet(),
            icon: const Icon(Icons.add_rounded, size: 18),
            label: const Text('记一笔往来'),
          ),
        ],
      ),
    );
  }

  Widget _buildRecordsList() {
    final palette = context.watch<ThemeStore>().palette;

    if (_loading && _records.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_records.isEmpty) {
      return const EmptyStateView(
        icon: Icons.receipt_long_rounded,
        message: '暂无符合条件的人情往来记录',
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.only(bottom: 24),
      itemCount: _records.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final rec = _records[index];
        final color = _netColor(rec.isReceived ? 1 : -1, palette.isDay);
        return GlassCard(
          borderRadius: 16,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  rec.isReceived ? '收到' : '送出',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: color,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          rec.eventLabel,
                          style: TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w700,
                            color: palette.textPrimary,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          rec.date,
                          style: TextStyle(
                            fontSize: 12,
                            color: palette.textSecondary,
                          ),
                        ),
                      ],
                    ),
                    if (rec.remark.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        rec.remark,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12.5,
                          color: palette.textSecondary,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Text(
                '${rec.isReceived ? '+' : '-'}¥${formatGiftAmount(rec.amount)}',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: color,
                ),
              ),
              PopupMenuButton<String>(
                icon: const Icon(Icons.more_vert_rounded, size: 18),
                onSelected: (value) {
                  if (value == 'edit') _openRecordSheet(editing: rec);
                  if (value == 'delete') _deleteRecord(rec);
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'edit', child: Text('编辑')),
                  PopupMenuItem(value: 'delete', child: Text('删除')),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;

    return LakeScaffold(
      appBar: AppBar(
        title: Text(_contact.name),
        actions: [
          Builder(
            builder: (ctx) => FilterDrawerButton(
              hasActiveFilters: _hasActiveFilters,
              onPressed: () => Scaffold.of(ctx).openEndDrawer(),
            ),
          ),
          IconButton(
            tooltip: '刷新',
            onPressed: _reload,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      endDrawer: AppFilterDrawer(
        title: '筛选往来明细',
        onReset: () {
          _keywordCtrl.clear();
          setState(() {
            _directionFilter = 'all';
            _eventFilter = 'all';
          });
          _reload();
        },
        onApply: _reload,
        children: [
          TextField(
            controller: _keywordCtrl,
            decoration: const InputDecoration(
              labelText: '备注关键词',
              hintText: '输入关键词搜索备注',
              prefixIcon: Icon(Icons.search_rounded, size: 20),
            ),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: _directionFilter,
            decoration: const InputDecoration(labelText: '来往方向'),
            items: const [
              DropdownMenuItem(value: 'all', child: Text('全部方向')),
              DropdownMenuItem(value: 'received', child: Text('收到')),
              DropdownMenuItem(value: 'given', child: Text('送出')),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _directionFilter = v);
            },
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: _eventFilter,
            decoration: const InputDecoration(labelText: '事件类型'),
            items: [
              const DropdownMenuItem(value: 'all', child: Text('全部事件')),
              ...giftEventOrder.map(
                (code) => DropdownMenuItem(
                  value: code,
                  child: Text(giftEventLabels[code] ?? code),
                ),
              ),
            ],
            onChanged: (v) {
              if (v != null) setState(() => _eventFilter = v);
            },
          ),
        ],
      ),
      body: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = constraints.maxWidth >= 720;
          if (isWide) {
            return Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    width: 300,
                    child: SingleChildScrollView(child: _buildContactInfoCard()),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Text(
                            '人情往来明细（${_records.length}）',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: palette.textPrimary,
                            ),
                          ),
                        ),
                        Expanded(child: _buildRecordsList()),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }

          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                _buildContactInfoCard(),
                const SizedBox(height: 16),
                Text(
                  '人情往来明细（${_records.length}）',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: palette.textPrimary,
                  ),
                ),
                const SizedBox(height: 10),
                if (_loading && _records.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 40),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else if (_records.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 28),
                    child: EmptyStateView(
                      icon: Icons.receipt_long_rounded,
                      message: '暂无符合条件的人情往来记录',
                    ),
                  )
                else
                  ..._records.map((rec) {
                    final color =
                        _netColor(rec.isReceived ? 1 : -1, palette.isDay);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: GlassCard(
                        borderRadius: 16,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        child: Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: color.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                rec.isReceived ? '收到' : '送出',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: color,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Text(
                                        rec.eventLabel,
                                        style: TextStyle(
                                          fontSize: 14.5,
                                          fontWeight: FontWeight.w700,
                                          color: palette.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Text(
                                        rec.date,
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: palette.textSecondary,
                                        ),
                                      ),
                                    ],
                                  ),
                                  if (rec.remark.isNotEmpty) ...[
                                    const SizedBox(height: 3),
                                    Text(
                                      rec.remark,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        color: palette.textSecondary,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                            Text(
                              '${rec.isReceived ? '+' : '-'}¥${formatGiftAmount(rec.amount)}',
                              style: TextStyle(
                                fontSize: 15.5,
                                fontWeight: FontWeight.w800,
                                color: color,
                              ),
                            ),
                            PopupMenuButton<String>(
                              icon: const Icon(
                                Icons.more_vert_rounded,
                                size: 18,
                              ),
                              onSelected: (value) {
                                if (value == 'edit') {
                                  _openRecordSheet(editing: rec);
                                }
                                if (value == 'delete') _deleteRecord(rec);
                              },
                              itemBuilder: (_) => const [
                                PopupMenuItem(value: 'edit', child: Text('编辑')),
                                PopupMenuItem(
                                  value: 'delete',
                                  child: Text('删除'),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
              ],
            ),
          );
        },
      ),
    );
  }
}
