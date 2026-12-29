import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../theme/app_theme.dart';
import '../theme/theme_store.dart';

/// 昼夜光影主题切换菜单按钮（自动 / 日间 / 黄昏 / 夜间）
class ThemeSwitcherButton extends StatelessWidget {
  const ThemeSwitcherButton({super.key});

  IconData _iconFor(ThemePreference pref) {
    switch (pref) {
      case ThemePreference.auto:
        return Icons.brightness_auto_rounded;
      case ThemePreference.day:
        return Icons.wb_sunny_rounded;
      case ThemePreference.dusk:
        return Icons.wb_twilight_rounded;
      case ThemePreference.night:
        return Icons.nights_stay_rounded;
    }
  }

  String _labelFor(ThemePreference pref) {
    switch (pref) {
      case ThemePreference.auto:
        return '自动';
      case ThemePreference.day:
        return '日间';
      case ThemePreference.dusk:
        return '黄昏';
      case ThemePreference.night:
        return '夜间';
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<ThemeStore>();
    final palette = store.palette;

    return PopupMenuButton<ThemePreference>(
      tooltip: '切换昼夜主题',
      initialValue: store.preference,
      onSelected: (value) => store.setPreference(value),
      itemBuilder: (ctx) => ThemePreference.values.map((pref) {
        final selected = pref == store.preference;
        return PopupMenuItem<ThemePreference>(
          value: pref,
          child: Row(
            children: [
              Icon(
                _iconFor(pref),
                size: 18,
                color: selected ? palette.accent : palette.textSecondary,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  _labelFor(pref),
                  style: TextStyle(
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w400,
                  ),
                ),
              ),
              if (selected)
                Icon(Icons.check_rounded, size: 16, color: palette.accent),
            ],
          ),
        );
      }).toList(),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(
          color: palette.glassFill,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: palette.glassBorder),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(_iconFor(store.preference), size: 16, color: palette.textPrimary),
            const SizedBox(width: 4),
            Text(
              _labelFor(store.preference),
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: palette.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
