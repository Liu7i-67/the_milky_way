import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 迁移：为 role_permissions 和 user_permissions 表新增 actions（jsonb）字段，
 * 用于存储每个功能模块可配置的细粒度操作级权限编码列表。
 * 同时对历史数据中已显式开启 can_create / can_update / can_delete 的记录做最小化回填，
 * 避免仅具备查看权限的历史角色或用户被意外放大权限。
 */
export class AddPermissionActions1766330000000 implements MigrationInterface {
  name = 'AddPermissionActions1766330000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD COLUMN IF NOT EXISTS "actions" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_permissions" ADD COLUMN IF NOT EXISTS "actions" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );

    // 仅回填已显式勾选增/改/删的历史记录（绝不为仅查看记录追加任何操作权限）
    for (const table of ['role_permissions', 'user_permissions'] as const) {
      await queryRunner.query(`
        UPDATE "${table}"
        SET "actions" = (
          SELECT COALESCE(jsonb_agg(act), '[]'::jsonb)
          FROM (
            SELECT 'create' AS act WHERE "can_create" = true
            UNION ALL
            SELECT 'update' AS act WHERE "can_update" = true
            UNION ALL
            SELECT 'delete' AS act WHERE "can_delete" = true
          ) AS legacy_actions
        )
        WHERE "actions" = '[]'::jsonb
          AND ("can_create" = true OR "can_update" = true OR "can_delete" = true)
          AND "module_code" IN ('users', 'roles', 'permissions')
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_permissions" DROP COLUMN IF EXISTS "actions"`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "actions"`,
    );
  }
}
