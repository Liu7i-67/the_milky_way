import { useEffect, useState } from 'react';
import { App as AntdApp, Form, Input, Modal } from 'antd';
import { createFamily, joinFamilyByCode, updateFamily } from '@/api/families';
import { formatApiErrorMessage } from '@/api/client';
import type { FamilyDetail } from '@/types/management';

/** 创建 / 编辑家庭表单字段 */
interface FamilyFormValues {
  name: string;
  avatar?: string;
  description?: string;
}

/** 邀请码加入家庭表单字段 */
interface JoinFamilyFormValues {
  code: string;
  alias?: string;
}

export interface FamilyFormModalProps {
  /** 是否显示弹窗 */
  open: boolean;
  /** 当前正在编辑的家庭详情；为 null 时表示创建新家庭 */
  editingFamily: FamilyDetail | null;
  /** 关闭弹窗回调 */
  onClose: () => void;
  /** 保存成功回调，返回最新的家庭详情 */
  onSaved: (family: FamilyDetail) => void;
}

/** 创建 / 编辑家庭弹窗 */
export const FamilyFormModal = ({
  open,
  editingFamily,
  onClose,
  onSaved,
}: FamilyFormModalProps) => {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<FamilyFormValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingFamily) {
      form.setFieldsValue({
        name: editingFamily.name,
        avatar: editingFamily.avatar ?? '',
        description: editingFamily.description ?? '',
      });
    } else {
      form.resetFields();
    }
  }, [open, editingFamily, form]);

  const handleFinish = async (values: FamilyFormValues) => {
    setSubmitting(true);
    const payload = {
      name: values.name.trim(),
      avatar: values.avatar?.trim() || null,
      description: values.description?.trim() || null,
    };

    try {
      const saved = editingFamily
        ? await updateFamily(editingFamily.id, payload)
        : await createFamily(payload);
      message.success(editingFamily ? '家庭信息已更新' : '家庭已创建');
      onSaved(saved);
      onClose();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={editingFamily ? `编辑家庭：${editingFamily.name}` : '创建新家庭'}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={submitting}
      okText={editingFamily ? '保存修改' : '立即创建'}
      cancelText="取消"
      destroyOnHidden
    >
      <Form<FamilyFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => void handleFinish(values)}
      >
        <Form.Item
          name="name"
          label="家庭名称"
          rules={[
            { required: true, whitespace: true, message: '请输入家庭名称' },
            { max: 100, message: '家庭名称不能超过 100 个字符' },
          ]}
        >
          <Input placeholder="例如：幸福小家" maxLength={100} showCount />
        </Form.Item>

        <Form.Item
          name="avatar"
          label="头像 URL"
          rules={[{ max: 512, message: '头像 URL 不能超过 512 个字符' }]}
        >
          <Input placeholder="可选：输入家庭头像图片地址" maxLength={512} allowClear />
        </Form.Item>

        <Form.Item
          name="description"
          label="简介描述"
          rules={[{ max: 255, message: '简介描述不能超过 255 个字符' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="可选：简要描述该家庭"
            maxLength={255}
            showCount
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export interface JoinFamilyModalProps {
  /** 是否显示弹窗 */
  open: boolean;
  /** 关闭弹窗回调 */
  onClose: () => void;
  /** 加入成功回调，返回新加入的家庭详情 */
  onJoined: (family: FamilyDetail) => void;
}

/** 通过邀请码加入家庭弹窗 */
export const JoinFamilyModal = ({
  open,
  onClose,
  onJoined,
}: JoinFamilyModalProps) => {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<JoinFamilyFormValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      form.resetFields();
    }
  }, [open, form]);

  const handleFinish = async (values: JoinFamilyFormValues) => {
    setSubmitting(true);
    const normalizedCode = values.code.trim().toUpperCase();
    const alias = values.alias?.trim() || null;

    try {
      const joined = await joinFamilyByCode({ code: normalizedCode, alias });
      message.success(`已加入家庭「${joined.name}」`);
      onJoined(joined);
      onClose();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="邀请码加入家庭"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={submitting}
      okText="立即加入"
      cancelText="取消"
      destroyOnHidden
    >
      <Form<JoinFamilyFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => void handleFinish(values)}
      >
        <Form.Item
          name="code"
          label="邀请码"
          extra="提交时将自动去除首尾空格并转换为大写"
          rules={[
            { required: true, whitespace: true, message: '请输入邀请码' },
            {
              validator: (_, value?: string) => {
                const len = (value ?? '').trim().length;
                if (len === 0) return Promise.resolve();
                if (len < 4 || len > 32) {
                  return Promise.reject(new Error('邀请码长度须在 4 至 32 位之间'));
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <Input placeholder="请输入家庭邀请码" maxLength={32} allowClear />
        </Form.Item>

        <Form.Item
          name="alias"
          label="我在该家庭的别名"
          rules={[{ max: 64, message: '别名不能超过 64 个字符' }]}
        >
          <Input placeholder="可选：例如 爸爸、妈妈、小王" maxLength={64} allowClear />
        </Form.Item>
      </Form>
    </Modal>
  );
};
