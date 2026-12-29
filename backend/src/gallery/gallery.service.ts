import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import sharp, { type Metadata } from 'sharp';
import { In, Repository } from 'typeorm';
import type { AppEnv } from '../config/env.schema.js';
import {
  GalleryImageEntity,
  type GalleryStorageType,
} from '../database/entities/gallery-image.entity.js';
import {
  DEFAULT_GALLERY_CATEGORY,
  type ListGalleryQuery,
  type UpdateGalleryInput,
  type UploadGalleryFields,
} from './gallery.schemas.js';
import type {
  GalleryCategoryDTO,
  GalleryConfigStatusDTO,
  GalleryImageDTO,
  GalleryListResponse,
} from './gallery.types.js';
import { GalleryOcrService } from './gallery-ocr.service.js';
import { QiniuStorageService } from './qiniu-storage.service.js';

/** 缩略图最长边上限（像素） */
const THUMB_MAX_EDGE = 400;

/** 允许上传的图片 MIME 类型集合 */
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/avif',
]);

/** 根据 MIME 映射扩展名 */
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
  'image/tiff': '.tiff',
  'image/avif': '.avif',
};

/** 接收的上传文件最小结构（兼容 multer memoryStorage） */
export interface UploadedImageFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** 缩略图尺寸计算结果 */
export interface ThumbnailDimensions {
  width: number;
  height: number;
  resized: boolean;
}

/**
 * 纯函数：按需求计算缩略图尺寸
 * - 当原图 W 和 H 都未超过 400 时，不修改尺寸，仅压缩质量
 * - 当原图 W 或 H 超过 400 时，保持宽高比，使最长边等于 400
 */
export function calculateThumbnailDimensions(
  width: number,
  height: number,
  maxEdge: number = THUMB_MAX_EDGE,
): ThumbnailDimensions {
  if (width <= maxEdge && height <= maxEdge) {
    return { width, height, resized: false };
  }
  if (width >= height) {
    return {
      width: maxEdge,
      height: Math.max(1, Math.round((height * maxEdge) / width)),
      resized: true,
    };
  }
  return {
    width: Math.max(1, Math.round((width * maxEdge) / height)),
    height: maxEdge,
    resized: true,
  };
}

/** 安全解析可选的 JSON 字符串数组 */
function parseOptionalStringArray(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => (typeof item === 'string' ? item : ''));
    }
  } catch {
    // 忽略非法 JSON，回退为单字段默认值
  }
  return [];
}

/** 规范化上传的原始文件名（解决部分浏览器中文文件名 latin1 编码问题） */
function normalizeOriginalName(name: string): string {
  const trimmed = (name || 'image').trim();
  try {
    const decoded = Buffer.from(trimmed, 'latin1').toString('utf8');
    // 若解码后没有出现替换字符且包含中文等非 ASCII 字符，优先使用 UTF-8 解码结果
    if (!decoded.includes('\uFFFD') && /[^\x00-\x7F]/.test(decoded)) {
      return decoded.slice(0, 255);
    }
  } catch {
    // 回退原名
  }
  return trimmed.slice(0, 255);
}

/**
 * 图库管理核心服务
 * 负责图片统一服务端预处理（EXIF 矫正、宽高识别、按规则生成缩略图）、
 * 本地服务器/七牛云双存储落盘、数据库记录维护、文件预览与下载以及触发后台 OCR。
 */
@Injectable()
export class GalleryService {
  private readonly logger = new Logger(GalleryService.name);
  private readonly uploadRootDir: string;
  private readonly maxFileSizeMb: number;

  constructor(
    @InjectRepository(GalleryImageEntity)
    private readonly galleryRepo: Repository<GalleryImageEntity>,
    private readonly qiniuStorage: QiniuStorageService,
    private readonly ocrService: GalleryOcrService,
    configService: ConfigService<AppEnv, true>,
  ) {
    this.uploadRootDir = resolve(
      process.cwd(),
      configService.get('GALLERY_UPLOAD_DIR', { infer: true }),
    );
    this.maxFileSizeMb = configService.get('GALLERY_MAX_FILE_SIZE_MB', {
      infer: true,
    });
  }

  /** 返回图库配置运行状态（供前端控制七牛云选项可用性等） */
  getConfigStatus(): GalleryConfigStatusDTO {
    return {
      qiniuEnabled: this.qiniuStorage.isConfigured(),
      ocrEnabled: this.ocrService.isEnabled(),
      defaultCategory: DEFAULT_GALLERY_CATEGORY,
      maxFileSizeMb: this.maxFileSizeMb,
    };
  }

  /** 将实体映射为 DTO（七牛云私有空间动态生成带有效期的签名访问链接） */
  private toDTO(entity: GalleryImageEntity): GalleryImageDTO {
    const isQiniu = entity.storageType === 'qiniu';
    const originalUrl = isQiniu
      ? this.qiniuStorage.getSignedUrl(entity.originalKey)
      : entity.originalUrl;
    const thumbUrl = isQiniu
      ? this.qiniuStorage.getSignedUrl(entity.thumbKey)
      : entity.thumbUrl;

    return {
      id: entity.id,
      userId: entity.userId,
      familyId: entity.familyId,
      originalName: entity.originalName,
      mimeType: entity.mimeType,
      thumbMimeType: entity.thumbMimeType,
      storageType: entity.storageType,
      category: entity.category,
      remark: entity.remark,
      originalKey: entity.originalKey,
      originalUrl,
      originalSize: entity.originalSize,
      width: entity.width,
      height: entity.height,
      thumbKey: entity.thumbKey,
      thumbUrl,
      thumbSize: entity.thumbSize,
      thumbWidth: entity.thumbWidth,
      thumbHeight: entity.thumbHeight,
      ocrStatus: entity.ocrStatus,
      ocrText: entity.ocrText,
      ocrError: entity.ocrError,
      ocrProcessedAt: entity.ocrProcessedAt
        ? entity.ocrProcessedAt.toISOString()
        : null,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }

  /** 构建本地服务器文件的签名访问 URL */
  private buildServerFileUrl(
    id: string,
    kind: 'original' | 'thumb',
    token: string,
  ): string {
    return `/api/v1/gallery/public/${id}/${kind}?token=${token}`;
  }

  /** 确保本地目录存在并写入文件 */
  private async writeLocalFile(relKey: string, buffer: Buffer): Promise<void> {
    const absPath = resolve(this.uploadRootDir, relKey);
    const dir = resolve(absPath, '..');
    await mkdir(dir, { recursive: true });
    await writeFile(absPath, buffer);
  }

  /** 安全删除本地文件（忽略不存在错误） */
  private async deleteLocalFile(relKey: string): Promise<void> {
    if (!relKey) return;
    const absPath = resolve(this.uploadRootDir, relKey);
    try {
      if (existsSync(absPath)) {
        await unlink(absPath);
      }
    } catch (err) {
      this.logger.warn(`删除本地图库文件失败 (${absPath}): ${String(err)}`);
    }
  }

  /** 使用 sharp 对单张图片做 EXIF 方向矫正、读取宽高并生成缩略图 */
  private async processImage(file: UploadedImageFile): Promise<{
    originalBuffer: Buffer;
    originalMime: string;
    originalExt: string;
    width: number;
    height: number;
    thumbBuffer: Buffer;
    thumbMime: string;
    thumbExt: string;
    thumbWidth: number;
    thumbHeight: number;
  }> {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      throw new BadRequestException(`不支持的图片格式：${file.mimetype}`);
    }

    // 所有图片先经服务端 sharp 解析并自动矫正 EXIF 方向
    let metadata: Metadata;
    let orientedBuffer: Buffer;
    try {
      const oriented = await sharp(file.buffer)
        .rotate()
        .toBuffer({ resolveWithObject: true });
      orientedBuffer = oriented.data;
      metadata = await sharp(orientedBuffer).metadata();
    } catch {
      throw new BadRequestException(
        `无法解析图片文件：${normalizeOriginalName(file.originalname)}`,
      );
    }

    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (width <= 0 || height <= 0) {
      throw new BadRequestException('图片尺寸无效，请确认文件未损坏');
    }

    const thumbDim = calculateThumbnailDimensions(width, height, THUMB_MAX_EDGE);
    let thumbPipeline = sharp(orientedBuffer);
    if (thumbDim.resized) {
      thumbPipeline = thumbPipeline.resize(thumbDim.width, thumbDim.height, {
        fit: 'fill',
      });
    }

    // 统一输出高质量压缩的 WebP 缩略图（体积小、支持透明通道）
    const thumbBuffer = await thumbPipeline.webp({ quality: 78 }).toBuffer();

    const rawMime = file.mimetype.toLowerCase();
    const originalMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const originalExt =
      MIME_TO_EXT[originalMime] || extname(file.originalname).toLowerCase() || '.jpg';

    return {
      originalBuffer: orientedBuffer,
      originalMime,
      originalExt,
      width,
      height,
      thumbBuffer,
      thumbMime: 'image/webp',
      thumbExt: '.webp',
      thumbWidth: thumbDim.width,
      thumbHeight: thumbDim.height,
    };
  }

  /** 批量/单图上传处理（所有图片均先上传到服务端预处理后再按目标位置落盘） */
  async uploadImages(
    userId: string,
    files: UploadedImageFile[],
    fields: UploadGalleryFields,
  ): Promise<GalleryImageDTO[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('请至少选择一张图片');
    }

    const storageType: GalleryStorageType = fields.storageType ?? 'server';
    if (storageType === 'qiniu' && !this.qiniuStorage.isConfigured()) {
      throw new ServiceUnavailableException(
        '七牛云未配置完整，无法上传至七牛云（请检查 backend/.env 中的 QINIU_AK、QINIU_SK、QINIU_DOMIN、QINIU_BUCKET）',
      );
    }

    const perFileRemarks = parseOptionalStringArray(fields.remarks);
    const perFileCategories = parseOptionalStringArray(fields.categories);
    const now = new Date();
    const dateFolder = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

    const results: GalleryImageDTO[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const processed = await this.processImage(file);
      const id = randomUUID();
      const fileToken = randomBytes(24).toString('hex');
      const originalName = normalizeOriginalName(file.originalname);
      const rawCategory = (
        perFileCategories[i] ||
        fields.category ||
        DEFAULT_GALLERY_CATEGORY
      ).trim();
      const category = (rawCategory || DEFAULT_GALLERY_CATEGORY).slice(0, 64);
      const remark = (perFileRemarks[i] ?? fields.remark ?? '').slice(0, 2000);

      const originalKey = `${storageType === 'qiniu' ? 'gallery/' : ''}originals/${dateFolder}/${id}${processed.originalExt}`;
      const thumbKey = `${storageType === 'qiniu' ? 'gallery/' : ''}thumbs/${dateFolder}/${id}${processed.thumbExt}`;

      let originalUrl: string;
      let thumbUrl: string;

      if (storageType === 'qiniu') {
        const [origUpload, thumbUpload] = await Promise.all([
          this.qiniuStorage.uploadBuffer(
            originalKey,
            processed.originalBuffer,
            processed.originalMime,
          ),
          this.qiniuStorage.uploadBuffer(
            thumbKey,
            processed.thumbBuffer,
            processed.thumbMime,
          ),
        ]);
        originalUrl = origUpload.url;
        thumbUrl = thumbUpload.url;
      } else {
        await Promise.all([
          this.writeLocalFile(originalKey, processed.originalBuffer),
          this.writeLocalFile(thumbKey, processed.thumbBuffer),
        ]);
        originalUrl = this.buildServerFileUrl(id, 'original', fileToken);
        thumbUrl = this.buildServerFileUrl(id, 'thumb', fileToken);
      }

      const entity = this.galleryRepo.create({
        id,
        userId,
        familyId: null,
        originalName,
        mimeType: processed.originalMime,
        thumbMimeType: processed.thumbMime,
        storageType,
        category,
        remark,
        fileToken,
        originalKey,
        originalUrl,
        originalSize: processed.originalBuffer.length,
        width: processed.width,
        height: processed.height,
        thumbKey,
        thumbUrl,
        thumbSize: processed.thumbBuffer.length,
        thumbWidth: processed.thumbWidth,
        thumbHeight: processed.thumbHeight,
        ocrStatus: this.ocrService.isEnabled() ? 'pending' : 'skipped',
        ocrText: '',
        ocrError: null,
        ocrProcessedAt: null,
      });

      const saved = await this.galleryRepo.save(entity);
      results.push(this.toDTO(saved));
    }

    // 异步唤醒闲时 OCR 队列，不阻塞上传响应
    this.ocrService.kick();
    return results;
  }

  /** 分页查询当前用户的图库图片列表 */
  async listImages(
    userId: string,
    query: ListGalleryQuery,
  ): Promise<GalleryListResponse> {
    const qb = this.galleryRepo
      .createQueryBuilder('img')
      .where('img.user_id = :userId', { userId });

    if (query.category) {
      qb.andWhere('img.category = :category', { category: query.category });
    }
    if (query.storageType) {
      qb.andWhere('img.storage_type = :storageType', {
        storageType: query.storageType,
      });
    }
    if (query.ocrStatus) {
      qb.andWhere('img.ocr_status = :ocrStatus', { ocrStatus: query.ocrStatus });
    }
    if (query.keyword) {
      qb.andWhere(
        '(img.original_name ILIKE :kw OR img.remark ILIKE :kw OR img.ocr_text ILIKE :kw OR img.category ILIKE :kw)',
        { kw: `%${query.keyword}%` },
      );
    }

    qb.orderBy('img.created_at', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [entities, total] = await qb.getManyAndCount();
    const items = entities.map((e) => this.toDTO(e));

    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      hasMore: query.page * query.pageSize < total,
    };
  }

  /** 获取当前用户的分类列表及数量（始终包含默认分类 '图片'） */
  async listCategories(userId: string): Promise<GalleryCategoryDTO[]> {
    const rows = await this.galleryRepo
      .createQueryBuilder('img')
      .select('img.category', 'name')
      .addSelect('COUNT(*)::int', 'count')
      .where('img.user_id = :userId', { userId })
      .groupBy('img.category')
      .orderBy('COUNT(*)', 'DESC')
      .addOrderBy('img.category', 'ASC')
      .getRawMany<{ name: string; count: number }>();

    const hasDefault = rows.some((r) => r.name === DEFAULT_GALLERY_CATEGORY);
    if (!hasDefault) {
      rows.unshift({ name: DEFAULT_GALLERY_CATEGORY, count: 0 });
    }
    return rows.map((r) => ({ name: r.name, count: Number(r.count) }));
  }

  /** 按 ID 获取单张图片（校验归属权） */
  async getById(userId: string, id: string): Promise<GalleryImageDTO> {
    const entity = await this.galleryRepo.findOne({ where: { id, userId } });
    if (!entity) {
      throw new NotFoundException('图片不存在或无权访问');
    }
    return this.toDTO(entity);
  }

  /** 更新图片备注或分类 */
  async updateImage(
    userId: string,
    id: string,
    input: UpdateGalleryInput,
  ): Promise<GalleryImageDTO> {
    const entity = await this.galleryRepo.findOne({ where: { id, userId } });
    if (!entity) {
      throw new NotFoundException('图片不存在或无权访问');
    }

    if (input.category !== undefined) {
      entity.category = input.category;
    }
    if (input.remark !== undefined) {
      entity.remark = input.remark;
    }

    const saved = await this.galleryRepo.save(entity);
    return this.toDTO(saved);
  }

  /** 重新将指定图片加入 OCR 队列 */
  async retryOcr(userId: string, id: string): Promise<GalleryImageDTO> {
    const entity = await this.galleryRepo.findOne({ where: { id, userId } });
    if (!entity) {
      throw new NotFoundException('图片不存在或无权访问');
    }

    entity.ocrStatus = 'pending';
    entity.ocrError = null;
    const saved = await this.galleryRepo.save(entity);
    this.ocrService.kick();
    return this.toDTO(saved);
  }

  /** 删除单张或批量图片（同时清理数据库与本地/七牛存储文件） */
  private async removeEntities(entities: GalleryImageEntity[]): Promise<number> {
    if (entities.length === 0) return 0;

    const qiniuKeys: string[] = [];
    const localKeys: string[] = [];

    for (const entity of entities) {
      if (entity.storageType === 'qiniu') {
        qiniuKeys.push(entity.originalKey, entity.thumbKey);
      } else {
        localKeys.push(entity.originalKey, entity.thumbKey);
      }
    }

    await this.galleryRepo.delete({ id: In(entities.map((e) => e.id)) });

    await Promise.all([
      this.qiniuStorage.deleteKeys(qiniuKeys),
      ...localKeys.map((key) => this.deleteLocalFile(key)),
    ]);

    return entities.length;
  }

  /** 删除单张图片 */
  async deleteImage(userId: string, id: string): Promise<void> {
    const entity = await this.galleryRepo.findOne({ where: { id, userId } });
    if (!entity) {
      throw new NotFoundException('图片不存在或无权访问');
    }
    await this.removeEntities([entity]);
  }

  /** 批量删除图片 */
  async batchDeleteImages(
    userId: string,
    ids: string[],
  ): Promise<{ deletedCount: number }> {
    const entities = await this.galleryRepo.find({
      where: { id: In(ids), userId },
    });
    const deletedCount = await this.removeEntities(entities);
    return { deletedCount };
  }

  /** 获取供浏览器 <img> 签名直链读取的本地文件流 */
  async getPublicFileStream(
    id: string,
    kind: 'original' | 'thumb',
    token: string,
  ): Promise<{ stream: Readable; mimeType: string; fileName: string }> {
    const entity = await this.galleryRepo.findOne({ where: { id } });
    if (!entity || !token || entity.fileToken !== token) {
      throw new NotFoundException('图片资源不存在或访问令牌无效');
    }
    const relKey = kind === 'thumb' ? entity.thumbKey : entity.originalKey;
    const mimeType =
      kind === 'thumb' ? entity.thumbMimeType : entity.mimeType;
    const absPath = resolve(this.uploadRootDir, relKey);
    if (!existsSync(absPath)) {
      throw new NotFoundException('图片文件已丢失');
    }
    return {
      stream: createReadStream(absPath),
      mimeType,
      fileName: entity.originalName,
    };
  }

  /** 获取带附件下载语义的原图数据（兼容服务器本地与七牛云代理下载） */
  async getDownloadStream(
    userId: string,
    id: string,
  ): Promise<{
    buffer?: Buffer;
    stream?: Readable;
    mimeType: string;
    fileName: string;
  }> {
    const entity = await this.galleryRepo.findOne({ where: { id, userId } });
    if (!entity) {
      throw new NotFoundException('图片不存在或无权访问');
    }

    if (entity.storageType === 'server') {
      const absPath = resolve(this.uploadRootDir, entity.originalKey);
      if (!existsSync(absPath)) {
        throw new NotFoundException('本地图片文件不存在');
      }
      return {
        stream: createReadStream(absPath),
        mimeType: entity.mimeType,
        fileName: entity.originalName,
      };
    }

    const signedUrl = this.qiniuStorage.getSignedUrl(entity.originalKey);
    const resp = await fetch(signedUrl);
    if (!resp.ok) {
      throw new ServiceUnavailableException(
        `从七牛云下载原图失败（HTTP ${resp.status}）`,
      );
    }
    const arrayBuf = await resp.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      mimeType: entity.mimeType,
      fileName: entity.originalName,
    };
  }
}
