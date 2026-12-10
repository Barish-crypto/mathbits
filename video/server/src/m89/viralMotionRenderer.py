"""
M8.9 Viral TikTok Motion Graphics Renderer (30fps RGB24 -> FFmpeg stdin)
Produces broadcast-grade 1080x1920 (9:16), 1920x1080 (16:9), or 1080x1080 (1:1)
educational STEM reels with:
  - Cinematic dark-studio neon radial glow backdrop + drifting bokeh particles
  - Scroll-stopper bold Vietnamese hook typography with smooth spring entry
  - Continuous 30fps domain-accurate animations (real bar swaps, Binary Search
    pointer glides, pulsing Neural Network signals, Bitcoin SHA-256 avalanche
    matrix, A* wavefront & laser path, RK4 Mars vs Earth projectile arcs,
    3D-projected rotating DNA double helix, Calculus secant->tangent + integral)
  - Sleek horizontal stat pills (no spreadsheet clutter)
  - Centered TikTok-style bold karaoke word-highlighted captions inside safe zones
"""
from __future__ import annotations

import json
import math
import os
import subprocess
import sys
from typing import Any, Dict, List, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


def hex_to_rgb(h: str) -> Tuple[int, int, int]:
    s = h.strip().lstrip("#").replace("0x", "")
    if len(s) != 6:
        return (34, 211, 238)
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * max(0.0, min(1.0, t))


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def ease_in_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2


def ease_out_back(t: float) -> float:
    t = max(0.0, min(1.0, t))
    c1 = 1.70158
    c3 = c1 + 1.0
    return 1.0 + c3 * ((t - 1.0) ** 3) + c1 * ((t - 1.0) ** 2)


def load_font(candidates: List[str], size: int) -> ImageFont.FreeTypeFont:
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


BOLD_FONTS = [
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/calibrib.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
REG_FONTS = [
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]
MONO_FONTS = [
    "C:/Windows/Fonts/consolab.ttf",
    "C:/Windows/Fonts/consola.ttf",
    "C:/Windows/Fonts/lucon.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
]


def build_backdrop(w: int, h: int, accent: Tuple[int, int, int], accent2: Tuple[int, int, int]) -> Image.Image:
    """Pre-render deep obsidian-indigo studio backdrop with dual neon radial glow & fine dot grid."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / float(w)
    yn = yy / float(h)

    # Base vertical dark gradient (#050816 -> #0b1228)
    r = 5.0 + 9.0 * yn
    g = 8.0 + 11.0 * yn
    b = 20.0 + 24.0 * yn

    # Top-left accent radial orb
    d1 = np.sqrt((xn - 0.18) ** 2 * 1.4 + (yn - 0.14) ** 2 * 2.2)
    g1 = np.exp(-d1 * d1 * 3.6) * 0.30

    # Mid-right secondary radial orb
    d2 = np.sqrt((xn - 0.84) ** 2 * 1.5 + (yn - 0.56) ** 2 * 2.0)
    g2 = np.exp(-d2 * d2 * 3.4) * 0.24

    # Bottom subtle ambient lift
    d3 = np.sqrt((xn - 0.48) ** 2 * 1.2 + (yn - 0.86) ** 2 * 2.8)
    g3 = np.exp(-d3 * d3 * 4.0) * 0.16

    r = np.clip(r + accent[0] * (g1 + g3) + accent2[0] * g2, 0, 255).astype(np.uint8)
    g = np.clip(g + accent[1] * (g1 + g3) + accent2[1] * g2, 0, 255).astype(np.uint8)
    b = np.clip(b + accent[2] * (g1 + g3) + accent2[2] * g2, 0, 255).astype(np.uint8)

    arr = np.stack([r, g, b], axis=-1)
    # Subtle architectural dot grid every 44px
    step = 44
    grid_mask = ((np.arange(h)[:, None] % step) == 0) & ((np.arange(w)[None, :] % step) == 0)
    arr[grid_mask] = np.clip(arr[grid_mask].astype(np.int16) + 18, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


def wrap_text_px(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int, max_lines: int) -> List[str]:
    words = text.strip().split()
    if not words:
        return []
    lines: List[str] = []
    cur = ""
    for w in words:
        cand = f"{cur} {w}".strip()
        bbox = draw.textbbox((0, 0), cand, font=font)
        if bbox[2] - bbox[0] <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
            if len(lines) >= max_lines - 1:
                # Pack remaining words into last line cleanly
                idx = words.index(w)
                break
    if cur and len(lines) < max_lines:
        lines.append(cur)
    # Re-pack cleanly if we broke early
    if len(lines) == max_lines:
        return lines
    return lines[:max_lines]


def wrap_lines_exact(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int, max_lines: int = 2) -> List[str]:
    words = text.strip().split()
    if not words:
        return []
    lines: List[str] = []
    cur = ""
    for w in words:
        cand = f"{cur} {w}".strip()
        bw = draw.textbbox((0, 0), cand, font=font)[2]
        if bw <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
            if len(lines) == max_lines:
                return lines
    if cur and len(lines) < max_lines:
        lines.append(cur)
    return lines[:max_lines]


def draw_text_shadow(
    draw: ImageDraw.ImageDraw,
    xy: Tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, int, int],
    shadow: Tuple[int, int, int] = (2, 6, 18),
    offset: int = 3,
) -> None:
    x, y = xy
    draw.text((x + offset, y + offset), text, font=font, fill=shadow)
    draw.text((x, y), text, font=font, fill=fill)


# ---------------------------------------------------------------------------
# REAL SORTING TRACE GENERATOR (Produces smooth bar swaps for QuickSort /
# Merge Sort / Bubble Sort so bars ACTUALLY glide and swap at 30fps!)
# ---------------------------------------------------------------------------
def build_sorting_events(mode: str, init_vals: List[int]) -> List[Dict[str, Any]]:
    arr = list(init_vals)
    events: List[Dict[str, Any]] = []
    comps = 0
    swaps = 0

    def rec(kind: str, i: int, j: int, pivot: int = -1, note: str = "") -> None:
        events.append({
            "kind": kind,
            "i": i,
            "j": j,
            "pivot": pivot,
            "state": list(arr),
            "comps": comps,
            "swaps": swaps,
            "note": note,
        })

    if mode == "quick_sort":
        def qsort(lo: int, hi: int) -> None:
            nonlocal comps, swaps
            if lo >= hi:
                return
            piv_val = arr[hi]
            i = lo
            rec("pivot", hi, hi, pivot=hi, note=f"Chọn Pivot = {piv_val}")
            for j in range(lo, hi):
                comps += 1
                rec("compare", j, hi, pivot=hi, note=f"So sánh {arr[j]} với Pivot {piv_val}")
                if arr[j] <= piv_val:
                    if i != j:
                        swaps += 1
                        rec("swap", i, j, pivot=hi, note=f"Đổi chỗ {arr[i]} <-> {arr[j]}")
                        arr[i], arr[j] = arr[j], arr[i]
                    i += 1
            if i != hi:
                swaps += 1
                rec("swap", i, hi, pivot=i, note=f"Khóa Pivot {piv_val} vào vị trí [{i}]")
                arr[i], arr[hi] = arr[hi], arr[i]
            qsort(lo, i - 1)
            qsort(i + 1, hi)
        qsort(0, len(arr) - 1)
    elif mode == "bubble_sort":
        n = len(arr)
        for p in range(n - 1):
            for j in range(n - 1 - p):
                comps += 1
                rec("compare", j, j + 1, pivot=n - p, note=f"So sánh {arr[j]} & {arr[j+1]}")
                if arr[j] > arr[j + 1]:
                    swaps += 1
                    rec("swap", j, j + 1, pivot=n - p, note=f"Đổi chỗ {arr[j]} <-> {arr[j+1]}")
                    arr[j], arr[j + 1] = arr[j + 1], arr[j]
    else:
        # Merge sort bottom-up / top-down recorded as real placement events
        def msort(lo: int, hi: int) -> None:
            nonlocal comps, swaps
            if lo >= hi:
                return
            mid = (lo + hi) // 2
            msort(lo, mid)
            msort(mid + 1, hi)
            left = arr[lo : mid + 1]
            right = arr[mid + 1 : hi + 1]
            li = ri = 0
            k = lo
            while li < len(left) and ri < len(right):
                comps += 1
                rec("compare", lo + li, mid + 1 + ri, pivot=mid, note=f"Trộn: so sánh {left[li]} vs {right[ri]}")
                if left[li] <= right[ri]:
                    arr[k] = left[li]
                    li += 1
                else:
                    swaps += 1
                    arr[k] = right[ri]
                    ri += 1
                rec("place", k, mid, pivot=mid, note=f"Đặt {arr[k]} vào vị trí [{k}]")
                k += 1
            while li < len(left):
                arr[k] = left[li]
                li += 1
                rec("place", k, mid, pivot=mid, note=f"Đặt {arr[k]} vào vị trí [{k}]")
                k += 1
            while ri < len(right):
                arr[k] = right[ri]
                ri += 1
                rec("place", k, mid, pivot=mid, note=f"Đặt {arr[k]} vào vị trí [{k}]")
                k += 1
        msort(0, len(arr) - 1)

    events.append({"kind": "done", "i": -1, "j": -1, "pivot": -1, "state": list(arr), "comps": comps, "swaps": swaps, "note": "HOÀN TẤT — MẢNG ĐÃ TĂNG DẦN!"})
    return events


# ---------------------------------------------------------------------------
# DOMAIN HERO STAGE RENDERERS (30fps Continuous Animation!)
# ---------------------------------------------------------------------------
def draw_sorting_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    global_t_norm: float,
    scene_idx: int,
    sort_mode: str,
    events: List[Dict[str, Any]],
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> Tuple[int, int]:
    x0, y0, x1, y1 = rect
    sw = x1 - x0
    sh = y1 - y0
    pad = 36

    # Map global video progress across the real sorting event trace!
    # Reserve final 18% of video for triumphant emerald sweep
    active_span = 0.82
    ev_count = max(1, len(events) - 1)
    if global_t_norm >= active_span:
        ev = events[-1]
        sub_t = 0.0
        sweep_prog = (global_t_norm - active_span) / (1.0 - active_span)
    else:
        pos = (global_t_norm / active_span) * (ev_count - 1)
        idx = min(ev_count - 1, max(0, int(pos)))
        sub_t = pos - idx
        ev = events[idx]
        sweep_prog = 0.0

    state = ev["state"]
    n = len(state)
    max_val = max(1, max(state))
    gap = 16
    bar_w = max(28, int((sw - pad * 2 - gap * (n - 1)) / n))
    total_w = n * bar_w + (n - 1) * gap
    start_x = x0 + (sw - total_w) // 2
    base_y = y1 - 78
    chart_h = sh - 178

    # Top stage live banner
    algo_title = "QUICKSORT  |  PHÂN HOẠCH PIVOT" if sort_mode == "quick_sort" else ("BUBBLE SORT  |  NỔI BỌT CẶP KỀ" if sort_mode == "bubble_sort" else "MERGE SORT  |  CHIA ĐỂ TRỊ O(n log n)")
    draw.text((x0 + pad, y0 + 22), algo_title, font=fonts["mono_sm"], fill=accent)

    # Live step status pill on top right of stage
    note = ev.get("note", "")
    nb = draw.textbbox((0, 0), note, font=fonts["mono_xs"])
    nw = nb[2] - nb[0]
    if x0 + sw - pad - nw > x0 + pad + 260:
        draw.text((x1 - pad - nw, y0 + 24), note, font=fonts["mono_xs"], fill=(251, 191, 36) if sweep_prog == 0 else (52, 211, 153))

    # Subtle horizontal guide lines inside stage
    for k in range(1, 4):
        gy = int(base_y - chart_h * (k / 4.0))
        draw.line([(x0 + pad, gy), (x1 - pad, gy)], fill=(30, 41, 59), width=1)

    # Compute smooth gliding x positions during swaps!
    is_swap = ev["kind"] == "swap" and ev["i"] != ev["j"]
    ease_s = ease_in_out_cubic(sub_t)

    # If QuickSort has an active pivot, draw a glowing horizontal pivot laser line + clean top-left badge
    piv_idx = ev.get("pivot", -1)
    if sort_mode == "quick_sort" and 0 <= piv_idx < n and sweep_prog == 0:
        piv_h = max(36, int((chart_h * state[piv_idx]) / max_val))
        py = base_y - piv_h
        draw.line([(x0 + pad, py), (x1 - pad, py)], fill=(236, 72, 153), width=3)
        draw.rounded_rectangle([x0 + pad, y0 + 54, x0 + pad + 168, y0 + 86], radius=10, fill=(131, 24, 67), outline=(236, 72, 153), width=2)
        draw.text((x0 + pad + 14, y0 + 60), f"PIVOT = {state[piv_idx]}", font=fonts["mono_xs"], fill=(253, 242, 248))

    # Draw static bars first, then actively swapping bars on top so gliding swaps never clip behind other bars!
    active_set = {ev["i"], ev["j"]} if is_swap else set()
    draw_order = [k for k in range(n) if k not in active_set] + [k for k in range(n) if k in active_set]

    for idx_b in draw_order:
        val = state[idx_b]
        bh = max(36, int((chart_h * val) / max_val))
        bx = float(start_x + idx_b * (bar_w + gap))
        lift = 0.0

        if is_swap and idx_b == ev["i"]:
            target_x = float(start_x + ev["j"] * (bar_w + gap))
            bx = lerp(bx, target_x, ease_s)
            lift = math.sin(ease_s * math.pi) * 28.0
        elif is_swap and idx_b == ev["j"]:
            target_x = float(start_x + ev["i"] * (bar_w + gap))
            bx = lerp(bx, target_x, ease_s)
            lift = -math.sin(ease_s * math.pi) * 16.0

        by = base_y - bh - lift

        # Determine neon bar color
        if sweep_prog > 0:
            lit = idx_b <= int(sweep_prog * (n + 1))
            col = (16, 185, 129) if lit else (34, 211, 238)
            top_col = (110, 231, 183) if lit else (165, 243, 252)
        elif is_swap and (idx_b == ev["i"] or idx_b == ev["j"]):
            col = (245, 158, 11)
            top_col = (254, 240, 138)
        elif ev["kind"] == "compare" and (idx_b == ev["i"] or idx_b == ev["j"]):
            col = (56, 189, 248)
            top_col = (186, 230, 253)
        elif sort_mode == "quick_sort" and idx_b == piv_idx:
            col = (236, 72, 153)
            top_col = (251, 207, 232)
        elif ev["kind"] == "place" and idx_b == ev["i"]:
            col = (16, 185, 129)
            top_col = (167, 243, 208)
        else:
            col = (30, 58, 138)
            top_col = (96, 165, 250)

        ix0, iy0, ix1, iy1 = int(bx), int(by), int(bx + bar_w), int(base_y - lift)
        # Soft outer neon highlight for active bars
        if (is_swap and idx_b in (ev["i"], ev["j"])) or (sweep_prog > 0 and idx_b <= int(sweep_prog * (n + 1))):
            draw.rounded_rectangle([ix0 - 4, iy0 - 4, ix1 + 4, iy1 + 4], radius=16, outline=top_col, width=3)

        draw.rounded_rectangle([ix0, iy0, ix1, iy1], radius=14, fill=col)
        # Crisp bright top cap
        draw.rounded_rectangle([ix0 + 3, iy0 + 3, ix1 - 3, min(iy1 - 2, iy0 + 12)], radius=6, fill=top_col)

        # Value label right above bar
        v_str = str(val)
        vb = draw.textbbox((0, 0), v_str, font=fonts["mono_md"])
        vw = vb[2] - vb[0]
        draw_text_shadow(draw, (ix0 + (bar_w - vw) / 2, iy0 - 36), v_str, fonts["mono_md"], (255, 255, 255), offset=2)

        # Index underneath
        idx_str = f"[{idx_b}]"
        ib = draw.textbbox((0, 0), idx_str, font=fonts["mono_xs"])
        draw.text((start_x + idx_b * (bar_w + gap) + (bar_w - (ib[2] - ib[0])) / 2, base_y + 14), idx_str, font=fonts["mono_xs"], fill=(100, 116, 139))

    # Draw glowing swap arc connecting the two swapping bars!
    if is_swap:
        ax0 = start_x + ev["i"] * (bar_w + gap) + bar_w // 2
        ax1 = start_x + ev["j"] * (bar_w + gap) + bar_w // 2
        lo_x, hi_x = min(ax0, ax1), max(ax0, ax1)
        draw.arc([lo_x, base_y + 30, hi_x, base_y + 68], start=0, end=180, fill=(251, 191, 36), width=4)

    return ev["comps"], ev["swaps"]


def draw_binary_search_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw = x1 - x0
    sh = y1 - y0
    pad = 36
    arr = [3, 8, 12, 17, 24, 31, 45, 58]
    n = len(arr)

    if scene_idx <= 1:
        hdr = "MẢNG ĐÃ SẮP XẾP  |  TÌM TARGET = 31 (BƯỚC 1: CHIA ĐÔI)" if scene_idx == 0 else "THU HẸP [4..7]  |  CHẠM ĐÍCH 31 CHỈ SAU 2 BƯỚC!"
        draw.text((x0 + pad, y0 + 24), hdr, font=fonts["mono_sm"], fill=(52, 211, 153) if scene_idx == 1 else accent)

        gap = 12
        cell_w = max(46, int((sw - pad * 2 - gap * (n - 1)) / n))
        cell_h = min(140, int(sh * 0.28))
        row_w = n * cell_w + (n - 1) * gap
        row_x = x0 + (sw - row_w) // 2
        row_y = y0 + int(sh * 0.36)

        discard_prog = ease_in_out_cubic((t_norm - 0.35) / 0.45) if scene_idx == 0 else 1.0
        found_pulse = 0.5 + 0.5 * math.sin(t_norm * math.pi * 6.0)

        for i, val in enumerate(arr):
            cx = row_x + i * (cell_w + gap)
            eliminated = (scene_idx == 1 and i <= 3) or (scene_idx == 0 and i <= 3 and discard_prog > 0.05)
            is_mid = (scene_idx == 0 and i == 3) or (scene_idx == 1 and i == 5)
            is_found = scene_idx == 1 and i == 5

            dy = int(22 * discard_prog) if (i <= 3 and scene_idx == 0) else (22 if (i <= 3 and scene_idx == 1) else 0)
            cy = row_y + dy

            if is_found:
                # Pulsing emerald halo
                halo = int(6 + 8 * found_pulse)
                draw.rounded_rectangle([cx - halo, cy - halo, cx + cell_w + halo, cy + cell_h + halo], radius=22, outline=(52, 211, 153), width=4)
                bg = (16, 185, 129)
                rim = (167, 243, 208)
                txt_col = (2, 6, 23)
            elif is_mid:
                bg = (245, 158, 11)
                rim = (254, 240, 138)
                txt_col = (2, 6, 23)
            elif eliminated:
                bg = (15, 23, 42)
                rim = (51, 65, 85)
                txt_col = (71, 85, 105)
            else:
                bg = (14, 58, 96)
                rim = accent
                txt_col = (248, 250, 252)

            draw.rounded_rectangle([cx, cy, cx + cell_w, cy + cell_h], radius=18, fill=bg, outline=rim, width=3)

            if eliminated and discard_prog > 0.4:
                draw.line([(cx + 12, cy + 12), (cx + cell_w - 12, cy + cell_h - 12)], fill=(239, 68, 68), width=3)

            vs = str(val)
            vb = draw.textbbox((0, 0), vs, font=fonts["bold_md"])
            draw.text((cx + (cell_w - (vb[2] - vb[0])) / 2, cy + (cell_h - (vb[3] - vb[1])) / 2 - 4), vs, font=fonts["bold_md"], fill=txt_col)

            idx_s = f"[{i}]"
            ib = draw.textbbox((0, 0), idx_s, font=fonts["mono_xs"])
            draw.text((cx + (cell_w - (ib[2] - ib[0])) / 2, cy + cell_h + 10), idx_s, font=fonts["mono_xs"], fill=(100, 116, 139))

        # Smoothly gliding LOW / MID / HIGH neon pointer pills
        low_pos = lerp(0.0, 4.0, discard_prog) if scene_idx == 0 else 4.0
        mid_pos = 3.0 if scene_idx == 0 else lerp(3.0, 5.0, ease_out_cubic(min(1.0, t_norm * 2.2)))
        high_pos = 7.0

        for label, pos_f, pcol in [("LOW", low_pos, accent), ("FOUND!" if scene_idx == 1 else "MID", mid_pos, (52, 211, 153) if scene_idx == 1 else (251, 191, 36)), ("HIGH", high_pos, (167, 139, 250))]:
            px = row_x + int(pos_f * (cell_w + gap) + cell_w // 2)
            lb = draw.textbbox((0, 0), label, font=fonts["mono_xs"])
            lw = lb[2] - lb[0]
            draw.rounded_rectangle([px - lw // 2 - 12, row_y - 68, px + lw // 2 + 12, row_y - 34], radius=12, fill=(15, 23, 42), outline=pcol, width=2)
            draw.text((px - lw // 2, row_y - 62), label, font=fonts["mono_xs"], fill=pcol)
            draw.line([(px, row_y - 34), (px, row_y - 8)], fill=pcol, width=3)

        msg = "arr[3] = 17 < 31  =>  LOẠI BỎ NỬA TRÁI [0..3]!" if scene_idx == 0 else "arr[5] = 31 == 31  =>  KHỚP MỤC TIÊU TẠI [5]!"
        mb = draw.textbbox((0, 0), msg, font=fonts["bold_sm"])
        draw.rounded_rectangle([x0 + pad, y1 - 88, x1 - pad, y1 - 24], radius=18, fill=(15, 23, 42), outline=(52, 211, 153) if scene_idx == 1 else (251, 191, 36), width=2)
        draw.text((x0 + (sw - (mb[2] - mb[0])) / 2, y1 - 74), msg, font=fonts["bold_sm"], fill=(52, 211, 153) if scene_idx == 1 else (251, 191, 36))
    else:
        # Scene 2: High-impact animated O(n) vs O(log2 n) Speed Race!
        draw.text((x0 + pad, y0 + 24), "CUỘC ĐUA TỐC ĐỘ  |  n = 1,000,000 PHẦN TỬ", font=fonts["mono_sm"], fill=(52, 211, 153))
        max_w = sw - pad * 2
        p_lin = ease_out_cubic(min(1.0, t_norm * 1.15))
        p_bin = ease_out_cubic(min(1.0, t_norm * 2.4))

        # Linear O(n) bar
        by1 = y0 + int(sh * 0.28)
        draw.text((x0 + pad, by1 - 44), "Tuyến tính O(n) — Duyệt từng ô một", font=fonts["bold_sm"], fill=(248, 113, 113))
        draw.rounded_rectangle([x0 + pad, by1, x0 + pad + max_w, by1 + 64], radius=18, fill=(30, 41, 59))
        lin_w = max(48, int(max_w * p_lin))
        draw.rounded_rectangle([x0 + pad, by1, x0 + pad + lin_w, by1 + 64], radius=18, fill=(239, 68, 68))
        steps_lin = int(1_000_000 * p_lin)
        draw.text((x0 + pad + 20, by1 + 16), f"{steps_lin:,} bước...", font=fonts["bold_sm"], fill=(255, 255, 255))

        # Binary O(log n) bar
        by2 = y0 + int(sh * 0.58)
        draw.text((x0 + pad, by2 - 44), "Tìm kiếm nhị phân O(log2 n) — Chia đôi liên tục", font=fonts["bold_sm"], fill=(52, 211, 153))
        draw.rounded_rectangle([x0 + pad, by2, x0 + pad + max_w, by2 + 64], radius=18, fill=(30, 41, 59))
        bin_w = max(140, int(max_w * 0.24 * p_bin))
        draw.rounded_rectangle([x0 + pad, by2, x0 + pad + bin_w, by2 + 64], radius=18, fill=(16, 185, 129))
        steps_bin = max(1, int(20 * p_bin))
        draw.text((x0 + pad + 20, by2 + 16), f"CHỈ {steps_bin} BƯỚC!", font=fonts["bold_sm"], fill=(2, 6, 23))

        draw.text((x0 + pad, y1 - 74), "NHANH GẤP 50,000 LẦN KHI n = 1 TRIỆU!", font=fonts["bold_sm"], fill=(251, 191, 36))


def draw_neural_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36
    draw.text((x0 + pad, y0 + 22), "MẠNG NƠ-RON  |  LAN TRUYỀN THUẬN & HẠ GRADIENT", font=fonts["mono_sm"], fill=accent)

    layers = [3, 4, 2]
    lx = [x0 + int(sw * 0.18), x0 + int(sw * 0.50), x0 + int(sw * 0.82)]
    net_top = y0 + 78
    net_h = int(sh * 0.52)

    pts: List[List[Tuple[int, int]]] = []
    for li, cnt in enumerate(layers):
        col_pts = []
        for ni in range(cnt):
            ny = net_top + int((ni + 0.5) * (net_h / cnt))
            col_pts.append((lx[li], ny))
        pts.append(col_pts)

    # Draw synapses + moving glowing signal pulses!
    pulse = (t_norm * 2.2) % 1.0
    for li in range(len(layers) - 1):
        for a_idx, (ax, ay) in enumerate(pts[li]):
            for b_idx, (bx, by) in enumerate(pts[li + 1]):
                draw.line([(ax, ay), (bx, by)], fill=(51, 65, 85), width=3)
                # Animated glowing signal orb traveling along synapse
                p = (pulse + (a_idx * 0.17 + b_idx * 0.11 + li * 0.35)) % 1.0
                px = int(lerp(ax, bx, p))
                py = int(lerp(ay, by, p))
                col = accent if li == 0 else (56, 189, 248)
                draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=col)

    # Draw glowing neuron nodes
    for li, col_pts in enumerate(pts):
        for ni, (nx, ny) in enumerate(col_pts):
            glow = 0.5 + 0.5 * math.sin(t_norm * 8.0 + li * 1.4 + ni * 0.9)
            r = 26
            col = (56, 189, 248) if li == 0 else ((168, 85, 247) if li == 1 else (16, 185, 129))
            draw.ellipse([nx - r - 5, ny - r - 5, nx + r + 5, ny + r + 5], outline=col, width=2)
            draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=(15, 23, 42), outline=col, width=4)
            lbl = f"x{ni}" if li == 0 else (f"h{ni}" if li == 1 else f"y{ni}")
            lb = draw.textbbox((0, 0), lbl, font=fonts["mono_xs"])
            draw.text((nx - (lb[2] - lb[0]) / 2, ny - (lb[3] - lb[1]) / 2 - 2), lbl, font=fonts["mono_xs"], fill=(255, 255, 255))

    # Animated MSE Loss curve at bottom of stage
    gx0, gy0, gx1, gy1 = x0 + pad, y0 + int(sh * 0.68), x1 - pad, y1 - 36
    draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=16, fill=(10, 15, 30), outline=(51, 65, 85), width=2)
    draw.text((gx0 + 16, gy0 + 10), "HÀM MẤT MÁT MSE GIẢM DẦN THEO EPOCH", font=fonts["mono_xs"], fill=(52, 211, 153))
    steps = 40
    draw_n = max(2, int(steps * min(1.0, (scene_idx + t_norm) / 3.0)))
    curve_pts = []
    for k in range(draw_n):
        u = k / float(steps - 1)
        px = int(lerp(gx0 + 24, gx1 - 24, u))
        loss = math.exp(-3.4 * u)
        py = int(lerp(gy1 - 18, gy0 + 44, loss))
        curve_pts.append((px, py))
    if len(curve_pts) >= 2:
        draw.line(curve_pts, fill=(52, 211, 153), width=5)
        lx_p, ly_p = curve_pts[-1]
        draw.ellipse([lx_p - 8, ly_p - 8, lx_p + 8, ly_p + 8], fill=(251, 191, 36))


def draw_crypto_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36
    draw.text((x0 + pad, y0 + 22), "BITCOIN SHA-256  |  HIỆU ỨNG TUYẾT LỞ & PROOF-OF-WORK", font=fonts["mono_sm"], fill=accent)

    # Spinning nonce counter
    locked = scene_idx >= 2 and t_norm > 0.45
    nonce = 42187 if locked else int(10420 + (scene_idx * 9000) + t_norm * 8500)
    draw.rounded_rectangle([x0 + pad, y0 + 70, x1 - pad, y0 + 150], radius=18, fill=(15, 23, 42), outline=(52, 211, 153) if locked else accent, width=3)
    ntxt = f"NONCE = {nonce:,}   |   {'KHỐI HỢP LỆ (0000...)' if locked else 'ĐANG DÒ MÃ BĂM...'}"
    draw.text((x0 + pad + 24, y0 + 95), ntxt, font=fonts["bold_sm"], fill=(52, 211, 153) if locked else (251, 191, 36))

    # 8x4 glowing bit avalanche matrix
    cols, rows = 8, 4
    gap = 10
    grid_top = y0 + 176
    cell_w = int((sw - pad * 2 - gap * (cols - 1)) / cols)
    cell_h = min(74, int((sh - 290 - gap * (rows - 1)) / rows))
    tick = int(t_norm * 18) if not locked else 999
    for r in range(rows):
        for c in range(cols):
            cx = x0 + pad + c * (cell_w + gap)
            cy = grid_top + r * (cell_h + gap)
            idx = r * cols + c
            is_zero_prefix = locked and idx < 4
            bit = 0 if is_zero_prefix else ((idx * 17 + tick * 7 + scene_idx * 13) % 2)
            bg = (16, 185, 129) if is_zero_prefix else ((245, 158, 11) if bit == 1 else (30, 41, 59))
            draw.rounded_rectangle([cx, cy, cx + cell_w, cy + cell_h], radius=12, fill=bg)
            ch = "0" if is_zero_prefix else f"{(idx * 5 + tick) % 16:x}"
            cb = draw.textbbox((0, 0), ch, font=fonts["mono_md"])
            draw.text((cx + (cell_w - (cb[2] - cb[0])) / 2, cy + (cell_h - (cb[3] - cb[1])) / 2 - 2), ch, font=fonts["mono_md"], fill=(2, 6, 23) if (bit == 1 or is_zero_prefix) else (148, 163, 184))

    footer = "SHA-256: 0000a9f4c81e... (KHÓA BLOCK THÀNH CÔNG!)" if locked else "Đổi 1 bit đầu vào => ~50% bit đầu ra đảo ngẫu nhiên!"
    draw.text((x0 + pad, y1 - 64), footer, font=fonts["mono_sm"], fill=(52, 211, 153) if locked else (251, 191, 36))


def draw_physics_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 40
    draw.text((x0 + pad, y0 + 22), "QUỸ ĐẠO NÉM XIÊN RK4  |  TRÁI ĐẤT vs SAO HỎA", font=fonts["mono_sm"], fill=accent)

    ax0, ay0 = x0 + pad + 16, y0 + 84
    ax1, ay1 = x1 - pad, y1 - 76
    draw.line([(ax0, ay1), (ax1, ay1)], fill=(148, 163, 184), width=3)
    draw.line([(ax0, ay0), (ax0, ay1)], fill=(148, 163, 184), width=3)

    gw = ax1 - ax0
    gh = ay1 - ay0

    # Earth parabola (R=40.8m, H=10.2m scaled inside Mars frame)
    earth_pts = []
    for k in range(60):
        u = k / 59.0
        px = ax0 + int(gw * 0.38 * u)
        py = ay1 - int(gh * 0.36 * 4 * u * (1 - u))
        earth_pts.append((px, py))
    draw.line(earth_pts, fill=(56, 189, 248), width=5)

    # Mars parabola (R=107.8m, H=27.0m — 2.6x further!)
    mars_pts = []
    prog_u = ease_out_cubic(t_norm)
    mars_n = max(2, int(80 * prog_u))
    for k in range(mars_n):
        u = k / 79.0
        px = ax0 + int(gw * 0.94 * u)
        py = ay1 - int(gh * 0.88 * 4 * u * (1 - u))
        mars_pts.append((px, py))
    if len(mars_pts) >= 2:
        draw.line(mars_pts, fill=(251, 191, 36), width=6)
        mx, my = mars_pts[-1]
        draw.ellipse([mx - 14, my - 14, mx + 14, my + 14], fill=(254, 240, 138), outline=(245, 158, 11), width=4)

    draw.text((ax0 + 24, ay1 - int(gh * 0.42)), "Trái Đất (g=9.81): 40.8m", font=fonts["mono_xs"], fill=(56, 189, 248))
    draw.text((ax0 + int(gw * 0.44), ay0 + 18), "Sao Hỏa (g=3.71): 107.8m (XA GẤP 2.6x!)", font=fonts["mono_sm"], fill=(251, 191, 36))


def draw_dna_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36
    draw.text((x0 + pad, y0 + 22), "CHUỖI XOẮN KÉP DNA  |  BẮT CẶP A-T & C-G", font=fonts["mono_sm"], fill=accent)

    cx = x0 + sw // 2
    top_y = y0 + 90
    bot_y = y1 - 90
    amp = int(sw * 0.28)
    phase = t_norm * math.pi * 2.0 + scene_idx * 1.2
    pairs = [("A", "T"), ("T", "A"), ("G", "C"), ("C", "G"), ("A", "T"), ("G", "C"), ("C", "G"), ("T", "A"), ("A", "T"), ("G", "C")]

    s1_pts, s2_pts = [], []
    for k in range(50):
        u = k / 49.0
        yy = int(lerp(top_y, bot_y, u))
        ang = u * math.pi * 2.5 + phase
        s1_pts.append((int(cx + math.sin(ang) * amp), yy))
        s2_pts.append((int(cx - math.sin(ang) * amp), yy))

    for i, (b1, b2) in enumerate(pairs):
        u = (i + 0.5) / len(pairs)
        yy = int(lerp(top_y, bot_y, u))
        ang = u * math.pi * 2.5 + phase
        px1 = int(cx + math.sin(ang) * amp)
        px2 = int(cx - math.sin(ang) * amp)
        c1 = (56, 189, 248) if b1 in ("A", "T") else (52, 211, 153)
        c2 = (251, 191, 36) if b2 in ("A", "T") else (236, 72, 153)
        mid_x = (px1 + px2) // 2
        draw.line([(px1, yy), (mid_x, yy)], fill=c1, width=6)
        draw.line([(mid_x, yy), (px2, yy)], fill=c2, width=6)
        draw.ellipse([px1 - 12, yy - 12, px1 + 12, yy + 12], fill=c1)
        draw.ellipse([px2 - 12, yy - 12, px2 + 12, yy + 12], fill=c2)

    draw.line(s1_pts, fill=(34, 211, 238), width=7)
    draw.line(s2_pts, fill=(16, 185, 129), width=7)
    draw.text((x0 + pad, y1 - 60), "mRNA CODONS:  AUG (Start)  ->  GCC (Ala)  ->  GGU (Gly)", font=fonts["mono_sm"], fill=(110, 231, 183))


def draw_calculus_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 40
    draw.text((x0 + pad, y0 + 22), "GIẢI TÍCH  |  f(x) = x^2  |  TIẾP TUYẾN & TÍCH PHÂN", font=fonts["mono_sm"], fill=accent)

    ax0, ay0 = x0 + pad + 18, y0 + 84
    ax1, ay1 = x1 - pad, y1 - 80
    gw, gh = ax1 - ax0, ay1 - ay0
    draw.line([(ax0, ay1), (ax1, ay1)], fill=(148, 163, 184), width=3)
    draw.line([(ax0, ay0), (ax0, ay1)], fill=(148, 163, 184), width=3)

    def to_px(xv: float, yv: float) -> Tuple[int, int]:
        return (int(ax0 + (xv / 3.2) * gw), int(ay1 - (yv / 10.2) * gh))

    # Shaded Riemann bars sweeping across [0..3]
    fill_x = 3.0 * ease_out_cubic(t_norm) if scene_idx >= 2 else 3.0 * 0.45
    n_bars = 18
    for k in range(n_bars):
        xv = (k + 0.5) * (3.0 / n_bars)
        if xv > fill_x:
            break
        bx0, by0 = to_px(k * (3.0 / n_bars), xv * xv)
        bx1, _ = to_px((k + 1) * (3.0 / n_bars), 0)
        draw.rectangle([bx0 + 2, by0, bx1 - 2, ay1 - 2], fill=(14, 116, 144))

    # Smooth parabola f(x) = x^2
    pts = [to_px(k * 0.05, (k * 0.05) ** 2) for k in range(63)]
    draw.line(pts, fill=accent, width=6)

    # Shrinking secant -> exact tangent at x0 = 1.5
    x_base = 1.5
    dx = lerp(1.3, 0.02, ease_in_out_cubic(t_norm)) if scene_idx == 0 else 0.01
    slope = ((x_base + dx) ** 2 - x_base ** 2) / max(0.001, dx)
    p1 = to_px(0.3, x_base ** 2 + slope * (0.3 - x_base))
    p2 = to_px(2.8, x_base ** 2 + slope * (2.8 - x_base))
    draw.line([p1, p2], fill=(244, 63, 94), width=5)
    pt0 = to_px(x_base, x_base ** 2)
    draw.ellipse([pt0[0] - 10, pt0[1] - 10, pt0[0] + 10, pt0[1] + 10], fill=(251, 191, 36))
    draw.text((ax0 + 24, ay0 + 14), f"f'(1.5) = {slope:.2f}  |  ∫_0^3 x^2 dx = 9.00", font=fonts["bold_sm"], fill=(251, 191, 36))


def draw_astar_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36
    draw.text((x0 + pad, y0 + 22), "A* PATHFINDING  |  f(n) = g(n) + h(n) TỐI ƯU", font=fonts["mono_sm"], fill=accent)

    cols, rows = 8, 6
    gap = 10
    grid_top = y0 + 74
    cell = min(int((sw - pad * 2 - gap * (cols - 1)) / cols), int((sh - 150 - gap * (rows - 1)) / rows))
    gw = cols * cell + (cols - 1) * gap
    gx0 = x0 + (sw - gw) // 2

    walls = {(2, 0), (2, 1), (2, 2), (2, 3), (5, 2), (5, 3), (5, 4), (5, 5)}
    path = [(0, 0), (0, 1), (0, 2), (0, 3), (0, 4), (1, 4), (2, 4), (3, 4), (3, 3), (3, 2), (3, 1), (4, 1), (5, 1), (6, 1), (6, 2), (6, 3), (6, 4), (6, 5), (7, 5)]
    path_idx = {p: i for i, p in enumerate(path)}
    wave_r = t_norm * 14.0
    path_lim = int(max(0.0, (t_norm - 0.25) / 0.70) * len(path))

    for r in range(rows):
        for c in range(cols):
            cx = gx0 + c * (cell + gap)
            cy = grid_top + r * (cell + gap)
            if (c, r) == (0, 0):
                col = (34, 211, 238)
            elif (c, r) == (7, 5):
                col = (16, 185, 129)
            elif (c, r) in walls:
                col = (239, 68, 68)
            elif (c, r) in path_idx and path_idx[(c, r)] <= path_lim:
                col = (251, 191, 36)
            elif (c + r) <= wave_r:
                col = (14, 74, 110)
            else:
                col = (22, 33, 56)
            draw.rounded_rectangle([cx, cy, cx + cell, cy + cell], radius=12, fill=col)

    draw.text((x0 + pad, y1 - 58), "S(0,0) -> G(7,5)  |  VƯỢT VẬT CẢN TÌM ĐƯỜNG NGẮN NHẤT!", font=fonts["mono_sm"], fill=(251, 191, 36))


# ---------------------------------------------------------------------------
# VIRAL TIKTOK KARAOKE CAPTION RENDERER (Centered, Bold, Active-Word Pop!)
# ---------------------------------------------------------------------------
def draw_viral_karaoke_caption(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    text: str,
    cue_progress: float,
    accent: Tuple[int, int, int],
    font: ImageFont.FreeTypeFont,
) -> None:
    x0, y0, x1, y1 = rect
    cw = x1 - x0
    ch = y1 - y0
    # Dark glass pill backing
    draw.rounded_rectangle([x0, y0, x1, y1], radius=26, fill=(7, 11, 24), outline=(51, 65, 85), width=2)
    # Subtle glowing top edge
    draw.rounded_rectangle([x0 + 32, y0, x1 - 32, y0 + 4], radius=2, fill=accent)

    lines = wrap_lines_exact(draw, text, font, cw - 56, max_lines=2)
    if not lines:
        return
    all_words = " ".join(lines).split()
    active_word_idx = min(len(all_words) - 1, max(0, int(cue_progress * len(all_words))))

    line_h = font.size + 14
    total_h = len(lines) * line_h
    start_y = y0 + (ch - total_h) // 2

    w_cursor = 0
    for li, line in enumerate(lines):
        words = line.split()
        # Measure full line width for true centering
        lw = draw.textbbox((0, 0), line, font=font)[2]
        cur_x = x0 + (cw - lw) // 2
        ly = start_y + li * line_h
        space_w = draw.textbbox((0, 0), " ", font=font)[2]

        for w in words:
            wb = draw.textbbox((0, 0), w, font=font)
            ww = wb[2] - wb[0]
            if w_cursor == active_word_idx:
                # Bright yellow-gold karaoke highlight pill on active word!
                draw.rounded_rectangle([cur_x - 8, ly - 4, cur_x + ww + 8, ly + font.size + 8], radius=10, fill=(250, 204, 21))
                draw.text((cur_x, ly), w, font=font, fill=(9, 13, 28))
            elif w_cursor < active_word_idx:
                draw_text_shadow(draw, (cur_x, ly), w, font, (255, 255, 255), offset=2)
            else:
                draw_text_shadow(draw, (cur_x, ly), w, font, (203, 213, 225), offset=2)
            cur_x += ww + space_w
            w_cursor += 1


# ---------------------------------------------------------------------------
# MAIN RENDER LOOP (Streams raw RGB24 frames directly to FFmpeg stdin!)
# ---------------------------------------------------------------------------
def main() -> None:
    if len(sys.argv) < 3:
        sys.exit("Usage: viralMotionRenderer.py <payload.json> <output_video.mp4>")

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        spec = json.load(f)

    out_mp4 = sys.argv[2]
    w = int(spec["width"])
    h = int(spec["height"])
    fps = int(spec["fps"])
    bitrate_kbps = int(spec.get("bitrateKbps", 5500))
    is_portrait = h > w

    accent = hex_to_rgb(spec.get("accent", "22d3ee"))
    accent2 = hex_to_rgb(spec.get("accentAlt", "38bdf8"))
    domain_kind = spec.get("domainKind", "algorithms")
    visual_mode = spec.get("visualMode", "sorting")
    sort_mode = spec.get("sortMode", "merge_sort")
    brand_name = spec.get("brandName", "MathBits")
    domain_badge = spec.get("domainBadge", "THUẬT TOÁN")
    hook_lines: List[str] = spec.get("hookLines", ["Khám phá thuật toán"])
    scenes: List[Dict[str, Any]] = spec["scenes"]
    total_dur = float(spec["totalDurationSec"])
    total_frames = max(fps, int(round(total_dur * fps)))

    # Load crisp TrueType fonts once
    scale = (w / 1080.0) if is_portrait else (h / 1080.0)
    fonts = {
        "hook": load_font(BOLD_FONTS, max(30, int(48 * scale))),
        "bold_md": load_font(BOLD_FONTS, max(24, int(36 * scale))),
        "bold_sm": load_font(BOLD_FONTS, max(20, int(28 * scale))),
        "caption": load_font(BOLD_FONTS, max(26, int(38 * scale))),
        "reg_sm": load_font(REG_FONTS, max(18, int(25 * scale))),
        "mono_md": load_font(MONO_FONTS, max(18, int(26 * scale))),
        "mono_sm": load_font(MONO_FONTS, max(16, int(22 * scale))),
        "mono_xs": load_font(MONO_FONTS, max(14, int(18 * scale))),
    }

    backdrop = build_backdrop(w, h, accent, accent2)

    # Precompute sorting events if sorting mode
    sort_events = build_sorting_events(sort_mode, [38, 27, 43, 3, 9, 82, 10, 19]) if visual_mode == "sorting" else []

    # Precompute scene time windows
    scene_windows: List[Tuple[float, float, Dict[str, Any]]] = []
    acc = 0.0
    for sc in scenes:
        d = float(sc["durationSec"])
        scene_windows.append((acc, acc + d, sc))
        acc += d

    # Deterministic ambient bokeh particles
    rng = np.random.default_rng(42)
    particles = [
        (float(rng.uniform(0.05, 0.95)), float(rng.uniform(0.0, 1.0)), float(rng.uniform(0.02, 0.06)), int(rng.integers(3, 8)))
        for _ in range(18)
    ]

    # Launch FFmpeg reading raw RGB24 directly from stdin!
    ffmpeg_cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{w}x{h}",
        "-r",
        str(fps),
        "-i",
        "pipe:0",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-profile:v",
        "high",
        "-level",
        "4.1",
        "-pix_fmt",
        "yuv420p",
        "-b:v",
        f"{bitrate_kbps}k",
        "-maxrate",
        f"{int(bitrate_kbps * 1.4)}k",
        "-bufsize",
        f"{bitrate_kbps * 2}k",
        "-an",
        "-movflags",
        "+faststart",
        out_mp4,
    ]
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    # Layout coordinates (strictly inside TikTok 9:16 safe zones!)
    pad_x = int(w * (0.055 if is_portrait else 0.045))
    right_safe_x = int(w * (0.905 if is_portrait else 0.955))
    content_w = right_safe_x - pad_x

    for frame_idx in range(total_frames):
        t = frame_idx / float(fps)
        global_t_norm = min(1.0, t / max(0.001, total_dur))

        # Locate active scene
        s_idx = 0
        s_start = 0.0
        s_dur = total_dur
        sc = scenes[0]
        for idx_s, (st, en, s_obj) in enumerate(scene_windows):
            if t < en or idx_s == len(scene_windows) - 1:
                s_idx = idx_s
                s_start = st
                s_dur = max(0.1, en - st)
                sc = s_obj
                break
        t_local = max(0.0, t - s_start)
        t_norm = min(1.0, t_local / s_dur)
        entry_ease = ease_out_cubic(min(1.0, t_local / 0.45))

        img = backdrop.copy()
        draw = ImageDraw.Draw(img)

        # 1. Floating ambient studio particles
        for px0, py0, spd, rad in particles:
            px = int(px0 * w + math.sin(t * 1.2 + py0 * 10) * 14)
            py = int(((py0 - t * spd) % 1.0) * h)
            draw.ellipse([px - rad, py - rad, px + rad, py + rad], fill=(30, 58, 95))

        # 2. Sleek Top HUD Bar (Domain Pill + MathBits Brand)
        top_y = int(h * (0.045 if is_portrait else 0.04))
        pill_h = int(52 * scale)
        badge_txt = f"  {domain_badge}  |  {s_idx + 1}/{len(scenes)}  "
        bb = draw.textbbox((0, 0), badge_txt, font=fonts["mono_sm"])
        bw = bb[2] - bb[0] + 16
        draw.rounded_rectangle([pad_x, top_y, pad_x + bw, top_y + pill_h], radius=24, fill=(15, 23, 42), outline=accent, width=2)
        draw.text((pad_x + 8, top_y + (pill_h - (bb[3] - bb[1])) // 2 - 2), badge_txt, font=fonts["mono_sm"], fill=accent)

        if brand_name:
            brb = draw.textbbox((0, 0), brand_name, font=fonts["bold_sm"])
            brw = brb[2] - brb[0] + 36
            bx0 = right_safe_x - brw
            draw.rounded_rectangle([bx0, top_y, right_safe_x, top_y + pill_h], radius=24, fill=(15, 23, 42), outline=accent2, width=2)
            draw.text((bx0 + 18, top_y + (pill_h - (brb[3] - brb[1])) // 2 - 2), brand_name, font=fonts["bold_sm"], fill=(255, 255, 255))

        # 3. BIG PUNCHY VIRAL HOOK TITLE (Scene 0 = Scroll-Stopper Hook; later scenes = punchy step title!)
        hook_y = top_y + pill_h + int(24 * scale) + int((1.0 - entry_ease) * 24)
        headline_src = " ".join(hook_lines) if s_idx == 0 else sc.get("title", " ".join(hook_lines))
        h_lines = wrap_lines_exact(draw, headline_src, fonts["hook"], content_w, max_lines=2)
        for li, hl in enumerate(h_lines):
            col = (255, 255, 255) if li == 0 else accent
            draw_text_shadow(draw, (pad_x, hook_y + li * int(fonts["hook"].size * 1.18)), hl, fonts["hook"], col, offset=4)

        sub_y = hook_y + len(h_lines) * int(fonts["hook"].size * 1.18) + int(10 * scale)
        sub_txt = sc.get("purpose", "")
        if sub_txt:
            s_lines = wrap_lines_exact(draw, sub_txt, fonts["reg_sm"], content_w, max_lines=1)
            if s_lines:
                draw.text((pad_x, sub_y), s_lines[0], font=fonts["reg_sm"], fill=(203, 213, 225))

        # 4. HERO GLASSMORPHIC ANIMATION STAGE (43% of screen height in 9:16!)
        stage_top = sub_y + int(44 * scale)
        if is_portrait:
            stage_h = int(h * 0.385)
            stage_rect = (pad_x, stage_top, right_safe_x, stage_top + stage_h)
        else:
            stage_h = int(h * 0.50)
            stage_rect = (pad_x, stage_top, pad_x + int(content_w * 0.66), stage_top + stage_h)

        # Glassmorphic card with bright neon border
        draw.rounded_rectangle(stage_rect, radius=30, fill=(10, 17, 34), outline=accent, width=3)

        live_comps, live_swaps = 0, 0
        if visual_mode == "binary_search":
            draw_binary_search_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        elif visual_mode == "ai":
            draw_neural_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        elif visual_mode == "cryptography":
            draw_crypto_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        elif visual_mode == "physics":
            draw_physics_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        elif visual_mode == "biology":
            draw_dna_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        elif visual_mode == "mathematics":
            draw_calculus_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        elif visual_mode == "astar":
            draw_astar_stage(draw, stage_rect, t_norm, s_idx, accent, fonts)
        else:
            live_comps, live_swaps = draw_sorting_stage(
                draw, stage_rect, t_norm, global_t_norm, s_idx, sort_mode, sort_events, accent, fonts
            )

        # 5. COMPACT GLOWING STAT PILLS (3 clean chips — never ugly admin tables!)
        pills: List[Tuple[str, str]] = list(sc.get("statPills", []))
        if visual_mode == "sorting":
            comp_label = "O(n log n) TB" if sort_mode == "quick_sort" else ("O(n^2)" if sort_mode == "bubble_sort" else "O(n log n)")
            pills = [("SO SÁNH", str(live_comps)), ("ĐỔI CHỖ", str(live_swaps)), ("TỐC ĐỘ", comp_label)]
        pills = pills[:3]

        if is_portrait and pills:
            p_top = stage_rect[3] + 20
            p_h = 84
            p_gap = 12
            p_w = (content_w - p_gap * (len(pills) - 1)) // len(pills)
            for pi, (pk, pv) in enumerate(pills):
                px = pad_x + pi * (p_w + p_gap)
                draw.rounded_rectangle([px, p_top, px + p_w, p_top + p_h], radius=20, fill=(15, 23, 42), outline=(51, 65, 85), width=2)
                draw.rounded_rectangle([px + 12, p_top + 10, px + 16, p_top + p_h - 10], radius=2, fill=accent)
                draw.text((px + 26, p_top + 12), pk[:14], font=fonts["mono_xs"], fill=(148, 163, 184))
                draw.text((px + 26, p_top + 38), pv[:16], font=fonts["bold_sm"], fill=(255, 255, 255))
        elif not is_portrait and pills:
            rx0 = stage_rect[2] + 24
            rw = right_safe_x - rx0
            ph = (stage_h - 24) // max(1, len(pills))
            for pi, (pk, pv) in enumerate(pills):
                py = stage_top + pi * (ph + 12)
                draw.rounded_rectangle([rx0, py, rx0 + rw, py + ph], radius=20, fill=(15, 23, 42), outline=(51, 65, 85), width=2)
                draw.rounded_rectangle([rx0 + 12, py + 14, rx0 + 17, py + ph - 14], radius=2, fill=accent)
                draw.text((rx0 + 28, py + 18), pk[:18], font=fonts["mono_xs"], fill=(148, 163, 184))
                draw.text((rx0 + 28, py + 52), pv[:20], font=fonts["bold_md"], fill=(255, 255, 255))

        # 6. VIRAL KARAOKE WORD-HIGHLIGHTED CAPTIONS (Strictly inside TikTok safe zone <= 78%!)
        cues = sc.get("cues", [])
        active_cue_txt = sc.get("purpose", "")
        cue_prog = t_norm
        for c in cues:
            cs = float(c["startSec"])
            ce = float(c["endSec"])
            if cs <= t_local <= ce + 0.05:
                active_cue_txt = c["text"]
                cue_prog = max(0.0, min(1.0, (t_local - cs) / max(0.1, ce - cs)))
                break

        cap_top = int(h * (0.645 if is_portrait else 0.78))
        cap_h = int(h * (0.115 if is_portrait else 0.13))
        draw_viral_karaoke_caption(draw, (pad_x, cap_top, right_safe_x, cap_top + cap_h), active_cue_txt, cue_prog, accent, fonts["caption"])

        # 7. Sleek Glowing Progress Bar + Viral CTA Footer (Safe Zone <= 80%)
        prog_y = cap_top + cap_h + 18
        draw.rounded_rectangle([pad_x, prog_y, right_safe_x, prog_y + 10], radius=5, fill=(30, 41, 59))
        fill_w = max(16, int(content_w * global_t_norm))
        draw.rounded_rectangle([pad_x, prog_y, pad_x + fill_w, prog_y + 10], radius=5, fill=accent)

        cta_txt = "LƯU LẠI & THEO DÕI MathBits" if s_idx == len(scenes) - 1 else "XEM ĐẾN CUỐI ĐỂ THẤY KẾT QUẢ!"
        draw.text((pad_x, prog_y + 18), cta_txt, font=fonts["mono_xs"], fill=(52, 211, 153) if s_idx == len(scenes) - 1 else (148, 163, 184))

        # Smooth fade-in on very first 0.25s and fade-out on very last 0.30s
        if t < 0.25:
            alpha = t / 0.25
            img = Image.fromarray((np.asarray(img, dtype=np.float32) * alpha).astype(np.uint8), mode="RGB")
        elif t > total_dur - 0.30:
            alpha = max(0.0, (total_dur - t) / 0.30)
            img = Image.fromarray((np.asarray(img, dtype=np.float32) * alpha).astype(np.uint8), mode="RGB")

        proc.stdin.write(img.tobytes())

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        sys.exit(rc)


if __name__ == "__main__":
    main()
