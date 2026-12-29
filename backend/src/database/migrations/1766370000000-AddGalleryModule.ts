import type { MigrationInterface, QueryRunner } from 'typeorm';
import { SEED_MENU_MODULES } from '../../rbac/rbac.constants.js';

/** 本迁移需要幂等写入的系统菜单模块编码 */
const TARGET_MODULE_CODE = 'gallery';

/**
 * 迁移：创建图库图片表 gallery_images 及相关索引，并向 menu_modules 幂等注册「图库（gallery）」系统菜单模块。
 */
export class AddGalleryModule1766370000000 implements MigrationInterface {
  name = 'AddGalleryModule1766370000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "gallery_images" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "family_id" uuid,
        "original_name" character varying(255) NOT NULL,
        "mime_type" character varying(100) NOT NULL,
        "thumb_mime_type" character varying(100) NOT NULL DEFAULT 'image/webp',
        "storage_type" character varying(16) NOT NULL DEFAULT 'server',
        "category" character varying(64) NOT NULL DEFAULT '图片',
        "remark" text NOT NULL DEFAULT '',
        "file_token" character varying(64) NOT NULL,
        "original_key" character varying(500) NOT NULL,
        "original_url" character varying(1000) NOT NULL,
        "original_size" integer NOT NULL,
        "width" integer NOT NULL,
        "height" integer NOT NULL,
        "thumb_key" character varying(500) NOT NULL,
        "thumb_url" character varying(1000) NOT NULL,
        "thumb_size" integer NOT NULL,
        "thumb_width" integer NOT NULL,
        "thumb_height" integer NOT NULL,
        "ocr_status" character varying(20) NOT NULL DEFAULT 'pending',
        "ocr_text" text NOT NULL DEFAULT '',
        "ocr_error" text,
        "ocr_processed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_gallery_images_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_gallery_images_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_gallery_images_family_id" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_gallery_images_user_created" ON "gallery_images" ("user_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_gallery_images_family_id" ON "gallery_images" ("family_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_gallery_images_category" ON "gallery_images" ("category")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_gallery_images_storage_type" ON "gallery_images" ("storage_type")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_gallery_images_ocr_queue" ON "gallery_images" ("ocr_status", "created_at")
    `);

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
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_gallery_images_ocr_queue"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_gallery_images_storage_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_gallery_images_category"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_gallery_images_family_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_gallery_images_user_created"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "gallery_images"`);
  }
}
