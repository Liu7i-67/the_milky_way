import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { DataDictService } from '../data-dict/data-dict.service.js';
import type { DataDictItemResponse } from '../data-dict/data-dict.types.js';
import type {
  CreatePasswordBookInput,
  UpdatePasswordBookInput,
} from './password-book.schemas.js';
import {
  PASSWORD_BOOK_CATEGORY_NAME,
  type PasswordBookEntryResponse,
  type PasswordBookListResponse,
  type PasswordBookPayload,
} from './password-book.types.js';

/** 密码本字典项 title 键分隔符（格式：<entryUuid>__<userId>） */
const PASSWORD_KEY_SEPARATOR = '__';

/** 构造全局「密码本」分类下绑定个人的唯一字典项 title 键 */
export function buildPasswordBookKey(userId: string, entryUuid?: string): string {
  return `${entryUuid ?? randomUUID()}${PASSWORD_KEY_SEPARATOR}${userId}`;
}

/** 校验字典项 title 键是否属于指定用户 */
export function isPasswordBookKeyOwnedBy(key: string, userId: string): boolean {
  const suffix = `${PASSWORD_KEY_SEPARATOR}${userId}`;
  return key.endsWith(suffix) && key.length > suffix.length;
}

/** 安全解析字典项 value 中的密码本 JSON 载荷 */
export function parsePasswordBookPayload(raw: string): PasswordBookPayload {
  try {
    const parsed = JSON.parse(raw) as Partial<PasswordBookPayload>;
    return {
      account: typeof parsed.account === 'string' ? parsed.account : '',
      password: typeof parsed.password === 'string' ? parsed.password : '',
      loginUrl: typeof parsed.loginUrl === 'string' ? parsed.loginUrl : '',
      remark: typeof parsed.remark === 'string' ? parsed.remark : '',
    };
  } catch {
    return {
      account: '',
      password: '',
      loginUrl: '',
      remark: '',
    };
  }
}

/** 将数据字典项转换为密码本响应体 */
function toPasswordBookResponse(
  item: DataDictItemResponse,
): PasswordBookEntryResponse {
  const payload = parsePasswordBookPayload(item.value);
  return {
    id: item.id,
    name: item.remark,
    account: payload.account,
    password: payload.password,
    loginUrl: payload.loginUrl,
    remark: payload.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/**
 * 个人密码本业务服务
 * 复用通用 DataDictService 将数据存储在「密码本」全局分类下（family_id 为 NULL），
 * 所有读写删除操作均严格校验 createdBy === 当前登录用户 ID，确保每个人仅可见和管理自己的密码记录。
 */
@Injectable()
export class PasswordBookService {
  constructor(private readonly dataDictService: DataDictService) {}

  /** 查询当前登录用户的密码本条目（支持关键字搜索与分页） */
  async list(
    userId: string,
    keyword?: string,
    page = 1,
    pageSize = 20,
  ): Promise<PasswordBookListResponse> {
    const normalizedKeyword = keyword?.trim().toLowerCase() ?? '';

    // 无关键字时直接下推数据库真分页，避免全量查询与截断
    if (!normalizedKeyword) {
      const res = await this.dataDictService.listItems({
        paginated: true,
        page,
        pageSize,
        scope: 'global',
        categoryName: PASSWORD_BOOK_CATEGORY_NAME,
        createdBy: userId,
        sortBy: 'updatedAt',
        sortOrder: 'desc',
      });

      const items = res.items
        .filter((row) => isPasswordBookKeyOwnedBy(row.title, userId))
        .map(toPasswordBookResponse);

      return {
        items,
        total: res.total,
        page: res.page ?? page,
        pageSize: res.pageSize ?? pageSize,
        totalPages:
          res.totalPages ?? (res.total === 0 ? 0 : Math.ceil(res.total / pageSize)),
      };
    }

    // 有关键字时在服务端匹配名称/账号/登录地址/备注（刻意不匹配密码本身）后再分页切片
    const res = await this.dataDictService.listItems({
      paginated: false,
      page: 1,
      pageSize: 100,
      scope: 'global',
      categoryName: PASSWORD_BOOK_CATEGORY_NAME,
      createdBy: userId,
      sortBy: 'updatedAt',
      sortOrder: 'desc',
    });

    const matchedItems: PasswordBookEntryResponse[] = [];
    for (const row of res.items) {
      if (!isPasswordBookKeyOwnedBy(row.title, userId)) {
        continue;
      }
      const entry = toPasswordBookResponse(row);
      const matched =
        entry.name.toLowerCase().includes(normalizedKeyword) ||
        entry.account.toLowerCase().includes(normalizedKeyword) ||
        entry.loginUrl.toLowerCase().includes(normalizedKeyword) ||
        entry.remark.toLowerCase().includes(normalizedKeyword);
      if (matched) {
        matchedItems.push(entry);
      }
    }

    const total = matchedItems.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    return {
      items: matchedItems.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  /** 按 ID 查询当前登录用户的单条密码本详情 */
  async getById(userId: string, id: string): Promise<PasswordBookEntryResponse> {
    const item = await this.loadOwnedItem(userId, id);
    return toPasswordBookResponse(item);
  }

  /** 新增一条密码本记录（绑定个人，不传家庭 ID） */
  async create(
    userId: string,
    input: CreatePasswordBookInput,
  ): Promise<PasswordBookEntryResponse> {
    const payload: PasswordBookPayload = {
      account: input.account,
      password: input.password,
      loginUrl: input.loginUrl ?? '',
      remark: input.remark ?? '',
    };

    const created = await this.dataDictService.createItem(userId, {
      familyId: null,
      categoryName: PASSWORD_BOOK_CATEGORY_NAME,
      title: buildPasswordBookKey(userId),
      value: JSON.stringify(payload),
      remark: input.name,
      sortOrder: 0,
      isEnabled: true,
    });

    return toPasswordBookResponse(created);
  }

  /** 更新当前登录用户的指定密码本记录 */
  async update(
    userId: string,
    id: string,
    input: UpdatePasswordBookInput,
  ): Promise<PasswordBookEntryResponse> {
    const existing = await this.loadOwnedItem(userId, id);
    const currentPayload = parsePasswordBookPayload(existing.value);

    const nextPayload: PasswordBookPayload = {
      account: input.account !== undefined ? input.account : currentPayload.account,
      password: input.password !== undefined ? input.password : currentPayload.password,
      loginUrl: input.loginUrl !== undefined ? input.loginUrl : currentPayload.loginUrl,
      remark: input.remark !== undefined ? input.remark : currentPayload.remark,
    };

    const updated = await this.dataDictService.updateItem(userId, id, {
      ...(input.name !== undefined ? { remark: input.name } : {}),
      value: JSON.stringify(nextPayload),
    });

    return toPasswordBookResponse(updated);
  }

  /** 将当前登录用户的指定密码本记录置顶（刷新更新时间，不改变密码内容） */
  async promoteToTop(userId: string, id: string): Promise<PasswordBookEntryResponse> {
    await this.loadOwnedItem(userId, id);
    const updated = await this.dataDictService.touchItem(userId, id);
    return toPasswordBookResponse(updated);
  }

  /** 删除当前登录用户的指定密码本记录 */
  async delete(userId: string, id: string): Promise<void> {
    await this.loadOwnedItem(userId, id);
    await this.dataDictService.deleteItem(id);
  }

  /** 加载并严格校验密码本条目归属（仅限全局「密码本」分类且 createdBy === userId） */
  private async loadOwnedItem(
    userId: string,
    id: string,
  ): Promise<DataDictItemResponse> {
    const item = await this.dataDictService.getItemById(id);
    if (
      item.familyId !== null ||
      item.categoryName !== PASSWORD_BOOK_CATEGORY_NAME ||
      item.createdBy !== userId ||
      !isPasswordBookKeyOwnedBy(item.title, userId)
    ) {
      throw new NotFoundException('密码记录不存在');
    }
    return item;
  }
}
