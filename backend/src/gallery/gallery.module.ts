import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GalleryImageEntity } from '../database/entities/gallery-image.entity.js';
import { GalleryController } from './gallery.controller.js';
import { GalleryOcrService } from './gallery-ocr.service.js';
import { GalleryService } from './gallery.service.js';
import { QiniuStorageService } from './qiniu-storage.service.js';

/** 图库管理模块 */
@Module({
  imports: [TypeOrmModule.forFeature([GalleryImageEntity])],
  controllers: [GalleryController],
  providers: [GalleryService, QiniuStorageService, GalleryOcrService],
  exports: [GalleryService],
})
export class GalleryModule {}
