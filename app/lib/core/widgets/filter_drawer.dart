import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../theme/theme_store.dart';

/// AppBar 右侧筛选按钮（存在生效筛选条件时展示高亮角标圆点）
class FilterDrawerButton extends StatelessWidget {
  final bool hasActiveFilters;
  final VoidCallback onPressed;

  const FilterDrawerButton({
    super.key,
    required this.hasActiveFilters,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    return IconButton(
      tooltip: '筛选条件',
      onPressed: onPressed,
      icon: Stack(
        clipBehavior: Clip.none,
        children: [
          const Icon(Icons.filter_list_rounded),
          if (hasActiveFilters)
            Positioned(
              right: -2,
              top: -2,
              child: Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: palette.danger,
                  shape: BoxShape.circle,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// 统一筛选侧边抽屉（默认收进 endDrawer，避免挤占列表可视区域）
class AppFilterDrawer extends StatelessWidget {
  final String title;
  final List<Widget> children;
  final VoidCallback onReset;
  final VoidCallback onApply;

  const AppFilterDrawer({
    super.key,
    this.title = '筛选条件',
    required this.children,
    required this.onReset,
    required this.onApply,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.watch<ThemeStore>().palette;
    return Drawer(
      backgroundColor:
          palette.isDay ? const Color(0xFFF6FBFE) : const Color(0xFF0F1D35),
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 14, 8, 10),
              child: Row(
                children: [
                  Icon(Icons.tune_rounded, color: palette.accent, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      title,
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: palette.textPrimary,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: '关闭',
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: children,
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () {
                        onReset();
                        Navigator.of(context).pop();
                      },
                      child: const Text('重置'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      onPressed: () {
                        onApply();
                        Navigator.of(context).pop();
                      },
                      child: const Text('应用筛选'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
