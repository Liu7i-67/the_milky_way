import { API_BASE_URL, ApiError, apiRequest, readStoredTokens } from './client';

/** 图库图片存储位置 */
export type GalleryStorageType = 'server' | 'qiniu';

/** 图库图片 OCR 状态 */
export type GalleryOcrStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'skipped';

/** 图库图片 DTO */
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

/** 图片分类统计 */
export interface GalleryCategoryDTO {
  name: string;
  count: number;
}

/** 图库分页列表响应 */
export interface GalleryListResponse {
  items: GalleryImageDTO[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/** 图库运行配置状态 */
export interface GalleryConfigStatusDTO {
  qiniuEnabled: boolean;
  ocrEnabled: boolean;
  defaultCategory: string;
  maxFileSizeMb: number;
}

/** 查询参数 */
export interface ListGalleryParams {
  category?: string;
  storageType?: GalleryStorageType;
  ocrStatus?: GalleryOcrStatus;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

/** 解析图片可访问地址（服务器相对路径自动补全 API_BASE_URL，七牛外链原样返回） */
export const resolveGalleryAssetUrl = (url: string): string => {
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};

/** 格式化文件体积显示 */
export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

/** 获取图库运行配置状态 */
export const getGalleryConfig = () =>
  apiRequest<GalleryConfigStatusDTO>('/api/v1/gallery/config');

/** 获取当前用户的所有图片分类及数量 */
export const listGalleryCategories = () =>
  apiRequest<GalleryCategoryDTO[]>('/api/v1/gallery/categories');

/** 分页查询图库图片列表 */
export const listGalleryImages = (params: ListGalleryParams = {}) => {
  const sp = new URLSearchParams();
  if (params.category) sp.set('category', params.category);
  if (params.storageType) sp.set('storageType', params.storageType);
  if (params.ocrStatus) sp.set('ocrStatus', params.ocrStatus);
  if (params.keyword) sp.set('keyword', params.keyword);
  if (params.page) sp.set('page', String(params.page));
  if (params.pageSize) sp.set('pageSize', String(params.pageSize));
  const qs = sp.toString();
  return apiRequest<GalleryListResponse>(`/api/v1/gallery${qs ? `?${qs}` : ''}`);
};

/** 上传单张或多张图片（multipart/form-data） */
export async function uploadGalleryImages(formData: FormData): Promise<GalleryImageDTO[]> {
  const tokens = readStoredTokens();
  const headers = new Headers();
  if (tokens?.accessToken) {
    headers.set('Authorization', `Bearer ${tokens.accessToken}`);
  }

  const targetUrl = `${API_BASE_URL}/api/v1/gallery/upload`;
  const response = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const errBody = await response.json();
      throw new ApiError(errBody, response.headers.get('X-Request-Id') ?? undefined);
    }
    const text = await response.text();
    throw new ApiError({
      statusCode: response.status,
      error: `HTTP_${response.status}`,
      message: text || response.statusText || '上传失败',
      path: '/api/v1/gallery/upload',
    });
  }

  return (await response.json()) as GalleryImageDTO[];
}

/** 更新图片备注或分类 */
export const updateGalleryImage = (
  id: string,
  payload: { category?: string; remark?: string },
) =>
  apiRequest<GalleryImageDTO>(`/api/v1/gallery/${id}`, {
    method: 'PATCH',
    body: payload,
  });

/** 手动重新触发单张图片 OCR 识别 */
export const retryGalleryOcr = (id: string) =>
  apiRequest<GalleryImageDTO>(`/api/v1/gallery/${id}/ocr`, {
    method: 'POST',
  });

/** 删除单张图片 */
export const deleteGalleryImage = (id: string) =>
  apiRequest<void>(`/api/v1/gallery/${id}`, {
    method: 'DELETE',
  });

/** 批量删除图片 */
export const batchDeleteGalleryImages = (ids: string[]) =>
  apiRequest<{ deletedCount: number }>('/api/v1/gallery/batch-delete', {
    method: 'POST',
    body: { ids },
  });

/** 下载原图（带 Bearer 鉴权拉取 Blob 并触发浏览器保存） */
export async function downloadGalleryImage(item: GalleryImageDTO): Promise<void> {
  const tokens = readStoredTokens();
  const headers = new Headers();
  if (tokens?.accessToken) {
    headers.set('Authorization', `Bearer ${tokens.accessToken}`);
  }

  const targetUrl = `${API_BASE_URL}/api/v1/gallery/${item.id}/download`;
  const response = await fetch(targetUrl, { headers });
  if (!response.ok) {
    throw new ApiError({
      statusCode: response.status,
      error: `HTTP_${response.status}`,
      message: '下载图片失败，请稍后重试',
      path: `/api/v1/gallery/${item.id}/download`,
    });
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = item.originalName || `image-${item.id}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}
