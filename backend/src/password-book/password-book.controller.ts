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
import {
  createPasswordBookSchema,
  listPasswordBookQuerySchema,
  updatePasswordBookSchema,
  type CreatePasswordBookInput,
  type ListPasswordBookQuery,
  type UpdatePasswordBookInput,
} from './password-book.schemas.js';
import { PasswordBookService } from './password-book.service.js';

/**
 * 个人密码本控制器（/api/v1/password-book）
 * 接口无需传入家庭 ID；所有已登录用户均可使用，但严格隔离为仅可读写自己创建的密码记录。
 */
@ApiTags('password-book')
@ApiBearerAuth()
@Controller({ path: 'password-book', version: '1' })
export class PasswordBookController {
  constructor(
    private readonly passwordBookService: PasswordBookService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 查询当前登录用户的密码本条目列表（支持关键字与分页） */
  @Get()
  @Can.Anyone()
  list(@Query({ schema: listPasswordBookQuerySchema }) query: ListPasswordBookQuery) {
    const user = this.authContext.requireUser();
    return this.passwordBookService.list(user.id, query.keyword, query.page, query.pageSize);
  }

  /** 按 ID 查询当前登录用户的单条密码本详情 */
  @Get(':id')
  @Can.Anyone()
  getById(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    return this.passwordBookService.getById(user.id, id);
  }

  /** 新增密码本记录 */
  @Post()
  @Can.Anyone()
  @HttpCode(201)
  create(@Body({ schema: createPasswordBookSchema }) body: CreatePasswordBookInput) {
    const user = this.authContext.requireUser();
    return this.passwordBookService.create(user.id, body);
  }

  /** 编辑密码本记录 */
  @Patch(':id')
  @Can.Anyone()
  update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updatePasswordBookSchema }) body: UpdatePasswordBookInput,
  ) {
    const user = this.authContext.requireUser();
    return this.passwordBookService.update(user.id, id, body);
  }

  /** 复制密码内容后将该记录排到列表第一位（仅刷新更新时间，不改变业务内容） */
  @Post(':id/promote')
  @Can.Anyone()
  @HttpCode(200)
  promote(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    return this.passwordBookService.promoteToTop(user.id, id);
  }

  /** 删除密码本记录 */
  @Delete(':id')
  @Can.Anyone()
  @HttpCode(204)
  async delete(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    await this.passwordBookService.delete(user.id, id);
  }
}
