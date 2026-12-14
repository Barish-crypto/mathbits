#!/usr/bin/env python3
"""Config-first short-video renderer.

Usage:
  python render_short.py --config configs/light_speed_8s.json --out out.mp4

Edit the JSON config for text/duration/scenes; do not edit this renderer.
"""

import argparse
import json
import math
import os
import subprocess

from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
FONT_R = "C:/Windows/Fonts/segoeui.ttf"
FONT_B = "C:/Windows/Fonts/segoeuib.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def bg(cfg):
    img = Image.new("RGB", (W, H), tuple(cfg.get("bg", [7, 17, 31])))
    d = ImageDraw.Draw(img)
    top = tuple(cfg.get("bg_top", [8, 22, 44]))
    bottom = tuple(cfg.get("bg_bottom", [4, 9, 19]))
    for y in range(0, H, 8):
        p = y / H
        c = tuple(int(top[i] * (1 - p) + bottom[i] * p) for i in range(3))
        d.rectangle([0, y, W, y + 8], fill=c)
    for x in range(0, W, 120):
        d.line([(x, 0), (x, H)], fill=(18, 42, 66), width=2)
    for y in range(0, H, 120):
        d.line([(0, y), (W, y)], fill=(18, 42, 66), width=2)
    return img


def center_text(d, y, text, fnt, fill, spacing=10, anchor="mm"):
    d.multiline_text(
        (W / 2, y),
        text,
        font=fnt,
        fill=fill,
        anchor=anchor,
        align="center",
        spacing=spacing,
    )


def draw_globe(d, cx, cy, r, t, scene_start):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(56, 224, 255), width=10)
    d.arc([cx - r + 20, cy - r + 20, cx + r - 20, cy + r - 20], 200, 340, fill=(255, 209, 102), width=6)
    ang = math.radians((t - scene_start) * 220)
    dx = int(cx + math.cos(ang) * (r - 30))
    dy = int(cy + math.sin(ang) * (r - 30))
    d.ellipse([dx - 16, dy - 16, dx + 16, dy + 16], fill=(255, 209, 102))


def draw_ruler(d):
    y = 1320
    d.rectangle([180, y, 900, y + 34], fill=(20, 44, 70), outline=(56, 224, 255), width=5)
    for x in range(220, 880, 60):
        h = 34 if (x // 60) % 5 == 0 else 18
        d.line([(x, y), (x, y + h)], fill=(56, 224, 255), width=5)


def draw_gps(d):
    d.rounded_rectangle([300, 420, 780, 760], radius=34, fill=(13, 34, 58), outline=(56, 224, 255), width=6)
    d.text((W / 2, 520), "GPS", font=font(FONT_B, 118), fill=(56, 224, 255), anchor="mm")
    d.text((W / 2, 690), "tín hiệu ánh sáng", font=font(FONT_R, 46), fill=(210, 228, 245), anchor="mm")


def draw_moon(d):
    d.ellipse([170, 650, 520, 1000], outline=(56, 224, 255), width=10)
    d.text((345, 825), "Trái Đất", font=font(FONT_B, 54), fill=(235, 244, 255), anchor="mm")
    d.ellipse([820, 700, 960, 840], outline=(255, 209, 102), width=10)
    d.text((890, 1120), "Mặt Trăng", font=font(FONT_B, 52), fill=(255, 209, 102), anchor="mm")
    d.line([(540, 825), (820, 770)], fill=(180, 220, 255), width=6)


def draw_scene(img, scene, t, scene_start, cfg):
    d = ImageDraw.Draw(img)
    typ = scene.get("type", "text")
    accent = tuple(cfg.get("accent", [56, 224, 255]))
    yellow = tuple(cfg.get("yellow", [255, 209, 102]))
    soft = tuple(cfg.get("soft", [210, 228, 245]))
    white = (235, 244, 255)

    label = scene.get("label")
    if label:
        d.text((90, 235), label.upper(), font=font(FONT_B, 38), fill=accent)

    if typ == "hook":
        center_text(d, 420, scene.get("title", ""), font(FONT_R, 76), white)
        center_text(d, 560, scene.get("highlight", ""), fnt=font(FONT_B, 104), fill=accent, spacing=8)
        center_text(d, 735, scene.get("sub", ""), font(FONT_R, 72), yellow)
        center_text(d, 900, scene.get("note", ""), fnt=font(FONT_B, 58), fill=(180, 220, 240))

    elif typ == "equation":
        center_text(d, 350, scene.get("title", ""), font(FONT_R, 62), white)
        center_text(d, 465, scene.get("value", ""), fnt=font(FONT_B, 104), fill=accent, spacing=6)
        visual = scene.get("visual")
        if visual == "globe":
            draw_globe(d, W // 2, 900, 240, t, scene_start)
        elif visual == "none":
            pass
        center_text(d, 1240, scene.get("caption", ""), font(FONT_R, 52), soft)
        center_text(d, 1350, scene.get("result", ""), fnt=font(FONT_B, 104), fill=accent, spacing=6)
        center_text(d, 1480, scene.get("sub", ""), font(FONT_R, 52), yellow)

    elif typ == "text":
        center_text(d, 400, scene.get("title", ""), fnt=font(FONT_B, 82), fill=white, spacing=8)
        y = 650
        for line in scene.get("lines", []):
            center_text(d, y, line, font(FONT_R, 58), soft)
            y += 95
        visual = scene.get("visual")
        if visual == "ruler":
            draw_ruler(d)
        elif visual == "gps":
            draw_gps(d)
        elif visual == "moon":
            draw_moon(d)
        center_text(d, 1470, scene.get("note", ""), font(FONT_R, 48), (190, 210, 230))

    elif typ == "cta":
        d.rectangle([90, 300, 990, 324], fill=accent)
        center_text(d, 520, scene.get("title", "Lưu lại"), fnt=font(FONT_B, 120), fill=white, spacing=8)
        center_text(d, 730, scene.get("sub", "và theo dõi MathBits"), fnt=font(FONT_B, 82), fill=accent, spacing=8)
        center_text(d, 980, scene.get("note", ""), font(FONT_R, 54), soft)
        d.arc([430, 1320, 650, 1540], 200, 520, fill=accent, width=14)
        d.ellipse([510, 1380, 570, 1440], fill=yellow)


def progress(d, t, duration):
    y = H - 110
    d.rectangle([80, y, W - 80, y + 10], fill=(28, 52, 78))
    p = max(0.0, min(1.0, t / duration))
    d.rectangle([80, y, 80 + int((W - 160) * p), y + 10], fill=(56, 224, 255))


def frame(i, cfg, scenes):
    t = i / cfg["fps"]
    img = bg(cfg)
    d = ImageDraw.Draw(img)
    d.text((80, 92), cfg.get("header_brand", "MATHBITS"), font=font(FONT_B, 42), fill=(96, 226, 255))
    meta = cfg.get("header_meta") or f'{cfg["duration"]}s'
    d.text((W - 80, 94), meta, font=font(FONT_R, 34), fill=(135, 155, 175), anchor="ra")

    active = scenes[-1]
    for s in scenes:
        if s["start"] <= t < s["end"]:
            active = s
            break
    draw_scene(img, active, t, active["start"], cfg)
    progress(d, t, cfg["duration"])
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--crf", type=int, default=23)
    args = ap.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    scenes = sorted(cfg["scenes"], key=lambda s: s["start"])
    duration = cfg.get("duration", scenes[-1]["end"])
    fps = cfg.get("fps", 30)
    n = int(duration * fps)

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-s", f"{W}x{H}",
        "-pix_fmt", "rgb24", "-r", str(fps), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", str(args.crf),
        "-pix_fmt", "yuv420p", args.out,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        proc.stdin.write(frame(i, cfg, scenes).tobytes())
    proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise SystemExit(f"ffmpeg failed: {proc.returncode}")
    print("wrote", args.out, "frames", n, "duration", duration)


if __name__ == "__main__":
    main()
