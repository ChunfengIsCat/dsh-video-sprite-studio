#!/usr/bin/env python3
"""Local character matting and per-frame motion signatures.

Uses numpy + Pillow for the baseline pipeline, with optional OpenCV for
higher-quality morphology and GrabCut subject extraction. All pixels stay local.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

try:
    import cv2  # type: ignore

    HAS_CV2 = True
except Exception:  # pragma: no cover - optional dependency
    cv2 = None
    HAS_CV2 = False


def emit(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def load_frame(path: Path) -> tuple[np.ndarray, np.ndarray | None]:
    with Image.open(path) as image:
        if image.mode in ("RGBA", "LA"):
            rgba = np.asarray(image.convert("RGBA"), dtype=np.uint8)
            return rgba[..., :3].copy(), (rgba[..., 3].astype(np.float32) / 255.0)
        return np.asarray(image.convert("RGB"), dtype=np.uint8), None


def smoothstep(low: float, high: float, values: np.ndarray) -> np.ndarray:
    span = max(1e-6, high - low)
    t = np.clip((values - low) / span, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def border_mask(height: int, width: int) -> np.ndarray:
    band = max(2, min(height, width) // 64)
    mask = np.zeros((height, width), dtype=bool)
    mask[:band, :] = True
    mask[-band:, :] = True
    mask[:, :band] = True
    mask[:, -band:] = True
    return mask


def chroma_kind(rgb: np.ndarray | tuple[float, float, float]) -> str | None:
    r, g, b = (float(v) for v in rgb)
    mx, mn = max(r, g, b), min(r, g, b)
    saturation = (mx - mn) / max(1.0, mx)
    if g >= 70 and g > r * 1.25 + 8 and g > b * 1.12 + 8 and saturation > 0.25:
        return "green"
    if b >= 70 and b > r * 1.25 + 8 and b > g * 1.2 + 8 and saturation > 0.25:
        return "blue"
    return None


def clean_alpha(alpha: np.ndarray, cleanup: bool) -> np.ndarray:
    """Removes tiny disconnected specks while keeping soft edges intact."""
    if not cleanup or not HAS_CV2:
        return alpha
    hard = (alpha > 0.35).astype(np.uint8)
    if hard.sum() == 0:
        return alpha
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    opened = cv2.morphologyEx(hard, cv2.MORPH_OPEN, kernel)
    if opened.sum() > 0:
        hard = opened
    closed = cv2.morphologyEx(hard, cv2.MORPH_CLOSE, kernel)
    if closed.sum() > 0:
        hard = closed
    count, labels, stats, _ = cv2.connectedComponentsWithStats(hard, 8)
    if count > 1:
        areas = stats[1:, cv2.CC_STAT_AREA]
        largest = int(areas.max())
        min_area = max(6, int(largest * 0.004), int(hard.size * 0.00015))
        keep = np.zeros(count, dtype=bool)
        for label, area in enumerate(areas, start=1):
            if int(area) >= min_area:
                keep[label] = True
        if keep.any():
            hard = keep[labels].astype(np.uint8)
    dilated = cv2.dilate(hard, kernel, iterations=1)
    return alpha * dilated.astype(np.float32)


def restore_enclosed_foreground(
    foreground: np.ndarray,
    rgb: np.ndarray,
    background: np.ndarray | tuple[float, float, float],
) -> np.ndarray:
    """Restore enclosed cutouts that clearly do not match the backdrop.

    GrabCut can label a pale skin patch as background when its colour is close
    to the backdrop. If the patch is fully enclosed by the character outline,
    it is foreground detail rather than backdrop; genuine background gaps
    enclosed by limbs still match the backdrop and remain transparent.
    """
    if not HAS_CV2:
        return foreground
    reference = np.asarray(background, dtype=np.float32).reshape(3)
    distance = np.sqrt(np.mean((rgb.astype(np.float32) - reference) ** 2, axis=2)) / 255.0
    transparent = (foreground < 0.5).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(transparent, 8)
    restore = np.zeros(count, dtype=bool)
    height, width = transparent.shape
    for label in range(1, count):
        x, y, w, h, _ = stats[label]
        if x == 0 or y == 0 or x + w == width or y + h == height:
            continue
        component = labels == label
        if float(np.median(distance[component])) > 0.04:
            restore[label] = True
    if not restore.any():
        return foreground
    restored = foreground.copy()
    restored[restore[labels]] = 1.0
    return restored


def feather_alpha(alpha: np.ndarray, feather: float) -> np.ndarray:
    if feather <= 0.01:
        return alpha
    if HAS_CV2:
        return np.clip(cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), float(feather)), 0.0, 1.0)
    image = Image.fromarray(np.clip(alpha * 255.0, 0, 255).astype(np.uint8), "L")
    return np.asarray(image.filter(ImageFilter.GaussianBlur(float(feather))), dtype=np.float32) / 255.0


def alpha_chroma(rgb: np.ndarray, background: tuple[int, int, int], tolerance: float, cleanup: bool) -> np.ndarray:
    bg = np.asarray(background, dtype=np.float32)
    diff = rgb.astype(np.float32) - bg
    distance = np.sqrt(np.mean(diff * diff, axis=2)) / 255.0
    low = max(0.004, tolerance * 0.42)
    high = max(low + 0.025, tolerance * 1.08)
    alpha = smoothstep(low, high, distance).astype(np.float32)
    return clean_alpha(alpha, cleanup)


def alpha_static(rgb: np.ndarray, background: np.ndarray, tolerance: float, cleanup: bool) -> np.ndarray:
    diff = np.mean(np.abs(rgb.astype(np.float32) - background.astype(np.float32)), axis=2)
    low = max(2.0, tolerance * 42.0)
    high = low + max(12.0, tolerance * 110.0)
    alpha = smoothstep(low, high, diff).astype(np.float32)
    return clean_alpha(alpha, cleanup)


def alpha_grabcut(
    rgb: np.ndarray,
    cleanup: bool,
    background: np.ndarray | tuple[float, float, float] | None = None,
) -> np.ndarray:
    if not HAS_CV2:
        height, width = rgb.shape[:2]
        return np.ones((height, width), dtype=np.float32)
    height, width = rgb.shape[:2]
    scale = min(1.0, 256.0 / max(height, width))
    sw, sh = max(16, int(round(width * scale))), max(16, int(round(height * scale)))
    small = cv2.resize(rgb, (sw, sh), interpolation=cv2.INTER_AREA)
    # Seed definite background from the dominant border colour when the border
    # is fairly uniform; this prevents GrabCut's interior rectangle from
    # classifying a solid backdrop as probable foreground.
    border = border_mask(sh, sw)
    border_pixels = small[border].astype(np.float32)
    border_median = np.median(border_pixels, axis=0)
    border_spread = float(np.mean(np.abs(border_pixels - border_median)))
    background_ref = border_median if background is None else np.asarray(background, dtype=np.float32).reshape(3)
    distance_to_background = np.sqrt(np.mean((small.astype(np.float32) - background_ref) ** 2, axis=2)) / 255.0
    uniform_border = border_spread < 26.0
    bgr = cv2.cvtColor(small, cv2.COLOR_RGB2BGR)
    margin = max(2, min(sw, sh) // 80)
    mask = np.full((sh, sw), cv2.GC_PR_BGD, dtype=np.uint8)
    mask[margin : sh - margin, margin : sw - margin] = cv2.GC_PR_FGD
    mask[:margin, :] = cv2.GC_BGD
    mask[-margin:, :] = cv2.GC_BGD
    mask[:, :margin] = cv2.GC_BGD
    mask[:, -margin:] = cv2.GC_BGD
    if uniform_border:
        # Seed only backdrop pixels connected to the frame edge. Marking every
        # pixel by colour alone also erases enclosed skin that merely resembles
        # a pale backdrop.
        similar = (distance_to_background < 0.075).astype(np.uint8)
        _, labels = cv2.connectedComponents(similar, connectivity=8)
        border_labels = np.unique(labels[border])
        border_labels = border_labels[border_labels != 0]
        if border_labels.size:
            mask[np.isin(labels, border_labels)] = cv2.GC_BGD
    bgd = np.zeros((1, 65), dtype=np.float64)
    fgd = np.zeros((1, 65), dtype=np.float64)
    try:
        cv2.grabCut(bgr, mask, None, bgd, fgd, 3, cv2.GC_INIT_WITH_MASK)
    except Exception:
        mask = np.zeros((sh, sw), dtype=np.uint8)
        rect = (margin, margin, max(1, sw - 2 * margin), max(1, sh - 2 * margin))
        cv2.grabCut(bgr, mask, rect, bgd, fgd, 3, cv2.GC_INIT_WITH_RECT)
    foreground = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 1.0, 0.0).astype(np.float32)
    foreground = restore_enclosed_foreground(foreground, small, background_ref)
    if sw != width or sh != height:
        foreground = cv2.resize(foreground, (width, height), interpolation=cv2.INTER_LINEAR)
    return clean_alpha(np.clip(foreground, 0.0, 1.0), cleanup)


def despill(rgb: np.ndarray, alpha: np.ndarray, background: tuple[int, int, int]) -> np.ndarray:
    red = rgb[..., 0].astype(np.float32)
    green = rgb[..., 1].astype(np.float32)
    blue = rgb[..., 2].astype(np.float32)
    kind = chroma_kind(background)
    if kind == "green":
        limit = np.maximum(red, blue) * 1.04 + 4.0
        green = np.where(green > limit, green - (green - limit) * 0.9, green)
    elif kind == "blue":
        limit = np.maximum(red, green) * 1.04 + 4.0
        blue = np.where(blue > limit, blue - (blue - limit) * 0.9, blue)
    else:
        return rgb
    out = np.stack([red, green, blue], axis=2)
    out = np.clip(out, 0, 255).astype(np.uint8)
    return np.where((alpha > 0.01)[..., None], out, rgb)


def signature(alpha: np.ndarray, rgb: np.ndarray, raw_alpha: np.ndarray | None, used: str) -> list[float]:
    if used == "none":
        gray = (
            rgb[..., 0].astype(np.float32) * 0.299
            + rgb[..., 1].astype(np.float32) * 0.587
            + rgb[..., 2].astype(np.float32) * 0.114
        ) / 255.0
        if raw_alpha is not None:
            gray = gray * raw_alpha + 0.5 * (1.0 - raw_alpha)
        source = np.clip(gray, 0.0, 1.0)
    else:
        source = alpha
    if HAS_CV2:
        small = cv2.resize(source.astype(np.float32), (16, 16), interpolation=cv2.INTER_AREA)
    else:
        image = Image.fromarray(np.clip(source * 255.0, 0, 255).astype(np.uint8), "L")
        small = np.asarray(image.resize((16, 16), Image.Resampling.BOX), dtype=np.float32) / 255.0
    return [round(float(v), 3) for v in small.reshape(-1)]


def frame_metrics(alpha: np.ndarray, rgb: np.ndarray, raw_alpha: np.ndarray | None, used: str) -> dict:
    height, width = alpha.shape
    foreground = alpha > 0.15
    bounds = alpha > 0.05
    coverage = float(foreground.mean())
    if bounds.any():
        ys, xs = np.where(bounds)
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())
        bbox = [round(x0 / width, 4), round(y0 / height, 4), round((x1 - x0 + 1) / width, 4), round((y1 - y0 + 1) / height, 4)]
        total = float(alpha.sum())
        if total > 1e-6:
            rows = alpha.sum(axis=1)
            cols = alpha.sum(axis=0)
            cx = float((cols * np.arange(width)).sum() / total / width)
            cy = float((rows * np.arange(height)).sum() / total / height)
        else:
            cx, cy = 0.5, 0.5
    else:
        bbox = [0.0, 0.0, 0.0, 0.0]
        cx, cy = 0.5, 0.5
    return {
        "coverage": round(coverage, 5),
        "bbox": bbox,
        "centroid": [round(cx, 4), round(cy, 4)],
        "sig": signature(alpha, rgb, raw_alpha, used),
    }


def analyze_samples(files: list[Path]) -> dict:
    count = len(files)
    if count == 0:
        raise RuntimeError("No input frames were found")
    sample_count = min(count, 10)
    sample_indices = sorted({int(round(i * (count - 1) / max(1, sample_count - 1))) for i in range(sample_count)})
    border_values = []
    first_shape = None
    for index in sample_indices:
        rgb, _ = load_frame(files[index])
        if first_shape is None:
            first_shape = rgb.shape[:2]
        mask = border_mask(*rgb.shape[:2])
        flat = rgb[mask]
        stride = max(1, len(flat) // 3000)
        border_values.append(flat[::stride].astype(np.float32))
    min_len = min(len(v) for v in border_values)
    stacked = np.stack([v[:min_len] for v in border_values], axis=0)
    median_border = np.median(stacked.reshape(-1, 3), axis=0)
    spatial_mad = float(np.mean(np.abs(stacked[0] - median_border)))
    temporal_mad = float(np.mean(np.abs(stacked - stacked.mean(axis=0, keepdims=True))))
    kind = chroma_kind(median_border)
    return {
        "median_border": [int(round(float(v))) for v in median_border],
        "spatial_mad": spatial_mad,
        "temporal_mad": temporal_mad,
        "chroma_kind": kind,
        "height": first_shape[0],
        "width": first_shape[1],
    }


def estimate_background(files: list[Path], border_color: np.ndarray | tuple[int, int, int] | None = None) -> np.ndarray:
    step = max(1, len(files) // 25)
    chosen = files[::step][:25]
    frames = [load_frame(path)[0] for path in chosen]
    stack = np.stack(frames, axis=0).astype(np.int16)
    # Per-pixel modal colour is more robust than a temporal median when the
    # character lingers over part of the frame for more than half the clip.
    quantized = (stack // 8).astype(np.int32)
    codes = quantized[..., 0] * 1024 + quantized[..., 1] * 32 + quantized[..., 2]
    matches = (codes[:, None, :, :] == codes[None, :, :, :]).sum(axis=0, dtype=np.uint8)
    best = matches.argmax(axis=0)
    best_count = matches.max(axis=0)
    height, width = stack.shape[1:3]
    yy, xx = np.indices((height, width))
    background = stack[best, yy, xx].astype(np.uint8)
    rare = best_count <= 1
    if rare.any():
        median = np.median(stack, axis=0).astype(np.uint8)
        background[rare] = median[rare]
    if border_color is not None:
        # A solid backdrop can be hidden at a pixel for most of the clip while
        # the character lingers there. If any sampled frame exposes the border
        # colour at this pixel, prefer that frame as the background estimate.
        seed = np.asarray(border_color, dtype=np.float32)
        distances = np.sqrt(np.mean((stack.astype(np.float32) - seed) ** 2, axis=3)) / 255.0
        nearest = distances.argmin(axis=0)
        minimum = distances.min(axis=0)
        close = minimum < 0.08
        if close.any():
            background[close] = stack[nearest[close], yy[close], xx[close]].astype(np.uint8)
    return background


def parse_hex_color(value: str) -> tuple[int, int, int]:
    text = value.strip().lstrip("#")
    if len(text) != 6:
        raise ValueError(f"Invalid background color: {value}")
    return int(text[0:2], 16), int(text[2:4], 16), int(text[4:6], 16)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--thumbs", required=True)
    parser.add_argument("--meta", required=True)
    parser.add_argument("--mode", choices=["auto", "chroma", "static", "grabcut", "none"], default="auto")
    parser.add_argument("--bg-color", default="#00b140")
    parser.add_argument("--tolerance", type=float, default=0.2)
    parser.add_argument("--feather", type=float, default=1.2)
    parser.add_argument("--despill", type=int, default=1)
    parser.add_argument("--cleanup", type=int, default=1)
    args = parser.parse_args()

    started = time.time()
    input_dir = Path(args.input)
    output_dir = Path(args.output)
    thumbs_root = Path(args.thumbs)
    thumbs_raw = thumbs_root / "raw"
    thumbs_cut = thumbs_root / "cut"
    output_dir.mkdir(parents=True, exist_ok=True)
    thumbs_raw.mkdir(parents=True, exist_ok=True)
    thumbs_cut.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in input_dir.iterdir() if p.is_file() and p.suffix.lower() in (".png", ".jpg", ".jpeg"))
    if not files:
        raise RuntimeError("No input frames were found")
    requested = args.mode
    samples = analyze_samples(files)
    warnings: list[str] = []
    color_from_picker = parse_hex_color(args.bg_color)
    background_rgb = color_from_picker
    background_image: np.ndarray | None = None

    used = requested
    if requested == "auto":
        if samples["chroma_kind"] and samples["spatial_mad"] < 42:
            used = "chroma"
            background_rgb = tuple(samples["median_border"])
        elif samples["temporal_mad"] < 18 and samples["spatial_mad"] < 68:
            used = "static"
        elif HAS_CV2:
            used = "grabcut"
        else:
            used = "static"
            warnings.append("没有可用的 OpenCV，自动抠像回退为静态背景模式。")
    elif requested == "grabcut" and not HAS_CV2:
        used = "static"
        warnings.append("当前 Python 环境未安装 OpenCV，主体识别已回退为静态背景模式。")

    static_seed = samples["median_border"] if samples["spatial_mad"] < 30 else None
    if used == "static" or requested == "grabcut":
        background_image = estimate_background(files, static_seed)
        if samples["temporal_mad"] >= 18:
            warnings.append("检测到镜头背景在变化：静态背景模式可能残留背景，可改用「主体识别」或原片不抠像。")

    frames_meta = []
    empty_frames = 0
    high_coverage_frames = 0
    for index, path in enumerate(files):
        rgb, raw_alpha = load_frame(path)
        height, width = rgb.shape[:2]
        if used == "chroma":
            background_rgb = color_from_picker if requested == "chroma" else tuple(background_rgb)
            alpha = alpha_chroma(rgb, background_rgb, args.tolerance, bool(args.cleanup))
        elif used == "static":
            if background_image is None:
                background_image = estimate_background(files, static_seed)
            if background_image.shape[:2] != (height, width):
                if HAS_CV2:
                    background_image = cv2.resize(background_image, (width, height), interpolation=cv2.INTER_AREA)
                else:
                    background_image = np.asarray(Image.fromarray(background_image).resize((width, height)), dtype=np.uint8)
            alpha = alpha_static(rgb, background_image, args.tolerance, bool(args.cleanup))
        elif used == "grabcut":
            alpha = alpha_grabcut(rgb, bool(args.cleanup), samples["median_border"])
        else:  # none
            alpha = raw_alpha.copy() if raw_alpha is not None else np.ones((height, width), dtype=np.float32)

        if used != "none":
            alpha = feather_alpha(alpha, args.feather)
            alpha = np.clip(alpha, 0.0, 1.0)
            if args.despill:
                rgb_out = despill(rgb, alpha, tuple(background_rgb))
            else:
                rgb_out = rgb
        else:
            rgb_out = rgb
        alpha_u8 = np.clip(alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)
        rgba = np.dstack([rgb_out, alpha_u8])
        stem = f"{index:06d}"
        Image.fromarray(rgba, "RGBA").save(output_dir / f"{stem}.png", compress_level=3)

        raw_image = Image.fromarray(rgb, "RGB")
        raw_image.thumbnail((160, 160))
        raw_image.save(thumbs_raw / f"{stem}.jpg", "JPEG", quality=82, optimize=True)
        cut_image = Image.fromarray(rgba, "RGBA")
        cut_image.thumbnail((160, 160))
        cut_image.save(thumbs_cut / f"{stem}.png", compress_level=4)

        metrics = frame_metrics(alpha, rgb, raw_alpha, used)
        metrics.update({"index": index, "file": f"frames/cut/{stem}.png", "raw": f"frames/raw/{path.name}", "thumb": f"thumbs/cut/{stem}.png"})
        frames_meta.append(metrics)
        if metrics["coverage"] < 0.003 and used != "none":
            empty_frames += 1
        if metrics["coverage"] > 0.85 and used != "none":
            high_coverage_frames += 1
        if index == 0 or (index + 1) % max(1, len(files) // 25) == 0 or index == len(files) - 1:
            emit({"type": "progress", "done": index + 1, "total": len(files)})

    if empty_frames > 0:
        warnings.append(f"有 {empty_frames} 帧未识别到前景角色；请用「查看原片」对照，调整抠像方式或容差。")
    if len(files) > 0 and high_coverage_frames / len(files) > 0.3:
        warnings.append("抠像后多数画面仍超过 85% 不透明，背景可能没有完全分离；建议改用纯色/绿幕或主体识别并微调参数。")
    if used == "grabcut":
        warnings.append("主体识别为本地半自动分割：背景复杂或角色与背景颜色接近时，请逐帧检查预览与导出结果。")

    meta = {
        "matteModeRequested": requested,
        "matteUsed": used,
        "background": list(background_rgb),
        "width": samples["width"],
        "height": samples["height"],
        "frameCount": len(files),
        "frames": frames_meta,
        "warnings": warnings,
        "hasCv2": HAS_CV2,
        "elapsedMs": int((time.time() - started) * 1000),
    }
    meta_path = Path(args.meta)
    meta_path.parent.mkdir(parents=True, exist_ok=True)
    meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    emit({"type": "done", "frames": len(files), "matteUsed": used, "warnings": len(warnings)})
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001 - CLI boundary
        print(f"matting failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
