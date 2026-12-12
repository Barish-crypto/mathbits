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


def ease_out_back(t: float, overshoot: float = 1.15) -> float:
    """Snappy overshoot ease for ≤2s TikTok hook punch (ENGAGE_HARDENED_V2)."""
    x = _clamp01(t)
    c = max(1.01, float(overshoot))
    return 1.0 + (c + 1.0) * (x - 1.0) ** 3 + c * (x - 1.0) ** 2


def generate_seed_image(
    w: int,
    h: int,
    seed: int,
    accent: Accent,
    accent2: Accent,
    motif: str = "generic",
) -> Image.Image:
    """Procedural vivid seed image (local, $0). Motif makes Scene-1 readable STEM, not pure plasma."""
    w = max(32, int(w))
    h = max(32, int(h))
    rng = np.random.default_rng((seed * 2654435761) & 0xFFFFFFFF)
    ys = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    xs = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    motif_l = (motif or "generic").strip().lower()
    family = int(seed) % 3
    ph = (seed % 97) * 0.17

    if motif_l in ("brain", "fmri", "neuron", "nao"):
        # Dual-hemisphere silhouette + hot activity blobs (reads as brain/fMRI, not noise)
        cx_l, cx_r, cy = 0.36, 0.64, 0.48
        rx, ry = 0.22, 0.32
        lobe_l = (((xs - cx_l) / rx) ** 2 + ((ys - cy) / ry) ** 2) <= 1.0
        lobe_r = (((xs - cx_r) / rx) ** 2 + ((ys - cy) / ry) ** 2) <= 1.0
        cortex = (lobe_l | lobe_r).astype(np.float32)
        # Activity blobs (sparse coding metaphor — regions light up, not 10%)
        blobs = np.zeros((h, w), dtype=np.float32)
        for i, (bx, by, br) in enumerate(
            ((0.32, 0.40, 0.10), (0.68, 0.38, 0.09), (0.50, 0.55, 0.08), (0.40, 0.58, 0.07), (0.60, 0.52, 0.07))
        ):
            br = br * (0.85 + 0.15 * ((seed + i * 17) % 5) / 4.0)
            blobs += np.exp(-(((xs - bx) ** 2 + (ys - by) ** 2) / (2.0 * br * br)))
        blobs = blobs / max(1e-6, float(blobs.max()))
        field = cortex * (0.35 + 0.65 * blobs) + 0.08 * np.sin((xs * 18 + ys * 9 + ph) * math.pi) * cortex
    elif motif_l in ("orbit", "planet", "space", "astro"):
        rr = np.sqrt((xs - 0.5) ** 2 + (ys - 0.48) ** 2)
        ring = np.exp(-((rr - 0.28) ** 2) / 0.004)
        core = np.clip(1.0 - rr * 3.2, 0.0, 1.0) ** 2
        field = 0.55 * core + 0.45 * ring + 0.12 * np.sin((xs * 20 + ph) * math.pi)
    else:
        # Seed variety families (chip_contrast / plasma / lattice)
        if family == 0:
            field = (
                0.45 * np.sin((xs * 6.2 + ys * 3.1 + ph) * math.pi)
                + 0.30 * np.cos((xs * 11.0 - ys * 8.5 - ph * 0.7) * math.pi)
                + 0.25 * np.sin(((xs - 0.5) ** 2 + (ys - 0.4) ** 2) * 18.0 - ph)
            )
        elif family == 1:
            field = (
                0.50 * np.sin((xs * 9.0 - ys * 2.0 + ph * 1.3) * math.pi)
                + 0.28 * np.cos((xs * 4.0 + ys * 12.0 - ph) * math.pi)
                + 0.22 * np.sin((xs * ys * 40.0) + ph)
            )
        else:
            field = (
                0.40 * np.sin((xs * 14.0 + ph) * math.pi) * np.cos((ys * 14.0 - ph) * math.pi)
                + 0.35 * np.sin(((xs - 0.3) ** 2 + (ys - 0.55) ** 2) * 22.0)
                + 0.25 * np.cos((xs * 7.5 - ys * 5.5 + ph * 0.5) * math.pi)
            )

    field = (field - field.min()) / max(1e-6, float(field.max() - field.min()))
    noise = rng.random((h, w), dtype=np.float32) * (0.06 if motif_l in ("brain", "fmri", "neuron", "nao") else 0.12)
    u = np.clip(field * 0.88 + noise, 0.0, 1.0)

    a = np.array(accent, dtype=np.float32)
    b = np.array(accent2, dtype=np.float32)
    deep = np.array([8.0, 10.0, 28.0], dtype=np.float32)
    rgb = (
        deep[None, None, :] * (1.0 - u[..., None])
        + a[None, None, :] * (u[..., None] * 0.65)
        + b[None, None, :] * (u[..., None] * 0.55)
    )
    # Bright radial hotspot (eye catch for TikTok first 1s) + chip_contrast lift
    cx, cy = 0.5, 0.42
    rr = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2)
    hot = np.clip(1.0 - rr * 2.2, 0.0, 1.0) ** 2
    rgb = rgb + hot[..., None] * np.array([48.0, 62.0, 78.0], dtype=np.float32)
    # Edge vignette so center chip stays readable
    vig = np.clip(rr * 0.55, 0.0, 1.0)[..., None]
    rgb = rgb * (1.0 - vig * 0.22)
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
    # Front-load motion into first ~40% of scene for ≤2s hook energy
    t_raw = _clamp01(float(t_norm))
    t_fast = ease_out_back(min(1.0, t_raw * 1.55))
    t = ease_out_cubic(t_raw)
    mode_l = (mode or "assemble").strip().lower()

    for i in range(n):
        r, c = divmod(i, cols)
        atom = atoms[i]
        # Slight scale pop while assembling (ENGAGE_HARDENED_V2)
        scale = 0.82 + 0.18 * t_fast if mode_l != "orbit" else 1.0
        tw_s = max(4, int((tw - 4) * scale))
        th_s = max(4, int((th - 4) * scale))
        tile = atom.resize((tw_s, th_s), Image.Resampling.BILINEAR)
        tx_home = dx0 + c * tw + 2 + max(0, (tw - 4 - tw_s) // 2)
        ty_home = dy0 + r * th + 2 + max(0, (th - 4 - th_s) // 2)

        if mode_l == "cascade":
            appear = _clamp01((t_fast * 1.25) - i * (0.9 / max(1, n)))
            ox = int((1.0 - ease_out_back(appear)) * (bw * 0.42))
            oy = int((1.0 - appear) * 10)
            tx, ty = tx_home - ox, ty_home + oy
            alpha_gate = appear
        elif mode_l == "orbit":
            # Larger early amplitude that settles — number-hook energy
            amp = 10.0 * (0.35 + 0.65 * (1.0 - t * 0.7))
            ang = t * math.tau * 1.15 + i * 0.85
            ox = int(math.cos(ang) * amp)
            oy = int(math.sin(ang * 1.35) * amp * 0.85)
            tx, ty = tx_home + ox, ty_home + oy
            alpha_gate = 1.0
        else:  # assemble — snappy fly-in
            scatter_x = ((i * 47) % 11 - 5) / 5.0
            scatter_y = ((i * 31) % 9 - 4) / 4.0
            sx = tx_home + int(scatter_x * bw * 0.62)
            sy = ty_home + int(scatter_y * bh * 0.5) - int(bh * 0.28)
            tx = int(sx + (tx_home - sx) * t_fast)
            ty = int(sy + (ty_home - sy) * t_fast)
            alpha_gate = 0.25 + 0.75 * t_fast

        if alpha_gate <= 0.02:
            continue
        # High-contrast chip border (chip_contrast)
        draw = ImageDraw.Draw(canvas)
        pad = 2
        glow = tuple(min(255, int(c) + 40) for c in accent)
        draw.rounded_rectangle(
            [tx - pad - 1, ty - pad - 1, tx + tile.size[0] + pad + 1, ty + tile.size[1] + pad + 1],
            radius=7,
            outline=(8, 12, 28),
            width=3,
        )
        draw.rounded_rectangle(
            [tx - pad, ty - pad, tx + tile.size[0] + pad, ty + tile.size[1] + pad],
            radius=6,
            outline=glow,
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
    motif: str = "generic",
) -> dict:
    """Full generate → slice → animate into canvas box. Returns lightweight QA meta."""
    dx0, dy0, dx1, dy1 = [int(v) for v in box]
    bw, bh = max(64, dx1 - dx0), max(64, dy1 - dy0)
    # Generate at slightly higher res then slice for sharper tiles
    seed_img = generate_seed_image(
        max(bw, 240), max(bh, 180), seed, accent, accent2, motif=motif or "generic"
    )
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
        "motif": (motif or "generic").strip().lower() or "generic",
    }

# SINGULARITY_VIRAL_ATOMS_ENGAGE — generate→slice→animate harden target
# ENGAGE_HARDENED_V3 — topic motif (brain/orbit) + ease_out_back + chip_contrast (free/local)
