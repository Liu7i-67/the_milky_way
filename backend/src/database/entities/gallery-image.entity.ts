import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { FamilyEntity } from './family.entity.js';
import { UserEntity } from './user.entity.js';

/** 图片存储位置枚举值：本地服务器 | 七牛云对象存储 */
export type GalleryStorageType = 'server' | 'qiniu';

/** 图片 OCR 识别状态枚举值 */
export type GalleryOcrStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'skipped';

/**
 * 图库图片实体（表：gallery_images）
 * 记录用户上传图片的原图信息、缩略图信息、存储位置、分类、备注、宽高（用于前端瀑布流布局）以及后台异步 OCR 识别结果。
 */
@Entity('gallery_images')
@Index('idx_gallery_images_user_created', ['userId', 'createdAt'])
@Index('idx_gallery_images_category', ['category'])
@Index('idx_gallery_images_storage_type', ['storageType'])
@Index('idx_gallery_images_ocr_queue', ['ocrStatus', 'createdAt'])
export class GalleryImageEntity extends BaseEntity {
  /** 上传并拥有该图片的用户 ID（外键关联 users.id，不可为空） */
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** 所属用户实体（删除用户时级联删除其图库记录，ON DELETE CASCADE） */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  /** 所属家庭 ID（外键关联 families.id，可空；NULL 表示个人图库） */
  @Index('idx_gallery_images_family_id')
  @Column({ name: 'family_id', type: 'uuid', nullable: true })
  familyId: string | null;

  /** 所属家庭实体（删除家庭时级联删除对应图片记录，ON DELETE CASCADE） */
  @ManyToOne(() => FamilyEntity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'family_id' })
  family: Relation<FamilyEntity | null>;

  /** 图片原始文件名（最大 255 字符，用于展示与下载默认文件名） */
  @Column({ name: 'original_name', type: 'varchar', length: 255 })
  originalName: string;

  /** 原图 MIME 类型（如 image/jpeg、image/png、image/webp） */
  @Column({ name: 'mime_type', type: 'varchar', length: 100 })
  mimeType: string;

  /** 缩略图 MIME 类型（统一压缩生成，通常为 image/webp 或 image/jpeg） */
  @Column({ name: 'thumb_mime_type', type: 'varchar', length: 100, default: 'image/webp' })
  thumbMimeType: string;

  /** 存储位置标识（默认 server 表示本地服务器，qiniu 表示七牛云对象存储） */
  @Column({ name: 'storage_type', type: 'varchar', length: 16, default: 'server' })
  storageType: GalleryStorageType;

  /** 图片分类名称（默认 '图片'，最大 64 字符） */
  @Column({ name: 'category', type: 'varchar', length: 64, default: '图片' })
  category: string;

  /** 图片备注说明（默认空字符串 ''，支持模糊搜索） */
  @Column({ name: 'remark', type: 'text', default: '' })
  remark: string;

  /** 文件访问随机签名令牌（用于浏览器 <img> 安全直链访问本地服务器文件，避免泄露 JWT） */
  @Column({ name: 'file_token', type: 'varchar', length: 64 })
  fileToken: string;

  /** 原图存储键或相对路径（服务器存储为相对上传目录路径，七牛云存储为对象 Key） */
  @Column({ name: 'original_key', type: 'varchar', length: 500 })
  originalKey: string;

  /** 原图访问地址（七牛云为完整 CDN URL，服务器为相对 API 文件访问路径） */
  @Column({ name: 'original_url', type: 'varchar', length: 1000 })
  originalUrl: string;

  /** 原图文件大小（单位：字节） */
  @Column({ name: 'original_size', type: 'integer' })
  originalSize: number;

  /** 原图实际宽度（单位：像素 px，已按 EXIF 方向矫正，用于瀑布流渲染与原图展示） */
  @Column({ name: 'width', type: 'integer' })
  width: number;

  /** 原图实际高度（单位：像素 px，已按 EXIF 方向矫正，用于瀑布流渲染与原图展示） */
  @Column({ name: 'height', type: 'integer' })
  height: number;

  /** 缩略图存储键或相对路径（服务器存储为相对上传目录路径，七牛云存储为对象 Key） */
  @Column({ name: 'thumb_key', type: 'varchar', length: 500 })
  thumbKey: string;

  /** 缩略图访问地址（七牛云为完整 CDN URL，服务器为相对 API 文件访问路径） */
  @Column({ name: 'thumb_url', type: 'varchar', length: 1000 })
  thumbUrl: string;

  /** 缩略图文件大小（单位：字节） */
  @Column({ name: 'thumb_size', type: 'integer' })
  thumbSize: number;

  /** 缩略图实际宽度（单位：像素 px，原图最长边 ≤400 时保持原尺寸，>400 时等比缩放） */
  @Column({ name: 'thumb_width', type: 'integer' })
  thumbWidth: number;

  /** 缩略图实际高度（单位：像素 px，原图最长边 ≤400 时保持原尺寸，>400 时等比缩放） */
  @Column({ name: 'thumb_height', type: 'integer' })
  thumbHeight: number;

  /** OCR 识别状态（pending 待处理 / processing 处理中 / completed 已完成 / failed 失败 / skipped 跳过） */
  @Column({ name: 'ocr_status', type: 'varchar', length: 20, default: 'pending' })
  ocrStatus: GalleryOcrStatus;

  /** OCR 识别提取的文本内容（默认空字符串 ''，支持模糊搜索） */
  @Column({ name: 'ocr_text', type: 'text', default: '' })
  ocrText: string;

  /** OCR 识别失败时的错误信息（可空，成功或待处理时为 NULL） */
  @Column({ name: 'ocr_error', type: 'text', nullable: true })
  ocrError: string | null;

  /** OCR 最近一次处理完成时间（UTC，timestamptz，未处理时为 NULL） */
  @Column({ name: 'ocr_processed_at', type: 'timestamptz', nullable: true })
  ocrProcessedAt: Date | null;
}
