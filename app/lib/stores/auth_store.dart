import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/config/app_config.dart';
import '../core/network/api_client.dart';
import '../core/network/api_error.dart';
import '../models/auth_models.dart';
import '../models/rbac_models.dart';
import '../services/auth_api.dart';
import '../services/families_api.dart';
import '../services/rbac_api.dart';

/// 后端健康检查状态
enum ApiHealthStatus { idle, checking, online, offline }

/// 全局认证与权限状态仓库
class AuthStore extends ChangeNotifier {
  UserInfo? _user;
  List<FamilySummary> _families = [];
  String? _currentFamilyId;
  UserAccessContext? _access;
  List<RecentModuleAccessDTO> _recentModules = [];

  bool _isAuthenticated = false;
  bool _isLoading = false;
  bool _isHydrating = true;
  bool _isAccessLoading = false;
  String? _errorMessage;

  ApiHealthStatus _apiStatus = ApiHealthStatus.idle;
  int? _apiLatencyMs;
  String? _apiTimestamp;

  UserInfo? get user => _user;
  List<FamilySummary> get families => _families;
  String? get currentFamilyId => _currentFamilyId;
  UserAccessContext? get access => _access;
  List<RecentModuleAccessDTO> get recentModules => _recentModules;

  bool get isAuthenticated => _isAuthenticated;
  bool get isLoading => _isLoading;
  bool get isHydrating => _isHydrating;
  bool get isAccessLoading => _isAccessLoading;
  String? get errorMessage => _errorMessage;

  ApiHealthStatus get apiStatus => _apiStatus;
  int? get apiLatencyMs => _apiLatencyMs;
  String? get apiTimestamp => _apiTimestamp;

  bool get isSuperAdmin =>
      (_access?.isSuperAdmin ?? false) || (_user?.isAdmin ?? false);

  FamilySummary? get activeFamily {
    if (_families.isEmpty) return null;
    if (_currentFamilyId != null) {
      for (final f in _families) {
        if (f.id == _currentFamilyId) return f;
      }
    }
    return _families.first;
  }

  /// 判断当前用户是否拥有指定模块与操作编码权限
  bool hasPermission(String moduleCode, [String action = 'view']) {
    if (isSuperAdmin) return true;
    final perm = _access?.permissions[moduleCode];
    if (perm == null) return false;
    if (action == 'view') return perm.canView;
    if (perm.actions.contains(action)) return true;
    switch (action) {
      case 'create':
        return perm.canCreate;
      case 'update':
        return perm.canUpdate;
      case 'delete':
        return perm.canDelete;
      default:
        return false;
    }
  }

  void clearError() {
    if (_errorMessage != null) {
      _errorMessage = null;
      notifyListeners();
    }
  }

  String? _resolveFamilyId(List<FamilySummary> list, String? candidate) {
    if (candidate != null && list.any((f) => f.id == candidate)) {
      return candidate;
    }
    return list.isNotEmpty ? list.first.id : null;
  }

  Future<void> _saveCurrentFamilyId(String? id) async {
    final prefs = await SharedPreferences.getInstance();
    if (id != null && id.isNotEmpty) {
      await prefs.setString(AppConfig.currentFamilyStorageKey, id);
    } else {
      await prefs.remove(AppConfig.currentFamilyStorageKey);
    }
  }

  Future<String?> _readCurrentFamilyId() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(AppConfig.currentFamilyStorageKey);
  }

  /// 切换当前活跃家庭（并静默上报 touch）
  Future<void> setCurrentFamilyId(String? id, {bool touch = false}) async {
    final nextId = _resolveFamilyId(_families, id);
    _currentFamilyId = nextId;
    await _saveCurrentFamilyId(nextId);
    notifyListeners();
    if (touch && nextId != null) {
      try {
        await FamiliesApi.touchFamily(nextId);
      } catch (_) {
        // 上报失败不阻断界面切换
      }
    }
  }

  /// 刷新所属家庭列表
  Future<List<FamilySummary>> refreshFamilies() async {
    try {
      final list = await FamiliesApi.fetchMyFamilies();
      _families = list;
      _currentFamilyId = _resolveFamilyId(
        list,
        _currentFamilyId ?? await _readCurrentFamilyId(),
      );
      await _saveCurrentFamilyId(_currentFamilyId);
      notifyListeners();
      return list;
    } catch (_) {
      return _families;
    }
  }

  /// 探测后端服务健康状态
  Future<void> checkHealth() async {
    _apiStatus = ApiHealthStatus.checking;
    notifyListeners();
    try {
      final res = await AuthApi.checkHealth();
      _apiStatus =
          res.status == 'ok' ? ApiHealthStatus.online : ApiHealthStatus.offline;
      _apiLatencyMs = res.latencyMs;
      _apiTimestamp = res.timestamp;
    } catch (_) {
      _apiStatus = ApiHealthStatus.offline;
      _apiLatencyMs = null;
      _apiTimestamp = null;
    }
    notifyListeners();
  }

  /// 拉取当前用户的菜单与权限上下文
  Future<UserAccessContext?> refreshAccess() async {
    final tokens = await ApiClient.instance.readTokens();
    if (tokens == null || tokens.accessToken.isEmpty) return null;

    _isAccessLoading = true;
    notifyListeners();
    try {
      final ctx = await RbacApi.fetchMyAccess();
      _access = ctx;
      _recentModules = ctx.recentModules;
      _isAccessLoading = false;
      notifyListeners();
      return ctx;
    } catch (_) {
      _isAccessLoading = false;
      notifyListeners();
      return null;
    }
  }

  /// 上报功能模块访问并更新底部最近访问拓展坞
  Future<void> recordModuleVisit(String moduleCode) async {
    try {
      final recent = await RbacApi.recordMenuAccess(moduleCode);
      _recentModules = recent;
      if (_access != null) {
        _access = _access!.copyWith(recentModules: recent);
      }
      notifyListeners();
    } catch (_) {
      // 上报失败不阻断模块进入
    }
  }

  /// 应用启动时尝试从本地令牌恢复会话
  Future<void> hydrateSession() async {
    _isHydrating = true;
    notifyListeners();

    final tokens = await ApiClient.instance.readTokens();
    if (tokens == null || tokens.accessToken.isEmpty) {
      _isHydrating = false;
      notifyListeners();
      return;
    }

    try {
      final me = await AuthApi.fetchCurrentUser();
      final savedFamilyId = await _readCurrentFamilyId();
      _user = me.user;
      _families = me.families;
      _currentFamilyId = _resolveFamilyId(me.families, savedFamilyId);
      await _saveCurrentFamilyId(_currentFamilyId);
      _isAuthenticated = true;
      _errorMessage = null;
      _isHydrating = false;
      notifyListeners();
      await refreshAccess();
    } catch (_) {
      await ApiClient.instance.clearTokens();
      await _saveCurrentFamilyId(null);
      _user = null;
      _families = [];
      _currentFamilyId = null;
      _access = null;
      _recentModules = [];
      _isAuthenticated = false;
      _isHydrating = false;
      notifyListeners();
    }
  }

  /// 账号密码登录（rememberMe 为 true 时同时持久化记住账号与密码）
  Future<bool> login({
    required String username,
    required String password,
    bool rememberMe = false,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final session = await AuthApi.loginByPassword(
        username: username.trim(),
        password: password,
      );
      await ApiClient.instance.saveTokens(
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        expiresInSeconds: session.expiresIn,
      );
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        AppConfig.lastUsernameStorageKey,
        username.trim(),
      );
      await prefs.setBool(AppConfig.rememberMeStorageKey, rememberMe);
      if (rememberMe) {
        await prefs.setString(AppConfig.savedPasswordStorageKey, password);
      } else {
        await prefs.remove(AppConfig.savedPasswordStorageKey);
      }

      final savedFamilyId = await _readCurrentFamilyId();
      _user = session.user;
      _families = session.families;
      _currentFamilyId = _resolveFamilyId(session.families, savedFamilyId);
      await _saveCurrentFamilyId(_currentFamilyId);
      _isAuthenticated = true;
      _isLoading = false;
      _errorMessage = null;
      notifyListeners();
      await refreshAccess();
      return true;
    } catch (err) {
      _isLoading = false;
      _errorMessage = formatApiErrorMessage(err);
      notifyListeners();
      return false;
    }
  }

  /// 退出登录并清理本地状态
  Future<void> logout() async {
    final tokens = await ApiClient.instance.readTokens();
    await ApiClient.instance.clearTokens();
    await _saveCurrentFamilyId(null);
    _user = null;
    _families = [];
    _currentFamilyId = null;
    _access = null;
    _recentModules = [];
    _isAuthenticated = false;
    _errorMessage = null;
    notifyListeners();

    if (tokens != null && tokens.refreshToken.isNotEmpty) {
      try {
        await AuthApi.logoutSession(tokens.refreshToken);
      } catch (_) {
        // 忽略远端吊销异常
      }
    }
  }
}
