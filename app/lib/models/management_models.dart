/// 游标分页响应结构
class CursorPage<T> {
  final List<T> items;
  final String? nextCursor;

  const CursorPage({required this.items, required this.nextCursor});
}

/// 家庭详情信息
class FamilyDetail {
  final String id;
  final String name;
  final String? avatar;
  final String? description;
  final String? createdById;
  final bool isActive;
  final String myRole; // 'owner' | 'admin' | 'member'
  final String? myAlias;
  final int memberCount;
  final String createdAt;
  final String updatedAt;

  const FamilyDetail({
    required this.id,
    required this.name,
    this.avatar,
    this.description,
    this.createdById,
    required this.isActive,
    required this.myRole,
    this.myAlias,
    required this.memberCount,
    required this.createdAt,
    required this.updatedAt,
  });

  factory FamilyDetail.fromJson(Map<String, dynamic> json) => FamilyDetail(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        avatar: json['avatar']?.toString(),
        description: json['description']?.toString(),
        createdById: json['createdById']?.toString(),
        isActive: json['isActive'] != false,
        myRole: json['myRole']?.toString() ?? 'member',
        myAlias: json['myAlias']?.toString(),
        memberCount: (json['memberCount'] as num?)?.toInt() ?? 0,
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 家庭成员信息
class FamilyMember {
  final String id;
  final String familyId;
  final String userId;
  final String username;
  final String nickname;
  final String? avatar;
  final String role; // 'owner' | 'admin' | 'member'
  final String? alias;
  final String? lastAccessAt;
  final String joinedAt;

  const FamilyMember({
    required this.id,
    required this.familyId,
    required this.userId,
    required this.username,
    required this.nickname,
    this.avatar,
    required this.role,
    this.alias,
    this.lastAccessAt,
    required this.joinedAt,
  });

  String get displayName =>
      (alias != null && alias!.trim().isNotEmpty)
          ? alias!.trim()
          : (nickname.isNotEmpty ? nickname : username);

  String get roleLabel {
    switch (role) {
      case 'owner':
        return '房主';
      case 'admin':
        return '管理员';
      default:
        return '成员';
    }
  }

  factory FamilyMember.fromJson(Map<String, dynamic> json) => FamilyMember(
        id: json['id']?.toString() ?? '',
        familyId: json['familyId']?.toString() ?? '',
        userId: json['userId']?.toString() ?? '',
        username: json['username']?.toString() ?? '',
        nickname: json['nickname']?.toString() ?? '',
        avatar: json['avatar']?.toString(),
        role: json['role']?.toString() ?? 'member',
        alias: json['alias']?.toString(),
        lastAccessAt: json['lastAccessAt']?.toString(),
        joinedAt: json['joinedAt']?.toString() ?? '',
      );
}

/// 添加成员前的账号查找结果
class FamilyMemberLookupResult {
  final bool found;
  final bool alreadyMember;
  final String? userId;
  final String? username;
  final String? nickname;
  final String? status;

  const FamilyMemberLookupResult({
    required this.found,
    required this.alreadyMember,
    this.userId,
    this.username,
    this.nickname,
    this.status,
  });

  factory FamilyMemberLookupResult.fromJson(Map<String, dynamic> json) {
    final user = json['user'] is Map
        ? (json['user'] as Map).cast<String, dynamic>()
        : null;
    return FamilyMemberLookupResult(
      found: json['found'] == true,
      alreadyMember: json['alreadyMember'] == true,
      userId: user?['id']?.toString(),
      username: user?['username']?.toString(),
      nickname: user?['nickname']?.toString(),
      status: user?['status']?.toString(),
    );
  }
}

/// 家庭邀请码记录
class FamilyInvitation {
  final String id;
  final String familyId;
  final String code;
  final String role; // 'admin' | 'member'
  final int? maxUses;
  final int usedCount;
  final String expiresAt;
  final String? revokedAt;
  final String createdAt;

  const FamilyInvitation({
    required this.id,
    required this.familyId,
    required this.code,
    required this.role,
    this.maxUses,
    required this.usedCount,
    required this.expiresAt,
    this.revokedAt,
    required this.createdAt,
  });

  bool get isRevoked => revokedAt != null;
  bool get isExpired {
    final dt = DateTime.tryParse(expiresAt);
    return dt != null && dt.isBefore(DateTime.now());
  }

  bool get isExhausted => maxUses != null && usedCount >= maxUses!;
  bool get isUsable => !isRevoked && !isExpired && !isExhausted;

  String get statusLabel {
    if (isRevoked) return '已撤销';
    if (isExpired) return '已过期';
    if (isExhausted) return '已用完';
    return '有效';
  }

  factory FamilyInvitation.fromJson(Map<String, dynamic> json) =>
      FamilyInvitation(
        id: json['id']?.toString() ?? '',
        familyId: json['familyId']?.toString() ?? '',
        code: json['code']?.toString() ?? '',
        role: json['role']?.toString() ?? 'member',
        maxUses: (json['maxUses'] as num?)?.toInt(),
        usedCount: (json['usedCount'] as num?)?.toInt() ?? 0,
        expiresAt: json['expiresAt']?.toString() ?? '',
        revokedAt: json['revokedAt']?.toString(),
        createdAt: json['createdAt']?.toString() ?? '',
      );
}

/// 家庭自定义键值设置项
class FamilySetting {
  final String key;
  final dynamic value;
  final String? updatedById;
  final String updatedAt;

  const FamilySetting({
    required this.key,
    required this.value,
    this.updatedById,
    required this.updatedAt,
  });

  factory FamilySetting.fromJson(Map<String, dynamic> json) => FamilySetting(
        key: json['key']?.toString() ?? '',
        value: json['value'],
        updatedById: json['updatedById']?.toString(),
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}
