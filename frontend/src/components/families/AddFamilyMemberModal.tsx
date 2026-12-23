import { useEffect, useState } from 'react';
import { App as AntdApp, Avatar, Button, Form, Input, Modal, Radio, Select, Tag } from 'antd';
import { AlertCircle, CheckCircle2, Plus, Search, XCircle } from 'lucide-react';
import { addFamilyMember, lookupFamilyMember } from '@/api/families';
import { formatApiErrorMessage } from '@/api/client';
import type { TimeMode } from '@/types';
import type { FamilyMemberLookupResult } from '@/types/management';

type AddMode = 'username' | 'userId';

interface AddMemberFormValues {
  mode: AddMode;
  username?: string;
  userId?: string;
  role: 'member' | 'admin';
  alias?: string;
}

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export interface AddFamilyMemberModalProps {
  /** 是否打开弹窗 */
  open: boolean;
  /** 目标家庭 ID */
  familyId: string;
  /** 当前操作人是否为房主（仅房主可分配 admin 角色） */
  isOwner: boolean;
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
  /** 关闭弹窗回调 */
  onClose: () => void;
  /** 添加成功回调 */
  onAdded: () => void;
}

/**
 * 添加家庭成员弹窗
 * - 支持按用户名或按用户 UUID 添加
 * - 提供「查询」按钮校验目标账号是否存在及是否已在当前家庭中
 */
export const AddFamilyMemberModal = ({
  open,
  familyId,
  isOwner,
  timeMode,
  onClose,
  onAdded,
}: AddFamilyMemberModalProps) => {
  const { message } = AntdApp.useApp();
  const isDay = timeMode === 'day';
  const [form] = Form.useForm<AddMemberFormValues>();
  const [addMode, setAddMode] = useState<AddMode>('username');
  const [submitting, setSubmitting] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<FamilyMemberLookupResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setAddMode('username');
    setLookupResult(null);
    form.setFieldsValue({
      mode: 'username',
      username: '',
      userId: '',
      role: 'member',
      alias: '',
    });
  }, [open, form]);

  /** 查询校验目标账号是否存在 */
  const handleLookup = async () => {
    const fieldName = addMode === 'username' ? 'username' : 'userId';
    try {
      await form.validateFields([fieldName]);
    } catch {
      return;
    }

    const raw = (form.getFieldValue(fieldName) ?? '').trim();
    if (!raw) return;

    setLookingUp(true);
    setLookupResult(null);
    try {
      const result = await lookupFamilyMember(
        familyId,
        addMode === 'username' ? { username: raw.toLowerCase() } : { userId: raw }
      );
      setLookupResult(result);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (values: AddMemberFormValues) => {
    setSubmitting(true);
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
      onAdded();
      onClose();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const renderLookupFeedback = () => {
    if (!lookupResult) return null;

    if (!lookupResult.found || !lookupResult.user) {
      return (
        <div
          className={`flex items-center gap-2 text-xs px-3 py-2.5 rounded-xl border mb-4 ${
            isDay
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-rose-500/12 border-rose-400/30 text-rose-200'
          }`}
        >
          <XCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>未找到对应的启用账号，请核对输入后重试。</span>
        </div>
      );
    }

    const { user, alreadyMember } = lookupResult;
    const initial = (user.nickname || user.username || '?').trim().charAt(0).toUpperCase();

    return (
      <div
        className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border mb-4 ${
          alreadyMember
            ? isDay
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-500/12 border-amber-400/30 text-amber-100'
            : isDay
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-100'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar
            size={32}
            src={user.avatar || undefined}
            className="shrink-0 !bg-gradient-to-br !from-orange-400 !to-amber-500"
          >
            {initial}
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-semibold text-xs truncate">
              {alreadyMember ? (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
              )}
              <span className="truncate">{user.nickname || user.username}</span>
              <span className="font-normal opacity-75 truncate">@{user.username}</span>
            </div>
            <div className="text-[11px] opacity-65 font-mono truncate">{user.id}</div>
          </div>
        </div>
        <Tag
          color={alreadyMember ? 'warning' : 'success'}
          variant="filled"
          className="!m-0 !rounded-full shrink-0"
        >
          {alreadyMember ? '已是成员' : '可添加'}
        </Tag>
      </div>
    );
  };

  return (
    <Modal
      title={
        <span className="inline-flex items-center gap-2">
          <Plus className="w-4 h-4 text-orange-500" />
          添加家庭成员
        </span>
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={submitting}
      okText="确认添加"
      cancelText="取消"
      destroyOnHidden
    >
      <Form<AddMemberFormValues>
        form={form}
        layout="vertical"
        onFinish={(v) => void handleSubmit(v)}
      >
        <Form.Item name="mode" label="添加方式">
          <Radio.Group
            optionType="button"
            buttonStyle="solid"
            onChange={(e) => {
              setAddMode(e.target.value as AddMode);
              setLookupResult(null);
            }}
            options={[
              { label: '按用户名', value: 'username' },
              { label: '按用户 UUID', value: 'userId' },
            ]}
          />
        </Form.Item>

        {addMode === 'username' ? (
          <div className="flex items-start gap-2">
            <Form.Item
              name="username"
              label="用户名"
              className="flex-1 min-w-0"
              rules={[
                { required: true, message: '请输入用户名' },
                { max: 64, message: '用户名长度不能超过 64 位' },
              ]}
            >
              <Input
                placeholder="请输入已注册用户的登录用户名"
                onChange={() => setLookupResult(null)}
                onPressEnter={(e) => {
                  e.preventDefault();
                  void handleLookup();
                }}
              />
            </Form.Item>
            <Button
              type="default"
              icon={<Search className="w-4 h-4" />}
              loading={lookingUp}
              onClick={() => void handleLookup()}
              // 与 antdTheme 中 verticalLabelPadding(5px) 及 Input 高度(42px) 保持像素级对齐
              className="mt-[27px] !h-[42px] shrink-0"
            >
              查询
            </Button>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <Form.Item
              name="userId"
              label="用户 UUID"
              className="flex-1 min-w-0"
              rules={[
                { required: true, message: '请输入用户 UUID' },
                {
                  validator: async (_, value: string) => {
                    const trimmed = (value ?? '').trim();
                    if (!trimmed) return;
                    if (!UUID_PATTERN.test(trimmed)) {
                      throw new Error('请输入合法的 UUID 格式');
                    }
                  },
                },
              ]}
            >
              <Input
                placeholder="例如：550e8400-e29b-41d4-a716-446655440000"
                onChange={() => setLookupResult(null)}
                onPressEnter={(e) => {
                  e.preventDefault();
                  void handleLookup();
                }}
              />
            </Form.Item>
            <Button
              type="default"
              icon={<Search className="w-4 h-4" />}
              loading={lookingUp}
              onClick={() => void handleLookup()}
              // 与 antdTheme 中 verticalLabelPadding(5px) 及 Input 高度(42px) 保持像素级对齐
              className="mt-[27px] !h-[42px] shrink-0"
            >
              查询
            </Button>
          </div>
        )}

        {renderLookupFeedback()}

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

        <Form.Item
          name="alias"
          label="家庭别名（可选）"
          rules={[{ max: 64, message: '别名长度不能超过 64 个字符' }]}
        >
          <Input placeholder="例如：爸爸、妈妈、大宝" maxLength={64} />
        </Form.Item>
      </Form>
    </Modal>
  );
};
