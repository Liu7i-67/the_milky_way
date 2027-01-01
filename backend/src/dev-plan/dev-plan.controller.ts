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
  createDevPlanSchema,
  listDevPlanQuerySchema,
  toggleDevPlanStatusSchema,
  updateDevPlanSchema,
  type CreateDevPlanInput,
  type ListDevPlanQuery,
  type ToggleDevPlanStatusInput,
  type UpdateDevPlanInput,
} from './dev-plan.schemas.js';
import { DevPlanService } from './dev-plan.service.js';

/**
 * 开发计划控制器（/api/v1/dev-plan）
 * 底层复用通用数据字典表；所有已登录用户均可使用，且严格隔离为仅可读写自己创建的开发计划。
 */
@ApiTags('dev-plan')
@ApiBearerAuth()
@Controller({ path: 'dev-plan', version: '1' })
export class DevPlanController {
  constructor(
    private readonly devPlanService: DevPlanService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 查询当前登录用户的开发计划列表（默认返回未完成，支持状态筛选、关键字与分页） */
  @Get()
  @Can.Anyone()
  list(@Query({ schema: listDevPlanQuerySchema }) query: ListDevPlanQuery) {
    const user = this.authContext.requireUser();
    return this.devPlanService.list(user.id, query);
  }

  /** 按 ID 查询当前登录用户的单条开发计划详情 */
  @Get(':id')
  @Can.Anyone()
  getById(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    return this.devPlanService.getById(user.id, id);
  }

  /** 新增开发计划 */
  @Post()
  @Can.Anyone()
  @HttpCode(201)
  create(@Body({ schema: createDevPlanSchema }) body: CreateDevPlanInput) {
    const user = this.authContext.requireUser();
    return this.devPlanService.create(user.id, body);
  }

  /** 编辑开发计划 */
  @Patch(':id')
  @Can.Anyone()
  update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateDevPlanSchema }) body: UpdateDevPlanInput,
  ) {
    const user = this.authContext.requireUser();
    return this.devPlanService.update(user.id, id, body);
  }

  /** 快速切换开发计划完成状态 */
  @Patch(':id/status')
  @Can.Anyone()
  toggleStatus(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: toggleDevPlanStatusSchema }) body: ToggleDevPlanStatusInput,
  ) {
    const user = this.authContext.requireUser();
    return this.devPlanService.toggleStatus(user.id, id, body.isCompleted);
  }

  /** 删除开发计划 */
  @Delete(':id')
  @Can.Anyone()
  @HttpCode(204)
  async delete(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    await this.devPlanService.delete(user.id, id);
  }
}
