import { Button, Popconfirm, Space, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, Pencil, Slash, Trash2 } from 'lucide-react';
import type { DataDictItemDTO } from '@/types/management';
import { formatDateTime, getScopeLabel } from './dataDictHelpers';

export interface BuildDataDictColumnsOptions {
  /** 当前是否为日间模式 */
  isDay: boolean;
  /** 家庭 ID 到展示名称（含停用标记）的映射 */
  familyNameMap: Map<string, string>;
  /** 是否有编辑权限 */
  canUpdate: boolean;
  /** 是否有启停权限 */
  canToggleStatus: boolean;
  /** 是否有删除权限 */
  canDelete: boolean;
  /** 点击编辑按钮回调 */
  onEdit: (record: DataDictItemDTO) => void;
  /** 确认启停状态切换回调 */
  onToggleStatus: (record: DataDictItemDTO) => Promise<void> | void;
  /** 确认删除字典项回调 */
  onDelete: (record: DataDictItemDTO) => Promise<void> | void;
}

/** 渲染带省略与 Hover Tooltip 的长文本单元格 */
function renderEllipsisText(text: string, isDay: boolean) {
  if (!text) {
    return <span className={isDay ? 'text-slate-300' : 'text-white/30'}>-</span>;
  }
  return (
    <Tooltip title={text.length > 24 ? text : undefined} placement="topLeft">
      <span className="block truncate max-w-[200px] text-xs">{text}</span>
    </Tooltip>
  );
}

/** 构建通用数据字典管理表格列定义 */
export function buildDataDictColumns({
  isDay,
  familyNameMap,
  canUpdate,
  canToggleStatus,
  canDelete,
  onEdit,
  onToggleStatus,
  onDelete,
}: BuildDataDictColumnsOptions): ColumnsType<DataDictItemDTO> {
  return [
    {
      title: '分类 / 作用域',
      dataIndex: 'categoryName',
      key: 'categoryName',
      width: 210,
      render: (categoryName: string, record) => {
        const isFamily = Boolean(record.familyId);
        const familyLabel = record.familyId
          ? (familyNameMap.get(record.familyId) ?? '指定家庭')
          : '全局共享';
        return (
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-medium text-xs sm:text-sm truncate">{categoryName}</span>
            <Tooltip title={familyLabel}>
              <Tag
                color={isFamily ? 'purple' : 'cyan'}
                variant="filled"
                className="!m-0 !w-fit !rounded-full !text-[10px]"
              >
                {getScopeLabel(record.familyId)}
              </Tag>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      width: 190,
      render: (title: string) => (
        <Tooltip title={title.length > 20 ? title : undefined} placement="topLeft">
          <span className="block truncate max-w-[180px] font-medium text-xs sm:text-sm">{title}</span>
        </Tooltip>
      ),
    },
    {
      title: '参数值',
      dataIndex: 'value',
      key: 'value',
      width: 220,
      render: (val: string) => renderEllipsisText(val, isDay),
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      width: 210,
      render: (val: string) => renderEllipsisText(val, isDay),
    },
    {
      title: '排序',
      dataIndex: 'sortOrder',
      key: 'sortOrder',
      width: 76,
      align: 'center',
      render: (val: number) => <span className="text-xs font-mono opacity-80">{val}</span>,
    },
    {
      title: '状态',
      dataIndex: 'isEnabled',
      key: 'isEnabled',
      width: 84,
      render: (enabled: boolean) => (
        <Tag color={enabled ? 'success' : 'error'} variant="filled" className="!m-0 !rounded-full">
          {enabled ? '启用' : '停用'}
        </Tag>
      ),
    },
    {
      title: '创建人',
      key: 'creator',
      width: 110,
      render: (_, record) => <span className="text-xs opacity-80">{record.creator?.displayName || '-'}</span>,
    },
    {
      title: '最后编辑人',
      key: 'updater',
      width: 110,
      render: (_, record) => <span className="text-xs opacity-80">{record.updater?.displayName || '-'}</span>,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (val: string) => <span className="text-xs opacity-80">{formatDateTime(val)}</span>,
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 150,
      render: (val: string) => <span className="text-xs opacity-80">{formatDateTime(val)}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 210,
      fixed: 'right',
      render: (_, record) => {
        if (!canUpdate && !canToggleStatus && !canDelete) {
          return <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/40'}`}>-</span>;
        }
        return (
          <Space size="small" wrap={false}>
            {canUpdate && (
              <Button
                type="link"
                size="small"
                icon={<Pencil className="w-3.5 h-3.5" />}
                onClick={() => onEdit(record)}
              >
                编辑
              </Button>
            )}
            {canToggleStatus && (
              <Popconfirm
                title={record.isEnabled ? `确定停用「${record.title}」？` : `确定启用「${record.title}」？`}
                okText={record.isEnabled ? '确认停用' : '确认启用'}
                cancelText="取消"
                onConfirm={() => void onToggleStatus(record)}
              >
                <Button
                  type="link"
                  size="small"
                  danger={record.isEnabled}
                  icon={
                    record.isEnabled ? (
                      <Slash className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {record.isEnabled ? '停用' : '启用'}
                </Button>
              </Popconfirm>
            )}
            {canDelete && (
              <Popconfirm
                title={`确定删除「${record.title}」？`}
                description="删除后不可恢复；若该分类下无其他字典项，空分类将被自动回收。"
                okText="确认删除"
                okButtonProps={{ danger: true }}
                cancelText="取消"
                onConfirm={() => void onDelete(record)}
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
}
