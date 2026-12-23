import { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Space,
  Table,
  Tag,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Pencil, Plus, RefreshCw, Settings, Trash2 } from 'lucide-react';
import { deleteFamilySetting, fetchFamilySettings, upsertFamilySetting } from '@/api/families';
import { formatApiErrorMessage } from '@/api/client';
import type { FamilyRole, TimeMode } from '@/types';
import type { FamilySetting } from '@/types/management';
import { useAuthStore } from '@/stores/useAuthStore';

export interface FamilySettingsTabProps {
  /** 当前选中的家庭 ID */
  familyId: string;
  /** 当前登录用户在该家庭中的角色 */
  myRole: FamilyRole;
  /** 昼夜光影主题模式 */
  timeMode: TimeMode;
}

type ParseMode = 'json' | 'text';

interface SettingFormValues {
  key: string;
  parseMode: ParseMode;
  rawValue: string;
}

/** 设置键合法性正则（对齐后端 familySettingKeySchema） */
const SETTING_KEY_REGEX = /^[a-zA-Z0-9._:-]{1,100}$/;

/** 将任意设置值格式化为表格预览字符串 */
function formatValuePreview(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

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

/** 家庭设置子页签：键值对列表、新增/编辑（支持 JSON 与纯文本解析模式）与删除 */
export const FamilySettingsTab = ({ familyId, myRole, timeMode }: FamilySettingsTabProps) => {
  const { message } = AntdApp.useApp();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isDay = timeMode === 'day';
  const canCreateSettingPerm = hasPermission('families', 'create_setting');
  const canEditSettingPerm = hasPermission('families', 'edit_setting');
  const canDeleteSettingPerm = hasPermission('families', 'delete_setting');
  const canDelete = (myRole === 'owner' || myRole === 'admin') && canDeleteSettingPerm;

  const [settings, setSettings] = useState<FamilySetting[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSetting, setEditingSetting] = useState<FamilySetting | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<SettingFormValues>();
  /** 请求序号（用于忽略切换家庭或并发刷新时的过期响应） */
  const reqIdRef = useRef(0);

  const loadSettings = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    try {
      const data = await fetchFamilySettings(familyId);
      if (reqId !== reqIdRef.current) return;
      setSettings(data);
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
    void loadSettings();
  }, [loadSettings]);

  const openCreateModal = () => {
    setEditingSetting(null);
    form.setFieldsValue({
      key: '',
      parseMode: 'json',
      rawValue: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (setting: FamilySetting) => {
    setEditingSetting(setting);
    if (typeof setting.value === 'string') {
      form.setFieldsValue({
        key: setting.key,
        parseMode: 'text',
        rawValue: setting.value,
      });
    } else {
      form.setFieldsValue({
        key: setting.key,
        parseMode: 'json',
        rawValue: JSON.stringify(setting.value, null, 2),
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (values: SettingFormValues) => {
    let parsedValue: unknown = values.rawValue;
    if (values.parseMode === 'json') {
      try {
        parsedValue = JSON.parse(values.rawValue);
      } catch {
        form.setFields([
          {
            name: 'rawValue',
            errors: ['JSON 格式不合法，请检查括号、引号与逗号'],
          },
        ]);
        return;
      }
    }

    setSubmitting(true);
    try {
      await upsertFamilySetting(familyId, values.key.trim(), parsedValue);
      message.success(editingSetting ? '设置已更新' : '设置已保存');
      setModalOpen(false);
      await loadSettings();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (key: string) => {
    try {
      await deleteFamilySetting(familyId, key);
      message.success(`设置「${key}」已删除`);
      await loadSettings();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const columns: ColumnsType<FamilySetting> = [
    {
      title: '设置键（Key）',
      dataIndex: 'key',
      key: 'key',
      width: 220,
      render: (key: string) => (
        <code
          className={`px-2 py-0.5 rounded-md font-mono text-xs ${
            isDay ? 'bg-slate-900/6 text-slate-800' : 'bg-white/12 text-white/90'
          }`}
        >
          {key}
        </code>
      ),
    },
    {
      title: '值预览',
      dataIndex: 'value',
      key: 'value',
      ellipsis: true,
      render: (value: unknown) => {
        const preview = formatValuePreview(value);
        return (
          <span
            className={`font-mono text-xs ${isDay ? 'text-slate-700' : 'text-white/80'}`}
            title={preview}
          >
            {preview || '-'}
          </span>
        );
      },
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 165,
      render: (value: string) => formatDateTime(value),
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_, record) => {
        if (!canEditSettingPerm && !canDelete) {
          return <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>-</span>;
        }
        return (
          <Space size="small">
            {canEditSettingPerm && (
              <Button
                type="link"
                size="small"
                icon={<Pencil className="w-3.5 h-3.5" />}
                onClick={() => openEditModal(record)}
              >
                编辑
              </Button>
            )}
            {canDelete && (
              <Popconfirm
                title={`确定删除设置「${record.key}」？`}
                description="删除后该键值配置将立即移除。"
                okText="确认删除"
                cancelText="取消"
                onConfirm={() => void handleDelete(record.key)}
              >
                <Button type="link" size="small" danger icon={<Trash2 className="w-3.5 h-3.5" />}>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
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
          <Settings className="w-4 h-4 text-orange-500" />
          <span className="font-semibold text-sm">家庭设置</span>
          <Tag color="default" variant="filled" className="!m-0 !rounded-full">
            共 {settings.length} 项
          </Tag>
        </div>

        <Space>
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={() => void loadSettings()}
          >
            刷新
          </Button>
          {canCreateSettingPerm && (
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              新增设置
            </Button>
          )}
        </Space>
      </div>

      {/* 设置表格 */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <Table<FamilySetting>
          rowKey="key"
          columns={columns}
          dataSource={settings}
          loading={loading}
          scroll={{ x: 720 }}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          size="middle"
        />
      </div>

      {/* 新增 / 编辑设置弹窗 */}
      <Modal
        title={editingSetting ? `编辑设置：${editingSetting.key}` : '新增家庭设置'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={submitting}
        okText={editingSetting ? '保存修改' : '立即保存'}
        cancelText="取消"
        destroyOnHidden
      >
        <Form<SettingFormValues>
          form={form}
          layout="vertical"
          onFinish={(v) => void handleSubmit(v)}
        >
          <Form.Item
            name="key"
            label="设置键（Key）"
            rules={[
              { required: true, message: '请输入设置键' },
              {
                pattern: SETTING_KEY_REGEX,
                message: '仅支持字母、数字、点、下划线、冒号与连字符（1-100 位）',
              },
            ]}
          >
            <Input placeholder="例如：theme.accent 或 meal_reminder" disabled={Boolean(editingSetting)} />
          </Form.Item>

          <Form.Item name="parseMode" label="值解析模式">
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              options={[
                { label: 'JSON', value: 'json' },
                { label: '纯文本', value: 'text' },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="rawValue"
            label="设置值"
            rules={[{ required: true, message: '请输入设置值' }]}
            tooltip="JSON 模式下将通过 JSON.parse 校验并存储为对应类型；纯文本模式直接作为字符串保存"
          >
            <Input.TextArea
              rows={6}
              className="!font-mono !text-xs"
              placeholder='JSON 示例：{"enabled": true, "limit": 5}；纯文本直接输入内容'
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
