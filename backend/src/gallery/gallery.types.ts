import type {
  GalleryOcrStatus,
  GalleryStorageType,
} from '../database/entities/gallery-image.entity.js';

/** 图库图片对外返回 DTO */
export interface GalleryImageDTO {
  id: string;
  userId: string;
  familyId: string | null;
  originalName: string;
  mimeType: string;
  thumbMimeType: string;
  storageType: GalleryStorageType;
  category: string;
  remark: string;
  originalKey: string;
  originalUrl: string;
  originalSize: number;
  width: number;
  height: number;
  thumbKey: string;
  thumbUrl: string;
  thumbSize: number;
  thumbWidth: number;
  thumbHeight: number;
  ocrStatus: GalleryOcrStatus;
  ocrText: string;
  ocrError: string | null;
  ocrProcessedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 图片分类统计项 */
export interface GalleryCategoryDTO {
  name: string;
  count: number;
}

/** 图库列表分页响应 */
export interface GalleryListResponse {
  items: GalleryImageDTO[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/** 图库存储与 OCR 运行状态 */
export interface GalleryConfigStatusDTO {
  qiniuEnabled: boolean;
  ocrEnabled: boolean;
  defaultCategory: string;
  maxFileSizeMb: number;
}
