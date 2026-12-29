// ============================================================================
// 礼记（人情往来）模块 API 封装（对应后端 /api/v1/gift-ledger，所有接口必传 familyId）
// ============================================================================

import { apiRequest } from './client';

/** 来往方向：received=收到，given=送出 */
export type GiftDirection = 'received' | 'given';

/** 礼记事件类型 */
export type GiftEvent =
  | 'wedding'
  | 'full_moon'
  | 'birthday'
  | 'housewarming'
  | 'festival'
  | 'other';

/** 礼记事件选项清单（label 统一为中文展示名称） */
export const GIFT_EVENT_OPTIONS: ReadonlyArray<{ value: GiftEvent; label: string }> = [
  { value: 'wedding', label: '婚礼' },
  { value: 'full_moon', label: '满月' },
  { value: 'birthday', label: '生日' },
  { value: 'housewarming', label: '乔迁' },
  { value: 'festival', label: '节日' },
  { value: 'other', label: '其他' },
];

/** 事件类型 → 中文展示名称映射 */
export const GIFT_EVENT_LABEL_MAP: Record<GiftEvent, string> = {
  wedding: '婚礼',
  full_moon: '满月',
  birthday: '生日',
  housewarming: '乔迁',
  festival: '节日',
  other: '其他',
};

/** 礼记方向选项清单 */
export const GIFT_DIRECTION_OPTIONS: ReadonlyArray<{ value: GiftDirection; label: string }> = [
  { value: 'received', label: '收到' },
  { value: 'given', label: '送出' },
];

/** 汇总统计信息 */
export interface GiftLedgerSummaryDTO {
  totalReceived: number;
  totalGiven: number;
  netAmount: number;
  recordCount: number;
}

/** 联系人列表汇总统计信息 */
export interface GiftContactsSummaryDTO extends GiftLedgerSummaryDTO {
  contactCount: number;
}

/** 联系人条目 */
export interface GiftContactDTO {
  id: string;
  familyId: string;
  name: string;
  phone: string;
  relation: string;
  remark: string;
  totalReceived: number;
  totalGiven: number;
  netAmount: number;
  recordCount: number;
  lastRecordDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 联系人列表响应 */
export interface GiftContactListResponse {
  familyId: string;
  summary: GiftContactsSummaryDTO;
  items: GiftContactDTO[];
}

/** 人情往来记录条目 */
export interface GiftRecordDTO {
  id: string;
  familyId: string;
  contactId: string;
  contactName: string;
  amount: number;
  date: string;
  direction: GiftDirection;
  event: GiftEvent;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

/** 人情往来记录列表响应 */
export interface GiftRecordListResponse {
  familyId: string;
  summary: GiftLedgerSummaryDTO;
  items: GiftRecordDTO[];
}

/** 新增联系人请求载荷 */
export interface CreateGiftContactPayload {
  familyId: string;
  name: string;
  phone?: string;
  relation?: string;
  remark?: string;
}

/** 更新联系人请求载荷 */
export interface UpdateGiftContactPayload {
  familyId: string;
  name?: string;
  phone?: string;
  relation?: string;
  remark?: string;
}

/** 新增往来记录请求载荷 */
export interface CreateGiftRecordPayload {
  familyId: string;
  contactId: string;
  amount: number;
  date: string;
  direction: GiftDirection;
  event: GiftEvent;
  remark?: string;
}

/** 更新往来记录请求载荷 */
export interface UpdateGiftRecordPayload {
  familyId: string;
  contactId?: string;
  amount?: number;
  date?: string;
  direction?: GiftDirection;
  event?: GiftEvent;
  remark?: string;
}

/** 查询往来记录筛选参数 */
export interface FetchGiftRecordsParams {
  familyId: string;
  contactId?: string;
  direction?: GiftDirection;
  event?: GiftEvent;
  startDate?: string;
  endDate?: string;
  keyword?: string;
}

/** 查询家庭联系人及往来汇总 */
export function fetchGiftContacts(
  familyId: string,
  keyword?: string,
): Promise<GiftContactListResponse> {
  const params = new URLSearchParams({ familyId });
  if (keyword?.trim()) params.set('keyword', keyword.trim());
  return apiRequest<GiftContactListResponse>(`/api/v1/gift-ledger/contacts?${params.toString()}`, {
    method: 'GET',
    auth: true,
  });
}

/** 新增家庭联系人 */
export function createGiftContact(payload: CreateGiftContactPayload): Promise<GiftContactDTO> {
  return apiRequest<GiftContactDTO>('/api/v1/gift-ledger/contacts', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 编辑家庭联系人 */
export function updateGiftContact(
  id: string,
  payload: UpdateGiftContactPayload,
): Promise<GiftContactDTO> {
  return apiRequest<GiftContactDTO>(`/api/v1/gift-ledger/contacts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 删除家庭联系人（级联删除其往来记录） */
export function deleteGiftContact(id: string, familyId: string): Promise<void> {
  const params = new URLSearchParams({ familyId });
  return apiRequest<void>(
    `/api/v1/gift-ledger/contacts/${encodeURIComponent(id)}?${params.toString()}`,
    {
      method: 'DELETE',
      auth: true,
    },
  );
}

/** 查询人情往来记录 */
export function fetchGiftRecords(
  params: FetchGiftRecordsParams,
): Promise<GiftRecordListResponse> {
  const qs = new URLSearchParams({ familyId: params.familyId });
  if (params.contactId) qs.set('contactId', params.contactId);
  if (params.direction) qs.set('direction', params.direction);
  if (params.event) qs.set('event', params.event);
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate) qs.set('endDate', params.endDate);
  if (params.keyword?.trim()) qs.set('keyword', params.keyword.trim());
  return apiRequest<GiftRecordListResponse>(`/api/v1/gift-ledger/records?${qs.toString()}`, {
    method: 'GET',
    auth: true,
  });
}

/** 新增人情往来记录 */
export function createGiftRecord(payload: CreateGiftRecordPayload): Promise<GiftRecordDTO> {
  return apiRequest<GiftRecordDTO>('/api/v1/gift-ledger/records', {
    method: 'POST',
    auth: true,
    body: payload,
  });
}

/** 编辑人情往来记录 */
export function updateGiftRecord(
  id: string,
  payload: UpdateGiftRecordPayload,
): Promise<GiftRecordDTO> {
  return apiRequest<GiftRecordDTO>(`/api/v1/gift-ledger/records/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    auth: true,
    body: payload,
  });
}

/** 删除人情往来记录 */
export function deleteGiftRecord(id: string, familyId: string): Promise<void> {
  const params = new URLSearchParams({ familyId });
  return apiRequest<void>(
    `/api/v1/gift-ledger/records/${encodeURIComponent(id)}?${params.toString()}`,
    {
      method: 'DELETE',
      auth: true,
    },
  );
}
