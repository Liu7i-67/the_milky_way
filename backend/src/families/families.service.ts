import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { AuthorizationService } from '@nestjs/authorization';
import { isUniqueViolation } from '../common/errors/pg-errors.js';
import {
  FAMILY_ROLE_RANK,
  type FamilyRole,
} from '../common/types/domain.types.js';
import { FamilyEntity } from '../database/entities/family.entity.js';
import { FamilyInvitationEntity } from '../database/entities/family-invitation.entity.js';
import { FamilyMemberEntity } from '../database/entities/family-member.entity.js';
import { RbacService } from '../rbac/rbac.service.js';
import {
  toFamilyDetailResponse,
  toFamilyInvitationResponse,
  toFamilyMemberResponse,
  toFamilySettingResponse,
  toFamilySummaryResponse,
  type FamilyDetailResponse,
  type FamilyInvitationResponse,
  type FamilyMemberResponse,
  type FamilySettingResponse,
  type FamilySummaryResponse,
} from './families.mapper.js';
import { FamiliesRepository } from './families.repository.js';
import { FamilyPolicy } from './family.policy.js';
import type {
  AddFamilyMemberInput,
  CreateFamilyInput,
  CreateInvitationInput,
  JoinByInvitationInput,
  LookupFamilyMemberQuery,
  TransferOwnershipInput,
  UpdateFamilyInput,
  UpdateFamilyMemberInput,
} from './families.schemas.js';

const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateInviteCode(length = 8): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
  }
  return code;
}

@Injectable()
export class FamiliesService {
  constructor(
    private readonly familiesRepo: FamiliesRepository,
    private readonly authContext: AuthenticationContext,
    private readonly authorization: AuthorizationService,
    private readonly rbacService: RbacService,
  ) {}

  async listFamiliesForUser(userId: string): Promise<FamilySummaryResponse[]> {
    const { memberships, memberCounts } =
      await this.familiesRepo.listMembershipsByUserId(userId);
    return memberships.map((membership) =>
      toFamilySummaryResponse(
        membership.family,
        membership,
        memberCounts.get(membership.familyId) ?? 0,
      ),
    );
  }

  async listMyFamilies(): Promise<FamilySummaryResponse[]> {
    const user = this.authContext.requireUser();
    return this.listFamiliesForUser(user.id);
  }

  async createFamily(input: CreateFamilyInput): Promise<FamilyDetailResponse> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'create');
    const dataSource = this.familiesRepo.getManagerSource();

    const { family, membership } = await dataSource.transaction(
      async (manager) => {
        const familyRepo = manager.getRepository(FamilyEntity);
        const memberRepo = manager.getRepository(FamilyMemberEntity);

        const createdFamily = await familyRepo.save(
          familyRepo.create({
            name: input.name,
            avatar: input.avatar ?? null,
            description: input.description ?? null,
            createdById: user.id,
            isActive: true,
          }),
        );

        const createdMember = await memberRepo.save(
          memberRepo.create({
            familyId: createdFamily.id,
            userId: user.id,
            role: 'owner',
            alias: null,
            isActive: true,
            lastAccessAt: new Date(),
          }),
        );

        return { family: createdFamily, membership: createdMember };
      },
    );

    return toFamilyDetailResponse(family, membership, 1);
  }

  async getFamily(familyId: string): Promise<FamilyDetailResponse> {
    const { family, membership } = await this.requireFamilyAccess(
      familyId,
      'view',
    );
    const memberCount = await this.familiesRepo.countActiveMembers(familyId);
    return toFamilyDetailResponse(family, membership, memberCount);
  }

  async updateFamily(
    familyId: string,
    input: UpdateFamilyInput,
  ): Promise<FamilyDetailResponse> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'edit_family');
    const { membership } = await this.requireFamilyAccess(familyId, 'update');
    const updated = await this.familiesRepo.updateFamilyFields(familyId, input);
    if (!updated) throw new NotFoundException('Family not found');
    const memberCount = await this.familiesRepo.countActiveMembers(familyId);
    return toFamilyDetailResponse(updated, membership, memberCount);
  }

  async deleteFamily(familyId: string): Promise<void> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'delete_family');
    await this.requireFamilyAccess(familyId, 'delete');
    const deactivated = await this.familiesRepo.deactivateFamily(familyId);
    if (!deactivated) throw new NotFoundException('Family not found');
  }

  async touchFamily(familyId: string): Promise<void> {
    const user = this.authContext.requireUser();
    await this.requireFamilyAccess(familyId, 'view');
    await this.familiesRepo.touchMemberAccess(familyId, user.id, new Date());
  }

  // --- 家庭成员管理 ---

  async listMembers(familyId: string): Promise<FamilyMemberResponse[]> {
    await this.requireFamilyAccess(familyId, 'view');
    const members = await this.familiesRepo.listActiveMembers(familyId);
    return members.map(toFamilyMemberResponse);
  }

  /** 添加家庭成员前校验目标账号是否存在及是否已是当前家庭成员 */
  async lookupMember(
    familyId: string,
    query: LookupFamilyMemberQuery,
  ): Promise<{
    found: boolean;
    alreadyMember: boolean;
    user: {
      id: string;
      username: string;
      nickname: string;
      avatar: string | null;
      status: 'active' | 'disabled';
    } | null;
  }> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'add_member');
    await this.requireFamilyAccess(familyId, 'manageMembers');
    const targetUser = await this.familiesRepo.findUserByIdOrUsername(
      query.userId,
      query.username,
    );
    if (!targetUser) {
      return { found: false, alreadyMember: false, user: null };
    }
    const existing = await this.familiesRepo.findActiveMemberWithUser(
      familyId,
      targetUser.id,
    );
    return {
      found: true,
      alreadyMember: Boolean(existing),
      user: {
        id: targetUser.id,
        username: targetUser.username,
        nickname: targetUser.nickname,
        avatar: targetUser.avatar,
        status: targetUser.status,
      },
    };
  }

  async addMember(
    familyId: string,
    input: AddFamilyMemberInput,
  ): Promise<FamilyMemberResponse> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'add_member');
    const { membership: actorMembership } = await this.requireFamilyAccess(
      familyId,
      'manageMembers',
    );

    if (
      actorMembership.role === 'admin' &&
      FAMILY_ROLE_RANK[input.role] >= FAMILY_ROLE_RANK.admin
    ) {
      throw new ForbiddenException(
        'Only a family owner can assign admin role',
      );
    }

    const targetUser = await this.familiesRepo.findUserByIdOrUsername(
      input.userId,
      input.username,
    );
    if (!targetUser) {
      throw new NotFoundException('Target user not found');
    }

    const dataSource = this.familiesRepo.getManagerSource();
    await dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(FamilyMemberEntity);
      const existing = await memberRepo.findOneBy({
        familyId,
        userId: targetUser.id,
      });

      if (existing?.isActive) {
        throw new ConflictException('User is already a member of this family');
      }

      if (existing) {
        await memberRepo.update(
          { id: existing.id },
          {
            role: input.role,
            alias: input.alias ?? null,
            isActive: true,
          },
        );
      } else {
        try {
          await memberRepo.save(
            memberRepo.create({
              familyId,
              userId: targetUser.id,
              role: input.role,
              alias: input.alias ?? null,
              isActive: true,
            }),
          );
        } catch (error) {
          if (isUniqueViolation(error)) {
            throw new ConflictException(
              'User is already a member of this family',
            );
          }
          throw error;
        }
      }
    });

    const created = await this.familiesRepo.findActiveMemberWithUser(
      familyId,
      targetUser.id,
    );
    if (!created) throw new NotFoundException('Member not found');
    return toFamilyMemberResponse(created);
  }

  async updateMember(
    familyId: string,
    targetUserId: string,
    input: UpdateFamilyMemberInput,
  ): Promise<FamilyMemberResponse> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'edit_member');
    const { membership: actorMembership } = await this.requireFamilyAccess(
      familyId,
      'view',
    );

    const isSelf = user.id === targetUserId;
    if (input.role !== undefined) {
      await this.authorization.authorize(FamilyPolicy, 'manageMembers', user, {
        familyId,
        memberRole: actorMembership.role,
      });
    } else if (!isSelf) {
      await this.authorization.authorize(FamilyPolicy, 'manageMembers', user, {
        familyId,
        memberRole: actorMembership.role,
      });
    }

    const dataSource = this.familiesRepo.getManagerSource();
    await dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(FamilyMemberEntity);
      const target = await memberRepo.findOneBy({
        familyId,
        userId: targetUserId,
        isActive: true,
      });
      if (!target) {
        throw new NotFoundException('Family member not found');
      }

      if (input.role !== undefined && input.role !== target.role) {
        if (actorMembership.role === 'admin') {
          if (
            FAMILY_ROLE_RANK[target.role] >= FAMILY_ROLE_RANK.admin ||
            FAMILY_ROLE_RANK[input.role] >= FAMILY_ROLE_RANK.admin
          ) {
            throw new ForbiddenException(
              'Only a family owner can change admin or owner roles',
            );
          }
        }

        if (target.role === 'owner' && input.role !== 'owner') {
          const ownerCount = await memberRepo.countBy({
            familyId,
            role: 'owner',
            isActive: true,
          });
          if (ownerCount <= 1) {
            throw new BadRequestException(
              'Cannot demote the last owner; transfer ownership first',
            );
          }
        }
      }

      const changes: Partial<Pick<FamilyMemberEntity, 'role' | 'alias'>> = {};
      if (input.role !== undefined) changes.role = input.role;
      if (input.alias !== undefined) changes.alias = input.alias;

      if (Object.keys(changes).length > 0) {
        await memberRepo.update({ id: target.id }, changes);
      }
    });

    const updated = await this.familiesRepo.findActiveMemberWithUser(
      familyId,
      targetUserId,
    );
    if (!updated) throw new NotFoundException('Family member not found');
    return toFamilyMemberResponse(updated);
  }

  async removeMember(familyId: string, targetUserId: string): Promise<void> {
    const user = this.authContext.requireUser();
    const { membership: actorMembership } = await this.requireFamilyAccess(
      familyId,
      'view',
    );

    const isSelf = user.id === targetUserId;
    if (!isSelf) {
      // 移除其他成员需要系统操作权限；本人【退出家庭】不进行 RBAC 权限控制
      await this.rbacService.requirePermission(user, 'families', 'remove_member');
      await this.authorization.authorize(FamilyPolicy, 'manageMembers', user, {
        familyId,
        memberRole: actorMembership.role,
      });
    }

    const dataSource = this.familiesRepo.getManagerSource();
    await dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(FamilyMemberEntity);
      const target = await memberRepo.findOneBy({
        familyId,
        userId: targetUserId,
        isActive: true,
      });
      if (!target) {
        throw new NotFoundException('Family member not found');
      }

      if (
        !isSelf &&
        actorMembership.role === 'admin' &&
        FAMILY_ROLE_RANK[target.role] >= FAMILY_ROLE_RANK.admin
      ) {
        throw new ForbiddenException(
          'Only a family owner can remove an admin or owner',
        );
      }

      if (target.role === 'owner') {
        const ownerCount = await memberRepo.countBy({
          familyId,
          role: 'owner',
          isActive: true,
        });
        if (ownerCount <= 1) {
          throw new BadRequestException(
            'Cannot remove the last owner; transfer ownership or delete the family first',
          );
        }
      }

      await memberRepo.update({ id: target.id }, { isActive: false });
    });
  }

  async transferOwnership(
    familyId: string,
    input: TransferOwnershipInput,
  ): Promise<void> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(
      user,
      'families',
      'transfer_ownership',
    );
    await this.requireFamilyAccess(familyId, 'transferOwnership');

    if (input.newOwnerUserId === user.id) {
      throw new BadRequestException('You are already the owner of this family');
    }

    const dataSource = this.familiesRepo.getManagerSource();
    await dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(FamilyMemberEntity);
      const currentOwner = await memberRepo.findOneBy({
        familyId,
        userId: user.id,
        role: 'owner',
        isActive: true,
      });
      if (!currentOwner) {
        throw new ForbiddenException('Only a family owner can transfer ownership');
      }

      const targetMember = await memberRepo.findOneBy({
        familyId,
        userId: input.newOwnerUserId,
        isActive: true,
      });
      if (!targetMember) {
        throw new NotFoundException(
          'Target user is not an active member of this family',
        );
      }

      await memberRepo.update({ id: currentOwner.id }, { role: 'admin' });
      await memberRepo.update({ id: targetMember.id }, { role: 'owner' });
    });
  }

  // --- 邀请码管理 ---

  async createInvitation(
    familyId: string,
    input: CreateInvitationInput,
  ): Promise<FamilyInvitationResponse> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(
      user,
      'families',
      'create_invitation',
    );
    const { membership } = await this.requireFamilyAccess(
      familyId,
      'manageInvitations',
    );

    if (
      membership.role === 'admin' &&
      FAMILY_ROLE_RANK[input.role] >= FAMILY_ROLE_RANK.admin
    ) {
      throw new ForbiddenException(
        'Only a family owner can create admin invitations',
      );
    }

    const expiresAt = new Date(
      Date.now() + input.expiresInHours * 60 * 60 * 1000,
    );

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const created = await this.familiesRepo.createInvitation({
          familyId,
          code: generateInviteCode(8),
          role: input.role,
          createdById: user.id,
          maxUses: input.maxUses ?? null,
          expiresAt,
        });
        return toFamilyInvitationResponse(created);
      } catch (error) {
        if (isUniqueViolation(error) && attempt < 4) continue;
        throw error;
      }
    }

    throw new ConflictException('Failed to generate unique invitation code');
  }

  async listInvitations(
    familyId: string,
  ): Promise<FamilyInvitationResponse[]> {
    await this.requireFamilyAccess(familyId, 'manageInvitations');
    const list = await this.familiesRepo.listActiveInvitations(familyId);
    return list.map(toFamilyInvitationResponse);
  }

  async revokeInvitation(
    familyId: string,
    invitationId: string,
  ): Promise<void> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(
      user,
      'families',
      'revoke_invitation',
    );
    await this.requireFamilyAccess(familyId, 'manageInvitations');
    const revoked = await this.familiesRepo.revokeInvitation(
      familyId,
      invitationId,
      new Date(),
    );
    if (!revoked) throw new NotFoundException('Invitation not found');
  }

  async joinByInvitation(
    input: JoinByInvitationInput,
  ): Promise<FamilyDetailResponse> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'join_by_code');
    const dataSource = this.familiesRepo.getManagerSource();

    const { family, membership } = await dataSource.transaction(
      async (manager) => {
        const inviteRepo = manager.getRepository(FamilyInvitationEntity);
        const familyRepo = manager.getRepository(FamilyEntity);
        const memberRepo = manager.getRepository(FamilyMemberEntity);

        const invite = await inviteRepo.findOneBy({ code: input.code });
        if (!invite || invite.revokedAt) {
          throw new NotFoundException('Invalid or revoked invitation code');
        }
        if (invite.expiresAt.getTime() <= Date.now()) {
          throw new BadRequestException('Invitation code has expired');
        }

        const targetFamily = await familyRepo.findOneBy({
          id: invite.familyId,
          isActive: true,
        });
        if (!targetFamily) {
          throw new NotFoundException('Family not found');
        }

        const existingMember = await memberRepo.findOneBy({
          familyId: targetFamily.id,
          userId: user.id,
        });
        if (existingMember?.isActive) {
          throw new ConflictException('You are already a member of this family');
        }

        // 使用原子条件自增，防止并发场景下绕过 maxUses 使用次数限制
        const updateResult = await inviteRepo
          .createQueryBuilder()
          .update(FamilyInvitationEntity)
          .set({ usedCount: () => 'used_count + 1' })
          .where('id = :id', { id: invite.id })
          .andWhere('revoked_at IS NULL')
          .andWhere('expires_at > now()')
          .andWhere('(max_uses IS NULL OR used_count < max_uses)')
          .execute();

        if (!updateResult.affected) {
          throw new BadRequestException(
            'Invitation code is no longer valid or has reached its usage limit',
          );
        }

        let member: FamilyMemberEntity;
        if (existingMember) {
          await memberRepo.update(
            { id: existingMember.id },
            {
              role: invite.role,
              alias: input.alias ?? existingMember.alias,
              isActive: true,
              lastAccessAt: new Date(),
            },
          );
          member = await memberRepo.findOneByOrFail({ id: existingMember.id });
        } else {
          member = await memberRepo.save(
            memberRepo.create({
              familyId: targetFamily.id,
              userId: user.id,
              role: invite.role,
              alias: input.alias ?? null,
              isActive: true,
              lastAccessAt: new Date(),
            }),
          );
        }

        return { family: targetFamily, membership: member };
      },
    );

    const memberCount = await this.familiesRepo.countActiveMembers(family.id);
    return toFamilyDetailResponse(family, membership, memberCount);
  }

  // --- 家庭设置 ---

  async listSettings(familyId: string): Promise<FamilySettingResponse[]> {
    await this.requireFamilyAccess(familyId, 'view');
    const list = await this.familiesRepo.listSettings(familyId);
    return list.map(toFamilySettingResponse);
  }

  async getSetting(
    familyId: string,
    key: string,
  ): Promise<FamilySettingResponse> {
    await this.requireFamilyAccess(familyId, 'view');
    const setting = await this.familiesRepo.getSetting(familyId, key);
    if (!setting) throw new NotFoundException(`Setting "${key}" not found`);
    return toFamilySettingResponse(setting);
  }

  async upsertSetting(
    familyId: string,
    key: string,
    value: unknown,
  ): Promise<FamilySettingResponse> {
    const user = this.authContext.requireUser();
    const existing = await this.familiesRepo.getSetting(familyId, key);
    await this.rbacService.requirePermission(
      user,
      'families',
      existing ? 'edit_setting' : 'create_setting',
    );
    await this.requireFamilyAccess(familyId, 'writeSettings');
    const saved = await this.familiesRepo.upsertSetting(
      familyId,
      key,
      value,
      user.id,
    );
    return toFamilySettingResponse(saved);
  }

  async deleteSetting(familyId: string, key: string): Promise<void> {
    const user = this.authContext.requireUser();
    await this.rbacService.requirePermission(user, 'families', 'delete_setting');
    await this.requireFamilyAccess(familyId, 'deleteSettings');
    const deleted = await this.familiesRepo.deleteSetting(familyId, key);
    if (!deleted) throw new NotFoundException(`Setting "${key}" not found`);
  }

  // --- 内部辅助方法 ---

  private async requireFamilyAccess(
    familyId: string,
    ability:
      | 'view'
      | 'update'
      | 'delete'
      | 'manageMembers'
      | 'manageInvitations'
      | 'transferOwnership'
      | 'writeSettings'
      | 'deleteSettings',
  ): Promise<{ family: FamilyEntity; membership: FamilyMemberEntity }> {
    const user = this.authContext.requireUser();
    const membership = await this.familiesRepo.findActiveMembership(
      familyId,
      user.id,
    );

    if (!membership) {
      // 对非成员统一返回 404，防止通过枚举探测家庭 ID 是否存在
      throw new NotFoundException('Family not found');
    }

    await this.authorization.authorize(FamilyPolicy, ability, user, {
      familyId,
      memberRole: membership.role as FamilyRole,
    });

    return { family: membership.family, membership };
  }
}
