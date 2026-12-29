/// 统一 API 异常类，保留 HTTP 状态码与 X-Request-Id 便于联调排障
class ApiError implements Exception {
  final int statusCode;
  final String errorCode;
  final String message;
  final String? requestId;
  final String? path;

  const ApiError({
    required this.statusCode,
    required this.errorCode,
    required this.message,
    this.requestId,
    this.path,
  });

  factory ApiError.fromJson(
    Map<String, dynamic> json, {
    int fallbackStatus = 0,
    String? fallbackRequestId,
    String? fallbackPath,
  }) {
    final rawMessage = json['message'];
    final messageStr = rawMessage is List
        ? rawMessage.join('；')
        : (rawMessage?.toString() ?? '请求失败');
    return ApiError(
      statusCode: (json['statusCode'] as num?)?.toInt() ?? fallbackStatus,
      errorCode: json['error']?.toString() ?? 'HTTP_$fallbackStatus',
      message: messageStr,
      requestId: json['requestId']?.toString() ?? fallbackRequestId,
      path: json['path']?.toString() ?? fallbackPath,
    );
  }

  @override
  String toString() => message;
}

/// 将任意异常转换为简体中文友好提示文案
String formatApiErrorMessage(Object error) {
  if (error is ApiError) {
    if (error.statusCode == 0) return '网络异常，请检查网络连接或服务器状态';
    if (error.statusCode == 429) return '请求过于频繁，请稍后再试';
    final raw = error.message;
    if (raw == 'Invalid username or password') return '用户名或密码不正确';
    if (raw == 'Invalid or expired refresh token') return '登录状态已过期，请重新登录';
    if (raw == 'Account is disabled or unavailable') return '该账号已被禁用或暂不可用';
    if (error.statusCode == 409 && raw.isEmpty) return '用户名或关联信息已存在';
    return raw;
  }
  final str = error.toString();
  if (str.startsWith('Exception: ')) {
    return str.substring('Exception: '.length);
  }
  return str.isNotEmpty ? str : '发生未知错误，请稍后重试';
}
