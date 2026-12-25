import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataDictCategoryEntity } from '../database/entities/data-dict-category.entity.js';
import { DataDictItemEntity } from '../database/entities/data-dict-item.entity.js';
import { FamilyEntity } from '../database/entities/family.entity.js';
import {
  listItemsQuerySchema,
  UNPAGINATED_MAX_LIMIT,
  updateItemSchema,
} from './data-dict.schemas.js';
import { DataDictService } from './data-dict.service.js';

const NOW = new Date('2026-12-25T08:00:00.000Z');
const ACTOR_ID = '00000000-0000-0000-0000-000000000001';
const FAMILY_ID = '11111111-1111-1111-1111-111111111111';
const ITEM_ID = '22222222-2222-2222-2222-222222222222';
const CAT_A_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const CAT_B_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

/** 构造模拟 PostgreSQL 驱动异常（QueryFailedError） */
function makePgError(code: string, constraint?: string): QueryFailedError {
  const driverError = Object.assign(new Error(`PG error ${code}`), {
    code,
    constraint,
  });
  return new QueryFailedError('SQL', [], driverError);
}

/** 构造字典项实体夹具 */
function makeItem(
  overrides: Partial<DataDictItemEntity> = {},
): DataDictItemEntity {
  const categoryId = overrides.categoryId ?? CAT_A_ID;
  const familyId =
    overrides.familyId === undefined ? null : overrides.familyId;
  return Object.assign(new DataDictItemEntity(), {
    id: ITEM_ID,
    familyId,
    categoryId,
    title: '状态-启用',
    value: 'enabled',
    remark: '测试备注',
    sortOrder: 0,
    isEnabled: true,
    createdBy: ACTOR_ID,
    updatedBy: ACTOR_ID,
    createdAt: NOW,
    updatedAt: NOW,
    category: Object.assign(new DataDictCategoryEntity(), {
      id: categoryId,
      familyId,
      name: '通用状态',
      createdAt: NOW,
      updatedAt: NOW,
    }),
    creator: { id: ACTOR_ID, username: 'admin', nickname: '超级管理员' },
    updater: { id: ACTOR_ID, username: 'admin', nickname: '超级管理员' },
    ...overrides,
  });
}

/** 构造支持链式调用的 QueryBuilder Mock */
function createQueryBuilderMock(
  items: DataDictItemEntity[] = [],
  total = items.length,
) {
  const qb = {
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    having: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getManyAndCount: vi.fn().mockResolvedValue([items, total]),
    getOne: vi.fn().mockResolvedValue(items[0] ?? null),
    getRawMany: vi.fn().mockResolvedValue([]),
  };
  return qb;
}

describe('DataDictService', () => {
  const familyRepoMock = {
    createQueryBuilder: vi.fn(),
  };
  const categoryRepoMock = {
    createQueryBuilder: vi.fn(),
  };
  const itemRepoMock = {
    update: vi.fn(),
    create: vi.fn((data: unknown) => data),
    createQueryBuilder: vi.fn(),
  };

  // 事务内独立 Mock，便于精确断言 SQL 顺序与锁行为
  const txQuery = vi.fn();
  const txFamilyRepo = {
    exists: vi.fn(),
  };
  const txCategoryRepo = {};
  const txItemRepo = {
    create: vi.fn((data: Partial<DataDictItemEntity>) => ({
      ...data,
      id: ITEM_ID,
      createdAt: NOW,
      updatedAt: NOW,
    })),
    save: vi.fn(async (data: unknown) => data),
    update: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const txManager = {
    query: txQuery,
    getRepository: vi.fn((entity: unknown) => {
      if (entity === FamilyEntity) return txFamilyRepo;
      if (entity === DataDictCategoryEntity) return txCategoryRepo;
      return txItemRepo;
    }),
  };
  const dataSourceMock = {
    transaction: vi.fn(
      async <T>(cb: (manager: typeof txManager) => Promise<T>) => cb(txManager),
    ),
  };

  let service: DataDictService;

  beforeEach(async () => {
    vi.clearAllMocks();
    itemRepoMock.createQueryBuilder.mockReturnValue(createQueryBuilderMock());
    txItemRepo.createQueryBuilder.mockReturnValue(createQueryBuilderMock());
    categoryRepoMock.createQueryBuilder.mockReturnValue(
      createQueryBuilderMock(),
    );
    familyRepoMock.createQueryBuilder.mockReturnValue(createQueryBuilderMock());

    const moduleRef = await Test.createTestingModule({
      providers: [
        DataDictService,
        { provide: DataSource, useValue: dataSourceMock },
        {
          provide: getRepositoryToken(DataDictCategoryEntity),
          useValue: categoryRepoMock,
        },
        {
          provide: getRepositoryToken(DataDictItemEntity),
          useValue: itemRepoMock,
        },
        { provide: getRepositoryToken(FamilyEntity), useValue: familyRepoMock },
      ],
    }).compile();

    service = moduleRef.get(DataDictService);
  });

  it('新增全局字典项：执行 ON CONFLICT DO NOTHING 与 FOR UPDATE，并写入审计字段', async () => {
    const createdItem = makeItem({ familyId: null, categoryId: CAT_A_ID });
    txQuery
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: CAT_A_ID, family_id: null }]);
    txItemRepo.save.mockResolvedValueOnce({ id: ITEM_ID });
    txItemRepo.createQueryBuilder.mockReturnValueOnce(
      createQueryBuilderMock([createdItem]),
    );

    const result = await service.createItem(ACTOR_ID, {
      familyId: null,
      categoryName: '通用状态',
      title: '状态-启用',
      value: 'enabled',
      remark: '测试备注',
      sortOrder: 0,
      isEnabled: true,
    });

    const sqlCalls = txQuery.mock.calls.map(([sql]) => String(sql));
    expect(
      sqlCalls.some((sql) => /ON\s+CONFLICT\s+DO\s+NOTHING/i.test(sql)),
    ).toBe(true);
    expect(sqlCalls.some((sql) => /FOR\s+UPDATE/i.test(sql))).toBe(true);
    expect(txItemRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: null, categoryId: CAT_A_ID, createdBy: ACTOR_ID, updatedBy: ACTOR_ID }),
    );
    expect(result.familyId).toBeNull();
    expect(result.createdBy).toBe(ACTOR_ID);
    expect(result.updatedBy).toBe(ACTOR_ID);
  });

  it('新增家庭私有字典项：校验家庭存在并写入 familyId/createdBy/updatedBy', async () => {
    const createdItem = makeItem({ familyId: FAMILY_ID, categoryId: CAT_B_ID });
    txFamilyRepo.exists.mockResolvedValueOnce(true);
    txQuery
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: CAT_B_ID, family_id: FAMILY_ID }]);
    txItemRepo.save.mockResolvedValueOnce({ id: ITEM_ID });
    txItemRepo.createQueryBuilder.mockReturnValueOnce(
      createQueryBuilderMock([createdItem]),
    );

    const result = await service.createItem(ACTOR_ID, {
      familyId: FAMILY_ID,
      categoryName: '家庭标签',
      title: '采购',
      value: 'shopping',
      remark: '',
      sortOrder: 1,
      isEnabled: true,
    });

    expect(txFamilyRepo.exists).toHaveBeenCalledWith({
      where: { id: FAMILY_ID },
    });
    expect(txItemRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: FAMILY_ID, categoryId: CAT_B_ID, createdBy: ACTOR_ID, updatedBy: ACTOR_ID }),
    );
    expect(result.familyId).toBe(FAMILY_ID);
  });

  it('新增同分类重名：捕获 PG 23505 并抛出 409 ConflictException', async () => {
    txQuery
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: CAT_A_ID, family_id: null }]);
    txItemRepo.save.mockRejectedValueOnce(
      makePgError('23505', 'uq_data_dict_items_category_title'),
    );

    await expect(
      service.createItem(ACTOR_ID, {
        familyId: null,
        categoryName: '通用状态',
        title: '重复标题',
        value: 'dup',
        remark: '',
        sortOrder: 0,
        isEnabled: true,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('新增指定不存在家庭：抛出 404 NotFoundException', async () => {
    txFamilyRepo.exists.mockResolvedValueOnce(false);

    await expect(
      service.createItem(ACTOR_ID, {
        familyId: FAMILY_ID,
        categoryName: '家庭标签',
        title: '采购',
        value: 'shopping',
        remark: '',
        sortOrder: 0,
        isEnabled: true,
      }),
    ).rejects.toThrow(NotFoundException);
    expect(txItemRepo.save).not.toHaveBeenCalled();
  });

  it('修改不改分类：仅更新指定字段与 updatedBy，不触发分类创建或删除', async () => {
    const updated = makeItem({
      categoryId: CAT_A_ID,
      title: '新标题',
      value: 'old',
      updatedBy: ACTOR_ID,
    });
    // 仅锁定当前字典项行，不触发分类插入或清理
    txQuery.mockResolvedValueOnce([
      { id: ITEM_ID, family_id: null, category_id: CAT_A_ID, category_name: '通用状态' },
    ]);
    txItemRepo.update.mockResolvedValueOnce({ affected: 1 });
    txItemRepo.createQueryBuilder.mockReturnValueOnce(
      createQueryBuilderMock([updated]),
    );

    const result = await service.updateItem(ACTOR_ID, ITEM_ID, {
      title: '新标题',
    });

    const sqlCalls = txQuery.mock.calls.map(([sql]) => String(sql));
    expect(sqlCalls.some((sql) => /DELETE\s+FROM\s+"?data_dict_categories/i.test(sql))).toBe(false);
    expect(sqlCalls.some((sql) => /INSERT\s+INTO\s+"?data_dict_categories/i.test(sql))).toBe(false);
    expect(txItemRepo.update).toHaveBeenCalledWith(
      { id: ITEM_ID },
      { title: '新标题', updatedBy: ACTOR_ID },
    );
    expect(result.title).toBe('新标题');
  });

  it('修改切换分类：新旧分类按 categoryId 字典序升序加 FOR UPDATE 锁并清理旧分类', async () => {
    // 故意让旧分类为 B、新分类为 A，验证锁序按字典序升序为 A -> B
    const updated = makeItem({
      categoryId: CAT_A_ID,
      category: Object.assign(new DataDictCategoryEntity(), {
        id: CAT_A_ID, familyId: null, name: '新分类', createdAt: NOW, updatedAt: NOW,
      }),
    });
    txQuery
      .mockResolvedValueOnce([
        { id: ITEM_ID, family_id: null, category_id: CAT_B_ID, category_name: '旧分类' },
      ]) // 联查旧分类名并仅锁当前字典项（FOR UPDATE OF i）
      .mockResolvedValueOnce([]) // INSERT INTO data_dict_categories ... ON CONFLICT DO NOTHING
      .mockResolvedValueOnce([{ id: CAT_A_ID, family_id: null }]) // SELECT 新分类 ID
      .mockResolvedValueOnce([{ id: CAT_A_ID, family_id: null }]) // 按字典序锁 CAT_A_ID
      .mockResolvedValueOnce([{ id: CAT_B_ID, family_id: null }]) // 按字典序锁 CAT_B_ID
      .mockResolvedValueOnce([]); // DELETE 旧分类 WHERE NOT EXISTS
    txItemRepo.update.mockResolvedValueOnce({ affected: 1 });
    txItemRepo.createQueryBuilder.mockReturnValueOnce(
      createQueryBuilderMock([updated]),
    );

    const result = await service.updateItem(ACTOR_ID, ITEM_ID, {
      categoryName: '新分类',
    });

    // 校验首次联查仅锁定字典项别名 i，避免误锁分类行
    expect(String(txQuery.mock.calls[0]?.[0])).toMatch(/FOR\s+UPDATE\s+OF\s+i/i);

    // 校验两个分类行按 ID 字典序升序加 FOR UPDATE 锁
    const lockCalls = txQuery.mock.calls.filter(
      ([sql, params]) =>
        /FROM\s+data_dict_categories/i.test(String(sql)) &&
        /FOR\s+UPDATE/i.test(String(sql)) &&
        Array.isArray(params) &&
        (params.includes(CAT_A_ID) || params.includes(CAT_B_ID)),
    );
    const lockedIds = lockCalls.map(([, params]) =>
      String((params as unknown[])[0]),
    );
    expect(lockedIds).toEqual([CAT_A_ID, CAT_B_ID]);

    const deleteOldSql = txQuery.mock.calls.find(
      ([sql]) =>
        /DELETE\s+FROM\s+"?data_dict_categories/i.test(String(sql)) &&
        /NOT\s+EXISTS/i.test(String(sql)),
    );
    expect(deleteOldSql).toBeDefined();
    expect(deleteOldSql?.[1]).toEqual([CAT_B_ID]);
    expect(txItemRepo.update).toHaveBeenCalledWith(
      { id: ITEM_ID },
      { categoryId: CAT_A_ID, updatedBy: ACTOR_ID },
    );
    expect(result.categoryId).toBe(CAT_A_ID);
  });

  it('启停切换 updateItemStatus：仅更新 isEnabled 与 updatedBy，不删分类', async () => {
    const disabledItem = makeItem({ isEnabled: false, updatedBy: ACTOR_ID });
    itemRepoMock.update.mockResolvedValueOnce({ affected: 1 });
    itemRepoMock.createQueryBuilder.mockReturnValueOnce(
      createQueryBuilderMock([disabledItem]),
    );

    const result = await service.updateItemStatus(ACTOR_ID, ITEM_ID, false);

    expect(itemRepoMock.update).toHaveBeenCalledWith(
      { id: ITEM_ID },
      { isEnabled: false, updatedBy: ACTOR_ID },
    );
    expect(txQuery).not.toHaveBeenCalled();
    expect(result.isEnabled).toBe(false);
  });

  it('删除字典项：删除后原子清理空分类；目标不存在时抛 404 NotFoundException', async () => {
    txQuery
      .mockResolvedValueOnce([{ id: ITEM_ID, category_id: CAT_A_ID }]) // 锁字典项
      .mockResolvedValueOnce([{ id: CAT_A_ID }]) // 锁分类行
      .mockResolvedValueOnce([]) // DELETE FROM data_dict_items
      .mockResolvedValueOnce([]); // DELETE 空分类 WHERE NOT EXISTS

    await service.deleteItem(ITEM_ID);

    const deleteItemCall = txQuery.mock.calls.find(([sql]) =>
      /DELETE\s+FROM\s+"?data_dict_items/i.test(String(sql)),
    );
    expect(deleteItemCall).toBeDefined();
    expect(deleteItemCall?.[1]).toEqual([ITEM_ID]);

    const cleanupCall = txQuery.mock.calls.find(
      ([sql]) =>
        /DELETE\s+FROM\s+"?data_dict_categories/i.test(String(sql)) &&
        /NOT\s+EXISTS/i.test(String(sql)),
    );
    expect(cleanupCall).toBeDefined();
    expect(cleanupCall?.[1]).toEqual([CAT_A_ID]);

    // 目标记录不存在 -> 404
    txQuery.mockResolvedValueOnce([]);
    await expect(service.deleteItem(ITEM_ID)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('模糊搜索转义：关键词含 %、_、\\ 时被正确转义并使用 ESCAPE', async () => {
    const qb = createQueryBuilderMock([], 0);
    itemRepoMock.createQueryBuilder.mockReturnValueOnce(qb);

    await service.listItems({
      paginated: true,
      page: 1,
      pageSize: 20,
      scope: 'all',
      sortBy: 'sortOrder',
      sortOrder: 'asc',
      title: '100%_test\\ok',
    });

    const titleCall = qb.andWhere.mock.calls.find(([clause]) =>
      /ESCAPE/i.test(String(clause)),
    );
    expect(titleCall).toBeDefined();
    const params = titleCall?.[1] as Record<string, string>;
    const paramValue = Object.values(params)[0];
    expect(paramValue).toBe('%100\\%\\_test\\\\ok%');
  });

  it('分页与不分页：paginated=true 计算 totalPages；paginated=false 超 1000 条标记 truncated=true', async () => {
    // 分页模式
    const pagedQb = createQueryBuilderMock([makeItem()], 45);
    itemRepoMock.createQueryBuilder.mockReturnValueOnce(pagedQb);

    const pagedRes = await service.listItems({
      paginated: true, page: 2, pageSize: 20,
      scope: 'all', sortBy: 'sortOrder', sortOrder: 'asc',
    });

    expect(pagedQb.skip).toHaveBeenCalledWith(20);
    expect(pagedQb.take).toHaveBeenCalledWith(20);
    expect(pagedRes.total).toBe(45);
    expect(pagedRes.page).toBe(2);
    expect(pagedRes.pageSize).toBe(20);
    expect(pagedRes.totalPages).toBe(3);
    expect(pagedRes.truncated).toBe(false);

    // 不分页模式且总数超 1000
    const unpagedQb = createQueryBuilderMock([makeItem()], UNPAGINATED_MAX_LIMIT + 1);
    itemRepoMock.createQueryBuilder.mockReturnValueOnce(unpagedQb);

    const unpagedRes = await service.listItems({
      paginated: false, page: 1, pageSize: 20,
      scope: 'all', sortBy: 'sortOrder', sortOrder: 'asc',
    });

    expect(unpagedQb.skip).not.toHaveBeenCalled();
    expect(unpagedQb.take).toHaveBeenCalledWith(UNPAGINATED_MAX_LIMIT);
    expect(unpagedRes.page).toBeNull();
    expect(unpagedRes.pageSize).toBeNull();
    expect(unpagedRes.totalPages).toBeNull();
    expect(unpagedRes.truncated).toBe(true);
  });
});

describe('DataDict Zod Schema 校验', () => {
  it("isEnabled='false' 应解析为布尔 false，而不是 JS Boolean('false') 的 true", () => {
    const parsed = listItemsQuerySchema.parse({ isEnabled: 'false' });
    expect(parsed.isEnabled).toBe(false);
  });

  it("scope='global' 与 familyId 同时传入应校验失败", () => {
    const result = listItemsQuerySchema.safeParse({
      scope: 'global',
      familyId: FAMILY_ID,
    });
    expect(result.success).toBe(false);
  });

  it('createdFrom 晚于 createdTo 时应校验失败', () => {
    const result = listItemsQuerySchema.safeParse({
      createdFrom: '2026-12-26T00:00:00.000Z',
      createdTo: '2026-12-25T00:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  it('空 PATCH body 应校验失败；包含 familyId 时应被剥离忽略', () => {
    expect(updateItemSchema.safeParse({}).success).toBe(false);

    const parsed = updateItemSchema.parse({
      title: '合法更新',
      familyId: FAMILY_ID,
    });
    expect(parsed).toEqual({ title: '合法更新' });
    expect('familyId' in parsed).toBe(false);
  });
});
