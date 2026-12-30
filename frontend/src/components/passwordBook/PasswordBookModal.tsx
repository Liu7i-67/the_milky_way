import { useEffect } from 'react';
import { Button, Form, Input, Modal, Tooltip } from 'antd';
import { RefreshCw } from 'lucide-react';
import type { PasswordBookEntryDTO } from '@/api/passwordBook';

export interface PasswordBookFormValues {
  name: string;
  account: string;
  password: string;
  loginUrl?: string;
  remark?: string;
}

export interface PasswordBookModalProps {
  /** 是否打开弹窗 */
  open: boolean;
  /** 正在编辑的记录（为 null 时表示新增模式） */
  editingEntry: PasswordBookEntryDTO | null;
  /** 提交中状态 */
  submitting: boolean;
  /** 关闭弹窗回调 */
  onCancel: () => void;
  /** 表单提交回调 */
  onSubmit: (values: PasswordBookFormValues) => Promise<void> | void;
}

/** 生成 16 位高强度随机密码 */
function generateStrongPassword(length = 16): string {
  const charset =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+';
  const cryptoObj = window.crypto;
  const values = new Uint32Array(length);
  cryptoObj.getRandomValues(values);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += charset[values[i] % charset.length];
  }
  return result;
}

/**
 * 密码本新增 / 编辑弹窗
 */
export const PasswordBookModal = ({
  open,
  editingEntry,
  submitting,
  onCancel,
  onSubmit,
}: PasswordBookModalProps) => {
  const [form] = Form.useForm<PasswordBookFormValues>();

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      form.setFieldsValue({
        name: editingEntry.name,
        account: editingEntry.account,
        password: editingEntry.password,
        loginUrl: editingEntry.loginUrl,
        remark: editingEntry.remark,
      });
    } else {
      form.resetFields();
    }
  }, [open, editingEntry, form]);

  const handleGeneratePassword = () => {
    form.setFieldValue('password', generateStrongPassword(16));
  };

  const handleOk = async () => {
    const values = await form.validateFields();
    await onSubmit(values);
  };

  return (
    <Modal
      open={open}
      title={editingEntry ? '编辑密码记录' : '新增密码记录'}
      okText={editingEntry ? '保存修改' : '确认新增'}
      cancelText="取消"
      confirmLoading={submitting}
      destroyOnHidden
      onCancel={onCancel}
      onOk={handleOk}
      width={500}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        className="mt-3"
        autoComplete="off"
      >
        <Form.Item
          name="name"
          label="名称"
          rules={[
            { required: true, whitespace: true, message: '请输入名称' },
            { max: 200, message: '名称最多 200 个字符' },
          ]}
        >
          <Input placeholder="例如：GitHub、公司邮箱、路由器后台" maxLength={200} />
        </Form.Item>

        <Form.Item
          name="account"
          label="账号"
          rules={[
            { required: true, whitespace: true, message: '请输入账号' },
            { max: 500, message: '账号最多 500 个字符' },
          ]}
        >
          <Input placeholder="用户名、邮箱或手机号" maxLength={500} />
        </Form.Item>

        <Form.Item
          name="password"
          label={
            <div className="flex items-center gap-2">
              <span>密码</span>
              <Tooltip title="生成 16 位随机强密码">
                <Button
                  type="link"
                  size="small"
                  className="!h-auto !p-0 !text-xs inline-flex items-center gap-1"
                  onClick={handleGeneratePassword}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>随机生成</span>
                </Button>
              </Tooltip>
            </div>
          }
          rules={[
            { required: true, message: '请输入密码' },
            { max: 1000, message: '密码最多 1000 个字符' },
          ]}
        >
          <Input.Password
            placeholder="请输入密码"
            maxLength={1000}
            autoComplete="new-password"
          />
        </Form.Item>

        <Form.Item
          name="loginUrl"
          label="登录地址（可选）"
          rules={[{ max: 1000, message: '登录地址最多 1000 个字符' }]}
        >
          <Input placeholder="例如：https://github.com/login" maxLength={1000} />
        </Form.Item>

        <Form.Item
          name="remark"
          label="备注（可选）"
          rules={[{ max: 2000, message: '备注最多 2000 个字符' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="记录用途、密保问题或绑定手机等信息"
            maxLength={2000}
            showCount
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
