import { z } from 'zod';

const booleanFromEnv = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8007),
  HOST: z.string().min(1).default('0.0.0.0'),

  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((val) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),

  DATABASE_URL: z.string().optional(),
  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_USER: z.string().min(1).default('postgres'),
  DB_PASSWORD: z.string().default('postgres'),
  DB_NAME: z.string().min(1).default('the_milky_way'),
  DB_SSL: booleanFromEnv.default(false),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(200).default(20),
  DB_LOGGING: booleanFromEnv.default(false),
  DB_MIGRATIONS_RUN: booleanFromEnv.default(false),

  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters/bytes for HS256'),
  JWT_ISSUER: z.string().min(1).default('the-milky-way'),
  JWT_AUDIENCE: z.string().min(1).default('the-milky-way-clients'),
  JWT_ACCESS_TTL: z.string().min(1).default('15m'),
  JWT_REFRESH_TTL: z.string().min(1).default('30d'),

  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
  AUTH_THROTTLE_LIMIT: z.coerce.number().int().positive().default(10),

  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),

  WECHAT_APP_ID: z.string().optional(),
  WECHAT_APP_SECRET: z.string().optional(),

  // 七牛云对象存储配置（兼容 QINIU_DOMIN 与 QINIU_DOMAIN 两种拼写）
  QINIU_AK: z.string().optional(),
  QINIU_SK: z.string().optional(),
  QINIU_DOMIN: z.string().optional(),
  QINIU_DOMAIN: z.string().optional(),
  QINIU_BUCKET: z.string().optional(),

  // 图库本地存储与后台 OCR 配置
  GALLERY_UPLOAD_DIR: z.string().min(1).default('storage/gallery'),
  GALLERY_MAX_FILE_SIZE_MB: z.coerce.number().int().min(1).max(100).default(20),
  GALLERY_OCR_ENABLED: booleanFromEnv.default(true),
  GALLERY_OCR_LANGS: z.string().min(1).default('chi_sim+eng'),
  GALLERY_OCR_INTERVAL_MS: z.coerce.number().int().min(1000).default(15_000),
  GALLERY_OCR_MODEL_DIR: z.string().min(1).default('storage/ocr-models'),
});

export type AppEnv = z.infer<typeof envSchema>;
