import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

/// 本地日记草稿数据结构（按用户与日期隔离，单用户最多保留 3 条）
class DiaryDraft {
  final String title;
  final String content;
  final String savedAt;

  const DiaryDraft({
    required this.title,
    required this.content,
    required this.savedAt,
  });

  Map<String, dynamic> toJson() => {
        'title': title,
        'content': content,
        'savedAt': savedAt,
      };
}

/// 日记本地草稿存储工具（对齐管理端 5 秒自动暂存与 3 条上限淘汰策略）
class DiaryDraftStore {
  const DiaryDraftStore._();

  static const int maxDraftCount = 3;

  static String _prefix(String? userId) =>
      'the_milky_way:diary_draft:${userId ?? 'anonymous'}:';

  static String _key(String? userId, String date) =>
      '${_prefix(userId)}$date';

  static Future<DiaryDraft?> read(String? userId, String date) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_key(userId, date));
      if (raw == null || raw.isEmpty) return null;
      final parsed = jsonDecode(raw) as Map<String, dynamic>;
      final title = parsed['title']?.toString() ?? '';
      final content = parsed['content']?.toString() ?? '';
      if (title.trim().isEmpty && content.trim().isEmpty) return null;
      return DiaryDraft(
        title: title,
        content: content,
        savedAt: parsed['savedAt']?.toString() ?? '',
      );
    } catch (_) {
      return null;
    }
  }

  static Future<bool> save(
    String? userId,
    String date,
    DiaryDraft draft,
  ) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final prefix = _prefix(userId);
      final currentKey = _key(userId, date);
      final others = <({String key, int savedAtMs})>[];

      for (final key in prefs.getKeys()) {
        if (!key.startsWith(prefix) || key == currentKey) continue;
        int ts = 0;
        final raw = prefs.getString(key);
        if (raw != null) {
          try {
            final parsed = jsonDecode(raw) as Map<String, dynamic>;
            final dt = DateTime.tryParse(parsed['savedAt']?.toString() ?? '');
            ts = dt?.millisecondsSinceEpoch ?? 0;
          } catch (_) {
            ts = 0;
          }
        }
        others.add((key: key, savedAtMs: ts));
      }

      if (others.length >= maxDraftCount) {
        others.sort((a, b) => a.savedAtMs.compareTo(b.savedAtMs));
        final removeCount = others.length - maxDraftCount + 1;
        for (var i = 0; i < removeCount; i++) {
          await prefs.remove(others[i].key);
        }
      }

      await prefs.setString(currentKey, jsonEncode(draft.toJson()));
      return true;
    } catch (_) {
      return false;
    }
  }

  static Future<void> remove(String? userId, String date) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_key(userId, date));
    } catch (_) {
      // 忽略异常
    }
  }
}
