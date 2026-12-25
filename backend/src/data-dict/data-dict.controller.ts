import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticationContext } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { uuidSchema } from '../common/schemas/pagination.schema.js';
import { UserPolicy } from '../users/user.policy.js';
import {
  createItemSchema,
  listCategoriesQuerySchema,
  listFamiliesQuerySchema,
  listItemsQuerySchema,
  updateItemSchema,
  updateItemStatusSchema,
  type CreateItemInput,
  type ListCategoriesQuery,
  type ListFamiliesQuery,
  type ListItemsQuery,
  type UpdateItemInput,
  type UpdateItemStatusInput,
} from './data-dict.schemas.js';
import { DataDictService } from './data-dict.service.js';

/**
 * 通用数据字典控制器（/api/v1/data-dict）
 * 所有端点均严格限制仅超级管理员（users.role === 'admin'）可访问。
 */
@ApiTags('data-dict')
@ApiBearerAuth()
@Controller({ path: 'data-dict', version: '1' })
export class DataDictController {
  constructor(
    private readonly dataDictService: DataDictService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 查询全部家庭选项（供数据字典筛选与新建弹窗使用） */
  @Get('families')
  @Can(UserPolicy, 'manage')
  async listFamilies(
    @Query({ schema: listFamiliesQuerySchema }) query: ListFamiliesQuery,
  ) {
    const items = await this.dataDictService.listFamilyOptions(query.keyword);
    return { items };
  }

  /** 查询字典分类列表（只读，分类由字典项增删改事务自动维护） */
  @Get('categories')
  @Can(UserPolicy, 'manage')
  async listCategories(
    @Query({ schema: listCategoriesQuerySchema }) query: ListCategoriesQuery,
  ) {
    const items = await this.dataDictService.listCategories(query);
    return { items };
  }

  /** 多条件查询字典项列表（支持分页与不分页） */
  @Get('items')
  @Can(UserPolicy, 'manage')
  listItems(@Query({ schema: listItemsQuerySchema }) query: ListItemsQuery) {
    return this.dataDictService.listItems(query);
  }

  /** 按 ID 查询单条字典项详情 */
  @Get('items/:id')
  @Can(UserPolicy, 'manage')
  getItem(@Param('id', { schema: uuidSchema }) id: string) {
    return this.dataDictService.getItemById(id);
  }

  /** 新建字典项（所属分类不存在时自动创建） */
  @Post('items')
  @Can(UserPolicy, 'manage')
  @HttpCode(201)
  createItem(@Body({ schema: createItemSchema }) body: CreateItemInput) {
    const user = this.authContext.requireUser();
    return this.dataDictService.createItem(user.id, body);
  }

  /** 更新字典项（familyId 不可修改；切换分类时自动创建新分类并回收空旧分类） */
  @Patch('items/:id')
  @Can(UserPolicy, 'manage')
  updateItem(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateItemSchema }) body: UpdateItemInput,
  ) {
    const user = this.authContext.requireUser();
    return this.dataDictService.updateItem(user.id, id, body);
  }

  /** 单独启停字典项 */
  @Patch('items/:id/status')
  @Can(UserPolicy, 'manage')
  updateItemStatus(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateItemStatusSchema }) body: UpdateItemStatusInput,
  ) {
    const user = this.authContext.requireUser();
    return this.dataDictService.updateItemStatus(user.id, id, body.isEnabled);
  }

  /** 删除字典项（所属分类已无数据时自动回收分类） */
  @Delete('items/:id')
  @Can(UserPolicy, 'manage')
  @HttpCode(204)
  async deleteItem(@Param('id', { schema: uuidSchema }) id: string) {
    await this.dataDictService.deleteItem(id);
  }
}
