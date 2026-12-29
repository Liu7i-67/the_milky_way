import 'package:flutter_test/flutter_test.dart';
import 'package:the_milky_way/core/utils/version_utils.dart';
import 'package:the_milky_way/models/github_release_model.dart';

void main() {
  group('parseSemVerParts', () {
    test('解析常规与带 v 前缀、构建号、预发布后缀的版本号', () {
      expect(parseSemVerParts('1.2.3'), [1, 2, 3]);
      expect(parseSemVerParts('v1.2.3'), [1, 2, 3]);
      expect(parseSemVerParts('V1.2.3+5'), [1, 2, 3]);
      expect(parseSemVerParts('1.2'), [1, 2]);
      expect(parseSemVerParts('1.0.0-beta.1'), [1, 0, 0]);
      expect(parseSemVerParts('app-v1.0.2'), [1, 0, 2]);
      expect(parseSemVerParts('app-1.0.2'), [1, 0, 2]);
    });

    test('非法版本号返回 null', () {
      expect(parseSemVerParts(''), isNull);
      expect(parseSemVerParts('nightly'), isNull);
      expect(parseSemVerParts('v-1.0'), isNull);
      expect(parseSemVerParts('1..2'), isNull);
      expect(parseSemVerParts('1.-2.3'), isNull);
    });
  });

  group('compareVersions', () {
    test('准确比较新旧与相等版本', () {
      expect(compareVersions(latest: '1.0.1', current: '1.0.0'), greaterThan(0));
      expect(compareVersions(latest: 'v1.2', current: '1.1.9'), greaterThan(0));
      expect(compareVersions(latest: '1.0', current: '1.0.0'), 0);
      expect(compareVersions(latest: 'v1.0.0+10', current: '1.0.0+1'), 0);
      expect(compareVersions(latest: '0.9.9', current: '1.0.0'), lessThan(0));
      expect(
        compareVersions(latest: 'app-v1.0.3', current: '1.0.2'),
        greaterThan(0),
      );
      expect(compareVersions(latest: 'app-v1.0.2-b3', current: '1.0.2'), 0);
      expect(compareVersions(latest: 'nightly', current: '1.0.0'), isNull);
    });
  });

  group('formatVersionDisplay', () {
    test('统一展示为 vX.Y.Z', () {
      expect(formatVersionDisplay('1.0.0'), 'v1.0.0');
      expect(formatVersionDisplay('v1.0.0'), 'v1.0.0');
      expect(formatVersionDisplay('V2.3.4'), 'v2.3.4');
      expect(formatVersionDisplay('app-v1.0.2'), 'v1.0.2');
      expect(formatVersionDisplay('app-1.0.2'), 'v1.0.2');
      expect(formatVersionDisplay('   '), '');
    });
  });

  group('sanitizeFileNameSegment', () {
    test('清洗路径穿越与非法字符并限制长度', () {
      expect(sanitizeFileNameSegment('../../v1.0/bad:name'), '.._.._v1.0_bad_name');
      expect(sanitizeFileNameSegment('   '), 'unknown');
      expect(sanitizeFileNameSegment('a' * 100).length, 64);
    });
  });

  group('formatBytes', () {
    test('格式化字节数', () {
      expect(formatBytes(0), '');
      expect(formatBytes(2048), '2.0 KB');
      expect(formatBytes(5 * 1024 * 1024), '5.0 MB');
    });
  });

  group('selectApkAsset', () {
    GithubReleaseAsset asset(String name) => GithubReleaseAsset(
          name: name,
          browserDownloadUrl: 'https://example.com/$name',
          size: 1024,
        );

    test('空列表或无 apk 附件返回 null', () {
      expect(selectApkAsset([], ['arm64-v8a']), isNull);
      expect(
        selectApkAsset([asset('notes.txt'), asset('checksums.sha256')], ['arm64-v8a']),
        isNull,
      );
    });

    test('单 apk 附件直接返回', () {
      final only = asset('app-release.apk');
      expect(selectApkAsset([only, asset('app.zip')], ['arm64-v8a']), only);
    });

    test('按设备 ABI 优先匹配且 x86 不误命中 x86_64', () {
      final arm64 = asset('app-arm64-v8a-release.apk');
      final armv7 = asset('app-armeabi-v7a-release.apk');
      final x86_64 = asset('app-x86_64-release.apk');
      final list = [x86_64, armv7, arm64];

      expect(selectApkAsset(list, ['arm64-v8a', 'armeabi-v7a']), arm64);
      expect(selectApkAsset(list, ['armeabi-v7a']), armv7);
      expect(selectApkAsset(list, ['x86_64']), x86_64);
      // 设备仅为 x86 且无 x86 包时，不应误判为 x86_64，最终兜底返回首个
      expect(selectApkAsset([x86_64, arm64], ['x86']), x86_64);
    });

    test('未命中 ABI 时回退 universal 或无架构关键字的通用包', () {
      final arm64 = asset('app-arm64-v8a-release.apk');
      final universal = asset('app-universal-release.apk');
      final plain = asset('the-milky-way.apk');

      expect(selectApkAsset([arm64, universal], ['mips']), universal);
      expect(selectApkAsset([arm64, plain], ['mips']), plain);
    });
  });
}
