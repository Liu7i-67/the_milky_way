import type { MigrationInterface, QueryRunner } from 'typeorm';
import { SEED_MENU_MODULES } from '../../rbac/rbac.constants.js';

/** 需要通过本迁移幂等写入的系统菜单模块编码 */
const TARGET_MODULE_CODES = ['users', 'families'] as const;

/**
 * 迁移：向 menu_modules 幂等新增「人员管理（users）」与「家庭管理（families）」系统菜单模块。
 */
export class AddUsersAndFamiliesMenuModules1766310000000
  implements MigrationInterface
{
  name = 'AddUsersAndFamiliesMenuModules1766310000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const targetModules = SEED_MENU_MODULES.filter((mod) =>
      (TARGET_MODULE_CODES as readonly string[]).includes(mod.code),
    );

    // 幂等插入或更新人员管理与家庭管理菜单模块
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
    // 回滚时仅移除本迁移新增的两条系统菜单模块记录
    await queryRunner.query(
      `DELETE FROM "menu_modules" WHERE "code" IN ('users', 'families')`,
    );
  }
}
