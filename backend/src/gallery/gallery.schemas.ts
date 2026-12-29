import { z } from 'zod';

/** 默认图片分类名称 */
export const DEFAULT_GALLERY_CATEGORY = '图片';

/** 允许的存储目标 */
export const galleryStorageTypeSchema = z.enum(['server', 'qiniu']);

/** 允许的 OCR 状态筛选 */
export const galleryOcrStatusSchema = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
  'skipped',
]);

/** 图库列表分页与筛选查询参数 */
export const listGalleryQuerySchema = z.object({
  category: z.string().trim().max(64).optional(),
  storageType: galleryStorageTypeSchema.optional(),
  ocrStatus: galleryOcrStatusSchema.optional(),
  keyword: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

export type ListGalleryQuery = z.infer<typeof listGalleryQuerySchema>;

/** 上传图片附带的表单字段 */
export const uploadGalleryFieldsSchema = z.object({
  storageType: galleryStorageTypeSchema.default('server'),
  category: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : DEFAULT_GALLERY_CATEGORY)),
  remark: z.string().max(2000).optional().default(''),
  remarks: z.string().optional(),
  categories: z.string().optional(),
});

export type UploadGalleryFields = z.infer<typeof uploadGalleryFieldsSchema>;

/** 更新单张图片备注或分类 */
export const updateGallerySchema = z
  .object({
    category: z
      .string()
      .trim()
      .min(1, '分类名称不能为空')
      .max(64, '分类名称最多 64 个字符')
      .optional(),
    remark: z.string().max(2000, '备注最多 2000 个字符').optional(),
  })
  .refine((v) => v.category !== undefined || v.remark !== undefined, {
    message: '至少需要提供分类或备注中的一个字段',
  });

export type UpdateGalleryInput = z.infer<typeof updateGallerySchema>;

/** 批量删除图片请求体 */
export const batchDeleteGallerySchema = z.object({
  ids: z.array(z.string().uuid()).min(1, '请选择要删除的图片').max(100),
});

export type BatchDeleteGalleryInput = z.infer<typeof batchDeleteGallerySchema>;
