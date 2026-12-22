import { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as AntdApp,
  Avatar,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Crown, LogOut, Pencil, Plus, RefreshCw, Trash2, UserPlus, Users } from 'lucide-react';
import {
  addFamilyMember,
  fetchFamilyMembers,
  removeFamilyMember,
  transferFamilyOwnership,
  updateFamilyMember,
} from '@/api/families';
import { formatApiErrorMessage } from '@/api/client';
import type { FamilyRole, TimeMode } from '@/types';
import type { FamilyMember } from '@/types/management';

export interface FamilyMembersTabProps {
  /** 当前选中的家庭 ID */
  familyId: string;
  /** 当前登录用户在该家庭中的角色 */
  myRole: FamilyRole;
  /** 当前登录用户 ID（用于识别本人退出与禁用转让给自己） */
  currentUserId?: string;
  /** 昼夜光影主题模式 */
  timeMode: TimeMode;
  /** 成员或房主身份变更后的回调，用于通知父面板刷新家庭详情与列表 */
  onChanged: () => void;
}

type AddMode = 'username' | 'userId';

interface AddMemberFormValues {
  mode: AddMode;
  username?: string;
  userId?: string;
  role: 'member' | 'admin';
  alias?: string;
}

interface EditMemberFormValues {
  role: 'member' | 'admin';
  alias?: string;
}

/** 角色权重（用于判断移除权限：仅可移除低于自身权限的成员） */
const ROLE_RANK: Record<FamilyRole, number> = {
  owner: 3,
  admin: 2,
  member: 1,
};

/** 角色展示文案与 Tag 配色映射 */
const ROLE_META: Record<FamilyRole, { label: string; color: string }> = {
  owner: { label: '房主', color: 'gold' },
  admin: { label: '管理员', color: 'blue' },
  member: { label: '成员', color: 'default' },
};

/** 格式化 ISO 时间字符串为本地可读格式 */
function formatDateTime(value: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** 获取头像占位首字符 */
function getInitial(member: FamilyMember): string {
  const source = member.nickname?.trim() || member.username?.trim() || '?';
  return source.charAt(0).toUpperCase();
}

/** 家庭成员管理子页签：成员列表、添加成员、编辑别名/角色、移除/退出与转让房主 */
export const FamilyMembersTab = ({
  familyId,
  myRole,
  currentUserId,
  timeMode,
  onChanged,
}: FamilyMembersTabProps) => {
  const { message } = AntdApp.useApp();
  const isDay = timeMode === 'day';
  const canManage = myRole === 'owner' || myRole === 'admin';
  const isOwner = myRole === 'owner';

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(false);
  /** 请求序号（用于忽略切换家庭或并发刷新时的过期响应） */
  const reqIdRef = useRef(0);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>('username');
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addForm] = Form.useForm<AddMemberFormValues>();

  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editForm] = Form.useForm<EditMemberFormValues>();

  const loadMembers = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    try {
      const data = await fetchFamilyMembers(familyId);
      if (reqId !== reqIdRef.current) return;
      setMembers(data);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      message.error(formatApiErrorMessage(err));
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  }, [familyId, message]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const openAddModal = () => {
    setAddMode('username');
    addForm.setFieldsValue({
      mode: 'username',
      username: '',
      userId: '',
      role: 'member',
      alias: '',
    });
    setAddModalOpen(true);
  };

  const handleAddSubmit = async (values: AddMemberFormValues) => {
    setAddSubmitting(true);
    try {
      const alias = values.alias?.trim() || null;
      if (values.mode === 'username') {
        await addFamilyMember(familyId, {
          username: values.username?.trim().toLowerCase(),
          role: values.role,
          alias,
        });
      } else {
        await addFamilyMember(familyId, {
          userId: values.userId?.trim(),
          role: values.role,
          alias,
        });
      }
      message.success('成员已添加');
      setAddModalOpen(false);
      await loadMembers();
      onChanged();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setAddSubmitting(false);
    }
  };

  const openEditModal = (member: FamilyMember) => {
    setEditingMember(member);
    editForm.setFieldsValue({
      role: member.role === 'admin' ? 'admin' : 'member',
      alias: member.alias ?? '',
    });
  };

  const handleEditSubmit = async (values: EditMemberFormValues) => {
    if (!editingMember) return;
    setEditSubmitting(true);
    try {
      const canChangeRole = isOwner && editingMember.role !== 'owner';
      const payload = canChangeRole
        ? { alias: values.alias?.trim() || null, role: values.role }
        : { alias: values.alias?.trim() || null };
      await updateFamilyMember(familyId, editingMember.userId, payload);
      message.success('成员信息已更新');
      setEditingMember(null);
      await loadMembers();
      onChanged();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleRemove = async (member: FamilyMember, isSelf: boolean) => {
    try {
      await removeFamilyMember(familyId, member.userId);
      message.success(isSelf ? '已退出该家庭' : `已移除成员「${member.nickname || member.username}」`);
      if (isSelf) {
        onChanged();
        return;
      }
      await loadMembers();
      onChanged();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const handleTransferOwnership = async (member: FamilyMember) => {
    try {
      await transferFamilyOwnership(familyId, member.userId);
      message.success(`已将房主身份转让给「${member.nickname || member.username}」`);
      await loadMembers();
      onChanged();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const columns: ColumnsType<FamilyMember> = [
    {
      title: '成员',
      key: 'member',
      width: 190,
      render: (_, record) => (
        <div className="flex items-center gap-2.5">
          <Avatar src={record.avatar || undefined} size={32} className="shrink-0 !bg-gradient-to-br from-orange-400 to-amber-500 text-white font-semibold">
            {getInitial(record)}
          </Avatar>
          <div className="min-w-0 font-semibold truncate flex items-center gap-1.5">
            <span className="truncate">{record.nickname || record.username}</span>
            {currentUserId && record.userId === currentUserId && (
              <Tag color="cyan" variant="filled" className="!m-0 !rounded-full !text-[10px]">我</Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
      width: 130,
      render: (username: string) => (
        <code className={`px-2 py-0.5 rounded-md text-xs ${isDay ? 'bg-slate-900/6 text-slate-700' : 'bg-white/10 text-white/85'}`}>
          {username}
        </code>
      ),
    },
    {
      title: '家庭角色',
      dataIndex: 'role',
      key: 'role',
      width: 100,
      render: (role: FamilyRole) => (
        <Tag color={ROLE_META[role].color} variant="filled" className="!m-0 !rounded-full">
          {role === 'owner' && <Crown className="w-3 h-3 inline mr-1 -mt-0.5" />}
          {ROLE_META[role].label}
        </Tag>
      ),
    },
    { title: '家庭别名', dataIndex: 'alias', key: 'alias', width: 120, ellipsis: true, render: (alias: string | null) => alias || '-' },
    { title: '加入时间', dataIndex: 'joinedAt', key: 'joinedAt', width: 155, render: (value: string) => formatDateTime(value) },
    { title: '最近访问', dataIndex: 'lastAccessAt', key: 'lastAccessAt', width: 155, render: (value: string | null) => formatDateTime(value) },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      render: (_, record) => {
        const isSelf = Boolean(currentUserId && record.userId === currentUserId);
        // 房主/管理员可编辑自己或权限低于自己的成员，也可编辑自身别名
        const canEdit = isSelf || (canManage && ROLE_RANK[myRole] > ROLE_RANK[record.role]);
        // 房主/管理员可移除低于自己权限的成员；本人且非房主可主动退出
        const canRemove =
          (canManage && !isSelf && ROLE_RANK[myRole] > ROLE_RANK[record.role]) ||
          (isSelf && record.role !== 'owner');
        // 仅房主可转让给其他成员
        const canTransfer = isOwner && !isSelf;

        if (!canEdit && !canRemove && !canTransfer) {
          return <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>-</span>;
        }
        return (
          <Space size="small" wrap>
            {canEdit && (
              <Button type="link" size="small" icon={<Pencil className="w-3.5 h-3.5" />} onClick={() => openEditModal(record)}>
                编辑
              </Button>
            )}
            {canTransfer && (
              <Popconfirm
                title={`确定将房主转让给「${record.nickname || record.username}」？`}
                description="转让后您将降级为管理员，对方成为新的家庭房主。"
                okText="确认转让"
                cancelText="取消"
                onConfirm={() => void handleTransferOwnership(record)}
              >
                <Button type="link" size="small" icon={<Crown className="w-3.5 h-3.5" />}>转让房主</Button>
              </Popconfirm>
            )}
            {canRemove && (
              <Popconfirm
                title={isSelf ? '确定退出该家庭？' : `确定移除成员「${record.nickname || record.username}」？`}
                description={isSelf ? '退出后需要重新受邀或通过邀请码加入。' : '移除后该成员将无法访问本家庭数据。'}
                okText={isSelf ? '确认退出' : '确认移除'}
                cancelText="取消"
                onConfirm={() => void handleRemove(record, isSelf)}
              >
                <Button type="link" size="small" danger icon={isSelf ? <LogOut className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}>
                  {isSelf ? '退出' : '移除'}
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const editingCanChangeRole = Boolean(editingMember && isOwner && editingMember.role !== 'owner');

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* 工具栏 */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'}`}>
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-orange-500" />
          <span className="font-semibold text-sm">成员列表</span>
          <Tag color="default" variant="filled" className="!m-0 !rounded-full">共 {members.length} 人</Tag>
        </div>
        <Space>
          <Button icon={<RefreshCw className="w-4 h-4" />} loading={loading} onClick={() => void loadMembers()}>刷新</Button>
          {canManage && (
            <Button type="primary" icon={<UserPlus className="w-4 h-4" />} onClick={openAddModal}>添加成员</Button>
          )}
        </Space>
      </div>

      {/* 成员表格 */}
      <div className={`rounded-2xl border overflow-hidden ${isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'}`}>
        <Table<FamilyMember> rowKey="id" columns={columns} dataSource={members} loading={loading} scroll={{ x: 960 }} pagination={{ pageSize: 10, hideOnSinglePage: true }} size="middle" />
      </div>

      {/* 添加成员弹窗 */}
      <Modal
        title={
          <span className="inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-orange-500" />
            添加家庭成员
          </span>
        }
        open={addModalOpen}
        onCancel={() => setAddModalOpen(false)}
        onOk={() => addForm.submit()}
        confirmLoading={addSubmitting}
        okText="确认添加"
        cancelText="取消"
        destroyOnHidden
      >
        <Form<AddMemberFormValues>
          form={addForm}
          layout="vertical"
          onFinish={(v) => void handleAddSubmit(v)}
        >
          <Form.Item name="mode" label="添加方式">
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              onChange={(e) => setAddMode(e.target.value as AddMode)}
              options={[
                { label: '按用户名', value: 'username' },
                { label: '按用户 UUID', value: 'userId' },
              ]}
            />
          </Form.Item>

          {addMode === 'username' ? (
            <Form.Item
              name="username"
              label="用户名"
              rules={[
                { required: true, message: '请输入用户名' },
                { max: 64, message: '用户名长度不能超过 64 位' },
              ]}
            >
              <Input placeholder="请输入已注册用户的登录用户名" />
            </Form.Item>
          ) : (
            <Form.Item
              name="userId"
              label="用户 UUID"
              rules={[
                { required: true, message: '请输入用户 UUID' },
                {
                  pattern:
                    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
                  message: '请输入合法的 UUID 格式',
                },
              ]}
            >
              <Input placeholder="例如：550e8400-e29b-41d4-a716-446655440000" />
            </Form.Item>
          )}

          <Form.Item name="role" label="家庭角色" rules={[{ required: true }]}>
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

          <Form.Item name="alias" label="家庭别名（可选）" rules={[{ max: 64, message: '别名长度不能超过 64 个字符' }]}>
            <Input placeholder="例如：爸爸、妈妈、大宝" maxLength={64} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 编辑成员弹窗 */}
      <Modal
        title={
          editingMember
            ? `编辑成员：${editingMember.nickname || editingMember.username}`
            : '编辑成员'
        }
        open={Boolean(editingMember)}
        onCancel={() => setEditingMember(null)}
        onOk={() => editForm.submit()}
        confirmLoading={editSubmitting}
        okText="保存修改"
        cancelText="取消"
        destroyOnHidden
      >
        <Form<EditMemberFormValues>
          form={editForm}
          layout="vertical"
          onFinish={(v) => void handleEditSubmit(v)}
        >
          <Form.Item
            name="alias"
            label="家庭别名"
            rules={[{ max: 64, message: '别名长度不能超过 64 个字符' }]}
          >
            <Input placeholder="留空表示不设置别名" maxLength={64} allowClear />
          </Form.Item>

          {editingCanChangeRole ? (
            <Form.Item name="role" label="家庭角色" rules={[{ required: true }]}>
              <Select<'member' | 'admin'>
                options={[
                  { value: 'member', label: '成员' },
                  { value: 'admin', label: '管理员' },
                ]}
              />
            </Form.Item>
          ) : (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                isDay
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : 'bg-white/5 border-white/10 text-white/65'
              }`}
            >
              {editingMember?.role === 'owner'
                ? '房主身份不可直接降级，如需更换请使用「转让房主」操作。'
                : '仅房主可调整其他成员的家庭角色。'}
            </div>
          )}
        </Form>
      </Modal>
    </div>
  );
};
