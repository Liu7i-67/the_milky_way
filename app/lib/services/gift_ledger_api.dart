import '../core/network/api_client.dart';
import '../models/gift_ledger_models.dart';

/// 礼记（人情往来）模块 API 封装（对应后端 /api/v1/gift-ledger，所有接口必传 familyId）
class GiftLedgerApi {
  const GiftLedgerApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 查询家庭联系人列表及净差额汇总
  static Future<GiftContactListResponse> fetchContacts({
    required String familyId,
    String? keyword,
  }) async {
    final query = <String, String>{'familyId': familyId};
    if (keyword != null && keyword.trim().isNotEmpty) {
      query['keyword'] = keyword.trim();
    }
    final res = await _client.getMap(
      '/api/v1/gift-ledger/contacts',
      query: query,
      auth: true,
    );
    return GiftContactListResponse.fromJson(res);
  }

  /// 查询单个联系人详情
  static Future<GiftContactDTO> fetchContactById({
    required String familyId,
    required String id,
  }) async {
    final res = await _client.getMap(
      '/api/v1/gift-ledger/contacts/${Uri.encodeComponent(id)}',
      query: {'familyId': familyId},
      auth: true,
    );
    return GiftContactDTO.fromJson(res);
  }

  /// 新增家庭联系人
  static Future<GiftContactDTO> createContact({
    required String familyId,
    required String name,
    String phone = '',
    String relation = '',
    String remark = '',
  }) async {
    final res = await _client.request(
      '/api/v1/gift-ledger/contacts',
      method: 'POST',
      auth: true,
      body: {
        'familyId': familyId,
        'name': name.trim(),
        'phone': phone.trim(),
        'relation': relation.trim(),
        'remark': remark.trim(),
      },
    );
    return GiftContactDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 编辑家庭联系人
  static Future<GiftContactDTO> updateContact(
    String id, {
    required String familyId,
    String? name,
    String? phone,
    String? relation,
    String? remark,
  }) async {
    final res = await _client.request(
      '/api/v1/gift-ledger/contacts/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      auth: true,
      body: {
        'familyId': familyId,
        if (name != null) 'name': name.trim(),
        if (phone != null) 'phone': phone.trim(),
        if (relation != null) 'relation': relation.trim(),
        if (remark != null) 'remark': remark.trim(),
      },
    );
    return GiftContactDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除家庭联系人（级联删除关联记录）
  static Future<void> deleteContact({
    required String familyId,
    required String id,
  }) async {
    await _client.request(
      '/api/v1/gift-ledger/contacts/${Uri.encodeComponent(id)}?familyId=${Uri.encodeComponent(familyId)}',
      method: 'DELETE',
      auth: true,
    );
  }

  /// 查询家庭往来记录列表
  static Future<GiftRecordListResponse> fetchRecords({
    required String familyId,
    String? contactId,
    String? direction,
    String? event,
    String? startDate,
    String? endDate,
    String? keyword,
  }) async {
    final query = <String, String>{'familyId': familyId};
    if (contactId != null && contactId.isNotEmpty) {
      query['contactId'] = contactId;
    }
    if (direction != null && direction.isNotEmpty && direction != 'all') {
      query['direction'] = direction;
    }
    if (event != null && event.isNotEmpty && event != 'all') {
      query['event'] = event;
    }
    if (startDate != null && startDate.isNotEmpty) {
      query['startDate'] = startDate;
    }
    if (endDate != null && endDate.isNotEmpty) {
      query['endDate'] = endDate;
    }
    if (keyword != null && keyword.trim().isNotEmpty) {
      query['keyword'] = keyword.trim();
    }
    final res = await _client.getMap(
      '/api/v1/gift-ledger/records',
      query: query,
      auth: true,
    );
    return GiftRecordListResponse.fromJson(res);
  }

  /// 新增往来记录
  static Future<GiftRecordDTO> createRecord({
    required String familyId,
    required String contactId,
    required double amount,
    required String date,
    required String direction,
    required String event,
    String remark = '',
  }) async {
    final res = await _client.request(
      '/api/v1/gift-ledger/records',
      method: 'POST',
      auth: true,
      body: {
        'familyId': familyId,
        'contactId': contactId,
        'amount': amount,
        'date': date,
        'direction': direction,
        'event': event,
        'remark': remark.trim(),
      },
    );
    return GiftRecordDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 编辑往来记录
  static Future<GiftRecordDTO> updateRecord(
    String id, {
    required String familyId,
    String? contactId,
    double? amount,
    String? date,
    String? direction,
    String? event,
    String? remark,
  }) async {
    final res = await _client.request(
      '/api/v1/gift-ledger/records/${Uri.encodeComponent(id)}',
      method: 'PATCH',
      auth: true,
      body: {
        'familyId': familyId,
        'contactId': ?contactId,
        'amount': ?amount,
        'date': ?date,
        'direction': ?direction,
        'event': ?event,
        if (remark != null) 'remark': remark.trim(),
      },
    );
    return GiftRecordDTO.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 删除往来记录
  static Future<void> deleteRecord({
    required String familyId,
    required String id,
  }) async {
    await _client.request(
      '/api/v1/gift-ledger/records/${Uri.encodeComponent(id)}?familyId=${Uri.encodeComponent(familyId)}',
      method: 'DELETE',
      auth: true,
    );
  }
}
