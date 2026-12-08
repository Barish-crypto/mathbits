/**
 * Delegates actual media production to C:/Project/video — never fakes MP4 success.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const VIDEO_SERVER_ROOT = path.resolve(
  "C:/Project/video/server"
);

export const M4_PRODUCER_SCRIPT = path.join(
  VIDEO_SERVER_ROOT,
  "scripts",
  "m4-educational-merge-sort.mts"
);

export interface RenderDelegateResult {
  ok: boolean;
  exit_code: number | null;
  stdout: string;
  stderr: string;
  output_dir: string | null;
  qc_path: string | null;
  final_mp4: string | null;
  mode: "real_local_render";
}

function findLatestM4JobDir(): string | null {
  const root = path.join(VIDEO_SERVER_ROOT, "outputs", "m4");
  if (!fs.existsSync(root)) return null;
  const dirs = fs
    .readdirSync(root)
    .map((n) => path.join(root, n))
    .filter((p) => fs.statSync(p).isDirectory())
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return dirs[0] || null;
}

export function runEducationalMergeSortProducer(
  opts?: { timeoutMs?: number }
): Promise<RenderDelegateResult> {
  const timeoutMs = opts?.timeoutMs ?? 900_000;
  if (!fs.existsSync(M4_PRODUCER_SCRIPT)) {
    return Promise.resolve({
      ok: false,
      exit_code: null,
      stdout: "",
      stderr: `Producer script missing: ${M4_PRODUCER_SCRIPT}`,
      output_dir: null,
      qc_path: null,
      final_mp4: null,
      mode: "real_local_render",
    });
  }

  return new Promise((resolve) => {
    const child = spawn(
      process.platform === "win32" ? "npx.cmd" : "npx",
      ["tsx", M4_PRODUCER_SCRIPT],
      {
        cwd: VIDEO_SERVER_ROOT,
        env: { ...process.env },
        shell: false,
      }
    );
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      resolve({
        ok: false,
        exit_code: null,
        stdout,
        stderr: stderr + "\nTIMEOUT",
        output_dir: null,
        qc_path: null,
        final_mp4: null,
        mode: "real_local_render",
      });
    }, timeoutMs);

    child.stdout.on("data", (d) => {
      stdout += String(d);
    });
    child.stderr.on("data", (d) => {
      stderr += String(d);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const outDir = findLatestM4JobDir();
      const qc_path = outDir ? path.join(outDir, "qc_report.json") : null;
      const final_mp4 = outDir ? path.join(outDir, "final.mp4") : null;
      const mp4Ok = !!(final_mp4 && fs.existsSync(final_mp4) && fs.statSync(final_mp4).size > 50_000);
      resolve({
        ok: code === 0 && mp4Ok,
        exit_code: code,
        stdout,
        stderr,
        output_dir: outDir,
        qc_path: qc_path && fs.existsSync(qc_path) ? qc_path : null,
        final_mp4: mp4Ok ? final_mp4 : null,
        mode: "real_local_render",
      });
    });
  });
}
