import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, type QueryDeepPartialEntity, Repository } from 'typeorm';
import { isUniqueViolation } from '../common/errors/pg-errors.js';
import {
  DataDictCategoryEntity,
  DataDictItemEntity,
  FamilyEntity,
  UserEntity,
} from '../database/entities/index.js';
import {
  type CreateItemInput,
  type ListCategoriesQuery,
  type ListItemsQuery,
  UNPAGINATED_MAX_LIMIT,
  type UpdateItemInput,
} from './data-dict.schemas.js';
import type {
  DataDictCategoryResponse,
  DataDictFamilyOption,
  DataDictItemListResponse,
  DataDictItemResponse,
  DataDictUserBrief,
} from './data-dict.types.js';

interface RawCategoryRow {
  id: string;
  family_id: string | null;
}

interface RawItemLockRow {
  id: string;
  family_id: string | null;
  category_id: string;
  category_name: string;
}

interface RawCategoryStatsRow {
  id: string;
  familyId: string | null;
  name: string;
  itemCount: string;
  enabledItemCount: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** 转义 PostgreSQL LIKE/ILIKE 通配符（\、%、_），需配合 ESCAPE '\' 使用 */
export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

/** 将用户实体精简为展示对象（绝不暴露敏感字段） */
function toUserBrief(
  user: Pick<UserEntity, 'id' | 'username' | 'nickname'> | null | undefined,
): DataDictUserBrief | null {
  if (!user) return null;
  return { id: user.id, displayName: user.nickname || user.username };
}

/** 将字典项实体转换为响应 DTO */
function toItemResponse(item: DataDictItemEntity): DataDictItemResponse {
  return {
    id: item.id,
    familyId: item.familyId,
    categoryId: item.categoryId,
    categoryName: item.category?.name ?? '',
    title: item.title,
    value: item.value,
    remark: item.remark,
    sortOrder: item.sortOrder,
    isEnabled: item.isEnabled,
    createdBy: item.createdBy,
    creator: toUserBrief(item.creator),
    updatedBy: item.updatedBy,
    updater: toUserBrief(item.updater),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

/**
 * 通用数据字典领域服务
 * 刻意不耦合超管权限校验，仅负责数据查询与分类生命周期事务管理，
 * 供控制器及其他业务模块直接注入复用。
 */
@Injectable()
export class DataDictService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(DataDictCategoryEntity)
    private readonly categoryRepo: Repository<DataDictCategoryEntity>,
    @InjectRepository(DataDictItemEntity)
    private readonly itemRepo: Repository<DataDictItemEntity>,
    @InjectRepository(FamilyEntity)
    private readonly familyRepo: Repository<FamilyEntity>,
  ) {}

  /** 查询全部家庭下拉选项（按启用状态降序、名称升序） */
  async listFamilyOptions(keyword?: string): Promise<DataDictFamilyOption[]> {
    const qb = this.familyRepo
      .createQueryBuilder('family')
      .select(['family.id', 'family.name', 'family.isActive']);

    const trimmed = keyword?.trim();
    if (trimmed) {
      qb.andWhere("family.name ILIKE :keyword ESCAPE '\\'", {
        keyword: `%${escapeLikePattern(trimmed)}%`,
      });
    }

    const families = await qb
      .orderBy('family.isActive', 'DESC')
      .addOrderBy('family.name', 'ASC')
      .getMany();

    return families.map((f) => ({ id: f.id, name: f.name, isActive: f.isActive }));
  }

  /** 查询字典分类及各分类下的字典项统计数量 */
  async listCategories(query: ListCategoriesQuery): Promise<DataDictCategoryResponse[]> {
    const qb = this.categoryRepo
      .createQueryBuilder('cat')
      .leftJoin(DataDictItemEntity, 'item', 'item.category_id = cat.id')
      .select('cat.id', 'id')
      .addSelect('cat.family_id', 'familyId')
      .addSelect('cat.name', 'name')
      .addSelect('COUNT(item.id)', 'itemCount')
      .addSelect('COUNT(item.id) FILTER (WHERE item.is_enabled = true)', 'enabledItemCount')
      .addSelect('cat.created_at', 'createdAt')
      .addSelect('cat.updated_at', 'updatedAt');

    if (query.scope === 'global') qb.andWhere('cat.family_id IS NULL');
    else if (query.scope === 'family') qb.andWhere('cat.family_id IS NOT NULL');
    if (query.familyId) qb.andWhere('cat.family_id = :familyId', { familyId: query.familyId });
    if (query.keyword) {
      qb.andWhere("cat.name ILIKE :keyword ESCAPE '\\'", {
        keyword: `%${escapeLikePattern(query.keyword)}%`,
      });
    }

    qb.groupBy('cat.id');
    if (query.onlyEnabled) {
      qb.having('COUNT(item.id) FILTER (WHERE item.is_enabled = true) > 0');
    }

    const rows = await qb
      .orderBy('cat.family_id', 'ASC', 'NULLS FIRST')
      .addOrderBy('cat.name', 'ASC')
      .getRawMany<RawCategoryStatsRow>();

    return rows.map((row) => ({
      id: row.id,
      familyId: row.familyId,
      name: row.name,
      itemCount: Number(row.itemCount),
      enabledItemCount: Number(row.enabledItemCount),
      createdAt: (row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt)).toISOString(),
      updatedAt: (row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt)).toISOString(),
    }));
  }

  /** 多条件查询字典项列表（支持分页与不分页两种模式） */
  async listItems(query: ListItemsQuery): Promise<DataDictItemListResponse> {
    const qb = this.createItemSelectQuery(this.itemRepo);

    if (query.scope === 'global') qb.andWhere('item.family_id IS NULL');
    else if (query.scope === 'family') qb.andWhere('item.family_id IS NOT NULL');
    if (query.familyId) qb.andWhere('item.family_id = :familyId', { familyId: query.familyId });
    if (query.categoryId) qb.andWhere('item.category_id = :categoryId', { categoryId: query.categoryId });
    if (query.categoryName) qb.andWhere('category.name = :categoryName', { categoryName: query.categoryName });
    if (query.isEnabled !== undefined) qb.andWhere('item.is_enabled = :isEnabled', { isEnabled: query.isEnabled });
    if (query.title) {
      qb.andWhere("item.title ILIKE :title ESCAPE '\\'", { title: `%${escapeLikePattern(query.title)}%` });
    }
    if (query.value) {
      qb.andWhere("item.value ILIKE :value ESCAPE '\\'", { value: `%${escapeLikePattern(query.value)}%` });
    }
    if (query.remark) {
      qb.andWhere("item.remark ILIKE :remark ESCAPE '\\'", { remark: `%${escapeLikePattern(query.remark)}%` });
    }
    if (query.createdBy) qb.andWhere('item.created_by = :createdBy', { createdBy: query.createdBy });
    if (query.updatedBy) qb.andWhere('item.updated_by = :updatedBy', { updatedBy: query.updatedBy });
    if (query.createdFrom) qb.andWhere('item.created_at >= :createdFrom', { createdFrom: new Date(query.createdFrom) });
    if (query.createdTo) qb.andWhere('item.created_at <= :createdTo', { createdTo: new Date(query.createdTo) });
    if (query.updatedFrom) qb.andWhere('item.updated_at >= :updatedFrom', { updatedFrom: new Date(query.updatedFrom) });
    if (query.updatedTo) qb.andWhere('item.updated_at <= :updatedTo', { updatedTo: new Date(query.updatedTo) });

    const direction = query.sortOrder.toUpperCase() as 'ASC' | 'DESC';
    const sortColumnMap = {
      sortOrder: 'item.sort_order',
      createdAt: 'item.created_at',
      updatedAt: 'item.updated_at',
      title: 'item.title',
    } as const;
    qb.orderBy(sortColumnMap[query.sortBy], direction);
    if (query.sortBy === 'sortOrder') qb.addOrderBy('item.created_at', 'DESC');
    qb.addOrderBy('item.id', 'ASC');

    if (query.paginated) {
      qb.skip((query.page - 1) * query.pageSize).take(query.pageSize);
      const [entities, total] = await qb.getManyAndCount();
      return {
        items: entities.map(toItemResponse),
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        truncated: false,
      };
    }

    qb.take(UNPAGINATED_MAX_LIMIT);
    const [entities, total] = await qb.getManyAndCount();
    return {
      items: entities.map(toItemResponse),
      total,
      page: null,
      pageSize: null,
      totalPages: null,
      truncated: total > UNPAGINATED_MAX_LIMIT,
    };
  }

  /** 按 ID 获取单条字典项详情 */
  async getItemById(id: string): Promise<DataDictItemResponse> {
    const item = await this.loadItemById(this.itemRepo, id);
    if (!item) throw new NotFoundException('字典项不存在');
    return toItemResponse(item);
  }

  /** 创建字典项（事务内校验家庭存在，自动创建并锁定分类行） */
  async createItem(actorId: string | null, input: CreateItemInput): Promise<DataDictItemResponse> {
    const familyId = input.familyId ?? null;
    const categoryName = input.categoryName.trim();
    const title = input.title.trim();

    return this.dataSource.transaction(async (manager) => {
      if (familyId !== null) {
        const familyExists = await manager.getRepository(FamilyEntity).exists({ where: { id: familyId } });
        if (!familyExists) throw new NotFoundException('所属家庭不存在');
      }

      const category = await this.ensureAndLockCategory(manager, familyId, categoryName);
      const itemRepo = manager.getRepository(DataDictItemEntity);

      let saved: DataDictItemEntity;
      try {
        saved = await itemRepo.save(
          itemRepo.create({
            familyId: category.family_id,
            categoryId: category.id,
            title,
            value: input.value,
            remark: input.remark,
            sortOrder: input.sortOrder,
            isEnabled: input.isEnabled,
            createdBy: actorId,
            updatedBy: actorId,
          }),
        );
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictException('当前分类下已存在同名标题');
        throw error;
      }

      const created = await this.loadItemById(itemRepo, saved.id);
      if (!created) throw new NotFoundException('字典项不存在');
      return toItemResponse(created);
    });
  }

  /** 更新字典项（familyId 不可变；切换分类时按 ID 字典序加锁并原子回收空旧分类） */
  async updateItem(
    actorId: string | null,
    id: string,
    input: UpdateItemInput,
  ): Promise<DataDictItemResponse> {
    return this.dataSource.transaction(async (manager) => {
      const lockedRows = (await manager.query(
        // 仅锁定字典项行 i，避免误锁分类行 c 而破坏后续按 ID 字典序加锁的防死锁顺序
        `SELECT i.id, i.family_id, i.category_id, c.name AS category_name
         FROM data_dict_items i
         INNER JOIN data_dict_categories c ON c.id = i.category_id
         WHERE i.id = $1
         FOR UPDATE OF i`,
        [id],
      )) as RawItemLockRow[];
      const currentItem = lockedRows[0];
      if (!currentItem) throw new NotFoundException('字典项不存在');

      const oldCategoryId = currentItem.category_id;
      let targetCategoryId = oldCategoryId;
      let categoryChanged = false;

      if (input.categoryName !== undefined) {
        const nextName = input.categoryName.trim();
        if (currentItem.category_name !== nextName) {
          const target = await this.ensureAndLockCategoryPair(
            manager,
            currentItem.family_id,
            oldCategoryId,
            nextName,
          );
          targetCategoryId = target.id;
          categoryChanged = targetCategoryId !== oldCategoryId;
        }
      }

      const itemRepo = manager.getRepository(DataDictItemEntity);
      const patch: QueryDeepPartialEntity<DataDictItemEntity> = { updatedBy: actorId };
      if (categoryChanged) patch.categoryId = targetCategoryId;
      if (input.title !== undefined) patch.title = input.title.trim();
      if (input.value !== undefined) patch.value = input.value;
      if (input.remark !== undefined) patch.remark = input.remark;
      if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
      if (input.isEnabled !== undefined) patch.isEnabled = input.isEnabled;

      try {
        await itemRepo.update({ id }, patch);
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictException('目标分类下已存在同名标题');
        throw error;
      }

      if (categoryChanged) await this.cleanupEmptyCategory(manager, oldCategoryId);

      const updated = await this.loadItemById(itemRepo, id);
      if (!updated) throw new NotFoundException('字典项不存在');
      return toItemResponse(updated);
    });
  }

  /** 单独切换字典项启用/停用状态 */
  async updateItemStatus(
    actorId: string | null,
    id: string,
    isEnabled: boolean,
  ): Promise<DataDictItemResponse> {
    const result = await this.itemRepo.update({ id }, { isEnabled, updatedBy: actorId });
    if (!result.affected) throw new NotFoundException('字典项不存在');
    return this.getItemById(id);
  }

  /** 仅刷新字典项的最后更新时间与操作人（用于最近使用置顶排序，不改动业务内容） */
  async touchItem(actorId: string | null, id: string): Promise<DataDictItemResponse> {
    const result = await this.itemRepo.update(
      { id },
      { updatedBy: actorId, updatedAt: new Date() },
    );
    if (!result.affected) throw new NotFoundException('字典项不存在');
    return this.getItemById(id);
  }

  /** 删除字典项（事务内先锁分类行，删除后若分类已空则原子回收分类） */
  async deleteItem(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const lockedRows = (await manager.query(
        'SELECT id, category_id FROM data_dict_items WHERE id = $1 FOR UPDATE',
        [id],
      )) as Array<{ id: string; category_id: string }>;
      const target = lockedRows[0];
      if (!target) throw new NotFoundException('字典项不存在');

      await manager.query('SELECT id FROM data_dict_categories WHERE id = $1 FOR UPDATE', [
        target.category_id,
      ]);
      await manager.query('DELETE FROM data_dict_items WHERE id = $1', [id]);
      await this.cleanupEmptyCategory(manager, target.category_id);
    });
  }

  /** 构造带安全字段筛选的字典项联查 QueryBuilder（绝不查询敏感用户列） */
  private createItemSelectQuery(repo: Repository<DataDictItemEntity>) {
    return repo
      .createQueryBuilder('item')
      .innerJoin('item.category', 'category')
      .leftJoin('item.creator', 'creator')
      .leftJoin('item.updater', 'updater')
      .select([
        'item.id',
        'item.familyId',
        'item.categoryId',
        'item.title',
        'item.value',
        'item.remark',
        'item.sortOrder',
        'item.isEnabled',
        'item.createdBy',
        'item.updatedBy',
        'item.createdAt',
        'item.updatedAt',
        'category.id',
        'category.name',
        'creator.id',
        'creator.username',
        'creator.nickname',
        'updater.id',
        'updater.username',
        'updater.nickname',
      ]);
  }

  private loadItemById(
    repo: Repository<DataDictItemEntity>,
    id: string,
  ): Promise<DataDictItemEntity | null> {
    return this.createItemSelectQuery(repo).where('item.id = :id', { id }).getOne();
  }

  /** 按 (familyId, name) 查询分类行（可选加 FOR UPDATE 锁） */
  private async findCategoryRow(
    manager: EntityManager,
    familyId: string | null,
    name: string,
    forUpdate: boolean,
  ): Promise<RawCategoryRow | undefined> {
    const lockClause = forUpdate ? ' FOR UPDATE' : '';
    const rows = (
      familyId === null
        ? await manager.query(
            `SELECT id, family_id FROM data_dict_categories WHERE family_id IS NULL AND name = $1${lockClause}`,
            [name],
          )
        : await manager.query(
            `SELECT id, family_id FROM data_dict_categories WHERE family_id = $1 AND name = $2${lockClause}`,
            [familyId, name],
          )
    ) as RawCategoryRow[];
    return rows[0];
  }

  /** 事务内原子创建并锁定单个分类行，防止并发删空分类与插入撞车 */
  private async ensureAndLockCategory(
    manager: EntityManager,
    familyId: string | null,
    name: string,
  ): Promise<RawCategoryRow> {
    for (let attempt = 0; attempt < 3; attempt++) {
      await manager.query(
        'INSERT INTO data_dict_categories (family_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [familyId, name],
      );
      const locked = await this.findCategoryRow(manager, familyId, name, true);
      if (locked) return locked;
    }
    throw new ConflictException('分类创建并发冲突，请稍后重试');
  }

  /** 切换分类时按 categoryId 字符串字典序升序锁定新旧两个分类行，避免并发死锁 */
  private async ensureAndLockCategoryPair(
    manager: EntityManager,
    familyId: string | null,
    oldCategoryId: string,
    targetName: string,
  ): Promise<RawCategoryRow> {
    for (let attempt = 0; attempt < 3; attempt++) {
      await manager.query(
        'INSERT INTO data_dict_categories (family_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [familyId, targetName],
      );
      const candidate = await this.findCategoryRow(manager, familyId, targetName, false);
      if (!candidate) continue;

      if (candidate.id === oldCategoryId) {
        await manager.query('SELECT id FROM data_dict_categories WHERE id = $1 FOR UPDATE', [
          oldCategoryId,
        ]);
        return candidate;
      }

      const orderedIds = [oldCategoryId, candidate.id].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      let lockedTarget: RawCategoryRow | undefined;
      for (const lockId of orderedIds) {
        const locked = (await manager.query(
          'SELECT id, family_id FROM data_dict_categories WHERE id = $1 FOR UPDATE',
          [lockId],
        )) as RawCategoryRow[];
        if (lockId === candidate.id) lockedTarget = locked[0];
      }
      if (lockedTarget) return lockedTarget;
    }
    throw new ConflictException('分类切换并发冲突，请稍后重试');
  }

  /** 原子删除已无任何字典项引用的空分类 */
  private async cleanupEmptyCategory(manager: EntityManager, categoryId: string): Promise<void> {
    await manager.query(
      'DELETE FROM data_dict_categories WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM data_dict_items WHERE category_id = $1)',
      [categoryId],
    );
  }
}
