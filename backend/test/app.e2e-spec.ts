import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  AuthenticationModule,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import type { AuthUser } from '../src/auth/auth.types.js';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { JwtAuthProvider } from '../src/auth/jwt-auth.provider.js';
import { WechatOauthService } from '../src/auth/wechat-oauth.service.js';
import { envSchema } from '../src/config/env.schema.js';
import { FamilyEntity } from '../src/database/entities/family.entity.js';
import { FamilyInvitationEntity } from '../src/database/entities/family-invitation.entity.js';
import { FamilyMemberEntity } from '../src/database/entities/family-member.entity.js';
import { FamilySettingEntity } from '../src/database/entities/family-setting.entity.js';
import { UserEntity } from '../src/database/entities/user.entity.js';
import { UserIdentityEntity } from '../src/database/entities/user-identity.entity.js';
import { UserPreferenceEntity } from '../src/database/entities/user-preference.entity.js';
import { FamiliesController } from '../src/families/families.controller.js';
import { FamiliesRepository } from '../src/families/families.repository.js';
import { FamiliesService } from '../src/families/families.service.js';
import { FamilyPolicy } from '../src/families/family.policy.js';
import { HealthController } from '../src/health/health.controller.js';
import { RateLimitModule } from '../src/rate-limit/rate-limit.module.js';
import { UserPolicy } from '../src/users/user.policy.js';
import { UsersController } from '../src/users/users.controller.js';
import { UsersRepository } from '../src/users/users.repository.js';
import { UsersService } from '../src/users/users.service.js';

const now = new Date('2026-12-21T04:00:00.000Z');
const mockUser: AuthUser = {
  id: '00000000-0000-0000-0000-000000000001',
  username: 'alice',
  nickname: 'Alice',
  avatar: null,
  email: 'alice@example.com',
  phone: null,
  role: 'user',
  status: 'active',
  lastLoginAt: null,
  createdAt: now,
  updatedAt: now,
};

describe('Backend HTTP pipeline (e2e without external PostgreSQL)', () => {
  let app: INestApplication;
  let tokenService: TokenService;

  const usersRepoStub = {
    findById: vi.fn(async (id: string) => (id === mockUser.id ? mockUser : null)),
    findActiveById: vi.fn(async (id: string) =>
      id === mockUser.id ? mockUser : null,
    ),
    findCredentialsByUsername: vi.fn(),
    findCredentialsById: vi.fn(),
    listIdentitiesByUserId: vi.fn(async () => []),
    touchLastLogin: vi.fn(async () => undefined),
    page: vi.fn(async () => ({ items: [mockUser], nextCursor: null })),
  };

  const familiesRepoStub = {
    listMembershipsByUserId: vi.fn(async () => ({
      memberships: [],
      memberCounts: new Map(),
    })),
    findActiveMembership: vi.fn(async () => null),
  };

  const emptyRepo = {};

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-bytes-length!';
    process.env.THROTTLE_LIMIT = '1000';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validationSchema: envSchema,
        }),
        AuthenticationModule.forRoot({
          accessToken: {
            key: process.env.JWT_SECRET,
            issuer: 'the-milky-way',
            audience: 'the-milky-way-clients',
            ttl: '15m',
          },
          refreshToken: { ttl: '30d' },
        }),
        AuthorizationModule.forRoot(),
        RateLimitModule,
        TerminusModule,
      ],
      controllers: [
        HealthController,
        AuthController,
        UsersController,
        FamiliesController,
      ],
      providers: [
        JwtAuthProvider,
        WechatOauthService,
        AuthService,
        UsersService,
        UserPolicy,
        FamiliesService,
        FamilyPolicy,
        { provide: UsersRepository, useValue: usersRepoStub },
        { provide: FamiliesRepository, useValue: familiesRepoStub },
        { provide: getDataSourceToken(), useValue: {} },
        { provide: getRepositoryToken(UserEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(UserIdentityEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(UserPreferenceEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(FamilyEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(FamilyMemberEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(FamilyInvitationEntity), useValue: emptyRepo },
        { provide: getRepositoryToken(FamilySettingEntity), useValue: emptyRepo },
      ],
    })
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();

    tokenService = app.get(TokenService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns 200 without auth and includes X-Request-Id', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok' });
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('GET /docs-json serves OpenAPI document including its own route', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    expect(res.body.paths['/docs-json']).toBeDefined();
    expect(res.body.paths['/api/v1/auth/login']).toBeDefined();
    expect(res.body.paths['/api/v1/families']).toBeDefined();
  });

  it('GET /api/v1/auth/me without token returns 401 with WWW-Authenticate', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401);
    expect(res.headers['www-authenticate']).toMatch(/Bearer/i);
    expect(res.body.statusCode).toBe(401);
  });

  it('POST /api/v1/auth/login validates body with Zod and returns 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: '' })
      .expect(400);
    expect(res.body.statusCode).toBe(400);
  });

  it('POST /api/v1/auth/login signs in and returns 200 with token pair', async () => {
    const hasher = app.get(PasswordHasher);
    const passwordHash = await hasher.hash('secret1234');
    usersRepoStub.findCredentialsByUsername.mockResolvedValueOnce({
      user: mockUser,
      passwordHash,
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'alice', password: 'secret1234' })
      .expect(200);

    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.refreshToken).toBeTypeOf('string');
    expect(res.body.user.username).toBe('alice');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('GET /api/v1/users (admin route) returns 403 for regular user', async () => {
    const issued = await tokenService.issue(mockUser.id, { method: 'password' });
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${issued.accessToken}`)
      .expect(403);
  });

  it('POST /api/v1/auth/register returns 401 without token and 403 for regular user', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: 'newuser', password: 'password123' })
      .expect(401);

    const issued = await tokenService.issue(mockUser.id, { method: 'password' });
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${issued.accessToken}`)
      .send({ username: 'newuser', password: 'password123' })
      .expect(403);
  });

  it('GET /api/v1/families/:familyId returns 404 for non-member', async () => {
    const issued = await tokenService.issue(mockUser.id, { method: 'password' });
    await request(app.getHttpServer())
      .get('/api/v1/families/11111111-1111-4111-8111-111111111111')
      .set('Authorization', `Bearer ${issued.accessToken}`)
      .expect(404);
  });

  it('GET /api/v1/families/:familyId returns 400 for invalid UUID', async () => {
    const issued = await tokenService.issue(mockUser.id, { method: 'password' });
    await request(app.getHttpServer())
      .get('/api/v1/families/not-a-uuid')
      .set('Authorization', `Bearer ${issued.accessToken}`)
      .expect(400);
  });
});
