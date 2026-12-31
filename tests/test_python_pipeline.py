#!/usr/bin/env python3
"""Focused tests for local matting primitives and the sprite-sheet exporter."""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import math
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
import pipeline  # noqa: E402


def load_export_module():
    spec = importlib.util.spec_from_file_location("vss_export", ROOT / "python" / "export.py")
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def load_tracker_module():
    spec = importlib.util.spec_from_file_location("vss_tracker", ROOT / "python" / "tracker.py")
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def green_frame(square_x: int, size: int = 64) -> np.ndarray:
    frame = np.zeros((size, size, 3), dtype=np.uint8)
    frame[:, :] = (0, 177, 64)
    frame[20:44, square_x:square_x + 16] = (242, 147, 66)
    frame[24:40, square_x + 4:square_x + 12] = (255, 234, 196)
    return frame


class MattingTests(unittest.TestCase):
    def test_chroma_removes_background_and_reports_metrics(self):
        rgb = green_frame(22)
        alpha = pipeline.alpha_chroma(rgb, (0, 177, 64), 0.2, False)
        self.assertLess(float(alpha[2, 2]), 0.01)
        self.assertGreater(float(alpha[32, 28]), 0.95)
        metrics = pipeline.frame_metrics(alpha, rgb, None, "chroma")
        self.assertEqual(len(metrics["sig"]), 256)
        self.assertAlmostEqual(metrics["coverage"], (16 * 24) / (64 * 64), delta=0.02)
        self.assertGreater(metrics["bbox"][2], 0.2)

    def test_static_background_ignores_lingering_character(self):
        with tempfile.TemporaryDirectory() as tmp:
            files = []
            # Character stays over the right side in most frames, exposing the
            # background there only in the first two samples.
            positions = [42, 42, 22, 14, 22, 42, 42, 42]
            for index, x in enumerate(positions):
                path = Path(tmp) / f"f_{index:04d}.png"
                Image.fromarray(green_frame(x), "RGB").save(path)
                files.append(path)
            background = pipeline.estimate_background(files, (0, 177, 64))
            self.assertLess(int(np.abs(background[32, 48].astype(int) - np.array([0, 177, 64])).max()), 12)
            alpha = pipeline.alpha_static(green_frame(12), background, 0.2, False)
            self.assertLess(float(alpha[2, 2]), 0.05)
            self.assertGreater(float(alpha[32, 20]), 0.9)

    def test_grabcut_separates_simple_foreground(self):
        if not pipeline.HAS_CV2:
            self.skipTest("OpenCV is not installed")
        rgb = green_frame(22)
        alpha = pipeline.alpha_grabcut(rgb, False)
        self.assertLess(float(alpha[2, 2]), 0.15)
        self.assertGreater(float(alpha[32, 28]), 0.8)

    def test_grabcut_keeps_skin_like_colour_inside_a_dark_outline(self):
        if not pipeline.HAS_CV2:
            self.skipTest("OpenCV is not installed")
        rgb = np.empty((96, 96, 3), dtype=np.uint8)
        rgb[:, :] = (228, 224, 235)
        rgb[20:76, 20:76] = (54, 48, 102)
        # Close to the pale backdrop, but enclosed by the character outline.
        rgb[32:64, 32:64] = (250, 231, 236)
        alpha = pipeline.alpha_grabcut(rgb, False)
        self.assertLess(float(alpha[2, 2]), 0.15)
        self.assertGreater(float(alpha[22, 22]), 0.8)
        self.assertGreater(float(alpha[48, 48]), 0.8)

    def test_enclosed_nonbackground_holes_are_restored_but_background_gaps_stay_open(self):
        background = np.array([228, 224, 235], dtype=np.float32)
        rgb = np.empty((32, 32, 3), dtype=np.uint8)
        rgb[:, :] = background.astype(np.uint8)
        foreground = np.zeros((32, 32), dtype=np.float32)
        foreground[5:27, 5:27] = 1.0
        rgb[9:15, 9:15] = (250, 231, 236)
        foreground[9:15, 9:15] = 0.0
        rgb[19:24, 19:24] = background.astype(np.uint8)
        foreground[19:24, 19:24] = 0.0
        restored = pipeline.restore_enclosed_foreground(foreground, rgb, background)
        self.assertGreater(float(restored[9:15, 9:15].min()), 0.99)
        self.assertLess(float(restored[19:24, 19:24].max()), 0.01)


class ExporterTests(unittest.TestCase):
    def test_exported_state_layout_and_aseprite_json(self):
        exporter = load_export_module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            project_dir = root / "project"
            cut_dir = project_dir / "frames" / "cut"
            cut_dir.mkdir(parents=True)
            width = height = 48
            frames = []
            for index in range(4):
                rgba = np.zeros((height, width, 4), dtype=np.uint8)
                rgba[14:30, 14 + index * 2:26 + index * 2] = (242, 147, 66, 255)
                Image.fromarray(rgba, "RGBA").save(cut_dir / f"{index:06d}.png")
                frames.append(
                    {
                        "index": index,
                        "time": index / 8,
                        "file": f"frames/cut/{index:06d}.png",
                        "raw": f"frames/raw/f_{index:04d}.png",
                        "thumb": f"thumbs/cut/{index:06d}.png",
                        "coverage": 0.1,
                        "bbox": [(14 + index * 2) / width, 14 / height, 12 / width, 16 / height],
                        "centroid": [(20 + index * 2) / width, 22 / height],
                        "sig": [0.1] * 256,
                        "keyframe": index in (0, 1, 2, 3),
                        "motion": 0.1,
                    }
                )
            project = {
                "id": "prj_0123456789ab",
                "name": "unit-demo",
                "source": {"originalName": "demo.mp4", "duration": 0.5, "width": 96, "height": 96, "fps": 24},
                "analysis": {
                    "fps": 8.0,
                    "frameCount": 4,
                    "width": width,
                    "height": height,
                    "matteUsed": "chroma",
                    "frames": frames,
                    "states": [
                        {"id": "st_1", "name": "待机", "preset": "idle", "color": "#5b8ff9", "start": 0, "end": 1, "fps": 8, "loop": True},
                        {"id": "st_2", "name": "攻击", "preset": "attack", "color": "#ef7a4d", "start": 2, "end": 3, "fps": 6, "loop": False},
                    ],
                },
            }
            job = {"project": project, "config": {"keyOnly": True, "trimMode": "state", "padding": 2, "columns": 0}}
            job_path = root / "job.json"
            job_path.write_text(json.dumps(job, ensure_ascii=False), encoding="utf-8")
            out = root / "out"
            original_argv = sys.argv
            try:
                sys.argv = ["export.py", "--project", str(project_dir), "--job", str(job_path), "--out", str(out)]
                with contextlib.redirect_stdout(io.StringIO()):
                    code = exporter.main()
            finally:
                sys.argv = original_argv
            self.assertEqual(code, 0)
            atlas = json.loads((out / "atlas.json").read_text(encoding="utf-8"))
            self.assertEqual(atlas["totalFrames"], 4)
            self.assertEqual([state["key"] for state in atlas["states"]], ["01_idle", "02_attack"])
            for state in atlas["states"]:
                self.assertEqual(state["frameCount"], 2)
                sheet = Image.open(out / state["sheet"]["file"])
                self.assertEqual(sheet.mode, "RGBA")
                self.assertEqual(sheet.getchannel("A").getextrema(), (0, 255))
                self.assertEqual(sheet.size, (state["sheet"]["width"], state["sheet"]["height"]))
                state_json = json.loads((out / state["json"]).read_text(encoding="utf-8"))
                self.assertEqual(len(state_json["frames"]), 2)
                self.assertEqual(state_json["meta"]["frameTags"][0]["to"], 1)
                self.assertEqual(state_json["meta"]["image"], f"{state['key']}.png")
                self.assertEqual(state_json["meta"]["state"]["fps"], state["fps"])
                first = next(iter(state_json["frames"].values()))
                self.assertEqual(first["frame"]["w"], state["cell"]["width"])
            attack = atlas["states"][1]
            self.assertFalse(attack["loop"])
            self.assertEqual(attack["fps"], 6.0)
            self.assertEqual(attack["frames"][0]["sourceFrame"], 2)
            self.assertEqual(attack["frames"][1]["sourceFrame"], 3)
            self.assertTrue((out / "README.txt").is_file())


class TrackerTests(unittest.TestCase):
    def test_tracks_moving_element_across_consecutive_frames(self):
        if not pipeline.HAS_CV2:
            self.skipTest("OpenCV is not installed")
        tracker = load_tracker_module()
        with tempfile.TemporaryDirectory() as tmp:
            cut_dir = Path(tmp) / "frames" / "cut"
            cut_dir.mkdir(parents=True)
            width, height = 160, 100
            positions = []
            for index in range(12):
                rgba = np.zeros((height, width, 4), dtype=np.uint8)
                rgba[..., :3] = (228, 224, 235)
                x, y = 30 + index * 4, 30 + index * 2
                rgba[y:y + 20, x:x + 20, :3] = (242, 147, 66)
                rgba[y:y + 20, x:x + 20, 3] = 255
                rgba[y:y + 20, x:x + 2, :3] = (54, 48, 102)
                Image.fromarray(rgba, "RGBA").save(cut_dir / f"{index:06d}.png")
                positions.append((x + 10, y + 10))
            selection = {"x": 28 / width, "y": 28 / height, "w": 24 / width, "h": 24 / height}
            with contextlib.redirect_stdout(io.StringIO()):
                result = tracker.track_project(Path(tmp), 0, 11, selection, 8.0)
            points = result["points"]
            self.assertEqual(len(points), 12)
            for point, (expected_x, expected_y) in zip(points, positions):
                self.assertAlmostEqual(point["x"] * width, expected_x, delta=2.5)
                self.assertAlmostEqual(point["y"] * height, expected_y, delta=2.5)
            self.assertGreater(result["stats"]["averageConfidence"], 0.75)
            self.assertAlmostEqual(points[-1]["t"], 11 / 8.0, places=4)

    def test_optical_flow_follows_moving_hand_instead_of_nearby_static_face_detail(self):
        if not pipeline.HAS_CV2:
            self.skipTest("OpenCV is not installed")
        tracker = load_tracker_module()
        width, height = 160, 100
        frames = []
        truth = []
        for index in range(12):
            image = Image.new("RGBA", (width, height), (228, 224, 235, 255))
            draw = ImageDraw.Draw(image)
            # A static, high-contrast face-like patch adjacent to the hand.
            for yy in range(26, 48, 6):
                for xx in range(32, 50, 6):
                    colour = (240, 220, 230, 255) if (xx // 6 + yy // 6) % 2 else (80, 70, 120, 255)
                    draw.rectangle((xx, yy, xx + 4, yy + 4), fill=colour)
            x, y = 40 + index * 5, 48 + index * 2
            draw.rectangle((x, y, x + 24, y + 20), fill=(60, 52, 110, 255))
            for stripe in range(4):
                draw.rectangle((x + 3 + stripe * 5, y + 4, x + 5 + stripe * 5, y + 15),
                               fill=(130 + stripe * 15, 118 + stripe * 10, 175 + stripe * 8, 255))
            draw.rectangle((x + 2, y + 2, x + 8, y + 8), fill=(235, 154, 180, 255))
            frames.append(np.asarray(image))
            truth.append((x + 12, y + 10))
        selection = {"x": 37 / width, "y": 45 / height, "w": 30 / width, "h": 26 / height}
        result = tracker.track_frames(frames, selection, 8.0)
        errors = [
            math.hypot(point["x"] * width - expected[0], point["y"] * height - expected[1])
            for point, expected in zip(result["points"], truth)
        ]
        self.assertLess(max(errors), 1.5)
        self.assertGreater(result["stats"]["displacementPx"], 50)


if __name__ == "__main__":
    unittest.main(verbosity=2)
