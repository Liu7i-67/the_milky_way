import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  DataDictCategoryEntity,
  DataDictItemEntity,
  FamilyEntity,
  UserEntity,
} from '../database/entities/index.js';
import { UsersModule } from '../users/users.module.js';
import { DataDictController } from './data-dict.controller.js';
import { DataDictService } from './data-dict.service.js';

/**
 * 通用数据字典模块
 * 对外导出纯粹的 DataDictService 供后续业务模块直接注入复用；
 * 通用 HTTP 控制器 /api/v1/data-dict/* 通过 UsersModule 导出的 UserPolicy 限制仅超管可访问。
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataDictCategoryEntity,
      DataDictItemEntity,
      FamilyEntity,
      UserEntity,
    ]),
    UsersModule,
  ],
  controllers: [DataDictController],
  providers: [DataDictService],
  exports: [DataDictService],
})
export class DataDictModule {}
