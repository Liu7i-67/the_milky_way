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
  createDiarySchema,
  listDiariesQuerySchema,
  updateDiarySchema,
  type CreateDiaryInput,
  type ListDiariesQuery,
  type UpdateDiaryInput,
} from './diary.schemas.js';
import { DiaryService } from './diary.service.js';

/**
 * 个人日记控制器（/api/v1/diaries）
 * 接口无需传入家庭 ID；所有已登录用户均可使用，但严格隔离为仅可读写自己创建的日记。
 */
@ApiTags('diaries')
@ApiBearerAuth()
@Controller({ path: 'diaries', version: '1' })
export class DiaryController {
  constructor(
    private readonly diaryService: DiaryService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 按月查询当前登录用户的日记列表 */
  @Get()
  @Can.Anyone()
  listByMonth(@Query({ schema: listDiariesQuerySchema }) query: ListDiariesQuery) {
    const user = this.authContext.requireUser();
    return this.diaryService.listByMonth(user.id, query.month);
  }

  /** 按 ID 查询当前登录用户的单条日记详情 */
  @Get(':id')
  @Can.Anyone()
  getById(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    return this.diaryService.getById(user.id, id);
  }

  /** 新增日记 */
  @Post()
  @Can.Anyone()
  @HttpCode(201)
  create(@Body({ schema: createDiarySchema }) body: CreateDiaryInput) {
    const user = this.authContext.requireUser();
    return this.diaryService.create(user.id, body);
  }

  /** 编辑日记 */
  @Patch(':id')
  @Can.Anyone()
  update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateDiarySchema }) body: UpdateDiaryInput,
  ) {
    const user = this.authContext.requireUser();
    return this.diaryService.update(user.id, id, body);
  }

  /** 删除日记 */
  @Delete(':id')
  @Can.Anyone()
  @HttpCode(204)
  async delete(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    await this.diaryService.delete(user.id, id);
  }
}
