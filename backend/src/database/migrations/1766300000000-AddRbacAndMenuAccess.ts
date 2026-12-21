import type { MigrationInterface, QueryRunner } from 'typeorm';
import { SEED_MENU_MODULES } from '../../rbac/rbac.constants.js';

/**
 * 迁移：新增 RBAC 角色权限表、系统菜单模块表、用户最近访问记录表
 * 并内置初始菜单模块、超级管理员系统角色，同时幂等将账号 qbb 设为超级管理员。
 */
export class AddRbacAndMenuAccess1766300000000 implements MigrationInterface {
  name = 'AddRbacAndMenuAccess1766300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. 系统菜单功能模块表
    await queryRunner.query(`
      CREATE TABLE "menu_modules" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "code" varchar(64) NOT NULL,
        "name" varchar(64) NOT NULL,
        "description" varchar(255) NOT NULL DEFAULT '',
        "icon" varchar(64) NOT NULL DEFAULT 'LayoutDashboard',
        "gradient" varchar(128) NOT NULL DEFAULT 'from-sky-400 to-blue-600',
        "glow" varchar(128) NOT NULL DEFAULT 'shadow-sky-500/35',
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_enabled" boolean NOT NULL DEFAULT true,
        "is_system" boolean NOT NULL DEFAULT false,
        CONSTRAINT "pk_menu_modules" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_menu_modules_code" ON "menu_modules" ("code")`,
    );

    // 2. 系统角色表
    await queryRunner.query(`
      CREATE TABLE "roles" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "code" varchar(64) NOT NULL,
        "name" varchar(64) NOT NULL,
        "description" varchar(255),
        "data_scope" varchar(16) NOT NULL DEFAULT 'self',
        "is_system" boolean NOT NULL DEFAULT false,
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_by" uuid,
        CONSTRAINT "pk_roles" PRIMARY KEY ("id"),
        CONSTRAINT "chk_roles_data_scope" CHECK ("data_scope" IN ('self', 'all')),
        CONSTRAINT "fk_roles_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_roles_code" ON "roles" ("code")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_roles_created_by" ON "roles" ("created_by")`,
    );

    // 3. 用户-角色关联表
    await queryRunner.query(`
      CREATE TABLE "user_roles" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "role_id" uuid NOT NULL,
        "created_by" uuid,
        CONSTRAINT "pk_user_roles" PRIMARY KEY ("id"),
        CONSTRAINT "uq_user_roles_user_role" UNIQUE ("user_id", "role_id"),
        CONSTRAINT "fk_user_roles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_user_roles_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_user_roles_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_roles_user_id" ON "user_roles" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_roles_role_id" ON "user_roles" ("role_id")`,
    );

    // 4. 角色-菜单权限表
    await queryRunner.query(`
      CREATE TABLE "role_permissions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "role_id" uuid NOT NULL,
        "module_code" varchar(64) NOT NULL,
        "can_view" boolean NOT NULL DEFAULT true,
        "can_create" boolean NOT NULL DEFAULT false,
        "can_update" boolean NOT NULL DEFAULT false,
        "can_delete" boolean NOT NULL DEFAULT false,
        "created_by" uuid,
        CONSTRAINT "pk_role_permissions" PRIMARY KEY ("id"),
        CONSTRAINT "uq_role_permissions_role_module" UNIQUE ("role_id", "module_code"),
        CONSTRAINT "fk_role_permissions_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_role_permissions_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_role_permissions_role_id" ON "role_permissions" ("role_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_role_permissions_module_code" ON "role_permissions" ("module_code")`,
    );

    // 5. 人员直授菜单权限表
    await queryRunner.query(`
      CREATE TABLE "user_permissions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "module_code" varchar(64) NOT NULL,
        "can_view" boolean NOT NULL DEFAULT true,
        "can_create" boolean NOT NULL DEFAULT false,
        "can_update" boolean NOT NULL DEFAULT false,
        "can_delete" boolean NOT NULL DEFAULT false,
        "created_by" uuid,
        CONSTRAINT "pk_user_permissions" PRIMARY KEY ("id"),
        CONSTRAINT "uq_user_permissions_user_module" UNIQUE ("user_id", "module_code"),
        CONSTRAINT "fk_user_permissions_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_user_permissions_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_permissions_user_id" ON "user_permissions" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_permissions_module_code" ON "user_permissions" ("module_code")`,
    );

    // 6. 人员直授数据权限表
    await queryRunner.query(`
      CREATE TABLE "user_data_scopes" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "data_scope" varchar(16) NOT NULL DEFAULT 'self',
        "updated_by" uuid,
        CONSTRAINT "pk_user_data_scopes" PRIMARY KEY ("id"),
        CONSTRAINT "chk_user_data_scopes_data_scope" CHECK ("data_scope" IN ('self', 'all')),
        CONSTRAINT "fk_user_data_scopes_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_user_data_scopes_updated_by" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "idx_user_data_scopes_user_id" ON "user_data_scopes" ("user_id")`,
    );

    // 7. 用户菜单最近访问记录表（用于底部拓展坞展示最近三个访问模块）
    await queryRunner.query(`
      CREATE TABLE "user_menu_accesses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "module_code" varchar(64) NOT NULL,
        "visited_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "visit_count" integer NOT NULL DEFAULT 1,
        CONSTRAINT "pk_user_menu_accesses" PRIMARY KEY ("id"),
        CONSTRAINT "uq_user_menu_accesses_user_module" UNIQUE ("user_id", "module_code"),
        CONSTRAINT "fk_user_menu_accesses_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_menu_accesses_user_visited" ON "user_menu_accesses" ("user_id", "visited_at" DESC)`,
    );

    // 8. 幂等初始化系统菜单模块
    for (const mod of SEED_MENU_MODULES) {
      await queryRunner.query(
        `
        INSERT INTO "menu_modules" ("code", "name", "description", "icon", "gradient", "glow", "sort_order", "is_enabled", "is_system")
        VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8)
        ON CONFLICT ("code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "description" = EXCLUDED."description",
          "icon" = EXCLUDED."icon",
          "gradient" = EXCLUDED."gradient",
          "glow" = EXCLUDED."glow",
          "sort_order" = EXCLUDED."sort_order",
          "is_system" = EXCLUDED."is_system"
        `,
        [
          mod.code,
          mod.name,
          mod.description,
          mod.icon,
          mod.gradient,
          mod.glow,
          mod.sortOrder,
          mod.isSystem,
        ],
      );
    }

    // 9. 幂等初始化内置超级管理员角色（禁止通过接口修改或删除）
    await queryRunner.query(`
      INSERT INTO "roles" ("code", "name", "description", "data_scope", "is_system", "is_enabled")
      VALUES (
        'super_admin',
        '超级管理员',
        '系统内置超级管理员角色，自动拥有所有菜单权限和最高数据权限（仅支持通过 SQL 维护）',
        'all',
        true,
        true
      )
      ON CONFLICT ("code") DO NOTHING
    `);

    // 10. 幂等将账号 qbb 设置为超级管理员（users.role = 'admin'）
    await queryRunner.query(`
      UPDATE "users"
      SET "role" = 'admin', "updated_at" = now()
      WHERE lower("username") = 'qbb' AND "role" <> 'admin'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_menu_accesses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_data_scopes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_permissions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "role_permissions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_roles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "roles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "menu_modules"`);
  }
}
