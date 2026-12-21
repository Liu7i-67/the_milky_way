import type { AuthUser } from '../auth/auth.types.js';
import { FamilyPolicy } from './family.policy.js';

const now = new Date();
const user: AuthUser = {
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

const familyId = '11111111-1111-1111-1111-111111111111';

describe('FamilyPolicy', () => {
  const policy = new FamilyPolicy();

  it('denies non-members all actions', () => {
    const ctx = { familyId, memberRole: null };
    expect(policy.view(user, ctx)).toBe(false);
    expect(policy.update(user, ctx)).toBe(false);
    expect(policy.delete(user, ctx)).toBe(false);
    expect(policy.manageMembers(user, ctx)).toBe(false);
    expect(policy.manageInvitations(user, ctx)).toBe(false);
    expect(policy.transferOwnership(user, ctx)).toBe(false);
    expect(policy.writeSettings(user, ctx)).toBe(false);
    expect(policy.deleteSettings(user, ctx)).toBe(false);
  });

  it('allows guest read-only access', () => {
    const ctx = { familyId, memberRole: 'guest' as const };
    expect(policy.view(user, ctx)).toBe(true);
    expect(policy.writeSettings(user, ctx)).toBe(false);
    expect(policy.update(user, ctx)).toBe(false);
  });

  it('allows member to view and write settings, not manage members', () => {
    const ctx = { familyId, memberRole: 'member' as const };
    expect(policy.view(user, ctx)).toBe(true);
    expect(policy.writeSettings(user, ctx)).toBe(true);
    expect(policy.deleteSettings(user, ctx)).toBe(false);
    expect(policy.manageMembers(user, ctx)).toBe(false);
    expect(policy.delete(user, ctx)).toBe(false);
  });

  it('allows admin to update family, manage members/invites/settings, not delete/transfer', () => {
    const ctx = { familyId, memberRole: 'admin' as const };
    expect(policy.update(user, ctx)).toBe(true);
    expect(policy.manageMembers(user, ctx)).toBe(true);
    expect(policy.manageInvitations(user, ctx)).toBe(true);
    expect(policy.deleteSettings(user, ctx)).toBe(true);
    expect(policy.delete(user, ctx)).toBe(false);
    expect(policy.transferOwnership(user, ctx)).toBe(false);
  });

  it('allows owner to delete family and transfer ownership', () => {
    const ctx = { familyId, memberRole: 'owner' as const };
    expect(policy.delete(user, ctx)).toBe(true);
    expect(policy.transferOwnership(user, ctx)).toBe(true);
  });
});
