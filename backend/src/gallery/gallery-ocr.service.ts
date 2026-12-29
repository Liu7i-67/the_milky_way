import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Worker } from 'tesseract.js';
import { Repository } from 'typeorm';
import type { AppEnv } from '../config/env.schema.js';
import { GalleryImageEntity } from '../database/entities/gallery-image.entity.js';
import { QiniuStorageService } from './qiniu-storage.service.js';

/**
 * 图库后台闲时 OCR 识别服务
 * 使用 tesseract.js 在服务端首次需要时自动下载轻量语言模型并缓存到本地目录，
 * 以低并发串行队列方式处理 ocrStatus='pending' 的图片，不阻塞上传请求。
 */
@Injectable()
export class GalleryOcrService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GalleryOcrService.name);
  private readonly enabled: boolean;
  private readonly langs: string;
  private readonly intervalMs: number;
  private readonly uploadRootDir: string;
  private readonly modelCacheDir: string;

  private timer: NodeJS.Timeout | null = null;
  private worker: Worker | null = null;
  private workerPromise: Promise<Worker> | null = null;
  private isProcessing = false;
  private isDestroyed = false;

  constructor(
    @InjectRepository(GalleryImageEntity)
    private readonly galleryRepo: Repository<GalleryImageEntity>,
    private readonly qiniuStorage: QiniuStorageService,
    configService: ConfigService<AppEnv, true>,
  ) {
    const nodeEnv = configService.get('NODE_ENV', { infer: true });
    this.enabled =
      configService.get('GALLERY_OCR_ENABLED', { infer: true }) &&
      nodeEnv !== 'test';
    this.langs = configService.get('GALLERY_OCR_LANGS', { infer: true });
    this.intervalMs = configService.get('GALLERY_OCR_INTERVAL_MS', {
      infer: true,
    });
    this.uploadRootDir = resolve(
      process.cwd(),
      configService.get('GALLERY_UPLOAD_DIR', { infer: true }),
    );
    this.modelCacheDir = resolve(
      process.cwd(),
      configService.get('GALLERY_OCR_MODEL_DIR', { infer: true }),
    );
  }

  /** 是否启用了后台 OCR 识别 */
  isEnabled(): boolean {
    return this.enabled;
  }

  onModuleInit(): void {
    if (!this.enabled) {
      this.logger.log('图库后台 OCR 已关闭（GALLERY_OCR_ENABLED=false 或测试环境）');
      return;
    }

    // 启动定时闲时巡检任务，使用 unref 避免阻塞进程优雅退出
    this.timer = setInterval(() => {
      void this.processNextPending();
    }, this.intervalMs);
    this.timer.unref?.();

    // 启动后延迟少量时间尝试处理历史遗留待识别图片
    const bootTimer = setTimeout(() => {
      void this.processNextPending();
    }, 3_000);
    bootTimer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    this.isDestroyed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.worker) {
      try {
        await this.worker.terminate();
      } catch (err) {
        this.logger.warn(`释放 OCR Worker 时发生异常: ${String(err)}`);
      }
      this.worker = null;
      this.workerPromise = null;
    }
  }

  /** 主动唤醒后台队列（上传新图或手动重新识别后调用，立即异步调度一次） */
  kick(): void {
    if (!this.enabled || this.isDestroyed) return;
    const t = setTimeout(() => {
      void this.processNextPending();
    }, 500);
    t.unref?.();
  }

  /** 延迟创建并缓存 Tesseract Worker（首次运行自动下载语言模型至本地缓存目录） */
  private async getWorker(): Promise<Worker> {
    if (this.worker) return this.worker;
    if (this.workerPromise) return this.workerPromise;

    this.workerPromise = (async () => {
      await mkdir(this.modelCacheDir, { recursive: true });
      const { createWorker } = await import('tesseract.js');
      this.logger.log(
        `正在初始化 OCR 模型（langs=${this.langs}, cachePath=${this.modelCacheDir}）...`,
      );
      const worker = await createWorker(this.langs, undefined, {
        cachePath: this.modelCacheDir,
      });
      this.worker = worker;
      this.logger.log('OCR 模型初始化完成，开始闲时识别待处理图片');
      return worker;
    })();

    try {
      return await this.workerPromise;
    } catch (err) {
      this.workerPromise = null;
      throw err;
    }
  }

  /** 拉取单张待识别图片的原图 Buffer */
  private async loadImageBuffer(item: GalleryImageEntity): Promise<Buffer> {
    if (item.storageType === 'server') {
      const absPath = resolve(this.uploadRootDir, item.originalKey);
      return readFile(absPath);
    }
    const signedUrl = this.qiniuStorage.getSignedUrl(item.originalKey);
    const resp = await fetch(signedUrl);
    if (!resp.ok) {
      throw new Error(`拉取七牛云原图失败: HTTP ${resp.status}`);
    }
    const arrayBuf = await resp.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  /** 串行处理队首的一张待识别图片 */
  async processNextPending(): Promise<void> {
    if (!this.enabled || this.isProcessing || this.isDestroyed) return;

    const pending = await this.galleryRepo.findOne({
      where: { ocrStatus: 'pending' },
      order: { createdAt: 'ASC' },
    });
    if (!pending) return;

    this.isProcessing = true;
    try {
      await this.galleryRepo.update(
        { id: pending.id },
        { ocrStatus: 'processing', ocrError: null },
      );

      const imageBuffer = await this.loadImageBuffer(pending);
      const worker = await this.getWorker();
      const { data } = await worker.recognize(imageBuffer);
      const text = (data.text ?? '').trim();

      await this.galleryRepo.update(
        { id: pending.id },
        {
          ocrStatus: 'completed',
          ocrText: text,
          ocrError: null,
          ocrProcessedAt: new Date(),
        },
      );
      this.logger.log(
        `图库图片 OCR 完成 (${pending.id}, 提取字符数=${text.length})`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`图库图片 OCR 失败 (${pending.id}): ${message}`);
      await this.galleryRepo.update(
        { id: pending.id },
        {
          ocrStatus: 'failed',
          ocrError: message.slice(0, 1000),
          ocrProcessedAt: new Date(),
        },
      );
    } finally {
      this.isProcessing = false;
    }
  }
}
