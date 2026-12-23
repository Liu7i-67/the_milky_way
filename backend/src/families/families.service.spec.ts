import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth.types.js';
import { FamilyEntity } from '../database/entities/family.entity.js';
import { FamilyMemberEntity } from '../database/entities/family-member.entity.js';
import { RbacService } from '../rbac/rbac.service.js';
import { FamiliesRepository } from './families.repository.js';
import { FamiliesService } from './families.service.js';
import { FamilyPolicy } from './family.policy.js';

const now = new Date('2026-12-21T04:00:00.000Z');
const ownerUser: AuthUser = {
  id: '00000000-0000-0000-0000-000000000001',
  username: 'owner',
  nickname: 'Owner',
  avatar: null,
  email: null,
  phone: null,
  role: 'user',
  status: 'active',
  lastLoginAt: null,
  createdAt: now,
  updatedAt: now,
};
const familyId = '11111111-1111-1111-1111-111111111111';

function makeFamily(): FamilyEntity {
  return Object.assign(new FamilyEntity(), {
    id: familyId,
    name: '银河家庭',
    avatar: null,
    description: null,
    createdById: ownerUser.id,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });
}

function makeMembership(role: FamilyMemberEntity['role'], userId = ownerUser.id) {
  return Object.assign(new FamilyMemberEntity(), {
    id: '22222222-2222-2222-2222-222222222222',
    familyId,
    userId,
    role,
    alias: null,
    isActive: true,
    lastAccessAt: now,
    joinedAt: now,
    updatedAt: now,
    family: makeFamily(),
  });
}

describe('FamiliesService', () => {
  const memberRepoMock = {
    findOneBy: vi.fn(),
    countBy: vi.fn(),
    update: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x: unknown) => x),
  };

  const familyRepoMock = {
    save: vi.fn(),
    create: vi.fn((x: unknown) => x),
    findOneBy: vi.fn(),
  };

  const dataSourceMock = {
    transaction: vi.fn(async (cb: (manager: unknown) => Promise<unknown>) =>
      cb({
        getRepository: (entity: unknown) => {
          if (entity === FamilyEntity) return familyRepoMock;
          if (entity === FamilyMemberEntity) return memberRepoMock;
          throw new Error('Unexpected entity repository');
        },
      }),
    ),
  };

  const familiesRepo = {
    getManagerSource: vi.fn(() => dataSourceMock),
    findActiveMembership: vi.fn(),
    countActiveMembers: vi.fn(),
    findUserByIdOrUsername: vi.fn(),
    findActiveMemberWithUser: vi.fn(),
    deactivateFamily: vi.fn(),
    createInvitation: vi.fn(),
    listActiveInvitations: vi.fn(),
    revokeInvitation: vi.fn(),
    listSettings: vi.fn(),
    getSetting: vi.fn(),
    upsertSetting: vi.fn(),
    deleteSetting: vi.fn(),
    touchMemberAccess: vi.fn(),
  };

  const authContext = {
    requireUser: vi.fn(() => ownerUser),
  };

  const rbacService = {
    requirePermission: vi.fn().mockResolvedValue({}),
  };

  let service: FamiliesService;

  beforeEach(async () => {
    vi.clearAllMocks();
    authContext.requireUser.mockReturnValue(ownerUser);
    rbacService.requirePermission.mockResolvedValue({});

    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [
        FamiliesService,
        FamilyPolicy,
        { provide: FamiliesRepository, useValue: familiesRepo },
        { provide: AuthenticationContext, useValue: authContext },
        { provide: RbacService, useValue: rbacService },
      ],
    }).compile();

    service = moduleRef.get(FamiliesService);
  });

  it('returns 404 when caller is not a member (prevents family ID probing)', async () => {
    familiesRepo.findActiveMembership.mockResolvedValue(null);
    await expect(service.getFamily(familyId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('prevents removing the last owner of a family', async () => {
    familiesRepo.findActiveMembership.mockResolvedValue(makeMembership('owner'));
    memberRepoMock.findOneBy.mockResolvedValue(makeMembership('owner'));
    memberRepoMock.countBy.mockResolvedValue(1);

    await expect(
      service.removeMember(familyId, ownerUser.id),
    ).rejects.toThrow(BadRequestException);
    expect(memberRepoMock.update).not.toHaveBeenCalled();
  });

  it('prevents an admin from assigning admin role to a new member', async () => {
    familiesRepo.findActiveMembership.mockResolvedValue(makeMembership('admin'));
    await expect(
      service.addMember(familyId, {
        username: 'bob',
        role: 'admin',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents demoting the last owner', async () => {
    familiesRepo.findActiveMembership.mockResolvedValue(makeMembership('owner'));
    memberRepoMock.findOneBy.mockResolvedValue(makeMembership('owner'));
    memberRepoMock.countBy.mockResolvedValue(1);

    await expect(
      service.updateMember(familyId, ownerUser.id, { role: 'member' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('transfers ownership atomically by demoting old owner to admin and promoting target', async () => {
    const newOwnerId = '00000000-0000-0000-0000-000000000022';
    const current = makeMembership('owner', ownerUser.id);
    const target = Object.assign(makeMembership('member', newOwnerId), {
      id: '33333333-3333-3333-3333-333333333333',
    });

    familiesRepo.findActiveMembership.mockResolvedValue(current);
    memberRepoMock.findOneBy
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(target);

    await service.transferOwnership(familyId, { newOwnerUserId: newOwnerId });

    expect(memberRepoMock.update).toHaveBeenNthCalledWith(
      1,
      { id: current.id },
      { role: 'admin' },
    );
    expect(memberRepoMock.update).toHaveBeenNthCalledWith(
      2,
      { id: target.id },
      { role: 'owner' },
    );
  });

  it('本人退出家庭时不校验 RBAC 操作权限', async () => {
    familiesRepo.findActiveMembership.mockResolvedValue(makeMembership('member'));
    memberRepoMock.findOneBy.mockResolvedValue(makeMembership('member'));

    await service.removeMember(familyId, ownerUser.id);

    expect(rbacService.requirePermission).not.toHaveBeenCalled();
    expect(memberRepoMock.update).toHaveBeenCalledWith(
      { id: '22222222-2222-2222-2222-222222222222' },
      { isActive: false },
    );
  });
});
