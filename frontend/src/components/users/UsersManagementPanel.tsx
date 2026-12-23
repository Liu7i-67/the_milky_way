import { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as AntdApp,
  Avatar,
  Button,
  Input,
  Popconfirm,
  Result,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import type { TimeMode, UserInfo, UserRole, UserStatus } from '@/types';
import { fetchUsers, updateUser } from '@/api/users';
import { ApiError, formatApiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/stores/useAuthStore';
import { UserFormModal } from './UserFormModal';
import { ResetPasswordModal } from './ResetPasswordModal';

export interface UsersManagementPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

interface FilterState {
  search: string;
  role?: UserRole;
  status?: UserStatus;
}

const PAGE_SIZE = 20;

/** 格式化 ISO 时间字符串为本地可读格式 */
function formatDateTime(value: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** 人员管理主面板（支持筛选、游标分页、新建/编辑、快捷启停、重置密码及 403 无权限友好提示） */
export const UsersManagementPanel = ({ timeMode }: UsersManagementPanelProps) => {
  const { message } = AntdApp.useApp();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreateUser = hasPermission('users', 'create');
  const canUpdateUser = hasPermission('users', 'update');
  const canResetPassword = hasPermission('users', 'reset_password');
  const canToggleUserStatus = hasPermission('users', 'toggle_status');
  const isDay = timeMode === 'day';

  const [items, setItems] = useState<UserInfo[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  // 递增请求序号，防止快速切换筛选时旧响应覆盖新数据
  const reqIdRef = useRef(0);

  // 输入中的筛选条件与已生效的筛选条件分离，点击「查询」或回车后生效
  const [draftFilters, setDraftFilters] = useState<FilterState>({ search: '' });
  const [appliedFilters, setAppliedFilters] = useState<FilterState>({ search: '' });

  // 弹窗状态
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserInfo | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserInfo | null>(null);

  const loadUsers = useCallback(
    async (options?: { cursor?: string | null; filters?: FilterState; append?: boolean }) => {
      const filters = options?.filters ?? appliedFilters;
      const append = Boolean(options?.append);
      const reqId = ++reqIdRef.current;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const res = await fetchUsers({
          limit: PAGE_SIZE,
          cursor: options?.cursor ?? undefined,
          search: filters.search.trim() || undefined,
          role: filters.role,
          status: filters.status,
        });
        if (reqId !== reqIdRef.current) return;
        setForbidden(false);
        setItems((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((u) => u.id));
          const merged = [...prev];
          for (const item of res.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setNextCursor(res.nextCursor ?? null);
      } catch (err) {
        if (reqId !== reqIdRef.current) return;
        if (err instanceof ApiError && err.statusCode === 403) {
          setForbidden(true);
          setItems([]);
          setNextCursor(null);
        } else {
          message.error(formatApiErrorMessage(err));
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [appliedFilters, message],
  );

  useEffect(() => {
    void loadUsers({ filters: appliedFilters, append: false });
  }, [appliedFilters, loadUsers]);

  const handleSearch = () => {
    setAppliedFilters({ ...draftFilters });
  };

  const handleResetFilters = () => {
    const empty: FilterState = { search: '', role: undefined, status: undefined };
    setDraftFilters(empty);
    setAppliedFilters(empty);
  };

  const handleRefresh = () => {
    void loadUsers({ filters: appliedFilters, append: false });
  };

  const handleLoadMore = () => {
    if (!nextCursor || loading || loadingMore) return;
    void loadUsers({ cursor: nextCursor, filters: appliedFilters, append: true });
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFormOpen(true);
  };

  const openEditModal = (user: UserInfo) => {
    setEditingUser(user);
    setFormOpen(true);
  };

  const openResetModal = (user: UserInfo) => {
    setResetTarget(user);
    setResetOpen(true);
  };

  const handleToggleStatus = async (user: UserInfo) => {
    const nextStatus: UserStatus = user.status === 'active' ? 'disabled' : 'active';
    try {
      await updateUser(user.id, { status: nextStatus });
      message.success(nextStatus === 'active' ? '账号已启用' : '账号已禁用');
      await loadUsers({ filters: appliedFilters, append: false });
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const columns: ColumnsType<UserInfo> = [
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
      width: 150,
      render: (username: string, record) => (
        <div className="flex items-center gap-1.5">
          <code
            className={`px-2 py-0.5 rounded-md text-xs font-medium ${
              isDay ? 'bg-slate-900/6 text-slate-800' : 'bg-white/10 text-white/90'
            }`}
          >
            {username}
          </code>
          {record.id === currentUserId && (
            <Tag color="cyan" variant="filled" className="!m-0 !rounded-full !text-[10px]">
              当前
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: '昵称 / 头像',
      dataIndex: 'nickname',
      key: 'nickname',
      width: 180,
      render: (nickname: string, record) => {
        const displayName = nickname || record.username;
        const initial = displayName.trim().charAt(0).toUpperCase() || '?';
        return (
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              size={30}
              src={record.avatar || undefined}
              className="shrink-0 bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-xs font-semibold"
            >
              {initial}
            </Avatar>
            <span className="font-medium truncate">{displayName}</span>
          </div>
        );
      },
    },
    {
      title: '联系方式',
      key: 'contact',
      width: 210,
      render: (_, record) => (
        <div className="flex flex-col text-xs leading-5">
          <span className={record.email ? '' : 'opacity-45'}>
            {record.email || '未填写邮箱'}
          </span>
          <span className={record.phone ? 'opacity-80' : 'opacity-45'}>
            {record.phone || '未填写手机'}
          </span>
        </div>
      ),
    },
    {
      title: '账号性质',
      dataIndex: 'role',
      key: 'role',
      width: 130,
      render: (role: UserRole) =>
        role === 'admin' ? (
          <Tooltip title="超级管理员账号仅支持通过 SQL 维护，禁止通过接口禁用">
            <Tag color="gold" variant="filled" className="!m-0 !rounded-full !text-[11px]">
              <Lock className="w-3 h-3 inline mr-1 -mt-0.5" />
              超级管理员
            </Tag>
          </Tooltip>
        ) : (
          <Tag color="default" variant="filled" className="!m-0 !rounded-full !text-[11px]">
            普通用户
          </Tag>
        ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (status: UserStatus) => (
        <Tag
          color={status === 'active' ? 'success' : 'error'}
          variant="filled"
          className="!m-0 !rounded-full"
        >
          {status === 'active' ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      title: '最近登录',
      dataIndex: 'lastLoginAt',
      key: 'lastLoginAt',
      width: 150,
      render: (val: string | null) => (
        <span className="text-xs opacity-80">{formatDateTime(val)}</span>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (val: string) => <span className="text-xs opacity-80">{formatDateTime(val)}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 230,
      fixed: 'right',
      render: (_, record) => {
        const canToggleStatus =
          canToggleUserStatus && record.role !== 'admin' && record.id !== currentUserId;
        const isActive = record.status === 'active';
        if (!canUpdateUser && !canResetPassword && !canToggleStatus) {
          return <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>-</span>;
        }
        return (
          <Space size="small" wrap={false}>
            {canUpdateUser && (
              <Button
                type="link"
                size="small"
                icon={<Pencil className="w-3.5 h-3.5" />}
                onClick={() => openEditModal(record)}
              >
                编辑
              </Button>
            )}
            {canResetPassword && (
              <Button
                type="link"
                size="small"
                icon={<KeyRound className="w-3.5 h-3.5" />}
                onClick={() => openResetModal(record)}
              >
                重置密码
              </Button>
            )}
            {canToggleStatus && (
              <Popconfirm
                title={
                  isActive
                    ? `确定禁用账号「${record.username}」？`
                    : `确定启用账号「${record.username}」？`
                }
                description={
                  isActive ? '禁用后该账号将无法继续登录系统。' : '启用后该账号可正常登录使用。'
                }
                okText={isActive ? '确认禁用' : '确认启用'}
                cancelText="取消"
                onConfirm={() => void handleToggleStatus(record)}
              >
                <Button
                  type="link"
                  size="small"
                  danger={isActive}
                  icon={
                    isActive ? (
                      <UserX className="w-3.5 h-3.5" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {isActive ? '禁用' : '启用'}
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  // 无权限 403 状态展示
  if (forbidden) {
    return (
      <div
        className={`rounded-2xl border p-8 ${
          isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <Result
          icon={
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 mb-2">
              <ShieldAlert className="w-8 h-8" />
            </div>
          }
          title="无权限访问人员管理"
          subTitle="当前人员管理接口仅限超级管理员账号调用，如需查询或维护系统账号请联系超级管理员。"
          extra={
            <Button icon={<RefreshCw className="w-4 h-4" />} onClick={handleRefresh}>
              重新检测
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 顶部工具栏 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
          isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <Users className="w-5 h-5 text-emerald-500" />
          <span className="font-semibold text-sm sm:text-base">人员管理</span>
          <Tag color="cyan" variant="filled" className="!m-0 !rounded-full">
            已加载 {items.length} 人
          </Tag>
        </div>

        <Space>
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={handleRefresh}
          >
            刷新
          </Button>
          {canCreateUser && (
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              新建人员
            </Button>
          )}
        </Space>
      </div>

      {/* 筛选栏 */}
      <div
        className={`flex flex-wrap items-center gap-2.5 px-4 py-3 rounded-2xl border ${
          isDay ? 'bg-white/55 border-white/75' : 'bg-white/6 border-white/10'
        }`}
      >
        <Input
          allowClear
          className="w-full sm:w-64"
          placeholder="搜索用户名或昵称"
          aria-label="搜索用户名或昵称"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draftFilters.search}
          onChange={(e) => setDraftFilters((prev) => ({ ...prev, search: e.target.value }))}
          onPressEnter={handleSearch}
        />
        <Select<UserRole>
          allowClear
          className="w-36"
          placeholder="全部角色"
          value={draftFilters.role}
          onChange={(val) => setDraftFilters((prev) => ({ ...prev, role: val }))}
          options={[
            { value: 'admin', label: '超级管理员' },
            { value: 'user', label: '普通用户' },
          ]}
        />
        <Select<UserStatus>
          allowClear
          className="w-32"
          placeholder="全部状态"
          value={draftFilters.status}
          onChange={(val) => setDraftFilters((prev) => ({ ...prev, status: val }))}
          options={[
            { value: 'active', label: '启用' },
            { value: 'disabled', label: '禁用' },
          ]}
        />
        <Space size="small">
          <Button type="primary" icon={<Search className="w-3.5 h-3.5" />} onClick={handleSearch}>
            查询
          </Button>
          <Button icon={<RotateCcw className="w-3.5 h-3.5" />} onClick={handleResetFilters}>
            重置
          </Button>
        </Space>
      </div>

      {/* 人员数据表格 */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <Table<UserInfo>
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: 1120 }}
          pagination={false}
          size="middle"
        />

        {/* 游标分页：加载更多 */}
        {nextCursor && (
          <div className="flex justify-center py-3 border-t border-black/5 dark:border-white/10">
            <Button loading={loadingMore} onClick={handleLoadMore}>
              加载更多
            </Button>
          </div>
        )}
      </div>

      {/* 新建 / 编辑人员弹窗 */}
      <UserFormModal
        open={formOpen}
        timeMode={timeMode}
        editingUser={editingUser}
        currentUserId={currentUserId}
        onClose={() => setFormOpen(false)}
        onSaved={handleRefresh}
      />

      {/* 重置密码弹窗 */}
      <ResetPasswordModal
        open={resetOpen}
        targetUser={resetTarget}
        onClose={() => setResetOpen(false)}
        onSuccess={handleRefresh}
      />
    </div>
  );
};
