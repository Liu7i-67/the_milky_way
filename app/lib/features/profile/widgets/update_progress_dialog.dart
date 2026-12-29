import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/theme_store.dart';
import '../../../core/utils/version_utils.dart';

/// 下载进度弹窗（使用 `PopScope(canPop: false)` 禁用返回键关闭，点击取消触发 [onCancel]）
class UpdateProgressDialog extends StatelessWidget {
  final int progress;
  final int receivedBytes;
  final int totalBytes;
  final VoidCallback onCancel;

  const UpdateProgressDialog({
    super.key,
    required this.progress,
    required this.receivedBytes,
    required this.totalBytes,
    required this.onCancel,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    final isUnknown = progress < 0;
    final clamped = progress.clamp(0, 100);
    final receivedText = formatBytes(receivedBytes);
    final totalText = formatBytes(totalBytes);

    String statusText;
    if (isUnknown) {
      statusText = receivedText.isNotEmpty ? '下载中...（已下载 $receivedText）' : '下载中...';
    } else if (receivedText.isNotEmpty && totalText.isNotEmpty) {
      statusText = '$clamped%（$receivedText / $totalText）';
    } else {
      statusText = '$clamped%';
    }

    return PopScope(
      canPop: false,
      child: AlertDialog(
        title: Text(
          '正在下载更新',
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w700,
            color: palette.textPrimary,
          ),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: LinearProgressIndicator(
                value: isUnknown ? null : clamped / 100,
                backgroundColor: palette.chipBg,
                valueColor: AlwaysStoppedAnimation<Color>(palette.accent),
                minHeight: 8,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              statusText,
              style: TextStyle(fontSize: 13.5, color: palette.textSecondary),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: onCancel,
            child: const Text('取消'),
          ),
        ],
      ),
    );
  }
}
