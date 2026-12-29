import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import qiniu from 'qiniu';
import type { AppEnv } from '../config/env.schema.js';

/**
 * 七牛云对象存储服务封装
 * 从环境变量读取 QINIU_AK、QINIU_SK、QINIU_DOMIN（兼容 QINIU_DOMAIN）和 QINIU_BUCKET，
 * 提供原图与缩略图的 Buffer 直传及对象删除能力。
 */
@Injectable()
export class QiniuStorageService {
  private readonly logger = new Logger(QiniuStorageService.name);
  private readonly ak: string;
  private readonly sk: string;
  private readonly bucket: string;
  private readonly domain: string;
  private readonly mac: qiniu.auth.digest.Mac | null;
  private readonly config: qiniu.conf.Config;
  private readonly bucketManager: qiniu.rs.BucketManager | null;
  private readonly signedUrlTtlSeconds = 3600;

  constructor(configService: ConfigService<AppEnv, true>) {
    this.ak = (configService.get('QINIU_AK', { infer: true }) ?? '').trim();
    this.sk = (configService.get('QINIU_SK', { infer: true }) ?? '').trim();
    this.bucket = (configService.get('QINIU_BUCKET', { infer: true }) ?? '').trim();
    const rawDomain = (
      configService.get('QINIU_DOMIN', { infer: true }) ??
      configService.get('QINIU_DOMAIN', { infer: true }) ??
      ''
    ).trim();
    this.domain = this.normalizeDomain(rawDomain);

    this.config = new qiniu.conf.Config();
    this.mac =
      this.ak && this.sk ? new qiniu.auth.digest.Mac(this.ak, this.sk) : null;
    this.bucketManager = this.mac
      ? new qiniu.rs.BucketManager(this.mac, this.config)
      : null;
  }

  /** 判断七牛云必要环境变量是否全部配置完成 */
  isConfigured(): boolean {
    return Boolean(this.mac && this.bucket && this.domain);
  }

  /** 规范化加速域名（缺省协议时补全 https://，并去除末尾斜杠） */
  private normalizeDomain(raw: string): string {
    if (!raw) return '';
    const trimmed = raw.replace(/\/+$/, '');
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return `https://${trimmed}`;
  }

  /** 拼接对象公网访问地址（仅用于入库基准地址或兼容公有空间） */
  buildPublicUrl(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    return `${this.domain}/${cleanKey}`;
  }

  /** 为七牛云私有空间对象生成带有效期的下载/访问签名链接 */
  getSignedUrl(key: string, expiresInSeconds: number = this.signedUrlTtlSeconds): string {
    const cleanKey = key.replace(/^\/+/, '');
    if (!this.bucketManager || !this.domain) {
      return cleanKey;
    }
    const deadline = Math.floor(Date.now() / 1000) + Math.max(60, expiresInSeconds);
    return this.bucketManager.privateDownloadUrl(this.domain, cleanKey, deadline);
  }

  /** 上传内存 Buffer 至七牛云指定对象键 */
  async uploadBuffer(
    key: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<{ key: string; url: string }> {
    if (!this.isConfigured() || !this.mac) {
      throw new ServiceUnavailableException(
        '七牛云未配置完整（需要 QINIU_AK、QINIU_SK、QINIU_DOMIN、QINIU_BUCKET）',
      );
    }

    const putPolicy = new qiniu.rs.PutPolicy({
      scope: `${this.bucket}:${key}`,
      expires: 3600,
    });
    const uploadToken = putPolicy.uploadToken(this.mac);
    const formUploader = new qiniu.form_up.FormUploader(this.config);
    const putExtra = new qiniu.form_up.PutExtra();
    putExtra.mimeType = mimeType;

    await new Promise<void>((resolve, reject) => {
      formUploader.put(uploadToken, key, buffer, putExtra, (err, body, info) => {
        if (err) {
          reject(err);
          return;
        }
        if (info && info.statusCode >= 200 && info.statusCode < 300) {
          resolve();
          return;
        }
        const detail =
          typeof body === 'object' && body !== null
            ? JSON.stringify(body)
            : String(body ?? '');
        reject(
          new Error(
            `七牛云上传失败（HTTP ${info?.statusCode ?? 'unknown'}）: ${detail}`,
          ),
        );
      });
    });

    return {
      key,
      url: this.buildPublicUrl(key),
    };
  }

  /** 批量删除七牛云对象（单条失败仅记录警告，不中断其他删除） */
  async deleteKeys(keys: string[]): Promise<void> {
    if (!this.isConfigured() || !this.mac || keys.length === 0) {
      return;
    }

    const bucketManager = new qiniu.rs.BucketManager(this.mac, this.config);
    await Promise.all(
      keys
        .filter((k) => k && k.trim().length > 0)
        .map(
          (key) =>
            new Promise<void>((resolve) => {
              bucketManager.delete(this.bucket, key, (err, _body, info) => {
                if (err) {
                  this.logger.warn(`删除七牛云对象失败 (${key}): ${err.message}`);
                } else if (info && info.statusCode >= 400 && info.statusCode !== 612) {
                  // 612 表示对象已不存在，视为幂等成功
                  this.logger.warn(
                    `删除七牛云对象异常 (${key}): HTTP ${info.statusCode}`,
                  );
                }
                resolve();
              });
            }),
        ),
    );
  }
}
