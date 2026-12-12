"""
Viral Visual Atoms — generate → slice → animate (free/local).

Owner of vivid TikTok STEM motion primitives for MathBits M8.9/M8.11.
Pipeline (recursive improvement surface for Skill 15 singularity target
`viral_visual_atoms_engage`):

  1. generate_seed_image  — procedural RGB seed (no paid API)
  2. slice_into_atoms     — cut seed into a grid of tiles
  3. compose_atoms_frame  — animate tiles (assemble / cascade / orbit)

Honesty: this is generative motion graphics, not photoreal stock footage.
Scientific labels still come from curated cards / diagrams — atoms add
visual hook energy without inventing formulas.
"""
from __future__ import annotations

import math
from typing import List, Sequence, Tuple

import numpy as np
from PIL import Image, ImageDraw

Accent = Tuple[int, int, int]


def _clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else 1.0 if x > 1.0 else x


def ease_out_cubic(t: float) -> float:
    u = 1.0 - _clamp01(t)
    return 1.0 - u * u * u


def generate_seed_image(
    w: int,
    h: int,
    seed: int,
    accent: Accent,
    accent2: Accent,
) -> Image.Image:
    """Procedural vivid seed image (local, $0)."""
    w = max(32, int(w))
    h = max(32, int(h))
    rng = np.random.default_rng((seed * 2654435761) & 0xFFFFFFFF)
    ys = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    xs = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    # Multi-scale plasma / nebula field keyed by seed phase
    ph = (seed % 97) * 0.17
    field = (
        0.45 * np.sin((xs * 6.2 + ys * 3.1 + ph) * math.pi)
        + 0.30 * np.cos((xs * 11.0 - ys * 8.5 - ph * 0.7) * math.pi)
        + 0.25 * np.sin(((xs - 0.5) ** 2 + (ys - 0.4) ** 2) * 18.0 - ph)
    )
    field = (field - field.min()) / max(1e-6, float(field.max() - field.min()))
    noise = rng.random((h, w), dtype=np.float32) * 0.12
    u = np.clip(field * 0.88 + noise, 0.0, 1.0)

    a = np.array(accent, dtype=np.float32)
    b = np.array(accent2, dtype=np.float32)
    deep = np.array([8.0, 10.0, 28.0], dtype=np.float32)
    rgb = (
        deep[None, None, :] * (1.0 - u[..., None])
        + a[None, None, :] * (u[..., None] * 0.65)
        + b[None, None, :] * (u[..., None] * 0.55)
    )
    # Bright radial hotspot (eye catch for TikTok first 1s)
    cx, cy = 0.5, 0.42
    rr = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2)
    hot = np.clip(1.0 - rr * 2.2, 0.0, 1.0) ** 2
    rgb = rgb + hot[..., None] * np.array([40.0, 55.0, 70.0], dtype=np.float32)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


def slice_into_atoms(
    seed: Image.Image,
    rows: int = 2,
    cols: int = 3,
) -> List[Image.Image]:
    """Cut seed into a grid of atoms (tiles)."""
    rows = max(1, int(rows))
    cols = max(1, int(cols))
    w, h = seed.size
    tw, th = w // cols, h // rows
    atoms: List[Image.Image] = []
    for r in range(rows):
        for c in range(cols):
            x0, y0 = c * tw, r * th
            x1 = w if c == cols - 1 else (c + 1) * tw
            y1 = h if r == rows - 1 else (r + 1) * th
            atoms.append(seed.crop((x0, y0, x1, y1)))
    return atoms


def compose_atoms_frame(
    canvas: Image.Image,
    box: Sequence[int],
    atoms: Sequence[Image.Image],
    t_norm: float,
    rows: int = 2,
    cols: int = 3,
    mode: str = "assemble",
    accent: Accent = (56, 189, 248),
) -> None:
    """
    Paste animated atoms into `box` on `canvas`.
    Modes:
      assemble — tiles fly from off-screen into a mosaic (default hook)
      cascade  — left-to-right reveal with stagger
      orbit    — assembled mosaic with subtle parallax drift
    """
    dx0, dy0, dx1, dy1 = [int(v) for v in box]
    bw, bh = max(8, dx1 - dx0), max(8, dy1 - dy0)
    rows = max(1, int(rows))
    cols = max(1, int(cols))
    n = min(len(atoms), rows * cols)
    if n <= 0:
        return

    tw, th = bw // cols, bh // rows
    t = ease_out_cubic(_clamp01(float(t_norm)))
    mode_l = (mode or "assemble").strip().lower()

    for i in range(n):
        r, c = divmod(i, cols)
        atom = atoms[i]
        tile = atom.resize((max(4, tw - 4), max(4, th - 4)), Image.Resampling.BILINEAR)
        tx_home = dx0 + c * tw + 2
        ty_home = dy0 + r * th + 2

        if mode_l == "cascade":
            appear = _clamp01((t * 1.15) - i * (0.85 / max(1, n)))
            ox = int((1.0 - ease_out_cubic(appear)) * (bw * 0.35))
            tx, ty = tx_home - ox, ty_home
            alpha_gate = appear
        elif mode_l == "orbit":
            ang = t * math.tau + i * 0.7
            ox = int(math.cos(ang) * 6)
            oy = int(math.sin(ang * 1.3) * 5)
            tx, ty = tx_home + ox, ty_home + oy
            alpha_gate = 1.0
        else:  # assemble
            # Start scattered outside, snap into mosaic
            scatter_x = ((i * 47) % 11 - 5) / 5.0
            scatter_y = ((i * 31) % 9 - 4) / 4.0
            sx = tx_home + int(scatter_x * bw * 0.55)
            sy = ty_home + int(scatter_y * bh * 0.45) - int(bh * 0.25)
            tx = int(sx + (tx_home - sx) * t)
            ty = int(sy + (ty_home - sy) * t)
            alpha_gate = 0.35 + 0.65 * t

        if alpha_gate <= 0.02:
            continue
        # Soft border glow via rectangle under tile
        draw = ImageDraw.Draw(canvas)
        pad = 1
        draw.rounded_rectangle(
            [tx - pad, ty - pad, tx + tile.size[0] + pad, ty + tile.size[1] + pad],
            radius=6,
            outline=accent,
            width=2,
        )
        canvas.paste(tile, (tx, ty))


def render_visual_atoms_into(
    canvas: Image.Image,
    box: Sequence[int],
    *,
    seed: int,
    t_norm: float,
    accent: Accent,
    accent2: Accent,
    rows: int = 2,
    cols: int = 3,
    mode: str = "assemble",
) -> dict:
    """Full generate → slice → animate into canvas box. Returns lightweight QA meta."""
    dx0, dy0, dx1, dy1 = [int(v) for v in box]
    bw, bh = max(64, dx1 - dx0), max(64, dy1 - dy0)
    # Generate at slightly higher res then slice for sharper tiles
    seed_img = generate_seed_image(max(bw, 240), max(bh, 180), seed, accent, accent2)
    atoms = slice_into_atoms(seed_img, rows=rows, cols=cols)
    compose_atoms_frame(
        canvas,
        box,
        atoms,
        t_norm=t_norm,
        rows=rows,
        cols=cols,
        mode=mode,
        accent=accent,
    )
    return {
        "atomCount": len(atoms),
        "rows": rows,
        "cols": cols,
        "mode": mode,
        "seed": int(seed),
    }
