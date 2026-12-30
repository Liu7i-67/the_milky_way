import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config/app_config.dart';
import 'api_error.dart';

/// 本地持久化令牌结构
class StoredTokens {
  final String accessToken;
  final String refreshToken;
  final int expiresAtMs;

  const StoredTokens({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresAtMs,
  });

  Map<String, dynamic> toJson() => {
        'accessToken': accessToken,
        'refreshToken': refreshToken,
        'expiresAt': expiresAtMs,
      };

  static StoredTokens? tryParse(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic>) return null;
      final accessToken = decoded['accessToken'];
      final refreshToken = decoded['refreshToken'];
      final expiresAt = decoded['expiresAt'];
      if (accessToken is String && refreshToken is String && expiresAt is num) {
        return StoredTokens(
          accessToken: accessToken,
          refreshToken: refreshToken,
          expiresAtMs: expiresAt.toInt(),
        );
      }
      return null;
    } catch (_) {
      return null;
    }
  }
}

/// 统一 HTTP 请求客户端
/// - 自动拼接后端基础地址
/// - 自动注入 Bearer Token
/// - 遇到 401 自动触发单飞 refreshToken 轮换并重放原请求一次
/// - 保留服务端 X-Request-Id 与统一错误结构
class ApiClient {
  ApiClient._();

  static final ApiClient instance = ApiClient._();

  final http.Client _http = http.Client();
  StoredTokens? _cachedTokens;
  Completer<StoredTokens?>? _refreshCompleter;

  String get baseUrl => AppConfig.normalizedApiBaseUrl;

  /// 读取本地存储的令牌（带内存缓存）
  Future<StoredTokens?> readTokens() async {
    if (_cachedTokens != null) return _cachedTokens;
    final prefs = await SharedPreferences.getInstance();
    _cachedTokens = StoredTokens.tryParse(
      prefs.getString(AppConfig.tokenStorageKey),
    );
    return _cachedTokens;
  }

  /// 持久化令牌对
  Future<StoredTokens> saveTokens({
    required String accessToken,
    required String refreshToken,
    required int expiresInSeconds,
  }) async {
    final safeSeconds = expiresInSeconds > 10 ? expiresInSeconds - 10 : 0;
    final tokens = StoredTokens(
      accessToken: accessToken,
      refreshToken: refreshToken,
      expiresAtMs: DateTime.now().millisecondsSinceEpoch + safeSeconds * 1000,
    );
    _cachedTokens = tokens;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      AppConfig.tokenStorageKey,
      jsonEncode(tokens.toJson()),
    );
    return tokens;
  }

  /// 清除本地令牌
  Future<void> clearTokens() async {
    _cachedTokens = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(AppConfig.tokenStorageKey);
  }

  /// 单飞刷新访问令牌，避免并发请求重复轮换 refreshToken
  Future<StoredTokens?> _refreshTokensSingleFlight() async {
    if (_refreshCompleter != null) {
      return _refreshCompleter!.future;
    }
    final completer = Completer<StoredTokens?>();
    _refreshCompleter = completer;

    try {
      final current = await readTokens();
      if (current == null || current.refreshToken.isEmpty) {
        completer.complete(null);
        return await completer.future;
      }

      final uri = Uri.parse('$baseUrl/api/v1/auth/refresh');
      final response = await _http
          .post(
            uri,
            headers: const {'Content-Type': 'application/json'},
            body: jsonEncode({'refreshToken': current.refreshToken}),
          )
          .timeout(AppConfig.requestTimeout);

      if (response.statusCode < 200 || response.statusCode >= 300) {
        await clearTokens();
        completer.complete(null);
        return await completer.future;
      }

      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      final saved = await saveTokens(
        accessToken: decoded['accessToken'] as String,
        refreshToken: decoded['refreshToken'] as String,
        expiresInSeconds: (decoded['expiresIn'] as num).toInt(),
      );
      completer.complete(saved);
    } catch (_) {
      completer.complete(null);
    } finally {
      _refreshCompleter = null;
    }
    return completer.future;
  }

  /// 发起 JSON HTTP 请求并返回解码后的动态对象（204 时返回 null）
  Future<dynamic> request(
    String path, {
    String method = 'GET',
    Map<String, String>? query,
    Object? body,
    bool auth = true,
    bool retried = false,
  }) async {
    final uri = Uri.parse('$baseUrl$path').replace(
      queryParameters: (query != null && query.isNotEmpty) ? query : null,
    );

    final headers = <String, String>{
      'Accept': 'application/json',
    };
    if (body != null) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth) {
      final tokens = await readTokens();
      if (tokens != null && tokens.accessToken.isNotEmpty) {
        headers['Authorization'] = 'Bearer ${tokens.accessToken}';
      }
    }

    http.Response response;
    try {
      final encodedBody = body != null ? jsonEncode(body) : null;
      final upper = method.toUpperCase();
      switch (upper) {
        case 'GET':
          response = await _http
              .get(uri, headers: headers)
              .timeout(AppConfig.requestTimeout);
          break;
        case 'POST':
          response = await _http
              .post(uri, headers: headers, body: encodedBody)
              .timeout(AppConfig.requestTimeout);
          break;
        case 'PATCH':
          response = await _http
              .patch(uri, headers: headers, body: encodedBody)
              .timeout(AppConfig.requestTimeout);
          break;
        case 'PUT':
          response = await _http
              .put(uri, headers: headers, body: encodedBody)
              .timeout(AppConfig.requestTimeout);
          break;
        case 'DELETE':
          response = await _http
              .delete(uri, headers: headers, body: encodedBody)
              .timeout(AppConfig.requestTimeout);
          break;
        default:
          throw ApiError(
            statusCode: 0,
            errorCode: 'UNSUPPORTED_METHOD',
            message: '不支持的请求方式：$method',
            path: path,
          );
      }
    } on ApiError {
      rethrow;
    } catch (_) {
      throw ApiError(
        statusCode: 0,
        errorCode: 'NETWORK_ERROR',
        message: '网络请求失败，无法连接到服务器',
        path: path,
      );
    }

    final headerRequestId = response.headers['x-request-id'];

    if (response.statusCode == 401 && auth && !retried) {
      final refreshed = await _refreshTokensSingleFlight();
      if (refreshed != null) {
        return request(
          path,
          method: method,
          query: query,
          body: body,
          auth: auth,
          retried: true,
        );
      }
    }

    if (response.statusCode == 204) {
      return null;
    }

    final contentType = response.headers['content-type'] ?? '';
    final isJson = contentType.contains('application/json');
    final responseBody = utf8.decode(response.bodyBytes);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (isJson && responseBody.isNotEmpty) {
        try {
          final jsonMap = jsonDecode(responseBody);
          if (jsonMap is Map<String, dynamic>) {
            throw ApiError.fromJson(
              jsonMap,
              fallbackStatus: response.statusCode,
              fallbackRequestId: headerRequestId,
              fallbackPath: path,
            );
          }
        } catch (err) {
          if (err is ApiError) rethrow;
        }
      }
      throw ApiError(
        statusCode: response.statusCode,
        errorCode: 'HTTP_${response.statusCode}',
        message: responseBody.isNotEmpty
            ? responseBody
            : (response.reasonPhrase ?? '请求失败'),
        requestId: headerRequestId,
        path: path,
      );
    }

    if (responseBody.isEmpty) return null;
    return isJson ? jsonDecode(responseBody) : responseBody;
  }

  /// 便捷 GET 请求，返回 Map
  Future<Map<String, dynamic>> getMap(
    String path, {
    Map<String, String>? query,
    bool auth = true,
  }) async {
    final res = await request(path, method: 'GET', query: query, auth: auth);
    return (res as Map).cast<String, dynamic>();
  }

  /// 便捷 GET 请求，返回 List
  Future<List<dynamic>> getList(
    String path, {
    Map<String, String>? query,
    bool auth = true,
  }) async {
    final res = await request(path, method: 'GET', query: query, auth: auth);
    return res as List<dynamic>;
  }

  /// 发起 multipart/form-data 上传请求，复用统一鉴权头与 401 单飞刷新重放机制
  Future<dynamic> uploadMultipart(
    String path, {
    required Map<String, String> fields,
    required Future<List<http.MultipartFile>> Function() buildFiles,
    bool auth = true,
    bool retried = false,
  }) async {
    final uri = Uri.parse('$baseUrl$path');
    final request = http.MultipartRequest('POST', uri);
    request.headers['Accept'] = 'application/json';
    if (auth) {
      final tokens = await readTokens();
      if (tokens != null && tokens.accessToken.isNotEmpty) {
        request.headers['Authorization'] = 'Bearer ${tokens.accessToken}';
      }
    }
    request.fields.addAll(fields);
    request.files.addAll(await buildFiles());

    http.Response response;
    try {
      final streamed = await _http.send(request).timeout(const Duration(seconds: 60));
      response = await http.Response.fromStream(streamed);
    } on ApiError {
      rethrow;
    } catch (_) {
      throw ApiError(
        statusCode: 0,
        errorCode: 'NETWORK_ERROR',
        message: '上传失败，请检查网络连接',
        path: path,
      );
    }

    final headerRequestId = response.headers['x-request-id'];

    if (response.statusCode == 401 && auth && !retried) {
      final refreshed = await _refreshTokensSingleFlight();
      if (refreshed != null) {
        return uploadMultipart(
          path,
          fields: fields,
          buildFiles: buildFiles,
          auth: auth,
          retried: true,
        );
      }
    }

    final contentType = response.headers['content-type'] ?? '';
    final isJson = contentType.contains('application/json');
    final responseBody = utf8.decode(response.bodyBytes);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (isJson && responseBody.isNotEmpty) {
        try {
          final jsonMap = jsonDecode(responseBody);
          if (jsonMap is Map<String, dynamic>) {
            throw ApiError.fromJson(
              jsonMap,
              fallbackStatus: response.statusCode,
              fallbackRequestId: headerRequestId,
              fallbackPath: path,
            );
          }
        } catch (err) {
          if (err is ApiError) rethrow;
        }
      }
      throw ApiError(
        statusCode: response.statusCode,
        errorCode: 'HTTP_${response.statusCode}',
        message: responseBody.isNotEmpty
            ? responseBody
            : (response.reasonPhrase ?? '上传失败'),
        requestId: headerRequestId,
        path: path,
      );
    }

    if (responseBody.isEmpty) return null;
    return isJson ? jsonDecode(responseBody) : responseBody;
  }
}
