import { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Input,
  Popconfirm,
  Radio,
  Spin,
  Tag,
  Tooltip,
} from 'antd';
import dayjs from 'dayjs';
import {
  CheckCircle2,
  CheckSquare,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createDevPlanEntry,
  deleteDevPlanEntry,
  fetchDevPlanList,
  toggleDevPlanStatus,
  updateDevPlanEntry,
  type DevPlanEntryDTO,
  type DevPlanStatusFilter,
} from '@/api/devPlan';
import { formatApiErrorMessage } from '@/api/client';
import type { TimeMode } from '@/types';
import { DevPlanModal, type DevPlanFormValues } from './DevPlanModal';

export interface DevPlanPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

/** 每次滚动加载的条数 */
const PAGE_SIZE = 15;

/** 安全复制文本至剪贴板 */
async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 开发计划模块工作区
 * 底层数据存储在全局数据字典「开发计划」分类下；默认展示未完成计划，支持状态切换、滚底自动分页与便捷复制正文。
 */
export const DevPlanPanel = ({ timeMode }: DevPlanPanelProps) => {
  const { message } = AntdApp.useApp();
  const isDay = timeMode === 'day';

  const [statusFilter, setStatusFilter] = useState<DevPlanStatusFilter>('pending');
  const [items, setItems] = useState<DevPlanEntryDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DevPlanEntryDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const hasMore = page < totalPages && items.length < total;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadList = useCallback(
    async (
      targetStatus: DevPlanStatusFilter,
      searchKeyword: string,
      targetPage = 1,
      append = false,
    ) => {
      const seq = append ? requestSeqRef.current : ++requestSeqRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await fetchDevPlanList({
          status: targetStatus,
          keyword: searchKeyword,
          page: targetPage,
          pageSize: PAGE_SIZE,
        });
        if (seq !== requestSeqRef.current) return;
        setPage(res.page);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setItems((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const item of res.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        message.error(formatApiErrorMessage(err));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [message],
  );

  useEffect(() => {
    void loadList(statusFilter, keyword, 1, false);
    // 仅在切换状态筛选时自动拉取；关键字搜索由回车或搜索按钮触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, loadList]);

  // 监听底部哨兵元素，滚到底部时自动加载下一页
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadList(statusFilter, keyword, page + 1, true);
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadList, statusFilter, keyword, page]);

  const handleCopyContent = async (entry: DevPlanEntryDTO) => {
    const ok = await copyTextToClipboard(entry.content);
    if (!ok) {
      message.error('复制失败，请手动选中复制');
      return;
    }
    setCopiedId(entry.id);
    message.success('已复制开发计划内容');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId((prev) => (prev === entry.id ? null : prev));
    }, 1500);
  };

  const handleToggleStatus = async (entry: DevPlanEntryDTO) => {
    const nextCompleted = !entry.isCompleted;
    setTogglingId(entry.id);
    try {
      const updated = await toggleDevPlanStatus(entry.id, nextCompleted);
      message.success(nextCompleted ? '已标记为完成' : '已移回未完成');
      // 若当前处于单状态筛选视图，切换后将记录移出当前列表并更新总数
      if (statusFilter !== 'all') {
        setItems((prev) => prev.filter((item) => item.id !== entry.id));
        setTotal((prev) => Math.max(0, prev - 1));
      } else {
        setItems((prev) =>
          prev.map((item) => (item.id === entry.id ? updated : item)),
        );
      }
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const handleOpenCreate = () => {
    setEditingEntry(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (entry: DevPlanEntryDTO) => {
    setEditingEntry(entry);
    setModalOpen(true);
  };

  const handleSubmit = async (values: DevPlanFormValues) => {
    setSubmitting(true);
    try {
      if (editingEntry) {
        await updateDevPlanEntry(editingEntry.id, values);
        message.success('开发计划已更新');
      } else {
        await createDevPlanEntry(values);
        message.success('已新增开发计划');
      }
      setModalOpen(false);
      await loadList(statusFilter, keyword, 1, false);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (entry: DevPlanEntryDTO) => {
    setDeletingId(entry.id);
    try {
      await deleteDevPlanEntry(entry.id);
      message.success('已删除开发计划');
      setItems((prev) => prev.filter((item) => item.id !== entry.id));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const cardSurface = isDay
    ? 'bg-white/80 border-slate-200/85 text-slate-800 shadow-sm hover:shadow-md'
    : 'bg-white/8 border-white/12 text-white shadow-sm hover:bg-white/12';

  const mutedText = isDay ? 'text-slate-500' : 'text-white/60';

  return (
    <div className="flex flex-col gap-4 max-w-6xl mx-auto">
      {/* 顶部工具栏：标题、平铺状态切换、关键字搜索与操作按钮 */}
      <div
        className={`rounded-2xl border p-4 backdrop-blur-md flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between ${
          isDay
            ? 'bg-white/75 border-slate-200/85'
            : 'bg-white/8 border-white/12'
        }`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-emerald-500 text-white flex items-center justify-center shadow-sm">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold leading-tight m-0">开发计划</h2>
                <Tag color="blue" className="!m-0">
                  共 {total} 条
                </Tag>
              </div>
              <p className={`text-xs m-0 mt-0.5 ${mutedText}`}>
                默认展示未完成计划，支持一键复制计划内容
              </p>
            </div>
          </div>

          {/* 固定 3 个状态选项，遵循平铺展示规范 */}
          <Radio.Group
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as DevPlanStatusFilter)}
            optionType="button"
            buttonStyle="solid"
          >
            <Radio value="pending">未完成</Radio>
            <Radio value="completed">已完成</Radio>
            <Radio value="all">全部</Radio>
          </Radio.Group>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            allowClear
            value={keyword}
            onChange={(e) => {
              const next = e.target.value;
              setKeyword(next);
              if (!next) {
                void loadList(statusFilter, '', 1, false);
              }
            }}
            onPressEnter={() => void loadList(statusFilter, keyword, 1, false)}
            prefix={<Search className="w-4 h-4 opacity-60" />}
            placeholder="搜索标题或计划内容..."
            className="w-56 sm:w-64"
          />
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={() => void loadList(statusFilter, keyword, 1, false)}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreate}
          >
            新增计划
          </Button>
        </div>
      </div>

      {/* 计划列表区域 */}
      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <Spin size="large" />
        </div>
      ) : items.length === 0 ? (
        <div
          className={`rounded-2xl border py-16 flex flex-col items-center justify-center ${
            isDay
              ? 'bg-white/70 border-slate-200/80'
              : 'bg-white/5 border-white/10'
          }`}
        >
          <Empty
            description={
              keyword.trim()
                ? `未找到包含「${keyword.trim()}」的开发计划`
                : statusFilter === 'pending'
                  ? '太棒了，当前没有未完成的开发计划'
                  : statusFilter === 'completed'
                    ? '暂无已完成的开发计划'
                    : '还没有任何开发计划，点击右上角新增吧'
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((entry) => {
            const isCopied = copiedId === entry.id;
            const isToggling = togglingId === entry.id;
            const isDeleting = deletingId === entry.id;
            return (
              <div
                key={entry.id}
                className={`rounded-2xl border p-4 transition-all ${cardSurface}`}
              >
                <div className="flex items-start gap-3">
                  {/* 快速状态勾选框 */}
                  <div className="pt-0.5 shrink-0">
                    <Tooltip title={entry.isCompleted ? '标记为未完成' : '标记为已完成'}>
                      <Checkbox
                        checked={entry.isCompleted}
                        disabled={isToggling}
                        onChange={() => void handleToggleStatus(entry)}
                      />
                    </Tooltip>
                  </div>

                  {/* 主体内容 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {entry.title ? (
                          <h3
                            className={`text-sm sm:text-base font-bold m-0 break-words ${
                              entry.isCompleted ? 'line-through opacity-65' : ''
                            }`}
                          >
                            {entry.title}
                          </h3>
                        ) : (
                          <span className={`text-xs ${mutedText}`}>无标题计划</span>
                        )}
                        <Tag
                          color={entry.isCompleted ? 'success' : 'processing'}
                          className="!m-0"
                        >
                          {entry.isCompleted ? '已完成' : '未完成'}
                        </Tag>
                      </div>

                      {/* 便捷操作栏 */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="small"
                          type={isCopied ? 'primary' : 'default'}
                          icon={
                            isCopied ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )
                          }
                          onClick={() => void handleCopyContent(entry)}
                        >
                          {isCopied ? '已复制' : '复制'}
                        </Button>
                        <Tooltip title="编辑计划">
                          <Button
                            size="small"
                            type="text"
                            icon={<Pencil className="w-4 h-4" />}
                            onClick={() => handleOpenEdit(entry)}
                          />
                        </Tooltip>
                        <Popconfirm
                          title="确认删除"
                          description="删除后无法恢复，确定删除这条开发计划吗？"
                          okText="删除"
                          cancelText="取消"
                          okButtonProps={{ danger: true, loading: isDeleting }}
                          onConfirm={() => void handleDelete(entry)}
                        >
                          <Tooltip title="删除计划">
                            <Button
                              size="small"
                              type="text"
                              danger
                              loading={isDeleting}
                              icon={<Trash2 className="w-4 h-4" />}
                            />
                          </Tooltip>
                        </Popconfirm>
                      </div>
                    </div>

                    <div
                      className={`text-sm leading-relaxed whitespace-pre-wrap break-words rounded-xl px-3 py-2.5 ${
                        isDay
                          ? 'bg-slate-50/90 text-slate-700'
                          : 'bg-black/20 text-white/90'
                      } ${entry.isCompleted ? 'opacity-75' : ''}`}
                    >
                      {entry.content}
                    </div>

                    <div
                      className={`mt-2 flex flex-wrap items-center justify-between gap-2 text-xs ${mutedText}`}
                    >
                      <span>字数：{entry.content.length}</span>
                      <span>
                        更新于 {dayjs(entry.updatedAt).format('YYYY-MM-DD HH:mm')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* 底部自动加载哨兵与提示 */}
          <div ref={sentinelRef} className="py-4 flex items-center justify-center">
            {loadingMore ? (
              <div className="flex items-center gap-2 text-xs opacity-75">
                <Spin size="small" />
                <span>正在加载下一页...</span>
              </div>
            ) : hasMore ? (
              <Button
                size="small"
                type="link"
                onClick={() => void loadList(statusFilter, keyword, page + 1, true)}
              >
                继续加载更多
              </Button>
            ) : (
              <span className={`text-xs ${mutedText}`}>已加载全部 {total} 条计划</span>
            )}
          </div>
        </div>
      )}

      <DevPlanModal
        open={modalOpen}
        editingEntry={editingEntry}
        submitting={submitting}
        onCancel={() => setModalOpen(false)}
        onSubmit={handleSubmit}
      />
    </div>
  );
};
