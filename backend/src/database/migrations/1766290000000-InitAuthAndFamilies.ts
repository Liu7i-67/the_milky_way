import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitAuthAndFamilies1766290000000 implements MigrationInterface {
  name = 'InitAuthAndFamilies1766290000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "username" varchar(64) NOT NULL,
        "nickname" varchar(64) NOT NULL DEFAULT '银河用户',
        "avatar" varchar(512),
        "email" varchar(255),
        "phone" varchar(32),
        "password_hash" varchar(255),
        "role" varchar(16) NOT NULL DEFAULT 'user',
        "status" varchar(16) NOT NULL DEFAULT 'active',
        "last_login_at" TIMESTAMPTZ,
        CONSTRAINT "pk_users" PRIMARY KEY ("id"),
        CONSTRAINT "chk_users_role" CHECK ("role" IN ('user', 'admin')),
        CONSTRAINT "chk_users_status" CHECK ("status" IN ('active', 'disabled'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_users_username" ON "users" ("username")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_users_email" ON "users" ("email") WHERE "email" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_users_phone" ON "users" ("phone") WHERE "phone" IS NOT NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "user_identities" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "provider" varchar(32) NOT NULL,
        "provider_subject" varchar(128) NOT NULL,
        "union_id" varchar(128),
        "metadata" jsonb,
        CONSTRAINT "pk_user_identities" PRIMARY KEY ("id"),
        CONSTRAINT "uq_user_identities_provider_subject" UNIQUE ("provider", "provider_subject"),
        CONSTRAINT "uq_user_identities_user_provider" UNIQUE ("user_id", "provider"),
        CONSTRAINT "fk_user_identities_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_identities_user_id" ON "user_identities" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_identities_union_id" ON "user_identities" ("union_id") WHERE "union_id" IS NOT NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "user_preferences" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "key" varchar(100) NOT NULL,
        "value" jsonb,
        CONSTRAINT "pk_user_preferences" PRIMARY KEY ("id"),
        CONSTRAINT "uq_user_preferences_user_key" UNIQUE ("user_id", "key"),
        CONSTRAINT "fk_user_preferences_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_preferences_user_id" ON "user_preferences" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "auth_refresh_tokens" (
        "id" varchar(128) NOT NULL,
        "family_id" varchar(128) NOT NULL,
        "user_id" uuid NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL,
        "expires_at" TIMESTAMPTZ NOT NULL,
        "family_expires_at" TIMESTAMPTZ NOT NULL,
        "used_at" TIMESTAMPTZ,
        "claims" jsonb,
        CONSTRAINT "pk_auth_refresh_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "fk_auth_refresh_tokens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_auth_refresh_tokens_family_id" ON "auth_refresh_tokens" ("family_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_auth_refresh_tokens_user_id" ON "auth_refresh_tokens" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_auth_refresh_tokens_family_expires_at" ON "auth_refresh_tokens" ("family_expires_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "auth_revoked_token_families" (
        "family_id" varchar(128) NOT NULL,
        "user_id" uuid,
        "revoked_at" TIMESTAMPTZ NOT NULL,
        CONSTRAINT "pk_auth_revoked_token_families" PRIMARY KEY ("family_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_auth_revoked_token_families_user_id" ON "auth_revoked_token_families" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "families" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "name" varchar(100) NOT NULL,
        "avatar" varchar(512),
        "description" varchar(255),
        "created_by_id" uuid,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "pk_families" PRIMARY KEY ("id"),
        CONSTRAINT "fk_families_created_by_id" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "family_members" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "role" varchar(16) NOT NULL DEFAULT 'member',
        "alias" varchar(64),
        "is_active" boolean NOT NULL DEFAULT true,
        "last_access_at" TIMESTAMPTZ,
        "joined_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_family_members" PRIMARY KEY ("id"),
        CONSTRAINT "uq_family_members_family_user" UNIQUE ("family_id", "user_id"),
        CONSTRAINT "chk_family_members_role" CHECK ("role" IN ('owner', 'admin', 'member', 'guest')),
        CONSTRAINT "fk_family_members_family_id" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_family_members_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_family_members_family_id" ON "family_members" ("family_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_family_members_user_id" ON "family_members" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "family_invitations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "code" varchar(32) NOT NULL,
        "role" varchar(16) NOT NULL DEFAULT 'member',
        "created_by_id" uuid,
        "max_uses" int,
        "used_count" int NOT NULL DEFAULT 0,
        "expires_at" TIMESTAMPTZ NOT NULL,
        "revoked_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_family_invitations" PRIMARY KEY ("id"),
        CONSTRAINT "chk_family_invitations_role" CHECK ("role" IN ('admin', 'member', 'guest')),
        CONSTRAINT "chk_family_invitations_max_uses" CHECK ("max_uses" IS NULL OR "max_uses" > 0),
        CONSTRAINT "fk_family_invitations_family_id" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_family_invitations_created_by_id" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_family_invitations_family_id" ON "family_invitations" ("family_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_family_invitations_code" ON "family_invitations" ("code")`,
    );

    await queryRunner.query(`
      CREATE TABLE "family_settings" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "family_id" uuid NOT NULL,
        "key" varchar(100) NOT NULL,
        "value" jsonb,
        "updated_by_id" uuid,
        CONSTRAINT "pk_family_settings" PRIMARY KEY ("id"),
        CONSTRAINT "uq_family_settings_family_key" UNIQUE ("family_id", "key"),
        CONSTRAINT "fk_family_settings_family_id" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_family_settings_updated_by_id" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_family_settings_family_id" ON "family_settings" ("family_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "family_settings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "family_invitations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "family_members"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "families"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "auth_revoked_token_families"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "auth_refresh_tokens"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_preferences"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_identities"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}
