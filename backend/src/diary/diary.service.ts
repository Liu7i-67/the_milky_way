import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import type { CreateDiaryInput, UpdateDiaryInput } from './diary.schemas.js';
import {
  DIARY_CATEGORY_NAME,
  type DiaryEntryResponse,
  type DiaryMonthListResponse,
} from './diary.types.js';

/** 日记字典项 title 键分隔符（格式：YYYY-MM-DD__<userId>） */
const DIARY_KEY_SEPARATOR = '__';

/** 构造全局「日记」分类下用户与日期唯一的字典项 title 键 */
export function buildDiaryKey(date: string, userId: string): string {
  return `${date}${DIARY_KEY_SEPARATOR}${userId}`;
}

/** 从字典项 title 键中解析指定用户的日记日期；不匹配时返回 null */
export function parseDiaryDateFromKey(key: string, userId: string): string | null {
  const suffix = `${DIARY_KEY_SEPARATOR}${userId}`;
  if (!key.endsWith(suffix)) return null;
  const datePart = key.slice(0, -suffix.length);
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(datePart)) {
    return null;
  }
  return datePart;
}

/** 获取当前本地月份（YYYY-MM） */
function getCurrentMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/** 将数据字典项响应转换为日记条目响应 */
function toDiaryResponse(
  item: DataDictItemResponse,
  date: string,
): DiaryEntryResponse {
  return {
    id: item.id,
    date,
    title: item.remark,
    content: item.value,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/**
 * 日记业务服务
 * 复用通用 DataDictService 将数据存储在「日记」全局分类下（family_id 为 NULL），
 * 所有读写删除操作均严格校验 createdBy === 当前登录用户 ID，确保每个人仅可见和管理自己的日记。
 */
@Injectable()
export class DiaryService {
  constructor(private readonly dataDictService: DataDictService) {}

  /** 查询当前登录用户指定月份的全部日记 */
  async listByMonth(
    userId: string,
    month?: string,
  ): Promise<DiaryMonthListResponse> {
    const targetMonth = month ?? getCurrentMonth();
    const res = await this.dataDictService.listItems({
      paginated: false,
      page: 1,
      pageSize: 100,
      scope: 'global',
      categoryName: DIARY_CATEGORY_NAME,
      createdBy: userId,
      title: `${targetMonth}-`,
      sortBy: 'title',
      sortOrder: 'asc',
    });

    const items: DiaryEntryResponse[] = [];
    for (const row of res.items) {
      const date = parseDiaryDateFromKey(row.title, userId);
      if (date && date.startsWith(`${targetMonth}-`)) {
        items.push(toDiaryResponse(row, date));
      }
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    return { month: targetMonth, items };
  }

  /** 按 ID 查询当前登录用户的单条日记详情 */
  async getById(userId: string, id: string): Promise<DiaryEntryResponse> {
    const { item, date } = await this.loadOwnedDiaryItem(userId, id);
    return toDiaryResponse(item, date);
  }

  /** 新增一条日记（同一用户同一日期仅允许存在一篇日记） */
  async create(
    userId: string,
    input: CreateDiaryInput,
  ): Promise<DiaryEntryResponse> {
    const key = buildDiaryKey(input.date, userId);
    try {
      const created = await this.dataDictService.createItem(userId, {
        familyId: null,
        categoryName: DIARY_CATEGORY_NAME,
        title: key,
        value: input.content,
        remark: input.title,
        sortOrder: 0,
        isEnabled: true,
      });
      return toDiaryResponse(created, input.date);
    } catch (error) {
      if (error instanceof ConflictException) {
        throw new ConflictException('该日期已存在日记，请直接编辑');
      }
      throw error;
    }
  }

  /** 更新当前登录用户的指定日记 */
  async update(
    userId: string,
    id: string,
    input: UpdateDiaryInput,
  ): Promise<DiaryEntryResponse> {
    const { date } = await this.loadOwnedDiaryItem(userId, id);
    const updated = await this.dataDictService.updateItem(userId, id, {
      ...(input.content !== undefined ? { value: input.content } : {}),
      ...(input.title !== undefined ? { remark: input.title } : {}),
    });
    return toDiaryResponse(updated, date);
  }

  /** 删除当前登录用户的指定日记 */
  async delete(userId: string, id: string): Promise<void> {
    await this.loadOwnedDiaryItem(userId, id);
    await this.dataDictService.deleteItem(id);
  }

  /** 加载并校验日记归属（仅限全局「日记」分类且 createdBy === userId） */
  private async loadOwnedDiaryItem(
    userId: string,
    id: string,
  ): Promise<{ item: DataDictItemResponse; date: string }> {
    const item = await this.dataDictService.getItemById(id);
    if (
      item.familyId !== null ||
      item.categoryName !== DIARY_CATEGORY_NAME ||
      item.createdBy !== userId
    ) {
      throw new NotFoundException('日记不存在');
    }
    const date = parseDiaryDateFromKey(item.title, userId);
    if (!date) {
      throw new NotFoundException('日记不存在');
    }
    return { item, date };
  }
}
