import { useEffect, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  AutoComplete,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Switch,
} from 'antd';
import { Info } from 'lucide-react';
import type { TimeMode } from '@/types';
import type {
  CreateDataDictItemPayload,
  DataDictFamilyOption,
  DataDictItemDTO,
  DataDictScope,
  UpdateDataDictItemPayload,
} from '@/types/management';
import {
  createDataDictItem,
  fetchDataDictCategories,
  updateDataDictItem,
} from '@/api/dataDict';
import { ApiError, formatApiErrorMessage } from '@/api/client';

export interface DataDictItemModalProps {
  /** 是否打开弹窗 */
  open: boolean;
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
  /** 正在编辑的字典项；为 null 表示新建模式 */
  editingItem: DataDictItemDTO | null;
  /** 家庭选项列表 */
  families: DataDictFamilyOption[];
  /** 家庭选项是否加载中 */
  familiesLoading: boolean;
  /** 新建时的默认作用域筛选 */
  defaultScope?: DataDictScope;
  /** 新建时的默认所属家庭 ID */
  defaultFamilyId?: string;
  /** 关闭弹窗回调 */
  onClose: () => void;
  /** 保存成功回调 */
  onSaved: () => void;
}

type ModalScopeType = 'global' | 'family';

interface DataDictFormValues {
  scopeType: ModalScopeType;
  familyId?: string;
  categoryName: string;
  title: string;
  value?: string;
  remark?: string;
  sortOrder: number;
  isEnabled: boolean;
}

/** 数据字典项新建 / 编辑弹窗（支持选择已有分类或输入新分类自动创建） */
export const DataDictItemModal = ({
  open,
  timeMode,
  editingItem,
  families,
  familiesLoading,
  defaultScope,
  defaultFamilyId,
  onClose,
  onSaved,
}: DataDictItemModalProps) => {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<DataDictFormValues>();
  const [submitting, setSubmitting] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [categoryOptions, setCategoryOptions] = useState<{ value: string; label: string }[]>([]);

  const isEdit = Boolean(editingItem);
  const isDay = timeMode === 'day';

  const watchedScope = Form.useWatch('scopeType', form) ?? 'global';
  const watchedFamilyId = Form.useWatch('familyId', form);

  // 打开弹窗时初始化表单值与清空历史冲突提示
  useEffect(() => {
    if (!open) return;
    setConflictError(null);

    if (editingItem) {
      form.setFieldsValue({
        scopeType: editingItem.familyId ? 'family' : 'global',
        familyId: editingItem.familyId ?? undefined,
        categoryName: editingItem.categoryName,
        title: editingItem.title,
        value: editingItem.value,
        remark: editingItem.remark,
        sortOrder: editingItem.sortOrder,
        isEnabled: editingItem.isEnabled,
      });
    } else {
      const initScope: ModalScopeType =
        defaultScope === 'family' || Boolean(defaultFamilyId) ? 'family' : 'global';
      form.resetFields();
      form.setFieldsValue({
        scopeType: initScope,
        familyId: initScope === 'family' ? defaultFamilyId : undefined,
        categoryName: '',
        title: '',
        value: '',
        remark: '',
        sortOrder: 0,
        isEnabled: true,
      });
    }
  }, [open, editingItem, defaultScope, defaultFamilyId, form]);

  // 根据当前作用域与家庭实时加载已有分类候选列表
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const targetScope: ModalScopeType = editingItem
      ? editingItem.familyId
        ? 'family'
        : 'global'
      : watchedScope;
    const targetFamilyId = editingItem
      ? (editingItem.familyId ?? undefined)
      : targetScope === 'family'
        ? watchedFamilyId
        : undefined;

    if (targetScope === 'family' && !targetFamilyId) {
      setCategoryOptions([]);
      return;
    }

    const loadCategories = async () => {
      try {
        const res = await fetchDataDictCategories({
          scope: targetScope,
          familyId: targetScope === 'family' ? targetFamilyId : undefined,
        });
        if (cancelled) return;
        const uniqueNames = Array.from(new Set(res.items.map((c) => c.name)));
        setCategoryOptions(uniqueNames.map((name) => ({ value: name, label: name })));
      } catch {
        if (!cancelled) {
          setCategoryOptions([]);
        }
      }
    };

    void loadCategories();
    return () => {
      cancelled = true;
    };
  }, [open, editingItem, watchedScope, watchedFamilyId]);

  const handleSubmit = async (values: DataDictFormValues) => {
    setSubmitting(true);
    setConflictError(null);
    try {
      const trimmedCategory = values.categoryName.trim();
      const trimmedTitle = values.title.trim();

      if (editingItem) {
        // 编辑模式严格禁止变更所属作用域 / familyId
        const payload: UpdateDataDictItemPayload = {
          categoryName: trimmedCategory,
          title: trimmedTitle,
          value: values.value ?? '',
          remark: values.remark ?? '',
          sortOrder: values.sortOrder ?? 0,
          isEnabled: values.isEnabled,
        };
        await updateDataDictItem(editingItem.id, payload);
        message.success('字典项已更新');
      } else {
        const payload: CreateDataDictItemPayload = {
          familyId: values.scopeType === 'family' ? (values.familyId ?? null) : null,
          categoryName: trimmedCategory,
          title: trimmedTitle,
          value: values.value ?? '',
          remark: values.remark ?? '',
          sortOrder: values.sortOrder ?? 0,
          isEnabled: values.isEnabled,
        };
        await createDataDictItem(payload);
        message.success('字典项已创建');
      }

      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        // 409 同分类标题冲突：在弹窗内展示提示并保留用户已填内容
        setConflictError(formatApiErrorMessage(err));
      } else {
        message.error(formatApiErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const familyOptions = families.map((f) => ({
    value: f.id,
    label: f.isActive ? f.name : `${f.name}（已停用）`,
  }));

  return (
    <Modal
      title={editingItem ? `编辑字典项：${editingItem.title}` : '新建字典项'}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={submitting}
      okText={isEdit ? '保存修改' : '立即创建'}
      cancelText="取消"
      destroyOnHidden
      width={560}
    >
      {/* 作用域与分类生命周期说明 */}
      <div
        className={`flex items-start gap-2 text-xs px-3 py-2 rounded-xl border mb-4 ${
          isDay
            ? 'bg-cyan-50/85 border-cyan-200/80 text-cyan-900'
            : 'bg-cyan-500/12 border-cyan-400/25 text-cyan-100'
        }`}
      >
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-cyan-500" />
        <span>
          {isEdit
            ? '编辑模式下不支持变更所属作用域与家庭；切换分类时，若新分类不存在将自动创建，旧分类若无剩余数据将自动回收。'
            : '输入尚不存在的分类名称将在保存时自动创建对应分类；同一分类下标题必须唯一。'}
        </span>
      </div>

      {/* 409 冲突提示：保留表单内容便于直接调整 */}
      {conflictError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setConflictError(null)}
          title={conflictError}
          className="mb-4"
        />
      )}

      <Form<DataDictFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => void handleSubmit(values)}
      >
        <Form.Item name="scopeType" label="作用域" rules={[{ required: true }]}>
          <Radio.Group
            disabled={isEdit}
            onChange={(e) => {
              if (e.target.value === 'global') {
                form.setFieldValue('familyId', undefined);
              }
              setConflictError(null);
            }}
          >
            <Radio value="global">系统全局</Radio>
            <Radio value="family">家庭私有</Radio>
          </Radio.Group>
        </Form.Item>

        {watchedScope === 'family' && (
          <Form.Item
            name="familyId"
            label="所属家庭"
            rules={[{ required: true, message: '请选择所属家庭' }]}
          >
            <Select<string>
              allowClear={!isEdit}
              showSearch
              optionFilterProp="label"
              loading={familiesLoading}
              disabled={isEdit}
              placeholder="请搜索并选择所属家庭"
              options={familyOptions}
            />
          </Form.Item>
        )}

        <Form.Item
          name="categoryName"
          label="所属分类"
          extra="可下拉选择已有分类，也可直接输入新分类名称自动创建"
          rules={[
            { required: true, message: '请输入或选择所属分类' },
            {
              validator: async (_, val: string) => {
                const trimmed = (val ?? '').trim();
                if (!trimmed) {
                  throw new Error('分类名称不能为空白字符');
                }
                if (trimmed.length > 100) {
                  throw new Error('分类名称最多 100 个字符');
                }
              },
            },
          ]}
        >
          <AutoComplete
            options={categoryOptions}
            placeholder="例如：order_status 或 订单状态"
            maxLength={100}
            filterOption={(inputValue, option) =>
              (option?.label ?? '').toLowerCase().includes(inputValue.trim().toLowerCase())
            }
          />
        </Form.Item>

        <Form.Item
          name="title"
          label="标题"
          rules={[
            { required: true, message: '请输入字典项标题' },
            {
              validator: async (_, val: string) => {
                const trimmed = (val ?? '').trim();
                if (!trimmed) {
                  throw new Error('标题不能为空白字符');
                }
                if (trimmed.length > 200) {
                  throw new Error('标题最多 200 个字符');
                }
              },
            },
          ]}
        >
          <Input placeholder="请输入同分类下唯一的标题" maxLength={200} />
        </Form.Item>

        <Form.Item
          name="value"
          label="参数值"
          rules={[{ max: 50000, message: '参数值最多 50000 个字符' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="可选：纯文本参数值"
            maxLength={50000}
            showCount
          />
        </Form.Item>

        <Form.Item
          name="remark"
          label="备注"
          rules={[{ max: 10000, message: '备注最多 10000 个字符' }]}
        >
          <Input.TextArea
            rows={2}
            placeholder="可选：补充说明该字典项用途"
            maxLength={10000}
            showCount
          />
        </Form.Item>

        <div className="grid grid-cols-2 gap-4">
          <Form.Item
            name="sortOrder"
            label="排序号"
            extra="整数，数值越小越靠前"
            rules={[{ required: true, message: '请输入排序号' }]}
          >
            <InputNumber
              className="w-full"
              precision={0}
              min={-999999}
              max={999999}
              placeholder="0"
            />
          </Form.Item>

          <Form.Item name="isEnabled" label="启用状态" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="停用" />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
};
