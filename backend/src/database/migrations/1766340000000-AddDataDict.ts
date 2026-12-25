import type { MigrationInterface, QueryRunner } from 'typeorm';
import { SEED_MENU_MODULES } from '../../rbac/rbac.constants.js';

/** 本迁移需要幂等写入的系统菜单模块编码 */
const TARGET_MODULE_CODE = 'data_dict';

/**
 * 迁移：新增通用数据字典分类表（data_dict_categories）、字典项表（data_dict_items），
 * 并向 menu_modules 幂等注册「数据字典（data_dict）」系统菜单模块。
 */
export class AddDataDict1766340000000 implements MigrationInterface {
  name = 'AddDataDict1766340000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. 创建通用数据字典分类表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "data_dict_categories" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "family_id" uuid,
        "name" varchar(100) NOT NULL,
        CONSTRAINT "pk_data_dict_categories" PRIMARY KEY ("id"),
        CONSTRAINT "fk_data_dict_categories_family_id" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_categories_family_id" ON "data_dict_categories" ("family_id")`,
    );
    // 兼容 PostgreSQL 13+ 全版本：使用两条部分唯一索引区分全局分类与家庭私有分类
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_data_dict_categories_global_name" ON "data_dict_categories" ("name") WHERE "family_id" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_data_dict_categories_family_name" ON "data_dict_categories" ("family_id", "name") WHERE "family_id" IS NOT NULL`,
    );

    // 2. 创建通用数据字典项表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "data_dict_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "family_id" uuid,
        "category_id" uuid NOT NULL,
        "title" varchar(200) NOT NULL,
        "value" text NOT NULL DEFAULT '',
        "remark" text NOT NULL DEFAULT '',
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_by" uuid,
        "updated_by" uuid,
        CONSTRAINT "pk_data_dict_items" PRIMARY KEY ("id"),
        CONSTRAINT "uq_data_dict_items_category_title" UNIQUE ("category_id", "title"),
        CONSTRAINT "fk_data_dict_items_family_id" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_data_dict_items_category_id" FOREIGN KEY ("category_id") REFERENCES "data_dict_categories"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_data_dict_items_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_data_dict_items_updated_by" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_family_id" ON "data_dict_items" ("family_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_category_sort" ON "data_dict_items" ("category_id", "sort_order", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_is_enabled" ON "data_dict_items" ("is_enabled")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_created_by" ON "data_dict_items" ("created_by")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_updated_by" ON "data_dict_items" ("updated_by")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_created_at" ON "data_dict_items" ("created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_data_dict_items_updated_at" ON "data_dict_items" ("updated_at")`,
    );

    // 3. 幂等注册「数据字典」系统菜单模块（兼容新库与存量库）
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
    // 回滚时按依赖倒序清理：先删菜单模块记录，再删子表，最后删主表
    await queryRunner.query(
      `DELETE FROM "menu_modules" WHERE "code" = $1`,
      [TARGET_MODULE_CODE],
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "data_dict_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "data_dict_categories"`);
  }
}
