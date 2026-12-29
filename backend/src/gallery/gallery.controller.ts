import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AuthenticationContext, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Response } from 'express';
import multer from 'multer';
import { uuidSchema } from '../common/schemas/pagination.schema.js';
import {
  batchDeleteGallerySchema,
  listGalleryQuerySchema,
  updateGallerySchema,
  uploadGalleryFieldsSchema,
  type BatchDeleteGalleryInput,
  type ListGalleryQuery,
  type UpdateGalleryInput,
} from './gallery.schemas.js';
import { GalleryService, type UploadedImageFile } from './gallery.service.js';

/**
 * 图库管理控制器（/api/v1/gallery）
 * 支持单图/批量上传（先传服务端预处理生成缩略图，再按参数存入本地服务器或七牛云）、
 * 瀑布流分页查询、分类统计、备注编辑、下载、删除与 OCR 重试。
 */
@ApiTags('gallery')
@ApiBearerAuth()
@Controller({ path: 'gallery', version: '1' })
export class GalleryController {
  constructor(
    private readonly galleryService: GalleryService,
    private readonly authContext: AuthenticationContext,
  ) {}

  /** 获取图库运行配置状态（七牛云是否可用、OCR 是否开启、默认分类等） */
  @Get('config')
  @Can.Anyone()
  getConfig() {
    return this.galleryService.getConfigStatus();
  }

  /** 获取当前用户的图片分类列表及数量统计 */
  @Get('categories')
  @Can.Anyone()
  listCategories() {
    const user = this.authContext.requireUser();
    return this.galleryService.listCategories(user.id);
  }

  /** 分页查询当前用户的图库图片列表 */
  @Get()
  @Can.Anyone()
  list(@Query({ schema: listGalleryQuerySchema }) query: ListGalleryQuery) {
    const user = this.authContext.requireUser();
    return this.galleryService.listImages(user.id, query);
  }

  /**
   * 公开签名直链读取本地服务器图片（供浏览器 <img> 渲染缩略图与原图，无需在 URL 暴露 JWT）
   * 访问安全性由每张图片独立的 192-bit 随机 fileToken 保障。
   */
  @Public()
  @Can.Anyone()
  @Get('public/:id/:kind')
  async servePublicFile(
    @Param('id', { schema: uuidSchema }) id: string,
    @Param('kind') kind: string,
    @Query('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    if (kind !== 'original' && kind !== 'thumb') {
      throw new BadRequestException('无效的图片类型参数');
    }
    const { stream, mimeType } = await this.galleryService.getPublicFileStream(
      id,
      kind,
      token ?? '',
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return new StreamableFile(stream);
  }

  /** 上传单张或多张图片 */
  @Post('upload')
  @Can.Anyone()
  @HttpCode(201)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('files', 30, {
      storage: multer.memoryStorage(),
      limits: {
        fileSize: 20 * 1024 * 1024,
      },
    }),
  )
  upload(
    @UploadedFiles() files: UploadedImageFile[],
    @Body({ schema: uploadGalleryFieldsSchema })
    fields: ReturnType<typeof uploadGalleryFieldsSchema.parse>,
  ) {
    const user = this.authContext.requireUser();
    return this.galleryService.uploadImages(user.id, files, fields);
  }

  /** 按 ID 获取单张图片详情 */
  @Get(':id')
  @Can.Anyone()
  getById(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    return this.galleryService.getById(user.id, id);
  }

  /** 下载原图（统一返回 Content-Disposition: attachment） */
  @Get(':id/download')
  @Can.Anyone()
  async download(
    @Param('id', { schema: uuidSchema }) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const user = this.authContext.requireUser();
    const { stream, buffer, mimeType, fileName } =
      await this.galleryService.getDownloadStream(user.id, id);
    const encodedName = encodeURIComponent(fileName);
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="image"; filename*=UTF-8''${encodedName}`,
    );
    if (buffer) {
      return new StreamableFile(buffer);
    }
    return new StreamableFile(stream!);
  }

  /** 更新图片备注或分类 */
  @Patch(':id')
  @Can.Anyone()
  update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateGallerySchema }) body: UpdateGalleryInput,
  ) {
    const user = this.authContext.requireUser();
    return this.galleryService.updateImage(user.id, id, body);
  }

  /** 手动重新触发单张图片 OCR 识别 */
  @Post(':id/ocr')
  @Can.Anyone()
  @HttpCode(200)
  retryOcr(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    return this.galleryService.retryOcr(user.id, id);
  }

  /** 批量删除图片 */
  @Post('batch-delete')
  @Can.Anyone()
  @HttpCode(200)
  batchDelete(
    @Body({ schema: batchDeleteGallerySchema }) body: BatchDeleteGalleryInput,
  ) {
    const user = this.authContext.requireUser();
    return this.galleryService.batchDeleteImages(user.id, body.ids);
  }

  /** 删除单张图片 */
  @Delete(':id')
  @Can.Anyone()
  @HttpCode(204)
  async delete(@Param('id', { schema: uuidSchema }) id: string) {
    const user = this.authContext.requireUser();
    await this.galleryService.deleteImage(user.id, id);
  }
}
