/**
 * M16: spawn-based execFile that registers PIDs for cancel/shutdown kill.
 */
import { spawn } from "node:child_process";
import { AsyncLocalStorage } from "node:async_hooks";
import { registerChild } from "./childProcessRegistry.js";

export type TrackedExecResult = { stdout: string; stderr: string };

const scopeStore = new AsyncLocalStorage<string>();

export function runWithProcessScope<T>(scope: string, fn: () => Promise<T>): Promise<T> {
  return scopeStore.run(scope, fn);
}

export function currentProcessScope(): string | undefined {
  return scopeStore.getStore();
}

export function abortError(message = "Operation aborted"): Error {
  const e = new Error(message);
  e.name = "AbortError";
  (e as NodeJS.ErrnoException).code = "ABORT_ERR";
  return e;
}

export function trackedExecFile(
  file: string,
  args: string[],
  opts?: { timeout?: number; maxBuffer?: number; scope?: string; signal?: AbortSignal }
): Promise<TrackedExecResult> {
  const scope = opts?.scope ?? scopeStore.getStore();
  const timeout = opts?.timeout;
  const maxBuffer = opts?.maxBuffer ?? 16 * 1024 * 1024;

  return new Promise((resolve, reject) => {
    if (opts?.signal?.aborted) {
      reject(abortError(`Aborted before spawn: ${file}`));
      return;
    }
    const child = spawn(file, args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (scope) registerChild(scope, child);

    let stdout = "";
    let stderr = "";
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    let stdoutLen = 0;
    let stderrLen = 0;

    const onAbort = () => {
      try { child.kill("SIGTERM"); } catch { /* ignore */ }
      // ffmpeg/python con có thể bỏ qua SIGTERM lúc ghi file: ép SIGKILL
      // sau ân hạn ngắn để cancel/timeout không treo job.
      const killTimer = setTimeout(() => {
        try { child.kill("SIGKILL"); } catch { /* ignore */ }
      }, 3000);
      killTimer.unref?.();
      finish(abortError(`Aborted: ${file}`));
    };
    opts?.signal?.addEventListener("abort", onAbort, { once: true });

    const finish = (err?: Error, code?: number | null) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      opts?.signal?.removeEventListener("abort", onAbort);
      if (err) {
        reject(err);
        return;
      }
      if (code && code !== 0) {
        const e = new Error(`Command failed: ${file} ${args.join(" ")}\n${stderr || stdout}`);
        (e as NodeJS.ErrnoException).code = String(code);
        reject(e);
        return;
      }
      resolve({ stdout, stderr });
    };

    if (timeout && timeout > 0) {
      timer = setTimeout(() => {
        try {
          child.kill("SIGTERM");
        } catch {
          /* ignore */
        }
        // Giữ đuôi stderr/stdout trong lỗi timeout: ffmpeg/python bị
        // giết vì timeout mà mất stderr thì job chỉ còn "timed out"
        // trống, không chẩn đoán được render chậm ở đâu.
        const tail = String(stderr || stdout).trim().split("\n").slice(-12).join("\n");
        const e = new Error(
          `Command timed out after ${timeout}ms: ${file}` + (tail ? `\n${tail}` : "")
        );
        (e as NodeJS.ErrnoException).code = "ETIMEDOUT";
        (e as { stderr?: string; stdout?: string }).stderr = stderr;
        (e as { stderr?: string; stdout?: string }).stdout = stdout;
        finish(e);
      }, timeout);
    }

    child.stdout?.on("data", (chunk: Buffer | string) => {
      const s = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      stdoutLen += s.length;
      if (stdoutLen <= maxBuffer) stdout += s;
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      const s = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      stderrLen += s.length;
      if (stderrLen <= maxBuffer) stderr += s;
    });

    child.on("error", (err) => finish(err));
    child.on("close", (code) => finish(undefined, code));
  });
}
