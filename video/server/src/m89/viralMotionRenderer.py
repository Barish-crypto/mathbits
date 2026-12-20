"""
M8.9 Viral TikTok Motion Graphics Renderer v2 (60fps RGB24 -> FFmpeg stdin)
Upgraded for zero black intro, distinct per-scene animated diagrams, true 60fps
pulsing neurons/synapses/charts, natural keyword-emphasized captions, and full
balanced 9:16 vertical composition.
"""
from __future__ import annotations

import json
import math
import os
import re
import subprocess
import sys
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

try:
    from viralVisualAtoms import render_visual_atoms_into
except ImportError:
    try:  # package-relative when imported as m89.viralMotionRenderer
        from .viralVisualAtoms import render_visual_atoms_into  # type: ignore
    except ImportError:
        # Loaded via importlib spec_from_file_location: own dir is not on
        # sys.path and there is no parent package. Add it explicitly.
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from viralVisualAtoms import render_visual_atoms_into

try:
    import pictogram_library as _pictogram_extra
except Exception:
    try:
        from . import pictogram_library as _pictogram_extra  # type: ignore
    except Exception:
        _pictogram_extra = None  # type: ignore

try:
    import scene_graph_renderer as _scene_graph
except ImportError:
    try:  # package-relative when imported as m89.viralMotionRenderer
        from . import scene_graph_renderer as _scene_graph  # type: ignore
    except ImportError:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        try:
            import scene_graph_renderer as _scene_graph
        except Exception:  # graph là đường chính nhưng hỏng import không được crash renderer
            _scene_graph = None  # type: ignore


def hex_to_rgb(h: str) -> Tuple[int, int, int]:
    s = h.strip().lstrip("#").replace("0x", "")
    if len(s) != 6:
        return (34, 211, 238)
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * max(0.0, min(1.0, t))


def lerp_rgb(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (int(c1[0] + (c2[0] - c1[0]) * t), int(c1[1] + (c2[1] - c1[1]) * t), int(c1[2] + (c2[2] - c1[2]) * t))


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def ease_in_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2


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
    # Linux: prefer Liberation (Arial metrics) / Noto over DejaVu (much wider;
    # hooks authored against Segoe/Arial overflow 2 lines in DejaVu).
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
REG_FONTS = [
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]
MONO_FONTS = [
    "C:/Windows/Fonts/consolab.ttf",
    "C:/Windows/Fonts/consola.ttf",
    "C:/Windows/Fonts/lucon.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansMono-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
]

KEYWORD_RE = re.compile(
    r"^(ai|relu|sigmoid|mse|gradient|transformer|attention|self-?attention|multi-?head|softmax|query|key|value|token|llm|nash|pareto|tit-for-tat|dilemma|chaos|butterfly|lorenz|lyapunov|rsa|euler|shor|https|modulo|ciphertext|plaintext|sha-?256|nonce|bitcoin|blockchain|merkle|avalanche|quicksort|mergesort|merge|bubble|pivot|dna|mrna|codon|helicase|polymerase|crispr|cas9|sgrna|pam|ngg|nhej|hdr|quantum|qubit|bell|chsh|epr|spin|superposition|entanglement|rk4|a\*|dijkstra|min-heap|google|maps|pagerank|markov|fourier|fft|bayes|fibonacci|phi|1\.618|137\.5°|schwarzschild|spaghettification|kelvin|boyle|charles|pv|nrt|ph|bohr|carbon|proton|electron|axit|bazơ|h2o|hydro|oxy|atp|co2|o2|glucose|calvin|c6h12o6|newton|kepler|elip|km/s|o\([^)]+\)|f\([^)]+\)|y\^|a-t|c-g|20|50%|50\.000|1|2\.6|2\.83|3|45°|9\.81|3\.71|107\.8|9\.00|0\.85|triệu|tỷ|bước|lần|o\(1\)|o\(n\)|o\(n\^2\)|log|logarit)$",
    re.IGNORECASE,
)


def is_emphasis_word(word: str) -> bool:
    raw = word.strip()
    if raw.count("(") != raw.count(")") or raw.count("[") != raw.count("]"):
        return False
    clean = re.sub(r"^[,.;:!?\"'()—-]+|[,.;:!?\"'()—-]+$", "", raw)
    if not clean:
        return False
    if re.match(r"^(?:O\([^)]+\)|dp\[[^\]]+\](?:\[[^\]]+\])*)$", raw.strip(",.;:!?\"'—-"), re.IGNORECASE):
        return True
    if KEYWORD_RE.match(clean):
        return True
    if any(ch.isdigit() for ch in clean) and len(clean) >= 2:
        return True
    if clean.isupper() and len(clean) >= 2 and "(" not in clean and ")" not in clean:
        return True
    return False


_ATOMIC_CAPTION_TOKEN_RE = re.compile(
    r"O\([^)]+\)[,.;:!?]?|dp\[[^\]]+\](?:\[[^\]]+\])*[,.;:!?]?|\S+",
    re.IGNORECASE,
)


def tokenize_caption_line(line: str) -> List[str]:
    """Tokenize a caption line keeping Big-O / DP expressions like O(n log n) or O(N·W) intact."""
    return _ATOMIC_CAPTION_TOKEN_RE.findall(line)


def build_backdrop(w: int, h: int, accent: Tuple[int, int, int], accent2: Tuple[int, int, int]) -> Image.Image:
    """Pre-render deep obsidian-indigo studio backdrop with dual neon radial glow & subtle dot grid."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / float(w)
    yn = yy / float(h)

    r = 6.0 + 10.0 * yn
    g = 10.0 + 12.0 * yn
    b = 24.0 + 26.0 * yn

    d1 = np.sqrt((xn - 0.16) ** 2 * 1.4 + (yn - 0.12) ** 2 * 2.2)
    g1 = np.exp(-d1 * d1 * 3.2) * 0.34

    d2 = np.sqrt((xn - 0.85) ** 2 * 1.4 + (yn - 0.52) ** 2 * 2.0)
    g2 = np.exp(-d2 * d2 * 3.0) * 0.28

    d3 = np.sqrt((xn - 0.45) ** 2 * 1.1 + (yn - 0.90) ** 2 * 2.5)
    g3 = np.exp(-d3 * d3 * 3.2) * 0.24

    r = np.clip(r + accent[0] * (g1 + g3) + accent2[0] * g2, 0, 255).astype(np.uint8)
    g = np.clip(g + accent[1] * (g1 + g3) + accent2[1] * g2, 0, 255).astype(np.uint8)
    b = np.clip(b + accent[2] * (g1 + g3) + accent2[2] * g2, 0, 255).astype(np.uint8)

    arr = np.stack([r, g, b], axis=-1)
    step = 44
    grid_mask = ((np.arange(h)[:, None] % step) == 0) & ((np.arange(w)[None, :] % step) == 0)
    arr[grid_mask] = np.clip(arr[grid_mask].astype(np.int16) + 18, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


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
    out = lines[:max_lines]
    # Rebalance 2-line captions when greedy wrapping leaves a short/orphan tail (e.g. "đỏ!" or "hạn Tc")
    # or drops words; also penalize splitting common 2-syllable Vietnamese compounds across lines.
    covers_all = " ".join(out) == " ".join(words)
    vi_no_split_last = {
        "tới", "siêu", "hiệu", "hiện", "từ", "điện", "vật", "nhiệt", "năng",
        "mạng", "tinh", "lượng", "cộng", "đường", "thuyết", "cặp", "nam",
    }
    tail_w = draw.textbbox((0, 0), out[1], font=font)[2] if len(out) == 2 else max_w
    needs_rebalance = (
        not covers_all
        or (len(out) == 2 and (len(out[1].split()) == 1 or (len(words) >= 6 and len(out[1].split()) <= 2) or tail_w < max_w * 0.36))
    )
    if max_lines == 2 and len(words) >= 3 and needs_rebalance:
        best: Optional[List[str]] = None
        best_score = 10**9
        for i in range(1, len(words)):
            l1 = " ".join(words[:i])
            l2 = " ".join(words[i:])
            w1 = draw.textbbox((0, 0), l1, font=font)[2]
            w2 = draw.textbbox((0, 0), l2, font=font)[2]
            if w1 <= max_w and w2 <= max_w:
                last_tok = words[i - 1].lower().strip(",.;:!?()—-")
                pen = 160 if last_tok in vi_no_split_last else 0
                score = abs(w1 - w2) + pen
                if score < best_score:
                    best_score = score
                    best = [l1, l2]
        if best is not None:
            return best
    return out


def wrap_all_lines(draw, text, font, max_w):
    """Greedy wrap giữ trọn mọi từ (không bỏ đuôi, không ellipsis)."""
    words = " ".join(str(text or "").split()).split()
    lines, cur = [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if draw.textbbox((0, 0), cand, font=font)[2] <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def fit_text_block(draw, text, max_w, base_size, min_size=34, max_lines=3,
                   candidates=None):
    """Headline/caption/label: co font + xuống dòng cho trọn chữ.

    Ưu tiên font lớn nhất mà wrap trọn trong max_lines; chữ quá dài thì
    co tiếp dưới min_size thay vì cắt cụt/ellipsis. Trả (lines, font).
    """
    txt = " ".join(str(text or "").split()).strip()
    if not txt:
        return [], load_font(candidates or BOLD_FONTS, base_size)
    size = int(base_size)
    while size >= 20:
        fnt = load_font(candidates or BOLD_FONTS, size)
        lines = wrap_all_lines(draw, txt, fnt, max_w)
        if len(lines) <= max_lines and all(
            draw.textbbox((0, 0), ln, font=fnt)[2] <= max_w for ln in lines
        ):
            return lines, fnt
        size -= 2
    fnt = load_font(candidates or BOLD_FONTS, 20)
    return wrap_all_lines(draw, txt, fnt, max_w), fnt


def fit_headline(draw, text, max_w, base_size):
    """Headline trọn chữ: ưu tiên 2 dòng co font; chỉ xuống 3 dòng khi
    bản 2 dòng phải co dưới ngưỡng đọc rõ (44px ở 1080)."""
    lines2, font2 = fit_text_block(draw, text, max_w, base_size,
                                   min_size=42, max_lines=2)
    if font2.size >= 44:
        return lines2, font2
    lines3, font3 = fit_text_block(draw, text, max_w, base_size,
                                   min_size=42, max_lines=3)
    if font3.size > font2.size + 6:
        return lines3, font3
    return lines2, font2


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
    draw.text((x, y), text, font=font, fill=fill, stroke_width=2, stroke_fill=(0, 0, 0))


# ---------------------------------------------------------------------------
# REAL SORTING TRACE GENERATOR
# ---------------------------------------------------------------------------
def build_sorting_events(mode: str, init_vals: List[int]) -> List[Dict[str, Any]]:
    arr = list(init_vals)
    events: List[Dict[str, Any]] = []
    comps = 0
    swaps = 0

    def rec(kind: str, i: int, j: int, pivot: int = -1, note: str = "") -> None:
        events.append({"kind": kind, "i": i, "j": j, "pivot": pivot, "state": list(arr), "comps": comps, "swaps": swaps, "note": note})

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
                rec("compare", j, hi, pivot=hi, note=f"So sánh {arr[j]} vs Pivot {piv_val}")
                if arr[j] <= piv_val:
                    if i != j:
                        swaps += 1
                        rec("swap", i, j, pivot=hi, note=f"Đổi chỗ {arr[i]} <-> {arr[j]}")
                        arr[i], arr[j] = arr[j], arr[i]
                    i += 1
            if i != hi:
                swaps += 1
                rec("swap", i, hi, pivot=i, note=f"Khóa Pivot {piv_val} tại [{i}]")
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
                rec("compare", lo + li, mid + 1 + ri, pivot=mid, note=f"Trộn {left[li]} vs {right[ri]}")
                if left[li] <= right[ri]:
                    arr[k] = left[li]
                    li += 1
                else:
                    swaps += 1
                    arr[k] = right[ri]
                    ri += 1
                rec("place", k, mid, pivot=mid, note=f"Đặt {arr[k]} -> [{k}]")
                k += 1
            while li < len(left):
                arr[k] = left[li]
                li += 1
                rec("place", k, mid, pivot=mid, note=f"Đặt {arr[k]} -> [{k}]")
                k += 1
            while ri < len(right):
                arr[k] = right[ri]
                ri += 1
                rec("place", k, mid, pivot=mid, note=f"Đặt {arr[k]} -> [{k}]")
                k += 1
        msort(0, len(arr) - 1)

    events.append({"kind": "done", "i": -1, "j": -1, "pivot": -1, "state": list(arr), "comps": comps, "swaps": swaps, "note": "HOÀN TẤT — MẢNG TĂNG DẦN!"})
    return events


# ---------------------------------------------------------------------------
# DOMAIN HERO STAGE RENDERERS (Distinct Per-Scene Views + Dynamic 30fps Motion!)
# ---------------------------------------------------------------------------
def draw_sorting_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    global_t_norm: float,
    scene_idx: int,
    sort_mode: str,
    events: List[Dict[str, Any]],
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> Tuple[int, int]:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36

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
    base_y = y1 - 86
    chart_h = sh - 200

    algo_title = "QUICKSORT  |  PHÂN HOẠCH PIVOT" if sort_mode == "quick_sort" else ("BUBBLE SORT  |  NỔI BỌT CẶP KỀ" if sort_mode == "bubble_sort" else "MERGE SORT  |  CHIA ĐỂ TRỊ O(n log n)")
    draw.text((x0 + pad, y0 + 22), algo_title, font=fonts["mono_sm"], fill=accent)

    note = ev.get("note", "")
    nb = draw.textbbox((0, 0), note, font=fonts["mono_xs"])
    nw = nb[2] - nb[0]
    if x0 + sw - pad - nw > x0 + pad + 260:
        draw.text((x1 - pad - nw, y0 + 24), note, font=fonts["mono_xs"], fill=(251, 191, 36) if sweep_prog == 0 else (52, 211, 153))

    for k in range(1, 5):
        gy = int(base_y - chart_h * (k / 5.0))
        draw.line([(x0 + pad, gy), (x1 - pad, gy)], fill=(30, 41, 59), width=1)

    is_swap = ev["kind"] == "swap" and ev["i"] != ev["j"]
    ease_s = ease_in_out_cubic(sub_t)

    piv_idx = ev.get("pivot", -1)
    if sort_mode == "quick_sort" and 0 <= piv_idx < n and sweep_prog == 0:
        piv_h = max(36, int((chart_h * state[piv_idx]) / max_val))
        py = base_y - piv_h
        draw.line([(x0 + pad, py), (x1 - pad, py)], fill=(236, 72, 153), width=3)
        draw.rounded_rectangle([x0 + pad, y0 + 54, x0 + pad + 168, y0 + 88], radius=10, fill=(131, 24, 67), outline=(236, 72, 153), width=2)
        draw.text((x0 + pad + 14, y0 + 61), f"PIVOT = {state[piv_idx]}", font=fonts["mono_xs"], fill=(253, 242, 248))

    active_set = {ev["i"], ev["j"]} if is_swap else set()
    draw_order = [k for k in range(n) if k not in active_set] + [k for k in range(n) if k in active_set]

    for idx_b in draw_order:
        val = state[idx_b]
        bh = max(40, int((chart_h * val) / max_val))
        bx = float(start_x + idx_b * (bar_w + gap))
        lift = 0.0

        if is_swap and idx_b == ev["i"]:
            target_x = float(start_x + ev["j"] * (bar_w + gap))
            bx = lerp(bx, target_x, ease_s)
            lift = math.sin(ease_s * math.pi) * 32.0
        elif is_swap and idx_b == ev["j"]:
            target_x = float(start_x + ev["i"] * (bar_w + gap))
            bx = lerp(bx, target_x, ease_s)
            lift = -math.sin(ease_s * math.pi) * 18.0

        by = base_y - bh - lift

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
        if (is_swap and idx_b in (ev["i"], ev["j"])) or (sweep_prog > 0 and idx_b <= int(sweep_prog * (n + 1))):
            draw.rounded_rectangle([ix0 - 4, iy0 - 4, ix1 + 4, iy1 + 4], radius=16, outline=top_col, width=3)

        draw.rounded_rectangle([ix0, iy0, ix1, iy1], radius=14, fill=col)
        draw.rounded_rectangle([ix0 + 3, iy0 + 3, ix1 - 3, min(iy1 - 2, iy0 + 12)], radius=6, fill=top_col)

        v_str = str(val)
        vb = draw.textbbox((0, 0), v_str, font=fonts["mono_md"])
        draw_text_shadow(draw, (ix0 + (bar_w - (vb[2] - vb[0])) / 2, iy0 - 36), v_str, fonts["mono_md"], (255, 255, 255), offset=2)

        idx_str = f"[{idx_b}]"
        ib = draw.textbbox((0, 0), idx_str, font=fonts["mono_xs"])
        draw.text((start_x + idx_b * (bar_w + gap) + (bar_w - (ib[2] - ib[0])) / 2, base_y + 14), idx_str, font=fonts["mono_xs"], fill=(100, 116, 139))

    if is_swap:
        ax0 = start_x + ev["i"] * (bar_w + gap) + bar_w // 2
        ax1 = start_x + ev["j"] * (bar_w + gap) + bar_w // 2
        draw.arc([min(ax0, ax1), base_y + 32, max(ax0, ax1), base_y + 72], start=0, end=180, fill=(251, 191, 36), width=4)

    return ev["comps"], ev["swaps"]


def draw_neural_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """
    4 DISTINCT per-scene Neural Network animations with genuine 30fps motion:
      - Scene 0: Input -> Hidden Weight Multiplication Beams + live dot-product readout
      - Scene 1: Animated ReLU(z) vs Sigmoid(z) Activation Function Graph with moving sweep orb
      - Scene 2: Forward Prediction y^ vs Target y Duel Meters + pulsing MSE Error bracket
      - Scene 3: Animated Backpropagation Reverse Gradient Waves + Live Descending MSE Loss Curve
    """
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36

    if scene_idx == 0:
        # SCENE 0: INPUTS -> WEIGHTED SYNAPSE BEAMS -> HIDDEN NEURONS (LIVE MULTIPLICATION!)
        draw.text((x0 + pad, y0 + 22), "CẢNH 1  |  NHÂN TRỌNG SỐ w·x + b THEO THỜI GIAN THỰC", font=fonts["mono_sm"], fill=(56, 189, 248))

        in_x = x0 + int(sw * 0.16)
        hid_x = x0 + int(sw * 0.56)
        out_x = x0 + int(sw * 0.86)
        top_y = y0 + 88
        net_h = int(sh * 0.62)

        in_vals = [0.85, 0.42, 0.91]
        weights = [[0.78, -0.34, 0.62], [0.51, 0.93, -0.28], [-0.40, 0.66, 0.84], [0.35, 0.48, 0.72]]
        in_pts = [(in_x, top_y + int((i + 0.5) * net_h / 3)) for i in range(3)]
        hid_pts = [(hid_x, top_y + int((j + 0.5) * net_h / 4)) for j in range(4)]
        out_pts = [(out_x, top_y + int((k + 0.5) * net_h / 2)) for k in range(2)]

        # Continuous global-time signal wave firing from Input -> Hidden -> Output!
        for i, (ax, ay) in enumerate(in_pts):
            for j, (bx, by) in enumerate(hid_pts):
                p = (t * 0.95 + i * 0.23 + j * 0.14) % 1.0
                active_glow = math.sin(p * math.pi)
                line_col = lerp_rgb((40, 52, 78), (168, 85, 247), active_glow * 0.95)
                draw.line([(ax, ay), (bx, by)], fill=line_col, width=4 if active_glow > 0.5 else 2)
                # Comet trail + glowing orb
                p0 = max(0.0, p - 0.14)
                tx0, ty0 = int(lerp(ax, bx, p0)), int(lerp(ay, by, p0))
                px, py = int(lerp(ax, bx, p)), int(lerp(ay, by, p))
                draw.line([(tx0, ty0), (px, py)], fill=(192, 132, 252), width=6)
                draw.ellipse([px - 9, py - 9, px + 9, py + 9], fill=(168, 85, 247))
                draw.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(255, 255, 255))

        for j, (ax, ay) in enumerate(hid_pts):
            for k, (bx, by) in enumerate(out_pts):
                p = (t * 0.85 + 0.45 + j * 0.18 + k * 0.25) % 1.0
                draw.line([(ax, ay), (bx, by)], fill=(38, 56, 86), width=2)
                px, py = int(lerp(ax, bx, p)), int(lerp(ay, by, p))
                draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(56, 189, 248))

        # Pulsing Input Nodes with live values
        for i, (nx, ny) in enumerate(in_pts):
            pulse = 0.5 + 0.5 * math.sin(t * 5.2 + i * 1.4)
            r = int(30 + 6 * pulse)
            draw.ellipse([nx - r - 8, ny - r - 8, nx + r + 8, ny + r + 8], outline=(56, 189, 248), width=2)
            draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=(12, 34, 64), outline=(125, 211, 252), width=4)
            lbl = f"x{i}"
            lb = draw.textbbox((0, 0), lbl, font=fonts["mono_sm"])
            draw.text((nx - (lb[2] - lb[0]) / 2, ny - 14), lbl, font=fonts["mono_sm"], fill=(255, 255, 255))
            draw.text((nx - 24, ny + r + 6), f"{in_vals[i]:.2f}", font=fonts["mono_xs"], fill=(125, 211, 252))

        # Pulsing Hidden Nodes firing bright when pulses arrive
        for j, (nx, ny) in enumerate(hid_pts):
            pulse = 0.5 + 0.5 * math.sin(t * 6.0 - j * 0.9)
            r = int(28 + 7 * pulse)
            ring_r = int(r + 6 + 10 * ((t * 1.1 + j * 0.25) % 1.0))
            draw.ellipse([nx - ring_r, ny - ring_r, nx + ring_r, ny + ring_r], outline=(139, 92, 246), width=2)
            draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=(38, 18, 68), outline=(216, 180, 254), width=4)
            lbl = f"h{j}"
            lb = draw.textbbox((0, 0), lbl, font=fonts["mono_sm"])
            draw.text((nx - (lb[2] - lb[0]) / 2, ny - 12), lbl, font=fonts["mono_sm"], fill=(255, 255, 255))

        for k, (nx, ny) in enumerate(out_pts):
            r = 26
            draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=(8, 42, 38), outline=(52, 211, 153), width=4)
            lbl = f"y{k}"
            lb = draw.textbbox((0, 0), lbl, font=fonts["mono_sm"])
            draw.text((nx - (lb[2] - lb[0]) / 2, ny - 12), lbl, font=fonts["mono_sm"], fill=(167, 243, 208))

        # Live animated formula bar at bottom of stage
        live_z = 0.40 + 0.85 * math.sin(t * 2.1)
        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(168, 85, 247), width=2)
        draw.text((x0 + pad + 24, y1 - 92), f"z = w0·x0 + w1·x1 + w2·x2 + b   =   {live_z:+.2f}", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((x0 + pad + 24, y1 - 54), "Mỗi liên kết nhân trọng số riêng -> lọc đặc trưng đầu vào", font=fonts["mono_xs"], fill=(203, 213, 225))

    elif scene_idx == 1:
        # SCENE 1: LIVE ANIMATED ReLU(z) vs Sigmoid(z) ACTIVATION CURVE STAGE!
        draw.text((x0 + pad, y0 + 22), "CẢNH 2  |  HÀM KÍCH HOẠT PHI TUYẾN ReLU(z) & SIGMOID", font=fonts["mono_sm"], fill=(216, 180, 254))

        gx0, gy0 = x0 + pad + 24, y0 + 86
        gx1, gy1 = x1 - pad - 16, y1 - 160
        gw, gh = gx1 - gx0, gy1 - gy0
        cx = gx0 + gw // 2
        cy = gy0 + int(gh * 0.78)

        # Axes + subtle grid
        for k in range(-3, 4):
            xx = cx + int((k / 3.5) * (gw / 2))
            draw.line([(xx, gy0), (xx, gy1)], fill=(25, 35, 58), width=1)
        draw.line([(gx0, cy), (gx1, cy)], fill=(148, 163, 184), width=3)
        draw.line([(cx, gy0), (cx, gy1)], fill=(148, 163, 184), width=3)
        draw.text((gx1 - 36, cy + 8), "z", font=fonts["mono_sm"], fill=(148, 163, 184))
        draw.text((cx + 12, gy0 + 4), "a(z)", font=fonts["mono_sm"], fill=(148, 163, 184))

        def z_to_px(zv: float, av: float) -> Tuple[int, int]:
            px = int(cx + (zv / 3.5) * (gw * 0.48))
            py = int(cy - (av / 3.2) * (gh * 0.72))
            return (px, py)

        # Draw Sigmoid curve (scaled x2.2 for visibility)
        sig_pts = [z_to_px(-3.4 + k * 0.1, (1.0 / (1.0 + math.exp(-(-3.4 + k * 0.1)))) * 2.2) for k in range(69)]
        draw.line(sig_pts, fill=(56, 189, 248), width=5)

        # Draw ReLU curve: max(0, z)
        relu_pts = [z_to_px(-3.4 + k * 0.1, max(0.0, -3.4 + k * 0.1)) for k in range(69)]
        draw.line(relu_pts, fill=(192, 132, 252), width=6)

        # Live sweeping input z moving smoothly back and forth across [-3.0, +3.0]!
        z_cur = -3.0 + 6.0 * (0.5 - 0.5 * math.cos(t_norm * math.pi * 2.0))
        relu_val = max(0.0, z_cur)
        sig_val = 1.0 / (1.0 + math.exp(-z_cur))

        rx, ry = z_to_px(z_cur, relu_val)
        sx, sy = z_to_px(z_cur, sig_val * 2.2)
        draw.line([(rx, gy0), (rx, gy1)], fill=(250, 204, 21), width=2)

        # Glowing moving orbs on BOTH curves!
        pulse = 4 + int(5 * (0.5 + 0.5 * math.sin(t * 10.0)))
        draw.ellipse([rx - 14 - pulse, ry - 14 - pulse, rx + 14 + pulse, ry + 14 + pulse], outline=(216, 180, 254), width=3)
        draw.ellipse([rx - 12, ry - 12, rx + 12, ry + 12], fill=(250, 204, 21))
        draw.ellipse([sx - 10, sy - 10, sx + 10, sy + 10], fill=(56, 189, 248), outline=(255, 255, 255), width=2)

        # Legend pills
        draw.rounded_rectangle([gx0 + 12, gy0 + 14, gx0 + 250, gy0 + 52], radius=10, fill=(38, 18, 68), outline=(192, 132, 252), width=2)
        draw.text((gx0 + 24, gy0 + 22), "ReLU = max(0, z)", font=fonts["mono_xs"], fill=(233, 213, 255))
        draw.rounded_rectangle([gx0 + 12, gy0 + 62, gx0 + 250, gy0 + 100], radius=10, fill=(12, 34, 64), outline=(56, 189, 248), width=2)
        draw.text((gx0 + 24, gy0 + 70), "Sigmoid = 1/(1+e^-z)", font=fonts["mono_xs"], fill=(186, 230, 253))

        # Live animated readout bar
        draw.rounded_rectangle([x0 + pad, y1 - 124, x1 - pad, y1 - 26], radius=18, fill=(15, 23, 46), outline=(56, 189, 248), width=2)
        draw.text((x0 + pad + 24, y1 - 106), f"z = {z_cur:+.2f}   ->   ReLU = {relu_val:.2f}   |   Sigmoid = {sig_val:.2f}", font=fonts["bold_sm"], fill=(250, 204, 21))
        status = "VÙNG KÍCH HOẠT (> 0): Tín hiệu đi qua mạnh mẽ!" if z_cur > 0 else "VÙNG TẮT (<= 0): ReLU khóa tín hiệu âm về 0!"
        draw.text((x0 + pad + 24, y1 - 62), status, font=fonts["mono_xs"], fill=(52, 211, 153) if z_cur > 0 else (248, 113, 113))

    elif scene_idx == 2:
        # SCENE 2: FORWARD PREDICTION y^ vs TARGET y DUEL METERS + PULSING MSE ERROR!
        draw.text((x0 + pad, y0 + 22), "CẢNH 3  |  SO SÁNH DỰ ĐOÁN y^ vs ĐÁP ÁN THẬT (MSE)", font=fonts["mono_sm"], fill=(52, 211, 153))

        # Animate prediction improving dynamically across the scene (0.28 -> 0.89 toward Target 1.00)
        yhat = lerp(0.28, 0.89, ease_in_out_cubic(t_norm))
        target = 1.00
        mse = (target - yhat) ** 2

        bar_base_y = y1 - 165
        bar_max_h = sh - 300
        bar_w = int(sw * 0.22)
        bx1 = x0 + int(sw * 0.16)
        bx2 = x0 + int(sw * 0.56)

        # Target meter (fixed 1.00 emerald)
        th = bar_max_h
        draw.rounded_rectangle([bx2, bar_base_y - th, bx2 + bar_w, bar_base_y], radius=22, fill=(16, 185, 129), outline=(167, 243, 208), width=3)
        draw.text((bx2 + 18, bar_base_y - th - 42), "ĐÁP ÁN y = 1.00", font=fonts["mono_sm"], fill=(110, 231, 183))

        # Prediction meter (growing dynamically!)
        ph = max(48, int(bar_max_h * yhat))
        pred_col = lerp_rgb((239, 68, 68), (56, 189, 248), yhat)
        draw.rounded_rectangle([bx1, bar_base_y - ph, bx1 + bar_w, bar_base_y], radius=22, fill=pred_col, outline=(255, 255, 255), width=3)
        draw.text((bx1 + 6, bar_base_y - ph - 42), f"DỰ ĐOÁN y^ = {yhat:.2f}", font=fonts["mono_sm"], fill=(250, 204, 21))

        # Pulsing crimson error gap bracket between y^ and y!
        gap_top = bar_base_y - th
        gap_bot = bar_base_y - ph
        mid_x = (bx1 + bar_w + bx2) // 2
        if gap_bot - gap_top > 18:
            draw.line([(bx1 + bar_w + 12, gap_top), (bx2 - 12, gap_top)], fill=(248, 113, 113), width=2)
            draw.line([(bx1 + bar_w + 12, gap_bot), (bx2 - 12, gap_bot)], fill=(248, 113, 113), width=2)
            draw.line([(mid_x, gap_top), (mid_x, gap_bot)], fill=(244, 63, 94), width=5)
            err_y = (gap_top + gap_bot) // 2 - 20
            draw.rounded_rectangle([mid_x - 86, err_y, mid_x + 86, err_y + 42], radius=12, fill=(127, 29, 29), outline=(248, 113, 113), width=2)
            draw.text((mid_x - 70, err_y + 10), f"SAI LỆCH: {target - yhat:.2f}", font=fonts["mono_xs"], fill=(254, 226, 226))

        # Live MSE formula readout box
        draw.rounded_rectangle([x0 + pad, y1 - 124, x1 - pad, y1 - 26], radius=18, fill=(15, 23, 46), outline=(244, 63, 94) if mse > 0.1 else (52, 211, 153), width=3)
        draw.text((x0 + pad + 24, y1 - 106), f"MSE = (y - y^)^2  =  ({target:.2f} - {yhat:.2f})^2  =  {mse:.4f}", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((x0 + pad + 24, y1 - 62), "Sai số càng nhỏ => mạng dự đoán càng chính xác!", font=fonts["mono_xs"], fill=(203, 213, 225))

    else:
        # SCENE 3: TRUE REVERSE BACKPROPAGATION GRADIENT WAVES + ANIMATED MSE DESCENT CURVE!
        draw.text((x0 + pad, y0 + 22), "CẢNH 4  |  LAN TRUYỀN NGƯỢC & HẠ GRADIENT GIẢM MSE", font=fonts["mono_sm"], fill=(251, 191, 36))

        # Top half: Reverse gradient pulses flowing RIGHT -> LEFT (Output -> Hidden -> Input)!
        layers = [3, 4, 2]
        lx = [x0 + int(sw * 0.16), x0 + int(sw * 0.50), x0 + int(sw * 0.84)]
        net_top = y0 + 74
        net_h = int(sh * 0.40)
        pts = [[(lx[li], net_top + int((ni + 0.5) * (net_h / cnt))) for ni in range(cnt)] for li, cnt in enumerate(layers)]

        for li in range(len(layers) - 1, 0, -1):
            for a_idx, (ax, ay) in enumerate(pts[li]):
                for b_idx, (bx, by) in enumerate(pts[li - 1]):
                    # Reverse pulse flowing from layer li -> li-1!
                    p = (t * 1.15 + a_idx * 0.21 + b_idx * 0.13 + (2 - li) * 0.35) % 1.0
                    glow = math.sin(p * math.pi)
                    draw.line([(ax, ay), (bx, by)], fill=lerp_rgb((55, 32, 48), (244, 63, 94), glow), width=3)
                    p0 = max(0.0, p - 0.15)
                    tx0, ty0 = int(lerp(ax, bx, p0)), int(lerp(ay, by, p0))
                    px, py = int(lerp(ax, bx, p)), int(lerp(ay, by, p))
                    draw.line([(tx0, ty0), (px, py)], fill=(251, 191, 36), width=5)
                    draw.ellipse([px - 7, py - 7, px + 7, py + 7], fill=(244, 63, 94))
                    draw.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(255, 255, 255))

        for li, col_pts in enumerate(pts):
            for ni, (nx, ny) in enumerate(col_pts):
                pulse = 0.5 + 0.5 * math.sin(t * 7.0 + li + ni)
                r = int(23 + 5 * pulse)
                col = lerp_rgb((244, 63, 94), (16, 185, 129), t_norm)
                draw.ellipse([nx - r, ny - r, nx + r, ny + r], fill=(15, 23, 42), outline=col, width=4)
                lbl = f"x{ni}" if li == 0 else (f"w{ni}" if li == 1 else "dL")
                lb = draw.textbbox((0, 0), lbl, font=fonts["mono_xs"])
                draw.text((nx - (lb[2] - lb[0]) / 2, ny - 10), lbl, font=fonts["mono_xs"], fill=(255, 255, 255))

        # Bottom half: Large dynamic MSE Loss Descent Chart with shaded fill + live Epoch/MSE readout!
        gx0, gy0 = x0 + pad, y0 + int(sh * 0.54)
        gx1, gy1 = x1 - pad, y1 - 28
        draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=20, fill=(8, 13, 28), outline=(52, 211, 153), width=2)

        epoch = max(1, int(lerp(1, 100, ease_out_cubic(t_norm))))
        cur_loss = 0.68 * math.exp(-3.4 * ease_out_cubic(t_norm)) + 0.018
        draw.text((gx0 + 22, gy0 + 16), f"EPOCH {epoch:3d}/100   |   MSE LOSS = {cur_loss:.4f} ↓", font=fonts["bold_sm"], fill=(52, 211, 153))

        # Axes inside loss box
        px0, py0, px1, py1 = gx0 + 36, gy0 + 68, gx1 - 28, gy1 - 36
        draw.line([(px0, py1), (px1, py1)], fill=(100, 116, 139), width=2)
        draw.line([(px0, py0), (px0, py1)], fill=(100, 116, 139), width=2)

        steps = 60
        draw_n = max(2, int(steps * max(0.08, ease_out_cubic(t_norm))))
        curve_pts = []
        for k in range(draw_n):
            u = k / float(steps - 1)
            cx_p = int(lerp(px0, px1, u))
            loss_norm = math.exp(-3.4 * u)
            cy_p = int(lerp(py1 - 10, py0 + 8, loss_norm))
            curve_pts.append((cx_p, cy_p))

        # Shaded vertical glow bars underneath curve
        for cx_p, cy_p in curve_pts[::2]:
            draw.line([(cx_p, cy_p + 4), (cx_p, py1 - 2)], fill=(12, 74, 62), width=4)

        if len(curve_pts) >= 2:
            draw.line(curve_pts, fill=(52, 211, 153), width=6)
            hx, hy = curve_pts[-1]
            draw.line([(hx, py0), (hx, py1)], fill=(250, 204, 21), width=2)
            draw.ellipse([hx - 13, hy - 13, hx + 13, hy + 13], outline=(110, 231, 183), width=3)
            draw.ellipse([hx - 8, hy - 8, hx + 8, hy + 8], fill=(250, 204, 21))


def draw_binary_search_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36
    arr = [3, 8, 12, 17, 24, 31, 45, 58]
    n = len(arr)

    if scene_idx <= 1:
        hdr = "MẢNG ĐÃ SẮP XẾP  |  TÌM TARGET = 31 (BƯỚC 1: CHIA ĐÔI)" if scene_idx == 0 else "THU HẸP [4..7]  |  CHẠM ĐÍCH 31 CHỈ SAU 2 BƯỚC!"
        draw.text((x0 + pad, y0 + 24), hdr, font=fonts["mono_sm"], fill=(52, 211, 153) if scene_idx == 1 else accent)

        gap = 12
        cell_w = max(46, int((sw - pad * 2 - gap * (n - 1)) / n))
        cell_h = min(150, int(sh * 0.28))
        row_w = n * cell_w + (n - 1) * gap
        row_x = x0 + (sw - row_w) // 2
        row_y = y0 + int(sh * 0.36)

        discard_prog = ease_in_out_cubic((t_norm - 0.35) / 0.45) if scene_idx == 0 else 1.0
        found_pulse = 0.5 + 0.5 * math.sin(t * 8.0)

        for i, val in enumerate(arr):
            cx = row_x + i * (cell_w + gap)
            eliminated = (scene_idx == 1 and i <= 3) or (scene_idx == 0 and i <= 3 and discard_prog > 0.05)
            is_mid = (scene_idx == 0 and i == 3) or (scene_idx == 1 and i == 5)
            is_found = scene_idx == 1 and i == 5

            dy = int(24 * discard_prog) if (i <= 3 and scene_idx == 0) else (24 if (i <= 3 and scene_idx == 1) else 0)
            cy = row_y + dy

            if is_found:
                halo = int(6 + 9 * found_pulse)
                draw.rounded_rectangle([cx - halo, cy - halo, cx + cell_w + halo, cy + cell_h + halo], radius=22, outline=(52, 211, 153), width=4)
                bg, rim, txt_col = (16, 185, 129), (167, 243, 208), (2, 6, 23)
            elif is_mid:
                bg, rim, txt_col = (245, 158, 11), (254, 240, 138), (2, 6, 23)
            elif eliminated:
                bg, rim, txt_col = (15, 23, 42), (51, 65, 85), (71, 85, 105)
            else:
                bg, rim, txt_col = (14, 58, 96), accent, (248, 250, 252)

            draw.rounded_rectangle([cx, cy, cx + cell_w, cy + cell_h], radius=18, fill=bg, outline=rim, width=3)
            if eliminated and discard_prog > 0.4:
                draw.line([(cx + 12, cy + 12), (cx + cell_w - 12, cy + cell_h - 12)], fill=(239, 68, 68), width=3)

            vs = str(val)
            vb = draw.textbbox((0, 0), vs, font=fonts["bold_md"])
            draw.text((cx + (cell_w - (vb[2] - vb[0])) / 2, cy + (cell_h - (vb[3] - vb[1])) / 2 - 4), vs, font=fonts["bold_md"], fill=txt_col)
            idx_s = f"[{i}]"
            ib = draw.textbbox((0, 0), idx_s, font=fonts["mono_xs"])
            draw.text((cx + (cell_w - (ib[2] - ib[0])) / 2, cy + cell_h + 10), idx_s, font=fonts["mono_xs"], fill=(100, 116, 139))

        low_pos = lerp(0.0, 4.0, discard_prog) if scene_idx == 0 else 4.0
        mid_pos = 3.0 if scene_idx == 0 else lerp(3.0, 5.0, ease_out_cubic(min(1.0, t_norm * 2.2)))
        for label, pos_f, pcol in [("LOW", low_pos, accent), ("FOUND!" if scene_idx == 1 else "MID", mid_pos, (52, 211, 153) if scene_idx == 1 else (251, 191, 36)), ("HIGH", 7.0, (167, 139, 250))]:
            px = row_x + int(pos_f * (cell_w + gap) + cell_w // 2)
            lb = draw.textbbox((0, 0), label, font=fonts["mono_xs"])
            lw = lb[2] - lb[0]
            draw.rounded_rectangle([px - lw // 2 - 12, row_y - 68, px + lw // 2 + 12, row_y - 34], radius=12, fill=(15, 23, 42), outline=pcol, width=2)
            draw.text((px - lw // 2, row_y - 62), label, font=fonts["mono_xs"], fill=pcol)
            draw.line([(px, row_y - 34), (px, row_y - 8)], fill=pcol, width=3)

        msg = "arr[3] = 17 < 31  =>  LOẠI BỎ NỬA TRÁI [0..3]!" if scene_idx == 0 else "arr[5] = 31 == 31  =>  KHỚP MỤC TIÊU TẠI [5]!"
        mb = draw.textbbox((0, 0), msg, font=fonts["bold_sm"])
        draw.rounded_rectangle([x0 + pad, y1 - 102, x1 - pad, y1 - 30], radius=18, fill=(15, 23, 42), outline=(52, 211, 153) if scene_idx == 1 else (251, 191, 36), width=2)
        draw.text((x0 + (sw - (mb[2] - mb[0])) / 2, y1 - 84), msg, font=fonts["bold_sm"], fill=(52, 211, 153) if scene_idx == 1 else (251, 191, 36))
    else:
        draw.text((x0 + pad, y0 + 24), "CUỘC ĐUA TỐC ĐỘ  |  n = 1,000,000 PHẦN TỬ", font=fonts["mono_sm"], fill=(52, 211, 153))
        max_w = sw - pad * 2
        p_lin = ease_out_cubic(min(1.0, t_norm * 1.15))
        p_bin = ease_out_cubic(min(1.0, t_norm * 2.4))

        by1 = y0 + int(sh * 0.28)
        draw.text((x0 + pad, by1 - 44), "Tuyến tính O(n) — Duyệt từng ô một", font=fonts["bold_sm"], fill=(248, 113, 113))
        draw.rounded_rectangle([x0 + pad, by1, x0 + pad + max_w, by1 + 70], radius=18, fill=(30, 41, 59))
        draw.rounded_rectangle([x0 + pad, by1, x0 + pad + max(48, int(max_w * p_lin)), by1 + 70], radius=18, fill=(239, 68, 68))
        draw.text((x0 + pad + 20, by1 + 19), f"{int(1_000_000 * p_lin):,} bước...", font=fonts["bold_sm"], fill=(255, 255, 255))

        by2 = y0 + int(sh * 0.58)
        draw.text((x0 + pad, by2 - 44), "Tìm kiếm nhị phân O(log2 n) — Chia đôi liên tục", font=fonts["bold_sm"], fill=(52, 211, 153))
        draw.rounded_rectangle([x0 + pad, by2, x0 + pad + max_w, by2 + 70], radius=18, fill=(30, 41, 59))
        draw.rounded_rectangle([x0 + pad, by2, x0 + pad + max(150, int(max_w * 0.26 * p_bin)), by2 + 70], radius=18, fill=(16, 185, 129))
        draw.text((x0 + pad + 20, by2 + 19), f"CHỈ {max(1, int(20 * p_bin))} BƯỚC!", font=fonts["bold_sm"], fill=(2, 6, 23))

        draw.text((x0 + pad, y1 - 80), "NHANH GẤP 50,000 LẦN KHI n = 1 TRIỆU!", font=fonts["bold_sm"], fill=(251, 191, 36))


def draw_crypto_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """4 distinct 30fps Bitcoin / SHA-256 stages:
      - Scene 0: Linked Blockchain Blocks (PrevHash -> MerkleRoot -> Nonce chain)
      - Scene 1: SHA-256 Avalanche Effect (1 char change -> ~50% bits flipped!)
      - Scene 2: Live Nonce Mining & Difficulty Target 0000... Matrix
      - Scene 3+: Block Sealed (0000a9f4...) & O(1) Global Node Verification
    """
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 32
    stage = min(3, max(0, int(scene_idx)))

    if stage == 0:
        draw.text((x0 + pad, y0 + 22), "CẤU TRÚC CHUỖI KHỐI BITCOIN (BLOCKCHAIN)", font=fonts["mono_sm"], fill=accent)
        box_w = int((sw - pad * 2 - 48) / 3)
        box_h = min(230, int(sh * 0.46))
        by0 = y0 + int(sh * 0.26)
        blocks = [
            ("#840,000", "00008c1a", "Merkle: a4f2", "Nonce: 18402", (56, 189, 248)),
            ("#840,001", "00008c1a", "Merkle: 7b9e", "Nonce: 31904", (167, 139, 250)),
            ("#840,002", "00003e9f", "Merkle: d1c0", "Nonce: 42187", (52, 211, 153)),
        ]
        pulse = int(t * 4.2) % 3
        pulse_phase = (t * 4.2) % 1.0
        for i, (num, prev_h, mrk, nc, col) in enumerate(blocks):
            bx0 = x0 + pad + i * (box_w + 24)
            bx1 = bx0 + box_w
            is_hi = i == pulse
            bob = int(6 * math.sin(t * 9.0 + i)) if is_hi else 0
            bg_fill = (20, 35, 62) if is_hi else (15, 23, 42)
            draw.rounded_rectangle([bx0, by0 + bob, bx1, by0 + box_h + bob], radius=18, fill=bg_fill, outline=col if is_hi else (71, 85, 105), width=5 if is_hi else 2)
            draw.text((bx0 + 14, by0 + 16 + bob), f"BLOCK {num}", font=fonts["mono_sm"], fill=col)
            draw.text((bx0 + 14, by0 + 62 + bob), f"Prev: {prev_h}", font=fonts["mono_xs"], fill=(203, 213, 225))
            draw.text((bx0 + 14, by0 + 102 + bob), mrk, font=fonts["mono_xs"], fill=(148, 163, 184))
            draw.text((bx0 + 14, by0 + 142 + bob), nc, font=fonts["mono_xs"], fill=(251, 191, 36))
            # Live animated hash sweep bar inside active block
            if is_hi:
                sweep = int((box_w - 28) * pulse_phase)
                draw.rounded_rectangle([bx0 + 14, by0 + box_h - 32 + bob, bx0 + 14 + max(18, sweep), by0 + box_h - 18 + bob], radius=6, fill=col)
            if i < 2:
                ax0, ax1 = bx1 + 2, bx1 + 22
                ay = by0 + box_h // 2 + bob
                flow_w = max(6, int(18 * (0.5 + 0.5 * math.sin(t * 11.0 + i))))
                draw.line([(ax0, ay), (ax0 + flow_w, ay)], fill=(52, 211, 153), width=4)
                draw.line([(ax0 + flow_w, ay), (ax1, ay)], fill=(30, 64, 90), width=4)
        # Animated SHA-256 verification pulse orb traveling along the blockchain
        orb_x = int(lerp(x0 + pad + 20, x1 - pad - 20, (t * 1.15) % 1.0))
        orb_y = by0 + box_h + 36 + int(5 * math.sin(t * 14.0))
        draw.line([(x0 + pad + 20, orb_y), (x1 - pad - 20, orb_y)], fill=(30, 41, 59), width=6)
        draw.line([(x0 + pad + 20, orb_y), (orb_x, orb_y)], fill=(52, 211, 153), width=6)
        draw.ellipse([orb_x - 12, orb_y - 12, orb_x + 12, orb_y + 12], fill=(250, 204, 21), outline=(255, 255, 255), width=2)
        for j in range(5):
            px = int(lerp(x0 + pad + 30, x1 - pad - 30, (t * 0.9 + j * 0.17) % 1.0))
            py = by0 + int((j * 23 + t * 90) % (box_h + 24))
            draw.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(56, 189, 248))
        draw.text((x0 + pad, y1 - 68), "Sửa 1 giao dịch cũ => Toàn bộ PrevHash phía sau sụp đổ!", font=fonts["mono_sm"], fill=(251, 191, 36))
        return

    if stage == 1:
        draw.text((x0 + pad, y0 + 22), "HIỆU ỨNG TUYẾT LỞ SHA-256 (AVALANCHE EFFECT)", font=fonts["mono_sm"], fill=(244, 63, 94))
        box1_y0, box1_y1 = y0 + 68, y0 + int(sh * 0.31)
        draw.rounded_rectangle([x0 + pad, box1_y0, x1 - pad, box1_y1], radius=16, fill=(15, 23, 42), outline=(56, 189, 248), width=3)
        draw.text((x0 + pad + 18, box1_y0 + 14), 'INPUT A: "MathBits"  ->  SHA-256:', font=fonts["mono_sm"], fill=(56, 189, 248))
        h1 = "4f8a9c12e7b03d55a19f08c4e2b761d9"
        h2 = "c91e3b77a04f82d16e5c90a3b8142f6e"
        draw.text((x0 + pad + 18, box1_y0 + 50), h1, font=fonts["mono_md"], fill=(226, 232, 240))

        # Animated 32-cell bit-flip avalanche strip in the middle
        strip_y0 = box1_y1 + 20
        strip_h = max(46, int(sh * 0.14))
        strip_y1 = strip_y0 + strip_h
        n_cells = len(h2)
        cell_gap = 4
        cell_w = max(12, int((sw - pad * 2 - cell_gap * (n_cells - 1)) / n_cells))
        scan_pos = int(((t * 0.65 + t_norm * 0.6) % 1.0) * n_cells)
        flipped_cnt = 0
        for idx in range(n_cells):
            bx = x0 + pad + idx * (cell_w + cell_gap)
            diff = h2[idx] != h1[idx]
            active_wave = idx <= max(scan_pos, int(n_cells * (0.25 + 0.75 * t_norm)))
            if diff and active_wave:
                flipped_cnt += 1
            pulse = 0.5 + 0.5 * math.sin(t * 7.0 + idx * 0.45)
            if idx == scan_pos:
                fc, oc = (250, 204, 21), (255, 255, 255)
            elif active_wave and diff:
                fc = lerp_rgb((159, 18, 57), (244, 63, 94), pulse)
                oc = (251, 113, 133)
            elif active_wave:
                fc, oc = (16, 78, 62), (52, 211, 153)
            else:
                fc, oc = (24, 34, 56), (51, 65, 85)
            draw.rounded_rectangle([bx, strip_y0, bx + cell_w, strip_y1], radius=5, fill=fc, outline=oc, width=2 if idx == scan_pos else 1)

        # Bottom INPUT B card with live scanning beam + bit-flip counter
        box2_y0 = strip_y1 + 20
        box2_y1 = y1 - 102
        draw.rounded_rectangle([x0 + pad, box2_y0, x1 - pad, box2_y1], radius=16, fill=(15, 23, 42), outline=(244, 63, 94), width=3)
        draw.text((x0 + pad + 18, box2_y0 + 16), 'INPUT B: "MathBitS" (đổi đúng 1 chữ S!):', font=fonts["mono_sm"], fill=(244, 63, 94))
        reveal = max(6, int(len(h2) * min(1.0, 0.25 + t_norm * 0.85)))
        cx = x0 + pad + 18
        cy = box2_y0 + 56
        step_x = max(16, int((sw - pad * 2 - 40) / len(h2)))
        for idx in range(reveal):
            ch = h2[idx]
            diff = ch != h1[idx]
            col = (250, 204, 21) if idx == scan_pos else ((244, 63, 94) if diff else (52, 211, 153))
            draw.text((cx + idx * step_x, cy), ch, font=fonts["mono_md"], fill=col)
        # Live percentage bar inside bottom card
        pct = min(51.2, 18.0 + 33.2 * (0.5 + 0.5 * math.sin(t * 2.2) * 0.15 + t_norm * 0.85))
        bar_y = min(box2_y1 - 28, cy + 44)
        bar_x0, bar_x1 = x0 + pad + 18, x1 - pad - 18
        draw.rounded_rectangle([bar_x0, bar_y, bar_x1, bar_y + 14], radius=7, fill=(30, 41, 59))
        fill_w = max(24, int((bar_x1 - bar_x0) * (pct / 100.0)))
        draw.rounded_rectangle([bar_x0, bar_y, bar_x0 + fill_w, bar_y + 14], radius=7, fill=(244, 63, 94))
        draw.text((x0 + pad, y1 - 68), f"Đổi đúng 1 KÝ TỰ => ~{pct:.1f}% BIT (131/256) ĐẢO NGẪU NHIÊN!", font=fonts["mono_sm"], fill=(251, 191, 36))
        return

    if stage == 2:
        draw.text((x0 + pad, y0 + 22), "THỢ ĐÀO DÒ NONCE ĐẠT NGƯỠNG 0000... (PROOF OF WORK)", font=fonts["mono_sm"], fill=accent)
        nonce = int(10420 + t * 2800)
        draw.rounded_rectangle([x0 + pad, y0 + 70, x1 - pad, y0 + 148], radius=18, fill=(15, 23, 42), outline=accent, width=3)
        draw.text((x0 + pad + 24, y0 + 94), f"NONCE = {nonce:,}   |   MỤC TIÊU: HASH < TARGET (0000...)", font=fonts["bold_sm"], fill=(251, 191, 36))

        cols, rows = 8, 4
        gap = 10
        grid_top = y0 + 174
        cell_w = int((sw - pad * 2 - gap * (cols - 1)) / cols)
        cell_h = min(84, int((sh - 310 - gap * (rows - 1)) / rows))
        tick = int(t * 14)
        for r in range(rows):
            for c in range(cols):
                cx = x0 + pad + c * (cell_w + gap)
                cy = grid_top + r * (cell_h + gap)
                idx = r * cols + c
                bit = (idx * 17 + tick * 7 + scene_idx * 13) % 2
                bg = (245, 158, 11) if bit == 1 else (24, 34, 56)
                draw.rounded_rectangle([cx, cy, cx + cell_w, cy + cell_h], radius=12, fill=bg)
                ch = f"{(idx * 5 + tick) % 16:x}"
                cb = draw.textbbox((0, 0), ch, font=fonts["mono_md"])
                draw.text((cx + (cell_w - (cb[2] - cb[0])) / 2, cy + (cell_h - (cb[3] - cb[1])) / 2 - 2), ch, font=fonts["mono_md"], fill=(2, 6, 23) if bit == 1 else (148, 163, 184))
        draw.text((x0 + pad, y1 - 68), "Không có đường tắt — chỉ có thử hàng tỷ Nonce mỗi giây!", font=fonts["mono_sm"], fill=(251, 191, 36))
        return

    # Stage 3+: Block Sealed & O(1) Global Verification
    draw.text((x0 + pad, y0 + 22), "KHÓA BLOCK THÀNH CÔNG — XÁC MINH TOÀN CẦU O(1)!", font=fonts["mono_sm"], fill=(52, 211, 153))
    draw.rounded_rectangle([x0 + pad, y0 + 74, x1 - pad, y0 + 174], radius=18, fill=(6, 78, 59), outline=(52, 211, 153), width=4)
    draw.text((x0 + pad + 24, y0 + 92), "NONCE HỢP LỆ = 42,187   |   SEALED!", font=fonts["bold_sm"], fill=(255, 255, 255))
    draw.text((x0 + pad + 24, y0 + 132), "SHA-256: 0000a9f4c81e7b20d5f1...  <  TARGET", font=fonts["mono_sm"], fill=(167, 243, 208))

    # 6 global nodes verifying in 1ms
    ny0 = y0 + 216
    node_w = int((sw - pad * 2 - 24) / 3)
    node_h = min(92, int((sh - 340) / 2))
    lit = max(1, int(min(6, 1 + t_norm * 6.5)))
    for i in range(6):
        r, c = divmod(i, 3)
        nx0 = x0 + pad + c * (node_w + 12)
        ny = ny0 + r * (node_h + 14)
        ok = i < lit
        draw.rounded_rectangle([nx0, ny, nx0 + node_w, ny + node_h], radius=14, fill=(15, 23, 42), outline=(52, 211, 153) if ok else (71, 85, 105), width=3 if ok else 2)
        draw.text((nx0 + 14, ny + 14), f"NODE #{i + 1}", font=fonts["mono_sm"], fill=(52, 211, 153) if ok else (148, 163, 184))
        draw.text((nx0 + 14, ny + 48), "OK (1ms)" if ok else "Kiểm tra...", font=fonts["mono_xs"], fill=(167, 243, 208) if ok else (148, 163, 184))
    draw.text((x0 + pad, y1 - 68), "Đào cực khó (hàng tỷ lần) — nhưng xác minh chỉ 1 phép băm O(1)!", font=fonts["mono_sm"], fill=(52, 211, 153))


def draw_physics_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps Physics Projectile stages: Launch Vectors -> Earth vs Mars -> Air Drag RK4."""
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36

    stage_titles = [
        "CẢNH 1  |  PHÂN TÍCH VẬN TỐC v0 & GÓC BẮN 45° (TRÁI ĐẤT)",
        "CẢNH 2  |  ĐUA TẦM XA: TRÁI ĐẤT (g=9.81) vs SAO HỎA (g=3.71)",
        "CẢNH 3  |  CHÂN KHÔNG vs LỰC CẢN KHÔNG KHÍ (MÔ PHỎNG RK4)",
    ]
    draw.text(
        (x0 + pad, y0 + 22),
        stage_titles[min(scene_idx, len(stage_titles) - 1)],
        font=fonts["mono_sm"],
        fill=accent,
    )

    ax0, ay0 = x0 + pad + 20, y0 + 86
    ax1, ay1 = x1 - pad - 14, y1 - 138
    gw = max(60, ax1 - ax0)
    gh = max(60, ay1 - ay0)

    # Ground + vertical height axis
    draw.line([(ax0, ay1), (ax1, ay1)], fill=(148, 163, 184), width=3)
    draw.line([(ax0, ay0), (ax0, ay1)], fill=(148, 163, 184), width=3)

    prog_u = ease_out_cubic(min(1.0, t_norm * 1.1))

    # ------------------------------------------------------------------
    # SCENE 0: Velocity Vector Decomposition (vx, vy) + Earth Parabola
    # ------------------------------------------------------------------
    if scene_idx == 0:
        n_pts = max(2, int(70 * prog_u))
        pts = [
            (
                ax0 + int(gw * 0.86 * (k / 69.0)),
                ay1 - int(gh * 0.72 * 4 * (k / 69.0) * (1 - k / 69.0)),
            )
            for k in range(n_pts)
        ]
        if len(pts) >= 2:
            draw.line(pts, fill=(56, 189, 248), width=6)
            bx, by = pts[-1]
            # Live vx & vy velocity vector arrows on the moving projectile
            u_cur = (n_pts - 1) / 69.0
            vx_len = 86
            vy_len = int(86 * (1.0 - 2.0 * u_cur))
            draw.line([(bx, by), (bx + vx_len, by)], fill=(52, 211, 153), width=4)
            draw.line([(bx, by), (bx, by - vy_len)], fill=(250, 204, 21), width=4)
            draw.ellipse([bx - 14, by - 14, bx + 14, by + 14], fill=(254, 240, 138), outline=(56, 189, 248), width=4)

        draw.rounded_rectangle([ax0 + 14, ay0 + 10, ax0 + 360, ay0 + 54], radius=12, fill=(12, 34, 64), outline=(56, 189, 248), width=2)
        draw.text((ax0 + 28, ay0 + 20), "v0 = 20 m/s  |  Góc θ = 45°", font=fonts["mono_sm"], fill=(125, 211, 252))

        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(56, 189, 248), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), f"Tầm xa Trái Đất: R = v0^2·sin(2θ)/g = {40.8 * prog_u:.1f} m", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((fbox[0] + 22, fbox[1] + 50), "vx = const (xanh lá)  |  vy giảm đều do trọng lực g = 9.81 m/s^2", font=fonts["mono_xs"], fill=(148, 163, 184))

    # ------------------------------------------------------------------
    # SCENE 1: Earth (40.8m) vs Mars (107.8m — 2.6x farther!) Race
    # ------------------------------------------------------------------
    elif scene_idx == 1:
        earth_n = max(2, int(60 * min(1.0, prog_u * 1.35)))
        earth_pts = [
            (ax0 + int(gw * 0.37 * (k / 59.0)), ay1 - int(gh * 0.34 * 4 * (k / 59.0) * (1 - k / 59.0)))
            for k in range(earth_n)
        ]
        if len(earth_pts) >= 2:
            draw.line(earth_pts, fill=(56, 189, 248), width=5)
            ex, ey = earth_pts[-1]
            draw.ellipse([ex - 11, ey - 11, ex + 11, ey + 11], fill=(56, 189, 248), outline=(255, 255, 255), width=2)

        mars_n = max(2, int(80 * prog_u))
        mars_pts = [
            (ax0 + int(gw * 0.94 * (k / 79.0)), ay1 - int(gh * 0.86 * 4 * (k / 79.0) * (1 - k / 79.0)))
            for k in range(mars_n)
        ]
        if len(mars_pts) >= 2:
            draw.line(mars_pts, fill=(251, 191, 36), width=6)
            mx, my = mars_pts[-1]
            draw.ellipse([mx - 16, my - 16, mx + 16, my + 16], fill=(254, 240, 138), outline=(245, 158, 11), width=4)

        draw.text((ax0 + 20, ay1 - int(gh * 0.42)), "Trái Đất (g=9.81): 40.8m", font=fonts["mono_xs"], fill=(56, 189, 248))
        draw.text((ax0 + int(gw * 0.30), ay0 + 14), "Sao Hỏa (g=3.71): 107.8m (XA 2.6x!)", font=fonts["mono_sm"], fill=(251, 191, 36))

        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(251, 191, 36), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), f"Sao Hỏa: {107.8 * prog_u:.1f} m   vs   Trái Đất: {40.8 * min(1.0, prog_u * 1.35):.1f} m", font=fonts["bold_sm"], fill=(251, 191, 36))
        draw.text((fbox[0] + 22, fbox[1] + 50), "Cùng 1 lực ném — Trọng trường yếu hơn 2.6x -> Tầm xa gấp 2.6x!", font=fonts["mono_xs"], fill=(110, 231, 183))

    # ------------------------------------------------------------------
    # SCENE 2+: Vacuum Symmetry vs Air Drag (RK4) Energy Loss
    # ------------------------------------------------------------------
    else:
        vac_pts = [
            (ax0 + int(gw * 0.90 * (k / 69.0)), ay1 - int(gh * 0.78 * 4 * (k / 69.0) * (1 - k / 69.0)))
            for k in range(70)
        ]
        # Dashed vacuum reference curve
        for k in range(0, len(vac_pts) - 1, 2):
            draw.line([vac_pts[k], vac_pts[k + 1]], fill=(56, 189, 248), width=4)

        # Asymmetric air-drag trajectory (drops steeper and lands ~30% shorter)
        drag_n = max(2, int(70 * prog_u))
        drag_pts = []
        for k in range(drag_n):
            u = k / 69.0
            dx_u = 0.64 * (1.0 - math.exp(-1.9 * u)) / (1.0 - math.exp(-1.9))
            dy_u = 0.62 * 4 * u * (1.0 - u) * (1.0 - 0.22 * u)
            drag_pts.append((ax0 + int(gw * dx_u), ay1 - int(gh * dy_u)))
        if len(drag_pts) >= 2:
            draw.line(drag_pts, fill=(244, 63, 94), width=6)
            dx_p, dy_p = drag_pts[-1]
            draw.ellipse([dx_p - 14, dy_p - 14, dx_p + 14, dy_p + 14], fill=(244, 63, 94), outline=(255, 255, 255), width=3)

        draw.text((ax0 + int(gw * 0.48), ay0 + 14), "Chân không (đối xứng): 40.8m", font=fonts["mono_xs"], fill=(56, 189, 248))
        draw.text((ax0 + 20, ay0 + 50), "Có lực cản không khí (RK4): 28.4m", font=fonts["mono_xs"], fill=(248, 113, 113))

        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(244, 63, 94), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), f"Lực cản khí động học làm mất ~{int(30 * prog_u)}% tầm xa!", font=fonts["bold_sm"], fill=(248, 113, 113))
        draw.text((fbox[0] + 22, fbox[1] + 50), "Động năng tiêu hao dần -> Quỹ đạo rơi dốc, mất tính đối xứng parabol!", font=fonts["mono_xs"], fill=(148, 163, 184))


def draw_action_potential_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps neurobiology scenes for Neuron Action Potential:
      - Scene 0: Resting membrane (-70 mV) with Na+/K+ gradient & -55 mV all-or-none threshold
      - Scene 1: Live Action Potential waveform (-70 -> -55 -> +40 mV Na+ influx -> -80 mV K+ efflux -> -70 mV)
      - Scene 2: Saltatory conduction along myelinated axon (Nodes of Ranvier, ~100 m/s vs ~1 m/s)
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 28
    stage = int(scene_idx) % 3

    if stage == 0:
        draw.text((x0 + pad, y0 + 22), "CẢNH 1  |  MÀNG NƠ-RON NGHỈ (-70 mV) & NGƯỠNG -55 mV", font=fonts["mono_sm"], fill=accent)
        mem_y = y0 + int(h * 0.48)
        # Lipid bilayer membrane
        draw.rounded_rectangle([x0 + pad, mem_y - 16, x1 - pad, mem_y + 16], radius=8, fill=(30, 41, 59), outline=(71, 85, 105), width=2)
        draw.text((x0 + pad + 10, mem_y - 60), "NGOÀI MÀNG: nhiều Na+ (+)", font=fonts["mono_xs"], fill=(250, 204, 21))
        draw.text((x0 + pad + 10, mem_y + 32), "TRONG MÀNG: nhiều K+ & Protein âm (-70 mV)", font=fonts["mono_xs"], fill=(56, 189, 248))

        # Voltage-gated Na+ channel in center
        cx = (x0 + x1) // 2
        gate_open = 1.0 if t_norm > 0.55 else 0.0
        gap = int(14 + 18 * gate_open)
        draw.rounded_rectangle([cx - 34 - gap // 2, mem_y - 26, cx - gap // 2, mem_y + 26], radius=6, fill=(250, 204, 21))
        draw.rounded_rectangle([cx + gap // 2, mem_y - 26, cx + 34 + gap // 2, mem_y + 26], radius=6, fill=(250, 204, 21))
        draw.text((cx - 56, mem_y - 96), "KÊNH Na+ " + ("MỞ!" if gate_open > 0.5 else "ĐÓNG"), font=fonts["mono_xs"], fill=(250, 204, 21))

        # Animated Na+ ions outside (rushing through when threshold crossed)
        for i in range(6):
            ix = int(x0 + pad + 50 + (w - 2 * pad - 100) * (i / 5.0))
            if gate_open > 0.5 and i in (2, 3):
                iy = int(lerp(mem_y - 75, mem_y + 75, ((t * 1.4 + i * 0.3) % 1.0)))
            else:
                iy = mem_y - 78 + int(8 * math.sin(t * 3.0 + i))
            draw.ellipse([ix - 12, iy - 12, ix + 12, iy + 12], fill=(250, 204, 21), outline=(255, 255, 255), width=1)
            draw.text((ix - 9, iy - 10), "Na", font=fonts["mono_xs"], fill=(2, 6, 23))

        # Voltage gauge bar at bottom
        vm = lerp(-70.0, -50.0, min(1.0, t_norm * 1.25))
        bar_x0, bar_x1, bar_y = x0 + pad, x1 - pad, y1 - 88
        draw.rounded_rectangle([bar_x0, bar_y, bar_x1, bar_y + 26], radius=8, fill=(15, 23, 42), outline=(51, 65, 85), width=2)
        thresh_x = int(lerp(bar_x0, bar_x1, (-55.0 - (-80.0)) / 120.0))
        cur_x = int(lerp(bar_x0, bar_x1, (vm - (-80.0)) / 120.0))
        fill_col = (52, 211, 153) if vm >= -55.0 else (56, 189, 248)
        draw.rounded_rectangle([bar_x0 + 2, bar_y + 2, max(bar_x0 + 12, cur_x), bar_y + 24], radius=6, fill=fill_col)
        draw.line([(thresh_x, bar_y - 8), (thresh_x, bar_y + 34)], fill=(244, 63, 94), width=3)
        draw.text((thresh_x - 36, bar_y - 32), "-55 mV", font=fonts["mono_xs"], fill=(248, 113, 113))
        draw.text((x0 + pad, y1 - 44), f"V_m = {vm:.1f} mV  |  Vượt -55 mV => Bùng phát TẤT CẢ HOẶC KHÔNG!", font=fonts["mono_xs"], fill=(203, 213, 225))
        return

    if stage == 1:
        draw.text((x0 + pad, y0 + 22), "CẢNH 2  |  ĐỒ THỊ ĐIỆN THẾ HOẠT ĐỘNG (mV / ms)", font=fonts["mono_sm"], fill=(250, 204, 21))
        gx0, gy0 = x0 + pad + 58, y0 + 82
        gx1, gy1 = x1 - pad - 18, y1 - 92
        draw.line([(gx0, gy0), (gx0, gy1)], fill=(100, 116, 139), width=3)
        draw.line([(gx0, gy1), (gx1, gy1)], fill=(100, 116, 139), width=3)

        def v_to_y(mv: float) -> int:
            return int(lerp(gy1, gy0, (mv - (-90.0)) / 140.0))

        # Horizontal reference lines (-70, -55, 0, +40)
        for mv, col, lbl in [(40, (52, 211, 153), "+40"), (0, (71, 85, 105), "0"), (-55, (244, 63, 94), "-55"), (-70, (56, 189, 248), "-70")]:
            ry = v_to_y(mv)
            draw.line([(gx0, ry), (gx1, ry)], fill=col if mv == -55 else (30, 41, 59), width=2)
            draw.text((x0 + pad, ry - 11), lbl, font=fonts["mono_xs"], fill=col)

        # Piecewise smooth Hodgkin-Huxley-like action potential curve (u in 0..1 -> mV)
        def ap_mv(u: float) -> float:
            if u < 0.18:
                return -70.0 + 15.0 * (u / 0.18) ** 2
            if u < 0.36:
                p = (u - 0.18) / 0.18
                return -55.0 + 95.0 * math.sin(p * math.pi * 0.5)
            if u < 0.62:
                p = (u - 0.36) / 0.26
                return 40.0 - 120.0 * (0.5 - 0.5 * math.cos(p * math.pi))
            p = (u - 0.62) / 0.38
            return -80.0 + 10.0 * (1.0 - math.exp(-3.5 * p))

        prog = min(1.0, max(0.05, t_norm * 1.05))
        steps = 70
        pts: List[Tuple[int, int]] = []
        for i in range(steps + 1):
            u = (i / steps) * prog
            px = int(lerp(gx0, gx1, u))
            py = v_to_y(ap_mv(u))
            pts.append((px, py))
        if len(pts) >= 2:
            draw.line(pts, fill=accent, width=5)
        hx, hy = pts[-1]
        cur_mv = ap_mv(prog)
        draw.ellipse([hx - 10, hy - 10, hx + 10, hy + 10], fill=(250, 204, 21), outline=(255, 255, 255), width=2)

        phase = (
            "1. Vượt ngưỡng (-55 mV)"
            if prog < 0.20
            else "2. KHỬ CỰC: Na+ tràn vào (+40 mV)"
            if prog < 0.40
            else "3. TÁI PHÂN CỰC: K+ thoát ra (-80 mV)"
            if prog < 0.68
            else "4. Hồi phục về điện thế nghỉ (-70 mV)"
        )
        draw.text((gx0 + 12, gy0 + 8), f"V_m = {cur_mv:+.0f} mV  |  {phase}", font=fonts["mono_xs"], fill=(250, 204, 21))
        draw.text((x0 + pad, y1 - 44), "Na+ vào => vọt +40 mV | K+ ra => hạ -80 mV | Chu kỳ ~2–3 ms", font=fonts["mono_xs"], fill=(203, 213, 225))
        return

    # Scene 2: Saltatory conduction along myelinated axon (~100 m/s)
    draw.text((x0 + pad, y0 + 22), "CẢNH 3  |  BAO MYELIN & DẪN TRUYỀN NHẢY CÓC (100 m/s)", font=fonts["mono_sm"], fill=(52, 211, 153))
    ay = y0 + int(h * 0.44)
    ax0, ax1 = x0 + pad + 20, x1 - pad - 20
    # Axon core
    draw.rounded_rectangle([ax0, ay - 12, ax1, ay + 12], radius=6, fill=(30, 41, 59), outline=(71, 85, 105), width=2)
    # 4 Myelin sheaths with Nodes of Ranvier between them
    seg_n = 4
    seg_w = (ax1 - ax0 - (seg_n + 1) * 26) // seg_n
    nodes_x: List[int] = []
    for i in range(seg_n):
        sx = ax0 + 26 + i * (seg_w + 26)
        nodes_x.append(sx - 13)
        draw.rounded_rectangle([sx, ay - 30, sx + seg_w, ay + 30], radius=14, fill=(16, 185, 129), outline=(167, 243, 208), width=2)
        draw.text((sx + 10, ay - 9), "MYELIN", font=fonts["mono_xs"], fill=(2, 6, 23))
    nodes_x.append(ax1 - 13)

    # Glowing impulse jumping node-to-node (saltatory arc with glowing trail)
    jump_u = (t * 0.75) % 1.0
    seg_f = jump_u * (len(nodes_x) - 1)
    idx = min(len(nodes_x) - 2, int(seg_f))
    local_u = seg_f - idx
    nx0, nx1 = nodes_x[idx], nodes_x[idx + 1]
    # Draw glowing saltatory jump arc trail for active myelin sheath
    arc_pts = [
        (int(lerp(nx0, nx1, k / 14.0)), int(ay - 58 * math.sin((k / 14.0) * math.pi)))
        for k in range(15)
    ]
    draw.line(arc_pts, fill=(250, 204, 21), width=4)
    px = int(lerp(nx0, nx1, local_u))
    py = int(ay - 58 * math.sin(local_u * math.pi))
    draw.ellipse([px - 22, py - 22, px + 22, py + 22], outline=(250, 204, 21), width=3)
    draw.ellipse([px - 14, py - 14, px + 14, py + 14], fill=(250, 204, 21), outline=(255, 255, 255), width=3)
    for n_i, nx in enumerate(nodes_x):
        is_lit = n_i == idx or n_i == idx + 1
        draw.ellipse([nx - 9, ay - 9, nx + 9, ay + 9], fill=(250, 204, 21) if is_lit else (56, 189, 248), outline=(255, 255, 255) if is_lit else (30, 41, 59), width=2)

    # Live racing comparison bars: Myelinated (~100 m/s) vs Unmyelinated (~1 m/s)
    cy2 = y0 + int(h * 0.72)
    bar_w = max(80, (x1 - pad) - (x0 + pad))
    fast_u = min(1.0, max(0.08, (t * 0.85) % 1.0))
    slow_u = min(0.16, 0.03 + 0.12 * t_norm)
    draw.text((x0 + pad, cy2 - 28), "Có Myelin (nhảy eo Ranvier): ~100 m/s", font=fonts["mono_xs"], fill=(52, 211, 153))
    draw.rounded_rectangle([x0 + pad, cy2, x1 - pad, cy2 + 20], radius=8, fill=(20, 32, 52), outline=(51, 65, 85), width=1)
    fast_x = x0 + pad + max(20, int(bar_w * fast_u))
    draw.rounded_rectangle([x0 + pad, cy2, fast_x, cy2 + 20], radius=8, fill=(52, 211, 153))
    draw.ellipse([fast_x - 10, cy2 - 1, fast_x + 10, cy2 + 21], fill=(250, 204, 21), outline=(255, 255, 255), width=2)

    draw.text((x0 + pad, cy2 + 30), "Không Myelin (truyền liên tục): ~1 m/s", font=fonts["mono_xs"], fill=(148, 163, 184))
    draw.rounded_rectangle([x0 + pad, cy2 + 56, x1 - pad, cy2 + 76], radius=8, fill=(20, 32, 52), outline=(51, 65, 85), width=1)
    slow_x = x0 + pad + max(18, int(bar_w * slow_u))
    draw.rounded_rectangle([x0 + pad, cy2 + 56, slow_x, cy2 + 76], radius=8, fill=(148, 163, 184))
    draw.text((x0 + pad, y1 - 44), "Nhảy cóc qua eo Ranvier => Nhanh gấp ~100 lần!", font=fonts["mono_xs"], fill=(250, 204, 21))


_TRUNCATED_TEXTS: List[str] = []


def _record_truncated_text(txt: str) -> None:
    """Record a deduplicated sample of truncated card/diagram text (capped at 10 per render)."""
    cleaned = " ".join(str(txt).split()).strip()
    if not cleaned:
        return
    if cleaned not in _TRUNCATED_TEXTS and len(_TRUNCATED_TEXTS) < 10:
        _TRUNCATED_TEXTS.append(cleaned[:140])


def _wrap_fit(draw: ImageDraw.ImageDraw, txt: str, fnt: ImageFont.FreeTypeFont, max_w: int, max_lines: int) -> List[str]:
    """Word-wrap `txt` into at most `max_lines` lines of width `max_w`, ellipsizing overflow."""
    words = " ".join(str(txt).split()).split(" ")
    lines: List[str] = []
    i = 0
    while i < len(words) and len(lines) < max_lines:
        cur = words[i]
        i += 1
        while i < len(words) and draw.textbbox((0, 0), cur + " " + words[i], font=fnt)[2] <= max_w:
            cur += " " + words[i]
            i += 1
        lines.append(cur)
    truncated = False
    if i < len(words) and lines:
        lines[-1] = lines[-1] + "…"
        truncated = True
    for k in range(len(lines)):
        s = lines[k]
        while len(s) > 2 and draw.textbbox((0, 0), s, font=fnt)[2] > max_w:
            s = s[:-2].rstrip() + "…"
            truncated = True
        lines[k] = s
    if truncated:
        _record_truncated_text(txt)
    return lines

# ---------------------------------------------------------------------------
# Renderer text hygiene (M8.11 vòng 2): chuỗi meta của plan/board/scene
# không bao giờ được vẽ lên khung; nhãn bước/event dedupe trong cảnh và
# toàn video; hộp nhãn đăng ký bounding-box để lớp chữ phụ tự bỏ khi va chạm.
# ---------------------------------------------------------------------------

KNOWN_MECHANISM_PRIMITIVES = frozenset({
    "two_state_comparison", "process_flow", "transformation",
    "ratio_board", "structure_diagram", "timeline_board", "algorithm_board",
    "text_board_fallback",
    "buoyancy_density", "molecular_lattice", "stratified_layers",
    "exponent_scale", "vacuum_fall", "goldfish_memory", "ice_floats",
    "birthday_pairs", "birthday_paradox",
})

_RENDERER_WARNINGS: List[str] = []
_META_FILTERED_TEXTS: List[str] = []
_DRAWN_TEXTS: List[str] = []
_LABEL_BOXES: List[Tuple[int, int, int, int]] = []
_SEEN_EVENT_LABEL_SCENE: Dict[str, int] = {}

_META_WORDS = (
    "board", "plan", "scene", "fallback", "primitive", "mechanism",
    "layout", "overlay", "renderer", "render", "onScreenText",
    "visualEvent", "visualEvents", "textAnchor", "textAnchors",
    "conceptCard", "conceptCards", "statPill", "statPills", "designplan",
)
_META_PHRASES = (
    "hiện dần", "theo scene", "theo cảnh", "theo plan", "theo thiết kế",
    "đúng plan", "đúng thiết kế", "chữ/số", "sơ đồ cơ chế",
    "mô phỏng & sơ đồ", "reveal dần", "chip sự kiện", "caption cue",
    "theo từng cảnh", "hiện theo nhịp",
)
_META_TEXT_RE = re.compile(
    r"\b(?:" + "|".join(_META_WORDS) + r")\b|"
    + "|".join(re.escape(p) for p in _META_PHRASES),
    re.IGNORECASE,
)

_EN_STOPWORDS = frozenset({
    "the", "of", "and", "to", "in", "is", "are", "was", "were", "why", "how",
    "what", "when", "with", "from", "that", "this", "it", "its", "on", "for",
    "as", "at", "by", "an", "be", "or", "not", "but", "than", "then", "into",
    "over", "under", "because", "which", "their", "they", "you", "your",
})
_VI_DIACRITICS_RE = re.compile(
    r"[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]",
    re.IGNORECASE,
)


def _record_renderer_warning(msg: str) -> None:
    s = " ".join(str(msg).split()).strip()
    if s and s not in _RENDERER_WARNINGS and len(_RENDERER_WARNINGS) < 20:
        _RENDERER_WARNINGS.append(s[:200])


def _record_drawn_text(txt: str) -> None:
    s = " ".join(str(txt).split()).strip()
    if s and s not in _DRAWN_TEXTS and len(_DRAWN_TEXTS) < 600:
        _DRAWN_TEXTS.append(s[:200])


def _reset_renderer_text_state() -> None:
    """Test/fixture hook: xoá registry chữ đã vẽ + dedupe event toàn video."""
    _DRAWN_TEXTS.clear()
    _LABEL_BOXES.clear()
    _SEEN_EVENT_LABEL_SCENE.clear()
    _RENDERER_WARNINGS.clear()
    _META_FILTERED_TEXTS.clear()


def is_meta_text(txt: Any) -> bool:
    return bool(_META_TEXT_RE.search(str(txt or "")))


def clean_renderer_text(txt: Any, fallback: str = "") -> str:
    """Chuỗi meta (board/plan/scene/fallback/hiện dần...) không lên khung.

    Trả fallback (đã sạch) thay vì vẽ nguyên văn chỉ dẫn nội bộ của plan.
    """
    s = " ".join(str(txt or "").split()).strip()
    if not s:
        return fallback
    if is_meta_text(s):
        if s not in _META_FILTERED_TEXTS and len(_META_FILTERED_TEXTS) < 20:
            _META_FILTERED_TEXTS.append(s[:160])
        return fallback
    return s


def looks_english_caption(txt: Any) -> bool:
    """Phụ đề Anh lọt vào video Việt: nhiều stopword Anh, không dấu tiếng Việt."""
    s = str(txt or "")
    if _VI_DIACRITICS_RE.search(s):
        return False
    words = re.findall(r"[A-Za-z']+", s.lower())
    if len(words) < 3:
        return False
    hits = sum(1 for w in words if w in _EN_STOPWORDS)
    return hits >= 3 or (hits >= 2 and hits / len(words) >= 0.35)


def clean_caption_text(txt: Any, fallback: str = "") -> str:
    s = clean_renderer_text(txt, "")
    if not s or looks_english_caption(s):
        return clean_renderer_text(fallback, "")
    return s


def resolve_anchor_badge_display(
    spec: Dict[str, Any], scene: Optional[Dict[str, Any]], t_sec: float
) -> Optional[Dict[str, Any]]:
    """Anchor badge vòng 3 theo thời gian frame thật.

    Nguồn theo thứ tự: payload.anchorBadge toàn cục (text thật +
    startSec + placeholderText từ bridge) thắng per-scene anchorBadge
    (đã resolve theo scene start ở bridge). Trước startSec chỉ hiện
    placeholderText (mặc định "?", rỗng = ẩn); từ startSec hiện text
    thật — kể cả khi startSec rơi giữa scene. Badge thiếu startSec thì
    gate theo payload.payoffGateSec; thiếu cả hai và per-scene không
    khai placeholder thì hiện text như plan cũ không gate.
    Trả {"text", "placeholder", "startSec", "zone"} hoặc None (ẩn).
    """
    global_badge = spec.get("anchorBadge") if isinstance(spec, dict) else None
    scene_badge = scene.get("anchorBadge") if isinstance(scene, dict) else None
    if isinstance(global_badge, dict) and str(global_badge.get("text") or "").strip():
        text = clean_renderer_text(global_badge.get("text"), "")
        if not text:
            return None
        start = global_badge.get("startSec")
        if start is None:
            start = spec.get("payoffGateSec")
        start_sec = float(start) if isinstance(start, (int, float)) else 0.0
        placeholder = global_badge.get("placeholderText", "?")
        placeholder = "?" if placeholder is None else str(placeholder)
        zone = str(global_badge.get("zone") or "upper_right")
        # Không dung sai: frame ngay trước startSec vẫn là placeholder.
        if t_sec < start_sec:
            if not placeholder.strip():
                return None
            return {"text": placeholder.strip(), "placeholder": True,
                    "startSec": start_sec, "zone": zone}
        return {"text": text, "placeholder": False,
                "startSec": start_sec, "zone": zone}
    if isinstance(scene_badge, dict) and str(scene_badge.get("text") or "").strip():
        text = clean_renderer_text(scene_badge.get("text"), "")
        if not text:
            return None
        start = scene_badge.get("startSec")
        start_sec = float(start) if isinstance(start, (int, float)) else 0.0
        # Per-scene placeholder=True nghĩa bridge đã thay text thật bằng
        # placeholder cho scene này; không có payload toàn cục thì giữ
        # placeholder suốt scene thay vì đoán text thật.
        return {"text": text,
                "placeholder": bool(scene_badge.get("placeholder")),
                "startSec": start_sec,
                "zone": str(scene_badge.get("zone") or "upper_right")}
    return None


def draw_anchor_badge(draw, spec, scene, t_sec, stage_rect, fonts, accent):
    """Vẽ anchor badge ở góc trên-phải trong stage; trả text đã vẽ/None.

    Placeholder "?" viền hổ phách (chưa lộ stat), text thật viền accent.
    Badge là lớp trên cùng của stage nhưng kẹp trong stage_rect nên
    không đè hook trên/caption dưới; đăng ký _LABEL_BOXES + drawn text
    để QA/layout biết chữ đã hiện.
    """
    badge = resolve_anchor_badge_display(spec, scene, t_sec)
    if not badge:
        return None
    text = badge["text"]
    x0, y0, x1, y1 = stage_rect
    max_w = max(72, int((x1 - x0) * 0.52))
    fnt = fonts["bold_sm"]
    for cand in (fonts["bold_sm"], fonts["bold_xs"], fonts["reg_xs"]):
        fnt = cand
        if draw.textbbox((0, 0), text, font=fnt)[2] <= max_w - 36:
            break
    shown = text
    if draw.textbbox((0, 0), shown, font=fnt)[2] > max_w - 36:
        _lines, fnt = fit_text_block(draw, text, max_w - 36, fnt.size,
                                     min_size=24, max_lines=1)
        shown = _lines[0] if _lines else text
    bb = draw.textbbox((0, 0), shown, font=fnt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    pill_w = tw + 36
    pill_h = max(44, th + 22)
    px1 = x1 - 14
    px0 = px1 - pill_w
    py0 = y0 + 14
    py1 = py0 + pill_h
    outline = (250, 204, 21) if badge["placeholder"] else accent
    draw.rounded_rectangle([px0, py0, px1, py1], radius=22,
                           fill=(8, 15, 32), outline=outline, width=3)
    draw.text((px0 + (pill_w - tw) // 2, py0 + (pill_h - th) // 2 - 2),
              shown, font=fnt,
              fill=(250, 204, 21) if badge["placeholder"] else (255, 255, 255))
    _LABEL_BOXES.append((px0, py0, px1, py1))
    _record_drawn_text(shown)
    return shown


def _norm_label_key(txt: Any) -> str:
    s = " ".join(str(txt or "").split()).strip().lower()
    s = re.sub(r"^\d+\s*[.)]\s*", "", s)
    s = re.sub(r"[^\w\s%°.,/+-]", "", s, flags=re.UNICODE)
    return " ".join(s.split())


def dedupe_labels(labels: List[Any]) -> List[str]:
    out: List[str] = []
    seen = set()
    for lab in labels or []:
        s = clean_renderer_text(lab, "")
        key = _norm_label_key(s)
        if s and key and key not in seen:
            seen.add(key)
            out.append(s)
    return out


def select_stat_pills(raw_pills, scene_text="", prev_key=None):
    """Stat pill: tối đa 1/scene, ưu tiên pill liên quan cảnh.

    Contract cờ liên quan (relevant/sceneRelevant/show/highlight trên dict
    pill): có cờ thì chỉ pill được đánh dấu mới hiện. Không cờ: chọn pill
    mà nhãn/giá trị xuất hiện trong chữ của cảnh, không có thì pill đầu;
    pill trùng nguyên trạng với scene liền trước bị bỏ. Trả (pills, key).
    """
    parsed = []
    for raw in raw_pills or []:
        flag = None
        if isinstance(raw, dict):
            k = clean_renderer_text(raw.get("label") or raw.get("key") or raw.get("name"), "")
            v = clean_renderer_text(raw.get("value") or raw.get("text") or "", "")
            for fk in ("relevant", "sceneRelevant", "show", "highlight"):
                if fk in raw:
                    flag = bool(raw.get(fk))
                    break
        elif isinstance(raw, (list, tuple)) and len(raw) >= 2:
            k = clean_renderer_text(raw[0], "")
            v = clean_renderer_text(raw[1], "")
        else:
            continue
        if k and v:
            parsed.append((k, v, flag))
    if not parsed:
        return [], None
    if any(f is not None for _, _, f in parsed):
        chosen = next(((k, v) for k, v, f in parsed if f), None)
        if chosen is None:
            return [], None
    else:
        probe = " ".join(str(scene_text or "").lower().split())
        def _rel(kv):
            k, v = kv
            return (k.lower() in probe and len(k) >= 3) or (v.lower() in probe and len(v) >= 3)
        chosen = next(((k, v) for k, v, _ in parsed if _rel((k, v))), (parsed[0][0], parsed[0][1]))
    key = f"{_norm_label_key(chosen[0])}={_norm_label_key(chosen[1])}"
    if prev_key is not None and key == prev_key:
        return [], key
    return [chosen], key


def is_orbit_scene(diagram_type="", texts=()):
    """Họ orbit/ISS: primitive quỹ đạo lớn thay node-graph rối."""
    if str(diagram_type or "") == "orbit_gravity":
        return True
    probe = " ".join(str(t or "") for t in texts).lower()
    if any(k in probe for k in ("iss", "trạm vũ trụ", "tram vu tru", "space station")):
        return True
    return "quỹ đạo" in probe and any(
        k in probe for k in ("trái đất", "hấp dẫn", "vệ tinh", "rơi tự do")
    )


def dedupe_visual_events(events: Any, scene_idx: int, already_shown: Any = ()) -> List[Dict[str, Any]]:
    """Dedupe nhãn bước/event trong cảnh + toàn video khi vẽ.

    - Trùng nguyên văn trong cùng cảnh: giữ lần đầu.
    - Đã hiện ở cảnh trước: không vẽ lại nguyên văn ở cảnh sau.
    - Trùng chữ đã neo trên khung cảnh này (card/element/board): bỏ lớp event.
    """
    shown = {_norm_label_key(x) for x in (already_shown or []) if _norm_label_key(x)}
    out: List[Dict[str, Any]] = []
    seen_here = set()
    for e in events or []:
        if not isinstance(e, dict):
            continue
        label = clean_renderer_text(e.get("label"), "")
        key = _norm_label_key(label)
        if not label or not key or key in seen_here or key in shown:
            continue
        first_scene = _SEEN_EVENT_LABEL_SCENE.get(key)
        if first_scene is not None and first_scene != int(scene_idx):
            continue
        _SEEN_EVENT_LABEL_SCENE[key] = int(scene_idx)
        seen_here.add(key)
        out.append({**e, "label": label})
    return out


def _boxes_overlap(a: Tuple[int, int, int, int], b: Tuple[int, int, int, int], pad: int = 4) -> bool:
    return not (a[2] + pad <= b[0] or b[2] + pad <= a[0] or a[3] + pad <= b[1] or b[3] + pad <= a[1])


def _claim_label_box(box: Tuple[int, int, int, int]) -> bool:
    """Đăng ký hộp nhãn; False nếu va chạm hộp đã vẽ (lớp phụ tự bỏ/dời)."""
    for other in _LABEL_BOXES:
        if _boxes_overlap(box, other):
            return False
    _LABEL_BOXES.append(box)
    return True


def _label_box_collides(box: Tuple[int, int, int, int]) -> bool:
    return any(_boxes_overlap(box, other) for other in _LABEL_BOXES)


# ---------------------------------------------------------------------------
# Ảnh asset minh họa nền (M8.11 asset composite): scene.visual.asset
# {source,path,url,license,attribution,sourceUrl,mechanismElements,
# focalRegion,anchorRegions} từ DesignPlan qua bridge TS. Ảnh chỉ là lớp
# nền cover-crop + gradient tối; primitive cơ chế/nhãn/số liệu vẫn vẽ như
# cũ trên lớp phủ. Renderer KHÔNG tải mạng: chỉ đọc file local tại path;
# thiếu/hỏng/url-only -> fallback procedural nguyên trạng + warning
# ASSET_* vào layout_qa.json (rendererWarnings/assetWarnings/assetScenes).
# ---------------------------------------------------------------------------

ASSET_SOURCES = frozenset({"licensed_stock", "generated"})
_ASSET_SILENT_SOURCES = frozenset({"", "procedural", "none", "no_asset"})


def _parse_asset_region(
    region: Any, ref_w: float, ref_h: float
) -> Optional[Tuple[float, float, float, float]]:
    """Chuẩn hoá region về (x, y, w, h) tỉ lệ 0..1; None nếu không đọc được.

    Chấp nhận {x,y,width,height}|{x,y,w,h}|{x0,y0,x1,y1}|{left,top,right,
    bottom}|{centerX,centerY,width,height}|[x,y,w,h], lồng {region:{...}}.
    Giá trị > 1.5 coi là pixel theo ref_w/ref_h (ảnh cho focalRegion,
    khung hình cho anchorRegions).
    """
    if isinstance(region, dict) and isinstance(region.get("region"), (dict, list, tuple)):
        region = region["region"]

    def num(v: Any, ref: float) -> Optional[float]:
        try:
            f = float(v)
        except (TypeError, ValueError):
            return None
        if not math.isfinite(f):
            return None
        return f / ref if abs(f) > 1.5 and ref > 0 else f

    x = y = w = h = None
    if isinstance(region, (list, tuple)) and len(region) >= 4:
        x, y = num(region[0], ref_w), num(region[1], ref_h)
        w, h = num(region[2], ref_w), num(region[3], ref_h)
    elif isinstance(region, dict):
        w = num(region.get("width", region.get("w")), ref_w)
        h = num(region.get("height", region.get("h")), ref_h)
        x = num(region.get("x", region.get("left", region.get("x0"))), ref_w)
        y = num(region.get("y", region.get("top", region.get("y0"))), ref_h)
        if x is not None and w is None:
            x1 = num(region.get("right", region.get("x1")), ref_w)
            w = (x1 - x) if x1 is not None else None
        if y is not None and h is None:
            y1 = num(region.get("bottom", region.get("y1")), ref_h)
            h = (y1 - y) if y1 is not None else None
        if x is None or y is None:
            cx = num(region.get("centerX", region.get("cx")), ref_w)
            cy = num(region.get("centerY", region.get("cy")), ref_h)
            if cx is not None and cy is not None:
                w = 0.2 if w is None else w
                h = 0.2 if h is None else h
                x, y = cx - w / 2.0, cy - h / 2.0
    if x is None or y is None:
        return None
    w = 0.2 if w is None else w
    h = 0.2 if h is None else h
    x = max(0.0, min(1.0, x))
    y = max(0.0, min(1.0, y))
    w = max(0.01, min(1.0 - x if x < 1.0 else 0.01, abs(w)))
    h = max(0.01, min(1.0 - y if y < 1.0 else 0.01, abs(h)))
    return (x, y, w, h)


def asset_image_stats(img: Image.Image) -> Tuple[float, float]:
    """(mean luma, std luma) 0..255 trên bản thu nhỏ — đo sáng/trống."""
    small = img.convert("RGB")
    small.thumbnail((96, 96))
    arr = np.asarray(small).astype(np.float32)
    luma = arr[..., 0] * 0.299 + arr[..., 1] * 0.587 + arr[..., 2] * 0.114
    return float(luma.mean()), float(luma.std())


def cover_crop_asset_image(
    img: Image.Image, w: int, h: int, focal_region: Any = None
) -> Image.Image:
    """Cover-crop đúng w x h; cửa sổ crop căn tâm focalRegion (nếu có)."""
    iw, ih = img.size
    scale = max(w / max(1, iw), h / max(1, ih))
    rw, rh = max(w, int(round(iw * scale))), max(h, int(round(ih * scale)))
    resized = img.resize((rw, rh), Image.LANCZOS) if (rw, rh) != (iw, ih) else img
    focal = _parse_asset_region(focal_region, iw, ih)
    fcx = focal[0] + focal[2] / 2.0 if focal else 0.5
    fcy = focal[1] + focal[3] / 2.0 if focal else 0.5
    left = int(round(min(max(fcx * rw - w / 2.0, 0), rw - w)))
    top = int(round(min(max(fcy * rh - h / 2.0, 0), rh - h)))
    return resized.crop((left, top, left + w, top + h))


def apply_asset_gradient_overlay(img: Image.Image, mean_luma: float) -> Image.Image:
    """Phủ tối gradient: đậm ở hook (trên) + caption/footer (dưới), nhẹ ở
    giữa để ảnh còn thấy; ảnh càng sáng phủ càng đậm cho tương phản chữ."""
    w, h = img.size
    arr = np.asarray(img.convert("RGB")).astype(np.float32)
    ys = np.linspace(0.0, 1.0, h, dtype=np.float32)
    alpha = np.interp(
        ys,
        [0.0, 0.14, 0.24, 0.45, 0.64, 0.78, 1.0],
        [0.80, 0.70, 0.40, 0.30, 0.42, 0.68, 0.80],
    ).astype(np.float32)
    offset = max(-0.08, min(0.15, (float(mean_luma) - 120.0) / 600.0))
    xs = np.linspace(0.0, 1.0, w, dtype=np.float32)
    edge = (np.abs(xs - 0.5) * 2.0) ** 3 * 0.10
    alpha2d = np.clip(alpha[:, None] + offset + edge[None, :], 0.22, 0.93)
    dark = np.array([5.0, 9.0, 20.0], dtype=np.float32)
    out = arr * (1.0 - alpha2d[..., None]) + dark * alpha2d[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode="RGB")


def prepare_scene_asset_backdrop(
    asset: Any,
    w: int,
    h: int,
    scene_idx: int,
    base_dir: Optional[str] = None,
) -> Tuple[Optional[Image.Image], Dict[str, Any]]:
    """Backdrop ảnh asset cho 1 scene, hoặc (None, status) để fallback
    procedural. Không bao giờ raise, không tải mạng (url không có path
    local là fallback + warning). Status ghi vào layout_qa.assetScenes."""
    status: Dict[str, Any] = {
        "sceneIndex": int(scene_idx),
        "source": None,
        "used": False,
        "warnings": [],
    }
    if not isinstance(asset, dict) or not asset:
        return None, status
    source = str(asset.get("source") or "").strip().lower()
    status["source"] = source or None

    def warn(code: str, detail: str = "") -> None:
        msg = f"{code} scene {int(scene_idx)}" + (f": {detail}" if detail else "")
        status["warnings"].append(msg)
        _record_renderer_warning(msg)

    if source in _ASSET_SILENT_SOURCES:
        return None, status
    if source not in ASSET_SOURCES:
        warn("ASSET_SOURCE_UNSUPPORTED", f"source '{source}' không phải licensed_stock/generated")
        return None, status
    raw_path = str(asset.get("path") or "").strip()
    url = str(asset.get("url") or "").strip()
    if not raw_path or re.match(r"^[a-z][a-z0-9+.-]*://", raw_path, re.IGNORECASE):
        if url or raw_path:
            warn("ASSET_URL_ONLY_NO_LOCAL_PATH", "renderer không tải mạng, cần path file local")
        else:
            warn("ASSET_PATH_MISSING", "asset khai báo nhưng không có path/url")
        return None, status
    candidates = [raw_path]
    if base_dir and not os.path.isabs(raw_path):
        candidates.append(os.path.join(base_dir, raw_path))
    local_path = next((c for c in candidates if os.path.isfile(c)), None)
    if local_path is None:
        warn("ASSET_FILE_MISSING", raw_path)
        return None, status
    try:
        with Image.open(local_path) as opened:
            img = ImageOps.exif_transpose(opened)
            img.load()
            if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                rgba = img.convert("RGBA")
                base = Image.new("RGBA", rgba.size, (5, 9, 20, 255))
                img = Image.alpha_composite(base, rgba).convert("RGB")
            else:
                img = img.convert("RGB")
        if img.size[0] < 8 or img.size[1] < 8:
            warn("ASSET_IMAGE_UNREADABLE", f"ảnh quá nhỏ {img.size[0]}x{img.size[1]}")
            return None, status
        mean_luma, luma_std = asset_image_stats(img)
        status["meanLuma"] = round(mean_luma, 1)
        status["lumaStd"] = round(luma_std, 1)
        status["lumaVariance"] = round(luma_std * luma_std, 1)
        # Khớp contract imageStats {meanLuma, lumaVariance} cho QA phần 3.
        status["imageStats"] = {
            "meanLuma": status["meanLuma"],
            "lumaVariance": status["lumaVariance"],
        }
        if luma_std < 6.0:
            warn("ASSET_IMAGE_BLANK", f"lumaStd={luma_std:.1f} meanLuma={mean_luma:.1f} (ảnh gần như trống/một màu)")
        elif mean_luma > 238.0:
            warn("ASSET_IMAGE_TOO_BRIGHT", f"meanLuma={mean_luma:.1f}")
        elif mean_luma < 10.0:
            warn("ASSET_IMAGE_TOO_DARK", f"meanLuma={mean_luma:.1f}")
        backdrop = apply_asset_gradient_overlay(
            cover_crop_asset_image(img, w, h, asset.get("focalRegion")), mean_luma
        )
        status["used"] = True
        return backdrop, status
    except Exception as exc:  # file hỏng/không đọc được: fallback, không crash
        warn("ASSET_IMAGE_UNREADABLE", f"{raw_path} ({type(exc).__name__})")
        return None, status


def _asset_anchor_entries(asset: Dict[str, Any]) -> List[Tuple[str, Any]]:
    """[(label, region|None)] từ anchorRegions + mechanismElements.

    anchorRegions: list region (label/element/text kèm theo hoặc lồng
    {region}) hoặc dict {tên phần tử: region}. Thiếu nhãn thì lấy
    mechanismElements cùng thứ tự; không có anchorRegions thì nhãn phần
    tử với region=None (vị trí an toàn mặc định khi vẽ).
    """
    elements = [
        clean_renderer_text(e, "")
        for e in (asset.get("mechanismElements") or [])
        if clean_renderer_text(e, "")
    ]
    raw = asset.get("anchorRegions")
    entries: List[Tuple[str, Any]] = []
    if isinstance(raw, dict):
        for label, region in raw.items():
            entries.append((clean_renderer_text(label, ""), region))
    elif isinstance(raw, list):
        for item in raw:
            if isinstance(item, dict):
                label = ""
                for key in ("label", "element", "text", "name"):
                    label = clean_renderer_text(item.get(key), "")
                    if label:
                        break
                entries.append((label, item.get("region", item)))
            elif isinstance(item, (list, tuple)):
                entries.append(("", item))
    entries = [
        (label or (elements[i] if i < len(elements) else ""), region)
        for i, (label, region) in enumerate(entries)
    ]
    if not entries:
        entries = [(el, None) for el in elements]
    return [(label, region) for label, region in entries if label][:4]


def draw_asset_anchor_labels(
    draw: ImageDraw.ImageDraw,
    asset: Any,
    safe_rect: Tuple[int, int, int, int],
    frame_w: int,
    frame_h: int,
    fonts: Dict[str, ImageFont.FreeTypeFont],
    accent: Tuple[int, int, int],
) -> int:
    """Nhãn neo phần tử cơ chế trên lớp ảnh, trong vùng an toàn safe_rect
    (stage: dưới hook, trên caption/pills). anchorRegions là tỉ lệ khung
    hình; tâm neo bị kẹp vào safe_rect nên không đè hook/caption. Nhãn đã
    vẽ bởi primitive thì chỉ chấm vòng neo, không lặp chữ. Trả số chip vẽ.
    """
    if not isinstance(asset, dict):
        return 0
    entries = _asset_anchor_entries(asset)
    if not entries:
        return 0
    sx0, sy0, sx1, sy1 = safe_rect
    drawn_keys = {_norm_label_key(t) for t in _DRAWN_TEXTS}
    chips = 0
    for i, (label, region) in enumerate(entries):
        parsed = _parse_asset_region(region, frame_w, frame_h) if region is not None else None
        if parsed is not None:
            cx = int(round((parsed[0] + parsed[2] / 2.0) * frame_w))
            cy = int(round((parsed[1] + parsed[3] / 2.0) * frame_h))
            cx = max(sx0 + 70, min(sx1 - 70, cx))
            cy = max(sy0 + 40, min(sy1 - 40, cy))
            # Vòng neo chỉ khi chip nhãn sẽ vẽ và điểm neo không nằm trên
            # hộp nhãn khác (tránh vòng lạc đè nhãn số của primitive).
            if _norm_label_key(label) not in drawn_keys and not _label_box_collides(
                (cx - 12, cy - 12, cx + 12, cy + 12)
            ):
                draw.ellipse([cx - 11, cy - 11, cx + 11, cy + 11], outline=accent, width=3)
                draw.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=accent)
            chip_y = cy - 72 if cy - 72 >= sy0 + 4 else cy + 20
        else:
            # Mặc định an toàn: hàng nhãn trên cùng trong stage, chia đều.
            frac = (i + 1) / (len(entries) + 1)
            cx = int(sx0 + (sx1 - sx0) * frac)
            chip_y = sy0 + 14
        if _norm_label_key(label) in drawn_keys:
            continue
        drawn_h = _draw_anchored_label(
            draw, cx, chip_y, label, fonts, accent,
            max_w=max(160, min(380, (sx1 - sx0) - 32)),
            bounds=safe_rect, optional=True,
        )
        if drawn_h:
            chips += 1
            drawn_keys.add(_norm_label_key(label))
    return chips


def _parse_number_token(tok: str) -> Optional[float]:
    s = str(tok).strip().replace(" ", "")
    try:
        if "," in s and "." in s:
            return float(s.replace(".", "").replace(",", "."))
        return float(s.replace(",", "."))
    except ValueError:
        return None


def buoyancy_submerged_fraction(texts: List[Any]) -> Optional[float]:
    """Tỉ lệ phần chìm suy từ số mật độ/% chìm khai trong elements/labels.

    "băng 0,92 g/cm³ · nước 1,00 g/cm³" -> 0.92; "92% chìm" -> 0.92;
    một mật độ < 1 (so với nước 1,00) -> chính nó. Không số -> None
    (renderer dùng mặc định vật lý của băng nhưng không bịa nhãn số).
    """
    blob = " · ".join(str(t) for t in (texts or []) if str(t).strip())
    m = re.search(r"(\d+(?:[.,]\d+)?)\s*%\s*(?:chìm|ngập|dưới mặt|nằm dưới)", blob, re.IGNORECASE)
    if not m:
        m = re.search(r"(?:chìm|ngập)\s*(?:khoảng\s*)?(\d+(?:[.,]\d+)?)\s*%", blob, re.IGNORECASE)
    if m:
        v = _parse_number_token(m.group(1))
        if v is not None and 0 < v <= 100:
            return max(0.05, min(0.98, v / 100.0))
    densities: List[float] = []
    for dm in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(?:g\s*/\s*cm|g\s*/\s*ml|kg\s*/\s*l|kg\s*/\s*dm)", blob, re.IGNORECASE):
        v = _parse_number_token(dm.group(1))
        if v is not None and 0.05 < v < 3.0:
            densities.append(v)
    if not densities:
        for dm in re.finditer(r"mật độ[^0-9]{0,24}(\d+(?:[.,]\d+)?)", blob, re.IGNORECASE):
            v = _parse_number_token(dm.group(1))
            if v is not None and 0.05 < v < 3.0:
                densities.append(v)
    if len(densities) >= 2:
        lo, hi = min(densities), max(densities)
        return max(0.05, min(0.98, lo / hi)) if hi > 0 else None
    if len(densities) == 1:
        return max(0.05, min(0.98, densities[0] / 1.0))
    return None


def _pick_element(elements: List[str], keywords: Tuple[str, ...], fallback: str, exclude: str = "") -> str:
    for el in elements:
        low = el.lower()
        if el != exclude and any(k in low for k in keywords):
            return el
    for el in elements:
        if el != exclude:
            return el
    return fallback


def _stage_title(process: str, cards: List[str], elements: List[str]) -> str:
    """Tiêu đề quá trình sạch, không lặp nguyên văn nhãn phần tử/card."""
    taken = {_norm_label_key(e) for e in elements}
    for cand in [process] + list(cards or []):
        s = clean_renderer_text(cand, "")
        if s and _norm_label_key(s) not in taken:
            return s
    return ""


def _draw_process_flow(
    draw: ImageDraw.ImageDraw,
    box: Tuple[int, int, int, int],
    t: float,
    steps: List[str],
    fonts: Dict[str, ImageFont.FreeTypeFont],
    t_norm: Optional[float] = None,
) -> None:
    """Animated 3-step process chain (scene 2 visual). Labels are the scene's own concept cards."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    gold = (250, 204, 21)
    mint = (52, 211, 153)
    slate = (51, 65, 85)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(7, 13, 28), outline=(30, 41, 59), width=2)
    # Nhãn bước dedupe + lọc meta: không lặp nguyên văn, không chữ plan.
    items = dedupe_labels(list(steps or []))[:3]
    if not items:
        items = ["Quan sát", "Đối chiếu", "Kết luận"]
    n_steps = len(items)
    for _it in items:
        _record_drawn_text(_it)
    gap = max(34, int(dw * 0.06))
    nw = (dw - (n_steps - 1) * gap - 24) // n_steps
    nh = min(dh - 110, 380) if dh > 380 else (min(dh - 70, 300) if dh > 280 else min(dh - 40, 200))
    bar_reserve = 48 if dh > 320 else 28
    ny0 = dy0 + max(36, (dh - bar_reserve - nh) // 2)
    if t_norm is not None:
        t_clamped = max(0.0, min(1.0, float(t_norm)))
        active = min(n_steps - 1, int(min(0.999, t_clamped) * n_steps))
    else:
        t_clamped = (t * 0.35) % 1.0
        active = int(t * 1.1) % n_steps
    spans = []
    for k in range(n_steps):
        nx0 = dx0 + 12 + k * (nw + gap)
        nx1 = nx0 + nw
        spans.append((nx0, nx1))
        on = k == active
        done = k < active
        if on:
            halo = 3 + int(2 * (0.5 + 0.5 * math.sin(t * 4.0)))
            draw.rounded_rectangle(
                [nx0 - halo, ny0 - halo, nx1 + halo, ny0 + nh + halo],
                radius=17,
                outline=(110, 88, 16),
                width=2,
            )
        card_fill = (22, 36, 66) if on else ((14, 34, 44) if done else (15, 23, 42))
        card_outline = gold if on else (mint if done else slate)
        draw.rounded_rectangle(
            [nx0, ny0, nx1, ny0 + nh],
            radius=14,
            fill=card_fill,
            outline=card_outline,
            width=3 if on else 2,
        )
        bx, by = nx0 + 28, ny0 + 28
        draw.ellipse([bx - 17, by - 17, bx + 17, by + 17], fill=gold if on else (mint if done else (45, 62, 90)))
        num = str(k + 1)
        nb = draw.textbbox((0, 0), num, font=fonts["bold_sm"])
        draw.text(
            (bx - (nb[2] - nb[0]) // 2, by - (nb[3] - nb[1]) // 2 - nb[1]),
            num,
            font=fonts["bold_sm"],
            fill=(7, 13, 28) if (on or done) else (226, 232, 240),
        )
        ly = by + 30
        txt_col = (248, 250, 252) if on else ((226, 232, 240) if done else (186, 200, 218))
        for ln in _wrap_fit(draw, items[k], fonts["reg_sm"], nw - 28, 5):
            draw.text((nx0 + 14, ly), ln, font=fonts["reg_sm"], fill=txt_col)
            ly += 30
    ay = ny0 + nh // 2
    for k in range(n_steps - 1):
        ax0 = spans[k][1] + 6
        ax1 = spans[k + 1][0] - 6
        conn_active = k < active or (k == active and active < n_steps - 1)
        draw.line([(ax0, ay), (ax1, ay)], fill=gold if k < active else slate, width=4 if k < active else 3)
        draw.polygon([(ax1, ay), (ax1 - 12, ay - 8), (ax1 - 12, ay + 8)], fill=gold if k < active else mint)
        px = int(ax0 + (ax1 - ax0) * ((t * 0.9 + k * 0.45) % 1.0))
        draw.ellipse([px - 6, ay - 6, px + 6, ay + 6], fill=gold if conn_active else mint)
    # Bottom 3-segment step progress bar (positioned above bottom-right diagram label)
    if dh > 260:
        bar_x0 = dx0 + 24
        bar_x1 = dx1 - 24
        bar_y = dy1 - 36
        bar_w = max(40, bar_x1 - bar_x0)
        draw.rounded_rectangle([bar_x0, bar_y, bar_x1, bar_y + 7], radius=4, fill=(22, 32, 52))
        fill_w = max(8, int(bar_w * t_clamped))
        draw.rounded_rectangle([bar_x0, bar_y, bar_x0 + fill_w, bar_y + 7], radius=4, fill=gold)
        dot_x = bar_x0 + fill_w
        draw.ellipse([dot_x - 6, bar_y - 3, dot_x + 6, bar_y + 10], fill=(255, 248, 196), outline=gold, width=2)


def _draw_vein_skin_stage(draw, box, t, t_norm, scene_idx, fonts):
    """Myth máu tĩnh mạch kể bằng hình, chữ tối thiểu (hướng Abigail 2026-12-14).

    Cảnh 1: mặt cắt da, mạch dưới da với dòng máu đỏ thẫm chảy, lớp xanh
    ảo giác phủ trên mạch nhấp nháy — nhìn qua da thì xanh, máu vẫn đỏ.
    Cảnh 2: tia sáng trắng xuống da, đỏ bị hấp thụ, xanh tán xạ bật ra;
    hạt Hb-O2 đỏ tươi vs deoxy-Hb đỏ thẫm chảy trong mạch.
    Cảnh 3: ống nghiệm máu tĩnh mạch đỏ thẫm cạnh sơ đồ sách xanh/đỏ.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    scene = int(scene_idx) % 3
    skin_top = dy0 + int(dh * 0.16)
    skin_bot = dy0 + int(dh * 0.34)
    vein_cy = dy0 + int(dh * 0.58)
    vein_r = max(26, int(dh * 0.11))
    flow = (t * 0.55) % 1.0

    # Nền mô dưới da
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(24, 14, 22), outline=(70, 40, 55), width=2)
    # Lớp da (mặt cắt): biểu bì sáng + bì hồng (cảnh ống nghiệm không cần)
    if scene in (0, 1):
        draw.rectangle([dx0 + 10, skin_top, dx1 - 10, skin_top + int(dh * 0.05)], fill=(242, 199, 168))
        draw.rectangle([dx0 + 10, skin_top + int(dh * 0.05), dx1 - 10, skin_bot], fill=(214, 148, 128))
        for i in range(26):
            px = dx0 + 24 + int((i * 67) % max(40, dw - 48))
            py = skin_top + int(dh * 0.07) + int(((i * 37) % 10) / 10 * max(8, skin_bot - skin_top - int(dh * 0.09)))
            draw.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(196, 120, 102))
        draw.text((dx0 + 22, skin_top - 30), "DA", font=fonts["mono_xs"], fill=(242, 199, 168))
    # Mô nền: chấm tế bào mờ lấp khoảng trống stage
    for i in range(90):
        px = dx0 + 18 + int(((i * 173) % 97) / 97 * max(40, dw - 36))
        py = dy0 + 18 + int(((i * 211) % 89) / 89 * max(40, dh - 36))
        draw.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(58, 30, 42))

    if scene in (0, 1):
        # Mạch máu ngang dưới da: thành mạch + lòng mạch đỏ thẫm
        vx0, vx1 = dx0 + int(dw * 0.04), dx1 - int(dw * 0.04)
        def vein_y(x):
            return vein_cy + int(vein_r * 0.34 * math.sin((x - vx0) / max(60.0, dw) * math.tau * 1.15 + 0.6))
        path = [(x, vein_y(x)) for x in range(vx0, vx1 + 1, 14)]
        draw.line(path, fill=(150, 84, 96), width=vein_r * 2 + 22, joint="curve")
        draw.line(path, fill=(110, 16, 28), width=vein_r * 2, joint="curve")
        for ex in (vx0, vx1):
            ey = vein_y(ex)
            draw.ellipse([ex - vein_r - 11, ey - vein_r - 11, ex + vein_r + 11, ey + vein_r + 11], fill=(150, 84, 96))
            draw.ellipse([ex - vein_r, ey - vein_r, ex + vein_r, ey + vein_r], fill=(110, 16, 28))
        # Hạt máu chảy: deoxy đỏ thẫm chủ đạo, vài hạt Hb-O2 đỏ tươi (cảnh 2)
        for i in range(64):
            fx = ((i / 64.0) + flow) % 1.0
            px = int(vx0 + 18 + fx * (vx1 - vx0 - 36))
            lane = ((math.sin(i * 127.1) * 43758.5453) % 1.0) * 1.56 - 0.78
            py = int(vein_y(px) + lane * vein_r * 0.66 + 3 * math.sin(t * 3.0 + i * 1.7))
            bright = scene == 1 and i % 5 == 0
            col = (248, 64, 64) if bright else (205, 34, 48)
            r = 11 if bright else 10
            draw.ellipse([px - r, py - r, px + r, py + r], fill=col, outline=(255, 170, 170), width=1)
        # Mũi tên dòng chảy
        ax = dx0 + int(dw * (0.18 + 0.64 * ((t * 0.35) % 1.0)))
        ay = vein_y(ax)
        draw.polygon([(ax, ay - 13), (ax + 34, ay), (ax, ay + 13)], fill=(255, 220, 220))

    if scene == 0:
        # Ảo giác xanh phủ trên mạch, nhấp nháy; vùng xanh trượt trái->phải
        # theo dòng máu để mắt bám mạch (đường mắt, không đứng giữa khung)
        pulse = 0.55 + 0.45 * math.sin(t * 2.4)
        blue_w = int(dw * 0.52)
        bx0 = dx0 + int(dw * (0.08 + 0.36 * ((t * 0.22) % 1.0)))
        overlay = Image.new("RGBA", (blue_w, vein_r * 2 + 30), (38, 110, 190, int(120 * pulse)))
        draw._image.paste(overlay, (bx0, vein_cy - vein_r - 15), overlay)
        draw.text((bx0 + 6, vein_cy - vein_r - 46), "Nhìn qua da: xanh", font=fonts["bold_sm"], fill=(96, 180, 250))
        draw.text((dx0 + 22, dy1 - 44), "Máu trong mạch: đỏ thẫm", font=fonts["bold_sm"], fill=(252, 120, 120))
    elif scene == 1:
        # Tia sáng xuống: đỏ bị hấp thụ trong da/máu, xanh tán xạ bật ra
        for i in range(7):
            sx = dx0 + int(dw * (0.14 + i * 0.12))
            sway = int(6 * math.sin(t * 2.0 + i * 1.3))
            draw.line([(sx + sway, dy0 + 16), (sx, skin_top - 4)], fill=(255, 240, 190), width=4)
            draw.polygon([(sx - 7, skin_top - 12), (sx + 7, skin_top - 12), (sx, skin_top + 2)], fill=(255, 240, 190))
            # Xanh tán xạ ra ngoài
            ex = sx + (46 if i % 2 == 0 else -46)
            draw.line([(sx, skin_top + 8), (ex, dy0 + 34)], fill=(56, 150, 250), width=4)
            draw.ellipse([ex - 5, dy0 + 28, ex + 5, dy0 + 38], fill=(96, 180, 250))
            # Đỏ bị hấp thụ: tia đỏ ngắn dần trong da
            absorb = int((skin_bot - skin_top) * (0.35 + 0.3 * ((t * 0.7 + i * 0.17) % 1.0)))
            draw.line([(sx, skin_top + 6), (sx, skin_top + 6 + absorb)], fill=(230, 50, 50), width=4)
        draw.text((dx0 + 22, dy1 - 44), "Đỏ bị hấp thụ · xanh tán xạ ra", font=fonts["bold_sm"], fill=(180, 215, 255))
    else:
        # Ống nghiệm máu tĩnh mạch đỏ thẫm + sơ đồ sách xanh/đỏ gạch chéo ý nghĩa màu
        tube_cx = dx0 + int(dw * 0.30)
        tube_top, tube_bot = dy0 + int(dh * 0.18), dy1 - int(dh * 0.14)
        tube_w = max(70, int(dw * 0.17))
        draw.rounded_rectangle([tube_cx - tube_w // 2, tube_top, tube_cx + tube_w // 2, tube_bot],
                               radius=tube_w // 2, outline=(203, 225, 245), width=5)
        level = tube_top + int((tube_bot - tube_top) * (0.42 - 0.05 * math.sin(t * 1.8)))
        draw.rounded_rectangle([tube_cx - tube_w // 2 + 7, level, tube_cx + tube_w // 2 - 7, tube_bot - 7],
                               radius=tube_w // 2 - 7, fill=(128, 18, 30))
        for i in range(16):
            px = tube_cx - tube_w // 2 + 16 + int(((i * 41) % 10) / 10 * (tube_w - 32))
            py = level + 18 + int(((i * 53 + int(t * 26)) % 90) / 90 * max(20, tube_bot - level - 40))
            draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(210, 44, 56))
        draw.text((tube_cx - 92, tube_bot + 14), "Ống nghiệm: đỏ", font=fonts["bold_sm"], fill=(252, 120, 120))
        # Sơ đồ sách: hai ống xanh/đỏ = chiều dòng, không phải màu máu
        book_x0 = dx0 + int(dw * 0.56)
        for j, (col, lbl) in enumerate((((56, 130, 246), "về tim"), ((230, 50, 50), "đi nuôi cơ thể"))):
            by = dy0 + int(dh * (0.30 + j * 0.24))
            draw.rounded_rectangle([book_x0, by, dx1 - int(dw * 0.08), by + int(dh * 0.11)],
                                   radius=26, fill=col)
            for i in range(8):
                fx = ((i / 8.0) + flow) % 1.0
                px = int(book_x0 + 18 + fx * (dw * 0.36 - 36))
                draw.ellipse([px - 6, by + int(dh * 0.055) - 6, px + 6, by + int(dh * 0.055) + 6],
                             fill=(255, 255, 255))
            draw.text((book_x0 + 6, by - 30), lbl, font=fonts["mono_xs"], fill=(226, 232, 240))
        draw.text((book_x0 + 6, dy1 - 44), "Xanh/đỏ = chiều dòng", font=fonts["bold_sm"], fill=(180, 215, 255))
        # Mũi tên dẫn mắt từ ống nghiệm (trái) sang sơ đồ sách (phải)
        eye_fx = (t * 0.3) % 1.0
        eye_x = int(tube_cx + tube_w // 2 + eye_fx * max(30, book_x0 - tube_cx - tube_w // 2 - 30))
        eye_y = int(dy0 + dh * 0.42 + dh * 0.10 * math.sin(eye_fx * math.pi))
        draw.polygon([(eye_x, eye_y - 14), (eye_x + 36, eye_y), (eye_x, eye_y + 14)], fill=(250, 204, 21))

def _draw_body_heat_stage(draw, box, t, t_norm, scene_idx, fonts):
    """Mất nhiệt qua đầu kể bằng hình: silhouette cơ thể, vùng lộ sáng nóng,
    hạt nhiệt bay khỏi vùng lộ; mắt bám hạt + vùng lộ đổi vị trí theo cảnh.
    Cảnh 1 đầu trần (7-10%), cảnh 2 tay/chân/thân lộ, cảnh 3 mũ+găng che."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    scene = int(scene_idx) % 3
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 16, 34), outline=(40, 60, 90), width=2)
    # tuyết nền lấp khoảng trống
    for i in range(70):
        px = dx0 + 16 + int(((i * 173) % 97) / 97 * max(40, dw - 32))
        py = dy0 + 16 + int(((i * 211 + int(t * 30)) % 89) / 89 * max(40, dh - 32))
        draw.ellipse([px - 3, py - 3, px + 3, py + 3], fill=(70, 100, 140))
    cx = dx0 + int(dw * (0.32, 0.54, 0.36)[scene])
    head_r = max(34, int(dh * 0.13))
    head_cy = dy0 + int(dh * 0.24)
    neck_y = head_cy + head_r
    hip_y = dy0 + int(dh * 0.62)
    foot_y = dy1 - int(dh * 0.08)
    skin = (242, 199, 168); coat = (37, 99, 235); pants = (30, 41, 59)
    hot = (248, 113, 22); hot2 = (250, 204, 21)
    # chân + thân + tay (silhouette áo khoác)
    leg_w = max(18, int(dw * 0.055))
    draw.rounded_rectangle([cx - leg_w - 8, hip_y, cx - 4, foot_y], radius=12, fill=pants)
    draw.rounded_rectangle([cx + 4, hip_y, cx + leg_w + 8, foot_y], radius=12, fill=pants)
    torso_w = max(52, int(dw * 0.17))
    draw.rounded_rectangle([cx - torso_w, neck_y, cx + torso_w, hip_y + 14], radius=26, fill=coat)
    arm_w = max(16, int(dw * 0.045))
    hand_y = hip_y - int(dh * 0.04)
    draw.line([(cx - torso_w + 6, neck_y + 22), (cx - torso_w - int(dw * 0.10), hand_y)], fill=coat, width=arm_w)
    draw.line([(cx + torso_w - 6, neck_y + 22), (cx + torso_w + int(dw * 0.10), hand_y)], fill=coat, width=arm_w)
    hands = [(cx - torso_w - int(dw * 0.10), hand_y), (cx + torso_w + int(dw * 0.10), hand_y)]
    feet = [(cx - leg_w // 2 - 6, foot_y), (cx + leg_w // 2 + 6, foot_y)]
    # đầu
    draw.ellipse([cx - head_r, head_cy - head_r, cx + head_r, head_cy + head_r], fill=skin, outline=(190, 130, 100), width=3)
    draw.ellipse([cx - 12, head_cy - 6, cx - 4, head_cy + 2], fill=(30, 30, 40))
    draw.ellipse([cx + 4, head_cy - 6, cx + 12, head_cy + 2], fill=(30, 30, 40))
    draw.arc([cx - 16, head_cy + 4, cx + 16, head_cy + 26], start=15, end=165, fill=(160, 80, 60), width=3)
    def heat_particles(ox, oy, count, spread, rise):
        for i in range(count):
            fx = ((i / max(1, count)) + t * 0.45) % 1.0
            px = int(ox + math.sin(i * 2.7 + t * 3.0) * spread + (fx - 0.5) * spread * 0.6)
            py = int(oy - fx * rise)
            r = max(4, int(11 * (1.0 - fx * 0.55)))
            col = hot2 if i % 3 == 0 else hot
            draw.ellipse([px - r, py - r, px + r, py + r], fill=col)
            draw.line([(px, py + r), (px + int(6 * math.sin(t * 4 + i)), py + r + 16)], fill=hot, width=3)
    if scene == 0:
        # đầu trần sáng nóng + hạt nhiệt bay lên, badge 7-10%
        pulse = 0.6 + 0.4 * math.sin(t * 3.0)
        draw.ellipse([cx - head_r - 10, head_cy - head_r - 10, cx + head_r + 10, head_cy + head_r + 10],
                     outline=(int(248 * pulse), int(140 * pulse), 30), width=6)
        heat_particles(cx, head_cy - head_r - 8, 26, head_r * 0.9, dh * 0.20)
        bx = dx0 + int(dw * 0.62); by = dy0 + int(dh * 0.16)
        draw.rounded_rectangle([bx, by, dx1 - 24, by + 92], radius=16, fill=(8, 12, 28), outline=hot2, width=3)
        draw.text((bx + 18, by + 10), "ĐẦU ≈ 7-10%", font=fonts["bold_sm"], fill=hot2)
        draw.text((bx + 18, by + 48), "diện tích da", font=fonts["bold_xs"], fill=(226, 232, 240))
        draw.line([(cx + head_r + 14, head_cy - 20), (bx - 8, by + 44)], fill=hot2, width=4)
        draw.text((dx0 + 22, dy1 - 44), "Không phải 40% cố định", font=fonts["bold_sm"], fill=(252, 165, 165))
    elif scene == 1:
        # vùng lộ đổi vị trí: tay, chân, thân — mắt quét theo hạt từng vùng
        for hx, hy in hands:
            draw.ellipse([hx - 17, hy - 17, hx + 17, hy + 17], fill=skin, outline=hot, width=4)
            heat_particles(hx, hy - 18, 12, 26, dh * 0.13)
        for fx_, fy_ in feet:
            draw.ellipse([fx_ - 20, fy_ - 12, fx_ + 20, fy_ + 12], fill=skin, outline=hot, width=4)
            heat_particles(fx_, fy_ - 14, 8, 24, dh * 0.09)
        # thân lộ một phần: áo mở, vùng ngực sáng
        draw.rounded_rectangle([cx - torso_w // 2, neck_y + 26, cx + torso_w // 2, hip_y - 10], radius=18, fill=(251, 146, 60))
        heat_particles(cx, neck_y + 20, 18, torso_w * 0.5, dh * 0.16)
        draw.text((dx0 + int(dw * 0.56), dy0 + int(dh * 0.20)), "Vùng lộ nào", font=fonts["bold_sm"], fill=hot2)
        draw.text((dx0 + int(dw * 0.56), dy0 + int(dh * 0.20) + 40), "mất nhiệt vùng đó", font=fonts["bold_sm"], fill=(226, 232, 240))
        draw.text((dx0 + 22, dy1 - 44), "Mất nhiệt theo diện tích vùng lộ", font=fonts["bold_sm"], fill=(180, 215, 255))
    else:
        # mũ + găng che vùng lộ: hạt giảm mạnh
        draw.pieslice([cx - head_r - 8, head_cy - head_r - 16, cx + head_r + 8, head_cy + head_r - 6],
                      start=180, end=360, fill=(220, 38, 38))
        draw.rounded_rectangle([cx - head_r - 16, head_cy - int(head_r * 0.42), cx + head_r + 16, head_cy - int(head_r * 0.42) + 18],
                               radius=9, fill=(153, 27, 27))
        draw.ellipse([cx - 13, head_cy - head_r - 30, cx + 13, head_cy - head_r - 4], fill=(248, 250, 252))
        for hx, hy in hands:
            draw.ellipse([hx - 20, hy - 20, hx + 20, hy + 20], fill=(220, 38, 38), outline=(153, 27, 27), width=3)
        heat_particles(cx, head_cy - head_r - 34, 5, head_r * 0.5, dh * 0.10)
        bx = dx0 + int(dw * 0.60); by = dy0 + int(dh * 0.30)
        draw.rounded_rectangle([bx, by, dx1 - 24, by + 92], radius=16, fill=(8, 12, 28), outline=(52, 211, 153), width=3)
        draw.text((bx + 18, by + 10), "CHE VÙNG LỘ", font=fonts["bold_sm"], fill=(52, 211, 153))
        draw.text((bx + 18, by + 48), "hạt nhiệt giảm", font=fonts["bold_xs"], fill=(226, 232, 240))
        draw.text((dx0 + 22, dy1 - 44), "Mũ + găng giữ ấm đúng chỗ hở", font=fonts["bold_sm"], fill=(167, 243, 208))



def _draw_mirror_stage(draw, box, t, t_norm, scene_idx, fonts):
    """Gương đảo trái-phải? Cảnh gương thật: người giơ tay phải + chữ trước
    gương, trục dọc gương ở giữa, ảnh đối xứng đảo trái-phải, đầu vẫn trên
    (trên-dưới giữ nguyên), mũi tên trước-sau z->-z xuyên trục. Điểm hút
    vàng chạy qua trục gương đổi phía từng cảnh để mắt bám theo."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    scene = int(scene_idx) % 3
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(9, 15, 32), outline=(40, 60, 90), width=2)
    axis_x = dx0 + int(dw * (0.46, 0.54, 0.50)[scene])
    # mặt gương: dải sáng dọc + vệt chéo chạy
    draw.rounded_rectangle([axis_x - 14, dy0 + 18, axis_x + 14, dy1 - 54], radius=10,
                           fill=(56, 89, 135), outline=(165, 220, 255), width=3)
    for i in range(5):
        yy = dy0 + 40 + int((i * 0.23 % 1.0) * max(60, dh - 140))
        draw.line([(axis_x - 10, yy), (axis_x + 10, yy - 34)], fill=(190, 235, 255), width=4)
    draw.text((axis_x - 34, dy0 + 24), "GƯƠNG", font=fonts["bold_xs"], fill=(190, 235, 255))
    skin = (242, 199, 168); shirt = (37, 99, 235); shirt_m = (14, 116, 144)
    gold = (250, 204, 21); rose = (244, 63, 94); mint = (52, 211, 153)
    head_r = max(30, int(dh * 0.11)); head_cy = dy0 + int(dh * 0.30)
    hip_y = dy0 + int(dh * 0.68); foot_y = dy1 - int(dh * 0.10)
    def person(cx, mirror, active=True):
        # mirror=True: ảnh trong gương, tay giơ xuất hiện phía đối diện
        col = (shirt_m if mirror else shirt) if active else (38, 52, 78)
        torso_w = max(44, int(dw * 0.13))
        leg_w = max(16, int(dw * 0.045))
        draw.rounded_rectangle([cx - leg_w - 6, hip_y, cx - 3, foot_y], radius=10, fill=(30, 41, 59))
        draw.rounded_rectangle([cx + 3, hip_y, cx + leg_w + 6, foot_y], radius=10, fill=(30, 41, 59))
        draw.rounded_rectangle([cx - torso_w, head_cy + head_r, cx + torso_w, hip_y + 10], radius=22, fill=col)
        draw.ellipse([cx - head_r, head_cy - head_r, cx + head_r, head_cy + head_r],
                     fill=skin, outline=(190, 130, 100), width=3)
        # tóc trên đầu cả hai phía: trên-dưới không đảo
        draw.pieslice([cx - head_r, head_cy - head_r - 4, cx + head_r, head_cy + head_r // 2],
                      start=180, end=360, fill=(60, 40, 25))
        draw.ellipse([cx - 11, head_cy - 4, cx - 3, head_cy + 4], fill=(30, 30, 40))
        draw.ellipse([cx + 3, head_cy - 4, cx + 11, head_cy + 4], fill=(30, 30, 40))
        # tay giơ cao: người thật giơ tay phía gương; ảnh giơ tay phía ngược lại
        wave = int(16 * math.sin(t * 4.0)) if active else 0
        side = -1 if mirror else 1
        hand = (cx + side * int(dw * 0.20), head_cy - head_r - 26 + wave)
        draw.line([(cx + side * torso_w, head_cy + head_r + 16), hand], fill=col, width=max(14, int(dw * 0.04)))
        draw.ellipse([hand[0] - 17, hand[1] - 17, hand[0] + 17, hand[1] + 17],
                     fill=skin, outline=gold, width=4)
        # tay còn lại xuôi xuống
        draw.line([(cx - side * torso_w, head_cy + head_r + 16),
                   (cx - side * int(dw * 0.17), hip_y - 6)], fill=col, width=max(14, int(dw * 0.04)))
        return hand
    # Mỗi cảnh một phía chủ động sáng/động, phía kia mờ/tĩnh: đối xứng hoàn
    # hảo làm tâm chuyển động triệt tiêu ở trục (eye path tĩnh đo thật).
    active_left = scene != 1
    left_cx = dx0 + int(dw * (0.24 if active_left else 0.30))
    right_cx = dx0 + int(dw * (0.70 if active_left else 0.76))
    spot_cx = left_cx if active_left else right_cx
    for rr in range(190, 40, -30):
        draw.ellipse([spot_cx - rr, head_cy - rr, spot_cx + rr, head_cy + rr],
                     outline=(30, 58, 96), width=10)
    hand_real = person(left_cx, False, active_left)
    hand_mirror = person(right_cx, True, not active_left)
    # chữ trước gương vs chữ ngược trong gương (vẽ nét tay, không font ngược)
    def letter_r(cx, cy, mirror, col):
        sgn = -1 if mirror else 1
        draw.line([(cx, cy - 42), (cx, cy + 42)], fill=col, width=9)
        draw.arc([min(cx, cx + sgn * 44), cy - 42, max(cx, cx + sgn * 44), cy + 2],
                 start=270 if sgn > 0 else 90, end=90 if sgn > 0 else 270, fill=col, width=9)
        draw.line([(cx, cy), (cx + sgn * 40, cy + 42)], fill=col, width=9)
    letter_r(dx0 + int(dw * 0.13), dy0 + int(dh * 0.52), False, gold)
    letter_r(dx0 + int(dw * 0.87), dy0 + int(dh * 0.52), True, rose)
    # mũi tên trên-dưới giữ nguyên hai phía
    for cx in (left_cx, right_cx):
        ay = head_cy - head_r - 58
        draw.line([(cx, ay + 26), (cx, ay)], fill=mint, width=5)
        draw.polygon([(cx - 9, ay + 12), (cx + 9, ay + 12), (cx, ay - 6)], fill=mint)
    draw.text((dx0 + 20, dy0 + int(dh * 0.13)), "đầu vẫn trên", font=fonts["bold_xs"], fill=mint)
    # điểm hút vàng chạy qua trục gương: cảnh 0 trái->gương, 1 gương->phải, 2 phải->trái vòng lại
    prog = (t_norm % 1.0)
    if scene == 0:
        fx = hand_real[0] + (axis_x - hand_real[0]) * prog; fy = hand_real[1]
    elif scene == 1:
        fx = axis_x + (hand_mirror[0] - axis_x) * prog; fy = hand_mirror[1]
    else:
        fx = hand_mirror[0] + (hand_real[0] - hand_mirror[0]) * prog
        fy = hand_mirror[1] + int(math.sin(prog * math.pi) * -dh * 0.10)
    pulse = 30 + int(8 * math.sin(t * 6.0))
    draw.ellipse([fx - pulse, fy - pulse, fx + pulse, fy + pulse], outline=gold, width=6)
    draw.ellipse([fx - 13, fy - 13, fx + 13, fy + 13], fill=gold)
    # tia sáng tới/phản xạ i=r quanh trục
    src = (left_cx, dy0 + int(dh * 0.16)); hit = (axis_x, dy0 + int(dh * 0.34))
    dst = (right_cx, dy0 + int(dh * 0.16))
    draw.line([src, hit], fill=gold, width=4); draw.line([hit, dst], fill=rose, width=4)
    draw.text((dx0 + int(dw * 0.30), dy0 + int(dh * 0.17)), "i", font=fonts["bold_sm"], fill=gold)
    draw.text((dx0 + int(dw * 0.66), dy0 + int(dh * 0.17)), "r", font=fonts["bold_sm"], fill=rose)
    labels = ["Tay phải giơ lên — ảnh như tay trái?",
              "Đảo TRƯỚC-SAU: z → -z qua trục gương",
              "Trái/phải là do bạn quay người khớp ảnh"]
    draw.text((dx0 + 22, dy1 - 44), labels[scene], font=fonts["bold_sm"],
              fill=(226, 232, 240) if scene != 1 else gold)


def _draw_birthday_stage(draw, box, t, t_norm, scene_idx, fonts):
    """Nghịch lý sinh nhật kể bằng hình: 23 người bước vào từng người một,
    cặp nối nhân lên C(n,2)=253, thanh xác suất leo tới 50.7%, cặp trùng
    sáng vàng để mắt bám. Cảnh 3: 70 người -> 99.9%."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    scene = int(scene_idx)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 14, 34), outline=(40, 60, 90), width=2)
    gold = (250, 204, 21); cyan = (56, 189, 248); pink = (244, 114, 182)
    green = (52, 211, 153); white = (241, 245, 249)
    cols = [cyan, pink, green, (251, 146, 60), (167, 139, 250)]
    prog = max(0.0, min(1.0, t_norm))
    # Tiến triển 15 cảnh: số người leo 2->10->20->23->30->50->70, không lặp 3 cảnh.
    targets = [2, 5, 8, 10, 14, 18, 20, 22, 23, 30, 40, 50, 60, 70, 70]
    total = targets[min(scene, len(targets) - 1)]
    prev_total = targets[max(0, min(scene, len(targets) - 1) - 1)] if scene > 0 else 2
    shown = max(2, int(round(prev_total + (total - prev_total) * prog)))
    # lưới người: vòng tròn quanh tâm, người mới nhất sáng vàng
    cx, cy = dx0 + dw // 2, dy0 + int(dh * 0.42)
    R = int(min(dw, dh) * 0.40)
    pts = []
    for i in range(shown):
        a = i * 2.399963  # góc vàng: phân bố đều, không chồng
        rr = R * (0.35 + 0.65 * ((i % 8) / 7.0))
        px = int(cx + rr * math.cos(a) * 1.15); py = int(cy + rr * math.sin(a) * 0.82)
        pts.append((px, py))
    # đường nối cặp: quét từ người mới nhất tới mọi người trước (cặp mới sinh)
    newest = pts[-1]
    for i, pt in enumerate(pts[:-1]):
        if i % 2 == 0 or shown <= 23:
            draw.line([newest, pt], fill=(70, 90, 140), width=2)
    # cặp trùng: hai người cố định nối vàng dày + vòng hút
    if shown >= 12:
        a_pt, b_pt = pts[3], pts[10]
        draw.line([a_pt, b_pt], fill=gold, width=7)
        for pt in (a_pt, b_pt):
            pulse = 34 + int(7 * math.sin(t * 6.0))
            draw.ellipse([pt[0] - pulse, pt[1] - pulse, pt[0] + pulse, pt[1] + pulse], outline=gold, width=6)
    for i, (px, py) in enumerate(pts):
        is_new = i == shown - 1
        is_match = shown >= 12 and i in (3, 10)
        r = 26 if is_new or is_match else 19
        body = gold if is_match else cols[i % len(cols)]
        # biểu tượng người: đầu + vai/thân, không chấm tròn generic
        draw.ellipse([px - 9, py - r, px + 9, py - r + 18], fill=(242, 199, 168), outline=white, width=2)
        draw.pieslice([px - r, py - 4, px + r, py + r + 14], start=180, end=360, fill=body, outline=white, width=3 if is_new else 2)
        draw.rounded_rectangle([px - r, py + 8, px + r, py + r], radius=8, fill=body, outline=white, width=2)
    # đếm người + cặp + xác suất thật theo n hiện tại
    pairs = shown * (shown - 1) // 2
    p_no = 1.0
    for k in range(shown):
        p_no *= (365 - k) / 365.0
    prob = (1.0 - p_no) * 100.0
    draw.rounded_rectangle([dx0 + 24, dy0 + 22, dx0 + int(dw * 0.52), dy0 + 118],
                           radius=16, fill=(8, 12, 28), outline=gold, width=3)
    draw.text((dx0 + 42, dy0 + 34), f"{shown} người", font=fonts["bold_md"], fill=white)
    draw.text((dx0 + 42, dy0 + 78), f"{pairs} cặp ghép", font=fonts["bold_sm"], fill=gold)
    # thanh xác suất leo theo từng người bước vào
    bar_x0, bar_x1 = dx0 + 40, dx1 - 40
    bar_y = dy1 - int(dh * 0.16)
    draw.rounded_rectangle([bar_x0, bar_y, bar_x1, bar_y + 34], radius=14, fill=(30, 41, 59))
    fill_w = int((bar_x1 - bar_x0) * min(1.0, prob / 100.0))
    draw.rounded_rectangle([bar_x0, bar_y, bar_x0 + fill_w, bar_y + 34], radius=14,
                           fill=gold if prob >= 50 else cyan)
    half_x = bar_x0 + (bar_x1 - bar_x0) // 2
    draw.line([(half_x, bar_y - 14), (half_x, bar_y + 48)], fill=white, width=4)
    draw.text((half_x - 24, bar_y - 48), "50%", font=fonts["bold_xs"], fill=white)
    draw.text((bar_x0, bar_y + 46), f"P(trùng) = {prob:.1f}%", font=fonts["bold_sm"],
              fill=gold if prob >= 50 else cyan)
    labels = ["Đoán 183? Hay chỉ 23?", "Người mới tạo cặp mới", "Cặp ghép nhân lên",
              "10 người = 45 cặp", "Cặp tăng nhanh hơn người", "Đếm mọi cặp ghép",
              "20 người = 190 cặp", "Sắp chạm một nửa", "23 người = 253 cặp",
              "30 người: khoảng 70%", "Xác suất leo dốc", "50 người: gần chắc chắn",
              "Càng đông càng dễ trùng", "70 người: 99.9%", "23 người đã đủ!"]
    phase = labels[min(scene, len(labels) - 1)]
    draw.rounded_rectangle([dx0 + 24, dy0 + 132, dx0 + 24 + 430, dy0 + 182], radius=12, fill=(8, 12, 28), outline=cyan, width=2)
    draw.text((dx0 + 42, dy0 + 144), phase, font=fonts["bold_sm"], fill=white)

# ---------------------------------------------------------------------------
# Họ Birthday-paradox Beauty3+: sân sáng tràn khung, hero người/bánh/lịch
# LỚN thắng graph chấm tối chữ dày. 8 stage, cap 42s, payoff confetti.
# ---------------------------------------------------------------------------

BIRTHDAY_STAGES = ("hook", "people_in", "calendar_days", "pairs_grow",
                   "pairs_253", "prob_bar", "seventy", "payoff")
BIRTHDAY_STAGE_HEADLINES = {
    "hook": ("23 NGƯỜI,", "ĐỦ TRÙNG?"),
    "people_in": ("TỪNG NGƯỜI", "BƯỚC VÀO"),
    "calendar_days": ("365 NGÀY", "TRONG NĂM"),
    "pairs_grow": ("CẶP GHÉP", "NHÂN LÊN!"),
    "pairs_253": ("253 CẶP", "GHÉP!"),
    "prob_bar": ("HƠN MỘT", "NỬA!"),
    "seventy": ("70 NGƯỜI:", "99,9%"),
    "payoff": ("23 NGƯỜI", "ĐÃ ĐỦ!"),
}
BIRTHDAY_STAGE_PILLS = {
    "hook": ("ĐOÁN ĐI", "183 hay 23?"),
    "people_in": ("ĐẾM NGƯỜI", "từng người một"),
    "calendar_days": ("365 NGÀY", "mỗi người 1 ngày"),
    "pairs_grow": ("CẶP GHÉP", "tăng rất nhanh"),
    "pairs_253": ("23 NGƯỜI", "253 cặp"),
    "prob_bar": ("XÁC SUẤT", "50,7%"),
    "seventy": ("70 NGƯỜI", "99,9%"),
    "payoff": ("KẾT QUẢ", "23 người đã đủ!"),
}
BIRTHDAY_CAP_SEC = 42.0
BIRTHDAY_MAX_SCENES = 8


def is_birthday_scene(diagram_type="", texts=(), primitive=""):
    if str(primitive or "") in ("birthday_pairs", "birthday_paradox") \
            or str(diagram_type or "") in ("birthday_pairs", "birthday_paradox"):
        return True
    probe = " ".join(str(t or "") for t in texts).lower()
    return ("sinh nhật" in probe or "sinh nhat" in probe
            or "birthday" in probe) and any(k in probe for k in (
                "trùng", "trung", "23 người", "23 nguoi", "253",
                "nghịch lý", "nghich ly", "xác suất", "xac suat"))


def birthday_pairs(n):
    n = max(0, int(n))
    return n * (n - 1) // 2


def birthday_probability(n):
    p_no = 1.0
    for k in range(max(0, min(365, int(n)))):
        p_no *= (365 - k) / 365.0
    return (1.0 - p_no) * 100.0


def birthday_stage_for_scene(scene_idx, total_scenes=8, payoff_scene_idx=None):
    """Nén mọi plan (>8 cảnh dài lặp) về 8 stage; payoff ở cảnh cuối."""
    total = max(1, int(total_scenes or 8))
    idx = max(0, min(int(scene_idx), total - 1))
    if payoff_scene_idx is not None and idx >= int(payoff_scene_idx):
        return "payoff"
    if idx == total - 1 and total > 1:
        return "payoff"
    pos = int(idx * len(BIRTHDAY_STAGES) / total)
    return BIRTHDAY_STAGES[max(0, min(len(BIRTHDAY_STAGES) - 2, pos))]


def birthday_cap_scenes(scenes, total_dur):
    """Cap 42s + tối đa 8 scene: gộp bucket, nén duration tỉ lệ.

    Trả (scenes_mới, total_mới). Builder vẫn nên cap từ plan; đây là
    lưới an toàn renderer để video Birthday không dài lặp 90s.
    """
    scenes = [dict(s) for s in scenes]
    if len(scenes) > BIRTHDAY_MAX_SCENES:
        buckets = []
        for b in range(BIRTHDAY_MAX_SCENES):
            lo = int(b * len(scenes) / BIRTHDAY_MAX_SCENES)
            hi = max(lo + 1, int((b + 1) * len(scenes) / BIRTHDAY_MAX_SCENES))
            grp = scenes[lo:hi]
            merged = dict(grp[-1] if b == BIRTHDAY_MAX_SCENES - 1 else grp[0])
            merged["durationSec"] = sum(float(g.get("durationSec") or 0)
                                         for g in grp)
            buckets.append(merged)
        scenes = buckets
    total = sum(float(s.get("durationSec") or 0) for s in scenes) or float(total_dur)
    if total > BIRTHDAY_CAP_SEC:
        k = BIRTHDAY_CAP_SEC / total
        for s in scenes:
            s["durationSec"] = float(s.get("durationSec") or 0) * k
        total = BIRTHDAY_CAP_SEC
    return scenes, total



def _bday_overshoot(t):
    """Ease-out-back nhẹ cho payoff/pop, không nảy trẻ con."""
    t = max(0.0, min(1.0, float(t)))
    c = 1.35
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2


def _bday_shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def _bday_label(draw, cx, y, label, fonts):
    """Nhãn tinh tế: chữ nhỏ caps + gạch vàng, không pill dày đặc."""
    lines, fnt = fit_text_block(draw, label, 560, 54, min_size=42, max_lines=1)
    txt = lines[0] if lines else label
    bb = draw.textbbox((0, 0), txt, font=fnt)
    tw = bb[2] - bb[0]
    draw.line([(cx - tw // 2, y), (cx + tw // 2, y)], fill=(196, 150, 84), width=4)
    draw.text((cx - tw // 2 - bb[0], y + 12 - bb[1]), txt, font=fnt, fill=(23, 54, 84))
    _record_drawn_text(label.title())
    _LABEL_BOXES.append((int(cx - tw // 2), int(y), int(cx + tw // 2), int(y + 84)))


def _bday_confetti(draw, box, t, n=46, burst=0.0):
    """Confetti vật lý: mảnh xoay lật mặt, rơi có gia tốc, palette trầm."""
    dx0, dy0, dx1, dy1 = box
    cols = [(176, 58, 48), (23, 94, 99), (196, 150, 84),
            (122, 139, 106), (110, 62, 92), (217, 164, 65)]
    cx, cy = (dx0 + dx1) / 2, dy0 + (dy1 - dy0) * 0.40
    for i in range(n):
        seed = (i * 137) % 101 / 101.0
        seed2 = (i * 89) % 97 / 97.0
        if burst > 0:
            e = ease_out_cubic(burst)
            ang = i * 2.399963
            rr = e * (150 + seed * 460)
            px = cx + math.cos(ang) * rr
            py = cy + math.sin(ang) * rr * 0.78 + burst * burst * 260
        else:
            fall = (seed2 + t * (0.045 + 0.02 * (i % 4))) % 1.0
            px = dx0 + ((seed + math.sin(t * 1.3 + i) * 0.012) % 1.0) * (dx1 - dx0)
            py = dy0 + fall * fall * 0.35 * (dy1 - dy0) + fall * 0.65 * (dy1 - dy0)
        sz = 10 + (i % 3) * 5
        rot = t * (2.4 + i % 3) + i * 1.7
        flutter = abs(math.cos(rot * 1.6))  # lật mặt mảnh giấy
        dx_ = math.cos(rot) * sz
        dy_ = math.sin(rot) * sz * 0.55
        wdt = max(2, int(7 * flutter))
        col = cols[i % len(cols)]
        if i % 5 == 4:
            r = max(3, int(sz * 0.45 * flutter) + 2)
            draw.ellipse([px - r, py - r, px + r, py + r], fill=col)
        else:
            draw.line([(px - dx_, py - dy_), (px + dx_, py + dy_)],
                      fill=col, width=wdt)



def _bday_person(draw, cx, cy, s, color, t, wave=False, party_hat=False):
    """Người minh họa trưởng thành: tỉ lệ đầu nhỏ, tóc/áo/quần/giày/bóng.

    Variant (da/tóc) suy deterministic từ vị trí để đám đông đa dạng mà
    không cần thêm tham số; dáng đứng tự nhiên, tay có khớp khuỷu.
    """
    variant = int(abs(cx) // 37) % 4
    skins = [(242, 199, 168), (222, 172, 138), (196, 140, 108), (160, 108, 80)]
    skin = skins[variant]
    skin_dark = _bday_shade(skin, 0.82)
    hairs = [(52, 36, 28), (28, 24, 24), (96, 62, 40), (70, 48, 34)]
    hair = hairs[variant]
    bob = math.sin(t * 2.6 + cx * 0.01) * s * 0.022
    cy += bob
    # Bóng đổ mặt đất.
    draw.ellipse([cx - s*0.52, cy + s*0.94, cx + s*0.52, cy + s*1.06],
                 fill=(196, 205, 200))
    head_r = s * 0.27
    head_cy = cy - s * 0.68
    # Quần hai ống thuôn + giày.
    pants = (44, 58, 74) if variant % 2 == 0 else (74, 66, 60)
    for side in (-1, 1):
        hip_x = cx + side * s * 0.17
        ankle_x = cx + side * s * 0.25
        draw.polygon([(hip_x - s*0.13, cy + s*0.34), (hip_x + s*0.13, cy + s*0.34),
                      (ankle_x + s*0.10, cy + s*0.92), (ankle_x - s*0.10, cy + s*0.92)],
                     fill=_bday_shade(pants, 1.0 if side < 0 else 0.88))
        draw.ellipse([ankle_x - s*0.13, cy + s*0.90, ankle_x + s*0.19, cy + s*1.0],
                     fill=(52, 42, 38))
        draw.line([(ankle_x - s*0.13, cy + s*0.985), (ankle_x + s*0.19, cy + s*0.985)],
                  fill=(238, 234, 228), width=max(2, int(s*0.03)))
    # Thân áo thuôn gradient ngang + cổ áo + cúc.
    torso = [(cx - s*0.40, cy - s*0.30), (cx + s*0.40, cy - s*0.30),
             (cx + s*0.34, cy + s*0.42), (cx - s*0.34, cy + s*0.42)]
    draw.polygon(torso, fill=color)
    draw.polygon([(cx + s*0.08, cy - s*0.30), (cx + s*0.40, cy - s*0.30),
                  (cx + s*0.34, cy + s*0.42), (cx + s*0.06, cy + s*0.42)],
                 fill=_bday_shade(color, 0.86))
    draw.polygon([(cx - s*0.40, cy - s*0.30), (cx - s*0.16, cy - s*0.30),
                  (cx - s*0.15, cy + s*0.42), (cx - s*0.34, cy + s*0.42)],
                 fill=_bday_shade(color, 1.10))
    draw.polygon([(cx - s*0.13, cy - s*0.32), (cx + s*0.13, cy - s*0.32),
                  (cx, cy - s*0.12)], fill=skin)
    draw.line([(cx - s*0.13, cy - s*0.32), (cx, cy - s*0.12), (cx + s*0.13, cy - s*0.32)],
              fill=_bday_shade(color, 0.7), width=max(2, int(s*0.035)))
    for k in range(3):
        by = cy + s*(0.02 + k*0.14)
        draw.ellipse([cx - s*0.028, by - s*0.028, cx + s*0.028, by + s*0.028],
                     fill=_bday_shade(color, 0.62))
    # Tay có khớp: tay vẫy cong, tay kia xuôi tự nhiên; ống tay + bàn tay.
    wv = math.sin(t * 5.2 + cx * 0.01) * s * 0.10 if wave else 0
    shoulder_r = (cx + s*0.38, cy - s*0.22)
    elbow_r = (cx + s*0.58, cy - s*0.44) if wave else (cx + s*0.52, cy + s*0.06)
    hand_r = (cx + s*0.66, cy - s*0.78 + wv) if wave else (cx + s*0.56, cy + s*0.34)
    shoulder_l = (cx - s*0.38, cy - s*0.22)
    elbow_l = (cx - s*0.54, cy + s*0.04)
    hand_l = (cx - s*0.50, cy + s*0.34)
    for sh, el, ha in ((shoulder_l, elbow_l, hand_l), (shoulder_r, elbow_r, hand_r)):
        draw.line([sh, el], fill=color, width=max(7, int(s*0.17)))
        draw.line([el, ha], fill=skin, width=max(6, int(s*0.12)))
        draw.ellipse([ha[0]-s*0.085, ha[1]-s*0.085, ha[0]+s*0.085, ha[1]+s*0.085],
                     fill=skin, outline=skin_dark, width=2)
    # Cổ + tai + đầu.
    draw.rectangle([cx - s*0.09, head_cy + head_r*0.55, cx + s*0.09, cy - s*0.28], fill=skin_dark)
    for side in (-1, 1):
        ex = cx + side * head_r * 0.98
        draw.ellipse([ex - s*0.055, head_cy - s*0.02, ex + s*0.055, head_cy + s*0.10],
                     fill=skin, outline=skin_dark, width=2)
    draw.ellipse([cx-head_r, head_cy-head_r, cx+head_r, head_cy+head_r],
                 fill=skin, outline=skin_dark, width=max(2, int(s*0.03)))
    # Tóc theo variant: ngắn / búi / dài / xoăn.
    if variant == 1:  # búi
        draw.ellipse([cx-s*0.10, head_cy-head_r-s*0.13, cx+s*0.10, head_cy-head_r+s*0.07], fill=hair)
        draw.pieslice([cx-head_r, head_cy-head_r-2, cx+head_r, head_cy+head_r*0.30], 180, 360, fill=hair)
    elif variant == 2:  # dài hai bên
        for side in (-1, 1):
            hx = cx+side*head_r*0.92
            draw.rounded_rectangle([hx-s*0.09, head_cy-head_r*0.7,
                                    hx+s*0.09, head_cy+s*0.42],
                                   radius=max(1,int(s*0.05)), fill=hair)
        draw.pieslice([cx-head_r, head_cy-head_r-2, cx+head_r, head_cy+head_r*0.42], 180, 360, fill=hair)
    elif variant == 3:  # xoăn
        for fx, fy in ((-0.8,-0.55),(-0.4,-0.85),(0.05,-0.92),(0.5,-0.82),(0.85,-0.5)):
            px, py = cx+fx*head_r, head_cy+fy*head_r
            draw.ellipse([px-s*0.11, py-s*0.11, px+s*0.11, py+s*0.11], fill=hair)
    else:  # ngắn, mái lệch
        draw.pieslice([cx-head_r, head_cy-head_r-2, cx+head_r, head_cy+head_r*0.38], 180, 360, fill=hair)
        draw.polygon([(cx-head_r, head_cy-head_r*0.25), (cx+head_r*0.7, head_cy-head_r*0.55),
                      (cx+head_r, head_cy-head_r*0.15), (cx-head_r*0.4, head_cy-head_r*0.05)], fill=hair)
    # Mặt tinh tế: mày, mắt, mũi, miệng, má.
    for side in (-1, 1):
        ex = cx + side * head_r * 0.38
        draw.arc([ex-s*0.055, head_cy-s*0.10, ex+s*0.055, head_cy-s*0.02],
                 200, 340, fill=hair, width=max(2, int(s*0.028)))
        draw.ellipse([ex-s*0.032, head_cy-s*0.035, ex+s*0.032, head_cy+s*0.045], fill=(30, 30, 36))
        draw.ellipse([cx+side*head_r*0.62-s*0.05, head_cy+s*0.07,
                      cx+side*head_r*0.62+s*0.05, head_cy+s*0.13], fill=_bday_shade(skin, 0.94))
    draw.line([(cx, head_cy+s*0.02), (cx-s*0.02, head_cy+s*0.09)], fill=skin_dark, width=max(2, int(s*0.025)))
    draw.arc([cx-head_r*0.34, head_cy+head_r*0.08, cx+head_r*0.34, head_cy+head_r*0.58],
             20, 160, fill=(150, 64, 64), width=max(2, int(s*0.035)))
    if party_hat:
        # Mũ tiệc tinh tế: nón vàng trầm sọc mảnh, không pom đỏ trẻ con.
        draw.polygon([(cx-head_r*0.72, head_cy-head_r*0.78),
                      (cx+head_r*0.72, head_cy-head_r*0.78),
                      (cx+s*0.06, head_cy-s*0.72)], fill=(217, 164, 65),
                     outline=(160, 116, 44), width=2)
        for k in range(3):
            yy = head_cy - head_r*0.78 - k*s*0.13
            draw.line([(cx-head_r*(0.72-k*0.22), yy), (cx+head_r*(0.72-k*0.22), yy-s*0.05)],
                      fill=(176, 58, 48), width=max(2, int(s*0.03)))
        draw.ellipse([cx+s*0.06-s*0.055, head_cy-s*0.78, cx+s*0.06+s*0.055, head_cy-s*0.67],
                     fill=(250, 246, 238), outline=(196, 178, 150), width=2)


def _bday_pictogram(draw, icon, cx, cy, size, t, label):
    box = (int(cx - size / 2), int(cy - size / 2),
           int(cx + size / 2), int(cy + size / 2))
    if _pictogram_extra is not None and \
            _pictogram_extra.draw_extra_pictogram(draw, icon, box, float(t), label):
        return True
    if _scene_graph is not None:
        return bool(_scene_graph.draw_pictogram(draw, icon, box, float(t), label))
    return False



def _bday_big(draw, cx, cy, text, size, color, max_w):
    """Số lớn typography: bóng mềm lệch, tracking thoáng."""
    lines, fnt = fit_text_block(draw, text, max_w, size, min_size=30, max_lines=1)
    txt = lines[0] if lines else text
    bb = draw.textbbox((0, 0), txt, font=fnt)
    tw, th = bb[2]-bb[0], bb[3]-bb[1]
    x, y = cx-tw//2-bb[0], cy-th//2-bb[1]
    draw.text((x+5, y+6), txt, font=fnt, fill=(214, 222, 218))
    draw.text((x, y), txt, font=fnt, fill=color)
    _record_drawn_text(text)
    return fnt.size


def draw_birthday_family_stage(draw, box, t, t_norm, scene_idx, fonts,
                               texts=None, stage=None, payoff_revealed=None):
    """8 stage sáng hero lớn; số payoff chỉ ở stage payoff/prob."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(160, dx1 - dx0), max(160, dy1 - dy0)
    stage = stage or birthday_stage_for_scene(scene_idx)
    if payoff_revealed is None:
        payoff_revealed = stage in ("prob_bar", "seventy", "payoff")
    prog = max(0.0, min(1.0, float(t_norm)))
    # Palette trưởng thành: navy/teal/terracotta/sage/plum/mustard trầm.
    navy = (23, 54, 84); red = (176, 58, 48); pink = (168, 74, 84)
    blue = (31, 95, 110); green = (74, 116, 84); orange = (196, 106, 62)
    cols = [(31, 95, 110), (168, 74, 84), (122, 139, 106),
            (196, 106, 62), (110, 62, 92), (217, 164, 65)]
    # Camera push-in mượt suốt scene + easing vào cảnh.
    zoom = 1.0 + 0.045 * ease_in_out_cubic(prog)
    enter = ease_out_cubic(min(1.0, prog * 1.6))
    # Nền editorial sâu lớp: gradient ngà -> sage nhạt, vòm sáng sau hero,
    # vòng trang trí mảnh, sàn có bóng; không phẳng một màu trẻ con.
    for i in range(48):
        y0 = dy0 + int(dh * i / 48)
        draw.rectangle([dx0, y0, dx1, dy0 + int(dh * (i + 1) / 48) + 1],
                       fill=lerp_rgb((250, 246, 238), (224, 236, 230), i / 47))
    arch_cx, arch_cy = dx0 + dw * 0.5, dy0 + dh * 0.52
    arch_r = min(dw, dh) * 0.46 * zoom
    draw.ellipse([arch_cx-arch_r, arch_cy-arch_r, arch_cx+arch_r, arch_cy+arch_r],
                 fill=(244, 238, 222))
    draw.ellipse([arch_cx-arch_r*0.82, arch_cy-arch_r*0.82,
                  arch_cx+arch_r*0.82, arch_cy+arch_r*0.82],
                 outline=(216, 200, 168), width=3)
    for i in range(26):  # hạt trang trí tinh tế trôi chậm
        px = dx0 + (((i*173) % 97)/97 + t*0.008) % 1.0 * dw
        py = dy0 + (((i*211) % 89)/89) * dh * 0.8
        r = 3 + (i % 3) * 2
        draw.ellipse([px-r, py-r, px+r, py+r], outline=(198, 210, 202), width=2)
    ground_y = dy1 - int(dh * 0.10)
    for i in range(12):
        y0 = ground_y + int((dy1-ground_y) * i / 12)
        draw.rectangle([dx0, y0, dx1, dy1],
                       fill=lerp_rgb((206, 220, 208), (188, 206, 192), i/11))
    draw.line([(dx0, ground_y), (dx1, ground_y)], fill=(150, 172, 156), width=4)
    _bday_pictogram(draw, "balloon", dx0 + dw * 0.10, dy0 + dh * 0.20,
                    int(dw * 0.20), t, "Bóng bay")
    _bday_pictogram(draw, "balloon", dx1 - dw * 0.10, dy0 + dh * 0.16,
                    int(dw * 0.17), t + 1.3, "Bóng bay")
    _bday_confetti(draw, box, t, n=30 if stage != "payoff" else 10)
    # Full-bleed cinematic: headline + chữ phụ LỚN overlay trong sân khấu,
    # không khung phụ/template; hero chiếm 70-85% khung bên dưới.
    _hl = BIRTHDAY_STAGE_HEADLINES[stage]
    _hs = int(dw * 0.105)
    for _li, _line in enumerate(_hl):
        _lines, _hf = fit_text_block(draw, _line, int(dw * 0.92), _hs,
                                     min_size=64, max_lines=1)
        _txt = _lines[0] if _lines else _line
        draw.text((dx0 + int(dw * 0.045), dy0 + int(dh * 0.015) + _li * int(_hs * 1.08)),
                  _txt, font=_hf, fill=navy if _li == 0 else red)
        _record_drawn_text(_line)
    _sub = BIRTHDAY_STAGE_PILLS[stage][1]
    _sl, _sf = fit_text_block(draw, _sub, int(dw * 0.8), int(dw * 0.052),
                              min_size=40, max_lines=1, candidates=REG_FONTS)
    if _sl:
        draw.text((dx0 + int(dw * 0.045), dy0 + int(dh * 0.015) + int(_hs * 2.42)),
                  _sl[0], font=_sf, fill=(74, 96, 110))
        _record_drawn_text(_sub)

    if stage == "hook":
        _bday_person(draw, dx0 + dw * 0.20, dy0 + dh * 0.62,
                     int(dh * 0.30), blue, t, wave=True, party_hat=True)
        _bday_pictogram(draw, "birthday_cake", dx0 + dw * 0.58,
                        dy0 + dh * 0.60, int(dw * 0.62), t, "Bánh sinh nhật")
        _bday_pictogram(draw, "calendar", dx1 - dw * 0.16,
                        dy0 + dh * 0.72, int(dw * 0.30), t, "Lịch")
    elif stage == "people_in":
        n = 2 + int(round(prog * 4))  # 2 -> 6 người lớn bước vào, không chồng
        for i in range(n):
            fx = 0.12 + i * (0.76 / max(1, n - 1)) if n > 1 else 0.5
            enter = ease_out_cubic(min(1.0, max(0.0, prog * 1.5 - i * 0.07)))
            cx = dx0 + dw * fx
            cy = dy0 + dh * (0.72 - 0.08 * max(0.0, enter))
            _bday_person(draw, cx, cy, int(dh * 0.23), cols[i % len(cols)],
                         t + i, wave=(i == n - 1), party_hat=(i % 3 == 0))
        _bday_big(draw, dx0 + dw // 2, dy0 + dh * 0.34,
                  f"{2 + int(round(ease_out_cubic(prog) * 21))} NGƯỜI", 104, navy, int(dw * 0.8))
    elif stage == "calendar_days":
        _bday_pictogram(draw, "calendar", dx0 + dw * 0.36, dy0 + dh * 0.60,
                        int(dw * 0.70), t, "Lịch")
        # Trang lật 3D: mép trang hẹp có bóng + dòng kẻ, không che lịch.
        flip = (ease_in_out_cubic(prog) * 3) % 1.0
        fx0 = dx0 + dw * 0.38
        fw = dw * 0.13 * abs(math.cos(flip * math.pi))
        shade = 232 - int(28 * abs(math.sin(flip * math.pi)))
        draw.polygon([(fx0, dy0 + dh*0.24), (fx0 + fw, dy0 + dh*0.30),
                      (fx0 + fw, dy0 + dh*0.70), (fx0, dy0 + dh*0.74)],
                     fill=(shade, shade+4, shade+2), outline=(150, 162, 170), width=2)
        for k in range(5):
            yy = dy0 + dh*(0.36 + k*0.07)
            draw.line([(fx0+8, yy), (fx0+max(10, fw-8), yy+dh*0.012)],
                      fill=(178, 190, 196), width=3)
        draw.line([(fx0, dy0+dh*0.24), (fx0, dy0+dh*0.74)], fill=(120, 130, 140), width=4)
        day = 1 + int(ease_in_out_cubic(prog) * 364)
        _bday_big(draw, dx1 - dw * 0.24, dy0 + dh * 0.36,
                  f"{day}", 170, red, int(dw * 0.42))
        _bday_label(draw, dx1 - dw * 0.24, dy0 + dh * 0.47, "NGÀY", fonts)
        _bday_person(draw, dx1 - dw * 0.24, dy0 + dh * 0.74,
                     int(dh * 0.13), pink, t, wave=True, party_hat=True)
    elif stage in ("pairs_grow", "pairs_253"):
        n = 8 if stage == "pairs_grow" else 10
        cx, cy = dx0 + dw // 2, dy0 + int(dh * 0.58)
        R = int(min(dw, dh) * 0.34)
        pts = []
        for i in range(n):
            a = -math.pi / 2 + i * 2 * math.pi / n + math.sin(t * 0.7) * 0.03
            pts.append((cx + int(R * math.cos(a) * 1.12),
                        cy + int(R * math.sin(a) * 0.86)))
        # Cặp nối dày màu, quét dần theo prog (không graph chấm mỏng).
        total_lines = n * (n - 1) // 2
        shown_lines = max(3, int(total_lines * (0.25 + 0.75 * prog)))
        k = 0
        for i in range(n):
            for j in range(i + 1, n):
                if k >= shown_lines:
                    break
                match = stage == "pairs_253" and (i, j) == (1, 6)
                draw.line([pts[i], pts[j]],
                          fill=(245, 158, 11) if match else cols[k % len(cols)],
                          width=9 if match else 4)
                k += 1
        for i, (px, py) in enumerate(pts):
            _bday_person(draw, px, py, int(dh * 0.125), cols[i % len(cols)],
                         t + i, wave=(stage == "pairs_253" and i in (1, 6)),
                         party_hat=(i % 4 == 0))
        if stage == "pairs_253":
            pulse = 1 + 0.06 * math.sin(t * 6)
            _bday_big(draw, cx, cy, "253", int(190 * pulse), red, int(dw * 0.6))
        else:
            shown_n = 5 + int(round(prog * 18))
            _bday_big(draw, cx, cy, f"{birthday_pairs(shown_n)} CẶP",
                      120, navy, int(dw * 0.8))
    elif stage in ("prob_bar", "seventy"):
        n = 23 if stage == "prob_bar" else 70
        prob = birthday_probability(n)
        shown_prob = prob * ease_out_cubic(min(1.0, prog * 1.25))
        for i in range(6):
            _bday_person(draw, dx0 + dw * (0.14 + i * 0.145),
                         dy0 + dh * 0.44, int(dh * 0.19),
                         cols[i % len(cols)], t + i, wave=(i % 2 == 0),
                         party_hat=(i % 3 == 0))
        _bday_big(draw, dx0 + dw // 2, dy0 + dh * 0.68,
                  f"{shown_prob:.1f}%".replace(".", ","), 210,
                  red if stage == "seventy" else navy, int(dw * 0.85))
        bar_x0, bar_x1 = dx0 + int(dw * 0.08), dx1 - int(dw * 0.08)
        bar_y = dy0 + int(dh * 0.84)
        draw.rounded_rectangle([bar_x0, bar_y, bar_x1, bar_y + 64],
                               radius=30, fill=(232, 236, 234),
                               outline=(150, 162, 170), width=3)
        fill_w = int((bar_x1 - bar_x0) * min(1.0, shown_prob / 100.0))
        if fill_w > 40:
            draw.rounded_rectangle([bar_x0, bar_y, bar_x0 + fill_w, bar_y + 64],
                                   radius=30, fill=(217, 164, 65))
        half_x = bar_x0 + (bar_x1 - bar_x0) // 2
        draw.line([(half_x, bar_y - 26), (half_x, bar_y + 90)], fill=red, width=7)
        _bday_label(draw, half_x, bar_y - 92, "50%", fonts)
    else:  # payoff
        burst = min(1.0, prog * 1.5)
        _bday_confetti(draw, box, t, n=70, burst=burst)
        _bday_person(draw, dx0 + dw * 0.18, dy0 + dh * 0.66,
                     int(dh * 0.29), blue, t, wave=True, party_hat=True)
        _bday_person(draw, dx1 - dw * 0.18, dy0 + dh * 0.66,
                     int(dh * 0.29), pink, t + 1, wave=True, party_hat=True)
        pop = (0.84 + 0.16 * _bday_overshoot(min(1.0, prog * 1.4))) * (1 + 0.02 * math.sin(t * 6))
        _bday_pictogram(draw, "birthday_cake", dx0 + dw // 2,
                        dy0 + dh * 0.66, int(dw * 0.64 * pop), t,
                        "Bánh sinh nhật")
        _bday_big(draw, dx0 + dw // 2, dy0 + dh * 0.34,
                  "50,7%", int(215 * (0.8 + 0.2 * _bday_overshoot(min(1.0, prog * 1.5)))),
                  red, int(dw * 0.86))
        _bday_label(draw, dx0 + dw // 2, dy0 + int(dh * 0.43),
                        "TRÙNG SINH NHẬT!", fonts)


def _draw_echolocation_stage(draw, box, t, t_norm, scene_idx, fonts, cards, center_label):
    """Cơ chế dơi kể bằng hình (Abigail 2026-12-15): dơi có mắt thật +
    phát sóng siêu âm -> chạm vật cản/con mồi -> echo quay lại -> suy
    khoảng cách/hình dạng. Chuỗi sự kiện chạy theo t_norm trong cảnh,
    pha nhấn đổi theo cảnh (mắt / phát sóng / echo / né vật)."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    scene = int(scene_idx)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(8, 13, 30), outline=(40, 60, 90), width=2)
    # sao/đêm nền + mặt trăng: bối cảnh đêm, mắt vẫn thấy ánh sáng yếu
    for i in range(70):
        px = dx0 + 14 + int(((i * 173) % 97) / 97 * max(40, dw - 28))
        py = dy0 + 14 + int(((i * 211) % 89) / 89 * max(40, dh - 28))
        draw.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(90, 120, 170))
    moon_x, moon_y, moon_r = dx1 - int(dw * 0.13), dy0 + int(dh * 0.16), int(min(dw, dh) * 0.07)
    draw.ellipse([moon_x - moon_r, moon_y - moon_r, moon_x + moon_r, moon_y + moon_r], fill=(241, 245, 249))
    draw.ellipse([moon_x - moon_r // 2, moon_y - moon_r, moon_x + moon_r, moon_y + moon_r], fill=(8, 13, 30))
    gold = (250, 204, 21); cyan = (56, 189, 248); green = (52, 211, 153)
    orange = (251, 146, 60); pink = (244, 114, 182); white = (241, 245, 249)
    def label(x, y, txt, col=white):
        s = str(txt or "").strip()
        if not s:
            return
        if len(s) > 36:
            s = s[:36].rsplit(" ", 1)[0]
        bb = draw.textbbox((0, 0), s, font=fonts["bold_xs"]); tw = bb[2] - bb[0]
        x = max(dx0 + 10, min(x, dx1 - tw - 26))
        draw.rounded_rectangle([x - 8, y - 6, x + tw + 8, y + 30], radius=10, fill=(8, 12, 28), outline=col, width=2)
        draw.text((x, y), s, font=fonts["bold_xs"], fill=col)
    # Dơi bên trái, bay dập cánh; vị trí dọc đổi theo cảnh để khung đổi.
    bat_x = dx0 + int(dw * 0.26)
    bat_y = dy0 + int(dh * (0.40, 0.52, 0.34, 0.46)[scene % 4]) + int(math.sin(t * 3.2) * 10)
    flap = math.sin(t * 9.0) * 0.45
    body_r = int(min(dw, dh) * 0.11)
    for side in (-1, 1):
        wing_tip_x = bat_x + side * int(dw * 0.20)
        wing_tip_y = bat_y - int(dh * (0.10 + 0.10 * flap))
        wing_mid_x = bat_x + side * int(dw * 0.12)
        wing_mid_y = bat_y + int(dh * 0.06)
        draw.polygon([(bat_x, bat_y), (wing_tip_x, wing_tip_y),
                      (wing_mid_x, wing_mid_y + int(dh * 0.05)),
                      (bat_x + side * int(dw * 0.05), bat_y + int(dh * 0.10))],
                     fill=(71, 55, 110), outline=(167, 139, 250))
    draw.ellipse([bat_x - body_r, bat_y - body_r, bat_x + body_r, bat_y + body_r],
                 fill=(99, 78, 150), outline=white, width=3)
    for side in (-1, 1):
        ear_x = bat_x + side * int(body_r * 0.55)
        draw.polygon([(ear_x - 14, bat_y - body_r + 6), (ear_x + 14, bat_y - body_r + 6),
                      (ear_x, bat_y - body_r - int(dh * 0.07))], fill=(99, 78, 150), outline=white)
    # Mắt thật: sáng rõ, nhãn "mắt vẫn hoạt động" ở pha đầu/cuối chuỗi.
    eye_x, eye_y = bat_x + int(body_r * 0.38), bat_y - int(body_r * 0.18)
    draw.ellipse([eye_x - 13, eye_y - 13, eye_x + 13, eye_y + 13], fill=white)
    draw.ellipse([eye_x - 6, eye_y - 6, eye_x + 6, eye_y + 6], fill=(15, 23, 42))
    # Vật cản (cành cây) + con mồi (bướm đêm) bên phải.
    obs_x = dx0 + int(dw * 0.78)
    draw.line([(obs_x, dy1 - int(dh * 0.10)), (obs_x - int(dw * 0.05), dy0 + int(dh * 0.30))], fill=(120, 84, 50), width=16)
    draw.line([(obs_x - int(dw * 0.03), dy0 + int(dh * 0.44)), (obs_x + int(dw * 0.09), dy0 + int(dh * 0.30))], fill=(120, 84, 50), width=10)
    for i in range(6):
        lx = obs_x - int(dw * 0.06) + int(((i * 53) % 7) / 7 * dw * 0.16)
        ly = dy0 + int(dh * (0.24 + (i % 3) * 0.07))
        draw.ellipse([lx - 26, ly - 16, lx + 26, ly + 16], fill=(22, 101, 52), outline=green, width=2)
    moth_x = dx0 + int(dw * 0.62) + int(math.sin(t * 2.6) * 16)
    moth_y = dy0 + int(dh * 0.62) + int(math.cos(t * 3.1) * 14)
    for side in (-1, 1):
        draw.ellipse([moth_x + side * 8 - 30, moth_y - 20, moth_x + side * 8 + 30, moth_y + 20],
                     fill=(251, 191, 36), outline=white, width=2)
    draw.ellipse([moth_x - 10, moth_y - 22, moth_x + 10, moth_y + 22], fill=(146, 64, 14))
    # Chuỗi cơ chế theo t_norm: 0 mắt -> 1 phát sóng -> 2 chạm đích ->
    # 3 echo quay lại -> 4 suy khoảng cách/hình dạng + né vật.
    phase = min(4, int(max(0.0, min(0.999, t_norm)) * 5))
    mouth_x, mouth_y = bat_x + body_r, bat_y + int(body_r * 0.25)
    if phase >= 1:
        # Sóng phát: vòng cung lan từ miệng tới vật cản/con mồi.
        for i in range(4):
            f = ((i / 4) + t * 0.9) % 1.0
            r = int(30 + f * dw * 0.42)
            alpha_col = cyan if phase < 3 else (30, 80, 110)
            draw.arc([mouth_x - r, mouth_y - r, mouth_x + r, mouth_y + r],
                     start=-42, end=42, fill=alpha_col, width=7)
        label(mouth_x + 12, mouth_y + int(dh * 0.17), "Phát sóng siêu âm", cyan)
    if phase >= 2:
        # Điểm chạm sáng trên vật cản + con mồi.
        for (hx, hy) in [(obs_x - int(dw * 0.03), dy0 + int(dh * 0.42)), (moth_x, moth_y)]:
            pr = 20 + int(7 * math.sin(t * 7))
            draw.ellipse([hx - pr, hy - pr, hx + pr, hy + pr], outline=gold, width=5)
            draw.ellipse([hx - 7, hy - 7, hx + 7, hy + 7], fill=gold)
        label(obs_x - int(dw * 0.24), dy0 + int(dh * 0.07), "Chạm vật cản / con mồi", gold)
    if phase >= 3:
        # Echo quay lại tai dơi: cung sóng ngược + hạt chạy về.
        for i in range(3):
            f = ((i / 3) + t * 0.9) % 1.0
            r = int(dw * 0.44 * (1 - f) + 26)
            draw.arc([mouth_x - r, mouth_y - r, mouth_x + r, mouth_y + r],
                     start=-36, end=36, fill=green, width=6)
        for i in range(6):
            f = ((i / 6) + t * 0.8) % 1.0
            px = int(obs_x - (obs_x - bat_x) * f)
            py = int(bat_y + math.sin(f * 9) * 22)
            draw.ellipse([px - 8, py - 8, px + 8, py + 8], fill=green)
        label(bat_x - int(dw * 0.14), dy0 + int(dh * 0.07), "Echo dội lại tai", green)
    if phase >= 4:
        # Suy khoảng cách: thước đo dơi<->vật + nhãn hình dạng.
        meas_y = dy1 - int(dh * 0.14)
        draw.line([(bat_x, meas_y), (obs_x, meas_y)], fill=pink, width=6)
        for mx in (bat_x, obs_x):
            draw.line([(mx, meas_y - 18), (mx, meas_y + 18)], fill=pink, width=6)
        label((bat_x + obs_x) // 2 - int(dw * 0.16), meas_y + 14,
              "Đo khoảng cách + hình dạng", pink)
    if phase == 0 or phase >= 4:
        label(bat_x - int(dw * 0.16), bat_y + int(dh * 0.16), "Mắt vẫn hoạt động", orange)
    card = cards[scene % len(cards)] if cards else center_label
    label(dx0 + 22, dy0 + 20, card, gold)
    if center_label:
        label(dx0 + 22, dy1 - 52, center_label, white)


def _fit_label_lines(draw, txt, fonts, max_w, max_lines=2):
    """Chữ neo phần tử: xuống dòng/co font, không cắt cụt lặng lẽ.

    Trả (lines, font). Nếu vẫn không vừa 2 dòng ở font nhỏ nhất thì ghi
    nhận truncated cho layout QA thay vì hiện mảnh cụt không dấu vết.
    """
    s = str(txt or "").strip()
    if not s:
        return [], fonts["bold_xs"]
    for key in ("bold_sm", "bold_xs", "reg_xs"):
        fnt = fonts.get(key) or fonts["bold_xs"]
        words = s.split()
        lines, cur = [], ""
        for w in words:
            cand = f"{cur} {w}".strip()
            if draw.textbbox((0, 0), cand, font=fnt)[2] <= max_w or not cur:
                cur = cand
            else:
                lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        if len(lines) <= max_lines and all(
            draw.textbbox((0, 0), ln, font=fnt)[2] <= max_w for ln in lines
        ):
            return lines, fnt
    # Vẫn không vừa: thêm dòng (tối đa 3) ở font nhỏ nhất thay vì cắt chữ.
    fnt = fonts.get("reg_xs") or fonts["bold_xs"]
    lines = wrap_all_lines(draw, s, fnt, max_w)
    if len(lines) > 3 or any(
        draw.textbbox((0, 0), ln, font=fnt)[2] > max_w for ln in lines
    ):
        _record_truncated_text(s)
    return lines[:3], fnt


def _draw_anchored_label(draw, cx, y, txt, fonts, col, max_w, bounds=None, optional=False):
    """Nhãn neo cạnh phần tử: căn giữa tại cx, nền riêng, không chồng chữ khác.

    Đăng ký bounding-box vào _LABEL_BOXES; va chạm thì dời dọc (trong bounds
    nếu có), lớp phụ (optional) bỏ hẳn thay vì đè nhãn vàng lên dòng nhỏ.
    Trả chiều cao hộp đã vẽ (0 nếu bị bỏ/lọc meta).
    """
    clean = clean_renderer_text(txt, "")
    if not clean:
        return 0
    lines, fnt = _fit_label_lines(draw, clean, fonts, max_w)
    if not lines:
        return 0
    widths = [draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines]
    tw = max(widths)
    lh = int(fnt.size * 1.25)
    bh = lh * len(lines) + 14
    x0 = cx - tw // 2 - 12
    x1 = cx + tw // 2 + 12
    if bounds is not None:
        shift = 0
        if x0 < bounds[0] + 4:
            shift = bounds[0] + 4 - x0
        elif x1 > bounds[2] - 4:
            shift = bounds[2] - 4 - x1
        x0 += shift; x1 += shift; cx += shift
    chosen_y = None
    for cand_y in (y, y + bh + 10, y - bh - 10, y + 2 * (bh + 10)):
        if bounds is not None and (cand_y < bounds[1] + 4 or cand_y + bh > bounds[3] - 4):
            continue
        if not _label_box_collides((x0, cand_y, x1, cand_y + bh)):
            chosen_y = cand_y
            break
    if chosen_y is None:
        if optional:
            return 0
        chosen_y = y
        if bounds is not None:
            chosen_y = max(bounds[1] + 4, min(chosen_y, bounds[3] - bh - 4))
    _LABEL_BOXES.append((x0, chosen_y, x1, chosen_y + bh))
    draw.rounded_rectangle(
        [x0, chosen_y, x1, chosen_y + bh],
        radius=10, fill=(8, 12, 28), outline=col, width=2,
    )
    for i, ln in enumerate(lines):
        draw.text((cx - widths[i] // 2, chosen_y + 7 + i * lh), ln, font=fnt, fill=(241, 245, 249))
    _record_drawn_text(clean)
    return bh

def _draw_two_state_stage(draw, box, t, t_norm, scene_idx, fonts, mechanism, cards, center_label):
    """So sánh hai trạng thái + quá trình (chữ phải sát visual).

    Hai cốc KHÁC trạng thái rõ (Mpemba): phía nóng chất lỏng cam, hơi bay,
    bọt nhanh, nhiệt kế cao; phía lạnh chất lỏng xanh sâu, bọt chậm, sương/
    tinh thể băng trên mặt, nhiệt kế thấp. Nhãn neo dưới đúng cốc; tiêu đề
    quá trình sạch meta, không lặp nguyên văn nhãn phần tử.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    prog = 0.5 - 0.5 * math.cos(min(1.0, max(0.0, t_norm)) * math.pi)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 16, 34), outline=(40, 60, 90), width=2)
    gold = (250, 204, 21); cyan = (56, 189, 248); orange = (251, 146, 60)
    white = (241, 245, 249); green = (52, 211, 153)
    mech = mechanism or {}
    elements = dedupe_labels([str(e) for e in (mech.get("elements") or [])])
    process = clean_renderer_text(mech.get("process"), "")
    left_label = elements[0] if elements else "Trạng thái A"
    right_label = elements[1] if len(elements) > 1 else "Trạng thái B"
    probe = f"{process} {left_label} {right_label}".lower()
    evaporate = any(k in probe for k in ("hơi bay", "bay hơi", "bốc hơi", "mực nước giảm"))
    convection = "đối lưu" in probe
    supercool = "siêu lạnh" in probe
    sealed = any(k in probe for k in ("nắp kín", "đậy kín", "chặn bay hơi"))
    freeze = any(k in probe for k in ("kết tinh", "đóng băng", "tinh thể"))

    def side_kind(label: str, other: str) -> str:
        low, olow = label.lower(), other.lower()
        def temp(s: str):
            m = re.search(r"(-?\d+(?:[.,]\d+)?)\s*°\s*c", s)
            return _parse_number_token(m.group(1)) if m else None
        lt, ot = temp(low), temp(olow)
        if lt is not None and ot is not None and lt != ot:
            return "hot" if lt > ot else "cold"
        if any(k in low for k in ("nóng", "ấm", "sôi", "hot")):
            return "hot"
        if any(k in low for k in ("lạnh", "mát", "băng", "cold", "siêu lạnh")):
            return "cold"
        return "neutral"

    kinds = [side_kind(left_label, right_label), side_kind(right_label, left_label)]
    if kinds == ["neutral", "neutral"] and any(k in probe for k in ("mpemba", "nước", "cốc")):
        kinds = ["hot", "cold"]
    title = _stage_title(process, dedupe_labels(list(cards or [])), [left_label, right_label])
    if not title and center_label:
        title = _stage_title("", [center_label], [left_label, right_label])
    title_h = _draw_anchored_label(draw, (dx0 + dx1) // 2, dy0 + 14, title, fonts, gold, dw - 48, bounds=box) if title else 0
    vessel_w = int(dw * 0.32)
    vessel_top = dy0 + max(int(dh * 0.24), title_h + 56)
    vessel_bot = dy1 - int(dh * 0.20)
    for side, (label_txt, kind) in enumerate(((left_label, kinds[0]), (right_label, kinds[1]))):
        col = orange if kind == "hot" else (cyan if kind == "cold" else (gold if side == 0 else green))
        cx = dx0 + int(dw * (0.27 if side == 0 else 0.73))
        vx0, vx1 = cx - vessel_w // 2, cx + vessel_w // 2
        drop = int((vessel_bot - vessel_top) * 0.20 * prog) if (kind == "hot" and evaporate) else 0
        base_frac = 0.34 if kind == "hot" else (0.44 if kind == "cold" else 0.38)
        lvl = vessel_top + int((vessel_bot - vessel_top) * base_frac) + drop
        # Thân cốc + chất lỏng màu theo trạng thái: nóng cam, lạnh xanh sâu.
        draw.rounded_rectangle([vx0, vessel_top, vx1, vessel_bot], radius=22, outline=white, width=5)
        liquid = (234, 88, 12) if kind == "hot" else ((14, 80, 190) if kind == "cold" else ((37, 99, 235) if side == 0 else (13, 148, 136)))
        draw.rounded_rectangle([vx0 + 8, lvl, vx1 - 8, vessel_bot - 8], radius=16, fill=liquid)
        # Dải sáng mặt thoáng + bọt: nóng nhiều/nhanh, lạnh ít/chậm.
        draw.line([(vx0 + 14, lvl + 4), (vx1 - 14, lvl + 4)], fill=white, width=4)
        n_bub = 18 if kind == "hot" else (7 if kind == "cold" else 12)
        speed = 0.55 if kind == "hot" else (0.12 if kind == "cold" else 0.3)
        for i in range(n_bub):
            f = ((i / max(1, n_bub)) + t * speed) % 1.0
            px = vx0 + 26 + int(((i * 67) % 10) / 10 * max(20, vessel_w - 52))
            py = int(vessel_bot - 24 - f * max(20, vessel_bot - lvl - 40))
            r = int(5 + 9 * f)
            draw.ellipse([px - r, py - r, px + r, py + r], outline=(254, 215, 170) if kind == "hot" else cyan, width=3)
        if kind == "hot" and (evaporate or True):
            # Hơi bay khỏi cốc nóng: hạt đi lên + mũi tên lên.
            for i in range(10):
                f = ((i / 10) + t * 0.5) % 1.0
                px = vx0 + 30 + int(((i * 53) % 10) / 10 * max(20, vessel_w - 60))
                py = int(lvl - 16 - f * int(dh * 0.13))
                r = int(6 + 12 * f)
                draw.ellipse([px - r, py - r, px + r, py + r], outline=(254, 215, 170), width=3)
            if evaporate:
                ax = cx
                draw.line([(ax, lvl - int(dh * 0.04)), (ax, lvl - int(dh * 0.16))], fill=gold, width=7)
                draw.polygon([(ax, lvl - int(dh * 0.19)), (ax - 16, lvl - int(dh * 0.14)), (ax + 16, lvl - int(dh * 0.14))], fill=gold)
        if kind == "hot" and convection:
            for k in range(3):
                a = t * 1.6 + k * 2.1
                px = int(cx + math.cos(a) * vessel_w * 0.26)
                py = int((lvl + vessel_bot) / 2 + math.sin(a) * (vessel_bot - lvl) * 0.30)
                draw.ellipse([px - 12, py - 12, px + 12, py + 12], fill=gold)
            draw.arc([vx0 + 24, lvl + 18, vx1 - 24, vessel_bot - 24], start=200, end=520, fill=gold, width=6)
        if sealed:
            draw.rounded_rectangle([vx0 - 8, vessel_top - 26, vx1 + 8, vessel_top - 4], radius=10, fill=(71, 85, 105), outline=white, width=3)
        if kind == "cold":
            # Sương/tinh thể băng bám mặt thoáng phía lạnh (dày dần khi kết tinh).
            ice_h = int((vessel_bot - lvl) * (0.30 if (freeze or supercool) else 0.10) * (0.35 + 0.65 * prog))
            if ice_h > 6:
                draw.rounded_rectangle([vx0 + 8, lvl, vx1 - 8, lvl + ice_h], radius=14, fill=(186, 230, 253))
                for i in range(6):
                    px = vx0 + 30 + i * max(18, (vessel_w - 60) // 6)
                    draw.line([(px, lvl + 6), (px + 12, lvl + max(8, ice_h - 6))], fill=white, width=3)
        elif freeze or supercool:
            # Phía nóng kết tinh trước (Mpemba): lớp băng mỏng lan trên mặt.
            ice_h = int((vessel_bot - lvl) * 0.16 * prog)
            if ice_h > 6:
                draw.rounded_rectangle([vx0 + 8, lvl, vx1 - 8, lvl + ice_h], radius=14, fill=(224, 242, 254))
        # Nhiệt kế cạnh cốc: cột đỏ cao phía nóng, cột xanh thấp phía lạnh.
        tx = vx1 + 22 if side == 0 else vx0 - 22
        t_top, t_bot = vessel_top + 10, vessel_bot - 34
        draw.rounded_rectangle([tx - 9, t_top, tx + 9, t_bot], radius=9, outline=white, width=3)
        fill_frac = 0.85 if kind == "hot" else (0.22 if kind == "cold" else 0.5)
        m_temp = re.search(r"(-?\d+(?:[.,]\d+)?)\s*°\s*c", label_txt.lower())
        if m_temp:
            tv = _parse_number_token(m_temp.group(1))
            if tv is not None:
                fill_frac = max(0.06, min(0.96, tv / 100.0))
        fh = int((t_bot - t_top) * fill_frac)
        draw.rounded_rectangle([tx - 5, t_bot - fh, tx + 5, t_bot], radius=5, fill=(248, 113, 113) if kind == "hot" else cyan)
        draw.ellipse([tx - 16, t_bot - 6, tx + 16, t_bot + 26], fill=(248, 113, 113) if kind == "hot" else cyan, outline=white, width=3)
        _draw_anchored_label(draw, cx, vessel_bot + 14, label_txt, fonts, col, vessel_w + 80, bounds=box)
    mx = (dx0 + dx1) // 2
    my = (vessel_top + vessel_bot) // 2
    draw.line([(mx - 34, my), (mx + 34, my)], fill=green, width=7)
    draw.polygon([(mx + 48, my), (mx + 24, my - 15), (mx + 24, my + 15)], fill=green)
    draw.polygon([(mx - 48, my), (mx - 24, my - 15), (mx - 24, my + 15)], fill=green)


def _mech_parts(mechanism, cards, center_label, labels, board_lines, anchors):
    mech = mechanism or {}
    elements = dedupe_labels([str(e) for e in (mech.get("elements") or [])])
    process = clean_renderer_text(mech.get("process"), "")
    extra = dedupe_labels(
        [str(x) for x in (labels or [])]
        + [str(x) for x in (board_lines or [])]
        + [str(a.get("text") or "") for a in (anchors or []) if isinstance(a, dict)]
    )
    clean_cards = dedupe_labels(list(cards or []))
    title = _stage_title(process, clean_cards, elements)
    if not title and center_label:
        title = _stage_title("", [center_label], elements)
    return elements, process, extra, clean_cards, title


def _draw_buoyancy_density_stage(draw, box, t, t_norm, scene_idx, fonts, mechanism, cards, center_label, labels=None, board_lines=None, anchors=None):
    """buoyancy_density: bể nước + vật nổi, phần chìm đúng tỉ lệ mật độ.

    Phần dưới mặt nước / toàn vật = rho_vật/rho_nước suy từ số khai trong
    elements/labels/board/anchors (vd băng 0,92 · nước 1,00 -> chìm 92%).
    Nhãn neo vật (trên khối) và mặt nước (ngang mặt thoáng, có đường dẫn).
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 16, 34), outline=(40, 60, 90), width=2)
    gold = (250, 204, 21); cyan = (56, 189, 248); white = (241, 245, 249); green = (52, 211, 153)
    elements, process, extra, clean_cards, title = _mech_parts(mechanism, cards, center_label, labels, board_lines, anchors)
    probe = " ".join(elements + [process] + extra).lower()
    is_ice = any(k in probe for k in ("băng", "ice", "tảng băng", "cục đá lạnh"))
    obj_label = _pick_element(elements, ("băng", "khối", "vật", "gỗ", "tảng", "đá"), "Cục băng" if is_ice else "Vật nổi")
    water_label = _pick_element(elements, ("mặt nước", "nước"), "Mặt nước", exclude=obj_label)
    if _norm_label_key(water_label) == _norm_label_key(obj_label):
        water_label = "Mặt nước"
    frac = buoyancy_submerged_fraction(elements + extra + clean_cards)
    frac_from_numbers = frac is not None
    if frac is None:
        frac = 0.917 if is_ice else 0.85
    title_h = _draw_anchored_label(draw, (dx0 + dx1) // 2, dy0 + 14, title, fonts, gold, dw - 48, bounds=box) if title else 0
    tank_x0, tank_x1 = dx0 + int(dw * 0.07), dx0 + int(dw * 0.70)
    tank_top = dy0 + max(int(dh * 0.24), title_h + 70)
    tank_bot = dy1 - int(dh * 0.15)
    surface_y = tank_top + int((tank_bot - tank_top) * 0.42)
    # Nước trong bể: dải gradient + mặt thoáng gợn sóng.
    for i in range(24):
        yy0 = surface_y + int((tank_bot - surface_y) * i / 24)
        yy1 = surface_y + int((tank_bot - surface_y) * (i + 1) / 24) + 1
        col = lerp_rgb((14, 116, 233), (8, 47, 110), i / 23)
        draw.rectangle([tank_x0 + 6, yy0, tank_x1 - 6, yy1], fill=col)
    wave_pts = [(x, surface_y + int(4 * math.sin((x - tank_x0) / 46.0 + t * 2.2)))
                for x in range(tank_x0 + 8, tank_x1 - 8, 14)]
    if len(wave_pts) > 1:
        draw.line(wave_pts, fill=(186, 230, 253), width=5)
    for i in range(14):
        f = ((i / 14) + t * 0.22) % 1.0
        px = tank_x0 + 34 + int(((i * 71) % 11) / 11 * max(30, tank_x1 - tank_x0 - 68))
        py = int(tank_bot - 26 - f * max(30, tank_bot - surface_y - 46))
        r = 4 + (i % 4) * 2
        draw.ellipse([px - r, py - r, px + r, py + r], outline=(147, 197, 253), width=2)
    # Khối vật: trên mặt pale, dưới mặt xanh + gạch chéo; mặt nước cắt đúng tỉ lệ.
    block_w, block_h = int(dw * 0.32), int(dh * 0.30)
    bcx = (tank_x0 + tank_x1) // 2
    bob = int(3 * math.sin(t * 1.8))
    block_bot = surface_y + int(block_h * frac) + bob
    block_top = block_bot - block_h
    bx0, bx1 = bcx - block_w // 2, bcx + block_w // 2
    draw.rounded_rectangle([bx0, block_top, bx1, surface_y + bob], radius=18, fill=(224, 242, 254), outline=white, width=4)
    draw.rounded_rectangle([bx0, surface_y + bob, bx1, block_bot], radius=18, fill=(96, 165, 250), outline=white, width=4)
    for i in range(5):
        hx = bx0 + 22 + i * max(20, (block_w - 44) // 5)
        draw.line([(hx, surface_y + bob + 12), (hx + 26, block_bot - 14)], fill=(191, 219, 254), width=3)
    # Vết nứt/mặt cắt trên phần nổi.
    draw.line([(bx0 + 26, block_top + 16), (bcx - 30, surface_y + bob - 12)], fill=(125, 211, 252), width=4)
    draw.line([(bcx + 18, block_top + 12), (bx1 - 34, surface_y + bob - 16)], fill=(125, 211, 252), width=4)
    draw.line([(bx0 + 30, block_top + 34), (bx1 - 30, block_top + 22)], fill=white, width=5)
    # Đường mặt nước đứt nét xuyên khối + thành bể kính.
    for x in range(bx0 + 8, bx1 - 8, 26):
        draw.line([(x, surface_y + bob), (min(x + 15, bx1 - 8), surface_y + bob)], fill=gold, width=5)
    draw.rounded_rectangle([tank_x0, tank_top, tank_x1, tank_bot], radius=22, outline=white, width=5)
    draw.line([(tank_x0 - 8, tank_bot + 12), (tank_x1 + 8, tank_bot + 12)], fill=(100, 116, 139), width=6)
    # Nhãn neo vật phía trên khối, đường dẫn xuống khối.
    obj_y = max(dy0 + title_h + 24, block_top - 78)
    draw.line([(bcx, obj_y + 52), (bcx, block_top - 6)], fill=gold, width=4)
    _draw_anchored_label(draw, bcx, obj_y, obj_label, fonts, gold, int(dw * 0.44), bounds=box)
    # Nhãn mặt nước ngang mặt thoáng bên phải bể.
    wx = dx0 + int(dw * 0.86)
    draw.line([(tank_x1 + 6, surface_y), (wx - int(dw * 0.10), surface_y)], fill=cyan, width=4)
    draw.ellipse([tank_x1 - 6, surface_y - 7, tank_x1 + 8, surface_y + 7], fill=cyan)
    _draw_anchored_label(draw, wx, surface_y - 26, water_label, fonts, cyan, int(dw * 0.26), bounds=box)
    # Ngoặc đo phần chìm (chỉ ghi % khi suy được từ số đã khai).
    brx = tank_x1 + 30
    draw.line([(brx, surface_y + bob), (brx, block_bot)], fill=green, width=5)
    draw.line([(brx - 12, surface_y + bob), (brx + 12, surface_y + bob)], fill=green, width=5)
    draw.line([(brx - 12, block_bot), (brx + 12, block_bot)], fill=green, width=5)
    if frac_from_numbers:
        pct = int(round(frac * 100))
        _draw_anchored_label(draw, wx, (surface_y + block_bot) // 2 + 34, f"≈{pct}% chìm", fonts, green, int(dw * 0.26), bounds=box, optional=True)
    # Nhãn mật độ thật từ plan neo dưới bể, dedupe, lớp phụ bỏ khi va chạm.
    density_labels = [x for x in extra if re.search(r"g\s*/\s*cm|mật độ", x, re.IGNORECASE)][:2]
    for i, lab in enumerate(density_labels):
        if _norm_label_key(lab) in {_norm_label_key(obj_label), _norm_label_key(water_label)}:
            continue
        _draw_anchored_label(draw, dx0 + int(dw * (0.28 if i == 0 else 0.72)), dy1 - int(dh * 0.11),
                             lab, fonts, cyan if i else gold, int(dw * 0.40), bounds=box, optional=True)


def _draw_molecular_lattice_stage(draw, box, t, t_norm, scene_idx, fonts, mechanism, cards, center_label, labels=None, board_lines=None, anchors=None):
    """molecular_lattice: mạng băng mở thưa (nút+liên kết, nhiều khoảng trống)
    đối chiếu phân tử nước lỏng đặc (cụm 3 nguyên tử sát nhau, rung động).
    Nhãn neo dưới đúng panel; nhãn mật độ thật neo trong panel nếu có."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 16, 34), outline=(40, 60, 90), width=2)
    gold = (250, 204, 21); cyan = (56, 189, 248); white = (241, 245, 249); green = (52, 211, 153)
    elements, process, extra, clean_cards, title = _mech_parts(mechanism, cards, center_label, labels, board_lines, anchors)
    right_label = _pick_element(elements, ("lỏng", "đặc", "liquid"), "Nước lỏng: phân tử đặc hơn")
    left_label = _pick_element(elements, ("băng", "mạng", "tinh thể", "rắn", "lattice"), "Mạng băng: mở và thưa", exclude=right_label)
    if _norm_label_key(left_label) == _norm_label_key(right_label):
        left_label = "Mạng băng: mở và thưa"
    title_h = _draw_anchored_label(draw, (dx0 + dx1) // 2, dy0 + 14, title, fonts, gold, dw - 48, bounds=box) if title else 0
    panel_top = dy0 + max(int(dh * 0.20), title_h + 44)
    panel_bot = dy1 - int(dh * 0.20)
    panels = [(dx0 + int(dw * 0.04), dx0 + int(dw * 0.47)), (dx0 + int(dw * 0.53), dx0 + int(dw * 0.96))]
    # Panel trái: mạng lục giác mở — nút xa nhau, liên kết dài, lỗ trống lớn.
    lx0, lx1 = panels[0]
    draw.rounded_rectangle([lx0, panel_top, lx1, panel_bot], radius=18, fill=(12, 26, 48), outline=cyan, width=3)
    cols, rows = 4, 4
    nodes = []
    for r in range(rows):
        row_nodes = []
        for c in range(cols):
            px = lx0 + int((lx1 - lx0) * (0.16 + 0.68 * c / max(1, cols - 1))) + (int((lx1 - lx0) * 0.09) if r % 2 else 0)
            py = panel_top + int((panel_bot - panel_top) * (0.24 + 0.60 * r / max(1, rows - 1)))
            px = min(px, lx1 - 34)
            row_nodes.append((px, py))
        nodes.append(row_nodes)
    for r in range(rows):
        for c in range(cols):
            x, y = nodes[r][c]
            if c + 1 < cols:
                draw.line([(x, y), nodes[r][c + 1]], fill=(147, 197, 253), width=5)
            if r + 1 < rows:
                draw.line([(x, y), nodes[r + 1][c]], fill=(147, 197, 253), width=5)
                diag = nodes[r + 1][c - 1] if (r % 2 and c > 0) else (nodes[r + 1][c + 1] if c + 1 < cols else None)
                if diag:
                    draw.line([(x, y), diag], fill=(96, 165, 250), width=4)
    for r in range(rows):
        for c in range(cols):
            x, y = nodes[r][c]
            draw.ellipse([x - 19, y - 19, x + 19, y + 19], fill=(224, 242, 254), outline=white, width=3)
            draw.ellipse([x - 7, y - 7, x + 7, y + 7], fill=cyan)
            for ang in (0.6, 2.5):
                hx, hy = int(x + 26 * math.cos(ang + r)), int(y + 26 * math.sin(ang + c))
                draw.ellipse([hx - 8, hy - 8, hx + 8, hy + 8], fill=white)
    # Panel phải: phân tử lỏng đặc — cụm H2O sát nhau, rung, liên kết ngắn đứt.
    rx0, rx1 = panels[1]
    draw.rounded_rectangle([rx0, panel_top, rx1, panel_bot], radius=18, fill=(10, 34, 64), outline=green, width=3)
    mcols, mrows = 6, 6
    mols = []
    for r in range(mrows):
        for c in range(mcols):
            jx = int(7 * math.sin(t * 2.6 + r * 1.7 + c * 2.3))
            jy = int(7 * math.cos(t * 2.2 + c * 1.9 + r))
            px = rx0 + int((rx1 - rx0) * (0.12 + 0.76 * c / max(1, mcols - 1))) + jx
            py = panel_top + int((panel_bot - panel_top) * (0.22 + 0.66 * r / max(1, mrows - 1))) + jy
            mols.append((px, py))
    for i, (x, y) in enumerate(mols):
        if i + 1 < len(mols) and i % 3 == 0:
            nx, ny = mols[i + 1]
            for seg in range(3):
                f0, f1 = seg / 3, seg / 3 + 0.18
                draw.line([(int(x + (nx - x) * f0), int(y + (ny - y) * f0)),
                           (int(x + (nx - x) * f1), int(y + (ny - y) * f1))], fill=(110, 231, 183), width=3)
    for i, (x, y) in enumerate(mols):
        ang = i * 2.399
        for da in (0.0, 2.1):
            hx, hy = int(x + 20 * math.cos(ang + da)), int(y + 20 * math.sin(ang + da))
            draw.line([(x, y), (hx, hy)], fill=white, width=4)
            draw.ellipse([hx - 9, hy - 9, hx + 9, hy + 9], fill=white)
        draw.ellipse([x - 16, y - 16, x + 16, y + 16], fill=(248, 113, 113), outline=white, width=3)
    # Mũi tên chuyển trạng thái giữa hai panel.
    mx, my = (dx0 + dx1) // 2, (panel_top + panel_bot) // 2
    draw.line([(mx - 26, my), (mx + 26, my)], fill=gold, width=7)
    draw.polygon([(mx + 42, my), (mx + 18, my - 15), (mx + 18, my + 15)], fill=gold)
    _draw_anchored_label(draw, (lx0 + lx1) // 2, panel_bot + 16, left_label, fonts, cyan, lx1 - lx0 + 30, bounds=box)
    _draw_anchored_label(draw, (rx0 + rx1) // 2, panel_bot + 16, right_label, fonts, green, rx1 - rx0 + 30, bounds=box)
    density_labels = [x for x in extra if re.search(r"g\s*/\s*cm|mật độ", x, re.IGNORECASE)][:2]
    for i, lab in enumerate(density_labels):
        if _norm_label_key(lab) in {_norm_label_key(left_label), _norm_label_key(right_label)}:
            continue
        px0, px1 = panels[i]
        _draw_anchored_label(draw, (px0 + px1) // 2, panel_top + 12, lab, fonts, gold, px1 - px0 - 24, bounds=box, optional=True)


def _draw_fish(draw, cx, cy, size, col, flip=1):
    body = [(cx - flip * size, cy), (cx - flip * int(size * 0.35), cy - int(size * 0.42)),
            (cx + flip * int(size * 0.55), cy - int(size * 0.30)), (cx + flip * size, cy),
            (cx + flip * int(size * 0.55), cy + int(size * 0.30)), (cx - flip * int(size * 0.35), cy + int(size * 0.42))]
    draw.polygon(body, fill=col, outline=(241, 245, 249))
    tail = [(cx - flip * size, cy), (cx - flip * int(size * 1.45), cy - int(size * 0.5)),
            (cx - flip * int(size * 1.45), cy + int(size * 0.5))]
    draw.polygon(tail, fill=col, outline=(241, 245, 249))
    ex = cx + flip * int(size * 0.62)
    draw.ellipse([ex - 6, cy - 12, ex + 6, cy], fill=(8, 12, 28))


def _draw_stratified_layers_stage(draw, box, t, t_norm, scene_idx, fonts, mechanism, cards, center_label, labels=None, board_lines=None, anchors=None):
    """stratified_layers: mặt cắt hồ mùa đông — lớp băng trên mặt, nước dưới
    ấm dần xuống đáy ~4°C, cá/vật sống dưới lớp băng nếu element nhắc tới."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 16, 34), outline=(40, 60, 90), width=2)
    gold = (250, 204, 21); cyan = (56, 189, 248); white = (241, 245, 249); green = (52, 211, 153)
    elements, process, extra, clean_cards, title = _mech_parts(mechanism, cards, center_label, labels, board_lines, anchors)
    probe = " ".join(elements + [process] + extra + clean_cards).lower()
    ice_label = _pick_element(elements, ("băng", "lớp băng", "mặt hồ"), "Lớp băng trên mặt hồ")
    bottom_label = _pick_element(elements, ("4°c", "4 °c", "đáy", "nước ấm"), "Đáy hồ ~4°C", exclude=ice_label)
    if "4" not in bottom_label:
        bottom_label = "Đáy hồ ~4°C"
    fish_label = next((e for e in elements if "cá" in e.lower()), "")
    title_h = _draw_anchored_label(draw, (dx0 + dx1) // 2, dy0 + 14, title, fonts, gold, dw - 48, bounds=box) if title else 0
    lake_x0, lake_x1 = dx0 + int(dw * 0.05), dx0 + int(dw * 0.62)
    sky_top = dy0 + max(int(dh * 0.18), title_h + 36)
    ice_top = sky_top + int(dh * 0.10)
    ice_bot = ice_top + int(dh * 0.09)
    water_bot = dy1 - int(dh * 0.16)
    # Bầu trời + tuyết rơi nhẹ.
    draw.rectangle([lake_x0, sky_top, lake_x1, ice_top], fill=(23, 37, 68))
    for i in range(26):
        px = lake_x0 + int(((i * 173) % 97) / 97 * max(40, lake_x1 - lake_x0 - 20)) + 10
        py = sky_top + int((((i * 37) % 53) / 53 + t * 0.05) % 1.0 * max(20, ice_top - sky_top - 12))
        draw.ellipse([px - 3, py - 3, px + 3, py + 3], fill=white)
    # Lớp băng: phiến sáng, gồ tuyết, vết nứt.
    draw.rounded_rectangle([lake_x0, ice_top, lake_x1, ice_bot], radius=12, fill=(186, 230, 253), outline=white, width=4)
    for i in range(6):
        px = lake_x0 + int((lake_x1 - lake_x0) * (0.10 + i * 0.16))
        draw.ellipse([px - 42, ice_top - 16, px + 42, ice_top + 14], fill=white)
    for i in range(5):
        px = lake_x0 + int((lake_x1 - lake_x0) * (0.16 + i * 0.18))
        draw.line([(px, ice_top + 10), (px + 26, ice_bot - 10)], fill=(56, 130, 200), width=4)
    # Nước phân tầng: lạnh sát băng -> ấm hơn ở đáy.
    for i in range(28):
        yy0 = ice_bot + int((water_bot - ice_bot) * i / 28)
        yy1 = ice_bot + int((water_bot - ice_bot) * (i + 1) / 28) + 1
        draw.rectangle([lake_x0, yy0, lake_x1, yy1], fill=lerp_rgb((14, 90, 180), (10, 60, 110), i / 27))
    for i in range(12):
        f = ((i / 12) + t * 0.16) % 1.0
        px = lake_x0 + 36 + int(((i * 67) % 10) / 10 * max(30, lake_x1 - lake_x0 - 72))
        py = int(water_bot - 22 - f * max(30, water_bot - ice_bot - 44))
        r = 4 + (i % 3) * 2
        draw.ellipse([px - r, py - r, px + r, py + r], outline=(147, 197, 253), width=2)
    # Rong đáy + trầm tích.
    for i in range(7):
        px = lake_x0 + int((lake_x1 - lake_x0) * (0.10 + i * 0.13))
        pts = [(px + int(12 * math.sin(t * 1.6 + i + k)), water_bot - k * 22) for k in range(5)]
        draw.line(pts, fill=(34, 197, 94), width=6)
    draw.rounded_rectangle([lake_x0, water_bot, lake_x1, water_bot + int(dh * 0.07)], radius=10, fill=(87, 64, 42), outline=(160, 120, 80), width=3)
    draw.rounded_rectangle([lake_x0, sky_top, lake_x1, water_bot + int(dh * 0.07)], radius=14, outline=white, width=4)
    # Cá/vật dưới lớp băng khi element nhắc tới.
    if "cá" in probe:
        swim = int(18 * math.sin(t * 0.9))
        _draw_fish(draw, lake_x0 + int((lake_x1 - lake_x0) * 0.36) + swim, ice_bot + int((water_bot - ice_bot) * 0.34), 62, (251, 146, 60), flip=1)
        _draw_fish(draw, lake_x0 + int((lake_x1 - lake_x0) * 0.62) - swim, ice_bot + int((water_bot - ice_bot) * 0.62), 48, (250, 204, 21), flip=-1)
    # Nhãn neo từng lớp bên phải, đường dẫn về đúng lớp.
    label_x = dx0 + int(dw * 0.82)
    def layer_label(y, txt, col, optional=False):
        draw.line([(lake_x1 + 6, y + 20), (label_x - int(dw * 0.13), y + 20)], fill=col, width=4)
        draw.ellipse([lake_x1 - 6, y + 13, lake_x1 + 8, y + 27], fill=col)
        return _draw_anchored_label(draw, label_x, y, txt, fonts, col, int(dw * 0.32), bounds=box, optional=optional)
    layer_label(ice_top - 6, ice_label, cyan)
    layer_label(ice_bot + int((water_bot - ice_bot) * 0.16), "0°C ngay dưới băng", white, optional=True)
    if fish_label:
        layer_label(ice_bot + int((water_bot - ice_bot) * 0.44), fish_label, gold, optional=True)
    layer_label(water_bot - int(dh * 0.10), bottom_label, green)


def _draw_text_board_stage(draw, box, t, t_norm, scene_idx, fonts, mechanism, cards, center_label, labels=None, board_lines=None, anchors=None):
    """text_board_fallback: board chữ/số sạch — không bể generic, không thanh cam.

    Dòng chữ từ boardLines/labels/elements/cards đã lọc meta + dedupe; mỗi
    dòng một hàng, token '·' tách ô số. Primitive lạ cũng rơi về đây.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(8, 15, 32), outline=(40, 60, 90), width=2)
    gold = (250, 204, 21); cyan = (56, 189, 248); white = (241, 245, 249)
    elements, process, extra, clean_cards, title = _mech_parts(mechanism, cards, center_label, labels, board_lines, anchors)
    lines = dedupe_labels([str(x) for x in (board_lines or [])] + extra + elements)
    if len(lines) < 2:
        lines = dedupe_labels(lines + clean_cards)
    lines = lines[:5]
    if title and _norm_label_key(title) in {_norm_label_key(x) for x in lines}:
        title = ""
    if not lines:
        lines = [title or clean_renderer_text(center_label, "") or "Ý cốt lõi"]
        title = ""
    title_h = _draw_anchored_label(draw, (dx0 + dx1) // 2, dy0 + 18, title, fonts, gold, dw - 64, bounds=box) if title else 0
    top = dy0 + title_h + int(dh * 0.10)
    avail = dy1 - int(dh * 0.06) - top
    row_h = max(72, min(150, avail // max(1, len(lines))))
    top += max(0, (avail - row_h * len(lines)) // 2)
    visible = max(1, int(round(min(1.0, max(0.0, t_norm)) * len(lines) + 0.5)))
    for li, line in enumerate(lines[:visible]):
        ry0 = top + li * row_h
        ry1 = ry0 + row_h - 16
        hot = li == visible - 1
        draw.rounded_rectangle([dx0 + 36, ry0, dx1 - 36, ry1], radius=18,
                               fill=(15, 30, 58) if hot else (12, 22, 44),
                               outline=gold if hot else (51, 85, 125), width=3 if hot else 2)
        draw.ellipse([dx0 + 58, (ry0 + ry1) // 2 - 9, dx0 + 76, (ry0 + ry1) // 2 + 9], fill=gold if hot else cyan)
        cells = [c.strip() for c in line.replace("→", "·").split("·") if c.strip()]
        if len(cells) >= 2 and all(len(c) <= 16 for c in cells):
            gap = 12
            cell_w = min(190, (dw - 170 - gap * (len(cells) - 1)) // len(cells))
            total_w = cell_w * len(cells) + gap * (len(cells) - 1)
            cx = dx0 + 96 + max(0, (dw - 132 - total_w) // 2)
            cy = (ry0 + ry1) // 2
            for cell in cells:
                draw.rounded_rectangle([cx, cy - 38, cx + cell_w, cy + 38], radius=14, fill=(10, 20, 42), outline=cyan, width=2)
                fnt = fonts["bold_md"]
                bb = draw.textbbox((0, 0), cell, font=fnt)
                for cand in (fonts["bold_sm"], fonts["bold_xs"], fonts["reg_xs"]):
                    if bb[2] - bb[0] <= cell_w - 14:
                        break
                    fnt = cand
                    bb = draw.textbbox((0, 0), cell, font=fnt)
                draw.text((cx + (cell_w - (bb[2] - bb[0])) // 2, cy - (bb[3] - bb[1]) // 2 - 2), cell, font=fnt, fill=white)
                cx += cell_w + gap
        else:
            wrapped, fnt = _fit_label_lines(draw, line, fonts, dw - 180, max_lines=2)
            lh = int(fnt.size * 1.3)
            ty = (ry0 + ry1) // 2 - lh * len(wrapped) // 2
            for wl in wrapped:
                draw.text((dx0 + 96, ty), wl, font=fnt, fill=white)
                ty += lh
        _record_drawn_text(line)
        _LABEL_BOXES.append((dx0 + 36, ry0, dx1 - 36, ry1))


def _draw_arrow(draw, x0, y0, x1, y1, col, width=10, head=34):
    draw.line([(x0, y0), (x1, y1)], fill=col, width=width)
    ang = math.atan2(y1 - y0, x1 - x0)
    for da in (2.65, -2.65):
        draw.line([(x1, y1),
                   (x1 + head * math.cos(ang + da), y1 + head * math.sin(ang + da))],
                  fill=col, width=width)


def draw_orbit_stage(draw, box, t, t_norm, scene_idx, fonts, cards=None, center_label=""):
    """Primitive quỹ đạo LỚN trung tâm cho họ orbit/ISS.

    Trái Đất lớn ở tâm, ISS/vệ tinh pictogram chạy trên quỹ đạo elip,
    mũi tên vận tốc ngang (tiếp tuyến) + mũi tên lực hấp dẫn hướng tâm.
    Tối đa 4 nhãn lớn ít chữ; không node-graph, không card chữ.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    gold = (250, 204, 21); cyan = (56, 189, 248); green = (52, 211, 153)
    pink = (244, 114, 182); white = (241, 245, 249)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16,
                           fill=(7, 13, 30), outline=(40, 60, 90), width=2)
    for i in range(70):
        px = dx0 + 16 + int(((i * 173) % 97) / 97 * max(40, dw - 32))
        py = dy0 + 16 + int(((i * 211) % 89) / 89 * max(40, dh - 32))
        r = 3 if i % 5 else 5
        draw.ellipse([px - r, py - r, px + r, py + r], fill=(71, 100, 140))
    cx, cy = dx0 + dw // 2, dy0 + int(dh * 0.52)
    rx, ry = int(dw * 0.37), int(dh * 0.36)
    er = int(min(dw, dh) * 0.24)
    # Quỹ đạo + vệt chuyển động phía sau ISS
    draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=cyan, width=5)
    probe = " ".join([str(center_label or "")] + [str(c) for c in (cards or [])]).lower()
    is_moon = any(k in probe for k in ("mặt trăng", "mat trang", "moon")) and "iss" not in probe
    a = -1.05 + float(t) * 0.42 + int(scene_idx) * 0.9
    ox, oy = cx + rx * math.cos(a), cy + ry * math.sin(a)
    for i in range(1, 7):
        aa = a - i * 0.09
        px, py = cx + rx * math.cos(aa), cy + ry * math.sin(aa)
        r = max(4, 13 - i * 2)
        draw.ellipse([px - r, py - r, px + r, py + r], fill=gold)
    # Trái Đất lớn: biển + lục địa + mây + khí quyển
    draw.ellipse([cx - er - 14, cy - er - 14, cx + er + 14, cy + er + 14],
                 outline=(56, 189, 248), width=6)
    draw.ellipse([cx - er, cy - er, cx + er, cy + er],
                 fill=(29, 94, 216), outline=white, width=4)
    for (fx, fy, fr) in ((-0.38, -0.30, 0.34), (0.30, -0.12, 0.30),
                         (-0.10, 0.38, 0.32), (0.48, 0.42, 0.20)):
        gx, gy, gr = cx + int(er * fx), cy + int(er * fy), int(er * fr)
        draw.ellipse([gx - gr, gy - int(gr * 0.72), gx + gr, gy + int(gr * 0.72)],
                     fill=(34, 197, 94))
    for (fx, fy, fw) in ((-0.45, -0.55, 0.55), (0.15, 0.05, 0.62), (-0.30, 0.62, 0.5)):
        gx, gy = cx + int(er * fx), cy + int(er * fy)
        gw = int(er * fw)
        draw.rounded_rectangle([gx - gw // 2, gy - 13, gx + gw // 2, gy + 13],
                               radius=13, fill=(226, 242, 255))
    earth_lbl = "Trái Đất"
    bb = draw.textbbox((0, 0), earth_lbl, font=fonts["bold_md"])
    tw = bb[2] - bb[0]
    draw.rounded_rectangle([cx - tw // 2 - 18, cy - 30, cx + tw // 2 + 18, cy + 30],
                           radius=16, fill=(8, 20, 44), outline=white, width=3)
    draw.text((cx - tw // 2, cy - 24), earth_lbl, font=fonts["bold_md"], fill=white)
    _record_drawn_text(earth_lbl)
    _LABEL_BOXES.append((cx - tw // 2 - 18, cy - 30, cx + tw // 2 + 18, cy + 30))
    # Mũi tên: vận tốc tiếp tuyến (vàng) + hấp dẫn hướng tâm (hồng)
    tvx, tvy = -rx * math.sin(a), ry * math.cos(a)
    tn = max(1.0, math.hypot(tvx, tvy)); tvx, tvy = tvx / tn, tvy / tn
    gvx, gvy = cx - ox, cy - oy
    gn = max(1.0, math.hypot(gvx, gvy)); gvx, gvy = gvx / gn, gvy / gn
    vel_len, grav_len = int(min(dw, dh) * 0.24), int(min(dw, dh) * 0.21)
    vx1, vy1 = ox + tvx * vel_len, oy + tvy * vel_len
    gx1, gy1 = ox + gvx * grav_len, oy + gvy * grav_len
    _draw_arrow(draw, ox, oy, vx1, vy1, gold, width=11, head=38)
    _draw_arrow(draw, ox, oy, gx1, gy1, pink, width=11, head=38)
    # ISS pictogram lớn: giàn + 2 cánh pin mặt trời + module trung tâm
    if is_moon:
        mr = int(min(dw, dh) * 0.085)
        draw.ellipse([ox - mr, oy - mr, ox + mr, oy + mr],
                     fill=(203, 213, 225), outline=white, width=4)
        for (fx, fy, fr) in ((-0.3, -0.2, 0.22), (0.25, 0.3, 0.18), (0.35, -0.35, 0.14)):
            gx, gy, gr = ox + int(mr * fx), oy + int(mr * fy), max(6, int(mr * fr))
            draw.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=(148, 163, 184))
        sat_lbl = "Mặt Trăng"
    else:
        sw = int(min(dw, dh) * 0.30)  # bề ngang trạm ~270px ở stage chuẩn
        panel_w, panel_h = sw // 3, int(sw * 0.30)
        draw.line([(ox - sw // 2, oy), (ox + sw // 2, oy)], fill=white, width=9)
        for side in (-1, 1):
            px0 = ox + side * (sw // 6) + (0 if side > 0 else -panel_w)
            draw.rounded_rectangle([px0, oy - panel_h // 2, px0 + panel_w, oy + panel_h // 2],
                                   radius=8, fill=(37, 99, 235), outline=cyan, width=4)
            for i in range(1, 4):
                lx = px0 + panel_w * i // 4
                draw.line([(lx, oy - panel_h // 2 + 4), (lx, oy + panel_h // 2 - 4)],
                          fill=cyan, width=3)
        mw, mh = int(sw * 0.34), int(sw * 0.20)
        draw.rounded_rectangle([ox - mw // 2, oy - mh // 2, ox + mw // 2, oy + mh // 2],
                               radius=14, fill=(241, 245, 249), outline=gold, width=5)
        draw.ellipse([ox - 17, oy - 17, ox + 17, oy + 17], fill=gold, outline=white, width=3)
        sat_lbl = "ISS" if "iss" in probe or not probe.strip() else "Vệ tinh"
    # Nhãn lớn ít chữ, neo cạnh đúng mũi tên/phần tử
    _draw_anchored_label(draw, int(ox - gvx * 120), int(oy - gvy * 120) - 26, sat_lbl,
                         fonts, gold, int(dw * 0.4), bounds=box)
    _draw_anchored_label(draw, int(vx1 + tvx * 30), int(vy1 + tvy * 30) - 26,
                         "Vận tốc ngang", fonts, gold, int(dw * 0.52), bounds=box)
    _draw_anchored_label(draw, int((ox + gx1) / 2 + gvy * 125),
                         int((oy + gy1) / 2 - gvx * 125) - 26,
                         "Lực hấp dẫn", fonts, pink, int(dw * 0.52), bounds=box)




# ---------------------------------------------------------------------------
# Họ vacuum-fall (lông vũ vs búa/bi sắt): primitive hình chính LỚN thắng
# node-graph chấm nhỏ. Hai trạng thái cạnh nhau: có không khí (lông bị cản,
# rơi chậm/lệch) vs chân không/Mặt Trăng (rơi song song, chạm đất cùng lúc).
# ---------------------------------------------------------------------------

def is_vacuum_fall_scene(diagram_type="", texts=(), primitive=""):
    """Nhận diện họ vacuum-fall từ primitive/diagram/chữ của cảnh."""
    if str(primitive or "") == "vacuum_fall" or str(diagram_type or "") == "vacuum_fall":
        return True
    probe = " ".join(str(t or "") for t in texts).lower()
    has_feather = any(k in probe for k in (
        "lông vũ", "long vu", "lông chim", "feather", "lông rơi", "long roi"))
    has_heavy = any(k in probe for k in (
        "búa", "bua", "hammer", "bi sắt", "bi sat", "iron ball"))
    has_vacuum = any(k in probe for k in (
        "chân không", "chan khong", "vacuum", "mặt trăng", "mat trang",
        "apollo", "david scott", "rơi trước", "roi truoc", "rơi tự do"))
    return has_feather and (has_heavy or has_vacuum)


def vacuum_heavy_mode(texts=()):
    """Vật nặng theo plan xuyên suốt job: hammer | iron_ball | mixed.

    Chỉ búa trong chữ plan -> búa mọi cảnh; chỉ bi sắt -> bi sắt mọi
    cảnh (Apollo/Mặt Trăng không tự đổi vật); cả hai nêu rõ (hook bi
    sắt + payoff búa Apollo) -> mixed: phía không khí bi sắt, phía
    chân không búa. Không nêu vật nào -> búa (thí nghiệm Apollo chuẩn).
    """
    probe = " ".join(str(t or "") for t in texts).lower()
    hammer = len(re.findall(r"\bbúa\b|\bbua\b|\bhammer\b", probe))
    ball = len(re.findall(
        r"bi sắt|bi sat|iron ball|quả bi|qua bi", probe))
    if hammer and ball:
        return "mixed"
    if ball:
        return "iron_ball"
    return "hammer"


def vacuum_heavy_pair(mode):
    """(icon phía không khí, icon phía chân không) theo heavy mode."""
    if mode == "iron_ball":
        return ("iron_ball", "iron_ball")
    if mode == "mixed":
        return ("iron_ball", "hammer")
    return ("hammer", "hammer")


VACUUM_HEAVY_LABELS = {"hammer": "BÚA", "iron_ball": "BI SẮT"}


def vacuum_fall_positions(t_norm):
    """Vị trí rơi chuẩn hoá 0=điểm thả, 1=mặt đất cho 2 trạng thái.

    Chân không: lông và vật nặng cùng quỹ đạo a=g (y ~ p^2), chạm đất
    cùng lúc. Có không khí: vật nặng chạm đất sớm, lông bị cản nên chỉ
    xuống một phần và đung đưa. Thuần hàm để test/fixture kiểm chứng.
    """
    p = max(0.0, min(1.0, (float(t_norm) - 0.08) / 0.64))
    vacuum = p * p
    air_heavy = min(1.0, (p / 0.42) ** 2) if p > 0 else 0.0
    air_feather = 0.34 * p
    return {
        "progress": p,
        "air_feather": air_feather,
        "air_heavy": air_heavy,
        "vacuum_feather": vacuum,
        "vacuum_heavy": vacuum,
        "vacuum_landed": vacuum >= 0.999,
        "air_heavy_landed": air_heavy >= 0.999,
    }


def _vacuum_pictogram(draw, icon, cx, cy, size, t, label):
    """Vẽ pictogram lớn căn tâm (cx, cy); fallback hình đơn giản nếu thiếu lib."""
    box = (int(cx - size / 2), int(cy - size / 2),
           int(cx + size / 2), int(cy + size / 2))
    # Hero vacuum dùng drawer làn 7 (lông trắng mềm, búa lớn) thay bản
    # scene-graph cũ lông nâu giống lá.
    if icon in ("feather", "hammer", "iron_ball", "vacuum_chamber") \
            and _pictogram_extra is not None and \
            _pictogram_extra.draw_extra_pictogram(draw, icon, box, float(t), label):
        return
    if _scene_graph is not None and _scene_graph.draw_pictogram(
            draw, icon, box, float(t), label):
        return
    # Fallback tối thiểu nhưng vẫn là hình vật, không chấm/hộp chữ.
    r = size // 2
    if icon == "iron_ball":
        draw.ellipse([cx - r, cy - r, cx + r, cy + r],
                     fill=(51, 65, 85), outline=(241, 245, 249), width=5)
        draw.ellipse([cx - r // 2, cy - r // 2, cx, cy - r // 5],
                     fill=(241, 245, 249))
    elif icon == "hammer":
        draw.rectangle([cx - 14, cy - r // 3, cx + 14, cy + r],
                       fill=(180, 110, 50), outline=(254, 243, 199), width=3)
        draw.rectangle([cx - r, cy - r, cx + r, cy - r // 3],
                       fill=(100, 116, 139), outline=(241, 245, 249), width=4)
    else:  # feather
        draw.polygon([(cx - r // 2, cy + r), (cx + r, cy - r),
                      (cx + r // 3, cy + r // 2)],
                     fill=(224, 242, 254), outline=(241, 245, 249), width=4)
        draw.line([(cx - r // 2, cy + r), (cx + r, cy - r)],
                  fill=(120, 72, 20), width=7)



# --- Layout variety theo giai đoạn cảnh (lane vacuum beauty) ---------------
# Trước đây mọi cảnh vacuum đều vẽ cùng 2 panel 42s và banner payoff lộ từ
# giây 0. Nay mỗi cảnh một bố cục: wide drop -> close-up lông bị cản ->
# buồng chân không -> close-up vật nặng -> bề mặt Mặt Trăng -> công thức
# a=g lớn -> 2 panel đối chiếu (payoff, chạm đất cùng lúc) -> kết luận.
# Banner/chữ "chạm đất cùng lúc" chỉ hiện ở cảnh payoff khi đã chạm đất.

# Thứ tự khớp builder: hook -> không khí cản -> hút chân không ->
# khối lượng hai vế -> đang rơi chờ kết quả -> KẾT QUẢ chạm đất cùng
# lúc -> giải thích a = g -> comment A/B. Công thức/Apollo không còn
# đứng trước kết quả (job Vacuum scene 5 formula, scene 6 Apollo).
VACUUM_STAGE_BY_INDEX = (
    "wide_drop", "air_closeup", "vacuum_chamber", "heavy_closeup",
    "falling_suspense", "comparison_payoff", "formula", "comment_choice",
)
VACUUM_SETUP_STAGE_CYCLE = (
    "wide_drop", "air_closeup", "vacuum_chamber", "heavy_closeup",
    "falling_suspense",
)

VACUUM_STAGE_HEADLINES = {
    "wide_drop": ("BI SẮT HAY LÔNG?", "RƠI TRƯỚC?"),
    "air_closeup": ("KHÔNG KHÍ", "CẢN LÔNG VŨ"),
    "vacuum_chamber": ("HÚT HẾT", "KHÔNG KHÍ"),
    "heavy_closeup": ("NẶNG HƠN,", "KHÓ ĐẨY HƠN"),
    "moon_surface": ("THÍ NGHIỆM", "TRÊN MẶT TRĂNG"),
    "falling_suspense": ("VẬT NÀO", "CHẠM TRƯỚC?"),
    "formula": ("m TỰ", "TRIỆT TIÊU"),
    "comparison_payoff": ("KẾT QUẢ", "LÀ…"),
    "conclusion": ("NẶNG HAY NHẸ", "ĐỀU a = g"),
    "comment_choice": ("BẠN ĐOÁN SAO?", "CHỌN A HAY B"),
}

VACUUM_STAGE_PILLS = {
    "wide_drop": ("CÂU HỎI", "Ai rơi trước?"),
    "air_closeup": ("KHÔNG KHÍ", "Cản lông vũ"),
    "vacuum_chamber": ("CHÂN KHÔNG", "Không còn cản"),
    "heavy_closeup": ("TRỌNG LỰC", "g cho mọi vật"),
    "moon_surface": ("MẶT TRĂNG", "Apollo 15"),
    "falling_suspense": ("CHÂN KHÔNG", "Đang rơi…"),
    "formula": ("CÔNG THỨC", "a = g"),
    "comparison_payoff": ("KẾT QUẢ", "Sắp lộ…"),
    "conclusion": ("GHI NHỚ", "a = g = 9,81 m/s²"),
    "comment_choice": ("THỬ THÁCH", "Comment đáp án"),
}

_PAYOFF_LEAK_PHRASES = (
    "chạm đất cùng lúc", "cham dat cung luc", "cùng một khoảnh khắc",
    "cung mot khoanh khac", "rơi song song", "roi song song",
    "chạm đất cùng", "đáp án: chạm", "dap an: cham",
)


def vacuum_stage_for_scene(scene_idx, texts=(), total_scenes=None,
                           payoff_scene_idx=None):
    """Giai đoạn bố cục vacuum theo vị trí so với scene kết quả.

    Biết payoff_scene_idx (từ payoffResultSec): scene đó là đối chiếu
    chạm đất, scene kế là công thức a = g, scene cuối là comment.
    Không biết thì dùng bảng 8 scene chuẩn của builder.
    """
    idx = max(0, int(scene_idx or 0))
    if payoff_scene_idx is not None:
        payoff_idx = max(0, int(payoff_scene_idx))
        total = int(total_scenes or 0)
        if idx == payoff_idx:
            return "comparison_payoff"
        if idx == payoff_idx + 1:
            return "formula"
        if total and idx == total - 1 and idx > payoff_idx + 1:
            return "comment_choice"
        if idx > payoff_idx + 1:
            return "formula"
        if idx < len(VACUUM_SETUP_STAGE_CYCLE):
            return VACUUM_SETUP_STAGE_CYCLE[idx]
        cycle = VACUUM_SETUP_STAGE_CYCLE[1:]
        return cycle[(idx - 1) % len(cycle)]
    return VACUUM_STAGE_BY_INDEX[min(idx, len(VACUUM_STAGE_BY_INDEX) - 1)]


def vacuum_headline_for_stage(stage, payoff_revealed=False, landed=False,
                              heavy_mode="mixed"):
    """Headline top: ít chữ, cỡ lớn; payoff chỉ lộ khi đã chạm đất.

    Headline mở đầu theo vật nặng của plan: plan búa -> "BÚA HAY
    LÔNG?", không còn "BI SẮT" cứng ở frame đầu/cuối.
    """
    if stage == "comparison_payoff" and payoff_revealed and landed:
        return ("CHẠM ĐẤT", "CÙNG LÚC!")
    if stage in ("wide_drop", "comment_choice") and heavy_mode == "hammer":
        return ("BÚA HAY LÔNG?", "RƠI TRƯỚC?")
    return VACUUM_STAGE_HEADLINES.get(stage, VACUUM_STAGE_HEADLINES["wide_drop"])


def is_payoff_leak_text(txt):
    probe = " ".join(str(txt or "").lower().split())
    return any(p in probe for p in _PAYOFF_LEAK_PHRASES)


def _vac_banner(draw, box, banner, fonts, red=False):
    dx0, dy0, dx1, dy1 = box
    banner_h = 96
    by0 = dy1 - banner_h
    lines, fnt = fit_text_block(draw, banner, (dx1 - dx0) - 56,
                                56, min_size=36, max_lines=1)
    txt = lines[0] if lines else banner
    bb = draw.textbbox((0, 0), txt, font=fnt)
    _bw = min(dx1 - dx0, (bb[2] - bb[0]) + 84)
    _bx0 = (dx0 + dx1 - _bw) // 2
    draw.rounded_rectangle([_bx0, by0, _bx0 + _bw, dy1], radius=48,
                           fill=(220, 38, 38) if red else (15, 42, 74),
                           outline=(241, 245, 249) if red else (56, 189, 248),
                           width=4)
    draw.text(((dx0 + dx1 - (bb[2] - bb[0])) // 2 - bb[0],
               by0 + (banner_h - (bb[3] - bb[1])) // 2 - bb[1]),
              txt, font=fnt, fill=(241, 245, 249))
    _record_drawn_text(banner)
    _LABEL_BOXES.append((dx0, by0, dx1, dy1))
    return by0 - 14  # panel_y1


def _vac_label_pill(draw, cx, y, label, fonts):
    _lines, _fnt = fit_text_block(draw, label, 420, 58, min_size=40, max_lines=1)
    label_txt = _lines[0] if _lines else label
    lb = draw.textbbox((0, 0), label_txt, font=_fnt)
    lw = lb[2] - lb[0]
    pill_w = lw + 64
    x0 = int(cx - pill_w // 2)
    draw.rounded_rectangle([x0, y, x0 + pill_w, y + 88], radius=24,
                           fill=(15, 42, 74), outline=(255, 255, 255), width=3)
    draw.text((x0 + (pill_w - lw) // 2 - lb[0], y + 16 - lb[1]),
              label_txt, font=_fnt, fill=(241, 245, 249))
    _record_drawn_text(label.title() if label != "LÔNG VŨ" else "Lông vũ")
    _LABEL_BOXES.append((x0, y, x0 + pill_w, y + 88))


def _vac_big_text(draw, cx, cy, text, size, color, max_w):
    lines, fnt = fit_text_block(draw, text, max_w, size,
                                min_size=30, max_lines=1)
    txt = lines[0] if lines else text
    bb = draw.textbbox((0, 0), txt, font=fnt)
    draw.text((cx - (bb[2] - bb[0]) // 2 - bb[0],
               cy - (bb[3] - bb[1]) // 2 - bb[1]), txt, font=fnt, fill=color)
    _record_drawn_text(text)
    return fnt.size


def _vac_sky(draw, box, top, bottom, clouds=True, stars=False, t=0.0):
    x0, y0, x1, y1 = box
    steps = 48
    for i in range(steps):
        tt = i / max(1, steps - 1)
        col = tuple(int(top[c] + (bottom[c] - top[c]) * tt) for c in range(3))
        yy0 = y0 + int((y1 - y0) * i / steps)
        yy1 = y0 + int((y1 - y0) * (i + 1) / steps) + 1
        draw.rectangle([x0, yy0, x1, yy1], fill=col)
    if stars:
        for i in range(70):
            sx = x0 + 16 + int(((i * 173) % 97) / 97 * max(40, x1 - x0 - 32))
            sy = y0 + 20 + int(((i * 211) % 89) / 89 * max(40, (y1 - y0) * 0.62))
            r = 2 if i % 5 else 4
            draw.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(203, 213, 225))
    # Hạt không khí/bụi sáng trôi liên tục: scene không bao giờ tĩnh.
    for i in range(34):
        px = x0 + 24 + int((((i * 173) % 97) / 97 + float(t) * 0.018 * (1 + i % 3)) % 1.0 * max(40, x1 - x0 - 48))
        py = y0 + 30 + int((((i * 211) % 89) / 89 + float(t) * 0.030) % 1.0 * max(40, y1 - y0 - 60))
        r = 3 + (i % 3) * 2
        draw.ellipse([px - r, py - r, px + r, py + r], outline=(125, 180, 220), width=2)
    if clouds:
        w, h = x1 - x0, y1 - y0
        for (fx, fy, fr) in ((0.18, 0.14, 54), (0.82, 0.10, 46), (0.58, 0.30, 36)):
            drift = int(46 * math.sin(float(t) * 0.45 + fx * 9))
            ccx, ccy = x0 + int(w * fx) + drift, y0 + int(h * fy) + int(8 * math.sin(float(t) * 0.8 + fy * 12))
            for ox, oy, rr in ((-fr, 10, fr * 2 // 3), (0, -16, fr),
                               (fr, 12, fr * 2 // 3)):
                draw.ellipse([ccx + ox - rr, ccy + oy - rr * 2 // 3,
                              ccx + ox + rr, ccy + oy + rr * 2 // 3],
                             fill=(248, 250, 252))


def _vac_ground(draw, box, ground_y, panel_y1, kind="grass", t=0.0):
    x0, _y0, x1, _y1 = box
    if kind == "moon":
        draw.rounded_rectangle([x0 + 4, ground_y, x1 - 4, panel_y1],
                               radius=18, fill=(148, 163, 184),
                               outline=(71, 85, 105), width=3)
        for (fx, fy, fr) in ((0.12, 0.30, 34), (0.38, 0.62, 24),
                             (0.62, 0.26, 28), (0.88, 0.58, 38)):
            ccx = x0 + int((x1 - x0) * fx)
            ccy = ground_y + int((panel_y1 - ground_y) * fy)
            draw.ellipse([ccx - fr, ccy - fr // 2, ccx + fr, ccy + fr // 2],
                         fill=(100, 116, 139), outline=(203, 213, 225), width=3)
    else:
        draw.rounded_rectangle([x0 + 4, ground_y, x1 - 4, panel_y1],
                               radius=18, fill=(74, 160, 90),
                               outline=(22, 101, 52), width=3)
        draw.rectangle([x0 + 4, ground_y, x1 - 4, ground_y + 20],
                       fill=(22, 130, 62))
        for i in range(22):
            gx = x0 + 28 + i * max(20, (x1 - x0 - 56) // 21)
            sway = int(10 * math.sin(float(t) * 2.6 + i * 0.9))
            draw.line([(gx, ground_y + 8), (gx + 8 + sway, ground_y - 34)],
                      fill=(52, 211, 153), width=6)


def _vac_falling_object(draw, icon, cx, top_cy, ground_y, frac, obj, t,
                        label, trail=True, sway=0):
    if icon == "feather":
        obj = int(obj * 1.28)  # phiến hẹp: phóng để hero ngang tầm vật nặng
    cy = int(top_cy + (ground_y - obj // 2 + 10 - top_cy) * frac)
    if icon == "feather" and not sway:
        sway = int(26 * math.sin(float(t) * 2.8))
    cx = int(cx + sway)
    if trail:
        for yy in range(top_cy, ground_y - 8, 36):
            draw.line([(cx, yy), (cx, min(yy + 19, ground_y - 8))],
                      fill=(100, 150, 190), width=4)
        # Vệt tốc độ phía trên vật, dài dần theo tốc độ rơi.
        streak = int(obj * (0.25 + 0.85 * frac))
        for ox in (-obj // 3, 0, obj // 3):
            draw.line([(cx + ox, max(top_cy - obj // 2, cy - obj // 2 - streak)),
                       (cx + ox, cy - obj // 2 - 18)],
                      fill=(125, 190, 235), width=7)
    sh_w = int(obj * (0.34 + 0.30 * frac))
    draw.ellipse([cx - sh_w, ground_y - 92, cx + sh_w, ground_y + 40],
                 fill=(90, 130, 110))
    _vacuum_pictogram(draw, icon, cx, cy, obj, t, label)
    if frac >= 0.999:
        _landing_burst(draw, cx, ground_y, obj, t)
    return cx, cy


def _landing_burst(draw, cx, ground_y, obj, t, col=(250, 204, 21)):
    """Payoff chạm đất: vòng sóng lan + tia sáng + bụi, lặp theo t."""
    phase = (float(t) * 0.9) % 1.0
    for k in range(3):
        f = (phase + k / 3.0) % 1.0
        rw = int(obj * (0.45 + 0.85 * f))
        rh = max(12, int(rw * 0.20))
        draw.ellipse([cx - rw, ground_y + 8 - rh, cx + rw, ground_y + 8 + rh],
                     outline=col, width=max(3, int(9 * (1 - f))))
    for i in range(12):
        ang = math.pi * (0.08 + 0.84 * i / 11.0)
        ln = obj * (0.34 + 0.16 * math.sin(float(t) * 5 + i * 1.7))
        x1 = cx + int(math.cos(ang) * ln * 1.25)
        y1 = ground_y - int(math.sin(ang) * ln)
        draw.line([(cx, ground_y - 6), (x1, y1)], fill=col, width=7)
        draw.ellipse([x1 - 9, y1 - 9, x1 + 9, y1 + 9], fill=(255, 255, 255))


def _draw_vacuum_wide_drop(draw, box, t, t_norm, fonts, banner=None,
                           heavy_icon="iron_ball"):
    dx0, dy0, dx1, dy1 = box
    dw = dx1 - dx0
    panel_y1 = _vac_banner(draw, box, banner or "Thả cùng lúc — ai chạm đất trước?", fonts)
    stage = (dx0, dy0, dx1, panel_y1)
    # Trời xanh nhạt (bão hòa <=67): xanh bão hòa mạnh phủ kín board
    # bị QA VISUAL_PLACEHOLDER_MOSAIC chặn (0,492 ở job Vacuum).
    _vac_sky(draw, stage, (186, 230, 253), (224, 242, 254), t=t)
    ground_y = panel_y1 - 104
    top_cy = dy0 + 210
    frac = min(0.42, vacuum_fall_positions(t_norm)["vacuum_feather"])
    # Vạch thả đỏ + dấu hỏi lớn ở giữa: câu hỏi, chưa lộ đáp án.
    draw.line([(dx0 + 36, top_cy - 150), (dx1 - 36, top_cy - 150)],
              fill=(220, 38, 38), width=7)
    _vac_falling_object(draw, "feather", dx0 + int(dw * 0.26), top_cy,
                        ground_y, frac, 370, t, "LÔNG VŨ")
    _heavy_label = VACUUM_HEAVY_LABELS[heavy_icon]
    _vac_falling_object(draw, heavy_icon, dx0 + int(dw * 0.74), top_cy,
                        ground_y, frac, 350, t, _heavy_label)
    qx, qy, qr = (dx0 + dx1) // 2, dy0 + int((panel_y1 - dy0) * 0.46), 84
    draw.ellipse([qx - qr, qy - qr, qx + qr, qy + qr],
                 fill=(250, 204, 21), outline=(15, 42, 74), width=6)
    _vac_big_text(draw, qx, qy, "?", 120, (15, 42, 74), qr * 2 - 20)
    _vac_ground(draw, stage, ground_y, panel_y1, "grass", t=t)
    _vac_label_pill(draw, dx0 + int(dw * 0.26), ground_y + 26, "LÔNG VŨ", fonts)
    _vac_label_pill(draw, dx0 + int(dw * 0.74), ground_y + 26,
                    _heavy_label, fonts)


def _draw_vacuum_air_closeup(draw, box, t, t_norm, scene_idx, fonts,
                             heavy_icon="iron_ball"):
    dx0, dy0, dx1, dy1 = box
    dw = dx1 - dx0
    panel_y1 = _vac_banner(draw, box, "Không khí đẩy lông vũ lên", fonts)
    stage = (dx0, dy0, dx1, panel_y1)
    _vac_sky(draw, stage, (186, 230, 253), (240, 249, 255), t=t)
    ground_y = panel_y1 - 104
    # Lông vũ close-up khổng lồ, đung đưa; mũi tên cản đỏ hướng lên.
    sway = int(34 * math.sin(float(t) * 2.4 + int(scene_idx)))
    fcx, fcy = dx0 + int(dw * 0.40) + sway, dy0 + int((panel_y1 - dy0) * 0.42)
    for ax in (fcx - 250, fcx + 250):
        _draw_arrow(draw, ax, fcy + 300, ax, fcy - 40, (220, 38, 38),
                    width=13, head=44)
    _vacuum_pictogram(draw, "feather", fcx, fcy, 640, t, "LÔNG VŨ")
    # Vật nặng đã chạm đất ở góc phải dưới (nhỏ hơn vì xa/đã xong).
    bcx = dx0 + int(dw * 0.82)
    draw.ellipse([bcx - 110, ground_y + 12, bcx + 110, ground_y + 36],
                 fill=(5, 10, 22))
    _heavy_label = VACUUM_HEAVY_LABELS[heavy_icon]
    _vacuum_pictogram(draw, heavy_icon, bcx, ground_y - 96, 220, t,
                      _heavy_label)
    _vac_ground(draw, stage, ground_y, panel_y1, "grass", t=t)
    _vac_label_pill(draw, fcx, ground_y + 26, "LÔNG VŨ", fonts)
    _vac_label_pill(draw, bcx, ground_y + 26, _heavy_label, fonts)


def _draw_vacuum_chamber(draw, box, t, t_norm, fonts, banner=None,
                         frac_cap=0.48, show_pump=True,
                         heavy_icon="hammer"):
    dx0, dy0, dx1, dy1 = box
    dw, dh = dx1 - dx0, dy1 - dy0
    panel_y1 = _vac_banner(draw, box, banner or "Hút sạch không khí ra ngoài…", fonts)
    stage = (dx0, dy0, dx1, panel_y1)
    _vac_sky(draw, stage, (203, 225, 245), (241, 245, 249), clouds=False, t=t)
    # Buồng kính lớn giữa sân khấu.
    cx0, cx1 = dx0 + int(dw * 0.10), dx0 + int(dw * 0.82)
    cy0, cy1 = dy0 + 36, panel_y1 - 30
    draw.rounded_rectangle([cx0, cy0, cx1, cy1], radius=44,
                           fill=(224, 242, 254), outline=(2, 132, 199), width=9)
    draw.line([(cx0 + 52, cy0 + 60), (cx0 + 52, cy1 - 120)],
              fill=(255, 255, 255), width=16)
    _vac_big_text(draw, (cx0 + cx1) // 2, cy0 + 64, "CHÂN KHÔNG", 56,
                  (15, 42, 74), cx1 - cx0 - 80)
    ground_y = cy1 - 96
    top_cy = cy0 + 250
    frac = min(frac_cap, vacuum_fall_positions(t_norm)["vacuum_feather"])
    _vac_falling_object(draw, "feather", cx0 + int((cx1 - cx0) * 0.30),
                        top_cy, ground_y, frac, 350, t, "LÔNG VŨ")
    _heavy_label = VACUUM_HEAVY_LABELS[heavy_icon]
    _vac_falling_object(draw, heavy_icon, cx0 + int((cx1 - cx0) * 0.72),
                        top_cy, ground_y, frac, 350, t, _heavy_label)
    _vac_ground(draw, (cx0, cy0, cx1, cy1), ground_y, cy1 - 8, "moon", t=t)
    _vac_label_pill(draw, cx0 + int((cx1 - cx0) * 0.30), ground_y + 26,
                    "LÔNG VŨ", fonts)
    _vac_label_pill(draw, cx0 + int((cx1 - cx0) * 0.72), ground_y + 26,
                    _heavy_label, fonts)
    # Hạt không khí bị hút về ống bơm bên phải, thưa dần theo t_norm.
    remaining = max(0, int(30 * (1.0 - min(1.0, float(t_norm))))) if show_pump else 12
    for i in range(remaining):
        _ph = (((i * 173) % 89) / 89 + float(t) * 0.10) % 1.0
        px = cx0 + 60 + int(_ph * max(40, cx1 - cx0 - 160))
        py = cy0 + 150 + int((((i * 211) % 83) / 83 + float(t) * 0.05) % 1.0 * max(40, ground_y - cy0 - 220))
        r = 7 if i % 4 else 11
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=(2, 132, 199), width=4)
    if not show_pump:
        return
    hose_y = cy0 + int((cy1 - cy0) * 0.62)
    draw.line([(cx1, hose_y), (dx1 - 70, hose_y), (dx1 - 70, panel_y1 - 130)],
              fill=(71, 85, 105), width=22)
    draw.rounded_rectangle([dx1 - 150, panel_y1 - 150, dx1 - 16, panel_y1 - 30],
                           radius=20, fill=(15, 42, 74), outline=(250, 204, 21),
                           width=4)
    _vac_big_text(draw, dx1 - 83, panel_y1 - 90, "BƠM", 44,
                  (241, 245, 249), 120)


def _draw_vacuum_heavy_closeup(draw, box, t, t_norm, fonts,
                               heavy_icon="hammer"):
    dx0, dy0, dx1, dy1 = box
    dw = dx1 - dx0
    panel_y1 = _vac_banner(draw, box, "Hút mạnh hơn — khó đẩy hơn", fonts)
    stage = (dx0, dy0, dx1, panel_y1)
    _vac_sky(draw, stage, (254, 243, 199), (255, 251, 235), clouds=False, t=t)
    # Hai vòng zoom close-up: lông vũ và búa, mũi tên g dài bằng nhau.
    cy = dy0 + int((panel_y1 - dy0) * 0.44)
    r = int(min(dw * 0.235, (panel_y1 - dy0) * 0.30))
    for fx, icon, label in ((0.27, "feather", "LÔNG VŨ"),
                            (0.73, heavy_icon,
                             VACUUM_HEAVY_LABELS[heavy_icon])):
        cx = dx0 + int(dw * fx)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255),
                     outline=(217, 119, 6), width=9)
        _vacuum_pictogram(draw, icon, cx, cy, int(r * 1.55), t, label)
        ax = cx + r + 34 if fx < 0.5 else cx - r - 34
        _draw_arrow(draw, ax, cy - r + 30, ax, cy + r - 30, (220, 38, 38),
                    width=13, head=44)
        _vac_big_text(draw, ax, cy - r - 44, "g", 64, (220, 38, 38), 90)
        _vac_label_pill(draw, cx, cy + r + 40, label, fonts)


def _draw_vacuum_moon(draw, box, t, t_norm, fonts, conclusion=False,
                      heavy_icon="hammer"):
    dx0, dy0, dx1, dy1 = box
    dw = dx1 - dx0
    banner = ("Nặng hay nhẹ — đều rơi như nhau" if conclusion
              else "Apollo 15 · không có không khí")
    panel_y1 = _vac_banner(draw, box, banner, fonts, red=conclusion)
    stage = (dx0, dy0, dx1, panel_y1)
    _vac_sky(draw, stage, (15, 23, 42), (51, 65, 85), clouds=False, stars=True, t=t)
    # Mặt Trăng pictogram + Trái Đất nhỏ trên trời.
    _vacuum_pictogram(draw, "moon", dx1 - 130, dy0 + 130, 190, t, "Mặt Trăng")
    ex, ey, er = dx0 + 110, dy0 + 110, 52
    draw.ellipse([ex - er, ey - er, ex + er, ey + er], fill=(56, 150, 248),
                 outline=(186, 230, 253), width=4)
    for ox, oy, rr in ((-18, -10, 20), (16, 14, 16), (20, -22, 12)):
        draw.ellipse([ex + ox - rr, ey + oy - rr * 2 // 3,
                      ex + ox + rr, ey + oy + rr * 2 // 3], fill=(52, 211, 153))
    ground_y = panel_y1 - int((panel_y1 - dy0) * 0.26)
    top_cy = dy0 + 300
    if conclusion:
        frac = 1.0
        _vac_big_text(draw, (dx0 + dx1) // 2, dy0 + 150, "a = g", 150,
                      (250, 204, 21), dw - 160)
    else:
        frac = min(0.70, vacuum_fall_positions(t_norm)["vacuum_feather"])
    _vac_falling_object(draw, "feather", dx0 + int(dw * 0.30), top_cy,
                        ground_y, frac, 340, t, "LÔNG VŨ", trail=not conclusion)
    _heavy_label = VACUUM_HEAVY_LABELS[heavy_icon]
    _vac_falling_object(draw, heavy_icon, dx0 + int(dw * 0.70), top_cy,
                        ground_y, frac, 340, t, _heavy_label,
                        trail=not conclusion)
    # Cờ cắm trên bề mặt.
    fx = dx0 + int(dw * 0.50)
    draw.line([(fx, ground_y + 6), (fx, ground_y - 150)],
              fill=(226, 232, 240), width=8)
    draw.polygon([(fx, ground_y - 150), (fx + 96, ground_y - 122),
                  (fx, ground_y - 94)], fill=(220, 38, 38))
    _vac_ground(draw, stage, ground_y, panel_y1, "moon", t=t)
    _vac_label_pill(draw, dx0 + int(dw * 0.30), ground_y + 30, "LÔNG VŨ", fonts)
    _vac_label_pill(draw, dx0 + int(dw * 0.70), ground_y + 30,
                    _heavy_label, fonts)


def _draw_vacuum_formula(draw, box, t, t_norm, fonts,
                         heavy_icon="hammer"):
    dx0, dy0, dx1, dy1 = box
    dw = dx1 - dx0
    panel_y1 = _vac_banner(draw, box, "Khối lượng tự triệt tiêu", fonts)
    stage = (dx0, dy0, dx1, panel_y1)
    _vac_sky(draw, stage, (240, 249, 255), (224, 242, 254), clouds=False, t=t)
    cx = (dx0 + dx1) // 2
    # m·a = m·g, gạch đỏ hai chữ m, rồi a = g khổng lồ.
    eq_y = dy0 + int((panel_y1 - dy0) * 0.24)
    _vac_big_text(draw, cx, eq_y, "m·a = m·g", 104, (15, 42, 74), dw - 120)
    bb_font = fit_text_block(draw, "m·a = m·g", dw - 120, 104,
                             min_size=30, max_lines=1)[1]
    eq_w = draw.textbbox((0, 0), "m·a = m·g", font=bb_font)[2]
    # Vị trí hai chữ m ước lượng theo tỉ lệ chuỗi (0 và ~0.55 bề ngang).
    for fx in (0.03, 0.58):
        mx = cx - eq_w // 2 + int(eq_w * fx)
        _sp = ease_out_cubic(min(1.0, float(t_norm) * 2.5))
        draw.line([(mx - 8, eq_y + 52),
                   (mx - 8 + int(70 * _sp), eq_y + 52 - int(104 * _sp))],
                  fill=(220, 38, 38), width=14)
    _pop = 0.82 + 0.18 * ease_out_cubic(min(1.0, float(t_norm) * 2.2)) \
        + 0.03 * math.sin(float(t) * 3.2)
    _ag_y = dy0 + int((panel_y1 - dy0) * 0.52)
    for i in range(16):
        _ang = i * math.pi / 8 + float(t) * 0.35
        _r0, _r1 = int(dw * 0.30), int(dw * (0.38 + 0.03 * math.sin(float(t) * 4 + i)))
        draw.line([(cx + int(math.cos(_ang) * _r0), _ag_y + int(math.sin(_ang) * _r0 * 0.55)),
                   (cx + int(math.cos(_ang) * _r1), _ag_y + int(math.sin(_ang) * _r1 * 0.55))],
                  fill=(250, 204, 21), width=8)
    _vac_big_text(draw, cx, _ag_y, "a = g", int(270 * _pop),
                  (2, 132, 199), dw - 80)
    _vac_big_text(draw, cx, dy0 + int((panel_y1 - dy0) * 0.72),
                  "9,81 m/s²", int(88 * _pop), (220, 38, 38), dw - 160)
    ground_y = panel_y1 - 104
    _vacuum_pictogram(draw, "feather", dx0 + int(dw * 0.20), ground_y - 118,
                      220, t, "LÔNG VŨ")
    _heavy_label = VACUUM_HEAVY_LABELS[heavy_icon]
    _vacuum_pictogram(draw, heavy_icon, dx0 + int(dw * 0.80),
                      ground_y - 118, 220, t, _heavy_label)
    _vac_ground(draw, stage, ground_y, panel_y1, "grass", t=t)
    _vac_label_pill(draw, dx0 + int(dw * 0.20), ground_y + 26, "LÔNG VŨ", fonts)
    _vac_label_pill(draw, dx0 + int(dw * 0.80), ground_y + 26,
                    _heavy_label, fonts)


def draw_vacuum_fall_stage(draw, box, t, t_norm, scene_idx, fonts,
                           cards=None, center_label="", stage=None,
                           payoff_revealed=None, heavy_mode=None):
    """Stage vacuum theo giai đoạn cảnh; payoff chỉ lộ ở cảnh đối chiếu.

    payoff_revealed=None (fixture gọi trực tiếp): suy từ stage — chỉ
    comparison_payoff/conclusion mới được hiện banner chạm đất cùng lúc.
    """
    stage = stage or vacuum_stage_for_scene(scene_idx)
    if payoff_revealed is None:
        payoff_revealed = stage in ("comparison_payoff", "conclusion")
    # Vật nặng theo plan xuyên suốt: caller truyền heavy_mode tính từ
    # toàn bộ plan; thiếu thì suy từ chữ cảnh này.
    if heavy_mode not in ("hammer", "iron_ball", "mixed"):
        heavy_mode = vacuum_heavy_mode(
            [str(c) for c in (cards or [])] + [str(center_label or "")])
    air_icon, vac_icon = vacuum_heavy_pair(heavy_mode)
    if stage == "wide_drop":
        _draw_vacuum_wide_drop(draw, box, t, t_norm, fonts,
                               heavy_icon=air_icon)
    elif stage == "comment_choice":
        _draw_vacuum_wide_drop(draw, box, t, t_norm, fonts,
                               banner="Bạn đoán A hay B? Comment nhé",
                               heavy_icon=air_icon)
    elif stage == "falling_suspense":
        _draw_vacuum_chamber(draw, box, t, t_norm, fonts,
                             banner="Chưa vật nào chạm đất…",
                             frac_cap=0.85, show_pump=False,
                             heavy_icon=vac_icon)
    elif stage == "air_closeup":
        _draw_vacuum_air_closeup(draw, box, t, t_norm, scene_idx, fonts,
                                 heavy_icon=air_icon)
    elif stage == "vacuum_chamber":
        _draw_vacuum_chamber(draw, box, t, t_norm, fonts,
                             heavy_icon=vac_icon)
    elif stage == "heavy_closeup":
        _draw_vacuum_heavy_closeup(draw, box, t, t_norm, fonts,
                                   heavy_icon=vac_icon)
    elif stage == "moon_surface":
        _draw_vacuum_moon(draw, box, t, t_norm, fonts, conclusion=False,
                          heavy_icon=vac_icon)
    elif stage == "formula":
        _draw_vacuum_formula(draw, box, t, t_norm, fonts,
                             heavy_icon=vac_icon)
    elif stage == "conclusion":
        _draw_vacuum_moon(draw, box, t, t_norm, fonts, conclusion=True,
                          heavy_icon=vac_icon)
    else:  # comparison_payoff: 2 panel đối chiếu, banner khi chạm đất
        _draw_vacuum_comparison_stage(
            draw, box, t, t_norm, scene_idx, fonts, cards, center_label,
            payoff_revealed=bool(payoff_revealed), heavy_mode=heavy_mode)


def _draw_vacuum_comparison_stage(draw, box, t, t_norm, scene_idx, fonts,
                                  cards=None, center_label="",
                                  payoff_revealed=True, heavy_mode=None):
    """Stage vacuum-fall: 2 panel lớn, pictogram lông/búa/bi, đất rõ.

    Trái = có không khí: bi/búa chạm đất trước, lông lơ lửng đung đưa,
    mũi tên cản khí hướng lên. Phải = chân không/Mặt Trăng: lông + búa
    rơi song song cùng cao độ, chạm đất cùng lúc (banner payoff).
    Nhãn ít + lớn: 2 tiêu đề panel, 4 nhãn vật, 1 banner.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(160, dx1 - dx0), max(160, dy1 - dy0)
    gold = (250, 204, 21); cyan = (56, 189, 248); green = (52, 211, 153)
    white = (241, 245, 249); pink = (244, 114, 182)
    if heavy_mode not in ("hammer", "iron_ball", "mixed"):
        heavy_mode = vacuum_heavy_mode(
            [str(c) for c in (cards or [])] + [str(center_label or "")])
    # Plan một vật -> vật đó cả hai panel; mixed (hook bi sắt + payoff
    # búa Apollo nêu rõ) -> trái bi sắt, phải búa như cũ.
    _air_icon, _vac_icon = vacuum_heavy_pair(heavy_mode)
    air_heavy_icon = _air_icon
    air_heavy_label = VACUUM_HEAVY_LABELS[_air_icon].title()
    vac_heavy_icon = _vac_icon
    vac_heavy_label = VACUUM_HEAVY_LABELS[_vac_icon].title()
    pos = vacuum_fall_positions(t_norm)
    if not payoff_revealed:
        # Chưa tới cảnh payoff: vật phía chân không chưa chạm đất, banner
        # không lộ kết quả (lane18: banner lộ từ giây 0-8).
        pos = dict(pos,
                   vacuum_feather=min(pos["vacuum_feather"], 0.80),
                   vacuum_heavy=min(pos["vacuum_heavy"], 0.80),
                   vacuum_landed=False)
    gap = 18
    panel_w = (dw - gap) // 2
    banner_h = 92
    panel_y1 = dy1 - banner_h - 14
    panels = [
        # (x0, tiêu đề, màu, icon nặng, nhãn nặng, frac lông, frac nặng, vacuum?)
        (dx0, "CÓ KHÔNG KHÍ", cyan, air_heavy_icon, air_heavy_label,
         pos["air_feather"], pos["air_heavy"], False),
        (dx0 + panel_w + gap, "CHÂN KHÔNG · MẶT TRĂNG", gold,
         vac_heavy_icon, vac_heavy_label,
         pos["vacuum_feather"], pos["vacuum_heavy"], True),
    ]
    for (px0, title, col, heavy_icon, heavy_label,
         feather_frac, heavy_frac, is_vacuum) in panels:
        px1 = px0 + panel_w
        # Nền panel: trái trời xanh có mây, phải vũ trụ tối sao + đất Mặt Trăng.
        draw.rounded_rectangle(
            [px0, dy0, px1, panel_y1], radius=22,
            fill=(226, 232, 240) if is_vacuum else (186, 230, 253),
            outline=col, width=2)
        if is_vacuum:
            for i in range(26):
                sx = px0 + 18 + int(((i * 173) % 89) / 89 * max(40, panel_w - 36))
                sy = dy0 + 84 + int(((i * 211) % 83) / 83 * max(40, panel_y1 - dy0 - 240))
                r = 2 if i % 5 else 4
                draw.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(148, 163, 184))
        else:
            for (fx, fy, fr) in ((0.24, 0.20, 46), (0.76, 0.16, 42), (0.56, 0.34, 34)):
                ccx, ccy = px0 + int(panel_w * fx), dy0 + int((panel_y1 - dy0) * fy)
                for ox, oy, rr in ((-fr, 8, fr * 2 // 3), (0, -14, fr), (fr, 10, fr * 2 // 3)):
                    draw.ellipse([ccx + ox - rr, ccy + oy - rr * 2 // 3,
                                  ccx + ox + rr, ccy + oy + rr * 2 // 3],
                                 fill=(248, 250, 252))
        # Tiêu đề panel lớn, trọn chữ trong panel.
        t_lines, t_font = fit_text_block(draw, title, panel_w - 36,
                                         fonts["bold_sm"].size,
                                         min_size=26, max_lines=1)
        t_txt = t_lines[0] if t_lines else title
        tb = draw.textbbox((0, 0), t_txt, font=t_font)
        draw.text(((px0 + px1 - (tb[2] - tb[0])) // 2 - tb[0], dy0 + 20 - tb[1]),
                  t_txt, font=t_font, fill=(15, 42, 74))
        draw.line([(px0 + 24, dy0 + 82), (px1 - 24, dy0 + 82)],
                  fill=(220, 38, 38), width=6)
        _record_drawn_text(title)
        # Hình học rơi: điểm thả dưới nhãn vật, mặt đất rõ phía trên banner.
        ground_y = panel_y1 - 86
        top_cy = dy0 + 178
        obj = int(min(panel_w * 0.58, (ground_y - top_cy) * 0.46))
        obj = max(150, min(278, obj))
        land_cy = ground_y - obj // 2 + 10
        cols = [(px0 + int(panel_w * 0.28), "feather", "LÔNG VŨ", feather_frac),
                (px0 + int(panel_w * 0.72), heavy_icon, heavy_label.upper(), heavy_frac)]
        for (col_x, icon, label, frac) in cols:
            # Đường dẫn rơi đứt nét + vạch điểm thả cùng cao độ.
            for yy in range(top_cy, ground_y - 8, 34):
                draw.line([(col_x, yy), (col_x, min(yy + 18, ground_y - 8))],
                          fill=(100, 150, 190) if not is_vacuum else (148, 163, 184), width=4)
            cy = int(top_cy + (land_cy - top_cy) * frac)
            cx = col_x
            if icon == "feather" and not is_vacuum:
                # Lông trong không khí: đung đưa ngang + mũi tên cản hướng lên.
                cx += int(16 * math.sin(float(t) * 2.4 + int(scene_idx)))
                for ax in (max(px0 + 24, cx - int(obj * 0.42)), cx + int(obj * 0.42)):
                    _draw_arrow(draw, ax, cy + obj // 2 + 34, ax, cy + 16,
                                (220, 38, 38), width=8, head=26)
            _vacuum_pictogram(draw, icon, cx, cy, obj, t, label)
            # Bóng đổ trên mặt đất, đậm dần khi vật gần đất.
            sh_w = int(obj * (0.34 + 0.30 * frac))
            draw.ellipse([max(px0 + 8, cx - sh_w), ground_y + 12,
                          min(px1 - 8, cx + sh_w), ground_y + 34],
                         fill=(90, 130, 110))
            if frac >= 0.999:
                # Bụi chạm đất hai bên vật.
                for side in (-1, 1):
                    for i in range(3):
                        bx = max(px0 + 18, min(px1 - 18,
                                 cx + side * (obj // 2 + 8 + i * 18)))
                        by = ground_y - 6 - i * 12
                        r = 13 - i * 3
                        draw.ellipse([bx - r, by - r, bx + r, by + r],
                                     fill=(203, 213, 225))
        # Mặt đất rõ: trái cỏ/đất, phải bề mặt Mặt Trăng xám hố va chạm.
        if is_vacuum:
            draw.rounded_rectangle([px0 + 6, ground_y, px1 - 6, panel_y1 - 6],
                                   radius=16, fill=(148, 163, 184),
                                   outline=(71, 85, 105), width=3)
            for (fx, fy, fr) in ((0.14, 0.16, 24), (0.50, 0.14, 18), (0.86, 0.16, 22)):
                ccx = px0 + int(panel_w * fx)
                ccy = ground_y + int((panel_y1 - ground_y) * fy)
                draw.ellipse([ccx - fr, ccy - fr // 2, ccx + fr, ccy + fr // 2],
                             fill=(71, 85, 105), outline=(203, 213, 225), width=3)
        else:
            draw.rounded_rectangle([px0 + 6, ground_y, px1 - 6, panel_y1 - 6],
                                   radius=16, fill=(74, 160, 90),
                                   outline=(22, 101, 52), width=3)
            draw.rectangle([px0 + 6, ground_y, px1 - 6, ground_y + 18],
                           fill=(22, 130, 62))
            for i in range(11):
                gx = px0 + 34 + i * max(24, (panel_w - 68) // 10)
                draw.line([(gx, ground_y + 4), (gx + 8, ground_y - 22)],
                          fill=green, width=5)
        # Nhãn vật: pill navy chữ trắng lớn trên mặt đất (chuẩn fixture làn 7).
        for (col_x, _icon, label, _frac) in cols:
            lb = draw.textbbox((0, 0), label, font=fonts["bold_sm"])
            lw = lb[2] - lb[0]
            pill_w = lw + 36
            pill_x0 = max(px0 + 10, min(px1 - 10 - pill_w, col_x - pill_w // 2))
            pill_y0 = ground_y + 22
            draw.rounded_rectangle([pill_x0, pill_y0, pill_x0 + pill_w, pill_y0 + 56],
                                   radius=16, fill=(15, 42, 74))
            draw.text((pill_x0 + (pill_w - lw) // 2 - lb[0], pill_y0 + 10 - lb[1]),
                      label, font=fonts["bold_sm"], fill=white)
            _record_drawn_text(label.title() if label != "LÔNG VŨ" else "Lông vũ")
            _LABEL_BOXES.append((pill_x0, pill_y0, pill_x0 + pill_w, pill_y0 + 56))
    if pos["vacuum_landed"] and payoff_revealed:
        # Bùng nổ payoff toàn sân: tia + vòng sóng ở cả hai vật chân không.
        _gy = panel_y1 - 86
        for _fx in (0.28, 0.72):
            _landing_burst(draw, dx0 + panel_w + gap + int(panel_w * _fx),
                           _gy - 16, int(obj * 0.62), t)
    # Banner payoff/nhịp rơi: một dòng lớn trọn chữ dưới hai panel.
    if pos["vacuum_landed"] and payoff_revealed:
        banner, bcol = "CHẠM ĐẤT CÙNG LÚC!", white
    elif pos["progress"] <= 0.02:
        banner, bcol = "Thả cùng lúc — ai chạm đất trước?", white
    elif not payoff_revealed:
        banner, bcol = "Đang rơi — kết quả sắp lộ…", cyan
    elif pos["air_heavy_landed"]:
        banner, bcol = "Không khí cản lông vũ", cyan
    else:
        banner, bcol = "Đang rơi xuống mặt đất…", cyan
    by0 = dy1 - banner_h
    b_lines, b_font = fit_text_block(draw, banner, dw - 56,
                                     56, min_size=36, max_lines=1)
    b_txt = b_lines[0] if b_lines else banner
    bb = draw.textbbox((0, 0), b_txt, font=b_font)
    _bw = min(dw, (bb[2] - bb[0]) + 84); _bx0 = (dx0 + dx1 - _bw) // 2
    draw.rounded_rectangle([_bx0, by0, _bx0 + _bw, dy1], radius=46,
                           fill=(220, 38, 38) if (pos["vacuum_landed"] and payoff_revealed) else (15, 42, 74),
                           outline=bcol, width=4)
    draw.text(((dx0 + dx1 - (bb[2] - bb[0])) // 2 - bb[0],
               by0 + (banner_h - (bb[3] - bb[1])) // 2 - bb[1]),
              b_txt, font=b_font, fill=bcol)
    _record_drawn_text(banner)
    _LABEL_BOXES.append((dx0, by0, dx1, dy1))


# ---------------------------------------------------------------------------
# Họ goldfish-memory (cá vàng nhớ 3 giây?): primitive hình chính LỚN thắng
# node-graph chấm nhỏ. Bể cá + cá vàng cam chiếm sân khấu sáng, bong bóng
# não, lịch nhiều tháng và thí nghiệm cần gạt lấy thức ăn; mốc đối chiếu
# "3 GIÂY? SAI" vs "NHIỀU THÁNG" chữ lớn, nhãn ít.
# ---------------------------------------------------------------------------

def is_goldfish_memory_scene(diagram_type="", texts=(), primitive=""):
    """Nhận diện họ goldfish-memory; cá chung dưới băng không bị hijack."""
    if str(primitive or "") == "goldfish_memory" or str(diagram_type or "") == "goldfish_memory":
        return True
    probe = " ".join(str(t or "") for t in texts).lower()
    has_goldfish = any(k in probe for k in ("cá vàng", "ca vang", "goldfish"))
    has_memory = any(k in probe for k in (
        "trí nhớ", "tri nho", "ghi nhớ", "ghi nho", "nhớ 3", "nho 3",
        "3 giây", "3 giay", "memory", "nhiều tháng", "nhieu thang"))
    return has_goldfish and has_memory


def _goldfish_pictogram(draw, icon, cx, cy, size, t, label):
    box = (int(cx - size / 2), int(cy - size / 2),
           int(cx + size / 2), int(cy + size / 2))
    if _scene_graph is not None and _scene_graph.draw_pictogram(
            draw, icon, box, float(t), label):
        return True
    return False


def _stage_pill(draw, cx, cy, txt, fonts, fill, fg=(255, 255, 255), base=60):
    lines, fnt = fit_text_block(draw, txt, 420, base, min_size=28, max_lines=1)
    txt = lines[0] if lines else txt
    bb = draw.textbbox((0, 0), txt, font=fnt)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    pw, ph = tw + 52, th + 34
    draw.rounded_rectangle([cx - pw // 2, cy - ph // 2, cx + pw // 2, cy + ph // 2],
                           radius=ph // 2, fill=fill)
    draw.text((cx - tw // 2 - bb[0], cy - th // 2 - bb[1]), txt, font=fnt, fill=fg)
    _record_drawn_text(txt)
    _LABEL_BOXES.append((cx - pw // 2, cy - ph // 2, cx + pw // 2, cy + ph // 2))
    return pw, ph


def draw_goldfish_memory_stage(draw, box, t, t_norm, scene_idx, fonts,
                               cards=None, center_label=""):
    """Stage goldfish-memory: bể + cá vàng lớn, não, lịch, cần gạt."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(160, dx1 - dx0), max(160, dy1 - dy0)
    navy = (15, 42, 74); white = (255, 255, 255); red = (220, 38, 38)
    green = (22, 163, 74); cyan = (2, 132, 199)
    banner_h = 96
    main_y1 = dy1 - banner_h - 14
    main_h = main_y1 - dy0
    # Sân khấu sáng: gradient xanh nhạt + bong bóng nền.
    for i in range(28):
        yy0 = dy0 + int(main_h * i / 28)
        yy1 = dy0 + int(main_h * (i + 1) / 28) + 1
        draw.rectangle([dx0, yy0, dx1, yy1],
                       fill=lerp_rgb((239, 248, 255), (186, 230, 253), i / 27))
    draw.rounded_rectangle([dx0, dy0, dx1, main_y1], radius=22,
                           outline=cyan, width=4)
    for i in range(22):
        px = dx0 + 30 + int(((i * 173) % 89) / 89 * max(40, dw - 60))
        py = dy0 + 110 + int((((i * 211) % 83) / 83 + float(t) * 0.03) % 1.0
                             * max(40, main_h - 220))
        r = 4 + (i % 3) * 3
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=(147, 197, 253), width=2)
    # Mốc đối chiếu chữ lớn hai góc trên.
    _stage_pill(draw, dx0 + int(dw * 0.17), dy0 + 52, "3 GIÂY? SAI",
                fonts, red)
    _stage_pill(draw, dx0 + int(dw * 0.83), dy0 + 52, "NHIỀU THÁNG",
                fonts, green)
    # --- Bể cá lớn bên trái-trung tâm ---
    bcx = dx0 + int(dw * 0.35)
    bcy = dy0 + int(main_h * 0.57)
    brx = int(dw * 0.315)
    bry = int(main_h * 0.355)
    # Mặt bàn + bóng bể.
    draw.ellipse([bcx - brx, bcy + bry - 18, bcx + brx, bcy + bry + 42],
                 fill=(147, 197, 253))
    draw.rectangle([dx0 + 18, bcy + bry + 26, dx0 + int(dw * 0.68), main_y1 - 14],
                   fill=(180, 120, 60))
    draw.rectangle([dx0 + 18, bcy + bry + 26, dx0 + int(dw * 0.68), bcy + bry + 44],
                   fill=(146, 90, 40))
    # Nước + kính bể.
    draw.ellipse([bcx - brx, bcy - bry, bcx + brx, bcy + bry],
                 fill=(165, 220, 252))
    draw.pieslice([bcx - brx, bcy - bry, bcx + brx, bcy + bry],
                  12, 168, fill=(96, 190, 245))
    # Rong + sỏi màu + đĩa màu (ghi nhớ màu sắc).
    for fx, hgt in ((-0.78, 0.95), (-0.60, 0.70), (0.66, 0.88), (0.82, 0.62)):
        pts = [(bcx + fx * brx + 10 * math.sin(float(t) * 1.8 + k + fx * 5),
                bcy + bry * 0.82 - k * hgt * bry / 4) for k in range(5)]
        draw.line(pts, fill=(22, 163, 74), width=11)
    for i in range(11):
        px = bcx - brx * 0.52 + i * brx * 0.104
        py = bcy + bry * 0.78 - (14 if i % 2 else 0)
        draw.ellipse([px - 24, py - 15, px + 24, py + 15],
                     fill=((251, 191, 36), (244, 114, 182), (148, 163, 184))[i % 3],
                     outline=(71, 85, 105), width=2)
    for i, col in enumerate(((220, 38, 38), (250, 204, 21), (37, 99, 235))):
        px = bcx - brx * 0.68 + i * 58
        py = bcy + bry * 0.42 + int(8 * math.sin(float(t) * 2 + i))
        draw.ellipse([px - 24, py - 24, px + 24, py + 24],
                     fill=col, outline=white, width=4)
    # Cá vàng HERO trong bể.
    fish_size = int(min(brx * 1.62, bry * 1.42))
    swim = int(16 * math.sin(float(t) * 0.9))
    if not _goldfish_pictogram(draw, "goldfish", bcx + swim, bcy + 8,
                               fish_size, t, "cá vàng"):
        _draw_fish(draw, bcx, bcy, fish_size // 3, (249, 115, 22), flip=-1)
    # Bong bóng từ miệng cá.
    for i in range(5):
        f = ((float(t) * 0.28 + i * 0.21) % 1.0)
        px = bcx - brx * 0.62 + 12 * math.sin(float(t) * 2.2 + i)
        py = bcy - 30 - f * bry * 0.85
        r = 7 + (i % 3) * 4
        draw.ellipse([px - r, py - r, px + r, py + r],
                     outline=(224, 242, 254), width=3)
    # Viền kính + miệng bể + vệt sáng (vẽ sau cá để cá ở trong kính).
    draw.ellipse([bcx - brx, bcy - bry, bcx + brx, bcy + bry],
                 outline=cyan, width=7)
    draw.ellipse([bcx - brx * 0.36, bcy - bry - 16, bcx + brx * 0.36, bcy - bry + 20],
                 fill=(186, 230, 253), outline=cyan, width=6)
    draw.arc([bcx - brx * 0.88, bcy - bry * 0.80, bcx + brx * 0.25, bcy + bry * 0.75],
             105, 172, fill=white, width=9)
    # Bong bóng suy nghĩ chứa não phía trên đầu cá.
    nbx, nby, nbr = bcx + int(brx * 0.22), dy0 + 158, 76
    for ox, oy, rr in ((-62, 18, 52), (0, -26, 68), (62, 16, 54), (0, 34, 62)):
        draw.ellipse([nbx + ox - rr, nby + oy - rr, nbx + ox + rr, nby + oy + rr],
                     fill=white, outline=(147, 197, 253), width=3)
    _goldfish_pictogram(draw, "brain", nbx, nby, 126, t, "não cá")
    for i, (ox, oy, rr) in enumerate(((-96, 104, 17), (-150, 150, 12))):
        draw.ellipse([nbx + ox - rr, nby + oy - rr, nbx + ox + rr, nby + oy + rr],
                     fill=white, outline=(147, 197, 253), width=3)
    # --- Cột phải: lịch nhiều tháng + thí nghiệm cần gạt ---
    rcx = dx0 + int(dw * 0.835)
    cal_size = int(min(dw * 0.27, main_h * 0.34))
    cal_cy = dy0 + 118 + cal_size // 2
    _goldfish_pictogram(draw, "calendar", rcx, cal_cy, cal_size, t, "lịch")
    # Panel cần gạt.
    px0, px1 = dx0 + int(dw * 0.695), dx1 - 22
    py0 = cal_cy + cal_size // 2 + 26
    py1 = main_y1 - 22
    draw.rounded_rectangle([px0, py0, px1, py1], radius=20,
                           fill=white, outline=cyan, width=4)
    # Đồng hồ đúng giờ phía trên cần gạt (cá học giờ cố định).
    clock_size = int(min(px1 - px0 - 70, (py1 - py0) * 0.34))
    if clock_size >= 90:
        _goldfish_pictogram(draw, "clock", (px0 + px1) // 2,
                            py0 + clock_size // 2 + 18, clock_size, t, "đồng hồ")
    # Cần gạt: đế, trụ, tay cần nhún theo chu kỳ, nút đỏ cá ấn.
    press = 0.5 + 0.5 * math.sin(float(t) * 2.4)
    base_y = py1 - 118
    draw.rounded_rectangle([px0 + 26, base_y, px1 - 26, base_y + 34],
                           radius=10, fill=(71, 85, 105))
    pivot = (px0 + int((px1 - px0) * 0.62), base_y - 66)
    draw.polygon([(pivot[0] - 20, base_y), (pivot[0] + 20, base_y), pivot],
                 fill=(100, 116, 139))
    tip = (px0 + 44, pivot[1] - 26 + int(30 * press))
    draw.line([tip, (px1 - 40, pivot[1] + 34 - int(18 * press))],
              fill=navy, width=13)
    draw.ellipse([tip[0] - 27, tip[1] - 27, tip[0] + 27, tip[1] + 27],
                 fill=red, outline=navy, width=4)
    draw.ellipse([pivot[0] - 13, pivot[1] - 13, pivot[0] + 13, pivot[1] + 13],
                 fill=(250, 204, 21), outline=navy, width=3)
    # Viên thức ăn rơi xuống chén khi cần được ấn.
    drop_f = (float(t) * 0.45) % 1.0
    fx = px1 - 62
    fy = py0 + 58 + int(drop_f * max(30, base_y - py0 - 120))
    draw.ellipse([fx - 15, fy - 15, fx + 15, fy + 15],
                 fill=(180, 110, 50), outline=(120, 72, 20), width=3)
    draw.pieslice([fx - 42, base_y - 30, fx + 42, base_y + 34],
                  0, 180, fill=(37, 99, 235), outline=navy, width=3)
    # Nhãn thí nghiệm lớn trong panel.
    lab_lines, lab_font = fit_text_block(
        draw, "Ấn cần: có thức ăn", px1 - px0 - 36,
        fonts["bold_sm"].size, min_size=26, max_lines=2)
    ly = py1 - 76
    for ln in lab_lines:
        bb = draw.textbbox((0, 0), ln, font=lab_font)
        draw.text(((px0 + px1 - (bb[2] - bb[0])) // 2 - bb[0], ly - bb[1]),
                  ln, font=lab_font, fill=navy)
        ly += int(lab_font.size * 1.22)
    _record_drawn_text("Ấn cần: có thức ăn")
    _LABEL_BOXES.append((px0, py1 - 82, px1, py1 - 6))
    # Vòng nhấn theo nhịp: 3 giây -> cần gạt -> lịch.
    tn = max(0.0, min(1.0, float(t_norm)))
    if tn < 0.34:
        hx, hy, hr = dx0 + int(dw * 0.17), dy0 + 52, int(dw * 0.155)
        draw.rounded_rectangle([hx - hr, hy - 48, hx + hr, hy + 48],
                               radius=48, outline=red, width=6)
    elif tn < 0.67:
        draw.rounded_rectangle([px0 - 6, py0 - 6, px1 + 6, py1 + 6],
                               radius=24, outline=(250, 204, 21), width=7)
    else:
        draw.rounded_rectangle(
            [rcx - cal_size // 2 - 8, cal_cy - cal_size // 2 - 8,
             rcx + cal_size // 2 + 8, cal_cy + cal_size // 2 + 8],
            radius=24, outline=green, width=7)
    # Banner payoff một dòng lớn trọn chữ.
    banner = "Không phải 3 giây — nhớ nhiều tháng!"
    by0 = dy1 - banner_h
    b_lines, b_font = fit_text_block(draw, banner, dw - 56,
                                     52, min_size=34, max_lines=1)
    b_txt = b_lines[0] if b_lines else banner
    bb = draw.textbbox((0, 0), b_txt, font=b_font)
    _bw = min(dw, (bb[2] - bb[0]) + 84); _bx0 = (dx0 + dx1 - _bw) // 2
    draw.rounded_rectangle([_bx0, by0, _bx0 + _bw, dy1], radius=48,
                           fill=navy, outline=(250, 204, 21), width=4)
    draw.text(((dx0 + dx1 - (bb[2] - bb[0])) // 2 - bb[0],
               by0 + (banner_h - (bb[3] - bb[1])) // 2 - bb[1]),
              b_txt, font=b_font, fill=white)
    _record_drawn_text(banner)
    _LABEL_BOXES.append((dx0, by0, dx1, dy1))


# ---------------------------------------------------------------------------
# Họ băng nổi (Vì sao băng nổi?): sân hồ sáng pictogram băng/cá/hồ LỚN
# thắng graph chấm molecular_lattice nền tối chữ dày của artifact bệnh.
# Mặt cắt hồ: trời sáng, cục băng lớn trên mặt nước, lớp băng, cá lớn
# bơi trong nước lỏng phía dưới; mạng hydro chỉ inset phân tử thưa lớn.
# ---------------------------------------------------------------------------

def is_ice_floats_scene(diagram_type="", texts=(), primitive=""):
    """Nhận diện họ băng nổi; cá vàng/trí nhớ và sao băng không bị hijack."""
    if str(primitive or "") == "ice_floats" or str(diagram_type or "") == "ice_floats":
        return True
    probe = " ".join(str(t or "") for t in texts).lower()
    if "cá vàng" in probe and any(k in probe for k in ("trí nhớ", "3 giây", "nhiều tháng")):
        return False
    has_ice = any(k in probe for k in (
        "băng nổi", "cục băng", "lớp băng", "mật độ băng", "ice floats"))
    has_context = any(k in probe for k in (
        "nước", "mặt hồ", "hồ", "mật độ", "liên kết hydro", "đông đặc",
        "cá dưới"))
    hydro = "liên kết hydro" in probe and any(
        k in probe for k in ("băng", "đông", "mật độ", "thể tích"))
    return (has_ice and has_context) or hydro


# Bố cục băng nổi theo giai đoạn cảnh (làn B, artifact a204c4: cùng
# một sân hồ lặp 42s, số mật độ lộ từ ~14s qua headline/footer/caption
# curated, board xanh bão hòa bị QA bắt VISUAL_PLACEHOLDER_MOSAIC).
# Thứ tự: toàn cảnh hồ -> cận cục băng -> mặt cắt phần chìm -> mạng
# hydro -> cá dưới băng -> so mật độ (che số) -> payoff số -> kết luận.
# Số 0,917/1,000 chỉ hiện từ mốc payoff (payoffGateSec), không suy từ
# cards curated mang số sẵn.
ICE_STAGE_SETUP = (
    "lake_wide", "ice_closeup", "submerged_section", "hydrogen_network",
    "fish_under_ice", "density_teaser",
)
ICE_STAGE_HEADLINES = {
    "lake_wide": ("VÌ SAO", "BĂNG NỔI?"),
    "ice_closeup": ("ĐÁ VIÊN", "KHÔNG CHÌM?"),
    "submerged_section": ("SOI PHẦN", "DƯỚI MẶT NƯỚC"),
    "hydrogen_network": ("MẠNG HYDRO", "GIỮ PHÂN TỬ XA"),
    "fish_under_ice": ("CÁ VẪN BƠI", "DƯỚI LỚP BĂNG"),
    "density_teaser": ("BĂNG HAY NƯỚC", "NHẸ HƠN?"),
    "density_payoff": ("BĂNG NHẸ HƠN", "NƯỚC LỎNG!"),
    "conclusion": ("HỒ ĐÓNG BĂNG", "TỪ MẶT TRƯỚC"),
}
ICE_STAGE_PILLS = {
    "lake_wide": ("CÂU HỎI", "Vì sao băng nổi?"),
    "ice_closeup": ("QUAN SÁT", "Đá viên trên mặt nước"),
    "submerged_section": ("MẶT CẮT", "Phần chìm dưới nước"),
    "hydrogen_network": ("CƠ CHẾ", "Khoảng trống lớn"),
    "fish_under_ice": ("DƯỚI BĂNG", "Nước vẫn còn lỏng"),
    "density_teaser": ("SO MẬT ĐỘ", "Đoán trước đáp án"),
    "density_payoff": ("MẬT ĐỘ", "0,917 < 1,000 g/cm³"),
    "conclusion": ("GHI NHỚ", "Cá sống dưới lớp băng"),
}
ICE_STAGE_BANNERS = {
    "lake_wide": "Vì sao băng không chìm?",
    "ice_closeup": "Rắn thường chìm, băng thì nổi",
    "submerged_section": "Phần lớn cục băng nằm dưới nước",
    "hydrogen_network": "Phân tử xếp thưa",
    "fish_under_ice": "Cá sống dưới lớp băng",
    "density_teaser": "Mật độ nào nhỏ hơn?",
    "density_payoff": "Băng 0,917 < nước 1,000 g/cm³",
    "conclusion": "Lớp băng giữ nước lỏng bên dưới",
}
_ICE_DENSITY_LEAK = ("0,917", "0.917", "1,000", "1.000", "0,92", "ρ_băng",
                     "ρ băng", "mật độ giảm", "nhẹ hơn nước lỏng!")


def ice_stage_for_scene(scene_idx, total_scenes=None, payoff_scene_idx=None):
    """Giai đoạn bố cục băng nổi theo vị trí so với scene payoff."""
    idx = max(0, int(scene_idx or 0))
    if payoff_scene_idx is not None:
        payoff_idx = max(0, int(payoff_scene_idx))
        if idx == payoff_idx:
            return "density_payoff"
        if idx > payoff_idx:
            return "conclusion"
        if idx < len(ICE_STAGE_SETUP):
            return ICE_STAGE_SETUP[idx]
        # Thân bài dài hơn bảng setup: vòng đào sâu không quay lại
        # toàn cảnh mở đầu, giữ các cảnh cơ chế/so sánh.
        cycle = ICE_STAGE_SETUP[2:]
        return cycle[(idx - 2) % len(cycle)]
    order = ICE_STAGE_SETUP + ("density_payoff", "conclusion")
    return order[min(idx, len(order) - 1)]


def is_ice_density_leak_text(txt):
    probe = " ".join(str(txt or "").lower().split())
    return any(p in probe for p in _ICE_DENSITY_LEAK)


def draw_ice_floats_stage(draw, box, t, t_norm, scene_idx, fonts,
                          cards=None, center_label="", stage=None,
                          payoff_revealed=None):
    """Stage băng nổi theo giai đoạn: mỗi scene một bố cục, ít chữ to.

    Palette nhạt (chênh kênh màu vùng lớn < ~60) để board sáng không
    bị QA bão hòa bắt mosaic; điểm nhấn bão hòa chỉ ở pictogram/pill
    diện tích nhỏ.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(160, dx1 - dx0), max(160, dy1 - dy0)
    navy = (15, 42, 74); white = (255, 255, 255)
    cyan = (38, 110, 160); green = (46, 125, 85); orange = (190, 110, 60)
    probe = " ".join(str(c or "") for c in (cards or [])).lower()
    probe += " " + str(center_label or "").lower()
    if stage not in ICE_STAGE_HEADLINES:
        # Gọi trực tiếp (fixture cũ): suy stage từ probe, payoff chỉ
        # khi caller không truyền stage/gate; đường render thật luôn
        # truyền cả hai nên cards curated mang số không lộ sớm.
        if payoff_revealed or "0,917" in probe or "0.917" in probe:
            stage = "density_payoff"
        elif any(k in probe for k in ("liên kết hydro", "mạng", "phân tử",
                                      "khoảng trống")):
            stage = "hydrogen_network"
        elif any(k in probe for k in ("cách nhiệt", "cá sống", "cá dưới",
                                      "đáy hồ")):
            stage = "fish_under_ice"
        elif any(k in probe for k in ("chất rắn", "ngoại lệ", "chìm")):
            stage = "ice_closeup"
        else:
            stage = "lake_wide"
    revealed = bool(payoff_revealed) if payoff_revealed is not None \
        else stage in ("density_payoff", "conclusion")
    show_numbers = revealed and stage in ("density_payoff", "conclusion")
    banner_h = 96
    main_y1 = dy1 - banner_h - 14
    main_h = main_y1 - dy0
    # Trời sáng nhạt gradient + mây/mặt trời pictogram (không ở cảnh
    # mạng hydro/so mật độ, nơi panel/cột số là chủ thể).
    for i in range(28):
        yy0 = dy0 + int(main_h * i / 28)
        yy1 = dy0 + int(main_h * (i + 1) / 28) + 1
        draw.rectangle([dx0, yy0, dx1, yy1],
                       fill=lerp_rgb((244, 249, 252), (216, 234, 245), i / 27))
    hydro_focus = stage == "hydrogen_network"
    density_focus = stage in ("density_teaser", "density_payoff")
    if stage in ("lake_wide", "conclusion"):
        _drift = int(52 * math.sin(float(t) * 0.5))
        _goldfish_pictogram(draw, "cloud", dx0 + int(dw * 0.20) + _drift,
                            dy0 + 215 + int(10 * math.sin(float(t) * 0.9)), 230, t, "mây")
        _goldfish_pictogram(draw, "cloud", dx0 + int(dw * 0.58) - _drift,
                            dy0 + 165, 170, t, "mây")
        _goldfish_pictogram(draw, "sun", dx1 - 128, dy0 + 150,
                            210 + int(14 * math.sin(float(t) * 2.4)), t,
                            "mặt trời")
    # Pill chữ lớn ít chữ theo giai đoạn (không lặp BĂNG NỔI/CÁ DƯỚI
    # BĂNG mọi scene như artifact bệnh).
    left_pill, right_pill = {
        "lake_wide": ("BĂNG NỔI", "CÁ DƯỚI BĂNG"),
        "ice_closeup": ("CẬN CẢNH", "ĐÁ VIÊN NỔI"),
        "submerged_section": ("TRÊN MẶT NƯỚC", "PHẦN CHÌM"),
        "hydrogen_network": ("MẠNG HYDRO", "KHOẢNG TRỐNG"),
        "fish_under_ice": ("LỚP BĂNG", "CÁ DƯỚI BĂNG"),
        "density_teaser": ("BĂNG ?", "NƯỚC ?"),
        "density_payoff": ("BĂNG NHẸ HƠN", "NƯỚC LỎNG"),
        "conclusion": ("MẶT HỒ ĐÓNG BĂNG", "NƯỚC LỎNG DƯỚI"),
    }[stage]
    _stage_pill(draw, dx0 + int(dw * 0.24), dy0 + 52, left_pill, fonts, cyan)
    _stage_pill(draw, dx0 + int(dw * 0.76), dy0 + 52, right_pill, fonts,
                orange if stage == "ice_closeup" else green)
    # Mặt nước đổi cao độ theo bố cục: cận cảnh/mạng/so số hạ mặt nước
    # cho chủ thể lớn; cá/kết luận nâng mặt nước cho vùng dưới băng.
    water_frac = {
        "lake_wide": 0.42, "ice_closeup": 0.56, "submerged_section": 0.36,
        "hydrogen_network": 0.72, "fish_under_ice": 0.30,
        "density_teaser": 0.66, "density_payoff": 0.66, "conclusion": 0.34,
    }[stage]
    water_y = dy0 + int(main_h * water_frac)
    for i in range(20):
        yy0 = water_y + int((main_y1 - water_y) * i / 20)
        yy1 = water_y + int((main_y1 - water_y) * (i + 1) / 20) + 1
        draw.rectangle([dx0, yy0, dx1, yy1],
                       fill=lerp_rgb((202, 228, 241), (176, 210, 233), i / 19))
    # Sóng mặt nước nhạt (không vệt bão hòa phủ kín board).
    for row, fy in enumerate((0.12, 0.42, 0.72)):
        yy = water_y + int((main_y1 - water_y) * fy)
        pts = [(dx0 + 24 + k * 56,
                yy + int(11 * math.sin(float(t) * 2.6 + k * 0.9 + row)))
               for k in range(max(4, (dw - 48) // 56))]
        draw.line(pts, fill=(232, 244, 250), width=5)
    # Bong bóng + tia sáng xuyên nước chuyển động liên tục mọi cảnh.
    for i in range(30):
        _bx = dx0 + 36 + int((((i * 173) % 97) / 97) * max(40, dw - 72))
        _bf = ((float(t) * (0.10 + 0.03 * (i % 3)) + i * 0.137) % 1.0)
        _by = main_y1 - 24 - int(_bf * max(60, main_y1 - water_y - 60))
        _br = 5 + (i % 4) * 3
        draw.ellipse([_bx - _br, _by - _br, _bx + _br, _by + _br],
                     outline=(255, 255, 255), width=3)
    for i in range(5):
        _lx = dx0 + int(dw * (0.12 + 0.20 * i)) + int(36 * math.sin(float(t) * 0.7 + i))
        draw.line([(_lx, water_y + 8), (_lx - 90, main_y1 - 20)],
                  fill=(226, 242, 250), width=6)
    bob = int(30 * math.sin(float(t) * 2.6))
    swim = int(84 * math.sin(float(t) * 1.25))

    def ice_sheet(thick_frac=0.085):
        sheet_h = int(main_h * thick_frac)
        sheet_pts = [(dx0, water_y - sheet_h), (dx1, water_y - sheet_h),
                     (dx1, water_y + 8)]
        for k in range(10, -1, -1):
            sheet_pts.append((dx0 + int(dw * k / 10),
                              water_y + 8 + (16 if k % 2 else 2)))
        draw.polygon(sheet_pts, fill=(226, 239, 247), outline=(150, 190, 214), width=4)
        for fx in (0.18, 0.42, 0.66, 0.86):
            x = dx0 + int(dw * fx)
            draw.line([(x, water_y - sheet_h + 10), (x + 42, water_y - 8)],
                      fill=(190, 216, 232), width=5)

    def ice_cube(cx, cy, size, ripple=True):
        """Khối băng đặc cabinet-projection: mặt trước vuông lệch trái,
        mặt trên sáng, mặt bên hẹp phải. Không cạnh đứng giữa đối xứng
        (hình cũ đọc thành quyển sách mở). Phần dưới mặt nước vẽ lại
        màu xanh mờ bằng cắt đa giác tại water_y."""
        if ripple:
            draw.ellipse([cx - size // 2, water_y - 14,
                          cx + size // 2, water_y + 30],
                         fill=(214, 233, 244))
        w = int(size * 0.72); h = int(size * 0.72)
        dx = int(size * 0.24); dy = -int(size * 0.20)
        x0 = cx - int(size * 0.46); y0 = cy - int(size * 0.34)
        x1, y1 = x0 + w, y0 + h
        front = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        top = [(x0, y0), (x0 + dx, y0 + dy), (x1 + dx, y0 + dy), (x1, y0)]
        side = [(x1, y0), (x1 + dx, y0 + dy), (x1 + dx, y1 + dy), (x1, y1)]
        faces = [(side, (148, 196, 226), (140, 190, 224)),
                 (top, (240, 250, 255), (205, 232, 248)),
                 (front, (178, 218, 244), (150, 200, 230))]

        def clip_y(poly, keep_above):
            out = []
            for i in range(len(poly)):
                cur, prv = poly[i], poly[i - 1]
                cur_in = cur[1] <= water_y if keep_above else cur[1] >= water_y
                prv_in = prv[1] <= water_y if keep_above else prv[1] >= water_y
                if cur_in != prv_in:
                    f = (water_y - prv[1]) / max(1.0, cur[1] - prv[1])
                    out.append((prv[0] + (cur[0] - prv[0]) * f, water_y))
                if cur_in:
                    out.append(cur)
            return out

        edge = (38, 110, 160)
        for poly, above_col, below_col in faces:
            for keep_above, col in ((True, above_col), (False, below_col)):
                part = clip_y(poly, keep_above)
                if len(part) >= 3:
                    draw.polygon(part, fill=col)
        for poly, _, _ in faces:
            draw.line(poly + [poly[0]], fill=edge, width=max(3, size // 90),
                      joint="curve")
        # Vết nứt + bọt khí trong băng, lệch bất đối xứng.
        crack = [(x0 + w * 0.22, y0 + h * 0.18), (x0 + w * 0.38, y0 + h * 0.40),
                 (x0 + w * 0.30, y0 + h * 0.62), (x0 + w * 0.48, y0 + h * 0.82)]
        draw.line(crack, fill=(240, 250, 255), width=max(3, size // 110))
        draw.line([(x0 + w * 0.38, y0 + h * 0.40), (x0 + w * 0.62, y0 + h * 0.34)],
                  fill=(240, 250, 255), width=max(2, size // 140))
        for fx, fy, r in ((0.68, 0.24, 0.035), (0.78, 0.52, 0.028),
                          (0.58, 0.74, 0.032), (0.24, 0.86, 0.024)):
            bx, by, br = x0 + w * fx, y0 + h * fy, max(3, int(size * r))
            draw.ellipse([bx - br, by - br, bx + br, by + br],
                         outline=(245, 252, 255), width=max(2, size // 160))
        # Ánh sáng mặt trên.
        draw.line([(x0 + w * 0.14, y0 - 4), (x0 + dx + w * 0.30, y0 + dy + 6)],
                  fill=white, width=max(4, size // 70))

    def big_fish(cx, cy, size):
        cy = cy + int(14 * math.sin(float(t) * 2.1))
        draw.ellipse([cx - size // 2, cy - int(size * 0.34),
                      cx + size // 2, cy + int(size * 0.34)],
                     fill=(230, 242, 248))
        # Cá hero chi tiết (vảy/vây/đuôi vẫy) từ pictogram_library,
        # không cá generic scene-graph.
        _fbox = (int(cx - size / 2), int(cy - size / 2),
                 int(cx + size / 2), int(cy + size / 2))
        _ok = (_pictogram_extra is not None and
               _pictogram_extra.draw_extra_pictogram(draw, "fish", _fbox, float(t), "cá"))
        if not _ok and not _goldfish_pictogram(draw, "fish", cx, cy, size, t, "cá"):
            _draw_fish(draw, cx, cy, size // 3, orange, flip=-1)
        for i in range(5):
            f = ((float(t) * 0.24 + i * 0.19) % 1.0)
            px = cx - int(size * 0.42) + int(12 * math.sin(float(t) * 2 + i))
            py = cy - 30 - f * max(60, cy - water_y - 40)
            r = 8 + (i % 3) * 4
            draw.ellipse([px - r, py - r, px + r, py + r],
                         outline=white, width=3)

    def lake_floor():
        for fx, hgt in ((0.08, 0.34), (0.14, 0.24), (0.90, 0.30), (0.95, 0.20)):
            bx = dx0 + int(dw * fx)
            pts = [(bx + int(10 * math.sin(float(t) * 1.8 + k + fx * 9)),
                    main_y1 - 12 - k * int((main_y1 - water_y) * hgt / 4))
                   for k in range(5)]
            draw.line(pts, fill=(96, 150, 112), width=11)
        for i in range(9):
            px = dx0 + 50 + i * int((dw - 100) / 8)
            py = main_y1 - 26 - (14 if i % 2 else 0)
            draw.ellipse([px - 30, py - 17, px + 30, py + 17],
                         fill=((216, 192, 140), (168, 178, 190),
                               (206, 168, 188))[i % 3],
                         outline=(110, 122, 134), width=2)

    if stage == "lake_wide":
        # Toàn cảnh: lớp băng + cục băng trái, cá phải, đáy hồ.
        ice_sheet()
        size = int(min(dw * 0.50, main_h * 0.48))
        ice_cube(dx0 + int(dw * 0.28), water_y - int(size * 0.30) + bob, size)
        small = int(size * 0.40)
        ice_cube(dx0 + int(dw * 0.84),
                 water_y - int(small * 0.28) - bob, small)
        fsize = int(min(dw * 0.58, main_h * 0.44))
        big_fish(dx0 + int(dw * 0.62) + swim,
                 water_y + int((main_y1 - water_y) * 0.52), fsize)
        lake_floor()
    elif stage == "ice_closeup":
        # Cận cục băng: một khối thật lớn giữa khung + vòng soi, gợn sóng.
        for rr in (0.30, 0.40, 0.50):
            rw = int(dw * rr)
            draw.arc([dx0 + dw // 2 - rw, water_y - 46,
                      dx0 + dw // 2 + rw, water_y + 76],
                     8, 172, fill=white, width=6)
        size = int(min(dw * 0.72, main_h * 0.62))
        ice_cube(dx0 + dw // 2, water_y - int(size * 0.34) + bob, size)
        ring = int(size * 0.58)
        rcx, rcy = dx0 + dw // 2, water_y - int(size * 0.34) + bob
        draw.ellipse([rcx - ring, rcy - ring, rcx + ring, rcy + ring],
                     outline=orange, width=9)
        draw.line([(rcx + int(ring * 0.72), rcy + int(ring * 0.72)),
                   (rcx + int(ring * 1.18), rcy + int(ring * 1.18))],
                  fill=orange, width=16)
    elif stage == "submerged_section":
        # Mặt cắt: khối băng lớn cắt qua đường mặt nước đứt nét, phần
        # chìm chiếm đa số chiều cao khối (định tính, chưa lộ tỉ số).
        size = int(min(dw * 0.62, main_h * 0.78))
        cx = dx0 + dw // 2
        # Tâm khối dưới mặt nước: chỉ chỏm nhỏ nhô lên.
        cy = water_y + int(size * 0.10) + bob // 2
        ice_cube(cx, cy, size)
        for x in range(dx0 + 24, dx1 - 24, 56):
            draw.line([(x, water_y), (min(x + 34, dx1 - 24), water_y)],
                      fill=cyan, width=7)
        # Ngoặc đo hai phần ở mép phải khối băng.
        bx = cx + int(size * 0.46)
        top_y, bot_y = cy - int(size * 0.54), cy + int(size * 0.38)
        draw.line([(bx, top_y), (bx, water_y)], fill=orange, width=8)
        draw.line([(bx - 18, top_y), (bx + 18, top_y)], fill=orange, width=8)
        draw.line([(bx, water_y), (bx, bot_y)], fill=cyan, width=8)
        draw.line([(bx - 18, bot_y), (bx + 18, bot_y)], fill=cyan, width=8)
        lake_floor()
    elif stage == "hydrogen_network":
        # Mạng hydro là chủ thể: panel lớn gần hết khung, phân tử thưa
        # thật lớn + khoảng trống rõ; cục băng nhỏ neo ở đáy panel.
        px0, py0 = dx0 + 36, dy0 + 104
        px1, py1 = dx1 - 36, water_y - 24
        draw.rounded_rectangle([px0, py0, px1, py1], radius=26,
                               fill=white, outline=cyan, width=5)
        nodes = [(0.20, 0.26), (0.50, 0.16), (0.80, 0.28),
                 (0.32, 0.66), (0.64, 0.60), (0.86, 0.78), (0.14, 0.84)]
        pts = [(px0 + int((px1 - px0) * fx) + int(13 * math.sin(float(t) * 2.3 + i * 1.9)),
                py0 + int((py1 - py0) * fy) + int(13 * math.cos(float(t) * 2.0 + i * 2.4)))
               for i, (fx, fy) in enumerate(nodes)]
        for a, b in ((0, 1), (1, 2), (0, 3), (1, 4), (2, 5),
                     (3, 4), (4, 5), (3, 6)):
            draw.line([pts[a], pts[b]], fill=(168, 206, 228), width=10)
        for _ni, (x, y) in enumerate(pts):
            _nr = 52 + int(8 * math.sin(float(t) * 3.0 + _ni * 1.4))
            draw.ellipse([x - _nr, y - _nr, x + _nr, y + _nr],
                         fill=(120, 178, 214), outline=white, width=6)
            draw.ellipse([x - 19, y - 19, x + 19, y + 19], fill=white)
            # H vệ tinh quay quanh O: mạng sống, không sơ đồ tĩnh.
            for _hi in range(2):
                _ha = float(t) * 2.2 + _ni + _hi * math.pi
                _hx, _hy = x + int(math.cos(_ha) * 74), y + int(math.sin(_ha) * 74)
                draw.line([(x, y), (_hx, _hy)], fill=(168, 206, 228), width=6)
                draw.ellipse([_hx - 17, _hy - 17, _hx + 17, _hy + 17],
                             fill=white, outline=cyan, width=4)
        # Cục băng nhỏ trong góc panel: chủ thể của mạng là băng.
        ice_cube(px0 + 96, py1 - 88, 150, ripple=False)
        fsize = int(min(dw * 0.34, main_h * 0.24))
        big_fish(dx0 + int(dw * 0.68) + swim,
                 water_y + int((main_y1 - water_y) * 0.55), fsize)
    elif stage == "fish_under_ice":
        # Dưới lớp băng: mặt nước cao, cá chiếm gần hết vùng nước lỏng.
        ice_sheet(0.11)
        size = int(min(dw * 0.34, main_h * 0.30))
        ice_cube(dx0 + int(dw * 0.22), water_y - int(size * 0.30) + bob, size)
        fsize = int(min(dw * 0.76, main_h * 0.58))
        big_fish(dx0 + int(dw * 0.56) + swim,
                 water_y + int((main_y1 - water_y) * 0.48), fsize)
        _goldfish_pictogram(
            draw, "fish", dx0 + int(dw * 0.18),
            water_y + int((main_y1 - water_y) * 0.78),
            int(fsize * 0.42), t, "cá")
        lake_floor()
    elif density_focus:
        # So mật độ: hai cột băng/nước. Teaser che số bằng "?" và cột
        # bằng nhau; payoff mới hiện số + cột băng thấp hơn rõ.
        base_y = water_y - 12
        col_w = int(dw * 0.30)
        max_h = int(main_h * 0.42)
        grow = 0.35 + 0.65 * min(1.0, max(0.0, float(t_norm)) * 1.6)
        ice_h = int(max_h * (0.917 if show_numbers else 1.0) * grow)
        water_h = int(max_h * grow)
        _count = ease_out_cubic(min(1.0, float(t_norm) * 1.8)) if show_numbers else 0.0
        for cx_frac, col_h, fill, label in (
                (0.28, ice_h, (196, 224, 240),
                 ("%.3f" % (0.917 * _count)).replace(".", ",") if show_numbers else "?"),
                (0.72, water_h, (150, 196, 226),
                 ("%.3f" % (1.000 * _count)).replace(".", ",") if show_numbers else "?")):
            cx = dx0 + int(dw * cx_frac)
            draw.rounded_rectangle(
                [cx - col_w // 2, base_y - col_h, cx + col_w // 2, base_y],
                radius=18, fill=fill, outline=cyan, width=5)
            lines, fnt = fit_text_block(draw, label, col_w + 70,
                                        92, min_size=48, max_lines=1)
            txt = lines[0] if lines else label
            bb = draw.textbbox((0, 0), txt, font=fnt)
            # Teaser: "?" lớn trong cột; payoff: số trên cột, dưới pill.
            label_y = (base_y - col_h + 26 if not show_numbers
                       else base_y - col_h - 118)
            draw.text((cx - (bb[2] - bb[0]) // 2 - bb[0],
                       label_y - bb[1]),
                      txt, font=fnt, fill=navy)
            if not show_numbers:
                _record_drawn_text(label)
        # Pictogram trong cột: băng trái, sóng nước phải.
        ice_cube(dx0 + int(dw * 0.28), base_y - int(max_h * 0.42),
                 int(col_w * 0.72), ripple=False)
        for wy in (0.30, 0.52, 0.74):
            yy = base_y - int(max_h * wy)
            pts = [(dx0 + int(dw * 0.72) - col_w // 2 + 36 + k * 44,
                    yy + int(6 * math.sin(float(t) * 2 + k)))
                   for k in range(max(3, (col_w - 72) // 44))]
            draw.line(pts, fill=white, width=7)
        if show_numbers:
            _record_drawn_text("0,917")
            _record_drawn_text("1,000")
            # "<" khổng lồ nảy pop + tia payoff giữa hai cột.
            mx, my = dx0 + dw // 2, base_y - int(max_h * 0.55)
            _pop = 0.7 + 0.3 * ease_out_cubic(min(1.0, float(t_norm) * 2.0)) \
                + 0.06 * math.sin(float(t) * 4.0)
            _s = int(86 * _pop)
            for i in range(12):
                _ang = i * math.pi / 6 + float(t) * 0.6
                draw.line([(mx + int(math.cos(_ang) * _s * 1.25),
                            my + int(math.sin(_ang) * _s * 1.25)),
                           (mx + int(math.cos(_ang) * _s * 1.65),
                            my + int(math.sin(_ang) * _s * 1.65))],
                          fill=(250, 204, 21), width=9)
            draw.line([(mx + _s // 2, my - _s), (mx - _s // 2, my),
                       (mx + _s // 2, my + _s)], fill=orange, width=26)
        size = int(min(dw * 0.34, main_h * 0.28))
        ice_cube(dx0 + int(dw * 0.28), water_y + int(size * 0.55), size)
        fsize = int(min(dw * 0.40, main_h * 0.26))
        big_fish(dx0 + int(dw * 0.72) + swim,
                 water_y + int((main_y1 - water_y) * 0.58), fsize)
    else:  # conclusion
        # Kết luận: lớp băng dày phủ mặt hồ, tuyết rơi, cá dưới nước lỏng.
        ice_sheet(0.13)
        for i in range(36):
            px = dx0 + 30 + int(((i * 173) % 89) / 89 * max(40, dw - 60))
            py = dy0 + 110 + int((((i * 211) % 83) / 83
                                   + float(t) * 0.05) % 1.0
                                  * max(40, water_y - dy0 - 150))
            draw.ellipse([px - 5, py - 5, px + 5, py + 5], fill=white)
        size = int(min(dw * 0.38, main_h * 0.34))
        ice_cube(dx0 + int(dw * 0.26), water_y - int(size * 0.30) + bob, size)
        fsize = int(min(dw * 0.64, main_h * 0.48))
        big_fish(dx0 + int(dw * 0.62) + swim,
                 water_y + int((main_y1 - water_y) * 0.50), fsize)
        lake_floor()
    # Không viền khung: sân hồ tràn khung (chuẩn đẹp làn 18).
    # Banner một dòng chữ lớn theo giai đoạn; số mật độ chỉ ở payoff.
    banner = ICE_STAGE_BANNERS[stage]
    if stage == "density_payoff" and not show_numbers:
        banner = ICE_STAGE_BANNERS["density_teaser"]
    by0 = dy1 - banner_h
    draw.rounded_rectangle([dx0, by0, dx1, dy1], radius=20,
                           fill=navy, outline=(250, 204, 21), width=4)
    b_lines, b_font = fit_text_block(draw, banner, dw - 56,
                                     fonts["bold_md"].size,
                                     min_size=28, max_lines=1)
    b_txt = b_lines[0] if b_lines else banner
    bb = draw.textbbox((0, 0), b_txt, font=b_font)
    draw.text(((dx0 + dx1 - (bb[2] - bb[0])) // 2 - bb[0],
               by0 + (banner_h - (bb[3] - bb[1])) // 2 - bb[1]),
              b_txt, font=b_font, fill=white)
    _record_drawn_text(banner)
    _LABEL_BOXES.append((dx0, by0, dx1, dy1))



def _draw_cluster_stage(draw, box, t, t_norm, scene_idx, fonts, kind, cards, center_label):
    """Cụm cảnh cơ chế cho 30 chủ đề curated từng là concept_map (2026-12-15):
    orbit_gravity / pressure_phase / wave_medium / body_sense / scale_pairs /
    material_state. Chủ thể động dẫn mắt, nhãn ngắn từ cards của chính cảnh."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1-dx0), max(80, dy1-dy0)
    scene = int(scene_idx)
    if kind == "orbit_gravity":
        draw_orbit_stage(draw, box, t, t_norm, scene_idx, fonts, cards, center_label)
        return
    prog = 0.5 - 0.5*math.cos(min(1.0, max(0.0, t_norm))*math.pi)
    draw.rounded_rectangle([dx0,dy0,dx1,dy1], radius=16, fill=(10,16,34), outline=(40,60,90), width=2)
    for i in range(60):
        px=dx0+14+int(((i*173)%97)/97*max(40,dw-28)); py=dy0+14+int(((i*211)%89)/89*max(40,dh-28))
        draw.ellipse([px-2,py-2,px+2,py+2], fill=(46,68,102))
    gold=(250,204,21); cyan=(56,189,248); green=(52,211,153); orange=(251,146,60); pink=(244,114,182); white=(241,245,249)
    cols=[gold,cyan,green,orange,pink]
    cx, cy = dx0+dw//2, dy0+int(dh*0.46)
    def label(x,y,txt,col=white):
        s=clean_renderer_text(txt,"")
        if not s: return
        lines,fnt=_fit_label_lines(draw,s,fonts,int(dw*0.66),max_lines=2)
        tw=max(draw.textbbox((0,0),ln,font=fnt)[2] for ln in lines)
        lh=int(fnt.size*1.25); bh=lh*len(lines)+16
        x=max(dx0+10,min(x,dx1-tw-26))
        y=max(dy0+8,min(y,dy1-bh-8))
        if _label_box_collides((x-8,y-6,x+tw+8,y+bh)):
            y2=y+bh+14
            if _label_box_collides((x-8,y2-6,x+tw+8,y2+bh)) or y2+bh>dy1-4: return
            y=y2
        _LABEL_BOXES.append((x-8,y-6,x+tw+8,y+bh))
        draw.rounded_rectangle([x-8,y-6,x+tw+8,y+bh],radius=12,fill=(8,12,28),outline=col,width=2)
        for i,ln in enumerate(lines):
            draw.text((x,y+2+i*lh),ln,font=fnt,fill=col)
        _record_drawn_text(s)
    card = cards[scene % len(cards)] if cards else center_label
    _probe = " ".join([str(center_label or "")] + [str(c) for c in (cards or [])]).lower()
    if kind == "body_sense" and any(k in _probe for k in ("dơi", "echolocation", "siêu âm", "sonar")):
        _draw_echolocation_stage(draw, box, t, t_norm, scene_idx, fonts, cards, center_label)
        return
    if kind=="orbit_gravity":
        # Trái Đất nghiêng trục + vật quay quanh: mắt bám vật trên quỹ đạo
        R=int(min(dw,dh)*0.34); er=int(min(dw,dh)*0.16)
        draw.ellipse([cx-R,cy-R//2,cx+R,cy+R//2],outline=cyan,width=4)
        tilt=0.41
        draw.line([(cx-int(er*math.sin(tilt)),cy-er-40),(cx+int(er*math.sin(tilt)),cy+er+40)],fill=gold,width=5)
        draw.ellipse([cx-er,cy-er,cx+er,cy+er],fill=(37,99,235),outline=white,width=3)
        draw.pieslice([cx-er,cy-er,cx+er,cy+er],start=300,end=120,fill=(22,163,74))
        a=t*1.1+scene*2.1
        ox,oy=int(cx+R*math.cos(a)),int(cy+(R//2)*math.sin(a))
        draw.ellipse([ox-26,oy-26,ox+26,oy+26],fill=orange,outline=white,width=3)
        draw.line([(ox,oy),(cx,cy)],fill=pink,width=4)
        for i in range(5):
            sx=dx0+int(dw*0.08); sy=dy0+int(dh*(0.16+i*0.16))
            draw.line([(sx,sy),(sx+int(dw*0.16*prog)+30,sy)],fill=gold,width=4)
    elif kind=="pressure_phase":
        # Nồi nước + cột áp suất: bọt hơi lớn dần, mực/nhiệt đổi theo cảnh
        bx0,bx1=dx0+int(dw*0.18),dx0+int(dw*0.66); by0,by1=dy0+int(dh*0.30),dy1-int(dh*0.16)
        draw.rounded_rectangle([bx0,by0,bx1,by1],radius=24,outline=white,width=5)
        lvl=by0+int((by1-by0)*(0.45-0.2*prog))
        draw.rounded_rectangle([bx0+8,lvl,bx1-8,by1-8],radius=18,fill=(14,116,233))
        for i in range(28):
            f=((i/28)+t*0.6)%1.0; px=bx0+30+int(((i*67)%10)/10*(bx1-bx0-60)); py=int(by1-20-f*(by1-lvl-30))
            r=int(6+14*f); draw.ellipse([px-r,py-r,px+r,py+r],outline=cyan,width=3)
        gx=dx0+int(dw*0.80); draw.rounded_rectangle([gx-34,by0,gx+34,by1],radius=16,outline=gold,width=4)
        fill_h=int((by1-by0)*(0.25+0.6*prog)); draw.rounded_rectangle([gx-24,by1-fill_h,gx+24,by1-8],radius=10,fill=orange)
        for i in range(6):
            fx=bx0+int((bx1-bx0)*(0.15+i*0.14)); draw.line([(fx,by1+16),(fx+int(10*math.sin(t*4+i)),by1+44)],fill=orange,width=6)
    elif kind=="wave_medium":
        # Nguồn sóng -> vòng lan -> vật đích; vùng không môi trường sóng tắt
        sx=dx0+int(dw*0.24)
        draw.ellipse([sx-84,cy-84,sx+84,cy+84],fill=gold,outline=white,width=4)
        for i in range(5):
            r=int(60+i*64+40*((t*0.7)%1.0))
            draw.arc([sx-r,cy-r,sx+r,cy+r],start=-58,end=58,fill=cols[i%5],width=14)
        tx=dx0+int(dw*0.82); draw.rounded_rectangle([tx-92,cy-170,tx+92,cy+170],radius=24,fill=(30,41,59),outline=cyan,width=5)
        for i in range(8):
            px=tx-30+int(((i*41)%7)/7*60); py=cy-60+int(((i*53+int(t*40))%11)/11*120)
            draw.ellipse([px-6,py-6,px+6,py+6],fill=pink)
        if scene==2:
            draw.line([(dx0+int(dw*0.55),dy0+int(dh*0.18)),(dx0+int(dw*0.68),dy1-int(dh*0.18))],fill=(248,113,113),width=8)
    elif kind=="body_sense":
        # Đầu/cơ quan cảm giác + tín hiệu chạy theo dây thần kinh đổi phía
        hx=dx0+int(dw*(0.30,0.62,0.38)[scene % 3]); hr=int(min(dw,dh)*0.20)
        draw.ellipse([hx-hr,cy-hr,hx+hr,cy+hr],fill=(242,199,168),outline=white,width=3)
        draw.ellipse([hx-hr//3-10,cy-16,hx-hr//3+10,cy+4],fill=(30,30,40))
        draw.ellipse([hx+hr//3-10,cy-16,hx+hr//3+10,cy+4],fill=(30,30,40))
        draw.arc([hx-34,cy+16,hx+34,cy+64],start=15,end=165,fill=(160,80,60),width=4)
        # não phát sáng từng vùng theo cảnh
        bx,by=hx,cy-hr//2; br=hr//2
        draw.ellipse([bx-br,by-br//2,bx+br,by+br//2],fill=(244,114,182),outline=white,width=2)
        for i in range(7):
            a=t*2+i*0.9; px=int(bx+br*0.7*math.cos(a)); py=int(by+br*0.32*math.sin(a))
            draw.ellipse([px-7,py-7,px+7,py+7],fill=gold)
        # tín hiệu thần kinh chạy ra ngoài
        for lane in (-1,1):
            for i in range(9):
                f=((i/9)+t*0.8)%1.0; px=int(hx+lane*(hr+20+f*dw*0.24)); py=int(cy+math.sin(f*9+lane)*36)
                draw.ellipse([px-8,py-8,px+8,py+8],fill=cyan if lane<0 else green)
    elif kind=="scale_pairs":
        # Nhân đôi / cặp nối: số điểm nhân lên, đường nối cặp quét qua
        n=[6,12,24][scene % 3]
        pts=[]
        for i in range(n):
            a=i*2.399; rr=int(min(dw,dh)*(0.10+0.30*((i%9)/9)))
            px=int(cx+rr*math.cos(a)*1.25); py=int(cy+rr*math.sin(a))
            pts.append((px,py)); draw.ellipse([px-24,py-24,px+24,py+24],fill=cols[i%5],outline=white,width=3)
        sweep=int(prog*max(1,n-1))
        for i in range(min(sweep,n-1)):
            draw.line([pts[i],pts[i+1]],fill=gold,width=3)
        bar_y=dy1-int(dh*0.14)
        for i in range(3):
            bw=int(dw*(0.10+i*0.16)*(0.4+0.6*prog))
            draw.rounded_rectangle([dx0+40,bar_y-i*36,dx0+40+bw,bar_y-i*36+22],radius=8,fill=cols[i])
    else:  # material_state
        # Mạng hạt vật chất: trật tự -> lỏng -> dẫn nhiệt nhanh/chậm
        gx0,gy0=dx0+int(dw*0.14),dy0+int(dh*0.22)
        for row in range(5):
            for col in range(8):
                jitter=int(prog*16*math.sin(t*3+row*2+col))
                px=gx0+col*int(dw*0.09)+jitter; py=gy0+row*int(dh*0.11)+int(prog*10*math.cos(t*2.4+col))
                r=26 if scene<2 else 21
                draw.ellipse([px-r,py-r,px+r,py+r],fill=cols[(row+col)%5],outline=white,width=2)
                if col<7: draw.line([(px,py),(px+int(dw*0.09),py)],fill=(100,116,139),width=2)
        for i in range(12):
            f=((i/12)+t*0.7)%1.0; px=int(dx0+dw*0.10+f*dw*0.78); py=dy1-int(dh*0.16)+int(math.sin(f*12)*14)
            draw.ellipse([px-9,py-9,px+9,py+9],fill=orange)
    label(dx0+22,dy0+20,card,gold)
    if center_label: label(dx0+22,dy1-52,center_label,white)


def _draw_generic_grammar_stage(draw, box, t, t_norm, scene_idx, fonts, grammar, cards, center_label, eye, labels=None):
    """Cảnh động tổng quát theo visual grammar (mọi chủ đề generic):
    chủ thể/hạt/dòng/biến đổi thật, điểm hút di chuyển theo eyePath plan,
    nhãn ngắn từ cards — không hộp chữ concept-map tĩnh."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    scene = int(scene_idx)
    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(10, 16, 34), outline=(40, 60, 90), width=2)
    for i in range(46):
        px = dx0 + 14 + int(((i * 173) % 97) / 97 * max(40, dw - 28))
        py = dy0 + 14 + int(((i * 211) % 89) / 89 * max(40, dh - 28))
        draw.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(46, 68, 102))
    gold = (250, 204, 21); cyan = (56, 189, 248); green = (52, 211, 153)
    orange = (251, 146, 60); pink = (244, 114, 182); white = (241, 245, 249)
    cols = [gold, cyan, green, orange, pink]
    # điểm hút theo eyePath plan (mặc định quét trái->phải->trái theo cảnh)
    fp = (eye or {}).get("focalPoint") if isinstance(eye, dict) else None
    fx = float(fp.get("x", 0.5)) if isinstance(fp, dict) else (0.28, 0.72, 0.42, 0.62, 0.34)[scene % 5]
    fy = float(fp.get("y", 0.4)) if isinstance(fp, dict) else (0.32, 0.38, 0.52, 0.30, 0.58)[scene % 5]
    focal_x = dx0 + int(dw * min(0.86, max(0.14, fx)))
    focal_y = dy0 + int(dh * min(0.72, max(0.16, fy)))
    prog = 0.5 - 0.5 * math.cos(min(1.0, max(0.0, t_norm)) * math.pi)
    def label(x, y, txt, col=white):
        s = clean_renderer_text(txt, "")
        if not s: return
        lines, fnt = _fit_label_lines(draw, s, fonts, int(dw * 0.66), max_lines=2)
        tw = max(draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines)
        lh = int(fnt.size * 1.25); bh = lh * len(lines) + 16
        x = max(dx0 + 10, min(x, dx1 - tw - 26))
        y = max(dy0 + 8, min(y, dy1 - bh - 8))
        if _label_box_collides((x - 8, y - 6, x + tw + 8, y + bh)):
            y2 = y + bh + 14
            if _label_box_collides((x - 8, y2 - 6, x + tw + 8, y2 + bh)) or y2 + bh > dy1 - 4:
                return
            y = y2
        _LABEL_BOXES.append((x - 8, y - 6, x + tw + 8, y + bh))
        draw.rounded_rectangle([x - 8, y - 6, x + tw + 8, y + bh], radius=12, fill=(8, 12, 28), outline=col, width=2)
        for i, ln in enumerate(lines):
            draw.text((x, y + 2 + i * lh), ln, font=fnt, fill=col)
        _record_drawn_text(s)
    def particles(ox, oy, count, vx, vy, spread=40):
        for i in range(count):
            f = ((i / max(1, count)) + t * 0.5) % 1.0
            px = int(ox + vx * f + math.sin(i * 2.4 + t * 3) * spread * 0.3)
            py = int(oy + vy * f + math.cos(i * 1.9 + t * 2.4) * spread * 0.35)
            r = max(4, int(12 * (1 - f * 0.5)))
            draw.ellipse([px - r, py - r, px + r, py + r], fill=cols[i % len(cols)])
    cy = dy0 + int(dh * 0.46)
    if grammar == "ratio_area":
        # Cột/khối tỷ lệ đúng số claim: chiều cao cột tỉ lệ với giá trị,
        # nhãn kèm đối tượng + đơn vị + mốc (Đô la 56,70% · 2026Q2).
        vals = []
        for lab in (labels or []):
            m = re.search(r"(\d[\d.,]*)", str(lab))
            if m:
                try:
                    vals.append((str(lab), float(m.group(1).replace(".", "").replace(",", ".")) if m.group(1).count(",") == 1 and len(m.group(1).split(",")[-1]) == 2 else float(m.group(1).replace(",", "."))))
                except ValueError:
                    pass
        if len(vals) < 2:
            # Không số claim thì không bịa số: khối định tính nhãn từ cards.
            card_labels = [c for c in (cards or []) if c][:2] or ["Phần chính", "Phần còn lại"]
            if not vals:
                vals = [(card_labels[0], 0.68), (card_labels[1] if len(card_labels) > 1 else "Phần còn lại", 0.44)]
            else:
                v0 = vals[0][1]
                vals = [(vals[0][0], v0), ("Còn lại", max(1.0, 100.0 - v0) if v0 > 1 else max(0.1, 1.0 - v0))]
        vals = vals[:4]
        base_y = dy1 - int(dh * 0.18)
        top_y = dy0 + int(dh * 0.22)
        vmax = max(v for _, v in vals) or 1.0
        slot = dw // max(1, len(vals))
        for i, (lab, v) in enumerate(vals):
            bx = dx0 + i * slot + int(slot * 0.18)
            bw = int(slot * 0.64)
            bh = int((base_y - top_y) * (v / vmax) * (0.25 + 0.75 * prog))
            col = gold if i == 0 else cols[i % len(cols)]
            draw.rounded_rectangle([bx, base_y - bh, bx + bw, base_y], radius=12, fill=col, outline=white, width=3)
            # nhãn trên đầu cột, cắt gọn vừa slot
            txt = lab if len(lab) <= 24 else lab[:24].rsplit(" ", 1)[0]
            bb = draw.textbbox((0, 0), txt, font=fonts["bold_xs"]); tw = bb[2] - bb[0]
            tx = max(dx0 + 8, min(bx + bw // 2 - tw // 2, dx1 - tw - 8))
            draw.rounded_rectangle([tx - 8, base_y - bh - 52, tx + tw + 8, base_y - bh - 14], radius=10, fill=(8, 12, 28), outline=col, width=2)
            draw.text((tx, base_y - bh - 46), txt, font=fonts["bold_xs"], fill=white)
        draw.line([(dx0 + 30, base_y), (dx1 - 30, base_y)], fill=white, width=5)
        label(dx0 + 22, dy0 + 20, cards[scene % len(cards)] if cards else center_label, gold)
    elif grammar == "comparison":
        # Hai khối so sánh đúng tỷ lệ số claim, nhãn đối tượng rõ ràng.
        vals = []
        for lab in (labels or []):
            m = re.search(r"(\d[\d.,]*)", str(lab))
            if m:
                try:
                    vals.append((str(lab), float(m.group(1).replace(".", "").replace(",", ".")) if "," in m.group(1) else float(m.group(1))))
                except ValueError:
                    pass
        if len(vals) < 2:
            card_labels = [c for c in (cards or []) if c][:2] or ["Trước", "Sau"]
            vals = [(card_labels[0], 0.72), (card_labels[1] if len(card_labels) > 1 else "Sau", 0.5)]
        vals = vals[:2]
        vmax = max(v for _, v in vals) or 1.0
        base_y = dy1 - int(dh * 0.18)
        for i, (lab, v) in enumerate(vals):
            cx = dx0 + int(dw * (0.28 if i == 0 else 0.72))
            bw = int(dw * 0.30)
            bh = int(dh * 0.52 * (v / vmax) * (0.3 + 0.7 * prog))
            col = gold if i == 0 else cyan
            draw.rounded_rectangle([cx - bw // 2, base_y - bh, cx + bw // 2, base_y], radius=14, fill=col, outline=white, width=3)
            txt = lab if len(lab) <= 26 else lab[:26].rsplit(" ", 1)[0]
            bb = draw.textbbox((0, 0), txt, font=fonts["bold_xs"]); tw = bb[2] - bb[0]
            tx = max(dx0 + 8, min(cx - tw // 2, dx1 - tw - 8))
            draw.rounded_rectangle([tx - 8, base_y - bh - 52, tx + tw + 8, base_y - bh - 14], radius=10, fill=(8, 12, 28), outline=col, width=2)
            draw.text((tx, base_y - bh - 46), txt, font=fonts["bold_xs"], fill=white)
        draw.line([(dx0 + 30, base_y), (dx1 - 30, base_y)], fill=white, width=5)
        # mũi tên trượt từ khối trái sang phải: cơ chế mòn/chuyển dịch
        ax0, ax1 = dx0 + int(dw * 0.40), dx0 + int(dw * 0.60)
        ay = dy0 + int(dh * 0.24)
        draw.line([(ax0, ay), (ax0 + int((ax1 - ax0) * prog), ay)], fill=pink, width=9)
        draw.polygon([(ax0 + int((ax1 - ax0) * prog), ay), (ax0 + int((ax1 - ax0) * prog) - 26, ay - 15), (ax0 + int((ax1 - ax0) * prog) - 26, ay + 15)], fill=pink)
        label(dx0 + 22, dy1 - 52, cards[scene % len(cards)] if cards else center_label, cyan)
    elif grammar == "transformation":
        # chủ thể biến trạng thái: tròn -> vuông, đổi màu, hạt thoát ra
        cx = dx0 + int(dw * ((1 - fx) * 0.3 + fx * (0.35 + 0.65 * prog))); r = int(min(dw, dh) * 0.20)
        col = (int(56 + 195 * prog), int(189 - 60 * prog), int(248 - 190 * prog))
        if prog < 0.5:
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col, outline=white, width=3)
        else:
            draw.rounded_rectangle([cx - r, cy - r, cx + r, cy + r], radius=int(30 * (1 - prog) + 6), fill=col, outline=white, width=3)
        particles(cx, cy - r, 18, int(dw * 0.10), -int(dh * 0.30))
        label(dx0 + 22, dy0 + 20, cards[scene % len(cards)] if cards else center_label, orange)
    elif grammar == "cycle":
        cx, cyy = focal_x, focal_y; R = int(min(dw, dh) * 0.30)
        draw.ellipse([cx - R, cyy - R, cx + R, cyy + R], outline=cyan, width=5)
        for i in range(4):
            a = t * 1.4 + i * math.pi / 2
            px, py = int(cx + R * math.cos(a)), int(cyy + R * math.sin(a))
            draw.ellipse([px - 26, py - 26, px + 26, py + 26], fill=cols[i], outline=white, width=3)
        label(cx - 60, cyy - 16, center_label or "Chu trình", gold)
    elif grammar == "force_motion":
        # vật bị lực đẩy trượt qua khung, mũi tên lực dài dần
        ox = dx0 + int(dw * (0.16 + max(0.1, fx - 0.16) * prog)); oy = focal_y + int(math.sin(prog * math.pi) * -dh * 0.10)
        r = int(min(dw, dh) * 0.15)
        draw.line([(dx0 + 30, dy1 - int(dh * 0.14)), (dx1 - 30, dy1 - int(dh * 0.14))], fill=(100, 116, 139), width=5)
        draw.ellipse([ox - r, oy - r, ox + r, oy + r], fill=orange, outline=white, width=3)
        ax = ox - r - int(dw * 0.16 * (0.4 + prog))
        draw.line([(ax, oy), (ox - r - 8, oy)], fill=gold, width=9)
        draw.polygon([(ox - r - 8, oy), (ox - r - 34, oy - 16), (ox - r - 34, oy + 16)], fill=gold)
        label(dx0 + 22, dy0 + 20, cards[scene % len(cards)] if cards else center_label, gold)
    elif grammar == "structure":
        # Mạng nút kết nối (khóa mạng lưới): nút trung tâm lớn nối nhiều
        # nút vệ tinh, xung chạy dọc dây nối — thấy vì sao khó thay thế.
        cx, cyy = dx0 + dw // 2, dy0 + int(dh * 0.46)
        sats = []
        for i in range(7):
            a = i * 2 * math.pi / 7 + 0.4
            sx = int(cx + dw * 0.36 * math.cos(a)); sy = int(cyy + dh * 0.30 * math.sin(a))
            sats.append((sx, sy))
            draw.line([(cx, cyy), (sx, sy)], fill=(100, 160, 200), width=5)
            f = ((i / 7) + t * 0.6) % 1.0
            px, py = int(cx + (sx - cx) * f), int(cyy + (sy - cyy) * f)
            draw.ellipse([px - 10, py - 10, px + 10, py + 10], fill=gold)
        for i, (sx, sy) in enumerate(sats):
            r = 34 + int(6 * math.sin(t * 2.4 + i))
            draw.ellipse([sx - r, sy - r, sx + r, sy + r], fill=cols[i % len(cols)], outline=white, width=3)
        R = int(min(dw, dh) * 0.17)
        draw.ellipse([cx - R, cyy - R, cx + R, cyy + R], fill=gold, outline=white, width=4)
        hub = (labels[0] if labels else center_label) or "Trung tâm"
        hub = hub if len(hub) <= 22 else hub[:22].rsplit(" ", 1)[0]
        bb = draw.textbbox((0, 0), hub, font=fonts["bold_xs"]); tw = bb[2] - bb[0]
        draw.text((cx - tw // 2, cyy - 14), hub, font=fonts["bold_xs"], fill=(8, 12, 28))
        label(dx0 + 22, dy1 - 52, cards[scene % len(cards)] if cards else center_label, cyan)
    elif grammar == "algorithm":
        # thanh dữ liệu + khung tìm kiếm thu hẹp (binary search/sort generic)
        n = 12; base_y = dy1 - int(dh * 0.18)
        shift = (scene - 1) * 2
        lo = max(0, int(prog * 3) + shift); hi = min(n - 1, n - 1 - int(prog * 3) + shift)
        for i in range(n):
            bx = dx0 + int(dw * (0.07 + i * 0.072))
            bh = int(dh * (0.18 + 0.5 * ((i * 37) % 10) / 10))
            col = gold if lo <= i <= hi else (51, 65, 85)
            draw.rounded_rectangle([bx, base_y - bh, bx + int(dw * 0.05), base_y], radius=6, fill=col)
        mid = (lo + hi) // 2; mx = dx0 + int(dw * (0.07 + mid * 0.072)) + int(dw * 0.025)
        draw.ellipse([mx - 20, dy0 + int(dh * 0.14), mx + 20, dy0 + int(dh * 0.14) + 40], outline=pink, width=5)
        draw.line([(mx, dy0 + int(dh * 0.14) + 42), (mx, base_y - int(dh * 0.55))], fill=pink, width=4)
        label(dx0 + 22, dy0 + 18, cards[scene % len(cards)] if cards else center_label, pink)
    elif grammar == "timeline":
        ty = focal_y
        draw.line([(dx0 + 40, ty), (dx1 - 40, ty)], fill=cyan, width=6)
        for i in range(4):
            mx = dx0 + int(dw * (0.14 + i * 0.24))
            active = prog * 3 >= i
            r = 30 if active else 18
            draw.ellipse([mx - r, ty - r, mx + r, ty + r], fill=gold if active else (51, 65, 85), outline=white, width=3)
        px = dx0 + int(dw * (0.14 + max(0.1, fx - 0.14) * prog))
        draw.polygon([(px, ty - 74), (px - 18, ty - 108), (px + 18, ty - 108)], fill=pink)
        label(dx0 + 22, dy1 - 52, cards[scene % len(cards)] if cards else center_label, gold)
    else:  # flow: nguồn -> hạt/dòng -> chủ thể đổi trạng thái
        tx = focal_x; sx = dx0 + int(dw * (0.84 if fx < 0.5 else 0.16))
        draw.ellipse([sx - 64, cy - 64, sx + 64, cy + 64], fill=(51, 65, 85), outline=white, width=3)
        r = int(min(dw, dh) * (0.19 + 0.05 * math.sin(t * 2.4)))
        draw.ellipse([tx - r, focal_y - r, tx + r, focal_y + r], fill=gold, outline=white, width=3)
        for lane in (-0.16, 0.0, 0.16):
            particles(sx + (50 if tx > sx else -50), cy + int(dh * lane), 10, tx - sx - (110 if tx > sx else -110), int((focal_y - cy) * 0.6 - dh * lane * 0.6), spread=26)
        label(dx0 + 22, dy0 + 20, cards[scene % len(cards)] if cards else center_label, gold)
    # Không vòng điểm hút/đường mắt nữa (Abigail 2026-12-15): hình trực
    # quan tự kể cơ chế, không trang trí dẫn mắt.
    if center_label:
        label(dx1 - int(dw * 0.42), dy1 - 52, center_label, white)


def _draw_stem_diagram(
    draw: ImageDraw.ImageDraw,
    box: Tuple[int, int, int, int],
    diagram_type: str,
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
    concept_nodes: "List[str] | None" = None,
    concept_center: str = "",
) -> None:
    """Renders 1 of reusable 30fps animated STEM visual archetypes inside the top half of concept stage.

    `concept_nodes` / `concept_center` feed only the generic `concept_map` archetype so its labels
    come from the scene's own content instead of invented data.
    """
    dx0, dy0, dx1, dy1 = box
    dw, dh = max(80, dx1 - dx0), max(80, dy1 - dy0)
    cx, cy = (dx0 + dx1) // 2, (dy0 + dy1) // 2
    gold = (250, 204, 21)
    mint = (52, 211, 153)
    rose = (244, 63, 94)
    slate = (51, 65, 85)

    draw.rounded_rectangle([dx0, dy0, dx1, dy1], radius=16, fill=(7, 13, 28), outline=(30, 41, 59), width=2)

    if diagram_type == "vein_skin":
        _draw_vein_skin_stage(draw, box, t, t_norm, scene_idx, fonts)
        return
    if diagram_type == "body_heat":
        _draw_body_heat_stage(draw, box, t, t_norm, scene_idx, fonts)
        return
    if diagram_type == "mirror_reflection":
        _draw_mirror_stage(draw, box, t, t_norm, scene_idx, fonts)
        return
    if diagram_type == "birthday_pairs":
        _draw_birthday_stage(draw, box, t, t_norm, scene_idx, fonts)
        return
    if diagram_type in ("orbit_gravity","pressure_phase","wave_medium","body_sense","scale_pairs","material_state"):
        _draw_cluster_stage(draw, box, t, t_norm, scene_idx, fonts, diagram_type, concept_nodes or [], concept_center)
        return

    if diagram_type == "unit_circle":
        # Euler's Identity e^(i*pi) + 1 = 0: Complex plane unit circle with rotating e^(i*theta) vector -> -1
        r = max(44, min(dw // 3, dh // 2 - 30))
        ucx = dx0 + int(dw * 0.38) if dw >= 540 else cx
        ucy = cy + 4
        # Coordinate axes Re & Im
        draw.line([(ucx - r - 30, ucy), (ucx + r + 32, ucy)], fill=(71, 85, 105), width=2)
        draw.line([(ucx, ucy - r - 20), (ucx, ucy + r + 20)], fill=(71, 85, 105), width=2)
        draw.text((ucx + r + 36, ucy - 10), "Re", font=fonts["mono_xs"], fill=(148, 163, 184))
        draw.text((ucx - 26, ucy - r - 22), "Im", font=fonts["mono_xs"], fill=(148, 163, 184))
        # Unit circle |z| = 1
        draw.ellipse([ucx - r, ucy - r, ucx + r, ucy + r], outline=slate, width=3)
        # Animated angle theta sweeping smoothly 0 -> pi (180 deg)
        prog = ease_out_cubic(min(1.0, (t_norm * 1.18) % 1.0))
        theta = lerp(0.15, math.pi, prog)
        deg = theta * (180.0 / math.pi)
        # Swept counter-clockwise arc on unit circle & small inner angle arc
        draw.arc([ucx - r, ucy - r, ucx + r, ucy + r], start=int(360 - deg), end=360, fill=accent, width=4)
        ar = max(16, r // 3)
        draw.arc([ucx - ar, ucy - ar, ucx + ar, ucy + ar], start=int(360 - deg), end=360, fill=gold, width=3)
        # Cardinal labels +1, +i, -1, -i
        draw.text((ucx + r + 8, ucy + 4), "+1", font=fonts["mono_xs"], fill=(203, 213, 225))
        draw.text((ucx + 8, ucy - r + 6), "+i", font=fonts["mono_xs"], fill=(203, 213, 225))
        hit_minus_one = theta > 2.85
        draw.text((ucx - r - 28, ucy + 4), "-1", font=fonts["mono_xs"], fill=mint if hit_minus_one else (203, 213, 225))
        draw.ellipse([ucx - r - 6, ucy - 6, ucx - r + 6, ucy + 6], fill=mint if hit_minus_one else (30, 41, 59), outline=mint, width=2)
        # Radius vector e^(i*theta) & orthogonal projections
        px = int(ucx + r * math.cos(theta))
        py = int(ucy - r * math.sin(theta))
        draw.line([(px, py), (px, ucy)], fill=(56, 189, 248), width=2)
        draw.line([(ucx, ucy), (px, py)], fill=gold, width=4)
        draw.ellipse([ucx - 5, ucy - 5, ucx + 5, ucy + 5], fill=(248, 250, 252))
        draw.ellipse([px - 9, py - 9, px + 9, py + 9], fill=mint if hit_minus_one else gold, outline=(255, 255, 255), width=2)
        # Live Euler readout on the right side
        rx = ucx + r + 76
        if rx + 130 < dx1:
            draw.text((rx, ucy - 44), f"θ = {deg:5.1f}°", font=fonts["mono_sm"], fill=gold)
            draw.text((rx, ucy - 12), f"cos θ = {math.cos(theta):+.2f}", font=fonts["mono_xs"], fill=accent)
            draw.text((rx, ucy + 14), f"sin θ = {math.sin(theta):+.2f}", font=fonts["mono_xs"], fill=(148, 163, 184))
            if hit_minus_one:
                draw.text((rx, ucy + 42), "e^(iπ) + 1 = 0", font=fonts["bold_xs"], fill=mint)
        return

    if diagram_type == "pulsar_beam":
        # Spinning magnetized Neutron Star & twin relativistic lighthouse Pulsar beams + dipole field lines
        for k in range(14):
            sx = dx0 + 24 + int(((k * 137 + 29) % 97) / 97.0 * max(40, dw - 48))
            sy = dy0 + 18 + int(((k * 73 + 19) % 89) / 89.0 * max(40, dh - 36))
            draw.ellipse([sx - 1, sy - 1, sx + 1, sy + 1], fill=(100, 116, 139))
        # Vertical spin axis
        draw.line([(cx, dy0 + 18), (cx, dy1 - 18)], fill=(51, 65, 85), width=2)
        # Precessing magnetic axis (sweeps continuously for unmistakable lighthouse rotation)
        spin_phase = t * 2.6 + scene_idx * 1.1
        mag_ang = 0.58 * math.sin(spin_phase)  # tilt relative to vertical spin axis
        ux, uy = math.sin(mag_ang), -math.cos(mag_ang)
        px_perp, py_perp = math.cos(mag_ang), math.sin(mag_ang)
        # Exact magnetic dipole field loops r = R0 * sin^2(phi) on both sides of magnetic axis
        for scale_r in (min(dw, dh) * 0.30, min(dw, dh) * 0.44):
            for side in (-1.0, 1.0):
                pts_dip: List[Tuple[int, int]] = []
                for i in range(33):
                    phi = lerp(0.22, math.pi - 0.22, i / 32.0)
                    rr = scale_r * (math.sin(phi) ** 2)
                    # Local coords: along magnetic axis = cos(phi), perpendicular = side * sin(phi)
                    lx_m = rr * math.cos(phi)
                    ly_m = side * rr * math.sin(phi)
                    gx = int(cx + lx_m * ux + ly_m * px_perp)
                    gy = int(cy + lx_m * uy + ly_m * py_perp)
                    pts_dip.append((gx, gy))
                draw.line(pts_dip, fill=(56, 189, 248) if scale_r < min(dw, dh) * 0.36 else (30, 64, 110), width=2)
        # Twin relativistic pulsar radiation cones shooting from North & South magnetic poles
        beam_len = min(dw * 0.42, dh * 0.46)
        cone_half = 18 + 6 * abs(math.cos(spin_phase))
        for sgn in (1.0, -1.0):
            tip_x = cx + sgn * beam_len * ux
            tip_y = cy + sgn * beam_len * uy
            p1 = (int(tip_x + cone_half * px_perp), int(tip_y + cone_half * py_perp))
            p2 = (int(tip_x - cone_half * px_perp), int(tip_y - cone_half * py_perp))
            draw.polygon([(cx, cy), p1, p2], fill=(22, 78, 99), outline=accent)
            # Hot inner core jet
            p1i = (int(tip_x + cone_half * 0.36 * px_perp), int(tip_y + cone_half * 0.36 * py_perp))
            p2i = (int(tip_x - cone_half * 0.36 * px_perp), int(tip_y - cone_half * 0.36 * py_perp))
            draw.polygon([(cx, cy), p1i, p2i], fill=gold)
        # Glowing hyper-dense Neutron Star core
        r_core = 15
        draw.ellipse([cx - r_core - 5, cy - r_core - 5, cx + r_core + 5, cy + r_core + 5], fill=(14, 116, 144))
        draw.ellipse([cx - r_core, cy - r_core, cx + r_core, cy + r_core], fill=(224, 242, 254), outline=accent, width=3)
        # Observer pulse indicator on right edge
        ox, oy = dx1 - 46, cy - 28
        pulse_hit = abs(math.sin(spin_phase)) > 0.72
        draw.ellipse([ox - 7, oy - 7, ox + 7, oy + 7], fill=gold if pulse_hit else mint, outline=(255, 255, 255), width=2)
        if pulse_hit:
            draw.ellipse([ox - 16, oy - 16, ox + 16, oy + 16], outline=gold, width=2)
            draw.text((ox - 34, oy + 16), "XUNG!", font=fonts["mono_xs"], fill=gold)
        return

    if diagram_type == "einstein_lens":
        # Gravitational Lensing: distant source -> bent light geodesics around massive galaxy -> Einstein Ring -> observer
        for k in range(12):
            sx_s = dx0 + 20 + int(((k * 113 + 31) % 97) / 97.0 * max(40, dw - 40))
            sy_s = dy0 + 18 + int(((k * 67 + 17) % 89) / 89.0 * max(40, dh - 36))
            draw.ellipse([sx_s - 1, sy_s - 1, sx_s + 1, sy_s + 1], fill=(71, 85, 105))
        sx, sy = dx0 + int(dw * 0.14), cy
        ox, oy = dx0 + int(dw * 0.86), cy
        bend = max(36, int(dh * 0.36))
        # Upper & lower curved light geodesics (quadratic Bezier through control points above/below lens)
        for sgn in (-1.0, 1.0):
            ctrl_y = cy + sgn * bend * 1.45
            ray_pts: List[Tuple[int, int]] = []
            for i in range(41):
                u = i / 40.0
                inv = 1.0 - u
                rx_p = int(inv * inv * sx + 2 * inv * u * cx + u * u * ox)
                ry_p = int(inv * inv * sy + 2 * inv * u * ctrl_y + u * u * oy)
                ray_pts.append((rx_p, ry_p))
            draw.line(ray_pts, fill=accent, width=3)
            # Animated photon gliding along bent geodesic
            u_ph = (t * 0.65 + (0.0 if sgn < 0 else 0.5)) % 1.0
            inv_p = 1.0 - u_ph
            ph_x = int(inv_p * inv_p * sx + 2 * inv_p * u_ph * cx + u_ph * u_ph * ox)
            ph_y = int(inv_p * inv_p * sy + 2 * inv_p * u_ph * ctrl_y + u_ph * u_ph * oy)
            draw.ellipse([ph_x - 6, ph_y - 6, ph_x + 6, ph_y + 6], fill=gold, outline=(255, 255, 255), width=2)
        # Einstein Ring halo around foreground lensing galaxy cluster
        r_ring = max(24, min(dw // 9, dh // 3 - 6))
        pulse_r = int(r_ring + 3 * math.sin(t * 3.0))
        draw.ellipse([cx - pulse_r, cy - pulse_r, cx + pulse_r, cy + pulse_r], outline=gold, width=3)
        draw.ellipse([cx - 16, cy - 16, cx + 16, cy + 16], fill=(250, 204, 21), outline=(255, 255, 255), width=2)
        draw.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], fill=(255, 251, 235))
        # Distant source galaxy (left) & Earth observer (right)
        draw.ellipse([sx - 10, sy - 10, sx + 10, sy + 10], fill=(168, 85, 247), outline=(233, 213, 255), width=2)
        draw.text((sx - 24, sy + 16), "NGUỒN", font=fonts["mono_xs"], fill=(216, 180, 254))
        draw.ellipse([ox - 9, oy - 9, ox + 9, oy + 9], fill=mint, outline=(255, 255, 255), width=2)
        draw.text((ox - 34, oy + 16), "QUAN SÁT", font=fonts["mono_xs"], fill=mint)
        return

    if diagram_type == "ring_hash":
        # 3-scene Consistent Hashing progression:
        #   Scene 0: hash(K) % 4 -> % 3 chaos vs ring preview (75% keys remap!)
        #   Scene 1: Hash Ring 0..2^32-1 with S1/S2/S3, clockwise key routing, and S2 failure shifting only ~1/N arc to S3
        #   Scene 2: 12 Virtual Nodes (S1/S2/S3 interleaved) + balanced load bars on the right
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        rcx = dx0 + int(dw * 0.36) if dw >= 520 else cx
        rcy = cy + 6
        r = max(34, min(int(dw * 0.24), dh // 2 - 28))
        px0 = rcx + r + 34
        px1 = dx1 - 18

        if s_mod == 0:
            # Show hash(K) % 4 -> % 3 remapping chaos on left + key table on right
            s_cols = [accent, mint, gold, rose]
            draw.ellipse([rcx - r, rcy - r, rcx + r, rcy + r], outline=slate, width=3)
            for k in range(4):
                a = k * (math.pi / 2.0) - math.pi / 2.0
                sx, sy = int(rcx + r * math.cos(a)), int(rcy + r * math.sin(a))
                is_dead = (k == 3 and tn >= 0.45)
                sc_col = rose if is_dead else s_cols[k]
                draw.ellipse([sx - 14, sy - 14, sx + 14, sy + 14], fill=(68, 20, 34) if is_dead else (15, 23, 42), outline=sc_col, width=3)
                draw.text((sx - 9, sy - 9), "X" if is_dead else f"S{k}", font=fonts["mono_xs"], fill=rose if is_dead else (248, 250, 252))
            # Animated key hopping erratically when N drops 4 -> 3
            hop = (t * 2.2) % 4.0
            ka = hop * (math.pi / 2.0) - math.pi / 2.0
            kx, ky = int(rcx + r * math.cos(ka)), int(rcy + r * math.sin(ka))
            draw.line([(rcx, rcy), (kx, ky)], fill=rose if tn >= 0.45 else gold, width=3)
            draw.ellipse([kx - 7, ky - 7, kx + 7, ky + 7], fill=gold, outline=(255, 255, 255), width=2)
            if px1 - px0 >= 150:
                draw.rounded_rectangle([px0, dy0 + 38, px1, dy1 - 30], radius=12, fill=(14, 24, 44), outline=rose if tn >= 0.45 else gold, width=2)
                draw.text((px0 + 12, dy0 + 48), "hash(K) % N", font=fonts["mono_sm"], fill=gold)
                draw.text((px0 + 12, dy0 + 76), "N = 4 -> N = 3" if tn >= 0.45 else "N = 4 máy chủ", font=fonts["mono_xs"], fill=rose if tn >= 0.45 else accent)
                draw.text((px0 + 12, dy0 + 102), "K=5: S1 -> S2!", font=fonts["mono_xs"], fill=rose if tn >= 0.45 else (203, 213, 225))
                draw.text((px0 + 12, dy0 + 124), "K=6: S2 -> S0!", font=fonts["mono_xs"], fill=rose if tn >= 0.45 else (203, 213, 225))
                draw.text((px0 + 12, dy0 + 150), "Lệch 75% cache!" if tn >= 0.45 else "Ổn định tạm thời", font=fonts["mono_xs"], fill=rose if tn >= 0.45 else mint)
            return

        if s_mod == 1:
            # Consistent Hashing Ring: S1 (0°), S2 (120°), S3 (240°); S2 fails at tn >= 0.5 -> arc remaps only to S3
            s2_dead = tn >= 0.50
            draw.ellipse([rcx - r, rcy - r, rcx + r, rcy + r], outline=slate, width=3)
            # Highlight the clockwise arc owned by S2 (from S1=-90° to S2=30°) shifting to S3 (150°)
            draw.arc([rcx - r, rcy - r, rcx + r, rcy + r], start=-90, end=30, fill=rose if s2_dead else mint, width=5)
            if s2_dead:
                draw.arc([rcx - r, rcy - r, rcx + r, rcy + r], start=30, end=150, fill=gold, width=4)
            srv_angles = [(-90, "S1", accent), (30, "S2", rose if s2_dead else mint), (150, "S3", gold)]
            for deg_a, s_lbl, s_col in srv_angles:
                rad_a = math.radians(deg_a)
                sx, sy = int(rcx + r * math.cos(rad_a)), int(rcy + r * math.sin(rad_a))
                dead_here = (s_lbl == "S2" and s2_dead)
                draw.ellipse([sx - 15, sy - 15, sx + 15, sy + 15], fill=(68, 20, 34) if dead_here else (15, 23, 42), outline=s_col, width=3)
                draw.text((sx - 10, sy - 9), "X" if dead_here else s_lbl, font=fonts["mono_xs"], fill=rose if dead_here else (248, 250, 252))
            # Key K traveling clockwise from -45° to S2 (30°) or continuing to S3 (150°) when S2 is dead
            target_deg = 150.0 if s2_dead else 30.0
            sub_u = ((tn - 0.50) / 0.50) if s2_dead else (tn / 0.50)
            k_deg = lerp(-45.0, target_deg, ease_out_cubic(min(1.0, sub_u * 1.2)))
            kx, ky = int(rcx + r * math.cos(math.radians(k_deg))), int(rcy + r * math.sin(math.radians(k_deg)))
            draw.ellipse([kx - 8, ky - 8, kx + 8, ky + 8], fill=gold, outline=(255, 255, 255), width=2)
            draw.text((kx + 10, ky - 10), "K", font=fonts["mono_xs"], fill=gold)
            if px1 - px0 >= 150:
                draw.rounded_rectangle([px0, dy0 + 38, px1, dy1 - 30], radius=12, fill=(14, 24, 44), outline=gold if s2_dead else mint, width=2)
                draw.text((px0 + 12, dy0 + 48), "Vòng 0..2^32-1", font=fonts["mono_sm"], fill=gold)
                draw.text((px0 + 12, dy0 + 78), "K đi cùng chiều KĐH", font=fonts["mono_xs"], fill=(203, 213, 225))
                if s2_dead:
                    draw.text((px0 + 12, dy0 + 106), "S2 sập -> dời sang S3", font=fonts["mono_xs"], fill=gold)
                    draw.text((px0 + 12, dy0 + 132), "S1, S3 giữ nguyên!", font=fonts["mono_xs"], fill=mint)
                    draw.text((px0 + 12, dy0 + 156), "Chỉ dời ~1/N khóa", font=fonts["mono_xs"], fill=accent)
                else:
                    draw.text((px0 + 12, dy0 + 106), "K gặp S2 gần nhất", font=fonts["mono_xs"], fill=mint)
                    draw.text((px0 + 12, dy0 + 132), "Định tuyến O(log N)", font=fonts["mono_xs"], fill=accent)
            return

        # Scene 2: Virtual Nodes (12 interleaved vnodes for S1/S2/S3) + balanced load bars
        draw.ellipse([rcx - r, rcy - r, rcx + r, rcy + r], outline=slate, width=3)
        v_cols = [accent, mint, gold]
        active_v = int((t * 4.0) % 12)
        for k in range(12):
            a = k * (math.pi / 6.0) - math.pi / 2.0
            vx, vy = int(rcx + r * math.cos(a)), int(rcy + r * math.sin(a))
            vc = v_cols[k % 3]
            rad_n = 9 if k == active_v else 6
            draw.ellipse([vx - rad_n, vy - rad_n, vx + rad_n, vy + rad_n], fill=vc if k == active_v else (15, 23, 42), outline=vc, width=2)
        draw.text((rcx - 36, rcy - 10), "12 VNodes", font=fonts["mono_xs"], fill=(248, 250, 252))
        if px1 - px0 >= 150:
            draw.rounded_rectangle([px0, dy0 + 38, px1, dy1 - 30], radius=12, fill=(14, 24, 44), outline=mint, width=2)
            draw.text((px0 + 12, dy0 + 48), "VIRTUAL NODES", font=fonts["mono_sm"], fill=mint)
            bar_max = max(60, px1 - px0 - 82)
            for idx_b, (s_name, pct, bcol) in enumerate([("S1", 0.33, accent), ("S2", 0.34, mint), ("S3", 0.33, gold)]):
                by = dy0 + 82 + idx_b * 32
                draw.text((px0 + 12, by), s_name, font=fonts["mono_xs"], fill=bcol)
                bw = int(bar_max * min(1.0, pct * 2.4 * (0.65 + 0.35 * tn)))
                draw.rounded_rectangle([px0 + 42, by + 2, px0 + 42 + bw, by + 16], radius=4, fill=bcol)
                draw.text((px0 + 48 + bw, by), f"{int(pct * 100)}%", font=fonts["mono_xs"], fill=(226, 232, 240))
        return

    if diagram_type == "bell_curve":
        # 3-scene Central Limit Theorem progression:
        #   Scene 0: Raw skewed/uniform samples (n=1..5) starting to average toward center
        #   Scene 1: Gaussian Bell Curve N(mu, sigma^2/n) with shaded +-1sigma (68%) & +-2sigma (95%)
        #   Scene 2: Narrowing Standard Error SE = sigma/sqrt(n) (wide n=10 vs tall narrow n=100)
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        gx0, gy0, gx1, gy1 = dx0 + 36, dy0 + 36, dx1 - 36, dy1 - 34
        draw.line([(gx0, gy1), (gx1, gy1)], fill=(100, 116, 139), width=2)
        draw.line([(gx0, gy0), (gx0, gy1)], fill=(100, 116, 139), width=2)
        mu_x = (gx0 + gx1) // 2

        if s_mod == 0:
            # Animated histogram bars morphing from flat/skewed (n=1) into bell silhouette (n=10)
            n_bins = 13
            bw = max(12, (gx1 - gx0 - 24) // n_bins - 4)
            for b in range(n_bins):
                u = (b + 0.5) / n_bins
                flat_h = 0.42 + 0.25 * (1.0 - u)
                bell_h = math.exp(-((u - 0.5) ** 2) / 0.042)
                h_val = lerp(flat_h, bell_h, ease_out_cubic(tn))
                bx0 = gx0 + 14 + b * (bw + 4)
                by0 = int(lerp(gy1 - 4, gy0 + 18, h_val))
                col_b = accent if abs(u - 0.5) < 0.22 else (56, 120, 180)
                draw.rounded_rectangle([bx0, by0, bx0 + bw, gy1 - 2], radius=4, fill=col_b, outline=(148, 163, 184), width=1)
            n_cur = int(lerp(1, 30, tn))
            draw.text((gx1 - 150, gy0 + 2), f"Cỡ mẫu n = {n_cur}", font=fonts["mono_xs"], fill=gold)
            draw.text((mu_x - 36, gy1 + 5), "Trung bình μ", font=fonts["mono_xs"], fill=(203, 213, 225))
            return

        if s_mod == 1:
            # Shaded +-1sigma (68%) & +-2sigma (95%) under crisp bell curve
            steps = 60
            pts: List[Tuple[int, int]] = []
            for i in range(steps + 1):
                u = i / steps
                x = int(lerp(gx0 + 8, gx1 - 8, u))
                g = math.exp(-((u - 0.5) ** 2) / 0.036)
                y = int(lerp(gy1 - 4, gy0 + 14, g))
                pts.append((x, y))
                if abs(u - 0.5) <= 0.14:
                    draw.line([(x, y), (x, gy1 - 2)], fill=(20, 66, 78), width=3)
                elif abs(u - 0.5) <= 0.28:
                    draw.line([(x, y), (x, gy1 - 2)], fill=(18, 42, 66), width=3)
            draw.line(pts, fill=mint, width=4)
            draw.line([(mu_x, gy0 + 14), (mu_x, gy1)], fill=gold, width=2)
            draw.text((mu_x - 34, gy0 + 4), "68% (±1σ)", font=fonts["mono_xs"], fill=gold)
            draw.text((gx1 - 128, gy0 + 26), "95% (±2σ)", font=fonts["mono_xs"], fill=accent)
            draw.text((mu_x - 6, gy1 + 4), "μ", font=fonts["mono_xs"], fill=gold)
            idx_dot = min(steps, int((0.18 + 0.64 * (0.5 + 0.5 * math.sin(t * 2.0))) * steps))
            bx, by = pts[idx_dot]
            draw.ellipse([bx - 7, by - 7, bx + 7, by + 7], fill=gold, outline=(255, 255, 255), width=2)
            return

        # Scene 2: Narrowing SE = sigma / sqrt(n) comparing wide n=10 (rose) vs sharp n=100 (mint)
        steps = 60
        pts_wide: List[Tuple[int, int]] = []
        pts_sharp: List[Tuple[int, int]] = []
        sharp_var = lerp(0.055, 0.012, ease_out_cubic(tn))
        for i in range(steps + 1):
            u = i / steps
            x = int(lerp(gx0 + 8, gx1 - 8, u))
            gw = 0.52 * math.exp(-((u - 0.5) ** 2) / 0.075)
            gs = math.exp(-((u - 0.5) ** 2) / sharp_var)
            pts_wide.append((x, int(lerp(gy1 - 4, gy0 + 14, gw))))
            pts_sharp.append((x, int(lerp(gy1 - 4, gy0 + 14, gs))))
        draw.line(pts_wide, fill=rose, width=3)
        draw.line(pts_sharp, fill=mint, width=4)
        draw.text((gx0 + 12, gy0 + 6), "n nhỏ (rộng)", font=fonts["mono_xs"], fill=rose)
        draw.text((gx1 - 168, gy0 + 6), "n lớn: SE = σ/√n", font=fonts["mono_xs"], fill=mint)
        draw.text((mu_x - 6, gy1 + 4), "μ", font=fonts["mono_xs"], fill=gold)
        return

    if diagram_type == "activation_curve":
        # Catalyst Reaction Coordinate Energy Profile:
        # Reactants shelf -> high uncatalyzed Ea barrier (rose) vs lower catalyzed Ea' barrier (mint) -> lower Products shelf (ΔH unchanged)
        gx0, gy0, gx1, gy1 = dx0 + 44, dy0 + 36, dx1 - 36, dy1 - 30
        draw.line([(gx0, gy1), (gx1, gy1)], fill=(100, 116, 139), width=2)
        draw.line([(gx0, gy0), (gx0, gy1)], fill=(100, 116, 139), width=2)
        draw.text((gx0 - 24, gy0 - 2), "E", font=fonts["mono_xs"], fill=(203, 213, 225))

        def _smoothstep(a: float, b: float, x_v: float) -> float:
            s = max(0.0, min(1.0, (x_v - a) / max(1e-6, b - a)))
            return s * s * (3.0 - 2.0 * s)

        pts_uncat: List[Tuple[int, int]] = []
        pts_cat: List[Tuple[int, int]] = []
        steps = 64
        r_lvl, p_lvl = 0.44, 0.16
        for i in range(steps + 1):
            u = i / float(steps)
            px = int(lerp(gx0 + 8, gx1 - 8, u))
            base = lerp(r_lvl, p_lvl, _smoothstep(0.22, 0.74, u))
            bump = math.exp(-(((u - 0.46) / 0.135) ** 2))
            y_hi = min(0.95, base + 0.56 * bump)
            y_lo = min(0.95, base + 0.24 * bump)
            pts_uncat.append((px, int(lerp(gy1 - 6, gy0 + 4, y_hi))))
            pts_cat.append((px, int(lerp(gy1 - 6, gy0 + 4, y_lo))))

        # Horizontal reactant reference line (dashed) to show Ea and Ea' drop clearly
        y_react = int(lerp(gy1 - 6, gy0 + 4, r_lvl))
        y_prod = int(lerp(gy1 - 6, gy0 + 4, p_lvl))
        peak_x = int(lerp(gx0 + 8, gx1 - 8, 0.46))
        for seg_x in range(gx0 + 12, gx1 - 20, 14):
            draw.line([(seg_x, y_react), (min(gx1 - 18, seg_x + 7), y_react)], fill=(71, 85, 105), width=2)

        # Draw uncatalyzed (rose) and catalyzed (mint) reaction paths
        draw.line(pts_uncat, fill=rose, width=3)
        draw.line(pts_cat, fill=mint, width=4)

        # Vertical Ea / Ea' / ΔH markers (placed cleanly clear of curves)
        peak_hi_y = pts_uncat[int(0.46 * steps)][1]
        peak_lo_y = pts_cat[int(0.46 * steps)][1]
        draw.line([(peak_x - 14, peak_hi_y), (peak_x - 14, y_react)], fill=rose, width=2)
        draw.text((peak_x - 46, (peak_hi_y + peak_lo_y) // 2 - 12), "Ea", font=fonts["mono_xs"], fill=rose)
        draw.line([(peak_x + 14, peak_lo_y), (peak_x + 14, y_react)], fill=mint, width=2)
        draw.text((peak_x + 22, y_react + 4), "Ea'", font=fonts["mono_xs"], fill=mint)

        # ΔH bracket on right (unchanged enthalpy)
        dh_x = gx1 - 38
        draw.line([(dh_x, y_react), (dh_x, y_prod)], fill=gold, width=2)
        draw.text((dh_x - 36, (y_react + y_prod) // 2 - 8), "ΔH", font=fonts["mono_xs"], fill=gold)

        # Reactant / Product labels
        draw.text((gx0 + 14, y_react - 22), "Chất đầu", font=fonts["mono_xs"], fill=(203, 213, 225))
        draw.text((gx1 - 132, y_prod - 22), "Sản phẩm", font=fonts["mono_xs"], fill=accent)

        # Animated glowing reactant molecule climbing over the lower catalyzed path
        idx_dot = min(steps, int(((t * 0.45 + t_norm * 0.4) % 1.0) * steps))
        bx, by = pts_cat[idx_dot]
        draw.ellipse([bx - 12, by - 12, bx + 12, by + 12], outline=mint, width=2)
        draw.ellipse([bx - 7, by - 7, bx + 7, by + 7], fill=gold, outline=(255, 255, 255), width=2)
        return

    if diagram_type == "light_clock":
        # Special Relativity Einstein Light Clock: stationary vertical photon (v=0) vs moving diagonal zig-zag photon (v=0.866c -> gamma=2)
        pad_l = 28
        mid_x = dx0 + int(dw * 0.36)
        # Left panel: Stationary clock (v = 0)
        lx0, lx1 = dx0 + pad_l, mid_x - 16
        my_top, my_bot = dy0 + 54, dy1 - 38
        draw.rounded_rectangle([lx0, dy0 + 30, lx1, dy1 - 24], radius=12, fill=(10, 22, 42), outline=slate, width=2)
        draw.text((lx0 + 12, dy0 + 34), "v = 0  (Δt)", font=fonts["mono_xs"], fill=mint)
        lcx = (lx0 + lx1) // 2
        draw.line([(lcx - 36, my_top), (lcx + 36, my_top)], fill=(203, 213, 225), width=4)
        draw.line([(lcx - 36, my_bot), (lcx + 36, my_bot)], fill=(203, 213, 225), width=4)
        draw.line([(lcx, my_top + 4), (lcx, my_bot - 4)], fill=(45, 90, 90), width=2)
        # Vertical bounce (2 full ticks per cycle)
        ph_v = (t * 1.4) % 2.0
        u_v = ph_v if ph_v <= 1.0 else (2.0 - ph_v)
        py_v = int(lerp(my_bot - 6, my_top + 6, u_v))
        draw.ellipse([lcx - 8, py_v - 8, lcx + 8, py_v + 8], fill=mint, outline=(255, 255, 255), width=2)

        # Right panel: Moving clock at v = 0.866c (diagonal zig-zag path 2x longer -> 1 tick per cycle!)
        rx0, rx1 = mid_x + 8, dx1 - pad_l
        draw.rounded_rectangle([rx0, dy0 + 30, rx1, dy1 - 24], radius=12, fill=(14, 20, 44), outline=accent, width=2)
        draw.text((rx0 + 14, dy0 + 34), "v = 0.866c  (Δt' = 2·Δt)", font=fonts["mono_xs"], fill=gold)
        zx0, zx1 = rx0 + 28, rx1 - 28
        z_mid = (zx0 + zx1) // 2
        # Diagonal light path zig-zag
        draw.line([(zx0, my_bot - 4), (z_mid, my_top + 4), (zx1, my_bot - 4)], fill=gold, width=3)
        # Moving mirrors gliding across with photon
        u_m = (t * 0.7) % 1.0  # Half frequency because hypotenuse is 2x longer at same speed c!
        mx_cur = int(lerp(zx0, zx1, u_m))
        draw.line([(mx_cur - 28, my_top), (mx_cur + 28, my_top)], fill=(203, 213, 225), width=4)
        draw.line([(mx_cur - 28, my_bot), (mx_cur + 28, my_bot)], fill=(203, 213, 225), width=4)
        py_m = int(lerp(my_bot - 6, my_top + 6, u_m * 2.0 if u_m <= 0.5 else (1.0 - u_m) * 2.0))
        draw.ellipse([mx_cur - 9, py_m - 9, mx_cur + 9, py_m + 9], fill=gold, outline=(255, 255, 255), width=2)
        return

    if diagram_type == "meissner_levitation":
        # Superconductivity 3-scene physics progression (REGRESSION m811_job_1796986771019_1b23b0):
        #   Scene 0: R(T) phase-transition cliff (Cu I²R loss vs Superconductor R = 0 Ω at T < Tc) + persistent current ring
        #   Scene 1: 2-panel mechanism — BCS Cooper pair gliding through phonon lattice + Meissner B = 0 levitation / flux pinning
        #   Scene 2: 3-column real-world tech showcase — MRI 3T coil, SCMaglev 603 km/h train, 15 mK Transmon Qubit
        s_mod = int(scene_idx) % 3
        emerald = (16, 185, 129)
        violet = (167, 139, 250)
        u_loop = (t * 0.24) % 1.0

        if s_mod == 0:
            # Left panel: R(T) cliff chart comparing Normal Copper vs Superconductor
            lx0, ly0, lx1, ly1 = dx0 + 18, dy0 + 36, dx0 + int(dw * 0.56), dy1 - 24
            draw.rounded_rectangle([lx0, ly0, lx1, ly1], radius=12, fill=(9, 17, 36), outline=(51, 65, 85), width=2)
            ax0, ay1_ax = lx0 + 44, ly1 - 36
            ax1, ay0_ax = lx1 - 22, ly0 + 30
            draw.line([(ax0, ay0_ax), (ax0, ay1_ax), (ax1, ay1_ax)], fill=(148, 163, 184), width=2)
            draw.text((lx0 + 14, ly0 + 8), "R(T) vs Nhiệt độ T", font=fonts["mono_xs"], fill=accent)
            draw.text((ax1 - 28, ay1_ax + 6), "T(K)", font=fonts["mono_xs"], fill=(148, 163, 184))
            draw.text((lx0 + 8, ay0_ax - 4), "R", font=fonts["mono_xs"], fill=(148, 163, 184))

            # Normal metal (Copper): monotonic linear decrease, never reaches 0
            cu_pts = [
                (int(lerp(ax0 + 6, ax1 - 10, i / 20.0)), int(lerp(ay1_ax - 38, ay0_ax + 12, i / 20.0)))
                for i in range(21)
            ]
            draw.line(cu_pts, fill=rose, width=3)
            draw.text((ax1 - 134, ay0_ax - 10), "Đồng: I²R nóng", font=fonts["mono_xs"], fill=rose)

            # Superconductor curve: drops vertically at Tc to R = 0 Ω!
            tc_x = int(lerp(ax0 + 10, ax1 - 10, 0.44))
            sc_pts = [
                (ax0 + 6, ay1_ax - 3),
                (tc_x, ay1_ax - 3),
                (tc_x + 4, int(lerp(ay1_ax - 12, ay0_ax + 26, 0.42))),
                (ax1 - 10, ay0_ax + 24),
            ]
            draw.line(sc_pts, fill=accent, width=4)
            draw.line([(tc_x, ay0_ax + 8), (tc_x, ay1_ax)], fill=gold, width=2)
            draw.text((tc_x - 10, ay1_ax + 6), "Tc", font=fonts["mono_xs"], fill=gold)
            draw.text((ax0 + 10, ay1_ax - 24), "R = 0 Ω!", font=fonts["mono_xs"], fill=emerald)

            # Animated cooling cursor sweeping right -> left across Tc
            cool_u = (t * 0.28) % 1.0
            cur_x = int(lerp(ax1 - 16, ax0 + 16, cool_u))
            if cur_x > tc_x:
                cur_y = int(lerp(ay0_ax + 24, int(lerp(ay1_ax - 12, ay0_ax + 26, 0.42)), (ax1 - 10 - cur_x) / max(1, (ax1 - 10 - tc_x))))
                dot_c = gold
            else:
                cur_y = ay1_ax - 3
                dot_c = emerald
            draw.ellipse([cur_x - 8, cur_y - 8, cur_x + 8, cur_y + 8], fill=dot_c, outline=(255, 255, 255), width=2)

            # Right panel: Persistent zero-loss superconducting current ring
            rx0, ry0, rx1, ry1 = lx1 + 14, dy0 + 36, dx1 - 18, dy1 - 24
            draw.rounded_rectangle([rx0, ry0, rx1, ry1], radius=12, fill=(9, 17, 36), outline=accent, width=2)
            rcx, rcy = (rx0 + rx1) // 2, (ry0 + ry1) // 2 + 2
            rad_x = min(98, (rx1 - rx0) // 2 - 26)
            rad_y = min(56, (ry1 - ry0) // 2 - 36)
            draw.text((rx0 + 14, ry0 + 8), "Vòng siêu dẫn vĩnh cửu", font=fonts["mono_xs"], fill=emerald)
            draw.ellipse([rcx - rad_x, rcy - rad_y, rcx + rad_x, rcy + rad_y], outline=(30, 64, 102), width=14)
            draw.ellipse([rcx - rad_x, rcy - rad_y, rcx + rad_x, rcy + rad_y], outline=accent, width=3)
            # 6 glowing electron packets orbiting smoothly without decay
            for k in range(6):
                ang = (t * 2.2 + k * (2.0 * math.pi / 6.0))
                ex = int(rcx + rad_x * math.cos(ang))
                ey = int(rcy + rad_y * math.sin(ang))
                draw.ellipse([ex - 7, ey - 7, ex + 7, ey + 7], fill=gold if k % 2 == 0 else accent, outline=(255, 255, 255), width=2)
            draw.text((rcx - 42, rcy - 10), "I = const", font=fonts["mono_xs"], fill=(255, 255, 255))
            draw.text((rx0 + 16, ry1 - 24), "Hg: 4.2K  |  YBCO: 93K", font=fonts["mono_xs"], fill=gold)
            return

        if s_mod == 1:
            # Left panel: BCS Cooper Pair gliding smoothly through ion lattice with phonon pinch
            lx0, ly0, lx1, ly1 = dx0 + 18, dy0 + 36, dx0 + int(dw * 0.49), dy1 - 24
            draw.rounded_rectangle([lx0, ly0, lx1, ly1], radius=12, fill=(9, 17, 36), outline=(56, 189, 248), width=2)
            draw.text((lx0 + 14, ly0 + 8), "Cặp Cooper (BCS + Phonon)", font=fonts["mono_xs"], fill=accent)
            # Cooper pair horizontal motion across crystal lattice
            pair_x = lerp(lx0 + 52, lx1 - 52, (t * 0.34) % 1.0)
            pair_y = (ly0 + ly1) // 2 + 8
            # Two rows of positive ions that gently flex INWARD toward the passing Cooper pair (phonon attraction)
            for row_sign in (-1, 1):
                base_iy = pair_y + row_sign * 48
                for col in range(6):
                    ix = int(lerp(lx0 + 34, lx1 - 34, col / 5.0))
                    dist = abs(ix - pair_x)
                    pinch = int(max(0.0, 1.0 - dist / 85.0) * 14)
                    iy = base_iy - row_sign * pinch
                    ic = gold if pinch > 4 else (99, 102, 241)
                    draw.ellipse([ix - 9, iy - 9, ix + 9, iy + 9], fill=(15, 23, 42), outline=ic, width=2)
                    draw.text((ix - 4, iy - 8), "+", font=fonts["mono_xs"], fill=ic)
            # Paired Cooper electrons linked by a glowing phonon bond
            e1x, e2x = int(pair_x - 22), int(pair_x + 22)
            draw.line([(e1x, pair_y), (e2x, pair_y)], fill=gold, width=4)
            for ex in (e1x, e2x):
                draw.ellipse([ex - 12, pair_y - 12, ex + 12, pair_y + 12], fill=accent, outline=(255, 255, 255), width=2)
                draw.text((ex - 5, pair_y - 8), "e-", font=fonts["mono_xs"], fill=(7, 11, 24))
            draw.text((lx0 + 14, ly1 - 24), "Lướt đồng bộ — không tán xạ", font=fonts["mono_xs"], fill=emerald)

            # Right panel: Meissner Effect (B = 0) + Flux Pinning levitation
            rx0, ry0, rx1, ry1 = lx1 + 14, dy0 + 36, dx1 - 18, dy1 - 24
            draw.rounded_rectangle([rx0, ry0, rx1, ry1], radius=12, fill=(9, 17, 36), outline=accent, width=2)
            draw.text((rx0 + 14, ry0 + 8), "Hiệu ứng Meissner (B = 0)", font=fonts["mono_xs"], fill=gold)
            mcx, mcy = (rx0 + rx1) // 2, (ry0 + ry1) // 2 + 12
            disc_w, disc_h = min(200, (rx1 - rx0) - 90), 38
            disc_y0 = mcy + 18
            disc_y1 = disc_y0 + disc_h
            # Dynamic expelled B-field arches pulsing smoothly around the disc
            pulse = 1.0 + 0.06 * math.sin(t * 4.0)
            for k_arc, (rx_a, ry_a) in enumerate(((int((disc_w // 2 + 26) * pulse), 52), (int((disc_w // 2 + 52) * pulse), 72))):
                pts_l: List[Tuple[int, int]] = []
                pts_r: List[Tuple[int, int]] = []
                for i in range(21):
                    u = i / 20.0
                    ang = lerp(-math.pi * 0.42, math.pi * 0.46, u)
                    pts_r.append((int(mcx + rx_a * math.cos(ang)), int(mcy + 6 + ry_a * math.sin(ang))))
                    pts_l.append((int(mcx - rx_a * math.cos(ang)), int(mcy + 6 + ry_a * math.sin(ang))))
                col_b = accent if k_arc == 0 else (56, 189, 248)
                draw.line(pts_r, fill=col_b, width=2)
                draw.line(pts_l, fill=col_b, width=2)
            draw.rounded_rectangle([mcx - disc_w // 2, disc_y0, mcx + disc_w // 2, disc_y1], radius=12, fill=(10, 44, 66), outline=accent, width=3)
            draw.text((mcx - 62, disc_y0 + 10), "SIÊU DẪN (B=0)", font=fonts["mono_xs"], fill=accent)
            bob = int(8 * math.sin(t * 3.6))
            mag_w, mag_h = 112, 32
            my0 = mcy - 44 + bob
            my1 = my0 + mag_h
            draw.rounded_rectangle([mcx - mag_w // 2, my0, mcx, my1], radius=7, fill=rose, outline=(254, 205, 211), width=2)
            draw.rounded_rectangle([mcx, my0, mcx + mag_w // 2, my1], radius=7, fill=(37, 99, 235), outline=(191, 219, 254), width=2)
            draw.text((mcx - mag_w // 2 + 18, my0 + 6), "N", font=fonts["bold_xs"], fill=(255, 255, 255))
            draw.text((mcx + 20, my0 + 6), "S", font=fonts["bold_xs"], fill=(255, 255, 255))
            draw.text((rx0 + 14, ry1 - 24), "Loại II: Khóa từ thông giữ ổn định", font=fonts["mono_xs"], fill=(191, 219, 254))
            return

        # Scene 2 (s_mod == 2): 3-column animated technology showcase (MRI 3T | SCMaglev 603 km/h | Transmon Qubit 15 mK)
        gap = 12
        pad_x = 18
        col_w = (dw - pad_x * 2 - gap * 2) // 3
        ty0, ty1 = dy0 + 36, dy1 - 24
        for idx_c in range(3):
            cx0 = dx0 + pad_x + idx_c * (col_w + gap)
            cx1 = cx0 + col_w
            ccx, ccy = (cx0 + cx1) // 2, (ty0 + ty1) // 2 + 4
            border_c = (accent, gold, violet)[idx_c]
            draw.rounded_rectangle([cx0, ty0, cx1, ty1], radius=12, fill=(9, 17, 36), outline=border_c, width=2)

            if idx_c == 0:
                draw.text((cx0 + 14, ty0 + 8), "1. Máy MRI 3T", font=fonts["mono_xs"], fill=accent)
                # Pulsing superconducting solenoid bore + concentric magnetic field rings
                for r_ring in range(3):
                    rr = int(20 + ((t * 28 + r_ring * 16) % 44))
                    draw.ellipse([ccx - rr, ccy - rr, ccx + rr, ccy + rr], outline=(56, 189, 248), width=2)
                draw.ellipse([ccx - 42, ccy - 42, ccx + 42, ccy + 42], outline=accent, width=5)
                draw.ellipse([ccx - 20, ccy - 20, ccx + 20, ccy + 20], fill=(15, 23, 42), outline=(148, 163, 184), width=2)
                draw.text((ccx - 14, ccy - 8), "3T", font=fonts["bold_xs"], fill=gold)
                draw.text((cx0 + 14, ty1 - 24), "B cực ổn định, I²R=0", font=fonts["mono_xs"], fill=(203, 213, 225))
            elif idx_c == 1:
                draw.text((cx0 + 14, ty0 + 8), "2. Tàu SCMaglev", font=fonts["mono_xs"], fill=gold)
                # Track + glowing magnetic levitation cushion + gliding aerodynamic train nose
                track_y = ccy + 28
                draw.line([(cx0 + 14, track_y), (cx1 - 14, track_y)], fill=accent, width=4)
                for k_coil in range(5):
                    kx = int(lerp(cx0 + 26, cx1 - 26, k_coil / 4.0))
                    draw.rectangle([kx - 8, track_y + 2, kx + 8, track_y + 10], fill=(37, 99, 235))
                train_shift = int(26 * math.sin(t * 2.8))
                tx0_tr = ccx - 52 + train_shift
                tx1_tr = ccx + 52 + train_shift
                ty0_tr = track_y - 34
                draw.rounded_rectangle([tx0_tr, ty0_tr, tx1_tr, track_y - 10], radius=10, fill=(241, 245, 249), outline=accent, width=2)
                draw.rectangle([tx0_tr + 14, ty0_tr + 7, tx1_tr - 18, ty0_tr + 14], fill=(15, 23, 42))
                draw.line([(tx0_tr + 8, track_y - 5), (tx1_tr - 8, track_y - 5)], fill=gold, width=2)
                draw.text((cx0 + 14, ty1 - 24), "Kỷ lục 603 km/h", font=fonts["mono_xs"], fill=gold)
            else:
                draw.text((cx0 + 14, ty0 + 8), "3. Chip Qubit", font=fonts["mono_xs"], fill=violet)
                # Superconducting transmon qubit phase ring + oscillating state vector
                draw.ellipse([ccx - 40, ccy - 40, ccx + 40, ccy + 40], outline=violet, width=3)
                draw.ellipse([ccx - 40, ccy - 14, ccx + 40, ccy + 14], outline=(99, 102, 241), width=2)
                q_ang = t * 3.1
                qx = int(ccx + 34 * math.cos(q_ang))
                qy = int(ccy + 34 * math.sin(q_ang))
                draw.line([(ccx, ccy), (qx, qy)], fill=gold, width=3)
                draw.ellipse([qx - 6, qy - 6, qx + 6, qy + 6], fill=gold, outline=(255, 255, 255), width=2)
                draw.text((ccx - 14, ccy - 62), "|0>", font=fonts["mono_xs"], fill=accent)
                draw.text((cx0 + 14, ty1 - 24), "Transmon ở 15 mK", font=fonts["mono_xs"], fill=emerald)
        return

    if diagram_type == "doppler_rings":
        # Doppler effect: the source emits one wavefront every T_EMIT seconds; each front expands at sound speed c.
        # The source moves at M*c: M=0.6 (subsonic, scenes 0 & 2) or M=1.5 (supersonic, scene 1 -> Mach cone, sin(theta)=1/M).
        # Scene 2 colours each front's approaching half (ahead of source -> blueshift) and receding half (behind -> redshift).
        sub = draw._image.crop((dx0, dy0, dx1, dy1))
        rd = ImageDraw.Draw(sub)
        s_mod = int(scene_idx) % 3
        mach = 1.5 if s_mod == 1 else 0.6
        c_px = dw * 0.20
        span = dw * 0.72
        loop_s = span / (mach * c_px)
        t_loc = float(t) % loop_s
        t_emit = 0.30
        ring_life = 3.2
        src_x0 = dw * 0.12
        obs_x = int(dw * 0.93)
        src_x = src_x0 + mach * c_px * t_loc
        ly = dh // 2
        bg = (7, 13, 28)
        cyan_c = (56, 189, 248)
        blue_c = (96, 165, 250)
        red_c = (248, 113, 113)

        if mach > 1.0:
            th = math.asin(1.0 / mach)
            L = dw * 0.95
            for sgn in (-1, 1):
                rd.line([(src_x, ly), (src_x - L * math.cos(th), ly + sgn * L * math.sin(th))], fill=gold, width=2)

        k = 0
        while k * t_emit <= t_loc:
            te = k * t_emit
            k += 1
            age = t_loc - te
            if age > ring_life:
                continue
            rad = c_px * age
            if rad < 3:
                continue
            ex = src_x0 + mach * c_px * te
            fade = 1.0 - age / ring_life
            bb = [ex - rad, ly - rad, ex + rad, ly + rad]
            if s_mod == 2:
                rd.arc(bb, start=-90, end=90, fill=lerp_rgb(bg, blue_c, 0.25 + 0.75 * fade), width=3)
                rd.arc(bb, start=90, end=270, fill=lerp_rgb(bg, red_c, 0.25 + 0.75 * fade), width=3)
            else:
                rd.ellipse(bb, outline=lerp_rgb(bg, cyan_c, 0.25 + 0.75 * fade), width=3)

        rd.ellipse([src_x - 8, ly - 8, src_x + 8, ly + 8], fill=gold, outline=(255, 255, 255), width=2)
        rd.rounded_rectangle([obs_x - 6, ly - 26, obs_x + 6, ly + 26], radius=5, fill=mint)
        if mach > 1.0:
            rd.text((int(dw * 0.05), dh - 26), "Nón Mach: sin θ = v / v_s", font=fonts["mono_xs"], fill=gold)
        elif s_mod == 2:
            rd.text((int(dw * 0.05), dh - 26), "Xanh: tới gần (λ nén)  |  Đỏ: ra xa (λ giãn)", font=fonts["mono_xs"], fill=(203, 213, 225))
        else:
            rd.text((int(dw * 0.05), dh - 26), "Nguồn di chuyển: phía trước sóng nén, phía sau giãn", font=fonts["mono_xs"], fill=(203, 213, 225))
        draw._image.paste(sub, (dx0, dy0))
        return

    if diagram_type == "wave_pulse":
        gx0, gx1 = dx0 + 24, dx1 - 24
        draw.line([(gx0, cy), (gx1, cy)], fill=slate, width=2)
        pts1: List[Tuple[int, int]] = []
        pts2: List[Tuple[int, int]] = []
        amp = max(18, dh // 3)
        for i in range(65):
            u = i / 64.0
            x = int(lerp(gx0, gx1, u))
            # Compressed front wave -> stretched tail wave
            freq = lerp(18.0, 7.0, u)
            y1w = int(cy + amp * math.sin(u * freq - t * 4.5))
            y2w = int(cy + int(amp * 0.55) * math.cos(u * 10.0 - t * 3.0))
            pts1.append((x, y1w))
            pts2.append((x, y2w))
        draw.line(pts2, fill=(56, 189, 248), width=2)
        draw.line(pts1, fill=accent, width=4)
        hx, hy = pts1[min(64, int(((t * 0.5) % 1.0) * 64))]
        draw.ellipse([hx - 8, hy - 8, hx + 8, hy + 8], fill=gold, outline=(255, 255, 255), width=2)
        return

    if diagram_type == "cmb_skymap":
        # Planck-style Mollweide full-sky CMB thermal anisotropy oval (2.725 K +- 18 uK) + scanning meridian
        ow = max(140, min(dw - 64, int(dh * 1.95)))
        oh = max(76, min(dh - 54, ow // 2))
        rw, rh = min(200, ow), min(100, oh)
        xs = np.linspace(-1.0, 1.0, rw, dtype=np.float32)
        ys = np.linspace(-1.0, 1.0, rh, dtype=np.float32)
        XX, YY = np.meshgrid(xs, ys)
        inside = (XX * XX + YY * YY) <= 1.0
        ph = float(t * 0.35 + scene_idx * 0.9)
        # Multi-scale harmonic anisotropy turbulence (mimics Planck l=2..200 acoustic peaks)
        val = (
            0.35 * np.sin(XX * 7.5 + ph) * np.cos(YY * 6.0 - ph * 0.6)
            + 0.28 * np.sin((XX * 13.0 - YY * 11.0) + 1.4)
            + 0.22 * np.cos((XX * 19.0 + YY * 17.0) - ph * 0.8)
            + 0.15 * np.sin((XX * 29.0 - YY * 23.0))
        )
        u_map = np.clip((val + 1.0) * 0.5, 0.0, 1.0)
        # ESA Planck palette: deep blue -> cyan -> warm yellow -> orange-red
        r_ch = np.where(inside, np.clip((u_map - 0.35) * 390.0, 10, 248), 7).astype(np.uint8)
        g_ch = np.where(inside, np.clip(np.sin(u_map * math.pi) * 230.0 + 25.0, 16, 240), 13).astype(np.uint8)
        b_ch = np.where(inside, np.clip((1.0 - u_map * 0.95) * 245.0, 22, 245), 28).astype(np.uint8)
        tile = Image.fromarray(np.stack([r_ch, g_ch, b_ch], axis=-1), mode="RGB").resize((ow, oh), Image.Resampling.BILINEAR)
        ox0, oy0 = cx - ow // 2, cy - oh // 2
        draw._image.paste(tile, (ox0, oy0))
        draw.ellipse([ox0, oy0, ox0 + ow, oy0 + oh], outline=gold, width=2)
        # Subtle animated scanning meridian curve across the sky map
        scan_x = int(lerp(ox0 + 24, ox0 + ow - 24, (t * 0.25) % 1.0))
        u_sx = (scan_x - cx) / max(1.0, ow * 0.5)
        if abs(u_sx) < 0.98:
            hy_s = int((oh * 0.5) * math.sqrt(max(0.0, 1.0 - u_sx * u_sx)))
            draw.line([(scan_x, cy - hy_s), (scan_x, cy + hy_s)], fill=(255, 255, 255), width=2)
        draw.text((ox0 + 6, oy0 + oh + 4), "-200 µK  <  2.725 K  <  +200 µK", font=fonts["mono_xs"], fill=accent)
        return

    if diagram_type == "diffusion_denoise":
        # Reverse Diffusion AI: 3 progressive square tiles (Pure Noise t=T -> Partial Denoise -> Crisp Star Image t=0)
        tile_s = max(64, min((dw - 136) // 3, dh - 96))
        gap_t = max(28, min(52, (dw - 3 * tile_s - 48) // 2))
        tot_w = 3 * tile_s + 2 * gap_t
        tx_start = cx - tot_w // 2
        ty0 = cy - tile_s // 2 + 14
        # Precompute clean glowing geometric target emblem (56x56)
        gs = 56
        gx = np.linspace(-1.0, 1.0, gs, dtype=np.float32)
        GX, GY = np.meshgrid(gx, gx)
        rr = np.sqrt(GX * GX + GY * GY)
        ang = np.arctan2(GY, GX)
        star = np.exp(-((rr - (0.38 + 0.14 * np.cos(5.0 * ang))) ** 2) / 0.025) + 0.85 * np.exp(-(rr * rr) / 0.09)
        clean_r = np.clip(star * 245.0 + 12.0, 8, 252)
        clean_g = np.clip(star * 215.0 + 24.0, 14, 248)
        clean_b = np.clip((1.0 - rr * 0.45) * 140.0 + star * 115.0, 24, 255)
        clean_rgb = np.stack([clean_r, clean_g, clean_b], axis=-1)
        rng = np.random.default_rng(42 + scene_idx * 7)
        noise_rgb = rng.uniform(15.0, 240.0, size=clean_rgb.shape).astype(np.float32)
        denoise_prog = ease_out_cubic(min(1.0, t_norm * 1.15))
        stages = [
            (0.95, "t = T (Nhiễu)"),
            (max(0.18, 0.58 - 0.30 * denoise_prog), "t = T/2"),
            (max(0.0, 0.22 * (1.0 - denoise_prog)), "t = 0 (Ảnh nét)"),
        ]
        for idx_s, (n_lvl, lbl_s) in enumerate(stages):
            tx = tx_start + idx_s * (tile_s + gap_t)
            blend = np.clip((1.0 - n_lvl) * clean_rgb + n_lvl * noise_rgb, 0, 255).astype(np.uint8)
            im_t = Image.fromarray(blend, mode="RGB").resize((tile_s, tile_s), Image.Resampling.NEAREST if idx_s == 0 else Image.Resampling.BILINEAR)
            draw._image.paste(im_t, (tx, ty0))
            out_col = gold if idx_s == 2 else (accent if idx_s == 1 else slate)
            draw.rectangle([tx, ty0, tx + tile_s, ty0 + tile_s], outline=out_col, width=3 if idx_s == 2 else 2)
            draw.text((tx, ty0 - 22), lbl_s, font=fonts["mono_xs"], fill=out_col)
            if idx_s < 2:
                ax0, ax1 = tx + tile_s + 6, tx + tile_s + gap_t - 6
                draw.line([(ax0, cy + 4), (ax1, cy + 4)], fill=gold, width=3)
                draw.polygon([(ax1, cy + 4), (ax1 - 9, cy - 2), (ax1 - 9, cy + 10)], fill=gold)
        return

    if diagram_type == "q_gridworld":
        # Q-Learning 4x4 RL GridWorld: obstacles, gold Goal (+10), glowing Q-table heat, and animated agent following optimal path
        cell = max(26, min((dh - 62) // 4, (dw - 180) // 5))
        gw = 4 * cell
        gx0 = dx0 + max(32, (dw - gw - 140) // 2)
        gy0 = cy - gw // 2 + 6
        walls = {(1, 1), (2, 2)}
        path = [(0, 0), (0, 1), (0, 2), (0, 3), (1, 3), (2, 3), (3, 3)]
        step_f = ((t * 1.35 + scene_idx * 1.5) % len(path))
        cur_idx = int(step_f) % len(path)
        for r in range(4):
            for c in range(4):
                xa, ya = gx0 + c * cell, gy0 + r * cell
                if (r, c) in walls:
                    draw.rectangle([xa, ya, xa + cell - 3, ya + cell - 3], fill=(46, 18, 28), outline=rose, width=2)
                    draw.text((xa + cell // 2 - 5, ya + cell // 2 - 9), "X", font=fonts["mono_xs"], fill=rose)
                elif (r, c) == (3, 3):
                    draw.rectangle([xa, ya, xa + cell - 3, ya + cell - 3], fill=(48, 42, 14), outline=gold, width=3)
                    draw.text((xa + 6, ya + cell // 2 - 9), "+10", font=fonts["mono_xs"], fill=gold)
                else:
                    on_path = (r, c) in path[:cur_idx + 1]
                    fc = (18, 44, 62) if on_path else (14, 22, 40)
                    oc = mint if on_path else slate
                    draw.rectangle([xa, ya, xa + cell - 3, ya + cell - 3], fill=fc, outline=oc, width=2 if on_path else 1)
        # Draw optimal trajectory trail + animated RL Agent dot
        for i in range(cur_idx):
            r0, c0 = path[i]
            r1, c1 = path[i + 1]
            draw.line(
                [(gx0 + c0 * cell + cell // 2, gy0 + r0 * cell + cell // 2),
                 (gx0 + c1 * cell + cell // 2, gy0 + r1 * cell + cell // 2)],
                fill=mint, width=3,
            )
        ar, ac = path[cur_idx]
        ax_p = gx0 + ac * cell + cell // 2
        ay_p = gy0 + ar * cell + cell // 2
        draw.ellipse([ax_p - 10, ay_p - 10, ax_p + 10, ay_p + 10], fill=accent, outline=(255, 255, 255), width=2)
        rx_q = gx0 + gw + 24
        if rx_q + 110 < dx1:
            q_val = 1.4 + cur_idx * 1.43
            draw.text((rx_q, gy0 + 12), f"BƯỚC: {cur_idx}/{len(path) - 1}", font=fonts["mono_xs"], fill=accent)
            draw.text((rx_q, gy0 + 44), f"Q = +{q_val:.1f}", font=fonts["bold_sm"], fill=gold)
            draw.text((rx_q, gy0 + 82), "ĐÍCH: +10", font=fonts["mono_xs"], fill=mint)
        return

    if diagram_type == "clusters":
        # 3-scene K-Means Clustering progression:
        #   Scene 0: Init K=3 centroids C1/C2/C3 over unlabeled data cloud
        #   Scene 1: Assign each point to nearest centroid with dashed spokes
        #   Scene 2: Recompute centroids -> tight converged clusters with boundary rings
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        centers = [
            (dx0 + int(dw * 0.24), dy0 + int(dh * 0.44), accent, "C1"),
            (dx0 + int(dw * 0.72), dy0 + int(dh * 0.40), mint, "C2"),
            (dx0 + int(dw * 0.48), dy0 + int(dh * 0.74), gold, "C3"),
        ]
        pull = 0.15 if s_mod == 0 else (lerp(0.25, 0.65, ease_out_cubic(tn)) if s_mod == 1 else lerp(0.70, 1.0, ease_out_cubic(tn)))
        for ci, (ccx, ccy, col, clbl) in enumerate(centers):
            if s_mod == 2:
                ring_r = int(lerp(42, 32, tn))
                draw.ellipse([ccx - ring_r, ccy - ring_r, ccx + ring_r, ccy + ring_r], outline=col, width=2)
            for k in range(6):
                a = k * (math.pi / 3.0) + ci * 0.55 + t * (0.25 if s_mod < 2 else 0.12)
                dist = lerp(48, 16 + (k % 3) * 7, pull)
                px, py = int(ccx + dist * math.cos(a)), int(ccy + dist * math.sin(a))
                if s_mod == 1:
                    draw.line([(px, py), (ccx, ccy)], fill=(51, 65, 85), width=1)
                pcol = (148, 163, 184) if s_mod == 0 else col
                draw.ellipse([px - 5, py - 5, px + 5, py + 5], fill=pcol)
            # Centroid marker + label
            cx_m = int(ccx + (18 * (1.0 - tn) * (1 if ci % 2 == 0 else -1) if s_mod < 2 else 0))
            draw.ellipse([cx_m - 10, ccy - 10, cx_m + 10, ccy + 10], fill=(255, 255, 255), outline=col, width=3)
            draw.text((cx_m + 12, ccy - 10), clbl, font=fonts["mono_xs"], fill=col)
        step_txt = ["B1: Khởi tạo K=3 tâm", "B2: Gán cụm gần nhất", "B3: Cập nhật tâm => Hội tụ!"][s_mod]
        stw = draw.textbbox((0, 0), step_txt, font=fonts["mono_xs"])[2]
        draw.text((dx1 - stw - 18, dy0 + 14), step_txt, font=fonts["mono_xs"], fill=gold if s_mod == 2 else accent)
        return

    if diagram_type == "loss_valley":
        # 3-scene Gradient Descent progression on convex L(theta):
        #   Scene 0: Tangent slope & update step theta <- theta - eta * grad(L)
        #   Scene 1: Learning rate eta contrast (smooth gold vs oscillating rose overshoot)
        #   Scene 2: Global minimum theta* convergence (grad(L) = 0, Loss -> min)
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        gx0, gy0, gx1, gy1 = dx0 + 40, dy0 + 36, dx1 - 40, dy1 - 32
        draw.line([(gx0, gy1), (gx1, gy1)], fill=(100, 116, 139), width=2)
        draw.line([(gx0, gy0), (gx0, gy1)], fill=(100, 116, 139), width=2)
        steps = 48
        pts: List[Tuple[int, int]] = []
        for i in range(steps + 1):
            u = i / steps
            s = (u - 0.5) * 2.0
            x = int(lerp(gx0 + 10, gx1 - 10, u))
            y = int(lerp(gy1 - 14, gy0 + 10, s * s))
            pts.append((x, y))
        draw.line(pts, fill=accent, width=4)
        min_x, min_y = pts[steps // 2]
        draw.ellipse([min_x - 7, min_y - 7, min_x + 7, min_y + 7], fill=mint, outline=(255, 255, 255), width=2)
        draw.text((min_x - 28, gy1 + 4), "θ* (min)", font=fonts["mono_xs"], fill=mint)
        draw.text((gx0 + 8, gy0 + 2), "L(θ)", font=fonts["mono_xs"], fill=accent)

        if s_mod == 1:
            # Overshooting zigzag (rose) for too-large learning rate eta vs smooth gold ball
            zig_u = [0.12, 0.86, 0.16, 0.82, 0.22]
            for k in range(len(zig_u) - 1):
                ua, ub = zig_u[k], zig_u[k + 1]
                pa = (int(lerp(gx0 + 10, gx1 - 10, ua)), int(lerp(gy1 - 14, gy0 + 10, ((ua - 0.5) * 2) ** 2)))
                pb = (int(lerp(gx0 + 10, gx1 - 10, ub)), int(lerp(gy1 - 14, gy0 + 10, ((ub - 0.5) * 2) ** 2)))
                draw.line([pa, pb], fill=rose, width=2)
            ov_lbl = "η quá lớn: vọt lố!"
            ov_w = draw.textbbox((0, 0), ov_lbl, font=fonts["mono_xs"])[2]
            draw.text((gx1 - ov_w - 8, gy0 + 4), ov_lbl, font=fonts["mono_xs"], fill=rose)
        prog = ease_out_cubic(tn)
        cur_u = lerp(0.12, 0.36, prog) if s_mod == 0 else (lerp(0.22, 0.46, prog) if s_mod == 1 else lerp(0.36, 0.50, prog))
        trail_n = 5
        prev_pt: Optional[Tuple[int, int]] = None
        for k in range(trail_n):
            uk = lerp(0.12 if s_mod == 0 else 0.22, cur_u, k / max(1, trail_n - 1))
            sk = (uk - 0.5) * 2.0
            px = int(lerp(gx0 + 10, gx1 - 10, uk))
            py = int(lerp(gy1 - 14, gy0 + 10, sk * sk))
            if prev_pt is not None:
                draw.line([prev_pt, (px, py)], fill=gold, width=3)
            r_dot = 9 if k == trail_n - 1 else 5
            draw.ellipse([px - r_dot, py - r_dot, px + r_dot, py + r_dot], fill=gold if k == trail_n - 1 else rose, outline=(255, 255, 255), width=2 if k == trail_n - 1 else 1)
            prev_pt = (px, py)
        loss_val = ((cur_u - 0.5) * 2.0) ** 2
        lbl_gd = f"dL/dθ < 0 -> bước xuống" if s_mod == 0 else (f"η vừa: L = {loss_val:.2f}" if s_mod == 1 else f"dL/dθ ≈ 0 | L = {loss_val:.3f}")
        gd_w = draw.textbbox((0, 0), lbl_gd, font=fonts["mono_xs"])[2]
        draw.text((gx1 - gd_w - 8, gy0 + (26 if s_mod == 1 else 4)), lbl_gd, font=fonts["mono_xs"], fill=mint if s_mod == 2 else gold)
        return

    if diagram_type == "mandelbrot_set":
        # Real vectorized escape-time Mandelbrot set heatmap with smooth zoom & glowing boundary
        pad_m = 16
        mw, mh = max(64, dw - 2 * pad_m), max(56, dh - 2 * pad_m)
        rw, rh = min(260, mw), min(110, mh)
        zoom = lerp(0.88, 1.55, ease_out_cubic(min(1.0, t_norm))) * (1.0 + 0.30 * scene_idx)
        cx_c, cy_c = (-0.58, 0.0) if scene_idx == 0 else (-0.745, 0.115)
        span_x = 3.4 / zoom
        span_y = span_x * (rh / max(1, rw))
        xs = np.linspace(cx_c - span_x * 0.5, cx_c + span_x * 0.5, rw, dtype=np.float32)
        ys = np.linspace(cy_c - span_y * 0.5, cy_c + span_y * 0.5, rh, dtype=np.float32)
        C = xs[None, :] + 1j * ys[:, None]
        Z = np.zeros_like(C)
        iters = np.zeros(C.shape, dtype=np.float32)
        max_it = 28
        for it in range(max_it):
            mask = (Z.real * Z.real + Z.imag * Z.imag) <= 4.0
            Z[mask] = Z[mask] * Z[mask] + C[mask]
            iters[mask] = it + 1
        norm = iters / float(max_it)
        inside = iters >= max_it
        # Deep indigo -> cyan -> gold palette matching MathBits theme
        r_ch = np.where(inside, 6, np.clip(norm * 255 * 1.15, 8, 250)).astype(np.uint8)
        g_ch = np.where(inside, 10, np.clip(np.sin(norm * math.pi) * 235 + 20, 14, 245)).astype(np.uint8)
        b_ch = np.where(inside, 24, np.clip((1.0 - norm * 0.50) * 240, 36, 255)).astype(np.uint8)
        rgb = np.stack([r_ch, g_ch, b_ch], axis=-1)
        tile = Image.fromarray(rgb, mode="RGB").resize((mw, mh), Image.Resampling.BILINEAR)
        draw._image.paste(tile, (dx0 + pad_m, dy0 + pad_m))
        draw.rounded_rectangle([dx0 + pad_m, dy0 + pad_m, dx0 + pad_m + mw, dy0 + pad_m + mh], radius=10, outline=accent, width=2)
        return

    if diagram_type == "dart_circle":
        # Monte Carlo Pi: unit square with inscribed quarter-circle + R2 quasi-random uniform darts & live pi estimate
        side = max(72, min(dw - 160, dh - 64))
        sq_x0 = dx0 + max(32, (dw - side) // 2 - 64)
        sq_y0 = cy - side // 2 + 8
        sq_x1 = sq_x0 + side
        sq_y1 = sq_y0 + side
        draw.rectangle([sq_x0, sq_y0, sq_x1, sq_y1], fill=(12, 20, 40), outline=slate, width=3)
        # Quarter-circle arc centered at bottom-left (sq_x0, sq_y1) with radius = side
        draw.arc([sq_x0 - side, sq_y1 - side, sq_x0 + side, sq_y1 + side], start=270, end=360, fill=mint, width=4)
        n_total = max(12, min(64, int(14 + 50 * t_norm)))
        n_in = 0
        for k in range(1, n_total + 1):
            # R2 optimal 2D low-discrepancy sequence (plastic constant) -> truly uniform in [0, 1]^2
            ux = ((0.5 + (k + scene_idx * 17) * 0.7548776662466927) % 1.0)
            uy = ((0.5 + (k + scene_idx * 17) * 0.5698402909980532) % 1.0)
            inside = (ux * ux + uy * uy) <= 1.0
            if inside:
                n_in += 1
            px = int(sq_x0 + 4 + ux * (side - 8))
            py = int(sq_y1 - 4 - uy * (side - 8))
            draw.ellipse([px - 4, py - 4, px + 4, py + 4], fill=mint if inside else rose)
        pi_est = 4.0 * n_in / max(1, n_total)
        rx = sq_x1 + 26
        if rx + 90 < dx1:
            draw.text((rx, sq_y0 + 18), f"TRONG: {n_in}/{n_total}", font=fonts["mono_xs"], fill=mint)
            draw.text((rx, sq_y0 + 52), f"π ≈ {pi_est:.2f}", font=fonts["bold_md"], fill=gold)
        return

    if diagram_type == "grid_kernel":
        # 3-scene CNN Convolution progression: 5x5 Input Matrix * 3x3 Kernel -> 3x3 Feature Map + live sum readout
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        cell = max(20, min((dh - 78) // 5, (dw - 190) // 9))
        grid_w = 5 * cell
        gx0 = dx0 + max(28, (dw - grid_w - 3 * cell - 86) // 2)
        gy0 = cy - grid_w // 2 + 8
        step_pos = min(8, int((s_mod * 3 + tn * 3.0))) if s_mod < 2 else min(8, int(tn * 9.0))
        kr, kc = step_pos // 3, step_pos % 3
        draw.text((gx0, gy0 - 22), "Ảnh vào 5×5 (Kernel 3×3)", font=fonts["mono_xs"], fill=accent)
        for r in range(5):
            for c in range(5):
                x_a = gx0 + c * cell
                y_a = gy0 + r * cell
                in_k = (kr <= r < kr + 3) and (kc <= c < kc + 3)
                fill_c = (28, 48, 84) if in_k else (15, 23, 42)
                out_c = gold if in_k else slate
                draw.rectangle([x_a, y_a, x_a + cell - 2, y_a + cell - 2], fill=fill_c, outline=out_c, width=2 if in_k else 1)
                val_px = (r + c) % 2
                draw.text((x_a + max(4, cell // 2 - 4), y_a + max(2, cell // 2 - 8)), str(val_px), font=fonts["mono_xs"], fill=gold if in_k else (100, 116, 139))
        kx0, ky0 = gx0 + kc * cell, gy0 + kr * cell
        draw.rectangle([kx0, ky0, kx0 + 3 * cell - 2, ky0 + 3 * cell - 2], outline=gold, width=3)
        ox0 = gx0 + grid_w + 74
        oy0 = cy - (3 * cell) // 2 + 8
        draw.line([(gx0 + grid_w + 10, cy + 8), (ox0 - 10, cy + 8)], fill=accent, width=3)
        sig_lbl = "Σ(I·K)"
        sig_w = draw.textbbox((0, 0), sig_lbl, font=fonts["mono_xs"])[2]
        draw.text((gx0 + grid_w + (74 - sig_w) // 2, cy - 18), sig_lbl, font=fonts["mono_xs"], fill=gold)
        draw.text((ox0 - 8, oy0 - 22), "Feature Map 3×3", font=fonts["mono_xs"], fill=mint)
        for r in range(3):
            for c in range(3):
                xa, ya = ox0 + c * cell, oy0 + r * cell
                done = (r * 3 + c) <= step_pos
                is_cur = (r == kr and c == kc)
                fc = gold if is_cur else (mint if (done and s_mod == 2) else (accent if done else (15, 23, 42)))
                draw.rectangle([xa, ya, xa + cell - 2, ya + cell - 2], fill=fc, outline=(255, 255, 255) if is_cur else slate, width=2)
                if done:
                    fval = 3 + ((r + c) % 3)
                    draw.text((xa + max(4, cell // 2 - 4), ya + max(2, cell // 2 - 8)), str(fval), font=fonts["mono_xs"], fill=(15, 23, 42))
        return

    if diagram_type == "dp_table":
        # 0/1 Knapsack Dynamic Programming table: dp[i][w] = max(dp[i-1][w], dp[i-1][w-wi] + vi)
        # Monotonic 3-scene progression:
        #   Scene 0: fills row i=1 (w=2, v=3) across W=0..5
        #   Scene 1: fills row i=2 (w=3, v=4) across W=0..5 -> non-greedy jump dp[2][5] = 7
        #   Scene 2: fills row i=3 (w=4, v=5) then crowns dp[3][5] = 7 & traces optimal backtracking path
        items = [
            ("i=0 (rỗng)", 0, 0),
            ("i=1 w2 v3", 2, 3),
            ("i=2 w3 v4", 3, 4),
            ("i=3 w4 v5", 4, 5),
        ]
        dp_vals = [
            [0, 0, 0, 0, 0, 0],
            [0, 0, 3, 3, 3, 3],
            [0, 0, 3, 4, 4, 7],
            [0, 0, 3, 4, 5, 7],
        ]
        n_rows, n_cols = 4, 6
        row_lbl_w = min(132, max(92, int(dw * 0.17)))
        info_w = min(244, max(186, int(dw * 0.29)))
        avail_tbl_w = max(180, dw - row_lbl_w - info_w - 52)
        cell_w = max(32, min(60, avail_tbl_w // n_cols))
        cell_h = max(24, min(38, (dh - 84) // (n_rows + 1)))
        tx0 = dx0 + 20 + row_lbl_w
        ty0 = dy0 + 36 + cell_h

        tn = max(0.0, min(0.999, float(t_norm)))
        s_mod = int(scene_idx) % 3
        backtrack_phase = (s_mod == 2 and tn >= 0.65)
        if s_mod == 0:
            step_idx = min(5, int(tn * 6.0))
        elif s_mod == 1:
            step_idx = 6 + min(5, int(tn * 6.0))
        else:
            if backtrack_phase:
                step_idx = 17
            else:
                step_idx = 12 + min(5, int((tn / 0.65) * 6.0))

        ar = 1 + (step_idx // n_cols)
        ac = step_idx % n_cols
        _, wi_cur, vi_cur = items[ar]
        can_take = ac >= wi_cur
        # Exact optimal backtracking trail for dp[3][5]=7: (3,5)->(2,5) [skip i=3], (2,5)->(1,2) [take i=2], (1,2)->(0,0) [take i=1]
        bt_nodes = {(3, 5), (2, 5), (1, 2), (0, 0)}

        # Column headers W=0..5
        for c in range(n_cols):
            cx_c = tx0 + c * cell_w
            is_col_hi = (c == 5) if backtrack_phase else (c == ac)
            draw.text((cx_c + max(4, cell_w // 2 - 14), ty0 - cell_h + 4), f"W={c}", font=fonts["mono_xs"], fill=mint if (backtrack_phase and c == 5) else (accent if is_col_hi else (148, 163, 184)))

        # Draw rows and DP cells
        for r in range(n_rows):
            ry = ty0 + r * cell_h
            lbl_r = items[r][0]
            lbl_col = (mint if r in (1, 2) else (148, 163, 184)) if backtrack_phase else (gold if r == ar else (148, 163, 184))
            draw.text((dx0 + 18, ry + max(2, cell_h // 2 - 9)), lbl_r, font=fonts["mono_xs"], fill=lbl_col)
            for c in range(n_cols):
                cx_c = tx0 + c * cell_w
                is_active = (not backtrack_phase) and (r == ar and c == ac)
                is_skip_src = (not backtrack_phase) and (r == ar - 1 and c == ac)
                is_take_src = (not backtrack_phase) and (can_take and r == ar - 1 and c == ac - wi_cur)
                is_filled = (r == 0) or ((r - 1) * n_cols + c <= step_idx)
                is_opt = (r == 3 and c == 5 and is_filled)
                is_bt = backtrack_phase and ((r, c) in bt_nodes)

                if is_opt and backtrack_phase:
                    fc, oc, tc = (66, 52, 16), gold, (255, 255, 255)
                elif is_bt:
                    fc, oc, tc = (16, 62, 48), mint, mint
                elif is_active:
                    fc, oc, tc = (66, 52, 16), gold, (255, 255, 255)
                elif is_take_src:
                    fc, oc, tc = (16, 56, 48), mint, mint
                elif is_skip_src:
                    fc, oc, tc = (18, 46, 76), accent, accent
                elif is_opt:
                    fc, oc, tc = (16, 62, 46), mint, mint
                elif is_filled:
                    fc, oc, tc = (18, 30, 52), (51, 65, 85), (226, 232, 240)
                else:
                    fc, oc, tc = (10, 16, 30), (34, 45, 66), (71, 85, 105)

                draw.rectangle([cx_c, ry, cx_c + cell_w - 3, ry + cell_h - 3], fill=fc, outline=oc, width=2 if (is_active or is_skip_src or is_take_src or is_opt or is_bt) else 1)
                val_txt = str(dp_vals[r][c]) if is_filled else "?"
                draw.text((cx_c + max(6, cell_w // 2 - 6), ry + max(2, cell_h // 2 - 9)), val_txt, font=fonts["mono_xs"], fill=tc)

        # Recurrence or Backtracking connector lines
        if backtrack_phase:
            bt_edges = [((3, 5), (2, 5), accent), ((2, 5), (1, 2), mint), ((1, 2), (0, 0), mint)]
            for (r1, c1), (r2, c2), ecol in bt_edges:
                x1e = tx0 + c1 * cell_w + cell_w // 2 - 1
                y1e = ty0 + r1 * cell_h + 2
                x2e = tx0 + c2 * cell_w + cell_w // 2 - 1
                y2e = ty0 + r2 * cell_h + cell_h - 4
                draw.line([(x1e, y1e), (x2e, y2e)], fill=ecol, width=3)
        else:
            act_cx = tx0 + ac * cell_w + cell_w // 2 - 1
            act_cy = ty0 + ar * cell_h + 2
            skip_cy = ty0 + (ar - 1) * cell_h + cell_h - 4
            draw.line([(act_cx, skip_cy), (act_cx, act_cy)], fill=accent, width=2)
            if can_take:
                take_cx = tx0 + (ac - wi_cur) * cell_w + cell_w // 2 - 1
                draw.line([(take_cx, skip_cy), (act_cx - 4, act_cy)], fill=mint, width=2)

        # Right live recurrence / optimal backtracking panel
        px0 = tx0 + n_cols * cell_w + 14
        px1 = dx1 - 16
        py0 = dy0 + 36
        py1 = dy1 - 28
        panel_h = py1 - py0
        if px1 - px0 >= 120:
            draw.rounded_rectangle([px0, py0, px1, py1], radius=12, fill=(14, 24, 44), outline=mint if backtrack_phase else gold, width=2)
            if backtrack_phase:
                draw.text((px0 + 12, py0 + 10), "TỐI ƯU: dp[3][5]", font=fonts["mono_sm"], fill=gold)
                draw.text((px0 + 12, py0 + 38), "MAX = 7 (W = 5)", font=fonts["mono_sm"], fill=mint)
                draw.line([(px0 + 12, py0 + 66), (px1 - 12, py0 + 66)], fill=(51, 65, 85), width=1)
                if panel_h >= 120:
                    draw.text((px0 + 12, py0 + 74), "Truy vết ngược:", font=fonts["mono_xs"], fill=(203, 213, 225))
                    draw.text((px0 + 12, py0 + 96), "+ Món 1 (w2, v3)", font=fonts["mono_xs"], fill=mint)
                    draw.text((px0 + 12, py0 + 118), "+ Món 2 (w3, v4)", font=fonts["mono_xs"], fill=mint)
                if panel_h >= 158:
                    draw.text((px0 + 12, py0 + 140), "- Bỏ Món 3 (w4)", font=fonts["mono_xs"], fill=accent)
            else:
                skip_v = dp_vals[ar - 1][ac]
                prev_take = dp_vals[ar - 1][ac - wi_cur] if can_take else 0
                take_v = (prev_take + vi_cur) if can_take else -1
                best_v = dp_vals[ar][ac]
                draw.text((px0 + 12, py0 + 10), f"dp[{ar}][{ac}]", font=fonts["mono_sm"], fill=gold)
                draw.text((px0 + 12, py0 + 36), f"Món {ar}: w={wi_cur}, v={vi_cur}", font=fonts["mono_xs"], fill=(203, 213, 225))
                draw.line([(px0 + 12, py0 + 58), (px1 - 12, py0 + 58)], fill=(51, 65, 85), width=1)
                draw.text((px0 + 12, py0 + 66), f"Bỏ: dp[{ar-1}][{ac}] = {skip_v}", font=fonts["mono_xs"], fill=accent)
                take_str = f"Chọn: {prev_take}+{vi_cur} = {take_v}" if can_take else f"Chọn: w{wi_cur} > W{ac}"
                draw.text((px0 + 12, py0 + 88), take_str, font=fonts["mono_xs"], fill=mint if can_take else (100, 116, 139))
                draw.text((px0 + 12, py0 + 114), f"=> MAX = {best_v}", font=fonts["mono_sm"], fill=mint if best_v == 7 else (255, 255, 255))
                if panel_h >= 162:
                    winner = "Nhánh CHỌN thắng!" if (can_take and take_v > skip_v) else "Giữ nhánh BỎ"
                    draw.text((px0 + 12, py0 + 142), winner, font=fonts["mono_xs"], fill=mint if (can_take and take_v > skip_v) else accent)
        return

    if diagram_type == "three_doors":
        # Monty Hall Probability Paradox: 3 animated doors (Scenes 0-1) & 100-door visual proof (Scene 2)
        if scene_idx >= 2:
            # 100-door visual contrast: [CỬA BẠN: 1%]  --  [MC LOẠI 98 DÊ]  -->  [CỬA CUỐI: 99%]
            pad_x = 18
            y_mid = (dy0 + dy1) // 2
            box_h = max(68, int(dh * 0.62))
            by0, by1 = y_mid - box_h // 2, y_mid + box_h // 2
            bw1 = max(72, int(dw * 0.25))
            bw2 = max(90, int(dw * 0.34))
            bw3 = max(72, int(dw * 0.27))
            x1a = dx0 + pad_x
            x2a = x1a + bw1 + 14
            x3a = dx1 - pad_x - bw3
            draw.rounded_rectangle([x1a, by0, x1a + bw1, by1], radius=12, fill=(15, 23, 42), outline=accent, width=3)
            draw.text((x1a + 16, by0 + 16), "CỬA BẠN", font=fonts["mono_xs"], fill=accent)
            draw.text((x1a + 16, by0 + 52), "1%", font=fonts["bold_md"], fill=(248, 250, 252))
            draw.text((x1a + 16, by1 - 30), "Giữ nguyên", font=fonts["mono_xs"], fill=(148, 163, 184))

            draw.rounded_rectangle([x2a, by0 + 10, x2a + bw2, by1 - 10], radius=12, fill=(38, 16, 26), outline=rose, width=2)
            draw.text((x2a + 14, by0 + 24), "MC LOẠI 98 CỬA DÊ", font=fonts["mono_xs"], fill=rose)
            draw.text((x2a + 14, by0 + 56), "0% — ĐÃ MỞ", font=fonts["bold_xs"], fill=rose)
            draw.line([(x2a + 16, by1 - 24), (x2a + bw2 - 16, by1 - 24)], fill=rose, width=3)

            pulse = 0.5 + 0.5 * math.sin(t * 5.0)
            draw.rounded_rectangle([x3a, by0, x3a + bw3, by1], radius=12, fill=(28, 34, 20), outline=gold, width=4 if pulse > 0.4 else 3)
            draw.text((x3a + 16, by0 + 16), "ĐỔI CỬA", font=fonts["mono_xs"], fill=gold)
            draw.text((x3a + 16, by0 + 52), "99%!", font=fonts["bold_md"], fill=gold)
            draw.text((x3a + 16, by1 - 30), "Gom 99/100", font=fonts["mono_xs"], fill=gold)
            return

        # Scenes 0-1: 3 doors with animated player pick (Door 1), MC goat reveal (Door 3), switch arrow -> Door 2 (2/3)
        door_gap = max(14, int(dw * 0.05))
        door_w = max(54, min(140, (dw - 4 * door_gap) // 3))
        total_w = 3 * door_w + 2 * door_gap
        start_x = cx - total_w // 2
        door_y0 = dy0 + 18
        door_y1 = dy1 - 18
        mc_open = t_norm > 0.25 or scene_idx >= 1
        show_switch = t_norm > 0.48 or scene_idx >= 1

        door_centers: List[int] = []
        for idx_d in range(3):
            x_a = start_x + idx_d * (door_w + door_gap)
            x_b = x_a + door_w
            door_centers.append((x_a + x_b) // 2)
            if idx_d == 0:
                outline_c, fill_c = accent, (15, 28, 50)
                top_lbl, mid_lbl, bot_lbl, bot_col = "CỬA 1", "BẠN CHỌN", "1/3", accent
            elif idx_d == 1:
                outline_c = gold if show_switch else slate
                fill_c = (32, 34, 18) if show_switch else (15, 23, 42)
                top_lbl = "CỬA 2"
                mid_lbl = "ĐỔI → XE!" if show_switch else "?"
                bot_lbl = "2/3 (67%)" if show_switch else "1/3"
                bot_col = gold if show_switch else (148, 163, 184)
            else:
                outline_c = rose if mc_open else slate
                fill_c = (38, 16, 26) if mc_open else (15, 23, 42)
                top_lbl = "CỬA 3"
                mid_lbl = "MC MỞ: DÊ" if mc_open else "?"
                bot_lbl = "LOẠI (0%)" if mc_open else "1/3"
                bot_col = rose if mc_open else (148, 163, 184)

            draw.rounded_rectangle([x_a, door_y0, x_b, door_y1], radius=12, fill=fill_c, outline=outline_c, width=3 if (idx_d == 0 or (idx_d == 1 and show_switch)) else 2)
            draw.text((x_a + 10, door_y0 + 10), top_lbl, font=fonts["mono_xs"], fill=(203, 213, 225))
            draw.text((x_a + 10, (door_y0 + door_y1) // 2 - 10), mid_lbl, font=fonts["mono_xs"], fill=bot_col)
            draw.text((x_a + 10, door_y1 - 28), bot_lbl, font=fonts["mono_xs"], fill=bot_col)

        if show_switch:
            # Animated gold transfer pulse from Door 1 -> Door 2
            u_sw = (t * 1.1) % 1.0
            sx = int(lerp(door_centers[0], door_centers[1], u_sw))
            sy = door_y0 + 4
            draw.line([(door_centers[0], sy), (door_centers[1], sy)], fill=gold, width=3)
            draw.ellipse([sx - 6, sy - 6, sx + 6, sy + 6], fill=gold, outline=(255, 255, 255), width=2)
        return

    if diagram_type == "elliptic_curve":
        # Exact mathematical Elliptic Curve y^2 = x^3 - x + 1 with live geometric group law P + Q = R (secant + reflection)
        gx0, gx1 = dx0 + 34, dx1 - 34
        gy0, gy1 = dy0 + 30, dy1 - 28
        # Map math x in [-1.5, 2.2], y in [-2.6, 2.6] -> screen box
        def to_sc(mx: float, my: float) -> Tuple[int, int]:
            sx = int(lerp(gx0, gx1, (mx + 1.55) / 3.80))
            sy = int(lerp(gy1, gy0, (my + 2.60) / 5.20))
            return (sx, sy)
        # Coordinate axes
        ax_y = to_sc(0.0, 0.0)[1]
        ax_x = to_sc(0.0, 0.0)[0]
        draw.line([(gx0, ax_y), (gx1, ax_y)], fill=(51, 65, 85), width=2)
        draw.line([(ax_x, gy0), (ax_x, gy1)], fill=(51, 65, 85), width=2)
        # Plot upper and lower branches of y^2 = x^3 - x + 1 (real root x0 ≈ -1.32472)
        up_pts: List[Tuple[int, int]] = []
        lo_pts: List[Tuple[int, int]] = []
        for i in range(65):
            mx = lerp(-1.3245, 1.98, i / 64.0)
            rhs = max(0.0, mx * mx * mx - mx + 1.0)
            my = math.sqrt(rhs)
            up_pts.append(to_sc(mx, my))
            lo_pts.append(to_sc(mx, -my))
        draw.line(up_pts, fill=accent, width=4)
        draw.line(lo_pts, fill=accent, width=4)
        # Exact group addition P + Q = R with smoothly gliding Q
        x1 = -1.05
        y1 = math.sqrt(max(0.0, x1 ** 3 - x1 + 1.0))
        x2 = lerp(-0.35, 0.45, 0.5 + 0.5 * math.sin(t * 1.1 + scene_idx))
        y2 = math.sqrt(max(0.0, x2 ** 3 - x2 + 1.0))
        m = (y2 - y1) / (x2 - x1)
        x3 = m * m - x1 - x2
        y3 = y1 + m * (x3 - x1)  # point -R on curve
        p_sc, q_sc = to_sc(x1, y1), to_sc(x2, y2)
        nr_sc, r_sc = to_sc(x3, y3), to_sc(x3, -y3)
        # Secant chord P -> Q -> -R
        draw.line([p_sc, nr_sc], fill=gold, width=3)
        # Vertical reflection -R -> R = P + Q
        for seg in range(5):
            ua, ub = seg / 5.0, (seg + 0.55) / 5.0
            draw.line([(nr_sc[0], int(lerp(nr_sc[1], r_sc[1], ua))), (nr_sc[0], int(lerp(nr_sc[1], r_sc[1], ub)))], fill=mint, width=3)
        for pt, lbl, col in ((p_sc, "P", accent), (q_sc, "Q", accent), (nr_sc, "-R", gold), (r_sc, "P+Q", mint)):
            draw.ellipse([pt[0] - 8, pt[1] - 8, pt[0] + 8, pt[1] + 8], fill=col, outline=(255, 255, 255), width=2)
            draw.text((pt[0] + 10, pt[1] - 12), lbl, font=fonts["mono_xs"], fill=col)
        return

    if diagram_type == "zkp_cave":
        # Ali Baba ZKP Cave: Verifier at left entrance, branches A (top) & B (bottom), Secret Door on right, Prover dot
        r_cav = max(44, min(dw // 4 + 14, dh // 2 - 30))
        ccx = cx + 28
        # Cave circular tunnel (branches A & B)
        draw.ellipse([ccx - r_cav, cy - r_cav, ccx + r_cav, cy + r_cav], outline=(48, 68, 102), width=14)
        draw.ellipse([ccx - r_cav, cy - r_cav, ccx + r_cav, cy + r_cav], outline=accent, width=2)
        # Entrance corridor on left
        ent_x = ccx - r_cav - 64
        draw.line([(ent_x, cy), (ccx - r_cav, cy)], fill=(48, 68, 102), width=14)
        draw.line([(ent_x, cy), (ccx - r_cav, cy)], fill=accent, width=2)
        # Secret Door on far right of loop
        door_x = ccx + r_cav
        draw.rounded_rectangle([door_x - 10, cy - 22, door_x + 10, cy + 22], radius=5, fill=(58, 42, 14), outline=gold, width=3)
        draw.text((door_x + 16, cy - 10), "CỬA BÍ MẬT", font=fonts["mono_xs"], fill=gold)
        draw.text((ccx - 10, cy - r_cav - 22), "NHÁNH A", font=fonts["mono_xs"], fill=mint)
        draw.text((ccx - 10, cy + r_cav + 6), "NHÁNH B", font=fonts["mono_xs"], fill=accent)
        # Verifier node at entrance
        draw.ellipse([ent_x - 12, cy - 12, ent_x + 12, cy + 12], fill=(30, 41, 59), outline=gold, width=3)
        chal = "RA A!" if int(t * 0.8 + scene_idx) % 2 == 0 else "RA B!"
        draw.text((ent_x - 42, cy - 34), f"HỎI: {chal}", font=fonts["mono_xs"], fill=gold)
        # Animated Prover dot traversing upper/lower loop through the Secret Door
        ang_p = (t * 1.45 + scene_idx * 1.2) % (2.0 * math.pi)
        px = int(ccx + r_cav * math.cos(ang_p))
        py = int(cy + r_cav * math.sin(ang_p))
        draw.ellipse([px - 9, py - 9, px + 9, py + 9], fill=mint, outline=(255, 255, 255), width=2)
        rnd = 1 + int((t * 2.5 + scene_idx * 4) % 20)
        draw.text((dx0 + 26, dy1 - 30), f"VÒNG {rnd}/20: ĐÚNG 100%", font=fonts["mono_xs"], fill=mint)
        return

    if diagram_type == "bloom_bits":
        # Bloom Filter: Input key -> k=3 parallel hash arrows h1, h2, h3 -> 12-bit horizontal array flipping exact bits to 1
        n_bits = 12
        cell_w = max(24, min((dw - 80) // n_bits, 56))
        arr_w = n_bits * cell_w
        ax0 = cx - arr_w // 2
        ay0 = cy + 28
        cell_h = 44
        # Top input token box
        in_x0, in_y0 = cx - 72, dy0 + 30
        draw.rounded_rectangle([in_x0, in_y0, cx + 72, in_y0 + 38], radius=10, fill=(18, 34, 58), outline=accent, width=3)
        keys = ('"apple"', '"user_42"', '"url_99"')
        key_idx = int(t * 0.45 + scene_idx) % 3
        draw.text((in_x0 + 22, in_y0 + 10), keys[key_idx], font=fonts["mono_xs"], fill=(248, 250, 252))
        targets_by_key = ((1, 5, 9), (2, 7, 10), (0, 5, 11))
        active_bits = targets_by_key[key_idx]
        u_pulse = (t * 0.9) % 1.0
        # 3 parallel hash arrows h1, h2, h3
        for hi, bit_i in enumerate(active_bits):
            bx_c = ax0 + bit_i * cell_w + cell_w // 2
            sx_c = cx + (hi - 1) * 34
            sy_c = in_y0 + 38
            draw.line([(sx_c, sy_c), (bx_c, ay0 - 4)], fill=gold if hi == 1 else accent, width=3)
            # Animated hash pulse dot traveling down arrow
            px = int(lerp(sx_c, bx_c, u_pulse))
            py = int(lerp(sy_c, ay0 - 4, u_pulse))
            draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=gold, outline=(255, 255, 255), width=2)
            draw.text(((sx_c + bx_c) // 2 + 6, (sy_c + ay0) // 2 - 8), f"h{hi + 1}", font=fonts["mono_xs"], fill=gold)
        # 12-bit horizontal array
        for bi in range(n_bits):
            bx = ax0 + bi * cell_w
            is_one = bi in active_bits
            draw.rectangle([bx, ay0, bx + cell_w - 3, ay0 + cell_h], fill=(16, 62, 54) if is_one else (15, 23, 42), outline=mint if is_one else slate, width=3 if is_one else 2)
            draw.text((bx + cell_w // 2 - 5, ay0 + 12), "1" if is_one else "0", font=fonts["mono_sm"], fill=mint if is_one else (100, 116, 139))
        return

    if diagram_type == "crypto_exchange":
        # 3-scene Diffie-Hellman Key Exchange progression:
        #   Scene 0: Public (g, p) + Alice keeps secret a, Bob keeps secret b
        #   Scene 1: Exchange A = g^a mod p & B = g^b mod p over public channel (Eve watches, cannot invert!)
        #   Scene 2: Both compute identical shared secret K = g^(ab) mod p
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        lx, rx = dx0 + int(dw * 0.17), dx0 + int(dw * 0.83)
        box_r = min(34, dh // 4)
        draw.rounded_rectangle([lx - box_r, cy - box_r, lx + box_r, cy + box_r], radius=12, fill=(15, 23, 42), outline=accent, width=3)
        draw.rounded_rectangle([rx - box_r, cy - box_r, rx + box_r, cy + box_r], radius=12, fill=(15, 23, 42), outline=mint, width=3)
        draw.text((lx - 24, cy - 18), "Alice", font=fonts["mono_xs"], fill=accent)
        draw.text((lx - 20, cy + 4), "bí: a", font=fonts["mono_xs"], fill=gold)
        draw.text((rx - 16, cy - 18), "Bob", font=fonts["mono_xs"], fill=mint)
        draw.text((rx - 20, cy + 4), "bí: b", font=fonts["mono_xs"], fill=gold)

        draw.line([(lx + box_r + 8, cy - 18), (rx - box_r - 8, cy - 18)], fill=slate, width=3)
        draw.line([(lx + box_r + 8, cy + 18), (rx - box_r - 8, cy + 18)], fill=slate, width=3)
        u1 = (t * 0.65) % 1.0
        u2 = (t * 0.65 + 0.5) % 1.0
        p1x = int(lerp(lx + box_r + 14, rx - box_r - 14, u1))
        p2x = int(lerp(rx - box_r - 14, lx + box_r + 14, u2))
        draw.ellipse([p1x - 8, cy - 26, p1x + 8, cy - 10], fill=gold, outline=(255, 255, 255), width=2)
        draw.ellipse([p2x - 8, cy + 10, p2x + 8, cy + 26], fill=mint, outline=(255, 255, 255), width=2)

        if s_mod == 0:
            t0 = "Công khai g, p"
            w0 = draw.textbbox((0, 0), t0, font=fonts["mono_xs"])[2]
            draw.rounded_rectangle([cx - w0 // 2 - 16, dy0 + 34, cx + w0 // 2 + 16, dy0 + 64], radius=8, fill=(20, 32, 58), outline=gold, width=2)
            draw.text((cx - w0 // 2, dy0 + 40), t0, font=fonts["mono_xs"], fill=gold)
            t0b = "Không gửi a hay b!"
            w0b = draw.textbbox((0, 0), t0b, font=fonts["mono_xs"])[2]
            draw.text((cx - w0b // 2, cy + 36), t0b, font=fonts["mono_xs"], fill=(203, 213, 225))
        elif s_mod == 1:
            t1a, t1b = "A = g^a mod p ->", "<- B = g^b mod p"
            draw.text((cx - draw.textbbox((0, 0), t1a, font=fonts["mono_xs"])[2] // 2, cy - 42), t1a, font=fonts["mono_xs"], fill=gold)
            draw.text((cx - draw.textbbox((0, 0), t1b, font=fonts["mono_xs"])[2] // 2, cy + 28), t1b, font=fonts["mono_xs"], fill=mint)
            t1e = "Eve: bó tay!"
            w1e = draw.textbbox((0, 0), t1e, font=fonts["mono_xs"])[2]
            draw.rounded_rectangle([cx - w1e // 2 - 16, dy0 + 34, cx + w1e // 2 + 16, dy0 + 62], radius=8, fill=(58, 18, 30), outline=rose, width=2)
            draw.text((cx - w1e // 2, dy0 + 39), t1e, font=fonts["mono_xs"], fill=rose)
        else:
            t2k = "K = g^(ab) mod p"
            w2k = draw.textbbox((0, 0), t2k, font=fonts["mono_xs"])[2]
            draw.rounded_rectangle([cx - w2k // 2 - 18, cy - 22, cx + w2k // 2 + 18, cy + 22], radius=10, fill=(16, 56, 46), outline=mint, width=3)
            draw.text((cx - w2k // 2, cy - 11), t2k, font=fonts["mono_xs"], fill=mint)
            t2h = "Khóa chung khớp!"
            w2h = draw.textbbox((0, 0), t2h, font=fonts["mono_xs"])[2]
            draw.text((cx - w2h // 2, dy0 + 38), t2h, font=fonts["mono_xs"], fill=gold)
        return

    if diagram_type == "lagrange_orbits":
        # Sun-Earth rotating frame with all 5 real Lagrange equilibrium points L1, L2 (JWST), L3, L4/L5 (+-60 deg)
        for k in range(12):
            sx_s = dx0 + 22 + int(((k * 131 + 19) % 97) / 97.0 * max(40, dw - 44))
            sy_s = dy0 + 18 + int(((k * 71 + 23) % 89) / 89.0 * max(40, dh - 36))
            draw.ellipse([sx_s - 1, sy_s - 1, sx_s + 1, sy_s + 1], fill=(71, 85, 105))
        r_orb = max(44, min(dw // 3 - 10, dh // 2 - 26))
        # Slowly rotating orbital frame so Earth + L1..L5 co-rotate smoothly together
        orb_ang = t * 0.35 + scene_idx * 0.4
        cos_a, sin_a = math.cos(orb_ang), math.sin(orb_ang)
        # Earth orbital circle
        draw.ellipse([cx - r_orb, cy - r_orb, cx + r_orb, cy + r_orb], outline=(38, 52, 82), width=2)
        # Sun at center
        draw.ellipse([cx - 18, cy - 18, cx + 18, cy + 18], fill=gold, outline=(254, 249, 195), width=3)
        # Earth on orbit at orb_ang
        ex, ey = int(cx + r_orb * cos_a), int(cy + r_orb * sin_a)
        draw.ellipse([ex - 11, ey - 11, ex + 11, ey + 11], fill=(56, 189, 248), outline=(255, 255, 255), width=2)
        # Equilateral triangle guides for L4 (+60 deg) & L5 (-60 deg)
        l4_ang = orb_ang - math.pi / 3.0
        l5_ang = orb_ang + math.pi / 3.0
        l4 = (int(cx + r_orb * math.cos(l4_ang)), int(cy + r_orb * math.sin(l4_ang)))
        l5 = (int(cx + r_orb * math.cos(l5_ang)), int(cy + r_orb * math.sin(l5_ang)))
        draw.line([(cx, cy), l4, (ex, ey)], fill=(30, 58, 82), width=2)
        draw.line([(cx, cy), l5, (ex, ey)], fill=(30, 58, 82), width=2)
        # Collinear L1 (0.72 R), L2 (1.28 R - JWST!), L3 (-1.0 R)
        l1 = (int(cx + r_orb * 0.70 * cos_a), int(cy + r_orb * 0.70 * sin_a))
        l2 = (int(cx + r_orb * 1.28 * cos_a), int(cy + r_orb * 1.28 * sin_a))
        l3 = (int(cx - r_orb * cos_a), int(cy - r_orb * sin_a))
        draw.line([l3, l2], fill=(40, 54, 78), width=2)
        pulse_jwst = 12 + int(4 * math.sin(t * 4.5))
        draw.ellipse([l2[0] - pulse_jwst, l2[1] - pulse_jwst, l2[0] + pulse_jwst, l2[1] + pulse_jwst], outline=gold, width=2)
        for lbl_l, pt_l, col_l in (("L1", l1, accent), ("L2 JWST", l2, gold), ("L3", l3, rose), ("L4", l4, mint), ("L5", l5, mint)):
            draw.ellipse([pt_l[0] - 6, pt_l[1] - 6, pt_l[0] + 6, pt_l[1] + 6], fill=col_l, outline=(255, 255, 255), width=2)
            draw.text((pt_l[0] + 9, pt_l[1] - 9), lbl_l, font=fonts["mono_xs"], fill=col_l)
        return

    if diagram_type == "hydrogen_lattice":
        # Open hexagonal H2O ice crystal lattice showing O-H covalent bonds & pulsing O...H hydrogen bonds + empty center cavity
        r_hex = max(46, min(dw // 4, dh // 2 - 34))
        wobble = 3.0 * math.sin(t * 3.2)
        verts: List[Tuple[int, int]] = []
        for k in range(6):
            ang = k * (math.pi / 3.0) - math.pi / 6.0 + 0.04 * math.sin(t * 1.5)
            vx = int(cx + (r_hex + wobble * (1 if k % 2 == 0 else -1)) * math.cos(ang))
            vy = int(cy + (r_hex + wobble * (1 if k % 2 == 0 else -1)) * math.sin(ang))
            verts.append((vx, vy))
        # Empty hexagonal ice cavity highlight in center
        draw.polygon(verts, fill=(10, 26, 48))
        draw.text((cx - 46, cy - 10), "KHOẢNG RỖNG", font=fonts["mono_xs"], fill=(125, 211, 252))
        # Draw dashed golden Hydrogen bonds (O...H) & solid cyan covalent O-H bonds along hexagon edges
        for k in range(6):
            p0 = verts[k]
            p1 = verts[(k + 1) % 6]
            # Hydrogen atom sits 38% along edge from O(p0) -> O(p1)
            hx = int(lerp(p0[0], p1[0], 0.36))
            hy = int(lerp(p0[1], p1[1], 0.36))
            # Solid covalent O-H bond
            draw.line([p0, (hx, hy)], fill=accent, width=4)
            # Dashed golden Hydrogen bond H...O
            for seg in range(3):
                ua = lerp(0.46, 0.88, seg / 3.0)
                ub = lerp(0.46, 0.88, (seg + 0.55) / 3.0)
                draw.line(
                    [(int(lerp(p0[0], p1[0], ua)), int(lerp(p0[1], p1[1], ua))),
                     (int(lerp(p0[0], p1[0], ub)), int(lerp(p0[1], p1[1], ub)))],
                    fill=gold, width=3,
                )
            draw.ellipse([hx - 6, hy - 6, hx + 6, hy + 6], fill=(248, 250, 252), outline=accent, width=2)
        # Oxygen atoms (red/rose) at the 6 hexagonal vertices
        for vx, vy in verts:
            draw.ellipse([vx - 12, vy - 12, vx + 12, vy + 12], fill=rose, outline=(254, 205, 211), width=2)
            draw.text((vx - 6, vy - 9), "O", font=fonts["mono_xs"], fill=(255, 255, 255))
        # Legend on right side if room
        lx_leg = cx + r_hex + 38
        if lx_leg + 110 < dx1:
            draw.text((lx_leg, cy - 30), "O (δ-)", font=fonts["mono_xs"], fill=rose)
            draw.text((lx_leg, cy - 6), "H (δ+)", font=fonts["mono_xs"], fill=(248, 250, 252))
            draw.text((lx_leg, cy + 18), "—  O-H", font=fonts["mono_xs"], fill=accent)
            draw.text((lx_leg, cy + 40), "-- H...O", font=fonts["mono_xs"], fill=gold)
        return

    if diagram_type == "ribosome_mrna":
        # mRNA Vaccine: glowing cyan mRNA strand -> sliding golden Ribosome translating codons -> growing Spike antigen + Y-shaped Antibodies
        strand_y = cy + 28
        sx0, sx1 = dx0 + 30, dx1 - 30
        draw.line([(sx0, strand_y), (sx1, strand_y)], fill=accent, width=4)
        # Codon base ticks along mRNA strand
        codons = ["A", "U", "G", "C", "G", "A", "U", "C", "A", "G", "U", "A"]
        for i, base in enumerate(codons):
            bx = int(lerp(sx0 + 18, sx1 - 18, i / max(1, len(codons) - 1)))
            bcol = mint if base in ("A", "U") else (56, 189, 248)
            draw.line([(bx, strand_y), (bx, strand_y - 12)], fill=bcol, width=3)
        # Sliding golden Ribosome (large top subunit + small bottom subunit)
        u_rib = (t * 0.28 + scene_idx * 0.25) % 1.0
        rx = int(lerp(sx0 + 70, dx0 + int(dw * 0.62), u_rib))
        draw.rounded_rectangle([rx - 36, strand_y - 44, rx + 36, strand_y + 4], radius=18, fill=(58, 44, 16), outline=gold, width=3)
        draw.rounded_rectangle([rx - 28, strand_y + 4, rx + 28, strand_y + 26], radius=12, fill=(40, 32, 16), outline=gold, width=2)
        draw.text((rx - 30, strand_y - 30), "RIBO", font=fonts["mono_xs"], fill=gold)
        # Growing Spike Protein bead chain emerging out the top of the Ribosome
        n_beads = 3 + int(u_rib * 5)
        prev_b: Optional[Tuple[int, int]] = None
        for k in range(n_beads):
            px_b = int(rx + math.sin(k * 0.9 + t * 2.0) * 14)
            py_b = strand_y - 54 - k * 14
            if py_b < dy0 + 20:
                break
            if prev_b is not None:
                draw.line([prev_b, (px_b, py_b)], fill=mint, width=3)
            draw.ellipse([px_b - 6, py_b - 6, px_b + 6, py_b + 6], fill=mint, outline=(255, 255, 255), width=1)
            prev_b = (px_b, py_b)
        # Y-shaped Antibodies on the right docking toward the Spike antigen
        ab_x = dx1 - max(96, int(dw * 0.19))
        ab_y = cy - 18
        pulse_ab = int(6 * math.sin(t * 3.5))
        for off_y, col_ab in ((-26, mint), (20, (192, 132, 252))):
            ax_c = ab_x - pulse_ab
            ay_c = ab_y + off_y
            draw.line([(ax_c + 24, ay_c), (ax_c, ay_c)], fill=col_ab, width=4)
            draw.line([(ax_c, ay_c), (ax_c - 14, ay_c - 12)], fill=col_ab, width=4)
            draw.line([(ax_c, ay_c), (ax_c - 14, ay_c + 12)], fill=col_ab, width=4)
        draw.text((ab_x - 36, dy0 + 20), "KHÁNG THỂ", font=fonts["mono_xs"], fill=mint)
        return

    if diagram_type == "epigenetic_switch":
        # Epigenetics: identical DNA helix with Methyl (OFF/locked) left zone vs Acetyl (ON/active transcription) right zone
        gx0, gx1 = dx0 + 30, dx1 - 30
        mid_x = cx
        # Left zone box: METHYL -> GENE OFF (tightly coiled, dimmed rose)
        draw.rounded_rectangle([gx0, dy0 + 32, mid_x - 10, dy1 - 34], radius=12, fill=(32, 14, 24), outline=rose, width=2)
        draw.text((gx0 + 12, dy0 + 38), "METHYL (-CH3)  |  TẮT GEN", font=fonts["mono_xs"], fill=rose)
        # Right zone box: ACETYL -> GENE ON (open chromatin, active emerald)
        draw.rounded_rectangle([mid_x + 10, dy0 + 32, gx1, dy1 - 34], radius=12, fill=(10, 34, 34), outline=mint, width=2)
        draw.text((mid_x + 22, dy0 + 38), "ACETYL  |  BẬT GEN", font=fonts["mono_xs"], fill=mint)
        # Continuous DNA double-helix wave (same DNA code across both zones!)
        pts_a: List[Tuple[int, int]] = []
        pts_b: List[Tuple[int, int]] = []
        for i in range(65):
            u = i / 64.0
            x = int(lerp(gx0 + 14, gx1 - 14, u))
            is_left = x < mid_x
            amp = 14 if is_left else 24  # tightly compacted on left, open chromatin on right
            freq = 16.0 if is_left else 9.0
            y1 = int(cy + 8 + amp * math.sin(u * freq + (0.0 if is_left else t * 2.2)))
            y2 = int(cy + 8 - amp * math.sin(u * freq + (0.0 if is_left else t * 2.2)))
            pts_a.append((x, y1))
            pts_b.append((x, y2))
            if i % 4 == 0:
                draw.line([(x, y1), (x, y2)], fill=(120, 53, 70) if is_left else (45, 140, 120), width=2)
        draw.line(pts_a, fill=accent, width=3)
        draw.line(pts_b, fill=(148, 163, 184), width=3)
        # Methyl red lock tags on left
        for k in range(3):
            tx = int(lerp(gx0 + 48, mid_x - 42, k / 2.0))
            ty = cy - 18
            draw.ellipse([tx - 9, ty - 9, tx + 9, ty + 9], fill=rose, outline=(255, 255, 255), width=2)
        # Acetyl golden-green open tags + moving RNA Polymerase glow on right
        for k in range(3):
            tx = int(lerp(mid_x + 48, gx1 - 48, k / 2.0))
            ty = cy - 26
            draw.ellipse([tx - 8, ty - 8, tx + 8, ty + 8], fill=mint, outline=(255, 255, 255), width=2)
        u_pol = (t * 0.55) % 1.0
        pol_x = int(lerp(mid_x + 30, gx1 - 30, u_pol))
        draw.ellipse([pol_x - 11, cy - 3, pol_x + 11, cy + 19], fill=gold, outline=(255, 255, 255), width=2)
        return

    if diagram_type == "battery_cell":
        # Solid-State Battery: Anode (Li) | Solid Ceramic Electrolyte (blocks Dendrites) | Cathode + animated Li+ flow
        pad_x = max(24, int(dw * 0.06))
        top_b, bot_b = dy0 + 36, dy1 - 36
        elec_w = max(56, int(dw * 0.14))
        sep_w = max(66, int(dw * 0.18))
        ax0, ax1 = dx0 + pad_x, dx0 + pad_x + elec_w
        cx_b0, cx_b1 = dx1 - pad_x - elec_w, dx1 - pad_x
        sx0, sx1 = cx - sep_w // 2, cx + sep_w // 2
        # Anode (left), Ceramic Solid Electrolyte (center), Cathode (right)
        draw.rounded_rectangle([ax0, top_b, ax1, bot_b], radius=10, fill=(14, 48, 56), outline=mint, width=3)
        draw.text((ax0 + 10, top_b + 10), "ANODE", font=fonts["mono_xs"], fill=mint)
        draw.text((ax0 + 18, cy - 10), "Li", font=fonts["bold_sm"], fill=(248, 250, 252))

        draw.rounded_rectangle([sx0, top_b - 6, sx1, bot_b + 6], radius=10, fill=(38, 34, 18), outline=gold, width=3)
        for gy in range(top_b + 10, bot_b - 6, 22):
            draw.line([(sx0 + 8, gy), (sx1 - 8, gy)], fill=(78, 66, 30), width=2)
        draw.text((sx0 + 10, top_b + 6), "RẮN", font=fonts["mono_xs"], fill=gold)

        draw.rounded_rectangle([cx_b0, top_b, cx_b1, bot_b], radius=10, fill=(36, 20, 62), outline=(168, 85, 247), width=3)
        draw.text((cx_b0 + 6, top_b + 10), "CATHODE", font=fonts["mono_xs"], fill=(216, 180, 254))
        draw.text((cx_b0 + 16, cy - 10), "Li+", font=fonts["bold_sm"], fill=(248, 250, 252))

        # Animated Li+ ions gliding smoothly from Anode -> through Solid Ceramic -> Cathode
        for row_i, ry_frac in enumerate((0.30, 0.52, 0.74)):
            ry = int(lerp(top_b + 16, bot_b - 16, ry_frac))
            for k in range(2):
                u_ion = (t * 0.55 + row_i * 0.27 + k * 0.5) % 1.0
                ix = int(lerp(ax1 + 8, cx_b0 - 8, u_ion))
                draw.ellipse([ix - 9, ry - 9, ix + 9, ry + 9], fill=accent, outline=(255, 255, 255), width=2)

        # Jagged Dendrite spike trying to grow from Anode -> halted at solid ceramic wall
        dent_y = int(lerp(top_b, bot_b, 0.82))
        dent_reach = lerp(0.55, 0.96, 0.5 + 0.5 * math.sin(t * 2.8))
        tip_x = int(lerp(ax1, sx0 - 4, dent_reach))
        mid_x = (ax1 + tip_x) // 2
        draw.line([(ax1, dent_y), (mid_x, dent_y - 10), (tip_x, dent_y)], fill=rose, width=4)
        draw.ellipse([sx0 - 7, dent_y - 7, sx0 + 7, dent_y + 7], outline=gold, width=3)
        return

    if diagram_type == "electrolysis_cell":
        # Water Electrolysis: 2H2O -> 2H2 (Cathode -) + O2 (Anode +) with exact 2:1 rising bubble streams
        tank_x0, tank_x1 = dx0 + max(42, int(dw * 0.14)), dx1 - max(42, int(dw * 0.14))
        tank_y0, tank_y1 = dy0 + 44, dy1 - 30
        water_top = tank_y0 + 26
        # Water volume + subtle top ripple
        draw.rounded_rectangle([tank_x0, water_top, tank_x1, tank_y1], radius=10, fill=(10, 34, 58))
        draw.rounded_rectangle([tank_x0, tank_y0, tank_x1, tank_y1], radius=12, outline=slate, width=3)
        draw.line([(tank_x0 + 4, water_top), (tank_x1 - 4, water_top)], fill=accent, width=2)
        # Left Cathode (-) & Right Anode (+) electrodes
        lx = int(lerp(tank_x0, tank_x1, 0.28))
        rx = int(lerp(tank_x0, tank_x1, 0.72))
        rod_w = 18
        draw.rounded_rectangle([lx - rod_w // 2, tank_y0 - 8, lx + rod_w // 2, tank_y1 - 20], radius=6, fill=(30, 58, 92), outline=accent, width=2)
        draw.rounded_rectangle([rx - rod_w // 2, tank_y0 - 8, rx + rod_w // 2, tank_y1 - 20], radius=6, fill=(68, 46, 20), outline=gold, width=2)
        # Top DC power bridge
        wire_y = dy0 + 22
        draw.line([(lx, tank_y0 - 8), (lx, wire_y), (cx - 26, wire_y)], fill=accent, width=3)
        draw.line([(rx, tank_y0 - 8), (rx, wire_y), (cx + 26, wire_y)], fill=gold, width=3)
        draw.rounded_rectangle([cx - 26, wire_y - 11, cx + 26, wire_y + 11], radius=6, fill=(15, 23, 42), outline=mint, width=2)
        draw.text((cx - 14, wire_y - 9), "DC", font=fonts["mono_xs"], fill=mint)
        # 8 rising H2 bubbles at Cathode (-) vs 4 rising O2 bubbles at Anode (+) -> exact 2:1 ratio
        for k in range(8):
            u_b = (t * 0.65 + k * 0.125) % 1.0
            by = int(lerp(tank_y1 - 24, water_top + 8, u_b))
            bx = int(lx + math.sin(t * 4.0 + k * 1.7) * 14 + (-16 if k % 2 == 0 else 16))
            br = 5 + (k % 3)
            draw.ellipse([bx - br, by - br, bx + br, by + br], outline=accent, width=2)
        for k in range(4):
            u_b = (t * 0.55 + k * 0.25) % 1.0
            by = int(lerp(tank_y1 - 24, water_top + 8, u_b))
            bx = int(rx + math.sin(t * 3.2 + k * 2.1) * 12 + (-14 if k % 2 == 0 else 14))
            br = 6 + (k % 2)
            draw.ellipse([bx - br, by - br, bx + br, by + br], outline=gold, width=2)
        draw.text((lx - 26, tank_y1 - 24), "2H₂ (-)", font=fonts["mono_xs"], fill=accent)
        draw.text((rx - 24, tank_y1 - 24), "O₂ (+)", font=fonts["mono_xs"], fill=gold)
        return

    if diagram_type == "nuclear_fusion":
        # D + T -> He-4 + n + 17.6 MeV animated nuclear fusion collision & energy burst
        u_f = (t_norm * 1.15) % 1.0
        def draw_nucleon(nx: int, ny: int, is_proton: bool) -> None:
            col_f = rose if is_proton else (100, 116, 139)
            out_f = (254, 205, 211) if is_proton else (203, 213, 225)
            draw.ellipse([nx - 11, ny - 11, nx + 11, ny + 11], fill=col_f, outline=out_f, width=2)

        if u_f < 0.44:
            # Approach phase: Deuterium (left) + Tritium (right) rushing toward center
            p_app = ease_out_cubic(u_f / 0.44)
            d_x = int(lerp(dx0 + int(dw * 0.20), cx - 22, p_app))
            t_x = int(lerp(dx1 - int(dw * 0.20), cx + 22, p_app))
            # Deuterium (1p + 1n)
            draw_nucleon(d_x - 8, cy - 5, True)
            draw_nucleon(d_x + 8, cy + 5, False)
            draw.text((d_x - 28, cy + 22), "D (²H)", font=fonts["mono_xs"], fill=accent)
            # Tritium (1p + 2n)
            draw_nucleon(t_x, cy - 9, True)
            draw_nucleon(t_x - 10, cy + 7, False)
            draw_nucleon(t_x + 10, cy + 7, False)
            draw.text((t_x - 28, cy + 22), "T (³H)", font=fonts["mono_xs"], fill=gold)
            draw.line([(d_x + 24, cy), (t_x - 24, cy)], fill=(71, 85, 105), width=2)
        elif u_f < 0.62:
            # Fusion Flash! Blinding radial burst
            p_fl = (u_f - 0.44) / 0.18
            r_burst = int(lerp(18, min(dw, dh) * 0.40, p_fl))
            draw.ellipse([cx - r_burst, cy - r_burst, cx + r_burst, cy + r_burst], outline=gold, width=4)
            r_in = max(12, int(r_burst * 0.55))
            draw.ellipse([cx - r_in, cy - r_in, cx + r_in, cy + r_in], fill=(254, 240, 138), outline=(255, 255, 255), width=3)
            for k in range(8):
                ang = k * (math.pi / 4.0) + p_fl * 0.6
                draw.line(
                    [(int(cx + r_in * math.cos(ang)), int(cy + r_in * math.sin(ang))),
                     (int(cx + (r_burst + 16) * math.cos(ang)), int(cy + (r_burst + 16) * math.sin(ang)))],
                    fill=gold, width=3,
                )
            draw.text((cx - 46, cy - 10), "17.6 MeV", font=fonts["mono_xs"], fill=(15, 23, 42))
        else:
            # Products recoil: He-4 (left) + fast Neutron n (right) + residual golden shockwave
            p_out = ease_out_cubic((u_f - 0.62) / 0.38)
            r_wave = int(lerp(40, min(dw, dh) * 0.46, p_out))
            draw.ellipse([cx - r_wave, cy - r_wave, cx + r_wave, cy + r_wave], outline=(113, 94, 30), width=2)
            he_x = int(lerp(cx - 16, dx0 + int(dw * 0.28), p_out))
            n_x = int(lerp(cx + 16, dx1 - int(dw * 0.18), p_out))
            # He-4 cluster (2p + 2n)
            draw_nucleon(he_x - 8, cy - 8, True)
            draw_nucleon(he_x + 8, cy + 8, True)
            draw_nucleon(he_x + 8, cy - 8, False)
            draw_nucleon(he_x - 8, cy + 8, False)
            draw.text((he_x - 24, cy + 24), "He-4", font=fonts["mono_xs"], fill=mint)
            # High-speed Neutron with golden streak
            draw.line([(cx + 12, cy), (n_x - 10, cy)], fill=gold, width=4)
            draw_nucleon(n_x, cy, False)
            draw.text((n_x - 26, cy + 20), "n (14.1)", font=fonts["mono_xs"], fill=gold)
            draw.text((cx - 48, dy0 + 26), "+17.6 MeV!", font=fonts["bold_xs"], fill=gold)
        return

    if diagram_type == "molecular_rotor":
        # 3-scene ATP Synthase F0/F1 Molecular Turbine:
        #   Scene 0: H+ proton gradient flowing across membrane turning F0 ring
        #   Scene 1: Spinning F0 rotor (~9,000 RPM) driving gamma shaft
        #   Scene 2: F1 head pressing ADP + Pi => ATP energy packets
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        rcx = dx0 + int(dw * 0.36) if dw >= 500 else cx
        r_outer = max(32, min(int(dw * 0.22), dh // 2 - 30))
        r_inner = int(r_outer * 0.44)
        # Membrane band behind rotor
        draw.rectangle([dx0 + 20, cy - 14, dx1 - 20, cy + 14], fill=(18, 30, 52), outline=(40, 58, 86), width=1)
        draw.ellipse([rcx - r_outer, cy - r_outer, rcx + r_outer, cy + r_outer], outline=slate, width=2)
        spin_spd = 1.6 if s_mod == 0 else (3.4 if s_mod == 1 else 2.4)
        for k in range(6):
            a = k * (math.pi / 3.0) + t * spin_spd
            ox, oy = int(rcx + r_outer * math.cos(a)), int(cy + r_outer * math.sin(a))
            draw.line([(rcx, cy), (ox, oy)], fill=accent if k % 2 == 0 else mint, width=3)
            draw.ellipse([ox - 10, oy - 10, ox + 10, oy + 10], fill=(15, 23, 42), outline=gold if k == 0 else accent, width=3)
        draw.ellipse([rcx - r_inner, cy - r_inner, rcx + r_inner, cy + r_inner], fill=(20, 32, 58), outline=mint, width=3)
        draw.text((rcx - 16, cy - 9), "F0/F1", font=fonts["mono_xs"], fill=mint)
        # Falling H+ proton dots through rotor
        for k in range(4):
            u_h = (t * 0.9 + k * 0.25) % 1.0
            hy = int(lerp(dy0 + 34, dy1 - 26, u_h))
            hx = rcx - r_outer - 22 + (k % 2) * 14
            draw.ellipse([hx - 6, hy - 6, hx + 6, hy + 6], fill=gold, outline=(255, 255, 255), width=1)
        draw.text((max(dx0 + 16, rcx - r_outer - 52), dy0 + 34), "H+", font=fonts["mono_xs"], fill=gold)
        px0 = rcx + r_outer + 34
        px1 = dx1 - 18
        if px1 - px0 >= 150:
            draw.rounded_rectangle([px0, dy0 + 38, px1, dy1 - 30], radius=12, fill=(14, 24, 44), outline=mint if s_mod == 2 else gold, width=2)
            if s_mod == 0:
                draw.text((px0 + 12, dy0 + 48), "DÒNG PROTON H+", font=fonts["mono_sm"], fill=gold)
                draw.text((px0 + 12, dy0 + 80), "Chênh nồng độ màng", font=fonts["mono_xs"], fill=(203, 213, 225))
                draw.text((px0 + 12, dy0 + 108), "Thác H+ quay tua-bin", font=fonts["mono_xs"], fill=accent)
            elif s_mod == 1:
                draw.text((px0 + 12, dy0 + 48), "TUA-BIN SINH HỌC", font=fonts["mono_sm"], fill=accent)
                draw.text((px0 + 12, dy0 + 80), "~9.000 vòng/phút", font=fonts["mono_xs"], fill=gold)
                draw.text((px0 + 12, dy0 + 108), "Trục γ xoay đầu F1", font=fonts["mono_xs"], fill=mint)
            else:
                draw.text((px0 + 12, dy0 + 48), "TỔNG HỢP ATP", font=fonts["mono_sm"], fill=mint)
                draw.text((px0 + 12, dy0 + 80), "ADP + Pi => ATP!", font=fonts["mono_xs"], fill=gold)
                draw.text((px0 + 12, dy0 + 108), "1 vòng -> 3 ATP", font=fonts["mono_xs"], fill=accent)
        return

    if diagram_type == "airflow_foil":
        # 3-scene Bernoulli & Aerodynamics progression (clear top/bottom margins for corner badges):
        #   Scene 0: Venturi pipe constriction (wide v1 slow / P1 high -> narrow throat v2 FAST / P2 LOW)
        #   Scene 1: Real cambered airfoil with fast top flow, downward wake (Newton 3), and bold LIFT arrow up
        #   Scene 2: Inverted F1 wing (DOWNFORCE arrow down) + spinning Magnus curveball
        s_mod = int(scene_idx) % 3
        tn = max(0.0, min(0.999, float(t_norm)))
        top_y = dy0 + 50
        bot_y = dy1 - 44
        mid_y = (top_y + bot_y) // 2

        if s_mod == 0:
            # Venturi tube walls narrowing cleanly at center throat
            upper_w: List[Tuple[int, int]] = []
            lower_w: List[Tuple[int, int]] = []
            for i in range(41):
                u = i / 40.0
                fx = int(lerp(dx0 + 28, dx1 - 28, u))
                pinch = 24 * math.exp(-((u - 0.50) ** 2) / 0.032)
                upper_w.append((fx, int(top_y + 12 + pinch)))
                lower_w.append((fx, int(bot_y - 12 - pinch)))
            draw.line(upper_w, fill=(148, 163, 184), width=3)
            draw.line(lower_w, fill=(148, 163, 184), width=3)
            # 3 animated streamlines accelerating through throat
            for k in (-1, 0, 1):
                pts_v: List[Tuple[int, int]] = []
                for i in range(41):
                    u = i / 40.0
                    fx = int(lerp(dx0 + 28, dx1 - 28, u))
                    half_h = (bot_y - top_y - 36) * 0.5 - 22 * math.exp(-((u - 0.50) ** 2) / 0.032)
                    pts_v.append((fx, int(mid_y + k * half_h * 0.55)))
                draw.line(pts_v, fill=accent if k == 0 else (56, 120, 180), width=3 if k == 0 else 2)
                di = min(40, int(((t * 0.95 + (k + 1) * 0.28) % 1.0) * 40))
                bx, by = pts_v[di]
                in_throat = 0.36 <= (di / 40.0) <= 0.64
                draw.ellipse([bx - 7, by - 7, bx + 7, by + 7], fill=gold if in_throat else mint, outline=(255, 255, 255), width=1)
            lbl_v1 = "Rộng: v₁ chậm | P₁ CAO"
            lbl_v2 = "Hẹp: v₂ NHANH | P₂ THẤP"
            w_v1 = draw.textbbox((0, 0), lbl_v1, font=fonts["mono_xs"])[2]
            w_v2 = draw.textbbox((0, 0), lbl_v2, font=fonts["mono_xs"])[2]
            draw.text((dx1 - w_v1 - 24, top_y - 6), lbl_v1, font=fonts["mono_xs"], fill=mint)
            draw.text((cx - w_v2 // 2, bot_y - 6), lbl_v2, font=fonts["mono_xs"], fill=gold)
            return

        if s_mod == 1:
            # Real cambered NACA-style airfoil + fast top streamlines + Newton 3 downwash + upward LIFT vector
            for k in range(5):
                fy = int(lerp(top_y + 10, bot_y - 10, k / 4.0))
                pts: List[Tuple[int, int]] = []
                for i in range(41):
                    u = i / 40.0
                    fx = int(lerp(dx0 + 24, dx1 - 24, u))
                    bump = (-20 * math.exp(-((u - 0.45) ** 2) / 0.035) + 10 * max(0.0, u - 0.55)) if k < 2 else (10 * math.exp(-((u - 0.48) ** 2) / 0.04) + 10 * max(0.0, u - 0.55))
                    pts.append((fx, int(fy + bump)))
                draw.line(pts, fill=accent if k < 2 else (100, 116, 139), width=3 if k < 2 else 2)
                spd = 1.25 if k < 2 else 0.55
                di = min(40, int(((t * spd + k * 0.21) % 1.0) * 40))
                bx, by = pts[di]
                draw.ellipse([bx - 6, by - 6, bx + 6, by + 6], fill=gold if k < 2 else mint)
            # Smooth cambered airfoil wing profile
            wing_pts = [
                (cx - 88, mid_y + 2), (cx - 68, mid_y - 14), (cx - 28, mid_y - 22),
                (cx + 22, mid_y - 14), (cx + 84, mid_y + 8),
                (cx + 18, mid_y + 8), (cx - 42, mid_y + 10), (cx - 80, mid_y + 8),
            ]
            draw.polygon(wing_pts, fill=(226, 232, 240), outline=accent)
            # Bold upward LIFT vector arrow
            lx_a = cx - 8
            draw.line([(lx_a, mid_y - 24), (lx_a, top_y + 4)], fill=mint, width=5)
            draw.polygon([(lx_a, top_y), (lx_a - 10, top_y + 16), (lx_a + 10, top_y + 16)], fill=mint)
            draw.text((lx_a + 16, top_y + 2), "LỰC NÂNG ↑", font=fonts["mono_sm"], fill=mint)
            lbl_low = "Dưới: v chậm, P CAO"
            w_low = draw.textbbox((0, 0), lbl_low, font=fonts["mono_xs"])[2]
            draw.text((dx1 - w_low - 24, bot_y - 8), lbl_low, font=fonts["mono_xs"], fill=(203, 213, 225))
            return

        # Scene 2: Inverted F1 Wing (DOWNFORCE ↓) on left + Magnus spinning ball curve on right
        f1_cx = dx0 + int(dw * 0.30)
        f1_wing = [
            (f1_cx - 64, mid_y - 8), (f1_cx - 24, mid_y - 10), (f1_cx + 62, mid_y - 14),
            (f1_cx + 24, mid_y + 8), (f1_cx - 26, mid_y + 16), (f1_cx - 60, mid_y + 6),
        ]
        draw.polygon(f1_wing, fill=(226, 232, 240), outline=gold)
        draw.line([(f1_cx, mid_y + 18), (f1_cx, bot_y - 8)], fill=rose, width=5)
        draw.polygon([(f1_cx, bot_y - 4), (f1_cx - 9, bot_y - 18), (f1_cx + 9, bot_y - 18)], fill=rose)
        draw.text((f1_cx - 54, top_y + 2), "Cánh F1 ngược", font=fonts["mono_xs"], fill=gold)
        draw.text((f1_cx + 14, bot_y - 28), "ÉP XUỐNG ↓", font=fonts["mono_xs"], fill=rose)
        # Right: Magnus spinning soccer ball + curved trajectory
        mg_x0 = dx0 + int(dw * 0.56)
        mg_x1 = dx1 - 34
        curve_pts: List[Tuple[int, int]] = []
        for i in range(25):
            u = i / 24.0
            px = int(lerp(mg_x0, mg_x1, u))
            py = int(mid_y + 24 - 46 * (u * u))
            curve_pts.append((px, py))
        draw.line(curve_pts, fill=accent, width=3)
        bi = min(24, int(((t * 0.85) % 1.0) * 24))
        bx, by = curve_pts[bi]
        draw.ellipse([bx - 12, by - 12, bx + 12, by + 12], fill=(248, 250, 252), outline=mint, width=3)
        draw.text((mg_x0, top_y + 2), "Hiệu ứng Magnus", font=fonts["mono_xs"], fill=mint)
        return

    if diagram_type == "trie_prefix":
        # Character-labeled Prefix Tree (Trie) with live autocomplete query ("ca" -> cat, car | "co" -> code)
        query_mode = int((t * 0.45 + scene_idx) % 2)
        q_str = "ca" if query_mode == 0 else "co"
        sugg_str = "cat, car" if query_mode == 0 else "code"

        # Top-right live autocomplete query badge (stays clear of top-left lbl_l)
        qb_w = min(260, max(180, int(dw * 0.31)))
        qbx0, qby0 = dx1 - qb_w - 18, dy0 + 10
        draw.rounded_rectangle([qbx0, qby0, dx1 - 18, qby0 + 56], radius=10, fill=(14, 24, 44), outline=gold, width=2)
        draw.text((qbx0 + 12, qby0 + 6), f'GÕ: "{q_str}_"', font=fonts["mono_xs"], fill=gold)
        draw.text((qbx0 + 12, qby0 + 30), f"Gợi ý: {sugg_str}", font=fonts["mono_xs"], fill=mint)

        # Compact 4-row Trie geometry on left/center
        tx_mid = dx0 + int(dw * 0.42)
        y_r = dy0 + 44
        y_1 = dy0 + int(dh * 0.36)
        y_2 = dy0 + int(dh * 0.60)
        y_3 = dy1 - 44

        n_root = (tx_mid, y_r)
        n_c = (tx_mid, y_1)
        n_a = (tx_mid - int(dw * 0.16), y_2)
        n_o = (tx_mid + int(dw * 0.16), y_2)
        n_t = (n_a[0] - int(dw * 0.10), y_3)
        n_r = (n_a[0] + int(dw * 0.08), y_3)
        n_d = (n_o[0], y_3)

        trie_edges = [
            (n_root, n_c, True),
            (n_c, n_a, query_mode == 0),
            (n_c, n_o, query_mode == 1),
            (n_a, n_t, query_mode == 0),
            (n_a, n_r, query_mode == 0),
            (n_o, n_d, query_mode == 1),
        ]
        u_pulse = (t * 1.45) % 1.0
        for p0, p1, is_hot in trie_edges:
            draw.line([p0, p1], fill=gold if is_hot else slate, width=4 if is_hot else 2)
            if is_hot:
                px, py = int(lerp(p0[0], p1[0], u_pulse)), int(lerp(p0[1], p1[1], u_pulse))
                draw.ellipse([px - 5, py - 5, px + 5, py + 5], fill=mint)

        trie_nodes = [
            (n_root, "*", True, ""),
            (n_c, "c", True, ""),
            (n_a, "a", query_mode == 0, ""),
            (n_o, "o", query_mode == 1, ""),
            (n_t, "t", query_mode == 0, "cat"),
            (n_r, "r", query_mode == 0, "car"),
            (n_d, "d", query_mode == 1, "code"),
        ]
        nr = 15
        for (nx, ny), ch, is_hot, word_lbl in trie_nodes:
            fc = (22, 48, 64) if is_hot else (15, 23, 42)
            oc = gold if (is_hot and not word_lbl) else (mint if (is_hot and word_lbl) else accent)
            draw.ellipse([nx - nr, ny - nr, nx + nr, ny + nr], fill=fc, outline=oc, width=3 if is_hot else 2)
            draw.text((nx - 5, ny - 10), ch, font=fonts["mono_xs"], fill=(255, 255, 255) if is_hot else (148, 163, 184))
            if word_lbl:
                draw.text((nx - 18, ny + nr + 3), word_lbl, font=fonts["mono_xs"], fill=mint if is_hot else (100, 116, 139))
        return

    if diagram_type == "merkle_hash":
        # Bottom-up Cryptographic Merkle Tree with live tamper propagation: Tx3* -> H34* -> ROOT !=
        tamper_cycle = (t * 0.42 + scene_idx * 0.35) % 1.0
        is_tampered = tamper_cycle >= 0.35

        y_top = dy0 + 42
        y_mid = dy0 + int(dh * 0.48)
        y_bot = dy1 - 52

        root_pt = (cx, y_top)
        h12_pt = (dx0 + int(dw * 0.28), y_mid)
        h34_pt = (dx0 + int(dw * 0.72), y_mid)
        tx_pts = [
            (dx0 + int(dw * 0.16), y_bot),
            (dx0 + int(dw * 0.40), y_bot),
            (dx0 + int(dw * 0.60), y_bot),
            (dx0 + int(dw * 0.84), y_bot),
        ]

        # Bottom-up edges (child -> parent)
        m_edges = [
            (tx_pts[0], h12_pt, False),
            (tx_pts[1], h12_pt, False),
            (tx_pts[2], h34_pt, is_tampered),
            (tx_pts[3], h34_pt, False),
            (h12_pt, root_pt, False),
            (h34_pt, root_pt, is_tampered),
        ]
        u_up = (t * 1.35) % 1.0
        for p_child, p_parent, bad in m_edges:
            col_e = rose if bad else (mint if not is_tampered else slate)
            draw.line([p_child, p_parent], fill=col_e, width=4 if bad else 2)
            if bad or not is_tampered:
                px = int(lerp(p_child[0], p_parent[0], u_up))
                py = int(lerp(p_child[1], p_parent[1], u_up))
                draw.ellipse([px - 5, py - 5, px + 5, py + 5], fill=rose if bad else mint)

        # Draw bottom Tx boxes
        for idx_tx, (tx, ty) in enumerate(tx_pts):
            bad_tx = is_tampered and idx_tx == 2
            bw, bh = 58, 28
            fc = (68, 20, 34) if bad_tx else (15, 23, 42)
            oc = rose if bad_tx else accent
            draw.rounded_rectangle([tx - bw // 2, ty - bh // 2, tx + bw // 2, ty + bh // 2], radius=8, fill=fc, outline=oc, width=3 if bad_tx else 2)
            lbl = "Tx3!" if bad_tx else f"Tx{idx_tx + 1}"
            draw.text((tx - 18, ty - 9), lbl, font=fonts["mono_xs"], fill=rose if bad_tx else (226, 232, 240))

        # Draw middle pair-hash pills
        for (hx, hy), h_lbl, bad_h in [(h12_pt, "H12", False), (h34_pt, "H34!" if is_tampered else "H34", is_tampered)]:
            bw, bh = 74, 28
            fc = (68, 20, 34) if bad_h else (18, 36, 58)
            oc = rose if bad_h else mint
            draw.rounded_rectangle([hx - bw // 2, hy - bh // 2, hx + bw // 2, hy + bh // 2], radius=10, fill=fc, outline=oc, width=3 if bad_h else 2)
            draw.text((hx - 20, hy - 9), h_lbl, font=fonts["mono_xs"], fill=rose if bad_h else mint)

        # Draw top Merkle Root pill
        rx, ry = root_pt
        rw_box, rh_box = 186, 32
        r_fc = (74, 18, 34) if is_tampered else (16, 52, 46)
        r_oc = rose if is_tampered else mint
        r_txt = "ROOT #E71C != " if is_tampered else "ROOT #9A4F OK"
        draw.rounded_rectangle([rx - rw_box // 2, ry - rh_box // 2, rx + rw_box // 2, ry + rh_box // 2], radius=10, fill=r_fc, outline=r_oc, width=3)
        draw.text((rx - 74, ry - 9), r_txt, font=fonts["mono_xs"], fill=(255, 255, 255))
        return

    if diagram_type == "concept_map":
        # Generic, truthful concept map for topics without a dedicated archetype.
        # Centre = topic label; 3 satellites = THIS scene's own concept cards (no invented numbers).
        def _clamp(v: int, lo: int, hi: int) -> int:
            return max(lo, min(hi, v))

        nodes = [" ".join(str(s).split()) for s in (concept_nodes or []) if str(s).strip()][:3]
        while len(nodes) < 3:
            nodes.append(f"Ý {len(nodes) + 1}")
        center_txt = " ".join(str(concept_center or "KHÁI NIỆM CỐT LÕI").split())

        t_clamped = max(0.0, min(1.0, float(t_norm)))
        active = min(2, int(max(0.0, min(0.999, t_clamped)) * 3.0))

        reg_bb = draw.textbbox((0, 0), "AgỆ", font=fonts["reg_sm"])
        reg_lh = max(22, (reg_bb[3] - reg_bb[1]) + 6)
        bold_bb = draw.textbbox((0, 0), "AgỆ", font=fonts["bold_sm"])
        bold_lh = max(24, (bold_bb[3] - bold_bb[1]) + 6)

        bar_reserve = 30
        usable_y1 = dy1 - bar_reserve
        usable_dh = max(100, usable_y1 - dy0)

        # Wide satellite cards with guaranteed non-overlapping horizontal fit
        node_w = min(int(dw * 0.48), 420, max(160, (dw - 36) // 2))
        badge_r = 15 if dh > 320 else 12
        badge_pad = badge_r * 2 + 24
        sat_max_w = max(80, node_w - badge_pad - 16)
        sat_lines = [_wrap_fit(draw, nodes[k], fonts["reg_sm"], sat_max_w, 3) for k in range(3)]
        max_sat_lines = max(1, max(len(ls) for ls in sat_lines))
        needed_h = max_sat_lines * reg_lh + 28
        if dh > 320:
            node_h = max(108, min(132, needed_h, int(usable_dh * 0.30)))
        else:
            node_h = max(68, min(104, needed_h, int(usable_dh * 0.34)))

        cw = min(dw - 24, max(node_w, min(int(dw * 0.52), 450)))
        center_lines = _wrap_fit(draw, center_txt, fonts["bold_sm"], max(100, cw - 32), 2)
        needed_ch = max(1, len(center_lines)) * bold_lh + 26
        ch = max(72, min(116, needed_ch, int(usable_dh * 0.26))) if dh > 320 else max(56, min(86, needed_ch, int(usable_dh * 0.28)))

        py_top = dy0 + node_h // 2 + 10
        py_bot = usable_y1 - node_h // 2 - 8
        cy_map = (py_top + py_bot) // 2
        rx = max(node_w // 2 + 8, min(int(dw * 0.36), dw // 2 - node_w // 2 - 10))
        pts = [
            (cx, py_top),
            (cx + rx, py_bot),
            (cx - rx, py_bot),
        ]
        pts = [
            (
                _clamp(px, dx0 + node_w // 2 + 8, dx1 - node_w // 2 - 8),
                _clamp(py, dy0 + node_h // 2 + 6, usable_y1 - node_h // 2 - 6),
            )
            for px, py in pts
        ]

        # Connector lines & moving energy pulses driven progressively by t_norm
        seg_prog = max(0.0, min(1.0, t_clamped * 3.0 - active))
        for k, (px, py) in enumerate(pts):
            is_on = k == active
            is_done = k < active
            if is_on:
                draw.line([(cx, cy_map), (px, py)], fill=(110, 88, 16), width=9)
                draw.line([(cx, cy_map), (px, py)], fill=gold, width=4)
                pulse_phase = (seg_prog * 1.6) % 1.0
                ex = int(cx + (px - cx) * pulse_phase)
                ey = int(cy_map + (py - cy_map) * pulse_phase)
                draw.ellipse([ex - 11, ey - 11, ex + 11, ey + 11], fill=(140, 112, 20))
                draw.ellipse([ex - 6, ey - 6, ex + 6, ey + 6], fill=(255, 248, 196))
            else:
                line_col = (34, 110, 92) if is_done else slate
                draw.line([(cx, cy_map), (px, py)], fill=line_col, width=3)
                phase = (t * 0.55 + k / 3.0) % 1.0
                ex = int(cx + (px - cx) * phase)
                ey = int(cy_map + (py - cy_map) * phase)
                draw.ellipse([ex - 5, ey - 5, ex + 5, ey + 5], fill=mint if is_done else (100, 116, 139))

        # Centre node (topic) with subtle animated accent halo
        halo_pad = 3 + int(2 * (0.5 + 0.5 * math.sin(t * 3.2)))
        draw.rounded_rectangle(
            [cx - cw // 2 - halo_pad, cy_map - ch // 2 - halo_pad, cx + cw // 2 + halo_pad, cy_map + ch // 2 + halo_pad],
            radius=17,
            outline=(26, 86, 76),
            width=2,
        )
        draw.rounded_rectangle(
            [cx - cw // 2, cy_map - ch // 2, cx + cw // 2, cy_map + ch // 2],
            radius=14,
            fill=(16, 52, 46),
            outline=accent,
            width=3,
        )
        c_total_h = len(center_lines) * bold_lh
        c_y = cy_map - c_total_h // 2 + 2
        for ln in center_lines:
            cbb = draw.textbbox((0, 0), ln, font=fonts["bold_sm"])
            draw.text((cx - (cbb[2] - cbb[0]) // 2, c_y - cbb[1]), ln, font=fonts["bold_sm"], fill=(240, 253, 250))
            c_y += bold_lh

        # Satellite nodes (this scene's concept cards) with step badges & 2-3 line word wrapping
        for k, (px, py) in enumerate(pts):
            is_on = k == active
            is_done = k < active
            nx0, ny0 = px - node_w // 2, py - node_h // 2
            nx1, ny1 = px + node_w // 2, py + node_h // 2
            if is_on:
                draw.rounded_rectangle(
                    [nx0 - 3, ny0 - 3, nx1 + 3, ny1 + 3],
                    radius=15,
                    outline=(120, 96, 20),
                    width=2,
                )
            fill_col = (22, 34, 58) if is_on else ((15, 29, 44) if is_done else (15, 23, 42))
            out_col = gold if is_on else (mint if is_done else (71, 85, 105))
            draw.rounded_rectangle([nx0, ny0, nx1, ny1], radius=12, fill=fill_col, outline=out_col, width=4 if is_on else 2)

            # Step badge (1, 2, 3)
            bx = nx0 + 14 + badge_r
            by = py
            badge_fill = gold if is_on else (mint if is_done else (71, 85, 105))
            badge_txt_col = (7, 13, 28) if (is_on or is_done) else (226, 232, 240)
            draw.ellipse([bx - badge_r, by - badge_r, bx + badge_r, by + badge_r], fill=badge_fill)
            num_s = str(k + 1)
            badge_font = fonts["bold_sm"] if dh > 320 else fonts["mono_xs"]
            nbb = draw.textbbox((0, 0), num_s, font=badge_font)
            draw.text((bx - (nbb[2] - nbb[0]) // 2, by - (nbb[3] - nbb[1]) // 2 - nbb[1]), num_s, font=badge_font, fill=badge_txt_col)

            # Wrapped multi-line label text
            lines_k = sat_lines[k]
            tx0 = bx + badge_r + 12
            total_th = len(lines_k) * reg_lh
            ty = py - total_th // 2 + 2
            txt_col = (255, 255, 255) if is_on else (226, 232, 240)
            for ln in lines_k:
                lbb = draw.textbbox((0, 0), ln, font=fonts["reg_sm"])
                draw.text((tx0, ty - lbb[1]), ln, font=fonts["reg_sm"], fill=txt_col)
                ty += reg_lh

        # Subtle bottom progress indicator bar driven continuously by t_norm
        bar_x0 = dx0 + 24
        bar_x1 = dx1 - 24
        bar_w = max(40, bar_x1 - bar_x0)
        bar_y0 = dy1 - 18
        bar_y1 = dy1 - 10
        draw.rounded_rectangle([bar_x0, bar_y0, bar_x1, bar_y1], radius=4, fill=(22, 33, 54), outline=(45, 58, 82), width=1)
        fill_w = max(8, int(bar_w * t_clamped))
        draw.rounded_rectangle([bar_x0, bar_y0, min(bar_x1, bar_x0 + fill_w), bar_y1], radius=4, fill=gold)
        dot_x = min(bar_x1, bar_x0 + fill_w)
        dot_y = (bar_y0 + bar_y1) // 2
        draw.ellipse([dot_x - 5, dot_y - 5, dot_x + 5, dot_y + 5], fill=(255, 248, 196))
        for step_div in (1, 2):
            sx = bar_x0 + int(bar_w * (step_div / 3.0))
            draw.line([(sx, bar_y0), (sx, bar_y1)], fill=(7, 13, 28), width=2)
        return

    # Default: "tree_nodes" — Mathematically exact asymmetric Huffman Frequency Prefix-Code Tree
    # A(45%) -> "0" (1 bit!), D(30%) -> "10" (2 bits), B(13%) -> "110" (3 bits), C(12%) -> "111" (3 bits)
    n_100 = (dx0 + int(dw * 0.42), dy0 + 42)
    n_a = (dx0 + int(dw * 0.20), dy0 + int(dh * 0.44))
    n_55 = (dx0 + int(dw * 0.62), dy0 + int(dh * 0.42))
    n_d = (dx0 + int(dw * 0.45), dy0 + int(dh * 0.67))
    n_25 = (dx0 + int(dw * 0.77), dy0 + int(dh * 0.64))
    n_b = (dx0 + int(dw * 0.65), dy1 - 44)
    n_c = (dx0 + int(dw * 0.87), dy1 - 44)

    huff_leaves = [
        (n_a, "A:45%", "0", [0]),
        (n_d, "D:30%", "10", [1, 2]),
        (n_b, "B:13%", "110", [1, 3, 4]),
        (n_c, "C:12%", "111", [1, 3, 5]),
    ]
    huff_edges = [
        (n_100, n_a, "0"),
        (n_100, n_55, "1"),
        (n_55, n_d, "0"),
        (n_55, n_25, "1"),
        (n_25, n_b, "0"),
        (n_25, n_c, "1"),
    ]
    active_leaf = int(t * 0.8 + scene_idx) % 4
    hot_edges = set(huff_leaves[active_leaf][3])
    for idx_e, (p0, p1, bit_lbl) in enumerate(huff_edges):
        is_hot = idx_e in hot_edges
        draw.line([p0, p1], fill=gold if is_hot else slate, width=4 if is_hot else 2)
        mx_e, my_e = (p0[0] + p1[0]) // 2, (p0[1] + p1[1]) // 2
        off_x = -18 if bit_lbl == "0" else 10
        draw.text((mx_e + off_x, my_e - 10), bit_lbl, font=fonts["mono_xs"], fill=gold if is_hot else (148, 163, 184))
        if is_hot:
            u = (t * 1.4) % 1.0
            px, py = int(lerp(p0[0], p1[0], u)), int(lerp(p0[1], p1[1], u))
            draw.ellipse([px - 5, py - 5, px + 5, py + 5], fill=gold)

    # Internal sum nodes (wide pills so 100 / 55 / 25 fit with generous padding)
    internals = [
        (n_100, "100%", True),
        (n_55, "55%", 1 in hot_edges),
        (n_25, "25%", 3 in hot_edges),
    ]
    for (nx, ny), sum_lbl, is_hot in internals:
        rw_n = 28 if len(sum_lbl) >= 4 else 24
        draw.rounded_rectangle([nx - rw_n, ny - 14, nx + rw_n, ny + 14], radius=12, fill=(20, 32, 58), outline=gold if is_hot else accent, width=3 if is_hot else 2)
        draw.text((nx - (20 if len(sum_lbl) >= 4 else 14), ny - 9), sum_lbl, font=fonts["mono_xs"], fill=(255, 255, 255))

    # Leaf frequency badges
    for i, ((nx, ny), lbl_f, _, _) in enumerate(huff_leaves):
        is_hot = i == active_leaf
        draw.rounded_rectangle([nx - 34, ny - 14, nx + 34, ny + 14], radius=8, fill=(22, 48, 64) if is_hot else (15, 23, 42), outline=gold if is_hot else accent, width=3 if is_hot else 2)
        draw.text((nx - 24, ny - 9), lbl_f, font=fonts["mono_xs"], fill=gold if is_hot else (226, 232, 240))

    # Top-right active Huffman variable-length bit code readout
    _, cur_lbl, cur_code, _ = huff_leaves[active_leaf]
    draw.rounded_rectangle([dx1 - 210, dy0 + 10, dx1 - 18, dy0 + 38], radius=8, fill=(14, 24, 44), outline=gold, width=2)
    draw.text((dx1 - 198, dy0 + 15), f"{cur_lbl[0]} -> {cur_code} ({len(cur_code)} bit)", font=fonts["mono_xs"], fill=mint)


def _layout_inner_box(draw, box, layout, events, t_norm, dur, fonts):
    """Bố cục luân phiên theo beat (khung hình động 2026-12-15): trả box
    trong cho diagram + vẽ chrome riêng từng mode — comparison_split có
    panel bước bên phải, step_build có dải bước dưới, zoom_callout có
    vòng phóng + callout. Nhãn sự kiện reveal dần theo thời gian cảnh."""
    dx0, dy0, dx1, dy1 = box
    dw, dh = dx1 - dx0, dy1 - dy0
    gold = (250, 204, 21); cyan = (56, 189, 248); green = (52, 211, 153)
    white = (241, 245, 249); muted = (148, 163, 184)
    # Nhãn sự kiện: lọc meta + dedupe nguyên văn trong cảnh trước khi vẽ.
    evs = []
    _seen_ev = set()
    for e in events or []:
        if not isinstance(e, dict):
            continue
        _lab = clean_renderer_text(e.get("label"), "")
        _key = _norm_label_key(_lab)
        if not _lab or _key in _seen_ev:
            continue
        _seen_ev.add(_key)
        evs.append({**e, "label": _lab})
    t_local = max(0.0, min(1.0, t_norm)) * max(0.5, float(dur or 6))
    active = -1
    for i, e in enumerate(evs):
        if float(e.get("atSec", 0)) <= t_local:
            active = i
    def chip(x, y, txt, col, filled=False):
        # Chip sự kiện là lớp chữ phụ: va chạm nhãn đã neo thì bỏ, không đè.
        s = clean_renderer_text(txt, "")
        if not s:
            return 0
        lines, fnt = _fit_label_lines(draw, s, fonts, int(dw * 0.58), max_lines=2)
        tw = max(draw.textbbox((0, 0), ln, font=fnt)[2] for ln in lines)
        lh = int(fnt.size * 1.25); bh = lh * len(lines) + 16
        y = min(y, dy1 - bh - 10)
        if _label_box_collides((x, y, x + tw + 24, y + bh)):
            return 0
        _LABEL_BOXES.append((x, y, x + tw + 24, y + bh))
        draw.rounded_rectangle([x, y, x + tw + 24, y + bh], radius=12,
                               fill=col if filled else (8, 12, 28), outline=col, width=2)
        for i, ln in enumerate(lines):
            draw.text((x + 12, y + 6 + i * lh), ln, font=fnt,
                      fill=(8, 12, 28) if filled else white)
        _record_drawn_text(s)
        return tw + 24
    if layout == "comparison_split" and evs:
        split_x = dx0 + int(dw * 0.60)
        draw.line([(split_x, dy0 + 14), (split_x, dy1 - 14)], fill=cyan, width=4)
        draw.text((split_x + 16, dy0 + 16), "TỪNG BƯỚC", font=fonts["mono_sm"], fill=cyan)
        y = dy0 + 58
        for i, e in enumerate(evs[:4]):
            if i > active:
                draw.rounded_rectangle([split_x + 16, y, dx1 - 16, y + 44], radius=10,
                                       outline=(51, 65, 85), width=2)
                _pending = str(e.get("label") or "")
                _lines, _fnt = _fit_label_lines(draw, f"{i + 1}. {_pending}", fonts, dx1 - split_x - 56, max_lines=1)
                draw.text((split_x + 28, y + 10), _lines[0] if _lines else f"{i + 1}.", font=_fnt, fill=muted)
                _LABEL_BOXES.append((split_x + 16, y, dx1 - 16, y + 44))
            else:
                col = gold if i == active else green
                draw.rounded_rectangle([split_x + 16, y, dx1 - 16, y + 44], radius=10,
                                       fill=(15, 23, 42), outline=col, width=3 if i == active else 2)
                _lines, _fnt = _fit_label_lines(draw, f"{i + 1}. {e.get('label') or ''}", fonts, dx1 - split_x - 56, max_lines=1)
                draw.text((split_x + 28, y + 10), _lines[0] if _lines else "", font=_fnt,
                          fill=white if i == active else muted)
                _LABEL_BOXES.append((split_x + 16, y, dx1 - 16, y + 44))
                _record_drawn_text(str(e.get("label") or ""))
            y += 56
            if y > dy1 - 60:
                break
        return (dx0, dy0, split_x - 12, dy1)
    if layout == "step_build" and evs:
        strip_h = 64
        strip_y = dy1 - strip_h
        n = min(4, len(evs))
        slot = dw // max(1, n)
        for i in range(n):
            x = dx0 + i * slot + 6
            col = gold if i == active else (green if i < active else (51, 65, 85))
            draw.rounded_rectangle([x, strip_y, x + slot - 12, strip_y + 48], radius=12,
                                   fill=(15, 23, 42) if i <= active else (10, 16, 34),
                                   outline=col, width=3 if i == active else 2)
            draw.ellipse([x + 10, strip_y + 12, x + 34, strip_y + 36], fill=col)
            draw.text((x + 17, strip_y + 14), str(i + 1), font=fonts["mono_sm"], fill=(8, 12, 28))
            if i <= active:
                _lines, _fnt = _fit_label_lines(draw, str(evs[i].get("label") or ""), fonts, slot - 66, max_lines=1)
                draw.text((x + 42, strip_y + 13), _lines[0] if _lines else "", font=_fnt, fill=white)
                _LABEL_BOXES.append((x, strip_y, x + slot - 12, strip_y + 48))
                _record_drawn_text(str(evs[i].get("label") or ""))
        return (dx0, dy0, dx1, strip_y - 12)
    if layout == "zoom_callout" and evs and active >= 0:
        # Kính lúp nhỏ ở góc trên-phải (vòng 3): vòng vàng khổng lồ giữa
        # stage từng che node/nhãn. Bán kính cap 64px, tâm kẹp trong góc
        # để không đè phần tử trọng tâm; nhãn callout vẫn ở chip dưới.
        r = int(min(64, max(34, min(dw, dh) * 0.07)))
        cx, cy = dx1 - r - 26, dy0 + r + 22
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=gold, width=5)
        draw.line([(cx + int(r * 0.72), cy + int(r * 0.72)),
                   (cx + r + 18, cy + r + 18)], fill=gold, width=7)
        chip(dx0 + 18, dy1 - 56, str(evs[active].get("label") or ""), gold, filled=True)
        return box
    # mechanism_full: chip sự kiện hiện tại ở góc dưới, đổi mỗi ~1.5s.
    if evs and active >= 0:
        chip(dx0 + 18, dy1 - 56, str(evs[active].get("label") or ""), cyan)
    return box


def draw_concept_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
    scene_meta: Optional[Dict[str, Any]] = None,
) -> None:
    """Data-driven STEM visual stage: animated domain diagram (top) + 3-step concept flow (bottom)."""
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 24
    meta = scene_meta or {}
    _LABEL_BOXES.clear()
    # Mọi chữ vào stage qua lọc meta + dedupe: card/center/nhãn/board/event
    # không lặp nguyên văn, không chuỗi board/plan/scene lên khung.
    _mech_in = meta.get("mechanism") if isinstance(meta.get("mechanism"), dict) else None
    _mech_elements = dedupe_labels([str(e) for e in ((_mech_in or {}).get("elements") or [])])
    _board_lines = dedupe_labels([str(x) for x in (meta.get("boardLines") or [])])
    _visual_labels = dedupe_labels([str(x) for x in (meta.get("visualLabels") or [])])
    concept_center = clean_renderer_text(meta.get("conceptCenter"), "")
    if looks_english_caption(concept_center):
        concept_center = ""
    cards = dedupe_labels([str(c) for c in (meta.get("conceptCards") or [])])[:3]
    if not cards:
        cards = dedupe_labels(
            [str(e.get("label")) for e in (meta.get("visualEvents") or []) if isinstance(e, dict)]
            + _mech_elements + _board_lines
        )[:3]
    if not cards:
        cards = [concept_center or clean_renderer_text(meta.get("title"), "") or "Ý cốt lõi"]
    if concept_center and _norm_label_key(concept_center) in {_norm_label_key(c) for c in cards + _mech_elements}:
        concept_center = ""
    # Nhãn node scene-graph cũng là chữ đã neo: event trùng nguyên văn bị dedupe.
    _graph_labels = dedupe_labels([
        str(n.get("label") or "")
        for n in (((_mech_in or {}).get("graph") or {}).get("nodes") or [])
        if isinstance(n, dict)
    ]) if isinstance((_mech_in or {}).get("graph"), dict) else []
    _shown_texts = cards + _mech_elements + _board_lines + _visual_labels + _graph_labels + [concept_center,
                    clean_renderer_text((_mech_in or {}).get("process"), "")]
    _events = dedupe_visual_events(meta.get("visualEvents") or [], int(scene_idx), _shown_texts)[:4]
    _layout = str(meta.get("layoutMode") or "mechanism_full")
    _dur = float(meta.get("durationSec") or 6)

    diagram_type = str(meta.get("diagramType") or "concept_map")

    def fit_line(txt: str, fnt: ImageFont.ImageFont, max_w: int) -> str:
        s = txt.strip()
        if not s or max_w <= 20:
            return ""
        if draw.textbbox((0, 0), s, font=fnt)[2] <= max_w:
            return s
        ell = "…"
        lo, hi = 1, len(s)
        best = ell
        while lo <= hi:
            mid = (lo + hi) // 2
            cand = s[:mid].rstrip() + ell
            if draw.textbbox((0, 0), cand, font=fnt)[2] <= max_w:
                best = cand
                lo = mid + 1
            else:
                hi = mid - 1
        _record_truncated_text(s)
        return best

    def wrap_2_lines(txt: str, fnt: ImageFont.ImageFont, max_w: int) -> List[str]:
        words = txt.split()
        if not words:
            return [""]
        l1: List[str] = []
        idx = 0
        while idx < len(words):
            cand = " ".join(l1 + [words[idx]])
            if draw.textbbox((0, 0), cand, font=fnt)[2] <= max_w or not l1:
                l1.append(words[idx])
                idx += 1
            else:
                break
        line1 = " ".join(l1)
        if idx >= len(words):
            return [fit_line(line1, fnt, max_w)]
        rest = " ".join(words[idx:])
        return [fit_line(line1, fnt, max_w), fit_line(rest, fnt, max_w)]

    # Không header meta ("CẢNH n | MÔ PHỎNG & SƠ ĐỒ...") trên khung nữa.

    # Per-scene visual role (user-approved direction): each scene gets its own diagram.
    #   CẢNH 1 (role 0) -> topic archetype (overview; generic topics use the concept map)
    #   CẢNH 2 (role 1) -> animated process chain built from this scene's cards (mechanism)
    #   CẢNH 3 (role 2) -> concept map centred on the topic with this scene's cards (application)
    scene_role = int(scene_idx) % 3
    # When the top diagram already renders the same 3 concept cards (process flow / concept map),
    # skip the bottom numbered list and expand the diagram to fill the full stage height.
    _SKIP_BOTTOM_DEDICATED_SCENE1 = frozenset({"nuclear_fusion"})
    diagram_reuses_card_text = (
        _mech_in is not None
        or diagram_type in ("vein_skin", "body_heat", "mirror_reflection", "birthday_pairs", "orbit_gravity", "pressure_phase", "wave_medium", "body_sense", "scale_pairs", "material_state")
        or scene_role == 1
        or scene_role == 2
        or diagram_type == "concept_map"
        or (scene_role == 0 and diagram_type in _SKIP_BOTTOM_DEDICATED_SCENE1)
    )

    # Top animated STEM diagram (~36% of stage height, or full stage when reusing card text) + topic-specific corner label badges
    _beauty_probe = (cards + _mech_elements + _graph_labels +
                     [concept_center, clean_renderer_text(meta.get("title"), ""),
                      clean_renderer_text((_mech_in or {}).get("process"), "")])
    _beauty_stage = (
        is_ice_floats_scene(diagram_type, _beauty_probe,
                            str((_mech_in or {}).get("primitive") or "")) or
        is_birthday_scene(diagram_type, _beauty_probe,
                          str((_mech_in or {}).get("primitive") or "")) or
        is_vacuum_fall_scene(diagram_type, _beauty_probe,
                             str((_mech_in or {}).get("primitive") or "")))
    if _beauty_stage:
        # Sân khấu tràn khung: bỏ inset 24px + viền tối dày.
        diag_top = y0 + 4
        diag_h = max(220, (y1 - 4) - diag_top)
        diag_bot = diag_top + diag_h
        diag_box = (x0 + 4, diag_top, x1 - 4, diag_bot)
    else:
        diag_top = y0 + 24
        if diagram_reuses_card_text:
            diag_h = max(220, (y1 - 24) - diag_top)
        else:
            diag_h = max(110, int(h * 0.36))
        diag_bot = diag_top + diag_h
        diag_box = (x0 + pad, diag_top, x1 - pad, diag_bot)
    # Họ vacuum-fall: primitive 2 trạng thái lớn thắng node-graph chấm nhỏ
    # (lông vũ/búa/bi sắt pictogram, đất rõ, nhãn ít) — chuẩn fixture làn 7.
    _vac_probe_texts = (cards + _mech_elements + _graph_labels +
                        [concept_center, clean_renderer_text(meta.get("title"), ""),
                         clean_renderer_text((_mech_in or {}).get("process"), "")])
    # Họ băng nổi: hồ sáng băng/cá lớn thắng graph chấm lattice tối.
    if is_ice_floats_scene(diagram_type, _vac_probe_texts,
                           str((_mech_in or {}).get("primitive") or "")):
        draw_ice_floats_stage(draw, diag_box, t, t_norm, scene_idx, fonts,
                              _vac_probe_texts, concept_center,
                              stage=meta.get("_iceStage"),
                              payoff_revealed=meta.get("_icePayoffRevealed"))
        return
    # Họ goldfish-memory: bể/cá vàng/lịch/cần gạt lớn thắng node-graph rác.
    if is_goldfish_memory_scene(diagram_type, _vac_probe_texts,
                                str((_mech_in or {}).get("primitive") or "")):
        draw_goldfish_memory_stage(draw, diag_box, t, t_norm, scene_idx, fonts,
                                   _vac_probe_texts, concept_center)
        return
    if is_birthday_scene(diagram_type, _vac_probe_texts,
                         str((_mech_in or {}).get("primitive") or "")):
        draw_birthday_family_stage(
            draw, diag_box, t, t_norm, scene_idx, fonts, _vac_probe_texts,
            stage=meta.get("_birthdayStage"),
            payoff_revealed=meta.get("_birthdayPayoffRevealed"))
        return
    if is_vacuum_fall_scene(diagram_type, _vac_probe_texts,
                            str((_mech_in or {}).get("primitive") or "")):
        draw_vacuum_fall_stage(draw, diag_box, t, t_norm, scene_idx, fonts,
                               _vac_probe_texts, concept_center,
                               stage=meta.get("_vacuumStage"),
                               payoff_revealed=meta.get("_vacuumPayoffRevealed"),
                               heavy_mode=meta.get("_vacuumHeavyMode"))
        return
    # Họ orbit/ISS: primitive quỹ đạo lớn trung tâm thắng node-graph/card
    # chữ (cơ chế chính không bị thu nhỏ, nhãn tối đa 4).
    if is_orbit_scene(diagram_type, cards + _mech_elements + _graph_labels
                      + [concept_center, clean_renderer_text(meta.get("title"), ""),
                         clean_renderer_text((_mech_in or {}).get("process"), "")]):
        draw_orbit_stage(draw, diag_box, t, t_norm, scene_idx, fonts,
                         cards + _mech_elements, concept_center)
        return
    # Viral Visual Atoms (generate → slice → animate) — Scene 1 hook for concept_map topics.
    # Opt-out: meta.visualAtoms=false or env M811_VISUAL_ATOMS=0
    atoms_flag = meta.get("visualAtoms")
    env_atoms = os.environ.get("M811_VISUAL_ATOMS", "1").strip().lower()
    atoms_on = (
        (atoms_flag is not False and atoms_flag != 0 and str(atoms_flag).lower() not in ("0", "false", "off"))
        if atoms_flag is not None
        else env_atoms not in ("0", "false", "off")
    )
    use_visual_atoms_hook = False  # grammar stage thay mosaic atoms cho generic
    if use_visual_atoms_hook:
        try:
            raw_alt = meta.get("accentAlt")
            if isinstance(raw_alt, (list, tuple)) and len(raw_alt) >= 3:
                accent2 = (int(raw_alt[0]), int(raw_alt[1]), int(raw_alt[2]))
            elif isinstance(raw_alt, str) and raw_alt.strip():
                accent2 = hex_to_rgb(raw_alt)
            else:
                accent2 = (99, 102, 241)
            mode = str(meta.get("visualAtomsMode") or "assemble")
            motif = str(meta.get("visualAtomsMotif") or "generic")
            render_visual_atoms_into(
                draw._image,
                diag_box,
                seed=int(meta.get("visualAtomsSeed") or (scene_idx * 97 + 13)),
                t_norm=t_norm,
                accent=accent,
                accent2=accent2,
                rows=int(meta.get("visualAtomsRows") or 2),
                cols=int(meta.get("visualAtomsCols") or 3),
                mode=mode,
                motif=motif,
            )
            # Readable topic chip over the mosaic (scientific label, not invented data)
            center_lbl = fit_line(concept_center or cards[0], fonts["bold_sm"], max(80, (diag_box[2] - diag_box[0]) - 48))
            if center_lbl:
                cx = (diag_box[0] + diag_box[2]) // 2
                cy = (diag_box[1] + diag_box[3]) // 2
                bb = draw.textbbox((0, 0), center_lbl, font=fonts["bold_sm"])
                tw, th = bb[2] - bb[0], bb[3] - bb[1]
                draw.rounded_rectangle(
                    [cx - tw // 2 - 18, cy - th // 2 - 12, cx + tw // 2 + 18, cy + th // 2 + 12],
                    radius=14,
                    fill=(8, 12, 28),
                    outline=accent,
                    width=3,
                )
                draw.text((cx - tw // 2, cy - th // 2 - 2), center_lbl, font=fonts["bold_sm"], fill=(255, 255, 255))
        except Exception:
            # Fallback to classic concept_map if atoms fail
            _draw_stem_diagram(
                draw, diag_box, "concept_map", t, t_norm, scene_idx, accent, fonts,
                concept_nodes=cards, concept_center=concept_center,
            )
    elif _mech_in is not None:
        # Scene-graph (mechanism.graph) là đường chính khi hợp lệ: layout
        # engine đặt node theo quan hệ, renderer vẽ đúng kind/state. Graph
        # rỗng/hỏng/exception -> warning + fallback primitive cũ, không crash.
        # Primitive khai trong mechanism vẽ đúng phần tử đó, thắng archetype
        # generic. Primitive lạ -> board chữ/số sạch + warning metadata.
        _prim = str(_mech_in.get("primitive") or "")
        _anchors = meta.get("textAnchors") or []
        _probe = " ".join(_mech_elements + [clean_renderer_text(_mech_in.get("process"), "")]).lower()
        _graph = _mech_in.get("graph")
        _graph_drawn = False
        if _scene_graph is not None and _scene_graph.is_valid_graph(_graph):
            _g_inner = diag_box
            if _events and _layout == "comparison_split":
                _g_inner = (diag_box[0], diag_box[1], diag_box[0] + int((diag_box[2] - diag_box[0]) * 0.60) - 12, diag_box[3])
            elif _events and _layout == "step_build":
                _g_inner = (diag_box[0], diag_box[1], diag_box[2], diag_box[3] - 76)
            _g_title = _stage_title(
                clean_renderer_text(_mech_in.get("process"), ""), cards,
                _mech_elements + _graph_labels,
            ) or _stage_title("", [concept_center], _mech_elements + _graph_labels)

            def _graph_draw_label(draw_, cx, y, txt, fonts_, col, max_w, bounds=None, optional=False):
                _before = len(_LABEL_BOXES)
                _h = _draw_anchored_label(draw_, cx, y, txt, fonts_, col, max_w,
                                          bounds=bounds, optional=optional)
                _lbox = _LABEL_BOXES[-1] if len(_LABEL_BOXES) > _before else None
                return _h, _lbox

            try:
                _g_res = _scene_graph.draw_scene_graph(
                    draw, _g_inner, t, t_norm, fonts, _graph, title=_g_title,
                    draw_label=_graph_draw_label, clean_text=clean_renderer_text,
                    record_text=_record_drawn_text, accent=accent,
                )
                if _g_res is not False:
                    _graph_drawn = True
                    for _gw in _g_res:
                        _record_renderer_warning(f"scene-graph scene {int(scene_idx)}: {_gw}")
                else:
                    _record_renderer_warning(
                        f"scene-graph scene {int(scene_idx)} invalid: fallback primitive '{_prim}'")
            except Exception as _g_exc:  # graph hỏng không được giết cả frame
                _record_renderer_warning(
                    f"scene-graph scene {int(scene_idx)} failed ({type(_g_exc).__name__}: {_g_exc}): "
                    f"fallback primitive '{_prim}'")
                _LABEL_BOXES.clear()
        if not _graph_drawn and _prim not in KNOWN_MECHANISM_PRIMITIVES:
            _record_renderer_warning(f"unknown mechanism primitive '{_prim}' scene {int(scene_idx)}: fallback text_board_fallback")
            _prim = "text_board_fallback"
        _inner = diag_box
        if _events and _layout == "comparison_split" and _prim != "text_board_fallback":
            _inner = (diag_box[0], diag_box[1], diag_box[0] + int((diag_box[2] - diag_box[0]) * 0.60) - 12, diag_box[3])
        elif _events and _layout == "step_build" and _prim != "text_board_fallback":
            _inner = (diag_box[0], diag_box[1], diag_box[2], diag_box[3] - 76)
        if _graph_drawn:
            pass  # graph stage đã vẽ; events overlay ở dưới như cũ
        elif _prim == "buoyancy_density":
            _draw_buoyancy_density_stage(draw, _inner, t, t_norm, scene_idx, fonts, _mech_in, cards, concept_center,
                                         labels=_visual_labels, board_lines=_board_lines, anchors=_anchors)
        elif _prim == "molecular_lattice":
            _draw_molecular_lattice_stage(draw, _inner, t, t_norm, scene_idx, fonts, _mech_in, cards, concept_center,
                                          labels=_visual_labels, board_lines=_board_lines, anchors=_anchors)
        elif _prim == "stratified_layers":
            _draw_stratified_layers_stage(draw, _inner, t, t_norm, scene_idx, fonts, _mech_in, cards, concept_center,
                                          labels=_visual_labels, board_lines=_board_lines, anchors=_anchors)
        elif _prim == "text_board_fallback":
            _draw_text_board_stage(draw, _inner, t, t_norm, scene_idx, fonts, _mech_in, cards, concept_center,
                                   labels=_visual_labels, board_lines=_board_lines, anchors=_anchors)
        elif _prim in ("ratio_board", "structure_diagram", "timeline_board", "algorithm_board", "exponent_scale"):
            # exponent_scale bình thường vẽ bằng scene graph (cơ thể +
            # trường hạt + thang lũy thừa); graph hỏng thì hạ grammar
            # ratio_area thay vì hai cốc Mpemba.
            _grammar = {"ratio_board": "ratio_area", "structure_diagram": "structure",
                        "timeline_board": "timeline", "algorithm_board": "algorithm",
                        "exponent_scale": "ratio_area"}[_prim]
            _draw_generic_grammar_stage(draw, _inner, t, t_norm, scene_idx, fonts, _grammar, cards, concept_center,
                                        meta.get("eyePath"), dedupe_labels(_visual_labels + _board_lines))
        elif _prim == "process_flow" and not any(k in _probe for k in ("cốc", "nước", "nóng", "lạnh", "bình", "bể", "mpemba")):
            _steps = _mech_elements if len(_mech_elements) >= 2 else cards
            _draw_process_flow(draw, _inner, t, _steps, fonts, t_norm=t_norm)
        else:
            # two_state_comparison / transformation / process_flow kiểu Mpemba:
            # hai cốc khác trạng thái rõ (nóng cam+hơi vs lạnh xanh+băng).
            _draw_two_state_stage(draw, _inner, t, t_norm, scene_idx, fonts, _mech_in, cards, concept_center)
        if _events and (_graph_drawn or _prim != "text_board_fallback"):
            _layout_inner_box(draw, diag_box, _layout, _events, t_norm, _dur, fonts)
    elif diagram_type == "concept_map" or diagram_type in ("vein_skin", "body_heat", "mirror_reflection", "birthday_pairs", "orbit_gravity", "pressure_phase", "wave_medium", "body_sense", "scale_pairs", "material_state"):
        # Khung hình động: bố cục luân phiên + sự kiện reveal theo nhịp.
        _inner = diag_box
        if _events and _layout == "comparison_split":
            _inner = (diag_box[0], diag_box[1], diag_box[0] + int((diag_box[2] - diag_box[0]) * 0.60) - 12, diag_box[3])
        elif _events and _layout == "step_build":
            _inner = (diag_box[0], diag_box[1], diag_box[2], diag_box[3] - 76)
        if diagram_type == "concept_map":
            _draw_generic_grammar_stage(
                draw, _inner, t, t_norm, scene_idx, fonts,
                str(meta.get("visualGrammar") or "flow"), cards, concept_center,
                meta.get("eyePath"), _visual_labels,
            )
        else:
            _draw_stem_diagram(draw, _inner, diagram_type, t, t_norm, scene_idx, accent, fonts,
                               concept_nodes=cards, concept_center=concept_center)
        if _events:
            _layout_inner_box(draw, diag_box, _layout, _events, t_norm, _dur, fonts)
    elif scene_role == 1:
        _draw_process_flow(draw, diag_box, t, cards, fonts, t_norm=t_norm)
    elif scene_role == 2 and diagram_type != "concept_map":
        _draw_stem_diagram(draw, diag_box, "concept_map", t, t_norm, scene_idx, accent, fonts,
                           concept_nodes=cards, concept_center=concept_center)
    else:
        _draw_stem_diagram(
            draw,
            diag_box,
            diagram_type,
            t,
            t_norm,
            scene_idx,
            accent,
            fonts,
            concept_nodes=cards,
            concept_center=concept_center,
        )
    diag_labels = dedupe_labels([str(x) for x in (meta.get("diagramLabels") or [])]) if isinstance(meta.get("diagramLabels"), list) else []
    diag_labels = [x for x in diag_labels if _norm_label_key(x) not in {_norm_label_key(y) for y in _shown_texts}]
    if _mech_in is None and len(diag_labels) >= 2 and diagram_type != "three_doors" and scene_role != 2:
        lbl_l = fit_line(str(diag_labels[0]), fonts["mono_xs"], max(80, (w - 2 * pad) // 2 - 20))
        lbl_r = fit_line(str(diag_labels[1]), fonts["mono_xs"], max(80, (w - 2 * pad) // 2 - 20))
        if lbl_l:
            if diagram_type == "mandelbrot_set":
                lb = draw.textbbox((0, 0), lbl_l, font=fonts["mono_xs"])
                draw.rounded_rectangle([x0 + pad + 22, diag_top + 20, x0 + pad + 38 + (lb[2] - lb[0]), diag_top + 44], radius=6, fill=(8, 12, 24))
                draw.text((x0 + pad + 30, diag_top + 22), lbl_l, font=fonts["mono_xs"], fill=(248, 250, 252))
            else:
                draw.text((x0 + pad + 40, diag_top + 10), lbl_l, font=fonts["mono_xs"], fill=(203, 213, 225))
        if lbl_r:
            rb = draw.textbbox((0, 0), lbl_r, font=fonts["mono_xs"])
            rw = rb[2] - rb[0]
            if diagram_type == "mandelbrot_set":
                draw.rounded_rectangle([x1 - pad - 38 - rw, diag_bot - 46, x1 - pad - 22, diag_bot - 22], radius=6, fill=(8, 12, 24))
                draw.text((x1 - pad - 30 - rw, diag_bot - 44), lbl_r, font=fonts["mono_xs"], fill=(250, 204, 21))
            else:
                draw.text((x1 - pad - 24 - rw, diag_bot - 22), lbl_r, font=fonts["mono_xs"], fill=(250, 204, 21))

    if diagram_reuses_card_text:
        return

    # Bottom 3 compact animated concept step cards (~54% of stage height)
    active_step = min(len(cards) - 1, int(max(0.0, min(0.999, t_norm)) * len(cards)))
    top_y = diag_bot + 16
    bot_y = y1 - 20
    avail_h = max(150, bot_y - top_y)
    gap_y = max(10, int(avail_h * 0.06))
    card_h = max(42, (avail_h - (len(cards) - 1) * gap_y) // max(1, len(cards)))
    cx = (x0 + x1) // 2

    for idx_c in range(len(cards)):
        cy0 = top_y + idx_c * (card_h + gap_y)
        cy1 = cy0 + card_h
        is_active = idx_c == active_step
        is_done = idx_c < active_step
        outline_col = (250, 204, 21) if is_active else (accent if is_done else (51, 65, 85))
        fill_col = (20, 32, 58) if is_active else (15, 23, 42)
        draw.rounded_rectangle([x0 + pad, cy0, x1 - pad, cy1], radius=14, fill=fill_col, outline=outline_col, width=3 if is_active else 2)

        badge_r = min(19, max(13, card_h // 3))
        bx = x0 + pad + 16 + badge_r
        by = (cy0 + cy1) // 2
        badge_fill = (250, 204, 21) if is_active else (accent if is_done else (30, 41, 59))
        badge_txt = (2, 6, 23) if (is_active or is_done) else (203, 213, 225)
        draw.ellipse([bx - badge_r, by - badge_r, bx + badge_r, by + badge_r], fill=badge_fill)
        draw.text((bx - 6, by - 11), str(idx_c + 1), font=fonts["mono_sm"], fill=badge_txt)

        tx0 = bx + badge_r + 16
        text_max_w = max(80, (x1 - pad - 16) - tx0)
        lines, card_font = _fit_label_lines(draw, cards[idx_c], fonts, text_max_w, max_lines=2)
        txt_col = (248, 250, 252) if is_active else (203, 213, 225)
        lh = int(card_font.size * 1.25)
        ty = by - (lh * len(lines)) // 2
        for li, ln in enumerate(lines):
            draw.text((tx0, ty + li * lh), ln, font=card_font, fill=txt_col)

        if idx_c < len(cards) - 1:
            ay0 = cy1 + 1
            ay1 = cy1 + gap_y - 1
            draw.line([(cx, ay0), (cx, ay1)], fill=accent if idx_c < active_step else (71, 85, 105), width=3)
            pulse_u = (t * 1.1 + idx_c * 0.4) % 1.0
            py = int(lerp(ay0, ay1, pulse_u))
            draw.ellipse([cx - 4, py - 4, cx + 4, py + 4], fill=(250, 204, 21))


def draw_dna_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct, scientifically accurate 30fps DNA scenes: Helix -> Helicase Fork -> mRNA Ribosome."""
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36

    stage_titles = [
        "CẢNH 1  |  CHUỖI XOẮN KÉP DNA  —  LUẬT GHÉP CẶP A-T & C-G",
        "CẢNH 2  |  HELICASE TÁCH MẠCH  &  DNA POLYMERASE NHÂN ĐÔI",
        "CẢNH 3  |  PHIÊN MÃ mRNA  ->  DỊCH MÃ CODON THÀNH PROTEIN",
    ]
    draw.text(
        (x0 + pad, y0 + 22),
        stage_titles[min(scene_idx, len(stage_titles) - 1)],
        font=fonts["mono_sm"],
        fill=accent,
    )

    pairs = [("A", "T"), ("T", "A"), ("G", "C"), ("C", "G"), ("A", "T"), ("G", "C"), ("C", "G"), ("T", "A"), ("A", "T"), ("G", "C")]

    # ------------------------------------------------------------------
    # SCENE 0: Spinning Double Helix with explicit A-T / C-G base badges
    # ------------------------------------------------------------------
    if scene_idx == 0:
        cx = x0 + sw // 2
        top_y, bot_y = y0 + 96, y1 - 134
        amp = int(sw * 0.30)
        phase = t * 2.2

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
            draw.ellipse([px1 - 14, yy - 14, px1 + 14, yy + 14], fill=c1)
            draw.ellipse([px2 - 14, yy - 14, px2 + 14, yy + 14], fill=c2)
            draw.text((px1 - 6, yy - 11), b1, font=fonts["mono_xs"], fill=(2, 6, 23))
            draw.text((px2 - 6, yy - 11), b2, font=fonts["mono_xs"], fill=(2, 6, 23))

        draw.line(s1_pts, fill=(34, 211, 238), width=7)
        draw.line(s2_pts, fill=(16, 185, 129), width=7)

        fbox = [x0 + pad, y1 - 108, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(52, 211, 153), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), "A <-> T  (2 liên kết H)    |    C <-> G  (3 liên kết H)", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((fbox[0] + 22, fbox[1] + 50), "2 mạch chạy ngược chiều 5'->3' & 3'->5' giữ cấu trúc cực bền vững!", font=fonts["mono_xs"], fill=(148, 163, 184))

    # ------------------------------------------------------------------
    # SCENE 1: Y-Shaped Replication Fork (Helicase unzipping + Polymerase)
    # ------------------------------------------------------------------
    elif scene_idx == 1:
        cx = x0 + sw // 2
        top_y, bot_y = y0 + 88, y1 - 134
        # Helicase glides upward from 72% down to 30% as t_norm advances
        fork_u = lerp(0.74, 0.30, ease_in_out_cubic(t_norm))
        fork_y = int(lerp(top_y, bot_y, fork_u))

        # Top zipped double-helix section (top_y -> fork_y)
        amp_top = int(sw * 0.17)
        s1_top, s2_top = [], []
        for k in range(28):
            u = k / 27.0
            yy = int(lerp(top_y, fork_y, u))
            ang = u * math.pi * 1.6 + t * 2.0
            s1_top.append((int(cx + math.sin(ang) * amp_top), yy))
            s2_top.append((int(cx - math.sin(ang) * amp_top), yy))
        draw.line(s1_top, fill=(34, 211, 238), width=7)
        draw.line(s2_top, fill=(16, 185, 129), width=7)

        # Bottom unzipped Y-arms (fork_y -> bot_y): old templates + newly synthesized daughter strands
        arm_spread = int(sw * 0.34)
        left_old = [(cx, fork_y), (cx - arm_spread, bot_y)]
        right_old = [(cx, fork_y), (cx + arm_spread, bot_y)]
        draw.line(left_old, fill=(34, 211, 238), width=8)
        draw.line(right_old, fill=(16, 185, 129), width=8)

        # New complementary daughter strands synthesized right behind Helicase
        synth_u = min(0.95, 0.25 + 0.70 * ease_out_cubic(t_norm))
        left_new_end = (int(lerp(cx - arm_spread + 34, cx - 22, synth_u)), int(lerp(bot_y, fork_y + 26, synth_u)))
        right_new_end = (int(lerp(cx + arm_spread - 34, cx + 22, synth_u)), int(lerp(bot_y, fork_y + 26, synth_u)))
        draw.line([(cx - arm_spread + 34, bot_y), left_new_end], fill=(250, 204, 21), width=7)
        draw.line([(cx + arm_spread - 34, bot_y), right_new_end], fill=(244, 114, 182), width=7)

        # Base-pair teeth along both newly formed daughter duplexes
        for j in range(5):
            fu = (j + 1) / 6.0
            if fu > synth_u:
                break
            lx_o = int(lerp(cx - arm_spread, cx, fu))
            ly = int(lerp(bot_y, fork_y + 26, fu))
            draw.line([(lx_o, ly), (lx_o + 32, ly)], fill=(250, 204, 21), width=4)
            rx_o = int(lerp(cx + arm_spread, cx, fu))
            draw.line([(rx_o - 32, ly), (rx_o, ly)], fill=(244, 114, 182), width=4)

        # Glowing DNA Polymerase orbs on left & right arms
        draw.ellipse([left_new_end[0] - 18, left_new_end[1] - 18, left_new_end[0] + 18, left_new_end[1] + 18], fill=(250, 204, 21), outline=(255, 255, 255), width=3)
        draw.ellipse([right_new_end[0] - 18, right_new_end[1] - 18, right_new_end[0] + 18, right_new_end[1] + 18], fill=(244, 114, 182), outline=(255, 255, 255), width=3)
        draw.text((x0 + pad, bot_y - 44), "Mạch mới #1", font=fonts["mono_xs"], fill=(250, 204, 21))
        draw.text((x1 - pad - 150, bot_y - 44), "Mạch mới #2", font=fonts["mono_xs"], fill=(244, 114, 182))

        # Glowing Helicase wedge right at the fork apex
        pulse = int(4 + 4 * math.sin(t * 9.0))
        draw.ellipse([cx - 34 - pulse, fork_y - 34 - pulse, cx + 34 + pulse, fork_y + 34 + pulse], outline=(251, 191, 36), width=3)
        draw.ellipse([cx - 30, fork_y - 30, cx + 30, fork_y + 30], fill=(245, 158, 11), outline=(255, 255, 255), width=3)
        draw.text((cx + 42, fork_y - 14), "HELICASE (Tách khóa)", font=fonts["bold_xs"], fill=(250, 204, 21))

        fbox = [x0 + pad, y1 - 108, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(250, 204, 21), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), "Cơ chế Bán bảo toàn: 1 mạch gốc + 1 mạch mới song song!", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((fbox[0] + 22, fbox[1] + 50), "DNA Polymerase tự kiểm lỗi -> Tỉ lệ sai sót cực thấp (~10^-9)", font=fonts["mono_xs"], fill=(110, 231, 183))

    # ------------------------------------------------------------------
    # SCENE 2+: mRNA Codon -> Ribosome Translation -> Amino Acid Chain
    # ------------------------------------------------------------------
    else:
        codons = [
            ("AUG", "Met", "Start", (56, 189, 248)),
            ("GCC", "Ala", "Axit amin", (52, 211, 153)),
            ("GGU", "Gly", "Axit amin", (168, 85, 247)),
            ("UAA", "STOP", "Kết thúc", (244, 63, 94)),
        ]
        active_idx = min(len(codons) - 1, int(t_norm * len(codons)))

        # Top Amino Acid Protein Chain growing left -> right
        chain_y = y0 + 178
        gap = 20
        box_w = int((sw - pad * 2 - gap * (len(codons) - 1)) / len(codons))
        prev_center = None
        for i, (cod, aa, role, col) in enumerate(codons):
            bx = x0 + pad + i * (box_w + gap)
            cx_i = bx + box_w // 2
            built = i <= active_idx
            if prev_center is not None and built:
                draw.line([prev_center, (cx_i, chain_y)], fill=(148, 163, 184), width=5)
            if built:
                rad = 44 if i == active_idx else 36
                draw.ellipse([cx_i - rad - 6, chain_y - rad - 6, cx_i + rad + 6, chain_y + rad + 6], outline=col, width=3)
                draw.ellipse([cx_i - rad, chain_y - rad, cx_i + rad, chain_y + rad], fill=col)
                ab = draw.textbbox((0, 0), aa, font=fonts["bold_sm"])
                draw.text((cx_i - (ab[2] - ab[0]) // 2, chain_y - 16), aa, font=fonts["bold_sm"], fill=(2, 6, 23))
            else:
                draw.ellipse([cx_i - 30, chain_y - 30, cx_i + 30, chain_y + 30], fill=(15, 23, 42), outline=(51, 65, 85), width=2)
            prev_center = (cx_i, chain_y)

        draw.text((x0 + pad, y0 + 82), "CHUỖI AXIT AMIN (PROTEIN) ĐANG HÌNH THÀNH:", font=fonts["mono_xs"], fill=(110, 231, 183))

        # mRNA Codon boxes + sliding Ribosome scanner frame
        mrna_y = y0 + 360
        box_h = 112
        for i, (cod, aa, role, col) in enumerate(codons):
            bx = x0 + pad + i * (box_w + gap)
            is_cur = i == active_idx
            bg = (16, 40, 64) if is_cur else (15, 23, 42)
            rim = (250, 204, 21) if is_cur else (col if i < active_idx else (51, 65, 85))
            if is_cur:
                draw.rounded_rectangle([bx - 6, mrna_y - 6, bx + box_w + 6, mrna_y + box_h + 6], radius=22, outline=(250, 204, 21), width=4)
                # Connector arrow upward from Ribosome -> Amino Acid
                cx_i = bx + box_w // 2
                draw.line([(cx_i, mrna_y - 12), (cx_i, chain_y + 52)], fill=(250, 204, 21), width=4)
            draw.rounded_rectangle([bx, mrna_y, bx + box_w, mrna_y + box_h], radius=16, fill=bg, outline=rim, width=3)
            cb = draw.textbbox((0, 0), cod, font=fonts["bold_md"])
            draw.text((bx + (box_w - (cb[2] - cb[0])) // 2, mrna_y + 18), cod, font=fonts["bold_md"], fill=(250, 204, 21) if is_cur else (248, 250, 252))
            rb = draw.textbbox((0, 0), role, font=fonts["mono_xs"])
            draw.text((bx + (box_w - (rb[2] - rb[0])) // 2, mrna_y + 70), role, font=fonts["mono_xs"], fill=col)

        draw.text((x0 + pad, mrna_y - 36), "MẠCH mRNA  (Đọc từng bộ 3 nucleotide = 1 Codon):", font=fonts["mono_xs"], fill=(125, 211, 252))

        cur_cod, cur_aa, _, _ = codons[active_idx]
        fbox = [x0 + pad, y1 - 108, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(52, 211, 153), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), f"RIBOSOME ĐANG DỊCH:  {cur_cod}  ->  {cur_aa}  (Met-Ala-Gly-STOP)", font=fonts["bold_sm"], fill=(52, 211, 153))
        draw.text((fbox[0] + 22, fbox[1] + 50), "DNA -> mRNA -> Axit amin -> Protein: Luồng thông tin của sự sống!", font=fonts["mono_xs"], fill=(148, 163, 184))


def draw_calculus_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct, richly animated 30fps Calculus scenes with strict Pillow safe bounds."""
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36

    stage_titles = [
        "CẢNH 1  |  CÁT TUYẾN XOAY THÀNH TIẾP TUYẾN (dx -> 0)",
        "CẢNH 2  |  ĐỘ DỐC TỨC THỜI  f'(x) = 2x  THEO TỪNG ĐIỂM",
        "CẢNH 3  |  TÍCH PHÂN RIEMANN  ->  DIỆN TÍCH [0..3] = 9.00",
    ]
    draw.text(
        (x0 + pad, y0 + 22),
        stage_titles[min(scene_idx, len(stage_titles) - 1)],
        font=fonts["mono_sm"],
        fill=accent,
    )

    ax0, ay0 = x0 + pad + 26, y0 + 86
    ax1, ay1 = x1 - pad - 14, y1 - 142
    gw = max(60, ax1 - ax0)
    gh = max(60, ay1 - ay0)

    def to_px(xv: float, yv: float) -> Tuple[int, int]:
        px = int(ax0 + (xv / 3.25) * gw)
        py = int(ay1 - (yv / 10.4) * gh)
        return (px, py)

    # Coordinate grid + axes
    for gx_v in (1.0, 2.0, 3.0):
        gx_p, _ = to_px(gx_v, 0)
        draw.line([(gx_p, ay0), (gx_p, ay1)], fill=(26, 38, 66), width=1)
        draw.text((gx_p - 6, ay1 + 8), f"{int(gx_v)}", font=fonts["mono_xs"], fill=(148, 163, 184))
    for gy_v in (2.0, 4.0, 6.0, 8.0, 10.0):
        _, gy_p = to_px(0, gy_v)
        draw.line([(ax0, gy_p), (ax1, gy_p)], fill=(26, 38, 66), width=1)
        draw.text((ax0 - 30, gy_p - 10), f"{int(gy_v)}", font=fonts["mono_xs"], fill=(148, 163, 184))

    draw.line([(ax0, ay1), (ax1, ay1)], fill=(148, 163, 184), width=3)
    draw.line([(ax0, ay0), (ax0, ay1)], fill=(148, 163, 184), width=3)
    draw.text((ax1 - 16, ay1 + 8), "x", font=fonts["mono_xs"], fill=(226, 232, 240))
    draw.text((ax0 - 24, ay0 - 6), "y", font=fonts["mono_xs"], fill=(226, 232, 240))

    curve_pts = [to_px(k * 0.05, (k * 0.05) ** 2) for k in range(65)]

    # ------------------------------------------------------------------
    # SCENE 0: Secant line rotating smoothly into Tangent line (dx -> 0)
    # ------------------------------------------------------------------
    if scene_idx == 0:
        draw.line(curve_pts, fill=(56, 189, 248), width=6)

        x_base = 1.5
        y_base = x_base * x_base
        # Smoothly shrink dx -> 0.02 and breathe gently at the end
        shrink = ease_in_out_cubic(min(1.0, t_norm * 1.15))
        dx = lerp(1.30, 0.02, shrink)
        x_q = x_base + dx
        y_q = x_q * x_q
        slope = (y_q - y_base) / max(0.001, dx)

        p0 = to_px(x_base, y_base)
        pq = to_px(x_q, y_q)
        p_corner = to_px(x_q, y_base)

        # Animated dx / dy right-triangle legs
        if dx > 0.08:
            draw.line([p0, p_corner], fill=(251, 191, 36), width=3)
            draw.line([p_corner, pq], fill=(52, 211, 153), width=3)
            draw.text(((p0[0] + p_corner[0]) // 2 - 22, p_corner[1] + 8), f"dx={dx:.2f}", font=fonts["mono_xs"], fill=(251, 191, 36))

        # Extended Secant/Tangent beam clipped to plot bounds
        lx0, lx1 = 0.2, 3.1
        ly0 = max(-0.2, min(10.2, y_base + slope * (lx0 - x_base)))
        ly1 = max(-0.2, min(10.2, y_base + slope * (lx1 - x_base)))
        beam_col = (52, 211, 153) if dx < 0.08 else (244, 63, 94)
        draw.line([to_px(lx0, ly0), to_px(lx1, ly1)], fill=beam_col, width=5)

        # Glowing P & Q dots
        pulse = int(4 + 4 * math.sin(t * 7.0))
        draw.ellipse([p0[0] - 13 - pulse, p0[1] - 13 - pulse, p0[0] + 13 + pulse, p0[1] + 13 + pulse], outline=(250, 204, 21), width=2)
        draw.ellipse([p0[0] - 11, p0[1] - 11, p0[0] + 11, p0[1] + 11], fill=(250, 204, 21))
        if dx > 0.05:
            draw.ellipse([pq[0] - 9, pq[1] - 9, pq[0] + 9, pq[1] + 9], fill=(244, 63, 94), outline=(255, 255, 255), width=2)

        # Top-left live badge (auto-sized so text never overflows)
        badge0_txt = f"f(x) = x^2  |  dx = {dx:.2f}"
        b0w = draw.textbbox((0, 0), badge0_txt, font=fonts["mono_sm"])[2]
        draw.rounded_rectangle([ax0 + 14, ay0 + 10, ax0 + 42 + b0w, ay0 + 54], radius=12, fill=(15, 23, 46), outline=beam_col, width=2)
        draw.text((ax0 + 28, ay0 + 20), badge0_txt, font=fonts["mono_sm"], fill=(250, 204, 21))

        # Bottom summary card
        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=beam_col, width=2)
        status = "TIẾP TUYẾN CHUẨN!" if dx < 0.08 else "ĐANG ÉP dx -> 0..."
        draw.text((fbox[0] + 22, fbox[1] + 14), f"Hệ số góc cát tuyến = {slope:.2f}  ->  f'(1.5) = 3.00", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((fbox[0] + 22, fbox[1] + 50), f"P(1.5, 2.25)  |  {status}", font=fonts["mono_xs"], fill=(110, 231, 183) if dx < 0.08 else (248, 113, 113))

    # ------------------------------------------------------------------
    # SCENE 1: Moving instantaneous tangent & live derivative f'(x) = 2x
    # ------------------------------------------------------------------
    elif scene_idx == 1:
        # Also plot derivative line y = 2x as dashed/glowing violet line for visual comparison
        deriv_pts = [to_px(k * 0.05, 2.0 * (k * 0.05)) for k in range(65)]
        draw.line(deriv_pts, fill=(168, 85, 247), width=4)
        draw.line(curve_pts, fill=(56, 189, 248), width=6)

        # Glide x smoothly from 0.4 -> 2.7 and settle right at x = 1.50 in final 28%
        if t_norm < 0.72:
            x_cur = lerp(0.35, 2.75, ease_in_out_cubic(t_norm / 0.72))
        else:
            x_cur = lerp(2.75, 1.50, ease_out_cubic((t_norm - 0.72) / 0.28))
        y_cur = x_cur * x_cur
        slope = 2.0 * x_cur

        pt = to_px(x_cur, y_cur)
        pt_d = to_px(x_cur, slope)
        pt_x = to_px(x_cur, 0)

        # Vertical drop line linking x -> f'(x) -> f(x)
        draw.line([pt_x, pt], fill=(71, 85, 105), width=2)

        # Local glowing tangent segment around x_cur
        span = 0.75
        lx0, lx1 = max(0.05, x_cur - span), min(3.15, x_cur + span)
        ly0 = max(0.0, min(10.2, y_cur + slope * (lx0 - x_cur)))
        ly1 = max(0.0, min(10.2, y_cur + slope * (lx1 - x_cur)))
        is_target = abs(x_cur - 1.5) < 0.09
        t_col = (52, 211, 153) if is_target else (251, 191, 36)
        draw.line([to_px(lx0, ly0), to_px(lx1, ly1)], fill=t_col, width=6)

        pulse = int(4 + 4 * math.sin(t * 8.0))
        draw.ellipse([pt[0] - 13 - pulse, pt[1] - 13 - pulse, pt[0] + 13 + pulse, pt[1] + 13 + pulse], outline=t_col, width=3)
        draw.ellipse([pt[0] - 11, pt[1] - 11, pt[0] + 11, pt[1] + 11], fill=(250, 204, 21))
        draw.ellipse([pt_d[0] - 9, pt_d[1] - 9, pt_d[0] + 9, pt_d[1] + 9], fill=(192, 132, 252), outline=(255, 255, 255), width=2)

        # Legend pills top-left
        draw.rounded_rectangle([ax0 + 14, ay0 + 10, ax0 + 270, ay0 + 48], radius=10, fill=(12, 34, 64), outline=(56, 189, 248), width=2)
        draw.text((ax0 + 26, ay0 + 18), "Đường cong  f(x) = x^2", font=fonts["mono_xs"], fill=(125, 211, 252))
        draw.rounded_rectangle([ax0 + 14, ay0 + 56, ax0 + 270, ay0 + 94], radius=10, fill=(38, 18, 68), outline=(168, 85, 247), width=2)
        draw.text((ax0 + 26, ay0 + 64), "Đạo hàm     f'(x) = 2x", font=fonts["mono_xs"], fill=(216, 180, 254))

        # Bottom live derivative readout
        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=t_col, width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), f"Tại x = {x_cur:.2f}  ->  Độ dốc f'(x) = {slope:.2f}", font=fonts["bold_sm"], fill=(250, 204, 21))
        draw.text((fbox[0] + 22, fbox[1] + 50), f"f({x_cur:.2f}) = {y_cur:.2f}  |  x = 1.50 => f'(1.50) = 3.00", font=fonts["mono_xs"], fill=(110, 231, 183) if is_target else (148, 163, 184))

    # ------------------------------------------------------------------
    # SCENE 2+: Riemann Integral rectangles multiplying -> Area = 9.00
    # ------------------------------------------------------------------
    else:
        # Dynamically refine subdivision count n = 6 -> 12 -> 24 -> 36!
        if t_norm < 0.28:
            n_bars = 6
        elif t_norm < 0.55:
            n_bars = 12
        elif t_norm < 0.80:
            n_bars = 24
        else:
            n_bars = 36

        sweep = min(1.0, ease_out_cubic(min(1.0, t_norm * 1.35)))
        fill_x = 3.0 * sweep
        dx_bar = 3.0 / n_bars
        riemann_area = 0.0

        for k in range(n_bars):
            x_left = k * dx_bar
            x_right = (k + 1) * dx_bar
            x_mid = (x_left + x_right) * 0.5
            if x_left >= fill_x:
                break
            h_val = x_mid * x_mid
            riemann_area += h_val * dx_bar
            bx0, by0 = to_px(x_left, h_val)
            bx1, _ = to_px(x_right, 0)
            rx0 = bx0 + 1
            rx1 = bx1 - 1
            ry0 = min(by0, ay1 - 3)
            ry1 = ay1 - 2
            # Strict Pillow 12 safe bounds: x1 >= x0 and y1 >= y0
            if rx1 > rx0 and ry1 > ry0 and h_val > 0.02:
                bar_fill = lerp_rgb((14, 116, 144), (16, 185, 129), k / max(1, n_bars - 1))
                draw.rectangle([rx0, ry0, rx1, ry1], fill=bar_fill, outline=(52, 211, 153), width=1)

        draw.line(curve_pts, fill=(56, 189, 248), width=6)

        # Leading sweep cursor on curve
        cur_pt = to_px(fill_x, fill_x * fill_x)
        draw.line([(cur_pt[0], ay1), cur_pt], fill=(250, 204, 21), width=3)
        draw.ellipse([cur_pt[0] - 10, cur_pt[1] - 10, cur_pt[0] + 10, cur_pt[1] + 10], fill=(250, 204, 21))

        # Top-left Riemann badge (auto-sized so text never overflows)
        badge2_txt = f"Chia {n_bars} dải mảnh  |  x in [0, {fill_x:.2f}]"
        b2w = draw.textbbox((0, 0), badge2_txt, font=fonts["mono_sm"])[2]
        draw.rounded_rectangle([ax0 + 14, ay0 + 10, min(ax1 - 10, ax0 + 42 + b2w), ay0 + 54], radius=12, fill=(8, 42, 38), outline=(52, 211, 153), width=2)
        draw.text((ax0 + 28, ay0 + 20), badge2_txt, font=fonts["mono_sm"], fill=(110, 231, 183))

        # Bottom exact area readout
        fbox = [x0 + pad, y1 - 110, x1 - pad, y1 - 24]
        draw.rounded_rectangle(fbox, radius=18, fill=(15, 23, 46), outline=(52, 211, 153), width=2)
        draw.text((fbox[0] + 22, fbox[1] + 14), f"Diện tích [0..3] x^2 dx  =  {min(9.00, riemann_area):.2f}  ->  9.00", font=fonts["bold_sm"], fill=(52, 211, 153))
        draw.text((fbox[0] + 22, fbox[1] + 50), "Càng nhiều dải mảnh -> Tổng Riemann tiến sát tích phân chính xác!", font=fonts["mono_xs"], fill=(148, 163, 184))


def draw_astar_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps A* Pathfinding stages: Heuristic Wave -> Open/Closed Avoidance -> Optimal Path."""
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 36

    stage_titles = [
        "CẢNH 1  |  HÀM CHI PHÍ A*:  f(n) = g(n) + h(n) (MANHATTAN)",
        "CẢNH 2  |  MỞ RỘNG TẬP OPEN / CLOSED & NÉ VẬT CẢN",
        "CẢNH 3  |  TRUY VẾT ĐƯỜNG ĐI NGẮN NHẤT TỐI ƯU S -> G!",
    ]
    draw.text(
        (x0 + pad, y0 + 22),
        stage_titles[min(scene_idx, len(stage_titles) - 1)],
        font=fonts["mono_sm"],
        fill=accent,
    )

    cols, rows = 8, 6
    gap = 10
    grid_top = y0 + 78
    cell = min(int((sw - pad * 2 - gap * (cols - 1)) / cols), int((sh - 190 - gap * (rows - 1)) / rows))
    gw = cols * cell + (cols - 1) * gap
    gx0 = x0 + (sw - gw) // 2

    walls = {(2, 0), (2, 1), (2, 2), (2, 3), (5, 2), (5, 3), (5, 4), (5, 5)}
    path = [(0, 0), (0, 1), (0, 2), (0, 3), (0, 4), (1, 4), (2, 4), (3, 4), (3, 3), (3, 2), (3, 1), (4, 1), (5, 1), (6, 1), (6, 2), (6, 3), (6, 4), (6, 5), (7, 5)]
    path_idx = {p: i for i, p in enumerate(path)}

    wave_r = (t_norm * 10.0) if scene_idx == 0 else ((4.0 + t_norm * 11.0) if scene_idx == 1 else 15.0)
    path_lim = -1 if scene_idx == 0 else (int(t_norm * 6) if scene_idx == 1 else int(ease_out_cubic(t_norm) * len(path)))

    for r in range(rows):
        for c in range(cols):
            cx = gx0 + c * (cell + gap)
            cy = grid_top + r * (cell + gap)
            dist = c + r
            if (c, r) == (0, 0):
                col = (34, 211, 238)
            elif (c, r) == (7, 5):
                col = (16, 185, 129)
            elif (c, r) in walls:
                col = (239, 68, 68)
            elif (c, r) in path_idx and path_idx[(c, r)] <= path_lim:
                col = (251, 191, 36)
            elif dist <= wave_r:
                col = (56, 78, 128) if (scene_idx == 1 and abs(dist - wave_r) < 1.3) else (14, 74, 110)
            else:
                col = (22, 33, 56)
            draw.rounded_rectangle([cx, cy, cx + cell, cy + cell], radius=12, fill=col)

            # Cell labels: S, G, or live f(n) heuristic cost in Scene 0
            if (c, r) == (0, 0):
                draw.text((cx + cell // 2 - 8, cy + cell // 2 - 14), "S", font=fonts["bold_sm"], fill=(2, 6, 23))
            elif (c, r) == (7, 5):
                draw.text((cx + cell // 2 - 10, cy + cell // 2 - 14), "G", font=fonts["bold_sm"], fill=(2, 6, 23))
            elif scene_idx == 0 and (c, r) not in walls and dist <= wave_r:
                f_cost = dist + abs(7 - c) + abs(5 - r)
                draw.text((cx + cell // 2 - 12, cy + cell // 2 - 10), f"{f_cost}", font=fonts["mono_xs"], fill=(186, 230, 253))

    # Glowing moving beacon on the optimal path in Scene 2+
    if scene_idx >= 2 and path_lim >= 0:
        cur_p = path[min(len(path) - 1, path_lim)]
        bx = gx0 + cur_p[0] * (cell + gap) + cell // 2
        by = grid_top + cur_p[1] * (cell + gap) + cell // 2
        draw.ellipse([bx - 16, by - 16, bx + 16, by + 16], fill=(254, 240, 138), outline=(245, 158, 11), width=4)

    foot_msg = (
        "g(n): khoảng cách đã đi   |   h(n): ước lượng tới đích G(7,5)"
        if scene_idx == 0
        else (
            "Ưu tiên mở rộng ô có f(n) nhỏ nhất -> Tự vòng qua tường đỏ!"
            if scene_idx == 1
            else "ĐƯỜNG ĐI NGẮN NHẤT: 18 BƯỚC  —  TỐI ƯU 100% TRONG ~1ms!"
        )
    )
    draw.text((x0 + pad, y1 - 68), foot_msg, font=fonts["mono_sm"], fill=(52, 211, 153) if scene_idx >= 2 else (251, 191, 36))


# ---------------------------------------------------------------------------
# NATURAL KEYWORD-EMPHASIZED TIKTOK CAPTIONS (NO jarring yellow box on filler words!)
# ---------------------------------------------------------------------------
_CAPTION_COMPOUND_HEADS = frozenset({
    "lông", "bi", "chân", "mặt", "cùng", "quán", "trọng", "không", "phi",
    "chim", "khối", "gia", "tỷ", "tỉ", "vật", "lực", "định", "nguyên",
    "hành", "rơi", "chạm", "thả", "buồng", "áp", "nhiệt", "năng", "mạng",
})


def _balanced_caption_wrap(draw, text, font, max_w, max_lines):
    """Wrap chunk trọn cụm: cân 2-3 dòng, phạt tách cụm ghép tiếng Việt
    (lông|vũ, bi|sắt, chân|không...) và dòng mồ côi 1 từ. None nếu không vừa."""
    words = " ".join(str(text or "").split()).split()
    if not words:
        return []
    def width(s):
        bb = draw.textbbox((0, 0), s, font=font)
        return bb[2] - bb[0]
    if width(" ".join(words)) <= max_w:
        return [" ".join(words)]
    if max_lines < 2 or len(words) < 2:
        return None
    def penalty(left_words):
        last = left_words[-1].lower().strip(",.;:!?()—-")
        return 720 if last in _CAPTION_COMPOUND_HEADS else 0
    best, best_score = None, None
    if max_lines >= 2:
        for i in range(1, len(words)):
            l1, l2 = " ".join(words[:i]), " ".join(words[i:])
            w1, w2 = width(l1), width(l2)
            if w1 > max_w or w2 > max_w:
                continue
            score = abs(w1 - w2) + penalty(words[:i])
            if len(words[i:]) == 1 or i == 1:
                score += 180  # tránh dòng mồ côi
            if best_score is None or score < best_score:
                best, best_score = [l1, l2], score
    if best is not None:
        return best
    if max_lines >= 3 and len(words) >= 3:
        for i in range(1, len(words) - 1):
            l1 = " ".join(words[:i])
            if width(l1) > max_w:
                break
            for j in range(i + 1, len(words)):
                l2, l3 = " ".join(words[i:j]), " ".join(words[j:])
                ws = [width(l1), width(l2), width(l3)]
                if max(ws) > max_w:
                    continue
                score = (max(ws) - min(ws) + penalty(words[:i])
                         + penalty(words[i:j]))
                if best_score is None or score < best_score:
                    best, best_score = [l1, l2, l3], score
    return best


# Spec caption đáy làn 10 vòng 106 (buildBottomCaptionSpec): bậc font
# 56/52/48/44/40 trên canvas 1080, tối đa 2 dòng, hộp co sát chữ
# padding {x:28, y:14} căn giữa neo đáy safeRect, sàn font 40px.
CAPTION_FONT_STEPS = (56, 52, 48, 44, 40)
CAPTION_PADDING_X = 28
CAPTION_PADDING_Y = 14
CAPTION_FONT_FLOOR = 40
# Vòng 107: rect caption beauty khớp safeRect TikTok của spec —
# rộng tối đa 856, cao 220 (2 dòng font trần 56 vừa), căn giữa.
CAPTION_RECT_MAX_W = 856
CAPTION_RECT_H = 220


def caption_rect(canvas_w, cap_top, cap_h, scale=1.0):
    """Rect caption căn giữa, bề rộng kẹp safeRect 856 (scale canvas)."""
    rect_w = min(int(canvas_w), max(80, round(CAPTION_RECT_MAX_W * scale)))
    x0 = (int(canvas_w) - rect_w) // 2
    return (x0, int(cap_top), x0 + rect_w, int(cap_top) + int(cap_h))


def caption_min_readable_sec(text):
    """Giây tối thiểu đọc kịp caption (spec vòng 106): sàn 1s,
    ~17 ký tự/giây và ~3,5 từ/giây, lấy max."""
    clean = " ".join(str(text or "").split()).strip()
    if not clean:
        return 0.0
    return max(1.0, len(clean) / 17.0, len(clean.split()) / 3.5)


def select_caption_cue(cues, t_local, fallback="", payoff_reached=False):
    """Chọn cue caption tại t_local (giây trong scene): (text, progress).

    Cue hiện tối thiểu caption_min_readable_sec: cue kế đến sớm hơn
    mốc đọc kịp của cue trước thì giữ cue trước, trừ khi đã tới payoff
    gate (payoff_reached) và cue chứa t_local đã bắt đầu — lúc đó
    chuyển ngay để không che payoff. Progress tính trên cửa sổ hiện
    thật (kéo dài tới mốc đọc kịp khi bị giữ)."""
    norm = []
    for c in cues or []:
        try:
            cs, ce = float(c["startSec"]), float(c["endSec"])
        except Exception:
            continue
        if ce > cs:
            norm.append((cs, ce, c))
    norm.sort(key=lambda item: item[0])
    containing = None
    for cs, ce, c in norm:
        if cs <= t_local < ce:
            containing = (cs, ce, c)
    chosen = containing
    for cs, ce, c in norm:
        if cs > t_local:
            break
        hold_until = cs + caption_min_readable_sec(
            clean_caption_text(c.get("text"), fallback))
        if ce <= t_local < hold_until:
            # Cue trước chưa đọc kịp mà cue kế đã tới: giữ, trừ payoff.
            if payoff_reached and containing is not None:
                break
            chosen = (cs, max(ce, hold_until), c)
    if chosen is None:
        return fallback, None
    cs, ce, c = chosen
    prog = max(0.0, min(1.0, (t_local - cs) / max(0.1, ce - cs)))
    return clean_caption_text(c.get("text"), fallback), prog


def layout_caption_chunk(draw, text, rect, font):
    """Layout caption đáy theo spec vòng 106: (lines, font, boxes).

    Bậc font 56→40 (scale theo font caption gốc 46px ở canvas 1080),
    wrap cân bằng tối đa 2 dòng, không co dưới sàn 40 — câu dài xuống
    thêm dòng ở sàn thay vì chữ nhỏ/cắt cụt. Hộp chữ căn giữa ngang,
    neo đáy rect: đáy dòng cuối cách đáy rect đúng padding y=14,
    hai bên chừa padding x=28 để pill co sát chữ. Không chồng dòng.
    """
    x0, y0, x1, y1 = rect
    cw, ch = x1 - x0, y1 - y0
    clean = " ".join(str(text or "").split()).strip()
    if not clean:
        return [], font, []
    scale = max(0.5, font.size / 46.0)
    pad_x = max(1, round(CAPTION_PADDING_X * scale))
    pad_y = max(1, round(CAPTION_PADDING_Y * scale))
    max_w = max(80, cw - pad_x * 2)
    steps = [max(1, round(s * scale)) for s in CAPTION_FONT_STEPS]
    def _splits_compound(lines):
        return any(
            ln.split()[-1].lower().strip(",.;:!?()—-") in _CAPTION_COMPOUND_HEADS
            for ln in lines[:-1] if ln.split())
    chosen = None
    _fallback = None
    for size in steps:
        fnt = load_font(BOLD_FONTS, size)
        lines = _balanced_caption_wrap(draw, clean, fnt, max_w, 2)
        if lines and len(lines) * round(size * 1.18) + pad_y * 2 <= ch:
            if not _splits_compound(lines):
                chosen = (lines, fnt)
                break
            if _fallback is None:
                _fallback = (lines, fnt)
            elif size <= _fallback[1].size - 8:
                break
    if chosen is None:
        chosen = _fallback
    if chosen is None:
        # Tràn 2 dòng ở sàn 40: xuống thêm dòng ở sàn, trọn chữ,
        # pill neo đáy mọc lên trên thay vì co font dưới sàn.
        size = steps[-1]
        fnt = load_font(BOLD_FONTS, size)
        lines = _balanced_caption_wrap(draw, clean, fnt, max_w, 3)
        if not lines:
            lines = _balanced_caption_wrap(draw, clean, fnt, max_w, 4)
        if not lines:  # từ đơn siêu dài: giữ trọn một dòng ở sàn
            lines = [clean]
        chosen = (lines, fnt)
    lines, cap_font = chosen
    line_h = round(cap_font.size * 1.18)
    # Neo đáy: đáy hộp dòng cuối = y1 - pad_y. Bbox thật của dòng có
    # thể thấp hơn line_h (chữ không dấu dưới), nên căn theo bbox.
    boxes = []
    bottom = y1 - pad_y
    for li in range(len(lines) - 1, -1, -1):
        line = lines[li]
        bb = draw.textbbox((0, 0), line, font=cap_font)
        lw, lh = bb[2] - bb[0], bb[3] - bb[1]
        bx0 = x0 + (cw - lw) // 2
        bx0 = max(x0 + pad_x, min(bx0, x1 - pad_x - lw))
        by1 = bottom - (len(lines) - 1 - li) * line_h
        boxes.append((bx0, by1 - lh, bx0 + lw, by1))
    boxes.reverse()
    return lines, cap_font, boxes
def draw_natural_viral_caption(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    text: str,
    cue_progress: float,
    accent: Tuple[int, int, int],
    font: ImageFont.FreeTypeFont,
    light: bool = False,
) -> None:
    x0, y0, x1, y1 = rect
    text = clean_caption_text(text, "")
    if not text:
        return  # spec vòng 106: caption trống -> box 0, không hộp trống
    _record_drawn_text(text)
    lines, cap_font, boxes = layout_caption_chunk(draw, text, rect, font)
    if not boxes:
        return
    # Pill co sát chữ theo spec vòng 106: padding {x:28, y:14} (scale
    # theo font gốc), căn giữa ngang, neo đáy rect — độ đầy cao,
    # không hộp trống như feedback v3, cả nền sáng lẫn tối.
    _scale = max(0.5, font.size / 46.0)
    _pad_x = max(1, round(CAPTION_PADDING_X * _scale))
    _pad_y = max(1, round(CAPTION_PADDING_Y * _scale))
    px0 = max(x0, min(b[0] for b in boxes) - _pad_x)
    px1 = min(x1, max(b[2] for b in boxes) + _pad_x)
    py1 = y1
    py0 = min(b[1] for b in boxes) - _pad_y
    draw.rounded_rectangle([px0, py0, px1, py1], radius=30,
                           fill=(255, 255, 255) if light else (7, 11, 24),
                           outline=(125, 180, 220) if light else (51, 65, 85),
                           width=3 if light else 2)
    draw.rounded_rectangle([px0 + 30, py0, px1 - 30, py0 + 5], radius=2, fill=accent)
    # Vẽ trọn từng dòng một lần, căn giữa theo bbox thật: vẽ từng từ cộng
    # dồn bề rộng làm chữ chồng nhau (Tỷ lệ|Nhưng) và cắt trái khi lệch tâm.
    for line, (bx0, by0, bx1, _by1) in zip(lines, boxes):
        bb = draw.textbbox((0, 0), line, font=cap_font)
        if light:
            draw.text((bx0 - bb[0], by0 - bb[1]), line, font=cap_font,
                      fill=(15, 42, 74))
        else:
            draw_text_shadow(draw, (bx0 - bb[0], by0 - bb[1]), line,
                             cap_font, (250, 204, 21), offset=2)
        # Gạch nhấn từ khóa theo vị trí tiền tố thật trong dòng.
        words = tokenize_caption_line(line)
        for wi, w in enumerate(words):
            if not is_emphasis_word(w):
                continue
            prefix = " ".join(words[:wi])
            px = bx0 + (draw.textbbox((0, 0), prefix + " ", font=cap_font)[2]
                        if prefix else 0)
            ww = draw.textbbox((0, 0), w, font=cap_font)[2]
            draw.line([(px, _by1 + 5), (min(px + ww, bx1), _by1 + 5)],
                      fill=accent, width=3)
    # Smooth reading progress bar tucked cleanly along bottom inner edge of caption pill
    # Progress bar mảnh ở mép đáy pill, trong padding y=14 dưới chữ.
    bar_x0, bar_x1, bar_y = px0 + _pad_x, px1 - _pad_x, py1 - 7
    draw.rounded_rectangle([bar_x0, bar_y, bar_x1, bar_y + 4], radius=2, fill=(30, 41, 59))
    draw.rounded_rectangle([bar_x0, bar_y, bar_x0 + max(12, int((bar_x1 - bar_x0) * cue_progress)), bar_y + 4], radius=2, fill=accent)

def draw_chemistry_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
    orbital_mode: bool = False,
) -> None:
    """3 distinct 30fps Chemistry stages:
      - Default Chemistry: Bohr Atomic Model -> pH Scale 0..14 -> 2H2 + O2 -> 2H2O
      - Molecular/Atomic Orbital Mode:
          Scene 0: 1s spherical & 2p dumbbell atomic orbital probability clouds
          Scene 1: LCAO constructive σ bonding vs destructive σ* antibonding orbitals
          Scene 2: sp / sp² / sp³ orbital hybridization (CH4 tetrahedral 109.5°)
    """
    x0, y0, x1, y1 = rect
    w = x1 - x0
    h = y1 - y0
    stage = int(scene_idx) % 3
    cx = (x0 + x1) // 2
    cy = y0 + int(h * 0.50)

    if orbital_mode:
        if stage == 0:
            draw.text((x0 + 26, y0 + 20), "OBITAN NGUYÊN TỬ: 1s (CẦU) & 2p (QUẢ TẠ)", font=fonts["mono_sm"], fill=accent)
            # Left: 1s spherical quantum probability cloud
            sx = x0 + int(w * 0.28)
            pulse = 1.0 + 0.05 * math.sin(t * 2.6)
            for k, col in [(1.0, (14, 116, 144)), (0.76, (56, 189, 248)), (0.50, (125, 211, 252))]:
                rr = int(min(w, h) * 0.17 * k * pulse)
                draw.ellipse((sx - rr, cy - rr, sx + rr, cy + rr), outline=col, width=3)
            # Sample electron probability dots around 1s
            for i in range(18):
                ang = t * 1.1 + i * 2.39996
                rad = min(w, h) * 0.14 * (0.28 + 0.68 * ((i * 37) % 100) / 100.0)
                ex = int(sx + rad * math.cos(ang))
                ey = int(cy + rad * math.sin(ang))
                draw.ellipse((ex - 3, ey - 3, ex + 3, ey + 3), fill=(186, 230, 253))
            draw.ellipse((sx - 10, cy - 10, sx + 10, cy + 10), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
            draw.text((sx - 38, cy + int(min(w, h) * 0.21)), "Obitan 1s (+)", font=fonts["mono_xs"], fill=(56, 189, 248))

            # Right: 2p dumbbell lobes (+ and - wave phase) with nodal plane
            px = x0 + int(w * 0.72)
            lobe_r = int(min(w, h) * 0.135 * (1.0 + 0.04 * math.cos(t * 2.6)))
            offset = int(lobe_r * 1.06)
            # Nodal plane vertical dashed line
            for ny in range(cy - int(min(w, h) * 0.22), cy + int(min(w, h) * 0.22), 14):
                draw.line((px, ny, px, min(cy + int(min(w, h) * 0.22), ny + 7)), fill=(148, 163, 184), width=2)
            # Left lobe (+) cyan
            draw.ellipse((px - offset - lobe_r, cy - int(lobe_r * 0.85), px - offset + lobe_r, cy + int(lobe_r * 0.85)), fill=(14, 116, 144), outline=(56, 189, 248), width=3)
            draw.text((px - offset - 8, cy - 12), "+", font=fonts["mono_sm"], fill=(255, 255, 255))
            # Right lobe (-) violet
            draw.ellipse((px + offset - lobe_r, cy - int(lobe_r * 0.85), px + offset + lobe_r, cy + int(lobe_r * 0.85)), fill=(91, 33, 182), outline=(192, 132, 252), width=3)
            draw.text((px + offset - 6, cy - 12), "−", font=fonts["mono_sm"], fill=(255, 255, 255))
            draw.ellipse((px - 8, cy - 8, px + 8, cy + 8), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
            draw.text((px - 62, cy + int(min(w, h) * 0.21)), "Obitan 2p (mặt nút)", font=fonts["mono_xs"], fill=(192, 132, 252))
            draw.text((x0 + 26, y1 - 42), "Mật độ xác suất electron |ψ|² — KHÔNG phải quỹ đạo phẳng", font=fonts["mono_xs"], fill=(203, 213, 225))
            return

        if stage == 1:
            draw.text((x0 + 26, y0 + 20), "TỔ HỢP LCAO: LIÊN KẾT σ & PHẢN LIÊN KẾT σ*", font=fonts["mono_sm"], fill=(52, 211, 153))
            # Top band: Constructive overlap -> sigma bonding orbital
            y_bond = y0 + int(h * 0.34)
            sep = int(w * (0.14 - 0.03 * math.sin(t * 2.0)))
            cloud_rx = int(sep + w * 0.13)
            cloud_ry = int(h * 0.115)
            draw.ellipse((cx - cloud_rx, y_bond - cloud_ry, cx + cloud_rx, y_bond + cloud_ry), fill=(6, 95, 70), outline=(52, 211, 153), width=3)
            # High electron density core between nuclei
            draw.ellipse((cx - sep // 2 - 16, y_bond - cloud_ry // 2, cx + sep // 2 + 16, y_bond + cloud_ry // 2), fill=(16, 185, 129))
            for nx in (cx - sep, cx + sep):
                draw.ellipse((nx - 12, y_bond - 12, nx + 12, y_bond + 12), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
                draw.text((nx - 6, y_bond - 9), "+", font=fonts["mono_xs"], fill=(255, 255, 255))
            draw.text((x0 + 28, y_bond - cloud_ry - 24), "σ Liên kết (cùng pha: E thấp, bền vững)", font=fonts["mono_xs"], fill=(52, 211, 153))

            # Bottom band: Destructive overlap -> sigma* antibonding orbital with nodal plane
            y_anti = y0 + int(h * 0.67)
            sep_a = int(w * 0.15)
            lobe_w = int(w * 0.11)
            lobe_h = int(h * 0.095)
            # Nodal plane in center
            for ny in range(y_anti - lobe_h - 10, y_anti + lobe_h + 10, 12):
                draw.line((cx, ny, cx, min(y_anti + lobe_h + 10, ny + 6)), fill=(251, 191, 36), width=2)
            # Left lobe (+) pushed outward
            draw.ellipse((cx - sep_a - lobe_w, y_anti - lobe_h, cx - sep_a + lobe_w // 2, y_anti + lobe_h), fill=(14, 116, 144), outline=(56, 189, 248), width=3)
            # Right lobe (-) pushed outward
            draw.ellipse((cx + sep_a - lobe_w // 2, y_anti - lobe_h, cx + sep_a + lobe_w, y_anti + lobe_h), fill=(124, 45, 18), outline=(251, 146, 60), width=3)
            for nx in (cx - sep_a, cx + sep_a):
                draw.ellipse((nx - 12, y_anti - 12, nx + 12, y_anti + 12), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
            draw.text((x0 + 28, y_anti - lobe_h - 24), "σ* Phản liên kết (ngược pha: mặt nút giữa 2 hạt nhân)", font=fonts["mono_xs"], fill=(251, 146, 60))
            draw.text((x0 + 26, y1 - 42), "Bậc liên kết = (n_liên kết − n_phản liên kết) / 2", font=fonts["mono_xs"], fill=(203, 213, 225))
            return

        # Stage 2: sp / sp2 / sp3 Orbital Hybridization (CH4 tetrahedral 109.5°)
        draw.text((x0 + 26, y0 + 20), "LAI HÓA OBITAN: sp (180°) | sp² (120°) | sp³ (109.5°)", font=fonts["mono_sm"], fill=(167, 139, 250))
        rad_len = int(min(w, h) * 0.27)
        rot = t * 0.65
        # 4 tetrahedral vertices projected into 2D
        verts_3d = [
            (0.0, -1.0, 0.0),
            (0.9428, 0.3333, 0.0),
            (-0.4714, 0.3333, 0.8165),
            (-0.4714, 0.3333, -0.8165),
        ]
        projected = []
        for vx, vy, vz in verts_3d:
            rx = vx * math.cos(rot) - vz * math.sin(rot)
            rz = vx * math.sin(rot) + vz * math.cos(rot)
            px = int(cx + rx * rad_len)
            py = int(cy + vy * rad_len * 0.92 + rz * 16)
            projected.append((rz, px, py))
        projected.sort(key=lambda item: item[0])
        for rz, px, py in projected:
            col = (52, 211, 153) if rz >= 0 else (56, 189, 248)
            mid_x = int(cx + (px - cx) * 0.56)
            mid_y = int(cy + (py - cy) * 0.56)
            draw.line((cx, cy, px, py), fill=col, width=4)
            lobe_r = 22 if rz >= 0 else 17
            draw.ellipse((mid_x - lobe_r, mid_y - lobe_r, mid_x + lobe_r, mid_y + lobe_r), fill=(30, 58, 138), outline=col, width=3)
            draw.ellipse((px - 15, py - 15, px + 15, py + 15), fill=(14, 165, 233), outline=(255, 255, 255), width=2)
            draw.text((px - 6, py - 9), "H", font=fonts["mono_xs"], fill=(255, 255, 255))
        draw.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), fill=(244, 63, 94), outline=(255, 255, 255), width=3)
        draw.text((cx - 7, cy - 11), "C", font=fonts["mono_sm"], fill=(255, 255, 255))
        draw.text((x0 + 26, y1 - 42), "Metan CH₄: 4 obitan lai hóa sp³ tạo góc tứ diện 109.5°", font=fonts["mono_xs"], fill=(52, 211, 153))
        return

    if stage == 0:
        draw.text((x0 + 28, y0 + 22), "CẤU TẠO NGUYÊN TỬ BOHR (CARBON Z=6)", font=fonts["mono_sm"], fill=accent)
        r_inner = int(min(w, h) * 0.16)
        r_outer = int(min(w, h) * 0.30)
        for r_orb, col in [(r_inner, (56, 189, 248)), (r_outer, (167, 139, 250))]:
            draw.ellipse((cx - r_orb, cy - r_orb, cx + r_orb, cy + r_orb), outline=col, width=3)
        nuc_r = max(18, int(min(w, h) * 0.055))
        draw.ellipse((cx - nuc_r, cy - nuc_r, cx + nuc_r, cy + nuc_r), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
        draw.text((cx - 18, cy - 11), "6p+", font=fonts["mono_xs"], fill=(255, 255, 255))
        for i in range(2):
            ang = t * 2.4 + i * math.pi
            ex = int(cx + r_inner * math.cos(ang))
            ey = int(cy + r_inner * math.sin(ang))
            draw.ellipse((ex - 9, ey - 9, ex + 9, ey + 9), fill=(56, 189, 248), outline=(255, 255, 255), width=2)
        for i in range(4):
            ang = -t * 1.6 + i * (math.pi / 2.0)
            ex = int(cx + r_outer * math.cos(ang))
            ey = int(cy + r_outer * math.sin(ang))
            draw.ellipse((ex - 10, ey - 10, ex + 10, ey + 10), fill=(52, 211, 153), outline=(255, 255, 255), width=2)
        draw.text((x0 + 28, y1 - 44), "Lớp K: 2e-  |  Lớp L: 4e- hóa trị (tạo 4 liên kết)", font=fonts["mono_xs"], fill=(203, 213, 225))
        return

    if stage == 1:
        draw.text((x0 + 28, y0 + 22), "THANG ĐO pH (0 -> 14) & NỒNG ĐỘ [H+]", font=fonts["mono_sm"], fill=(251, 191, 36))
        bar_x0 = x0 + 34
        bar_x1 = x1 - 34
        bar_y0 = cy - 32
        bar_y1 = cy + 32
        seg_w = max(8, (bar_x1 - bar_x0) // 15)
        ph_colors = [
            (239, 68, 68), (249, 115, 22), (245, 158, 11), (234, 179, 8), (163, 230, 53),
            (74, 222, 128), (34, 197, 94), (16, 185, 129), (20, 184, 166), (6, 182, 212),
            (14, 165, 233), (59, 130, 246), (99, 102, 241), (139, 92, 246), (168, 85, 247),
        ]
        for i in range(15):
            sx = bar_x0 + i * seg_w
            draw.rounded_rectangle((sx, bar_y0, sx + seg_w - 3, bar_y1), radius=5, fill=ph_colors[i])
            if i % 2 == 0:
                draw.text((sx + 2, bar_y1 + 8), str(i), font=fonts["mono_xs"], fill=(203, 213, 225))
        ph_val = 1.5 + 11.5 * (0.5 + 0.5 * math.sin(t * 1.4))
        px = int(bar_x0 + (ph_val / 14.0) * (15 * seg_w))
        draw.polygon([(px, bar_y0 - 6), (px - 12, bar_y0 - 26), (px + 12, bar_y0 - 26)], fill=(255, 255, 255))
        kind = "AXIT MẠNH" if ph_val < 6.5 else ("TRUNG TÍNH" if ph_val <= 7.5 else "BAZƠ MẠNH")
        draw.text((x0 + 34, y0 + 78), f"pH = {ph_val:.1f}  ({kind})  |  pH = -log10[H+]", font=fonts["mono_sm"], fill=(255, 255, 255))
        draw.text((x0 + 34, y1 - 44), "Mỗi bậc pH thay đổi nồng độ ion H+ gấp 10 lần", font=fonts["mono_xs"], fill=(56, 189, 248))
        return

    draw.text((x0 + 28, y0 + 22), "PHẢN ỨNG HÓA HỌC CÂN BẰNG: 2H2 + O2 -> 2H2O", font=fonts["mono_sm"], fill=(52, 211, 153))
    prog = min(1.0, max(0.0, t_norm))
    left_x = int(x0 + w * (0.24 + 0.16 * prog))
    right_x = int(x0 + w * (0.76 - 0.16 * prog))
    if prog < 0.65:
        for dy in (-60, 60):
            draw.ellipse((left_x - 26, cy + dy - 18, left_x + 2, cy + dy + 10), fill=(56, 189, 248), outline=(255, 255, 255), width=2)
            draw.ellipse((left_x + 2, cy + dy - 18, left_x + 30, cy + dy + 10), fill=(56, 189, 248), outline=(255, 255, 255), width=2)
        draw.ellipse((right_x - 36, cy - 26, right_x + 4, cy + 14), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
        draw.ellipse((right_x + 4, cy - 26, right_x + 44, cy + 14), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
        draw.text((x0 + 34, y1 - 44), "4 nguyên tử H + 2 nguyên tử O đang va chạm...", font=fonts["mono_xs"], fill=(251, 191, 36))
    else:
        for dx in (-110, 110):
            mx = cx + dx
            draw.ellipse((mx - 24, cy - 24, mx + 24, cy + 24), fill=(244, 63, 94), outline=(255, 255, 255), width=2)
            draw.ellipse((mx - 54, cy + 10, mx - 24, cy + 40), fill=(56, 189, 248), outline=(255, 255, 255), width=2)
            draw.ellipse((mx + 24, cy + 10, mx + 54, cy + 40), fill=(56, 189, 248), outline=(255, 255, 255), width=2)
            draw.text((mx - 18, cy - 58), "H2O", font=fonts["mono_sm"], fill=(52, 211, 153))
        draw.text((x0 + 34, y1 - 44), "Bảo toàn khối lượng: 4H + 2O -> 2 phân tử H2O!", font=fonts["mono_xs"], fill=(52, 211, 153))


def draw_astronomy_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps Astronomy stages:
      - Scene 0: Animated Solar System inner planets orbiting glowing Sun
      - Scene 1: Kepler's 2nd Law elliptical orbit (perihelion fast vs aphelion slow)
      - Scene 2: Escape Velocity comparison (Moon vs Mars vs Earth vs Jupiter)
    """
    x0, y0, x1, y1 = rect
    w = x1 - x0
    h = y1 - y0
    stage = int(scene_idx) % 3
    cx = (x0 + x1) // 2
    cy = y0 + int(h * 0.52)

    if stage == 0:
        draw.text((x0 + 28, y0 + 22), "HỆ MẶT TRỜI: QUỸ ĐẠO HÀNH TINH VÒNG TRONG", font=fonts["mono_sm"], fill=(251, 191, 36))
        sun_r = max(20, int(min(w, h) * 0.06))
        draw.ellipse((cx - sun_r, cy - sun_r, cx + sun_r, cy + sun_r), fill=(251, 191, 36), outline=(255, 255, 255), width=2)
        planets = [
            ("Thủy", 0.13, 3.2, 7, (148, 163, 184)),
            ("Kim", 0.21, 2.2, 10, (251, 146, 60)),
            ("Trái Đất", 0.30, 1.5, 11, (56, 189, 248)),
            ("Sao Hỏa", 0.39, 1.0, 9, (244, 63, 94)),
        ]
        base = min(w, h)
        for name, rf, spd, pr, col in planets:
            r = int(base * rf)
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(51, 65, 85), width=2)
            ang = t * spd + rf * 10.0
            px = int(cx + r * math.cos(ang))
            py = int(cy + r * math.sin(ang))
            draw.ellipse((px - pr, py - pr, px + pr, py + pr), fill=col, outline=(255, 255, 255), width=2)
        draw.text((x0 + 28, y1 - 44), "Gần Mặt Trời quay càng nhanh: v = sqrt(GM/r)", font=fonts["mono_xs"], fill=(203, 213, 225))
        return

    if stage == 1:
        draw.text((x0 + 28, y0 + 22), "ĐỊNH LUẬT KEPLER II: QUỸ ĐẠO ELIP", font=fonts["mono_sm"], fill=(56, 189, 248))
        rx = int(w * 0.36)
        ry = int(h * 0.24)
        draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), outline=(148, 163, 184), width=3)
        fx = cx - int(rx * 0.45)
        draw.ellipse((fx - 18, cy - 18, fx + 18, cy + 18), fill=(251, 191, 36), outline=(255, 255, 255), width=2)
        ang = t * 1.6
        px = int(cx + rx * math.cos(ang))
        py = int(cy + ry * math.sin(ang))
        draw.line((fx, cy, px, py), fill=(56, 189, 248), width=3)
        draw.ellipse((px - 11, py - 11, px + 11, py + 11), fill=(52, 211, 153), outline=(255, 255, 255), width=2)
        dist_ratio = math.hypot(px - fx, py - cy) / max(1, rx)
        spd_lbl = "CẬN NHẬT (NHANH!)" if dist_ratio < 0.85 else "VIỄN NHẬT (CHẬM)"
        draw.text((x0 + 28, y1 - 44), f"Trạng thái: {spd_lbl} | Quét diện tích bằng nhau", font=fonts["mono_xs"], fill=(52, 211, 153))
        return

    draw.text((x0 + 28, y0 + 22), "VẬN TỐC THOÁT VŨ TRỤ (km/s)", font=fonts["mono_sm"], fill=(167, 139, 250))
    bodies = [
        ("Mặt Trăng", 2.4, (148, 163, 184)),
        ("Sao Hỏa", 5.0, (244, 63, 94)),
        ("Trái Đất", 11.2, (56, 189, 248)),
        ("Sao Mộc", 59.5, (251, 191, 36)),
    ]
    prog = min(1.0, 0.25 + t_norm * 0.85)
    max_bar_w = int(w * 0.54)
    start_y = y0 + 88
    step_y = max(56, (h - 150) // 4)
    for i, (label, vel, col) in enumerate(bodies):
        by = start_y + i * step_y
        bw = max(14, int((vel / 60.0) * max_bar_w * prog))
        draw.text((x0 + 28, by + 6), label, font=fonts["mono_sm"], fill=(226, 232, 240))
        bx = x0 + int(w * 0.30)
        draw.rounded_rectangle((bx, by, bx + bw, by + 34), radius=8, fill=col)
        draw.text((bx + bw + 10, by + 6), f"{vel:.1f} km/s", font=fonts["mono_xs"], fill=col)
    draw.text((x0 + 28, y1 - 44), "v_escape = sqrt(2GM/R) — Khối lượng càng lớn càng khó thoát", font=fonts["mono_xs"], fill=(203, 213, 225))


def draw_genetic_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps Genetic Algorithm stages:
      - Scene 0: Random Population Chromosome Matrix + Live Fitness Bars
      - Scene 1: Parent Selection, Crossover Split & Glowing Mutation Spark
      - Scene 2: Generation 1..40 Fitness Convergence Curve to Optimum
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 28
    stage = int(scene_idx) % 3

    if stage == 0:
        draw.text((x0 + pad, y0 + 22), "QUẦN THỂ GEN & ĐIỂM THÍCH NGHI (FITNESS)", font=fonts["mono_sm"], fill=accent)
        rows = 5
        row_h = max(46, (h - 140) // rows)
        base_fits = [0.42, 0.89, 0.61, 0.94, 0.35]
        scan_row = int((t * 2.8) % rows)
        bar_x0 = x1 - pad - 108
        bar_w = 92
        for r in range(rows):
            ry = y0 + 76 + r * row_h
            bob = int(5 * math.sin(t * 10.0 + r * 1.7)) if r == scan_row else 0
            fit = min(0.99, base_fits[r] + 0.08 * math.sin(t * 5.5 + r * 0.9))
            elite = fit >= 0.85
            draw.text((x0 + pad, ry + 8 + bob), f"ID#{r + 1}", font=fonts["mono_xs"], fill=(52, 211, 153) if elite else (148, 163, 184))
            # 8-bit chromosome boxes
            gx0 = x0 + pad + 72
            bit_w = max(24, min(42, (w - 290) // 8))
            for b in range(8):
                bit = (r * 7 + b * 3 + int(t * 6.5)) % 2 if not elite else ((r + b + int(t * 3)) % 2)
                bx = gx0 + b * (bit_w + 4)
                pulse = 1 if (r == scan_row and b == int((t * 11.0) % 8)) else 0
                col = (16, 185, 129) if (elite and bit == 1) else ((56, 189, 248) if bit == 1 else (30, 41, 59))
                by_off = bob + (3 if pulse else 0)
                draw.rounded_rectangle([bx, ry + 2 + by_off, bx + bit_w, ry + 34 + by_off], radius=6, fill=col, outline=(250, 204, 21) if pulse else col, width=3 if pulse else 1)
                draw.text((bx + bit_w // 2 - 5, ry + 8 + by_off), str(bit), font=fonts["mono_xs"], fill=(2, 6, 23) if bit == 1 else (148, 163, 184))
            # Live fitness meter (animated width)
            fill_w = max(4, int(bar_w * fit))
            draw.rounded_rectangle([bar_x0, ry + 10 + bob, bar_x0 + bar_w, ry + 28 + bob], radius=5, fill=(15, 23, 42), outline=(71, 85, 105), width=1)
            draw.rounded_rectangle([bar_x0, ry + 10 + bob, bar_x0 + fill_w, ry + 28 + bob], radius=5, fill=(52, 211, 153) if elite else (251, 191, 36))
            draw.text((bar_x0 - 44, ry + 8 + bob), f"{fit:.2f}", font=fonts["mono_xs"], fill=(52, 211, 153) if elite else (251, 191, 36))
        orb_x = int(lerp(x0 + pad + 40, x1 - pad - 40, (t * 0.85) % 1.0))
        orb_y = y0 + int(h * 0.12) + int(6 * math.sin(t * 13.0))
        draw.ellipse([orb_x - 10, orb_y - 10, orb_x + 10, orb_y + 10], fill=(56, 189, 248), outline=(255, 255, 255), width=2)
        draw.text((x0 + pad, y1 - 44), "Giữ lại cá thể ưu tú (Fit >= 0.85) để truyền gen sang đời sau!", font=fonts["mono_xs"], fill=(52, 211, 153))
        return

    if stage == 1:
        draw.text((x0 + pad, y0 + 22), "LAI GHÉP (CROSSOVER) & ĐỘT BIẾN (MUTATION)", font=fonts["mono_sm"], fill=(251, 191, 36))
        p1 = [1, 0, 1, 1, 0, 1, 0, 1]
        p2 = [0, 1, 0, 0, 1, 0, 1, 1]
        mut_idx = 5
        child = p1[:4] + p2[4:]
        if t_norm > 0.55:
            child[mut_idx] = 1 - child[mut_idx]
        bit_w = max(32, min(64, (w - pad * 2 - 140) // 8))
        gx0 = x0 + pad + 115
        rows_data = [
            ("CHA #2", p1, (56, 189, 248), y0 + int(h * 0.22)),
            ("MẸ  #4", p2, (167, 139, 250), y0 + int(h * 0.42)),
            ("CON MỚI", child, (52, 211, 153), y0 + int(h * 0.66)),
        ]
        for lbl, bits, col, ry in rows_data:
            draw.text((x0 + pad, ry + 12), lbl, font=fonts["mono_sm"], fill=col)
            for b, val in enumerate(bits):
                bx = gx0 + b * (bit_w + 6)
                is_mut = (lbl == "CON MỚI" and b == mut_idx and t_norm > 0.55)
                fill_c = (244, 63, 94) if is_mut else (col if val == 1 else (30, 41, 59))
                draw.rounded_rectangle([bx, ry, bx + bit_w, ry + 48], radius=10, fill=fill_c, outline=(255, 255, 255) if is_mut else col, width=3 if is_mut else 1)
                draw.text((bx + bit_w // 2 - 6, ry + 13), str(val), font=fonts["mono_sm"], fill=(255, 255, 255) if (is_mut or val == 0) else (2, 6, 23))
        split_x = gx0 + 4 * (bit_w + 6) - 3
        draw.line([(split_x, y0 + int(h * 0.18)), (split_x, y0 + int(h * 0.80))], fill=(251, 191, 36), width=3)
        draw.text((x0 + pad, y1 - 44), "Đột biến 1 bit đỏ giúp AI thoát khỏi cực trị cục bộ!", font=fonts["mono_xs"], fill=(244, 63, 94))
        return

    # Scene 2: Generation 1..40 Convergence Curve
    draw.text((x0 + pad, y0 + 22), "ĐƯỜNG CONG HỘI TỤ FITNESS (THẾ HỆ 1 -> 40)", font=fonts["mono_sm"], fill=(52, 211, 153))
    px0, py0, px1, py1 = x0 + pad + 26, y0 + 84, x1 - pad - 16, y1 - 88
    draw.line([(px0, py1), (px1, py1)], fill=(148, 163, 184), width=3)
    draw.line([(px0, py0), (px0, py1)], fill=(148, 163, 184), width=3)
    gens = max(2, int(2 + 38 * min(1.0, t_norm * 1.15)))
    pts = []
    for g in range(gens):
        frac = g / 39.0
        fit_val = 0.25 + 0.73 * (1.0 - math.exp(-frac * 4.2))
        cx = int(px0 + frac * (px1 - px0))
        cy = int(py1 - fit_val * (py1 - py0))
        pts.append((cx, cy))
    for i in range(len(pts) - 1):
        draw.line([pts[i], pts[i + 1]], fill=(52, 211, 153), width=5)
    lx, ly = pts[-1]
    draw.ellipse([lx - 9, ly - 9, lx + 9, ly + 9], fill=(250, 204, 21), outline=(255, 255, 255), width=2)
    cur_fit = 25 + int(73 * (1.0 - math.exp(-(gens / 39.0) * 4.2)))
    draw.text((x0 + pad, y1 - 44), f"Thế hệ #{gens}/40  |  Độ thích nghi đạt {cur_fit}% -> TỐI ƯU!", font=fonts["mono_xs"], fill=(52, 211, 153))


def draw_photosynthesis_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps Photosynthesis stages:
      - Scene 0: Sunlight Photons -> Chloroplast splitting H2O into ATP + rising O2 bubbles
      - Scene 1: Rotating Calvin Cycle fixing CO2 into Glucose (C6H12O6) rings
      - Scene 2: Balanced Solar Factory 6CO2 + 6H2O -> C6H12O6 + 6O2
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 28
    cx, cy = (x0 + x1) // 2, y0 + int(h * 0.52)
    stage = int(scene_idx) % 3

    if stage == 0:
        draw.text((x0 + pad, y0 + 22), "PHA SÁNG: QUANG NĂNG TÁCH NƯỚC H2O -> ATP + O2", font=fonts["mono_sm"], fill=(250, 204, 21))
        # Sun at top-left
        sx, sy = x0 + 88, y0 + 115
        draw.ellipse([sx - 34, sy - 34, sx + 34, sy + 34], fill=(250, 204, 21), outline=(255, 255, 255), width=2)
        # Chloroplast oval in center
        rx, ry = int(w * 0.24), int(h * 0.17)
        draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(6, 78, 59), outline=(52, 211, 153), width=4)
        draw.text((cx - 56, cy - 12), "LỤC LẠP", font=fonts["bold_sm"], fill=(167, 243, 208))
        # Animated photon rays from sun to chloroplast
        for i in range(3):
            p = (t * 0.9 + i * 0.33) % 1.0
            px = int(lerp(sx + 30, cx - rx // 2, p))
            py = int(lerp(sy + 20, cy - ry // 2, p))
            draw.ellipse([px - 8, py - 8, px + 8, py + 8], fill=(250, 204, 21))
        # Rising O2 bubbles on the right
        for i in range(4):
            bp = (t * 0.7 + i * 0.25) % 1.0
            bx = cx + rx + 42 + (i % 2) * 34
            by = int(lerp(cy + 40, y0 + 84, bp))
            draw.ellipse([bx - 16, by - 16, bx + 16, by + 16], fill=(56, 189, 248), outline=(255, 255, 255), width=2)
            draw.text((bx - 11, by - 9), "O2", font=fonts["mono_xs"], fill=(2, 6, 23))
        draw.text((x0 + pad, y1 - 44), "Ánh sáng kích thích diệp lục tách H2O, tạo ATP & giải phóng O2!", font=fonts["mono_xs"], fill=(52, 211, 153))
        return

    if stage == 1:
        draw.text((x0 + pad, y0 + 22), "CHU TRÌNH CALVIN: CỐ ĐỊNH CO2 -> ĐƯỜNG GLUCOSE", font=fonts["mono_sm"], fill=(52, 211, 153))
        r_cyc = int(min(w, h) * 0.24)
        draw.ellipse([cx - r_cyc, cy - r_cyc, cx + r_cyc, cy + r_cyc], outline=(52, 211, 153), width=5)
        draw.text((cx - 48, cy - 14), "CALVIN", font=fonts["bold_sm"], fill=(255, 255, 255))
        nodes = [("CO2", (148, 163, 184)), ("ATP", (250, 204, 21)), ("NADPH", (56, 189, 248)), ("C6H12O6", (52, 211, 153))]
        for i, (lbl, col) in enumerate(nodes):
            ang = t * 1.1 + i * (math.pi / 2.0)
            nx = int(cx + r_cyc * math.cos(ang))
            ny = int(cy + r_cyc * math.sin(ang))
            draw.rounded_rectangle([nx - 44, ny - 20, nx + 44, ny + 20], radius=10, fill=(15, 23, 42), outline=col, width=3)
            draw.text((nx - 32, ny - 10), lbl, font=fonts["mono_xs"], fill=col)
        draw.text((x0 + pad, y1 - 44), "Chu trình Calvin ghép 6 phân tử CO2 thành 1 phân tử đường Glucose!", font=fonts["mono_xs"], fill=(167, 243, 208))
        return

    # Scene 2: Animated Balanced Solar Factory 6CO2 + 6H2O -> C6H12O6 + 6O2
    draw.text((x0 + pad, y0 + 22), "PHƯƠNG TRÌNH VÀNG CỦA SỰ SỐNG TRÊN TRÁI ĐẤT", font=fonts["mono_sm"], fill=(52, 211, 153))
    in_y0 = y0 + 68
    box_h = min(96, max(76, int(h * 0.14)))
    out_y0 = y1 - 168 - box_h
    mid_y = (in_y0 + box_h + out_y0) // 2

    # Top INPUT card
    draw.rounded_rectangle([x0 + pad, in_y0, x1 - pad, in_y0 + box_h], radius=18, fill=(15, 23, 42), outline=(56, 189, 248), width=3)
    draw.text((x0 + pad + 20, in_y0 + 12), "ĐẦU VÀO (HẤP THỤ)", font=fonts["mono_xs"], fill=(148, 163, 184))
    draw.text((x0 + pad + 20, in_y0 + 38), "6 CO2  +  6 H2O  +  Ánh sáng Mặt Trời", font=fonts["bold_sm"], fill=(56, 189, 248))

    # Animated molecular flow conduits from INPUT -> Chloroplast Reactor -> OUTPUT
    stream_xs = [cx - int(w * 0.22), cx, cx + int(w * 0.22)]
    for idx_s, sx_line in enumerate(stream_xs):
        draw.line([(sx_line, in_y0 + box_h + 6), (sx_line, out_y0 - 6)], fill=(30, 58, 72), width=4)
        for k in range(2):
            p_in = (t * 0.78 + idx_s * 0.27 + k * 0.5) % 1.0
            py_in = int(lerp(in_y0 + box_h + 12, mid_y - 26, p_in))
            col_in = (250, 204, 21) if idx_s == 2 else (56, 189, 248)
            draw.ellipse([sx_line - 9, py_in - 9, sx_line + 9, py_in + 9], fill=col_in, outline=(255, 255, 255), width=2)

            p_out = (t * 0.78 + idx_s * 0.27 + k * 0.5 + 0.25) % 1.0
            py_out = int(lerp(mid_y + 26, out_y0 - 12, p_out))
            col_out = (52, 211, 153) if idx_s != 2 else (125, 211, 252)
            draw.ellipse([sx_line - 10, py_out - 10, sx_line + 10, py_out + 10], fill=col_out, outline=(255, 255, 255), width=2)

    # Pulsing central Chloroplast Energy Reactor
    pulse_r = int(6 * math.sin(t * 5.2))
    rx_c = min(180, int(w * 0.22)) + pulse_r
    ry_c = min(44, max(28, (out_y0 - (in_y0 + box_h)) // 5)) + pulse_r // 2
    draw.ellipse([cx - rx_c, mid_y - ry_c, cx + rx_c, mid_y + ry_c], fill=(6, 78, 59), outline=(52, 211, 153), width=4)
    draw.text((cx - 86, mid_y - 11), "LỤC LẠP  (QUANG HỢP)", font=fonts["mono_xs"], fill=(236, 253, 245))

    # Bottom OUTPUT card
    draw.rounded_rectangle([x0 + pad, out_y0, x1 - pad, out_y0 + box_h], radius=18, fill=(15, 23, 42), outline=(52, 211, 153), width=3)
    draw.text((x0 + pad + 20, out_y0 + 12), "ĐẦU RA (TỔNG HỢP)", font=fonts["mono_xs"], fill=(148, 163, 184))
    draw.text((x0 + pad + 20, out_y0 + 38), "1 C6H12O6 (Glucose)  +  6 O2", font=fonts["bold_sm"], fill=(52, 211, 153))

    # Animated Atom Conservation Bar (C:6=6 | H:12=12 | O:18=18)
    bar_y0 = out_y0 + box_h + 22
    bar_x0, bar_x1 = x0 + pad, x1 - pad
    prog = min(1.0, 0.2 + t_norm * 0.85)
    draw.rounded_rectangle([bar_x0, bar_y0, bar_x1, bar_y0 + 44], radius=12, fill=(12, 22, 40), outline=(51, 65, 85), width=2)
    fill_px = int((bar_x1 - bar_x0 - 8) * prog)
    draw.rounded_rectangle([bar_x0 + 4, bar_y0 + 4, bar_x0 + 4 + max(24, fill_px), bar_y0 + 40], radius=9, fill=(16, 78, 62))
    draw.text((bar_x0 + 18, bar_y0 + 11), "BẢO TOÀN NGUYÊN TỬ:   C: 6 = 6   |   H: 12 = 12   |   O: 18 = 18", font=fonts["mono_xs"], fill=(250, 204, 21))
    draw.text((x0 + pad, y1 - 44), "Nhà máy năng lượng mặt trời sạch lớn nhất hành tinh!", font=fonts["mono_xs"], fill=(250, 204, 21))


def draw_newton_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps Newtonian Mechanics stages:
      - Scene 0: 1st Law (Inertia) — Satellite gliding at constant v in frictionless space (Sum F = 0)
      - Scene 1: 2nd Law (F = m*a) — Equal 20N force accelerating 2kg (4x faster) vs 8kg mass
      - Scene 2: 3rd Law (Action-Reaction) — Rocket thrust down (-F) launching rocket upward (+F)
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 28
    cx, cy = (x0 + x1) // 2, y0 + int(h * 0.52)
    stage = int(scene_idx) % 3

    if stage == 0:
        draw.text((x0 + pad, y0 + 22), "ĐỊNH LUẬT I NEWTON: QUÁN TÍNH (ΣF = 0 => v = CONST)", font=fonts["mono_sm"], fill=accent)
        # Frictionless trajectory track
        draw.line([(x0 + pad, cy), (x1 - pad, cy)], fill=(51, 65, 85), width=3)
        sx = int(lerp(x0 + pad + 44, x1 - pad - 60, (t * 0.35) % 1.0))
        # Satellite body + solar wings
        draw.rounded_rectangle([sx - 28, cy - 20, sx + 28, cy + 20], radius=8, fill=(56, 189, 248), outline=(255, 255, 255), width=2)
        draw.rounded_rectangle([sx - 56, cy - 10, sx - 32, cy + 10], radius=4, fill=(167, 139, 250))
        draw.rounded_rectangle([sx + 32, cy - 10, sx + 56, cy + 10], radius=4, fill=(167, 139, 250))
        # Constant velocity vector arrow
        draw.line([(sx + 58, cy), (sx + 108, cy)], fill=(52, 211, 153), width=4)
        draw.text((sx - 36, cy - 52), "v = 7.8 km/s", font=fonts["mono_xs"], fill=(52, 211, 153))
        draw.text((x0 + pad, y1 - 44), "Không ma sát, không ngoại lực => Bay thẳng đều mãi mãi!", font=fonts["mono_xs"], fill=(203, 213, 225))
        return

    if stage == 1:
        draw.text((x0 + pad, y0 + 22), "ĐỊNH LUẬT II NEWTON: F = m · a  (CÙNG LỰC F = 20N)", font=fonts["mono_sm"], fill=(250, 204, 21))
        track_w = max(120, w - pad * 2 - 140)
        prog = min(1.0, t_norm * 1.1)
        # Light mass m=2kg -> a=10 m/s^2 (moves 4x farther!)
        y_top = y0 + int(h * 0.32)
        x_light = int(x0 + pad + 40 + track_w * (prog * prog))
        draw.line([(x0 + pad, y_top + 48), (x1 - pad, y_top + 48)], fill=(51, 65, 85), width=3)
        draw.rounded_rectangle([x_light, y_top, x_light + 76, y_top + 46], radius=10, fill=(52, 211, 153), outline=(255, 255, 255), width=2)
        draw.text((x_light + 14, y_top + 12), "2 kg", font=fonts["mono_sm"], fill=(2, 6, 23))
        draw.text((x0 + pad, y_top - 32), "m = 2 kg  =>  a = 20 / 2 = 10.0 m/s² (NHANH GẤP 4x!)", font=fonts["mono_xs"], fill=(52, 211, 153))

        # Heavy mass m=8kg -> a=2.5 m/s^2
        y_bot = y0 + int(h * 0.62)
        x_heavy = int(x0 + pad + 40 + track_w * 0.25 * (prog * prog))
        draw.line([(x0 + pad, y_bot + 62), (x1 - pad, y_bot + 62)], fill=(51, 65, 85), width=3)
        draw.rounded_rectangle([x_heavy, y_bot, x_heavy + 108, y_bot + 60], radius=12, fill=(244, 63, 94), outline=(255, 255, 255), width=2)
        draw.text((x_heavy + 26, y_bot + 18), "8 kg", font=fonts["mono_sm"], fill=(255, 255, 255))
        draw.text((x0 + pad, y_bot - 32), "m = 8 kg  =>  a = 20 / 8 = 2.5 m/s²", font=fonts["mono_xs"], fill=(248, 113, 113))
        draw.text((x0 + pad, y1 - 44), "Khối lượng càng lớn, gia tốc a = F/m càng nhỏ!", font=fonts["mono_xs"], fill=(250, 204, 21))
        return

    # Scene 2: 3rd Law — Action-Reaction Rocket Launch
    draw.text((x0 + pad, y0 + 22), "ĐỊNH LUẬT III NEWTON: PHẢN LỰC TÊN LỬA (F_phản = -F_đẩy)", font=fonts["mono_sm"], fill=(52, 211, 153))
    lift = ease_in_out_cubic(min(1.0, t_norm * 1.15))
    ry = int(lerp(y1 - 155, y0 + 115, lift))
    # Rocket body
    draw.polygon([(cx, ry - 44), (cx - 24, ry - 6), (cx + 24, ry - 6)], fill=(244, 63, 94))
    draw.rounded_rectangle([cx - 24, ry - 6, cx + 24, ry + 54], radius=6, fill=(226, 232, 240), outline=(56, 189, 248), width=2)
    # Exhaust flame downward
    flame_h = 36 + int(18 * (0.5 + 0.5 * math.sin(t * 20.0)))
    draw.polygon([(cx - 16, ry + 54), (cx + 16, ry + 54), (cx, ry + 54 + flame_h)], fill=(251, 146, 60))
    # Force arrows
    draw.line([(cx + 64, ry + 40), (cx + 64, ry - 36)], fill=(52, 211, 153), width=5)
    draw.text((cx + 78, ry - 26), "+F PHẢN LỰC", font=fonts["mono_xs"], fill=(52, 211, 153))
    draw.line([(cx - 64, ry + 10), (cx - 64, ry + 84)], fill=(244, 63, 94), width=5)
    draw.text((cx - 188, ry + 48), "-F KHÍ PHỤT", font=fonts["mono_xs"], fill=(248, 113, 113))
    draw.text((x0 + pad, y1 - 44), "Đẩy khí nóng xuống dưới => Phản lực đẩy tên lửa vút lên vũ trụ!", font=fonts["mono_xs"], fill=(52, 211, 153))


def draw_fourier_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps Fourier Transform stages:
      - Scene 0: Composite multi-frequency wave pulsing in real time
      - Scene 1: Split into 3 colored constituent sine waves (fundamental + 3rd + 5th harmonics)
      - Scene 2: Live animated frequency spectrum bars (FFT peaks) with glowing peak markers
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 28
    stage = int(scene_idx) % 3

    col_f1 = (34, 211, 238)    # Cyan - Fundamental
    col_f3 = (250, 204, 21)    # Amber - 3rd Harmonic
    col_f5 = (244, 114, 182)   # Rose - 5th Harmonic
    col_sum = (52, 211, 153)   # Emerald - Composite

    if stage == 0:
        draw.text((x0 + pad, y0 + 22), "TÍN HIỆU HỖN HỢP: f(t) = sin(ωt) + ⅓sin(3ωt) + 1/5sin(5ωt)", font=fonts["mono_sm"], fill=col_sum)
        gx0, gy0 = x0 + pad, y0 + 68
        gx1, gy1 = x1 - pad, y1 - 72
        gw = max(100, gx1 - gx0)
        gh = max(100, gy1 - gy0)
        mid_y = (gy0 + gy1) // 2

        draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=18, fill=(8, 15, 30), outline=(30, 58, 95), width=2)
        # Subtle oscilloscope grid
        for gi in range(1, 4):
            gy_line = gy0 + int(gh * gi / 4)
            draw.line([(gx0 + 12, gy_line), (gx1 - 12, gy_line)], fill=(20, 36, 60), width=1)
        for gi in range(1, 6):
            gx_line = gx0 + int(gw * gi / 6)
            draw.line([(gx_line, gy0 + 12), (gx_line, gy1 - 12)], fill=(20, 36, 60), width=1)
        draw.line([(gx0 + 12, mid_y), (gx1 - 12, mid_y)], fill=(51, 65, 85), width=2)

        # Real-time pulsing composite multi-frequency wave
        phase = t * 3.8
        pulse = 0.86 + 0.14 * math.sin(t * 4.6)
        amp_px = gh * 0.31 * pulse
        n_pts = 110
        pts: List[Tuple[int, int]] = []
        for i in range(n_pts):
            u = (i / float(n_pts - 1)) * 4.0 * math.pi
            val = (
                math.sin(u + phase)
                + (1.0 / 3.0) * math.sin(3.0 * u + phase * 1.45)
                + (1.0 / 5.0) * math.sin(5.0 * u + phase * 2.1)
            )
            px = int(lerp(gx0 + 18, gx1 - 18, i / float(n_pts - 1)))
            py = int(max(gy0 + 14, min(gy1 - 14, mid_y - val * amp_px)))
            pts.append((px, py))

        # Outer neon glow + mid ribbon + bright white core
        draw.line(pts, fill=(16, 110, 92), width=12)
        draw.line(pts, fill=col_sum, width=5)
        draw.line(pts, fill=(220, 255, 245), width=2)

        # Live scanning probe bead
        probe_idx = int(((t * 0.42) % 1.0) * (n_pts - 1))
        prx, pry = pts[probe_idx]
        draw.line([(prx, gy0 + 14), (prx, gy1 - 14)], fill=(52, 211, 153), width=2)
        draw.ellipse([prx - 16, pry - 16, prx + 16, pry + 16], outline=col_sum, width=3)
        draw.ellipse([prx - 8, pry - 8, prx + 8, pry + 8], fill=(255, 255, 255))

        # Live amplitude badge
        amp_norm = (mid_y - pry) / max(1.0, gh * 0.35)
        badge_x = min(gx1 - 190, max(gx0 + 18, prx - 80))
        draw.rounded_rectangle([badge_x, gy0 + 14, badge_x + 174, gy0 + 48], radius=10, fill=(15, 23, 42), outline=col_sum, width=2)
        draw.text((badge_x + 12, gy0 + 20), f"f(t) = {amp_norm:+.2f}", font=fonts["mono_xs"], fill=col_sum)

        draw.text((x0 + pad, y1 - 44), "Mọi sóng phức tạp đều là tổng chồng chập của các sóng sin cơ bản!", font=fonts["mono_xs"], fill=col_sum)
        return

    if stage == 1:
        draw.text((x0 + pad, y0 + 22), "PHÂN TÁCH FOURIER: 3 SÓNG SIN THÀNH PHẦN (f₁ + 3f₁ + 5f₁)", font=fonts["mono_sm"], fill=col_f1)
        top_y = y0 + 68
        bot_y = y1 - 66
        avail_h = max(180, bot_y - top_y)
        gap = 14
        lane_h = max(50, (avail_h - gap * 2) // 3)

        harmonics = [
            ("f₁  (1x)", "A = 1.00", 1.0, 1.0, col_f1, 3.4),
            ("3f₁ (3x)", "A = 0.33", 3.0, 0.72, col_f3, 5.2),
            ("5f₁ (5x)", "A = 0.20", 5.0, 0.56, col_f5, 7.0),
        ]
        for idx_h, (lbl, amp_txt, freq_mult, rel_amp, col, spd) in enumerate(harmonics):
            ly0 = top_y + idx_h * (lane_h + gap)
            ly1 = min(bot_y, ly0 + lane_h)
            if ly1 <= ly0 + 10:
                continue
            draw.rounded_rectangle([x0 + pad, ly0, x1 - pad, ly1], radius=16, fill=(12, 20, 38), outline=col, width=2)
            # Left label column
            label_w = min(150, int(w * 0.22))
            draw.text((x0 + pad + 14, ly0 + max(8, lane_h // 2 - 22)), lbl, font=fonts["mono_sm"], fill=col)
            draw.text((x0 + pad + 14, ly0 + max(28, lane_h // 2 + 4)), amp_txt, font=fonts["mono_xs"], fill=(148, 163, 184))

            wx0 = x0 + pad + label_w + 10
            wx1 = x1 - pad - 18
            w_mid = (ly0 + ly1) // 2
            draw.line([(wx0, w_mid), (wx1, w_mid)], fill=(38, 52, 76), width=1)

            wave_amp = max(8.0, (ly1 - ly0) * 0.36 * rel_amp)
            pts_h: List[Tuple[int, int]] = []
            n_samples = 96
            for i in range(n_samples):
                frac = i / float(n_samples - 1)
                u = frac * 4.0 * math.pi * freq_mult
                yv = math.sin(u + t * spd)
                px = int(lerp(wx0, wx1, frac))
                py = int(max(ly0 + 8, min(ly1 - 8, w_mid - yv * wave_amp)))
                pts_h.append((px, py))

            glow_col = lerp_rgb((12, 20, 38), col, 0.45)
            draw.line(pts_h, fill=glow_col, width=9)
            draw.line(pts_h, fill=col, width=4)

            # Moving glowing bead riding each harmonic wave
            bead_idx = int(((t * (0.28 + 0.08 * idx_h)) % 1.0) * (n_samples - 1))
            bx, by = pts_h[bead_idx]
            draw.ellipse([bx - 10, by - 10, bx + 10, by + 10], fill=col, outline=(255, 255, 255), width=2)

        draw.text((x0 + pad, y1 - 44), "Fourier tách riêng từng họa âm f₁, 3f₁, 5f₁ với biên độ chính xác!", font=fonts["mono_xs"], fill=col_f3)
        return

    # Stage 2: Live animated frequency spectrum bars (FFT peaks) with glowing peak markers
    draw.text((x0 + pad, y0 + 22), "PHỔ TẦN SỐ FFT: ĐỈNH NĂNG LƯỢNG TẠI f₁, 3f₁, 5f₁", font=fonts["mono_sm"], fill=col_f5)
    sx0, sy0 = x0 + pad, y0 + 68
    sx1, sy1 = x1 - pad, y1 - 82
    sw = max(120, sx1 - sx0)
    sh = max(120, sy1 - sy0)
    draw.rounded_rectangle([sx0, sy0, sx1, sy1], radius=18, fill=(8, 15, 30), outline=(30, 58, 95), width=2)

    # Horizontal dB gridlines
    for gi in range(1, 4):
        gy = sy0 + int(sh * gi / 4)
        draw.line([(sx0 + 16, gy), (sx1 - 16, gy)], fill=(22, 38, 64), width=1)

    base_y = sy1 - 36
    max_bar_h = max(40, base_y - (sy0 + 48))
    draw.line([(sx0 + 18, base_y), (sx1 - 18, base_y)], fill=(100, 116, 139), width=3)

    n_bins = 18
    bin_gap = 8
    inner_w = max(100, sw - 48)
    bar_w = max(8, (inner_w - bin_gap * (n_bins - 1)) // n_bins)
    rise = ease_out_cubic(min(1.0, 0.25 + t_norm * 1.4))

    peaks: Dict[int, Tuple[float, Tuple[int, int, int], str]] = {
        2: (0.94, col_f1, "f₁"),
        7: (0.62, col_f3, "3f₁"),
        12: (0.44, col_f5, "5f₁"),
    }

    # Animated frequency scanner beam
    scan_x = int(lerp(sx0 + 24, sx1 - 24, (t * 0.35) % 1.0))
    draw.line([(scan_x, sy0 + 16), (scan_x, base_y)], fill=(30, 64, 110), width=3)

    for bi in range(n_bins):
        bx0 = sx0 + 24 + bi * (bar_w + bin_gap)
        bx1 = min(sx1 - 20, bx0 + bar_w)
        if bx1 <= bx0 + 2:
            continue
        if bi in peaks:
            base_amp, col, lbl = peaks[bi]
            # Live pulsing FFT peak
            val = base_amp * rise * (0.90 + 0.10 * math.sin(t * 5.2 + bi * 0.7))
        else:
            col = (56, 97, 150)
            lbl = ""
            val = (0.07 + 0.08 * (0.5 + 0.5 * math.sin(t * 6.4 + bi * 1.3))) * rise

        bh = max(6, int(max_bar_h * max(0.04, min(1.0, val))))
        by0 = min(base_y - 6, base_y - bh)

        # Glow + crisp bar
        if bi in peaks:
            glow_c = lerp_rgb((8, 15, 30), col, 0.42)
            draw.rounded_rectangle([max(sx0 + 12, bx0 - 4), max(sy0 + 12, by0 - 4), min(sx1 - 12, bx1 + 4), base_y], radius=8, fill=glow_c)
        draw.rounded_rectangle([bx0, by0, bx1, base_y], radius=6, fill=col)

        # Glowing peak marker above each major harmonic peak
        if bi in peaks:
            mx = (bx0 + bx1) // 2
            my = max(sy0 + 22, by0 - 14)
            pulse_r = 12 + int(4 * (0.5 + 0.5 * math.sin(t * 7.0 + bi)))
            draw.ellipse([mx - pulse_r, my - pulse_r, mx + pulse_r, my + pulse_r], outline=col, width=3)
            draw.ellipse([mx - 6, my - 6, mx + 6, my + 6], fill=(255, 255, 255))
            draw.text((mx - 14, max(sy0 + 6, my - 34)), lbl, font=fonts["mono_xs"], fill=col)
            draw.text((mx - 12, base_y + 8), lbl, font=fonts["mono_xs"], fill=col)

    draw.text((x0 + pad, y1 - 44), "Thuật toán FFT tìm đỉnh phổ tần số siêu nhanh trong O(N log N)!", font=fonts["mono_xs"], fill=col_f1)


def draw_pendulum_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 high-motion 30fps Simple Pendulum stages (Stage 0–2):
      - Smooth swinging simple pendulum bob with glowing arc trail
      - Pivot angle indicator (live arc sector + θ degree readout)
      - Live animated Kinetic Energy (KE) vs Potential Energy (PE) swap bars
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 28
    stage = int(scene_idx) % 3
    is_tall = h >= 620

    stage_headers = [
        ("CON LẮC ĐƠN: T = 2π·√(L/g) — CHU KỲ ĐỘC LẬP KHỐI LƯỢNG", (34, 211, 238)),
        ("CHUYỂN HÓA NĂNG LƯỢNG: ĐỘNG NĂNG (KE) <-> THẾ NĂNG (PE)", (250, 204, 21)),
        ("BẢO TOÀN CƠ NĂNG: KE + PE = CONST  (TẠI ĐÁY v = MAX)", (52, 211, 153)),
    ]
    hdr_txt, hdr_col = stage_headers[stage]
    draw.text((x0 + pad, y0 + 22), hdr_txt, font=fonts["mono_sm"], fill=hdr_col)

    # Physics motion parameters (high-motion 30fps swing)
    omega = 2.65
    theta_max = math.radians(44.0 if stage == 2 else 40.0)
    theta = theta_max * math.sin(omega * t)
    theta_deg = math.degrees(theta)

    pe_ratio = max(0.0, min(1.0, (theta / max(1e-6, theta_max)) ** 2))
    ke_ratio = max(0.0, min(1.0, 1.0 - pe_ratio))

    col_ke = (34, 211, 238)    # Cyan - Kinetic Energy
    col_pe = (251, 146, 60)    # Amber-Orange - Potential Energy
    col_tot = (52, 211, 153)   # Emerald - Total Energy

    # Responsive geometry for 9:16 portrait vs 16:9 landscape
    if is_tall:
        px = (x0 + x1) // 2
        py = y0 + 96
        rod_len = min(int(w * 0.38), int(h * 0.43))
        panel_rect = (x0 + pad, y0 + int(h * 0.69), x1 - pad, y1 - 62)
    else:
        px = x0 + int(w * 0.33)
        py = y0 + 86
        rod_len = min(int(w * 0.25), int(h * 0.56))
        panel_rect = (x0 + int(w * 0.61), y0 + 74, x1 - pad, y1 - 62)

    # Support ceiling beam
    beam_half = min(140, int(rod_len * 0.55))
    draw.rounded_rectangle([px - beam_half, py - 14, px + beam_half, py - 2], radius=6, fill=(51, 65, 85), outline=(148, 163, 184), width=2)

    # Dashed vertical equilibrium line (theta = 0)
    for dy in range(12, rod_len + 24, 18):
        y_a = py + dy
        y_b = min(py + rod_len + 24, y_a + 10)
        draw.line([(px, y_a), (px, y_b)], fill=(51, 65, 85), width=2)

    # Faint full swing trajectory arc
    arc_box = [px - rod_len, py - rod_len, px + rod_len, py + rod_len]
    max_deg = math.degrees(theta_max)
    draw.arc(arc_box, start=90.0 - max_deg, end=90.0 + max_deg, fill=(30, 58, 95), width=3)

    # Pivot angle indicator (glowing sector arc + degree readout)
    ind_r = max(36, int(rod_len * 0.24))
    ind_box = [px - ind_r, py - ind_r, px + ind_r, py + ind_r]
    a_start = min(90.0, 90.0 - theta_deg)
    a_end = max(90.0, 90.0 - theta_deg)
    if a_end - a_start >= 1.0:
        draw.arc(ind_box, start=a_start, end=a_end, fill=(250, 204, 21), width=5)
    angle_lbl = f"θ = {theta_deg:+5.1f}°"
    lbl_x = px + (ind_r + 14 if theta_deg >= 0 else -(ind_r + 132))
    lbl_x = max(x0 + pad, min(x1 - pad - 130, lbl_x))
    draw.rounded_rectangle([lbl_x, py + 12, lbl_x + 126, py + 44], radius=10, fill=(15, 23, 42), outline=(250, 204, 21), width=2)
    draw.text((lbl_x + 10, py + 18), angle_lbl, font=fonts["mono_xs"], fill=(250, 204, 21))

    # Glowing arc trail (24 fading past positions)
    trail_pts: List[Tuple[int, int]] = []
    n_trail = 24
    for k in range(n_trail, 0, -1):
        th_past = theta_max * math.sin(omega * (t - k * 0.020))
        tx = int(px + rod_len * math.sin(th_past))
        ty = int(py + rod_len * math.cos(th_past))
        trail_pts.append((tx, ty))
    bx = int(px + rod_len * math.sin(theta))
    by = int(py + rod_len * math.cos(theta))
    trail_pts.append((bx, by))

    bob_col = lerp_rgb(col_pe, col_ke, ke_ratio)
    for idx_t in range(len(trail_pts) - 1):
        frac = (idx_t + 1) / float(len(trail_pts))
        tcol = lerp_rgb((10, 17, 34), bob_col, frac * 0.85)
        draw.line([trail_pts[idx_t], trail_pts[idx_t + 1]], fill=tcol, width=max(2, int(12 * frac)))
        if idx_t % 3 == 0:
            tr = max(2, int(7 * frac))
            ptx, pty = trail_pts[idx_t]
            draw.ellipse([ptx - tr, pty - tr, ptx + tr, pty + tr], fill=tcol)

    # Pendulum rod (outer glow + bright metallic core)
    draw.line([(px, py), (bx, by)], fill=(71, 85, 105), width=7)
    draw.line([(px, py), (bx, by)], fill=(226, 232, 240), width=3)

    # Pivot mount pin
    draw.ellipse([px - 10, py - 10, px + 10, py + 10], fill=(250, 204, 21), outline=(255, 255, 255), width=2)

    # Tangent velocity vector arrow on the bob
    v_dir = 1.0 if math.cos(omega * t) >= 0 else -1.0
    v_mag = math.sqrt(ke_ratio) * 68.0
    if v_mag > 8.0:
        vx = int(bx + v_dir * v_mag * math.cos(theta))
        vy = int(by - v_dir * v_mag * math.sin(theta))
        draw.line([(bx, by), (vx, vy)], fill=col_ke, width=4)
        draw.ellipse([vx - 5, vy - 5, vx + 5, vy + 5], fill=(255, 255, 255))

    # Glowing pendulum bob
    r_bob = 28 if is_tall else 24
    halo_r = r_bob + 9 + int(4 * ke_ratio)
    draw.ellipse([bx - halo_r, by - halo_r, bx + halo_r, by + halo_r], outline=bob_col, width=3)
    draw.ellipse([bx - r_bob, by - r_bob, bx + r_bob, by + r_bob], fill=bob_col, outline=(255, 255, 255), width=3)
    draw.ellipse([bx - r_bob // 2, by - r_bob // 2, bx - 2, by - 2], fill=(255, 255, 255))

    # Live animated Kinetic Energy (KE) vs Potential Energy (PE) swap bars panel
    px0, py0, px1, py1 = panel_rect
    pw = max(120, px1 - px0)
    ph = max(110, py1 - py0)
    draw.rounded_rectangle([px0, py0, px1, py1], radius=18, fill=(12, 20, 38), outline=(45, 68, 102), width=2)
    draw.text((px0 + 18, py0 + 12), "NĂNG LƯỢNG TỨC THỜI (KE + PE = 100%)", font=fonts["mono_xs"], fill=col_tot)

    bar_left = px0 + 18
    bar_right = px1 - 18
    bar_track_w = max(60, bar_right - bar_left)
    ke_pct = int(round(ke_ratio * 100))
    pe_pct = 100 - ke_pct

    bars_spec = [
        ("ĐỘNG NĂNG  (KE)", ke_ratio, ke_pct, col_ke),
        ("THẾ NĂNG   (PE)", pe_ratio, pe_pct, col_pe),
    ]
    bar_h = max(18, min(30, (ph - 76) // 2))
    row_step = max(bar_h + 26, (ph - 44) // 2)
    for bi, (blbl, ratio, pct, bcol) in enumerate(bars_spec):
        ry_lbl = py0 + 40 + bi * row_step
        ry_bar = ry_lbl + 22
        ry_bar_bot = min(py1 - 10, ry_bar + bar_h)
        if ry_bar_bot <= ry_bar + 4:
            continue
        draw.text((bar_left, ry_lbl), f"{blbl}:  {pct:3d}%", font=fonts["mono_xs"], fill=bcol)
        draw.rounded_rectangle([bar_left, ry_bar, bar_right, ry_bar_bot], radius=8, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
        fill_w = max(10, int(bar_track_w * max(0.02, min(1.0, ratio))))
        fill_x1 = min(bar_right, bar_left + fill_w)
        draw.rounded_rectangle([bar_left, ry_bar, fill_x1, ry_bar_bot], radius=8, fill=bcol)
        # Bright specular cap at leading edge
        cap_x0 = max(bar_left, fill_x1 - 6)
        draw.rounded_rectangle([cap_x0, ry_bar + 2, fill_x1, max(ry_bar + 3, ry_bar_bot - 2)], radius=3, fill=(255, 255, 255))

    footers = [
        "Quả nặng gấp 10 lần vẫn dao động CÙNG CHU KỲ nếu chiều dài L không đổi!",
        "Động năng KE cực đại ở đáy, chuyển thành Thế năng PE ở 2 biên!",
        "Tổng cơ năng KE + PE luôn không đổi trong dao động điều hòa lý tưởng!",
    ]
    draw.text((x0 + pad, y1 - 44), footers[stage], font=fonts["mono_xs"], fill=hdr_col)


def draw_idealgas_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """Dedicated 30fps Ideal Gas Law (PV = nRT) visualization:
    Animated chamber with smoothly moving top piston, 28 bouncing glowing gas particles
    whose speed scales with T and bounding volume scales with piston height V, plus live P, V, T bars.
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 24
    is_tall = h > w * 0.72
    stage = scene_idx % 3

    headers = [
        ("KHÍ LÝ TƯỞNG: NÉN ĐẲNG NHIỆT (V GIẢM -> P TĂNG)", (34, 211, 238)),
        ("GIA NHIỆT ĐẲNG TÍCH (T TĂNG -> VA CHẠM MẠNH -> P TĂNG)", (251, 146, 60)),
        ("PHƯƠNG TRÌNH TRẠNG THÁI: PV = nRT", (52, 211, 153)),
    ]
    hdr_txt, hdr_col = headers[stage]
    draw.text((x0 + pad, y0 + 18), hdr_txt, font=fonts["mono_xs"], fill=hdr_col)

    # Thermodynamic state driven smoothly at 30fps
    if stage == 0:
        v_norm = 0.68 + 0.27 * math.sin(t * 2.15)
        t_kelvin = 300.0 + 35.0 * math.sin(t * 0.9)
    elif stage == 1:
        v_norm = 0.66 + 0.08 * math.sin(t * 1.4)
        t_kelvin = 430.0 + 170.0 * math.sin(t * 2.05)
    else:
        v_norm = 0.65 + 0.25 * math.sin(t * 1.95)
        t_kelvin = 410.0 + 150.0 * math.cos(t * 1.65)

    v_norm = max(0.36, min(0.96, v_norm))
    t_kelvin = max(240.0, min(620.0, t_kelvin))
    vol_liters = 10.0 + 22.0 * v_norm
    # P = nRT / V (n=1 mol, R=0.0821 L*atm/(mol*K))
    p_atm = (0.0821 * t_kelvin) / max(1.0, vol_liters)

    t_ratio = max(0.0, min(1.0, (t_kelvin - 240.0) / 380.0))
    v_ratio = max(0.0, min(1.0, (vol_liters - 10.0) / 22.0))
    p_ratio = max(0.0, min(1.0, (p_atm - 0.6) / 3.2))

    col_p = (244, 63, 94)      # Rose-Red - Pressure
    col_v = (34, 211, 238)     # Cyan - Volume
    col_t = (251, 146, 60)     # Amber-Orange - Temperature

    # Responsive geometry for 9:16 portrait vs 16:9 landscape
    if is_tall:
        ch_x0 = x0 + pad + 26
        ch_x1 = x1 - pad - 26
        ch_y0 = y0 + 78
        ch_y1 = y0 + int(h * 0.63)
        panel_rect = (x0 + pad, ch_y1 + 18, x1 - pad, y1 - 58)
    else:
        ch_x0 = x0 + pad + 18
        ch_x1 = x0 + int(w * 0.56)
        ch_y0 = y0 + 72
        ch_y1 = y1 - 58
        panel_rect = (ch_x1 + 22, y0 + 72, x1 - pad, y1 - 58)

    ch_w = max(100, ch_x1 - ch_x0)
    ch_h = max(120, ch_y1 - ch_y0)

    # Piston vertical position: higher v_norm -> piston closer to top (larger volume)
    piston_h = 22
    min_gas_h = max(64, int(ch_h * 0.34))
    max_gas_h = max(min_gas_h + 10, ch_h - piston_h - 14)
    gas_h = int(lerp(min_gas_h, max_gas_h, v_ratio))
    piston_bot = ch_y1 - gas_h
    piston_top = max(ch_y0 + 4, piston_bot - piston_h)

    # Outer cylinder housing
    draw.rounded_rectangle([ch_x0, ch_y0, ch_x1, ch_y1], radius=16, fill=(12, 20, 38), outline=(71, 85, 105), width=3)

    # Active gas chamber thermal tint (scales with T)
    gas_bg = lerp_rgb((12, 32, 58), (58, 22, 24), t_ratio * 0.85)
    if ch_y1 - piston_bot > 6:
        draw.rounded_rectangle([ch_x0 + 3, piston_bot, ch_x1 - 3, ch_y1 - 3], radius=12, fill=gas_bg)

    # Piston rod extending from top of cylinder to piston head
    rod_cx = (ch_x0 + ch_x1) // 2
    if piston_top > ch_y0:
        draw.rectangle([rod_cx - 10, ch_y0 - 10, rod_cx + 10, piston_top + 2], fill=(100, 116, 139), outline=(203, 213, 225), width=2)

    # Metallic piston head
    piston_col = lerp_rgb((56, 189, 248), (251, 146, 60), p_ratio)
    draw.rounded_rectangle([ch_x0 + 4, piston_top, ch_x1 - 4, piston_bot], radius=8, fill=(51, 65, 85), outline=piston_col, width=3)
    draw.line([(ch_x0 + 14, (piston_top + piston_bot) // 2), (ch_x1 - 14, (piston_top + piston_bot) // 2)], fill=(226, 232, 240), width=2)

    # Bouncing glowing gas particles (28 particles, speed scales with sqrt(T), bounded strictly inside gas chamber)
    n_particles = 28
    speed_scale = math.sqrt(t_kelvin / 300.0) * 1.45
    p_rad = 7 if is_tall else 6
    inner_x0 = ch_x0 + p_rad + 8
    inner_x1 = max(inner_x0 + 16, ch_x1 - p_rad - 8)
    inner_y0 = piston_bot + p_rad + 6
    inner_y1 = max(inner_y0 + 16, ch_y1 - p_rad - 8)
    span_x = float(inner_x1 - inner_x0)
    span_y = float(inner_y1 - inner_y0)

    def _triangle_bounce(val: float, span: float) -> float:
        period = max(1.0, 2.0 * span)
        m = val % period
        return m if m <= span else (period - m)

    part_col = lerp_rgb((34, 211, 238), (251, 191, 36), min(1.0, t_ratio * 1.3))
    if t_ratio > 0.6:
        part_col = lerp_rgb(part_col, (249, 115, 22), (t_ratio - 0.6) / 0.4)

    for idx_p in range(n_particles):
        # Deterministic pseudo-random seed per particle
        ang = (idx_p * 2.399963) + 0.45
        vx = math.cos(ang) * (135.0 + (idx_p % 5) * 34.0) * speed_scale
        vy = math.sin(ang) * (125.0 + (idx_p % 4) * 38.0) * speed_scale
        x_init = ((idx_p * 73.13) % span_x)
        y_init = ((idx_p * 41.77) % span_y)

        # Short motion trail (2 previous steps) for crisp 30fps kinetic energy readability
        for trail_k in (2, 1):
            t_prev = t - trail_k * 0.025
            px_prev = int(inner_x0 + _triangle_bounce(x_init + vx * t_prev, span_x))
            py_prev = int(inner_y0 + _triangle_bounce(y_init + vy * t_prev, span_y))
            tr = max(2, p_rad - trail_k * 2)
            tcol = lerp_rgb(gas_bg, part_col, 0.35 if trail_k == 2 else 0.65)
            draw.ellipse([px_prev - tr, py_prev - tr, px_prev + tr, py_prev + tr], fill=tcol)

        px = int(inner_x0 + _triangle_bounce(x_init + vx * t, span_x))
        py = int(inner_y0 + _triangle_bounce(y_init + vy * t, span_y))
        halo = p_rad + 3
        draw.ellipse([px - halo, py - halo, px + halo, py + halo], outline=part_col, width=1)
        draw.ellipse([px - p_rad, py - p_rad, px + p_rad, py + p_rad], fill=part_col, outline=(255, 255, 255), width=1)

    # Live readout pill on chamber top-right
    badge_txt = f"V={vol_liters:4.1f}L | T={int(t_kelvin)}K"
    draw.rounded_rectangle([ch_x0 + 10, ch_y0 + 8, min(ch_x1 - 10, ch_x0 + 230), ch_y0 + 38], radius=10, fill=(10, 17, 34), outline=accent, width=2)
    draw.text((ch_x0 + 18, ch_y0 + 14), badge_txt, font=fonts["mono_xs"], fill=(255, 255, 255))

    # Live P, V, T bars panel
    px0, py0, px1, py1 = panel_rect
    ph = max(120, py1 - py0)
    draw.rounded_rectangle([px0, py0, px1, py1], radius=18, fill=(12, 20, 38), outline=(45, 68, 102), width=2)
    draw.text((px0 + 18, py0 + 12), "PV = nRT  (THÔNG SỐ TỨC THỜI)", font=fonts["mono_xs"], fill=(52, 211, 153))

    bar_left = px0 + 18
    bar_right = px1 - 18
    bar_track_w = max(60, bar_right - bar_left)
    bars_spec = [
        (f"ÁP SUẤT   P = {p_atm:.2f} atm", p_ratio, col_p),
        (f"THỂ TÍCH  V = {vol_liters:.1f} L", v_ratio, col_v),
        (f"NHIỆT ĐỘ  T = {int(t_kelvin)} K", t_ratio, col_t),
    ]
    avail_h = max(72, ph - 44)
    row_step = avail_h // 3
    bar_h = max(12, min(22, row_step - 24))
    for bi, (blbl, ratio, bcol) in enumerate(bars_spec):
        ry_lbl = py0 + 38 + bi * row_step
        ry_bar = ry_lbl + 20
        ry_bar_bot = min(py1 - 8, ry_bar + bar_h)
        if ry_bar_bot <= ry_bar + 4:
            continue
        draw.text((bar_left, ry_lbl), blbl, font=fonts["mono_xs"], fill=bcol)
        draw.rounded_rectangle([bar_left, ry_bar, bar_right, ry_bar_bot], radius=7, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
        fill_w = max(10, int(bar_track_w * max(0.04, min(1.0, ratio))))
        fill_x1 = min(bar_right, bar_left + fill_w)
        draw.rounded_rectangle([bar_left, ry_bar, fill_x1, ry_bar_bot], radius=7, fill=bcol)
        cap_x0 = max(bar_left, fill_x1 - 5)
        draw.rounded_rectangle([cap_x0, ry_bar + 2, fill_x1, max(ry_bar + 3, ry_bar_bot - 2)], radius=2, fill=(255, 255, 255))

    footers = [
        "Nén piston (V giảm) -> Phân tử va chạm dày đặc -> Áp suất P tăng vọt!",
        "Tăng nhiệt độ T -> Phân tử lao nhanh hơn -> Áp suất P tăng mạnh!",
        "PV = nRT liên kết Áp suất P, Thể tích V và Nhiệt độ T của khí lý tưởng!",
    ]
    draw.text((x0 + pad, y1 - 44), footers[stage], font=fonts["mono_xs"], fill=hdr_col)


def draw_blackhole_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """Dedicated 30fps Black Hole & Event Horizon visualization:
    Animated glowing golden-orange/amber swirling accretion disk with orbiting relativistic
    plasma particles, pitch-black Schwarzschild event horizon core ringed by a bright cyan/gold
    photon ring, gravitational-lensing light-bending arcs, and live clock/time-dilation indicator
    across both 9:16 and 16:9 layouts.
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    pad = 24
    is_tall = h > w * 0.72
    stage = int(scene_idx) % 3

    headers = [
        ("HỐ ĐEN & CHÂN TRỜI SỰ KIỆN: Rs = 2GM / c²", (251, 191, 36)),
        ("GIÃN NỞ THỜI GIAN HẤP DẪN: τ = t · √(1 - Rs/r)", (34, 211, 238)),
        ("BẺ CONG ÁNH SÁNG & LỰC THỦY TRIỀU HẤP DẪN", (251, 146, 60)),
    ]
    hdr_txt, hdr_col = headers[stage]
    draw.text((x0 + pad, y0 + 18), hdr_txt, font=fonts["mono_xs"], fill=hdr_col)

    # Responsive viewport: Black Hole canvas + live Time-Dilation / Clock indicator panel
    if is_tall:
        vx0 = x0 + pad
        vx1 = x1 - pad
        vy0 = y0 + 56
        vy1 = y0 + int(h * 0.65)
        panel_rect = (x0 + pad, vy1 + 14, x1 - pad, y1 - 54)
    else:
        vx0 = x0 + pad
        vx1 = x0 + int(w * 0.60)
        vy0 = y0 + 54
        vy1 = y1 - 54
        panel_rect = (vx1 + 18, y0 + 54, x1 - pad, y1 - 54)

    vw = max(120, vx1 - vx0)
    vh = max(120, vy1 - vy0)
    draw.rounded_rectangle([vx0, vy0, vx1, vy1], radius=18, fill=(5, 8, 18), outline=(45, 58, 86), width=2)

    cx = (vx0 + vx1) // 2
    cy = (vy0 + vy1) // 2
    base_dim = min(vw, vh)

    # Event horizon & accretion disk geometry
    eh_r = max(24, int(base_dim * (0.165 if is_tall else 0.175)))
    disk_rx = max(eh_r + 36, min(int(vw * 0.44), int(eh_r * 2.85)))
    disk_ry = max(18, int(disk_rx * 0.29))

    # 1. Animated deep-space starfield & curved spacetime grid ripples
    for si in range(28):
        ang_s = si * 2.399963 + 0.3
        dist_f = 0.28 + ((si * 37) % 70) / 100.0
        sx = int(cx + math.cos(ang_s + t * 0.08 * (1 if si % 2 == 0 else -1)) * (vw * 0.47 * dist_f))
        sy = int(cy + math.sin(ang_s + t * 0.08 * (1 if si % 2 == 0 else -1)) * (vh * 0.45 * dist_f))
        if vx0 + 6 < sx < vx1 - 6 and vy0 + 6 < sy < vy1 - 6:
            if math.hypot(sx - cx, sy - cy) > eh_r + 14:
                twinkle = 0.5 + 0.5 * math.sin(t * 4.5 + si * 1.7)
                scol = lerp_rgb((71, 85, 105), (226, 232, 240), twinkle)
                sr = 2 if twinkle > 0.65 else 1
                draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=scol)

    # Animated radial gravitational-well contour rings (pulsing inward toward event horizon)
    for ri in range(4):
        phase = (1.0 - ((t * 0.45 + ri * 0.25) % 1.0))
        gr_x = int(eh_r + 12 + phase * (vw * 0.36))
        gr_y = int(eh_r + 10 + phase * (vh * 0.34))
        gx0 = max(vx0 + 4, cx - gr_x)
        gy0 = max(vy0 + 4, cy - gr_y)
        gx1 = min(vx1 - 4, cx + gr_x)
        gy1 = min(vy1 - 4, cy + gr_y)
        if gx1 > gx0 + 4 and gy1 > gy0 + 4:
            gcol = lerp_rgb((18, 28, 52), (56, 189, 248), (1.0 - phase) * 0.42)
            draw.ellipse([gx0, gy0, gx1, gy1], outline=gcol, width=1)

    # 2. Gravitational-lensing light-bending arcs (top & bottom lensed halo of backside disk + photon rays)
    lens_pulse = 0.5 + 0.5 * math.sin(t * 3.2)
    lens_radii = [
        (int(eh_r * 1.42), int(eh_r * 1.32), (251, 146, 60), 4),
        (int(eh_r * 1.66), int(eh_r * 1.54), (245, 158, 11), 3),
        (int(eh_r * 1.92), int(eh_r * 1.76), (56, 189, 248) if stage != 0 else (217, 119, 6), 2),
    ]
    for l_idx, (lrx, lry, lcol, lw) in enumerate(lens_radii):
        lx0 = max(vx0 + 4, cx - lrx)
        ly0 = max(vy0 + 4, cy - lry)
        lx1 = min(vx1 - 4, cx + lrx)
        ly1 = min(vy1 - 4, cy + lry)
        if lx1 > lx0 + 8 and ly1 > ly0 + 8:
            shimmer = (t * 70.0 + l_idx * 42.0) % 360.0
            # Upper gravitationally lensed Einstein arch
            draw.arc([lx0, ly0, lx1, ly1], start=192 + (l_idx * 4), end=348 - (l_idx * 4), fill=lcol, width=lw)
            # Moving bright relativistic lensing streak gliding across upper arch
            arc_s = 200 + int((shimmer * 0.35) % 105)
            draw.arc([lx0, ly0, lx1, ly1], start=arc_s, end=min(352, arc_s + 38), fill=(254, 240, 138), width=lw + 1)
            # Lower gravitationally lensed arch (inverted backside image)
            draw.arc([lx0, ly0, lx1, ly1], start=18 + (l_idx * 4), end=162 - (l_idx * 4), fill=lerp_rgb(lcol, (180, 83, 9), 0.35), width=max(2, lw - 1))

    # Animated bent starlight photon trajectories curving past the black hole
    n_rays = 6 if stage == 2 else 4
    for ray_i in range(n_rays):
        side = -1 if ray_i % 2 == 0 else 1
        impact_b = eh_r * (1.35 + (ray_i // 2) * 0.42)
        pts: List[Tuple[int, int]] = []
        steps = 22
        for k in range(steps + 1):
            u = -1.0 + 2.0 * (k / float(steps))
            rx_p = cx + u * (vw * 0.45)
            # Deflection pulls ray sharply inward near x = cx (gravitational lensing bend)
            bend = (eh_r * 0.62) / (1.0 + (u * 2.6) ** 2)
            ry_p = cy + side * (impact_b - bend * (1.0 + 0.25 * math.sin(t * 2.5 + ray_i)))
            if vx0 + 4 <= rx_p <= vx1 - 4 and vy0 + 4 <= ry_p <= vy1 - 4:
                pts.append((int(rx_p), int(ry_p)))
        if len(pts) >= 2:
            ray_col = (56, 189, 248) if (stage == 2 or ray_i % 2 == 0) else (251, 191, 36)
            draw.line(pts, fill=lerp_rgb((30, 41, 59), ray_col, 0.55 if stage != 2 else 0.82), width=2)
            # Glowing photon packet racing along the bent light ray
            p_prog = (t * (0.65 + 0.14 * ray_i) + ray_i * 0.27) % 1.0
            p_idx = min(len(pts) - 1, int(p_prog * (len(pts) - 1)))
            ppx, ppy = pts[p_idx]
            pr_dot = 5 if stage == 2 else 4
            draw.ellipse([ppx - pr_dot, ppy - pr_dot, ppx + pr_dot, ppy + pr_dot], fill=(255, 255, 255), outline=ray_col, width=2)

    # 3. Back half of glowing golden-orange/amber swirling accretion disk (behind event horizon)
    n_bands = 7
    for bi in range(n_bands, 0, -1):
        frac = bi / float(n_bands)
        rx_b = int(lerp(eh_r * 1.18, disk_rx, frac))
        ry_b = max(10, int(lerp(eh_r * 0.34, disk_ry, frac)))
        bx0, by0, bx1, by1 = max(vx0 + 4, cx - rx_b), max(vy0 + 4, cy - ry_b), min(vx1 - 4, cx + rx_b), min(vy1 - 4, cy + ry_b)
        if bx1 > bx0 + 6 and by1 > by0 + 6:
            band_col = lerp_rgb((254, 240, 138), (194, 65, 12), frac)
            draw.arc([bx0, by0, bx1, by1], start=180, end=360, fill=band_col, width=max(3, int(7 - frac * 3)))
            # Swirling hot plasma filament on back disk
            swirl_a = 185 + int((t * (110.0 + (n_bands - bi) * 26.0) + bi * 31) % 140)
            draw.arc([bx0, by0, bx1, by1], start=swirl_a, end=min(358, swirl_a + 32), fill=(255, 237, 213), width=max(2, int(5 - frac * 2)))

    # 4. Pitch-black Schwarzschild Event Horizon core + bright cyan/gold photon ring
    # Outer golden-amber glow halo around photon sphere
    halo_r = eh_r + int(7 + 3 * lens_pulse)
    draw.ellipse([cx - halo_r, cy - halo_r, cx + halo_r, cy + halo_r], fill=(28, 18, 12), outline=(251, 146, 60), width=4)
    # Bright cyan/gold photon ring
    pr_r = eh_r + 3
    ring_col = lerp_rgb((253, 224, 71), (34, 211, 238), 0.55 if stage == 1 else (0.35 + 0.25 * math.sin(t * 4.0)))
    draw.ellipse([cx - pr_r, cy - pr_r, cx + pr_r, cy + pr_r], fill=(2, 4, 10), outline=ring_col, width=4)
    # Rotating relativistic hot-spot arc along photon ring
    hot_a = int((t * 165.0) % 360.0)
    draw.arc([cx - pr_r - 1, cy - pr_r - 1, cx + pr_r + 1, cy + pr_r + 1], start=hot_a, end=(hot_a + 70) % 360, fill=(255, 255, 255), width=3)
    # Pitch-black Event Horizon interior
    inner_eh = max(12, eh_r - 2)
    draw.ellipse([cx - inner_eh, cy - inner_eh, cx + inner_eh, cy + inner_eh], fill=(2, 4, 10), outline=(56, 189, 248) if stage == 1 else (251, 191, 36), width=2)
    # Crisp Rs radius vector inside event horizon
    rs_ang = -0.55 + 0.15 * math.sin(t * 2.0)
    rs_ex = int(cx + inner_eh * math.cos(rs_ang))
    rs_ey = int(cy + inner_eh * math.sin(rs_ang))
    draw.line([(cx, cy), (rs_ex, rs_ey)], fill=(34, 211, 238), width=2)
    draw.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(255, 255, 255))
    draw.text((cx - 12, cy + 6), "Rs", font=fonts["mono_xs"], fill=(34, 211, 238))

    # 5. Front half of swirling accretion disk (passes IN FRONT of pitch-black core!)
    for bi in range(n_bands, 0, -1):
        frac = bi / float(n_bands)
        rx_f = int(lerp(eh_r * 1.15, disk_rx, frac))
        ry_f = max(10, int(lerp(eh_r * 0.34, disk_ry, frac)))
        fx0, fy0, fx1, fy1 = max(vx0 + 4, cx - rx_f), max(vy0 + 4, cy - ry_f), min(vx1 - 4, cx + rx_f), min(vy1 - 4, cy + ry_f)
        if fx1 > fx0 + 6 and fy1 > fy0 + 6:
            # Left side Doppler-boosted golden-white; right side deep amber-orange
            band_col = lerp_rgb((254, 240, 138), (234, 88, 12), frac)
            draw.arc([fx0, fy0, fx1, fy1], start=0, end=180, fill=band_col, width=max(4, int(8 - frac * 3)))
            # Fast swirling bright plasma arc along front disk
            swirl_f = int((t * (145.0 + (n_bands - bi) * 32.0) + bi * 47) % 145)
            draw.arc([fx0, fy0, fx1, fy1], start=swirl_f, end=min(178, swirl_f + 36), fill=(255, 251, 235), width=max(2, int(5 - frac * 2)))

    # 6. Orbiting relativistic plasma particles with motion trails (36 particles -> high 30fps motion delta)
    n_plasma = 36
    for pi in range(n_plasma):
        orbit_f = 0.14 + (pi % 9) * 0.105
        prx = lerp(eh_r * 1.24, disk_rx * 1.03, orbit_f)
        pry = lerp(eh_r * 0.38, disk_ry * 1.05, orbit_f)
        # Inner particles orbit faster (Keplerian omega ~ r^-1.5)
        omega = 3.8 / max(0.35, orbit_f ** 0.85)
        ang_now = pi * 1.37 + t * omega
        ang_prev = ang_now - 0.24
        px_now = int(cx + math.cos(ang_now) * prx)
        py_now = int(cy + math.sin(ang_now) * pry)
        px_prev = int(cx + math.cos(ang_prev) * prx)
        py_prev = int(cy + math.sin(ang_prev) * pry)
        # Skip particles hidden behind the black hole core on the back half
        is_back = math.sin(ang_now) < 0.0
        if is_back and math.hypot(px_now - cx, py_now - cy) < eh_r + 2:
            continue
        if vx0 + 5 < px_now < vx1 - 5 and vy0 + 5 < py_now < vy1 - 5:
            # Doppler beaming: approaching left side is hotter bright gold/cyan; receding right side is amber-orange
            doppler = max(0.0, min(1.0, (cx - px_now) / max(1.0, disk_rx) * 0.5 + 0.5))
            pcol = lerp_rgb((249, 115, 22), (254, 240, 138), doppler)
            if pi % 6 == 0:
                pcol = lerp_rgb(pcol, (34, 211, 238), 0.55)
            draw.line([(px_prev, py_prev), (px_now, py_now)], fill=pcol, width=3 if not is_back else 2)
            pr_sz = (5 if doppler > 0.65 else 4) if not is_back else 3
            draw.ellipse([px_now - pr_sz, py_now - pr_sz, px_now + pr_sz, py_now + pr_sz], fill=(255, 255, 255) if doppler > 0.72 else pcol)

    # Scene 2 extra: relativistic polar jet / tidal spaghettification probe
    if stage == 2:
        jet_h = int(vh * (0.34 + 0.08 * math.sin(t * 5.0)))
        for sgn in (-1, 1):
            jy_end = max(vy0 + 8, min(vy1 - 8, cy + sgn * jet_h))
            draw.line([(cx, cy + sgn * (eh_r + 4)), (cx, jy_end)], fill=(56, 189, 248), width=4)
            draw.line([(cx, cy + sgn * (eh_r + 4)), (cx, jy_end)], fill=(224, 242, 254), width=2)

    # 7. Live Clock & Gravitational Time-Dilation Indicator Panel
    px0, py0, px1, py1 = panel_rect
    pw, ph = max(80, px1 - px0), max(80, py1 - py0)
    draw.rounded_rectangle([px0, py0, px1, py1], radius=16, fill=(11, 19, 36), outline=(51, 65, 85), width=2)

    # Oscillating probe radius r/Rs -> live gravitational time-dilation factor sqrt(1 - Rs/r)
    r_over_rs = 1.08 + 1.12 * (0.5 + 0.5 * math.sin(t * 1.65 + stage * 1.1))
    dilation = math.sqrt(max(0.02, 1.0 - 1.0 / r_over_rs))
    ang_far = t * 4.2 - math.pi / 2.0
    ang_near = (t * 4.2 * dilation) - math.pi / 2.0

    def _draw_clock(ccx: int, ccy: int, cr: int, hand_ang: float, rim_col: Tuple[int, int, int], lbl: str, val_txt: str) -> None:
        cr = max(18, cr)
        draw.ellipse([ccx - cr, ccy - cr, ccx + cr, ccy + cr], fill=(8, 14, 28), outline=rim_col, width=3)
        # 12 tick marks
        for tk in range(12):
            ta = tk * (math.pi / 6.0)
            tx0 = int(ccx + (cr - 5) * math.cos(ta))
            ty0 = int(ccy + (cr - 5) * math.sin(ta))
            tx1 = int(ccx + (cr - 2) * math.cos(ta))
            ty1 = int(ccy + (cr - 2) * math.sin(ta))
            draw.line([(tx0, ty0), (tx1, ty1)], fill=(148, 163, 184), width=1)
        # Animated sweep hand + trail arc
        hx = int(ccx + (cr - 7) * math.cos(hand_ang))
        hy = int(ccy + (cr - 7) * math.sin(hand_ang))
        draw.line([(ccx, ccy), (hx, hy)], fill=rim_col, width=3)
        draw.ellipse([ccx - 3, ccy - 3, ccx + 3, ccy + 3], fill=(255, 255, 255))
        if ccx + cr + 12 < px1 - 8:
            draw.text((ccx + cr + 10, ccy - 18), lbl, font=fonts["mono_xs"], fill=rim_col)
            draw.text((ccx + cr + 10, ccy + 4), val_txt, font=fonts["mono_xs"], fill=(226, 232, 240))

    if is_tall:
        draw.text((px0 + 16, py0 + 10), f"GIÃN NỞ THỜI GIAN TRỰC TIẾP  |  r = {r_over_rs:.2f} Rs  |  τ = {dilation:.2f}t", font=fonts["mono_xs"], fill=(251, 191, 36))
        clk_r = max(20, min(34, (ph - 84) // 2))
        clk_y = py0 + 44 + clk_r
        _draw_clock(px0 + 24 + clk_r, clk_y, clk_r, ang_far, (34, 211, 238), "XA HỐ ĐEN (r=∞)", "1.00x chuẩn")
        _draw_clock(px0 + pw // 2 + 12 + clk_r, clk_y, clk_r, ang_near, (251, 146, 60), f"GẦN Rs ({r_over_rs:.2f}Rs)", f"{dilation:.2f}x chậm!")
        # Bottom dilation bar
        bar_y0 = max(clk_y + clk_r + 12, py1 - 28)
        bar_y1 = min(py1 - 10, bar_y0 + 16)
        if bar_y1 > bar_y0 + 4:
            bx_l, bx_r = px0 + 16, px1 - 16
            draw.rounded_rectangle([bx_l, bar_y0, bx_r, bar_y1], radius=6, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
            fw = max(12, int((bx_r - bx_l) * dilation))
            draw.rounded_rectangle([bx_l, bar_y0, min(bx_r, bx_l + fw), bar_y1], radius=6, fill=lerp_rgb((244, 63, 94), (34, 211, 238), dilation))
    else:
        draw.text((px0 + 14, py0 + 12), "GIÃN NỞ THỜI GIAN", font=fonts["mono_xs"], fill=(251, 191, 36))
        draw.text((px0 + 14, py0 + 36), f"r = {r_over_rs:.2f} Rs | τ = {dilation:.2f}t", font=fonts["mono_xs"], fill=(203, 213, 225))
        clk_r = max(20, min(36, (ph - 150) // 4))
        c1_y = py0 + 76 + clk_r
        c2_y = min(py1 - 56 - clk_r, c1_y + clk_r * 2 + 24)
        _draw_clock(px0 + 20 + clk_r, c1_y, clk_r, ang_far, (34, 211, 238), "XA (r=∞)", "1.00x")
        if c2_y > c1_y + clk_r:
            _draw_clock(px0 + 20 + clk_r, c2_y, clk_r, ang_near, (251, 146, 60), "GẦN Rs", f"{dilation:.2f}x")
        bar_y0 = py1 - 32
        bar_y1 = py1 - 14
        if bar_y1 > bar_y0 + 4:
            bx_l, bx_r = px0 + 14, px1 - 14
            draw.rounded_rectangle([bx_l, bar_y0, bx_r, bar_y1], radius=6, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
            fw = max(12, int((bx_r - bx_l) * dilation))
            draw.rounded_rectangle([bx_l, bar_y0, min(bx_r, bx_l + fw), bar_y1], radius=6, fill=lerp_rgb((244, 63, 94), (34, 211, 238), dilation))

    footers = [
        "Rs = 2GM / c² — Nén Trái Đất thành Hố Đen: bán kính chỉ còn 8.87mm!",
        "Gần Chân trời Rs, đồng hồ chậm lại: τ = t·√(1 - Rs/r)!",
        "Không-thời gian uốn cong bẻ tia sáng thành Vòng Photon!",
    ]
    draw.text((x0 + pad, y1 - 44), footers[stage], font=fonts["mono_xs"], fill=hdr_col)


def draw_bayes_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """
    Bayes Theorem 30fps visualization:
      - Animated 10x10 base-rate population dot grid (100 individuals) with a
        sweeping neon scanning beam highlighting True Positives (glowing emerald)
        vs False Positives (amber)
      - Live Prior -> Likelihood -> Posterior animated probability bars
        computing P(A|B) = P(B|A)·P(A) / P(B) in real time
      - Responsive 9:16 & 16:9 layout with strong inter-frame motion delta
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    is_tall = h > w * 0.85
    pad = 22 if is_tall else 18
    stage = min(2, scene_idx)

    headers = [
        ("NGHỊCH LÝ TỈ LỆ NỀN (10×10): DƯƠNG TÍNH THẬT vs DƯƠNG TÍNH GIẢ", (52, 211, 153)),
        ("ĐỊNH LÝ BAYES: P(A|B) = P(B|A)·P(A) / P(B)", (34, 211, 238)),
        ("CẬP NHẬT LIÊN TIẾP: BẰNG CHỨNG MỚI ĐẨY HẬU NGHIỆM -> 96%+", (251, 191, 36)),
    ]
    hdr_txt, hdr_col = headers[stage]
    draw.text((x0 + pad, y0 + 18), hdr_txt, font=fonts["mono_xs"], fill=hdr_col)

    # Responsive sub-rects: 10x10 population dot grid + Prior->Likelihood->Posterior panel
    if is_tall:
        gx0 = x0 + pad
        gx1 = x1 - pad
        gy0 = y0 + 54
        gy1 = y0 + int(h * 0.59)
        panel_rect = (x0 + pad, gy1 + 14, x1 - pad, y1 - 54)
    else:
        gx0 = x0 + pad
        gx1 = x0 + int(w * 0.54)
        gy0 = y0 + 52
        gy1 = y1 - 52
        panel_rect = (gx1 + 16, y0 + 52, x1 - pad, y1 - 52)

    gw = max(120, gx1 - gx0)
    gh = max(120, gy1 - gy0)
    draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=18, fill=(7, 12, 26), outline=(45, 58, 86), width=2)

    # Dynamic Bayes parameters per scene so bars + grid update visibly at 30fps
    sens = 0.99  # P(+|A) = 99% sensitivity
    if stage == 0:
        # Classic medical test paradox: base rate 1% -> 5%, FPR 5% (at 1% prior -> 16.7% posterior)
        prior = 0.01 + 0.04 * (0.5 - 0.5 * math.cos(t_norm * math.pi * 2.0))
        fpr = 0.05
        n_tp_dots = max(1, int(round(prior * 100)))
        n_fp_dots = 5
    elif stage == 1:
        # Base rate sweeps 2% -> 38% to reveal how Prior drives Posterior P(A|B)
        prior = 0.02 + 0.36 * ease_in_out_cubic(t_norm)
        fpr = 0.06
        n_tp_dots = max(2, int(round(prior * 100)))
        n_fp_dots = max(2, int(round((1.0 - prior) * fpr * 100)))
    else:
        # Sequential Bayes updating: 1st test posterior becomes 2nd test prior -> posterior surges to ~97%
        p1 = (sens * 0.01) / (sens * 0.01 + 0.05 * 0.99)  # 0.1667
        p2 = (sens * p1) / (sens * p1 + 0.05 * (1.0 - p1))  # 0.798
        p3 = (sens * p2) / (sens * p2 + 0.05 * (1.0 - p2))  # 0.987
        prior = lerp(p1, p2, ease_in_out_cubic(t_norm))
        fpr = max(0.01, lerp(0.05, 0.015, t_norm))
        n_tp_dots = max(4, int(round(lerp(6, 22, t_norm))))
        n_fp_dots = max(1, int(round(lerp(10, 1, t_norm))))

    p_b = sens * prior + fpr * (1.0 - prior)
    posterior = (sens * prior) / max(1e-6, p_b)
    if stage == 2 and t_norm > 0.85:
        posterior = max(posterior, lerp(0.92, 0.985, (t_norm - 0.85) / 0.15))

    # Deterministic spread indices for TP (emerald) and FP (amber) across 100 cells
    # Pick well-distributed cells so the scanning beam hits them throughout the sweep
    tp_order = [
        12, 34, 56, 78, 25, 47, 69, 81, 16, 38,
        52, 74, 21, 43, 65, 87, 14, 36, 58, 72,
        29, 41, 63, 85, 18, 32, 54, 76, 23, 45,
        67, 89, 10, 30, 50, 70, 90, 27, 49, 61,
    ]
    fp_order = [
        15, 42, 68, 84, 27, 53, 79, 31, 64, 92,
        19, 48, 73, 88, 22, 57, 82, 35, 62, 95,
    ]
    tp_set = set(tp_order[: min(len(tp_order), n_tp_dots)])
    fp_set = set(idx for idx in fp_order if idx not in tp_set)
    fp_list = [idx for idx in fp_order if idx not in tp_set][:n_fp_dots]
    fp_set = set(fp_list)

    # Legend strip at top of grid
    leg_y = gy0 + 12
    draw.ellipse([gx0 + 16, leg_y + 3, gx0 + 28, leg_y + 15], fill=(16, 185, 129), outline=(167, 243, 208), width=2)
    draw.text((gx0 + 34, leg_y), f"TP THẬT ({len(tp_set)})", font=fonts["mono_xs"], fill=(52, 211, 153))
    mid_leg_x = gx0 + gw // 2 - 20
    draw.ellipse([mid_leg_x, leg_y + 3, mid_leg_x + 12, leg_y + 15], fill=(245, 158, 11), outline=(254, 240, 138), width=2)
    draw.text((mid_leg_x + 18, leg_y), f"FP GIẢ ({len(fp_set)})", font=fonts["mono_xs"], fill=(251, 191, 36))

    # 10x10 dot grid geometry
    grid_top = gy0 + 42
    grid_bot = gy1 - 16
    grid_left = gx0 + 20
    grid_right = gx1 - 20
    grid_w = max(80, grid_right - grid_left)
    grid_h = max(80, grid_bot - grid_top)
    cell_w = grid_w / 10.0
    cell_h = grid_h / 10.0
    dot_r = max(5, min(14, int(min(cell_w, cell_h) * 0.34)))

    # Sweeping neon scanner beam across columns (continuous 30fps motion)
    scan_u = (t * 0.42 + stage * 0.31) % 1.0
    scan_x = int(lerp(grid_left, grid_right, scan_u))
    beam_w = max(24, int(grid_w * 0.14))

    # Soft multi-band trailing glow behind scanning beam
    for bi in range(4):
        bx_r = scan_x - bi * (beam_w // 4)
        bx_l = max(grid_left, bx_r - (beam_w // 3))
        bx_r = min(grid_right, bx_r)
        if bx_r > bx_l + 2 and grid_bot > grid_top + 4:
            beam_col = lerp_rgb((10, 26, 44), (34, 211, 238), (4 - bi) / 9.0)
            draw.rectangle([bx_l, grid_top, bx_r, grid_bot], fill=beam_col)

    # Subtle grid guide lines
    for gi in range(10):
        gy_line = int(grid_top + (gi + 0.5) * cell_h)
        draw.line([(grid_left, gy_line), (grid_right, gy_line)], fill=(18, 29, 48), width=1)

    pulse_fast = 0.5 + 0.5 * math.sin(t * 6.5)

    # Render 100 population dots
    for idx in range(100):
        row = idx // 10
        col = idx % 10
        cx = int(grid_left + (col + 0.5) * cell_w)
        cy = int(grid_top + (row + 0.5) * cell_h)
        dist_scan = abs(cx - scan_x)
        in_beam = dist_scan < beam_w * 0.85
        scanned = cx <= scan_x + 4

        if idx in tp_set:
            # Glowing Emerald True Positive!
            glow_r = dot_r + (6 if in_beam else int(3 + 3 * pulse_fast))
            ring_col = (110, 231, 183) if in_beam else (16, 185, 129)
            draw.ellipse([cx - glow_r, cy - glow_r, cx + glow_r, cy + glow_r], outline=ring_col, width=2)
            fill_c = (167, 243, 208) if in_beam else (16, 185, 129)
            draw.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=fill_c, outline=(236, 253, 245), width=2)
        elif idx in fp_set:
            # Amber False Positive!
            glow_r = dot_r + (5 if in_beam else int(2 + 2 * (1.0 - pulse_fast)))
            ring_col = (253, 224, 71) if in_beam else (245, 158, 11)
            draw.ellipse([cx - glow_r, cy - glow_r, cx + glow_r, cy + glow_r], outline=ring_col, width=2)
            fill_c = (253, 224, 71) if in_beam else (245, 158, 11)
            draw.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=fill_c, outline=(254, 249, 195), width=2)
        else:
            # Healthy / True Negative baseline dot
            r_tn = max(3, dot_r - 2)
            if in_beam:
                c_tn = lerp_rgb((42, 58, 86), (56, 189, 248), max(0.0, 1.0 - dist_scan / max(1.0, beam_w)))
                draw.ellipse([cx - r_tn - 1, cy - r_tn - 1, cx + r_tn + 1, cy + r_tn + 1], fill=c_tn)
            else:
                c_tn = (34, 48, 74) if scanned else (24, 36, 58)
                draw.ellipse([cx - r_tn, cy - r_tn, cx + r_tn, cy + r_tn], fill=c_tn)

    # Crisp neon leading edge of the scanning beam
    draw.line([(scan_x, grid_top - 4), (scan_x, grid_bot + 4)], fill=(34, 211, 238), width=4)
    draw.line([(scan_x, grid_top - 4), (scan_x, grid_bot + 4)], fill=(224, 242, 254), width=2)

    # 2. Live Prior -> Likelihood -> Posterior animated probability bars panel
    px0, py0, px1, py1 = panel_rect
    pw, ph = max(120, px1 - px0), max(100, py1 - py0)
    draw.rounded_rectangle([px0, py0, px1, py1], radius=16, fill=(11, 19, 36), outline=(51, 65, 85), width=2)

    formula_line = "P(A|B) = P(B|A)·P(A) / P(B)"
    draw.text((px0 + 16, py0 + 10), formula_line, font=fonts["mono_xs"], fill=(34, 211, 238))

    # Three live probability bars: Prior P(A), Likelihood P(B|A), Posterior P(A|B)
    bars = [
        ("PRIOR P(A)", prior, (56, 189, 248), f"{prior * 100:.1f}%"),
        ("LIKELIHOOD P(B|A)", sens, (251, 191, 36), f"{sens * 100:.0f}%"),
        ("POSTERIOR P(A|B)", posterior, (16, 185, 129), f"{posterior * 100:.1f}%"),
    ]

    bar_area_top = py0 + 38
    bar_area_bot = py1 - 44
    bar_area_h = max(60, bar_area_bot - bar_area_top)
    row_h = bar_area_h // 3

    for bi, (lbl, val, col, val_str) in enumerate(bars):
        ry = bar_area_top + bi * row_h
        draw.text((px0 + 16, ry), lbl, font=fonts["mono_xs"], fill=(203, 213, 225))
        vb = draw.textbbox((0, 0), val_str, font=fonts["mono_xs"])
        vw_txt = vb[2] - vb[0]
        draw.text((max(px0 + 16, px1 - 16 - vw_txt), ry), val_str, font=fonts["mono_xs"], fill=col)

        track_y0 = ry + 20
        track_y1 = min(py1 - 40, ry + max(28, row_h - 8))
        track_x0 = px0 + 16
        track_x1 = px1 - 16
        if track_y1 > track_y0 + 4 and track_x1 > track_x0 + 16:
            rad = min(6, (track_y1 - track_y0) // 2)
            draw.rounded_rectangle([track_x0, track_y0, track_x1, track_y1], radius=rad, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
            fill_w = max(12, int((track_x1 - track_x0) * max(0.02, min(1.0, val))))
            fill_x1 = min(track_x1, track_x0 + fill_w)
            draw.rounded_rectangle([track_x0, track_y0, fill_x1, track_y1], radius=rad, fill=col)
            # Animated shimmer highlight sliding along each active bar
            shim_u = (t * 0.9 + bi * 0.33) % 1.0
            sx_l = track_x0 + int(max(0, fill_w - 22) * shim_u)
            sx_r = min(fill_x1, sx_l + 18)
            if sx_r > sx_l + 3:
                draw.rounded_rectangle([sx_l, track_y0 + 1, sx_r, track_y1 - 1], radius=max(1, rad - 1), fill=lerp_rgb(col, (255, 255, 255), 0.55))

    # Bottom TP vs FP split meter inside the panel
    split_y0 = py1 - 30
    split_y1 = py1 - 12
    if split_y1 > split_y0 + 4 and px1 - px0 > 60:
        sx0, sx1 = px0 + 16, px1 - 16
        tp_ratio = max(0.05, min(0.95, posterior))
        split_mid = sx0 + int((sx1 - sx0) * tp_ratio)
        rad_s = min(6, (split_y1 - split_y0) // 2)
        draw.rounded_rectangle([sx0, split_y0, sx1, split_y1], radius=rad_s, fill=(245, 158, 11))
        if split_mid > sx0 + 6:
            draw.rounded_rectangle([sx0, split_y0, split_mid, split_y1], radius=rad_s, fill=(16, 185, 129))
        draw.text((sx0 + 8, split_y0 + 1), f"TP {posterior * 100:.1f}%", font=fonts["mono_xs"], fill=(6, 14, 24))

    footers = [
        "1% bệnh × 99% nhạy vs 99% khỏe × 5% dương giả -> P(A|+) chỉ 16.7%!",
        "Bayes: P(A|B) = P(B|A)·P(A) / P(B) — Tỉ lệ nền quyết định!",
        "Hậu nghiệm cũ thành Tiền nghiệm mới -> AI & Y khoa!",
    ]
    draw.text((x0 + pad, y1 - 44), footers[stage], font=fonts["mono_xs"], fill=hdr_col)


def draw_pagerank_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """
    PageRank 30fps visualization:
      - Animated 6-node directed web graph (A..F) with glowing link-vote packets
        traveling smoothly along directed edges with neon comet trails
      - Node radii and concentric neon halos scaling dynamically with each page's
        live PageRank score
      - Live power-iteration convergence bars (d = 0.85) across both 9:16 and 16:9
        layouts with strong inter-frame motion delta (> 1.5)
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    is_tall = h > w * 0.85
    pad = 22 if is_tall else 18
    stage = min(2, scene_idx)

    headers = [
        ("ĐỒ THỊ WEB 6 TRANG: MỖI LIÊN KẾT LÀ 1 PHIẾU BẦU QUYỀN LỰC", (34, 211, 238)),
        ("HỆ SỐ D = 0.85: CHUYỂN PHIẾU THEO LINK + 15% NHẢY NGẪU NHIÊN", (251, 191, 36)),
        ("LẶP LŨY THỪA MARKOV: HỘI TỤ XẾP HẠNG GOOGLE SEARCH!", (52, 211, 153)),
    ]
    hdr_txt, hdr_col = headers[stage]
    draw.text((x0 + pad, y0 + 18), hdr_txt, font=fonts["mono_xs"], fill=hdr_col)

    # Responsive sub-rects: 6-node directed web graph + live power-iteration convergence bars
    if is_tall:
        gx0 = x0 + pad
        gx1 = x1 - pad
        gy0 = y0 + 54
        gy1 = y0 + int(h * 0.57)
        panel_rect = (x0 + pad, gy1 + 14, x1 - pad, y1 - 54)
    else:
        gx0 = x0 + pad
        gx1 = x0 + int(w * 0.56)
        gy0 = y0 + 52
        gy1 = y1 - 52
        panel_rect = (gx1 + 16, y0 + 52, x1 - pad, y1 - 52)

    gw = max(140, gx1 - gx0)
    gh = max(140, gy1 - gy0)
    draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=18, fill=(7, 12, 26), outline=(45, 58, 86), width=2)

    # 6-node directed web graph topology (strongly connected, aperiodic)
    labels = ["A", "B", "C", "D", "E", "F"]
    n_nodes = 6
    edges: List[Tuple[int, int]] = [
        (1, 0), (2, 0), (3, 0), (4, 0),  # 4 incoming votes to Hub A
        (0, 1), (0, 2),                  # Hub A passes authority to B & C
        (2, 1), (5, 1),                  # C, F -> B
        (3, 2), (5, 2),                  # D, F -> C
        (1, 3), (4, 3),                  # B, E -> D
        (2, 4), (5, 4),                  # C, F -> E
        (3, 5), (4, 5),                  # D, E -> F
    ]
    out_deg = [0] * n_nodes
    for u, _v in edges:
        out_deg[u] += 1

    # Exact power iteration sequence with damping factor d = 0.85
    d_damp = 0.85
    max_iters = 18
    pr_states: List[List[float]] = [[1.0 / n_nodes] * n_nodes]
    deltas: List[float] = [0.25]
    for _ in range(max_iters):
        prev = pr_states[-1]
        nxt = [(1.0 - d_damp) / n_nodes] * n_nodes
        for u, v in edges:
            nxt[v] += d_damp * (prev[u] / max(1, out_deg[u]))
        diff = sum(abs(nxt[i] - prev[i]) for i in range(n_nodes))
        pr_states.append(nxt)
        deltas.append(diff)

    # Smoothly advance power iteration across the 3 scenes
    if stage == 0:
        iter_f = lerp(0.0, 3.5, ease_in_out_cubic(t_norm))
    elif stage == 1:
        iter_f = lerp(3.5, 9.5, ease_in_out_cubic(t_norm))
    else:
        iter_f = lerp(9.5, float(max_iters), ease_in_out_cubic(t_norm))

    i_lo = min(max_iters, int(iter_f))
    i_hi = min(max_iters, i_lo + 1)
    frac = iter_f - i_lo
    pr = [lerp(pr_states[i_lo][k], pr_states[i_hi][k], frac) for k in range(n_nodes)]
    cur_delta = lerp(deltas[i_lo], deltas[i_hi], frac)

    # Node colors & responsive normalized coordinates inside graph canvas
    node_cols = [
        (251, 191, 36),  # A - Gold authority hub
        (34, 211, 238),  # B - Cyan
        (56, 189, 248),  # C - Sky
        (52, 211, 153),  # D - Emerald
        (168, 85, 247),  # E - Violet
        (244, 114, 182), # F - Rose
    ]
    rel_pos = [
        (0.50, 0.46),  # A (center hub)
        (0.21, 0.24),  # B (top-left)
        (0.79, 0.24),  # C (top-right)
        (0.17, 0.75),  # D (bottom-left)
        (0.83, 0.75),  # E (bottom-right)
        (0.50, 0.84),  # F (bottom-center)
    ]
    inner_x0, inner_x1 = gx0 + 24, gx1 - 24
    inner_y0, inner_y1 = gy0 + 24, gy1 - 22
    coords = [
        (int(lerp(inner_x0, inner_x1, rx)), int(lerp(inner_y0, inner_y1, ry)))
        for rx, ry in rel_pos
    ]

    # Dynamic node radii scaled by live PageRank score
    min_dim = min(gw, gh)
    base_r_min = max(14, int(min_dim * 0.048))
    base_r_max = max(base_r_min + 12, int(min_dim * 0.115))
    pr_min, pr_max = 0.05, 0.36
    node_radii: List[int] = []
    for k in range(n_nodes):
        norm_sc = max(0.0, min(1.0, (pr[k] - pr_min) / (pr_max - pr_min)))
        breath = 2.0 * math.sin(t * 4.5 + k * 1.1)
        node_radii.append(max(12, int(lerp(base_r_min, base_r_max, norm_sc) + breath)))

    # Expanding neon authority radar waves centered on Hub A (continuous 30fps motion)
    ax_c, ay_c = coords[0]
    max_wave_r = max(40, int(min(gw, gh) * 0.44))
    for wi in range(3):
        wu = (t * 0.42 + wi / 3.0) % 1.0
        wr = max(18, int(lerp(node_radii[0] + 6, max_wave_r, wu)))
        wcol = lerp_rgb((251, 191, 36) if stage == 2 else (34, 211, 238), (11, 20, 40), wu * 0.85)
        bx0 = max(gx0 + 4, ax_c - wr)
        by0 = max(gy0 + 4, ay_c - wr)
        bx1 = min(gx1 - 4, ax_c + wr)
        by1 = min(gy1 - 4, ay_c + wr)
        if bx1 > bx0 + 8 and by1 > by0 + 8:
            draw.ellipse([bx0, by0, bx1, by1], outline=wcol, width=2)

    # Sweeping vertical telemetry scan line inside graph box for crisp 30fps motion
    scan_u = (t * 0.36 + stage * 0.29) % 1.0
    scan_x = int(lerp(gx0 + 14, gx1 - 14, scan_u))
    for si in range(3):
        sl = max(gx0 + 6, scan_x - (si + 1) * 14)
        sr = min(gx1 - 6, scan_x - si * 14)
        if sr > sl + 2 and gy1 - 6 > gy0 + 6:
            draw.rectangle([sl, gy0 + 6, sr, gy1 - 6], fill=lerp_rgb((10, 22, 42), (34, 211, 238), (3 - si) / 14.0))

    # Draw directed edges + arrowheads + glowing link-vote packets traveling along edges
    for ei, (u, v) in enumerate(edges):
        x_u, y_u = coords[u]
        x_v, y_v = coords[v]
        dx, dy = float(x_v - x_u), float(y_v - y_u)
        dist = max(1.0, math.hypot(dx, dy))
        ux, uy = dx / dist, dy / dist

        # Slight perpendicular offset so bidirectional edges (A<->B, A<->C) never collide
        perp_off = 6.0 if (v, u) in edges else 0.0
        px_off, py_off = -uy * perp_off, ux * perp_off

        sx = x_u + ux * (node_radii[u] + 5) + px_off
        sy = y_u + uy * (node_radii[u] + 5) + py_off
        ex = x_v - ux * (node_radii[v] + 9) + px_off
        ey = y_v - uy * (node_radii[v] + 9) + py_off

        vote_weight = pr[u] / max(1, out_deg[u])
        is_hub_vote = (v == 0)
        edge_col = lerp_rgb((42, 62, 94), node_cols[u], 0.55 if is_hub_vote else 0.32)
        edge_w = 3 if (is_hub_vote or vote_weight > 0.08) else 2
        draw.line([(sx, sy), (ex, ey)], fill=edge_col, width=edge_w)

        # Crisp directional arrowhead near target node v
        ah_len = 10.0
        ah_wid = 5.5
        p_tip = (ex, ey)
        p_l = (ex - ux * ah_len - uy * ah_wid, ey - uy * ah_len + ux * ah_wid)
        p_r = (ex - ux * ah_len + uy * ah_wid, ey - uy * ah_len - ux * ah_wid)
        draw.polygon([p_tip, p_l, p_r], fill=lerp_rgb(edge_col, (255, 255, 255), 0.35))

        # 2 glowing link-vote packets smoothly traveling from u -> v with comet trail
        pkt_speed = 0.55 + 0.14 * (ei % 3) + (0.18 if is_hub_vote else 0.0)
        for pi in range(2):
            pu = (t * pkt_speed + ei * 0.19 + pi * 0.5) % 1.0
            px_p = lerp(sx, ex, pu)
            py_p = lerp(sy, ey, pu)
            tail_u = max(0.0, pu - 0.16)
            tx_p = lerp(sx, ex, tail_u)
            ty_p = lerp(sy, ey, tail_u)

            pkt_col = (253, 224, 71) if is_hub_vote else node_cols[u]
            draw.line([(tx_p, ty_p), (px_p, py_p)], fill=lerp_rgb(pkt_col, (255, 255, 255), 0.25), width=4)
            prad = 6 if is_hub_vote else 5
            draw.ellipse([px_p - prad - 3, py_p - prad - 3, px_p + prad + 3, py_p + prad + 3], outline=pkt_col, width=2)
            draw.ellipse([px_p - prad, py_p - prad, px_p + prad, py_p + prad], fill=(255, 255, 255), outline=pkt_col, width=2)

    # Random surfer teleportation pulse ring in Stage 1 & 2 (illustrating (1-d) = 0.15)
    if stage >= 1:
        tele_idx = int(t * 1.4) % n_nodes
        tx_c, ty_c = coords[tele_idx]
        tele_u = (t * 1.4) % 1.0
        tr = node_radii[tele_idx] + 6 + int(22 * tele_u)
        tcol = lerp_rgb((251, 191, 36), (12, 20, 38), tele_u * 0.75)
        draw.ellipse([tx_c - tr, ty_c - tr, tx_c + tr, ty_c + tr], outline=tcol, width=3)

    # Draw 6 web page nodes with dynamic radii & concentric neon halos scaling with PageRank score
    for k in range(n_nodes):
        cx, cy = coords[k]
        rad = node_radii[k]
        col = node_cols[k]
        norm_sc = max(0.0, min(1.0, (pr[k] - pr_min) / (pr_max - pr_min)))
        halo_extra = int(6 + 10 * norm_sc + 4 * math.sin(t * 5.2 + k))

        # Outer & inner neon halos
        r_h2 = rad + halo_extra + 5
        r_h1 = rad + max(4, halo_extra // 2)
        draw.ellipse([cx - r_h2, cy - r_h2, cx + r_h2, cy + r_h2], outline=lerp_rgb(col, (15, 23, 42), 0.55), width=2)
        draw.ellipse([cx - r_h1, cy - r_h1, cx + r_h1, cy + r_h1], outline=col, width=3)

        # Node core
        core_fill = lerp_rgb((15, 23, 42), col, 0.28 + 0.35 * norm_sc)
        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=core_fill, outline=(248, 250, 252) if k == 0 else col, width=3)

        # Centered page letter + live percentage score
        lbl = labels[k]
        pct_str = f"{pr[k] * 100:.0f}%"
        lb = draw.textbbox((0, 0), lbl, font=fonts["bold_sm"])
        lw, lh = lb[2] - lb[0], lb[3] - lb[1]
        pb = draw.textbbox((0, 0), pct_str, font=fonts["mono_xs"])
        pw_t, ph_t = pb[2] - pb[0], pb[3] - pb[1]
        draw.text((cx - lw // 2, cy - lh - 1), lbl, font=fonts["bold_sm"], fill=(255, 255, 255))
        draw.text((cx - pw_t // 2, cy + 2), pct_str, font=fonts["mono_xs"], fill=lerp_rgb(col, (255, 255, 255), 0.45))

        # Rank #1 crown badge on top-ranked hub A
        if k == 0 and pr[0] > 0.22:
            badge_s = "#1 TOP"
            bb = draw.textbbox((0, 0), badge_s, font=fonts["mono_xs"])
            bw_b = bb[2] - bb[0] + 12
            bx0 = cx - bw_b // 2
            by0 = max(gy0 + 6, cy - rad - 26)
            if by0 + 20 > by0 + 4:
                draw.rounded_rectangle([bx0, by0, bx0 + bw_b, by0 + 20], radius=8, fill=(251, 191, 36))
                draw.text((bx0 + 6, by0 + 1), badge_s, font=fonts["mono_xs"], fill=(15, 23, 42))

    # 2. Live Power-Iteration Convergence Bars Panel (d = 0.85)
    px0, py0, px1, py1 = panel_rect
    pw, ph = max(140, px1 - px0), max(120, py1 - py0)
    draw.rounded_rectangle([px0, py0, px1, py1], radius=16, fill=(11, 19, 36), outline=(51, 65, 85), width=2)

    status_left = f"d = 0.85  |  ITER k = {int(round(iter_f)):02d}"
    status_right = f"Δ = {cur_delta:.4f}"
    draw.text((px0 + 16, py0 + 10), status_left, font=fonts["mono_xs"], fill=(34, 211, 238))
    srb = draw.textbbox((0, 0), status_right, font=fonts["mono_xs"])
    srw = srb[2] - srb[0]
    delta_col = (52, 211, 153) if cur_delta < 0.01 else (251, 191, 36)
    draw.text((max(px0 + 16, px1 - 16 - srw), py0 + 10), status_right, font=fonts["mono_xs"], fill=delta_col)

    bars_top = py0 + 38
    bars_bot = py1 - 14
    bars_h = max(72, bars_bot - bars_top)
    row_h = max(12, bars_h // n_nodes)

    for k in range(n_nodes):
        ry = bars_top + k * row_h
        col = node_cols[k]
        lbl_str = f"{labels[k]}"
        val_str = f"{pr[k] * 100:4.1f}%"

        draw.text((px0 + 16, ry + 1), lbl_str, font=fonts["mono_xs"], fill=col)
        vb = draw.textbbox((0, 0), val_str, font=fonts["mono_xs"])
        vw_t = vb[2] - vb[0]
        draw.text((max(px0 + 48, px1 - 16 - vw_t), ry + 1), val_str, font=fonts["mono_xs"], fill=(248, 250, 252))

        track_x0 = px0 + 44
        track_x1 = max(track_x0 + 24, px1 - 24 - vw_t)
        bar_h_px = max(8, min(18, row_h - 6))
        track_y0 = ry + max(1, (row_h - bar_h_px) // 2)
        track_y1 = min(bars_bot, track_y0 + bar_h_px)

        if track_y1 > track_y0 + 3 and track_x1 > track_x0 + 16:
            rad_b = min(6, (track_y1 - track_y0) // 2)
            draw.rounded_rectangle([track_x0, track_y0, track_x1, track_y1], radius=rad_b, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
            fill_ratio = max(0.05, min(1.0, pr[k] / 0.40))
            fill_w = max(12, int((track_x1 - track_x0) * fill_ratio))
            fill_x1 = min(track_x1, track_x0 + fill_w)
            draw.rounded_rectangle([track_x0, track_y0, fill_x1, track_y1], radius=rad_b, fill=col)

            # Sliding neon shimmer highlight along each convergence bar
            shim_u = (t * 0.95 + k * 0.17) % 1.0
            sx_l = track_x0 + int(max(0, fill_w - 22) * shim_u)
            sx_r = min(fill_x1, sx_l + 18)
            if sx_r > sx_l + 3 and track_y1 - 1 > track_y0 + 1:
                draw.rounded_rectangle(
                    [sx_l, track_y0 + 1, sx_r, track_y1 - 1],
                    radius=max(1, rad_b - 1),
                    fill=lerp_rgb(col, (255, 255, 255), 0.55),
                )

    footers = [
        "Liên kết từ trang uy tín truyền nhiều điểm hơn -> Hub A vươn lên #1!",
        "PR(A) = (1-d) + d·Σ PR(Ti)/C(Ti) với d = 0.85 (85% theo link, 15% nhảy)",
        "Lặp lũy thừa Markov hội tụ ổn định -> Xếp hạng chuẩn xác Google Search!",
    ]
    draw.text((x0 + pad, y1 - 44), footers[stage], font=fonts["mono_xs"], fill=hdr_col)


def draw_dijkstra_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """
    Dijkstra Shortest Path 30fps visualization:
      - Animated 6-node weighted graph (S, A, B, C, D, T) with explicit edge-weight
        badges (2, 4, 1, 7, 3, 2, 3, 4, 2)
      - Animated greedy relaxation wave expanding from S with live tentative distance
        pills (d=0, d=2, d=3, d=5, d=6, d=7)
      - Glowing emerald shortest-path highlight sweeping from S -> T across both
        9:16 and 16:9 layouts with strong inter-frame motion delta (> 1.5)
    """
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    is_tall = h > w * 0.85
    pad = 22 if is_tall else 18
    stage = min(2, scene_idx)

    headers = [
        ("ĐỒ THỊ TRỌNG SỐ 6 ĐỈNH: SÓNG THAM LAM LAN TỪ S (d=0)", (34, 211, 238)),
        ("MIN-HEAP NỚI LỎNG CẠNH: d[v] = min(d[v], d[u] + w(u,v))", (251, 191, 36)),
        ("ĐƯỜNG ĐI NGẮN NHẤT S → A → B → D → T (TỔNG = 7)!", (52, 211, 153)),
    ]
    hdr_txt, hdr_col = headers[stage]
    draw.text((x0 + pad, y0 + 18), hdr_txt, font=fonts["mono_xs"], fill=hdr_col)

    # Responsive sub-rects: weighted graph canvas + live tentative distance / Min-Heap panel
    if is_tall:
        gx0 = x0 + pad
        gx1 = x1 - pad
        gy0 = y0 + 54
        gy1 = y0 + int(h * 0.59)
        panel_rect = (x0 + pad, gy1 + 14, x1 - pad, y1 - 54)
    else:
        gx0 = x0 + pad
        gx1 = x0 + int(w * 0.60)
        gy0 = y0 + 52
        gy1 = y1 - 52
        panel_rect = (gx1 + 16, y0 + 52, x1 - pad, y1 - 52)

    gw = max(140, gx1 - gx0)
    gh = max(140, gy1 - gy0)
    draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=18, fill=(7, 12, 26), outline=(45, 58, 86), width=2)

    # 6-node weighted directed graph: S(0), A(1), B(2), C(3), D(4), T(5)
    labels = ["S", "A", "B", "C", "D", "T"]
    n_nodes = 6
    # (u, v, weight, badge_perp_offset)
    edges: List[Tuple[int, int, int, float]] = [
        (0, 1, 2, -12.0),  # S -> A (2)
        (0, 2, 4, 12.0),   # S -> B (4)
        (1, 2, 1, -14.0),  # A -> B (1) relaxes B: 4 -> 3
        (1, 3, 7, -12.0),  # A -> C (7)
        (2, 3, 3, -10.0),  # B -> C (3) relaxes C: 9 -> 6
        (2, 4, 2, 12.0),   # B -> D (2) sets D = 5
        (3, 4, 3, 14.0),   # C -> D (3)
        (3, 5, 4, -12.0),  # C -> T (4)
        (4, 5, 2, 12.0),   # D -> T (2) sets T = 7
    ]
    shortest_edges = [(0, 1), (1, 2), (2, 4), (4, 5)]  # S -> A -> B -> D -> T (cost = 7)
    shortest_edge_set = set(shortest_edges)
    shortest_node_set = {0, 1, 2, 4, 5}

    # Exact Dijkstra greedy relaxation states
    # (active_u, settled_set, dist_list, relaxed_edge_indices, status_note)
    INF = 999
    dijkstra_steps: List[Tuple[int, set, List[int], List[int], str]] = [
        (0, set(),               [0, INF, INF, INF, INF, INF], [],      "Khởi tạo d[S]=0, các đỉnh khác = ∞"),
        (0, {0},                 [0, 2,   4,   INF, INF, INF], [0, 1],  "Pop S(0) -> d[A]=2, d[B]=4"),
        (1, {0, 1},              [0, 2,   3,   9,   INF, INF], [2, 3],  "Pop A(2) -> Nới lỏng B: 4→3, d[C]=9"),
        (2, {0, 1, 2},           [0, 2,   3,   6,   5,   INF], [4, 5],  "Pop B(3) -> d[D]=5, Nới lỏng C: 9→6"),
        (4, {0, 1, 2, 4},        [0, 2,   3,   6,   5,   7],   [8],     "Pop D(5) -> d[T]=5+2=7 (Tối ưu!)"),
        (3, {0, 1, 2, 4, 3},     [0, 2,   3,   6,   5,   7],   [6, 7],  "Pop C(6) -> 6+4=10 > 7 (Giữ d[T]=7)"),
        (5, {0, 1, 2, 4, 3, 5},  [0, 2,   3,   6,   5,   7],   [],      "Khóa T(7) -> S→A→B→D→T ngắn nhất!"),
    ]

    # Map stage + t_norm to continuous relaxation progress
    if stage == 0:
        step_f = lerp(0.0, 2.4, ease_in_out_cubic(t_norm))
    elif stage == 1:
        step_f = lerp(2.4, 5.4, ease_in_out_cubic(t_norm))
    else:
        step_f = lerp(5.4, 6.0, ease_in_out_cubic(t_norm))

    step_idx = min(len(dijkstra_steps) - 1, int(step_f))
    active_u, settled_set, cur_dist, active_edge_idxs, step_note = dijkstra_steps[step_idx]
    path_locked = (stage == 2) or (step_idx >= 6)

    # Responsive 6-node coordinates inside graph canvas (left-to-right flow S -> T)
    rel_pos = [
        (0.11, 0.50),  # S (source)
        (0.35, 0.23),  # A (top-left)
        (0.35, 0.77),  # B (bottom-left)
        (0.65, 0.23),  # C (top-right)
        (0.65, 0.77),  # D (bottom-right)
        (0.89, 0.50),  # T (target)
    ]
    inner_x0, inner_x1 = gx0 + 26, gx1 - 26
    inner_y0, inner_y1 = gy0 + 28, gy1 - 32
    coords = [
        (int(lerp(inner_x0, inner_x1, rx)), int(lerp(inner_y0, inner_y1, ry)))
        for rx, ry in rel_pos
    ]

    node_r = max(16, min(28, int(min(gw, gh) * 0.082)))

    # 1. Sweeping neon relaxation scan band inside graph canvas (strong 30fps motion)
    scan_u = (t * 0.42 + stage * 0.27) % 1.0
    scan_x = int(lerp(gx0 + 14, gx1 - 14, scan_u))
    scan_tint = (52, 211, 153) if path_locked else (34, 211, 238)
    for si in range(3):
        sl = max(gx0 + 6, scan_x - (si + 1) * 16)
        sr = min(gx1 - 6, scan_x - si * 16)
        if sr > sl + 2 and gy1 - 6 > gy0 + 6:
            draw.rectangle([sl, gy0 + 6, sr, gy1 - 6], fill=lerp_rgb((10, 20, 38), scan_tint, (3 - si) / 11.0))

    # 2. Animated greedy relaxation wave expanding from S (and active node u)
    sx_c, sy_c = coords[0]
    max_wave_r = max(48, int(math.hypot(gw, gh) * 0.62))
    for wi in range(3):
        wu = (t * 0.46 + wi / 3.0) % 1.0
        wr = max(node_r + 8, int(lerp(node_r + 8, max_wave_r, wu)))
        wcol = lerp_rgb((52, 211, 153) if path_locked else (34, 211, 238), (10, 18, 36), wu * 0.85)
        bx0 = max(gx0 + 4, sx_c - wr)
        by0 = max(gy0 + 4, sy_c - wr)
        bx1 = min(gx1 - 4, sx_c + wr)
        by1 = min(gy1 - 4, sy_c + wr)
        if bx1 > bx0 + 8 and by1 > by0 + 8:
            draw.ellipse([bx0, by0, bx1, by1], outline=wcol, width=2)

    # Local greedy wave pulsing out from currently popped Min-Heap node active_u
    au_x, au_y = coords[active_u]
    local_u = (t * 1.15) % 1.0
    local_r = node_r + 6 + int(42 * local_u)
    lbx0 = max(gx0 + 4, au_x - local_r)
    lby0 = max(gy0 + 4, au_y - local_r)
    lbx1 = min(gx1 - 4, au_x + local_r)
    lby1 = min(gy1 - 4, au_y + local_r)
    if lbx1 > lbx0 + 6 and lby1 > lby0 + 6:
        lcol = lerp_rgb((251, 191, 36) if not path_locked else (52, 211, 153), (12, 22, 42), local_u * 0.75)
        draw.ellipse([lbx0, lby0, lbx1, lby1], outline=lcol, width=3)

    # 3. Draw weighted directed edges + explicit weight badges + relaxation packets
    for ei, (u, v, wt, perp_off) in enumerate(edges):
        xu, yu = coords[u]
        xv, yv = coords[v]
        dx, dy = float(xv - xu), float(yv - yu)
        dist = max(1.0, math.hypot(dx, dy))
        ux, uy = dx / dist, dy / dist

        p1x = xu + ux * (node_r + 5)
        p1y = yu + uy * (node_r + 5)
        p2x = xv - ux * (node_r + 9)
        p2y = yv - uy * (node_r + 9)

        is_sp = (u, v) in shortest_edge_set
        is_relaxing = ei in active_edge_idxs
        is_explored = (u in settled_set)

        if path_locked and is_sp:
            # Glowing emerald shortest-path aura + bright core
            draw.line([(p1x, p1y), (p2x, p2y)], fill=(16, 110, 82), width=11)
            draw.line([(p1x, p1y), (p2x, p2y)], fill=(52, 211, 153), width=5)
            edge_col = (52, 211, 153)
        elif is_relaxing:
            draw.line([(p1x, p1y), (p2x, p2y)], fill=(120, 88, 20), width=8)
            draw.line([(p1x, p1y), (p2x, p2y)], fill=(251, 191, 36), width=4)
            edge_col = (251, 191, 36)
        elif is_explored:
            edge_col = (56, 189, 248)
            draw.line([(p1x, p1y), (p2x, p2y)], fill=edge_col, width=3)
        else:
            edge_col = (51, 68, 98)
            draw.line([(p1x, p1y), (p2x, p2y)], fill=edge_col, width=2)

        # Crisp directional arrowhead
        ah_len = 10.0
        ah_wid = 5.5
        draw.polygon(
            [
                (p2x, p2y),
                (p2x - ux * ah_len - uy * ah_wid, p2y - uy * ah_len + ux * ah_wid),
                (p2x - ux * ah_len + uy * ah_wid, p2y - uy * ah_len - ux * ah_wid),
            ],
            fill=lerp_rgb(edge_col, (255, 255, 255), 0.35),
        )

        # Animated greedy relaxation probe packets along active / explored edges
        if is_relaxing or (is_explored and not path_locked):
            pkt_col = (251, 191, 36) if is_relaxing else (34, 211, 238)
            pu = (t * (1.25 if is_relaxing else 0.72) + ei * 0.23) % 1.0
            px_p = lerp(p1x, p2x, pu)
            py_p = lerp(p1y, p2y, pu)
            tu = max(0.0, pu - 0.22)
            draw.line([(lerp(p1x, p2x, tu), lerp(p1y, p2y, tu)), (px_p, py_p)], fill=pkt_col, width=4)
            draw.ellipse([px_p - 6, py_p - 6, px_p + 6, py_p + 6], fill=(255, 255, 255), outline=pkt_col, width=2)

        # Explicit edge-weight badge pill (2, 4, 1, 7, 3, ...)
        mx = (p1x + p2x) * 0.5 - uy * perp_off
        my = (p1y + p2y) * 0.5 + ux * perp_off
        wt_s = str(wt)
        wb = draw.textbbox((0, 0), wt_s, font=fonts["mono_xs"])
        ww_t, wh_t = wb[2] - wb[0], wb[3] - wb[1]
        bw_p = max(22, ww_t + 12)
        bh_p = max(18, wh_t + 6)
        bx0 = int(mx - bw_p / 2)
        by0 = int(my - bh_p / 2)
        bx1 = bx0 + bw_p
        by1 = by0 + bh_p
        if path_locked and is_sp:
            bg_b, fg_b, out_b = (6, 78, 59), (167, 243, 208), (52, 211, 153)
        elif is_relaxing:
            bg_b, fg_b, out_b = (113, 63, 18), (254, 240, 138), (251, 191, 36)
        else:
            bg_b, fg_b, out_b = (15, 23, 42), (226, 232, 240), (71, 85, 105)
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=min(8, bh_p // 2), fill=bg_b, outline=out_b, width=2)
        draw.text((bx0 + (bw_p - ww_t) // 2, by0 + (bh_p - wh_t) // 2 - 1), wt_s, font=fonts["mono_xs"], fill=fg_b)

    # 4. Glowing emerald shortest-path sweep wave from S -> A -> B -> D -> T
    sweep_prog = (t * 0.65) % 1.0 if path_locked else lerp(0.0, 0.85, ease_in_out_cubic(t_norm))
    if path_locked or stage == 1:
        seg_count = len(shortest_edges)
        total_u = sweep_prog * seg_count
        seg_i = min(seg_count - 1, int(total_u))
        seg_f = total_u - seg_i
        # Highlight completed portion of shortest path sweep in bright glowing emerald
        for si_e in range(seg_i + 1):
            u_s, v_s = shortest_edges[si_e]
            x_a, y_a = coords[u_s]
            x_b, y_b = coords[v_s]
            frac_e = seg_f if si_e == seg_i else 1.0
            ex_s = lerp(x_a, x_b, frac_e)
            ey_s = lerp(y_a, y_b, frac_e)
            if path_locked:
                draw.line([(x_a, y_a), (ex_s, ey_s)], fill=(110, 231, 183), width=6)
                draw.line([(x_a, y_a), (ex_s, ey_s)], fill=(236, 253, 245), width=2)
            if si_e == seg_i:
                # Glowing emerald comet head sweeping S -> T
                hr = 10 if path_locked else 7
                draw.ellipse([ex_s - hr - 5, ey_s - hr - 5, ex_s + hr + 5, ey_s + hr + 5], outline=(52, 211, 153), width=3)
                draw.ellipse([ex_s - hr, ey_s - hr, ex_s + hr, ey_s + hr], fill=(236, 253, 245), outline=(16, 185, 129), width=3)

    # 5. Draw 6 graph nodes (S, A, B, C, D, T) + live tentative distance pills (d=0, d=2, d=3, d=5, ...)
    for k in range(n_nodes):
        cx, cy = coords[k]
        is_settled = k in settled_set
        is_active = (k == active_u)
        is_sp_node = k in shortest_node_set
        pulse = 2.5 * math.sin(t * 5.2 + k * 0.9)
        rad = max(14, int(node_r + (pulse if (is_active or (path_locked and is_sp_node)) else 0)))

        if path_locked and is_sp_node:
            col = (52, 211, 153)
            core_fill = (6, 78, 59)
            ring_col = (167, 243, 208)
        elif is_active:
            col = (251, 191, 36)
            core_fill = (113, 63, 18)
            ring_col = (254, 240, 138)
        elif is_settled:
            col = (34, 211, 238)
            core_fill = (14, 52, 82)
            ring_col = (165, 243, 252)
        elif cur_dist[k] < INF:
            col = (56, 189, 248)
            core_fill = (15, 36, 66)
            ring_col = (125, 211, 252)
        else:
            col = (71, 85, 105)
            core_fill = (15, 23, 42)
            ring_col = (100, 116, 139)

        # Outer halo for active / shortest-path nodes
        if is_active or (path_locked and is_sp_node):
            hr2 = rad + 9
            draw.ellipse([cx - hr2, cy - hr2, cx + hr2, cy + hr2], outline=col, width=2)

        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=core_fill, outline=ring_col, width=3)

        # Centered node letter
        lbl = labels[k]
        lb = draw.textbbox((0, 0), lbl, font=fonts["bold_sm"])
        lw, lh = lb[2] - lb[0], lb[3] - lb[1]
        draw.text((cx - lw // 2, cy - lh // 2 - 2), lbl, font=fonts["bold_sm"], fill=(255, 255, 255))

        # Live tentative distance pill (d=0, d=2, d=3, d=5, d=6, d=7, or d=∞)
        d_txt = f"d={cur_dist[k]}" if cur_dist[k] < INF else "d=∞"
        db = draw.textbbox((0, 0), d_txt, font=fonts["mono_xs"])
        dw_t, dh_t = db[2] - db[0], db[3] - db[1]
        pw_d = max(44, dw_t + 12)
        ph_d = max(18, dh_t + 6)
        dx0 = max(gx0 + 4, min(gx1 - 4 - pw_d, cx - pw_d // 2))
        # Top nodes (A, C) put distance pill above; bottom/middle nodes put pill below
        if k in (1, 3):
            dy0 = max(gy0 + 4, cy - rad - ph_d - 5)
        else:
            dy0 = min(gy1 - 4 - ph_d, cy + rad + 5)
        dy1 = dy0 + ph_d
        if dy1 > dy0 + 4 and dx0 + pw_d > dx0 + 4:
            pill_bg = (6, 78, 59) if (path_locked and is_sp_node) else ((92, 54, 14) if is_active else (15, 27, 48))
            pill_out = (52, 211, 153) if (path_locked and is_sp_node) else col
            draw.rounded_rectangle([dx0, dy0, dx0 + pw_d, dy1], radius=min(8, ph_d // 2), fill=pill_bg, outline=pill_out, width=2)
            draw.text((dx0 + (pw_d - dw_t) // 2, dy0 + (ph_d - dh_t) // 2 - 1), d_txt, font=fonts["mono_xs"], fill=(248, 250, 252))

    # 6. Live Tentative Distance & Min-Heap Relaxation Panel
    px0, py0, px1, py1 = panel_rect
    draw.rounded_rectangle([px0, py0, px1, py1], radius=16, fill=(11, 19, 36), outline=(51, 65, 85), width=2)

    status_left = f"MIN-HEAP  |  ĐÃ KHÓA: {len(settled_set)}/6"
    status_right = "TỐI ƯU: 7" if path_locked else f"POP: {labels[active_u]}"
    draw.text((px0 + 16, py0 + 10), status_left, font=fonts["mono_xs"], fill=(34, 211, 238))
    srb = draw.textbbox((0, 0), status_right, font=fonts["mono_xs"])
    srw = srb[2] - srb[0]
    draw.text((max(px0 + 16, px1 - 16 - srw), py0 + 10), status_right, font=fonts["mono_xs"], fill=(52, 211, 153) if path_locked else (251, 191, 36))

    bars_top = py0 + 38
    bars_bot = py1 - 14
    bars_h = max(72, bars_bot - bars_top)
    row_h = max(12, bars_h // n_nodes)

    for k in range(n_nodes):
        ry = bars_top + k * row_h
        is_settled = k in settled_set
        is_sp_node = k in shortest_node_set
        d_val = cur_dist[k]

        if path_locked and is_sp_node:
            bar_col = (52, 211, 153)
        elif k == active_u:
            bar_col = (251, 191, 36)
        elif is_settled:
            bar_col = (34, 211, 238)
        elif d_val < INF:
            bar_col = (56, 189, 248)
        else:
            bar_col = (71, 85, 105)

        val_str = f"d={d_val}" if d_val < INF else "d=∞"
        draw.text((px0 + 16, ry + 1), labels[k], font=fonts["mono_xs"], fill=bar_col)
        vb = draw.textbbox((0, 0), val_str, font=fonts["mono_xs"])
        vw_t = vb[2] - vb[0]
        draw.text((max(px0 + 48, px1 - 16 - vw_t), ry + 1), val_str, font=fonts["mono_xs"], fill=(248, 250, 252))

        track_x0 = px0 + 44
        track_x1 = max(track_x0 + 24, px1 - 24 - vw_t)
        bar_h_px = max(8, min(18, row_h - 6))
        track_y0 = ry + max(1, (row_h - bar_h_px) // 2)
        track_y1 = min(bars_bot, track_y0 + bar_h_px)

        if track_y1 > track_y0 + 3 and track_x1 > track_x0 + 16:
            rad_b = min(6, (track_y1 - track_y0) // 2)
            draw.rounded_rectangle([track_x0, track_y0, track_x1, track_y1], radius=rad_b, fill=(20, 32, 56), outline=(51, 65, 85), width=1)
            fill_ratio = 0.08 if d_val >= INF else max(0.14, min(1.0, (d_val + 1.0) / 10.0))
            fill_w = max(12, int((track_x1 - track_x0) * fill_ratio))
            fill_x1 = min(track_x1, track_x0 + fill_w)
            draw.rounded_rectangle([track_x0, track_y0, fill_x1, track_y1], radius=rad_b, fill=bar_col)

            # Sliding neon shimmer highlight along each tentative distance bar
            shim_u = (t * 0.98 + k * 0.16) % 1.0
            sx_l = track_x0 + int(max(0, fill_w - 22) * shim_u)
            sx_r = min(fill_x1, sx_l + 18)
            if sx_r > sx_l + 3 and track_y1 - 1 > track_y0 + 1:
                draw.rounded_rectangle(
                    [sx_l, track_y0 + 1, sx_r, track_y1 - 1],
                    radius=max(1, rad_b - 1),
                    fill=lerp_rgb(bar_col, (255, 255, 255), 0.55),
                )

    draw.text((x0 + pad, y1 - 44), step_note, font=fonts["mono_xs"], fill=hdr_col)


def draw_fibonacci_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """Dedicated 30fps Fibonacci & Golden Ratio visualizer:
    - Animated glowing golden spiral sweeping smoothly across nested golden rectangles (1, 1, 2, 3, 5, 8, 13)
    - Rotating phyllotaxis golden-angle (137.5°) sunflower seed pattern with Fibonacci parastichy spirals
    - Live F(n+1)/F(n) -> phi ≈ 1.618 convergence gauge & ratio bars across 9:16 and 16:9 layouts
    """
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24
    stage = scene_idx % 3
    phi = (1.0 + math.sqrt(5.0)) * 0.5  # 1.6180339887...

    gold = (251, 191, 36)
    amber_bright = (254, 240, 138)
    cyan = (34, 211, 238)
    emerald = (52, 211, 153)

    if stage == 0:
        hdr = "FIBONACCI  |  XOẮN ỐC VÀNG 1, 1, 2, 3, 5, 8, 13"
        hdr_col = gold
        foot_note = "F(n) = F(n-1) + F(n-2)  |  Mỗi ô vuông ghép thành hình chữ nhật vàng"
    elif stage == 1:
        hdr = "TỈ LỆ VÀNG  |  F(n+1) / F(n) → φ ≈ 1.61803"
        hdr_col = cyan
        foot_note = "Dao động quanh φ = (1 + √5)/2 ≈ 1.618 và hội tụ cực nhanh!"
    else:
        hdr = "GÓC VÀNG 137.5°  |  XOẮN ỐC HOA HƯỚNG DƯƠNG"
        hdr_col = emerald
        foot_note = "360° / φ² ≈ 137.5° giúp hạt xếp khít tối đa không bao giờ chồng lấp!"
    draw.text((x0 + pad, y0 + 18), hdr, font=fonts["mono_sm"], fill=hdr_col)

    is_tall = sh > sw * 0.72
    if is_tall:
        top_h = max(210, int((sh - 110) * 0.57))
        top_rect = (x0 + pad, y0 + 52, x1 - pad, y0 + 52 + top_h)
        gauge_rect = (x0 + pad, top_rect[3] + 14, x1 - pad, y1 - 52)
        tw = top_rect[2] - top_rect[0]
        split_x = top_rect[0] + int(tw * 0.58)
        spiral_rect = (top_rect[0], top_rect[1], split_x - 8, top_rect[3])
        phyllo_rect = (split_x + 8, top_rect[1], top_rect[2], top_rect[3])
    else:
        left_w = max(280, int((sw - pad * 2) * 0.63))
        top_rect = (x0 + pad, y0 + 52, x0 + pad + left_w, y1 - 52)
        gauge_rect = (top_rect[2] + 14, y0 + 52, x1 - pad, y1 - 52)
        tw = top_rect[2] - top_rect[0]
        split_x = top_rect[0] + int(tw * 0.58)
        spiral_rect = (top_rect[0], top_rect[1], split_x - 6, top_rect[3])
        phyllo_rect = (split_x + 6, top_rect[1], top_rect[2], top_rect[3])

    # ------------------------------------------------------------------
    # PANEL A: Nested Golden Rectangles (1, 1, 2, 3, 5, 8, 13) + Glowing Golden Spiral
    # ------------------------------------------------------------------
    sx0, sy0, sx1, sy1 = spiral_rect
    spw, sph = max(60, sx1 - sx0), max(60, sy1 - sy0)
    draw.rounded_rectangle([sx0, sy0, sx1, sy1], radius=16, fill=(8, 14, 30), outline=(54, 68, 98), width=2)

    # Sweeping golden shimmer scan band across the rectangle canvas (strong 30fps motion)
    scan_u = (t * 0.45 + stage * 0.31) % 1.0
    scan_x = int(lerp(sx0 + 10, sx1 - 10, scan_u))
    for si in range(3):
        sl = max(sx0 + 4, scan_x - (si + 1) * 16)
        sr = min(sx1 - 4, scan_x - si * 16)
        if sr > sl + 2 and sy1 - 4 > sy0 + 4:
            draw.rectangle([sl, sy0 + 4, sr, sy1 - 4], fill=lerp_rgb((10, 18, 36), gold, (3 - si) / 10.0))

    draw.text((sx0 + 12, sy0 + 10), "XOẮN ỐC VÀNG  21 × 13", font=fonts["mono_xs"], fill=gold)

    # Exact 21x13 integer tiling for squares 1, 1, 2, 3, 5, 8, 13
    # (gx, gy, size, arc_cx, arc_cy, start_deg, end_deg, base_rgb)
    fib_squares: List[Tuple[int, int, int, int, int, float, float, Tuple[int, int, int]]] = [
        (5, 9,  1,  6,  9,  90.0, 180.0, (244, 114, 182)),
        (5, 8,  1,  6,  9, 180.0, 270.0, (167, 139, 250)),
        (6, 8,  2,  6, 10, 270.0, 360.0, (56, 189, 248)),
        (5, 10, 3,  5, 10,   0.0,  90.0, (34, 211, 238)),
        (0, 8,  5,  5,  8,  90.0, 180.0, (52, 211, 153)),
        (0, 0,  8,  8,  8, 180.0, 270.0, (251, 191, 36)),
        (8, 0, 13,  8, 13, 270.0, 360.0, (245, 158, 11)),
    ]

    inner_pad_x = 14
    inner_top = sy0 + 36
    inner_bot = sy1 - 14
    avail_w = max(40, spw - inner_pad_x * 2)
    avail_h = max(40, inner_bot - inner_top)
    unit = min(avail_w / 21.0, avail_h / 13.0)
    grid_w = unit * 21.0
    grid_h = unit * 13.0
    ox = sx0 + (spw - grid_w) * 0.5
    oy = inner_top + (avail_h - grid_h) * 0.5

    # Continuous spiral sweep progress across all 7 squares (0..7)
    if stage == 0:
        sweep_sq = lerp(1.2, 7.0, ease_in_out_cubic(t_norm))
    else:
        # Full spiral with a bright traveling wave & periodic re-sweep
        sweep_sq = 7.0

    active_sq_idx = int((t * 1.65) % 7)

    # Draw nested golden rectangles
    for idx_sq, (gx, gy, sz, _acx, _acy, _a0, _a1, sq_col) in enumerate(fib_squares):
        rx0 = int(ox + gx * unit)
        ry0 = int(oy + gy * unit)
        rx1 = int(ox + (gx + sz) * unit)
        ry1 = int(oy + (gy + sz) * unit)
        if rx1 <= rx0 + 1 or ry1 <= ry0 + 1:
            continue

        revealed = (idx_sq < sweep_sq)
        is_pulsing = (idx_sq == active_sq_idx) or (stage == 0 and int(min(6, sweep_sq)) == idx_sq)
        pulse_mix = 0.28 + 0.14 * math.sin(t * 5.0 + idx_sq * 0.9) if is_pulsing else (0.14 if revealed else 0.05)
        fill_c = lerp_rgb((11, 20, 38), sq_col, pulse_mix)
        out_c = lerp_rgb(sq_col, (255, 255, 255), 0.35) if is_pulsing else (sq_col if revealed else (45, 58, 86))
        draw.rectangle([rx0, ry0, rx1, ry1], fill=fill_c, outline=out_c, width=2 if is_pulsing else 1)

        # Label each square with its Fibonacci side length (2, 3, 5, 8, 13, and 1 if large enough)
        box_px = min(rx1 - rx0, ry1 - ry0)
        if box_px >= 22:
            lbl = str(sz)
            fnt = fonts["bold_sm"] if sz >= 8 else fonts["mono_xs"]
            lb = draw.textbbox((0, 0), lbl, font=fnt)
            lw_t, lh_t = lb[2] - lb[0], lb[3] - lb[1]
            draw.text((rx0 + (rx1 - rx0 - lw_t) // 2, ry0 + (ry1 - ry0 - lh_t) // 2 - 1), lbl, font=fnt, fill=(255, 255, 255) if is_pulsing else (226, 232, 240))

    # Build dense polyline along the exact quarter-circle golden spiral arcs
    spiral_pts: List[Tuple[float, float]] = []
    segs_per_arc = 18
    for idx_sq, (_gx, _gy, sz, acx, acy, a0, a1, _col) in enumerate(fib_squares):
        if idx_sq >= sweep_sq:
            break
        frac_sq = min(1.0, sweep_sq - idx_sq)
        steps = max(2, int(segs_per_arc * frac_sq))
        cx_px = ox + acx * unit
        cy_px = oy + acy * unit
        r_px = sz * unit
        for k in range(steps + 1):
            ang = math.radians(lerp(a0, lerp(a0, a1, frac_sq), k / float(steps)))
            spiral_pts.append((cx_px + r_px * math.cos(ang), cy_px + r_px * math.sin(ang)))

    if len(spiral_pts) >= 2:
        # Outer warm golden glow + crisp white-gold core spiral
        draw.line(spiral_pts, fill=(245, 158, 11), width=7)
        draw.line(spiral_pts, fill=gold, width=4)
        draw.line(spiral_pts, fill=amber_bright, width=2)

        # Traveling neon energy comet sweeping smoothly along the golden spiral at 30fps
        if stage == 0:
            comet_idx = len(spiral_pts) - 1
        else:
            comet_u = (t * 0.48) % 1.0
            comet_idx = min(len(spiral_pts) - 1, int(comet_u * (len(spiral_pts) - 1)))
        tail_start = max(0, comet_idx - 16)
        if comet_idx > tail_start:
            draw.line(spiral_pts[tail_start : comet_idx + 1], fill=(255, 255, 255), width=4)
        hx, hy = spiral_pts[comet_idx]
        hr = 7 + int(2.5 * math.sin(t * 7.0))
        draw.ellipse([hx - hr - 5, hy - hr - 5, hx + hr + 5, hy + hr + 5], outline=gold, width=2)
        draw.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=(255, 255, 255), outline=gold, width=2)

    # ------------------------------------------------------------------
    # PANEL B: Rotating Phyllotaxis Golden-Angle (137.5°) Seed Pattern
    # ------------------------------------------------------------------
    fx0, fy0, fx1, fy1 = phyllo_rect
    fpw, fph = max(60, fx1 - fx0), max(60, fy1 - fy0)
    draw.rounded_rectangle([fx0, fy0, fx1, fy1], radius=16, fill=(8, 14, 30), outline=(54, 68, 98), width=2)
    draw.text((fx0 + 12, fy0 + 10), "GÓC VÀNG 137.5°", font=fonts["mono_xs"], fill=emerald)

    pcx = (fx0 + fx1) * 0.5
    pcy = (fy0 + 34 + fy1 - 12) * 0.5
    max_pr = max(24.0, min(fpw - 28, fph - 56) * 0.47)

    # Expanding concentric golden-angle pulse rings
    for ri in range(3):
        ru = (t * 0.52 + ri / 3.0) % 1.0
        rr = max(6.0, max_pr * ru)
        rcol = lerp_rgb(emerald if stage == 2 else gold, (10, 18, 36), ru * 0.82)
        draw.ellipse([pcx - rr, pcy - rr, pcx + rr, pcy + rr], outline=rcol, width=2)

    golden_angle_rad = math.radians(137.50776405)
    n_seeds = 96
    rot_offset = t * (1.15 if stage == 2 else 0.78)
    visible_seeds = n_seeds if stage != 2 else max(18, int(lerp(24, n_seeds, ease_out_cubic(t_norm))))
    seed_wave = (t * 28.0) % n_seeds

    # Draw golden-angle reference wedge rays from center
    ray_a0 = rot_offset
    ray_a1 = rot_offset + golden_angle_rad
    draw.line([(pcx, pcy), (pcx + max_pr * 0.95 * math.cos(ray_a0), pcy + max_pr * 0.95 * math.sin(ray_a0))], fill=(148, 163, 184), width=1)
    draw.line([(pcx, pcy), (pcx + max_pr * 0.95 * math.cos(ray_a1), pcy + max_pr * 0.95 * math.sin(ray_a1))], fill=gold, width=2)

    # Render sunflower seeds in Fibonacci parastichy spirals
    for k in range(1, visible_seeds + 1):
        frac_k = k / float(n_seeds)
        r_k = max_pr * math.sqrt(frac_k)
        ang_k = k * golden_angle_rad + rot_offset
        px_s = pcx + r_k * math.cos(ang_k)
        py_s = pcy + r_k * math.sin(ang_k)

        # Highlight 8-spiral and 13-spiral Fibonacci arms + pulsing wave
        dist_wave = abs(((k - seed_wave + n_seeds * 0.5) % n_seeds) - n_seeds * 0.5)
        is_wave = dist_wave < 7.0
        if k % 13 == 0:
            scol = gold
        elif k % 8 == 0:
            scol = emerald
        else:
            scol = lerp_rgb(cyan, gold, frac_k)
        if is_wave:
            scol = lerp_rgb(scol, (255, 255, 255), 0.55)
        sr_k = max(2.2, min(6.2, (2.3 + 2.8 * frac_k) * (1.28 if is_wave else 1.0)))
        draw.ellipse([px_s - sr_k, py_s - sr_k, px_s + sr_k, py_s + sr_k], fill=scol)

    # ------------------------------------------------------------------
    # PANEL C: Live F(n+1)/F(n) -> phi ≈ 1.618 Convergence Gauge
    # ------------------------------------------------------------------
    gx0, gy0, gx1, gy1 = gauge_rect
    gw, gh = max(80, gx1 - gx0), max(80, gy1 - gy0)
    draw.rounded_rectangle([gx0, gy0, gx1, gy1], radius=16, fill=(10, 18, 36), outline=(51, 65, 85), width=2)

    fib_ratios: List[Tuple[str, float]] = [
        ("2/1", 2.0000),
        ("3/2", 1.5000),
        ("5/3", 1.6667),
        ("8/5", 1.6000),
        ("13/8", 1.6250),
        ("21/13", 1.6154),
        ("34/21", 1.6190),
    ]
    n_rat = len(fib_ratios)

    # Live convergence cursor advancing across the ratios
    if stage == 1:
        cursor_f = lerp(0.5, n_rat - 1.0, ease_in_out_cubic(t_norm))
    else:
        cursor_f = (t * 1.45) % n_rat
    active_ri = min(n_rat - 1, int(cursor_f))
    cur_label, cur_val = fib_ratios[active_ri]
    err_pct = abs(cur_val - phi) / phi * 100.0

    left_lbl = "HỘI TỤ  F(n+1)/F(n) → φ"
    right_lbl = f"{cur_label} = {cur_val:.4f}  (Δ {err_pct:.2f}%)"
    draw.text((gx0 + 14, gy0 + 10), left_lbl, font=fonts["mono_xs"], fill=cyan)
    rb = draw.textbbox((0, 0), right_lbl, font=fonts["mono_xs"])
    rw_t = rb[2] - rb[0]
    if gx1 - 14 - rw_t > gx0 + 180:
        draw.text((gx1 - 14 - rw_t, gy0 + 10), right_lbl, font=fonts["mono_xs"], fill=gold)

    # Gauge plot region inside panel
    plot_x0 = gx0 + 54
    plot_x1 = gx1 - 18
    plot_y0 = gy0 + 38
    plot_y1 = gy1 - 30
    if plot_x1 > plot_x0 + 40 and plot_y1 > plot_y0 + 36:
        min_v, max_v = 1.40, 2.05

        def val_to_y(v: float) -> float:
            norm = (v - min_v) / (max_v - min_v)
            return lerp(plot_y1, plot_y0, max(0.0, min(1.0, norm)))

        # Subtle gridlines + Y-axis labels
        for gv in (1.5, phi, 1.8, 2.0):
            gy_l = int(val_to_y(gv))
            is_phi = abs(gv - phi) < 1e-3
            if is_phi:
                # Glowing dashed golden target line for phi = 1.618
                for dx_d in range(plot_x0, plot_x1 - 8, 18):
                    draw.line([(dx_d, gy_l), (min(plot_x1, dx_d + 10), gy_l)], fill=gold, width=2)
                draw.text((gx0 + 8, gy_l - 9), "φ1.618", font=fonts["mono_xs"], fill=gold)
            else:
                draw.line([(plot_x0, gy_l), (plot_x1, gy_l)], fill=(28, 40, 62), width=1)
                draw.text((gx0 + 12, gy_l - 8), f"{gv:.1f}", font=fonts["mono_xs"], fill=(100, 116, 139))

        # Plot oscillating ratio bars & connecting convergence curve
        pts_rat: List[Tuple[float, float]] = []
        bar_span = (plot_x1 - plot_x0) / float(n_rat)
        phi_y = val_to_y(phi)
        for ri, (rlbl, rval) in enumerate(fib_ratios):
            rx_c = plot_x0 + (ri + 0.5) * bar_span
            ry_v = val_to_y(rval)
            pts_rat.append((rx_c, ry_v))

            is_act = (ri == active_ri)
            bw_bar = max(10, int(bar_span * 0.42))
            bx_l = int(rx_c - bw_bar * 0.5)
            bx_r = int(rx_c + bw_bar * 0.5)
            by_t = int(min(ry_v, phi_y))
            by_b = int(max(ry_v, phi_y))
            bar_col = gold if is_act else (emerald if abs(rval - phi) < 0.01 else cyan)

            # Vertical deviation bar from phi target line to F(n+1)/F(n)
            if bx_r > bx_l + 2 and by_b > by_t + 2:
                rad_b = min(4, (bx_r - bx_l) // 2, (by_b - by_t) // 2)
                draw.rounded_rectangle([bx_l, by_t, bx_r, by_b], radius=rad_b, fill=lerp_rgb((15, 27, 48), bar_col, 0.72 if is_act else 0.42), outline=bar_col, width=2 if is_act else 1)

            # X-axis ratio label
            lb = draw.textbbox((0, 0), rlbl, font=fonts["mono_xs"])
            lw_r = lb[2] - lb[0]
            draw.text((int(rx_c - lw_r * 0.5), plot_y1 + 5), rlbl, font=fonts["mono_xs"], fill=gold if is_act else (148, 163, 184))

        if len(pts_rat) >= 2:
            draw.line(pts_rat, fill=cyan, width=3)

        # Nodes along convergence curve + animated sweeping tracer dot
        for ri, (px_r, py_r) in enumerate(pts_rat):
            is_act = (ri == active_ri)
            nr = 7 if is_act else 5
            ncol = gold if is_act else (emerald if ri >= 5 else cyan)
            if is_act:
                hr_n = nr + 5 + int(2 * math.sin(t * 6.5))
                draw.ellipse([px_r - hr_n, py_r - hr_n, px_r + hr_n, py_r + hr_n], outline=gold, width=2)
            draw.ellipse([px_r - nr, py_r - nr, px_r + nr, py_r + nr], fill=(255, 255, 255) if is_act else ncol, outline=ncol, width=2)

        # Smoothly sliding neon shimmer cursor sweeping along the phi=1.618 line
        phi_shim_u = (t * 0.72) % 1.0
        psx = lerp(plot_x0, plot_x1, phi_shim_u)
        draw.ellipse([psx - 6, phi_y - 6, psx + 6, phi_y + 6], fill=amber_bright, outline=gold, width=2)

    draw.text((x0 + pad, y1 - 44), foot_note, font=fonts["mono_xs"], fill=hdr_col)


def draw_crispr_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    """3 distinct 30fps CRISPR-Cas9 gene editing scenes:
    Scene 0: Animated DNA double helix (A-T / C-G) + glowing Cas9/sgRNA scanning to PAM (NGG)
    Scene 1: R-loop unwinding + crisp neon double-strand cut pulse at -3bp upstream of PAM
    Scene 2+: Glowing emerald repaired gene insertion (HDR) & ligation wave across 9:16 & 16:9
    """
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 32

    cyan = (34, 211, 238)
    sky = (56, 189, 248)
    emerald = (16, 185, 129)
    emerald_bright = (52, 211, 153)
    gold = (250, 204, 21)
    amber = (245, 158, 11)
    rose = (244, 63, 94)
    magenta = (236, 72, 153)
    violet = (139, 92, 246)
    indigo_fill = (24, 28, 62)

    stage_titles = [
        "CẢNH 1  |  CRISPR-Cas9 + sgRNA DÒ TÌM MỤC TIÊU PAM (NGG)",
        "CẢNH 2  |  Cas9 MỞ XOẮN & CẮT ĐỨT MẠCH KÉP DNA (DSB)",
        "CẢNH 3  |  SỬA CHỮA HDR  —  CHÈN ĐOẠN GEN LÀNH VÀO DNA",
    ]
    draw.text(
        (x0 + pad, y0 + 20),
        stage_titles[min(scene_idx, len(stage_titles) - 1)],
        font=fonts["mono_sm"],
        fill=accent,
    )

    compact = sh < 650
    card_h = 68 if compact else 84
    card_y1 = y1 - 16
    card_y0 = max(y0 + 140, card_y1 - card_h)
    work_y0 = y0 + 60
    work_y1 = max(work_y0 + 100, card_y0 - 12)
    work_h = work_y1 - work_y0

    helix_x0 = x0 + pad + 10
    helix_x1 = x1 - pad - 10
    helix_w = max(120, helix_x1 - helix_x0)
    cy = work_y0 + int(work_h * 0.54)
    amp = max(34, min(int(work_h * 0.21), 108))

    # 16 base pairs with explicit PAM NGG at indices 11..13 (A-T, G-C, G-C)
    pairs = [
        ("A", "T"), ("G", "C"), ("C", "G"), ("T", "A"),
        ("A", "T"), ("C", "G"), ("G", "C"), ("T", "A"),
        ("A", "T"), ("G", "C"), ("T", "A"), ("A", "T"),
        ("G", "C"), ("G", "C"), ("C", "G"), ("T", "A"),
    ]
    pam_start_idx = 11  # N=A (11), G (12), G (13)
    cut_idx = 8         # -3bp upstream of PAM

    def base_color(b: str) -> Tuple[int, int, int]:
        if b == "A":
            return sky
        if b == "T":
            return gold
        if b == "C":
            return emerald_bright
        return magenta

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    # Subtle bio-lab grid backdrop inside work area
    grid_step = 48
    for gx in range(helix_x0, helix_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(16, 26, 48), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(helix_x0, gy), (helix_x1, gy)], fill=(16, 26, 48), width=1)

    phase = t * 2.8

    # ------------------------------------------------------------------
    # SCENE 0: Spinning Double Helix + Glowing Cas9/sgRNA scanning to PAM NGG
    # ------------------------------------------------------------------
    if scene_idx == 0:
        scan_u = lerp(0.18, 0.72, ease_in_out_cubic(t_norm))
        cas_cx = int(lerp(helix_x0, helix_x1, scan_u))
        cas_rx = max(72, min(int(helix_w * 0.145), 130))
        cas_ry = max(62, min(int(amp * 1.38), int(work_h * 0.36)))

        # Glowing Cas9 enzyme complex aura + bilobed molecular body (drawn behind helix front strand)
        aura_pulse = int(6 + 5 * math.sin(t * 7.5))
        safe_ellipse([cas_cx - cas_rx - aura_pulse - 10, cy - cas_ry - aura_pulse - 8, cas_cx + cas_rx + aura_pulse + 10, cy + cas_ry + aura_pulse + 8], outline=(67, 56, 202), width=2)
        safe_ellipse([cas_cx - cas_rx - aura_pulse, cy - cas_ry - aura_pulse, cas_cx + cas_rx + aura_pulse, cy + cas_ry + aura_pulse], outline=violet, width=3)
        safe_ellipse([cas_cx - cas_rx, cy - cas_ry, cas_cx + cas_rx, cy + cas_ry], fill=indigo_fill, outline=(167, 139, 250), width=3)
        # Inner Cas9 lobe highlight
        safe_ellipse([cas_cx - int(cas_rx * 0.72), cy - int(cas_ry * 0.78), cas_cx + int(cas_rx * 0.72), cy - int(cas_ry * 0.08)], fill=(36, 38, 86), outline=(124, 58, 237), width=1)

        # Animated DNA double helix strands
        s1_pts, s2_pts = [], []
        samples = 72
        for k in range(samples):
            u = k / float(samples - 1)
            xx = int(lerp(helix_x0, helix_x1, u))
            ang = u * math.pi * 3.2 + phase
            # Slight local bubble widening inside Cas9 complex
            dist_cas = abs(xx - cas_cx) / max(1.0, float(cas_rx))
            bubble = max(0.0, 1.0 - dist_cas * dist_cas) * 0.24
            y_off = math.sin(ang) * amp * (1.0 + bubble)
            s1_pts.append((xx, int(cy - y_off)))
            s2_pts.append((xx, int(cy + y_off)))

        # Draw A-T / C-G base pair rungs + nucleotide badges
        pam_x_min, pam_x_max = helix_x1, helix_x0
        for i, (b1, b2) in enumerate(pairs):
            u = (i + 0.5) / float(len(pairs))
            xx = int(lerp(helix_x0, helix_x1, u))
            ang = u * math.pi * 3.2 + phase
            dist_cas = abs(xx - cas_cx) / max(1.0, float(cas_rx))
            bubble = max(0.0, 1.0 - dist_cas * dist_cas) * 0.24
            y_off = math.sin(ang) * amp * (1.0 + bubble)
            py1 = int(cy - y_off)
            py2 = int(cy + y_off)
            mid_y = (py1 + py2) // 2
            is_pam = pam_start_idx <= i <= pam_start_idx + 2
            if is_pam:
                pam_x_min = min(pam_x_min, xx)
                pam_x_max = max(pam_x_max, xx)
            c1 = gold if is_pam else base_color(b1)
            c2 = amber if is_pam else base_color(b2)
            draw.line([(xx, py1), (xx, mid_y)], fill=c1, width=5 if is_pam else 4)
            draw.line([(xx, mid_y), (xx, py2)], fill=c2, width=5 if is_pam else 4)
            rad = 12 if not compact else 10
            safe_ellipse([xx - rad, py1 - rad, xx + rad, py1 + rad], fill=c1, outline=(255, 255, 255) if is_pam else None, width=2 if is_pam else 1)
            safe_ellipse([xx - rad, py2 - rad, xx + rad, py2 + rad], fill=c2, outline=(255, 255, 255) if is_pam else None, width=2 if is_pam else 1)
            if not compact or i % 2 == 0 or is_pam:
                draw.text((xx - 5, py1 - 9), b1, font=fonts["mono_xs"], fill=(2, 6, 23))
                draw.text((xx - 5, py2 - 9), b2, font=fonts["mono_xs"], fill=(2, 6, 23))

        draw.line(s1_pts, fill=cyan, width=6)
        draw.line(s2_pts, fill=emerald, width=6)

        # Cyan sgRNA guide strand gliding inside Cas9 with hairpin scaffold loop
        sg_x0 = max(helix_x0 + 10, cas_cx - int(cas_rx * 0.85))
        sg_x1 = min(helix_x1 - 10, cas_cx + int(cas_rx * 0.65))
        sg_pts = []
        for k in range(24):
            su = k / 23.0
            sxx = int(lerp(sg_x0, sg_x1, su))
            syy = int(cy - amp * 0.34 + math.sin(su * math.pi * 2.0 + t * 5.0) * 10)
            sg_pts.append((sxx, syy))
        if len(sg_pts) >= 2:
            draw.line(sg_pts, fill=(165, 243, 252), width=8)
            draw.line(sg_pts, fill=cyan, width=4)
        # sgRNA hairpin loop protruding upward from Cas9
        loop_cx = sg_pts[-1][0]
        loop_top = max(work_y0 + 10, cy - cas_ry - 24)
        loop_pts = [
            sg_pts[-1],
            (loop_cx + 16, int(lerp(sg_pts[-1][1], loop_top, 0.5))),
            (loop_cx + 6, loop_top),
            (loop_cx - 14, loop_top + 6),
            (loop_cx - 10, sg_pts[-1][1] - 12),
        ]
        draw.line(loop_pts, fill=cyan, width=5)

        # Animated scan beam from Cas9 toward PAM NGG
        pam_mid_x = (pam_x_min + pam_x_max) // 2
        if cas_cx < pam_mid_x:
            beam_x = int(lerp(cas_cx + 20, pam_mid_x, (t * 1.8) % 1.0))
            draw.line([(cas_cx + 18, cy), (pam_mid_x, cy)], fill=(56, 189, 248), width=2)
            safe_ellipse([beam_x - 7, cy - 7, beam_x + 7, cy + 7], fill=(255, 255, 255), outline=cyan, width=2)

        # PAM NGG pulsing target bracket & badge
        pam_pad = 16
        pam_box = [pam_x_min - pam_pad, cy - amp - 24, pam_x_max + pam_pad, cy + amp + 24]
        pam_col = (255, 255, 255) if math.sin(t * 9.0) > 0.3 else gold
        safe_round_rect(pam_box, radius=14, outline=pam_col, width=3)
        pam_lbl_y = max(work_y0 + 4, pam_box[1] - 32)
        safe_round_rect([pam_box[0] - 8, pam_lbl_y, pam_box[2] + 8, pam_lbl_y + 28], radius=10, fill=(48, 34, 8), outline=gold, width=2)
        draw.text((pam_box[0] + 2, pam_lbl_y + 4), "PAM: NGG", font=fonts["mono_xs"], fill=gold)

        # Cas9 + sgRNA labels
        cas_lbl_y = max(work_y0 + 6, cy - cas_ry - 34)
        safe_round_rect([cas_cx - 88, cas_lbl_y, cas_cx + 88, cas_lbl_y + 28], radius=12, fill=(38, 26, 78), outline=(167, 139, 250), width=2)
        draw.text((cas_cx - 72, cas_lbl_y + 4), "Cas9 + sgRNA", font=fonts["mono_xs"], fill=(224, 231, 255))

        # Bottom summary card
        safe_round_rect([x0 + pad, card_y0, x1 - pad, card_y1], radius=16, fill=(15, 23, 46), outline=cyan, width=2)
        draw.text((x0 + pad + 20, card_y0 + 10), "sgRNA 20nt dẫn đường Cas9 quét chính xác tới trình tự PAM (5'-NGG-3')", font=fonts["bold_sm"] if not compact else fonts["mono_sm"], fill=gold)
        draw.text((x0 + pad + 20, card_y0 + (44 if not compact else 38)), "A-T  |  C-G  —  Khớp bổ sung mới kích hoạt cắt DNA", font=fonts["mono_xs"], fill=(148, 163, 184))

    # ------------------------------------------------------------------
    # SCENE 1: R-loop Unwinding & Crisp Neon Double-Strand Cut Pulse (DSB)
    # ------------------------------------------------------------------
    elif scene_idx == 1:
        cut_p = ease_in_out_cubic(t_norm)
        cut_x = int(lerp(helix_x0, helix_x1, (cut_idx + 0.5) / float(len(pairs))))
        pam_x = int(lerp(helix_x0, helix_x1, (pam_start_idx + 1.0) / float(len(pairs))))

        # Recoil separation once cut triggers around t_norm >= 0.30
        recoil = ease_out_cubic(max(0.0, (t_norm - 0.28) / 0.72))
        sep_px = int(recoil * min(44, int(helix_w * 0.048)))

        # Glowing Cas9 catalytic shell centered over cut site
        cas_rx = max(92, min(int(helix_w * 0.18), 165))
        cas_ry = max(70, min(int(amp * 1.48), int(work_h * 0.40)))
        safe_ellipse([cut_x - cas_rx, cy - cas_ry, cut_x + cas_rx, cy + cas_ry], fill=(28, 18, 48), outline=rose, width=3)

        # Draw left & right DNA segments with clean cleavage gap at cut_x
        def draw_helix_segment(u_start: float, u_end: float, x_shift: int) -> None:
            pts1, pts2 = [], []
            n_seg = 36
            for k in range(n_seg):
                u = lerp(u_start, u_end, k / float(n_seg - 1))
                xx = int(lerp(helix_x0, helix_x1, u)) + x_shift
                ang = u * math.pi * 3.2 + phase * 0.85
                # R-loop bubble widens near cut_x
                near = max(0.0, 1.0 - abs(u - (cut_idx + 0.5) / float(len(pairs))) / 0.22)
                y_off = (math.sin(ang) * (1.0 - 0.45 * near) + (0.85 if math.sin(ang) >= 0 else -0.85) * 0.45 * near) * amp
                pts1.append((xx, int(cy - abs(y_off) if near > 0.35 else cy - y_off)))
                pts2.append((xx, int(cy + abs(y_off) if near > 0.35 else cy + y_off)))
            if len(pts1) >= 2:
                draw.line(pts1, fill=cyan, width=6)
                draw.line(pts2, fill=emerald, width=6)

        cut_u = (cut_idx + 0.5) / float(len(pairs))
        draw_helix_segment(0.0, max(0.05, cut_u - 0.025), -sep_px)
        draw_helix_segment(min(0.95, cut_u + 0.025), 1.0, sep_px)

        # Base-pair rungs on both halves
        for i, (b1, b2) in enumerate(pairs):
            if i == cut_idx:
                continue
            u = (i + 0.5) / float(len(pairs))
            shift = -sep_px if i < cut_idx else sep_px
            xx = int(lerp(helix_x0, helix_x1, u)) + shift
            if xx < helix_x0 or xx > helix_x1:
                continue
            ang = u * math.pi * 3.2 + phase * 0.85
            near = max(0.0, 1.0 - abs(u - cut_u) / 0.22)
            y_off = (math.sin(ang) * (1.0 - 0.45 * near) + (0.85 if math.sin(ang) >= 0 else -0.85) * 0.45 * near) * amp
            py1 = int(cy - abs(y_off) if near > 0.35 else cy - y_off)
            py2 = int(cy + abs(y_off) if near > 0.35 else cy + y_off)
            is_pam = pam_start_idx <= i <= pam_start_idx + 2
            c1 = gold if is_pam else base_color(b1)
            c2 = amber if is_pam else base_color(b2)
            draw.line([(xx, py1), (xx, (py1 + py2) // 2)], fill=c1, width=4)
            draw.line([(xx, (py1 + py2) // 2), (xx, py2)], fill=c2, width=4)
            rad = 10
            safe_ellipse([xx - rad, py1 - rad, xx + rad, py1 + rad], fill=c1)
            safe_ellipse([xx - rad, py2 - rad, xx + rad, py2 + rad], fill=c2)

        # Hybridized cyan sgRNA strand inside the R-loop
        sg_y = cy - int(amp * 0.22)
        draw.line([(cut_x - int(cas_rx * 0.72), sg_y), (cut_x + int(cas_rx * 0.52), sg_y)], fill=(165, 243, 252), width=7)
        draw.line([(cut_x - int(cas_rx * 0.72), sg_y), (cut_x + int(cas_rx * 0.52), sg_y)], fill=cyan, width=3)

        # Converging HNH (top) & RuvC (bottom) catalytic scissor blades
        blade_gap = int(lerp(amp * 1.15, 14, min(1.0, cut_p * 1.5)))
        top_blade_y = cy - blade_gap
        bot_blade_y = cy + blade_gap
        draw.polygon([(cut_x - 20, top_blade_y - 24), (cut_x + 20, top_blade_y - 24), (cut_x, top_blade_y)], fill=rose, outline=(255, 255, 255))
        draw.polygon([(cut_x - 20, bot_blade_y + 24), (cut_x + 20, bot_blade_y + 24), (cut_x, bot_blade_y)], fill=magenta, outline=(255, 255, 255))
        draw.text((cut_x + 26, top_blade_y - 26), "HNH", font=fonts["mono_xs"], fill=(254, 205, 211))
        draw.text((cut_x + 26, bot_blade_y + 8), "RuvC", font=fonts["mono_xs"], fill=(251, 207, 232))

        # Crisp neon double-strand cut pulse (expanding rings + vertical plasma cut flash + sparks)
        pulse_wave = (t * 2.6) % 1.0
        for ring_i in range(3):
            rp = (pulse_wave + ring_i * 0.33) % 1.0
            rr = max(14, int(18 + rp * min(135, amp * 1.45)))
            rcol = lerp_rgb((255, 255, 255), rose if ring_i % 2 == 0 else cyan, rp)
            safe_ellipse([cut_x - rr, cy - rr, cut_x + rr, cy + rr], outline=rcol, width=4 if rp < 0.45 else 2)

        # Vertical neon cleavage flash line
        flash_h = int(amp * (1.25 + 0.25 * math.sin(t * 14.0)))
        draw.line([(cut_x, cy - flash_h), (cut_x, cy + flash_h)], fill=rose, width=10)
        draw.line([(cut_x, cy - flash_h), (cut_x, cy + flash_h)], fill=(255, 255, 255), width=4)

        # Animated energy sparks radiating from cut point
        for sp_i in range(8):
            ang_sp = sp_i * (math.pi / 4.0) + t * 2.2
            dist_sp = 26 + ((t * 95 + sp_i * 19) % 72)
            spx = int(cut_x + math.cos(ang_sp) * dist_sp)
            spy = int(cy + math.sin(ang_sp) * dist_sp)
            if work_y0 < spy < work_y1:
                safe_ellipse([spx - 4, spy - 4, spx + 4, spy + 4], fill=gold if sp_i % 2 == 0 else cyan)

        # PAM NGG lock badge
        pam_badge_x = min(helix_x1 - 120, pam_x + sep_px - 36)
        pam_badge_y = max(work_y0 + 6, cy - amp - 52)
        safe_round_rect([pam_badge_x, pam_badge_y, pam_badge_x + 118, pam_badge_y + 28], radius=10, fill=(48, 34, 8), outline=gold, width=2)
        draw.text((pam_badge_x + 10, pam_badge_y + 4), "PAM: NGG", font=fonts["mono_xs"], fill=gold)

        safe_round_rect([x0 + pad, card_y0, x1 - pad, card_y1], radius=16, fill=(15, 23, 46), outline=rose, width=2)
        draw.text((x0 + pad + 20, card_y0 + 10), "Cắt đứt đồng thời cả 2 mạch (DSB) tại vị trí -3bp trước PAM (NGG)", font=fonts["bold_sm"] if not compact else fonts["mono_sm"], fill=(254, 205, 211))
        draw.text((x0 + pad + 20, card_y0 + (44 if not compact else 38)), "HNH cắt mạch đích  |  RuvC cắt đối diện -> Sửa gen", font=fonts["mono_xs"], fill=(148, 163, 184))

    # ------------------------------------------------------------------
    # SCENE 2+: Glowing Emerald Repaired Gene Insertion (HDR) & Ligation Wave
    # ------------------------------------------------------------------
    else:
        insert_p = ease_in_out_cubic(min(1.0, t_norm * 1.35))
        docked_p = ease_out_cubic(max(0.0, (t_norm - 0.55) / 0.45))
        ins_start, ins_end = 6, 10  # 4 repaired base pairs inserted at indices 6..9

        # Draw host left & right DNA segments (indices 0..5 and 10..15)
        u_gap_l = ins_start / float(len(pairs))
        u_gap_r = ins_end / float(len(pairs))

        def draw_host_helix(u0: float, u1: float, col1: Tuple[int, int, int], col2: Tuple[int, int, int]) -> None:
            pts1, pts2 = [], []
            n_seg = 30
            for k in range(n_seg):
                u = lerp(u0, u1, k / float(n_seg - 1))
                xx = int(lerp(helix_x0, helix_x1, u))
                ang = u * math.pi * 3.2 + phase
                y_off = math.sin(ang) * amp
                pts1.append((xx, int(cy - y_off)))
                pts2.append((xx, int(cy + y_off)))
            if len(pts1) >= 2:
                draw.line(pts1, fill=col1, width=6)
                draw.line(pts2, fill=col2, width=6)

        draw_host_helix(0.0, u_gap_l, cyan, sky)
        draw_host_helix(u_gap_r, 1.0, cyan, sky)

        # Host base pairs
        for i, (b1, b2) in enumerate(pairs):
            if ins_start <= i < ins_end:
                continue
            u = (i + 0.5) / float(len(pairs))
            xx = int(lerp(helix_x0, helix_x1, u))
            ang = u * math.pi * 3.2 + phase
            y_off = math.sin(ang) * amp
            py1 = int(cy - y_off)
            py2 = int(cy + y_off)
            c1, c2 = base_color(b1), base_color(b2)
            draw.line([(xx, py1), (xx, (py1 + py2) // 2)], fill=c1, width=4)
            draw.line([(xx, (py1 + py2) // 2), (xx, py2)], fill=c2, width=4)
            safe_ellipse([xx - 10, py1 - 10, xx + 10, py1 + 10], fill=c1)
            safe_ellipse([xx - 10, py2 - 10, xx + 10, py2 + 10], fill=c2)

        # Glowing emerald HDR donor gene descending smoothly into the gap
        drop_y = int(lerp(-max(75, int(work_h * 0.28)), 0, insert_p))
        ins_x0 = int(lerp(helix_x0, helix_x1, u_gap_l))
        ins_x1 = int(lerp(helix_x0, helix_x1, u_gap_r))
        ins_cx = (ins_x0 + ins_x1) // 2

        # Emerald aura box around repaired donor cassette
        glow_pad = 16 + int(5 * math.sin(t * 8.0))
        safe_round_rect(
            [ins_x0 - glow_pad, cy + drop_y - amp - 18, ins_x1 + glow_pad, cy + drop_y + amp + 18],
            radius=20,
            fill=(6, 46, 36),
            outline=emerald_bright,
            width=3,
        )

        # Inserted emerald double-helix strands
        ins_pts1, ins_pts2 = [], []
        for k in range(24):
            u = lerp(u_gap_l, u_gap_r, k / 23.0)
            xx = int(lerp(helix_x0, helix_x1, u))
            ang = u * math.pi * 3.2 + phase
            y_off = math.sin(ang) * amp
            ins_pts1.append((xx, int(cy + drop_y - y_off)))
            ins_pts2.append((xx, int(cy + drop_y + y_off)))
        if len(ins_pts1) >= 2:
            draw.line(ins_pts1, fill=(167, 243, 208), width=9)
            draw.line(ins_pts1, fill=emerald_bright, width=5)
            draw.line(ins_pts2, fill=(167, 243, 208), width=9)
            draw.line(ins_pts2, fill=emerald, width=5)

        # Inserted glowing emerald base pairs
        repaired_pairs = [("G", "C"), ("A", "T"), ("C", "G"), ("T", "A")]
        for idx_r, (b1, b2) in enumerate(repaired_pairs):
            i = ins_start + idx_r
            u = (i + 0.5) / float(len(pairs))
            xx = int(lerp(helix_x0, helix_x1, u))
            ang = u * math.pi * 3.2 + phase
            y_off = math.sin(ang) * amp
            py1 = int(cy + drop_y - y_off)
            py2 = int(cy + drop_y + y_off)
            draw.line([(xx, py1), (xx, py2)], fill=emerald_bright, width=5)
            safe_ellipse([xx - 12, py1 - 12, xx + 12, py1 + 12], fill=(110, 231, 183), outline=(255, 255, 255), width=2)
            safe_ellipse([xx - 12, py2 - 12, xx + 12, py2 + 12], fill=emerald, outline=(255, 255, 255), width=2)
            draw.text((xx - 5, py1 - 9), b1, font=fonts["mono_xs"], fill=(2, 6, 23))
            draw.text((xx - 5, py2 - 9), b2, font=fonts["mono_xs"], fill=(2, 6, 23))

        # Outward neon emerald ligation pulse waves once donor gene locks in
        wave_u = (t * 1.4) % 1.0
        for side in (-1, 1):
            wx = int(ins_cx + side * lerp(20, helix_w * 0.46, wave_u))
            if helix_x0 <= wx <= helix_x1:
                wrad = max(12, int(22 + 14 * (1.0 - wave_u)))
                safe_ellipse([wx - wrad, cy - wrad, wx + wrad, cy + wrad], outline=emerald_bright, width=3)

        # Seam ligation sparks at ins_x0 and ins_x1 when docked
        if docked_p > 0.05:
            spark_r = int(10 + 8 * math.sin(t * 12.0))
            for sx in (ins_x0, ins_x1):
                safe_ellipse([sx - spark_r, cy - spark_r, sx + spark_r, cy + spark_r], outline=(167, 243, 208), width=3)

        # Header badge for repaired gene cassette
        hdr_y = max(work_y0 + 6, cy + drop_y - amp - 52)
        safe_round_rect([ins_cx - 115, hdr_y, ins_cx + 115, hdr_y + 28], radius=12, fill=(6, 78, 59), outline=emerald_bright, width=2)
        draw.text((ins_cx - 98, hdr_y + 4), "GEN LÀNH (HDR DONOR)", font=fonts["mono_xs"], fill=(167, 243, 208))

        safe_round_rect([x0 + pad, card_y0, x1 - pad, card_y1], radius=16, fill=(15, 23, 46), outline=emerald_bright, width=2)
        draw.text((x0 + pad + 20, card_y0 + 10), "HDR chèn khuôn DNA lành thay thế chính xác gen lỗi (NHEJ: khóa gen)", font=fonts["bold_sm"] if not compact else fonts["mono_sm"], fill=(110, 231, 183))
        draw.text((x0 + pad + 20, card_y0 + (44 if not compact else 38)), "Cas9 + sgRNA + PAM (NGG) -> Cắt mạch kép -> Tái tổ hợp sửa chữa DNA", font=fonts["mono_xs"], fill=(148, 163, 184))


# ---------------------------------------------------------------------------
# QUANTUM ENTANGLEMENT STAGE (Superposition Qubits, Correlation Wave, Collapse & CHSH Bell Gauge)
# ---------------------------------------------------------------------------
def draw_quantum_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24

    cyan = (34, 211, 238)
    cyan_bright = (165, 243, 252)
    violet = (167, 139, 250)
    violet_deep = (124, 58, 237)
    magenta = (244, 114, 182)
    emerald = (52, 211, 153)
    gold = (250, 204, 21)
    rose = (251, 113, 133)
    slate_line = (30, 44, 78)

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    headers = [
        "VƯỚNG VÍU LƯỢNG TỬ: CẶP QUBIT A-B CHỒNG CHẤT |Ψ->",
        "ĐO LƯỜNG SỤP ĐỔ HÀM SÓNG & VI PHẠM BẤT ĐẲNG THỨC BELL",
        "MẬT MÃ LƯỢNG TỬ QKD: ĐỒNG BỘ TỨC THÌ, KHÔNG VƯỢT C",
    ]
    draw.text(
        (x0 + pad, y0 + 16),
        headers[min(scene_idx, 2)],
        font=fonts["mono_sm"],
        fill=violet if scene_idx == 0 else (cyan if scene_idx == 1 else emerald),
    )

    compact = sh < 650
    card_h = 66 if compact else 80
    card_y1 = y1 - 14
    card_y0 = max(y0 + 140, card_y1 - card_h)

    gauge_h = 74 if compact else 98
    gauge_y1 = card_y0 - 12
    gauge_y0 = max(y0 + 110, gauge_y1 - gauge_h)

    work_y0 = y0 + 54
    work_y1 = max(work_y0 + 100, gauge_y0 - 12)
    work_h = work_y1 - work_y0

    inner_x0 = x0 + pad + 8
    inner_x1 = x1 - pad - 8
    inner_w = max(160, inner_x1 - inner_x0)

    # Subtle quantum space-time grid + animated starfield dots
    grid_step = 52
    for gx in range(inner_x0, inner_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(15, 24, 46), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(inner_x0, gy), (inner_x1, gy)], fill=(15, 24, 46), width=1)

    for st_i in range(18):
        stx = int(inner_x0 + ((st_i * 173 + t * (28 + (st_i % 5) * 9)) % max(10, inner_w)))
        sty = int(work_y0 + ((st_i * 97 + math.sin(t * 1.6 + st_i) * 26) % max(10, work_h)))
        sr = 2 if st_i % 3 != 0 else 3
        col_st = violet if st_i % 2 == 0 else cyan
        safe_ellipse([stx - sr, sty - sr, stx + sr, sty + sr], fill=lerp_rgb((30, 41, 72), col_st, 0.45 + 0.45 * math.sin(t * 4.0 + st_i)))

    # Qubit A (left) and Qubit B (right) geometry
    q_cy = work_y0 + int(work_h * 0.52)
    q_r = max(46, min(int(work_h * 0.30), int(inner_w * 0.145), 118))
    qa_cx = inner_x0 + q_r + int(inner_w * 0.05)
    qb_cx = inner_x1 - q_r - int(inner_w * 0.05)
    mid_x = (qa_cx + qb_cx) // 2

    # Periodic measurement collapse cycle:
    # Superposition spin -> sharp measurement trigger -> locked opposite spins (|↑> vs |↓>)
    cycle_speed = 0.48 if scene_idx == 0 else (0.58 if scene_idx == 1 else 0.52)
    cycle_val = t * cycle_speed
    cycle_idx = int(math.floor(cycle_val))
    cycle_p = cycle_val - cycle_idx
    collapsed = cycle_p >= 0.48
    collapse_age = max(0.0, (cycle_p - 0.48) / 0.52) if collapsed else 0.0
    a_is_up = (cycle_idx % 2 == 0)

    # 1) Multi-harmonic violet-cyan quantum correlation wave linking Qubit A and Qubit B
    wave_x0 = qa_cx + q_r - 10
    wave_x1 = qb_cx - q_r + 10
    wave_span = max(40, wave_x1 - wave_x0)
    wave_amp = max(24, min(int(q_r * 0.82), int(work_h * 0.28)))

    if wave_x1 > wave_x0 + 10:
        n_pts = 72
        harm_layers = [
            (1.0, 2.0, 5.2, 0.0, violet_deep, 8),
            (0.85, 3.0, -6.8, 0.9, violet, 5),
            (0.65, 5.0, 8.4, 1.8, cyan, 4),
            (0.45, 7.0, -10.5, 2.5, cyan_bright if collapsed else magenta, 2),
        ]
        # Background interference halo band
        band_amp = int(wave_amp * (0.45 + 0.18 * math.sin(t * 7.0)))
        safe_round_rect(
            [wave_x0, q_cy - band_amp, wave_x1, q_cy + band_amp],
            radius=max(8, band_amp // 2),
            fill=(18, 20, 48) if not collapsed else (16, 32, 58),
            outline=None,
        )

        for amp_k, freq_k, spd_k, ph_k, col_k, w_k in harm_layers:
            pts = []
            for i in range(n_pts):
                u = i / float(n_pts - 1)
                env = math.sin(u * math.pi)
                xx = int(lerp(wave_x0, wave_x1, u))
                # Multi-harmonic superposition wave (tightens into sharp synchronized soliton when collapsed)
                collapse_boost = 1.22 if collapsed else 1.0
                yy = q_cy + int(
                    env
                    * wave_amp
                    * amp_k
                    * collapse_boost
                    * (
                        0.68 * math.sin(u * math.pi * freq_k + t * spd_k + ph_k)
                        + 0.32 * math.cos(u * math.pi * (freq_k * 2.0 + 1.0) - t * spd_k * 1.3)
                    )
                )
                pts.append((xx, max(work_y0 + 8, min(work_y1 - 8, yy))))
            if len(pts) >= 2:
                draw.line(pts, fill=col_k, width=w_k)

        # Animated correlation photon pulses streaming in both directions along the bridge
        for p_i in range(4):
            pu = (t * 0.95 + p_i * 0.25) % 1.0
            dir_u = pu if p_i % 2 == 0 else (1.0 - pu)
            px = int(lerp(wave_x0, wave_x1, dir_u))
            env = math.sin(dir_u * math.pi)
            py = q_cy + int(env * wave_amp * 0.55 * math.sin(dir_u * math.pi * 3.0 + t * 6.5))
            pr = 7 if not collapsed else 9
            pcol = cyan_bright if p_i % 2 == 0 else violet
            safe_ellipse([px - pr - 4, py - pr - 4, px + pr + 4, py + pr + 4], outline=pcol, width=2)
            safe_ellipse([px - pr, py - pr, px + pr, py + pr], fill=(255, 255, 255), outline=pcol, width=2)

        # Instantaneous collapse shock-beam locking A <-> B
        if collapsed:
            beam_p = ease_out_cubic(min(1.0, collapse_age * 2.4))
            bx_r = int(lerp(wave_x0, wave_x1, beam_p))
            draw.line([(wave_x0, q_cy), (bx_r, q_cy)], fill=cyan_bright, width=6)
            draw.line([(wave_x0, q_cy), (bx_r, q_cy)], fill=(255, 255, 255), width=2)

        # Scene 2+: synchronized QKD key bits ribbon above the bridge
        if scene_idx >= 2:
            bits_a = "10110100"
            bits_b = "01001011"
            shift_idx = int(t * 2.5) % len(bits_a)
            shown_a = bits_a[shift_idx:] + bits_a[:shift_idx]
            shown_b = bits_b[shift_idx:] + bits_b[:shift_idx]
            qkd_y = max(work_y0 + 6, q_cy - wave_amp - 42)
            safe_round_rect([mid_x - 148, qkd_y, mid_x + 148, qkd_y + 30], radius=12, fill=(10, 32, 46), outline=emerald, width=2)
            draw.text((mid_x - 134, qkd_y + 5), f"QKD KEY A:{shown_a[:5]} | B:{shown_b[:5]}", font=fonts["mono_xs"], fill=emerald)
        else:
            lbl_y = max(work_y0 + 6, q_cy - wave_amp - 36)
            badge_txt = "SỤP ĐỔ TỨC THÌ: KHÓA SPIN!" if collapsed else "CHỒNG CHẤT |Ψ-> = (|↑↓>-|↓↑>)/√2"
            b_col = gold if collapsed else violet
            b_fill = (44, 32, 10) if collapsed else (26, 18, 54)
            bw_half = min(int(wave_span * 0.48), 185)
            safe_round_rect([mid_x - bw_half, lbl_y, mid_x + bw_half, lbl_y + 30], radius=12, fill=b_fill, outline=b_col, width=2)
            draw.text((mid_x - bw_half + 12, lbl_y + 5), badge_txt[:34], font=fonts["mono_xs"], fill=b_col)

    # 2) Helper to draw glowing Bloch-sphere Qubit A or B
    def draw_qubit(cx: int, cy: int, radius: int, label: str, spin_up: bool, is_left: bool) -> None:
        primary_col = cyan if is_left else magenta
        state_col = emerald if spin_up else rose

        # Expanding measurement collapse shockwave rings
        if collapsed:
            for ring_i in range(2):
                rp = (collapse_age * 1.4 + ring_i * 0.35) % 1.0
                rr = int(radius + rp * (54 if not compact else 36))
                rcol = lerp_rgb(state_col, (14, 24, 52), rp)
                safe_ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=rcol, width=3)

        # Pulsing outer quantum aura rings
        pulse_r = int(8 + 6 * math.sin(t * 6.5 + (0.0 if is_left else math.pi)))
        safe_ellipse([cx - radius - pulse_r - 8, cy - radius - pulse_r - 8, cx + radius + pulse_r + 8, cy + radius + pulse_r + 8], outline=(46, 36, 98), width=2)
        safe_ellipse([cx - radius - pulse_r, cy - radius - pulse_r, cx + radius + pulse_r, cy + radius + pulse_r], outline=state_col if collapsed else violet, width=3)

        # Core Bloch sphere body
        sphere_fill = (12, 26, 54) if is_left else (30, 16, 50)
        safe_ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=sphere_fill, outline=primary_col, width=3)

        # Rotating 3D Bloch equator & meridian ellipses (gives strong smooth 30fps rotation!)
        eq_ry = max(8, int(radius * (0.28 + 0.14 * math.sin(t * 2.8 + (0.0 if is_left else 1.5)))))
        safe_ellipse([cx - radius + 4, cy - eq_ry, cx + radius - 4, cy + eq_ry], outline=lerp_rgb(primary_col, (30, 41, 82), 0.35), width=2)
        mer_rx = max(8, int(abs(math.cos(t * 2.4 + (0.0 if is_left else math.pi * 0.5))) * (radius - 6)))
        safe_ellipse([cx - mer_rx, cy - radius + 4, cx + mer_rx, cy + radius - 4], outline=lerp_rgb(violet, (30, 41, 82), 0.3), width=2)

        # Orbiting probability electron/phase dot on Bloch surface
        orb_ang = t * (4.6 if not collapsed else 2.2) * (1.0 if is_left else -1.0)
        ox = int(cx + math.cos(orb_ang) * (radius - 6))
        oy = int(cy + math.sin(orb_ang) * eq_ry)
        safe_ellipse([ox - 7, oy - 7, ox + 7, oy + 7], fill=(255, 255, 255), outline=primary_col, width=2)

        # Spin state vector arrow inside Bloch sphere
        vec_len = int(radius * 0.72)
        if not collapsed:
            # Spinning in superposition (opposite phase between A and B)
            spin_ang = t * 5.4 + (0.0 if is_left else math.pi)
            vx = int(cx + math.cos(spin_ang) * vec_len * 0.82)
            vy = int(cy + math.sin(spin_ang) * vec_len)
            # Ghost opposite vector to emphasize superposition |↑> + |↓>
            gx = int(cx - math.cos(spin_ang) * vec_len * 0.65)
            gy = int(cy - math.sin(spin_ang) * vec_len * 0.8)
            draw.line([(cx, cy), (gx, gy)], fill=lerp_rgb(violet, (20, 30, 60), 0.45), width=3)
            draw.line([(cx, cy), (vx, vy)], fill=cyan_bright if is_left else violet, width=6)
            safe_ellipse([vx - 8, vy - 8, vx + 8, vy + 8], fill=(255, 255, 255), outline=primary_col, width=2)
            state_txt = "|↑>+|↓>"
            state_badge_col = violet
        else:
            # Collapsed & locked strictly to |↑> or |↓>
            vy = cy - vec_len if spin_up else cy + vec_len
            vx = cx
            draw.line([(cx, cy + (vec_len // 2 if spin_up else -vec_len // 2)), (vx, vy)], fill=state_col, width=7)
            # Crisp arrowhead
            ah = 14
            if spin_up:
                draw.polygon([(vx, vy - 6), (vx - ah, vy + ah), (vx + ah, vy + ah)], fill=state_col)
            else:
                draw.polygon([(vx, vy + 6), (vx - ah, vy - ah), (vx + ah, vy - ah)], fill=state_col)
            safe_ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=(255, 255, 255))
            state_txt = "|↑> UP" if spin_up else "|↓> DOWN"
            state_badge_col = state_col

        # Scene 1: animated measurement laser probe aiming at Qubit A/B
        if scene_idx == 1:
            det_y = max(work_y0 + 4, cy - radius - 26)
            beam_col = gold if collapsed else cyan
            draw.line([(cx, det_y), (cx, cy - radius + 2)], fill=beam_col, width=4 if collapsed else 2)
            safe_round_rect([cx - 48, det_y - 22, cx + 48, det_y + 2], radius=8, fill=(24, 34, 62), outline=beam_col, width=2)
            draw.text((cx - 38, det_y - 19), f"ĐO {label}", font=fonts["mono_xs"], fill=beam_col)

        # Qubit title & live state pill below sphere
        lbl_top = min(work_y1 - 30, cy + radius + 12)
        safe_round_rect([cx - 72, lbl_top, cx + 72, lbl_top + 28], radius=10, fill=(14, 22, 44), outline=state_badge_col, width=2)
        draw.text((cx - 62, lbl_top + 4), f"QUBIT {label}: {state_txt}", font=fonts["mono_xs"], fill=state_badge_col)

    draw_qubit(qa_cx, q_cy, q_r, "A", a_is_up, True)
    draw_qubit(qb_cx, q_cy, q_r, "B", not a_is_up, False)

    # 3) Live Bell-Inequality CHSH Gauge (Classical S <= 2 vs Quantum S = 2√2 ≈ 2.83 > 2)
    safe_round_rect([x0 + pad, gauge_y0, x1 - pad, gauge_y1], radius=16, fill=(12, 20, 42), outline=violet if not collapsed else gold, width=2)
    gx0 = x0 + pad + 20
    gx1 = x1 - pad - 20
    gw = max(120, gx1 - gx0)

    # Live CHSH S value oscillating smoothly up to Tsirelson bound 2*sqrt(2) ≈ 2.828
    chsh_base = 2.15 + 0.678 * ease_out_cubic(min(1.0, t_norm * 1.25))
    chsh_s = min(2.828, chsh_base + 0.08 * math.sin(t * 5.2)) if scene_idx == 0 else (
        2.828 if collapsed else (2.45 + 0.35 * math.sin(t * 4.5))
    )
    chsh_max = 3.2

    draw.text(
        (gx0, gauge_y0 + 8),
        f"BẤT ĐẲNG THỨC BELL (CHSH): S = {chsh_s:.2f}  |  ĐỈNH LƯỢNG TỬ 2√2 ≈ 2.83 > 2",
        font=fonts["mono_sm"] if not compact else fonts["mono_xs"],
        fill=gold if chsh_s > 2.0 else cyan,
    )

    bar_y0 = gauge_y0 + (42 if not compact else 34)
    bar_h = 22 if not compact else 18
    bar_y1 = min(gauge_y1 - 12, bar_y0 + bar_h)
    safe_round_rect([gx0, bar_y0, gx1, bar_y1], radius=10, fill=(22, 32, 58), outline=slate_line, width=1)

    # Classical limit zone (0..2.0) and Quantum violation fill (2.0..2.83)
    lim2_x = gx0 + int(gw * (2.0 / chsh_max))
    cur_x = gx0 + int(gw * max(0.05, min(1.0, chsh_s / chsh_max)))
    safe_round_rect([gx0 + 2, bar_y0 + 2, min(lim2_x, cur_x), bar_y1 - 2], radius=8, fill=(56, 189, 248))
    if cur_x > lim2_x + 4:
        viol_col = gold if math.sin(t * 8.0) > 0.0 else violet
        safe_round_rect([lim2_x, bar_y0 + 2, cur_x, bar_y1 - 2], radius=8, fill=viol_col)

    # Vertical dashed/neon marker at Classical Limit S = 2.0
    draw.line([(lim2_x, bar_y0 - 4), (lim2_x, bar_y1 + 4)], fill=rose, width=3)
    # Marker at Tsirelson Quantum Bound 2√2 ≈ 2.83
    q_max_x = gx0 + int(gw * (2.828 / chsh_max))
    draw.line([(q_max_x, bar_y0 - 4), (q_max_x, bar_y1 + 4)], fill=emerald, width=3)

    if not compact:
        draw.text((lim2_x - 52, bar_y1 + 4), "Cổ điển <= 2", font=fonts["mono_xs"], fill=rose)
        draw.text((max(gx0, q_max_x - 46), bar_y1 + 4), "2√2 ≈ 2.83", font=fonts["mono_xs"], fill=emerald)
        draw.text((gx0, bar_y1 + 4), "E(a,b) = -cos(θ)", font=fonts["mono_xs"], fill=(148, 163, 184))

    # 4) Bottom narrative card
    safe_round_rect([x0 + pad, card_y0, x1 - pad, card_y1], radius=16, fill=(15, 23, 46), outline=cyan if scene_idx != 1 else gold, width=2)
    if scene_idx == 0:
        c_title = "Cặp hạt A-B chia sẻ 1 hàm sóng duy nhất |Ψ-> = (|↑↓> - |↓↑>)/√2"
        c_sub = "Trước khi đo cả hai chồng chất — đo A xác định spin ngược của B"
    elif scene_idx == 1:
        c_title = "Thí nghiệm Bell chứng minh CHSH S = 2√2 ≈ 2.83 > 2 (Nobel Vật lý 2022)"
        c_sub = "Bác bỏ biến ẩn Einstein: tương quan lượng tử vượt cổ điển"
    else:
        c_title = "Ứng dụng QKD: Tạo khóa bí mật tuyệt đối, nghe lén phá vỡ vướng víu ngay"
        c_sub = "Mỗi hạt vẫn ngẫu nhiên -> Không truyền tin vượt tốc độ c"
    draw.text((x0 + pad + 18, card_y0 + 10), c_title, font=fonts["bold_sm"] if not compact else fonts["mono_sm"], fill=(224, 242, 254))
    draw.text((x0 + pad + 18, card_y0 + (44 if not compact else 36)), c_sub, font=fonts["mono_xs"], fill=(148, 163, 184))


# ---------------------------------------------------------------------------
# MAIN RENDER LOOP (ZERO black intro, balanced full-frame 9:16 layout!)
# ---------------------------------------------------------------------------
def draw_doubleslit_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24

    cyan = (34, 211, 238)
    cyan_bright = (165, 243, 252)
    violet = (167, 139, 250)
    violet_deep = (124, 58, 237)
    emerald = (52, 211, 153)
    gold = (250, 204, 21)
    rose = (251, 113, 133)

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    def safe_arc(box: List[int], start: float, end: float, fill, width: int = 2) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        draw.arc([bx0, by0, bx1, by1], start=start, end=end, fill=fill, width=width)

    observer_on = scene_idx >= 2
    headers = [
        "THÍ NGHIỆM KHE ĐÔI: BẮN TỪNG HẠT -> RA VÂN GIAO THOA",
        "GIAO THOA SÓNG XÁC SUẤT: I = I₀·cos²(Δφ/2) = |ψ₁+ψ₂|²",
        "ĐẶT MÁY DÒ QUAN SÁT: SỤP ĐỔ HÀM SÓNG -> CHỈ CÒN 2 VẠCH!",
    ]
    draw.text(
        (x0 + pad, y0 + 16),
        headers[min(scene_idx, 2)],
        font=fonts["mono_sm"],
        fill=rose if observer_on else (cyan if scene_idx == 0 else violet),
    )

    compact = sh < 650
    card_h = 64 if compact else 78
    card_y1 = y1 - 14
    card_y0 = max(y0 + 130, card_y1 - card_h)

    work_y0 = y0 + 52
    work_y1 = max(work_y0 + 120, card_y0 - 12)
    work_h = work_y1 - work_y0

    inner_x0 = x0 + pad + 4
    inner_x1 = x1 - pad - 4
    inner_w = max(200, inner_x1 - inner_x0)
    cy = work_y0 + work_h // 2

    # Background lab grid
    grid_step = 48
    for gx in range(inner_x0, inner_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(15, 24, 46), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(inner_x0, gy), (inner_x1, gy)], fill=(15, 24, 46), width=1)

    # Key horizontal stations: Source -> Dual-Slit Barrier -> Interference Field -> Detector Screen + Intensity Curve
    src_x = inner_x0 + int(inner_w * 0.08)
    barrier_x = inner_x0 + int(inner_w * 0.33)
    screen_x = inner_x0 + int(inner_w * 0.77)
    curve_x0 = screen_x + 26
    curve_x1 = inner_x1 - 8
    curve_w = max(40, curve_x1 - curve_x0)

    slit_sep = max(56, min(int(work_h * 0.28), 160))
    slit_half_gap = max(12, min(int(work_h * 0.045), 22))
    s1_y = cy - slit_sep // 2
    s2_y = cy + slit_sep // 2

    # 1) Glowing quantum emitter source on the left
    pulse = 0.5 + 0.5 * math.sin(t * 7.5)
    src_r = max(20, min(32, int(work_h * 0.07)))
    safe_ellipse(
        [src_x - src_r - 12, cy - src_r - 12, src_x + src_r + 12, cy + src_r + 12],
        fill=lerp_rgb((14, 24, 48), cyan if not observer_on else gold, 0.25 + 0.30 * pulse),
    )
    safe_ellipse(
        [src_x - src_r, cy - src_r, src_x + src_r, cy + src_r],
        fill=(18, 32, 62),
        outline=cyan_bright if not observer_on else gold,
        width=3,
    )
    safe_ellipse(
        [src_x - 8, cy - 8, src_x + 8, cy + 8],
        fill=(255, 255, 255),
    )
    draw.text((src_x - 28, cy + src_r + 12), "NGUỒN", font=fonts["mono_xs"], fill=(148, 163, 184))

    # 2) Animated incident quanta stream from source to barrier
    n_quanta = 9
    for qi in range(n_quanta):
        prog = (t * 0.85 + qi / float(n_quanta)) % 1.0
        qx = int(lerp(src_x + src_r, barrier_x - 6, prog))
        target_y = s1_y if (qi % 2 == 0) else s2_y
        spread = math.sin(prog * math.pi) * (14 if not observer_on else 4) * math.sin(t * 6.0 + qi)
        qy = int(lerp(cy, target_y, ease_out_cubic(prog)) + spread)
        qr = 7 if qi % 3 == 0 else 5
        q_col = cyan_bright if (qi % 2 == 0) else violet
        if observer_on:
            q_col = gold if (qi % 2 == 0) else rose
        safe_ellipse([qx - qr - 4, qy - qr - 4, qx + qr + 4, qy + qr + 4], fill=lerp_rgb((12, 20, 42), q_col, 0.45))
        safe_ellipse([qx - qr, qy - qr, qx + qr, qy + qr], fill=q_col, outline=(255, 255, 255), width=1)

    # 3) Interference field (wavefronts when observer_on is False, classical 2-beam trajectories when True)
    field_span = max(60, screen_x - barrier_x - 14)
    if not observer_on:
        # Concentric cyan (S1) & violet (S2) wavefront arcs radiating from both slits
        n_rings = 7
        ring_spacing = field_span / float(n_rings)
        phase_shift = (t * 1.45) % 1.0
        for ri in range(n_rings):
            rad = int((ri + phase_shift) * ring_spacing)
            if rad < 14 or rad > field_span + 18:
                continue
            fade = max(0.22, 1.0 - (rad / float(field_span + 36)) * 0.72)
            col_s1 = lerp_rgb((18, 32, 62), cyan, fade)
            col_s2 = lerp_rgb((24, 20, 56), violet, fade)
            w_ring = 4 if ri % 2 == 0 else 3
            safe_arc([barrier_x - rad, s1_y - rad, barrier_x + rad, s1_y + rad], -68, 68, fill=col_s1, width=w_ring)
            safe_arc([barrier_x - rad, s2_y - rad, barrier_x + rad, s2_y + rad], -68, 68, fill=col_s2, width=w_ring)

        # Constructive interference nodal rays & pulsing antinode sparkles
        for m in (-2, -1, 0, 1, 2):
            fy = int(cy + m * (work_h * 0.165))
            if work_y0 + 18 < fy < work_y1 - 18:
                ray_col = lerp_rgb((20, 42, 74), cyan_bright if m == 0 else violet, 0.45 + 0.35 * math.sin(t * 6.0 - abs(m)))
                draw.line([(barrier_x + 12, cy), (screen_x - 10, fy)], fill=ray_col, width=3 if m == 0 else 2)
                # Animated photon packet riding along constructive fringe ray
                rp = (t * 0.9 + (m + 2) * 0.19) % 1.0
                px = int(lerp(barrier_x + 14, screen_x - 12, rp))
                py = int(lerp(cy, fy, rp))
                safe_ellipse([px - 6, py - 6, px + 6, py + 6], fill=cyan_bright if m % 2 == 0 else gold)
    else:
        # Observer collapse: classical particle beams straight through S1 and S2 -> 2 bands
        for bi, sy in enumerate((s1_y, s2_y)):
            beam_col = gold if bi == 0 else rose
            safe_round_rect(
                [barrier_x + 10, sy - 16, screen_x - 10, sy + 16],
                radius=8,
                fill=lerp_rgb((16, 22, 40), beam_col, 0.22 + 0.14 * math.sin(t * 8.0 + bi)),
            )
            for pi in range(6):
                bp = (t * 1.15 + pi / 6.0 + bi * 0.25) % 1.0
                bx = int(lerp(barrier_x + 12, screen_x - 10, bp))
                by = int(sy + math.sin(pi * 2.1 + t * 5.0) * 8)
                safe_ellipse([bx - 6, by - 6, bx + 6, by + 6], fill=beam_col, outline=(255, 255, 255), width=1)

        # Animated Observer / Which-Way Detector Sensor at S1
        obs_x = barrier_x + 36
        obs_y = max(work_y0 + 30, s1_y - slit_half_gap - 34)
        scan_p = 0.5 + 0.5 * math.sin(t * 9.0)
        draw.line([(obs_x, obs_y + 14), (barrier_x + 6, s1_y)], fill=lerp_rgb(rose, gold, scan_p), width=3)
        draw.line([(obs_x, obs_y + 14), (barrier_x + 6, s2_y)], fill=lerp_rgb(rose, gold, 1.0 - scan_p), width=2)
        safe_round_rect([obs_x - 56, obs_y - 18, obs_x + 56, obs_y + 18], radius=12, fill=(45, 16, 30), outline=rose, width=2)
        draw.text((obs_x - 44, obs_y - 11), "MÁY DÒ", font=fonts["mono_xs"], fill=rose)

    # 4) Dual-Slit Barrier wall
    bw = 16
    wall_col = (51, 65, 95)
    wall_out = cyan if not observer_on else rose
    safe_round_rect([barrier_x - bw // 2, work_y0 + 8, barrier_x + bw // 2, s1_y - slit_half_gap], radius=4, fill=wall_col, outline=wall_out, width=2)
    safe_round_rect([barrier_x - bw // 2, s1_y + slit_half_gap, barrier_x + bw // 2, s2_y - slit_half_gap], radius=4, fill=wall_col, outline=wall_out, width=2)
    safe_round_rect([barrier_x - bw // 2, s2_y + slit_half_gap, barrier_x + bw // 2, work_y1 - 8], radius=4, fill=wall_col, outline=wall_out, width=2)
    draw.text((barrier_x - 36, s1_y - 10), "S1", font=fonts["mono_xs"], fill=cyan_bright)
    draw.text((barrier_x - 36, s2_y - 10), "S2", font=fonts["mono_xs"], fill=violet)

    # 5) Live Detector Screen + Glowing Fringes + Intensity Curve I(y)
    scr_w = 20
    safe_round_rect([screen_x - scr_w // 2, work_y0 + 8, screen_x + scr_w // 2, work_y1 - 8], radius=8, fill=(10, 16, 32), outline=(71, 85, 105), width=2)

    n_samples = 64
    curve_pts: List[Tuple[int, int]] = []
    for si in range(n_samples):
        frac = si / float(n_samples - 1)
        sy = int(lerp(work_y0 + 16, work_y1 - 16, frac))
        dy_norm = (frac - 0.5) * 2.0  # -1..+1
        if not observer_on:
            # I = I0 * cos^2(DeltaPhi/2) * sinc-like single-slit envelope
            envelope = math.exp(-2.1 * dy_norm * dy_norm)
            cos_term = math.cos(dy_norm * math.pi * 3.0)
            intensity = envelope * (cos_term * cos_term)
            shimmer = 0.85 + 0.15 * math.sin(t * 7.0 + si * 0.45)
            val = min(1.0, intensity * shimmer)
            bar_col = lerp_rgb((12, 18, 36), cyan_bright if abs(dy_norm) < 0.25 else violet, val)
        else:
            # Classical 2 Gaussian bands centered at S1 and S2
            s1_n = (s1_y - cy) / float(max(1, work_h // 2))
            s2_n = (s2_y - cy) / float(max(1, work_h // 2))
            g1 = math.exp(-((dy_norm - s1_n) / 0.14) ** 2)
            g2 = math.exp(-((dy_norm - s2_n) / 0.14) ** 2)
            intensity = max(g1, g2)
            shimmer = 0.85 + 0.15 * math.sin(t * 8.0 + si * 0.35)
            val = min(1.0, intensity * shimmer)
            bar_col = lerp_rgb((12, 18, 36), gold if dy_norm < 0 else rose, val)

        # Draw glowing fringe slice on detector screen
        seg_h = max(3, int((work_y1 - work_y0 - 32) / n_samples) + 1)
        draw.rectangle([screen_x - scr_w // 2 + 3, sy - seg_h // 2, screen_x + scr_w // 2 - 3, sy + seg_h // 2], fill=bar_col)

        # Intensity curve point
        cx_pt = int(curve_x0 + val * (curve_w - 8))
        curve_pts.append((cx_pt, sy))

    if len(curve_pts) >= 2:
        draw.line([(curve_x0, work_y0 + 16), (curve_x0, work_y1 - 16)], fill=(51, 65, 85), width=2)
        draw.line(curve_pts, fill=rose if observer_on else cyan_bright, width=4)
        # Moving scan dot on intensity curve
        scan_idx = int(((t * 0.65) % 1.0) * (len(curve_pts) - 1))
        sx_dot, sy_dot = curve_pts[scan_idx]
        safe_ellipse([sx_dot - 6, sy_dot - 6, sx_dot + 6, sy_dot + 6], fill=gold, outline=(255, 255, 255), width=2)

    draw.text((curve_x0, work_y0 + 2), "I(y)" if not observer_on else "2 VẠCH", font=fonts["mono_xs"], fill=rose if observer_on else cyan_bright)

    # 6) Bottom formula & status summary card
    safe_round_rect(
        [inner_x0, card_y0, inner_x1, card_y1],
        radius=16,
        fill=(13, 22, 44),
        outline=rose if observer_on else accent,
        width=2,
    )
    if not observer_on:
        f_line = "d · sin(θ) = m · λ   |   I = I₀ · cos²(Δφ / 2)"
        s_line = "KHÔNG QUAN SÁT: Hạt đi qua CẢ 2 KHE như sóng -> Vân sáng/tối xen kẽ"
    else:
        f_line = "ĐO ĐƯỜNG ĐI (WHICH-WAY) -> HÀM SÓNG SỤP ĐỔ!"
        s_line = "CÓ MÁY DÒ: Giao thoa biến mất hoàn toàn -> Chỉ còn 2 vạch cổ điển"
    draw.text((inner_x0 + 16, card_y0 + 10), f_line, font=fonts["mono_sm"], fill=rose if observer_on else cyan_bright)
    draw.text((inner_x0 + 16, card_y0 + (36 if compact else 42)), s_line, font=fonts["mono_xs"], fill=(226, 232, 240))


def draw_transformer_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24

    cyan = (34, 211, 238)
    cyan_bright = (165, 243, 252)
    violet = (167, 139, 250)
    emerald = (52, 211, 153)
    gold = (250, 204, 21)
    rose = (251, 113, 133)

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    tokens = ["AI", "hiểu", "ngữ", "cảnh", "nhờ", "Attention"]
    short_tokens = ["AI", "hiểu", "ngữ", "cảnh", "nhờ", "Attn"]
    n_tok = len(tokens)

    headers = [
        "SELF-ATTENTION: ÁNH XẠ QUERY (Q), KEY (K) & VALUE (V)",
        "SCALED DOT-PRODUCT: softmax(QKᵀ / √d_k) · V",
        "MULTI-HEAD ATTENTION: 4 ĐẦU CHÚ Ý SONG SONG TRÊN LLM",
    ]
    header_col = cyan if scene_idx == 0 else (gold if scene_idx == 1 else violet)
    draw.text((x0 + pad, y0 + 16), headers[min(scene_idx, 2)], font=fonts["mono_sm"], fill=header_col)

    compact = sh < 650
    card_h = 62 if compact else 78
    card_y1 = y1 - 14
    card_y0 = max(y0 + 130, card_y1 - card_h)

    work_y0 = y0 + 52
    work_y1 = max(work_y0 + 140, card_y0 - 12)
    work_h = work_y1 - work_y0

    inner_x0 = x0 + pad + 4
    inner_x1 = x1 - pad - 4
    inner_w = max(240, inner_x1 - inner_x0)

    # Subtle neural telemetry grid
    grid_step = 48
    for gx in range(inner_x0, inner_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(15, 24, 46), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(inner_x0, gy), (inner_x1, gy)], fill=(15, 24, 46), width=1)

    # Dynamic active query token & multi-head definitions
    active_q = int((t * 0.92 + scene_idx * 1.3) % n_tok)
    head_colors = [cyan, violet, gold, emerald]
    head_names = ["H1: Ngữ pháp", "H2: Ngữ nghĩa", "H3: Tham chiếu", "H4: Ngữ cảnh"]
    active_head = int((t * 1.1) % 4) if scene_idx >= 2 else (scene_idx % 4)

    # Compute live 6x6 softmax(QK^T / sqrt(d_k)) attention weight matrix with smooth animation
    # Semantic affinity base matrix so relationships feel authentic (e.g. "AI" <-> "Attention", "ngữ" <-> "cảnh")
    base_logits = [
        [1.9, 1.4, 0.7, 0.8, 0.9, 2.2],
        [1.5, 1.7, 1.4, 1.5, 0.8, 1.6],
        [0.8, 1.3, 1.8, 2.4, 0.7, 1.2],
        [0.9, 1.5, 2.3, 1.9, 0.9, 1.5],
        [1.1, 1.2, 0.9, 1.0, 1.6, 2.5],
        [2.3, 1.5, 1.4, 1.8, 1.9, 2.1],
    ]
    temp = 0.78 if scene_idx == 1 else (0.85 if scene_idx >= 2 else 0.92)
    attn_mat: List[List[float]] = []
    for r in range(n_tok):
        row_logits: List[float] = []
        for c in range(n_tok):
            wave = 0.65 * math.sin(t * 2.4 + r * 1.15 - c * 0.95 + scene_idx * 1.2)
            head_bias = 0.45 * math.cos(t * 1.8 + (r + c) * 0.85 + active_head * 1.5)
            row_logits.append((base_logits[r][c] + wave + head_bias) / temp)
        m_val = max(row_logits)
        exps = [math.exp(v - m_val) for v in row_logits]
        s_exp = sum(exps) or 1.0
        attn_mat.append([e / s_exp for e in exps])

    active_weights = attn_mat[active_q]

    def draw_bezier_arc(
        p0: Tuple[float, float],
        p1: Tuple[float, float],
        p2: Tuple[float, float],
        col: Tuple[int, int, int],
        width: int,
        steps: int = 18,
    ) -> List[Tuple[int, int]]:
        pts: List[Tuple[int, int]] = []
        for si in range(steps + 1):
            u = si / float(steps)
            inv = 1.0 - u
            px = int(inv * inv * p0[0] + 2 * inv * u * p1[0] + u * u * p2[0])
            py = int(inv * inv * p0[1] + 2 * inv * u * p1[1] + u * u * p2[1])
            pts.append((px, py))
        if len(pts) >= 2:
            draw.line(pts, fill=col, width=max(1, width))
        return pts

    # Layout regions: Portrait stacks Token/Arcs above Heatmap+Bars; Landscape splits Left/Right
    if not compact:
        arc_x0, arc_x1 = inner_x0, inner_x1
        arc_y0 = work_y0 + 6
        arc_y1 = work_y0 + int(work_h * 0.43)
        tok_y = arc_y1 - 68
        tok_h = 52

        bot_y0 = arc_y1 + 14
        bot_y1 = work_y1 - 4
        mat_x0 = inner_x0
        mat_w = int(inner_w * 0.56)
        mat_x1 = mat_x0 + mat_w
        panel_x0 = mat_x1 + 18
        panel_x1 = inner_x1
    else:
        split_x = inner_x0 + int(inner_w * 0.56)
        arc_x0, arc_x1 = inner_x0, split_x - 14
        arc_y0 = work_y0 + 4
        arc_y1 = work_y0 + int(work_h * 0.64)
        tok_y = arc_y1 - 54
        tok_h = 44

        bot_y0 = work_y0 + 4
        bot_y1 = work_y1 - 4
        mat_x0 = split_x + 8
        mat_x1 = inner_x1
        panel_x0 = inner_x0
        panel_x1 = split_x - 14

    # 1) Animated Token Sequence Ribbon + Glowing Multi-Head Q/K/V Attention Arcs
    arc_w = max(180, arc_x1 - arc_x0)
    tok_gap = 10 if not compact else 6
    tok_w = max(36, (arc_w - tok_gap * (n_tok - 1)) // n_tok)
    tok_centers: List[Tuple[int, int]] = []
    for i in range(n_tok):
        tx0 = arc_x0 + i * (tok_w + tok_gap)
        tok_centers.append((tx0 + tok_w // 2, tok_y))

    # Draw glowing multi-head Q -> K attention arcs above tokens
    q_cx, q_top_y = tok_centers[active_q]
    max_arc_lift = max(48, tok_y - arc_y0 - 22)
    heads_to_draw = [0, 1, 2, 3] if scene_idx >= 2 else [active_head, (active_head + 1) % 4]

    for hi_idx, h_id in enumerate(heads_to_draw):
        h_col = head_colors[h_id]
        for k_idx in range(n_tok):
            w_val = active_weights[k_idx]
            k_cx, k_top_y = tok_centers[k_idx]
            dist_norm = abs(k_idx - active_q) / float(max(1, n_tok - 1))
            if k_idx == active_q:
                # Self-attention glowing loop above active query token
                loop_r = max(18, min(32, max_arc_lift // 3))
                pts = draw_bezier_arc(
                    (q_cx - 12, q_top_y - 2),
                    (q_cx, q_top_y - loop_r * 2),
                    (q_cx + 12, q_top_y - 2),
                    lerp_rgb((28, 42, 72), h_col, 0.55 + 0.45 * w_val),
                    width=max(2, int(2 + w_val * 5)),
                )
            else:
                lift = int((0.36 + 0.60 * dist_norm) * max_arc_lift) - hi_idx * 10
                lift = max(24, min(max_arc_lift, lift))
                mid_x = (q_cx + k_cx) * 0.5
                mid_y = max(arc_y0 + 8, q_top_y - lift)
                glow_col = lerp_rgb((24, 36, 66), h_col, min(1.0, 0.25 + w_val * 2.2))
                # Soft outer glow line
                draw_bezier_arc(
                    (q_cx, q_top_y - 2),
                    (mid_x, mid_y),
                    (k_cx, k_top_y - 2),
                    lerp_rgb((12, 20, 42), h_col, min(0.85, 0.18 + w_val * 1.4)),
                    width=max(4, int(5 + w_val * 10)),
                )
                pts = draw_bezier_arc(
                    (q_cx, q_top_y - 2),
                    (mid_x, mid_y),
                    (k_cx, k_top_y - 2),
                    glow_col,
                    width=max(2, int(2 + w_val * 6)),
                )
            # Animated glowing signal packet streaming along Q -> K arc
            if pts and (w_val > 0.12 or k_idx == (active_q + 1) % n_tok):
                prog = (t * (1.15 + 0.25 * hi_idx) + k_idx * 0.17) % 1.0
                p_idx = min(len(pts) - 1, int(prog * (len(pts) - 1)))
                px, py = pts[p_idx]
                orb_r = 6 if w_val > 0.22 else 4
                safe_ellipse([px - orb_r - 3, py - orb_r - 3, px + orb_r + 3, py + orb_r + 3], fill=lerp_rgb((15, 25, 48), h_col, 0.5))
                safe_ellipse([px - orb_r, py - orb_r, px + orb_r, py + orb_r], fill=(255, 255, 255), outline=h_col, width=2)

    # Draw token chips with Q/K/V role badges
    pulse = 0.5 + 0.5 * math.sin(t * 7.0)
    for i, tok in enumerate(tokens):
        tx0 = arc_x0 + i * (tok_w + tok_gap)
        tx1 = tx0 + tok_w
        is_q = i == active_q
        w_val = active_weights[i]
        outline_col = gold if is_q else lerp_rgb((56, 74, 108), cyan_bright if w_val > 0.20 else violet, min(1.0, w_val * 2.4))
        fill_col = lerp_rgb((24, 34, 62), gold, 0.22 + 0.16 * pulse) if is_q else lerp_rgb((13, 22, 44), cyan, min(0.38, w_val * 0.85))
        safe_round_rect([tx0, tok_y, tx1, tok_y + tok_h], radius=12, fill=fill_col, outline=outline_col, width=3 if is_q else 2)

        label_txt = tok if not compact else short_tokens[i]
        tb = draw.textbbox((0, 0), label_txt, font=fonts["mono_xs"])
        tw = tb[2] - tb[0]
        th = tb[3] - tb[1]
        draw.text((tx0 + max(4, (tok_w - tw) // 2), tok_y + max(4, (tok_h - th) // 2 - 2)), label_txt, font=fonts["mono_xs"], fill=(255, 255, 255) if is_q else (226, 232, 240))

        # Q / K / V mini indicator strip beneath each token
        badge_y = tok_y + tok_h + 4
        if is_q:
            draw.text((tx0 + max(2, tok_w // 2 - 14), badge_y), "Q*", font=fonts["mono_xs"], fill=gold)
        else:
            pct_str = f"{int(round(w_val * 100))}%"
            draw.text((tx0 + max(2, tok_w // 2 - 16), badge_y), pct_str, font=fonts["mono_xs"], fill=cyan_bright if w_val > 0.20 else (148, 163, 184))

    # Top-right Q/K/V or Multi-Head legend inside arc panel
    if scene_idx >= 2:
        leg_txt = f"4 HEADS SONG SONG | ACTIVE: {head_names[active_head]}"
        draw.text((arc_x0 + 4, arc_y0), leg_txt, font=fonts["mono_xs"], fill=head_colors[active_head])
    else:
        leg_txt = f"QUERY: \"{tokens[active_q]}\" -> KEY/VALUE WEIGHTS"
        draw.text((arc_x0 + 4, arc_y0), leg_txt, font=fonts["mono_xs"], fill=gold)

    # 2) Live Animated 6x6 Softmax Attention-Weight Heatmap Matrix: softmax(QK^T / sqrt(d_k))
    mat_title_y = bot_y0
    draw.text((mat_x0, mat_title_y), "MA TRẬN CHÚ Ý 6×6  softmax(QKᵀ/√d_k)", font=fonts["mono_xs"], fill=cyan_bright)

    lbl_w = 54 if not compact else 44
    lbl_h = 26 if not compact else 22
    grid_x0 = mat_x0 + lbl_w
    grid_y0 = mat_title_y + 24 + lbl_h
    grid_w = max(96, mat_x1 - grid_x0 - 4)
    grid_h = max(96, bot_y1 - grid_y0 - 4)
    cell_sz = max(16, min(grid_w // n_tok, grid_h // n_tok))
    actual_grid_w = cell_sz * n_tok
    actual_grid_h = cell_sz * n_tok

    # Column (Key) headers
    for c in range(n_tok):
        cx = grid_x0 + c * cell_sz + cell_sz // 2
        st = short_tokens[c][:4]
        draw.text((cx - 14, grid_y0 - lbl_h + 2), st, font=fonts["mono_xs"], fill=gold if c == active_q else (148, 163, 184))

    # Row (Query) headers + animated 6x6 heatmap cells
    scan_col = int((t * 3.2) % n_tok)
    for r in range(n_tok):
        ry = grid_y0 + r * cell_sz
        is_active_row = r == active_q
        draw.text((mat_x0 + 2, ry + max(2, cell_sz // 2 - 9)), short_tokens[r][:4], font=fonts["mono_xs"], fill=gold if is_active_row else (148, 163, 184))
        for c in range(n_tok):
            val = attn_mat[r][c]
            cx0 = grid_x0 + c * cell_sz + 2
            cy0 = ry + 2
            cx1 = grid_x0 + (c + 1) * cell_sz - 2
            cy1 = ry + cell_sz - 2
            # Smooth heatmap color ramp: obsidian -> violet -> cyan -> gold
            norm_v = min(1.0, val * 2.6)
            if norm_v < 0.45:
                cell_col = lerp_rgb((16, 24, 48), violet, norm_v / 0.45)
            elif norm_v < 0.80:
                cell_col = lerp_rgb(violet, cyan, (norm_v - 0.45) / 0.35)
            else:
                cell_col = lerp_rgb(cyan, gold, (norm_v - 0.80) / 0.20)
            if is_active_row:
                cell_col = lerp_rgb(cell_col, (255, 255, 255), 0.14 + 0.12 * pulse)
            outline_c = gold if (is_active_row and c == scan_col) else ((255, 255, 255) if is_active_row else (30, 44, 72))
            safe_round_rect([cx0, cy0, cx1, cy1], radius=6, fill=cell_col, outline=outline_c, width=2 if is_active_row else 1)
            if cell_sz >= 38:
                v_txt = f"{val:.2f}"[1:]  # e.g. .34
                txt_col = (10, 16, 30) if norm_v > 0.62 else (226, 232, 240)
                draw.text((cx0 + max(3, (cx1 - cx0) // 2 - 14), cy0 + max(3, (cy1 - cy0) // 2 - 9)), v_txt, font=fonts["mono_xs"], fill=txt_col)

    # Glowing bounding box around active query row in 6x6 matrix
    ar_y0 = grid_y0 + active_q * cell_sz
    safe_round_rect([grid_x0 - 2, ar_y0 - 2, grid_x0 + actual_grid_w + 2, ar_y0 + cell_sz + 2], radius=8, outline=gold, width=3)

    # 3) Right-side (Portrait) or Bottom-left (Landscape) Live Softmax Distribution & Multi-Head Panel
    if not compact:
        p_y0, p_y1 = bot_y0, bot_y1
        safe_round_rect([panel_x0, p_y0, panel_x1, p_y1], radius=16, fill=(13, 21, 42), outline=(45, 62, 98), width=2)
        draw.text((panel_x0 + 14, p_y0 + 12), f"SOFTMAX ROW: {tokens[active_q]}", font=fonts["mono_xs"], fill=gold)
        bar_x0 = panel_x0 + 14
        bar_w_max = max(40, panel_x1 - panel_x0 - 28)
        row_h = max(28, (p_y1 - p_y0 - 94) // n_tok)
        for i in range(n_tok):
            w_val = active_weights[i]
            by = p_y0 + 40 + i * row_h
            draw.text((bar_x0, by), f"{short_tokens[i]:<4} {int(round(w_val * 100)):>2}%", font=fonts["mono_xs"], fill=(226, 232, 240))
            track_y0 = by + 20
            track_y1 = min(by + row_h - 4, track_y0 + 10)
            safe_round_rect([bar_x0, track_y0, bar_x0 + bar_w_max, track_y1], radius=4, fill=(24, 34, 58))
            fill_w = max(8, int(bar_w_max * min(1.0, w_val * 2.2)))
            b_col = gold if i == active_q else (cyan_bright if w_val > 0.20 else violet)
            safe_round_rect([bar_x0, track_y0, bar_x0 + fill_w, track_y1], radius=4, fill=b_col)

        # Multi-head chips at bottom of right panel
        mh_y = p_y1 - 46
        chip_w = max(36, (bar_w_max - 18) // 4)
        for hi in range(4):
            cx0 = bar_x0 + hi * (chip_w + 6)
            is_act = hi == active_head or scene_idx >= 2
            safe_round_rect(
                [cx0, mh_y, cx0 + chip_w, mh_y + 32],
                radius=8,
                fill=lerp_rgb((18, 28, 52), head_colors[hi], 0.35 if is_act else 0.12),
                outline=head_colors[hi] if is_act else (45, 62, 98),
                width=2 if is_act else 1,
            )
            draw.text((cx0 + max(4, chip_w // 2 - 11), mh_y + 7), f"H{hi + 1}", font=fonts["mono_xs"], fill=(255, 255, 255) if is_act else (148, 163, 184))
    else:
        # Compact landscape: live horizontal softmax bars + Multi-Head chips beneath token ribbon
        p_y0 = arc_y1 + 10
        p_y1 = work_y1 - 4
        if p_y1 > p_y0 + 40:
            safe_round_rect([panel_x0, p_y0, panel_x1, p_y1], radius=14, fill=(13, 21, 42), outline=(45, 62, 98), width=2)
            draw.text((panel_x0 + 12, p_y0 + 8), f"SOFTMAX({tokens[active_q]}): Σw = 1.00", font=fonts["mono_xs"], fill=gold)
            bw_tot = max(80, panel_x1 - panel_x0 - 24)
            col_w = max(24, (bw_tot - 5 * 8) // n_tok)
            bar_base_y = p_y1 - 12
            bar_max_h = max(18, p_y1 - p_y0 - 44)
            for i in range(n_tok):
                w_val = active_weights[i]
                bx0 = panel_x0 + 12 + i * (col_w + 8)
                bh = max(6, int(bar_max_h * min(1.0, w_val * 2.4)))
                b_col = gold if i == active_q else (cyan_bright if w_val > 0.20 else violet)
                safe_round_rect([bx0, bar_base_y - bh, bx0 + col_w, bar_base_y], radius=6, fill=b_col)

    # 4) Bottom formula & status summary card
    safe_round_rect(
        [inner_x0, card_y0, inner_x1, card_y1],
        radius=16,
        fill=(13, 22, 44),
        outline=header_col,
        width=2,
    )
    if scene_idx == 0:
        f_line = "Attention(Q,K,V) = softmax(QKᵀ / √d_k) · V"
        s_line = f"ĐANG TRUY VẤN \"{tokens[active_q]}\": Ghép cặp Query-Key để gom ngữ cảnh từ Value"
    elif scene_idx == 1:
        f_line = "Score(i,j) = (Q_i · K_jᵀ) / √d_k   ->   Σ softmax = 1.00"
        s_line = "CHIA √d_k ổn định gradient -> Softmax khuếch đại từ khóa liên quan nhất"
    else:
        f_line = "MultiHead(Q,K,V) = Concat(head₁..head₄)·Wᴼ  |  Song song"
        s_line = "4 ĐẦU CHÚ Ý: ngữ pháp, ngữ nghĩa & tham chiếu xa toàn câu"
    draw.text((inner_x0 + 16, card_y0 + 10), f_line, font=fonts["mono_sm"], fill=cyan_bright if scene_idx < 2 else violet)
    draw.text((inner_x0 + 16, card_y0 + (34 if compact else 42)), s_line, font=fonts["mono_xs"], fill=(226, 232, 240))


def draw_gametheory_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24

    cyan = (34, 211, 238)
    cyan_bright = (165, 243, 252)
    violet = (167, 139, 250)
    emerald = (52, 211, 153)
    gold = (250, 204, 21)
    rose = (251, 113, 133)

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    headers = [
        "TIẾN THOÁI LƯỠNG NAN TÙ NHÂN: MA TRẬN THƯỞNG PHẠT 2×2",
        "CÂN BẰNG NASH: (PHẢN BỘI, PHẢN BỘI) vs TỐI ƯU PARETO",
        "TRÒ CHƠI LẶP LẠI: TIT-FOR-TAT DẪN ĐẾN HỢP TÁC BỀN VỮNG",
    ]
    header_col = cyan if scene_idx == 0 else (rose if scene_idx == 1 else emerald)
    draw.text((x0 + pad, y0 + 16), headers[min(scene_idx, 2)], font=fonts["mono_sm"], fill=header_col)

    compact = sh < 650
    card_h = 62 if compact else 78
    card_y1 = y1 - 14
    card_y0 = max(y0 + 130, card_y1 - card_h)

    work_y0 = y0 + 52
    work_y1 = max(work_y0 + 140, card_y0 - 12)
    work_h = work_y1 - work_y0

    inner_x0 = x0 + pad + 4
    inner_x1 = x1 - pad - 4
    inner_w = max(240, inner_x1 - inner_x0)

    # Subtle tactical game-theory grid
    grid_step = 48
    for gx in range(inner_x0, inner_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(15, 24, 46), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(inner_x0, gy), (inner_x1, gy)], fill=(15, 24, 46), width=1)

    # Layout regions: Portrait stacks 2x2 Matrix over Tit-for-Tat Bars; Landscape splits Left/Right
    if not compact:
        mat_x0, mat_x1 = inner_x0, inner_x1
        mat_y0 = work_y0 + 4
        mat_y1 = work_y0 + int(work_h * 0.56)

        bar_x0, bar_x1 = inner_x0, inner_x1
        bar_y0 = mat_y1 + 14
        bar_y1 = work_y1 - 4
    else:
        split_x = inner_x0 + int(inner_w * 0.54)
        mat_x0, mat_x1 = inner_x0, split_x - 10
        mat_y0, mat_y1 = work_y0 + 4, work_y1 - 4

        bar_x0, bar_x1 = split_x + 10, inner_x1
        bar_y0, bar_y1 = work_y0 + 4, work_y1 - 4

    # 1) Animated 2x2 Prisoner's Dilemma Payoff Matrix
    safe_round_rect([mat_x0, mat_y0, mat_x1, mat_y1], radius=18, fill=(11, 19, 38), outline=(42, 60, 96), width=2)

    pulse = 0.5 + 0.5 * math.sin(t * 5.6)
    scan_order = [(0, 0), (0, 1), (1, 0), (1, 1)]
    if scene_idx == 1:
        # Cycle through outcomes then lock strongly onto Nash Equilibrium (1, 1)
        scan_phase = int((t * 0.95) % 4)
        active_rc = (1, 1) if (t_norm > 0.55 or scan_phase == 3) else scan_order[scan_phase]
    elif scene_idx >= 2:
        # Alternate scanning between Pareto Cooperation (0,0) and Nash Trap (1,1) to show Tit-for-Tat escape
        cycle = [(0, 0), (0, 1), (1, 1), (0, 0)]
        active_rc = cycle[int((t * 0.95) % len(cycle))]
    else:
        active_rc = scan_order[int((t * 0.85) % 4)]

    # Matrix geometry
    row_lbl_w = 112 if not compact else 88
    col_lbl_h = 56 if not compact else 44
    m_pad = 14 if not compact else 10
    grid_x0 = mat_x0 + m_pad + row_lbl_w
    grid_y0 = mat_y0 + m_pad + col_lbl_h
    grid_x1 = mat_x1 - m_pad
    grid_y1 = mat_y1 - m_pad
    cell_gap = 12 if not compact else 8
    cell_w = max(60, (grid_x1 - grid_x0 - cell_gap) // 2)
    cell_h = max(48, (grid_y1 - grid_y0 - cell_gap) // 2)

    # Player B (Column) header
    draw.text((grid_x0 + max(0, (grid_x1 - grid_x0) // 2 - 74), mat_y0 + 8), "NGƯỜI CHƠI B", font=fonts["mono_xs"], fill=cyan_bright)
    col_labels = ["Hợp tác (C)", "Phản bội (D)"]
    for ci, clbl in enumerate(col_labels):
        cx0 = grid_x0 + ci * (cell_w + cell_gap)
        c_col = emerald if ci == 0 else rose
        tb = draw.textbbox((0, 0), clbl, font=fonts["mono_xs"])
        tw = tb[2] - tb[0]
        draw.text((cx0 + max(2, (cell_w - tw) // 2), grid_y0 - 24), clbl, font=fonts["mono_xs"], fill=c_col)

    # Player A (Row) header
    draw.text((mat_x0 + m_pad, mat_y0 + 14), "NGƯỜI A", font=fonts["mono_xs"], fill=gold)
    row_labels = ["Hợp tác", "Phản bội"]
    row_tags = ["(C)", "(D)"]
    for ri, rlbl in enumerate(row_labels):
        ry0 = grid_y0 + ri * (cell_h + cell_gap)
        r_col = emerald if ri == 0 else rose
        draw.text((mat_x0 + m_pad, ry0 + max(4, cell_h // 2 - 20)), rlbl, font=fonts["mono_xs"], fill=r_col)
        draw.text((mat_x0 + m_pad + 12, ry0 + max(22, cell_h // 2 + 2)), row_tags[ri], font=fonts["mono_xs"], fill=(148, 163, 184))

    # Payoff cells data: (payoff_str, tag_str, base_accent, is_pareto, is_nash)
    cells_meta = [
        [
            ("(+3, +3)", "TỐI ƯU PARETO", emerald, True, False),
            ("(0, +5)", "BỊ PHẢN BỘI", violet, False, False),
        ],
        [
            ("(+5, 0)", "PHẢN BỘI ĐƠN", violet, False, False),
            ("(+1, +1)", "CÂN BẰNG NASH", rose, False, True),
        ],
    ]

    for ri in range(2):
        for ci in range(2):
            payoff_str, tag_str, c_accent, is_pareto, is_nash = cells_meta[ri][ci]
            cx0 = grid_x0 + ci * (cell_w + cell_gap)
            cy0 = grid_y0 + ri * (cell_h + cell_gap)
            cx1 = cx0 + cell_w
            cy1 = cy0 + cell_h
            is_active = (ri, ci) == active_rc

            # Neon lock-in emphasis on Nash Equilibrium (1,1) and Pareto Optimal (0,0)
            nash_lock = is_nash and (scene_idx >= 1 or is_active)
            pareto_glow = is_pareto and (scene_idx != 1 or is_active)

            base_bg = (16, 26, 52)
            if is_active:
                fill_col = lerp_rgb(base_bg, c_accent, 0.28 + 0.16 * pulse)
            elif nash_lock:
                fill_col = lerp_rgb(base_bg, rose, 0.22 + 0.12 * pulse)
            elif pareto_glow:
                fill_col = lerp_rgb(base_bg, emerald, 0.16 + 0.08 * pulse)
            else:
                fill_col = base_bg

            if is_active:
                outline_col = gold if not is_nash else (255, 255, 255)
                border_w = 4
            elif nash_lock:
                outline_col = rose
                border_w = 3
            elif pareto_glow:
                outline_col = emerald
                border_w = 2
            else:
                outline_col = (48, 66, 102)
                border_w = 2

            safe_round_rect([cx0, cy0, cx1, cy1], radius=14, fill=fill_col, outline=outline_col, width=border_w)

            # Animated horizontal neon scanline inside active cell
            if is_active and cell_h > 24:
                scan_y = cy0 + 8 + int(((t * 1.9) % 1.0) * max(4, cell_h - 16))
                draw.line([(cx0 + 10, scan_y), (cx1 - 10, scan_y)], fill=lerp_rgb(c_accent, (255, 255, 255), 0.65), width=2)

            # Payoff score centered in cell
            p_font = fonts["bold_md"] if not compact else fonts["bold_sm"]
            pb = draw.textbbox((0, 0), payoff_str, font=p_font)
            pw, ph = pb[2] - pb[0], pb[3] - pb[1]
            px = cx0 + max(6, (cell_w - pw) // 2)
            py = cy0 + max(8, (cell_h - ph) // 2 - (14 if not compact else 10))
            draw_text_shadow(draw, (px, py), payoff_str, p_font, (255, 255, 255) if (is_active or nash_lock) else c_accent, offset=2)

            # Outcome tag pill inside bottom of cell
            tag_h = 24 if not compact else 20
            tag_y1 = cy1 - 8
            tag_y0 = max(py + ph + 4, tag_y1 - tag_h)
            if tag_y1 - tag_y0 >= 14:
                pill_fill = lerp_rgb((12, 20, 40), c_accent, 0.42 if (is_active or nash_lock or is_pareto) else 0.20)
                safe_round_rect([cx0 + 10, tag_y0, cx1 - 10, tag_y1], radius=8, fill=pill_fill, outline=c_accent, width=1)
                tb = draw.textbbox((0, 0), tag_str, font=fonts["mono_xs"])
                tw = tb[2] - tb[0]
                draw.text((cx0 + max(12, (cell_w - tw) // 2), tag_y0 + max(1, (tag_y1 - tag_y0 - (tb[3] - tb[1])) // 2 - 1)), tag_str, font=fonts["mono_xs"], fill=(255, 255, 255) if (is_active or nash_lock) else cyan_bright)

            # Glowing corner reticle on active scanning selector or Nash Lock-in
            if is_active:
                br = 12
                ret_col = gold if not is_nash else rose
                draw.line([(cx0 - 3, cy0 + br), (cx0 - 3, cy0 - 3), (cx0 + br, cy0 - 3)], fill=ret_col, width=3)
                draw.line([(cx1 - br, cy0 - 3), (cx1 + 3, cy0 - 3), (cx1 + 3, cy0 + br)], fill=ret_col, width=3)
                draw.line([(cx0 - 3, cy1 - br), (cx0 - 3, cy1 + 3), (cx0 + br, cy1 + 3)], fill=ret_col, width=3)
                draw.line([(cx1 - br, cy1 + 3), (cx1 + 3, cy1 + 3), (cx1 + 3, cy1 - br)], fill=ret_col, width=3)

    # Animated dominant-strategy pulse arrows pointing toward Nash (1,1)
    arr_prog = (t * 1.4) % 1.0
    # Horizontal arrow across bottom row (C -> D)
    ax_start = grid_x0 + cell_w // 2
    ax_end = grid_x0 + cell_w + cell_gap + cell_w // 2
    ay_mid = grid_y0 + cell_h + cell_gap // 2
    ax_orb = int(lerp(ax_start, ax_end, arr_prog))
    draw.line([(ax_start, ay_mid), (ax_end, ay_mid)], fill=lerp_rgb((36, 48, 78), rose, 0.55), width=2)
    safe_ellipse([ax_orb - 5, ay_mid - 5, ax_orb + 5, ay_mid + 5], fill=(255, 255, 255), outline=rose, width=2)

    # Vertical arrow down right column (C -> D)
    vx_mid = grid_x0 + cell_w + cell_gap // 2
    vy_start = grid_y0 + cell_h // 2
    vy_end = grid_y0 + cell_h + cell_gap + cell_h // 2
    vy_orb = int(lerp(vy_start, vy_end, arr_prog))
    draw.line([(vx_mid, vy_start), (vx_mid, vy_end)], fill=lerp_rgb((36, 48, 78), rose, 0.55), width=2)
    safe_ellipse([vx_mid - 5, vy_orb - 5, vx_mid + 5, vy_orb + 5], fill=(255, 255, 255), outline=rose, width=2)

    # 2) Live Iterated Tit-for-Tat Cumulative Payoff Bars (20 rounds animated)
    safe_round_rect([bar_x0, bar_y0, bar_x1, bar_y1], radius=18, fill=(11, 19, 38), outline=(42, 60, 96), width=2)

    total_rounds = 20
    # Smoothly advance simulated rounds across each scene so bars grow visibly at 30fps
    round_float = 2.0 + (total_rounds - 2.0) * (0.12 + 0.88 * t_norm)
    cur_round = max(1, min(total_rounds, int(round_float)))
    b_pad = 14 if not compact else 12
    draw.text((bar_x0 + b_pad, bar_y0 + 10), f"LẶP TIT-FOR-TAT | VÒNG {cur_round:02d}/{total_rounds}", font=fonts["mono_xs"], fill=emerald if scene_idx >= 2 else cyan_bright)

    # Strategy cumulative scores at current round (max 60 pts over 20 rounds)
    # Tit-for-Tat: cooperative lock-in ~2.95/round -> 59 pts; Always C: exploited ~1.70/round -> 34 pts; Always D: Nash trap ~1.10/round -> 22 pts
    strategies = [
        ("Tit-for-Tat", 2.95, emerald, "Hợp tác bền vững"),
        ("Luôn Hợp tác", 1.70, gold, "Dễ bị khai thác"),
        ("Luôn Phản bội", 1.10, rose, "Bẫy Nash (+1,+1)"),
    ]
    max_pts = 60.0
    bars_top = bar_y0 + (40 if not compact else 36)
    ribbon_h = 46 if not compact else 40
    bars_bot = max(bars_top + 60, bar_y1 - ribbon_h - 10)
    row_step = max(24, (bars_bot - bars_top) // len(strategies))
    track_x0 = bar_x0 + b_pad
    track_x1 = bar_x1 - b_pad
    track_w = max(80, track_x1 - track_x0)

    for si, (s_name, rate, s_col, s_note) in enumerate(strategies):
        sy = bars_top + si * row_step
        pts = min(max_pts, rate * round_float)
        # Subtle live oscillation so bars shimmer smoothly even near boundaries
        live_frac = max(0.06, min(1.0, (pts / max_pts) + 0.012 * math.sin(t * 4.5 + si * 1.4)))
        lbl_txt = f"{s_name}" if compact else f"{s_name} ({s_note})"
        score_txt = f"{int(round(pts)):>2} đ"
        draw.text((track_x0, sy), lbl_txt, font=fonts["mono_xs"], fill=(241, 245, 249) if si == 0 else (186, 198, 218))
        sb = draw.textbbox((0, 0), score_txt, font=fonts["mono_xs"])
        draw.text((track_x1 - (sb[2] - sb[0]), sy), score_txt, font=fonts["mono_xs"], fill=s_col)

        ty0 = sy + 20
        ty1 = min(sy + row_step - 6, ty0 + (16 if not compact else 14))
        safe_round_rect([track_x0, ty0, track_x1, ty1], radius=6, fill=(22, 32, 56))
        fw = max(12, int(track_w * live_frac))
        bar_fill = lerp_rgb(s_col, (255, 255, 255), 0.16 * pulse) if si == 0 else s_col
        safe_round_rect([track_x0, ty0, track_x0 + fw, ty1], radius=6, fill=bar_fill)
        # Glowing leading tip on each cumulative payoff bar
        tip_x = min(track_x1 - 4, track_x0 + fw)
        tip_y = (ty0 + ty1) // 2
        safe_ellipse([tip_x - 5, tip_y - 5, tip_x + 5, tip_y + 5], fill=(255, 255, 255), outline=s_col, width=2)

    # Bottom round-by-round Tit-for-Tat move history ribbon (C / D chips)
    rib_y0 = bar_y1 - ribbon_h - 4
    rib_y1 = bar_y1 - 8
    if rib_y1 - rib_y0 >= 22:
        n_chips = 10
        chip_gap = 6
        chip_w = max(16, (track_w - chip_gap * (n_chips - 1)) // n_chips)
        # Classic Tit-for-Tat sequence: C, C, D(retaliate), C(forgive), C, C, C, C, C, C
        tft_moves = ["C", "C", "D", "C", "C", "C", "C", "C", "C", "C"]
        active_chip = int((t * 3.0) % n_chips)
        for mi in range(n_chips):
            mx0 = track_x0 + mi * (chip_w + chip_gap)
            mx1 = mx0 + chip_w
            mv = tft_moves[mi]
            unlocked = (mi + 1) <= max(1, (cur_round + 1) // 2)
            is_cur = mi == active_chip
            m_col = emerald if mv == "C" else rose
            c_fill = lerp_rgb((18, 28, 52), m_col, (0.45 if is_cur else 0.25) if unlocked else 0.08)
            c_out = (255, 255, 255) if is_cur else (m_col if unlocked else (40, 54, 84))
            safe_round_rect([mx0, rib_y0, mx1, rib_y1], radius=7, fill=c_fill, outline=c_out, width=2 if is_cur else 1)
            mb = draw.textbbox((0, 0), mv, font=fonts["mono_xs"])
            draw.text((mx0 + max(2, (chip_w - (mb[2] - mb[0])) // 2), rib_y0 + max(2, (rib_y1 - rib_y0 - (mb[3] - mb[1])) // 2 - 1)), mv, font=fonts["mono_xs"], fill=(255, 255, 255) if unlocked else (100, 116, 139))

    # 3) Bottom formula & status summary card
    safe_round_rect(
        [inner_x0, card_y0, inner_x1, card_y1],
        radius=16,
        fill=(13, 22, 44),
        outline=header_col,
        width=2,
    )
    if scene_idx == 0:
        f_line = "T(5) > R(3) > P(1) > S(0)   |   2R > T + S"
        s_line = "MA TRẬN 2×2: Tự tối ưu cá nhân dễ đẩy cả 2 rơi vào bẫy Phản bội"
    elif scene_idx == 1:
        f_line = "Nash: (Phản bội, Phản bội) = (+1,+1)  <  Pareto: (+3,+3)"
        s_line = "CHIẾN LƯỢC TRỘI: 1 lượt chơi đơn lẻ luôn khóa chặt tại Cân bằng Nash"
    else:
        f_line = "Tit-for-Tat: Khởi đầu Hợp tác -> Phản chiếu nước đi đối thủ"
        s_line = "CHƠI LẶP LẠI: Phạt phản bội ngay, tha thứ khi hợp tác -> Tổng điểm #1"
    draw.text((inner_x0 + 16, card_y0 + 10), f_line, font=fonts["mono_sm"], fill=header_col)
    draw.text((inner_x0 + 16, card_y0 + (34 if compact else 42)), s_line, font=fonts["mono_xs"], fill=(226, 232, 240))


_LORENZ_CACHE: Dict[str, Any] = {}


def _get_lorenz_trajectories() -> Dict[str, Any]:
    """Precompute canonical Lorenz strange-attractor twin trajectories (σ=10, ρ=28, β=8/3, δ₀=10^-6) via RK4."""
    if _LORENZ_CACHE:
        return _LORENZ_CACHE

    sigma = 10.0
    rho = 28.0
    beta = 8.0 / 3.0
    dt = 0.01

    def rk4_step(x: float, y: float, z: float) -> Tuple[float, float, float]:
        def deriv(px: float, py: float, pz: float) -> Tuple[float, float, float]:
            return (
                sigma * (py - px),
                px * (rho - pz) - py,
                px * py - beta * pz,
            )

        k1x, k1y, k1z = deriv(x, y, z)
        k2x, k2y, k2z = deriv(x + 0.5 * dt * k1x, y + 0.5 * dt * k1y, z + 0.5 * dt * k1z)
        k3x, k3y, k3z = deriv(x + 0.5 * dt * k2x, y + 0.5 * dt * k2y, z + 0.5 * dt * k2z)
        k4x, k4y, k4z = deriv(x + dt * k3x, y + dt * k3y, z + dt * k3z)
        return (
            x + (dt / 6.0) * (k1x + 2.0 * k2x + 2.0 * k3x + k4x),
            y + (dt / 6.0) * (k1y + 2.0 * k2y + 2.0 * k3y + k4y),
            z + (dt / 6.0) * (k1z + 2.0 * k2z + 2.0 * k3z + k4z),
        )

    # Burn-in onto the strange attractor
    bx, by, bz = 1.0, 1.0, 1.0
    for _ in range(450):
        bx, by, bz = rk4_step(bx, by, bz)

    n_steps = 2800
    xa, ya, za = bx, by, bz
    xb, yb, zb = bx + 1e-6, by, bz

    traj_a: List[Tuple[float, float, float]] = []
    traj_b: List[Tuple[float, float, float]] = []
    dists: List[float] = []
    log_dists: List[float] = []

    for _ in range(n_steps):
        traj_a.append((xa, ya, za))
        traj_b.append((xb, yb, zb))
        d = math.sqrt((xa - xb) ** 2 + (ya - yb) ** 2 + (za - zb) ** 2)
        dists.append(d)
        log_dists.append(math.log10(max(1e-7, d)))
        xa, ya, za = rk4_step(xa, ya, za)
        xb, yb, zb = rk4_step(xb, yb, zb)

    _LORENZ_CACHE["traj_a"] = traj_a
    _LORENZ_CACHE["traj_b"] = traj_b
    _LORENZ_CACHE["dists"] = dists
    _LORENZ_CACHE["log_dists"] = log_dists
    _LORENZ_CACHE["n_steps"] = n_steps
    _LORENZ_CACHE["dt"] = dt
    return _LORENZ_CACHE


def draw_chaos_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24

    cyan = (34, 211, 238)
    cyan_bright = (165, 243, 252)
    coral = (251, 146, 60)
    coral_bright = (254, 215, 170)
    rose = (251, 113, 133)
    emerald = (52, 211, 153)
    gold = (250, 204, 21)
    violet = (167, 139, 250)

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    headers = [
        "HIỆU ỨNG CÁNH BƯỚM: 2 QUỸ ĐẠO LỆCH δ₀ = 10^-6 TÁCH RỜI",
        "HẤP DẪN TỬ LORENZ: σ=10, ρ=28, β=8/3 (ĐÔI CÁNH BƯỚM)",
        "CHÂN TRỜI DỰ BÁO: LYAPUNOV λ ≈ 0.906 -> δ(t) ≈ δ₀·e^(λt)",
    ]
    header_col = cyan if scene_idx == 0 else (violet if scene_idx == 1 else coral)
    draw.text((x0 + pad, y0 + 16), headers[min(scene_idx, 2)], font=fonts["mono_sm"], fill=header_col)

    compact = sh < 650
    card_h = 62 if compact else 78
    card_y1 = y1 - 14
    card_y0 = max(y0 + 130, card_y1 - card_h)

    work_y0 = y0 + 52
    work_y1 = max(work_y0 + 140, card_y0 - 12)
    work_h = work_y1 - work_y0

    inner_x0 = x0 + pad + 4
    inner_x1 = x1 - pad - 4
    inner_w = max(240, inner_x1 - inner_x0)

    # Subtle phase-space grid
    grid_step = 48
    for gx in range(inner_x0, inner_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(14, 23, 44), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(inner_x0, gy), (inner_x1, gy)], fill=(14, 23, 44), width=1)

    # Layout: Portrait stacks Lorenz Butterfly over Lyapunov Meter; Landscape splits Left/Right
    if not compact:
        attr_x0, attr_x1 = inner_x0, inner_x1
        attr_y0 = work_y0 + 4
        attr_y1 = work_y0 + int(work_h * 0.60)

        lyap_x0, lyap_x1 = inner_x0, inner_x1
        lyap_y0 = attr_y1 + 12
        lyap_y1 = work_y1 - 4
    else:
        split_x = inner_x0 + int(inner_w * 0.57)
        attr_x0, attr_x1 = inner_x0, split_x - 10
        attr_y0, attr_y1 = work_y0 + 4, work_y1 - 4

        lyap_x0, lyap_x1 = split_x + 10, inner_x1
        lyap_y0, lyap_y1 = work_y0 + 4, work_y1 - 4

    cache = _get_lorenz_trajectories()
    traj_a: List[Tuple[float, float, float]] = cache["traj_a"]
    traj_b: List[Tuple[float, float, float]] = cache["traj_b"]
    dists: List[float] = cache["dists"]
    log_dists: List[float] = cache["log_dists"]
    n_steps: int = cache["n_steps"]
    dt: float = cache["dt"]

    # Map scene_idx + t_norm to Lorenz step index so each scene showcases a vivid chapter
    tn_clamped = max(0.0, min(1.0, t_norm))
    if scene_idx == 0:
        # Start glued together, then dramatically peel apart onto opposite lobes
        cur_step = int(lerp(240, 2250, tn_clamped))
        yaw = 0.22 + 0.55 * math.sin(t * 0.72)
        pitch = 0.16 + 0.08 * math.cos(t * 0.55)
        tail_len = 360
    elif scene_idx == 1:
        # Full 3D rotating butterfly strange attractor with twin glowing ribbons
        cur_step = int(lerp(950, n_steps - 1, tn_clamped))
        yaw = 0.45 + 0.85 * math.sin(t * 0.88)
        pitch = 0.20 + 0.12 * math.sin(t * 0.62)
        tail_len = 460
    else:
        # Lyapunov exponential horizon: sweep from tiny error to chaotic saturation
        cur_step = int(lerp(520, n_steps - 1, tn_clamped))
        yaw = -0.25 + 0.68 * math.sin(t * 0.78)
        pitch = 0.18 + 0.10 * math.cos(t * 0.60)
        tail_len = 420
    cur_step = max(2, min(n_steps - 1, cur_step))

    # 1) Lorenz Strange Attractor Butterfly Panel
    safe_round_rect([attr_x0, attr_y0, attr_x1, attr_y1], radius=18, fill=(9, 16, 34), outline=(42, 62, 102), width=2)

    aw = max(120, attr_x1 - attr_x0)
    ah = max(100, attr_y1 - attr_y0)
    cx = (attr_x0 + attr_x1) * 0.5
    cy = attr_y0 + ah * 0.54
    scale_x = (aw * 0.42) / 24.0
    scale_z = (ah * 0.40) / 24.0
    proj_scale = min(scale_x, scale_z)

    cos_y, sin_y = math.cos(yaw), math.sin(yaw)
    cos_p, sin_p = math.cos(pitch), math.sin(pitch)

    def project(pt: Tuple[float, float, float]) -> Tuple[int, int]:
        px, py, pz = pt[0], pt[1], pt[2] - 25.0
        rx = px * cos_y - py * sin_y
        ry = px * sin_y + py * cos_y
        rz = pz * cos_p - ry * sin_p
        sx = int(max(attr_x0 + 10, min(attr_x1 - 10, cx + rx * proj_scale)))
        sy = int(max(attr_y0 + 28, min(attr_y1 - 12, cy - rz * proj_scale)))
        return (sx, sy)

    # Ambient ghostly strange-attractor skeleton (both butterfly wings always legible)
    skel_pts = [project(traj_a[i]) for i in range(0, n_steps, 5)]
    if len(skel_pts) >= 2:
        draw.line(skel_pts, fill=(26, 44, 78), width=2)

    # Equilibrium wing centers C- and C+ (sqrt(beta*(rho-1)) ≈ 8.485, z = 27)
    eq_r = math.sqrt(8.0 / 3.0 * 27.0)
    pulse = 0.5 + 0.5 * math.sin(t * 5.2)
    for eq_sign, eq_lbl, eq_col in [(-1.0, "C-", cyan), (1.0, "C+", coral)]:
        ex, ey = project((eq_sign * eq_r, eq_sign * eq_r, 27.0))
        rad_outer = int(12 + 5 * pulse)
        safe_ellipse([ex - rad_outer, ey - rad_outer, ex + rad_outer, ey + rad_outer], outline=lerp_rgb((30, 48, 82), eq_col, 0.55), width=2)
        safe_ellipse([ex - 4, ey - 4, ex + 4, ey + 4], fill=eq_col)
        draw.text((ex + 8, max(attr_y0 + 26, ey - 10)), eq_lbl, font=fonts["mono_xs"], fill=lerp_rgb((148, 163, 184), eq_col, 0.7))

    # Draw twin glowing trajectories (Cyan A vs Coral-Amber B) with segmented brightness ramp
    start_i = max(0, cur_step - tail_len)
    stride = 2
    n_segs = 10
    span = max(1, cur_step - start_i)
    for seg in range(n_segs):
        s0 = start_i + (seg * span) // n_segs
        s1 = start_i + ((seg + 1) * span) // n_segs
        if s1 <= s0:
            continue
        frac = (seg + 1) / float(n_segs)
        pts_a = [project(traj_a[k]) for k in range(s0, min(cur_step + 1, s1 + 1), stride)]
        pts_b = [project(traj_b[k]) for k in range(s0, min(cur_step + 1, s1 + 1), stride)]
        col_a = lerp_rgb((18, 56, 86), cyan_bright if frac > 0.85 else cyan, frac)
        col_b = lerp_rgb((78, 36, 26), coral_bright if frac > 0.85 else coral, frac)
        w_line = 2 if frac < 0.5 else (3 if frac < 0.85 else 4)
        if len(pts_a) >= 2:
            draw.line(pts_a, fill=col_a, width=w_line)
        if len(pts_b) >= 2:
            draw.line(pts_b, fill=col_b, width=w_line)

    # Live heads & glowing divergence tether between A and B
    head_a = project(traj_a[cur_step])
    head_b = project(traj_b[cur_step])
    cur_dist = dists[cur_step]
    screen_sep = math.hypot(head_a[0] - head_b[0], head_a[1] - head_b[1])

    if screen_sep > 10.0:
        # Pulsing divergence tether connecting the two separated butterfly heads
        tether_col = rose if cur_dist > 5.0 else gold
        n_dash = max(6, int(screen_sep // 14))
        for di in range(0, n_dash, 2):
            f0 = di / float(n_dash)
            f1 = min(1.0, (di + 1) / float(n_dash))
            p0 = (int(lerp(head_a[0], head_b[0], f0)), int(lerp(head_a[1], head_b[1], f0)))
            p1 = (int(lerp(head_a[0], head_b[0], f1)), int(lerp(head_a[1], head_b[1], f1)))
            draw.line([p0, p1], fill=tether_col, width=3)
        mid_x = (head_a[0] + head_b[0]) // 2
        mid_y = (head_a[1] + head_b[1]) // 2
        sep_txt = f"δ = {cur_dist:.2f}" if cur_dist >= 0.01 else f"δ = {cur_dist:.1e}"
        sb = draw.textbbox((0, 0), sep_txt, font=fonts["mono_xs"])
        sw_txt = sb[2] - sb[0] + 16
        sh_txt = sb[3] - sb[1] + 8
        bx0 = max(attr_x0 + 8, min(attr_x1 - sw_txt - 8, mid_x - sw_txt // 2))
        by0 = max(attr_y0 + 30, min(attr_y1 - sh_txt - 8, mid_y - sh_txt // 2))
        safe_round_rect([bx0, by0, bx0 + sw_txt, by0 + sh_txt], radius=8, fill=(24, 16, 36), outline=tether_col, width=2)
        draw.text((bx0 + 8, by0 + 3), sep_txt, font=fonts["mono_xs"], fill=tether_col)

    for (hx, hy), h_col, h_core in [(head_a, cyan, cyan_bright), (head_b, coral, coral_bright)]:
        r_glow = int(14 + 4 * pulse)
        safe_ellipse([hx - r_glow, hy - r_glow, hx + r_glow, hy + r_glow], outline=h_col, width=2)
        safe_ellipse([hx - 7, hy - 7, hx + 7, hy + 7], fill=h_col, outline=(255, 255, 255), width=2)
        safe_ellipse([hx - 3, hy - 3, hx + 3, hy + 3], fill=h_core)

    # Legend pills inside attractor top corners
    draw.text((attr_x0 + 14, attr_y0 + 8), "● A: x₀ (Cyan)   ● B: x₀ + 10^-6 (Coral)", font=fonts["mono_xs"], fill=(226, 232, 240))
    phase_tag = "ĐANG DÍNH LIỀN" if cur_dist < 0.05 else ("BẮT ĐẦU TÁCH!" if cur_dist < 4.0 else "HỖN LOẠN TOÀN PHẦN")
    phase_col = emerald if cur_dist < 0.05 else (gold if cur_dist < 4.0 else rose)
    pb = draw.textbbox((0, 0), phase_tag, font=fonts["mono_xs"])
    pw = pb[2] - pb[0] + 16
    safe_round_rect([attr_x1 - pw - 10, attr_y0 + 6, attr_x1 - 10, attr_y0 + 30], radius=10, fill=(16, 26, 48), outline=phase_col, width=2)
    draw.text((attr_x1 - pw - 2, attr_y0 + 9), phase_tag, font=fonts["mono_xs"], fill=phase_col)

    # 2) Live Lyapunov Exponential Divergence Meter & log10(δ(t)) Graph Panel
    safe_round_rect([lyap_x0, lyap_y0, lyap_x1, lyap_y1], radius=18, fill=(11, 19, 38), outline=(42, 60, 96), width=2)

    cur_t_lorenz = cur_step * dt
    cur_log_d = log_dists[cur_step]
    # Normalize log10(δ) from [-6.0 .. +1.6] -> [0.0 .. 1.0]
    div_ratio = max(0.0, min(1.0, (cur_log_d - (-6.0)) / 7.6))
    meter_col = emerald if div_ratio < 0.45 else (gold if div_ratio < 0.72 else rose)

    draw.text((lyap_x0 + 14, lyap_y0 + 10), "ĐO PHÂN KỲ LYAPUNOV: δ(t) ≈ δ₀ · e^(λt)", font=fonts["mono_xs"], fill=gold)

    # Live exponential progress meter bar
    bar_x0 = lyap_x0 + 14
    bar_x1 = lyap_x1 - 14
    bar_y0 = lyap_y0 + 36
    bar_h = 22 if compact else 26
    bar_y1 = bar_y0 + bar_h
    safe_round_rect([bar_x0, bar_y0, bar_x1, bar_y1], radius=10, fill=(18, 30, 56), outline=(51, 65, 85), width=1)
    fill_w = max(14, int((bar_x1 - bar_x0 - 4) * div_ratio))
    safe_round_rect([bar_x0 + 2, bar_y0 + 2, bar_x0 + 2 + fill_w, bar_y1 - 2], radius=8, fill=meter_col)
    meter_val = f"t={cur_t_lorenz:4.1f}s  |  δ(t)={cur_dist:.2e}  |  λ≈0.906"
    draw.text((bar_x0 + 10, bar_y0 + (2 if compact else 4)), meter_val, font=fonts["mono_xs"], fill=(8, 12, 24) if div_ratio > 0.55 else (241, 245, 249))

    # Log-scale divergence curve plot below the meter bar
    gx0 = lyap_x0 + 18
    gx1 = lyap_x1 - 18
    gy0 = bar_y1 + 14
    gy1 = lyap_y1 - 14
    if gx1 - gx0 > 80 and gy1 - gy0 > 46:
        safe_round_rect([gx0, gy0, gx1, gy1], radius=10, fill=(8, 14, 28), outline=(34, 48, 78), width=1)
        plot_w = gx1 - gx0 - 16
        plot_h = gy1 - gy0 - 16
        px0, py0 = gx0 + 8, gy0 + 8

        # Predictability horizon threshold line (δ = 1.0 -> log10 = 0.0)
        horizon_ratio = (0.0 - (-6.0)) / 7.6
        hy = int(py0 + plot_h * (1.0 - horizon_ratio))
        for hx_d in range(px0, px0 + plot_w, 16):
            draw.line([(hx_d, hy), (min(px0 + plot_w, hx_d + 9), hy)], fill=(120, 48, 72), width=2)
        draw.text((px0 + 4, max(py0 + 2, hy - 18)), "NGƯỠNG HỖN LOẠN (δ = 1 | ~2 TUẦN)", font=fonts["mono_xs"], fill=rose)

        # Theoretical Lyapunov slope line: log10(δ₀) + (λ / ln 10) * t
        theo_pts: List[Tuple[int, int]] = []
        for k in range(0, n_steps, 40):
            tk = k * dt
            log_theo = -6.0 + (0.906 / math.log(10.0)) * tk
            if log_theo > 1.6:
                break
            fx = k / float(n_steps - 1)
            fy = max(0.0, min(1.0, (log_theo - (-6.0)) / 7.6))
            theo_pts.append((int(px0 + fx * plot_w), int(py0 + plot_h * (1.0 - fy))))
        if len(theo_pts) >= 2:
            draw.line(theo_pts, fill=(88, 76, 148), width=2)

        # Actual RK4 twin-trajectory log10(δ(t)) curve up to cur_step
        curve_pts: List[Tuple[int, int]] = []
        step_inc = max(4, cur_step // 90)
        for k in range(0, cur_step + 1, step_inc):
            fx = k / float(n_steps - 1)
            fy = max(0.0, min(1.0, (log_dists[k] - (-6.0)) / 7.6))
            curve_pts.append((int(px0 + fx * plot_w), int(py0 + plot_h * (1.0 - fy))))
        # Always include exact cur_step endpoint
        fx_cur = cur_step / float(n_steps - 1)
        fy_cur = div_ratio
        cur_pt = (int(px0 + fx_cur * plot_w), int(py0 + plot_h * (1.0 - fy_cur)))
        curve_pts.append(cur_pt)
        if len(curve_pts) >= 2:
            draw.line(curve_pts, fill=meter_col, width=3)

        # Vertical scan cursor + glowing live dot
        draw.line([(cur_pt[0], py0), (cur_pt[0], py0 + plot_h)], fill=lerp_rgb((40, 56, 86), meter_col, 0.55), width=2)
        safe_ellipse([cur_pt[0] - 6, cur_pt[1] - 6, cur_pt[0] + 6, cur_pt[1] + 6], fill=meter_col, outline=(255, 255, 255), width=2)

    # 3) Bottom formula & takeaway card
    safe_round_rect(
        [inner_x0, card_y0, inner_x1, card_y1],
        radius=16,
        fill=(13, 22, 44),
        outline=header_col,
        width=2,
    )
    if scene_idx == 0:
        f_line = "δ₀ = 10^-6  ->  δ(t) ≈ δ₀ · e^(λt)   |   Hệ tất định 100%"
        s_line = "CÁNH BƯỚM: Sai số siêu nhỏ khuếch đại thành khác biệt lớn"
    elif scene_idx == 1:
        f_line = "dx/dt=σ(y-x), dy/dt=x(ρ-z)-y, dz/dt=xy-βz  (σ=10, ρ=28, β=8/3)"
        s_line = "LORENZ: Quỹ đạo trên đôi cánh bướm, không bao giờ lặp"
    else:
        f_line = "λ ≈ +0.906 > 0   |   T_dự_báo ≈ (1/λ)·ln(Δ/δ₀) ≈ 14 ngày"
        s_line = "GIỚI HẠN: Siêu máy tính không dự báo bão quá 2 tuần"
    draw.text((inner_x0 + 16, card_y0 + 10), f_line, font=fonts["mono_sm"], fill=header_col)
    draw.text((inner_x0 + 16, card_y0 + (34 if compact else 42)), s_line, font=fonts["mono_xs"], fill=(226, 232, 240))


def draw_rsa_stage(
    draw: ImageDraw.ImageDraw,
    rect: Tuple[int, int, int, int],
    t: float,
    t_norm: float,
    scene_idx: int,
    accent: Tuple[int, int, int],
    fonts: Dict[str, ImageFont.FreeTypeFont],
) -> None:
    x0, y0, x1, y1 = rect
    sw, sh = x1 - x0, y1 - y0
    pad = 24

    cyan = (34, 211, 238)
    cyan_bright = (165, 243, 252)
    gold = (250, 204, 21)
    emerald = (52, 211, 153)
    rose = (251, 113, 133)
    violet = (167, 139, 250)
    slate = (148, 163, 184)

    def safe_round_rect(box: List[int], radius: int, fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        r = max(1, min(radius, (bx1 - bx0) // 2, (by1 - by0) // 2))
        draw.rounded_rectangle([bx0, by0, bx1, by1], radius=r, fill=fill, outline=outline, width=width)

    def safe_ellipse(box: List[int], fill=None, outline=None, width: int = 1) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 1 or by1 <= by0 + 1:
            return
        draw.ellipse([bx0, by0, bx1, by1], fill=fill, outline=outline, width=width)

    def safe_arc(box: List[int], start: float, end: float, fill=None, width: int = 2) -> None:
        bx0, by0, bx1, by1 = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        if bx1 <= bx0 + 2 or by1 <= by0 + 2:
            return
        draw.arc([bx0, by0, bx1, by1], start=start, end=end, fill=fill, width=width)

    def draw_padlock(cx: int, cy: int, rad: int, unlocked: float, col: Tuple[int, int, int]) -> None:
        pulse_r = int(rad * 1.45 + 6 * math.sin(t * 5.0))
        safe_ellipse([cx - pulse_r, cy - pulse_r, cx + pulse_r, cy + pulse_r], outline=lerp_rgb((24, 38, 68), col, 0.55), width=2)
        inner_r = int(rad * 1.18 + 3 * math.cos(t * 6.0))
        safe_ellipse([cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r], fill=(12, 22, 44), outline=col, width=3)

        lift = int(unlocked * (rad * 0.42))
        sh_w = int(rad * 0.58)
        sh_h = int(rad * 0.62)
        sh_x0 = cx - sh_w // 2 + int(unlocked * 4)
        sh_x1 = cx + sh_w // 2 + int(unlocked * 4)
        sh_y0 = cy - int(rad * 0.72) - lift
        sh_y1 = sh_y0 + sh_h
        safe_arc([sh_x0, sh_y0, sh_x1, sh_y1], start=180, end=360, fill=col, width=max(3, rad // 7))
        draw.line([(sh_x0, (sh_y0 + sh_y1) // 2), (sh_x0, cy - int(rad * 0.10) - lift)], fill=col, width=max(3, rad // 7))
        right_end_y = cy - int(rad * 0.10) - int(unlocked * rad * 0.58)
        draw.line([(sh_x1, (sh_y0 + sh_y1) // 2), (sh_x1, right_end_y)], fill=col, width=max(3, rad // 7))

        bw = int(rad * 0.96)
        bh = int(rad * 0.72)
        bx0 = cx - bw // 2
        by0 = cy - int(rad * 0.12)
        safe_round_rect([bx0, by0, bx0 + bw, by0 + bh], radius=max(4, rad // 6), fill=lerp_rgb((15, 23, 42), col, 0.25), outline=col, width=3)
        kh_y = by0 + bh // 2 - 2
        safe_ellipse([cx - 5, kh_y - 5, cx + 5, kh_y + 5], fill=col)
        draw.line([(cx, kh_y + 3), (cx, min(by0 + bh - 6, kh_y + 13))], fill=col, width=3)

    headers = [
        "CỬA SẬP NGUYÊN TỐ RSA: p × q = N (DỄ NHÂN, KHÓ TÁCH)",
        "MÃ HÓA KHÓA CÔNG KHAI (e, N): C = M^e mod N",
        "GIẢI MÃ KHÓA BÍ MẬT (d, N): M = C^d mod N",
    ]
    header_col = cyan if scene_idx == 0 else (gold if scene_idx == 1 else emerald)
    draw.text((x0 + pad, y0 + 16), headers[min(scene_idx, 2)], font=fonts["mono_sm"], fill=header_col)

    compact = sh < 650
    card_h = 62 if compact else 78
    card_y1 = y1 - 14
    card_y0 = max(y0 + 130, card_y1 - card_h)

    work_y0 = y0 + 52
    work_y1 = max(work_y0 + 140, card_y0 - 12)
    work_h = work_y1 - work_y0

    inner_x0 = x0 + pad + 4
    inner_x1 = x1 - pad - 4
    inner_w = max(240, inner_x1 - inner_x0)

    grid_step = 48
    for gx in range(inner_x0, inner_x1, grid_step):
        draw.line([(gx, work_y0), (gx, work_y1)], fill=(14, 23, 44), width=1)
    for gy in range(work_y0, work_y1, grid_step):
        draw.line([(inner_x0, gy), (inner_x1, gy)], fill=(14, 23, 44), width=1)

    tn = max(0.0, min(1.0, t_norm))
    eased = ease_in_out_cubic(tn)
    pulse = 0.5 + 0.5 * math.sin(t * 5.4)

    if not compact:
        main_x0, main_x1 = inner_x0, inner_x1
        main_y0 = work_y0 + 4
        main_y1 = work_y0 + int(work_h * 0.64)

        sub_x0, sub_x1 = inner_x0, inner_x1
        sub_y0 = main_y1 + 12
        sub_y1 = work_y1 - 4
    else:
        split_x = inner_x0 + int(inner_w * 0.62)
        main_x0, main_x1 = inner_x0, split_x - 10
        main_y0, main_y1 = work_y0 + 4, work_y1 - 4

        sub_x0, sub_x1 = split_x + 10, inner_x1
        sub_y0, sub_y1 = work_y0 + 4, work_y1 - 4

    safe_round_rect([main_x0, main_y0, main_x1, main_y1], radius=18, fill=(9, 16, 34), outline=(42, 62, 102), width=2)
    safe_round_rect([sub_x0, sub_y0, sub_x1, sub_y1], radius=18, fill=(11, 19, 38), outline=(42, 60, 96), width=2)

    mw = max(160, main_x1 - main_x0)
    mh = max(120, main_y1 - main_y0)

    if scene_idx == 0:
        sweep_x = int(lerp(main_x0 + 18, main_x1 - 54, tn))
        safe_round_rect([sweep_x, main_y0 + 10, sweep_x + 36, main_y1 - 10], radius=10, fill=(14, 28, 56))

        draw.text((main_x0 + 16, main_y0 + 10), "BẪY MỘT CHIỀU: NHÂN NGUYÊN TỐ -> MODULUS N", font=fonts["mono_xs"], fill=cyan)

        row1_y = main_y0 + int(mh * 0.28)
        node_w = min(176, int(mw * 0.25))
        node_h = 68 if not compact else 56

        shift = int(eased * min(24, mw * 0.035))
        p_x0 = main_x0 + 18 + shift
        q_x0 = main_x0 + int(mw * 0.34) - shift // 2
        n_x0 = main_x1 - node_w - 22

        beam_y = row1_y
        beam_x_start = p_x0 + node_w
        beam_x_end = n_x0
        draw.line([(beam_x_start, beam_y), (beam_x_end, beam_y)], fill=(30, 52, 92), width=4)
        beam_head = int(lerp(beam_x_start, beam_x_end, tn))
        draw.line([(beam_x_start, beam_y), (beam_head, beam_y)], fill=cyan, width=5)
        safe_ellipse([beam_head - 7, beam_y - 7, beam_head + 7, beam_y + 7], fill=cyan_bright, outline=(255, 255, 255), width=2)

        safe_round_rect([p_x0, row1_y - node_h // 2, p_x0 + node_w, row1_y + node_h // 2], radius=14, fill=(14, 32, 60), outline=cyan, width=3)
        draw.text((p_x0 + 12, row1_y - node_h // 2 + 8), "SỐ NGUYÊN TỐ p", font=fonts["mono_xs"], fill=cyan_bright)
        draw.text((p_x0 + 14, row1_y - 2), "p = 61", font=fonts["bold_sm"], fill=(255, 255, 255))

        mul_x = (p_x0 + node_w + q_x0) // 2
        safe_ellipse([mul_x - 16, row1_y - 16, mul_x + 16, row1_y + 16], fill=(20, 38, 72), outline=gold, width=2)
        draw.text((mul_x - 6, row1_y - 12), "×", font=fonts["bold_sm"], fill=gold)

        safe_round_rect([q_x0, row1_y - node_h // 2, q_x0 + node_w, row1_y + node_h // 2], radius=14, fill=(14, 32, 60), outline=violet, width=3)
        draw.text((q_x0 + 12, row1_y - node_h // 2 + 8), "SỐ NGUYÊN TỐ q", font=fonts["mono_xs"], fill=violet)
        draw.text((q_x0 + 14, row1_y - 2), "q = 53", font=fonts["bold_sm"], fill=(255, 255, 255))

        n_glow = lerp_rgb(gold, (255, 255, 255), 0.35 * pulse)
        safe_round_rect([n_x0 - 4, row1_y - node_h // 2 - 4, n_x0 + node_w + 4, row1_y + node_h // 2 + 4], radius=16, outline=lerp_rgb((30, 48, 82), gold, 0.4 + 0.5 * tn), width=2)
        safe_round_rect([n_x0, row1_y - node_h // 2, n_x0 + node_w, row1_y + node_h // 2], radius=14, fill=(38, 28, 14), outline=n_glow, width=3)
        draw.text((n_x0 + 12, row1_y - node_h // 2 + 8), "MODULUS N = p·q", font=fonts["mono_xs"], fill=gold)
        draw.text((n_x0 + 14, row1_y - 2), "N = 3233", font=fonts["bold_sm"], fill=(255, 255, 255))

        bar_x0 = main_x0 + 20
        bar_x1 = main_x1 - 20
        bar_w = max(100, bar_x1 - bar_x0)
        fwd_y0 = main_y0 + int(mh * 0.54)
        fwd_h = 34 if not compact else 28

        fwd_prog = min(1.0, ease_out_cubic(min(1.0, tn * 1.45)))
        draw.text((bar_x0, fwd_y0 - 20), "CHIỀU XUÔI (p × q -> N):  ~0.001 ms  [SIÊU NHANH]", font=fonts["mono_xs"], fill=emerald)
        safe_round_rect([bar_x0, fwd_y0, bar_x1, fwd_y0 + fwd_h], radius=10, fill=(16, 28, 52), outline=(42, 68, 96), width=1)
        safe_round_rect([bar_x0 + 2, fwd_y0 + 2, bar_x0 + 2 + max(18, int((bar_w - 4) * fwd_prog)), fwd_y0 + fwd_h - 2], radius=8, fill=emerald)
        draw.text((bar_x0 + 12, fwd_y0 + (5 if not compact else 3)), f"61 × 53 = 3233   ({int(fwd_prog * 100)}% HOÀN TẤT)", font=fonts["mono_xs"], fill=(8, 12, 24) if fwd_prog > 0.35 else (241, 245, 249))

        rev_y0 = fwd_y0 + fwd_h + (36 if not compact else 28)
        rev_h = fwd_h
        if rev_y0 + rev_h < main_y1 - 8:
            draw.text((bar_x0, rev_y0 - 20), "CHIỀU NGƯỢC (TÁCH N -> p, q):  > 10¹⁵ NĂM  [BẤT KHẢ THI]", font=fonts["mono_xs"], fill=rose)
            safe_round_rect([bar_x0, rev_y0, bar_x1, rev_y0 + rev_h], radius=10, fill=(32, 14, 24), outline=rose, width=2)
            scan_frac = 0.5 + 0.45 * math.sin(t * 4.2)
            scan_cx = int(bar_x0 + 24 + (bar_w - 48) * scan_frac)
            safe_round_rect([scan_cx - 34, rev_y0 + 3, scan_cx + 34, rev_y0 + rev_h - 3], radius=6, fill=(136, 28, 56))
            cand_p = 3 + 2 * (int(t * 28) % 24)
            draw.text((bar_x0 + 12, rev_y0 + (5 if not compact else 3)), f"THỬ TÁCH N / {cand_p} = DƯ...  |  2048-BIT KHÓA CỨNG!", font=fonts["mono_xs"], fill=(254, 205, 211))

    elif scene_idx == 1:
        draw.text((main_x0 + 16, main_y0 + 10), "LUỒNG MÃ HÓA KHÓA CÔNG KHAI (e=17, N=3233)", font=fonts["mono_xs"], fill=gold)

        flow_y = main_y0 + int(mh * 0.36)
        box_w = min(170, int(mw * 0.24))
        box_h = 84 if not compact else 68

        alice_x0 = main_x0 + 18
        bob_x0 = main_x1 - box_w - 18
        lock_cx = (main_x0 + main_x1) // 2
        lock_rad = 34 if not compact else 26

        bus_x0 = alice_x0 + box_w + 6
        bus_x1 = bob_x0 - 6
        draw.line([(bus_x0, flow_y), (bus_x1, flow_y)], fill=(34, 52, 88), width=5)

        pkt_x = int(lerp(bus_x0 + 16, bus_x1 - 16, eased))
        draw.line([(bus_x0, flow_y), (pkt_x, flow_y)], fill=cyan if pkt_x < lock_cx else gold, width=5)

        safe_round_rect([alice_x0, flow_y - box_h // 2, alice_x0 + box_w, flow_y + box_h // 2], radius=14, fill=(12, 30, 56), outline=cyan, width=3)
        draw.text((alice_x0 + 10, flow_y - box_h // 2 + 8), "ALICE (BẢN RÕ)", font=fonts["mono_xs"], fill=cyan_bright)
        draw.text((alice_x0 + 12, flow_y - 6), "M = 65 ('A')", font=fonts["bold_sm"], fill=(255, 255, 255))

        bob_outline = gold if pkt_x > lock_cx else (71, 85, 105)
        safe_round_rect([bob_x0, flow_y - box_h // 2, bob_x0 + box_w, flow_y + box_h // 2], radius=14, fill=(38, 28, 12), outline=bob_outline, width=3)
        draw.text((bob_x0 + 10, flow_y - box_h // 2 + 8), "BẢN MÃ C", font=fonts["mono_xs"], fill=gold)
        draw.text((bob_x0 + 12, flow_y - 6), "C = 2790", font=fonts["bold_sm"], fill=(255, 255, 255))

        unlocked_frac = max(0.0, 1.0 - min(1.0, eased * 2.1))
        draw_padlock(lock_cx, flow_y, lock_rad, unlocked_frac, gold)
        pk_lbl = "PUBLIC KEY (17, 3233)"
        pkb = draw.textbbox((0, 0), pk_lbl, font=fonts["mono_xs"])
        draw.text((lock_cx - (pkb[2] - pkb[0]) // 2, flow_y - lock_rad - 34), pk_lbl, font=fonts["mono_xs"], fill=gold)

        is_enc = pkt_x >= lock_cx
        pkt_txt = "C = 2790" if is_enc else "M = 65"
        pkt_col = gold if is_enc else cyan
        pb = draw.textbbox((0, 0), pkt_txt, font=fonts["mono_xs"])
        pw = pb[2] - pb[0] + 20
        ph = 28
        px0 = max(bus_x0, min(bus_x1 - pw, pkt_x - pw // 2))
        py0 = flow_y + lock_rad + 6
        safe_round_rect([px0, py0, px0 + pw, py0 + ph], radius=9, fill=(18, 28, 52), outline=pkt_col, width=2)
        draw.text((px0 + 10, py0 + 5), pkt_txt, font=fonts["mono_xs"], fill=pkt_col)

        eve_y0 = main_y0 + int(mh * 0.67)
        eve_y1 = main_y1 - 12
        if eve_y1 - eve_y0 >= 44:
            eve_x0 = main_x0 + 24
            eve_x1 = main_x1 - 24
            tap_x = min(bus_x1 - 20, max(lock_cx + 24, pkt_x))
            for dy in range(flow_y + 10, eve_y0, 12):
                draw.line([(tap_x, dy), (tap_x, min(eve_y0, dy + 6))], fill=rose, width=2)

            eve_fill = lerp_rgb((28, 12, 24), (56, 16, 32), pulse * 0.6)
            safe_round_rect([eve_x0, eve_y0, eve_x1, eve_y1], radius=14, fill=eve_fill, outline=rose, width=2)
            atk_w = int((eve_x1 - eve_x0 - 24) * (0.2 + 0.75 * tn))
            safe_round_rect([eve_x0 + 12, eve_y1 - 14, eve_x0 + 12 + max(14, atk_w), eve_y1 - 6], radius=4, fill=rose)
            try_d = 101 + int(t * 73) % 890
            draw.text((eve_x0 + 14, eve_y0 + 8), f"KẺ TẤN CÔNG BẮT C=2790 -> THỬ TÁCH N=3233 (d?={try_d})", font=fonts["mono_xs"], fill=(254, 205, 211))
            if eve_y1 - eve_y0 >= 66:
                draw.text((eve_x0 + 14, eve_y0 + 32), "THẤT BẠI! KHÔNG CÓ KHÓA BÍ MẬT d -> KHÔNG THỂ GIẢI MÃ", font=fonts["mono_xs"], fill=rose)

    else:
        draw.text((main_x0 + 16, main_y0 + 10), "GIẢI MÃ KHÓA BÍ MẬT (d=2753, N=3233) -> M = 65", font=fonts["mono_xs"], fill=emerald)

        flow_y = main_y0 + int(mh * 0.36)
        box_w = min(170, int(mw * 0.24))
        box_h = 84 if not compact else 68

        left_x0 = main_x0 + 18
        right_x0 = main_x1 - box_w - 18
        lock_cx = (main_x0 + main_x1) // 2
        lock_rad = 34 if not compact else 26

        bus_x0 = left_x0 + box_w + 6
        bus_x1 = right_x0 - 6
        draw.line([(bus_x0, flow_y), (bus_x1, flow_y)], fill=(34, 52, 88), width=5)

        pkt_x = int(lerp(bus_x0 + 16, bus_x1 - 16, eased))
        draw.line([(bus_x0, flow_y), (pkt_x, flow_y)], fill=gold if pkt_x < lock_cx else emerald, width=5)

        safe_round_rect([left_x0, flow_y - box_h // 2, left_x0 + box_w, flow_y + box_h // 2], radius=14, fill=(38, 28, 12), outline=gold, width=3)
        draw.text((left_x0 + 10, flow_y - box_h // 2 + 8), "BẢN MÃ NHẬN", font=fonts["mono_xs"], fill=gold)
        draw.text((left_x0 + 12, flow_y - 6), "C = 2790", font=fonts["bold_sm"], fill=(255, 255, 255))

        unlocked_done = pkt_x >= lock_cx
        right_fill = lerp_rgb((12, 30, 42), (14, 56, 44), 0.7 if unlocked_done else 0.1)
        safe_round_rect([right_x0, flow_y - box_h // 2, right_x0 + box_w, flow_y + box_h // 2], radius=14, fill=right_fill, outline=emerald if unlocked_done else slate, width=3)
        draw.text((right_x0 + 10, flow_y - box_h // 2 + 8), "ĐÃ MỞ KHÓA!", font=fonts["mono_xs"], fill=emerald)
        draw.text((right_x0 + 12, flow_y - 6), "M = 65 ('A')" if unlocked_done else "M = ???", font=fonts["bold_sm"], fill=(255, 255, 255))

        unlock_prog = ease_out_cubic(min(1.0, max(0.0, (tn - 0.15) / 0.65)))
        draw_padlock(lock_cx, flow_y, lock_rad, unlock_prog, emerald)
        pr_lbl = "PRIVATE KEY (2753, 3233)"
        prb = draw.textbbox((0, 0), pr_lbl, font=fonts["mono_xs"])
        draw.text((lock_cx - (prb[2] - prb[0]) // 2, flow_y - lock_rad - 34), pr_lbl, font=fonts["mono_xs"], fill=emerald)

        pkt_txt = "M = 65 (OK)" if unlocked_done else "C = 2790"
        pkt_col = emerald if unlocked_done else gold
        pb = draw.textbbox((0, 0), pkt_txt, font=fonts["mono_xs"])
        pw = pb[2] - pb[0] + 20
        ph = 28
        px0 = max(bus_x0, min(bus_x1 - pw, pkt_x - pw // 2))
        py0 = flow_y + lock_rad + 6
        safe_round_rect([px0, py0, px0 + pw, py0 + ph], radius=9, fill=(14, 34, 44), outline=pkt_col, width=2)
        draw.text((px0 + 10, py0 + 5), pkt_txt, font=fonts["mono_xs"], fill=pkt_col)

        ver_y0 = main_y0 + int(mh * 0.67)
        ver_y1 = main_y1 - 12
        if ver_y1 - ver_y0 >= 44:
            vx0 = main_x0 + 24
            vx1 = main_x1 - 24
            safe_round_rect([vx0, ver_y0, vx1, ver_y1], radius=14, fill=(10, 32, 34), outline=emerald, width=2)
            prog_w = max(16, int((vx1 - vx0 - 24) * eased))
            safe_round_rect([vx0 + 12, ver_y1 - 14, vx0 + 12 + prog_w, ver_y1 - 6], radius=4, fill=emerald)
            draw.text((vx0 + 14, ver_y0 + 8), "EULER: 17 × 2753 ≡ 1 (mod 3120) -> 2790^2753 mod 3233 = 65", font=fonts["mono_xs"], fill=(167, 243, 208))
            if ver_y1 - ver_y0 >= 66:
                draw.text((vx0 + 14, ver_y0 + 32), "HTTPS / NGÂN HÀNG ĐƯỢC XÁC THỰC AN TOÀN 100%", font=fonts["mono_xs"], fill=emerald)

    draw.text((sub_x0 + 14, sub_y0 + 10), "CẶP KHÓA BẤT ĐỐI XỨNG & ĐỘ AN TOÀN RSA", font=fonts["mono_xs"], fill=header_col)

    sb_x0 = sub_x0 + 14
    sb_x1 = sub_x1 - 14
    sb_w = max(100, sb_x1 - sb_x0)

    key_y0 = sub_y0 + 36
    key_h = 46 if not compact else 54
    if not compact:
        half_w = (sb_w - 12) // 2
        safe_round_rect([sb_x0, key_y0, sb_x0 + half_w, key_y0 + key_h], radius=10, fill=(32, 26, 12), outline=gold, width=2)
        draw.text((sb_x0 + 10, key_y0 + 6), "PUBLIC KEY (CÔNG KHAI)", font=fonts["mono_xs"], fill=gold)
        draw.text((sb_x0 + 10, key_y0 + 24), "(e, N) = (17, 3233)", font=fonts["mono_xs"], fill=(255, 255, 255))

        rx0 = sb_x0 + half_w + 12
        priv_col = emerald if scene_idx >= 2 else rose
        priv_val = "(d, N) = (2753, 3233)" if scene_idx >= 2 else "(d, N) = [BÍ MẬT]"
        safe_round_rect([rx0, key_y0, sb_x1, key_y0 + key_h], radius=10, fill=(12, 30, 32) if scene_idx >= 2 else (32, 14, 24), outline=priv_col, width=2)
        draw.text((rx0 + 10, key_y0 + 6), "PRIVATE KEY (BÍ MẬT)", font=fonts["mono_xs"], fill=priv_col)
        draw.text((rx0 + 10, key_y0 + 24), priv_val, font=fonts["mono_xs"], fill=(255, 255, 255))
        meter_y0 = key_y0 + key_h + 14
    else:
        safe_round_rect([sb_x0, key_y0, sb_x1, key_y0 + key_h], radius=10, fill=(32, 26, 12), outline=gold, width=2)
        draw.text((sb_x0 + 10, key_y0 + 6), "PUBLIC (e, N)", font=fonts["mono_xs"], fill=gold)
        draw.text((sb_x0 + 10, key_y0 + 28), "(17, 3233)", font=fonts["mono_xs"], fill=(255, 255, 255))

        k2_y0 = key_y0 + key_h + 10
        priv_col = emerald if scene_idx >= 2 else rose
        priv_val = "(2753, 3233)" if scene_idx >= 2 else "[BÍ MẬT]"
        safe_round_rect([sb_x0, k2_y0, sb_x1, k2_y0 + key_h], radius=10, fill=(12, 30, 32) if scene_idx >= 2 else (32, 14, 24), outline=priv_col, width=2)
        draw.text((sb_x0 + 10, k2_y0 + 6), "PRIVATE (d, N)", font=fonts["mono_xs"], fill=priv_col)
        draw.text((sb_x0 + 10, k2_y0 + 28), priv_val, font=fonts["mono_xs"], fill=(255, 255, 255))
        meter_y0 = k2_y0 + key_h + 14

    meter_h = 26 if not compact else 24
    if meter_y0 + meter_h < sub_y1 - 8:
        safe_round_rect([sb_x0, meter_y0, sb_x1, meter_y0 + meter_h], radius=8, fill=(18, 30, 56), outline=(51, 65, 85), width=1)
        m_ratio = max(0.08, min(1.0, eased))
        fill_w = max(16, int((sb_w - 4) * m_ratio))
        safe_round_rect([sb_x0 + 2, meter_y0 + 2, sb_x0 + 2 + fill_w, meter_y0 + meter_h - 2], radius=6, fill=header_col)
        m_txt = (
            f"RSA-2048: ~617 CHỮ SỐ | φ(N)=3120 | {int(m_ratio * 100)}%"
            if scene_idx == 0
            else (f"C = 65^17 mod 3233 = 2790  ({int(m_ratio * 100)}%)" if scene_idx == 1 else f"M = 2790^2753 mod 3233 = 65  ({int(m_ratio * 100)}%)")
        )
        draw.text((sb_x0 + 10, meter_y0 + 3), m_txt, font=fonts["mono_xs"], fill=(8, 12, 24) if m_ratio > 0.5 else (241, 245, 249))

    safe_round_rect(
        [inner_x0, card_y0, inner_x1, card_y1],
        radius=16,
        fill=(13, 22, 44),
        outline=header_col,
        width=2,
    )
    if scene_idx == 0:
        f_line = "p = 61, q = 53  ->  N = p × q = 3233   |   φ(N) = (p-1)(q-1) = 3120"
        s_line = "CỬA SẬP: Nhân xuôi 1 mili-giây, tách ngược N mất tỷ năm"
    elif scene_idx == 1:
        f_line = "C = M^e mod N  =  65^17 mod 3233  =  2790   |   Public Key (e, N)"
        s_line = "KHÓA CÔNG KHAI: Ai cũng mã hóa, kẻ nghe lén không giải được"
    else:
        f_line = "M = C^d mod N  =  2790^2753 mod 3233  =  65   |   e·d ≡ 1 (mod φ(N))"
        s_line = "KHÓA BÍ MẬT: Chỉ chủ nhân giữ d mới mở — bảo vệ HTTPS"
    draw.text((inner_x0 + 16, card_y0 + 10), f_line, font=fonts["mono_sm"], fill=header_col)
    draw.text((inner_x0 + 16, card_y0 + (34 if compact else 42)), s_line, font=fonts["mono_xs"], fill=(226, 232, 240))


def build_fonts(scale: float) -> Dict[str, ImageFont.FreeTypeFont]:
    """Single source of truth for renderer font keys (used by both production main() and tests)."""
    # Thang chữ tối thiểu đọc rõ ở 1080x1920 (làn A vòng lặp đẹp):
    # headline 60, caption 46, nhãn stage >=30, chữ phụ >=20.
    return {
        "hook": load_font(BOLD_FONTS, max(40, int(60 * scale))),
        "bold_md": load_font(BOLD_FONTS, max(30, int(42 * scale))),
        "bold_sm": load_font(BOLD_FONTS, max(25, int(34 * scale))),
        "bold_xs": load_font(BOLD_FONTS, max(22, int(30 * scale))),
        "caption": load_font(BOLD_FONTS, max(32, int(46 * scale))),
        "reg_sm": load_font(REG_FONTS, max(23, int(31 * scale))),
        "reg_xs": load_font(REG_FONTS, max(20, int(27 * scale))),
        "mono_md": load_font(MONO_FONTS, max(22, int(30 * scale))),
        "mono_sm": load_font(MONO_FONTS, max(18, int(24 * scale))),
        "mono_xs": load_font(MONO_FONTS, max(15, int(20 * scale))),
    }



def draw_plan_board(draw, stage_rect, board_lines, t_norm, accent, fonts):
    """Board số/chữ từ DesignPlan (onScreenText đã verified).

    Hình generic của stage chỉ là nền; panel này mã hoá đúng ví dụ của
    cảnh: mỗi dòng plan là một hàng, token tách bằng '·' thành ô số.
    Không tự sinh số — chỉ vẽ đúng chuỗi plan đưa xuống.
    """
    lines = dedupe_labels([str(x) for x in (board_lines or [])])[:2]
    if not lines:
        return
    x0, y0, x1, y1 = stage_rect
    panel_w = int((x1 - x0) * 0.92)
    px0 = x0 + ((x1 - x0) - panel_w) // 2
    row_h = 104
    panel_h = 28 + row_h * len(lines)
    py1 = y1 - 96
    py0 = py1 - panel_h
    # Panel board là lớp phụ: va chạm nhãn đã neo thì dời lên, hết chỗ thì bỏ.
    while _label_box_collides((px0, py0, px0 + panel_w, py1)) and py0 > y0 + 24:
        py0 -= 24
        py1 -= 24
    if _label_box_collides((px0, py0, px0 + panel_w, py1)):
        return
    _LABEL_BOXES.append((px0, py0, px0 + panel_w, py1))
    draw.rounded_rectangle([px0, py0, px0 + panel_w, py1], radius=24,
                           fill=(8, 15, 32), outline=accent, width=3)
    # Reveal từng hàng theo tiến trình cảnh (hàng đầu hiện ngay).
    visible = max(1, int(round(t_norm * len(lines) + 0.5)))
    for li, line in enumerate(lines[:visible]):
        cy = py0 + 14 + li * row_h + row_h // 2
        cells = [c.strip() for c in line.replace("→", "·").split("·") if c.strip()]
        if len(cells) >= 2 and all(len(c) <= 14 for c in cells):
            gap = 12
            cell_w = min(150, (panel_w - 48 - gap * (len(cells) - 1)) // len(cells))
            total_w = cell_w * len(cells) + gap * (len(cells) - 1)
            cx = px0 + (panel_w - total_w) // 2
            for ci, cell in enumerate(cells):
                # Ô cuối của hàng hiện tại sáng lên theo nhịp reveal.
                hot = li == visible - 1 and ci == min(len(cells) - 1, int(t_norm * len(cells)))
                draw.rounded_rectangle([cx, cy - 36, cx + cell_w, cy + 36], radius=16,
                                       fill=(30, 41, 72) if hot else (15, 23, 42),
                                       outline=(250, 204, 21) if hot else accent, width=3 if hot else 2)
                fnt = fonts["bold_md"]
                bb = draw.textbbox((0, 0), cell, font=fnt)
                for cand in (fonts["bold_sm"], fonts["bold_xs"], fonts["reg_xs"]):
                    if bb[2] - bb[0] <= cell_w - 12:
                        break
                    fnt = cand
                    bb = draw.textbbox((0, 0), cell, font=fnt)
                draw.text((cx + (cell_w - (bb[2] - bb[0])) // 2, cy - (bb[3] - bb[1]) // 2 - 2),
                          cell, font=fnt, fill=(255, 255, 255))
                cx += cell_w + gap
        else:
            fnt = fonts["bold_md"]
            bb = draw.textbbox((0, 0), line, font=fnt)
            if bb[2] - bb[0] > panel_w - 48:
                fnt = fonts["bold_sm"]
                bb = draw.textbbox((0, 0), line, font=fnt)
            draw.text((px0 + (panel_w - (bb[2] - bb[0])) // 2, cy - (bb[3] - bb[1]) // 2 - 2),
                      line, font=fnt, fill=(255, 255, 255))
        _record_drawn_text(line)


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit("Usage: viralMotionRenderer.py <payload.json> <output_video.mp4>")

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        spec = json.load(f)

    out_mp4 = sys.argv[2]
    w, h, fps = int(spec["width"]), int(spec["height"]), int(spec.get("fps", 60))
    bitrate_kbps = int(spec.get("bitrateKbps", 5500))
    is_portrait = h > w

    accent = hex_to_rgb(spec.get("accent", "22d3ee"))
    accent2 = hex_to_rgb(spec.get("accentAlt", "38bdf8"))
    visual_mode = spec.get("visualMode", "sorting")
    sort_mode = spec.get("sortMode", "merge_sort")
    brand_name = spec.get("brandName", "MathBits")
    domain_badge = spec.get("domainBadge", "THUẬT TOÁN")
    hook_lines: List[str] = dedupe_labels([str(x) for x in (spec.get("hookLines") or [])]) or ["Khám phá cơ chế"]
    scenes: List[Dict[str, Any]] = spec["scenes"]
    total_dur = float(spec["totalDurationSec"])
    total_frames = max(fps, int(round(total_dur * fps)))

    scale = (w / 1080.0) if is_portrait else (h / 1080.0)
    fonts = build_fonts(scale)

    backdrop = build_backdrop(w, h, accent, accent2)
    # Ảnh asset từng scene chuẩn bị một lần (cover-crop + gradient); scene
    # thiếu/hỏng asset nhận None và giữ backdrop procedural nguyên trạng.
    _payload_dir = os.path.dirname(os.path.abspath(sys.argv[1]))
    scene_asset_backdrops: List[Optional[Image.Image]] = []
    scene_asset_status: List[Dict[str, Any]] = []
    for _idx_sc, _sc_obj in enumerate(scenes):
        _bg, _status = prepare_scene_asset_backdrop(
            _sc_obj.get("asset"), w, h, _idx_sc, base_dir=_payload_dir
        )
        scene_asset_backdrops.append(_bg)
        scene_asset_status.append(_status)
    sort_events = build_sorting_events(sort_mode, [38, 27, 43, 3, 9, 82, 10, 19]) if visual_mode == "sorting" else []

    # Birthday cap 42s/8 scene ngay ở renderer (builder nên cap từ plan;
    # lưới an toàn chống video 90s dài lặp graph chấm).
    def _bday_probe(_sc):
        _m = _sc.get("mechanism") if isinstance(_sc.get("mechanism"), dict) else {}
        return ([str(spec.get("title") or ""), str(spec.get("topic") or ""),
                 str(_sc.get("title") or ""), str(_sc.get("conceptCenter") or "")]
                + [str(c) for c in (_sc.get("conceptCards") or [])]
                + [str(e) for e in (_m.get("elements") or [])]), str(_m.get("primitive") or "")
    _birthday_video = visual_mode == "concept" and any(
        is_birthday_scene("", *_bday_probe(_sc)) for _sc in scenes)
    if _birthday_video:
        scenes, total_dur = birthday_cap_scenes(scenes, total_dur)
        total_frames = max(fps, int(round(total_dur * fps)))
    scene_windows: List[Tuple[float, float, Dict[str, Any]]] = []
    acc = 0.0
    for sc in scenes:
        d = float(sc["durationSec"])
        scene_windows.append((acc, acc + d, sc))
        acc += d

    # Họ vacuum-fall: bố cục theo giai đoạn cảnh + che payoff tới mốc gate
    # (payload.payoffGateSec từ bridge; thiếu thì cảnh đối chiếu thứ 7).
    def _vac_scene_texts(_sc):
        _mech = _sc.get("mechanism") if isinstance(_sc.get("mechanism"), dict) else {}
        return ([str(_sc.get("title") or ""), str(_sc.get("conceptCenter") or "")]
                + [str(c) for c in (_sc.get("conceptCards") or [])]
                + [str(e) for e in (_mech.get("elements") or [])]
                + [str(_mech.get("process") or "")]), str(_mech.get("primitive") or "")
    _vacuum_video = visual_mode == "concept" and any(
        is_vacuum_fall_scene("", *_vac_scene_texts(_sc)) for _sc in scenes)
    # Vật nặng theo plan xuyên suốt job (V3 plan búa mà frame đầu/cuối
    # vẫn bi sắt): tính một lần từ title/hook + chữ mọi cảnh.
    _vac_heavy_mode = vacuum_heavy_mode(
        [str(spec.get("title") or ""), str(spec.get("topic") or "")]
        + [str(x) for x in hook_lines]
        + [t for _sc in scenes for t in _vac_scene_texts(_sc)[0]])
    _payoff_gate = spec.get("payoffGateSec")
    if not isinstance(_payoff_gate, (int, float)):
        _payoff_gate = (scene_windows[6][0] if len(scene_windows) > 6
                        else total_dur * 0.72)
    _payoff_gate = float(_payoff_gate)
    # Kết quả chạm đất hiện từ payoffResultSec; stat/công thức a = g
    # chỉ từ _payoff_gate (anchorBadge.startSec) ở scene giải thích sau.
    _result_gate = spec.get("payoffResultSec")
    if not isinstance(_result_gate, (int, float)):
        _result_gate = _payoff_gate
    _result_gate = float(_result_gate)
    _vac_payoff_scene_idx = next(
        (i for i, (st, _en, _sc) in enumerate(scene_windows)
         if st >= _result_gate - 0.01), None)
    # Họ băng nổi: stage bố cục theo scene + che số mật độ tới
    # payoffGateSec (headline/footer/caption/pill curated mang số
    # 0,917 từ scene đáp án ~14s ở artifact a204c4).
    _ice_video = visual_mode == "concept" and not _vacuum_video and not _birthday_video and any(
        is_ice_floats_scene("", *_vac_scene_texts(_sc)) for _sc in scenes)
    _ice_payoff_scene_idx = next(
        (i for i, (st, _en, _sc) in enumerate(scene_windows)
         if st >= _payoff_gate - 0.01), None)

    rng = np.random.default_rng(42)
    particles = [
        (float(rng.uniform(0.03, 0.97)), float(rng.uniform(0.0, 1.0)), float(rng.uniform(0.045, 0.095)), int(rng.integers(5, 12)))
        for _ in range(36)
    ]

    key_formula_by_mode = {
        "ai": "KEY: z = Sum(w·x)+b -> ReLU(z) -> Gradient giảm MSE",
        "binary_search": "KEY: mid = (low+high)/2 -> O(log2 n) <= 20 bước",
        "cryptography": "KEY: SHA-256(Block+Nonce) < Target -> Xác minh O(1)",
        "astar": "KEY: f(n) = g(n) + h(n) -> Đường đi ngắn nhất",
        "physics": "KEY: R = v0^2·sin(2θ)/g -> Sao Hỏa xa gấp 2.6x",
        "biology": "KEY: A-T | C-G -> Helicase tách mạch -> Bán bảo toàn",
        "mathematics": "KEY: f'(x) = 2x <-> Tích phân [0..3] = 9.00",
        "chemistry": "KEY: Bohr 6e- | pH = -log10[H+] | 2H2 + O2 -> 2H2O",
        "astronomy": "KEY: v = sqrt(GM/r) | Kepler II | v_esc Trái Đất 11.2 km/s",
        "genetic": "KEY: Chọn lọc -> Lai ghép -> Đột biến -> Hội tụ tối ưu",
        "photosynthesis": "KEY: 6CO2 + 6H2O + Ánh sáng -> C6H12O6 + 6O2",
        "newton": "KEY: ΣF=0 (Quán tính) | F = m·a | F_phản = -F_đẩy",
        "fourier": "KEY: F(ω) = ∫ f(t)·e^(-iωt) dt  |  FFT: O(N log N)",
        "pendulum": "KEY: T = 2π·√(L/g)  |  Động năng + Thế năng = Hằng số",
        "idealgas": "KEY: PV = nRT  |  Nén V giảm -> P tăng | T tăng -> Phân tử bay nhanh",
        "blackhole": "KEY: Rs = 2GM / c²  |  Trái Đất: 8.87mm  |  τ = t·√(1 - Rs/r)",
        "bayes": "KEY: P(A|B) = P(B|A)P(A)/P(B)  |  Tiên nghiệm -> Hậu nghiệm",
        "pagerank": "KEY: PR(A) = (1-d) + d·Σ PR(Ti)/C(Ti)  |  d = 0.85",
        "dijkstra": "KEY: d[v] = min(d[v], d[u] + w(u,v))  |  O((V+E) log V)",
        "fibonacci": "KEY: φ = (1 + √5) / 2 ≈ 1.618  |  F(n+1)/F(n) → φ  |  137.5°",
        "crispr": "KEY: Cas9 + sgRNA + PAM (NGG) -> Cut -> Repair",
        "quantum": "KEY: |Ψ-> = (|↑↓> - |↓↑>)/√2 | Bell S = 2√2 > 2",
        "doubleslit": "KEY: d · sin(θ) = m · λ | Giao thoa sóng-hạt",
        "transformer": "KEY: Attention(Q,K,V) = softmax(QKᵀ/√d_k)V",
        "gametheory": "KEY: Nash: (Phản bội, Phản bội) | Tit-for-Tat -> Hợp tác",
        "chaos": "KEY: δ(t) ≈ δ₀ · e^(λt) | Lorenz Attractor",
        "rsa": "KEY: C = M^e mod N | M = C^d mod N | N = p × q",
        "sorting": "KEY: Chia để trị -> Hoán đổi & Khóa thứ tự tăng dần",
        "action_potential": "KEY: Nghỉ -70mV -> Ngưỡng -55mV (Na+ vào) -> Đỉnh +40mV (K+ ra)",
        "concept": "KEY: Khái niệm cốt lõi -> Công thức & số liệu trong bài",
    }
    takeaway_str = key_formula_by_mode.get(visual_mode, f"Theo dõi @{brand_name}")
    if visual_mode == "chemistry":
        _spec_chem_probe = " ".join([
            str(spec.get("topic", "")),
            str(spec.get("title", "")),
            " ".join(str(x) for x in hook_lines),
            " ".join(f"{s.get('sceneKey', '')} {s.get('title', '')} {s.get('purpose', '')}" for s in scenes),
        ]).lower()
        if any(k in _spec_chem_probe for k in ("orbital", "obitan", "hybrid", "lai hóa", "lai hoa")):
            takeaway_str = "KEY: Obitan 1s/2p | LCAO σ, π vs σ*, π* | Lai hóa sp³ (109.5°)"
    elif visual_mode == "concept":
        _spec_concept_probe = " ".join([
            str(spec.get("topic", "")),
            str(spec.get("title", "")),
            " ".join(str(x) for x in hook_lines),
        ]).lower()
        if any(k in _spec_concept_probe for k in ("quantum comput", "máy tính lượng tử", "may tinh luong tu", "quantum gate")):
            takeaway_str = "KEY: |psi> = a|0> + b|1> | |a|^2 + |b|^2 = 1 | Cổng H, CNOT"
        elif any(k in _spec_concept_probe for k in ("eigenvalue", "eigenvector", "trị riêng", "vectơ riêng")):
            takeaway_str = "KEY: A·v = λ·v (v ≠ 0) | det(A - λI) = 0"
        elif "maxwell" in _spec_concept_probe:
            takeaway_str = "KEY: div E = ρ/ε₀ | curl E = -∂B/∂t | c = 1/√(μ₀ε₀)"
        elif any(k in _spec_concept_probe for k in ("general relativity", "tương đối rộng")):
            takeaway_str = "KEY: G_μν + Λg_μν = (8πG/c⁴)T_μν | GPS +38 μs/ngày"
        elif any(k in _spec_concept_probe for k in ("turing", "halting", "bài toán dừng")):
            takeaway_str = "KEY: δ(q, s) -> (q', s', L/R) | Bài toán Dừng bất khả quyết"
        elif any(k in _spec_concept_probe for k in ("plate tectonic", "subduction", "kiến tạo mảng", "hút chìm")):
            takeaway_str = "KEY: Mảng trôi 1–10 cm/năm | Đới hút chìm -> Rãnh & Núi lửa"

    ffmpeg_cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "pipe:0",
        "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-level", "4.2" if fps > 30 else "4.1",
        "-pix_fmt", "yuv420p", "-b:v", f"{bitrate_kbps}k", "-maxrate", f"{int(bitrate_kbps * 1.4)}k",
        "-bufsize", f"{bitrate_kbps * 2}k", "-an", "-movflags", "+faststart", out_mp4,
    ]
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    pad_x = int(w * (0.055 if is_portrait else 0.045))
    right_safe_x = int(w * (0.915 if is_portrait else 0.955))
    content_w = right_safe_x - pad_x
    content_format = str(spec.get("contentFormat", "explainer"))
    is_viral_compact = content_format in ("myth_vs_fact", "quiz_reveal", "surprising_number")
    _pills_by_scene: List[List[Tuple[str, str]]] = []
    _prev_pill_key = None
    for _sc_p in scenes:
        _scene_text = " ".join(
            [str(_sc_p.get("title") or ""),
             str(_sc_p.get("conceptCenter") or "")]
            + [str(c) for c in (_sc_p.get("conceptCards") or [])]
        )
        _sel, _prev_pill_key = select_stat_pills(
            _sc_p.get("statPills") or [], _scene_text, _prev_pill_key)
        _pills_by_scene.append(_sel)

    for frame_idx in range(total_frames):
        t = frame_idx / float(fps)
        global_t_norm = min(1.0, t / max(0.001, total_dur))

        s_idx, s_start, s_dur, sc = 0, 0.0, total_dur, scenes[0]
        for idx_s, (st, en, s_obj) in enumerate(scene_windows):
            if t < en or idx_s == len(scene_windows) - 1:
                s_idx, s_start, s_dur, sc = idx_s, st, max(0.1, en - st), s_obj
                break
        t_local = max(0.0, t - s_start)
        t_norm = min(1.0, t_local / s_dur)
        entry_ease = 1.0 if (s_idx == 0 and t < 0.05) else ease_out_cubic(min(1.0, t_local / 0.35))
        _vac_stage = (vacuum_stage_for_scene(
            s_idx, total_scenes=len(scenes),
            payoff_scene_idx=_vac_payoff_scene_idx)
            if _vacuum_video else None)
        _payoff_revealed = (not _vacuum_video) or t >= _result_gate
        _vac_landed = bool(_vacuum_video
                           and vacuum_fall_positions(t_norm)["vacuum_landed"])
        _ice_stage = (ice_stage_for_scene(
            s_idx, total_scenes=len(scenes),
            payoff_scene_idx=_ice_payoff_scene_idx)
            if _ice_video else None)
        _ice_revealed = bool(_ice_video and t >= _payoff_gate)
        _bday_stage = (birthday_stage_for_scene(
            s_idx, total_scenes=len(scenes)) if _birthday_video else None)
        _bday_revealed = bool(_birthday_video
                              and _bday_stage in ("prob_bar", "seventy", "payoff"))

        asset_bg = scene_asset_backdrops[s_idx] if s_idx < len(scene_asset_backdrops) else None
        img = asset_bg.copy() if asset_bg is not None else backdrop.copy()
        draw = ImageDraw.Draw(img)
        _beauty = bool((_vacuum_video or _ice_video or _birthday_video) and asset_bg is None)
        if _beauty:
            # Nền sáng tràn khung thay backdrop tối viền dày (làn 18).
            # Gradient tĩnh cache một lần, không vẽ 48 dải mỗi frame.
            global _BEAUTY_BG_CACHE
            try:
                _bg = _BEAUTY_BG_CACHE
            except NameError:
                _bg = None
            if _bg is None or _bg.size != (w, h):
                _bg = Image.new("RGB", (w, h))
                _bd = ImageDraw.Draw(_bg)
                for _i in range(48):
                    _yy0 = int(h * _i / 48); _yy1 = int(h * (_i + 1) / 48) + 1
                    _bd.rectangle([0, _yy0, w, _yy1],
                                  fill=lerp_rgb((219, 242, 254), (240, 249, 255), _i / 47))
                _BEAUTY_BG_CACHE = _bg
            img.paste(_bg, (0, 0))
            draw = ImageDraw.Draw(img)
            for _i in range(26):
                _px = int((((_i * 173) % 97) / 97 + t * 0.012) % 1.0 * w)
                _py = int((((_i * 211) % 89) / 89 + t * 0.020) % 1.0 * h)
                _r = 4 + (_i % 3) * 3
                draw.ellipse([_px - _r, _py - _r, _px + _r, _py + _r],
                             outline=(147, 197, 253), width=2)
        _LABEL_BOXES.clear()

        # 1. Floating ambient bokeh particles (bỏ trên ảnh asset cho sạch nền)
        for px0, py0, spd, rad in (particles if asset_bg is None and not _beauty else []):
            px = int(px0 * w + math.sin(t * 1.4 + py0 * 10) * 16)
            py = int(((py0 - t * spd) % 1.0) * h)
            _pc = tuple(int(c * 0.62 + 38) for c in accent)
            draw.ellipse([px - rad, py - rad, px + rad, py + rad], fill=_pc)

        # 2. Sleek Top HUD Bar
        top_y = int(h * (0.040 if is_portrait else 0.038))
        pill_h = int(58 * scale)
        badge_col = accent
        _beat = min(2, int(s_idx * 3 / max(1, len(scenes))))
        if content_format == "myth_vs_fact":
            if _beat == 0:
                if s_idx == 0 and t_local < 1.4:
                    badge_txt = f"  LẦM TƯỞNG  |  {s_idx + 1}/{len(scenes)}  "
                    badge_col = (248, 113, 113)
                else:
                    badge_txt = f"  SỰ THẬT  |  {s_idx + 1}/{len(scenes)}  "
                    badge_col = (52, 211, 153)
            elif _beat == 1:
                badge_txt = f"  CHỨNG MINH  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (56, 189, 248)
            else:
                badge_txt = f"  HỆ QUẢ  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (52, 211, 153)
        elif content_format == "quiz_reveal":
            if _beat == 0:
                rem_s = max(0.0, 2.0 - t_local)
                badge_txt = f"  THỬ THÁCH {rem_s:.1f}s  |  {s_idx + 1}/{len(scenes)}  " if rem_s > 0.05 else f"  ĐOÁN XONG CHƯA?  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (250, 204, 21)
            elif _beat == 1:
                badge_txt = f"  ĐÁP ÁN  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (52, 211, 153)
            else:
                badge_txt = f"  QUY LUẬT  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = accent
        elif content_format == "surprising_number":
            if _beat == 0:
                badge_txt = f"  CON SỐ SỐC  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (251, 146, 60)
            elif _beat == 1:
                badge_txt = f"  CƠ CHẾ  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (56, 189, 248)
            else:
                badge_txt = f"  ĐỜI THƯỜNG  |  {s_idx + 1}/{len(scenes)}  "
                badge_col = (52, 211, 153)
        else:
            badge_txt = f"  {domain_badge}  |  {s_idx + 1}/{len(scenes)}  "
        badge_font = fonts["mono_sm"]
        if _vacuum_video or _ice_video or _birthday_video:
            # Badge ít chữ cỡ lớn thay "THỬ THÁCH 1.5s | 1/8" nhỏ dày.
            _revealed_now = (_payoff_revealed if _vacuum_video else
                             _ice_revealed if _ice_video else
                             s_idx >= len(scenes) - 2)
            badge_txt = (f"  ĐÁP ÁN  |  {s_idx + 1}/{len(scenes)}  "
                         if _revealed_now else
                         f"  ĐOÁN ĐI!  |  {s_idx + 1}/{len(scenes)}  ")
            badge_font = fonts["bold_sm"]
        bb = draw.textbbox((0, 0), badge_txt, font=badge_font)
        bw = bb[2] - bb[0] + 16
        draw.rounded_rectangle([pad_x, top_y, pad_x + bw, top_y + pill_h], radius=24,
                               fill=(255, 255, 255) if _beauty else (15, 23, 42),
                               outline=badge_col, width=3 if _beauty else 2)
        draw.text((pad_x + 8, top_y + (pill_h - (bb[3] - bb[1])) // 2 - 2), badge_txt, font=badge_font,
                  fill=(15, 42, 74) if _beauty else badge_col)

        if brand_name:
            brb = draw.textbbox((0, 0), brand_name, font=fonts["bold_sm"])
            brw = brb[2] - brb[0] + 36
            bx0 = right_safe_x - brw
            draw.rounded_rectangle([bx0, top_y, right_safe_x, top_y + pill_h], radius=24,
                                   fill=(255, 255, 255) if _beauty else (15, 23, 42), outline=accent2, width=3 if _beauty else 2)
            draw.text((bx0 + 18, top_y + (pill_h - (brb[3] - brb[1])) // 2 - 2), brand_name, font=fonts["bold_sm"],
                      fill=(15, 42, 74) if _beauty else (255, 255, 255))

        # 3. BIG PUNCHY VIRAL HOOK / SCENE HEADLINE (Instant full visibility at Frame 0!)
        hook_y = top_y + pill_h + int(20 * scale) + int((1.0 - entry_ease) * 18)
        if _vacuum_video or _ice_video or _birthday_video:
            # Headline theo stage: tối đa 2 dòng ít chữ, font lớn nhất
            # vừa khung; tiêu đề cảnh dài dày chữ + lộ payoff của
            # curated/bridge bị thay hẳn.
            # Birthday full-bleed: headline overlay trong stage, không
            # headline ngoài thu nhỏ sân khấu giữa khung.
            h_lines = list(vacuum_headline_for_stage(
                _vac_stage, _payoff_revealed, _vac_landed,
                _vac_heavy_mode)) if _vacuum_video \
                else [] if _birthday_video \
                else list(ICE_STAGE_HEADLINES[_ice_stage])
            hook_font = fonts["hook"]
            for _hs in range(int(92 * scale), 43, -4):
                _hf = load_font(BOLD_FONTS, _hs)
                if all(draw.textbbox((0, 0), _hl, font=_hf)[2] <= content_w
                       for _hl in h_lines):
                    hook_font = _hf
                    break
        elif s_idx == 0 and len(hook_lines) == 2 and all(
            hl.strip() and draw.textbbox((0, 0), hl.strip(), font=fonts["hook"])[2] <= content_w
            for hl in hook_lines
        ):
            h_lines = [hl.strip() for hl in hook_lines]
            hook_font = fonts["hook"]
        else:
            headline_src = " ".join(hook_lines) if s_idx == 0 else clean_renderer_text(sc.get("title"), " ".join(hook_lines))
            # Wrap trọn không cắt: co font/xuống tối đa 3 dòng, không ellipsis.
            h_lines, hook_font = fit_headline(
                draw, headline_src, content_w, fonts["hook"].size)
        for li, hl in enumerate(h_lines):
            if li == 0:
                col = (255, 255, 255)
            elif content_format == "myth_vs_fact" and s_idx == 0:
                col = (248, 113, 113) if t_local < 1.4 else (52, 211, 153)
            elif content_format == "quiz_reveal" and s_idx == 0:
                col = (250, 204, 21)
            elif content_format == "surprising_number" and s_idx == 0:
                col = (251, 146, 60)
            else:
                col = accent
            if _beauty:
                _hcol = (15, 42, 74) if li == 0 else (2, 132, 199)
                if _vacuum_video and li > 0:
                    _hcol = (217, 119, 6)
                if _birthday_video:
                    _hcol = (23, 54, 84) if li == 0 else (176, 58, 48)
                draw.text((pad_x, hook_y + li * int(hook_font.size * 1.16)), hl,
                          font=hook_font, fill=_hcol)
            else:
                draw_text_shadow(draw, (pad_x, hook_y + li * int(hook_font.size * 1.16)), hl, hook_font, col, offset=4)

        for _hl in h_lines:
            _record_drawn_text(_hl)
        sub_y = hook_y + len(h_lines) * int(hook_font.size * 1.16) + int(8 * scale)
        sub_txt = "" if (is_viral_compact or _vacuum_video or _ice_video or _birthday_video) else clean_renderer_text(sc.get("purpose"), "")
        sub_lines: List[str] = []
        sub_font = fonts["reg_sm"]
        if sub_txt:
            sub_lines, sub_font = fit_text_block(
                draw, sub_txt, content_w, fonts["reg_sm"].size,
                min_size=max(22, int(26 * scale)), max_lines=2,
                candidates=REG_FONTS)
            sub_lh = int(sub_font.size * 1.24)
            for sli, sl in enumerate(sub_lines):
                draw.text((pad_x, sub_y + sli * sub_lh), sl, font=sub_font, fill=(203, 213, 225))
            sub_block_h = max(int(sub_font.size * 1.50), len(sub_lines) * sub_lh + int(10 * scale))
        else:
            sub_block_h = int(14 * scale)

        # 4. LARGE HERO ANIMATION STAGE (expanded to 48.5% on compact viral formats for cleaner TikTok framing)
        stage_top = sub_y + sub_block_h
        if is_portrait:
            # Beauty v4: bỏ pill/footer hộp thừa, chỉ chừa caption pill ôm
            # chữ + progress mảnh -> stage chiếm ~70% khung, hero thật lớn.
            # Vòng 107: caption rect cao 220 -> stage nhường thêm để
            # caption/progress/footer không đè stage hay tràn đáy.
            _reserve_below = (round(360 * scale) if _beauty else
                              18 + 96 + 18 + int(h * 0.105) + 18 + 84 + 36)
            stage_h = max(int(h * 0.38),
                          min(int(h * (0.72 if _beauty else 0.56)),
                              h - stage_top - _reserve_below))
            stage_rect = (pad_x, stage_top, right_safe_x, stage_top + stage_h)
            if _birthday_video:
                # Full-bleed cinematic: nền minh họa tràn toàn khung,
                # bỏ khung phụ; chỉ chừa caption pill + footer đáy.
                _bday_top = top_y + pill_h + int(8 * scale)
                stage_rect = (0, _bday_top, w, h - round(306 * scale))
            elif _beauty:
                # Tràn khung ngang + cao thêm: hero chiếm sân khấu thật.
                stage_rect = (14, stage_top - 4, w - 14,
                              stage_top + stage_h + 24)
        else:
            stage_h = int(h * (0.51 if is_viral_compact else (0.485 if len(sub_lines) >= 2 else 0.50)))
            stage_rect = (pad_x, stage_top, pad_x + int(content_w * 0.66), stage_top + stage_h)

        # Crisp 0.22s kinetic neon top-sweep pulse on scene cuts (s_idx > 0) for TikTok retention pacing
        cut_pulse = (1.0 - t_local / 0.22) if (s_idx > 0 and t_local < 0.22) else 0.0
        stage_border_col = (255, 255, 255) if cut_pulse > 0.45 else (badge_col if is_viral_compact else accent)
        if asset_bg is not None:
            # Panel stage bán trong suốt: ảnh minh họa còn thấy sau primitive,
            # lớp tối đủ để nhãn/số cơ chế tương phản như nền procedural.
            _overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            ImageDraw.Draw(_overlay).rounded_rectangle(
                stage_rect, radius=30, fill=(10, 17, 34, 88),
                outline=stage_border_col + (255,), width=4 if cut_pulse > 0.1 else 3,
            )
            img = Image.alpha_composite(img.convert("RGBA"), _overlay).convert("RGB")
            draw = ImageDraw.Draw(img)
        elif _beauty:
            pass  # stage sáng tự vẽ tràn khung, không panel tối/viền dày
        else:
            draw.rounded_rectangle(stage_rect, radius=30, fill=(10, 17, 34), outline=stage_border_col, width=4 if cut_pulse > 0.1 else 3)
        if cut_pulse > 0.02:
            sx0, sy0, sx1, _ = stage_rect
            sweep_w = max(24, int((sx1 - sx0 - 60) * (1.0 - cut_pulse)))
            draw.rounded_rectangle([sx0 + 30, sy0 - 2, sx0 + 30 + sweep_w, sy0 + 4], radius=3, fill=accent2)
        elif content_format == "quiz_reveal" and s_idx == 0 and t_local < 2.0:
            # Visual 2-second countdown bar along the top edge of the stage
            sx0, sy0, sx1, _ = stage_rect
            rem_ratio = max(0.0, 1.0 - t_local / 2.0)
            bar_w = max(12, int((sx1 - sx0 - 60) * rem_ratio))
            draw.rounded_rectangle([sx0 + 30, sy0 - 2, sx0 + 30 + bar_w, sy0 + 5], radius=3, fill=(250, 204, 21))

        live_comps, live_swaps = 0, 0
        if visual_mode == "binary_search":
            draw_binary_search_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "ai":
            draw_neural_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "cryptography":
            draw_crypto_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "physics":
            draw_physics_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "biology":
            draw_dna_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "mathematics":
            draw_calculus_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "chemistry":
            chem_probe = f"{spec.get('topic', '')} {spec.get('title', '')} {sc.get('sceneKey', '')} {sc.get('title', '')}".lower()
            is_orbital_chem = any(k in chem_probe for k in ("orbital", "obitan", "hybrid", "lai hóa", "lai hoa"))
            draw_chemistry_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts, orbital_mode=is_orbital_chem)
        elif visual_mode == "astronomy":
            draw_astronomy_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "genetic":
            draw_genetic_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "photosynthesis":
            draw_photosynthesis_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "newton":
            draw_newton_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "fourier":
            draw_fourier_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "pendulum":
            draw_pendulum_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "idealgas":
            draw_idealgas_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "blackhole":
            draw_blackhole_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "bayes":
            draw_bayes_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "pagerank":
            draw_pagerank_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "dijkstra":
            draw_dijkstra_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "fibonacci":
            draw_fibonacci_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "crispr":
            draw_crispr_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "quantum":
            draw_quantum_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "doubleslit":
            draw_doubleslit_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "transformer":
            draw_transformer_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "gametheory":
            draw_gametheory_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "chaos":
            draw_chaos_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "rsa":
            draw_rsa_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "astar":
            draw_astar_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "action_potential":
            draw_action_potential_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts)
        elif visual_mode == "concept":
            _sc_draw = ({**sc, "_vacuumStage": _vac_stage,
                         "_vacuumPayoffRevealed": _payoff_revealed,
                         "_vacuumHeavyMode": _vac_heavy_mode}
                        if _vacuum_video else
                        {**sc, "_iceStage": _ice_stage,
                         "_icePayoffRevealed": _ice_revealed}
                        if _ice_video else
                        {**sc, "_birthdayStage": _bday_stage,
                         "_birthdayPayoffRevealed": _bday_revealed}
                        if _birthday_video else sc)
            draw_concept_stage(draw, stage_rect, t, t_norm, s_idx, accent, fonts, _sc_draw)
        else:
            live_comps, live_swaps = draw_sorting_stage(draw, stage_rect, t, t_norm, global_t_norm, s_idx, sort_mode, sort_events, accent, fonts)

        # Board số chỉ đè hình generic; mechanism stage đã neo nhãn/board
        # trong stage nên panel overlay sẽ chồng chữ — bỏ ở cảnh mechanism.
        if not isinstance(sc.get("mechanism"), dict):
            draw_plan_board(draw, stage_rect, sc.get("boardLines") or [], t_norm, accent, fonts)

        # Nhãn neo phần tử trên lớp ảnh (anchorRegions, kẹp trong stage nên
        # không đè hook trên/caption dưới); nhãn primitive đã vẽ không lặp.
        if asset_bg is not None:
            draw_asset_anchor_labels(draw, sc.get("asset"), stage_rect, w, h, fonts, accent)

        # Crisp neon horizontal transition wipe across the stage when entering a new scene!
        if s_idx > 0 and t_local < 0.28 and not _beauty:
            wp = ease_out_cubic(t_local / 0.28)
            wx = int(lerp(stage_rect[0], stage_rect[2], wp))
            draw.line([(wx, stage_rect[1] + 12), (wx, stage_rect[3] - 12)], fill=(255, 255, 255), width=6)
            draw.line([(max(stage_rect[0], wx - 12), stage_rect[1] + 12), (max(stage_rect[0], wx - 12), stage_rect[3] - 12)], fill=accent, width=10)

        # Anchor badge vòng 3: placeholder "?" trước startSec, text thật
        # từ startSec (payload toàn cục thắng per-scene đã gate ở bridge).
        if not _ice_video:
            # Băng nổi: số payoff đã ở pill/banner/footer; badge neo
            # trùng + đè pill phải (frame 33.5s artifact a204c4).
            draw_anchor_badge(draw, spec, sc, t, stage_rect, fonts, accent)

        # 5. STAT PILL: tối đa 1/scene, chỉ pill liên quan, bỏ lặp liên tiếp
        # (sorting: counter sống là cơ chế chính nên giữ 3 ô số).
        pills = list(_pills_by_scene[s_idx]) if s_idx < len(_pills_by_scene) else []
        if _vacuum_video:
            # Pill payoff ("Chạm đất CÙNG LÚC") từng lộ từ giây 0: thay bằng
            # pill giai đoạn ít chữ; kết quả chỉ hiện khi đã chạm đất.
            if _vac_stage == "comparison_payoff" and _payoff_revealed and _vac_landed:
                pills = [("KẾT QUẢ", "Chạm đất cùng lúc!")]
            else:
                pills = [VACUUM_STAGE_PILLS[_vac_stage]]
        if _birthday_video:
            pills = [BIRTHDAY_STAGE_PILLS[_bday_stage]]
        if _ice_video:
            # Pill curated ρ_băng ≈ 0.917 từng lộ từ giây đầu (chỉ mask
            # một phần): thay bằng pill stage, số chỉ ở payoff.
            pills = [ICE_STAGE_PILLS[_ice_stage]]
        if visual_mode == "sorting":
            comp_label = "O(n log n) TB" if sort_mode == "quick_sort" else ("O(n^2)" if sort_mode == "bubble_sort" else "O(n log n)")
            pills = [("SO SÁNH", str(live_comps)), ("ĐỔI CHỖ", str(live_swaps)), ("TỐC ĐỘ", comp_label)]

        def fit_single_line(txt: str, base_size: int, max_w: int, candidates=None):
            lines, fnt = fit_text_block(draw, txt, max_w, base_size,
                                        min_size=20, max_lines=1,
                                        candidates=candidates)
            return (lines[0] if lines else ""), fnt

        if is_portrait and pills and not _beauty:
            p_top = stage_rect[3] + 18
            p_h = 96
            p_gap = 12
            p_w = (content_w - p_gap * (len(pills) - 1)) // len(pills)
            for pi, (pk, pv) in enumerate(pills):
                px = pad_x + pi * (p_w + p_gap)
                draw.rounded_rectangle([px, p_top, px + p_w, p_top + p_h], radius=20,
                                       fill=(255, 255, 255) if _beauty else (15, 23, 42),
                                       outline=(125, 180, 220) if _beauty else (51, 65, 85), width=3 if _beauty else 2)
                draw.rounded_rectangle([px + 12, p_top + 10, px + 16, p_top + p_h - 10], radius=2, fill=accent)
                max_pill_txt_w = max(40, p_w - 40)
                pk_fit, pk_font = fit_single_line(
                    pk, fonts["bold_xs"].size if (_vacuum_video or _ice_video) else fonts["mono_sm"].size,
                    max_pill_txt_w, BOLD_FONTS if (_vacuum_video or _ice_video) else MONO_FONTS)
                pv_raw = str(pv or "").strip()
                if pv_raw.startswith("~"):
                    pv_raw = "\u2248 " + pv_raw[1:].lstrip()
                pv_fit, pv_font = fit_single_line(pv_raw, fonts["bold_md"].size, max_pill_txt_w)
                draw.text((px + 28, p_top + 8), pk_fit, font=pk_font, fill=(2, 132, 199) if _beauty else (148, 163, 184))
                draw.text((px + 28, p_top + 40), pv_fit, font=pv_font, fill=(15, 42, 74) if _beauty else (255, 255, 255))
                _record_drawn_text(f"{pk} {pv}")
            cap_top = p_top + p_h + 18
        elif not is_portrait and pills:
            rx0 = stage_rect[2] + 24
            rw = right_safe_x - rx0
            ph = (stage_h - 24) // max(1, len(pills))
            max_ls_txt_w = max(40, rw - 40)
            for pi, (pk, pv) in enumerate(pills):
                py = stage_top + pi * (ph + 12)
                draw.rounded_rectangle([rx0, py, rx0 + rw, py + ph], radius=20, fill=(15, 23, 42), outline=(51, 65, 85), width=2)
                draw.rounded_rectangle([rx0 + 12, py + 14, rx0 + 17, py + ph - 14], radius=2, fill=accent)
                _pk, _pkf = fit_single_line(pk, fonts["mono_sm"].size, max_ls_txt_w, MONO_FONTS)
                _pv, _pvf = fit_single_line(pv, fonts["bold_md"].size, max_ls_txt_w)
                draw.text((rx0 + 28, py + 18), _pk, font=_pkf, fill=(148, 163, 184))
                draw.text((rx0 + 28, py + 56), _pv, font=_pvf, fill=(255, 255, 255))
            cap_top = int(h * 0.78)
        elif _beauty and is_portrait:
            cap_top = stage_rect[3] + 16
        else:
            cap_top = stage_rect[3] + (132 if is_portrait else 20)

        # 6. NATURAL KEYWORD-EMPHASIZED CAPTIONS (Zero jarring yellow box on filler words!)
        cues = sc.get("cues", [])
        _cap_fallback = clean_renderer_text(sc.get("purpose"), "") or next(
            (clean_renderer_text(c, "") for c in (sc.get("conceptCards") or []) if clean_renderer_text(c, "")), "")
        active_cue_txt = _cap_fallback
        cue_prog = t_norm
        # minReadableSec spec vòng 106: giữ cue chưa đọc kịp khi cue kế
        # đến sớm, trừ khi đã qua payoff gate (không che payoff).
        _cue_txt, _cue_prog = select_caption_cue(
            cues, t_local, _cap_fallback,
            payoff_reached=bool(t >= _payoff_gate))
        if _cue_prog is not None:
            active_cue_txt, cue_prog = _cue_txt, _cue_prog

        if _vacuum_video and not _payoff_revealed and is_payoff_leak_text(active_cue_txt):
            active_cue_txt = " ".join(vacuum_headline_for_stage(
                _vac_stage, heavy_mode=_vac_heavy_mode))
        if _birthday_video and not _bday_revealed and any(
                k in active_cue_txt for k in ("50,7", "50.7", "99,9", "99.9", "253")):
            active_cue_txt = " ".join(BIRTHDAY_STAGE_HEADLINES[_bday_stage])
        if _ice_video and not _ice_revealed and is_ice_density_leak_text(active_cue_txt):
            active_cue_txt = " ".join(ICE_STAGE_HEADLINES[_ice_stage])
        cap_h = (round(CAPTION_RECT_H * scale) if _beauty
                 else int(h * (0.105 if is_portrait else 0.13)))
        _cap_rect = (caption_rect(w, cap_top, cap_h, scale)
                     if is_portrait else
                     (pad_x, cap_top, right_safe_x, cap_top + cap_h))
        draw_natural_viral_caption(draw, _cap_rect, active_cue_txt, cue_prog, accent, fonts["caption"], light=_beauty)

        # 7. BALANCED BOTTOM TAKEAWAY & FINAL-2.5s VIRAL FOLLOW/SAVE CTA FOOTER
        if _beauty and is_portrait:
            # Chỉ progress mảnh + takeaway một dòng chữ trực tiếp, không hộp.
            _py = cap_top + cap_h + 10
            draw.rounded_rectangle([pad_x, _py, right_safe_x, _py + 8], radius=4, fill=(203, 225, 245))
            draw.rounded_rectangle([pad_x, _py, pad_x + max(16, int(content_w * global_t_norm)), _py + 8], radius=4, fill=accent)
            _ft = ("LƯU LẠI ĐỂ ÔN TẬP!" if (total_dur - t) <= 2.5 else
                   ("a = g = 9,81 m/s²" if (_vacuum_video and t >= _payoff_gate) else
                    "ĐOÁN ĐI — ĐÁP ÁN Ở CUỐI" if _vacuum_video else
                    "23 người: 50,7% trùng sinh nhật" if _bday_revealed else
                    "ĐOÁN ĐI — SỐ Ở CUỐI" if _birthday_video else
                    "Băng 0,917 < nước 1,000 g/cm³" if _ice_revealed else
                    "ĐOÁN ĐI — SỐ Ở CUỐI"))
            _fl, _ff = fit_text_block(draw, _ft, content_w, 40, min_size=30,
                                      max_lines=1, candidates=BOLD_FONTS)
            if _fl:
                _bb = draw.textbbox((0, 0), _fl[0], font=_ff)
                draw.text(((w - (_bb[2] - _bb[0])) // 2 - _bb[0], _py + 18 - _bb[1]),
                          _fl[0], font=_ff, fill=(15, 42, 74))
                _record_drawn_text(_ft)
        elif is_portrait:
            foot_top = cap_top + cap_h + 18
            foot_h = 84
            is_final_cta = (total_dur - t) <= 2.5
            foot_outline = (52, 211, 153) if is_final_cta else (38, 52, 82)
            draw.rounded_rectangle([pad_x, foot_top, right_safe_x, foot_top + foot_h], radius=20,
                                   fill=(255, 255, 255) if _beauty else (11, 18, 36),
                                   outline=foot_outline, width=3 if is_final_cta else 2)
            # Progress bar inside top of takeaway card
            pb_x0, pb_x1, pb_y = pad_x + 20, right_safe_x - 20, foot_top + 14
            draw.rounded_rectangle([pb_x0, pb_y, pb_x1, pb_y + 8], radius=4, fill=(30, 41, 59))
            draw.rounded_rectangle([pb_x0, pb_y, pb_x0 + max(16, int((pb_x1 - pb_x0) * global_t_norm)), pb_y + 8], radius=4, fill=(52, 211, 153) if is_final_cta else accent)
            # Key takeaway formula -> switches to crisp Save & Follow CTA in final 2.5s
            active_takeaway = clean_renderer_text(
                (sc.get("conceptKeyLine") or takeaway_str) if visual_mode == "concept" else takeaway_str,
                f"LƯU LẠI ĐỂ ÔN TẬP  |  THEO DÕI @{brand_name}!")
            foot_text = f"LƯU LẠI ĐỂ ÔN TẬP  |  THEO DÕI @{brand_name}!" if is_final_cta else active_takeaway
            if _vacuum_video and not is_final_cta:
                foot_text = ("a = g = 9,81 m/s²" if t >= _payoff_gate
                             else "ĐOÁN ĐI — ĐÁP ÁN Ở CUỐI")
            if _ice_video and not is_final_cta:
                # Footer KEY curated chứa ρ 0,917<1,000 từ frame đầu.
                foot_text = ("Băng 0,917 < nước 1,000 g/cm³"
                             if _ice_revealed else "ĐOÁN ĐI — SỐ Ở CUỐI")
            foot_col = (22, 163, 74) if (_beauty and is_final_cta) else ((15, 42, 74) if _beauty else ((52, 211, 153) if is_final_cta else ((148, 163, 184) if s_idx < len(scenes) - 1 else (250, 204, 21))))
            foot_max_w = max(80, content_w - 40)
            f_lines, foot_font = fit_text_block(
                draw, foot_text, foot_max_w,
                fonts["bold_sm"].size if (_vacuum_video or _ice_video) else fonts["mono_sm"].size,
                min_size=20, max_lines=2,
                candidates=BOLD_FONTS if (_vacuum_video or _ice_video) else MONO_FONTS)
            if len(f_lines) == 1:
                draw.text((pad_x + 20, foot_top + 38), f_lines[0], font=foot_font, fill=foot_col)
            else:
                draw.text((pad_x + 20, foot_top + 30), f_lines[0], font=foot_font, fill=foot_col)
                draw.text((pad_x + 20, foot_top + 58), f_lines[1], font=foot_font, fill=foot_col)
        else:
            prog_y = cap_top + cap_h + 12
            draw.rounded_rectangle([pad_x, prog_y, right_safe_x, prog_y + 8], radius=4, fill=(30, 41, 59))
            draw.rounded_rectangle([pad_x, prog_y, pad_x + max(16, int(content_w * global_t_norm)), prog_y + 8], radius=4, fill=accent)

        # ZERO BLACK OPENING FADE! Frame 0 is 100% bright & scroll-stopping immediately!
        proc.stdin.write(img.tobytes())

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        sys.exit(rc)

    try:
        layout_qa_path = os.path.join(os.path.dirname(os.path.abspath(out_mp4)), "layout_qa.json")
        with open(layout_qa_path, "w", encoding="utf-8") as lqf:
            json.dump(
                {
                    "truncatedCount": len(_TRUNCATED_TEXTS),
                    "truncatedSamples": list(_TRUNCATED_TEXTS),
                    "rendererWarnings": list(_RENDERER_WARNINGS),
                    "assetWarnings": [
                        msg for st in scene_asset_status for msg in st.get("warnings", [])
                    ],
                    "assetScenes": scene_asset_status,
                    "metaTextsFiltered": list(_META_FILTERED_TEXTS),
                },
                lqf,
                ensure_ascii=False,
                indent=2,
            )
    except Exception:
        pass


if __name__ == "__main__":
    main()
