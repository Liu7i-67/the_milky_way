import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

/// 本地开发计划草稿数据结构（参考日记模块，按用户与条目键隔离，单用户最多保留 3 条）
class DevPlanDraft {
  final String title;
  final String content;
  final bool isCompleted;
  final String savedAt;

  const DevPlanDraft({
    required this.title,
    required this.content,
    required this.isCompleted,
    required this.savedAt,
  });

  Map<String, dynamic> toJson() => {
        'title': title,
        'content': content,
        'isCompleted': isCompleted,
        'savedAt': savedAt,
      };
}

/// 开发计划本地草稿存储工具（对齐日记模块 5 秒自动暂存与 3 条上限淘汰策略）
class DevPlanDraftStore {
  const DevPlanDraftStore._();

  static const int maxDraftCount = 3;

  static String _prefix(String? userId) =>
      'the_milky_way:dev_plan_draft:${userId ?? 'anonymous'}:';

  static String _key(String? userId, String draftKey) =>
      '${_prefix(userId)}$draftKey';

  static Future<DevPlanDraft?> read(String? userId, String draftKey) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_key(userId, draftKey));
      if (raw == null || raw.isEmpty) return null;
      final parsed = jsonDecode(raw) as Map<String, dynamic>;
      final title = parsed['title']?.toString() ?? '';
      final content = parsed['content']?.toString() ?? '';
      if (title.trim().isEmpty && content.trim().isEmpty) return null;
      return DevPlanDraft(
        title: title,
        content: content,
        isCompleted: parsed['isCompleted'] == true,
        savedAt: parsed['savedAt']?.toString() ?? '',
      );
    } catch (_) {
      return null;
    }
  }

  static Future<bool> save(
    String? userId,
    String draftKey,
    DevPlanDraft draft,
  ) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final prefix = _prefix(userId);
      final currentKey = _key(userId, draftKey);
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

  static Future<void> remove(String? userId, String draftKey) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_key(userId, draftKey));
    } catch (_) {
      // 忽略异常
    }
  }
}
