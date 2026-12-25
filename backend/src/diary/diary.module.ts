import { Module } from '@nestjs/common';
import { DataDictModule } from '../data-dict/data-dict.module.js';
import { DiaryController } from './diary.controller.js';
import { DiaryService } from './diary.service.js';

/**
 * 个人日记模块
 * 复用 DataDictModule 导出的 DataDictService 将日记存储在数据字典「日记」分类下。
 */
@Module({
  imports: [DataDictModule],
  controllers: [DiaryController],
  providers: [DiaryService],
  exports: [DiaryService],
})
export class DiaryModule {}
