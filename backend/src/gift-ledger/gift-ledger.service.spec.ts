import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth.types.js';
import type { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import type { FamiliesRepository } from '../families/families.repository.js';
import {
  GiftLedgerService,
  parseContactValue,
  parseRecordValue,
} from './gift-ledger.service.js';
import {
  GIFT_CONTACT_CATEGORY_NAME,
  GIFT_RECORD_CATEGORY_NAME,
} from './gift-ledger.types.js';

const FAMILY_A = '11111111-1111-4111-8111-111111111111';
const FAMILY_B = '22222222-2222-4222-8222-222222222222';
const CONTACT_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RECORD_1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RECORD_2 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const NOW = new Date('2026-12-25T08:00:00.000Z');

const MEMBER_USER: AuthUser = {
  id: '33333333-3333-4333-8333-333333333333',
  username: 'member',
  nickname: '成员A',
  avatar: null,
  email: null,
  phone: null,
  role: 'user',
  status: 'active',
  lastLoginAt: null,
  createdAt: NOW,
  updatedAt: NOW,
};

const ADMIN_USER: AuthUser = {
  id: '44444444-4444-4444-8444-444444444444',
  username: 'admin',
  nickname: '超管',
  avatar: null,
  email: null,
  phone: null,
  role: 'admin',
  status: 'active',
  lastLoginAt: null,
  createdAt: NOW,
  updatedAt: NOW,
};

function makeDictItem(
  overrides: Partial<DataDictItemResponse> = {},
): DataDictItemResponse {
  return {
    id: CONTACT_1,
    familyId: FAMILY_A,
    categoryId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    categoryName: GIFT_CONTACT_CATEGORY_NAME,
    title: '张三',
    value: JSON.stringify({ phone: '13800138000', relation: '同事' }),
    remark: '大学同学',
    sortOrder: 0,
    isEnabled: true,
    createdBy: MEMBER_USER.id,
    creator: { id: MEMBER_USER.id, displayName: '成员A' },
    updatedBy: MEMBER_USER.id,
    updater: { id: MEMBER_USER.id, displayName: '成员A' },
    createdAt: '2026-12-25T08:00:00.000Z',
    updatedAt: '2026-12-25T08:00:00.000Z',
    ...overrides,
  };
}

function createMocks() {
  const dict = {
    listItems: vi.fn(),
    getItemById: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
  } as unknown as DataDictService & {
    listItems: ReturnType<typeof vi.fn>;
    getItemById: ReturnType<typeof vi.fn>;
    createItem: ReturnType<typeof vi.fn>;
    updateItem: ReturnType<typeof vi.fn>;
    deleteItem: ReturnType<typeof vi.fn>;
  };

  const familiesRepo = {
    findActiveFamilyById: vi.fn().mockResolvedValue({ id: FAMILY_A }),
    findActiveMembership: vi.fn().mockResolvedValue({ id: 'membership-1' }),
  } as unknown as FamiliesRepository & {
    findActiveFamilyById: ReturnType<typeof vi.fn>;
    findActiveMembership: ReturnType<typeof vi.fn>;
  };

  return { dict, familiesRepo };
}

describe('GiftLedgerService', () => {
  it('正确解析联系人与记录 JSON', () => {
    expect(parseContactValue('{"phone":"138","relation":"朋友"}')).toEqual({
      phone: '138',
      relation: '朋友',
    });
    expect(parseContactValue('invalid')).toEqual({ phone: '', relation: '' });

    expect(
      parseRecordValue(
        JSON.stringify({
          contactId: CONTACT_1,
          amount: 1000,
          date: '2026-12-29',
          direction: 'received',
          event: 'wedding',
        }),
      ),
    ).toEqual({
      contactId: CONTACT_1,
      amount: 1000,
      date: '2026-12-29',
      direction: 'received',
      event: 'wedding',
    });
    expect(parseRecordValue('{"amount":-10}')).toBeNull();
  });

  it('正确计算联系人净差额（收到1000，送出800，净额200）', async () => {
    const { dict, familiesRepo } = createMocks();
    dict.listItems.mockImplementation(async (query: { categoryName: string }) => {
      if (query.categoryName === GIFT_CONTACT_CATEGORY_NAME) {
        return { items: [makeDictItem()] };
      }
      return {
        items: [
          makeDictItem({
            id: RECORD_1,
            categoryName: GIFT_RECORD_CATEGORY_NAME,
            title: `2026-12-20__${CONTACT_1}__aaaa1111`,
            value: JSON.stringify({
              contactId: CONTACT_1,
              amount: 1000,
              date: '2026-12-20',
              direction: 'received',
              event: 'wedding',
            }),
          }),
          makeDictItem({
            id: RECORD_2,
            categoryName: GIFT_RECORD_CATEGORY_NAME,
            title: `2026-12-28__${CONTACT_1}__bbbb2222`,
            value: JSON.stringify({
              contactId: CONTACT_1,
              amount: 800,
              date: '2026-12-28',
              direction: 'given',
              event: 'birthday',
            }),
          }),
        ],
      };
    });

    const service = new GiftLedgerService(dict, familiesRepo);
    const res = await service.listContacts(MEMBER_USER, { familyId: FAMILY_A });

    expect(res.summary).toEqual({
      contactCount: 1,
      recordCount: 2,
      totalReceived: 1000,
      totalGiven: 800,
      netAmount: 200,
    });
    expect(res.items[0].totalReceived).toBe(1000);
    expect(res.items[0].totalGiven).toBe(800);
    expect(res.items[0].netAmount).toBe(200);
    expect(res.items[0].lastRecordDate).toBe('2026-12-28');
  });

  it('非家庭成员禁止访问该家庭的礼记数据，超管可访问存在家庭', async () => {
    const { dict, familiesRepo } = createMocks();
    familiesRepo.findActiveMembership.mockResolvedValue(null);
    dict.listItems.mockResolvedValue({ items: [] });

    const service = new GiftLedgerService(dict, familiesRepo);

    await expect(
      service.listContacts(MEMBER_USER, { familyId: FAMILY_A }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const adminRes = await service.listContacts(ADMIN_USER, { familyId: FAMILY_A });
    expect(adminRes.items).toEqual([]);
  });

  it('同名联系人创建时抛出友好冲突提示', async () => {
    const { dict, familiesRepo } = createMocks();
    dict.createItem.mockRejectedValue(new ConflictException('当前分类下已存在同名标题'));
    const service = new GiftLedgerService(dict, familiesRepo);

    await expect(
      service.createContact(MEMBER_USER, {
        familyId: FAMILY_A,
        name: '张三',
        phone: '',
        relation: '',
        remark: '',
      }),
    ).rejects.toThrow('当前家庭已存在同名联系人');
  });

  it('删除联系人时级联删除其关联的往来记录', async () => {
    const { dict, familiesRepo } = createMocks();
    dict.getItemById.mockResolvedValue(makeDictItem());
    dict.listItems.mockResolvedValue({
      items: [
        makeDictItem({
          id: RECORD_1,
          categoryName: GIFT_RECORD_CATEGORY_NAME,
          value: JSON.stringify({
            contactId: CONTACT_1,
            amount: 500,
            date: '2026-12-01',
            direction: 'given',
            event: 'wedding',
          }),
        }),
        makeDictItem({
          id: RECORD_2,
          categoryName: GIFT_RECORD_CATEGORY_NAME,
          value: JSON.stringify({
            contactId: 'other-contact',
            amount: 200,
            date: '2026-12-02',
            direction: 'received',
            event: 'other',
          }),
        }),
      ],
    });
    dict.deleteItem.mockResolvedValue(undefined);

    const service = new GiftLedgerService(dict, familiesRepo);
    await service.deleteContact(MEMBER_USER, FAMILY_A, CONTACT_1);

    expect(dict.deleteItem).toHaveBeenCalledTimes(2);
    expect(dict.deleteItem).toHaveBeenNthCalledWith(1, RECORD_1);
    expect(dict.deleteItem).toHaveBeenNthCalledWith(2, CONTACT_1);
  });

  it('跨家庭操作联系人时抛出 NotFoundException', async () => {
    const { dict, familiesRepo } = createMocks();
    dict.getItemById.mockResolvedValue(makeDictItem({ familyId: FAMILY_B }));
    const service = new GiftLedgerService(dict, familiesRepo);

    await expect(
      service.getContactById(MEMBER_USER, FAMILY_A, CONTACT_1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
