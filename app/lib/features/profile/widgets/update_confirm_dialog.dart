import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/theme_store.dart';
import '../../../core/utils/version_utils.dart';

/// 新版本确认弹窗的用户操作结果
enum UpdateDialogAction {
  cancel,
  downloadAndInstall,
  openReleasePage,
}

/// 发现新版本确认弹窗（适配日间 / 黄昏 / 夜间昼夜主题）
class UpdateConfirmDialog extends StatelessWidget {
  final String currentVersion;
  final String newVersion;
  final String changelog;
  final String? assetName;
  final int assetSize;
  final bool canInAppDownload;

  const UpdateConfirmDialog({
    super.key,
    required this.currentVersion,
    required this.newVersion,
    required this.changelog,
    this.assetName,
    this.assetSize = 0,
    required this.canInAppDownload,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final sizeText = formatBytes(assetSize);
    final displayCurrent = formatVersionDisplay(currentVersion);
    final displayNew = formatVersionDisplay(newVersion);
    final trimmedLog = changelog.trim();

    return AlertDialog(
      title: Text(
        '发现新版本',
        style: TextStyle(
          fontSize: 18,
          fontWeight: FontWeight.w800,
          color: palette.textPrimary,
        ),
      ),
      content: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 360),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Text(
                    '当前版本：',
                    style: TextStyle(fontSize: 13.5, color: palette.textSecondary),
                  ),
                  Text(
                    displayCurrent,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: palette.textPrimary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Row(
                children: [
                  Text(
                    '最新版本：',
                    style: TextStyle(fontSize: 13.5, color: palette.textSecondary),
                  ),
                  Text(
                    displayNew,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: palette.accent,
                    ),
                  ),
                ],
              ),
              if (assetName != null && assetName!.isNotEmpty) ...[
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                  decoration: BoxDecoration(
                    color: palette.chipBg,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    sizeText.isNotEmpty ? '$assetName（$sizeText）' : assetName!,
                    style: TextStyle(
                      fontSize: 12,
                      color: palette.textSecondary,
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 12),
              Text(
                '更新说明',
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: palette.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              ConstrainedBox(
                constraints: const BoxConstraints(maxHeight: 240),
                child: SingleChildScrollView(
                  child: Text(
                    trimmedLog.isEmpty ? '暂无更新说明' : trimmedLog,
                    style: TextStyle(
                      fontSize: 13,
                      height: 1.5,
                      color: palette.textSecondary,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () =>
              Navigator.of(context).pop(UpdateDialogAction.cancel),
          child: const Text('稍后再说'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(
            canInAppDownload
                ? UpdateDialogAction.downloadAndInstall
                : UpdateDialogAction.openReleasePage,
          ),
          child: Text(canInAppDownload ? '立即更新' : '前往 Release 页'),
        ),
      ],
    );
  }
}
