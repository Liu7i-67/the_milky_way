import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App as AntdApp,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Spin,
  Tag,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  ArrowLeft,
  Calendar,
  Edit3,
  Gift,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatApiErrorMessage } from '@/api/client';
import {
  GIFT_DIRECTION_OPTIONS,
  GIFT_EVENT_LABEL_MAP,
  GIFT_EVENT_OPTIONS,
  createGiftContact,
  createGiftRecord,
  deleteGiftContact,
  deleteGiftRecord,
  fetchGiftContacts,
  fetchGiftRecords,
  updateGiftContact,
  updateGiftRecord,
  type GiftContactDTO,
  type GiftContactsSummaryDTO,
  type GiftDirection,
  type GiftEvent,
  type GiftRecordDTO,
} from '@/api/giftLedger';
import { useAuthStore } from '@/stores/useAuthStore';
import type { TimeMode } from '@/types';

export interface GiftLedgerPanelProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
}

const EMPTY_SUMMARY: GiftContactsSummaryDTO = {
  contactCount: 0,
  recordCount: 0,
  totalReceived: 0,
  totalGiven: 0,
  netAmount: 0,
};

/** 格式化金额（最多保留两位小数，无多余 .00） */
function formatAmount(value: number): string {
  const abs = Math.abs(value);
  return Number.isInteger(abs) ? abs.toLocaleString('zh-CN') : abs.toFixed(2);
}

/** 根据净额正负返回显示文本与颜色样式 */
function getNetBalanceStyle(net: number, isDay: boolean) {
  if (net > 0) {
    return {
      text: `+¥${formatAmount(net)}`,
      label: '净收到',
      className: isDay ? 'text-emerald-600' : 'text-emerald-400',
      badgeClass: isDay
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
    };
  }
  if (net < 0) {
    return {
      text: `-¥${formatAmount(net)}`,
      label: '净送出',
      className: isDay ? 'text-rose-600' : 'text-rose-400',
      badgeClass: isDay
        ? 'bg-rose-50 text-rose-700 border-rose-200/80'
        : 'bg-rose-500/15 text-rose-300 border-rose-400/25',
    };
  }
  return {
    text: '¥0',
    label: '两清',
    className: isDay ? 'text-slate-500' : 'text-white/60',
    badgeClass: isDay
      ? 'bg-slate-100 text-slate-600 border-slate-200'
      : 'bg-white/10 text-white/65 border-white/15',
  };
}

/**
 * 礼记（人情往来）工作区面板
 * - 默认视图：格子展示所有联系人名称及往来净金额（正负分色）
 * - 详情视图：点击任意联系人后，左侧展示联系人信息，右侧展示人情来往明细与增删改查
 */
export const GiftLedgerPanel = ({ timeMode }: GiftLedgerPanelProps) => {
  const { message } = AntdApp.useApp();
  const isDay = timeMode === 'day';

  const families = useAuthStore((s) => s.families);
  const currentFamilyId = useAuthStore((s) => s.currentFamilyId);
  const activeFamilyId = useMemo(
    () => families.find((f) => f.id === currentFamilyId)?.id ?? families[0]?.id ?? null,
    [families, currentFamilyId],
  );
  const activeFamily = useMemo(
    () => families.find((f) => f.id === activeFamilyId) ?? null,
    [families, activeFamilyId],
  );

  // 联系人列表与汇总
  const [contacts, setContacts] = useState<GiftContactDTO[]>([]);
  const [summary, setSummary] = useState<GiftContactsSummaryDTO>(EMPTY_SUMMARY);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactKeyword, setContactKeyword] = useState('');

  // 当前选中的联系人（null 表示处于联系人格子总览视图）
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId],
  );

  // 右侧往来明细与筛选条件
  const [records, setRecords] = useState<GiftRecordDTO[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [filterDirection, setFilterDirection] = useState<GiftDirection | 'all'>('all');
  const [filterEvent, setFilterEvent] = useState<GiftEvent | 'all'>('all');
  const [filterKeyword, setFilterKeyword] = useState('');
  const [filterDateRange, setFilterDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  // 联系人弹窗状态
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<GiftContactDTO | null>(null);
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactForm] = Form.useForm<{
    name: string;
    phone?: string;
    relation?: string;
    remark?: string;
  }>();

  // 往来记录弹窗状态
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GiftRecordDTO | null>(null);
  const [recordSubmitting, setRecordSubmitting] = useState(false);
  const [recordForm] = Form.useForm<{
    contactId: string;
    amount: number;
    date: Dayjs;
    direction: GiftDirection;
    event: GiftEvent;
    remark?: string;
  }>();

  // 切换家庭时重置选中联系人与筛选状态
  useEffect(() => {
    setSelectedContactId(null);
    setFilterDirection('all');
    setFilterEvent('all');
    setFilterKeyword('');
    setFilterDateRange(null);
  }, [activeFamilyId]);

  // 加载家庭联系人列表及净差额汇总
  const loadContacts = useCallback(async () => {
    if (!activeFamilyId) {
      setContacts([]);
      setSummary(EMPTY_SUMMARY);
      return;
    }
    setContactsLoading(true);
    try {
      const res = await fetchGiftContacts(activeFamilyId, contactKeyword);
      setContacts(res.items);
      setSummary(res.summary);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setContactsLoading(false);
    }
  }, [activeFamilyId, contactKeyword, message]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  // 加载当前选中联系人的往来记录
  const loadRecords = useCallback(async () => {
    if (!activeFamilyId || !selectedContactId) {
      setRecords([]);
      return;
    }
    setRecordsLoading(true);
    try {
      const res = await fetchGiftRecords({
        familyId: activeFamilyId,
        contactId: selectedContactId,
        direction: filterDirection === 'all' ? undefined : filterDirection,
        event: filterEvent === 'all' ? undefined : filterEvent,
        startDate: filterDateRange?.[0]?.format('YYYY-MM-DD'),
        endDate: filterDateRange?.[1]?.format('YYYY-MM-DD'),
        keyword: filterKeyword || undefined,
      });
      setRecords(res.items);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setRecordsLoading(false);
    }
  }, [
    activeFamilyId,
    selectedContactId,
    filterDirection,
    filterEvent,
    filterDateRange,
    filterKeyword,
    message,
  ]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  // 打开新建/编辑联系人弹窗
  const openCreateContactModal = () => {
    setEditingContact(null);
    contactForm.resetFields();
    setContactModalOpen(true);
  };

  const openEditContactModal = (contact: GiftContactDTO) => {
    setEditingContact(contact);
    contactForm.setFieldsValue({
      name: contact.name,
      phone: contact.phone,
      relation: contact.relation,
      remark: contact.remark,
    });
    setContactModalOpen(true);
  };

  const handleSubmitContact = async () => {
    if (!activeFamilyId) return;
    try {
      const values = await contactForm.validateFields();
      setContactSubmitting(true);
      if (editingContact) {
        await updateGiftContact(editingContact.id, {
          familyId: activeFamilyId,
          name: values.name.trim(),
          phone: (values.phone ?? '').trim(),
          relation: (values.relation ?? '').trim(),
          remark: (values.remark ?? '').trim(),
        });
        message.success('联系人已更新');
      } else {
        await createGiftContact({
          familyId: activeFamilyId,
          name: values.name.trim(),
          phone: (values.phone ?? '').trim(),
          relation: (values.relation ?? '').trim(),
          remark: (values.remark ?? '').trim(),
        });
        message.success('联系人已新增');
      }
      setContactModalOpen(false);
      await loadContacts();
      if (selectedContactId) {
        await loadRecords();
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(formatApiErrorMessage(err));
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleDeleteContact = async (contact: GiftContactDTO) => {
    if (!activeFamilyId) return;
    try {
      await deleteGiftContact(contact.id, activeFamilyId);
      message.success(`已删除联系人「${contact.name}」`);
      if (selectedContactId === contact.id) {
        setSelectedContactId(null);
        setRecords([]);
      }
      await loadContacts();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  // 打开新增/编辑往来记录弹窗
  const openCreateRecordModal = (presetContactId?: string) => {
    if (contacts.length === 0) {
      message.info('请先添加一个联系人');
      openCreateContactModal();
      return;
    }
    setEditingRecord(null);
    recordForm.setFieldsValue({
      contactId: presetContactId ?? selectedContactId ?? undefined,
      amount: undefined,
      date: dayjs(),
      direction: 'received',
      event: 'wedding',
      remark: '',
    });
    setRecordModalOpen(true);
  };

  const openEditRecordModal = (record: GiftRecordDTO) => {
    setEditingRecord(record);
    recordForm.setFieldsValue({
      contactId: record.contactId,
      amount: record.amount,
      date: dayjs(record.date),
      direction: record.direction,
      event: record.event,
      remark: record.remark,
    });
    setRecordModalOpen(true);
  };

  const handleSubmitRecord = async () => {
    if (!activeFamilyId) return;
    try {
      const values = await recordForm.validateFields();
      setRecordSubmitting(true);
      const payload = {
        familyId: activeFamilyId,
        contactId: values.contactId,
        amount: Number(values.amount),
        date: values.date.format('YYYY-MM-DD'),
        direction: values.direction,
        event: values.event,
        remark: (values.remark ?? '').trim(),
      };
      if (editingRecord) {
        await updateGiftRecord(editingRecord.id, payload);
        message.success('往来记录已更新');
      } else {
        await createGiftRecord(payload);
        message.success('往来记录已新增');
      }
      setRecordModalOpen(false);
      await Promise.all([loadContacts(), selectedContactId ? loadRecords() : Promise.resolve()]);
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(formatApiErrorMessage(err));
    } finally {
      setRecordSubmitting(false);
    }
  };

  const handleDeleteRecord = async (record: GiftRecordDTO) => {
    if (!activeFamilyId) return;
    try {
      await deleteGiftRecord(record.id, activeFamilyId);
      message.success('记录已删除');
      await Promise.all([loadContacts(), loadRecords()]);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const contactOptions = useMemo(
    () =>
      contacts.map((c) => ({
        value: c.id,
        label: c.relation ? `${c.name}（${c.relation}）` : c.name,
      })),
    [contacts],
  );

  // 表面样式令牌
  const cardClass = isDay
    ? 'bg-white/68 border-white/85 shadow-sm'
    : 'bg-slate-900/45 border-white/12 shadow-md';

  if (!activeFamilyId) {
    return (
      <div className="h-full min-h-[320px] flex items-center justify-center">
        <Empty description="当前账号尚未加入任何家庭，请先在「家庭管理」中创建或加入家庭后再使用礼记" />
      </div>
    );
  }

  const netStyle = getNetBalanceStyle(summary.netAmount, isDay);

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      {/* 顶部工具栏与汇总信息 */}
      <div
        className={`rounded-2xl border backdrop-blur-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${cardClass}`}
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-400 to-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">
                {activeFamily?.name ?? '当前家庭'} · 礼记
              </div>
              <div className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/60'}`}>
                共 {summary.contactCount} 位联系人 · {summary.recordCount} 笔往来
              </div>
            </div>
          </div>

          <div
            className={`hidden sm:block w-px h-7 ${isDay ? 'bg-slate-900/10' : 'bg-white/15'}`}
          />

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-full border ${
                isDay
                  ? 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
              }`}
            >
              收到 ¥{formatAmount(summary.totalReceived)}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full border ${
                isDay
                  ? 'bg-rose-50/90 text-rose-700 border-rose-200/80'
                  : 'bg-rose-500/15 text-rose-300 border-rose-400/25'
              }`}
            >
              送出 ¥{formatAmount(summary.totalGiven)}
            </span>
            <span className={`px-2.5 py-1 rounded-full border font-semibold ${netStyle.badgeClass}`}>
              净额 {netStyle.text}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!selectedContact && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs ${
                isDay
                  ? 'bg-white/80 border-slate-200 text-slate-800'
                  : 'bg-white/10 border-white/15 text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
              <input
                type="text"
                value={contactKeyword}
                onChange={(e) => setContactKeyword(e.target.value)}
                placeholder="搜索联系人/电话/关系..."
                className="w-36 sm:w-44 bg-transparent outline-none placeholder:text-current/50"
              />
              {contactKeyword && (
                <button
                  type="button"
                  onClick={() => setContactKeyword('')}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label="清空联系人搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <Button
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => {
              void loadContacts();
              if (selectedContactId) void loadRecords();
            }}
          >
            刷新
          </Button>
          <Button icon={<UserPlus className="w-3.5 h-3.5" />} onClick={openCreateContactModal}>
            新增联系人
          </Button>
          <Button
            type="primary"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => openCreateRecordModal(selectedContactId ?? undefined)}
          >
            新增记录
          </Button>
        </div>
      </div>

      {/* 主体区域：联系人格子视图 vs 左信息右明细详情视图 */}
      {!selectedContact ? (
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
          <Spin spinning={contactsLoading}>
            {contacts.length === 0 ? (
              <div
                className={`rounded-2xl border backdrop-blur-xl min-h-[300px] flex flex-col items-center justify-center gap-3 p-8 ${cardClass}`}
              >
                <Empty
                  description={
                    contactKeyword.trim()
                      ? `未找到匹配「${contactKeyword.trim()}」的联系人`
                      : '暂无联系人，先添加一个联系人开始记录人情往来吧'
                  }
                />
                {!contactKeyword.trim() && (
                  <Button
                    type="primary"
                    icon={<UserPlus className="w-4 h-4" />}
                    onClick={openCreateContactModal}
                  >
                    新增第一个联系人
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {contacts.map((contact) => {
                  const style = getNetBalanceStyle(contact.netAmount, isDay);
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => {
                        setSelectedContactId(contact.id);
                        setFilterDirection('all');
                        setFilterEvent('all');
                        setFilterKeyword('');
                        setFilterDateRange(null);
                      }}
                      className={`group rounded-2xl border backdrop-blur-xl p-4 text-left transition-all duration-200 cursor-pointer hover:-translate-y-0.5 hover:shadow-lg flex flex-col gap-2.5 ${cardClass} ${
                        isDay ? 'hover:bg-white/90 hover:border-sky-300/80' : 'hover:bg-slate-800/70 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-400/90 to-amber-500/90 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm">
                          {contact.name.slice(0, 1)}
                        </div>
                        {contact.relation && (
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full border truncate max-w-[78px] ${
                              isDay
                                ? 'bg-slate-100/90 text-slate-600 border-slate-200/80'
                                : 'bg-white/10 text-white/75 border-white/15'
                            }`}
                          >
                            {contact.relation}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                          {contact.name}
                        </div>
                        <div className={`text-xl font-extrabold tracking-tight mt-0.5 ${style.className}`}>
                          {style.text}
                        </div>
                      </div>

                      <div
                        className={`text-[11px] flex items-center justify-between pt-1.5 border-t ${
                          isDay
                            ? 'border-slate-900/8 text-slate-500'
                            : 'border-white/10 text-white/55'
                        }`}
                      >
                        <span className="truncate">
                          收{formatAmount(contact.totalReceived)} · 送{formatAmount(contact.totalGiven)}
                        </span>
                        <span className="shrink-0 ml-1">{contact.recordCount}笔</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Spin>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
          {/* 左侧：联系人信息卡片 */}
          <aside
            className={`lg:col-span-4 xl:col-span-3 rounded-2xl border backdrop-blur-xl p-4 flex flex-col gap-4 overflow-y-auto ${cardClass}`}
          >
            <div className="flex items-center justify-between">
              <Button
                type="text"
                size="small"
                icon={<ArrowLeft className="w-4 h-4" />}
                onClick={() => setSelectedContactId(null)}
              >
                返回列表
              </Button>
              <div className="flex items-center gap-1">
                <Button
                  type="text"
                  size="small"
                  icon={<Edit3 className="w-3.5 h-3.5" />}
                  onClick={() => openEditContactModal(selectedContact)}
                >
                  编辑
                </Button>
                <Popconfirm
                  title="删除联系人？"
                  description={`将同时删除「${selectedContact.name}」的 ${selectedContact.recordCount} 条往来记录，确定删除吗？`}
                  okText="删除"
                  okButtonProps={{ danger: true }}
                  cancelText="取消"
                  onConfirm={() => void handleDeleteContact(selectedContact)}
                >
                  <Button type="text" danger size="small" icon={<Trash2 className="w-3.5 h-3.5" />}>
                    删除
                  </Button>
                </Popconfirm>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-400 to-amber-500 text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-md">
                {selectedContact.name.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-bold truncate">{selectedContact.name}</h3>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {selectedContact.relation ? (
                    <Tag color="gold" className="!m-0 !rounded-full !text-[11px]">
                      {selectedContact.relation}
                    </Tag>
                  ) : (
                    <span className={`text-xs ${isDay ? 'text-slate-400' : 'text-white/45'}`}>
                      未填写关系
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 净额汇总 */}
            {(() => {
              const style = getNetBalanceStyle(selectedContact.netAmount, isDay);
              return (
                <div
                  className={`rounded-xl border p-3.5 ${
                    isDay ? 'bg-white/60 border-slate-200/70' : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/60'}`}>
                    来往净差额（{style.label}）
                  </div>
                  <div className={`text-2xl font-extrabold mt-0.5 ${style.className}`}>
                    {style.text}
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-current/10 text-xs">
                    <div>
                      <div className={isDay ? 'text-slate-500' : 'text-white/55'}>累计收到</div>
                      <div className={`font-semibold ${isDay ? 'text-emerald-600' : 'text-emerald-400'}`}>
                        +¥{formatAmount(selectedContact.totalReceived)}
                      </div>
                    </div>
                    <div>
                      <div className={isDay ? 'text-slate-500' : 'text-white/55'}>累计送出</div>
                      <div className={`font-semibold ${isDay ? 'text-rose-600' : 'text-rose-400'}`}>
                        -¥{formatAmount(selectedContact.totalGiven)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 联系人详细字段 */}
            <div className="flex flex-col gap-2.5 text-sm">
              <div className="flex items-center gap-2">
                <Phone className={`w-4 h-4 shrink-0 ${isDay ? 'text-slate-400' : 'text-white/45'}`} />
                <span className={selectedContact.phone ? '' : isDay ? 'text-slate-400' : 'text-white/45'}>
                  {selectedContact.phone || '未填写手机号'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Users className={`w-4 h-4 shrink-0 ${isDay ? 'text-slate-400' : 'text-white/45'}`} />
                <span>共 {selectedContact.recordCount} 笔往来记录</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className={`w-4 h-4 shrink-0 ${isDay ? 'text-slate-400' : 'text-white/45'}`} />
                <span className={selectedContact.lastRecordDate ? '' : isDay ? 'text-slate-400' : 'text-white/45'}>
                  {selectedContact.lastRecordDate
                    ? `最近往来：${selectedContact.lastRecordDate}`
                    : '暂无往来记录'}
                </span>
              </div>
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  isDay ? 'bg-slate-50/70 border-slate-200/60 text-slate-600' : 'bg-white/5 border-white/10 text-white/75'
                }`}
              >
                <div className="font-semibold mb-1 opacity-75">备注</div>
                {selectedContact.remark || '暂无备注'}
              </div>
            </div>

            <Button
              type="primary"
              block
              icon={<Plus className="w-4 h-4" />}
              onClick={() => openCreateRecordModal(selectedContact.id)}
              className="mt-auto"
            >
              给「{selectedContact.name}」记一笔
            </Button>
          </aside>

          {/* 右侧：人情往来明细 */}
          <section
            className={`lg:col-span-8 xl:col-span-9 rounded-2xl border backdrop-blur-xl p-4 flex flex-col gap-3 min-h-0 overflow-hidden ${cardClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <h4 className="text-sm sm:text-base font-bold">
                人情往来明细
                <span className={`ml-2 text-xs font-normal ${isDay ? 'text-slate-500' : 'text-white/55'}`}>
                  （{records.length} 条）
                </span>
              </h4>

              <div className="flex flex-wrap items-center gap-2">
                <Radio.Group
                  size="small"
                  optionType="button"
                  buttonStyle="solid"
                  value={filterDirection}
                  onChange={(e) => setFilterDirection(e.target.value)}
                  options={[
                    { value: 'all', label: '全部' },
                    ...GIFT_DIRECTION_OPTIONS,
                  ]}
                />
                <Select
                  size="small"
                  showSearch
                  value={filterEvent}
                  onChange={setFilterEvent}
                  className="w-28"
                  optionFilterProp="label"
                  options={[
                    { value: 'all', label: '全部事件' },
                    ...GIFT_EVENT_OPTIONS,
                  ]}
                />
                <DatePicker.RangePicker
                  size="small"
                  value={filterDateRange}
                  onChange={(dates) => setFilterDateRange(dates)}
                  className="w-56"
                />
                <Input
                  size="small"
                  allowClear
                  value={filterKeyword}
                  onChange={(e) => setFilterKeyword(e.target.value)}
                  placeholder="搜备注..."
                  className="w-32"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              <Spin spinning={recordsLoading}>
                {records.length === 0 ? (
                  <div className="min-h-[240px] flex flex-col items-center justify-center gap-3">
                    <Empty description="暂无符合条件的人情往来记录" />
                    <Button
                      type="primary"
                      icon={<Plus className="w-4 h-4" />}
                      onClick={() => openCreateRecordModal(selectedContact.id)}
                    >
                      新增一条记录
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {records.map((record) => {
                      const isReceived = record.direction === 'received';
                      return (
                        <div
                          key={record.id}
                          className={`rounded-xl border px-3.5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors ${
                            isDay
                              ? 'bg-white/75 border-slate-200/70 hover:bg-white'
                              : 'bg-white/5 border-white/10 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <Tag
                              color={isReceived ? 'success' : 'error'}
                              className="!m-0 !rounded-full shrink-0"
                            >
                              {isReceived ? '收到' : '送出'}
                            </Tag>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold">
                                  {GIFT_EVENT_LABEL_MAP[record.event]}
                                </span>
                                <span
                                  className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/55'}`}
                                >
                                  {record.date}
                                </span>
                              </div>
                              {record.remark && (
                                <div
                                  className={`text-xs mt-0.5 truncate ${
                                    isDay ? 'text-slate-600' : 'text-white/70'
                                  }`}
                                >
                                  {record.remark}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 ml-auto">
                            <span
                              className={`text-base font-extrabold ${
                                isReceived
                                  ? isDay
                                    ? 'text-emerald-600'
                                    : 'text-emerald-400'
                                  : isDay
                                  ? 'text-rose-600'
                                  : 'text-rose-400'
                              }`}
                            >
                              {isReceived ? '+' : '-'}¥{formatAmount(record.amount)}
                            </span>
                            <Button
                              type="text"
                              size="small"
                              icon={<Edit3 className="w-3.5 h-3.5" />}
                              onClick={() => openEditRecordModal(record)}
                            />
                            <Popconfirm
                              title="确认删除该条记录？"
                              okText="删除"
                              okButtonProps={{ danger: true }}
                              cancelText="取消"
                              onConfirm={() => void handleDeleteRecord(record)}
                            >
                              <Button
                                type="text"
                                danger
                                size="small"
                                icon={<Trash2 className="w-3.5 h-3.5" />}
                              />
                            </Popconfirm>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Spin>
            </div>
          </section>
        </div>
      )}

      {/* 新增 / 编辑联系人弹窗 */}
      <Modal
        title={editingContact ? '编辑联系人' : '新增联系人'}
        open={contactModalOpen}
        onCancel={() => setContactModalOpen(false)}
        onOk={() => void handleSubmitContact()}
        confirmLoading={contactSubmitting}
        okText={editingContact ? '保存' : '创建'}
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={contactForm} layout="vertical" className="mt-3">
          <Form.Item
            name="name"
            label="联系人姓名"
            rules={[
              { required: true, message: '请输入联系人姓名' },
              { max: 100, message: '姓名最多 100 个字符' },
            ]}
          >
            <Input placeholder="例如：张三" maxLength={100} />
          </Form.Item>
          <Form.Item
            name="phone"
            label="手机号"
            rules={[{ max: 32, message: '手机号最多 32 个字符' }]}
          >
            <Input placeholder="可选" maxLength={32} />
          </Form.Item>
          <Form.Item
            name="relation"
            label="关系"
            rules={[{ max: 64, message: '关系最多 64 个字符' }]}
          >
            <Input placeholder="可选，例如：亲戚、朋友、同事、同学" maxLength={64} />
          </Form.Item>
          <Form.Item
            name="remark"
            label="备注"
            rules={[{ max: 500, message: '备注最多 500 个字符' }]}
          >
            <Input.TextArea rows={3} placeholder="可选备注信息" maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>

      {/* 新增 / 编辑往来记录弹窗 */}
      <Modal
        title={editingRecord ? '编辑往来记录' : '新增往来记录'}
        open={recordModalOpen}
        onCancel={() => setRecordModalOpen(false)}
        onOk={() => void handleSubmitRecord()}
        confirmLoading={recordSubmitting}
        okText={editingRecord ? '保存' : '新增'}
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={recordForm} layout="vertical" className="mt-3">
          <Form.Item
            name="contactId"
            label="联系人"
            rules={[{ required: true, message: '请选择联系人' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="请选择或搜索联系人"
              options={contactOptions}
            />
          </Form.Item>
          <Form.Item
            name="direction"
            label="来往方向"
            rules={[{ required: true, message: '请选择来往方向' }]}
          >
            <Radio.Group optionType="button" buttonStyle="solid" options={[...GIFT_DIRECTION_OPTIONS]} />
          </Form.Item>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Form.Item
              name="amount"
              label="金额（元）"
              rules={[{ required: true, message: '请输入金额' }]}
            >
              <InputNumber
                min={0.01}
                max={99999999.99}
                precision={2}
                placeholder="请输入金额"
                className="!w-full"
              />
            </Form.Item>
            <Form.Item
              name="date"
              label="日期"
              rules={[{ required: true, message: '请选择日期' }]}
            >
              <DatePicker className="!w-full" />
            </Form.Item>
          </div>
          <Form.Item
            name="event"
            label="事件"
            rules={[{ required: true, message: '请选择事件' }]}
          >
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              options={[...GIFT_EVENT_OPTIONS]}
              className="flex flex-wrap gap-y-2"
            />
          </Form.Item>
          <Form.Item
            name="remark"
            label="备注"
            rules={[{ max: 500, message: '备注最多 500 个字符' }]}
          >
            <Input.TextArea rows={3} placeholder="可选备注信息" maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
