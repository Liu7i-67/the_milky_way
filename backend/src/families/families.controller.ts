import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Can } from '@nestjs/authorization';
import { uuidSchema } from '../common/schemas/pagination.schema.js';
import { FamiliesService } from './families.service.js';
import {
  addFamilyMemberSchema,
  createFamilySchema,
  createInvitationSchema,
  familySettingKeySchema,
  joinByInvitationSchema,
  lookupFamilyMemberQuerySchema,
  transferOwnershipSchema,
  updateFamilyMemberSchema,
  updateFamilySchema,
  upsertFamilySettingSchema,
  type AddFamilyMemberInput,
  type CreateFamilyInput,
  type CreateInvitationInput,
  type JoinByInvitationInput,
  type LookupFamilyMemberQuery,
  type TransferOwnershipInput,
  type UpdateFamilyInput,
  type UpdateFamilyMemberInput,
  type UpsertFamilySettingInput,
} from './families.schemas.js';

@ApiTags('families')
@ApiBearerAuth()
@Controller({ path: 'families', version: '1' })
export class FamiliesController {
  constructor(private readonly familiesService: FamiliesService) {}

  @Post()
  @Can.Anyone()
  createFamily(@Body({ schema: createFamilySchema }) body: CreateFamilyInput) {
    return this.familiesService.createFamily(body);
  }

  @Get()
  @Can.Anyone()
  listMyFamilies() {
    return this.familiesService.listMyFamilies();
  }

  // 静态路由必须在 ':familyId' 动态参数路由之前声明
  @Post('join')
  @Can.Anyone()
  @HttpCode(200)
  joinByInvitation(
    @Body({ schema: joinByInvitationSchema }) body: JoinByInvitationInput,
  ) {
    return this.familiesService.joinByInvitation(body);
  }

  @Get(':familyId')
  @Can.Anyone()
  getFamily(@Param('familyId', { schema: uuidSchema }) familyId: string) {
    return this.familiesService.getFamily(familyId);
  }

  @Patch(':familyId')
  @Can.Anyone()
  updateFamily(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Body({ schema: updateFamilySchema }) body: UpdateFamilyInput,
  ) {
    return this.familiesService.updateFamily(familyId, body);
  }

  @Delete(':familyId')
  @Can.Anyone()
  @HttpCode(204)
  async deleteFamily(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
  ) {
    await this.familiesService.deleteFamily(familyId);
  }

  @Post(':familyId/touch')
  @Can.Anyone()
  @HttpCode(204)
  async touchFamily(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
  ) {
    await this.familiesService.touchFamily(familyId);
  }

  // --- 家庭成员管理 ---

  @Get(':familyId/members')
  @Can.Anyone()
  listMembers(@Param('familyId', { schema: uuidSchema }) familyId: string) {
    return this.familiesService.listMembers(familyId);
  }

  /** 添加成员前按用户名或 UUID 查询校验目标账号是否存在 */
  @Get(':familyId/members/lookup')
  @Can.Anyone()
  lookupMember(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Query({ schema: lookupFamilyMemberQuerySchema })
    query: LookupFamilyMemberQuery,
  ) {
    return this.familiesService.lookupMember(familyId, query);
  }

  @Post(':familyId/members')
  @Can.Anyone()
  addMember(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Body({ schema: addFamilyMemberSchema }) body: AddFamilyMemberInput,
  ) {
    return this.familiesService.addMember(familyId, body);
  }

  @Patch(':familyId/members/:userId')
  @Can.Anyone()
  updateMember(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Param('userId', { schema: uuidSchema }) userId: string,
    @Body({ schema: updateFamilyMemberSchema }) body: UpdateFamilyMemberInput,
  ) {
    return this.familiesService.updateMember(familyId, userId, body);
  }

  @Delete(':familyId/members/:userId')
  @Can.Anyone()
  @HttpCode(204)
  async removeMember(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Param('userId', { schema: uuidSchema }) userId: string,
  ) {
    await this.familiesService.removeMember(familyId, userId);
  }

  @Post(':familyId/transfer-ownership')
  @Can.Anyone()
  @HttpCode(204)
  async transferOwnership(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Body({ schema: transferOwnershipSchema }) body: TransferOwnershipInput,
  ) {
    await this.familiesService.transferOwnership(familyId, body);
  }

  // --- 邀请码管理 ---

  @Post(':familyId/invitations')
  @Can.Anyone()
  createInvitation(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Body({ schema: createInvitationSchema }) body: CreateInvitationInput,
  ) {
    return this.familiesService.createInvitation(familyId, body);
  }

  @Get(':familyId/invitations')
  @Can.Anyone()
  listInvitations(@Param('familyId', { schema: uuidSchema }) familyId: string) {
    return this.familiesService.listInvitations(familyId);
  }

  @Delete(':familyId/invitations/:invitationId')
  @Can.Anyone()
  @HttpCode(204)
  async revokeInvitation(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Param('invitationId', { schema: uuidSchema }) invitationId: string,
  ) {
    await this.familiesService.revokeInvitation(familyId, invitationId);
  }

  // --- 家庭设置 ---

  @Get(':familyId/settings')
  @Can.Anyone()
  listSettings(@Param('familyId', { schema: uuidSchema }) familyId: string) {
    return this.familiesService.listSettings(familyId);
  }

  @Get(':familyId/settings/:key')
  @Can.Anyone()
  getSetting(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Param('key', { schema: familySettingKeySchema }) key: string,
  ) {
    return this.familiesService.getSetting(familyId, key);
  }

  @Put(':familyId/settings/:key')
  @Can.Anyone()
  upsertSetting(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Param('key', { schema: familySettingKeySchema }) key: string,
    @Body({ schema: upsertFamilySettingSchema }) body: UpsertFamilySettingInput,
  ) {
    return this.familiesService.upsertSetting(familyId, key, body.value);
  }

  @Delete(':familyId/settings/:key')
  @Can.Anyone()
  @HttpCode(204)
  async deleteSetting(
    @Param('familyId', { schema: uuidSchema }) familyId: string,
    @Param('key', { schema: familySettingKeySchema }) key: string,
  ) {
    await this.familiesService.deleteSetting(familyId, key);
  }
}
