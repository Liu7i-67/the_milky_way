#!/usr/bin/env python3
"""
菜单图标后处理脚本（menu-icon）。

功能：
1. 从图像四边出发执行连通域 Flood-Fill 识别纯白/近白背景（避免误删主体内部的白色高光、书页、云朵等）。
2. 对背景与主体的交界像素进行羽化与去白边（RGB 反混色），确保在昼/夜双主题磨砂卡片上都无明显白边。
3. 自动裁去四周透明空白，按目标尺寸缩放并略偏上居中排布，输出 256×256 RGBA PNG。
4. 支持同步复制到 App 端目录，并可生成浅底/深底/小尺寸（36×36）验收预览图。
"""

from __future__ import annotations

import argparse
import shutil
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


def remove_white_background(
    image: Image.Image,
    threshold: int = 238,
    feather: int = 24,
    sat_threshold: int = 24,
) -> Image.Image:
    """使用边缘连通 Flood-Fill 移除纯白/近白背景，并对边缘做抗锯齿去白边处理。"""
    rgba = np.array(image.convert("RGBA"), dtype=np.float32)
    rgb = rgba[:, :, :3]
    alpha_in = rgba[:, :, 3]
    h, w = rgb.shape[:2]

    # 计算每个像素距离纯白的程度以及饱和度（最大/最小通道差）
    min_c = rgb.min(axis=2)
    max_c = rgb.max(axis=2)
    sat = max_c - min_c
    # 近白像素：三通道都足够亮，且饱和度足够低（避免把亮青/亮粉发光当背景）
    is_bg_candidate = (min_c >= threshold) & (sat <= sat_threshold)

    # 若原图已经自带透明像素，也视为背景种子
    is_already_transparent = alpha_in <= 10
    is_seed_ok = is_bg_candidate | is_already_transparent

    # 从四条边框做 Flood-Fill，找出所有与外部相连的背景像素
    bg_mask = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    def push_if_bg(y: int, x: int) -> None:
        if not bg_mask[y, x] and is_seed_ok[y, x]:
            bg_mask[y, x] = True
            queue.append((y, x))

    for x in range(w):
        push_if_bg(0, x)
        push_if_bg(h - 1, x)
    for y in range(h):
        push_if_bg(y, 0)
        push_if_bg(y, w - 1)

    while queue:
        cy, cx = queue.popleft()
        if cy > 0:
            push_if_bg(cy - 1, cx)
        if cy + 1 < h:
            push_if_bg(cy + 1, cx)
        if cx > 0:
            push_if_bg(cy, cx - 1)
        if cx + 1 < w:
            push_if_bg(cy, cx + 1)

    # 处理被主体包裹但几乎纯白、面积较大的孤立缝隙（例如画架脚之间的小白洞）
    # 仅处理面积 >= 总像素 0.15% 且亮度极高（min_c >= max(threshold, 244)）的封闭白块
    very_white = (min_c >= max(threshold, 244)) & (sat <= 12) & (~bg_mask)
    if np.any(very_white):
        labeled, num = ndimage.label(very_white)
        if num > 0:
            sizes = ndimage.sum(very_white, labeled, index=np.arange(1, num + 1))
            min_hole_area = int(h * w * 0.0015)
            for idx, sz in enumerate(sizes, start=1):
                if sz >= min_hole_area:
                    bg_mask[labeled == idx] = True

    # 生成基础 alpha：背景为 0，主体为 1
    out_alpha = np.where(bg_mask, 0.0, 1.0)

    # 边缘羽化与白边反混色：仅针对紧邻背景的 2 像素过渡带
    if feather > 0:
        near_bg = ndimage.binary_dilation(bg_mask, iterations=2) & (~bg_mask)
        # 在过渡带内，如果像素偏白且低饱和，按亮度线性淡出 alpha
        low_limit = float(max(0, threshold - feather))
        span = float(max(1, threshold - low_limit))
        soft_val = np.clip((float(threshold) - min_c) / span, 0.0, 1.0)
        # 高饱和像素（彩色描边/发光）保持较高不透明度，减少误伤
        sat_keep = np.clip((sat - sat_threshold) / 28.0, 0.0, 1.0)
        edge_alpha = np.maximum(soft_val, sat_keep)
        out_alpha = np.where(near_bg, np.minimum(out_alpha, edge_alpha), out_alpha)

        # 对半透明边缘像素做纯白反混色：rgb = (rgb - (1 - a) * 255) / a
        semi = (out_alpha > 0.02) & (out_alpha < 0.98) & near_bg
        if np.any(semi):
            a_safe = np.maximum(out_alpha[semi], 0.12)[:, None]
            unmixed = (rgb[semi] - (1.0 - out_alpha[semi])[:, None] * 255.0) / a_safe
            rgb[semi] = np.clip(unmixed, 0.0, 255.0)

    # 结合原图 alpha（如有）
    final_alpha = np.clip(out_alpha * (alpha_in / 255.0) * 255.0, 0.0, 255.0)
    # 清除完全透明像素的 RGB，减小 PNG 体积并防止采样渗色
    rgb[final_alpha < 2.0] = 0.0

    result = np.dstack([np.clip(rgb, 0.0, 255.0), final_alpha]).astype(np.uint8)
    return Image.fromarray(result, mode="RGBA")


def crop_and_fit(
    image: Image.Image,
    size: int = 256,
    padding: float = 0.06,
    y_offset: float = -0.03,
) -> Image.Image:
    """裁去多余透明边，等比缩放并放入正方形画布（支持垂直微调留出底部胶囊空间）。"""
    arr = np.array(image)
    alpha = arr[:, :, 3]
    # 忽略极微弱噪点像素，得到主体真实包围盒
    ys, xs = np.where(alpha > 12)
    if len(xs) == 0 or len(ys) == 0:
        raise ValueError("处理后未检测到有效主体像素，请检查原图或调高 --threshold。")

    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = image.crop((x0, y0, x1, y1))

    cw, ch = cropped.size
    inner_max = int(round(size * (1.0 - 2.0 * padding)))
    inner_max = max(16, min(size, inner_max))
    scale = inner_max / max(cw, ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = (size - nw) // 2
    py = (size - nh) // 2 + int(round(size * y_offset))
    # 防止偏移后主体被裁切出画布
    py = max(0, min(size - nh, py))
    canvas.paste(resized, (px, py), resized)
    return canvas


def build_preview(icon: Image.Image, preview_path: Path) -> None:
    """生成浅底 / 深底 / 36px 小尺寸验收预览图。"""
    w, h = 920, 340
    sheet = Image.new("RGBA", (w, h), (241, 245, 249, 255))
    draw = ImageDraw.Draw(sheet)

    # 左侧：浅色卡片背景（模拟昼间磨砂卡片）
    draw.rounded_rectangle([20, 20, 300, 300], radius=24, fill=(255, 255, 255, 255), outline=(203, 213, 225, 255), width=2)
    sheet.alpha_composite(icon, (32, 32))
    # 模拟 Web 端底部胶囊遮挡范围
    draw.rounded_rectangle([118, 266, 202, 290], radius=12, fill=(255, 255, 255, 220), outline=(226, 232, 240, 255), width=1)

    # 中间：深色卡片背景（模拟夜间磨砂卡片，便于查白边）
    draw.rounded_rectangle([320, 20, 600, 300], radius=24, fill=(30, 41, 59, 255), outline=(71, 85, 105, 255), width=2)
    sheet.alpha_composite(icon, (332, 32))
    draw.rounded_rectangle([418, 266, 502, 290], radius=12, fill=(15, 23, 42, 190), outline=(148, 163, 184, 80), width=1)

    # 右侧：棋盘格 + 64px / 36px 小尺寸模拟
    tile_box = (620, 20, 900, 300)
    draw.rounded_rectangle(tile_box, radius=24, fill=(226, 232, 240, 255), outline=(203, 213, 225, 255), width=2)
    # 简单棋盘格背景检查 128px 区域
    for gy in range(8):
        for gx in range(8):
            if (gx + gy) % 2 == 0:
                draw.rectangle([696 + gx * 16, 48 + gy * 16, 712 + gx * 16, 64 + gy * 16], fill=(203, 213, 225, 255))
            else:
                draw.rectangle([696 + gx * 16, 48 + gy * 16, 712 + gx * 16, 64 + gy * 16], fill=(248, 250, 252, 255))
    icon_128 = icon.resize((128, 128), Image.Resampling.LANCZOS)
    sheet.alpha_composite(icon_128, (696, 48))

    # 64px（浅）与 36px（深，模拟 App Dock）
    draw.rounded_rectangle([656, 202, 740, 286], radius=16, fill=(255, 255, 255, 255), outline=(203, 213, 225, 255), width=1)
    icon_64 = icon.resize((64, 64), Image.Resampling.LANCZOS)
    sheet.alpha_composite(icon_64, (666, 212))

    draw.rounded_rectangle([776, 216, 832, 272], radius=14, fill=(30, 41, 59, 255), outline=(100, 116, 139, 255), width=1)
    icon_36 = icon.resize((36, 36), Image.Resampling.LANCZOS)
    sheet.alpha_composite(icon_36, (786, 226))

    preview_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(preview_path, format="PNG")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="将纯白背景菜单图标原图处理为 256×256 RGBA 透明底 PNG。")
    parser.add_argument("--input", required=True, help="原始生图文件路径")
    parser.add_argument("--output", required=True, help="输出透明底 PNG 路径")
    parser.add_argument("--sync", action="append", default=[], help="可选：同步复制的目标路径，可重复指定")
    parser.add_argument("--preview", help="可选：输出浅底/深底/小尺寸验收预览图路径")
    parser.add_argument("--size", type=int, default=256, help="输出正方形边长（默认 256）")
    parser.add_argument("--padding", type=float, default=0.06, help="主体四周留白比例（默认 0.06）")
    parser.add_argument("--y-offset", type=float, default=-0.03, help="垂直偏移比例，负数略偏上（默认 -0.03）")
    parser.add_argument("--threshold", type=int, default=238, help="近白背景判定亮度阈值（默认 238）")
    parser.add_argument("--feather", type=int, default=24, help="边缘羽化与去白边过渡带宽（默认 24）")
    parser.add_argument("--sat-threshold", type=int, default=24, help="近白背景最大允许饱和度差（默认 24）")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    in_path = Path(args.input)
    out_path = Path(args.output)

    if not in_path.is_file():
        raise FileNotFoundError(f"找不到输入图片：{in_path}")

    with Image.open(in_path) as raw:
        transparent = remove_white_background(
            raw,
            threshold=args.threshold,
            feather=args.feather,
            sat_threshold=args.sat_threshold,
        )
        final_icon = crop_and_fit(
            transparent,
            size=args.size,
            padding=args.padding,
            y_offset=args.y_offset,
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    final_icon.save(out_path, format="PNG", optimize=True)
    print(f"已输出：{out_path} ({final_icon.size[0]}x{final_icon.size[1]}, mode={final_icon.mode}, {out_path.stat().st_size // 1024}KB)")

    for sync_target in args.sync:
        dst = Path(sync_target)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(out_path, dst)
        print(f"已同步：{dst}")

    if args.preview:
        preview_path = Path(args.preview)
        build_preview(final_icon, preview_path)
        print(f"已生成预览：{preview_path}")


if __name__ == "__main__":
    main()
