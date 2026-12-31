#!/usr/bin/env python3
"""Track a user-selected element through consecutive sprite frames.

The tracker follows sparse foreground feature points with pyramidal
Lucas-Kanade optical flow and a forward/backward consistency check. Feature
points are carried forward instead of being re-seeded every frame, so nearby
static face or clothing details do not hijack the moving limb. Positions are
returned in normalized top-left coordinates so the result can be previewed or
exported without depending on the original display scale.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

try:
    import cv2  # type: ignore

    HAS_CV2 = True
except Exception:  # pragma: no cover - optional dependency
    cv2 = None
    HAS_CV2 = False


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def normalize_selection(raw: dict, width: int, height: int) -> dict:
    try:
        x = float(raw["x"])
        y = float(raw["y"])
        w = float(raw["w"])
        h = float(raw["h"])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("选区格式无效") from exc
    if not all(math.isfinite(value) for value in (x, y, w, h)):
        raise ValueError("选区包含无效数值")
    x0 = clamp(x, 0.0, 1.0)
    y0 = clamp(y, 0.0, 1.0)
    x1 = clamp(x + w, 0.0, 1.0)
    y1 = clamp(y + h, 0.0, 1.0)
    if x1 - x0 < 4.0 / width or y1 - y0 < 4.0 / height:
        raise ValueError("选区太小，请框选至少 4×4 像素的元素")
    return {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0}


def load_rgba(path: Path) -> np.ndarray:
    with Image.open(path) as image:
        return np.asarray(image.convert("RGBA"), dtype=np.uint8).copy()


def _smooth_positions(points: list[dict]) -> None:
    if len(points) < 3:
        return
    raw_x = [point["x"] for point in points]
    raw_y = [point["y"] for point in points]
    for index in range(1, len(points) - 1):
        points[index]["x"] = round(0.25 * raw_x[index - 1] + 0.5 * raw_x[index] + 0.25 * raw_x[index + 1], 5)
        points[index]["y"] = round(0.25 * raw_y[index - 1] + 0.5 * raw_y[index] + 0.25 * raw_y[index + 1], 5)


def _ellipse_mask(
    height: int,
    width: int,
    center: np.ndarray,
    rx: float,
    ry: float,
    alpha: np.ndarray | None = None,
) -> np.ndarray:
    yy, xx = np.indices((height, width), dtype=np.float32)
    mask = ((xx - center[0]) / rx) ** 2 + ((yy - center[1]) / ry) ** 2 <= 1.0
    if alpha is not None:
        mask &= alpha > 50
    return mask.astype(np.uint8) * 255


def _detect_features(
    gray: np.ndarray,
    alpha: np.ndarray,
    center: np.ndarray,
    rx: float,
    ry: float,
    existing: np.ndarray | None = None,
) -> np.ndarray:
    height, width = gray.shape
    mask = _ellipse_mask(height, width, center, rx, ry, alpha)
    corners = None
    for quality in (0.005, 0.0015):
        corners = cv2.goodFeaturesToTrack(
            gray,
            maxCorners=120,
            qualityLevel=quality,
            minDistance=2.0,
            mask=mask,
            blockSize=5,
            useHarrisDetector=False,
        )
        if corners is not None and len(corners) >= 3:
            break
    if corners is not None and len(corners):
        points = corners.reshape(-1, 2).astype(np.float32)
    else:
        # Smooth cartoon fills may not expose many corners; sample the
        # foreground inside the ellipse sparsely so optical flow still has
        # shading/outline samples to follow.
        yy, xx = np.mgrid[0:height:3, 0:width:3]
        candidates = np.stack([xx.ravel(), yy.ravel()], axis=1).astype(np.float32)
        inside = ((candidates[:, 0] - center[0]) / rx) ** 2 + ((candidates[:, 1] - center[1]) / ry) ** 2 <= 0.85 ** 2
        candidates = candidates[inside]
        if len(candidates):
            foreground = alpha[candidates[:, 1].astype(int), candidates[:, 0].astype(int)] > 50
            candidates = candidates[foreground]
        if len(candidates):
            order = np.argsort(np.linalg.norm(candidates - center, axis=1))[:60]
            points = candidates[order]
        else:
            points = np.empty((0, 2), dtype=np.float32)
    if existing is not None and len(existing) and len(points):
        nearest = np.linalg.norm(points[:, None, :] - existing[None, :, :], axis=2).min(axis=1)
        points = points[nearest > 1.8]
    return points


def track_frames(frames: list[np.ndarray], selection: dict, fps: float, frame_start: int = 0) -> dict:
    if not HAS_CV2:
        raise RuntimeError("动作元素跟踪需要 OpenCV，请安装 opencv-python 后重试。")
    if len(frames) < 2:
        raise ValueError("至少需要连续两帧才能跟踪动作轨迹")
    if not frames:
        raise ValueError("没有可跟踪的帧")
    first = frames[0]
    if first.ndim != 3 or first.shape[2] < 3:
        raise ValueError("帧图像格式无效")
    height, width = first.shape[:2]
    normalized = normalize_selection(selection, width, height)
    x0 = float(normalized["x"] * width)
    y0 = float(normalized["y"] * height)
    box_width = float(normalized["w"] * width)
    box_height = float(normalized["h"] * height)
    if box_width < 4 or box_height < 4:
        raise ValueError("选区太小，请框选更明显的元素")
    gray_frames = []
    alpha_frames = []
    for frame in frames:
        if frame.shape[:2] != (height, width):
            raise ValueError("跟踪帧尺寸不一致，无法继续跟踪")
        rgb = np.ascontiguousarray(frame[..., :3]).astype(np.uint8)
        gray_frames.append(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY))
        if frame.shape[2] >= 4:
            alpha_frames.append(frame[..., 3])
        else:
            alpha_frames.append(np.full((height, width), 255, dtype=np.uint8))

    center = np.array([x0 + box_width / 2.0, y0 + box_height / 2.0], dtype=np.float32)
    # Focus the tracker on the element core instead of every texture in a
    # loose rectangle. This keeps a nearby face or high-contrast outfit detail
    # from outvoting the moving limb.
    rx = max(4.0, box_width * 0.42)
    ry = max(4.0, box_height * 0.36)
    active = _detect_features(gray_frames[0], alpha_frames[0], center, rx, ry)
    if len(active) < 2:
        raise ValueError("选区内没有足够的纹理特征，请框住元素的轮廓和内部细节后重试")

    lk_options = {
        "winSize": (25, 25),
        "maxLevel": 3,
        "criteria": (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01),
    }
    max_jump = max(24.0, 0.32 * max(width, height))
    velocity = np.zeros(2, dtype=np.float32)
    points = [{
        "frame": frame_start,
        "t": 0.0,
        "x": round(float(center[0]) / width, 5),
        "y": round(float(center[1]) / height, 5),
        "confidence": 1.0,
    }]

    for step in range(1, len(frames)):
        previous_gray = gray_frames[step - 1]
        current_gray = gray_frames[step]
        if len(active) < 2:
            active = _detect_features(previous_gray, alpha_frames[step - 1], center, rx, ry)
        if len(active) < 2:
            delta = velocity * 0.35
            center = center + delta
            velocity = delta
            points.append({
                "frame": frame_start + step,
                "t": round(step / max(0.001, fps), 5),
                "x": round(float(center[0]) / width, 5),
                "y": round(float(center[1]) / height, 5),
                "confidence": 0.05,
            })
            continue
        source = active.reshape(-1, 1, 2).astype(np.float32)
        tracked, status, _ = cv2.calcOpticalFlowPyrLK(previous_gray, current_gray, source, None, **lk_options)
        back, back_status, _ = cv2.calcOpticalFlowPyrLK(current_gray, previous_gray, tracked, None, **lk_options)
        if tracked is None or back is None or status is None or back_status is None:
            valid = np.zeros(len(source), dtype=bool)
            forward_backward = np.full(len(source), 999.0, dtype=np.float32)
        else:
            forward_backward = np.linalg.norm((back - source).reshape(-1, 2), axis=1)
            valid = (
                (status.reshape(-1) > 0)
                & (back_status.reshape(-1) > 0)
                & (forward_backward < 1.2)
            )
        old = source.reshape(-1, 2)
        new = tracked.reshape(-1, 2) if tracked is not None else old
        displacement = new - old
        valid &= np.linalg.norm(displacement, axis=1) < max_jump
        if int(valid.sum()) < 3 and tracked is not None and status is not None and back_status is not None:
            # Keep tracking through brief occlusions or fast limb rotation:
            # strict forward/backward consistency can reject every point when
            # the target changes appearance, so fall back to LK status for a
            # few frames instead of freezing on a static neighbouring detail.
            relaxed = (
                (status.reshape(-1) > 0)
                & (back_status.reshape(-1) > 0)
                & (np.linalg.norm(displacement, axis=1) < max_jump)
            )
            if int(relaxed.sum()) > int(valid.sum()):
                valid = relaxed
                forward_backward = np.minimum(forward_backward, 4.0)
        if int(valid.sum()) < 2:
            delta = velocity * 0.35
            center = center + delta
            velocity = delta
            active = np.empty((0, 2), dtype=np.float32)
            confidence = 0.05
        else:
            valid_displacement = displacement[valid]
            valid_new = new[valid]
            valid_fb = forward_backward[valid]
            # A median vote keeps a small group of high-contrast static
            # features (for example an eyebrow or hair highlight caught inside
            # a loose box) from dragging the whole track when the limb moves.
            delta = np.median(valid_displacement, axis=0).astype(np.float32)
            residual = np.linalg.norm(valid_displacement - delta, axis=1)
            inliers = residual <= max(1.5, 2.5 * float(np.median(residual)))
            if int(inliers.sum()) >= 3:
                delta = np.median(valid_displacement[inliers], axis=0).astype(np.float32)
            else:
                inliers = np.ones(len(valid_displacement), dtype=bool)
            center = center + delta
            velocity = delta
            active = valid_new
            # Drop points that followed a different object outside the moved
            # target ellipse, but keep at least six samples when available.
            if len(active) >= 6:
                relative = active - center
                keep = ((relative[:, 0] / (rx * 1.3)) ** 2 + (relative[:, 1] / (ry * 1.3)) ** 2) < 1.0
                if int(keep.sum()) >= 6:
                    active = active[keep]
            support = float(inliers.mean())
            coverage = min(1.0, float(inliers.sum()) / 6.0)
            flow_quality = float(np.exp(-np.median(valid_fb[inliers]) / 1.5))
            confidence = clamp(support * coverage * flow_quality, 0.0, 1.0)
            # Only re-seed after the original feature set is exhausted;
            # otherwise static nearby textures can take over mid-action.
            if len(active) < 2:
                active = _detect_features(current_gray, alpha_frames[step], center, rx, ry)
        points.append({
            "frame": frame_start + step,
            "t": round(step / max(0.001, fps), 5),
            "x": round(float(center[0]) / width, 5),
            "y": round(float(center[1]) / height, 5),
            "confidence": round(float(confidence), 3),
        })

    _smooth_positions(points)
    confidences = [point["confidence"] for point in points]
    path_length = 0.0
    for before, after in zip(points, points[1:]):
        path_length += math.hypot((after["x"] - before["x"]) * width, (after["y"] - before["y"]) * height)
    displacement = math.hypot((points[-1]["x"] - points[0]["x"]) * width, (points[-1]["y"] - points[0]["y"]) * height)
    warnings: list[str] = []
    average_confidence = float(sum(confidences) / len(confidences))
    if average_confidence < 0.38:
        warnings.append("跟踪置信度偏低：目标可能被遮挡、移出画面或外观变化较大。建议换一段元素连续可见的动作，或暂停后拖动圆点逐帧修正轨迹。")
    elif min(confidences) < 0.22:
        warnings.append("部分帧置信度较低：元素可能被遮挡或发生形变，请检查轨迹；可暂停后拖动画面上的圆点逐帧修正，或重新框选更紧的元素范围。")
    return {
        "version": 1,
        "coordinateSystem": {"space": "normalized", "origin": "top-left", "xAxis": "right", "yAxis": "down"},
        "source": {"width": width, "height": height, "fps": round(float(fps), 5), "frameCount": len(frames)},
        "selection": {key: round(value, 5) for key, value in normalized.items()},
        "points": points,
        "stats": {
            "averageConfidence": round(average_confidence, 3),
            "minConfidence": round(float(min(confidences)), 3),
            "pathLengthPx": round(path_length, 2),
            "displacementPx": round(displacement, 2),
            "duration": round((len(frames) - 1) / max(0.001, fps), 5),
        },
        "warnings": warnings,
    }


def track_project(project_dir: Path, start: int, end: int, selection: dict, fps: float) -> dict:
    frames = []
    for index in range(start, end + 1):
        path = project_dir / "frames" / "cut" / f"{index:06d}.png"
        if not path.is_file():
            raise FileNotFoundError(f"缺少用于跟踪的序列帧：{path.name}")
        frames.append(load_rgba(path))
    return track_frames(frames, selection, fps, frame_start=start)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", required=True)
    parser.add_argument("--job", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    job = json.loads(Path(args.job).read_text(encoding="utf-8"))
    result = track_project(
        Path(args.project),
        int(job["start"]),
        int(job["end"]),
        job["selection"],
        float(job["fps"]),
    )
    output = {"stateId": job.get("stateId"), "selection": result["selection"], **result}
    output_path = Path(args.out)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(output, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({
        "type": "done",
        "points": len(result["points"]),
        "averageConfidence": result["stats"]["averageConfidence"],
    }, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001 - CLI boundary
        print(f"tracking failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
