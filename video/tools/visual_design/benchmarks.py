"""Three mechanism benchmarks for issue #6 + render evidence generation.

Run:  python3 benchmarks.py
Writes evidence/*.mp4, evidence/*_contact.png, evidence/metrics.json and
evidence/design_plans.json (the exact DesignPlans the exporter consumed).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

from design_pipeline import Exporter, Scene, Storyboard, build_plan

HERE = Path(__file__).resolve().parent
EVIDENCE = HERE / "evidence"


def benchmark_storyboards() -> dict:
    return {
        "derivative_tangent": Storyboard(
            topic="Derivative as a moving tangent",
            scenes=[Scene(
                "tangent", "Derivative: tangent slides along f(x)=x^2",
                "derivative_tangent", 3.0,
                "tangent point slides, slope readout changes continuously",
                params={"coeff": 1.0, "x_start": -1.6, "x_end": 1.6},
                caption="Slope at each point is the derivative f'(x) = 2x")]),
        "binary_search": Storyboard(
            topic="Binary search interval halving",
            scenes=[Scene(
                "search", "Binary search: interval shrinks to the target",
                "binary_search", 3.0,
                "bracket glides and narrows, mid marker jumps each step",
                params={"target": 37},
                caption="Each step discards half of the remaining interval")]),
        "water_cycle": Storyboard(
            topic="Water cycle particle flow",
            scenes=[Scene(
                "cycle", "Water cycle: evaporation, condensation, rain",
                "water_cycle", 3.0,
                "particles rise, cloud drifts, rain falls in a loop",
                params={"particle_count": 90, "seed": 7},
                caption="Water evaporates, condenses in clouds, then rains")]),
    }


def frame_change_metrics(frames) -> dict:
    """Real measured change between consecutive sampled frames."""
    arrays = [np.asarray(f, dtype=np.int16) for f in frames]
    diffs = []
    for a, b in zip(arrays, arrays[1:]):
        delta = np.abs(a - b)
        diffs.append({
            "mean_abs_diff": round(float(delta.mean()), 4),
            "changed_pixel_fraction": round(
                float((delta.max(axis=2) > 8).mean()), 4),
        })
    return {
        "sampled_frames": len(frames),
        "pairwise": diffs,
        "min_mean_abs_diff": min(d["mean_abs_diff"] for d in diffs),
        "min_changed_pixel_fraction": min(
            d["changed_pixel_fraction"] for d in diffs),
    }


def main() -> dict:
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    exporter = Exporter()
    report, plans = {}, {}
    for name, storyboard in benchmark_storyboards().items():
        plan = build_plan(storyboard)
        plans[name] = plan.to_dict()
        mp4 = exporter.render_mp4(plan, EVIDENCE / f"{name}.mp4")
        times = [0.15, 0.9, 1.5, 2.1, 2.85]
        frames = exporter.render_frames(plan, times)
        contact = Image.new("RGB", (plan.width * 3, plan.height), "white")
        for i, idx in enumerate([0, 2, 4]):
            contact.paste(frames[idx], (i * plan.width, 0))
        contact.save(EVIDENCE / f"{name}_contact.png")
        report[name] = {
            "mp4": mp4.name, "mp4_bytes": mp4.stat().st_size,
            "duration_s": plan.duration_s, "fps": plan.fps,
            "resolution": f"{plan.width}x{plan.height}",
            "frame_change": frame_change_metrics(frames),
        }
        print(name, json.dumps(report[name]["frame_change"]))
    (EVIDENCE / "metrics.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    (EVIDENCE / "design_plans.json").write_text(
        json.dumps(plans, indent=2, ensure_ascii=False), encoding="utf-8")
    return report


if __name__ == "__main__":
    main()
