import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Select,
  Space,
  Tabs,
  Tag,
  Tooltip,
} from 'antd';
import { Crown, KeyRound, Lock, RefreshCw, Save, Shield, User } from 'lucide-react';
import type {
  DataScope,
  EffectiveModulePermission,
  MenuModuleDTO,
  ModulePermissionItem,
  RbacUserSummary,
  RoleDTO,
  TimeMode,
} from '@/types';
import {
  fetchAllMenuModules,
  fetchRbacUsers,
  fetchRoles,
  saveRolePermissions,
  saveUserAccess,
} from '@/api/rbac';
import { formatApiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/stores/useAuthStore';

export interface PermissionManagementPanelProps {
  timeMode: TimeMode;
}

interface PermMatrixEntry {
  canView: boolean;
  actions: string[];
}

type PermMatrixMap = Record<string, PermMatrixEntry>;

const buildMatrix = (items: ModulePermissionItem[]): PermMatrixMap => {
  const map: PermMatrixMap = {};
  for (const item of items) {
    const actions = new Set<string>(Array.isArray(item.actions) ? item.actions : []);
    // 兼容历史仅存在布尔字段的记录
    if (item.canCreate) actions.add('create');
    if (item.canUpdate) actions.add('update');
    if (item.canDelete) actions.add('delete');
    map[item.moduleCode] = {
      canView: item.canView || actions.size > 0,
      actions: Array.from(actions),
    };
  }
  return map;
};

const matrixToList = (matrix: PermMatrixMap): ModulePermissionItem[] =>
  Object.entries(matrix)
    .filter(([, p]) => p.canView || p.actions.length > 0)
    .map(([moduleCode, p]) => {
      const actions = Array.from(new Set(p.actions));
      return {
        moduleCode,
        canView: p.canView || actions.length > 0,
        canCreate: actions.includes('create'),
        canUpdate: actions.includes('update'),
        canDelete: actions.includes('delete'),
        actions,
      };
    });

/**
 * 权限管理功能面板
 * - 支持按「角色」或按「人员」分别配置菜单显示权限、增删改操作权限与数据权限（全部 / 我创建的）
 * - 同时存在角色权限与人员直授权限时：显示/操作权限取并集，数据权限取最大级别
 * - 超级管理员账号自动拥有全部权限，界面只读锁定，不支持通过接口修改
 */
export const PermissionManagementPanel = ({ timeMode }: PermissionManagementPanelProps) => {
  const { message } = AntdApp.useApp();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const refreshAccess = useAuthStore((s) => s.refreshAccess);
  const canUpdate = hasPermission('permissions', 'update');

  const [activeTab, setActiveTab] = useState<'role' | 'user'>('role');
  const [modules, setModules] = useState<MenuModuleDTO[]>([]);
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [users, setUsers] = useState<RbacUserSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 当前选中的角色与编辑态权限矩阵
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [roleMatrix, setRoleMatrix] = useState<PermMatrixMap>({});

  // 当前选中的人员与编辑态直授配置
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userRoleIds, setUserRoleIds] = useState<string[]>([]);
  const [userDirectScope, setUserDirectScope] = useState<DataScope | 'inherit'>('inherit');
  const [userMatrix, setUserMatrix] = useState<PermMatrixMap>({});

  const isDay = timeMode === 'day';

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mods, roleList, userList] = await Promise.all([
        fetchAllMenuModules(),
        fetchRoles(),
        fetchRbacUsers(),
      ]);
      // 直接使用后端数据库返回的菜单模块配置
      setModules(mods);
      setRoles(roleList);
      setUsers(userList);

      setSelectedRoleId((prev) => {
        if (prev && roleList.some((r) => r.id === prev)) return prev;
        return roleList.find((r) => !r.isSystem)?.id ?? roleList[0]?.id ?? null;
      });
      setSelectedUserId((prev) => {
        if (prev && userList.some((u) => u.id === prev)) return prev;
        return userList[0]?.id ?? null;
      });
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId]
  );

  useEffect(() => {
    if (!selectedRole) {
      setRoleMatrix({});
      return;
    }
    setRoleMatrix(buildMatrix(selectedRole.permissions));
  }, [selectedRole]);

  useEffect(() => {
    if (!selectedUser) {
      setUserRoleIds([]);
      setUserDirectScope('inherit');
      setUserMatrix({});
      return;
    }
    setUserRoleIds(selectedUser.roles.filter((r) => !r.isSystem).map((r) => r.id));
    setUserDirectScope(selectedUser.directDataScope ?? 'inherit');
    setUserMatrix(buildMatrix(selectedUser.directPermissions));
  }, [selectedUser]);

  const toggleViewCell = (
    setter: React.Dispatch<React.SetStateAction<PermMatrixMap>>,
    moduleCode: string,
    checked: boolean
  ) => {
    setter((prev) => ({
      ...prev,
      [moduleCode]: checked
        ? { canView: true, actions: prev[moduleCode]?.actions ?? [] }
        : { canView: false, actions: [] },
    }));
  };

  const toggleActionCell = (
    setter: React.Dispatch<React.SetStateAction<PermMatrixMap>>,
    moduleCode: string,
    actionCode: string,
    checked: boolean
  ) => {
    setter((prev) => {
      const current = prev[moduleCode] ?? { canView: false, actions: [] };
      const nextSet = new Set(current.actions);
      if (checked) {
        nextSet.add(actionCode);
      } else {
        nextSet.delete(actionCode);
      }
      const nextActions = Array.from(nextSet);
      return {
        ...prev,
        [moduleCode]: {
          // 勾选任意操作权限时自动勾选查看权限
          canView: checked ? true : current.canView,
          actions: nextActions,
        },
      };
    });
  };

  const setModuleAllActions = (
    setter: React.Dispatch<React.SetStateAction<PermMatrixMap>>,
    mod: MenuModuleDTO,
    selectAll: boolean
  ) => {
    setter((prev) => ({
      ...prev,
      [mod.code]: selectAll
        ? { canView: true, actions: (mod.availableActions ?? []).map((a) => a.code) }
        : { canView: prev[mod.code]?.canView ?? false, actions: [] },
    }));
  };

  const handleSaveRolePerms = async () => {
    if (!selectedRole || selectedRole.isSystem) return;
    setSaving(true);
    try {
      await saveRolePermissions(selectedRole.id, matrixToList(roleMatrix));
      message.success(`已保存角色「${selectedRole.name}」的菜单权限`);
      await loadAll();
      await refreshAccess();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUserAccess = async () => {
    if (!selectedUser || selectedUser.isSuperAdmin) return;
    setSaving(true);
    try {
      await saveUserAccess(selectedUser.id, {
        roleIds: userRoleIds,
        directDataScope: userDirectScope === 'inherit' ? null : userDirectScope,
        directPermissions: matrixToList(userMatrix),
      });
      message.success(`已保存账号「${selectedUser.username}」的权限配置`);
      await loadAll();
      await refreshAccess();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const renderPermissionMatrix = (
    matrix: PermMatrixMap,
    setter: React.Dispatch<React.SetStateAction<PermMatrixMap>>,
    readOnly: boolean,
    inheritedMap?: Record<string, EffectiveModulePermission>
  ) => (
    <div
      className={`rounded-2xl border overflow-x-auto ${
        isDay ? 'bg-white/75 border-white/85' : 'bg-slate-900/45 border-white/12'
      }`}
    >
      <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
        <thead>
          <tr
            className={`border-b ${
              isDay ? 'border-slate-900/10 text-slate-600' : 'border-white/10 text-white/65'
            }`}
          >
            <th className="py-2.5 px-4 font-semibold w-48">功能模块</th>
            <th className="py-2.5 px-3 font-semibold text-center w-24">显示/查看</th>
            <th className="py-2.5 px-3 font-semibold">操作级权限</th>
            {inheritedMap && (
              <th className="py-2.5 px-3 font-semibold text-center w-40">最终生效（并集）</th>
            )}
          </tr>
        </thead>
        <tbody>
          {modules.map((mod) => {
            const row = matrix[mod.code] ?? { canView: false, actions: [] };
            const availableActions = mod.availableActions ?? [];
            const selectedSet = new Set(row.actions);
            const allSelected =
              availableActions.length > 0 && availableActions.every((a) => selectedSet.has(a.code));
            const eff = inheritedMap?.[mod.code];
            const effActionLabels = availableActions
              .filter((a) => eff?.actions?.includes(a.code))
              .map((a) => a.label);
            return (
              <tr
                key={mod.code}
                className={`border-b last:border-b-0 transition-colors ${
                  isDay
                    ? 'border-slate-900/6 hover:bg-sky-50/50'
                    : 'border-white/6 hover:bg-white/5'
                }`}
              >
                <td className="py-3 px-4 align-top">
                  <div className="font-medium">{mod.name}</div>
                  <div className={`text-[11px] ${isDay ? 'text-slate-500' : 'text-white/50'}`}>
                    {mod.code} · {mod.description}
                  </div>
                </td>
                <td className="py-3 px-3 text-center align-top">
                  <Checkbox
                    checked={readOnly ? true : row.canView}
                    disabled={readOnly}
                    onChange={(e) => toggleViewCell(setter, mod.code, e.target.checked)}
                  />
                </td>
                <td className="py-3 px-3 align-top">
                  {availableActions.length === 0 ? (
                    <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>
                      无特殊操作
                    </span>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {availableActions.map((act) => (
                          <Checkbox
                            key={act.code}
                            checked={readOnly ? true : selectedSet.has(act.code)}
                            disabled={readOnly}
                            onChange={(e) =>
                              toggleActionCell(setter, mod.code, act.code, e.target.checked)
                            }
                          >
                            <span className="text-xs">{act.label}</span>
                          </Checkbox>
                        ))}
                      </div>
                      {!readOnly && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className={`text-[11px] cursor-pointer hover:underline ${
                              isDay ? 'text-sky-600' : 'text-sky-300'
                            }`}
                            onClick={() => setModuleAllActions(setter, mod, !allSelected)}
                          >
                            {allSelected ? '清空操作' : '全选操作'}
                          </button>
                          <span className={`text-[11px] ${isDay ? 'text-slate-400' : 'text-white/40'}`}>
                            已选 {selectedSet.size} / {availableActions.length}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </td>
                {inheritedMap && (
                  <td className="py-3 px-3 text-center align-top">
                    {eff?.canView ? (
                      effActionLabels.length > 0 ? (
                        <Tooltip title={effActionLabels.join('、')}>
                          <Tag color="success" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                            可见（{effActionLabels.length}项操作）
                          </Tag>
                        </Tooltip>
                      ) : (
                        <Tag color="blue" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                          仅查看
                        </Tag>
                      )
                    ) : (
                      <Tag variant="filled" className="!m-0 !rounded-full !text-[11px]">
                        无权限
                      </Tag>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const nonSystemRoles = useMemo(() => roles.filter((r) => !r.isSystem), [roles]);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 顶部栏 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
          isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <KeyRound className="w-5 h-5 text-indigo-500" />
          <span className="font-semibold text-sm sm:text-base">权限分配与聚合管理</span>
          <Tag color="cyan" variant="filled" className="!m-0 !rounded-full !text-[11px]">
            显示权限取并集 · 数据权限取最大级别
          </Tag>
        </div>
        <Button
          icon={<RefreshCw className="w-4 h-4" />}
          loading={loading}
          onClick={() => void loadAll()}
        >
          刷新数据
        </Button>
      </div>

      {/* 标签页：按角色配置 / 按人员配置 */}
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'role' | 'user')}
        items={[
          {
            key: 'role',
            label: (
              <span className="flex items-center gap-1.5">
                <Shield className="w-4 h-4" />
                按角色配置权限
              </span>
            ),
            children: (
              <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
                {/* 左侧角色列表 */}
                <div
                  className={`rounded-2xl border p-3 flex flex-col gap-2 h-fit ${
                    isDay ? 'bg-white/65 border-white/80' : 'bg-slate-900/40 border-white/12'
                  }`}
                >
                  {roles.length === 0 ? (
                    <Empty description="暂无角色" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  ) : (
                    roles.map((r) => {
                      const active = r.id === selectedRoleId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRoleId(r.id)}
                          className={`text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? isDay
                                ? 'bg-sky-50 border-sky-400 text-sky-900'
                                : 'bg-sky-500/20 border-sky-400/60 text-white'
                              : isDay
                              ? 'bg-white/50 border-transparent hover:bg-white'
                              : 'bg-white/5 border-transparent hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm truncate">{r.name}</span>
                            {r.isSystem ? (
                              <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            ) : (
                              <Tag className="!m-0 !text-[10px] !rounded-full" variant="filled">
                                {r.dataScope === 'all' ? '全部' : '我创建的'}
                              </Tag>
                            )}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 truncate ${
                              isDay ? 'text-slate-500' : 'text-white/50'
                            }`}
                          >
                            {r.code} · {r.memberCount} 人
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* 右侧权限矩阵 */}
                <div className="flex flex-col gap-3 min-w-0">
                  {selectedRole ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold">{selectedRole.name}</span>
                          <Tag
                            color={selectedRole.dataScope === 'all' ? 'processing' : 'default'}
                            variant="filled"
                            className="!m-0 !rounded-full"
                          >
                            数据权限：{selectedRole.dataScope === 'all' ? '全部' : '我创建的'}
                          </Tag>
                          {selectedRole.isSystem && (
                            <Tag color="gold" variant="filled" className="!m-0 !rounded-full">
                              超级管理员自动拥有全部权限（不可通过接口修改）
                            </Tag>
                          )}
                        </div>
                        {canUpdate && !selectedRole.isSystem && (
                          <Button
                            type="primary"
                            icon={<Save className="w-4 h-4" />}
                            loading={saving}
                            onClick={() => void handleSaveRolePerms()}
                          >
                            保存角色权限
                          </Button>
                        )}
                      </div>
                      {renderPermissionMatrix(
                        roleMatrix,
                        setRoleMatrix,
                        selectedRole.isSystem || !canUpdate
                      )}
                    </>
                  ) : (
                    <Empty description="请选择左侧角色" />
                  )}
                </div>
              </div>
            ),
          },
          {
            key: 'user',
            label: (
              <span className="flex items-center gap-1.5">
                <User className="w-4 h-4" />
                按人员配置权限
              </span>
            ),
            children: (
              <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
                {/* 左侧人员列表 */}
                <div
                  className={`rounded-2xl border p-3 flex flex-col gap-2 h-fit ${
                    isDay ? 'bg-white/65 border-white/80' : 'bg-slate-900/40 border-white/12'
                  }`}
                >
                  {users.length === 0 ? (
                    <Empty description="暂无用户" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  ) : (
                    users.map((u) => {
                      const active = u.id === selectedUserId;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setSelectedUserId(u.id)}
                          className={`text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? isDay
                                ? 'bg-sky-50 border-sky-400 text-sky-900'
                                : 'bg-sky-500/20 border-sky-400/60 text-white'
                              : isDay
                              ? 'bg-white/50 border-transparent hover:bg-white'
                              : 'bg-white/5 border-transparent hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm truncate">
                              {u.nickname || u.username}
                            </span>
                            {u.isSuperAdmin ? (
                              <Tag color="gold" variant="filled" className="!m-0 !text-[10px] !rounded-full">
                                <Crown className="w-3 h-3 inline mr-0.5 -mt-0.5" />
                                超管
                              </Tag>
                            ) : (
                              <Tag className="!m-0 !text-[10px] !rounded-full" variant="filled">
                                普通用户
                              </Tag>
                            )}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 truncate ${
                              isDay ? 'text-slate-500' : 'text-white/50'
                            }`}
                          >
                            @{u.username} · 数据：
                            {u.effectiveDataScope === 'all' ? '全部' : '我创建的'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* 右侧人员直授配置 */}
                <div className="flex flex-col gap-3 min-w-0">
                  {selectedUser ? (
                    <>
                      <div
                        className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border ${
                          isDay ? 'bg-white/65 border-white/80' : 'bg-white/6 border-white/12'
                        }`}
                      >
                        <div className="flex flex-col gap-2 flex-1 min-w-[260px]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-base">
                              {selectedUser.nickname || selectedUser.username}
                            </span>
                            <span className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/55'}`}>
                              @{selectedUser.username}
                            </span>
                            <Tag
                              color={selectedUser.isSuperAdmin ? 'gold' : 'default'}
                              variant="filled"
                              className="!m-0 !rounded-full"
                            >
                              {selectedUser.isSuperAdmin ? '超级管理员（仅 SQL 可改）' : '普通用户'}
                            </Tag>
                            <Tag
                              color={selectedUser.effectiveDataScope === 'all' ? 'blue' : 'default'}
                              variant="filled"
                              className="!m-0 !rounded-full"
                            >
                              最终数据权限：{selectedUser.effectiveDataScope === 'all' ? '全部' : '我创建的'}
                            </Tag>
                          </div>

                          {!selectedUser.isSuperAdmin && (
                            <Space wrap className="mt-1">
                              <span className="text-xs font-medium">绑定角色：</span>
                              <Select
                                mode="multiple"
                                allowClear
                                showSearch
                                optionFilterProp="label"
                                disabled={!canUpdate}
                                placeholder="选择要绑定的业务角色"
                                value={userRoleIds}
                                onChange={setUserRoleIds}
                                style={{ minWidth: 220 }}
                                options={nonSystemRoles.map((r) => ({
                                  value: r.id,
                                  label: `${r.name}（${r.dataScope === 'all' ? '全部' : '我创建的'}）`,
                                }))}
                              />
                              <span className="text-xs font-medium ml-2">直授数据权限：</span>
                              <Select<DataScope | 'inherit'>
                                disabled={!canUpdate}
                                value={userDirectScope}
                                onChange={setUserDirectScope}
                                style={{ width: 170 }}
                                options={[
                                  { value: 'inherit', label: '不单独覆盖（取角色最大）' },
                                  { value: 'self', label: '我创建的' },
                                  { value: 'all', label: '全部' },
                                ]}
                              />
                            </Space>
                          )}
                        </div>

                        {canUpdate && !selectedUser.isSuperAdmin && (
                          <Button
                            type="primary"
                            icon={<Save className="w-4 h-4" />}
                            loading={saving}
                            onClick={() => void handleSaveUserAccess()}
                          >
                            保存人员权限
                          </Button>
                        )}
                      </div>

                      {renderPermissionMatrix(
                        userMatrix,
                        setUserMatrix,
                        selectedUser.isSuperAdmin || !canUpdate,
                        selectedUser.effectivePermissions
                      )}
                    </>
                  ) : (
                    <Empty description="请选择左侧用户" />
                  )}
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};
