import { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Form,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Ban, Check, Copy, Lock, Plus, RefreshCw, Ticket } from 'lucide-react';
import {
  createFamilyInvitation,
  fetchFamilyInvitations,
  revokeFamilyInvitation,
} from '@/api/families';
import { formatApiErrorMessage } from '@/api/client';
import type { FamilyRole, TimeMode } from '@/types';
import type { FamilyInvitation } from '@/types/management';
import { useAuthStore } from '@/stores/useAuthStore';

export interface FamilyInvitationsTabProps {
  /** 当前选中的家庭 ID */
  familyId: string;
  /** 当前登录用户在该家庭中的角色 */
  myRole: FamilyRole;
  /** 昼夜光影主题模式 */
  timeMode: TimeMode;
}

interface CreateInvitationFormValues {
  role: 'member' | 'admin';
  maxUses?: number | null;
  expiresInHours: number;
}

type InvitationStatus = 'revoked' | 'expired' | 'exhausted' | 'active';

/** 计算邀请码当前状态 */
function getInvitationStatus(inv: FamilyInvitation): InvitationStatus {
  if (inv.revokedAt) return 'revoked';
  const expiresMs = new Date(inv.expiresAt).getTime();
  if (!Number.isNaN(expiresMs) && expiresMs <= Date.now()) return 'expired';
  if (inv.maxUses !== null && inv.usedCount >= inv.maxUses) return 'exhausted';
  return 'active';
}

const STATUS_META: Record<InvitationStatus, { label: string; color: string }> = {
  revoked: { label: '已撤销', color: 'default' },
  expired: { label: '已过期', color: 'error' },
  exhausted: { label: '已用完', color: 'warning' },
  active: { label: '有效', color: 'success' },
};

/** 格式化 ISO 时间字符串为本地可读格式 */
function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** 家庭邀请码管理子页签：列表展示、生成邀请码、一键复制与撤销 */
export const FamilyInvitationsTab = ({
  familyId,
  myRole,
  timeMode,
}: FamilyInvitationsTabProps) => {
  const { message } = AntdApp.useApp();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isDay = timeMode === 'day';
  const isOwner = myRole === 'owner';
  const canManage = isOwner || myRole === 'admin';
  const canCreateInvitationPerm = hasPermission('families', 'create_invitation');
  const canRevokeInvitationPerm = hasPermission('families', 'revoke_invitation');

  const [invitations, setInvitations] = useState<FamilyInvitation[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<CreateInvitationFormValues>();
  /** 请求序号（用于忽略切换家庭或角色降级时的过期响应） */
  const reqIdRef = useRef(0);

  const loadInvitations = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    if (!canManage) {
      setInvitations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchFamilyInvitations(familyId);
      if (reqId !== reqIdRef.current) return;
      setInvitations(data);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      message.error(formatApiErrorMessage(err));
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  }, [canManage, familyId, message]);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  const handleCopy = async (inv: FamilyInvitation) => {
    try {
      await navigator.clipboard.writeText(inv.code);
      setCopiedId(inv.id);
      message.success(`邀请码 ${inv.code} 已复制`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === inv.id ? null : prev));
      }, 2000);
    } catch {
      message.warning('复制失败，请手动选中邀请码复制');
    }
  };

  const openCreateModal = () => {
    form.setFieldsValue({
      role: 'member',
      maxUses: null,
      expiresInHours: 72,
    });
    setModalOpen(true);
  };

  const handleCreateSubmit = async (values: CreateInvitationFormValues) => {
    setSubmitting(true);
    try {
      const created = await createFamilyInvitation(familyId, {
        role: values.role,
        maxUses: values.maxUses ?? null,
        expiresInHours: values.expiresInHours,
      });
      message.success(`已生成邀请码：${created.code}`);
      setModalOpen(false);
      await loadInvitations();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (invitationId: string) => {
    try {
      await revokeFamilyInvitation(familyId, invitationId);
      message.success('邀请码已撤销');
      await loadInvitations();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  // 普通成员无权查看与管理家庭邀请码
  if (!canManage) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2.5 py-12 px-6 rounded-2xl border text-center ${
          isDay ? 'bg-white/60 border-white/80 text-slate-600' : 'bg-white/6 border-white/12 text-white/75'
        }`}
      >
        <Lock className="w-8 h-8 text-amber-500/90" />
        <div className="font-semibold text-sm sm:text-base">仅房主或管理员可查看与管理家庭邀请码</div>
        <div className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/55'}`}>
          如需邀请新成员加入，请联系当前家庭的房主或管理员获取邀请码。
        </div>
      </div>
    );
  }

  const columns: ColumnsType<FamilyInvitation> = [
    {
      title: '邀请码',
      dataIndex: 'code',
      key: 'code',
      width: 190,
      render: (code: string, record) => (
        <div className="flex items-center gap-2">
          <code
            className={`px-2 py-0.5 rounded-md font-mono text-xs tracking-wider font-semibold ${
              isDay ? 'bg-slate-900/6 text-slate-800' : 'bg-white/12 text-white'
            }`}
          >
            {code}
          </code>
          <Tooltip title="复制邀请码">
            <Button
              type="text"
              size="small"
              icon={
                copiedId === record.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )
              }
              onClick={() => void handleCopy(record)}
            />
          </Tooltip>
        </div>
      ),
    },
    {
      title: '授予角色',
      dataIndex: 'role',
      key: 'role',
      width: 100,
      render: (role: 'member' | 'admin') => (
        <Tag
          color={role === 'admin' ? 'blue' : 'default'}
          variant="filled"
          className="!m-0 !rounded-full"
        >
          {role === 'admin' ? '管理员' : '成员'}
        </Tag>
      ),
    },
    {
      title: '使用情况',
      key: 'usage',
      width: 120,
      render: (_, record) =>
        `${record.usedCount} / ${record.maxUses === null ? '不限' : record.maxUses}`,
    },
    {
      title: '过期时间',
      dataIndex: 'expiresAt',
      key: 'expiresAt',
      width: 160,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: '状态',
      key: 'status',
      width: 100,
      render: (_, record) => {
        const status = getInvitationStatus(record);
        const meta = STATUS_META[status];
        return (
          <Tag color={meta.color} variant="filled" className="!m-0 !rounded-full">
            {meta.label}
          </Tag>
        );
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_, record) => {
        const status = getInvitationStatus(record);
        if (status === 'revoked') {
          return (
            <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>已撤销</span>
          );
        }
        if (!canRevokeInvitationPerm) {
          return <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>-</span>;
        }
        return (
          <Popconfirm
            title={`确定撤销邀请码「${record.code}」？`}
            description="撤销后他人将无法继续使用该邀请码加入家庭。"
            okText="确认撤销"
            cancelText="取消"
            onConfirm={() => void handleRevoke(record.id)}
          >
            <Button type="link" size="small" danger icon={<Ban className="w-3.5 h-3.5" />}>
              撤销
            </Button>
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* 工具栏 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
          isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'
        }`}
      >
        <div className="flex items-center gap-2">
          <Ticket className="w-4 h-4 text-orange-500" />
          <span className="font-semibold text-sm">邀请码列表</span>
          <Tag color="default" variant="filled" className="!m-0 !rounded-full">
            共 {invitations.length} 条
          </Tag>
        </div>

        <Space>
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={() => void loadInvitations()}
          >
            刷新
          </Button>
          {canCreateInvitationPerm && (
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              生成邀请码
            </Button>
          )}
        </Space>
      </div>

      {/* 邀请码表格 */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <Table<FamilyInvitation>
          rowKey="id"
          columns={columns}
          dataSource={invitations}
          loading={loading}
          scroll={{ x: 760 }}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          size="middle"
        />
      </div>

      {/* 生成邀请码弹窗 */}
      <Modal
        title="生成家庭邀请码"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={submitting}
        okText="立即生成"
        cancelText="取消"
        destroyOnHidden
      >
        <Form<CreateInvitationFormValues>
          form={form}
          layout="vertical"
          onFinish={(v) => void handleCreateSubmit(v)}
        >
          <Form.Item name="role" label="授予角色" rules={[{ required: true }]}>
            <Select<'member' | 'admin'>
              options={
                isOwner
                  ? [
                      { value: 'member', label: '成员（普通成员）' },
                      { value: 'admin', label: '管理员（可管理成员与邀请码）' },
                    ]
                  : [{ value: 'member', label: '成员（普通成员）' }]
              }
            />
          </Form.Item>

          <Form.Item
            name="maxUses"
            label="最大使用次数（可选）"
            tooltip="留空表示不限制使用次数；填写时需为 1 至 1000 的正整数"
          >
            <InputNumber
              className="!w-full"
              min={1}
              max={1000}
              precision={0}
              placeholder="留空表示不限"
            />
          </Form.Item>

          <Form.Item
            name="expiresInHours"
            label="有效小时数"
            rules={[
              { required: true, message: '请填写有效小时数' },
              { type: 'number', min: 1, max: 720, message: '有效小时数范围为 1 到 720' },
            ]}
          >
            <InputNumber className="!w-full" min={1} max={720} precision={0} addonAfter="小时" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
