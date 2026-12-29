import 'package:flutter_test/flutter_test.dart';
import 'package:the_milky_way/core/config/app_config.dart';
import 'package:the_milky_way/models/github_release_model.dart';

void main() {
  group('GithubReleaseInfo.fromJson', () {
    test('完整解析 GitHub latest release 响应', () {
      final info = GithubReleaseInfo.fromJson({
        'tag_name': 'v1.2.0',
        'name': '银河 v1.2.0',
        'body': '- 新增个人页\n- 支持检查更新',
        'html_url': 'https://github.com/Liu7i-67/the_milky_way/releases/tag/v1.2.0',
        'draft': false,
        'prerelease': false,
        'published_at': '2026-12-29T02:00:00Z',
        'assets': [
          {
            'name': 'app-arm64-v8a-release.apk',
            'browser_download_url': 'https://github.com/Liu7i-67/the_milky_way/releases/download/v1.2.0/app-arm64-v8a-release.apk',
            'size': 25165824,
            'content_type': 'application/vnd.android.package-archive',
          },
          'invalid-item',
        ],
      });

      expect(info.tagName, 'v1.2.0');
      expect(info.name, '银河 v1.2.0');
      expect(info.body, '- 新增个人页\n- 支持检查更新');
      expect(info.draft, isFalse);
      expect(info.prerelease, isFalse);
      expect(info.publishedAt, isNotNull);
      expect(info.assets.length, 1);
      expect(info.assets.first.name, 'app-arm64-v8a-release.apk');
      expect(info.assets.first.size, 25165824);
    });

    test('字段缺失时安全兜底不抛异常', () {
      final info = GithubReleaseInfo.fromJson({'tag_name': '1.0.1'});

      expect(info.tagName, '1.0.1');
      expect(info.name, '1.0.1');
      expect(info.body, '');
      expect(info.htmlUrl, AppConfig.githubReleasesPageUrl);
      expect(info.draft, isFalse);
      expect(info.prerelease, isFalse);
      expect(info.publishedAt, isNull);
      expect(info.assets, isEmpty);
    });
  });
}
