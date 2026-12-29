/// 礼记事件类型中文标签映射
const Map<String, String> giftEventLabels = {
  'wedding': '婚礼',
  'full_moon': '满月',
  'birthday': '生日',
  'housewarming': '乔迁',
  'festival': '节日',
  'other': '其他',
};

/// 礼记事件类型有序列表
const List<String> giftEventOrder = [
  'wedding',
  'full_moon',
  'birthday',
  'housewarming',
  'festival',
  'other',
];

/// 来往方向中文标签映射
const Map<String, String> giftDirectionLabels = {
  'received': '收到',
  'given': '送出',
};

/// 格式化金额（整数不带小数位，小数保留两位）
String formatGiftAmount(double value) {
  final abs = value.abs();
  if ((abs - abs.roundToDouble()).abs() < 1e-6) {
    return abs.round().toString();
  }
  return abs.toStringAsFixed(2);
}

/// 礼记汇总统计
class GiftLedgerSummaryDTO {
  final double totalReceived;
  final double totalGiven;
  final double netAmount;
  final int recordCount;
  final int contactCount;

  const GiftLedgerSummaryDTO({
    required this.totalReceived,
    required this.totalGiven,
    required this.netAmount,
    required this.recordCount,
    this.contactCount = 0,
  });

  factory GiftLedgerSummaryDTO.empty() => const GiftLedgerSummaryDTO(
        totalReceived: 0,
        totalGiven: 0,
        netAmount: 0,
        recordCount: 0,
        contactCount: 0,
      );

  factory GiftLedgerSummaryDTO.fromJson(Map<String, dynamic> json) =>
      GiftLedgerSummaryDTO(
        totalReceived: (json['totalReceived'] as num?)?.toDouble() ?? 0,
        totalGiven: (json['totalGiven'] as num?)?.toDouble() ?? 0,
        netAmount: (json['netAmount'] as num?)?.toDouble() ?? 0,
        recordCount: (json['recordCount'] as num?)?.toInt() ?? 0,
        contactCount: (json['contactCount'] as num?)?.toInt() ?? 0,
      );
}

/// 礼记联系人条目
class GiftContactDTO {
  final String id;
  final String familyId;
  final String name;
  final String phone;
  final String relation;
  final String remark;
  final double totalReceived;
  final double totalGiven;
  final double netAmount;
  final int recordCount;
  final String? lastRecordDate;
  final String createdAt;
  final String updatedAt;

  const GiftContactDTO({
    required this.id,
    required this.familyId,
    required this.name,
    required this.phone,
    required this.relation,
    required this.remark,
    required this.totalReceived,
    required this.totalGiven,
    required this.netAmount,
    required this.recordCount,
    required this.lastRecordDate,
    required this.createdAt,
    required this.updatedAt,
  });

  factory GiftContactDTO.fromJson(Map<String, dynamic> json) => GiftContactDTO(
        id: json['id']?.toString() ?? '',
        familyId: json['familyId']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        phone: json['phone']?.toString() ?? '',
        relation: json['relation']?.toString() ?? '',
        remark: json['remark']?.toString() ?? '',
        totalReceived: (json['totalReceived'] as num?)?.toDouble() ?? 0,
        totalGiven: (json['totalGiven'] as num?)?.toDouble() ?? 0,
        netAmount: (json['netAmount'] as num?)?.toDouble() ?? 0,
        recordCount: (json['recordCount'] as num?)?.toInt() ?? 0,
        lastRecordDate: json['lastRecordDate']?.toString(),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 联系人列表响应
class GiftContactListResponse {
  final String familyId;
  final GiftLedgerSummaryDTO summary;
  final List<GiftContactDTO> items;

  const GiftContactListResponse({
    required this.familyId,
    required this.summary,
    required this.items,
  });

  factory GiftContactListResponse.fromJson(Map<String, dynamic> json) =>
      GiftContactListResponse(
        familyId: json['familyId']?.toString() ?? '',
        summary: json['summary'] is Map
            ? GiftLedgerSummaryDTO.fromJson(
                (json['summary'] as Map).cast<String, dynamic>(),
              )
            : GiftLedgerSummaryDTO.empty(),
        items: (json['items'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => GiftContactDTO.fromJson(e.cast<String, dynamic>()))
            .toList(),
      );
}

/// 人情往来记录条目
class GiftRecordDTO {
  final String id;
  final String familyId;
  final String contactId;
  final String contactName;
  final double amount;
  final String date;
  final String direction; // 'received' | 'given'
  final String event; // 'wedding' | 'full_moon' | 'birthday' | 'housewarming' | 'festival' | 'other'
  final String remark;
  final String createdAt;
  final String updatedAt;

  const GiftRecordDTO({
    required this.id,
    required this.familyId,
    required this.contactId,
    required this.contactName,
    required this.amount,
    required this.date,
    required this.direction,
    required this.event,
    required this.remark,
    required this.createdAt,
    required this.updatedAt,
  });

  bool get isReceived => direction == 'received';
  String get eventLabel => giftEventLabels[event] ?? event;

  factory GiftRecordDTO.fromJson(Map<String, dynamic> json) => GiftRecordDTO(
        id: json['id']?.toString() ?? '',
        familyId: json['familyId']?.toString() ?? '',
        contactId: json['contactId']?.toString() ?? '',
        contactName: json['contactName']?.toString() ?? '',
        amount: (json['amount'] as num?)?.toDouble() ?? 0,
        date: json['date']?.toString() ?? '',
        direction: json['direction']?.toString() ?? 'received',
        event: json['event']?.toString() ?? 'other',
        remark: json['remark']?.toString() ?? '',
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 往来记录列表响应
class GiftRecordListResponse {
  final String familyId;
  final GiftLedgerSummaryDTO summary;
  final List<GiftRecordDTO> items;

  const GiftRecordListResponse({
    required this.familyId,
    required this.summary,
    required this.items,
  });

  factory GiftRecordListResponse.fromJson(Map<String, dynamic> json) =>
      GiftRecordListResponse(
        familyId: json['familyId']?.toString() ?? '',
        summary: json['summary'] is Map
            ? GiftLedgerSummaryDTO.fromJson(
                (json['summary'] as Map).cast<String, dynamic>(),
              )
            : GiftLedgerSummaryDTO.empty(),
        items: (json['items'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => GiftRecordDTO.fromJson(e.cast<String, dynamic>()))
            .toList(),
      );
}
