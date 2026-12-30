import type { MigrationInterface, QueryRunner } from 'typeorm';
import { SEED_MENU_MODULES } from '../../rbac/rbac.constants.js';

/** 本迁移需要幂等写入的系统菜单模块编码 */
const TARGET_MODULE_CODE = 'password_book';

/**
 * 迁移：向 menu_modules 幂等注册「密码本（password_book）」系统菜单模块。
 * 密码本业务数据复用 data_dict_categories / data_dict_items 表，无需新建业务表。
 */
export class AddPasswordBookMenuModule1766380000000 implements MigrationInterface {
  name = 'AddPasswordBookMenuModule1766380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const targetModules = SEED_MENU_MODULES.filter(
      (mod) => mod.code === TARGET_MODULE_CODE,
    );
    for (const mod of targetModules) {
      await queryRunner.query(
        `
        INSERT INTO "menu_modules" ("code", "name", "description", "icon", "gradient", "glow", "sort_order", "is_enabled", "is_system")
        VALUES ($1, $2, $3, $4, $5, $6, $7, true, true)
        ON CONFLICT ("code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "description" = EXCLUDED."description",
          "icon" = EXCLUDED."icon",
          "gradient" = EXCLUDED."gradient",
          "glow" = EXCLUDED."glow",
          "sort_order" = EXCLUDED."sort_order",
          "is_enabled" = true,
          "is_system" = true,
          "updated_at" = now()
        `,
        [
          mod.code,
          mod.name,
          mod.description,
          mod.icon,
          mod.gradient,
          mod.glow,
          mod.sortOrder,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "menu_modules" WHERE "code" = $1`,
      [TARGET_MODULE_CODE],
    );
  }
}
