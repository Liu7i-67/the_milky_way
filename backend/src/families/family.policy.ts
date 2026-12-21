import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import {
  FAMILY_ROLE_RANK,
  type FamilyRole,
} from '../common/types/domain.types.js';

export interface FamilyAccessContext {
  familyId: string;
  memberRole: FamilyRole | null;
}

@Policy()
export class FamilyPolicy {
  view(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return ctx.memberRole !== null;
  }

  update(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return (
      ctx.memberRole !== null &&
      FAMILY_ROLE_RANK[ctx.memberRole] >= FAMILY_ROLE_RANK.admin
    );
  }

  delete(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return ctx.memberRole === 'owner';
  }

  manageMembers(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return (
      ctx.memberRole !== null &&
      FAMILY_ROLE_RANK[ctx.memberRole] >= FAMILY_ROLE_RANK.admin
    );
  }

  manageInvitations(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return (
      ctx.memberRole !== null &&
      FAMILY_ROLE_RANK[ctx.memberRole] >= FAMILY_ROLE_RANK.admin
    );
  }

  transferOwnership(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return ctx.memberRole === 'owner';
  }

  writeSettings(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return (
      ctx.memberRole !== null &&
      FAMILY_ROLE_RANK[ctx.memberRole] >= FAMILY_ROLE_RANK.member
    );
  }

  deleteSettings(_user: AuthUser, ctx: FamilyAccessContext): boolean {
    return (
      ctx.memberRole !== null &&
      FAMILY_ROLE_RANK[ctx.memberRole] >= FAMILY_ROLE_RANK.admin
    );
  }
}
