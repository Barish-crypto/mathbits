import { platform, homedir } from "node:os";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

function findWingetFFmpegBinary(name: "ffmpeg.exe" | "ffprobe.exe"): string | undefined {
  const base = path.join(
    process.env.LOCALAPPDATA || path.join(homedir(), "AppData", "Local"),
    "Microsoft",
    "WinGet",
    "Packages"
  );
  if (!existsSync(base)) return undefined;
  try {
    for (const entry of readdirSync(base)) {
      if (!entry.toLowerCase().includes("ffmpeg")) continue;
      const candidate = path.join(base, entry);
      // Typical layout: <pkg>/ffmpeg-*-full_build/bin/ffmpeg.exe
      const binGuesses = [
        path.join(candidate, "ffmpeg-9.1-full_build", "bin", name),
        path.join(candidate, "bin", name),
      ];
      for (const guess of binGuesses) {
        if (existsSync(guess)) return guess;
      }
      // Shallow scan one level of version folders
      try {
        for (const child of readdirSync(candidate)) {
          const nested = path.join(candidate, child, "bin", name);
          if (existsSync(nested)) return nested;
        }
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore discovery failures
  }
  return undefined;
}

export function getFFmpegCommand(): string {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  if (platform() === "win32") {
    const discovered = findWingetFFmpegBinary("ffmpeg.exe");
    if (discovered) return discovered;
    return "ffmpeg.exe";
  }
  return "ffmpeg";
}

export function getFFprobeCommand(): string {
  if (process.env.FFPROBE_PATH && existsSync(process.env.FFPROBE_PATH)) {
    return process.env.FFPROBE_PATH;
  }
  if (platform() === "win32") {
    const discovered = findWingetFFmpegBinary("ffprobe.exe");
    if (discovered) return discovered;
    return "ffprobe.exe";
  }
  return "ffprobe";
}

export function normalizePath(p: string): string {
  if (platform() === "win32") {
    return p.replace(/\//g, "\\");
  }
  return p;
}
