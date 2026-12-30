import { useCallback, useEffect, useRef, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Empty,
  Input,
  Popconfirm,
  Spin,
  Tag,
  Tooltip,
} from 'antd';
import dayjs from 'dayjs';
import {
  ClipboardCopy,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeySquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createPasswordBookEntry,
  deletePasswordBookEntry,
  fetchPasswordBookList,
  promotePasswordBookEntry,
  updatePasswordBookEntry,
  type PasswordBookEntryDTO,
} from '@/api/passwordBook';
import { formatApiErrorMessage } from '@/api/client';
import type { TimeMode } from '@/types';
import {
  PasswordBookModal,
  type PasswordBookFormValues,
} from './PasswordBookModal';

export interface PasswordBookPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

/** 密码隐藏态统一省略号占位 */
const MASKED_PASSWORD = '••••••••';

/** 每次滚动加载的条数 */
const PAGE_SIZE = 12;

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

/** 为登录地址补充协议前缀以便新标签页打开 */
function normalizeLoginUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) return null;
  return `https://${trimmed}`;
}

/** 格式化单条密码本完整内容，供一键复制使用 */
function formatEntryForCopyAll(entry: PasswordBookEntryDTO): string {
  const lines = [
    `名称：${entry.name}`,
    `账号：${entry.account}`,
    `密码：${entry.password}`,
  ];
  if (entry.loginUrl.trim()) {
    lines.push(`登录地址：${entry.loginUrl.trim()}`);
  }
  if (entry.remark.trim()) {
    lines.push(`备注：${entry.remark.trim()}`);
  }
  return lines.join('\n');
}

/**
 * 个人密码本模块工作区
 * 数据存储在全局数据字典「密码本」分类下，严格绑定当前登录用户，无需传入家庭 ID。
 */
export const PasswordBookPanel = ({ timeMode }: PasswordBookPanelProps) => {
  const { message } = AntdApp.useApp();
  const isDay = timeMode === 'day';

  const [items, setItems] = useState<PasswordBookEntryDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PasswordBookEntryDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);
  const hasMore = page < totalPages && items.length < total;

  const loadList = useCallback(
    async (searchKeyword: string, targetPage = 1, append = false) => {
      const seq = append ? requestSeqRef.current : ++requestSeqRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await fetchPasswordBookList(searchKeyword, targetPage, PAGE_SIZE);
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

  // 搜索关键字变化时防抖重新加载第一页
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList(keyword, 1, false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword, loadList]);

  // 滚动到底部自动加载下一页（使用 IntersectionObserver 兼容外层滚动容器）
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          void loadList(keyword, page + 1, true);
        }
      },
      { root: null, rootMargin: '0px 0px 200px 0px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, keyword, page, loadList]);

  const handleCopy = async (entryId: string, label: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      message.success(`已复制${label}`);
      // 静默更新后端排序将其置顶，不立即触发列表刷新
      void promotePasswordBookEntry(entryId).catch(() => {
        // 排序更新失败不影响复制成功体验
      });
    } else {
      message.error(`复制${label}失败，请手动复制`);
    }
  };

  const toggleRevealPassword = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const openCreateModal = () => {
    setEditingEntry(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: PasswordBookEntryDTO) => {
    setEditingEntry(entry);
    setModalOpen(true);
  };

  const handleSubmit = async (values: PasswordBookFormValues) => {
    setSubmitting(true);
    try {
      if (editingEntry) {
        const updated = await updatePasswordBookEntry(editingEntry.id, {
          name: values.name.trim(),
          account: values.account.trim(),
          password: values.password,
          loginUrl: values.loginUrl?.trim() ?? '',
          remark: values.remark?.trim() ?? '',
        });
        setItems((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        message.success('密码记录已更新');
      } else {
        await createPasswordBookEntry({
          name: values.name.trim(),
          account: values.account.trim(),
          password: values.password,
          loginUrl: values.loginUrl?.trim() ?? '',
          remark: values.remark?.trim() ?? '',
        });
        message.success('已新增密码记录');
        await loadList(keyword, 1, false);
      }
      setModalOpen(false);
      setEditingEntry(null);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deletePasswordBookEntry(id);
      setRevealedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      const remainingCount = items.filter((item) => item.id !== id).length;
      const nextTotal = Math.max(0, total - 1);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal(nextTotal);
      message.success('已删除密码记录');
      if (remainingCount === 0 && nextTotal > 0) {
        await loadList(keyword, 1, false);
      }
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const cardClass = isDay
    ? 'bg-white/75 border-slate-200/80 shadow-sm hover:shadow-md'
    : 'bg-slate-900/50 border-white/12 shadow-sm hover:border-white/25';

  const labelClass = isDay ? 'text-slate-500' : 'text-white/55';
  const valueClass = isDay ? 'text-slate-800' : 'text-white/92';
  const subtleBoxClass = isDay
    ? 'bg-slate-50/90 border-slate-200/70'
    : 'bg-white/5 border-white/10';

  return (
    <div className="flex flex-col gap-4 w-full max-w-7xl mx-auto">
      {/* 顶部工具栏 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border backdrop-blur-md ${
          isDay
            ? 'bg-white/70 border-white/80 shadow-sm'
            : 'bg-slate-900/45 border-white/12'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
          <Input
            allowClear
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            prefix={<Search className="w-4 h-4 opacity-60" />}
            placeholder="搜索名称、账号、登录地址或备注..."
            className="max-w-md"
          />
          <Tag
            color={isDay ? 'geekblue' : 'blue'}
            variant="filled"
            className="!m-0 !rounded-full hidden sm:inline-flex items-center gap-1 shrink-0"
          >
            <KeySquare className="w-3 h-3" />
            共 {total} 条
          </Tag>
        </div>

        <div className="flex items-center gap-2">
          <Button
            icon={<RefreshCw className="w-4 h-4" />}
            loading={loading}
            onClick={() => void loadList(keyword, 1, false)}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
          >
            新增密码
          </Button>
        </div>
      </div>

      {/* 列表主体 */}
      <Spin spinning={loading}>
        {items.length === 0 ? (
          <div
            className={`rounded-2xl border py-16 flex flex-col items-center justify-center ${
              isDay
                ? 'bg-white/55 border-white/75'
                : 'bg-slate-900/35 border-white/10'
            }`}
          >
            <Empty
              description={
                keyword.trim()
                  ? `未找到匹配「${keyword.trim()}」的密码记录`
                  : '还没有保存任何密码，点击右上角「新增密码」开始记录'
              }
            >
              {!keyword.trim() && (
                <Button
                  type="primary"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={openCreateModal}
                >
                  新增第一条密码
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {items.map((entry) => {
              const isRevealed = revealedIds.has(entry.id);
              const safeUrl = normalizeLoginUrl(entry.loginUrl);

              return (
                <article
                  key={entry.id}
                  className={`flex flex-col gap-3 p-4 rounded-2xl border backdrop-blur-md transition-all duration-200 ${cardClass}`}
                >
                  {/* 头部：名称 + 复制名称 + 编辑/删除 */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3
                        className={`text-base font-semibold truncate ${valueClass}`}
                        title={entry.name}
                      >
                        {entry.name}
                      </h3>
                      <Tooltip title="复制名称">
                        <Button
                          type="text"
                          size="small"
                          aria-label={`复制名称 ${entry.name}`}
                          className="!px-1.5 shrink-0"
                          icon={<Copy className="w-3.5 h-3.5" />}
                          onClick={() => void handleCopy(entry.id, '名称', entry.name)}
                        />
                      </Tooltip>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <Tooltip title="编辑">
                        <Button
                          type="text"
                          size="small"
                          aria-label="编辑密码记录"
                          icon={<Pencil className="w-3.5 h-3.5" />}
                          onClick={() => openEditModal(entry)}
                        />
                      </Tooltip>
                      <Popconfirm
                        title="确认删除该密码记录？"
                        description="删除后无法恢复"
                        okText="确认删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => void handleDelete(entry.id)}
                      >
                        <Tooltip title="删除">
                          <Button
                            type="text"
                            danger
                            size="small"
                            aria-label="删除密码记录"
                            loading={deletingId === entry.id}
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                          />
                        </Tooltip>
                      </Popconfirm>
                    </div>
                  </div>

                  {/* 账号行 */}
                  <div
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${subtleBoxClass}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[11px] leading-tight ${labelClass}`}>账号</div>
                      <div
                        className={`text-sm font-medium truncate mt-0.5 ${valueClass}`}
                        title={entry.account}
                      >
                        {entry.account}
                      </div>
                    </div>
                    <Tooltip title="复制账号">
                      <Button
                        type="text"
                        size="small"
                        aria-label="复制账号"
                        icon={<Copy className="w-3.5 h-3.5" />}
                        onClick={() => void handleCopy(entry.id, '账号', entry.account)}
                      />
                    </Tooltip>
                  </div>

                  {/* 密码行（默认省略号隐藏，支持切换显示与便捷复制） */}
                  <div
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${subtleBoxClass}`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[11px] leading-tight ${labelClass}`}>密码</div>
                      <div
                        className={`text-sm mt-0.5 truncate ${
                          isRevealed ? 'font-mono break-all' : 'tracking-widest select-none'
                        } ${valueClass}`}
                      >
                        {isRevealed ? entry.password : MASKED_PASSWORD}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Tooltip title={isRevealed ? '隐藏密码' : '显示密码'}>
                        <Button
                          type="text"
                          size="small"
                          aria-label={isRevealed ? '隐藏密码' : '显示密码'}
                          icon={
                            isRevealed ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )
                          }
                          onClick={() => toggleRevealPassword(entry.id)}
                        />
                      </Tooltip>
                      <Tooltip title="复制密码">
                        <Button
                          type="text"
                          size="small"
                          aria-label="复制密码"
                          icon={<Copy className="w-3.5 h-3.5" />}
                          onClick={() => void handleCopy(entry.id, '密码', entry.password)}
                        />
                      </Tooltip>
                    </div>
                  </div>

                  {/* 登录地址（可选） */}
                  {entry.loginUrl && (
                    <div className="flex items-center gap-1.5 text-xs min-w-0">
                      <span className={`shrink-0 ${labelClass}`}>地址：</span>
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-500 hover:text-sky-600 truncate"
                          title={entry.loginUrl}
                        >
                          <span className="truncate">{entry.loginUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className={`truncate ${valueClass}`} title={entry.loginUrl}>
                          {entry.loginUrl}
                        </span>
                      )}
                    </div>
                  )}

                  {/* 备注（可选） */}
                  {entry.remark && (
                    <p
                      className={`text-xs leading-relaxed line-clamp-2 m-0 ${
                        isDay ? 'text-slate-600' : 'text-white/70'
                      }`}
                      title={entry.remark}
                    >
                      备注：{entry.remark}
                    </p>
                  )}

                  {/* 底部更新时间 + 一键复制全部 */}
                  <div className="flex items-center justify-between gap-2 mt-auto pt-1">
                    <span className={`text-[11px] ${labelClass}`}>
                      更新于 {dayjs(entry.updatedAt).format('YYYY-MM-DD HH:mm')}
                    </span>
                    <Tooltip title="将名称、账号、密码（及地址、备注）一起复制">
                      <Button
                        type="default"
                        size="small"
                        className="!text-xs inline-flex items-center gap-1"
                        icon={<ClipboardCopy className="w-3.5 h-3.5" />}
                        onClick={() =>
                          void handleCopy(
                            entry.id,
                            '全部内容',
                            formatEntryForCopyAll(entry),
                          )
                        }
                      >
                        复制全部
                      </Button>
                    </Tooltip>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Spin>

      {/* 底部无限滚动哨兵与加载状态 */}
      {items.length > 0 && (
        <div
          ref={sentinelRef}
          className={`flex items-center justify-center gap-2 py-3 text-xs ${labelClass}`}
        >
          {loadingMore ? (
            <>
              <Spin size="small" />
              <span>正在加载更多...</span>
            </>
          ) : hasMore ? (
            <span>
              向下滚动自动加载更多（已显示 {items.length}/{total}）
            </span>
          ) : (
            <span>已显示全部 {total} 条</span>
          )}
        </div>
      )}

      <PasswordBookModal
        open={modalOpen}
        editingEntry={editingEntry}
        submitting={submitting}
        onCancel={() => {
          setModalOpen(false);
          setEditingEntry(null);
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
};
