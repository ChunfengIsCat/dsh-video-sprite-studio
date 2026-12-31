#!/usr/bin/env python3
"""Packs selected frames into per-state transparent sprite sheets and atlases."""

from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

APP_VERSION = "1.1.0"
MAX_SHEET_EDGE = 8192
MAX_SHEET_PIXELS = 62_000_000


def emit(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", required=True)
    parser.add_argument("--job", required=True)
    parser.add_argument("--out", required=True)
    return parser.parse_args()


def frame_ids_for(state: dict, frames: list[dict], key_only: bool) -> list[int]:
    ids = [
        index
        for index in range(int(state["start"]), int(state["end"]) + 1)
        if (frames[index].get("keyframe") is True or not key_only)
    ]
    if not ids:
        ids = [int(state["start"])]
        if int(state["end"]) != int(state["start"]):
            ids.append(int(state["end"]))
    return ids


def pixel_bbox(frame: dict, width: int, height: int) -> tuple[int, int, int, int] | None:
    bbox = frame.get("bbox") or [0, 0, 0, 0]
    if float(bbox[2]) <= 0 or float(bbox[3]) <= 0:
        return None
    x0 = max(0, min(width, int(math.floor(float(bbox[0]) * width))))
    y0 = max(0, min(height, int(math.floor(float(bbox[1]) * height))))
    x1 = max(x0 + 1, min(width, int(math.ceil((float(bbox[0]) + float(bbox[2])) * width))))
    y1 = max(y0 + 1, min(height, int(math.ceil((float(bbox[1]) + float(bbox[3])) * height))))
    return x0, y0, x1, y1


def union_rect(frames: list[dict], ids: list[int], width: int, height: int, padding: int) -> tuple[int, int, int, int]:
    boxes = []
    for index in ids:
        box = pixel_bbox(frames[index], width, height)
        if box is not None:
            boxes.append(box)
    if not boxes:
        return 0, 0, width, height
    x0 = min(b[0] for b in boxes)
    y0 = min(b[1] for b in boxes)
    x1 = max(b[2] for b in boxes)
    y1 = max(b[3] for b in boxes)
    x0 = max(0, x0 - padding)
    y0 = max(0, y0 - padding)
    x1 = min(width, x1 + padding)
    y1 = min(height, y1 + padding)
    return x0, y0, max(1, x1 - x0), max(1, y1 - y0)


def write_readme(path: Path, atlas: dict) -> None:
    lines = [
        "VIDEO SPRITE STUDIO — SPRITE EXPORT",
        "===================================",
        f"Project: {atlas['name']}",
        f"Source: {atlas['source']['name']}  ({atlas['sampling']['frameCount']} sampled frames)",
        f"Export scope: {'action keyframes only' if atlas['sampling']['keyOnly'] else 'all sampled frames'}",
        f"Trim mode: {atlas['sampling']['trimMode']}   Padding: {atlas['sampling']['padding']}px",
        "",
        "Files",
        "  atlas.json                      Combined manifest for all game states.",
        "  sprites/<state>/<state>.png     One transparent sprite sheet per state.",
        "  sprites/<state>/<state>.json    Aseprite-style frame rects + frameTags.",
        "  sprites/<state>/frames/*.png    Individual cropped cells, same size per state.",
        "",
        "Alignment",
        "  Frames within a state share one cell size and are in playback order.",
        "  Each state records its crop rectangle, source canvas and a bottom-center pivot.",
        "  Use crop.x / crop.y (plus cell size) to align states on the same game anchor.",
        "  Keyframes keep the original sampled timestamps in sourceTime; playback uses the state's fps.",
        "",
        "States in this export",
    ]
    for state in atlas["states"]:
        lines.append(
            f"  - {state['key']}: {state['name']} | {state['frameCount']} frames | {state['fps']} fps | "
            f"{'loop' if state['loop'] else 'once'} | cell {state['cell']['width']}x{state['cell']['height']}"
        )
    lines += [
        "",
        "中文说明",
        "  每个游戏状态一个文件夹，图集为透明 PNG；同名 JSON 可直接用于 Aseprite 或自定义引擎。",
        "  同一状态内所有帧使用相同格子尺寸和顺序，按 fps 播放；loop 表示是否循环。",
        "  crop 表示从采样画布裁出的区域，pivot 为原画布底边中点映射到格子内的归一化坐标。",
        "  关键帧保留原视频采样时间 sourceTime；导出帧率由各状态的 fps 决定，可在界面单独调整。",
        "  自动识别与本地抠像结果仅供参考，请结合游戏实际动作检查后再导入引擎。",
        "",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    args = parse_args()
    project_dir = Path(args.project)
    out_root = Path(args.out)
    job = json.loads(Path(args.job).read_text(encoding="utf-8"))
    project = job["project"]
    config = job["config"]
    analysis = project.get("analysis")
    if not isinstance(analysis, dict) or not isinstance(analysis.get("frames"), list):
        raise RuntimeError("Project has no analyzed frames")
    frames = analysis["frames"]
    states = analysis["states"]
    width, height = int(analysis["width"]), int(analysis["height"])
    key_only = bool(config.get("keyOnly", True))
    trim_mode = config.get("trimMode", "state")
    padding = int(config.get("padding", 2))
    columns_setting = int(config.get("columns", 0))

    selected: list[tuple[dict, list[int]]] = [(state, frame_ids_for(state, frames, key_only)) for state in states]
    if not selected:
        raise RuntimeError("No game states to export")
    global_rect = None
    if trim_mode == "global":
        all_ids = sorted({index for _, ids in selected for index in ids})
        global_rect = union_rect(frames, all_ids, width, height, padding)

    out_root.mkdir(parents=True, exist_ok=True)
    state_entries = []
    total_frames = 0
    generated_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    for state_index, (state, ids) in enumerate(selected, start=1):
        slug = f"{state_index:02d}_{state.get('preset', 'custom')}"
        if trim_mode == "none":
            x, y, cw, ch = 0, 0, width, height
        elif trim_mode == "global" and global_rect is not None:
            x, y, cw, ch = global_rect
        else:
            x, y, cw, ch = union_rect(frames, ids, width, height, padding)
        count = len(ids)
        cols = columns_setting if columns_setting > 0 else int(math.ceil(math.sqrt(count)))
        cols = max(1, min(count, cols))
        rows = int(math.ceil(count / cols))
        sheet_w, sheet_h = cols * cw, rows * ch
        if sheet_w > MAX_SHEET_EDGE or sheet_h > MAX_SHEET_EDGE or sheet_w * sheet_h > MAX_SHEET_PIXELS:
            raise RuntimeError(
                f"输出图集 {sheet_w}×{sheet_h} 超过安全上限（边长 {MAX_SHEET_EDGE}px）。"
                "请降低画面长边或最大帧数，或减少导出帧后重试。"
            )

        state_dir = out_root / "sprites" / slug
        frames_dir = state_dir / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))
        aseprite_frames = {}
        frame_entries = []
        fps = float(state.get("fps") or analysis.get("fps") or 8)
        fps = max(0.5, min(60.0, fps))
        duration = max(1, int(round(1000.0 / fps)))

        for order, source_index in enumerate(ids):
            frame = frames[source_index]
            image_path = project_dir / frame["file"]
            if not image_path.is_file():
                raise RuntimeError(f"找不到抠像帧：{frame['file']}，请重新提取角色。")
            with Image.open(image_path) as raw:
                rgba = raw.convert("RGBA")
            if rgba.size != (width, height):
                raise RuntimeError(f"抠像帧尺寸与项目不一致：{frame['file']}")
            cell = rgba.crop((x, y, x + cw, y + ch))
            cell_name = f"{slug}_{order + 1:04d}.png"
            cell_path = frames_dir / cell_name
            cell.save(cell_path, compress_level=3)
            col = order % cols
            row = order // cols
            sheet.paste(cell, (col * cw, row * ch))
            rect = {"x": col * cw, "y": row * ch, "w": cw, "h": ch}
            aseprite_frames[cell_name] = {
                "frame": rect,
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": cw, "h": ch},
                "sourceSize": {"w": cw, "h": ch},
                "duration": duration,
            }
            frame_entries.append(
                {
                    "index": order,
                    "sourceFrame": int(source_index),
                    "sourceTime": frames[source_index].get("time", 0),
                    "file": f"sprites/{slug}/frames/{cell_name}",
                    "rect": {"x": col * cw, "y": row * ch, "width": cw, "height": ch},
                    "duration": duration,
                }
            )
        sheet_file = f"sprites/{slug}/{slug}.png"
        sheet.save(out_root / sheet_file, compress_level=3)
        pivot = {
            "x": round((width / 2.0 - x) / cw, 4),
            "y": round((height - y) / ch, 4),
        }
        meta = {
            "frames": aseprite_frames,
            "meta": {
                "app": "video-sprite-studio",
                "version": APP_VERSION,
                "image": f"{slug}.png",
                "format": "RGBA8888",
                "size": {"w": sheet_w, "h": sheet_h},
                "scale": "1",
                "frameTags": [
                    {
                        "name": state.get("name", slug),
                        "from": 0,
                        "to": count - 1,
                        "direction": "forward",
                    }
                ],
                "state": {
                    "id": state.get("id"),
                    "name": state.get("name"),
                    "preset": state.get("preset"),
                    "fps": fps,
                    "loop": bool(state.get("loop", True)),
                    "columns": cols,
                    "rows": rows,
                    "cell": {"width": cw, "height": ch},
                    "crop": {"x": x, "y": y, "width": cw, "height": ch},
                    "sourceCanvas": {"width": width, "height": height},
                    "pivot": pivot,
                },
            },
        }
        state_json_file = f"sprites/{slug}/{slug}.json"
        (out_root / state_json_file).write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        state_entries.append(
            {
                "id": state.get("id"),
                "name": state.get("name"),
                "preset": state.get("preset"),
                "color": state.get("color"),
                "key": slug,
                "fps": fps,
                "loop": bool(state.get("loop", True)),
                "frameCount": count,
                "durationMs": duration * count,
                "cell": {"width": cw, "height": ch},
                "crop": {"x": x, "y": y, "width": cw, "height": ch},
                "sourceCanvas": {"width": width, "height": height},
                "pivot": pivot,
                "sheet": {
                    "file": sheet_file,
                    "columns": cols,
                    "rows": rows,
                    "width": sheet_w,
                    "height": sheet_h,
                },
                "json": state_json_file,
                "frames": frame_entries,
            }
        )
        total_frames += count
        emit({"type": "progress", "state": slug, "frames": count, "totalFrames": total_frames})

    source = project.get("source", {})
    atlas = {
        "format": "video-sprite-studio-atlas",
        "version": 1,
        "name": project.get("name", "video"),
        "generator": f"video-sprite-studio {APP_VERSION}",
        "generatedAt": generated_at,
        "source": {
            "name": source.get("originalName", "video"),
            "duration": source.get("duration"),
            "width": source.get("width"),
            "height": source.get("height"),
            "fps": source.get("fps"),
        },
        "sampling": {
            "fps": analysis.get("fps"),
            "frameCount": analysis.get("frameCount"),
            "matteUsed": analysis.get("matteUsed"),
            "keyOnly": key_only,
            "trimMode": trim_mode,
            "padding": padding,
        },
        "sourceCanvas": {"width": width, "height": height},
        "pivotDefinition": "bottom-center of the original sampled canvas, normalized to each cropped cell",
        "totalFrames": total_frames,
        "states": state_entries,
    }
    (out_root / "atlas.json").write_text(json.dumps(atlas, ensure_ascii=False, indent=2), encoding="utf-8")
    write_readme(out_root / "README.txt", atlas)
    emit({"type": "done", "states": len(state_entries), "frames": total_frames})
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001 - CLI boundary
        print(f"export failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
