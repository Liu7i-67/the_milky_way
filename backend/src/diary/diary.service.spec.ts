import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import {
  buildDiaryKey,
  DiaryService,
  parseDiaryDateFromKey,
} from './diary.service.js';
import { DIARY_CATEGORY_NAME } from './diary.types.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function makeDictItem(
  overrides: Partial<DataDictItemResponse> = {},
): DataDictItemResponse {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    familyId: null,
    categoryId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    categoryName: DIARY_CATEGORY_NAME,
    title: buildDiaryKey('2026-12-25', USER_A),
    value: '今天天气很好',
    remark: '晴天',
    sortOrder: 0,
    isEnabled: true,
    createdBy: USER_A,
    creator: { id: USER_A, displayName: '用户A' },
    updatedBy: USER_A,
    updater: { id: USER_A, displayName: '用户A' },
    createdAt: '2026-12-25T08:00:00.000Z',
    updatedAt: '2026-12-25T08:00:00.000Z',
    ...overrides,
  };
}

function createMockDataDictService() {
  return {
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
}

describe('DiaryService', () => {
  it('正确构造和解析用户与日期唯一键', () => {
    const key = buildDiaryKey('2026-12-25', USER_A);
    expect(parseDiaryDateFromKey(key, USER_A)).toBe('2026-12-25');
    expect(parseDiaryDateFromKey(key, USER_B)).toBeNull();
    expect(parseDiaryDateFromKey('invalid-key', USER_A)).toBeNull();
  });

  it('按月查询仅返回当前用户且属于指定月份的日记', async () => {
    const dict = createMockDataDictService();
    dict.listItems.mockResolvedValue({
      items: [
        makeDictItem({ id: '1', title: buildDiaryKey('2026-12-25', USER_A) }),
        makeDictItem({ id: '2', title: buildDiaryKey('2026-12-03', USER_A) }),
        // 其他用户的数据即使混入也必须被过滤
        makeDictItem({ id: '3', title: buildDiaryKey('2026-12-10', USER_B), createdBy: USER_B }),
        // 非目标月份的数据必须被过滤
        makeDictItem({ id: '4', title: buildDiaryKey('2026-11-30', USER_A) }),
      ],
      total: 4,
      page: null,
      pageSize: null,
      totalPages: null,
      truncated: false,
    });

    const service = new DiaryService(dict);
    const result = await service.listByMonth(USER_A, '2026-12');

    expect(dict.listItems).toHaveBeenCalledWith(
      expect.objectContaining({
        paginated: false,
        scope: 'global',
        categoryName: DIARY_CATEGORY_NAME,
        createdBy: USER_A,
      }),
    );
    expect(result.month).toBe('2026-12');
    expect(result.items.map((item) => item.date)).toEqual(['2026-12-03', '2026-12-25']);
  });

  it('创建日记时固定写入全局日记分类且不传家庭 ID', async () => {
    const dict = createMockDataDictService();
    dict.createItem.mockResolvedValue(makeDictItem());
    const service = new DiaryService(dict);

    const created = await service.create(USER_A, {
      date: '2026-12-25',
      title: '晴天',
      content: '今天天气很好',
    });

    expect(dict.createItem).toHaveBeenCalledWith(USER_A, {
      familyId: null,
      categoryName: DIARY_CATEGORY_NAME,
      title: buildDiaryKey('2026-12-25', USER_A),
      value: '今天天气很好',
      remark: '晴天',
      sortOrder: 0,
      isEnabled: true,
    });
    expect(created.date).toBe('2026-12-25');
    expect(created.title).toBe('晴天');
    expect(created.content).toBe('今天天气很好');
  });

  it('同日期重复创建日记时抛出友好冲突提示', async () => {
    const dict = createMockDataDictService();
    dict.createItem.mockRejectedValue(new ConflictException('当前分类下已存在同名标题'));
    const service = new DiaryService(dict);

    await expect(
      service.create(USER_A, {
        date: '2026-12-25',
        title: '',
        content: '重复日记',
      }),
    ).rejects.toThrow('该日期已存在日记，请直接编辑');
  });

  it('禁止读取、修改、删除其他用户的日记', async () => {
    const dict = createMockDataDictService();
    dict.getItemById.mockResolvedValue(
      makeDictItem({
        createdBy: USER_B,
        title: buildDiaryKey('2026-12-25', USER_B),
      }),
    );
    const service = new DiaryService(dict);

    await expect(service.getById(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.update(USER_A, 'item-1', { content: '越权修改' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(dict.updateItem).not.toHaveBeenCalled();
    expect(dict.deleteItem).not.toHaveBeenCalled();
  });
});
