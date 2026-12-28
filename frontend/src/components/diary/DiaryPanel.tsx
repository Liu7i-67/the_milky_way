import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as AntdApp, Button, Empty, Input, Popconfirm, Spin, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  createDiary,
  deleteDiary,
  fetchDiariesByMonth,
  updateDiary,
  type DiaryEntryDTO,
} from '@/api/diary';
import { formatApiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/stores/useAuthStore';
import type { TimeMode } from '@/types';

export interface DiaryPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

/** 星期表头（周一至周日） */
const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

/** 本地草稿自动保存间隔（毫秒） */
const DRAFT_AUTOSAVE_INTERVAL_MS = 5000;

/** 单个用户最多保留的本地日记草稿日期数量 */
const MAX_DIARY_DRAFT_COUNT = 3;

/** 本地草稿缓存数据结构 */
interface DiaryDraft {
  /** 草稿标题 */
  title: string;
  /** 草稿正文内容 */
  content: string;
  /** 暂存时间（ISO 8601 字符串） */
  savedAt: string;
}

/** 构造指定用户的本地日记草稿缓存前缀 */
function getDiaryDraftPrefix(userId: string | undefined): string {
  return `the_milky_way:diary_draft:${userId ?? 'anonymous'}:`;
}

/** 构造按用户与日期隔离的 localStorage 缓存键 */
function getDiaryDraftKey(userId: string | undefined, date: string): string {
  return `${getDiaryDraftPrefix(userId)}${date}`;
}

/** 安全读取指定日期的本地日记草稿 */
function readDiaryDraft(userId: string | undefined, date: string): DiaryDraft | null {
  try {
    const raw = window.localStorage.getItem(getDiaryDraftKey(userId, date));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DiaryDraft>;
    if (typeof parsed.title !== 'string' || typeof parsed.content !== 'string') {
      return null;
    }
    if (!parsed.title.trim() && !parsed.content.trim()) {
      return null;
    }
    return {
      title: parsed.title,
      content: parsed.content,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

/** 写入指定日期的本地日记草稿（单用户最多保留 3 个日期，超出时覆盖淘汰最早的一条） */
function saveDiaryDraft(userId: string | undefined, date: string, draft: DiaryDraft): boolean {
  try {
    const prefix = getDiaryDraftPrefix(userId);
    const currentKey = getDiaryDraftKey(userId, date);
    const otherDrafts: Array<{ key: string; savedAtMs: number }> = [];

    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(prefix) || key === currentKey) continue;

      let savedAtMs = 0;
      try {
        const raw = window.localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<DiaryDraft>;
          const ts = typeof parsed.savedAt === 'string' ? Date.parse(parsed.savedAt) : NaN;
          savedAtMs = Number.isFinite(ts) ? ts : 0;
        }
      } catch {
        // 损坏或无法解析的旧缓存优先级最低，优先淘汰
        savedAtMs = 0;
      }
      otherDrafts.push({ key, savedAtMs });
    }

    if (otherDrafts.length >= MAX_DIARY_DRAFT_COUNT) {
      otherDrafts.sort((a, b) => a.savedAtMs - b.savedAtMs);
      const removeCount = otherDrafts.length - MAX_DIARY_DRAFT_COUNT + 1;
      for (let i = 0; i < removeCount; i++) {
        window.localStorage.removeItem(otherDrafts[i].key);
      }
    }

    window.localStorage.setItem(currentKey, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** 删除指定日期的本地日记草稿 */
function removeDiaryDraft(userId: string | undefined, date: string): void {
  try {
    window.localStorage.removeItem(getDiaryDraftKey(userId, date));
  } catch {
    // 忽略隐私模式或存储受限环境下的删除异常
  }
}

/** 生成指定月份的完整 6 行（42 天）或按周对齐的日历格子 */
function buildCalendarCells(month: Dayjs): Array<{ date: Dayjs; inCurrentMonth: boolean }> {
  const firstDay = month.startOf('month');
  // dayjs().day() 返回 0(周日)~6(周六)，转为周一=0 ... 周日=6
  const startOffset = (firstDay.day() + 6) % 7;
  const gridStart = firstDay.subtract(startOffset, 'day');
  const daysInMonth = month.daysInMonth();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, idx) => {
    const date = gridStart.add(idx, 'day');
    return {
      date,
      inCurrentMonth: date.isSame(month, 'month'),
    };
  });
}

/**
 * 个人日记主面板
 * - 左右布局：左侧展示当月日历并标记已写日记的日期，右侧展示并支持增删改所选日期的日记
 * - 数据存储于通用数据字典「日记」分类，仅当前登录用户可见可管理
 */
export const DiaryPanel = ({ timeMode }: DiaryPanelProps) => {
  const { message, modal } = AntdApp.useApp();
  const userId = useAuthStore((s) => s.user?.id);
  const isDay = timeMode === 'day';

  const today = useMemo(() => dayjs().startOf('day'), []);
  const [currentMonth, setCurrentMonth] = useState<Dayjs>(() => dayjs().startOf('month'));
  const [selectedDate, setSelectedDate] = useState<string>(() => dayjs().format('YYYY-MM-DD'));

  const [entries, setEntries] = useState<DiaryEntryDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 编辑态：isEditing 为 true 时右侧展示表单（新建或编辑）
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);

  // 递增请求序号，避免快速切换月份时旧响应覆盖新结果
  const reqIdRef = useRef(0);
  // 保存最新编辑内容供定时器读取，避免每次按键重置 5s 定时器
  const draftStateRef = useRef({ title: '', content: '' });
  // 当「是否回填本地草稿」弹窗尚未被用户确认时，暂停自动覆写已有缓存
  const pendingDraftPromptRef = useRef(false);

  useEffect(() => {
    draftStateRef.current = { title: draftTitle, content: draftContent };
  }, [draftTitle, draftContent]);

  // 进入编辑模式后，每 5 秒自动将当前编辑内容暂存到本地缓存
  useEffect(() => {
    if (!isEditing) {
      setLastAutoSavedAt(null);
      pendingDraftPromptRef.current = false;
      return;
    }

    const timer = window.setInterval(() => {
      if (pendingDraftPromptRef.current) return;
      const { title, content } = draftStateRef.current;
      if (!title.trim() && !content.trim()) return;
      const nowIso = new Date().toISOString();
      const saved = saveDiaryDraft(userId, selectedDate, {
        title,
        content,
        savedAt: nowIso,
      });
      if (saved) {
        setLastAutoSavedAt(dayjs(nowIso).format('HH:mm:ss'));
      }
    }, DRAFT_AUTOSAVE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isEditing, userId, selectedDate]);

  const monthKey = currentMonth.format('YYYY-MM');

  const entryMap = useMemo(() => {
    const map = new Map<string, DiaryEntryDTO>();
    for (const item of entries) {
      map.set(item.date, item);
    }
    return map;
  }, [entries]);

  const selectedEntry = entryMap.get(selectedDate) ?? null;

  const calendarCells = useMemo(() => buildCalendarCells(currentMonth), [currentMonth]);

  const loadMonthDiaries = useCallback(
    async (targetMonthKey: string) => {
      const reqId = ++reqIdRef.current;
      setLoading(true);
      try {
        const res = await fetchDiariesByMonth(targetMonthKey);
        if (reqId !== reqIdRef.current) return;
        setEntries(res.items);
      } catch (err) {
        if (reqId !== reqIdRef.current) return;
        message.error(formatApiErrorMessage(err));
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [message],
  );

  useEffect(() => {
    void loadMonthDiaries(monthKey);
  }, [monthKey, loadMonthDiaries]);

  /** 切换选中日期时退出编辑态并清空草稿 */
  const handleSelectDate = (cellDate: Dayjs) => {
    const nextDateStr = cellDate.format('YYYY-MM-DD');
    setSelectedDate(nextDateStr);
    setIsEditing(false);
    if (!cellDate.isSame(currentMonth, 'month')) {
      setCurrentMonth(cellDate.startOf('month'));
    }
  };

  /** 切换月份（上/下月） */
  const handleShiftMonth = (offset: number) => {
    const next = currentMonth.add(offset, 'month').startOf('month');
    setCurrentMonth(next);
    setIsEditing(false);
    // 若选中日期不在新月份内，自动切到新月 1 号（或若回到本月则切回今天）
    if (next.isSame(today, 'month')) {
      setSelectedDate(today.format('YYYY-MM-DD'));
    } else {
      setSelectedDate(next.format('YYYY-MM-DD'));
    }
  };

  /** 快速回到今天 */
  const handleGoToday = () => {
    setCurrentMonth(today.startOf('month'));
    setSelectedDate(today.format('YYYY-MM-DD'));
    setIsEditing(false);
  };

  /** 进入编辑模式时检测对应日期的本地缓存，如有则弹窗询问是否回填 */
  const promptRestoreDraftIfExists = useCallback(
    (date: string) => {
      const cached = readDiaryDraft(userId, date);
      if (!cached) return;

      pendingDraftPromptRef.current = true;
      const timeHint = cached.savedAt
        ? `（暂存于 ${dayjs(cached.savedAt).format('YYYY-MM-DD HH:mm:ss')}）`
        : '';

      modal.confirm({
        title: '检测到本地编辑缓存',
        content: `${dayjs(date).format('M月D日')}存在未保存的本地草稿${timeHint}，是否回填到当前编辑器？`,
        okText: '回填草稿',
        cancelText: '忽略并清除',
        onOk: () => {
          setDraftTitle(cached.title);
          setDraftContent(cached.content);
          pendingDraftPromptRef.current = false;
          message.success('已回填本地草稿');
        },
        onCancel: () => {
          removeDiaryDraft(userId, date);
          pendingDraftPromptRef.current = false;
        },
      });
    },
    [message, modal, userId],
  );

  /** 开始写新日记 */
  const handleStartCreate = () => {
    setDraftTitle('');
    setDraftContent('');
    setLastAutoSavedAt(null);
    setIsEditing(true);
    promptRestoreDraftIfExists(selectedDate);
  };

  /** 开始编辑已有日记 */
  const handleStartEdit = () => {
    if (!selectedEntry) return;
    setDraftTitle(selectedEntry.title);
    setDraftContent(selectedEntry.content);
    setLastAutoSavedAt(null);
    setIsEditing(true);
    promptRestoreDraftIfExists(selectedDate);
  };

  /** 取消编辑 */
  const handleCancelEdit = () => {
    setIsEditing(false);
    setDraftTitle('');
    setDraftContent('');
    setLastAutoSavedAt(null);
  };

  /** 保存日记（存在则更新，不存在则新建，成功后清理对应本地草稿缓存） */
  const handleSave = async () => {
    const trimmedContent = draftContent.trim();
    if (!trimmedContent) {
      message.warning('请输入日记内容');
      return;
    }

    setSaving(true);
    try {
      const trimmedTitle = draftTitle.trim();
      if (selectedEntry) {
        const updated = await updateDiary(selectedEntry.id, {
          title: trimmedTitle,
          content: trimmedContent,
        });
        setEntries((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        message.success('日记已更新');
      } else {
        const created = await createDiary({
          date: selectedDate,
          title: trimmedTitle,
          content: trimmedContent,
        });
        setEntries((prev) =>
          [...prev, created].sort((a, b) => a.date.localeCompare(b.date)),
        );
        message.success('日记已保存');
      }
      // 保存成功后清除该日期对应的本地草稿缓存
      removeDiaryDraft(userId, selectedDate);
      setLastAutoSavedAt(null);
      setIsEditing(false);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  /** 删除当前日期的日记 */
  const handleDelete = async () => {
    if (!selectedEntry) return;
    setDeleting(true);
    try {
      await deleteDiary(selectedEntry.id);
      removeDiaryDraft(userId, selectedDate);
      setEntries((prev) => prev.filter((item) => item.id !== selectedEntry.id));
      setIsEditing(false);
      message.success('日记已删除');
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const selectedDayjs = useMemo(() => dayjs(selectedDate), [selectedDate]);
  const panelCardClass = isDay
    ? 'bg-white/62 border-white/80 text-slate-800 shadow-sm'
    : 'bg-slate-900/42 border-white/14 text-slate-100 shadow-lg';
  const subtleTextClass = isDay ? 'text-slate-500' : 'text-white/60';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] xl:grid-cols-[400px_1fr] lg:grid-rows-[minmax(0,1fr)] gap-4 sm:gap-5 lg:flex-1 lg:h-full lg:min-h-0">
      {/* 左侧：当月日历 */}
      <section
        className={`flex flex-col rounded-2xl border backdrop-blur-xl p-4 sm:p-5 h-fit lg:max-h-full lg:overflow-y-auto ${panelCardClass}`}
      >
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarIcon
              className={`w-4.5 h-4.5 shrink-0 ${
                isDay ? 'text-sky-600' : 'text-sky-300'
              }`}
            />
            <h3 className="text-sm sm:text-base font-semibold truncate">
              {currentMonth.format('YYYY年 M月')}
            </h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              size="small"
              type="text"
              onClick={handleGoToday}
              className="!text-xs"
            >
              今天
            </Button>
            <Button
              size="small"
              type="text"
              icon={<ChevronLeft className="w-4 h-4" />}
              aria-label="上个月"
              onClick={() => handleShiftMonth(-1)}
            />
            <Button
              size="small"
              type="text"
              icon={<ChevronRight className="w-4 h-4" />}
              aria-label="下个月"
              onClick={() => handleShiftMonth(1)}
            />
            <Button
              size="small"
              type="text"
              icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
              aria-label="刷新当月日记"
              onClick={() => void loadMonthDiaries(monthKey)}
            />
          </div>
        </div>

        {/* 星期表头 */}
        <div className="grid grid-cols-7 gap-1 mb-1.5">
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              className={`text-center text-xs font-medium py-1 select-none ${subtleTextClass}`}
            >
              {label}
            </div>
          ))}
        </div>

        {/* 日期格子 */}
        <Spin spinning={loading}>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map(({ date, inCurrentMonth }) => {
              const dateKey = date.format('YYYY-MM-DD');
              const hasDiary = inCurrentMonth && entryMap.has(dateKey);
              const isSelected = dateKey === selectedDate;
              const isToday = date.isSame(today, 'day');

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => handleSelectDate(date)}
                  className={`relative aspect-square flex flex-col items-center justify-center rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                    isSelected
                      ? isDay
                        ? 'bg-sky-500 text-white border-sky-500 shadow-md shadow-sky-500/25'
                        : 'bg-sky-400/90 text-slate-950 border-sky-300 shadow-md shadow-sky-400/25'
                      : hasDiary
                      ? isDay
                        ? 'bg-sky-50/90 text-sky-700 border-sky-200/90 hover:bg-sky-100/90'
                        : 'bg-sky-500/20 text-sky-200 border-sky-400/35 hover:bg-sky-500/30'
                      : isToday
                      ? isDay
                        ? 'bg-white/85 text-sky-600 border-sky-300/80 hover:bg-white'
                        : 'bg-white/10 text-sky-300 border-sky-300/45 hover:bg-white/18'
                      : inCurrentMonth
                      ? isDay
                        ? 'bg-white/45 text-slate-700 border-transparent hover:bg-white/85'
                        : 'bg-white/5 text-white/85 border-transparent hover:bg-white/14'
                      : isDay
                      ? 'bg-transparent text-slate-400/70 border-transparent hover:bg-white/50'
                      : 'bg-transparent text-white/25 border-transparent hover:bg-white/8'
                  }`}
                >
                  <span>{date.date()}</span>
                  {hasDiary && (
                    <span
                      className={`absolute bottom-1.5 w-1.5 h-1.5 rounded-full ${
                        isSelected
                          ? isDay
                            ? 'bg-white'
                            : 'bg-slate-950'
                          : isDay
                          ? 'bg-sky-500'
                          : 'bg-sky-300'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </Spin>

        {/* 图例与统计 */}
        <div
          className={`flex items-center justify-between gap-2 mt-4 pt-3 border-t text-xs ${
            isDay ? 'border-slate-900/10' : 'border-white/12'
          } ${subtleTextClass}`}
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  isDay ? 'bg-sky-500' : 'bg-sky-300'
                }`}
              />
              已写日记
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full border ${
                  isDay ? 'border-sky-400 bg-white' : 'border-sky-300 bg-transparent'
                }`}
              />
              今天
            </span>
          </div>
          <span>本月已记录 {entries.length} 篇</span>
        </div>
      </section>

      {/* 右侧：日记详情与编辑区 */}
      <section
        className={`flex flex-col rounded-2xl border backdrop-blur-xl p-4 sm:p-6 min-h-[420px] lg:min-h-0 lg:h-full lg:overflow-hidden ${panelCardClass}`}
      >
        {/* 头部：所选日期与操作按钮 */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b shrink-0 ${
            isDay ? 'border-slate-900/10' : 'border-white/12'
          }`}
        >
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <h3 className="text-base sm:text-lg font-bold tracking-tight">
              {selectedDayjs.format('YYYY年M月D日')}
            </h3>
            <span className={`text-xs sm:text-sm ${subtleTextClass}`}>
              {selectedDayjs.format('dddd')}
            </span>
            {selectedEntry ? (
              <Tag color="blue" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                已记录
              </Tag>
            ) : (
              <Tag color="default" variant="filled" className="!m-0 !rounded-full !text-[11px]">
                未写日记
              </Tag>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isEditing ? (
              <>
                <Button
                  icon={<X className="w-4 h-4" />}
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  取消
                </Button>
                <Button
                  type="primary"
                  icon={<Save className="w-4 h-4" />}
                  loading={saving}
                  onClick={() => void handleSave()}
                >
                  保存日记
                </Button>
              </>
            ) : selectedEntry ? (
              <>
                <Button
                  icon={<Edit3 className="w-4 h-4" />}
                  onClick={handleStartEdit}
                >
                  编辑
                </Button>
                <Popconfirm
                  title="确定删除这篇日记吗？"
                  description="删除后无法恢复，请确认。"
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true, loading: deleting }}
                  onConfirm={() => void handleDelete()}
                >
                  <Button
                    danger
                    icon={<Trash2 className="w-4 h-4" />}
                    loading={deleting}
                  >
                    删除
                  </Button>
                </Popconfirm>
              </>
            ) : (
              <Button
                type="primary"
                icon={<Plus className="w-4 h-4" />}
                onClick={handleStartCreate}
              >
                写日记
              </Button>
            )}
          </div>
        </div>

        {/* 主体区域 */}
        <div className="flex-1 flex flex-col pt-4 min-h-0">
          {isEditing ? (
            <div className="flex-1 min-h-0 flex flex-col gap-3">
              <Input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="标题（可选，例如：晴朗的周末）"
                maxLength={200}
                size="large"
                allowClear
                className="shrink-0"
              />
              {/* 预留底部空间避免字数统计与自动暂存提示重叠，桌面端由文本域内部滚动 */}
              <div className="flex-1 min-h-[260px] lg:min-h-0 flex flex-col pb-6">
                <Input.TextArea
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="写下今天发生的事、想法或心情..."
                  maxLength={50000}
                  showCount
                  className="!text-sm sm:!text-base !leading-relaxed flex-1 min-h-0 !flex !flex-col"
                  styles={{
                    textarea: {
                      flex: 1,
                      minHeight: 0,
                      height: '100%',
                      resize: 'none',
                      overflowY: 'auto',
                    },
                  }}
                />
              </div>
              <div className={`shrink-0 text-xs flex items-center justify-between gap-2 ${subtleTextClass}`}>
                <span>编辑期间每 5 秒自动暂存至本地缓存</span>
                {lastAutoSavedAt && <span>上次暂存：{lastAutoSavedAt}</span>}
              </div>
            </div>
          ) : selectedEntry ? (
            <div className="flex-1 min-h-0 flex flex-col gap-4">
              {/* 仅正文区域滚动，日期标题栏与底部统计栏保持固定 */}
              <div className="flex-1 min-h-0 lg:overflow-y-auto pr-1 space-y-4">
                {selectedEntry.title && (
                  <h4 className="text-lg sm:text-xl font-semibold tracking-tight">
                    {selectedEntry.title}
                  </h4>
                )}
                <div className="whitespace-pre-wrap break-words text-sm sm:text-base leading-7 sm:leading-8 opacity-92">
                  {selectedEntry.content}
                </div>
              </div>
              <div
                className={`pt-3 border-t shrink-0 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  isDay ? 'border-slate-900/8' : 'border-white/10'
                } ${subtleTextClass}`}
              >
                <span>字数：{selectedEntry.content.length}</span>
                <span>
                  最后更新：{dayjs(selectedEntry.updatedAt).format('YYYY-MM-DD HH:mm')}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-12">
              <Empty description={`${selectedDayjs.format('M月D日')} 还没有写日记`}>
                <Button
                  type="primary"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={handleStartCreate}
                >
                  开始写这一天的日记
                </Button>
              </Empty>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
