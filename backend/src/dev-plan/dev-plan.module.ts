import { Module } from '@nestjs/common';
import { DataDictModule } from '../data-dict/data-dict.module.js';
import { DevPlanController } from './dev-plan.controller.js';
import { DevPlanService } from './dev-plan.service.js';

/**
 * 开发计划模块
 * 复用 DataDictModule 导出的 DataDictService 将开发计划存储在数据字典「开发计划」分类下。
 */
@Module({
  imports: [DataDictModule],
  controllers: [DevPlanController],
  providers: [DevPlanService],
  exports: [DevPlanService],
})
export class DevPlanModule {}
