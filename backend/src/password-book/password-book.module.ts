import { Module } from '@nestjs/common';
import { DataDictModule } from '../data-dict/data-dict.module.js';
import { PasswordBookController } from './password-book.controller.js';
import { PasswordBookService } from './password-book.service.js';

/**
 * 个人密码本模块
 * 复用 DataDictModule 导出的 DataDictService 将密码记录存储在数据字典「密码本」分类下。
 */
@Module({
  imports: [DataDictModule],
  controllers: [PasswordBookController],
  providers: [PasswordBookService],
  exports: [PasswordBookService],
})
export class PasswordBookModule {}
