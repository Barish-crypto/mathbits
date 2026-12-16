#!/usr/bin/env python3
"""Vertical 9:16 evidence renderer. Consumes the exact DesignPlan JSON
emitted by src/emit_spec.ts and renders 1080x1920 frames + a 9s MP4.

Depth/light/texture and topic objects (coin, globe, reserve vault) are drawn
in code. This proves the spec drives the picture; it is NOT the production
TS exporter (wiring that remains Barish's integration step, NOT VERIFIED).
"""
import json, math, subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

import sys, copy
ROOT = Path(__file__).resolve().parent
PLAN = json.loads((ROOT / "bespokeCoferPlan.json").read_text())
PAYLOAD = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) > 1 else {}
W, H = 1080, 1920
FPS = min(30, int(PAYLOAD.get("fps") or 30))
INK = (255, 255, 255)
MUTED = (190, 204, 228)
GOLD = (255, 182, 46)

def font(size, weight="Bold"):
    return ImageFont.truetype(f"/usr/share/fonts/truetype/noto/NotoSans-{weight}.ttf", int(size))

def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def clamp01(t):
    return max(0.0, min(1.0, t))

def ease_out(t):
    t = clamp01(t)
    return 1 - (1 - t) ** 3

def ease_back(t):
    t = clamp01(t)
    c = 1.9
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2

def progress(anim, t):
    if not anim or "start" not in anim:
        return 1.0
    return ease_out((t - anim["start"]) / max(0.01, anim["end"] - anim["start"]))

def wrap(draw, text, fnt, max_w):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur); cur = w
    if cur:
        lines.append(cur)
    return lines

def center_text(draw, rect, text, fnt, fill, max_lines=2):
    lines = wrap(draw, text, fnt, rect["w"] - 28)[:max_lines]
    lh = fnt.size + 8
    y = rect["y"] + (rect["h"] - lh * len(lines)) / 2
    for line in lines:
        w = draw.textlength(line, font=fnt)
        draw.text((rect["x"] + (rect["w"] - w) / 2, y), line, font=fnt, fill=fill)
        y += lh

# ---------------------------------------------------------------- background
def make_background(glow_center, glow_color):
    import numpy as np
    top, mid, bot = np.array([16, 28, 74.]), np.array([26, 40, 104.]), np.array([10, 16, 46.])
    f = np.linspace(0, 1, H)[:, None]
    grad = np.where(f < 0.55, top + (mid - top) * (f / 0.55), mid + (bot - mid) * ((f - 0.55) / 0.45))
    img = Image.fromarray(np.repeat(grad[:, None, :], W, axis=1).astype("uint8"))
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gx, gy = glow_center
    for r, alpha in [(560, 26), (420, 34), (290, 44)]:
        gd.ellipse([gx - r, gy - r, gx + r, gy + r],
                   fill=tuple(int(c * alpha / 100) for c in glow_color))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    img = Image.blend(img, Image.blend(img, glow, 0.85), 0.55)
    d = ImageDraw.Draw(img, "RGBA")
    # subtle dot texture + faint diagonal light streaks
    for yy in range(60, H, 72):
        for xx in range(36 + (yy // 72 % 2) * 36, W, 72):
            d.ellipse([xx - 2, yy - 2, xx + 2, yy + 2], fill=(255, 255, 255, 14))
    for i in range(5):
        x0 = -300 + i * 340
        d.line([x0, H, x0 + 700, 0], fill=(120, 170, 255, 10), width=46)
    return img

BACKGROUNDS = {
    "cofer-hook-vertical": make_background((540, 760), (255, 170, 40)),
    "cofer-lockin-vertical": make_background((540, 900), (60, 130, 255)),
    "cofer-peg-vertical": make_background((540, 1050), (255, 170, 40)),
}

# ------------------------------------------------------------------- objects
def draw_globe(img, rect, t, speed=0.5):
    d = ImageDraw.Draw(img, "RGBA")
    x, y, w, h = rect["x"], rect["y"], rect["w"], rect["h"]
    bob = math.sin(t * speed * math.pi) * 8
    y += bob
    for r, a in [(w * 0.62, 26), (w * 0.55, 36)]:
        d.ellipse([x + w/2 - r, y + h/2 - r, x + w/2 + r, y + h/2 + r], fill=(70, 140, 255, a))
    d.ellipse([x, y, x + w, y + h], fill=(24, 72, 150, 235), outline=(140, 200, 255, 255), width=4)
    # meridians rotate slowly = the globe is alive, not a sticker
    phase = (t * 0.12) % 1.0
    for k in range(4):
        f = abs(math.cos(math.pi * (phase + k / 4)))
        ew = max(w * f, 6)
        d.ellipse([x + w/2 - ew/2, y + 6, x + w/2 + ew/2, y + h - 6], outline=(150, 205, 255, 150), width=3)
    for k in (-0.55, 0, 0.55):
        yy = y + h / 2 + k * h / 2
        chord = w * math.sqrt(max(0.0, 1 - k * k))
        d.arc([x + w/2 - chord/2, yy - h * 0.16, x + w/2 + chord/2, yy + h * 0.16],
              0, 180, fill=(150, 205, 255, 150), width=3)
    d.ellipse([x + w * 0.16, y + h * 0.10, x + w * 0.44, y + h * 0.30], fill=(255, 255, 255, 52))

def draw_coin(img, rect, t, scale=1.0):
    d = ImageDraw.Draw(img, "RGBA")
    w = rect["w"] * scale
    x = rect["x"] + (rect["w"] - w) / 2
    y = rect["y"] + (rect["h"] - w) / 2 + math.sin(t * 2.2) * 5
    for r, a in [(w * 0.66, 30), (w * 0.58, 44)]:
        d.ellipse([x + w/2 - r, y + w/2 - r, x + w/2 + r, y + w/2 + r], fill=(255, 180, 50, a))
    d.ellipse([x, y, x + w, y + w], fill=(245, 166, 35, 255), outline=(255, 220, 140, 255), width=max(3, int(w * 0.03)))
    inset = w * 0.09
    d.ellipse([x + inset, y + inset, x + w - inset, y + w - inset], outline=(190, 120, 20, 255), width=max(2, int(w * 0.022)))
    fnt = font(w * 0.52, "Black")
    tw = d.textlength("$", font=fnt)
    d.text((x + (w - tw) / 2, y + w * 0.20), "$", font=fnt, fill=(122, 74, 8, 255))
    d.ellipse([x + w * 0.14, y + w * 0.08, x + w * 0.42, y + w * 0.26], fill=(255, 255, 255, 70))

def node_center(scene, node_id):
    for el in scene["elements"]:
        if el["id"] == node_id:
            r = el["rect"]
            return r["x"] + r["w"] / 2, r["y"] + r["h"] / 2
    raise KeyError(node_id)

def fmt_percent(v):
    return f"{v:.2f}".replace(".", ",") + "%"

# ------------------------------------------------------------------ elements
def draw_element(img, scene, el, t):
    d = ImageDraw.Draw(img, "RGBA")
    r, kind = el["rect"], el["kind"]
    anim = el.get("animation")
    p = progress(anim, t)
    color = hex_rgb(el.get("color", "#ffffff"))
    if kind == "globe":
        draw_globe(img, r, t, (anim or {}).get("speed", 0.5))
    elif kind == "coin":
        s = ease_back((t - anim["start"]) / max(0.01, anim["end"] - anim["start"])) if anim and anim["type"] == "punch_in" else 1.0
        if s > 0.02:
            draw_coin(img, r, t, max(0.02, s))
    elif kind == "hero_number":
        raw = clamp01((t - anim["start"]) / max(0.01, anim["end"] - anim["start"]))
        if raw <= 0:
            return
        scale = 0.55 + 0.45 * ease_back(raw)
        value = el["value"] * ease_out(raw)
        text = fmt_percent(value)
        fnt = font(el["fontSize"] * scale, "Black")
        tw = d.textlength(text, font=fnt)
        x = r["x"] + (r["w"] - tw) / 2
        y = r["y"] + (r["h"] - fnt.size) / 2
        for dx, dy, a in [(0, 14, 120), (0, 7, 90)]:
            d.text((x + dx, y + dy), text, font=fnt, fill=(140, 80, 0, a))
        d.text((x, y), text, font=fnt, fill=color + (255,))
        # impact ring expanding as the number lands
        if raw < 1:
            rr = 180 + raw * 420
            d.ellipse([540 - rr, r["y"] + r["h"]/2 - rr * 0.42, 540 + rr, r["y"] + r["h"]/2 + rr * 0.42],
                      outline=(255, 200, 90, int(150 * (1 - raw))), width=6)
    elif kind == "bar":
        w = r["w"] * p
        if w < 10:
            return
        d.rounded_rectangle([r["x"], r["y"] + 8, r["x"] + w, r["y"] + r["h"] + 8], radius=18, fill=(0, 0, 0, 110))
        d.rounded_rectangle([r["x"], r["y"], r["x"] + w, r["y"] + r["h"]], radius=18, fill=color + (255,))
        d.rounded_rectangle([r["x"] + 4, r["y"] + 5, r["x"] + w - 4, r["y"] + r["h"] * 0.42], radius=14, fill=(255, 255, 255, 66))
        if el["id"] == "bar-usd":
            d.rounded_rectangle([r["x"] - 4, r["y"] - 4, r["x"] + w + 4, r["y"] + r["h"] + 4],
                                radius=22, outline=(255, 220, 150, 200), width=4)
    elif kind == "chip":
        if p <= 0:
            return
        label = el["label"]
        if anim and anim["type"] == "grow_count":
            # chip counts up in rhythm with its bar
            val = float(label.replace("%", "").replace(",", ".")) * p
            label = fmt_percent(val)
        d.rounded_rectangle([r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]],
                            radius=27, outline=color + (255,), width=3, fill=(14, 22, 46, 235))
        center_text(d, r, label, font(el.get("fontSize", 34), "ExtraBold"), color + (255,), 1)
    elif kind == "text":
        if anim and anim["type"] == "fade_rise" and p <= 0:
            return
        dy = (1 - p) * 16 if anim and anim["type"] == "fade_rise" else 0
        fnt = font(el.get("fontSize", 36), "ExtraBold" if el.get("role") == "mechanism_label" else "Bold")
        lines = wrap(d, el["label"], fnt, r["w"])
        y = r["y"] + dy
        for line in lines[:2]:
            d.text((r["x"], y), line, font=fnt, fill=color + (255,))
            y += fnt.size + 8
    elif kind == "edge":
        ax, ay = node_center(scene, el["fromId"])
        bx, by = node_center(scene, el["toId"])
        d.line([ax, ay, bx, by], fill=(96, 140, 210, 190), width=5)
        speed = anim["speed"] if anim else 0.3
        for k in range(2):
            f = (t * speed + k * 0.5) % 1.0
            px, py = ax + (bx - ax) * f, ay + (by - ay) * f
            d.ellipse([px - 13, py - 13, px + 13, py + 13], fill=(255, 200, 90, 70))
            d.ellipse([px - 7, py - 7, px + 7, py + 7], fill=(255, 205, 100, 255))
        pass  # label drawn in the final pass, above node boxes
    elif kind == "node":
        order = (anim or {}).get("order", 0)
        period = (anim or {}).get("periodSec", 3)
        active = int(t / (period / 6)) % 6 == order
        appear = ease_out((t - order * 0.16) / 0.5)
        if appear <= 0:
            return
        if active:
            d.rounded_rectangle([r["x"] - 12, r["y"] - 12, r["x"] + r["w"] + 12, r["y"] + r["h"] + 12],
                                radius=30, outline=(255, 205, 100, 235), width=6)
        fill = (96, 64, 14, 255) if el["id"] == "reserve" else ((44, 72, 124, 255) if active else (30, 46, 82, 255))
        d.rounded_rectangle([r["x"], r["y"] + 8, r["x"] + r["w"], r["y"] + r["h"] + 8], radius=24, fill=(0, 0, 0, 110))
        d.rounded_rectangle([r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]], radius=24,
                            fill=fill, outline=color + (255,), width=4 if active else 3)
        center_text(d, r, el["label"], font(el.get("fontSize", 34), "ExtraBold"), INK + (255,))
    elif kind == "beam":
        deg = anim["fromDeg"] + (anim["toDeg"] - anim["fromDeg"]) * p if anim else 0
        cx, cy = r["x"] + r["w"] / 2, r["y"] + r["h"] / 2
        dx = r["w"] / 2 * math.cos(math.radians(deg))
        dy = r["w"] / 2 * math.sin(math.radians(deg))
        for side in (-1, 1):
            ex, ey = cx + side * dx, cy + side * dy
            d.line([ex, ey, ex - 70, ey + 66], fill=(170, 190, 220, 255), width=5)
            d.line([ex, ey, ex + 70, ey + 66], fill=(170, 190, 220, 255), width=5)
            d.arc([ex - 86, ey + 30, ex + 86, ey + 110], 15, 165, fill=(220, 232, 250, 255), width=8)
        d.line([cx - dx, cy - dy, cx + dx, cy + dy], fill=color + (255,), width=16)
        d.polygon([(cx - 44, cy + 150), (cx + 44, cy + 150), (cx, cy + 10)], fill=(70, 100, 160, 255))
        d.ellipse([cx - 18, cy - 18, cx + 18, cy + 18], fill=GOLD + (255,), outline=(255, 230, 170, 255), width=4)
    elif kind == "track":
        d.rounded_rectangle([r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]], radius=9, fill=color + (255,))
        for i in range(11):
            x = r["x"] + i * r["w"] / 10
            big = i == 5
            d.line([x, r["y"] + r["h"] + 6, x, r["y"] + r["h"] + (34 if big else 22)],
                   fill=(75, 227, 138, 255) if big else MUTED + (255,), width=5 if big else 3)
    elif kind == "knob":
        x = r["x"]
        if anim and anim["type"] == "slide_lock":
            swing = math.sin(min(t / anim["end"], 1.0) * math.pi * 2.2) * (1 - p) * 120
            x = anim["fromX"] + (anim["toX"] - anim["fromX"]) * p + swing
        d.rounded_rectangle([x, r["y"], x + r["w"], r["y"] + r["h"]], radius=16, fill=color + (255,),
                            outline=(255, 230, 170, 255), width=4)
        d.line([x + r["w"]/2, r["y"] + 12, x + r["w"]/2, r["y"] + r["h"] - 12], fill=(90, 58, 4, 255), width=7)
    elif kind == "lock":
        if p <= 0:
            return
        d.rounded_rectangle([r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]], radius=31,
                            outline=color + (255,), width=4, fill=(10, 46, 30, 240))
        center_text(d, r, el["label"], font(el.get("fontSize", 34), "ExtraBold"), color + (255,), 1)
    elif kind == "vault":
        level = el.get("level", 0.5)
        beat_phase = 0.0
        if anim and anim["type"] == "drain_beats":
            raw = clamp01((t - anim["start"]) / max(0.01, anim["end"] - anim["start"]))
            beats = anim["beats"]
            step = min(int(raw * beats), beats - 1)
            within = ease_out(raw * beats - step)
            beat_phase = within
            level = anim["fromLevel"] + (anim["toLevel"] - anim["fromLevel"]) * (step + within) / beats
        x, y, w, h = r["x"], r["y"], r["w"], r["h"]
        # safe body with depth
        d.rounded_rectangle([x + 14, y + 18, x + w + 14, y + h + 18], radius=30, fill=(0, 0, 0, 130))
        d.rounded_rectangle([x, y, x + w, y + h], radius=30, fill=(36, 50, 84, 255), outline=(150, 175, 220, 255), width=5)
        d.rounded_rectangle([x + 26, y + 26, x + w - 26, y + h - 26], radius=22, outline=(96, 125, 180, 255), width=4)
        # reserve fill inside the vault
        ix, iy, iw, ih = x + 48, y + 48, w - 96, h - 96
        d.rounded_rectangle([ix, iy, ix + iw, iy + ih], radius=16, fill=(12, 20, 44, 255))
        fh = ih * level
        if fh > 14:
            d.rounded_rectangle([ix + 6, iy + ih - fh, ix + iw - 6, iy + ih - 6], radius=12, fill=(245, 166, 35, 255))
            d.rounded_rectangle([ix + 6, iy + ih - fh, ix + iw - 6, iy + ih - fh + 26], radius=12, fill=(255, 214, 130, 255))
            # coin pile texture on the fill surface
            rows = int(level * 5)
            for row in range(rows):
                cy = iy + ih - 34 - row * 44
                for k in range(7):
                    cx = ix + 52 + k * 72 + (row % 2) * 34
                    if cx < ix + iw - 30:
                        d.ellipse([cx - 26, cy - 15, cx + 26, cy + 15], fill=(255, 196, 80, 255), outline=(190, 120, 20, 255), width=3)
        # coins falling out on each caption beat
        if anim and anim["type"] == "drain_beats" and 0 < beat_phase < 1:
            for k in range(3):
                cx = x + w - 110 - k * 52
                cy = y + 70 + beat_phase * (h - 150)
                d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(255, 196, 80, 235), outline=(190, 120, 20, 255), width=3)
                fnt = font(30, "Black")
                tw = d.textlength("$", font=fnt)
                d.text((cx - tw / 2, cy - 20), "$", font=fnt, fill=(122, 74, 8, 255))
        # dial on the vault door
        dcx, dcy, dr = x + 92, y + 92, 46
        d.ellipse([dcx - dr, dcy - dr, dcx + dr, dcy + dr], fill=(22, 34, 62, 255), outline=(190, 210, 240, 255), width=5)
        ang = math.radians(-120 + level * 240)
        d.line([dcx, dcy, dcx + dr * 0.72 * math.cos(ang), dcy + dr * 0.72 * math.sin(ang)], fill=GOLD + (255,), width=7)
        d.ellipse([dcx - 9, dcy - 9, dcx + 9, dcy + 9], fill=GOLD + (255,))


def draw_chart(img, scene, t):
    d = ImageDraw.Draw(img, "RGBA")
    ch = scene["chart"]; dur = max(0.1, scene["durationSec"])
    p = ease_out(t / (dur * 0.75))
    hero = ch.get("hero")
    if hero:
        raw = clamp01(t / 0.9); scale = 0.6 + 0.4 * ease_back(raw)
        size = 150 * scale
        fnt = font(size, "Black")
        while d.textlength(hero, font=fnt) > 900 and size > 60:
            size -= 10; fnt = font(size, "Black")
        tw = d.textlength(hero, font=fnt)
        d.text(((W - tw) / 2, 400), hero, font=fnt, fill=GOLD + (255,))
        if ch.get("heroSub"):
            f2 = font(40, "ExtraBold"); tw2 = d.textlength(ch["heroSub"], font=f2)
            d.text(((W - tw2) / 2, 590), ch["heroSub"], font=f2, fill=INK + (255,))
    bars = ch.get("bars") or []
    if bars:
        maxv = max(b["value"] for b in bars) or 1
        y = 760
        for i, b in enumerate(bars):
            bp = clamp01(ease_out((t - 0.15 - i * 0.25) / max(0.1, dur * 0.4)))
            d.text((96, y), b["label"], font=font(38, "ExtraBold"), fill=INK + (255,))
            w = 780 * (b["value"] / maxv) * bp
            col = hex_rgb(b.get("color", "#ffb62e"))
            if w > 44:
                d.rounded_rectangle([96, y + 58, 96 + w, y + 122], radius=18, fill=col + (255,))
                d.rounded_rectangle([100, y + 63, 92 + w, y + 92], radius=14, fill=(255,255,255,66))
            d.text((96 + max(w, 0) + 24, y + 66), b["valueLabel"], font=font(40, "Black"), fill=col + (255,))
            y += 190
    pts = ch.get("points") or []
    if pts:
        x0, x1, ytop, ybot = 130, 950, 760, 1280
        vals = [q["value"] for q in pts]; lo, hi = min(vals), max(vals)
        pad = max(0.4, (hi - lo) * 0.35); lo -= pad; hi += pad
        for gy in range(5):
            yy = ytop + gy * (ybot - ytop) / 4
            d.line([x0, yy, x1, yy], fill=(120,160,220,70), width=2)
        coords = []
        for i, q in enumerate(pts):
            x = x0 + i * (x1 - x0) / max(1, len(pts) - 1)
            y = ybot - (q["value"] - lo) / (hi - lo) * (ybot - ytop)
            coords.append((x, y))
        n = max(2, int(1 + p * (len(coords) - 1) + 0.999))
        if n >= 2:
            d.line(coords[:n], fill=GOLD + (255,), width=12, joint="curve")
        for i, (x, y) in enumerate(coords[:n]):
            d.ellipse([x-17, y-17, x+17, y+17], fill=GOLD + (255,), outline=(255,230,170,255), width=4)
            lab = pts[i]["label"]; fnt = font(34, "ExtraBold"); tw = d.textlength(lab, font=fnt)
            d.rounded_rectangle([x-tw/2-14, y-92, x+tw/2+14, y-34], radius=14, fill=(10,18,42,238), outline=(255,205,100,255), width=2)
            d.text((x-tw/2, y-86), lab, font=fnt, fill=INK + (255,))
            xl = pts[i].get("xLabel",""); f2 = font(32, "Bold"); tw2 = d.textlength(xl, font=f2)
            d.text((x-tw2/2, ybot+26), xl, font=f2, fill=MUTED + (255,))
    if ch.get("note"):
        fnt = font(40, "ExtraBold")
        for j, line in enumerate(wrap(d, ch["note"], fnt, 880)[:2]):
            tw = d.textlength(line, font=fnt)
            d.text(((W-tw)/2, 1360 + j*56), line, font=fnt, fill=(255,214,120,255))

def render_frame(scene, t):
    img = BACKGROUNDS.get(scene.get("templateId", scene["id"]), BACKGROUNDS["cofer-hook-vertical"]).copy()
    d = ImageDraw.Draw(img, "RGBA")
    tz = PLAN["zones"]["title"]
    y = tz["y"]
    title_lines = scene["title"].split("\n") if "\n" in scene["title"] else wrap(d, scene["title"], font(66, "Black"), tz["w"])
    for line in title_lines[:3]:
        fnt = font(66, "Black")
        d.text((tz["x"] + 3, y + 4), line, font=fnt, fill=(0, 0, 0, 140))
        d.text((tz["x"], y), line, font=fnt, fill=INK + (255,))
        y += 84
    d.rounded_rectangle([tz["x"], y + 8, tz["x"] + 190, y + 20], radius=6, fill=GOLD + (255,))
    for el in scene["elements"]:
        if el["kind"] in ("globe", "edge", "track", "beam"):
            draw_element(img, scene, el, t)
    for el in scene["elements"]:
        if el["kind"] not in ("globe", "edge", "track", "beam"):
            draw_element(img, scene, el, t)
    # edge labels last so node boxes can never occlude mechanism text
    for el in scene["elements"]:
        if el["kind"] == "edge":
            ax, ay = node_center(scene, el["fromId"])
            bx, by = node_center(scene, el["toId"])
            mx, my = (ax + bx) / 2, (ay + by) / 2
            fnt = font(el.get("fontSize", 30), "Bold")
            tw = d.textlength(el["label"], font=fnt)
            d.rounded_rectangle([mx - tw/2 - 14, my - 26, mx + tw/2 + 14, my + 26], radius=14, fill=(10, 18, 42, 238), outline=(110, 150, 215, 255), width=2)
            d.text((mx - tw/2, my - 21), el["label"], font=fnt, fill=(220, 233, 252, 255))

    if scene.get("chart"):
        draw_chart(img, scene, t)
    # caption as narration: words light up in rhythm, inside caption zone only
    cz = PLAN["zones"]["caption"]
    d.rounded_rectangle([cz["x"], cz["y"], cz["x"] + cz["w"], cz["y"] + cz["h"]], radius=28, fill=(8, 14, 36, 196))
    fnt = font(46, "ExtraBold")
    words = scene["caption"].split()
    lines, cur = [], []
    for w in words:
        trial = " ".join(cur + [w])
        if d.textlength(trial, font=fnt) <= cz["w"] - 80 or not cur:
            cur.append(w)
        else:
            lines.append(cur); cur = [w]
    if cur:
        lines.append(cur)
    total = sum(len(l) for l in lines)
    lit = int(clamp01(t / scene["durationSec"]) * total) + 2
    idx = 0
    y = cz["y"] + 34
    for line in lines[:3]:
        x = cz["x"] + 40
        for w in line:
            fill = (255, 214, 120, 255) if idx < lit else (225, 235, 250, 255)
            d.text((x, y), w, font=fnt, fill=fill)
            x += d.textlength(w + " ", font=fnt)
            idx += 1
        y += 62
    return img

def frame_change(frames):
    import numpy as np
    diffs, fracs = [], []
    for a, b in zip(frames, frames[1:]):
        dd = np.abs(np.asarray(a, dtype=np.int16) - np.asarray(b, dtype=np.int16))
        diffs.append(float(dd.mean()))
        fracs.append(float((dd.max(axis=2) > 12).mean()))
    return {"min_mean_abs_diff": round(min(diffs), 4),
            "min_changed_pixel_fraction": round(min(fracs), 4)}

def build_scenes():
    templates = {sc["id"]: sc for sc in PLAN["scenes"]}
    kind_template = {"hook": "cofer-hook-vertical", "lockin": "cofer-lockin-vertical", "peg": "cofer-peg-vertical"}
    scenes = []
    for spec in PAYLOAD.get("scenes", []):
        kind = spec.get("kind", "chart")
        if kind in kind_template:
            sc = copy.deepcopy(templates[kind_template[kind]])
            sc["templateId"] = kind_template[kind]
        else:
            sc = {"id": f"chart-{len(scenes)}", "templateId": "cofer-hook-vertical", "elements": [], "chart": spec.get("chart") or {}}
        sc["title"] = spec.get("title") or sc.get("title", "")
        sc["caption"] = spec.get("caption") or sc.get("caption", "")
        sc["durationSec"] = float(spec.get("durationSec") or 6)
        scale = sc["durationSec"] / 3.0
        for el in sc.get("elements", []):
            anim = el.get("animation") or {}
            for k in ("start", "end", "periodSec"):
                if k in anim:
                    anim[k] = anim[k] * scale
        scenes.append(sc)
    return scenes

def main():
    scenes = build_scenes()
    if not scenes:
        raise SystemExit("bespoke payload has no scenes")
    out = Path(sys.argv[2])
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
         "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
         "-b:v", f"{int(PAYLOAD.get('bitrateKbps') or 5500)}k", "-movflags", "+faststart", str(out)],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for scene in scenes:
        frames = max(1, int(round(scene["durationSec"] * FPS)))
        for i in range(frames):
            proc.stdin.write(render_frame(scene, i / FPS).tobytes())
    proc.stdin.close(); proc.wait()
    if proc.returncode != 0 or not out.exists() or out.stat().st_size < 20000:
        raise SystemExit(f"bespoke render failed rc={proc.returncode}")
    print("bespoke mp4 bytes:", out.stat().st_size)

if __name__ == "__main__":
    main()
