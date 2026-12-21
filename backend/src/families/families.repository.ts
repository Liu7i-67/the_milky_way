import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  In,
  IsNull,
  Repository,
  type QueryDeepPartialEntity,
} from 'typeorm';
import type { FamilyRole } from '../common/types/domain.types.js';
import { FamilyEntity } from '../database/entities/family.entity.js';
import { FamilyInvitationEntity } from '../database/entities/family-invitation.entity.js';
import { FamilyMemberEntity } from '../database/entities/family-member.entity.js';
import { FamilySettingEntity } from '../database/entities/family-setting.entity.js';
import { UserEntity } from '../database/entities/user.entity.js';

@Injectable()
export class FamiliesRepository {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(FamilyEntity)
    private readonly families: Repository<FamilyEntity>,
    @InjectRepository(FamilyMemberEntity)
    private readonly members: Repository<FamilyMemberEntity>,
    @InjectRepository(FamilyInvitationEntity)
    private readonly invitations: Repository<FamilyInvitationEntity>,
    @InjectRepository(FamilySettingEntity)
    private readonly settings: Repository<FamilySettingEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
  ) {}

  getManagerSource(): DataSource {
    return this.dataSource;
  }

  async findActiveFamilyById(familyId: string): Promise<FamilyEntity | null> {
    return this.families.findOneBy({ id: familyId, isActive: true });
  }

  async findActiveMembership(
    familyId: string,
    userId: string,
  ): Promise<FamilyMemberEntity | null> {
    return this.members.findOne({
      where: {
        familyId,
        userId,
        isActive: true,
        family: { isActive: true },
      },
      relations: { family: true },
    });
  }

  async listMembershipsByUserId(userId: string): Promise<{
    memberships: FamilyMemberEntity[];
    memberCounts: Map<string, number>;
  }> {
    const memberships = await this.members.find({
      where: {
        userId,
        isActive: true,
        family: { isActive: true },
      },
      relations: { family: true },
      order: { lastAccessAt: 'DESC', joinedAt: 'ASC' },
    });

    const memberCounts = new Map<string, number>();
    if (memberships.length === 0) {
      return { memberships, memberCounts };
    }

    const familyIds = memberships.map((m) => m.familyId);
    const counts = await this.members
      .createQueryBuilder('m')
      .select('m.family_id', 'familyId')
      .addSelect('COUNT(*)::int', 'count')
      .where('m.family_id IN (:...familyIds)', { familyIds })
      .andWhere('m.is_active = true')
      .groupBy('m.family_id')
      .getRawMany<{ familyId: string; count: number }>();

    for (const row of counts) {
      memberCounts.set(row.familyId, Number(row.count));
    }

    return { memberships, memberCounts };
  }

  async countActiveMembers(familyId: string): Promise<number> {
    return this.members.countBy({ familyId, isActive: true });
  }

  async listActiveMembers(familyId: string): Promise<FamilyMemberEntity[]> {
    return this.members.find({
      where: {
        familyId,
        isActive: true,
        user: { status: 'active' },
      },
      relations: { user: true },
      order: { joinedAt: 'ASC' },
    });
  }

  async findUserByIdOrUsername(
    userId?: string,
    username?: string,
  ): Promise<UserEntity | null> {
    if (userId) {
      return this.users.findOneBy({ id: userId, status: 'active' });
    }
    if (username) {
      return this.users.findOneBy({
        username: username.toLowerCase(),
        status: 'active',
      });
    }
    return null;
  }

  async updateFamilyFields(
    familyId: string,
    changes: Partial<Pick<FamilyEntity, 'name' | 'avatar' | 'description'>>,
  ): Promise<FamilyEntity | null> {
    if (Object.keys(changes).length === 0) {
      return this.findActiveFamilyById(familyId);
    }
    const result = await this.families.update(
      { id: familyId, isActive: true },
      changes,
    );
    if (!result.affected) return null;
    return this.findActiveFamilyById(familyId);
  }

  async deactivateFamily(familyId: string): Promise<boolean> {
    const result = await this.families.update(
      { id: familyId, isActive: true },
      { isActive: false },
    );
    return (result.affected ?? 0) > 0;
  }

  async touchMemberAccess(
    familyId: string,
    userId: string,
    at: Date,
  ): Promise<boolean> {
    const result = await this.members.update(
      { familyId, userId, isActive: true },
      { lastAccessAt: at },
    );
    return (result.affected ?? 0) > 0;
  }

  async findActiveMemberWithUser(
    familyId: string,
    userId: string,
  ): Promise<FamilyMemberEntity | null> {
    return this.members.findOne({
      where: { familyId, userId, isActive: true },
      relations: { user: true },
    });
  }

  async listActiveMembersByUserIds(
    familyId: string,
    userIds: string[],
  ): Promise<FamilyMemberEntity[]> {
    if (userIds.length === 0) return [];
    return this.members.findBy({
      familyId,
      userId: In(userIds),
      isActive: true,
    });
  }

  async setMemberRole(
    familyId: string,
    userId: string,
    role: FamilyRole,
  ): Promise<boolean> {
    const result = await this.members.update(
      { familyId, userId, isActive: true },
      { role },
    );
    return (result.affected ?? 0) > 0;
  }

  // --- 邀请码管理 ---

  async createInvitation(
    data: Pick<
      FamilyInvitationEntity,
      'familyId' | 'code' | 'role' | 'createdById' | 'maxUses' | 'expiresAt'
    >,
  ): Promise<FamilyInvitationEntity> {
    const entity = this.invitations.create(data);
    return this.invitations.save(entity);
  }

  async listActiveInvitations(
    familyId: string,
  ): Promise<FamilyInvitationEntity[]> {
    return this.invitations.find({
      where: { familyId, revokedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async revokeInvitation(
    familyId: string,
    invitationId: string,
    at: Date,
  ): Promise<boolean> {
    const result = await this.invitations.update(
      { id: invitationId, familyId, revokedAt: IsNull() },
      { revokedAt: at },
    );
    return (result.affected ?? 0) > 0;
  }

  // --- 家庭设置 ---

  async listSettings(familyId: string): Promise<FamilySettingEntity[]> {
    return this.settings.find({
      where: { familyId },
      order: { key: 'ASC' },
    });
  }

  async getSetting(
    familyId: string,
    key: string,
  ): Promise<FamilySettingEntity | null> {
    return this.settings.findOneBy({ familyId, key });
  }

  async upsertSetting(
    familyId: string,
    key: string,
    value: unknown,
    updatedById: string,
  ): Promise<FamilySettingEntity> {
    await this.settings.upsert(
      {
        familyId,
        key,
        value: value as QueryDeepPartialEntity<unknown>,
        updatedById,
      },
      { conflictPaths: ['familyId', 'key'] },
    );
    return this.settings.findOneByOrFail({ familyId, key });
  }

  async deleteSetting(familyId: string, key: string): Promise<boolean> {
    const result = await this.settings.delete({ familyId, key });
    return (result.affected ?? 0) > 0;
  }
}
