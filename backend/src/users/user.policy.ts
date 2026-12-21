import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';

@Policy()
export class UserPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null): boolean | undefined {
    if (user?.role === 'admin') return true;
    return undefined;
  }

  manage(user: AuthUser | null): boolean {
    return user?.role === 'admin';
  }

  readOrUpdateSelf(user: AuthUser | null, targetUserId: string): boolean {
    return !!user && user.id === targetUserId;
  }
}
