import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App as AntdApp, Button, Result, Space, Table, Tag } from 'antd';
import { BookOpen, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import type { TimeMode } from '@/types';
import type { DataDictCategoryDTO, DataDictFamilyOption, DataDictItemDTO } from '@/types/management';
import {
  deleteDataDictItem, fetchDataDictCategories, fetchDataDictFamilies,
  fetchDataDictItems, updateDataDictItemStatus,
} from '@/api/dataDict';
import { ApiError, formatApiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/stores/useAuthStore';
import { DataDictFilterBar } from './DataDictFilterBar';
import { DataDictItemModal } from './DataDictItemModal';
import { buildDataDictColumns } from './dataDictColumns';
import {
  DEFAULT_FILTER_DRAFT, buildItemsQueryFromDraft, type DataDictFilterDraft,
} from './dataDictHelpers';

export interface DataDictPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

const DEFAULT_PAGE_SIZE = 20;

/** 通用数据字典管理主面板（支持多条件筛选、分页/不分页切换、事务分类联动及 403 兜底） */
export const DataDictPanel = ({ timeMode }: DataDictPanelProps) => {
  const { message } = AntdApp.useApp();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission('data_dict', 'create');
  const canUpdate = hasPermission('data_dict', 'update');
  const canDelete = hasPermission('data_dict', 'delete');
  const canToggleStatus = hasPermission('data_dict', 'toggle_status');
  const isDay = timeMode === 'day';

  const [items, setItems] = useState<DataDictItemDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const [families, setFamilies] = useState<DataDictFamilyOption[]>([]);
  const [familiesLoading, setFamiliesLoading] = useState(false);
  const [categories, setCategories] = useState<DataDictCategoryDTO[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);

  const [draftFilters, setDraftFilters] = useState<DataDictFilterDraft>(DEFAULT_FILTER_DRAFT);
  const [appliedFilters, setAppliedFilters] = useState<DataDictFilterDraft>(DEFAULT_FILTER_DRAFT);

  const [paginated, setPaginated] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  // 弹窗状态
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DataDictItemDTO | null>(null);

  // 递增请求序号，防止快速切换筛选或分页时旧响应覆盖新结果
  const reqIdRef = useRef(0);
  const categoryReqIdRef = useRef(0);
  const appliedCategoryReqIdRef = useRef(0);
  // 顶部统计标签展示的分类数（与 appliedFilters 对齐，避免未点查询时提前跳变）
  const [appliedCategoryCount, setAppliedCategoryCount] = useState(0);

  const familyNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const family of families) {
      map.set(family.id, family.isActive ? family.name : `${family.name}（已停用）`);
    }
    return map;
  }, [families]);

  const loadFamilies = useCallback(async () => {
    setFamiliesLoading(true);
    try {
      const res = await fetchDataDictFamilies();
      setFamilies(res.items);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 403) {
        setForbidden(true);
      }
    } finally {
      setFamiliesLoading(false);
    }
  }, []);

  const loadCategories = useCallback(async (scope?: DataDictFilterDraft['scope'], familyId?: string) => {
    const reqId = ++categoryReqIdRef.current;
    setCategoriesLoading(true);
    try {
      const res = await fetchDataDictCategories({
        scope: scope ?? 'all',
        familyId: scope === 'global' ? undefined : familyId,
      });
      if (reqId !== categoryReqIdRef.current) return;
      setCategories(res.items);
    } catch {
      if (reqId === categoryReqIdRef.current) {
        setCategories([]);
      }
    } finally {
      if (reqId === categoryReqIdRef.current) {
        setCategoriesLoading(false);
      }
    }
  }, []);

  const loadAppliedCategoryCount = useCallback(
    async (scope?: DataDictFilterDraft['scope'], familyId?: string) => {
      const reqId = ++appliedCategoryReqIdRef.current;
      try {
        const res = await fetchDataDictCategories({
          scope: scope ?? 'all',
          familyId: scope === 'global' ? undefined : familyId,
        });
        if (reqId !== appliedCategoryReqIdRef.current) return;
        setAppliedCategoryCount(res.items.length);
      } catch {
        if (reqId === appliedCategoryReqIdRef.current) {
          setAppliedCategoryCount(0);
        }
      }
    },
    [],
  );

  const loadItems = useCallback(
    async (options?: {
      filters?: DataDictFilterDraft;
      paginated?: boolean;
      page?: number;
      pageSize?: number;
    }) => {
      const nextFilters = options?.filters ?? appliedFilters;
      const nextPaginated = options?.paginated ?? paginated;
      const nextPage = options?.page ?? page;
      const nextPageSize = options?.pageSize ?? pageSize;
      const reqId = ++reqIdRef.current;

      setLoading(true);
      try {
        const { query, error } = buildItemsQueryFromDraft(nextFilters, {
          paginated: nextPaginated,
          page: nextPage,
          pageSize: nextPageSize,
        });
        if (error || !query) {
          if (error) {
            message.error(error);
          }
          return;
        }
        const res = await fetchDataDictItems(query);
        if (reqId !== reqIdRef.current) return;
        setForbidden(false);
        setItems(res.items);
        setTotal(res.total);
        setTruncated(Boolean(res.truncated));
      } catch (err) {
        if (reqId !== reqIdRef.current) return;
        if (err instanceof ApiError && err.statusCode === 403) {
          setForbidden(true);
          setItems([]);
          setTotal(0);
          setTruncated(false);
        } else {
          message.error(formatApiErrorMessage(err));
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [appliedFilters, paginated, page, pageSize, message],
  );

  useEffect(() => {
    void loadFamilies();
  }, [loadFamilies]);

  useEffect(() => {
    void loadCategories(draftFilters.scope, draftFilters.familyId);
  }, [draftFilters.scope, draftFilters.familyId, loadCategories]);

  useEffect(() => {
    void loadAppliedCategoryCount(appliedFilters.scope, appliedFilters.familyId);
  }, [appliedFilters.scope, appliedFilters.familyId, loadAppliedCategoryCount]);

  useEffect(() => {
    void loadItems({ filters: appliedFilters, paginated, page, pageSize });
  }, [appliedFilters, paginated, page, pageSize, loadItems]);

  const handleDraftChange = (patch: Partial<DataDictFilterDraft>) => {
    setDraftFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleSearch = () => {
    // 直接复用 buildItemsQueryFromDraft 的时间范围与格式校验，避免维护两份逻辑
    const { error } = buildItemsQueryFromDraft(draftFilters, {
      paginated,
      page: 1,
      pageSize,
    });
    if (error) {
      message.warning(error);
      return;
    }
    setPage(1);
    setAppliedFilters({ ...draftFilters });
  };

  const handleReset = () => {
    setDraftFilters({ ...DEFAULT_FILTER_DRAFT });
    setAppliedFilters({ ...DEFAULT_FILTER_DRAFT });
    setPage(1);
  };

  const handlePaginatedChange = (nextPaginated: boolean) => {
    setPaginated(nextPaginated);
    setPage(1);
  };

  const handleRefresh = () => {
    void loadFamilies();
    void loadCategories(draftFilters.scope, draftFilters.familyId);
    void loadAppliedCategoryCount(appliedFilters.scope, appliedFilters.familyId);
    void loadItems({ filters: appliedFilters, paginated, page, pageSize });
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEditModal = (record: DataDictItemDTO) => {
    setEditingItem(record);
    setModalOpen(true);
  };

  const handleModalSaved = () => {
    // 增/改后同步刷新分类列表、已生效分类数与当前页字典项
    void loadCategories(draftFilters.scope, draftFilters.familyId);
    void loadAppliedCategoryCount(appliedFilters.scope, appliedFilters.familyId);
    void loadItems({ filters: appliedFilters, paginated, page, pageSize });
  };

  const handleToggleStatus = useCallback(
    async (record: DataDictItemDTO) => {
      const nextEnabled = !record.isEnabled;
      try {
        await updateDataDictItemStatus(record.id, nextEnabled);
        message.success(nextEnabled ? '字典项已启用' : '字典项已停用');
        await loadItems({ filters: appliedFilters, paginated, page, pageSize });
      } catch (err) {
        message.error(formatApiErrorMessage(err));
      }
    },
    [appliedFilters, loadItems, message, page, pageSize, paginated],
  );

  const handleDelete = useCallback(
    async (record: DataDictItemDTO) => {
      try {
        await deleteDataDictItem(record.id);
        message.success('字典项已删除');
        // 删除后同步刷新分类列表与已生效分类数（空分类会被后端自动回收）
        void loadCategories(draftFilters.scope, draftFilters.familyId);
        void loadAppliedCategoryCount(appliedFilters.scope, appliedFilters.familyId);
        // 分页模式下若删除的是当前页最后一条且页码 > 1，自动退回上一页避免空页
        if (paginated && page > 1 && items.length === 1) {
          setPage((prev) => Math.max(1, prev - 1));
        } else {
          await loadItems({ filters: appliedFilters, paginated, page, pageSize });
        }
      } catch (err) {
        message.error(formatApiErrorMessage(err));
      }
    },
    [
      appliedFilters,
      draftFilters.familyId,
      draftFilters.scope,
      items.length,
      loadAppliedCategoryCount,
      loadCategories,
      loadItems,
      message,
      page,
      pageSize,
      paginated,
    ],
  );

  const columns = useMemo(
    () =>
      buildDataDictColumns({
        isDay,
        familyNameMap,
        canUpdate,
        canToggleStatus,
        canDelete,
        onEdit: openEditModal,
        onToggleStatus: handleToggleStatus,
        onDelete: handleDelete,
      }),
    [canDelete, canToggleStatus, canUpdate, familyNameMap, handleDelete, handleToggleStatus, isDay],
  );

  // 无权限 403 状态兜底展示
  if (forbidden) {
    return (
      <div className={`rounded-2xl border p-8 ${isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'}`}>
        <Result
          icon={
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 mb-2">
              <ShieldAlert className="w-8 h-8" />
            </div>
          }
          title="无权限访问数据字典"
          subTitle="当前通用数据字典管理接口仅允许超级管理员访问，如需查询或维护请联系超级管理员。"
          extra={<Button icon={<RefreshCw className="w-4 h-4" />} onClick={handleRefresh}>重新检测</Button>}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 顶部工具栏 */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'}`}>
        <div className="flex items-center gap-2.5 flex-wrap">
          <BookOpen className="w-5 h-5 text-cyan-500" />
          <span className="font-semibold text-sm sm:text-base">数据字典</span>
          <Tag color="cyan" variant="filled" className="!m-0 !rounded-full">共 {total} 条</Tag>
          <Tag color="blue" variant="filled" className="!m-0 !rounded-full">{appliedCategoryCount} 个分类</Tag>
        </div>
        <Space>
          <Button icon={<RefreshCw className="w-4 h-4" />} loading={loading} onClick={handleRefresh}>刷新</Button>
          {canCreate && (
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>新建字典项</Button>
          )}
        </Space>
      </div>

      {/* 多条件筛选栏 */}
      <DataDictFilterBar
        timeMode={timeMode}
        draft={draftFilters}
        families={families}
        familiesLoading={familiesLoading}
        categories={categories}
        categoriesLoading={categoriesLoading}
        paginated={paginated}
        onDraftChange={handleDraftChange}
        onSearch={handleSearch}
        onReset={handleReset}
        onPaginatedChange={handlePaginatedChange}
      />

      {/* 不分页截断提示 */}
      {truncated && (
        <Alert
          type="warning"
          showIcon
          title="当前不分页模式仅展示前 1000 条记录，请缩小筛选范围或切换为分页查看。"
        />
      )}

      {/* 字典项表格 */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDay ? 'bg-white/70 border-white/80' : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <Table<DataDictItemDTO>
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: 1620 }}
          size="middle"
          pagination={
            paginated
              ? {
                  current: page,
                  pageSize,
                  total,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 20, 50, 100],
                  showTotal: (count) => `共 ${count} 条`,
                  onChange: (nextPage, nextPageSize) => {
                    if (nextPageSize !== pageSize) {
                      setPageSize(nextPageSize);
                      setPage(1);
                    } else {
                      setPage(nextPage);
                    }
                  },
                }
              : false
          }
        />
      </div>

      {/* 新建 / 编辑字典项弹窗 */}
      <DataDictItemModal
        open={modalOpen}
        timeMode={timeMode}
        editingItem={editingItem}
        families={families}
        familiesLoading={familiesLoading}
        defaultScope={draftFilters.scope}
        defaultFamilyId={draftFilters.familyId}
        onClose={() => setModalOpen(false)}
        onSaved={handleModalSaved}
      />
    </div>
  );
};
