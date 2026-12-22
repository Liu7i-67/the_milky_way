import { useEffect, useState } from 'react';
import { App as AntdApp, Form, Input, Modal } from 'antd';
import { KeyRound } from 'lucide-react';
import type { UserInfo } from '@/types';
import { resetUserPassword } from '@/api/users';
import { formatApiErrorMessage } from '@/api/client';

export interface ResetPasswordModalProps {
  /** 是否打开弹窗 */
  open: boolean;
  /** 待重置密码的目标用户 */
  targetUser: UserInfo | null;
  /** 关闭弹窗回调 */
  onClose: () => void;
  /** 重置成功后的回调 */
  onSuccess: () => void;
}

interface ResetPasswordFormValues {
  newPassword: string;
  confirmPassword: string;
}

/** 管理员重置密码弹窗组件（提交成功后吊销目标账号既有会话） */
export const ResetPasswordModal = ({
  open,
  targetUser,
  onClose,
  onSuccess,
}: ResetPasswordModalProps) => {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<ResetPasswordFormValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      form.resetFields();
    }
  }, [open, targetUser, form]);

  const handleSubmit = async (values: ResetPasswordFormValues) => {
    if (!targetUser) return;
    setSubmitting(true);
    try {
      await resetUserPassword(targetUser.id, { newPassword: values.newPassword });
      message.success('密码已重置，该账号现有会话已吊销');
      onSuccess();
      onClose();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const displayName = targetUser
    ? targetUser.nickname && targetUser.nickname !== targetUser.username
      ? `${targetUser.nickname}（${targetUser.username}）`
      : targetUser.username
    : '';

  return (
    <Modal
      title={
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-500" />
          <span>重置密码{displayName ? `：${displayName}` : ''}</span>
        </div>
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={submitting}
      okText="确认重置"
      cancelText="取消"
      destroyOnHidden
      width={440}
    >
      <p className="text-xs opacity-75 mb-4">
        重置后新密码立即生效，该账号所有已登录设备的现有会话将被自动吊销。
      </p>

      <Form<ResetPasswordFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => void handleSubmit(values)}
      >
        <Form.Item
          name="newPassword"
          label="新密码"
          rules={[
            { required: true, message: '请输入新密码' },
            { min: 8, message: '新密码至少需要 8 位字符' },
            { max: 128, message: '新密码最多 128 位字符' },
          ]}
        >
          <Input.Password
            placeholder="请输入 8-128 位新密码"
            autoComplete="new-password"
            maxLength={128}
          />
        </Form.Item>

        <Form.Item
          name="confirmPassword"
          label="确认新密码"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: '请再次输入新密码' },
            ({ getFieldValue }) => ({
              validator: async (_, value: string) => {
                if (!value || getFieldValue('newPassword') === value) {
                  return;
                }
                throw new Error('两次输入的新密码不一致');
              },
            }),
          ]}
        >
          <Input.Password
            placeholder="请再次输入新密码"
            autoComplete="new-password"
            maxLength={128}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
