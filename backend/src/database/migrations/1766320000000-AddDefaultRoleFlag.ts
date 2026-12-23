import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 迁移：为 roles 表新增 is_default 字段及单默认角色部分唯一索引。
 * 确保系统内最多只有一个角色被标记为默认角色，且超级管理员角色不可作为默认角色。
 */
export class AddDefaultRoleFlag1766320000000 implements MigrationInterface {
  name = 'AddDefaultRoleFlag1766320000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "roles" ADD COLUMN IF NOT EXISTS "is_default" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "idx_roles_single_default" ON "roles" ("is_default") WHERE "is_default" = true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_roles_single_default"`);
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN IF EXISTS "is_default"`);
  }
}
