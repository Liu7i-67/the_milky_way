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
} from 'antd';
import { Crown, KeyRound, Lock, RefreshCw, Save, Shield, User } from 'lucide-react';
import type {
  DataScope,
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

type PermMatrixMap = Record<
  string,
  { canView: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean }
>;

const buildMatrix = (items: ModulePermissionItem[]): PermMatrixMap => {
  const map: PermMatrixMap = {};
  for (const item of items) {
    map[item.moduleCode] = {
      canView: item.canView,
      canCreate: item.canCreate,
      canUpdate: item.canUpdate,
      canDelete: item.canDelete,
    };
  }
  return map;
};

const matrixToList = (matrix: PermMatrixMap): ModulePermissionItem[] =>
  Object.entries(matrix)
    .filter(([, p]) => p.canView || p.canCreate || p.canUpdate || p.canDelete)
    .map(([moduleCode, p]) => ({
      moduleCode,
      canView: p.canView || p.canCreate || p.canUpdate || p.canDelete,
      canCreate: p.canCreate,
      canUpdate: p.canUpdate,
      canDelete: p.canDelete,
    }));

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

  const toggleMatrixCell = (
    setter: React.Dispatch<React.SetStateAction<PermMatrixMap>>,
    moduleCode: string,
    field: 'canView' | 'canCreate' | 'canUpdate' | 'canDelete',
    checked: boolean
  ) => {
    setter((prev) => {
      const current = prev[moduleCode] ?? {
        canView: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      };
      const next = { ...current, [field]: checked };
      // 取消查看权限时同步清空写权限；勾选任意写权限时自动勾选查看权限
      if (field === 'canView' && !checked) {
        next.canCreate = false;
        next.canUpdate = false;
        next.canDelete = false;
      } else if (field !== 'canView' && checked) {
        next.canView = true;
      }
      return { ...prev, [moduleCode]: next };
    });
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
    inheritedMap?: Record<string, { canView: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean }>
  ) => (
    <div
      className={`rounded-2xl border overflow-x-auto ${
        isDay ? 'bg-white/75 border-white/85' : 'bg-slate-900/45 border-white/12'
      }`}
    >
      <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
        <thead>
          <tr
            className={`border-b ${
              isDay ? 'border-slate-900/10 text-slate-600' : 'border-white/10 text-white/65'
            }`}
          >
            <th className="py-2.5 px-4 font-semibold">功能模块</th>
            <th className="py-2.5 px-3 font-semibold text-center w-24">显示/查看</th>
            <th className="py-2.5 px-3 font-semibold text-center w-20">新增</th>
            <th className="py-2.5 px-3 font-semibold text-center w-20">编辑</th>
            <th className="py-2.5 px-3 font-semibold text-center w-20">删除</th>
            {inheritedMap && (
              <th className="py-2.5 px-3 font-semibold text-center w-36">最终生效（并集）</th>
            )}
          </tr>
        </thead>
        <tbody>
          {modules.map((mod) => {
            const row = matrix[mod.code] ?? {
              canView: false,
              canCreate: false,
              canUpdate: false,
              canDelete: false,
            };
            const eff = inheritedMap?.[mod.code];
            return (
              <tr
                key={mod.code}
                className={`border-b last:border-b-0 transition-colors ${
                  isDay
                    ? 'border-slate-900/6 hover:bg-sky-50/50'
                    : 'border-white/6 hover:bg-white/5'
                }`}
              >
                <td className="py-2.5 px-4">
                  <div className="font-medium">{mod.name}</div>
                  <div className={`text-[11px] ${isDay ? 'text-slate-500' : 'text-white/50'}`}>
                    {mod.code} · {mod.description}
                  </div>
                </td>
                {(['canView', 'canCreate', 'canUpdate', 'canDelete'] as const).map((field) => (
                  <td key={field} className="py-2.5 px-3 text-center">
                    <Checkbox
                      checked={readOnly ? true : row[field]}
                      disabled={readOnly}
                      onChange={(e) => toggleMatrixCell(setter, mod.code, field, e.target.checked)}
                    />
                  </td>
                ))}
                {inheritedMap && (
                  <td className="py-2.5 px-3 text-center">
                    {eff?.canView ? (
                      <Tag color="success" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                        可见
                        {[
                          eff.canCreate ? '增' : '',
                          eff.canUpdate ? '改' : '',
                          eff.canDelete ? '删' : '',
                        ]
                          .filter(Boolean)
                          .join('/')
                          ? `(${[
                              eff.canCreate ? '增' : '',
                              eff.canUpdate ? '改' : '',
                              eff.canDelete ? '删' : '',
                            ]
                              .filter(Boolean)
                              .join('/')})`
                          : ''}
                      </Tag>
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
