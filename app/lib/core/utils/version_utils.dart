import '../../models/github_release_model.dart';

/// 已知 Android ABI 及其常见 APK 文件名关键字映射
const Map<String, List<String>> _kAbiAliases = {
  'arm64-v8a': ['arm64-v8a', 'arm64', 'aarch64'],
  'armeabi-v7a': ['armeabi-v7a', 'armv7', 'armeabi'],
  'x86_64': ['x86_64', 'x64'],
  'x86': ['x86'],
};

/// 将版本号字符串解析为核心语义化数字段列表（如 `app-v1.2.3`、`v1.2.3+4` → `[1, 2, 3]`）
///
/// 支持可选前导 `app-`（兼容 qdep Release Tag 规范）及 `v`/`V`，
/// 自动忽略 `+build` 构建元数据与 `-prerelease` 后缀。
/// 若格式非法则返回 `null`。
List<int>? parseSemVerParts(String raw) {
  var value = raw.trim();
  if (value.isEmpty) return null;

  // 兼容 qdep 的 app-v1.2.3 / app-1.2.3 Release Tag 前缀
  value = value.replaceFirst(RegExp(r'^app-', caseSensitive: false), '');
  // 仅剥离数字前的单个 v/V 前缀
  if (RegExp(r'^[vV](?=\d)').hasMatch(value)) {
    value = value.substring(1);
  }

  // 去除 +build 元数据与 -prerelease 后缀，仅比较核心数字段
  final plusIndex = value.indexOf('+');
  if (plusIndex >= 0) {
    value = value.substring(0, plusIndex);
  }
  final dashIndex = value.indexOf('-');
  if (dashIndex >= 0) {
    value = value.substring(0, dashIndex);
  }

  if (value.isEmpty) return null;
  final segments = value.split('.');
  final result = <int>[];
  for (final seg in segments) {
    if (seg.isEmpty) return null;
    final num = int.tryParse(seg);
    if (num == null || num < 0) return null;
    result.add(num);
  }
  return result;
}

/// 比较两个语义化版本号
///
/// 返回值：
/// - `> 0`：`latest` 高于 `current`（需要更新）
/// - `0`：两者相等
/// - `< 0`：`latest` 低于 `current`
/// - `null`：任一版本号无法解析
int? compareVersions({
  required String latest,
  required String current,
}) {
  final latestParts = parseSemVerParts(latest);
  final currentParts = parseSemVerParts(current);
  if (latestParts == null || currentParts == null) return null;

  final maxLen = latestParts.length > currentParts.length
      ? latestParts.length
      : currentParts.length;
  for (var i = 0; i < maxLen; i++) {
    final l = i < latestParts.length ? latestParts[i] : 0;
    final c = i < currentParts.length ? currentParts[i] : 0;
    if (l != c) {
      return l > c ? 1 : -1;
    }
  }
  return 0;
}

/// 规范化版本号展示文案（统一为 `vX.Y.Z`）
String formatVersionDisplay(String raw) {
  var trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  trimmed = trimmed.replaceFirst(RegExp(r'^app-', caseSensitive: false), '');
  if (RegExp(r'^[vV](?=\d)').hasMatch(trimmed)) {
    return 'v${trimmed.substring(1)}';
  }
  return 'v$trimmed';
}

/// 清洗文件名片段，仅保留安全字符，避免异常标签造成路径穿越
String sanitizeFileNameSegment(String raw) {
  final cleaned = raw.trim().replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
  if (cleaned.isEmpty) return 'unknown';
  final collapsed = cleaned.replaceAll(RegExp(r'_+'), '_');
  return collapsed.length > 64 ? collapsed.substring(0, 64) : collapsed;
}

/// 格式化字节数为人类可读大小（`KB` / `MB`），非正数返回空串
String formatBytes(int bytes) {
  if (bytes <= 0) return '';
  const kb = 1024.0;
  const mb = 1024.0 * 1024.0;
  if (bytes < mb) {
    return '${(bytes / kb).toStringAsFixed(1)} KB';
  }
  return '${(bytes / mb).toStringAsFixed(1)} MB';
}

/// 判断小写文件名是否匹配指定 ABI（避免 `x86` 误命中 `x86_64`）
bool _matchesAbi(String lowerFileName, String abi) {
  final normalizedAbi = abi.trim().toLowerCase();
  final keywords = _kAbiAliases[normalizedAbi] ?? [normalizedAbi];
  for (final keyword in keywords) {
    if (keyword == 'x86') {
      // 若文件名包含 x86_64 或 x64，需排除以免误判为 32 位 x86 包
      final stripped =
          lowerFileName.replaceAll('x86_64', '').replaceAll('x86-64', '');
      if (stripped.contains('x86')) return true;
      continue;
    }
    if (lowerFileName.contains(keyword)) return true;
  }
  return false;
}

/// 判断小写文件名是否包含任意已知 ABI 关键字
bool _containsAnyKnownAbi(String lowerFileName) {
  for (final abi in _kAbiAliases.keys) {
    if (_matchesAbi(lowerFileName, abi)) return true;
  }
  return false;
}

/// 从 Release 附件中挑选最适配当前设备的 APK
///
/// 匹配优先级：
/// 1. 按 `supportedAbis` 顺序匹配对应架构包；
/// 2. 回退匹配文件名含 `universal` 或 `all` 的通用包；
/// 3. 回退匹配不含任何已知 ABI 关键字的通用 `.apk`；
/// 4. 最终回退返回首个 `.apk` 附件。
GithubReleaseAsset? selectApkAsset(
  List<GithubReleaseAsset> assets,
  List<String> supportedAbis,
) {
  final candidates = assets
      .where(
        (a) =>
            a.name.toLowerCase().endsWith('.apk') &&
            a.browserDownloadUrl.trim().isNotEmpty,
      )
      .toList();
  if (candidates.isEmpty) return null;
  if (candidates.length == 1) return candidates.first;

  // 1. 按设备首选 ABI 顺序精确匹配
  for (final abi in supportedAbis) {
    if (abi.trim().isEmpty) continue;
    for (final asset in candidates) {
      if (_matchesAbi(asset.name.toLowerCase(), abi)) {
        return asset;
      }
    }
  }

  // 2. 回退 universal / all 通用包
  for (final asset in candidates) {
    final lower = asset.name.toLowerCase();
    if (lower.contains('universal') || lower.contains('_all') || lower.contains('-all')) {
      return asset;
    }
  }

  // 3. 回退不含任何已知架构关键字的通用包
  for (final asset in candidates) {
    if (!_containsAnyKnownAbi(asset.name.toLowerCase())) {
      return asset;
    }
  }

  // 4. 最终兜底返回首个 APK 资产
  return candidates.first;
}
