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
  createContactSchema,
  createRecordSchema,
  familyIdQuerySchema,
  listContactsQuerySchema,
  listRecordsQuerySchema,
  updateContactSchema,
  updateRecordSchema,
  type CreateContactInput,
  type CreateRecordInput,
  type FamilyIdQuery,
  type ListContactsQuery,
  type ListRecordsQuery,
  type UpdateContactInput,
  type UpdateRecordInput,
} from './gift-ledger.schemas.js';
import { GiftLedgerService } from './gift-ledger.service.js';

/**
 * 礼记（人情往来）控制器（/api/v1/gift-ledger）
 * 所有接口均强制要求传入 familyId，并在服务层校验当前用户对该家庭的访问权限。
 */
@ApiTags('gift-ledger')
@ApiBearerAuth()
@Controller({ path: 'gift-ledger', version: '1' })
export class GiftLedgerController {
  constructor(
    private readonly giftLedgerService: GiftLedgerService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 查询家庭联系人列表及对应往来总金额汇总 */
  @Get('contacts')
  @Can.Anyone()
  listContacts(
    @Query({ schema: listContactsQuerySchema }) query: ListContactsQuery,
  ) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.listContacts(user, query);
  }

  /** 按 ID 查询单个联系人详情 */
  @Get('contacts/:id')
  @Can.Anyone()
  getContact(
    @Param('id', { schema: uuidSchema }) id: string,
    @Query({ schema: familyIdQuerySchema }) query: FamilyIdQuery,
  ) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.getContactById(user, query.familyId, id);
  }

  /** 新建家庭联系人 */
  @Post('contacts')
  @Can.Anyone()
  @HttpCode(201)
  createContact(
    @Body({ schema: createContactSchema }) body: CreateContactInput,
  ) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.createContact(user, body);
  }

  /** 编辑家庭联系人 */
  @Patch('contacts/:id')
  @Can.Anyone()
  updateContact(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateContactSchema }) body: UpdateContactInput,
  ) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.updateContact(user, id, body);
  }

  /** 删除家庭联系人（同时级联删除关联往来记录） */
  @Delete('contacts/:id')
  @Can.Anyone()
  @HttpCode(204)
  async deleteContact(
    @Param('id', { schema: uuidSchema }) id: string,
    @Query({ schema: familyIdQuerySchema }) query: FamilyIdQuery,
  ) {
    const user = this.authContext.requireUser();
    await this.giftLedgerService.deleteContact(user, query.familyId, id);
  }

  /** 查询家庭人情往来记录列表（支持多条件筛选） */
  @Get('records')
  @Can.Anyone()
  listRecords(
    @Query({ schema: listRecordsQuerySchema }) query: ListRecordsQuery,
  ) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.listRecords(user, query);
  }

  /** 新增人情往来记录 */
  @Post('records')
  @Can.Anyone()
  @HttpCode(201)
  createRecord(@Body({ schema: createRecordSchema }) body: CreateRecordInput) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.createRecord(user, body);
  }

  /** 编辑人情往来记录 */
  @Patch('records/:id')
  @Can.Anyone()
  updateRecord(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateRecordSchema }) body: UpdateRecordInput,
  ) {
    const user = this.authContext.requireUser();
    return this.giftLedgerService.updateRecord(user, id, body);
  }

  /** 删除人情往来记录 */
  @Delete('records/:id')
  @Can.Anyone()
  @HttpCode(204)
  async deleteRecord(
    @Param('id', { schema: uuidSchema }) id: string,
    @Query({ schema: familyIdQuerySchema }) query: FamilyIdQuery,
  ) {
    const user = this.authContext.requireUser();
    await this.giftLedgerService.deleteRecord(user, query.familyId, id);
  }
}
