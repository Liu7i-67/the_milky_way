/// 用户简要信息（对齐后端 /api/v1/auth 与 /api/v1/users 契约）
class UserInfo {
  final String id;
  final String username;
  final String nickname;
  final String? avatar;
  final String? email;
  final String? phone;
  final String role; // 'user' | 'admin'
  final String status; // 'active' | 'disabled'
  final String? lastLoginAt;
  final String createdAt;
  final String updatedAt;

  const UserInfo({
    required this.id,
    required this.username,
    required this.nickname,
    this.avatar,
    this.email,
    this.phone,
    required this.role,
    required this.status,
    this.lastLoginAt,
    required this.createdAt,
    required this.updatedAt,
  });

  String get displayName => nickname.isNotEmpty ? nickname : username;
  bool get isAdmin => role == 'admin';
  bool get isActive => status == 'active';

  factory UserInfo.fromJson(Map<String, dynamic> json) => UserInfo(
        id: json['id']?.toString() ?? '',
        username: json['username']?.toString() ?? '',
        nickname: json['nickname']?.toString() ?? '',
        avatar: json['avatar']?.toString(),
        email: json['email']?.toString(),
        phone: json['phone']?.toString(),
        role: json['role']?.toString() ?? 'user',
        status: json['status']?.toString() ?? 'active',
        lastLoginAt: json['lastLoginAt']?.toString(),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 家庭摘要信息（用于顶部家庭切换与登录态）
class FamilySummary {
  final String id;
  final String name;
  final String? avatar;
  final String? description;
  final String myRole; // 'owner' | 'admin' | 'member'
  final String? myAlias;
  final int memberCount;
  final String? lastAccessAt;
  final String createdAt;
  final String updatedAt;

  const FamilySummary({
    required this.id,
    required this.name,
    this.avatar,
    this.description,
    required this.myRole,
    this.myAlias,
    required this.memberCount,
    this.lastAccessAt,
    required this.createdAt,
    required this.updatedAt,
  });

  String get myRoleLabel {
    switch (myRole) {
      case 'owner':
        return '房主';
      case 'admin':
        return '管理员';
      default:
        return '成员';
    }
  }

  factory FamilySummary.fromJson(Map<String, dynamic> json) => FamilySummary(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        avatar: json['avatar']?.toString(),
        description: json['description']?.toString(),
        myRole: json['myRole']?.toString() ?? 'member',
        myAlias: json['myAlias']?.toString(),
        memberCount: (json['memberCount'] as num?)?.toInt() ?? 0,
        lastAccessAt: json['lastAccessAt']?.toString(),
        createdAt: json['createdAt']?.toString() ?? '',
        updatedAt: json['updatedAt']?.toString() ?? '',
      );
}

/// 登录会话返回结构
class AuthSessionResponse {
  final String accessToken;
  final int expiresIn;
  final String refreshToken;
  final UserInfo user;
  final List<FamilySummary> families;

  const AuthSessionResponse({
    required this.accessToken,
    required this.expiresIn,
    required this.refreshToken,
    required this.user,
    required this.families,
  });

  factory AuthSessionResponse.fromJson(Map<String, dynamic> json) =>
      AuthSessionResponse(
        accessToken: json['accessToken']?.toString() ?? '',
        expiresIn: (json['expiresIn'] as num?)?.toInt() ?? 0,
        refreshToken: json['refreshToken']?.toString() ?? '',
        user: UserInfo.fromJson((json['user'] as Map).cast<String, dynamic>()),
        families: (json['families'] as List<dynamic>? ?? const [])
            .map((e) => FamilySummary.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

/// /api/v1/auth/me 返回结构
class AuthMeResponse {
  final UserInfo user;
  final List<FamilySummary> families;

  const AuthMeResponse({
    required this.user,
    required this.families,
  });

  factory AuthMeResponse.fromJson(Map<String, dynamic> json) => AuthMeResponse(
        user: UserInfo.fromJson((json['user'] as Map).cast<String, dynamic>()),
        families: (json['families'] as List<dynamic>? ?? const [])
            .map((e) => FamilySummary.fromJson((e as Map).cast<String, dynamic>()))
            .toList(),
      );
}

/// 健康检查响应
class HealthResponse {
  final String status;
  final String timestamp;
  final int latencyMs;

  const HealthResponse({
    required this.status,
    required this.timestamp,
    required this.latencyMs,
  });
}
