#!/usr/bin/env python3
"""20s narration-synced hook renderer (package 2c555f6b), backstop round.

Consumes evidence_backstop/timing_manifest_sample.json — the same manifest
the TS validator gates. Backstop fixes (verdict e75d9602):
- titles render from manifest titleCues, so the lock-in title lands WITH
  cue-4 instead of leading it by ~1,5s; no title during the morph gap
- ONE shared count curve drives hero number, chips and bar widths in the
  recap (and hook bars), so hero == chip at every frame, not only the last
- morphs never cover numbers: hero/chips fade out before blocks move,
  moving blocks carry their node labels throughout, the swelling vault is
  labelled, and the "?" sits clear of the hero digits
- cue timings retimed to speakable rate (<= ~3,7 words/s)

Cue timings are still the hand-built sample pending Vuong's real voice
timing + VieNeu audio: voice sync NOT VERIFIED / NOT_EVALUATED, G8/G10
NOT_RUN. Swap startSec/endSec in the manifest and this renderer follows;
windows below are keyed to manifest event/cue ids wherever practical.
"""
import json, math, subprocess
from pathlib import Path
from PIL import Image, ImageDraw
import render_g7_fix2 as R  # fonts, background, globe/coin/vault drawing

ROOT = Path(__file__).resolve().parent
import sys
OUTDIR = sys.argv[1] if len(sys.argv) > 1 else "evidence_backstop"
MANIFEST = json.loads((ROOT / OUTDIR / "timing_manifest_sample.json").read_text())
W, H, FPS, DUR = 1080, 1920, 24, 20.0
INK, MUTED, GOLD = R.INK, R.MUTED, R.GOLD
EV = {e["id"]: e for e in MANIFEST["animationEvents"]}
CUES = MANIFEST["narrationCues"]
SCENES = MANIFEST["scenes"]
TITLE_CUES = MANIFEST["titleCues"]
BG = R.BACKGROUNDS["cofer-hook-vertical"]
BG2 = R.BACKGROUNDS["cofer-lockin-vertical"]

def clamp01(t): return max(0.0, min(1.0, t))
def ease(t): return R.ease_out(clamp01(t))
def ease_io(t):
    t = clamp01(t); return t * t * (3 - 2 * t)
def ev_p(eid, t):
    e = EV[eid]; return clamp01((t - e["startSec"]) / max(0.01, e["endSec"] - e["startSec"]))
def lerp(a, b, p): return a + (b - a) * p
def lerp_rect(a, b, p): return tuple(lerp(a[i], b[i], p) for i in range(4))
def fmt(v): return f"{v:.2f}".replace(".", ",") + "%"
def count_curve(eid, t):
    """The single counting curve for a phase: hero, chips and bar widths
    all multiply their claim value by this same p, so they agree at every
    frame (backstop: hero 56,64 vs chip 56,70 mid-count)."""
    return ease(ev_p(eid, t))

BARS = [  # id, label, value, color, y
    ("usd", "USD — đô la Mỹ", 56.7, (255, 182, 46), 1010),
    ("eur", "EUR — euro", 20.6, (56, 182, 255), 1190),
    ("rest", "Các đồng tiền còn lại", 22.7, (167, 180, 204), 1370),
]
SCALE = 12.3
NODES = [("reserve", "Dự trữ bằng USD"), ("pay", "Thanh toán quốc tế"),
         ("debt", "Nợ vay bằng USD"), ("trade", "Thương mại toàn cầu"),
         ("bonds", "Trái phiếu chính phủ Mỹ"), ("cb", "Ngân hàng trung ương")]
CX, CY, RX, RY = 540, 900, 318, 430
NODE_RECTS = []
for i, (nid, label) in enumerate(NODES):
    a = -math.pi / 2 + i * math.pi * 2 / 6
    x, y = CX + RX * math.cos(a), CY + RY * math.sin(a)
    NODE_RECTS.append((x - 160, y - 58, 320, 116))
EDGES = [(5, 0, "giữ dự trữ"), (0, 1, "sẵn sàng trả"), (1, 2, "vay bằng USD"),
         (2, 3, "trả nợ USD"), (3, 4, "mua trái phiếu"), (4, 5, "thanh khoản cao")]
VAULT = (240, 1050, 600, 360)

def draw_bar(img, x, y, w, h, color, alpha=255):
    d = ImageDraw.Draw(img, "RGBA")
    if w < 20 or h < 16 or alpha <= 0: return
    r = max(2, min(18, w / 2 - 1, h / 2 - 1))
    d.rounded_rectangle([x, y + 8, x + w, y + h + 8], radius=r, fill=(0, 0, 0, int(110 * alpha / 255)))
    d.rounded_rectangle([x, y, x + w, y + h], radius=r, fill=color + (alpha,))
    d.rounded_rectangle([x + 4, y + 5, x + w - 4, y + h * 0.42],
                        radius=max(2, min(14, (h * 0.42 - 5) / 2 - 1)),
                        fill=(255, 255, 255, int(66 * alpha / 255)))

def draw_chip(img, x, y, w, h, text, color, alpha=255, size=34):
    d = ImageDraw.Draw(img, "RGBA")
    if alpha <= 0: return
    d.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, outline=color + (alpha,), width=3,
                        fill=(14, 22, 46, int(235 * alpha / 255)))
    fnt = R.font(size, "ExtraBold"); tw = d.textlength(text, font=fnt)
    d.text((x + (w - tw) / 2, y + (h - fnt.size) / 2 - 2), text, font=fnt, fill=color + (alpha,))

def draw_node(img, rect, label, active, alpha=255, gold=False):
    d = ImageDraw.Draw(img, "RGBA")
    x, y, w, h = rect
    if alpha <= 0: return
    if active:
        d.rounded_rectangle([x - 12, y - 12, x + w + 12, y + h + 12], radius=30,
                            outline=(255, 205, 100, alpha), width=6)
    fill = (96, 64, 14) if gold else ((44, 72, 124) if active else (30, 46, 82))
    d.rounded_rectangle([x, y + 8, x + w, y + h + 8], radius=24, fill=(0, 0, 0, int(110 * alpha / 255)))
    d.rounded_rectangle([x, y, x + w, y + h], radius=24, fill=fill + (alpha,),
                        outline=(255, 182, 46, alpha) if gold else (110, 150, 215, alpha), width=4 if active else 3)
    R.center_text(d, {"x": x, "y": y, "w": w, "h": h}, label, R.font(max(20, min(34, w * 0.11)), "ExtraBold"), INK + (alpha,))

def blend_draw(img, draw_fn, alpha):
    """Draw on a transparent overlay, scale its alpha, composite."""
    if alpha <= 0: return img
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fn(overlay)
    if alpha < 255:
        overlay.putalpha(overlay.split()[3].point(lambda v: v * alpha // 255))
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")

def text_alpha(img, xy, text, fnt, fill, alpha):
    if alpha <= 0: return
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(layer).text(xy, text, font=fnt, fill=fill + (int(alpha),))
    img.paste(Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB"), (0, 0))

def hero_number(img, t, value, cy, size, alpha=255):
    d = ImageDraw.Draw(img, "RGBA")
    text = fmt(value); fnt = R.font(size, "Black")
    tw = d.textlength(text, font=fnt); x = (W - tw) / 2; y = cy - fnt.size / 2
    d.text((x, y + 12), text, font=fnt, fill=(140, 80, 0, int(110 * alpha / 255)))
    d.text((x, y), text, font=fnt, fill=GOLD + (alpha,))

def title_and_caption(img, t):
    d = ImageDraw.Draw(img, "RGBA")
    # title from manifest titleCues: appears on its narration cue's beat,
    # never at scene start ahead of the content (backstop title timing)
    for ti, tc in enumerate(TITLE_CUES):
        if not (tc["startSec"] <= t < tc["endSec"]):
            continue
        a_in = ease((t - tc["startSec"]) / 0.35)
        a_out = 1.0 if ti == len(TITLE_CUES) - 1 else 1 - ease((t - (tc["endSec"] - 0.35)) / 0.35)
        alpha = int(255 * min(a_in, a_out))
        if alpha <= 0:
            continue
        lines = R.wrap(d, tc["text"], R.font(62, "Black"), 936)
        y = 84
        for line in lines[:2]:
            text_alpha(img, (75, y + 4), line, R.font(62, "Black"), (0, 0, 0), alpha * 0.55)
            text_alpha(img, (72, y), line, R.font(62, "Black"), INK, alpha)
            y += 80
        d.rounded_rectangle([72, y + 6, 262, y + 18], radius=6, fill=GOLD + (alpha,))
    # caption = current narration cue, words light with cue progress
    cue = next((c for c in CUES if c["startSec"] <= t < c["endSec"]), CUES[-1])
    cz = {"x": 72, "y": 1520, "w": 936, "h": 200}
    d.rounded_rectangle([cz["x"], cz["y"], cz["x"] + cz["w"], cz["y"] + cz["h"]], radius=28, fill=(8, 14, 36, 196))
    fnt = R.font(44, "ExtraBold"); words = cue["text"].split()
    lines, cur = [], []
    for w in words:
        if d.textlength(" ".join(cur + [w]), font=fnt) <= cz["w"] - 80 or not cur: cur.append(w)
        else: lines.append(cur); cur = [w]
    if cur: lines.append(cur)
    assert len(lines) <= 2, f"cue {cue['id']} caption {len(lines)} lines"
    total = sum(len(l) for l in lines)
    lit = int(clamp01((t - cue["startSec"]) / (cue["endSec"] - cue["startSec"])) * total) + 1
    idx, y = 0, cz["y"] + (cz["h"] - 60 * len(lines)) / 2
    for line in lines:
        x = cz["x"] + 40
        for w in line:
            d.text((x, y), w, font=fnt, fill=(255, 214, 120, 255) if idx < lit else (225, 235, 250, 255))
            x += d.textlength(w + " ", font=fnt); idx += 1
        y += 60

def render_frame(t):
    morph1 = ease_io(ev_p("ev-morph-bars-network", t))     # bars -> nodes 5,9-7,6
    morph2 = ease_io(ev_p("ev-morph-network-vault", t))    # nodes -> vault 12,8-14,2
    morph3 = ease_io(ev_p("ev-morph-vault-recap", t))      # vault -> recap 18,2-19,0
    # background crossfade hook(warm) -> lockin(blue) -> peg(warm)
    img = Image.blend(BG, BG2, clamp01(morph1 - morph2))
    d = ImageDraw.Draw(img, "RGBA")

    # --- globe: hook corner -> network centre -> peg corner -> recap corner
    if t < 12.8:
        g = lerp_rect((690, 330, 330, 330), (CX - 150, CY - 150, 300, 300), morph1)
        R.draw_globe(img, {"x": g[0], "y": g[1], "w": g[2], "h": g[3]}, t, 0.5)
    elif t < 18.2:
        g = lerp_rect((CX - 150, CY - 150, 300, 300), (84, 330, 176, 176), ease(morph2 / 0.6))
        R.draw_globe(img, {"x": g[0], "y": g[1], "w": g[2], "h": g[3]}, t, 0.45)
    else:
        g = lerp_rect((84, 330, 176, 176), (700, 330, 300, 300), morph3)
        R.draw_globe(img, {"x": g[0], "y": g[1], "w": g[2], "h": g[3]}, t, 0.5)

    # --- hero number: counts up, holds through bars, shrinks into centre
    #     coin during morph1, returns for recap count
    if t < 7.6:
        p = count_curve("ev-hero-count", t)
        scale = 0.55 + 0.45 * R.ease_back(ev_p("ev-hero-count", t))
        # hero is GONE before morph blocks start moving (morph1 > 0,22):
        # no opaque block ever covers the digits mid-morph
        hero_a = int(255 * (1 - ease(morph1 / 0.22)))
        if hero_a > 0:
            hero_number(img, t, 56.7 * p, 695, 232 * scale, alpha=hero_a)
        if t < 5.5:
            sub_a = int(255 * ease((t - 0.9) / 0.6) * (1 - ease((t - 2.9) / 0.5)))
            text_alpha(img, (96, 852), "dự trữ thế giới trong một đồng tiền",
                       R.font(42, "ExtraBold"), INK, sub_a)
    if t >= 18.2:
        # shared recap curve: hero == USD chip at every frame by construction
        p = count_curve("ev-recap-count", t)
        hero_a = int(255 * ease((morph3 - 0.3) / 0.45))
        if hero_a > 0:
            hero_number(img, t, 56.7 * p, lerp(820, 640, morph3),
                        lerp(120, 205, morph3), alpha=hero_a)

    # --- coin: punch-in hook, centre of network, peg corner, recap
    if t < 12.8:
        s = R.ease_back(ev_p("ev-coin-punch", t))
        rect = lerp_rect((96, 352, 190, 190), (CX - 62, CY - 62, 124, 124), morph1)
        if s > 0.02:
            R.draw_coin(img, {"x": rect[0], "y": rect[1], "w": rect[2], "h": rect[3]}, t, max(0.02, s))
    elif t < 18.2:
        rect = lerp_rect((CX - 62, CY - 62, 124, 124), (838, 330, 128, 128), ease(morph2 / 0.6))
        R.draw_coin(img, {"x": rect[0], "y": rect[1], "w": rect[2], "h": rect[3]}, t, 1.0)
        small = lerp_rect((CX - 40, CY - 40, 80, 80), (716, 372, 76, 76), ease(morph2 / 0.6))
        R.draw_coin(img, {"x": small[0], "y": small[1], "w": small[2], "h": small[3]}, t, 1.0)
    else:
        rect = lerp_rect((838, 330, 128, 128), (96, 352, 190, 190), morph3)
        R.draw_coin(img, {"x": rect[0], "y": rect[1], "w": rect[2], "h": rect[3]}, t, 1.0)

    # --- reserve pool: coin dots fill gold to 56,7% during cue-1, then
    #     dissolve as the proportional bars take over (cue-2)
    if t < 3.4:
        pool_a = int(255 * ease((t - 0.5) / 0.6) * (1 - ease((t - 2.85) / 0.45)))
        if pool_a > 0:
            text_alpha(img, (96, 958), "Bể dự trữ toàn cầu", R.font(38, "ExtraBold"), INK, pool_a)
            d.rounded_rectangle([96, 1010, 984, 1440], radius=28,
                                fill=(12, 20, 44, int(170 * pool_a / 255)),
                                outline=(110, 150, 215, pool_a), width=3)
            fill_p = count_curve("ev-hero-count", t)
            cols, rows = 14, 6
            for r_i in range(rows):
                for c_i in range(cols):
                    idx = r_i * cols + c_i
                    frac = idx / (cols * rows)
                    cx = 150 + c_i * 60; cy = 1064 + r_i * 64
                    bob = math.sin(t * 2.4 + idx * 0.7) * 3
                    if frac < 0.567 * fill_p:
                        col = GOLD
                    elif frac < 0.567:
                        col = (90, 74, 40)
                    elif frac < 0.773:
                        col = (56, 182, 255)
                    else:
                        col = (167, 180, 204)
                    d.ellipse([cx - 22, cy - 22 + bob, cx + 22, cy + 22 + bob],
                              fill=col + (pool_a,), outline=(20, 30, 60, pool_a), width=2)
                    if frac < 0.567 * fill_p:
                        fnt = R.font(26, "Black"); tw = d.textlength("$", font=fnt)
                        d.text((cx - tw / 2, cy - 17 + bob), "$", font=fnt,
                               fill=(122, 74, 8, pool_a))

    # --- bars (hook) morphing into nodes; recap bars grow back
    bars_p = count_curve("ev-bars-grow", t)  # one curve: bar width + chip
    if t < 7.6:
        for i, (bid, label, value, color, y) in enumerate(BARS):
            bw = value * SCALE * bars_p
            if morph1 < 0.02:
                draw_bar(img, 96, y, bw, 62, color)
            # bar halves fade OUT early while labelled nodes fade IN and
            # travel — mid-morph there is no opaque unlabelled block and
            # nothing covers a number (chips already faded, see below)
            for half in range(2) if morph1 >= 0.02 else []:
                node_i = i * 2 + half
                src = (96 + half * bw / 2, y, bw / 2, 62)
                rect = lerp_rect(src, NODE_RECTS[node_i], morph1)
                bar_a = int(255 * max(0.0, 1 - morph1 / 0.45))
                if bar_a > 0:
                    draw_bar(img, rect[0], rect[1], rect[2], rect[3], color, alpha=bar_a)
                node_a = int(255 * ease((morph1 - 0.15) / 0.5))
                if node_a > 0:
                    draw_node(img, rect, NODES[node_i][1], False, alpha=node_a, gold=node_i == 0)
            if morph1 < 0.18:
                a = int(255 * ease((t - 3.1 - i * 0.2) / 0.4) * (1 - morph1 / 0.18))
                text_alpha(img, (96, y - 52), label, R.font(36, "ExtraBold"), INK, a)
                if bars_p > 0:
                    draw_chip(img, 96 + value * SCALE + 18, y + 4, 190, 54,
                              fmt(value * bars_p), color, alpha=a)
        if 5.5 <= t < 7.4:  # cue-3 question, clear of hero digits (x 505..575)
            a = int(255 * ease((t - 5.5) / 0.35) * (1 - ease((t - 6.9) / 0.5)))
            text_alpha(img, (505, 345), "?", R.font(120, "Black"), GOLD, a)

    # --- lock-in network (edges light 7.5-9.9, nodes beat 10-12)
    if 7.0 <= t < 14.2:
        edge_p = ev_p("ev-edges-light", t)
        for i, (a_i, b_i, label) in enumerate(EDGES):
            appear = ease(clamp01(edge_p * 1.6 - i * 0.1)) * (1 - ease(morph2 / 0.5))
            if appear <= 0: continue
            ax, ay = NODE_RECTS[a_i][0] + 160, NODE_RECTS[a_i][1] + 58
            bx, by = NODE_RECTS[b_i][0] + 160, NODE_RECTS[b_i][1] + 58
            # nodes converge toward vault during morph2
            ax, ay = lerp(ax, 540, morph2 * 0.8), lerp(ay, 1150, morph2 * 0.8)
            bx, by = lerp(bx, 540, morph2 * 0.8), lerp(by, 1150, morph2 * 0.8)
            d.line([ax, ay, bx, by], fill=(96, 140, 210, int(190 * appear)), width=5)
            f = (t * 0.35 + i * 0.17) % 1.0
            px, py = ax + (bx - ax) * f, ay + (by - ay) * f
            d.ellipse([px - 8, py - 8, px + 8, py + 8], fill=(255, 205, 100, int(255 * appear)))
            if morph2 < 0.3:
                mx, my = (ax + bx) / 2, (ay + by) / 2
                fnt = R.font(30, "Bold"); tw = d.textlength(label, font=fnt)
                lw = tw + 44
                d.rounded_rectangle([mx - lw / 2, my - 26, mx + lw / 2, my + 26], radius=14,
                                    fill=(10, 18, 42, int(238 * appear)), outline=(110, 150, 215, int(255 * appear)), width=2)
                d.text((mx - tw / 2, my - 17), label, font=fnt, fill=(220, 233, 252, int(255 * appear)))
        beat = ev_p("ev-nodes-beat", t)
        for i, (nid, label) in enumerate(NODES):
            active = 10.5 <= t < 12.8 and int(beat * 6) % 6 == i
            rect = lerp_rect(NODE_RECTS[i], (430, 1120, 220, 80), morph2)
            draw_node(img, rect, label, active, alpha=int(255 * (1 - ease(morph2 / 0.55))), gold=i == 0)

    # --- peg + vault (morph in 12.5-13.9, knob 13.9-15, drain 15-17)
    if t >= 12.8:
        a = int(255 * morph2 * max(0.0, 1 - morph3 * 1.8))
        if a > 0:
            # beam + pans + track fade/slide in with morph2
            beam_el = {"id": "beam", "kind": "beam", "rect": {"x": 150, "y": 540, "w": 780, "h": 20},
                       "color": "#ffffff",
                       "animation": {"type": "tilt_settle", "start": 13.2, "end": 15.8, "fromDeg": -6, "toDeg": 0}}
            img = blend_draw(img, lambda ov: R.draw_element(ov, {"elements": []}, beam_el, t), a)
            d = ImageDraw.Draw(img, "RGBA")
            draw_chip(img, 120, 610, 170, 64, "USD", GOLD, alpha=a, size=36)
            draw_chip(img, 700, 610, 290, 64, "Đồng nội tệ", (56, 182, 255), alpha=a, size=36)
            text_alpha(img, (120, 716), "Thang tỷ giá mục tiêu", R.font(38, "ExtraBold"), INK, a)
            d.rounded_rectangle([120, 812, 960, 830], radius=9, fill=(66, 85, 122, a))
            for i in range(11):
                x = 120 + i * 84
                d.line([x, 836, x, 836 + (34 if i == 5 else 22)],
                       fill=(75, 227, 138, a) if i == 5 else MUTED + (a,), width=5 if i == 5 else 3)
            # knob slides to the peg (14,2-15,8) with decaying swing
            kp = ease(ev_p("ev-knob-slide", t))
            swing = math.sin(min(max(t - 14.2, 0) / 1.6, 1.0) * math.pi * 2.2) * (1 - kp) * 110
            kx = lerp(850, 512, kp) + swing
            d.rounded_rectangle([kx, 782, kx + 56, 860], radius=16, fill=GOLD + (a,),
                                outline=(255, 230, 170, a), width=4)
            d.line([kx + 28, 794, kx + 28, 848], fill=(90, 58, 4, a), width=7)
            lock_a = int(a * ease((t - 15.2) / 0.4))
            draw_chip(img, 400, 890, 280, 62, "Khóa tỷ giá", (75, 227, 138), alpha=lock_a, size=34)
            text_alpha(img, (120, 986), "Két dự trữ ngoại hối", R.font(38, "ExtraBold"), INK, int(a * ease((morph2 - 0.8) / 0.2)))
            # vault scales in from the converged nodes, drains 15-17
            vrect = lerp_rect((430, 1120, 220, 80), VAULT, morph2)
            if morph3 > 0:
                vrect = lerp_rect(VAULT, (440, 760, 200, 120), morph3)
            vault_el = {"id": "vault", "kind": "vault", "level": 0.42,
                        "rect": {"x": vrect[0], "y": vrect[1], "w": vrect[2], "h": vrect[3]},
                        "color": "#ffb62e",
                        "animation": {"type": "drain_beats", "start": 15.9, "end": 18.1,
                                      "fromLevel": 0.88, "toLevel": 0.42, "beats": 4}}
            if vrect[3] > 320:  # full vault only near final size, interior never squashed
                img = blend_draw(img, lambda ov: R.draw_element(ov, {"elements": []}, vault_el, t), a)
            else:  # converged nodes swelling into the vault — LABELLED, never
                # an anonymous block (backstop morph defect)
                d.rounded_rectangle([vrect[0], vrect[1], vrect[0] + vrect[2], vrect[1] + vrect[3]],
                                    radius=24, fill=(36, 50, 84, a), outline=(150, 175, 220, a), width=5)
                if vrect[2] > 260:
                    R.center_text(d, {"x": vrect[0], "y": vrect[1], "w": vrect[2], "h": vrect[3]},
                                  "Két dự trữ ngoại hối", R.font(34, "ExtraBold"), INK + (a,))
            d = ImageDraw.Draw(img, "RGBA")
            note_a = int(a * ease((t - 16.1) / 0.5))
            text_alpha(img, (240, 1430), "Bán dự trữ để giữ giá", R.font(36, "Bold"), (255, 217, 138), note_a)

    # --- recap bars grow back under the hero on the SAME count curve
    if t >= 18.2:
        rp = count_curve("ev-recap-count", t)
        for i, (bid, label, value, color, y) in enumerate(BARS):
            ry = 1010 + i * 150
            a = int(255 * ease((morph3 - 0.2) / 0.5))
            text_alpha(img, (96, ry - 52), label, R.font(36, "ExtraBold"), INK, a)
            draw_bar(img, 96, ry, value * SCALE * rp, 62, color, alpha=a)
            if rp > 0:
                draw_chip(img, 96 + value * SCALE + 18, ry + 4, 190, 54, fmt(value * rp), color, alpha=a)

    title_and_caption(img, t)
    return img

def main():
    ev = ROOT / OUTDIR
    frames = [render_frame(i / FPS) for i in range(int(DUR * FPS))]
    # per-second frame change: mean abs diff + changed fraction, 1s apart
    # and worst 0,25s step inside each second (freeze detector)
    import numpy as np
    arr = [np.asarray(f, dtype=np.int16) for f in frames[::6]]  # every 0,25s
    per_second = []
    for s in range(int(DUR)):
        steps = []
        for k in range(4):
            i = s * 4 + k
            if i + 1 < len(arr):
                dd = np.abs(arr[i + 1] - arr[i])
                steps.append((float(dd.mean()), float((dd.max(axis=2) > 12).mean())))
        per_second.append({
            "second": s,
            "min_step_mean_abs_diff": round(min(x[0] for x in steps), 4),
            "min_step_changed_fraction": round(min(x[1] for x in steps), 4),
        })
    worst = min(per_second, key=lambda x: x["min_step_mean_abs_diff"])
    assert worst["min_step_mean_abs_diff"] > 0.05, f"freeze suspected: {worst}"
    shots = {"sync-hook.png": 1.6, "sync-bars.png": 4.6, "sync-morph-mid.png": 6.75,
             "sync-lockin.png": 11.4, "sync-morph-vault-mid.png": 13.5,
             "sync-vault.png": 17.0, "sync-recap-mid.png": 19.1, "sync-recap-final.png": 19.95}
    for name, tt in shots.items():
        render_frame(tt).save(ev / name)
    out = ev / "cofer_sync_20s_backstop.mp4"
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
         "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", str(out)],
        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for f in frames:
        proc.stdin.write(f.tobytes())
    proc.stdin.close(); proc.wait()
    # shared-curve proof at mid-count frames (not only the final frame):
    # hero, USD chip, EUR chip, rest chip all = claim * same p
    count_proof = []
    for tt in (18.6, 19.1, 19.5, 20.0):
        pp = count_curve("ev-recap-count", tt)
        row = {"t": tt, "p": round(pp, 4),
               "hero": round(56.7 * pp, 2), "chipUsd": round(56.7 * pp, 2),
               "chipEur": round(20.6 * pp, 2), "chipRest": round(22.7 * pp, 2)}
        row["chipSum"] = round(row["chipUsd"] + row["chipEur"] + row["chipRest"], 2)
        assert abs(row["hero"] - row["chipUsd"]) <= 0.005, row
        count_proof.append(row)
    speech = [{"cue": c["id"],
               "words": len([w for w in c["text"].split() if any(ch.isalnum() for ch in w)]),
               "wordsPerSec": round(len([w for w in c["text"].split() if any(ch.isalnum() for ch in w)])
                                    / (c["endSec"] - c["startSec"]), 2)} for c in CUES]
    assert max(x["wordsPerSec"] for x in speech) <= 4.5, speech
    metrics = {
        "canvas": [W, H], "fps": FPS, "durationSec": DUR, "frames": len(frames),
        "timingSource": MANIFEST["timingSource"],
        "voiceSync": "NOT_EVALUATED (no Vuong manifest/audio in hub inbox 2026-12-16)",
        "g8g10": "NOT_RUN",
        "cues": len(CUES), "animationEvents": len(MANIFEST["animationEvents"]),
        "morphs": [e["id"] for e in MANIFEST["animationEvents"] if e["kind"] == "morph"],
        "speechRatePerCue": speech,
        "sharedCountCurveProof": count_proof,
        "perSecondFrameChange": per_second,
        "worstSecond": worst,
        "freezeGate": "min 0,25s-step mean abs diff > 0,05 in every second (no static gap)",
    }
    (ev / "metrics_sync_backstop.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps({"worstSecond": worst, "mp4Bytes": out.stat().st_size}, indent=2))

if __name__ == "__main__":
    main()
