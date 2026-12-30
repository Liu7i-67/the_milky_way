import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import {
  buildPasswordBookKey,
  isPasswordBookKeyOwnedBy,
  PasswordBookService,
} from './password-book.service.js';
import { PASSWORD_BOOK_CATEGORY_NAME } from './password-book.types.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function makeDictItem(
  overrides: Partial<DataDictItemResponse> = {},
): DataDictItemResponse {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    familyId: null,
    categoryId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    categoryName: PASSWORD_BOOK_CATEGORY_NAME,
    title: buildPasswordBookKey(USER_A, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
    value: JSON.stringify({
      account: 'alice@example.com',
      password: 'SecretPassword!123',
      loginUrl: 'https://github.com/login',
      remark: '工作账号',
    }),
    remark: 'GitHub',
    sortOrder: 0,
    isEnabled: true,
    createdBy: USER_A,
    creator: { id: USER_A, displayName: '用户A' },
    updatedBy: USER_A,
    updater: { id: USER_A, displayName: '用户A' },
    createdAt: '2026-12-30T03:00:00.000Z',
    updatedAt: '2026-12-30T03:00:00.000Z',
    ...overrides,
  };
}

function createMockDataDictService() {
  return {
    listItems: vi.fn(),
    getItemById: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    touchItem: vi.fn(),
    deleteItem: vi.fn(),
  } as unknown as DataDictService & {
    listItems: ReturnType<typeof vi.fn>;
    getItemById: ReturnType<typeof vi.fn>;
    createItem: ReturnType<typeof vi.fn>;
    updateItem: ReturnType<typeof vi.fn>;
    touchItem: ReturnType<typeof vi.fn>;
    deleteItem: ReturnType<typeof vi.fn>;
  };
}

describe('PasswordBookService', () => {
  it('正确构造并校验用户专属键', () => {
    const key = buildPasswordBookKey(USER_A, 'entry-1');
    expect(isPasswordBookKeyOwnedBy(key, USER_A)).toBe(true);
    expect(isPasswordBookKeyOwnedBy(key, USER_B)).toBe(false);
    expect(isPasswordBookKeyOwnedBy('invalid', USER_A)).toBe(false);
  });

  it('列表查询无关键字时下推数据库分页，有关键字时过滤后分页', async () => {
    const dict = createMockDataDictService();
    dict.listItems.mockResolvedValueOnce({
      items: [makeDictItem({ id: '1' })],
      total: 25,
      page: 2,
      pageSize: 12,
      totalPages: 3,
      truncated: false,
    });

    const service = new PasswordBookService(dict);
    const paged = await service.list(USER_A, undefined, 2, 12);
    expect(dict.listItems).toHaveBeenCalledWith(
      expect.objectContaining({
        paginated: true,
        page: 2,
        pageSize: 12,
        scope: 'global',
        categoryName: PASSWORD_BOOK_CATEGORY_NAME,
        createdBy: USER_A,
      }),
    );
    expect(paged.total).toBe(25);
    expect(paged.page).toBe(2);
    expect(paged.pageSize).toBe(12);
    expect(paged.totalPages).toBe(3);

    dict.listItems.mockResolvedValueOnce({
      items: [
        makeDictItem({ id: '1' }),
        makeDictItem({
          id: '2',
          remark: 'Gmail',
          value: JSON.stringify({
            account: 'alice.mail@gmail.com',
            password: 'MailPassword!456',
            loginUrl: '',
            remark: '个人邮箱',
          }),
        }),
        // 其他用户的数据必须被过滤
        makeDictItem({
          id: '3',
          createdBy: USER_B,
          title: buildPasswordBookKey(USER_B, 'entry-b'),
        }),
      ],
      total: 3,
      page: null,
      pageSize: null,
      totalPages: null,
      truncated: false,
    });

    const filtered = await service.list(USER_A, '邮箱', 1, 10);
    expect(filtered.total).toBe(1);
    expect(filtered.page).toBe(1);
    expect(filtered.pageSize).toBe(10);
    expect(filtered.totalPages).toBe(1);
    expect(filtered.items[0]?.name).toBe('Gmail');
  });

  it('创建密码时固定写入全局密码本分类且不传家庭 ID', async () => {
    const dict = createMockDataDictService();
    dict.createItem.mockResolvedValue(makeDictItem());
    const service = new PasswordBookService(dict);

    const created = await service.create(USER_A, {
      name: 'GitHub',
      account: 'alice@example.com',
      password: 'SecretPassword!123',
      loginUrl: 'https://github.com/login',
      remark: '工作账号',
    });

    expect(dict.createItem).toHaveBeenCalledWith(
      USER_A,
      expect.objectContaining({
        familyId: null,
        categoryName: PASSWORD_BOOK_CATEGORY_NAME,
        remark: 'GitHub',
        sortOrder: 0,
        isEnabled: true,
      }),
    );
    expect(created.name).toBe('GitHub');
    expect(created.account).toBe('alice@example.com');
    expect(created.password).toBe('SecretPassword!123');
    expect(created.loginUrl).toBe('https://github.com/login');
    expect(created.remark).toBe('工作账号');
  });

  it('禁止读取、修改、删除其他用户的密码记录', async () => {
    const dict = createMockDataDictService();
    dict.getItemById.mockResolvedValue(
      makeDictItem({
        createdBy: USER_B,
        title: buildPasswordBookKey(USER_B, 'entry-b'),
      }),
    );
    const service = new PasswordBookService(dict);

    await expect(service.getById(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.update(USER_A, 'item-1', { name: '越权修改' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.promoteToTop(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(dict.updateItem).not.toHaveBeenCalled();
    expect(dict.touchItem).not.toHaveBeenCalled();
    expect(dict.deleteItem).not.toHaveBeenCalled();
  });

  it('复制后置顶仅刷新更新时间并返回最新条目', async () => {
    const dict = createMockDataDictService();
    const existing = makeDictItem({ id: 'item-1' });
    const touched = makeDictItem({
      id: 'item-1',
      updatedAt: '2026-12-30T09:30:00.000Z',
    });
    dict.getItemById.mockResolvedValue(existing);
    dict.touchItem.mockResolvedValue(touched);
    const service = new PasswordBookService(dict);

    const res = await service.promoteToTop(USER_A, 'item-1');
    expect(dict.touchItem).toHaveBeenCalledWith(USER_A, 'item-1');
    expect(res.id).toBe('item-1');
    expect(res.updatedAt).toBe('2026-12-30T09:30:00.000Z');
  });
});
