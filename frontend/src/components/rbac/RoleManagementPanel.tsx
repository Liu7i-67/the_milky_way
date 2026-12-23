import { useCallback, useEffect, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Lock, Pencil, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import type { DataScope, RoleDTO, TimeMode } from '@/types';
import { createRole, deleteRole, fetchRoles, updateRole } from '@/api/rbac';
import { formatApiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/stores/useAuthStore';

export interface RoleManagementPanelProps {
  timeMode: TimeMode;
}

interface RoleFormValues {
  code: string;
  name: string;
  description?: string;
  dataScope: DataScope;
  isEnabled: boolean;
  isDefault: boolean;
}

/** 角色管理功能面板（受后端数据权限「全部 / 我创建的」与模块操作权限双重控制） */
export const RoleManagementPanel = ({ timeMode }: RoleManagementPanelProps) => {
  const { message } = AntdApp.useApp();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const access = useAuthStore((s) => s.access);

  const canCreate = hasPermission('roles', 'create');
  const canUpdate = hasPermission('roles', 'update');
  const canDelete = hasPermission('roles', 'delete');

  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<RoleFormValues>();
  const isEnabledWatch = Form.useWatch('isEnabled', form);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchRoles();
      setRoles(data);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const openCreateModal = () => {
    setEditingRole(null);
    form.setFieldsValue({
      code: '',
      name: '',
      description: '',
      dataScope: 'self',
      isEnabled: true,
      isDefault: false,
    });
    setModalOpen(true);
  };

  const openEditModal = (role: RoleDTO) => {
    setEditingRole(role);
    form.setFieldsValue({
      code: role.code,
      name: role.name,
      description: role.description ?? '',
      dataScope: role.dataScope,
      isEnabled: role.isEnabled,
      isDefault: role.isDefault,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (values: RoleFormValues) => {
    setSubmitting(true);
    try {
      const safeIsDefault = values.isEnabled ? Boolean(values.isDefault) : false;
      if (editingRole) {
        await updateRole(editingRole.id, {
          name: values.name,
          description: values.description?.trim() || null,
          dataScope: values.dataScope,
          isEnabled: values.isEnabled,
          isDefault: safeIsDefault,
        });
        message.success('角色已更新');
      } else {
        await createRole({
          code: values.code,
          name: values.name,
          description: values.description?.trim() || null,
          dataScope: values.dataScope,
          isEnabled: values.isEnabled,
          isDefault: safeIsDefault,
        });
        message.success('角色已创建');
      }
      setModalOpen(false);
      await loadRoles();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (roleId: string) => {
    try {
      await deleteRole(roleId);
      message.success('角色已删除');
      await loadRoles();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const isDay = timeMode === 'day';

  const columns: ColumnsType<RoleDTO> = [
    {
      title: '角色名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold">{name}</span>
          {record.isSystem && (
            <Tooltip title="系统内置角色（超级管理员）仅支持通过 SQL 维护，禁止通过接口修改或删除">
              <Tag color="gold" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                <Lock className="w-3 h-3 inline mr-1 -mt-0.5" />
                内置锁定
              </Tag>
            </Tooltip>
          )}
          {record.isDefault && (
            <Tooltip title="新建普通人员未显式指定角色时将自动绑定此角色">
              <Tag color="cyan" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                默认角色
              </Tag>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: '角色编码',
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => (
        <code
          className={`px-2 py-0.5 rounded-md text-xs ${
            isDay ? 'bg-slate-900/6 text-slate-700' : 'bg-white/10 text-white/85'
          }`}
        >
          {code}
        </code>
      ),
    },
    {
      title: '数据权限',
      dataIndex: 'dataScope',
      key: 'dataScope',
      render: (scope: DataScope) => (
        <Tag
          color={scope === 'all' ? 'processing' : 'default'}
          variant="filled"
          className="!m-0 !rounded-full"
        >
          {scope === 'all' ? '全部' : '我创建的'}
        </Tag>
      ),
    },
    {
      title: '关联成员',
      dataIndex: 'memberCount',
      key: 'memberCount',
      width: 100,
      render: (count: number) => `${count} 人`,
    },
    {
      title: '已授模块',
      key: 'permCount',
      width: 100,
      render: (_, record) => (record.isSystem ? '全部模块' : `${record.permissions.length} 项`),
    },
    {
      title: '状态',
      dataIndex: 'isEnabled',
      key: 'isEnabled',
      width: 90,
      render: (enabled: boolean) => (
        <Tag color={enabled ? 'success' : 'error'} variant="filled" className="!m-0 !rounded-full">
          {enabled ? '启用' : '停用'}
        </Tag>
      ),
    },
    {
      title: '说明',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
      render: (desc: string | null) => desc || '-',
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_, record) => {
        if (record.isSystem) {
          return (
            <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>
              仅支持 SQL 维护
            </span>
          );
        }
        return (
          <Space size="small">
            {canUpdate && (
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
                title={`确定删除角色「${record.name}」？`}
                description="删除后将同时移除该角色下的成员绑定与权限配置。"
                okText="确认删除"
                cancelText="取消"
                onConfirm={() => void handleDelete(record.id)}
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
    <div className="flex flex-col gap-4 w-full">
      {/* 顶部工具栏 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
          isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <Shield className="w-5 h-5 text-amber-500" />
          <span className="font-semibold text-sm sm:text-base">角色列表</span>
          <Tag color={access?.dataScope === 'all' ? 'blue' : 'default'} variant="filled" className="!m-0 !rounded-full">
            当前数据范围：{access?.dataScope === 'all' ? '全部' : '我创建的'}
          </Tag>
        </div>

        <Space>
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={() => void loadRoles()}
          >
            刷新
          </Button>
          {canCreate && (
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              新建角色
            </Button>
          )}
        </Space>
      </div>

      {/* 说明提示 */}
      <div
        className={`text-xs px-4 py-2.5 rounded-xl border ${
          isDay
            ? 'bg-amber-50/80 border-amber-200/80 text-amber-900'
            : 'bg-amber-500/12 border-amber-400/25 text-amber-100'
        }`}
      >
        账号性质仅区分「超级管理员」与「普通用户」。超级管理员角色不支持通过接口创建、修改或删除，仅可通过 SQL 直接操作数据库。
      </div>

      {/* 角色数据表格 */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <Table<RoleDTO>
          rowKey="id"
          columns={columns}
          dataSource={roles}
          loading={loading}
          scroll={{ x: 820 }}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          size="middle"
        />
      </div>

      {/* 新建 / 编辑角色弹窗 */}
      <Modal
        title={editingRole ? `编辑角色：${editingRole.name}` : '新建业务角色'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={submitting}
        okText={editingRole ? '保存修改' : '立即创建'}
        cancelText="取消"
        destroyOnHidden
      >
        <Form<RoleFormValues> form={form} layout="vertical" onFinish={(v) => void handleSubmit(v)}>
          <Form.Item
            name="code"
            label="角色编码"
            rules={[
              { required: true, message: '请输入角色编码' },
              {
                pattern: /^[a-z0-9_-]{2,64}$/,
                message: '仅支持小写字母、数字、下划线和连字符（2-64位）',
              },
            ]}
          >
            <Input
              placeholder="例如：family_editor（不允许填写 super_admin）"
              disabled={Boolean(editingRole)}
            />
          </Form.Item>

          <Form.Item
            name="name"
            label="角色名称"
            rules={[{ required: true, message: '请输入角色名称' }]}
          >
            <Input placeholder="例如：家庭编辑" />
          </Form.Item>

          <Form.Item
            name="dataScope"
            label="数据权限级别"
            rules={[{ required: true }]}
            tooltip="账号同时拥有多个角色或直授权限时，系统自动取最高数据权限级别（全部 > 我创建的）"
          >
            <Select<DataScope>
              options={[
                { value: 'self', label: '我创建的（仅本人创建的数据）' },
                { value: 'all', label: '全部（可访问所有数据）' },
              ]}
            />
          </Form.Item>

          <Form.Item name="description" label="角色说明">
            <Input.TextArea rows={2} placeholder="可选：描述该角色的职责与适用范围" maxLength={255} />
          </Form.Item>

          <Form.Item name="isEnabled" label="启用状态" valuePropName="checked">
            <Switch
              checkedChildren="启用"
              unCheckedChildren="停用"
              onChange={(checked) => {
                if (!checked) {
                  form.setFieldValue('isDefault', false);
                }
              }}
            />
          </Form.Item>

          <Form.Item
            name="isDefault"
            label="设为默认角色"
            valuePropName="checked"
            extra={
              editingRole?.isSystem
                ? '超级管理员角色不能设置为默认角色'
                : isEnabledWatch === false
                  ? '停用的角色不能设置为默认角色'
                  : '开启后，新建普通人员未显式选择角色时将默认使用该角色，原默认角色将自动取消'
            }
          >
            <Switch
              checkedChildren="默认"
              unCheckedChildren="否"
              disabled={Boolean(editingRole?.isSystem) || isEnabledWatch === false}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
