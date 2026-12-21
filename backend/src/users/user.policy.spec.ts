import type { AuthUser } from '../auth/auth.types.js';
import { UserPolicy } from './user.policy.js';

const now = new Date();
const regularUser: AuthUser = {
  id: '00000000-0000-0000-0000-000000000001',
  username: 'alice',
  nickname: 'Alice',
  avatar: null,
  email: null,
  phone: null,
  role: 'user',
  status: 'active',
  lastLoginAt: null,
  createdAt: now,
  updatedAt: now,
};

const adminUser: AuthUser = {
  ...regularUser,
  id: '00000000-0000-0000-0000-000000000002',
  username: 'admin',
  role: 'admin',
};

describe('UserPolicy', () => {
  const policy = new UserPolicy();

  it('grants admin bypass in before()', () => {
    expect(policy.before(adminUser)).toBe(true);
    expect(policy.before(regularUser)).toBeUndefined();
    expect(policy.before(null)).toBeUndefined();
  });

  it('only allows admins to manage accounts', () => {
    expect(policy.manage(adminUser)).toBe(true);
    expect(policy.manage(regularUser)).toBe(false);
    expect(policy.manage(null)).toBe(false);
  });

  it('allows users to read or update only their own record', () => {
    expect(policy.readOrUpdateSelf(regularUser, regularUser.id)).toBe(true);
    expect(policy.readOrUpdateSelf(regularUser, adminUser.id)).toBe(false);
    expect(policy.readOrUpdateSelf(null, regularUser.id)).toBe(false);
  });
});
