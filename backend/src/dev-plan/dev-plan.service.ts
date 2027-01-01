import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import type {
  CreateDevPlanInput,
  ListDevPlanQuery,
  UpdateDevPlanInput,
} from './dev-plan.schemas.js';
import {
  DEV_PLAN_CATEGORY_NAME,
  type DevPlanEntryResponse,
  type DevPlanListResponse,
  type DevPlanPayload,
} from './dev-plan.types.js';

/** 开发计划字典项 title 键分隔符（格式：<entryUuid>__<userId>） */
const DEV_PLAN_KEY_SEPARATOR = '__';

/** 构造全局「开发计划」分类下绑定个人的唯一字典项 title 键 */
export function buildDevPlanKey(userId: string, entryUuid?: string): string {
  return `${entryUuid ?? randomUUID()}${DEV_PLAN_KEY_SEPARATOR}${userId}`;
}

/** 校验字典项 title 键是否属于指定用户 */
export function isDevPlanKeyOwnedBy(key: string, userId: string): boolean {
  const suffix = `${DEV_PLAN_KEY_SEPARATOR}${userId}`;
  return key.endsWith(suffix) && key.length > suffix.length;
}

/** 安全解析字典项 value 中的开发计划 JSON 载荷 */
export function parseDevPlanPayload(raw: string): DevPlanPayload {
  try {
    const parsed = JSON.parse(raw) as Partial<DevPlanPayload>;
    return {
      content: typeof parsed.content === 'string' ? parsed.content : '',
    };
  } catch {
    return {
      content: raw ?? '',
    };
  }
}

/** 将数据字典项转换为开发计划响应 DTO */
function toDevPlanResponse(item: DataDictItemResponse): DevPlanEntryResponse {
  const payload = parseDevPlanPayload(item.value);
  return {
    id: item.id,
    title: item.remark,
    content: payload.content,
    isCompleted: item.isEnabled,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/**
 * 开发计划业务服务
 * 复用通用 DataDictService 将数据存储在「开发计划」全局分类下（family_id 为 NULL），
 * 使用字典项 isEnabled 字段直接映射完成状态（true=已完成，false=未完成），以支持数据库层真分页筛选；
 * 所有读写删除操作均严格校验 createdBy === 当前登录用户 ID，确保数据按用户隔离。
 */
@Injectable()
export class DevPlanService {
  constructor(private readonly dataDictService: DataDictService) {}

  /** 查询当前登录用户的开发计划列表（支持状态筛选、关键字搜索与分页） */
  async list(userId: string, query: ListDevPlanQuery): Promise<DevPlanListResponse> {
    const normalizedKeyword = query.keyword?.trim().toLowerCase() ?? '';
    const isEnabled =
      query.status === 'pending'
        ? false
        : query.status === 'completed'
          ? true
          : undefined;

    // 无关键字时直接下推数据库真分页
    if (!normalizedKeyword) {
      const res = await this.dataDictService.listItems({
        paginated: true,
        page: query.page,
        pageSize: query.pageSize,
        scope: 'global',
        categoryName: DEV_PLAN_CATEGORY_NAME,
        createdBy: userId,
        ...(isEnabled !== undefined ? { isEnabled } : {}),
        sortBy: 'updatedAt',
        sortOrder: 'desc',
      });

      const items = res.items
        .filter((row) => isDevPlanKeyOwnedBy(row.title, userId))
        .map(toDevPlanResponse);

      return {
        items,
        total: res.total,
        page: res.page ?? query.page,
        pageSize: res.pageSize ?? query.pageSize,
        totalPages:
          res.totalPages ??
          (res.total === 0 ? 0 : Math.ceil(res.total / query.pageSize)),
      };
    }

    // 有关键字时在服务端匹配标题或正文后再分页切片
    const res = await this.dataDictService.listItems({
      paginated: false,
      page: 1,
      pageSize: 100,
      scope: 'global',
      categoryName: DEV_PLAN_CATEGORY_NAME,
      createdBy: userId,
      ...(isEnabled !== undefined ? { isEnabled } : {}),
      sortBy: 'updatedAt',
      sortOrder: 'desc',
    });

    const matchedItems: DevPlanEntryResponse[] = [];
    for (const row of res.items) {
      if (!isDevPlanKeyOwnedBy(row.title, userId)) {
        continue;
      }
      const entry = toDevPlanResponse(row);
      const matched =
        entry.title.toLowerCase().includes(normalizedKeyword) ||
        entry.content.toLowerCase().includes(normalizedKeyword);
      if (matched) {
        matchedItems.push(entry);
      }
    }

    const total = matchedItems.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);
    const start = (query.page - 1) * query.pageSize;
    return {
      items: matchedItems.slice(start, start + query.pageSize),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages,
    };
  }

  /** 按 ID 查询当前登录用户的单条开发计划详情 */
  async getById(userId: string, id: string): Promise<DevPlanEntryResponse> {
    const item = await this.loadOwnedItem(userId, id);
    return toDevPlanResponse(item);
  }

  /** 新增一条开发计划（绑定个人，不传家庭 ID） */
  async create(
    userId: string,
    input: CreateDevPlanInput,
  ): Promise<DevPlanEntryResponse> {
    const payload: DevPlanPayload = {
      content: input.content,
    };

    const created = await this.dataDictService.createItem(userId, {
      familyId: null,
      categoryName: DEV_PLAN_CATEGORY_NAME,
      title: buildDevPlanKey(userId),
      value: JSON.stringify(payload),
      remark: input.title ?? '',
      sortOrder: 0,
      isEnabled: input.isCompleted ?? false,
    });

    return toDevPlanResponse(created);
  }

  /** 更新当前登录用户的指定开发计划 */
  async update(
    userId: string,
    id: string,
    input: UpdateDevPlanInput,
  ): Promise<DevPlanEntryResponse> {
    const existing = await this.loadOwnedItem(userId, id);
    const currentPayload = parseDevPlanPayload(existing.value);

    const nextPayload: DevPlanPayload = {
      content: input.content !== undefined ? input.content : currentPayload.content,
    };

    const updated = await this.dataDictService.updateItem(userId, id, {
      ...(input.title !== undefined ? { remark: input.title } : {}),
      ...(input.content !== undefined ? { value: JSON.stringify(nextPayload) } : {}),
      ...(input.isCompleted !== undefined ? { isEnabled: input.isCompleted } : {}),
    });

    return toDevPlanResponse(updated);
  }

  /** 单独切换指定开发计划的完成状态 */
  async toggleStatus(
    userId: string,
    id: string,
    isCompleted: boolean,
  ): Promise<DevPlanEntryResponse> {
    await this.loadOwnedItem(userId, id);
    const updated = await this.dataDictService.updateItemStatus(
      userId,
      id,
      isCompleted,
    );
    return toDevPlanResponse(updated);
  }

  /** 删除当前登录用户的指定开发计划 */
  async delete(userId: string, id: string): Promise<void> {
    await this.loadOwnedItem(userId, id);
    await this.dataDictService.deleteItem(id);
  }

  /** 加载并严格校验开发计划条目归属（仅限全局「开发计划」分类且 createdBy === userId） */
  private async loadOwnedItem(
    userId: string,
    id: string,
  ): Promise<DataDictItemResponse> {
    const item = await this.dataDictService.getItemById(id);
    if (
      item.familyId !== null ||
      item.categoryName !== DEV_PLAN_CATEGORY_NAME ||
      item.createdBy !== userId ||
      !isDevPlanKeyOwnedBy(item.title, userId)
    ) {
      throw new NotFoundException('开发计划不存在');
    }
    return item;
  }
}
