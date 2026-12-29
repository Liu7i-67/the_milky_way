import { Module } from '@nestjs/common';
import { DataDictModule } from '../data-dict/data-dict.module.js';
import { FamiliesModule } from '../families/families.module.js';
import { GiftLedgerController } from './gift-ledger.controller.js';
import { GiftLedgerService } from './gift-ledger.service.js';

/**
 * 礼记（人情往来）模块
 * 复用 DataDictModule 导出的 DataDictService 将数据存储在数据字典表（按家庭隔离），
 * 并依赖 FamiliesModule 的 FamiliesRepository 校验家庭存在性与成员访问权限。
 */
@Module({
  imports: [DataDictModule, FamiliesModule],
  controllers: [GiftLedgerController],
  providers: [GiftLedgerService],
  exports: [GiftLedgerService],
})
export class GiftLedgerModule {}
