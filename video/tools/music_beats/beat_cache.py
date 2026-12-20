#!/usr/bin/env python3
"""Offline beat-cache sidecar for MathBits music library (lane 9).

librosa is too slow to run inside the render path on a shared-CPU VM, so
beat grids are precomputed once per track and cached as JSON next to the
music catalog. The server renderer only reads the cache (zero runtime
dependency); musicMotionSync falls back to RMS peaks when no cache entry
exists.

Usage:
  python beat_cache.py [--music-dir DIR] [--out beats.json] [--limit N]
Requires: librosa (workspace venv: ~/workspace/tools/python-venv)
"""
import argparse
import json
import os
import sys
import warnings

warnings.filterwarnings("ignore")


def analyze(path: str) -> dict:
    import librosa
    import numpy as np

    y, sr = librosa.load(path, sr=22050, mono=True)
    tempo, beats = librosa.beat.beat_track(y=y, sr=sr)
    beat_times = [round(float(t), 3) for t in librosa.frames_to_time(beats, sr=sr)]
    gaps = np.diff(beat_times) if len(beat_times) > 2 else np.array([0.0])
    return {
        "file": os.path.basename(path),
        "tempoBpm": round(float(np.atleast_1d(tempo)[0]), 1),
        "beatTimesSec": beat_times,
        "beatGapMedianSec": round(float(np.median(gaps)), 3),
        "beatGapCv": round(float(np.std(gaps) / np.mean(gaps)), 3) if len(gaps) > 2 else None,
        "durationSec": round(float(len(y) / sr), 2),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--music-dir", default=os.path.join(
        os.path.dirname(__file__), "..", "..", "server", "data", "music"))
    ap.add_argument("--out", default=None)
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    music_dir = os.path.abspath(args.music_dir)
    files = []
    for root, _dirs, names in os.walk(music_dir):
        if os.path.basename(root) == "epidemic":
            continue
        for n in sorted(names):
            if n.lower().endswith((".mp3", ".wav", ".m4a", ".ogg")):
                files.append(os.path.join(root, n))
    # De-dupe identical basenames (root aliases of pixabay/ copies).
    seen, unique = set(), []
    for f in files:
        key = os.path.basename(f).lower().replace("pixabay_epic_", "pixabay_")
        stem = key.rsplit("_", 1)[-1]
        dedupe = stem if stem[:-4].isdigit() else key
        if dedupe in seen:
            continue
        seen.add(dedupe)
        unique.append(f)
    if args.limit:
        unique = unique[: args.limit]

    tracks = []
    for f in unique:
        print(f"analyzing {os.path.basename(f)}", file=sys.stderr)
        tracks.append(analyze(f))

    out = args.out or os.path.join(music_dir, "beats.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"generatedBy": "tools/music_beats/beat_cache.py (librosa)",
                   "tracks": tracks}, fh, indent=2)
    print(f"wrote {out} ({len(tracks)} tracks)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
