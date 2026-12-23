import { useEffect, useState } from 'react';
import { App as AntdApp, Form, Input, Modal, Select, Switch } from 'antd';
import { Lock } from 'lucide-react';
import type { RoleDTO, TimeMode, UserInfo, UserStatus } from '@/types';
import type { AdminCreateUserPayload, AdminUpdateUserPayload } from '@/types/management';
import { createUser, updateUser } from '@/api/users';
import { fetchRbacUsers, fetchRoles } from '@/api/rbac';
import { formatApiErrorMessage } from '@/api/client';

export interface UserFormModalProps {
  /** 是否打开弹窗 */
  open: boolean;
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
  /** 正在编辑的用户对象；为 null 时表示新建模式 */
  editingUser: UserInfo | null;
  /** 当前登录用户 ID，用于防止管理员禁用自身 */
  currentUserId?: string;
  /** 关闭弹窗回调 */
  onClose: () => void;
  /** 新建或编辑保存成功后的回调 */
  onSaved: () => void;
}

interface UserFormValues {
  username: string;
  password?: string;
  nickname?: string;
  email?: string;
  phone?: string;
  enabled: boolean;
  roleIds?: string[];
}

/** 人员新建 / 编辑弹窗组件（新建固定为普通用户角色，编辑禁用用户名与密码修改） */
export const UserFormModal = ({
  open,
  timeMode,
  editingUser,
  currentUserId,
  onClose,
  onSaved,
}: UserFormModalProps) => {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<UserFormValues>();
  const [submitting, setSubmitting] = useState(false);
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);

  const isEdit = Boolean(editingUser);
  const isDay = timeMode === 'day';
  const isEditingSuperAdmin = editingUser?.role === 'admin';
  const isEditingSelf = Boolean(editingUser && currentUserId && editingUser.id === currentUserId);
  const disableStatusSwitch = isEditingSuperAdmin || isEditingSelf;

  const statusDisabledReason = isEditingSuperAdmin
    ? '超级管理员账号仅支持通过 SQL 维护，禁止修改状态'
    : isEditingSelf
      ? '为防止误操作自锁，当前登录账号禁止禁用自身'
      : undefined;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    if (editingUser) {
      form.setFieldsValue({
        username: editingUser.username,
        password: '',
        nickname: editingUser.nickname ?? '',
        email: editingUser.email ?? '',
        phone: editingUser.phone ?? '',
        enabled: editingUser.status === 'active',
        roleIds: [],
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        username: '',
        password: '',
        nickname: '',
        email: '',
        phone: '',
        enabled: true,
        roleIds: [],
      });
    }

    const loadRoleOptions = async () => {
      setRolesLoading(true);
      try {
        const [roleList, rbacUsers] = await Promise.all([
          fetchRoles(),
          editingUser && !isEditingSuperAdmin ? fetchRbacUsers() : Promise.resolve(null),
        ]);
        if (cancelled) return;
        const businessRoles = roleList.filter((r) => !r.isSystem);
        setRoles(businessRoles);

        if (editingUser && rbacUsers) {
          const matched = rbacUsers.find((u) => u.id === editingUser.id);
          form.setFieldValue(
            'roleIds',
            matched ? matched.roles.filter((r) => !r.isSystem).map((r) => r.id) : []
          );
        } else if (!editingUser) {
          const defaultRole = businessRoles.find((r) => r.isDefault && r.isEnabled);
          form.setFieldValue('roleIds', defaultRole ? [defaultRole.id] : []);
        }
      } catch (err) {
        if (!cancelled) {
          message.error(formatApiErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setRolesLoading(false);
        }
      }
    };

    void loadRoleOptions();
    return () => {
      cancelled = true;
    };
  }, [open, editingUser, isEditingSuperAdmin, form, message]);

  const handleSubmit = async (values: UserFormValues) => {
    setSubmitting(true);
    try {
      const normalizedStatus: UserStatus = values.enabled ? 'active' : 'disabled';
      const trimmedNickname = values.nickname?.trim();
      const trimmedEmail = values.email?.trim().toLowerCase();
      const trimmedPhone = values.phone?.trim();

      if (editingUser) {
        const payload: AdminUpdateUserPayload = {
          nickname: trimmedNickname || undefined,
          email: trimmedEmail || null,
          phone: trimmedPhone || null,
          ...(disableStatusSwitch ? {} : { status: normalizedStatus }),
          ...(isEditingSuperAdmin ? {} : { roleIds: values.roleIds ?? [] }),
        };
        await updateUser(editingUser.id, payload);
        message.success('人员信息已更新');
      } else {
        const payload: AdminCreateUserPayload = {
          username: values.username.trim().toLowerCase(),
          password: values.password ?? '',
          nickname: trimmedNickname || undefined,
          email: trimmedEmail || null,
          phone: trimmedPhone || null,
          role: 'user',
          status: normalizedStatus,
          roleIds: values.roleIds ?? [],
        };
        await createUser(payload);
        message.success('人员账号已创建');
      }

      onSaved();
      onClose();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={editingUser ? `编辑人员：${editingUser.username}` : '新建人员账号'}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={submitting}
      okText={isEdit ? '保存修改' : '立即创建'}
      cancelText="取消"
      destroyOnHidden
      width={500}
    >
      {/* 角色说明提示 */}
      <div
        className={`flex items-start gap-2 text-xs px-3 py-2 rounded-xl border mb-4 ${
          isDay
            ? 'bg-amber-50/85 border-amber-200/80 text-amber-900'
            : 'bg-amber-500/12 border-amber-400/25 text-amber-100'
        }`}
      >
        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
        <span>
          {isEdit
            ? '编辑模式下不支持修改用户名与密码；如需修改密码请使用「重置密码」功能。'
            : '新建账号角色固定为「普通用户」，超级管理员账号仅支持通过 SQL 直接创建。'}
        </span>
      </div>

      <Form<UserFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => void handleSubmit(values)}
      >
        <Form.Item
          name="username"
          label="用户名"
          extra={isEdit ? undefined : '提交时将自动转为小写并去除首尾空格'}
          rules={
            isEdit
              ? undefined
              : [
                  { required: true, message: '请输入用户名' },
                  {
                    validator: async (_, value: string) => {
                      const normalized = (value ?? '').trim().toLowerCase();
                      if (normalized.length < 3 || normalized.length > 64) {
                        throw new Error('用户名长度需在 3 到 64 个字符之间');
                      }
                      if (!/^[a-z0-9._-]+$/.test(normalized)) {
                        throw new Error('仅支持小写字母、数字、点(.)、下划线(_)和连字符(-)');
                      }
                    },
                  },
                ]
          }
        >
          <Input
            placeholder="例如：zhangsan_01"
            disabled={isEdit}
            autoComplete="off"
            maxLength={64}
          />
        </Form.Item>

        {!isEdit && (
          <Form.Item
            name="password"
            label="初始密码"
            rules={[
              { required: true, message: '请输入初始密码' },
              { min: 8, message: '初始密码至少需要 8 位字符' },
              { max: 128, message: '初始密码最多 128 位字符' },
            ]}
          >
            <Input.Password
              placeholder="请输入 8-128 位初始密码"
              autoComplete="new-password"
              maxLength={128}
            />
          </Form.Item>
        )}

        <Form.Item
          name="nickname"
          label="昵称"
          rules={[{ max: 64, message: '昵称最多 64 个字符' }]}
        >
          <Input placeholder="可选：展示名称" maxLength={64} />
        </Form.Item>

        <Form.Item
          name="email"
          label="邮箱"
          rules={[
            { type: 'email', message: '请输入有效的邮箱地址' },
            { max: 255, message: '邮箱最多 255 个字符' },
          ]}
        >
          <Input placeholder="可选：name@example.com" autoComplete="off" maxLength={255} />
        </Form.Item>

        <Form.Item
          name="phone"
          label="手机号"
          rules={[
            {
              pattern: /^[+\d\s-]{6,32}$/,
              message: '请输入 6-32 位有效手机号（支持数字、+、空格、连字符）',
            },
          ]}
        >
          <Input placeholder="可选：例如 +86 13800138000" autoComplete="off" maxLength={32} />
        </Form.Item>

        <Form.Item
          name="roleIds"
          label="业务角色"
          extra={
            isEditingSuperAdmin
              ? '超级管理员自动拥有全部权限，不支持通过接口修改业务角色'
              : '可多选；新建时若系统已设置默认角色将自动预选'
          }
        >
          <Select<string[]>
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            loading={rolesLoading}
            disabled={isEditingSuperAdmin}
            placeholder={rolesLoading ? '正在加载角色列表...' : '请选择要绑定的业务角色'}
            options={roles.map((r) => ({
              value: r.id,
              disabled: !r.isEnabled,
              label: `${r.name}${r.isDefault ? '（默认）' : ''}${r.isEnabled ? '' : '（已停用）'}`,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="enabled"
          label="账号状态"
          valuePropName="checked"
          extra={statusDisabledReason}
        >
          <Switch
            checkedChildren="启用"
            unCheckedChildren="禁用"
            disabled={disableStatusSwitch}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
