import { useEffect, useRef, useState } from 'react';
import { App as AntdApp, Button, Input, Modal, Segmented, Select, Tag } from 'antd';
import {
  CloudUpload,
  Crop,
  HardDrive,
  ImagePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatBytes,
  uploadGalleryImages,
  type GalleryCategoryDTO,
  type GalleryConfigStatusDTO,
  type GalleryStorageType,
} from '@/api/gallery';
import { formatApiErrorMessage } from '@/api/client';
import { ImageEditorModal } from './ImageEditorModal';

interface PendingUploadItem {
  localId: string;
  file: File;
  previewUrl: string;
  category: string;
  remark: string;
  width?: number;
  height?: number;
  edited: boolean;
}

export interface GalleryUploadModalProps {
  open: boolean;
  config: GalleryConfigStatusDTO | null;
  categories: GalleryCategoryDTO[];
  onCancel: () => void;
  onSuccess: () => void;
}

/**
 * 图库上传弹窗（支持单图与批量上传）
 * - 支持指定存储位置：默认服务器（server），可选七牛云（qiniu）
 * - 支持批量/逐张设置分类（默认「图片」）与备注
 * - 上传前可对每张图片点击「编辑」执行裁切、旋转与镜像
 */
export const GalleryUploadModal = ({
  open,
  config,
  categories,
  onCancel,
  onSuccess,
}: GalleryUploadModalProps) => {
  const { message } = AntdApp.useApp();
  const [storageType, setStorageType] = useState<GalleryStorageType>('server');
  const [defaultCategory, setDefaultCategory] = useState('图片');
  const [items, setItems] = useState<PendingUploadItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 关闭时释放全部预览 URL
  useEffect(() => {
    if (!open) {
      setItems((prev) => {
        prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        return [];
      });
      setStorageType('server');
      setDefaultCategory(config?.defaultCategory || '图片');
      setEditingId(null);
    }
  }, [open, config]);

  const categoryOptions = Array.from(
    new Set([
      config?.defaultCategory || '图片',
      ...categories.map((c) => c.name),
      defaultCategory,
    ]),
  )
    .filter(Boolean)
    .map((name) => ({ label: name, value: name }));

  const addFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) {
      message.warning('请选择图片文件');
      return;
    }

    const added: PendingUploadItem[] = incoming.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item: PendingUploadItem = {
        localId,
        file,
        previewUrl,
        category: defaultCategory.trim() || '图片',
        remark: '',
        edited: false,
      };
      // 异步读取原始宽高用于展示
      const img = new Image();
      img.onload = () => {
        setItems((prev) =>
          prev.map((p) =>
            p.localId === localId && !p.edited
              ? { ...p, width: img.naturalWidth, height: img.naturalHeight }
              : p,
          ),
        );
      };
      img.src = previewUrl;
      return item;
    });

    setItems((prev) => [...prev, ...added]);
  };

  const handleRemove = (localId: string) => {
    setItems((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.localId !== localId);
    });
  };

  const handleApplyEdit = (editedFile: File, width: number, height: number) => {
    if (!editingId) return;
    const newPreviewUrl = URL.createObjectURL(editedFile);
    setItems((prev) =>
      prev.map((p) => {
        if (p.localId !== editingId) return p;
        URL.revokeObjectURL(p.previewUrl);
        return {
          ...p,
          file: editedFile,
          previewUrl: newPreviewUrl,
          width,
          height,
          edited: true,
        };
      }),
    );
    setEditingId(null);
    message.success('已应用图片编辑');
  };

  const handleSubmit = async () => {
    if (items.length === 0) {
      message.warning('请先添加至少一张图片');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('storageType', storageType);
      formData.append('category', defaultCategory.trim() || '图片');
      formData.append(
        'remarks',
        JSON.stringify(items.map((item) => item.remark.trim())),
      );
      formData.append(
        'categories',
        JSON.stringify(
          items.map((item) => item.category.trim() || defaultCategory.trim() || '图片'),
        ),
      );
      items.forEach((item) => {
        formData.append('files', item.file, item.file.name);
      });

      const uploaded = await uploadGalleryImages(formData);
      message.success(
        `成功上传 ${uploaded.length} 张图片至${storageType === 'qiniu' ? '七牛云' : '服务器'}，服务端已生成缩略图并加入 OCR 队列`,
      );
      onSuccess();
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const editingItem = items.find((p) => p.localId === editingId) ?? null;

  return (
    <>
      <Modal
        open={open}
        onCancel={uploading ? undefined : onCancel}
        maskClosable={!uploading}
        title="上传图片（支持单图 / 批量 & 上传前编辑）"
        width={820}
        destroyOnHidden
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              所有图片将先经服务端生成缩略图（最长边 ≤400），再存储至{' '}
              <b>{storageType === 'qiniu' ? '七牛云' : '服务器'}</b>
            </span>
            <div className="flex items-center gap-2">
              <Button disabled={uploading} onClick={onCancel}>
                取消
              </Button>
              <Button
                type="primary"
                icon={<Upload className="w-4 h-4" />}
                loading={uploading}
                disabled={items.length === 0}
                onClick={() => void handleSubmit()}
              >
                开始上传{items.length > 0 ? ` (${items.length})` : ''}
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {/* 上传参数栏：存储位置平铺展示，分类支持搜索/新建标签 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600">存储位置</span>
              <Segmented<GalleryStorageType>
                value={storageType}
                onChange={setStorageType}
                options={[
                  {
                    value: 'server',
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <HardDrive className="w-3.5 h-3.5" />
                        服务器（默认）
                      </span>
                    ),
                  },
                  {
                    value: 'qiniu',
                    disabled: config !== null && !config.qiniuEnabled,
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <CloudUpload className="w-3.5 h-3.5" />
                        七牛云{config && !config.qiniuEnabled ? '（未配置）' : ''}
                      </span>
                    ),
                  },
                ]}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600">默认分类</span>
              <Select
                mode="tags"
                maxCount={1}
                showSearch
                optionFilterProp="label"
                placeholder="输入或选择分类，默认「图片」"
                value={defaultCategory ? [defaultCategory] : []}
                options={categoryOptions}
                onChange={(vals) => {
                  const next = (vals[vals.length - 1] ?? '图片').trim() || '图片';
                  setDefaultCategory(next);
                }}
              />
            </div>
          </div>

          {/* 拖拽/选择文件区域 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (e.dataTransfer.files?.length) {
                addFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-sky-300/80 hover:border-sky-500 bg-sky-50/40 hover:bg-sky-50/80 py-6 px-4 transition-all cursor-pointer"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  addFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <ImagePlus className="w-7 h-7 text-sky-500" />
            <div className="text-sm font-medium text-slate-700">
              点击选择或拖拽图片到此处（支持多选批量上传）
            </div>
            <div className="text-xs text-slate-400">
              支持 JPG / PNG / WebP / GIF / BMP / AVIF，单张最大{' '}
              {config?.maxFileSizeMb ?? 20} MB
            </div>
          </div>

          {/* 待上传图片列表（每张图支持独立编辑裁切/旋转/镜像与填写备注） */}
          {items.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
                <span>
                  已选 <b className="text-slate-700">{items.length}</b> 张图片，点击缩略图或右侧「编辑」按钮可裁切、旋转、镜像
                </span>
              </div>
              <div className="max-h-[340px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {items.map((item) => (
                  <div
                    key={item.localId}
                    className="flex gap-3 p-2.5 rounded-xl border border-slate-200 bg-white shadow-xs"
                  >
                    <div
                      onClick={() => setEditingId(item.localId)}
                      title="点击编辑（裁切 / 旋转 / 镜像）"
                      className="group relative w-20 h-20 shrink-0 rounded-lg overflow-hidden bg-slate-100 border border-slate-200/60 cursor-pointer"
                    >
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-slate-900/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[11px] font-medium text-white">
                        点击编辑
                      </div>
                      {item.edited && (
                        <Tag
                          color="cyan"
                          className="absolute bottom-1 left-1 !m-0 !px-1 !text-[10px] leading-4"
                        >
                          已编辑
                        </Tag>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-800 truncate">
                            {item.file.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatBytes(item.file.size)}
                            {item.width && item.height
                              ? ` · ${item.width}×${item.height}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="small"
                            type="primary"
                            ghost
                            icon={<Crop className="w-3.5 h-3.5" />}
                            title="裁切 / 旋转 / 镜像"
                            onClick={() => setEditingId(item.localId)}
                          >
                            编辑
                          </Button>
                          <Button
                            size="small"
                            type="text"
                            danger
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            title="移除"
                            onClick={() => handleRemove(item.localId)}
                          />
                        </div>
                      </div>

                      <Input
                        size="small"
                        placeholder="备注（可选）"
                        value={item.remark}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((p) =>
                              p.localId === item.localId ? { ...p, remark: val } : p,
                            ),
                          );
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ImageEditorModal
        open={editingItem !== null}
        file={editingItem?.file ?? null}
        onCancel={() => setEditingId(null)}
        onConfirm={handleApplyEdit}
      />
    </>
  );
};
