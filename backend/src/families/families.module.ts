import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FamilyEntity } from '../database/entities/family.entity.js';
import { FamilyInvitationEntity } from '../database/entities/family-invitation.entity.js';
import { FamilyMemberEntity } from '../database/entities/family-member.entity.js';
import { FamilySettingEntity } from '../database/entities/family-setting.entity.js';
import { UserEntity } from '../database/entities/user.entity.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { FamiliesController } from './families.controller.js';
import { FamiliesRepository } from './families.repository.js';
import { FamiliesService } from './families.service.js';
import { FamilyPolicy } from './family.policy.js';

@Module({
  imports: [
    RbacModule,
    TypeOrmModule.forFeature([
      FamilyEntity,
      FamilyMemberEntity,
      FamilyInvitationEntity,
      FamilySettingEntity,
      UserEntity,
    ]),
  ],
  controllers: [FamiliesController],
  providers: [FamiliesRepository, FamiliesService, FamilyPolicy],
  exports: [FamiliesRepository, FamiliesService, FamilyPolicy],
})
export class FamiliesModule {}
