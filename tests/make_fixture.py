#!/usr/bin/env python3
"""Generates a green-screen animated knight clip used by local verification."""

from __future__ import annotations

import argparse
import math
from pathlib import Path

from PIL import Image, ImageDraw

WIDTH, HEIGHT, SCALE = 640, 360, 2
GREEN = (0, 177, 64)
OUTLINE = (36, 40, 59)
ORANGE = (242, 147, 66)
ORANGE_DARK = (214, 104, 45)
CREAM = (255, 234, 196)
SCARF = (38, 190, 197)
SCARF_DARK = (20, 132, 147)
BOOT = (64, 73, 107)
SWORD = (255, 226, 117)
SWORD_EDGE = (255, 248, 205)


def pt(x: float, y: float) -> tuple[int, int]:
    return int(round(x * SCALE)), int(round(y * SCALE))


def seg(draw: ImageDraw.ImageDraw, a, b, width, fill, outline=True):
    if outline:
        draw.line([pt(*a), pt(*b)], fill=OUTLINE, width=int((width + 7) * SCALE))
        r = (width + 7) * SCALE / 2
        for x, y in (a, b):
            px, py = pt(x, y)
            draw.ellipse((px - r, py - r, px + r, py + r), fill=OUTLINE)
    draw.line([pt(*a), pt(*b)], fill=fill, width=int(width * SCALE))
    r = width * SCALE / 2
    for x, y in (a, b):
        px, py = pt(x, y)
        draw.ellipse((px - r, py - r, px + r, py + r), fill=fill)


def polyline(draw: ImageDraw.ImageDraw, points, width, fill, outline=True):
    if outline:
        draw.line([pt(*p) for p in points], fill=OUTLINE, width=int((width + 7) * SCALE), joint="curve")
        for x, y in (points[0], points[-1]):
            px, py = pt(x, y)
            r = (width + 7) * SCALE / 2
            draw.ellipse((px - r, py - r, px + r, py + r), fill=OUTLINE)
    draw.line([pt(*p) for p in points], fill=fill, width=int(width * SCALE), joint="curve")
    for x, y in (points[0], points[-1]):
        px, py = pt(x, y)
        r = width * SCALE / 2
        draw.ellipse((px - r, py - r, px + r, py + r), fill=fill)


def ellipse(draw, cx, cy, rx, ry, fill, outline=True, width=4):
    bbox = (int((cx - rx) * SCALE), int((cy - ry) * SCALE), int((cx + rx) * SCALE), int((cy + ry) * SCALE))
    draw.ellipse(bbox, fill=fill, outline=OUTLINE if outline else None, width=int(width * SCALE) if outline else 1)


def rounded_rect(draw, x0, y0, x1, y1, radius, fill, outline=True, width=4):
    bbox = (int(x0 * SCALE), int(y0 * SCALE), int(x1 * SCALE), int(y1 * SCALE))
    draw.rounded_rectangle(bbox, radius=int(radius * SCALE), fill=fill, outline=OUTLINE if outline else None, width=int(width * SCALE) if outline else 1)


def pose_at(t: float) -> dict:
    # Phase boundaries: idle 1.3s, walk 3.0s, pause 0.8s, attack 1.1s, settle 1.0s.
    if t < 1.3:
        u = t / 1.3
        return {
            "x": 320,
            "bob": math.sin(u * math.tau * 2) * 2.5,
            "lean": 0,
            "left": -0.32 + math.sin(u * math.tau * 2) * 0.08,
            "right": 0.56 + math.sin(u * math.tau * 2 + 0.5) * 0.08,
            "leftLeg": -0.11 + math.sin(u * math.tau * 2) * 0.02,
            "rightLeg": 0.11 + math.sin(u * math.tau * 2) * 0.02,
            "sword": 0.38 + math.sin(u * math.tau * 2 + 0.3) * 0.08,
            "tail": math.sin(u * math.tau * 2) * 0.5,
            "blink": 1.0 if 0.58 < t < 0.72 else 0.0,
            "slash": 0.0,
            "attackStretch": 0.0,
        }
    if t < 4.3:
        u = (t - 1.3) / 3.0
        phase = u * math.tau * 3  # three full stride cycles
        swing = math.sin(phase)
        return {
            "x": 320 + (u - 0.5) * 110 + math.sin(phase) * 4,
            "bob": -abs(math.sin(phase)) * 9,
            "lean": 5 + math.sin(phase * 2) * 2,
            "left": -0.25 - swing * 0.65,
            "right": 0.45 + swing * 0.5,
            "leftLeg": swing * 0.52,
            "rightLeg": -swing * 0.52,
            "sword": 0.42 - swing * 0.25,
            "tail": math.sin(phase + 0.8) * 1.1,
            "blink": 0.0,
            "slash": 0.0,
            "attackStretch": 0.0,
        }
    if t < 5.1:
        u = (t - 4.3) / 0.8
        return {
            "x": 320 + 30,
            "bob": math.sin(u * math.tau) * 2.0,
            "lean": 0,
            "left": -0.34,
            "right": 0.58,
            "leftLeg": -0.12,
            "rightLeg": 0.12,
            "sword": 0.35,
            "tail": math.sin(u * math.tau) * 0.4,
            "blink": 0.0,
            "slash": 0.0,
            "attackStretch": 0.0,
        }
    if t < 6.2:
        u = (t - 5.1) / 1.1
        if u < 0.26:
            v = u / 0.26
            e = v * v * (3 - 2 * v)
            return {
                "x": 350 - e * 8, "bob": -e * 4, "lean": -e * 10,
                "left": -0.3 - e * 0.5, "right": 0.55 - e * 2.85,
                "leftLeg": -0.12 - e * 0.22, "rightLeg": 0.12 - e * 0.05,
                "sword": 0.35 - e * 1.45, "tail": -e * 1.2, "blink": 0.0, "slash": 0.0, "attackStretch": e,
            }
        if u < 0.52:
            v = (u - 0.26) / 0.26
            e = v * v * (3 - 2 * v)
            return {
                "x": 342 + e * 46, "bob": -4 + e * 9, "lean": -10 + e * 32,
                "left": -0.8 + e * 1.5, "right": -2.3 + e * 3.1,
                "leftLeg": -0.34 + e * 0.62, "rightLeg": 0.07 - e * 0.72,
                "sword": -1.1 + e * 3.7, "tail": -1.2 + e * 2.4, "blink": 0.0,
                "slash": math.sin(math.pi * v), "attackStretch": 1.0,
            }
        if u < 0.76:
            v = (u - 0.52) / 0.24
            return {
                "x": 388 + v * 6, "bob": 5, "lean": 22 - v * 4,
                "left": 0.7 - v * 0.25, "right": 0.8 - v * 0.1,
                "leftLeg": 0.28, "rightLeg": -0.65 + v * 0.08,
                "sword": 2.6 - v * 0.12, "tail": 1.2 + v * 0.3, "blink": 0.0, "slash": 0.0, "attackStretch": 1.0 - v * 0.3,
            }
        v = (u - 0.76) / 0.24
        e = v * v * (3 - 2 * v)
        return {
            "x": 394 - e * 44, "bob": 5 - e * 5, "lean": 18 - e * 18,
            "left": 0.45 - e * 0.77, "right": 0.7 - e * 0.12,
            "leftLeg": 0.28 - e * 0.4, "rightLeg": -0.57 + e * 0.69,
            "sword": 2.48 - e * 2.12, "tail": 1.5 - e * 1.5, "blink": 0.0, "slash": 0.0, "attackStretch": 0.7 * (1 - e),
        }
    u = (t - 6.2) / 1.0
    e = 1 - (1 - u) ** 2
    return {
        "x": 350, "bob": math.sin(u * math.tau * 2) * 2.0,
        "lean": 0, "left": -0.32, "right": 0.56,
        "leftLeg": -0.11, "rightLeg": 0.11, "sword": 0.36,
        "tail": math.sin(u * math.tau) * 0.35, "blink": 0.0, "slash": 0.0, "attackStretch": 0.0,
    }


def draw_character(image: Image.Image, pose: dict):
    draw = ImageDraw.Draw(image)
    x = pose["x"]
    bob = pose["bob"]
    lean = pose["lean"]
    hip_y = 232 + bob
    shoulder_y = 170 + bob
    head_y = 128 + bob
    # Tail behind everything.
    tail_swing = pose["tail"]
    tail = [
        (x - 22, hip_y - 14),
        (x - 50, hip_y - 8 + tail_swing * 8),
        (x - 68, hip_y - 32 + tail_swing * 14),
        (x - 60 + tail_swing * 6, hip_y - 56 + tail_swing * 10),
    ]
    polyline(draw, tail, 21, ORANGE)
    ellipse(draw, tail[-1][0], tail[-1][1], 13, 13, CREAM)
    # Legs.
    for side, angle in (("left", pose["leftLeg"]), ("right", pose["rightLeg"])):
        hx = x - 14 if side == "left" else x + 14
        length = 41
        fx = hx + math.sin(angle) * length + lean * 0.15
        fy = hip_y + 24 + math.cos(angle) * length - abs(math.sin(angle)) * 4
        seg(draw, (hx, hip_y + 20), (fx, fy), 18, ORANGE_DARK)
        # Boot.
        ellipse(draw, fx + (3 if side == "right" else -3), fy + 3, 15, 10, BOOT, width=4)
    # Left arm.
    shoulder = (x - 27 + lean * 0.4, shoulder_y + 2)
    la = pose["left"]
    elbow = (shoulder[0] + math.sin(la) * 23, shoulder[1] + math.cos(la) * 23)
    hand_l = (elbow[0] + math.sin(la + 0.22) * 23, elbow[1] + math.cos(la + 0.22) * 23)
    polyline(draw, [shoulder, elbow, hand_l], 16, ORANGE)
    ellipse(draw, hand_l[0], hand_l[1], 10, 10, CREAM)
    # Torso with belly patch.
    stretch = pose["attackStretch"]
    torso_w = 29 + stretch * 4
    rounded_rect(draw, x - torso_w + lean * 0.4, shoulder_y - 6, x + torso_w + lean * 0.4, hip_y + 18, 24, ORANGE)
    ellipse(draw, x + lean * 0.4, hip_y - 22, 18, 25, CREAM, outline=False)
    # Scarf around neck.
    scarf_x = x + lean * 0.55
    rounded_rect(draw, scarf_x - 31, shoulder_y - 15, scarf_x + 31, shoulder_y + 1, 9, SCARF, width=4)
    polyline(draw, [(scarf_x + 24, shoulder_y - 6), (scarf_x + 42, shoulder_y + 8 + tail_swing * 6), (scarf_x + 49, shoulder_y + 2 + tail_swing * 9)], 10, SCARF, outline=False)
    # Head + ears.
    head_x = x + lean * 0.7
    # Ears.
    for sign in (-1, 1):
        ear = [(head_x + sign * 31, head_y - 20), (head_x + sign * 25, head_y - 58), (head_x + sign * 5, head_y - 35)]
        draw.polygon([pt(*p) for p in ear], fill=ORANGE, outline=OUTLINE)
        draw.line([pt(*ear[0]), pt(*ear[1]), pt(*ear[2]), pt(*ear[0])], fill=OUTLINE, width=int(4 * SCALE), joint="curve")
        inner = [(head_x + sign * 27, head_y - 28), (head_x + sign * 24, head_y - 49), (head_x + sign * 12, head_y - 35)]
        draw.polygon([pt(*p) for p in inner], fill=(255, 190, 150))
    ellipse(draw, head_x, head_y, 41, 38, ORANGE, width=4)
    ellipse(draw, head_x, head_y + 14, 25, 18, CREAM, outline=False)
    # Eyes.
    blink = pose["blink"]
    for sign in (-1, 1):
        ex = head_x + sign * 16
        ey = head_y - 5
        if blink > 0.5:
            draw.line([pt(ex - 7, ey), pt(ex + 7, ey)], fill=OUTLINE, width=int(4 * SCALE))
        else:
            ellipse(draw, ex, ey, 7, 9, OUTLINE, outline=False)
            ellipse(draw, ex - 2, ey - 3, 2.2, 2.8, (255, 255, 255), outline=False)
    # Nose and mouth.
    nose = [(head_x - 5, head_y + 10), (head_x + 5, head_y + 10), (head_x, head_y + 16)]
    draw.polygon([pt(*p) for p in nose], fill=OUTLINE)
    draw.arc((int((head_x - 9) * SCALE), int((head_y + 14) * SCALE), int((head_x + 1) * SCALE), int((head_y + 25) * SCALE)), 15, 150, fill=OUTLINE, width=int(3 * SCALE))
    draw.arc((int((head_x - 1) * SCALE), int((head_y + 14) * SCALE), int((head_x + 9) * SCALE), int((head_y + 25) * SCALE)), 30, 165, fill=OUTLINE, width=int(3 * SCALE))
    # Right arm + sword.
    shoulder_r = (x + 27 + lean * 0.4, shoulder_y + 2)
    ra = pose["right"]
    elbow_r = (shoulder_r[0] + math.sin(ra) * 24, shoulder_r[1] + math.cos(ra) * 24)
    hand_r = (elbow_r[0] + math.sin(ra + 0.08) * 24, elbow_r[1] + math.cos(ra + 0.08) * 24)
    polyline(draw, [shoulder_r, elbow_r, hand_r], 16, ORANGE)
    ellipse(draw, hand_r[0], hand_r[1], 10, 10, CREAM)
    sword_angle = pose["sword"]
    sx, sy = math.sin(sword_angle), -math.cos(sword_angle)
    guard_center = (hand_r[0] + sx * 6, hand_r[1] + sy * 6)
    tip = (guard_center[0] + sx * 68, guard_center[1] + sy * 68)
    seg(draw, guard_center, tip, 10, SWORD)
    # Blade highlight.
    draw.line([pt(guard_center[0] + sx * 12, guard_center[1] + sy * 12), pt(tip[0] - sx * 5, tip[1] - sy * 5)], fill=SWORD_EDGE, width=int(3 * SCALE))
    # Guard perpendicular to blade.
    px, py = -sy, sx
    seg(draw, (guard_center[0] - px * 12, guard_center[1] - py * 12), (guard_center[0] + px * 12, guard_center[1] + py * 12), 6, SCARF_DARK, outline=True)
    # Slash trail during the strike.
    slash = pose["slash"]
    if slash > 0.05:
        center = (hand_r[0] - sx * 10, hand_r[1] - sy * 10)
        radius = 88
        start = math.atan2(-1.05, 0.35) * 180 / math.pi
        bbox = (int((center[0] - radius) * SCALE), int((center[1] - radius) * SCALE), int((center[0] + radius) * SCALE), int((center[1] + radius) * SCALE))
        draw.arc(bbox, -68, -8, fill=OUTLINE, width=int(15 * SCALE))
        draw.arc(bbox, -66, -10, fill=SWORD_EDGE, width=int(9 * SCALE))
        # Spark stars.
        for dx, dy, r in ((58, -14, 8), (70, 14, 5), (44, -42, 5)):
            sx2, sy2 = center[0] + dx, center[1] + dy
            draw.polygon([pt(sx2, sy2 - r), pt(sx2 + r * 0.35, sy2 - r * 0.35), pt(sx2 + r, sy2), pt(sx2 + r * 0.35, sy2 + r * 0.35), pt(sx2, sy2 + r), pt(sx2 - r * 0.35, sy2 + r * 0.35), pt(sx2 - r, sy2), pt(sx2 - r * 0.35, sy2 - r * 0.35)], fill=SWORD_EDGE)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--frames-dir", required=True)
    parser.add_argument("--fps", type=int, default=24)
    parser.add_argument("--duration", type=float, default=7.2)
    args = parser.parse_args()
    out = Path(args.frames_dir)
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.png"):
        old.unlink()
    total = int(round(args.fps * args.duration))
    for i in range(total):
        pose = pose_at(i / args.fps)
        canvas = Image.new("RGB", (WIDTH * SCALE, HEIGHT * SCALE), GREEN)
        draw_character(canvas, pose)
        frame = canvas.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
        frame.save(out / f"frame_{i:05d}.png")
    print(f"generated {total} frames at {args.fps} fps in {out}")


if __name__ == "__main__":
    main()
