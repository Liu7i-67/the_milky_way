import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import { FamiliesRepository } from '../families/families.repository.js';
import type {
  CreateContactInput,
  CreateRecordInput,
  ListContactsQuery,
  ListRecordsQuery,
  UpdateContactInput,
  UpdateRecordInput,
} from './gift-ledger.schemas.js';
import {
  GIFT_CONTACT_CATEGORY_NAME,
  GIFT_DIRECTIONS,
  GIFT_EVENTS,
  GIFT_RECORD_CATEGORY_NAME,
  type GiftContactListResponse,
  type GiftContactResponse,
  type GiftContactValuePayload,
  type GiftDirection,
  type GiftEvent,
  type GiftRecordListResponse,
  type GiftRecordResponse,
  type GiftRecordValuePayload,
} from './gift-ledger.types.js';

/** 将元转换为整数分，避免浮点累加误差 */
function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/** 将整数分转换回元（最多保留两位小数） */
function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

/** 构造往来记录在数据字典中的唯一 title 键 */
export function buildGiftRecordKey(date: string, contactId: string): string {
  const nonce = randomUUID().replace(/-/g, '').slice(0, 8);
  return `${date}__${contactId}__${nonce}`;
}

/** 安全解析联系人扩展 JSON */
export function parseContactValue(raw: string): GiftContactValuePayload {
  try {
    const parsed = JSON.parse(raw) as Partial<GiftContactValuePayload>;
    return {
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      relation: typeof parsed.relation === 'string' ? parsed.relation : '',
    };
  } catch {
    return { phone: '', relation: '' };
  }
}

/** 安全解析往来记录 JSON；格式非法时返回 null */
export function parseRecordValue(raw: string): GiftRecordValuePayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<GiftRecordValuePayload>;
    if (
      typeof parsed.contactId !== 'string' ||
      !parsed.contactId ||
      typeof parsed.amount !== 'number' ||
      !Number.isFinite(parsed.amount) ||
      typeof parsed.date !== 'string' ||
      !parsed.date ||
      !GIFT_DIRECTIONS.includes(parsed.direction as GiftDirection) ||
      !GIFT_EVENTS.includes(parsed.event as GiftEvent)
    ) {
      return null;
    }
    return {
      contactId: parsed.contactId,
      amount: Number(parsed.amount.toFixed(2)),
      date: parsed.date,
      direction: parsed.direction as GiftDirection,
      event: parsed.event as GiftEvent,
    };
  } catch {
    return null;
  }
}

interface ContactAggregate {
  receivedCents: number;
  givenCents: number;
  recordCount: number;
  lastRecordDate: string | null;
}

function emptyAggregate(): ContactAggregate {
  return { receivedCents: 0, givenCents: 0, recordCount: 0, lastRecordDate: null };
}

/**
 * 礼记（人情往来）业务服务
 * 底层复用 DataDictService，所有数据严格按 familyId 隔离存储：
 * - 联系人分类：「礼记-联系人」，title 为联系人姓名，value 为 { phone, relation } JSON，remark 为备注
 * - 往来记录分类：「礼记-往来记录」，title 为唯一键，value 为 { contactId, amount, date, direction, event } JSON，remark 为备注
 */
@Injectable()
export class GiftLedgerService {
  constructor(
    private readonly dataDictService: DataDictService,
    private readonly familiesRepo: FamiliesRepository,
  ) {}

  /** 查询指定家庭的联系人列表及各联系人汇总金额 */
  async listContacts(
    actor: AuthUser,
    query: ListContactsQuery,
  ): Promise<GiftContactListResponse> {
    await this.assertFamilyAccess(actor, query.familyId);

    const [contactRes, recordRes] = await Promise.all([
      this.fetchFamilyItems(query.familyId, GIFT_CONTACT_CATEGORY_NAME),
      this.fetchFamilyItems(query.familyId, GIFT_RECORD_CATEGORY_NAME),
    ]);

    const aggByContact = new Map<string, ContactAggregate>();
    let totalReceivedCents = 0;
    let totalGivenCents = 0;
    let totalRecordCount = 0;

    for (const row of recordRes) {
      const parsed = parseRecordValue(row.value);
      if (!parsed) continue;
      const cents = toCents(parsed.amount);
      let agg = aggByContact.get(parsed.contactId);
      if (!agg) {
        agg = emptyAggregate();
        aggByContact.set(parsed.contactId, agg);
      }
      if (parsed.direction === 'received') {
        agg.receivedCents += cents;
        totalReceivedCents += cents;
      } else {
        agg.givenCents += cents;
        totalGivenCents += cents;
      }
      agg.recordCount += 1;
      totalRecordCount += 1;
      if (!agg.lastRecordDate || parsed.date > agg.lastRecordDate) {
        agg.lastRecordDate = parsed.date;
      }
    }

    let contacts = contactRes.map((item) =>
      this.toContactResponse(item, aggByContact.get(item.id)),
    );

    const keyword = query.keyword?.trim().toLowerCase();
    if (keyword) {
      contacts = contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(keyword) ||
          c.phone.toLowerCase().includes(keyword) ||
          c.relation.toLowerCase().includes(keyword) ||
          c.remark.toLowerCase().includes(keyword),
      );
    }

    // 优先按最近往来日期倒序，其次按创建时间倒序
    contacts.sort((a, b) => {
      if (a.lastRecordDate && b.lastRecordDate) {
        const dateCmp = b.lastRecordDate.localeCompare(a.lastRecordDate);
        if (dateCmp !== 0) return dateCmp;
      } else if (a.lastRecordDate) {
        return -1;
      } else if (b.lastRecordDate) {
        return 1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return {
      familyId: query.familyId,
      summary: {
        contactCount: contactRes.length,
        recordCount: totalRecordCount,
        totalReceived: fromCents(totalReceivedCents),
        totalGiven: fromCents(totalGivenCents),
        netAmount: fromCents(totalReceivedCents - totalGivenCents),
      },
      items: contacts,
    };
  }

  /** 按 ID 查询单个联系人详情（含汇总统计） */
  async getContactById(
    actor: AuthUser,
    familyId: string,
    id: string,
  ): Promise<GiftContactResponse> {
    await this.assertFamilyAccess(actor, familyId);
    const contactItem = await this.loadFamilyItem(
      familyId,
      id,
      GIFT_CONTACT_CATEGORY_NAME,
      '联系人不存在',
    );
    const recordItems = await this.fetchFamilyItems(
      familyId,
      GIFT_RECORD_CATEGORY_NAME,
    );
    const agg = emptyAggregate();
    for (const row of recordItems) {
      const parsed = parseRecordValue(row.value);
      if (!parsed || parsed.contactId !== id) continue;
      const cents = toCents(parsed.amount);
      if (parsed.direction === 'received') agg.receivedCents += cents;
      else agg.givenCents += cents;
      agg.recordCount += 1;
      if (!agg.lastRecordDate || parsed.date > agg.lastRecordDate) {
        agg.lastRecordDate = parsed.date;
      }
    }
    return this.toContactResponse(contactItem, agg);
  }

  /** 新增家庭联系人 */
  async createContact(
    actor: AuthUser,
    input: CreateContactInput,
  ): Promise<GiftContactResponse> {
    await this.assertFamilyAccess(actor, input.familyId);
    const valuePayload: GiftContactValuePayload = {
      phone: input.phone,
      relation: input.relation,
    };
    try {
      const created = await this.dataDictService.createItem(actor.id, {
        familyId: input.familyId,
        categoryName: GIFT_CONTACT_CATEGORY_NAME,
        title: input.name,
        value: JSON.stringify(valuePayload),
        remark: input.remark,
        sortOrder: 0,
        isEnabled: true,
      });
      return this.toContactResponse(created, emptyAggregate());
    } catch (error) {
      if (error instanceof ConflictException) {
        throw new ConflictException('当前家庭已存在同名联系人');
      }
      throw error;
    }
  }

  /** 编辑家庭联系人 */
  async updateContact(
    actor: AuthUser,
    id: string,
    input: UpdateContactInput,
  ): Promise<GiftContactResponse> {
    await this.assertFamilyAccess(actor, input.familyId);
    const existing = await this.loadFamilyItem(
      input.familyId,
      id,
      GIFT_CONTACT_CATEGORY_NAME,
      '联系人不存在',
    );
    const currentValue = parseContactValue(existing.value);
    const nextValue: GiftContactValuePayload = {
      phone: input.phone !== undefined ? input.phone : currentValue.phone,
      relation:
        input.relation !== undefined ? input.relation : currentValue.relation,
    };

    try {
      await this.dataDictService.updateItem(actor.id, id, {
        ...(input.name !== undefined ? { title: input.name } : {}),
        value: JSON.stringify(nextValue),
        ...(input.remark !== undefined ? { remark: input.remark } : {}),
      });
    } catch (error) {
      if (error instanceof ConflictException) {
        throw new ConflictException('当前家庭已存在同名联系人');
      }
      throw error;
    }
    return this.getContactById(actor, input.familyId, id);
  }

  /** 删除家庭联系人，并级联删除该联系人在当前家庭下的往来记录 */
  async deleteContact(
    actor: AuthUser,
    familyId: string,
    id: string,
  ): Promise<void> {
    await this.assertFamilyAccess(actor, familyId);
    await this.loadFamilyItem(
      familyId,
      id,
      GIFT_CONTACT_CATEGORY_NAME,
      '联系人不存在',
    );

    const recordItems = await this.fetchFamilyItems(
      familyId,
      GIFT_RECORD_CATEGORY_NAME,
    );
    const matchedRecordIds = recordItems
      .filter((row) => parseRecordValue(row.value)?.contactId === id)
      .map((row) => row.id);

    for (const recordId of matchedRecordIds) {
      await this.dataDictService.deleteItem(recordId);
    }
    await this.dataDictService.deleteItem(id);
  }

  /** 查询指定家庭的往来记录列表（支持按联系人、方向、事件、日期范围、关键词筛选） */
  async listRecords(
    actor: AuthUser,
    query: ListRecordsQuery,
  ): Promise<GiftRecordListResponse> {
    await this.assertFamilyAccess(actor, query.familyId);

    const [contactRes, recordRes] = await Promise.all([
      this.fetchFamilyItems(query.familyId, GIFT_CONTACT_CATEGORY_NAME),
      this.fetchFamilyItems(query.familyId, GIFT_RECORD_CATEGORY_NAME),
    ]);

    const contactNameMap = new Map<string, string>();
    for (const contact of contactRes) {
      contactNameMap.set(contact.id, contact.title);
    }

    const keyword = query.keyword?.trim().toLowerCase();
    const items: GiftRecordResponse[] = [];
    let totalReceivedCents = 0;
    let totalGivenCents = 0;

    for (const row of recordRes) {
      const parsed = parseRecordValue(row.value);
      if (!parsed) continue;
      if (query.contactId && parsed.contactId !== query.contactId) continue;
      if (query.direction && parsed.direction !== query.direction) continue;
      if (query.event && parsed.event !== query.event) continue;
      if (query.startDate && parsed.date < query.startDate) continue;
      if (query.endDate && parsed.date > query.endDate) continue;

      const contactName = contactNameMap.get(parsed.contactId) ?? '未知联系人';
      if (
        keyword &&
        !contactName.toLowerCase().includes(keyword) &&
        !row.remark.toLowerCase().includes(keyword)
      ) {
        continue;
      }

      const cents = toCents(parsed.amount);
      if (parsed.direction === 'received') totalReceivedCents += cents;
      else totalGivenCents += cents;

      items.push(this.toRecordResponse(row, parsed, contactName));
    }

    // 按往来日期倒序，同日按创建时间倒序
    items.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });

    return {
      familyId: query.familyId,
      summary: {
        totalReceived: fromCents(totalReceivedCents),
        totalGiven: fromCents(totalGivenCents),
        netAmount: fromCents(totalReceivedCents - totalGivenCents),
        recordCount: items.length,
      },
      items,
    };
  }

  /** 新增一条人情往来记录 */
  async createRecord(
    actor: AuthUser,
    input: CreateRecordInput,
  ): Promise<GiftRecordResponse> {
    await this.assertFamilyAccess(actor, input.familyId);
    const contact = await this.loadFamilyItem(
      input.familyId,
      input.contactId,
      GIFT_CONTACT_CATEGORY_NAME,
      '所选联系人不存在或不属于当前家庭',
    );

    const payload: GiftRecordValuePayload = {
      contactId: input.contactId,
      amount: Number(input.amount.toFixed(2)),
      date: input.date,
      direction: input.direction,
      event: input.event,
    };

    const created = await this.dataDictService.createItem(actor.id, {
      familyId: input.familyId,
      categoryName: GIFT_RECORD_CATEGORY_NAME,
      title: buildGiftRecordKey(input.date, input.contactId),
      value: JSON.stringify(payload),
      remark: input.remark,
      sortOrder: 0,
      isEnabled: true,
    });

    return this.toRecordResponse(created, payload, contact.title);
  }

  /** 编辑一条人情往来记录 */
  async updateRecord(
    actor: AuthUser,
    id: string,
    input: UpdateRecordInput,
  ): Promise<GiftRecordResponse> {
    await this.assertFamilyAccess(actor, input.familyId);
    const existing = await this.loadFamilyItem(
      input.familyId,
      id,
      GIFT_RECORD_CATEGORY_NAME,
      '往来记录不存在',
    );
    const current = parseRecordValue(existing.value);
    if (!current) {
      throw new NotFoundException('往来记录数据格式异常');
    }

    const nextContactId = input.contactId ?? current.contactId;
    const contact = await this.loadFamilyItem(
      input.familyId,
      nextContactId,
      GIFT_CONTACT_CATEGORY_NAME,
      '所选联系人不存在或不属于当前家庭',
    );

    const nextPayload: GiftRecordValuePayload = {
      contactId: nextContactId,
      amount:
        input.amount !== undefined
          ? Number(input.amount.toFixed(2))
          : current.amount,
      date: input.date ?? current.date,
      direction: input.direction ?? current.direction,
      event: input.event ?? current.event,
    };

    const updated = await this.dataDictService.updateItem(actor.id, id, {
      value: JSON.stringify(nextPayload),
      ...(input.remark !== undefined ? { remark: input.remark } : {}),
    });

    return this.toRecordResponse(updated, nextPayload, contact.title);
  }

  /** 删除一条人情往来记录 */
  async deleteRecord(
    actor: AuthUser,
    familyId: string,
    id: string,
  ): Promise<void> {
    await this.assertFamilyAccess(actor, familyId);
    await this.loadFamilyItem(
      familyId,
      id,
      GIFT_RECORD_CATEGORY_NAME,
      '往来记录不存在',
    );
    await this.dataDictService.deleteItem(id);
  }

  /** 校验当前用户是否有权访问指定家庭的礼记数据 */
  private async assertFamilyAccess(
    actor: AuthUser,
    familyId: string,
  ): Promise<void> {
    const family = await this.familiesRepo.findActiveFamilyById(familyId);
    if (!family) {
      throw new NotFoundException('所属家庭不存在或已停用');
    }
    if (actor.role === 'admin') {
      return;
    }
    const membership = await this.familiesRepo.findActiveMembership(
      familyId,
      actor.id,
    );
    if (!membership) {
      throw new ForbiddenException('无权访问该家庭的礼记数据');
    }
  }

  /** 批量获取指定家庭与分类下的全部数据字典项 */
  private async fetchFamilyItems(
    familyId: string,
    categoryName: string,
  ): Promise<DataDictItemResponse[]> {
    const res = await this.dataDictService.listItems({
      paginated: false,
      page: 1,
      pageSize: 100,
      scope: 'family',
      familyId,
      categoryName,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    return res.items;
  }

  /** 加载并严格校验字典项归属指定家庭和分类 */
  private async loadFamilyItem(
    familyId: string,
    id: string,
    expectedCategoryName: string,
    notFoundMessage: string,
  ): Promise<DataDictItemResponse> {
    const item = await this.dataDictService.getItemById(id);
    if (
      item.familyId !== familyId ||
      item.categoryName !== expectedCategoryName
    ) {
      throw new NotFoundException(notFoundMessage);
    }
    return item;
  }

  private toContactResponse(
    item: DataDictItemResponse,
    agg?: ContactAggregate,
  ): GiftContactResponse {
    const value = parseContactValue(item.value);
    const stats = agg ?? emptyAggregate();
    return {
      id: item.id,
      familyId: item.familyId ?? '',
      name: item.title,
      phone: value.phone,
      relation: value.relation,
      remark: item.remark,
      totalReceived: fromCents(stats.receivedCents),
      totalGiven: fromCents(stats.givenCents),
      netAmount: fromCents(stats.receivedCents - stats.givenCents),
      recordCount: stats.recordCount,
      lastRecordDate: stats.lastRecordDate,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private toRecordResponse(
    item: DataDictItemResponse,
    payload: GiftRecordValuePayload,
    contactName: string,
  ): GiftRecordResponse {
    return {
      id: item.id,
      familyId: item.familyId ?? '',
      contactId: payload.contactId,
      contactName,
      amount: payload.amount,
      date: payload.date,
      direction: payload.direction,
      event: payload.event,
      remark: item.remark,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}
