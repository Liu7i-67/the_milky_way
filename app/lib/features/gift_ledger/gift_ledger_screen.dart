import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/theme_store.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/filter_drawer.dart';
import '../../core/widgets/glass_card.dart';
import '../../models/gift_ledger_models.dart';
import '../../services/gift_ledger_api.dart';
import '../../stores/auth_store.dart';
import 'gift_ledger_detail_screen.dart';
import 'gift_ledger_sheets.dart';

/// 礼记（人情往来）主页面
/// - 使用格子展示每个联系人的名称与来往总金额（正负分色）
/// - 全部筛选条件统一收进 endDrawer，列表区域最大化
class GiftLedgerScreen extends StatefulWidget {
  const GiftLedgerScreen({super.key});

  @override
  State<GiftLedgerScreen> createState() => _GiftLedgerScreenState();
}

class _GiftLedgerScreenState extends State<GiftLedgerScreen> {
  final _keywordCtrl = TextEditingController();

  List<GiftContactDTO> _contacts = [];
  GiftLedgerSummaryDTO _summary = GiftLedgerSummaryDTO.empty();
  bool _loading = false;
  String? _loadedFamilyId;

  String _balanceFilter = 'all'; // 'all' | 'positive' | 'negative' | 'zero'

  bool get _hasActiveFilters =>
      _keywordCtrl.text.trim().isNotEmpty || _balanceFilter != 'all';

  @override
  void dispose() {
    _keywordCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadContacts(String familyId) async {
    setState(() {
      _loading = true;
      _loadedFamilyId = familyId;
    });
    try {
      final res = await GiftLedgerApi.fetchContacts(
        familyId: familyId,
        keyword: _keywordCtrl.text,
      );
      if (!mounted) return;
      setState(() {
        _contacts = res.items;
        _summary = res.summary;
      });
    } catch (err) {
      if (mounted) {
        showAppToast(context, formatApiErrorMessage(err), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<GiftContactDTO> get _visibleContacts {
    switch (_balanceFilter) {
      case 'positive':
        return _contacts.where((c) => c.netAmount > 0).toList();
      case 'negative':
        return _contacts.where((c) => c.netAmount < 0).toList();
      case 'zero':
        return _contacts.where((c) => c.netAmount == 0).toList();
      default:
        return _contacts;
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

  Future<void> _openCreateContact(String familyId) async {
    final saved = await showGiftContactSheet(context, familyId: familyId);
    if (saved == true && mounted) {
      await _loadContacts(familyId);
    }
  }

  Future<void> _openCreateRecord(String familyId) async {
    if (_contacts.isEmpty) {
      showAppToast(context, '请先添加一个联系人');
      await _openCreateContact(familyId);
      return;
    }
    final saved = await showGiftRecordSheet(
      context,
      familyId: familyId,
      contacts: _contacts,
    );
    if (saved == true && mounted) {
      await _loadContacts(familyId);
    }
  }

  Future<void> _openDetail(String familyId, GiftContactDTO contact) async {
    await Navigator.of(context).push(
      MaterialPageRoute<bool>(
        builder: (_) => GiftLedgerDetailScreen(
          familyId: familyId,
          initialContact: contact,
          allContacts: _contacts,
        ),
      ),
    );
    if (mounted) await _loadContacts(familyId);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final palette = context.watch<ThemeStore>().palette;
    final activeFamily = auth.activeFamily;
    final familyId = activeFamily?.id;

    if (familyId != null && familyId != _loadedFamilyId && !_loading) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _loadContacts(familyId);
      });
    }

    final visible = _visibleContacts;

    return LakeScaffold(
      appBar: AppBar(
        title: Text(activeFamily != null ? '礼记 · ${activeFamily.name}' : '礼记'),
        actions: [
          if (familyId != null)
            Builder(
              builder: (ctx) => FilterDrawerButton(
                hasActiveFilters: _hasActiveFilters,
                onPressed: () => Scaffold.of(ctx).openEndDrawer(),
              ),
            ),
          if (familyId != null)
            IconButton(
              tooltip: '新增联系人',
              onPressed: () => _openCreateContact(familyId),
              icon: const Icon(Icons.person_add_alt_1_rounded),
            ),
          if (familyId != null)
            IconButton(
              tooltip: '刷新',
              onPressed: () => _loadContacts(familyId),
              icon: const Icon(Icons.refresh_rounded),
            ),
        ],
      ),
      endDrawer: familyId == null
          ? null
          : AppFilterDrawer(
              title: '筛选联系人',
              onReset: () {
                _keywordCtrl.clear();
                setState(() => _balanceFilter = 'all');
                _loadContacts(familyId);
              },
              onApply: () => _loadContacts(familyId),
              children: [
                TextField(
                  controller: _keywordCtrl,
                  decoration: const InputDecoration(
                    labelText: '关键词',
                    hintText: '搜索姓名、手机号、关系或备注',
                    prefixIcon: Icon(Icons.search_rounded, size: 20),
                  ),
                ),
                const SizedBox(height: 16),
                DropdownButtonFormField<String>(
                  initialValue: _balanceFilter,
                  decoration: const InputDecoration(labelText: '净差额状态'),
                  items: const [
                    DropdownMenuItem(value: 'all', child: Text('全部联系人')),
                    DropdownMenuItem(value: 'positive', child: Text('净收到（正数）')),
                    DropdownMenuItem(value: 'negative', child: Text('净送出（负数）')),
                    DropdownMenuItem(value: 'zero', child: Text('两清（0）')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _balanceFilter = v);
                  },
                ),
              ],
            ),
      floatingActionButton: familyId == null
          ? null
          : FloatingActionButton.extended(
              onPressed: () => _openCreateRecord(familyId),
              icon: const Icon(Icons.add_rounded),
              label: const Text('记一笔'),
            ),
      body: familyId == null
          ? const EmptyStateView(
              icon: Icons.family_restroom_rounded,
              message: '当前账号尚未加入任何家庭，请先在「家庭管理」中创建或加入家庭后再使用礼记',
            )
          : RefreshIndicator(
              onRefresh: () => _loadContacts(familyId),
              child: CustomScrollView(
                slivers: [
                  // 顶部汇总条
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                      child: GlassCard(
                        borderRadius: 18,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceAround,
                          children: [
                            _SummaryItem(
                              label: '收到',
                              value: '¥${formatGiftAmount(_summary.totalReceived)}',
                              color: _netColor(1, palette.isDay),
                            ),
                            _SummaryItem(
                              label: '送出',
                              value: '¥${formatGiftAmount(_summary.totalGiven)}',
                              color: _netColor(-1, palette.isDay),
                            ),
                            _SummaryItem(
                              label: '净差额',
                              value: _netText(_summary.netAmount),
                              color: _netColor(_summary.netAmount, palette.isDay),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                  if (_loading && _contacts.isEmpty)
                    const SliverFillRemaining(
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (visible.isEmpty)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            EmptyStateView(
                              icon: Icons.card_giftcard_rounded,
                              message: _hasActiveFilters
                                  ? '未找到符合筛选条件的联系人'
                                  : '暂无联系人，先添加一个联系人开始记录人情往来',
                            ),
                            if (!_hasActiveFilters) ...[
                              const SizedBox(height: 12),
                              FilledButton.icon(
                                onPressed: () => _openCreateContact(familyId),
                                icon: const Icon(Icons.person_add_alt_1_rounded),
                                label: const Text('新增联系人'),
                              ),
                            ],
                          ],
                        ),
                      ),
                    )
                  else
                    SliverPadding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
                      sliver: SliverGrid(
                        gridDelegate:
                            const SliverGridDelegateWithMaxCrossAxisExtent(
                          maxCrossAxisExtent: 200,
                          mainAxisSpacing: 12,
                          crossAxisSpacing: 12,
                          childAspectRatio: 1.05,
                        ),
                        delegate: SliverChildBuilderDelegate(
                          (context, index) {
                            final c = visible[index];
                            final color = _netColor(c.netAmount, palette.isDay);
                            return GlassCard(
                              borderRadius: 20,
                              padding: const EdgeInsets.all(14),
                              onTap: () => _openDetail(familyId, c),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Container(
                                        width: 32,
                                        height: 32,
                                        decoration: BoxDecoration(
                                          gradient: const LinearGradient(
                                            colors: [
                                              Color(0xFFFB7185),
                                              Color(0xFFF59E0B),
                                            ],
                                          ),
                                          borderRadius:
                                              BorderRadius.circular(999),
                                        ),
                                        alignment: Alignment.center,
                                        child: Text(
                                          c.name.isNotEmpty
                                              ? c.name.characters.first
                                              : '?',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w800,
                                            fontSize: 13,
                                          ),
                                        ),
                                      ),
                                      const Spacer(),
                                      if (c.relation.isNotEmpty)
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: palette.chipBg,
                                            borderRadius:
                                                BorderRadius.circular(999),
                                          ),
                                          child: Text(
                                            c.relation,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 10.5,
                                              color: palette.textSecondary,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                  const Spacer(),
                                  Text(
                                    c.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 14.5,
                                      fontWeight: FontWeight.w700,
                                      color: palette.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    _netText(c.netAmount),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 19,
                                      fontWeight: FontWeight.w900,
                                      color: color,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '收${formatGiftAmount(c.totalReceived)} · 送${formatGiftAmount(c.totalGiven)} · ${c.recordCount}笔',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 10.5,
                                      color: palette.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                          childCount: visible.length,
                        ),
                      ),
                    ),
                ],
              ),
            ),
    );
  }
}

class _SummaryItem extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _SummaryItem({
    required this.label,
    required this.value,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          label,
          style: TextStyle(fontSize: 11.5, color: palette.textSecondary),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w800,
            color: color,
          ),
        ),
      ],
    );
  }
}
