/// 应用全局配置常量
class AppConfig {
  const AppConfig._();

  /// 后端接口基础地址，支持通过 `--dart-define=API_BASE_URL=...` 覆盖
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://api.llylq.cn',
  );

  /// 规范化后的基础地址（去除末尾多余斜杠）
  static String get normalizedApiBaseUrl {
    final trimmed = apiBaseUrl.trim();
    if (trimmed.endsWith('/')) {
      return trimmed.substring(0, trimmed.length - 1);
    }
    return trimmed;
  }

  /// 应用展示名称
  static const String appName = '银河 · the_milky_way';

  /// 工信部 ICP 备案号（与网页端保持一致）
  static const String icpFilingNumber = '蜀ICP备20010725号-4';

  /// 本地持久化键名
  static const String tokenStorageKey = 'milky_way_auth_tokens';
  static const String currentFamilyStorageKey = 'milky_way_current_family_id';
  static const String themePreferenceStorageKey = 'milky_way_theme_preference';
  static const String lastUsernameStorageKey = 'milky_way_last_username';
  static const String rememberMeStorageKey = 'milky_way_remember_me';
  static const String savedPasswordStorageKey = 'milky_way_saved_password';

  /// 请求超时时间
  static const Duration requestTimeout = Duration(seconds: 20);

  /// GitHub Release 更新源配置
  static const String githubRepoOwner = 'Liu7i-67';
  static const String githubRepoName = 'the_milky_way';
  static const String githubLatestReleaseUrl =
      'https://api.github.com/repos/$githubRepoOwner/$githubRepoName/releases/latest';
  static const String githubReleasesPageUrl =
      'https://github.com/$githubRepoOwner/$githubRepoName/releases';

  /// 可选 GitHub 下载加速代理前缀（默认直连，支持通过 `--dart-define=GITHUB_PROXY_PREFIX=...` 注入）
  static const String githubProxyPrefix = String.fromEnvironment(
    'GITHUB_PROXY_PREFIX',
    defaultValue: '',
  );

  /// 拼接可选代理前缀后的下载地址（自动去除代理前缀末尾多余斜杠）
  static String resolveGithubDownloadUrl(String rawUrl) {
    final prefix = githubProxyPrefix.trim();
    if (prefix.isEmpty) return rawUrl;
    final normalizedPrefix =
        prefix.endsWith('/') ? prefix.substring(0, prefix.length - 1) : prefix;
    return '$normalizedPrefix/$rawUrl';
  }

  /// 检查更新接口超时时间与 APK 文件下载读取超时时间（两者分离，避免大包慢网中断）
  static const Duration updateCheckTimeout = Duration(seconds: 15);
  static const Duration apkDownloadReceiveTimeout = Duration(minutes: 5);
}
