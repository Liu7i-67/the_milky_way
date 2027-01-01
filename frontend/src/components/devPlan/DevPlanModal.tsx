import { useEffect } from 'react';
import { Form, Input, Modal, Radio } from 'antd';
import type { DevPlanEntryDTO } from '@/api/devPlan';

export interface DevPlanFormValues {
  /** 计划标题（可空） */
  title?: string;
  /** 开发计划内容（必填） */
  content: string;
  /** 是否已完成 */
  isCompleted: boolean;
}

export interface DevPlanModalProps {
  /** 是否打开弹窗 */
  open: boolean;
  /** 正在编辑的记录（为 null 时表示新增模式） */
  editingEntry: DevPlanEntryDTO | null;
  /** 提交中状态 */
  submitting: boolean;
  /** 关闭弹窗回调 */
  onCancel: () => void;
  /** 表单提交回调 */
  onSubmit: (values: DevPlanFormValues) => Promise<void> | void;
}

/**
 * 开发计划新增 / 编辑弹窗
 */
export const DevPlanModal = ({
  open,
  editingEntry,
  submitting,
  onCancel,
  onSubmit,
}: DevPlanModalProps) => {
  const [form] = Form.useForm<DevPlanFormValues>();

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      form.setFieldsValue({
        title: editingEntry.title,
        content: editingEntry.content,
        isCompleted: editingEntry.isCompleted,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        title: '',
        content: '',
        isCompleted: false,
      });
    }
  }, [open, editingEntry, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    await onSubmit({
      title: values.title?.trim() ?? '',
      content: values.content.trim(),
      isCompleted: Boolean(values.isCompleted),
    });
  };

  return (
    <Modal
      open={open}
      title={editingEntry ? '编辑开发计划' : '新增开发计划'}
      okText={editingEntry ? '保存修改' : '确认新增'}
      cancelText="取消"
      confirmLoading={submitting}
      destroyOnHidden
      onCancel={onCancel}
      onOk={handleOk}
      width={620}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        className="mt-3"
        autoComplete="off"
      >
        <Form.Item
          name="title"
          label="标题（可选）"
          rules={[{ max: 200, message: '标题最多 200 个字符' }]}
        >
          <Input placeholder="例如：优化图库加载性能、修复登录超时问题" maxLength={200} />
        </Form.Item>

        <Form.Item
          name="content"
          label="开发计划内容"
          rules={[
            { required: true, whitespace: true, message: '请输入开发计划内容' },
            { max: 20000, message: '开发计划内容最多 20000 个字符' },
          ]}
        >
          <Input.TextArea
            rows={8}
            placeholder="详细记录需要实现的功能、修改点或验收要求..."
            maxLength={20000}
            showCount
          />
        </Form.Item>

        {/* 固定 2 个状态选项，遵循平铺展示规范 */}
        <Form.Item name="isCompleted" label="完成状态">
          <Radio.Group optionType="button" buttonStyle="solid">
            <Radio value={false}>未完成</Radio>
            <Radio value={true}>已完成</Radio>
          </Radio.Group>
        </Form.Item>
      </Form>
    </Modal>
  );
};
