"""Issue #6 (MathBits Visual lane): Storyboard -> VisualGenerator -> DesignPlan -> Exporter.

Design intent
-------------
Previously the Storyboard / VisualGenerator agents mainly wrote a receipt that
the pipeline ignored.  Here their output *is* the pipeline input:

    Storyboard(topic, scenes=[Scene(mechanism, params, timing, intent), ...])
        -> VisualGenerator().generate(storyboard)      # VisualSpec
        -> DesignPlan.from_visual_spec(spec)           # JSON-serialisable plan
        -> Exporter().render_frame(plan, t) / render_mp4(plan, path)

The exporter accepts a DesignPlan and nothing else; there is no side channel.
Changing a storyboard parameter changes the DesignPlan, which changes the
rendered pixels (proven by tests in test_design_pipeline.py).

Visual principles (Abigail): no eye/gaze lines, mechanism-first imagery,
continuously changing animated frames, no static panels.  ``validate_design_plan``
enforces the no-eye-line rule and rejects scenes without animated change.

Local/free only: Pillow + numpy for frames, ffmpeg (already on the machine)
for MP4 muxing.  No paid APIs, no new framework, renderer not replaced.
"""
from __future__ import annotations

import json
import math
import subprocess
from dataclasses import dataclass, field, asdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FORBIDDEN_KINDS = {
    "eye", "eye_line", "eyeline", "gaze", "gaze_line", "gaze_arrow",
    "sight_line", "sightline", "look_at", "lookat", "pupil", "iris",
}
MECHANISMS = {"derivative_tangent", "binary_search", "water_cycle"}

_FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def _font(size: int):
    for path in _FONT_CANDIDATES:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


# --------------------------------------------------------------------------- #
# 1. Storyboard
# --------------------------------------------------------------------------- #
@dataclass
class Scene:
    scene_id: str
    title: str
    mechanism: str               # one of MECHANISMS
    duration_s: float
    visual_intent: str           # what the moving image must show
    params: dict = field(default_factory=dict)
    narration: str = ""
    caption: str = ""            # learner-facing caption; NEVER visual_intent

    def validate(self) -> None:
        if self.mechanism not in MECHANISMS:
            raise ValueError(f"unknown mechanism {self.mechanism!r}")
        if self.duration_s <= 0:
            raise ValueError("scene duration must be positive")
        if not self.visual_intent.strip():
            raise ValueError("scene needs a visual_intent")


@dataclass
class Storyboard:
    topic: str
    scenes: list
    width: int = 640
    height: int = 360
    fps: int = 24
    background: str = "#0e1626"

    @property
    def duration_s(self) -> float:
        return sum(s.duration_s for s in self.scenes)

    def validate(self) -> None:
        if not self.scenes:
            raise ValueError("storyboard needs at least one scene")
        ids = [s.scene_id for s in self.scenes]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate scene_id")
        for scene in self.scenes:
            scene.validate()


# --------------------------------------------------------------------------- #
# 2. VisualGenerator: storyboard -> visual spec (animated elements)
# --------------------------------------------------------------------------- #
@dataclass
class VisualElement:
    kind: str
    params: dict = field(default_factory=dict)
    keyframes: list = field(default_factory=list)  # [{t: 0..1, ...values}]
    animated: bool = False


@dataclass
class VisualScene:
    scene_id: str
    title: str
    mechanism: str
    start_s: float
    duration_s: float
    visual_intent: str
    caption: str = ""
    elements: list = field(default_factory=list)


@dataclass
class VisualSpec:
    topic: str
    width: int
    height: int
    fps: int
    background: str
    scenes: list = field(default_factory=list)


def _binary_search_steps(values, target):
    lo, hi, steps = 0, len(values) - 1, []
    while lo <= hi:
        mid = (lo + hi) // 2
        steps.append({"lo": lo, "hi": hi, "mid": mid})
        if values[mid] == target:
            break
        if values[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return steps


class VisualGenerator:
    """Turns storyboard scenes into concrete animated visual elements.

    The generator only ever emits mechanism elements (curves, tangents,
    search brackets, particles, labels).  It has no eye/gaze element type.
    """

    def generate(self, storyboard: Storyboard) -> VisualSpec:
        storyboard.validate()
        scenes, clock = [], 0.0
        for scene in storyboard.scenes:
            elements = self._elements_for(scene)
            scenes.append(VisualScene(
                scene_id=scene.scene_id, title=scene.title,
                mechanism=scene.mechanism, start_s=clock,
                duration_s=scene.duration_s,
                visual_intent=scene.visual_intent,
                caption=scene.caption or scene.narration, elements=elements))
            clock += scene.duration_s
        return VisualSpec(storyboard.topic, storyboard.width, storyboard.height,
                          storyboard.fps, storyboard.background, scenes)

    def _elements_for(self, scene: Scene) -> list:
        p = dict(scene.params)
        if scene.mechanism == "derivative_tangent":
            coeff = float(p.get("coeff", 1.0))
            x0, x1 = float(p.get("x_start", -1.6)), float(p.get("x_end", 1.6))
            frames = []
            for i in range(25):                      # sampled motion track
                u = i / 24
                x = x0 + (x1 - x0) * u
                frames.append({"t": u, "x": x, "y": coeff * x * x,
                               "slope": 2 * coeff * x})
            return [
                VisualElement("axes", {"x_range": [-2, 2], "y_range": [0, 3]}),
                VisualElement("function_curve",
                              {"coeff": coeff, "color": p.get("curve_color", "#4cc3ff")}),
                VisualElement("moving_tangent",
                              {"color": p.get("tangent_color", "#ffb020")},
                              keyframes=frames, animated=True),
                VisualElement("readout", {"template": "x={x:+.2f}  f'(x)={slope:+.2f}"},
                              animated=True),
            ]
        if scene.mechanism == "binary_search":
            values = list(p.get("values", [3, 7, 11, 14, 18, 21, 25, 29, 33,
                                           37, 41, 45, 49, 53, 57]))
            target = p.get("target", 37)
            steps = _binary_search_steps(values, target)
            if steps and values[steps[-1]["mid"]] == target:
                found = steps[-1]["mid"]
                steps = steps + [{"lo": found, "hi": found, "mid": found}]
            frames = []
            for i, step in enumerate(steps):         # bracket glides step->step
                frames.append({"t": i / max(1, len(steps) - 1) if len(steps) > 1 else 0.0,
                               **step})
            return [
                VisualElement("search_array",
                              {"values": values, "target": target,
                               "color": p.get("bar_color", "#4cc3ff"),
                               "found_color": p.get("found_color", "#37d67a")},
                              keyframes=frames, animated=True),
                VisualElement("readout",
                              {"template": "target={target}  lo={lo} mid={mid} hi={hi}"},
                              animated=True),
            ]
        if scene.mechanism == "water_cycle":
            count = int(p.get("particle_count", 90))
            seed = int(p.get("seed", 7))
            particles = []
            for i in range(count):                   # deterministic phases
                particles.append({
                    "phase": ((i * 37 + seed * 11) % 100) / 100.0,
                    "lane": ((i * 53 + seed * 7) % 100) / 100.0,
                    "size": 2 + (i % 3),
                })
            return [
                VisualElement("scenery", {"sun_color": p.get("sun_color", "#ffd23f")}),
                VisualElement("particle_system",
                              {"particles": particles,
                               "color": p.get("particle_color", "#7fd4ff")},
                              keyframes=[{"t": 0.0, "cycle": 0.0},
                                         {"t": 1.0, "cycle": 1.0}],
                              animated=True),
                VisualElement("readout", {"template": "evaporation -> condensation -> rain"},
                              animated=False),
            ]
        raise ValueError(scene.mechanism)  # pragma: no cover


# --------------------------------------------------------------------------- #
# 3. DesignPlan: the single structure the exporter consumes
# --------------------------------------------------------------------------- #
@dataclass
class DesignPlan:
    topic: str
    width: int
    height: int
    fps: int
    background: str
    scenes: list = field(default_factory=list)   # list of plain dicts

    @classmethod
    def from_visual_spec(cls, spec: VisualSpec) -> "DesignPlan":
        scenes = []
        for scene in spec.scenes:
            scenes.append({
                "scene_id": scene.scene_id, "title": scene.title,
                "mechanism": scene.mechanism, "start_s": scene.start_s,
                "duration_s": scene.duration_s,
                "visual_intent": scene.visual_intent,
                "caption": scene.caption,
                "layers": [asdict(e) for e in scene.elements],
            })
        plan = cls(spec.topic, spec.width, spec.height, spec.fps,
                   spec.background, scenes)
        validate_design_plan(plan)
        return plan

    @property
    def duration_s(self) -> float:
        return sum(s["duration_s"] for s in self.scenes)

    def to_dict(self) -> dict:
        return asdict(self)

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), ensure_ascii=False, indent=2)

    @classmethod
    def from_dict(cls, data: dict) -> "DesignPlan":
        plan = cls(data["topic"], data["width"], data["height"], data["fps"],
                   data["background"], data["scenes"])
        validate_design_plan(plan)
        return plan


def _walk_strings(node):
    if isinstance(node, dict):
        for key, value in node.items():
            yield str(key)
            yield from _walk_strings(value)
    elif isinstance(node, (list, tuple)):
        for value in node:
            yield from _walk_strings(value)
    elif isinstance(node, str):
        yield node


def validate_design_plan(plan: DesignPlan) -> None:
    """Reject eye/gaze elements anywhere in the plan; reject static scenes."""
    for text in _walk_strings(plan.to_dict()):
        token = text.strip().lower().replace("-", "_").replace(" ", "_")
        if token in FORBIDDEN_KINDS:
            raise ValueError(f"forbidden eye/gaze element in DesignPlan: {text!r}")
    if not plan.scenes:
        raise ValueError("DesignPlan has no scenes")
    # G2 hard gate: planning/meta text must never reach the learner frame.
    # visual_intent stays plan metadata; rendered text (title/caption/readout)
    # containing it, or planning markers, is rejected.
    planning_markers = ("visual_intent", "receipt", "storyboard",
                        "than bai", "thân bài", "planning")
    for scene in plan.scenes:
        intent = str(scene.get("visual_intent", "")).strip().lower()
        rendered = [str(scene.get("title", "")), str(scene.get("caption", ""))]
        for layer in scene.get("layers", []):
            template = (layer.get("params") or {}).get("template")
            if template:
                rendered.append(str(template))
        for text in rendered:
            low = text.strip().lower()
            if intent and intent in low:
                raise ValueError(
                    f"planning text leak in scene {scene['scene_id']!r}: "
                    "visual_intent must not be rendered")
            if any(marker in low for marker in planning_markers):
                raise ValueError(
                    f"planning marker in rendered text of scene "
                    f"{scene['scene_id']!r}: {text!r}")
    for scene in plan.scenes:
        animated = [l for l in scene["layers"] if l.get("animated")]
        if not animated:
            raise ValueError(f"scene {scene['scene_id']!r} is a static panel: "
                             "no animated layer")
        moving = False
        for layer in animated:
            frames = layer.get("keyframes") or []
            if len(frames) >= 2:
                first = {k: v for k, v in frames[0].items() if k != "t"}
                last = {k: v for k, v in frames[-1].items() if k != "t"}
                if first != last:
                    moving = True
            if layer["kind"] == "readout":
                moving = True
        if not moving:
            raise ValueError(f"scene {scene['scene_id']!r} has no changing "
                             "animated values")


# --------------------------------------------------------------------------- #
# 4. Exporter: renders ONLY from a DesignPlan
# --------------------------------------------------------------------------- #
def _lerp(a, b, u):
    return a + (b - a) * u


def _sample_keyframes(frames, u):
    """Interpolate numeric keyframe values at normalised time u in [0,1]."""
    if not frames:
        return {}
    if u <= frames[0]["t"]:
        return dict(frames[0])
    if u >= frames[-1]["t"]:
        return dict(frames[-1])
    for a, b in zip(frames, frames[1:]):
        if a["t"] <= u <= b["t"]:
            span = max(1e-9, b["t"] - a["t"])
            k = (u - a["t"]) / span
            out = {"t": u}
            for key in a:
                if key == "t":
                    continue
                if isinstance(a[key], (int, float)) and isinstance(b.get(key), (int, float)):
                    out[key] = _lerp(a[key], b[key], k)
                else:
                    out[key] = a[key]
            return out
    return dict(frames[-1])  # pragma: no cover


class Exporter:
    """Renders frames/MP4 strictly from a DesignPlan (no other input)."""

    def render_frame(self, plan: DesignPlan, time_s: float) -> Image.Image:
        validate_design_plan(plan)
        t = min(max(time_s, 0.0), max(0.0, plan.duration_s - 1e-6))
        scene = plan.scenes[-1]
        for candidate in plan.scenes:
            if candidate["start_s"] <= t < candidate["start_s"] + candidate["duration_s"]:
                scene = candidate
                break
        u = (t - scene["start_s"]) / scene["duration_s"]
        img = Image.new("RGB", (plan.width, plan.height), plan.background)
        draw = ImageDraw.Draw(img)
        draw.text((24, 16), scene["title"], font=_font(24), fill="#f2f6ff")
        caption = str(scene.get("caption", "")).strip()
        if caption:
            draw.text((24, plan.height - 34), caption,
                      font=_font(15), fill="#dbe7ff")
        layers = {l["kind"]: l for l in scene["layers"]}
        mech = scene["mechanism"]
        if mech == "derivative_tangent":
            self._draw_derivative(draw, plan, layers, u)
        elif mech == "binary_search":
            self._draw_binary_search(draw, plan, layers, u)
        elif mech == "water_cycle":
            self._draw_water_cycle(draw, plan, layers, u)
        # progress bar: guarantees visible change every frame
        draw.rectangle([24, plan.height - 12,
                        24 + (plan.width - 48) * u, plan.height - 7],
                       fill="#4cc3ff")
        return img

    # -- mechanism painters: every value comes from the plan's layers ------ #
    def _draw_derivative(self, draw, plan, layers, u):
        W, H = plan.width, plan.height
        left, right, top, bottom = 70, W - 40, 70, H - 70
        def px(x): return left + (x + 2) / 4 * (right - left)
        def py(y): return bottom - y / 3 * (bottom - top)
        draw.line([left, py(0), right, py(0)], fill="#5a6f8f", width=2)
        draw.line([px(0), top, px(0), bottom], fill="#5a6f8f", width=2)
        coeff = layers["function_curve"]["params"]["coeff"]
        pts = [(px(x / 50), py(coeff * (x / 50) ** 2)) for x in range(-85, 86)]
        draw.line(pts, fill=layers["function_curve"]["params"]["color"], width=4)
        state = _sample_keyframes(layers["moving_tangent"]["keyframes"], u)
        x, y, slope = state["x"], state["y"], state["slope"]
        dx = 0.65
        y_a = min(3.0, max(0.0, y - slope * dx))
        y_b = min(3.0, max(0.0, y + slope * dx))
        draw.line([px(x - dx), py(y_a), px(x + dx), py(y_b)],
                  fill=layers["moving_tangent"]["params"]["color"], width=4)
        draw.ellipse([px(x) - 8, py(y) - 8, px(x) + 8, py(y) + 8], fill="#ffffff")
        draw.line([px(x), py(y), px(x), py(0)], fill="#8fa8c8", width=2)
        text = layers["readout"]["params"]["template"].format(x=x, slope=slope)
        draw.text((left, top - 6), text, font=_font(20), fill="#ffd9a0")

    def _draw_binary_search(self, draw, plan, layers, u):
        W, H = plan.width, plan.height
        layer = layers["search_array"]
        values, target = layer["params"]["values"], layer["params"]["target"]
        state = _sample_keyframes(layer["keyframes"], u)
        lo, hi, mid = state["lo"], state["hi"], state["mid"]
        n = len(values)
        margin, gap = 40, 6
        bw = (W - 2 * margin - gap * (n - 1)) / n
        base, max_h = H - 90, 110  # G3: marker top >= 82, clear of title/readout
        vmax = max(values)
        for i, v in enumerate(values):
            x0 = margin + i * (bw + gap)
            h = 30 + (v / vmax) * max_h
            in_range = lo - 0.5 <= i <= hi + 0.5
            found = v == target and abs(mid - i) < 0.5 and u > 0.92
            color = (layer["params"]["found_color"] if found else
                     layer["params"]["color"] if in_range else "#33415c")
            draw.rectangle([x0, base - h, x0 + bw, base], fill=color)
            draw.text((x0 + 2, base + 8), str(v), font=_font(13), fill="#dbe7ff")
        def cx(i): return margin + i * (bw + gap) + bw / 2
        draw.rectangle([cx(lo) - bw / 2 - 3, base - max_h - 46,
                        cx(hi) + bw / 2 + 3, base + 30],
                       outline="#ffb020", width=3)
        draw.polygon([(cx(mid), base - max_h - 58),
                      (cx(mid) - 9, base - max_h - 78),
                      (cx(mid) + 9, base - max_h - 78)], fill="#ffb020")
        text = layers["readout"]["params"]["template"].format(
            target=target, lo=round(lo), mid=round(mid), hi=round(hi))
        draw.text((margin, 58), text, font=_font(20), fill="#ffd9a0")

    def _draw_water_cycle(self, draw, plan, layers, u):
        W, H = plan.width, plan.height
        sun = layers["scenery"]["params"]["sun_color"]
        draw.ellipse([W - 120, 40, W - 50, 110], fill=sun)
        draw.polygon([(40, H - 70), (200, 130), (360, H - 70)], fill="#2c4a6e")
        draw.rectangle([0, H - 70, W, H - 44], fill="#14507e")
        cloud_x = 120 + 260 * (0.5 + 0.5 * math.sin(u * 2 * math.pi))
        for dx, dy, r in [(0, 0, 34), (38, -12, 42), (80, 0, 34)]:
            draw.ellipse([cloud_x + dx - r, 112 + dy - r // 2,
                          cloud_x + dx + r, 112 + dy + r // 2], fill="#cfe3f5")
        layer = layers["particle_system"]
        color = layer["params"]["color"]
        for p in layer["params"]["particles"]:
            cycle = (u + p["phase"]) % 1.0
            if cycle < 0.5:      # evaporation: rise from sea toward cloud
                k = cycle / 0.5
                x = 430 + p["lane"] * 150 - 180 * k + 14 * math.sin(
                    (k + p["phase"]) * 6.28)
                y = (H - 80) - k * (H - 215)
            else:                # rain: fall from cloud to ground/sea
                k = (cycle - 0.5) / 0.5
                x = cloud_x + p["lane"] * 110 + 8 * math.sin(
                    (k + p["phase"]) * 6.28)
                y = 132 + k * (H - 212)
            r = p["size"]
            draw.ellipse([x - r, y - r, x + r, y + r], fill=color)
        draw.text((40, 58), layers["readout"]["params"]["template"],
                  font=_font(17), fill="#ffd9a0")

    # -- outputs ------------------------------------------------------------ #
    def render_frames(self, plan: DesignPlan, times) -> list:
        return [self.render_frame(plan, t) for t in times]

    def render_mp4(self, plan: DesignPlan, path) -> Path:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        total = max(1, int(round(plan.duration_s * plan.fps)))
        cmd = ["ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
               "-s", f"{plan.width}x{plan.height}", "-r", str(plan.fps),
               "-i", "-", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p",
               "-movflags", "+faststart", str(path)]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE,
                                stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        try:
            for i in range(total):
                frame = self.render_frame(plan, i / plan.fps)
                proc.stdin.write(frame.tobytes())
            proc.stdin.close()
        except BrokenPipeError:  # pragma: no cover
            pass
        err = proc.stderr.read().decode("utf-8", "replace")
        proc.stderr.close()
        if proc.wait() != 0:
            raise RuntimeError(f"ffmpeg failed: {err[-500:]}")
        return path


def build_plan(storyboard: Storyboard) -> DesignPlan:
    """Full chain in one call: Storyboard -> VisualGenerator -> DesignPlan."""
    return DesignPlan.from_visual_spec(VisualGenerator().generate(storyboard))
