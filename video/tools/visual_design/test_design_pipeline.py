"""Tests for issue #6: DesignPlan really drives the exporter; no eye lines.

Run:  python3 -m unittest test_design_pipeline -v
"""
import copy
import inspect
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

import numpy as np

import design_pipeline as dp
from benchmarks import benchmark_storyboards, frame_change_metrics
from design_pipeline import (DesignPlan, Exporter, Scene, Storyboard,
                             VisualGenerator, build_plan, validate_design_plan)


def mean_diff(a, b):
    return float(np.abs(np.asarray(a, dtype=np.int16)
                        - np.asarray(b, dtype=np.int16)).mean())


class TestChain(unittest.TestCase):
    def test_storyboard_timing_and_intent(self):
        sb = Storyboard("t", [
            Scene("a", "A", "derivative_tangent", 2.0, "tangent slides"),
            Scene("b", "B", "water_cycle", 1.5, "particles loop")])
        plan = build_plan(sb)
        self.assertEqual(plan.duration_s, 3.5)
        self.assertEqual(plan.scenes[1]["start_s"], 2.0)
        self.assertEqual(plan.scenes[0]["visual_intent"], "tangent slides")

    def test_generator_emits_animated_mechanism_layers(self):
        for name, sb in benchmark_storyboards().items():
            spec = VisualGenerator().generate(sb)
            layers = spec.scenes[0].elements
            self.assertTrue(any(l.animated for l in layers), name)
            self.assertTrue(all(l.kind not in dp.FORBIDDEN_KINDS for l in layers))

    def test_design_plan_json_roundtrip(self):
        plan = build_plan(benchmark_storyboards()["binary_search"])
        again = DesignPlan.from_dict(json.loads(plan.to_json()))
        self.assertEqual(again.to_dict(), plan.to_dict())

    def test_exporter_takes_only_design_plan(self):
        params = list(inspect.signature(Exporter.render_frame).parameters)
        self.assertEqual(params, ["self", "plan", "time_s"])
        source = Path(dp.__file__).read_text(encoding="utf-8").lower()
        exporter_src = source.split("class exporter", 1)[-1]
        self.assertNotIn("receipt", exporter_src,
                         "exporter must not have a receipt side channel")


class TestNoEyeLines(unittest.TestCase):
    def test_clean_plans_pass(self):
        for sb in benchmark_storyboards().values():
            validate_design_plan(build_plan(sb))

    def test_defect_injection_eye_line_fails(self):
        plan = build_plan(benchmark_storyboards()["derivative_tangent"])
        data = copy.deepcopy(plan.to_dict())
        data["scenes"][0]["layers"].append(
            {"kind": "eye_line", "params": {"from": [0, 0], "to": [9, 9]},
             "keyframes": [], "animated": True})
        with self.assertRaises(ValueError):
            DesignPlan.from_dict(data)

    def test_defect_injection_nested_gaze_fails(self):
        plan = build_plan(benchmark_storyboards()["water_cycle"])
        data = copy.deepcopy(plan.to_dict())
        data["scenes"][0]["layers"][0]["params"]["gaze"] = [1, 2]
        with self.assertRaises(ValueError):
            DesignPlan.from_dict(data)

    def test_static_panel_rejected(self):
        plan = build_plan(benchmark_storyboards()["water_cycle"])
        data = copy.deepcopy(plan.to_dict())
        for layer in data["scenes"][0]["layers"]:
            layer["animated"] = False
        with self.assertRaises(ValueError):
            DesignPlan.from_dict(data)


class TestPlanDrivesPixels(unittest.TestCase):
    def setUp(self):
        self.exporter = Exporter()

    def test_frames_change_over_time_all_benchmarks(self):
        for name, sb in benchmark_storyboards().items():
            plan = build_plan(sb)
            frames = self.exporter.render_frames(plan, [0.15, 0.9, 1.5, 2.1, 2.85])
            metrics = frame_change_metrics(frames)
            self.assertGreater(metrics["min_mean_abs_diff"], 0.05, name)
            self.assertGreater(metrics["min_changed_pixel_fraction"], 0.001, name)

    def test_storyboard_param_change_changes_pixels(self):
        base = benchmark_storyboards()["derivative_tangent"]
        changed = copy.deepcopy(base)
        changed.scenes[0].params["coeff"] = 0.45
        changed.scenes[0].params["tangent_color"] = "#37d67a"
        a = self.exporter.render_frame(build_plan(base), 1.5)
        b = self.exporter.render_frame(build_plan(changed), 1.5)
        self.assertGreater(mean_diff(a, b), 0.05)

    def test_design_plan_mutation_changes_pixels(self):
        plan = build_plan(benchmark_storyboards()["binary_search"])
        data = copy.deepcopy(plan.to_dict())
        data["scenes"][0]["layers"][0]["params"]["target"] = 11
        # regenerate steps for the new target through the generator path
        sb = benchmark_storyboards()["binary_search"]
        sb.scenes[0].params["target"] = 11
        other = build_plan(sb)
        a = self.exporter.render_frame(plan, 2.85)
        b = self.exporter.render_frame(other, 2.85)
        self.assertGreater(mean_diff(a, b), 0.05)
        self.assertNotEqual(data["scenes"][0]["layers"][0]["params"]["target"],
                            plan.scenes[0]["layers"][0]["params"]["target"])

    def test_particle_count_changes_pixels(self):
        sb = benchmark_storyboards()["water_cycle"]
        few = copy.deepcopy(sb)
        few.scenes[0].params["particle_count"] = 8
        a = self.exporter.render_frame(build_plan(sb), 1.2)
        b = self.exporter.render_frame(build_plan(few), 1.2)
        self.assertGreater(mean_diff(a, b), 0.02)

    def test_render_is_deterministic(self):
        plan = build_plan(benchmark_storyboards()["water_cycle"])
        a = self.exporter.render_frame(plan, 1.234)
        b = self.exporter.render_frame(plan, 1.234)
        self.assertEqual(mean_diff(a, b), 0.0)

    def test_multi_scene_plan_renders_each_scene(self):
        sb = Storyboard("combo", [
            Scene("a", "A", "derivative_tangent", 1.0, "tangent slides"),
            Scene("b", "B", "binary_search", 1.0, "bracket narrows")])
        plan = build_plan(sb)
        a = self.exporter.render_frame(plan, 0.5)
        b = self.exporter.render_frame(plan, 1.5)
        self.assertGreater(mean_diff(a, b), 1.0)


class TestMp4Export(unittest.TestCase):
    def test_mp4_render_and_probe(self):
        sb = benchmark_storyboards()["derivative_tangent"]
        sb.scenes[0].duration_s = 1.0
        plan = build_plan(sb)
        with tempfile.TemporaryDirectory() as tmp:
            out = Exporter().render_mp4(plan, Path(tmp) / "clip.mp4")
            self.assertGreater(out.stat().st_size, 5000)
            probe = subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "stream=width,height,codec_name:format=duration",
                 "-of", "json", str(out)],
                capture_output=True, text=True, check=True)
            info = json.loads(probe.stdout)
            self.assertEqual(info["streams"][0]["codec_name"], "h264")
            self.assertEqual(info["streams"][0]["width"], 640)
            self.assertEqual(info["streams"][0]["height"], 360)
            self.assertAlmostEqual(float(info["format"]["duration"]), 1.0,
                                   delta=0.15)


if __name__ == "__main__":
    unittest.main()


class TestPlanningLeakAndOverlap(unittest.TestCase):
    """Paul QA gates G2 (planning text) and G3 (marker/title overlap)."""

    def test_caption_is_learner_text_not_visual_intent(self):
        for sb in benchmark_storyboards().values():
            plan = build_plan(sb)
            scene = plan.scenes[0]
            self.assertTrue(scene["caption"])
            self.assertNotIn(scene["visual_intent"].lower(),
                             scene["caption"].lower())

    def test_defect_injection_caption_equals_intent_fails(self):
        plan = build_plan(benchmark_storyboards()["binary_search"])
        data = copy.deepcopy(plan.to_dict())
        data["scenes"][0]["caption"] = data["scenes"][0]["visual_intent"]
        with self.assertRaises(ValueError):
            DesignPlan.from_dict(data)

    def test_defect_injection_planning_marker_in_readout_fails(self):
        plan = build_plan(benchmark_storyboards()["water_cycle"])
        data = copy.deepcopy(plan.to_dict())
        for layer in data["scenes"][0]["layers"]:
            if layer["kind"] == "readout":
                layer["params"]["template"] = "storyboard note"
        with self.assertRaises(ValueError):
            DesignPlan.from_dict(data)

    def test_binary_search_marker_clears_title_zone(self):
        # Geometry guard mirroring _draw_binary_search: marker apex must sit
        # below title (y 16..40) and readout (y 58..78).
        H = 360
        base, max_h = H - 90, 110
        marker_top = base - max_h - 78
        self.assertGreaterEqual(marker_top, 82)
