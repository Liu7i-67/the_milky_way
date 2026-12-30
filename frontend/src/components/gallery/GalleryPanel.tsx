import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Checkbox,
  Drawer,
  Empty,
  Image,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Spin,
  Tag,
} from 'antd';
import {
  CheckSquare,
  Cloud,
  Copy,
  Download,
  HardDrive,
  RefreshCw,
  ScanText,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  batchDeleteGalleryImages,
  deleteGalleryImage,
  downloadGalleryImage,
  formatBytes,
  getGalleryConfig,
  listGalleryCategories,
  listGalleryImages,
  resolveGalleryAssetUrl,
  retryGalleryOcr,
  updateGalleryImage,
  type GalleryCategoryDTO,
  type GalleryConfigStatusDTO,
  type GalleryImageDTO,
  type GalleryOcrStatus,
  type GalleryStorageType,
} from '@/api/gallery';
import { formatApiErrorMessage } from '@/api/client';
import type { TimeMode } from '@/types';
import { GalleryUploadModal } from './GalleryUploadModal';

export interface GalleryPanelProps {
  timeMode: TimeMode;
}

const OCR_STATUS_META: Record<
  GalleryOcrStatus,
  { label: string; color: string }
> = {
  pending: { label: '待识别', color: 'default' },
  processing: { label: '识别中', color: 'processing' },
  completed: { label: '已识别', color: 'success' },
  failed: { label: '识别失败', color: 'error' },
  skipped: { label: '已跳过', color: 'default' },
};

/** 点击图片卡片时的默认行为：打开详情抽屉 | 相册式预览缩略图 */
type GalleryClickMode = 'detail' | 'preview';

/** 本地存储点击行为配置的键名 */
const CLICK_MODE_STORAGE_KEY = 'milky_way_gallery_click_mode';

/** 从 localStorage 读取图库点击行为配置，默认返回 detail */
function readStoredClickMode(): GalleryClickMode {
  if (typeof window === 'undefined') return 'detail';
  try {
    return window.localStorage.getItem(CLICK_MODE_STORAGE_KEY) === 'preview'
      ? 'preview'
      : 'detail';
  } catch {
    return 'detail';
  }
}

/** 响应式瀑布流列数 Hook */
function useWaterfallColumns(): number {
  const getCols = () => {
    if (typeof window === 'undefined') return 4;
    const w = window.innerWidth;
    if (w >= 1400) return 5;
    if (w >= 1100) return 4;
    if (w >= 768) return 3;
    return 2;
  };
  const [cols, setCols] = useState(getCols);
  useEffect(() => {
    const onResize = () => setCols(getCols());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return cols;
}

/**
 * 图库管理主工作区
 * - 按缩略图真实宽高比（thumbWidth / thumbHeight）进行最短列瀑布流渲染，避免布局抖动
 * - 支持按分类、存储位置（服务器/七牛云）、OCR 状态与关键字（文件名/备注/OCR文本）筛选
 * - 支持单图/批量上传（上传前可编辑裁切/旋转/镜像）、下载、备注编辑、删除与 OCR 重试
 */
export const GalleryPanel = ({ timeMode }: GalleryPanelProps) => {
  const { message } = AntdApp.useApp();
  const isDay = timeMode === 'day';
  const columnCount = useWaterfallColumns();

  const [config, setConfig] = useState<GalleryConfigStatusDTO | null>(null);
  const [categories, setCategories] = useState<GalleryCategoryDTO[]>([]);
  const [items, setItems] = useState<GalleryImageDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // 筛选条件
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [storageFilter, setStorageFilter] = useState<'all' | GalleryStorageType>('all');
  const [ocrFilter, setOcrFilter] = useState<'all' | GalleryOcrStatus>('all');
  // 点击图片行为配置（持久化到本地 localStorage，默认为详情）
  const [clickMode, setClickMode] = useState<GalleryClickMode>(readStoredClickMode);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewCurrent, setPreviewCurrent] = useState(0);

  const handleClickModeChange = (mode: GalleryClickMode) => {
    setClickMode(mode);
    try {
      window.localStorage.setItem(CLICK_MODE_STORAGE_KEY, mode);
    } catch {
      // 忽略隐私模式等场景下的存储异常
    }
  };

  // 批量选择模式
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 上传与详情抽屉
  const [uploadOpen, setUploadOpen] = useState(false);
  const [activeItem, setActiveItem] = useState<GalleryImageDTO | null>(null);
  const [editCategory, setEditCategory] = useState('图片');
  const [editRemark, setEditRemark] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);
  const [retryingOcr, setRetryingOcr] = useState(false);

  const refreshMeta = useCallback(async () => {
    try {
      const [cfg, cats] = await Promise.all([
        getGalleryConfig(),
        listGalleryCategories(),
      ]);
      setConfig(cfg);
      setCategories(cats);
    } catch {
      // 忽略次要元信息加载错误，主列表会提示
    }
  }, []);

  const fetchList = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await listGalleryImages({
          category: selectedCategory || undefined,
          storageType: storageFilter === 'all' ? undefined : storageFilter,
          ocrStatus: ocrFilter === 'all' ? undefined : ocrFilter,
          keyword: appliedKeyword || undefined,
          page: targetPage,
          pageSize: 24,
        });
        setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotal(res.total);
        setPage(res.page);
        setHasMore(res.hasMore);
      } catch (err) {
        message.error(formatApiErrorMessage(err));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedCategory, storageFilter, ocrFilter, appliedKeyword, message],
  );

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    void fetchList(1, false);
  }, [fetchList]);

  useEffect(() => {
    if (activeItem) {
      setEditCategory(activeItem.category || '图片');
      setEditRemark(activeItem.remark || '');
    }
  }, [activeItem]);

  // 最短列瀑布流分桶计算（利用后端持久化的 thumbWidth/thumbHeight）
  const columns = useMemo(() => {
    const buckets: GalleryImageDTO[][] = Array.from(
      { length: columnCount },
      () => [],
    );
    const heights = new Array<number>(columnCount).fill(0);

    for (const item of items) {
      let minIdx = 0;
      for (let i = 1; i < columnCount; i++) {
        if (heights[i] < heights[minIdx]) {
          minIdx = i;
        }
      }
      buckets[minIdx].push(item);
      const ratio =
        item.thumbWidth > 0 && item.thumbHeight > 0
          ? item.thumbHeight / item.thumbWidth
          : 1;
      heights[minIdx] += ratio + 0.22; // 0.22 估算卡片底部文字区相对高度
    }
    return buckets;
  }, [items, columnCount]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteGalleryImage(id);
      message.success('图片已删除');
      if (activeItem?.id === id) setActiveItem(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      await Promise.all([fetchList(1, false), refreshMeta()]);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const handleBatchDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await batchDeleteGalleryImages(ids);
      message.success(`已删除 ${res.deletedCount} 张图片`);
      setSelectedIds(new Set());
      setSelectMode(false);
      await Promise.all([fetchList(1, false), refreshMeta()]);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const handleDownload = async (item: GalleryImageDTO) => {
    try {
      await downloadGalleryImage(item);
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    }
  };

  const handleSaveDetail = async () => {
    if (!activeItem) return;
    setSavingDetail(true);
    try {
      const updated = await updateGalleryImage(activeItem.id, {
        category: editCategory.trim() || '图片',
        remark: editRemark,
      });
      setActiveItem(updated);
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      await refreshMeta();
      message.success('已保存修改');
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setSavingDetail(false);
    }
  };

  const handleRetryOcr = async () => {
    if (!activeItem) return;
    setRetryingOcr(true);
    try {
      const updated = await retryGalleryOcr(activeItem.id);
      setActiveItem(updated);
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      message.success('已重新加入后台 OCR 队列');
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setRetryingOcr(false);
    }
  };

  const categoryOptions = Array.from(
    new Set(['图片', ...categories.map((c) => c.name), editCategory]),
  )
    .filter(Boolean)
    .map((name) => ({ label: name, value: name }));

  const surfaceCls = isDay
    ? 'bg-white/75 border-white/80 text-slate-800'
    : 'bg-slate-900/55 border-white/15 text-white';

  return (
    <div className="flex flex-col gap-4 w-full max-w-[1600px] mx-auto pb-6">
      {/* 顶部工具与筛选栏 */}
      <div className={`rounded-2xl border backdrop-blur-md p-3.5 sm:p-4 flex flex-col gap-3 shadow-sm ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="primary"
              icon={<Upload className="w-4 h-4" />}
              onClick={() => setUploadOpen(true)}
            >
              上传图片
            </Button>
            <Button
              icon={<CheckSquare className="w-4 h-4" />}
              type={selectMode ? 'primary' : 'default'}
              ghost={selectMode}
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedIds(new Set());
              }}
            >
              {selectMode ? '退出批量' : '批量管理'}
            </Button>
            {selectMode && selectedIds.size > 0 && (
              <Popconfirm
                title={`确认删除选中的 ${selectedIds.size} 张图片？`}
                description="将同时删除数据库记录与对应的本地/七牛云文件"
                okText="删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() => void handleBatchDelete()}
              >
                <Button danger icon={<Trash2 className="w-4 h-4" />}>
                  删除所选 ({selectedIds.size})
                </Button>
              </Popconfirm>
            )}
            <Button
              icon={<RefreshCw className="w-4 h-4" />}
              onClick={() => {
                void refreshMeta();
                void fetchList(1, false);
              }}
            >
              刷新
            </Button>
            <span className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/65'}`}>
              共 {total} 张图片
            </span>
          </div>

          <Input
            allowClear
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onPressEnter={() => setAppliedKeyword(keyword.trim())}
            onClear={() => setAppliedKeyword('')}
            placeholder="搜索文件名、备注或 OCR 识别内容"
            prefix={<Search className="w-4 h-4 text-slate-400" />}
            className="w-full sm:w-72"
            suffix={
              <Button
                type="link"
                size="small"
                className="!px-1"
                onClick={() => setAppliedKeyword(keyword.trim())}
              >
                搜索
              </Button>
            }
          />
        </div>

        {/* 存储位置与 OCR 状态筛选（固定少选项平铺展示） */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/65'}`}>
              存储：
            </span>
            <Segmented<'all' | GalleryStorageType>
              size="small"
              value={storageFilter}
              onChange={setStorageFilter}
              options={[
                { label: '全部', value: 'all' },
                { label: '服务器', value: 'server' },
                { label: '七牛云', value: 'qiniu' },
              ]}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/65'}`}>
              OCR：
            </span>
            <Segmented<'all' | GalleryOcrStatus>
              size="small"
              value={ocrFilter}
              onChange={setOcrFilter}
              options={[
                { label: '全部', value: 'all' },
                { label: '待识别', value: 'pending' },
                { label: '已识别', value: 'completed' },
                { label: '失败', value: 'failed' },
              ]}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className={`text-xs ${isDay ? 'text-slate-500' : 'text-white/65'}`}>
              点击：
            </span>
            <Segmented<GalleryClickMode>
              size="small"
              value={clickMode}
              onChange={handleClickModeChange}
              options={[
                { label: '详情', value: 'detail' },
                { label: '预览', value: 'preview' },
              ]}
            />
          </div>
        </div>

        {/* 分类筛选标签 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('')}
            className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all cursor-pointer border ${
              selectedCategory === ''
                ? 'bg-sky-500 text-white border-sky-500 shadow-xs'
                : isDay
                ? 'bg-white/70 text-slate-600 border-slate-200 hover:bg-white'
                : 'bg-white/10 text-white/80 border-white/15 hover:bg-white/20'
            }`}
          >
            全部分类
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all cursor-pointer border ${
                selectedCategory === cat.name
                  ? 'bg-sky-500 text-white border-sky-500 shadow-xs'
                  : isDay
                  ? 'bg-white/70 text-slate-600 border-slate-200 hover:bg-white'
                  : 'bg-white/10 text-white/80 border-white/15 hover:bg-white/20'
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>
      </div>

      {/* 瀑布流主体 */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Spin size="large" tip="正在加载图库..." />
        </div>
      ) : items.length === 0 ? (
        <div className={`rounded-2xl border backdrop-blur-md py-16 ${surfaceCls}`}>
          <Empty description="暂无图片，点击「上传图片」开始管理吧">
            <Button
              type="primary"
              icon={<Upload className="w-4 h-4" />}
              onClick={() => setUploadOpen(true)}
            >
              立即上传
            </Button>
          </Empty>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 sm:gap-4 w-full">
            {columns.map((col, colIdx) => (
              <div key={colIdx} className="flex-1 min-w-0 flex flex-col gap-3 sm:gap-4">
                {col.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  const ocrMeta = OCR_STATUS_META[item.ocrStatus];
                  const thumbSrc = resolveGalleryAssetUrl(item.thumbUrl);
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (selectMode) {
                          toggleSelect(item.id);
                        } else if (clickMode === 'preview') {
                          const idx = items.findIndex((it) => it.id === item.id);
                          setPreviewCurrent(idx >= 0 ? idx : 0);
                          setPreviewOpen(true);
                        } else {
                          setActiveItem(item);
                        }
                      }}
                      className={`group relative rounded-2xl overflow-hidden border backdrop-blur-md transition-all duration-200 cursor-pointer hover:shadow-xl ${
                        isSelected
                          ? 'ring-2 ring-sky-500 border-sky-500'
                          : isDay
                          ? 'bg-white/82 border-white/90 shadow-sm'
                          : 'bg-slate-900/65 border-white/15 shadow-md'
                      }`}
                    >
                      {/* 依据后端记录的 thumbWidth / thumbHeight 预留比例高度，杜绝瀑布流闪烁 */}
                      <div
                        className="relative w-full overflow-hidden bg-slate-200/50"
                        style={{
                          aspectRatio: `${Math.max(1, item.thumbWidth)} / ${Math.max(1, item.thumbHeight)}`,
                        }}
                      >
                        <img
                          src={thumbSrc}
                          alt={item.originalName}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />

                        {/* 左上角选择框或存储标识 */}
                        <div className="absolute top-2 left-2 flex items-center gap-1.5">
                          {selectMode && (
                            <Checkbox
                              checked={isSelected}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSelect(item.id);
                              }}
                            />
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium backdrop-blur-md ${
                              item.storageType === 'qiniu'
                                ? 'bg-sky-600/80 text-white'
                                : 'bg-slate-900/60 text-white'
                            }`}
                          >
                            {item.storageType === 'qiniu' ? (
                              <Cloud className="w-3 h-3" />
                            ) : (
                              <HardDrive className="w-3 h-3" />
                            )}
                            {item.storageType === 'qiniu' ? '七牛' : '服务器'}
                          </span>
                        </div>

                        {/* 悬浮快捷操作 */}
                        {!selectMode && (
                          <div
                            className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              title="下载原图"
                              onClick={() => void handleDownload(item)}
                              className="p-1.5 rounded-full bg-slate-900/65 hover:bg-slate-900/85 text-white backdrop-blur-md cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <Popconfirm
                              title="确认删除这张图片？"
                              okText="删除"
                              cancelText="取消"
                              okButtonProps={{ danger: true }}
                              onConfirm={() => void handleDelete(item.id)}
                            >
                              <button
                                type="button"
                                title="删除"
                                className="p-1.5 rounded-full bg-rose-600/80 hover:bg-rose-600 text-white backdrop-blur-md cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </Popconfirm>
                          </div>
                        )}
                      </div>

                      {/* 底部元信息 */}
                      <div className="p-2.5 flex flex-col gap-1">
                        <div
                          className={`text-xs font-medium truncate ${
                            isDay ? 'text-slate-800' : 'text-white/95'
                          }`}
                          title={item.originalName}
                        >
                          {item.remark || item.originalName}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] opacity-70">
                          <span className="truncate">
                            {item.category} · {item.width}×{item.height}
                          </span>
                          <Tag
                            color={ocrMeta.color}
                            className="!m-0 !px-1.5 !text-[10px] leading-4 shrink-0"
                          >
                            {ocrMeta.label}
                          </Tag>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                loading={loadingMore}
                onClick={() => void fetchList(page + 1, true)}
              >
                加载更多（{items.length} / {total}）
              </Button>
            </div>
          )}
        </>
      )}

      {/* 预览模式下使用 Ant Design Image.PreviewGroup 以相册形式浏览所有已加载缩略图 */}
      <Image.PreviewGroup
        items={items.map((it) => ({
          src: resolveGalleryAssetUrl(it.thumbUrl),
          alt: it.remark || it.originalName,
        }))}
        preview={{
          open: previewOpen,
          current: previewCurrent,
          onOpenChange: (visible) => setPreviewOpen(visible),
          onChange: (idx) => setPreviewCurrent(idx),
        }}
      />

      {/* 上传弹窗 */}
      <GalleryUploadModal
        open={uploadOpen}
        config={config}
        categories={categories}
        onCancel={() => setUploadOpen(false)}
        onSuccess={() => {
          setUploadOpen(false);
          void Promise.all([fetchList(1, false), refreshMeta()]);
        }}
      />

      {/* 图片详情与编辑抽屉 */}
      <Drawer
        open={activeItem !== null}
        onClose={() => setActiveItem(null)}
        title={activeItem?.originalName ?? '图片详情'}
        width={480}
        extra={
          activeItem && (
            <div className="flex items-center gap-2">
              <Button
                size="small"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={() => void handleDownload(activeItem)}
              >
                下载
              </Button>
              <Popconfirm
                title="确认删除这张图片？"
                okText="删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() => void handleDelete(activeItem.id)}
              >
                <Button size="small" danger icon={<Trash2 className="w-3.5 h-3.5" />}>
                  删除
                </Button>
              </Popconfirm>
            </div>
          )
        }
      >
        {activeItem && (
          <div className="flex flex-col gap-4">
            {/* 抽屉内默认仅加载缩略图以节省流量，点击后使用 Ant Design Image 大图预览原图 */}
            <div className="rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex flex-col items-center justify-center p-2 gap-1.5">
              <Image
                src={resolveGalleryAssetUrl(activeItem.thumbUrl)}
                alt={activeItem.originalName}
                className="max-w-full max-h-[340px] object-contain rounded-lg"
                style={{ maxHeight: 340, objectFit: 'contain' }}
                preview={{
                  src: resolveGalleryAssetUrl(activeItem.originalUrl),
                }}
              />
              <span className="text-[11px] text-slate-400">
                当前为缩略图预览，点击图片查看大图原图（{activeItem.width} × {activeItem.height}）
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-200/80">
              <div>
                <span className="text-slate-400">原图尺寸：</span>
                <span className="font-medium text-slate-700">
                  {activeItem.width} × {activeItem.height}
                </span>
              </div>
              <div>
                <span className="text-slate-400">原图大小：</span>
                <span className="font-medium text-slate-700">
                  {formatBytes(activeItem.originalSize)}
                </span>
              </div>
              <div>
                <span className="text-slate-400">缩略图尺寸：</span>
                <span className="font-medium text-slate-700">
                  {activeItem.thumbWidth} × {activeItem.thumbHeight}
                </span>
              </div>
              <div>
                <span className="text-slate-400">缩略图大小：</span>
                <span className="font-medium text-slate-700">
                  {formatBytes(activeItem.thumbSize)}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400">存储位置：</span>
                <Tag color={activeItem.storageType === 'qiniu' ? 'blue' : 'default'}>
                  {activeItem.storageType === 'qiniu' ? '七牛云' : '本地服务器'}
                </Tag>
              </div>
            </div>

            {/* 分类与备注编辑 */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-slate-600">分类</label>
                <Select
                  mode="tags"
                  maxCount={1}
                  showSearch
                  optionFilterProp="label"
                  value={editCategory ? [editCategory] : []}
                  options={categoryOptions}
                  onChange={(vals) => {
                    const next = (vals[vals.length - 1] ?? '图片').trim() || '图片';
                    setEditCategory(next);
                  }}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-slate-600">备注</label>
                <Input.TextArea
                  rows={3}
                  value={editRemark}
                  onChange={(e) => setEditRemark(e.target.value)}
                  placeholder="添加图片备注，支持关键字检索"
                />
              </div>

              <Button
                type="primary"
                loading={savingDetail}
                onClick={() => void handleSaveDetail()}
              >
                保存分类与备注
              </Button>
            </div>

            {/* OCR 识别结果 */}
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 p-3 bg-slate-50/70">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <ScanText className="w-4 h-4 text-sky-600" />
                  OCR 识别结果
                  <Tag color={OCR_STATUS_META[activeItem.ocrStatus].color} className="!m-0">
                    {OCR_STATUS_META[activeItem.ocrStatus].label}
                  </Tag>
                </span>
                <div className="flex items-center gap-1">
                  {activeItem.ocrText && (
                    <Button
                      size="small"
                      type="text"
                      icon={<Copy className="w-3.5 h-3.5" />}
                      onClick={() => {
                        void navigator.clipboard.writeText(activeItem.ocrText);
                        message.success('已复制识别文本');
                      }}
                    >
                      复制
                    </Button>
                  )}
                  <Button
                    size="small"
                    type="link"
                    loading={retryingOcr}
                    onClick={() => void handleRetryOcr()}
                  >
                    重新识别
                  </Button>
                </div>
              </div>

              {activeItem.ocrText ? (
                <pre className="whitespace-pre-wrap break-words text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5 max-h-48 overflow-y-auto m-0 font-sans">
                  {activeItem.ocrText}
                </pre>
              ) : activeItem.ocrError ? (
                <div className="text-xs text-rose-500">{activeItem.ocrError}</div>
              ) : (
                <div className="text-xs text-slate-400">
                  {activeItem.ocrStatus === 'completed'
                    ? '未检测到文字内容'
                    : '将在服务端闲时自动执行 OCR 识别'}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
