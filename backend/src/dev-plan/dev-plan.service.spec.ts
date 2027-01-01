import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import {
  buildDevPlanKey,
  DevPlanService,
  isDevPlanKeyOwnedBy,
} from './dev-plan.service.js';
import { DEV_PLAN_CATEGORY_NAME } from './dev-plan.types.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function makeDictItem(
  overrides: Partial<DataDictItemResponse> = {},
): DataDictItemResponse {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    familyId: null,
    categoryId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    categoryName: DEV_PLAN_CATEGORY_NAME,
    title: buildDevPlanKey(USER_A, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
    value: JSON.stringify({ content: '完成开发计划模块前后端与 App 端联调' }),
    remark: '开发计划模块',
    sortOrder: 0,
    isEnabled: false,
    createdBy: USER_A,
    creator: { id: USER_A, displayName: '用户A' },
    updatedBy: USER_A,
    updater: { id: USER_A, displayName: '用户A' },
    createdAt: '2027-01-01T01:00:00.000Z',
    updatedAt: '2027-01-01T01:00:00.000Z',
    ...overrides,
  };
}

function createMockDataDictService() {
  return {
    listItems: vi.fn(),
    getItemById: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    updateItemStatus: vi.fn(),
    deleteItem: vi.fn(),
  } as unknown as DataDictService & {
    listItems: ReturnType<typeof vi.fn>;
    getItemById: ReturnType<typeof vi.fn>;
    createItem: ReturnType<typeof vi.fn>;
    updateItem: ReturnType<typeof vi.fn>;
    updateItemStatus: ReturnType<typeof vi.fn>;
    deleteItem: ReturnType<typeof vi.fn>;
  };
}

describe('DevPlanService', () => {
  it('正确构造并校验用户专属键', () => {
    const key = buildDevPlanKey(USER_A, 'plan-1');
    expect(isDevPlanKeyOwnedBy(key, USER_A)).toBe(true);
    expect(isDevPlanKeyOwnedBy(key, USER_B)).toBe(false);
    expect(isDevPlanKeyOwnedBy('invalid', USER_A)).toBe(false);
  });

  it('无关键字查询时将状态过滤下推数据库真分页', async () => {
    const dict = createMockDataDictService();
    dict.listItems.mockResolvedValueOnce({
      items: [makeDictItem({ id: '1', isEnabled: false })],
      total: 1,
      page: 1,
      pageSize: 20,
      totalPages: 1,
      truncated: false,
    });

    const service = new DevPlanService(dict);
    const pendingRes = await service.list(USER_A, {
      status: 'pending',
      page: 1,
      pageSize: 20,
    });
    expect(dict.listItems).toHaveBeenCalledWith(
      expect.objectContaining({
        paginated: true,
        scope: 'global',
        categoryName: DEV_PLAN_CATEGORY_NAME,
        createdBy: USER_A,
        isEnabled: false,
      }),
    );
    expect(pendingRes.items[0]?.isCompleted).toBe(false);

    dict.listItems.mockResolvedValueOnce({
      items: [makeDictItem({ id: '2', isEnabled: true })],
      total: 1,
      page: 1,
      pageSize: 20,
      totalPages: 1,
      truncated: false,
    });
    const completedRes = await service.list(USER_A, {
      status: 'completed',
      page: 1,
      pageSize: 20,
    });
    expect(dict.listItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ isEnabled: true }),
    );
    expect(completedRes.items[0]?.isCompleted).toBe(true);
  });

  it('有关键字时仅匹配当前用户的标题与正文后再分页', async () => {
    const dict = createMockDataDictService();
    dict.listItems.mockResolvedValueOnce({
      items: [
        makeDictItem({ id: '1', remark: '图标优化', value: JSON.stringify({ content: '重绘菜单图标' }) }),
        makeDictItem({ id: '2', remark: '', value: JSON.stringify({ content: '修复分页滚动边界' }) }),
        makeDictItem({
          id: '3',
          createdBy: USER_B,
          title: buildDevPlanKey(USER_B, 'other'),
          remark: '图标越权',
        }),
      ],
      total: 3,
      page: null,
      pageSize: null,
      totalPages: null,
      truncated: false,
    });

    const service = new DevPlanService(dict);
    const res = await service.list(USER_A, {
      status: 'all',
      keyword: '图标',
      page: 1,
      pageSize: 10,
    });
    expect(res.total).toBe(1);
    expect(res.items[0]?.id).toBe('1');
  });

  it('创建开发计划时写入全局「开发计划」分类，标题允许为空', async () => {
    const dict = createMockDataDictService();
    dict.createItem.mockResolvedValue(
      makeDictItem({ remark: '', isEnabled: false }),
    );
    const service = new DevPlanService(dict);

    const created = await service.create(USER_A, {
      title: '',
      content: '完成开发计划模块前后端与 App 端联调',
      isCompleted: false,
    });

    expect(dict.createItem).toHaveBeenCalledWith(
      USER_A,
      expect.objectContaining({
        familyId: null,
        categoryName: DEV_PLAN_CATEGORY_NAME,
        remark: '',
        isEnabled: false,
      }),
    );
    expect(created.title).toBe('');
    expect(created.isCompleted).toBe(false);
  });

  it('禁止跨用户读取、修改、切换状态或删除开发计划', async () => {
    const dict = createMockDataDictService();
    dict.getItemById.mockResolvedValue(
      makeDictItem({
        createdBy: USER_B,
        title: buildDevPlanKey(USER_B, 'plan-b'),
      }),
    );
    const service = new DevPlanService(dict);

    await expect(service.getById(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update(USER_A, 'item-1', { title: '越权' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.toggleStatus(USER_A, 'item-1', true)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete(USER_A, 'item-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(dict.updateItem).not.toHaveBeenCalled();
    expect(dict.updateItemStatus).not.toHaveBeenCalled();
    expect(dict.deleteItem).not.toHaveBeenCalled();
  });

  it('支持快捷切换完成状态', async () => {
    const dict = createMockDataDictService();
    dict.getItemById.mockResolvedValue(makeDictItem({ id: 'item-1', isEnabled: false }));
    dict.updateItemStatus.mockResolvedValue(makeDictItem({ id: 'item-1', isEnabled: true }));
    const service = new DevPlanService(dict);

    const updated = await service.toggleStatus(USER_A, 'item-1', true);
    expect(dict.updateItemStatus).toHaveBeenCalledWith(USER_A, 'item-1', true);
    expect(updated.isCompleted).toBe(true);
  });
});
