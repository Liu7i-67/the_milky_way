import 'package:flutter/material.dart';
import '../../models/rbac_models.dart';

/// 通用模块权限矩阵编辑器（供角色权限与人员直授权限共用）
class PermissionMatrixEditor extends StatelessWidget {
  final List<MenuModuleDTO> modules;
  final Map<String, ModulePermissionItem> draftMap;
  final ValueChanged<Map<String, ModulePermissionItem>> onChanged;
  final bool readOnly;

  const PermissionMatrixEditor({
    super.key,
    required this.modules,
    required this.draftMap,
    required this.onChanged,
    this.readOnly = false,
  });

  ModulePermissionItem _itemFor(String moduleCode) =>
      draftMap[moduleCode] ??
      ModulePermissionItem(moduleCode: moduleCode, canView: false);

  void _updateItem(ModulePermissionItem next) {
    final copy = Map<String, ModulePermissionItem>.from(draftMap);
    copy[next.moduleCode] = next;
    onChanged(copy);
  }

  @override
  Widget build(BuildContext context) {
    if (modules.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: Text('暂无可配置的菜单模块'),
      );
    }

    return Column(
      children: modules.map((mod) {
        final item = _itemFor(mod.code);
        return Card(
          margin: const EdgeInsets.only(bottom: 10),
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
            side: BorderSide(
              color: Theme.of(context).dividerColor,
            ),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            mod.name,
                            style: const TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          if (mod.description.isNotEmpty)
                            Text(
                              mod.description,
                              style: TextStyle(
                                fontSize: 11.5,
                                color: Theme.of(context)
                                    .textTheme
                                    .bodySmall
                                    ?.color,
                              ),
                            ),
                        ],
                      ),
                    ),
                    Switch(
                      value: item.canView,
                      onChanged: readOnly
                          ? null
                          : (checked) {
                              if (!checked) {
                                _updateItem(ModulePermissionItem(
                                  moduleCode: mod.code,
                                  canView: false,
                                ));
                              } else {
                                _updateItem(item.copyWith(canView: true));
                              }
                            },
                    ),
                  ],
                ),
                if (item.canView && mod.availableActions.isNotEmpty) ...[
                  const Divider(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: mod.availableActions.map((act) {
                      final selected = item.actions.contains(act.code);
                      return FilterChip(
                        label: Text(
                          act.label,
                          style: const TextStyle(fontSize: 12),
                        ),
                        selected: selected,
                        onSelected: readOnly
                            ? null
                            : (checked) {
                                final nextActions = [...item.actions];
                                if (checked) {
                                  if (!nextActions.contains(act.code)) {
                                    nextActions.add(act.code);
                                  }
                                } else {
                                  nextActions.remove(act.code);
                                }
                                _updateItem(
                                  item.copyWith(
                                    canCreate: nextActions.contains('create'),
                                    canUpdate: nextActions.contains('update'),
                                    canDelete: nextActions.contains('delete'),
                                    actions: nextActions,
                                  ),
                                );
                              },
                      );
                    }).toList(),
                  ),
                ],
              ],
            ),
          ),
        );
      }).toList(),
    );
  }
}

/// 将权限草稿映射转换为后端提交列表（仅保留已启用查看的模块）
List<ModulePermissionItem> normalizePermissionsPayload(
  Map<String, ModulePermissionItem> draftMap,
) {
  return draftMap.values
      .where((item) => item.canView)
      .map((item) => ModulePermissionItem(
            moduleCode: item.moduleCode,
            canView: true,
            canCreate: item.canCreate || item.actions.contains('create'),
            canUpdate: item.canUpdate || item.actions.contains('update'),
            canDelete: item.canDelete || item.actions.contains('delete'),
            actions: item.actions,
          ))
      .toList();
}
