#!/usr/bin/env python3
"""Focused tests for local matting primitives and the sprite-sheet exporter."""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
import pipeline  # noqa: E402


def load_export_module():
    spec = importlib.util.spec_from_file_location("vss_export", ROOT / "python" / "export.py")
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
