import '../core/network/api_client.dart';
import '../models/auth_models.dart';

/// 认证模块 API 封装（对应后端 /health 与 /api/v1/auth）
class AuthApi {
  const AuthApi._();

  static final ApiClient _client = ApiClient.instance;

  /// 后端健康检查（含毫秒延迟计算）
  static Future<HealthResponse> checkHealth() async {
    final watch = Stopwatch()..start();
    final res = await _client.getMap('/health', auth: false);
    watch.stop();
    return HealthResponse(
      status: res['status']?.toString() ?? 'unknown',
      timestamp: res['timestamp']?.toString() ?? '',
      latencyMs: watch.elapsedMilliseconds < 1 ? 1 : watch.elapsedMilliseconds,
    );
  }

  /// 账号密码登录
  static Future<AuthSessionResponse> loginByPassword({
    required String username,
    required String password,
  }) async {
    final res = await _client.request(
      '/api/v1/auth/login',
      method: 'POST',
      auth: false,
      body: {
        'username': username,
        'password': password,
      },
    );
    return AuthSessionResponse.fromJson((res as Map).cast<String, dynamic>());
  }

  /// 获取当前登录用户信息与所属家庭
  static Future<AuthMeResponse> fetchCurrentUser() async {
    final res = await _client.getMap('/api/v1/auth/me', auth: true);
    return AuthMeResponse.fromJson(res);
  }

  /// 退出当前会话（吊销 refreshToken）
  static Future<void> logoutSession(String refreshToken) async {
    await _client.request(
      '/api/v1/auth/logout',
      method: 'POST',
      auth: false,
      body: {'refreshToken': refreshToken},
    );
  }
}
