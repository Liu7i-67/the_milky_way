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
import type { TimeMode } from '@/types';

export interface DiaryPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

/** 星期表头（周一至周日） */
const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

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
  const { message } = AntdApp.useApp();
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

  // 递增请求序号，避免快速切换月份时旧响应覆盖新结果
  const reqIdRef = useRef(0);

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

  /** 开始写新日记 */
  const handleStartCreate = () => {
    setDraftTitle('');
    setDraftContent('');
    setIsEditing(true);
  };

  /** 开始编辑已有日记 */
  const handleStartEdit = () => {
    if (!selectedEntry) return;
    setDraftTitle(selectedEntry.title);
    setDraftContent(selectedEntry.content);
    setIsEditing(true);
  };

  /** 取消编辑 */
  const handleCancelEdit = () => {
    setIsEditing(false);
    setDraftTitle('');
    setDraftContent('');
  };

  /** 保存日记（存在则更新，不存在则新建） */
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
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] xl:grid-cols-[400px_1fr] gap-4 sm:gap-5 min-h-[calc(100vh-140px)]">
      {/* 左侧：当月日历 */}
      <section
        className={`flex flex-col rounded-2xl border backdrop-blur-xl p-4 sm:p-5 h-fit lg:sticky lg:top-0 ${panelCardClass}`}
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
        className={`flex flex-col rounded-2xl border backdrop-blur-xl p-4 sm:p-6 min-h-[420px] ${panelCardClass}`}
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
            <div className="flex-1 flex flex-col gap-3">
              <Input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="标题（可选，例如：晴朗的周末）"
                maxLength={200}
                size="large"
                allowClear
              />
              <Input.TextArea
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                placeholder="写下今天发生的事、想法或心情..."
                maxLength={50000}
                showCount
                autoSize={{ minRows: 12, maxRows: 28 }}
                className="!text-sm sm:!text-base !leading-relaxed flex-1"
              />
            </div>
          ) : selectedEntry ? (
            <div className="flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-4">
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
                className={`pt-3 border-t text-xs flex flex-wrap items-center justify-between gap-2 ${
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
