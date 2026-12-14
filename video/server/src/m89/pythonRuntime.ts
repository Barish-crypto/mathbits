/**
 * Deterministic Python interpreter resolution for M8.9 test helpers.
 *
 * `python` is not a reliable alias across environments (on this machine it points
 * at an interpreter without numpy/Pillow), while `python3` has the scientific
 * stack. Resolution order:
 *   1. $P1_PYTHON (explicit operator/CI override)
 *   2. `python3` if it can import numpy + Pillow
 *   3. `python` if it can import numpy + Pillow
 *   4. fall back to `python3` so the failure message names the real attempt
 *
 * No packages are installed and no system-wide Python configuration is changed.
 */
import { spawnSync } from "node:child_process";

const PROBE = [
  "import sys",
  "print(sys.version.split()[0])",
  "import numpy",
  "import PIL",
  "print('numpy', numpy.__version__)",
  "print('pillow', PIL.__version__)",
].join("; ");

export interface PythonRuntimeInfo {
  interpreter: string;
  source: "P1_PYTHON" | "python3" | "python" | "fallback";
  version: string;
  numpy: string | null;
  pillow: string | null;
}

function probe(interpreter: string): { ok: boolean; version?: string; numpy?: string | null; pillow?: string | null; stderr?: string } {
  const result = spawnSync(interpreter, ["-c", PROBE], { encoding: "utf8", timeout: 20_000 });
  if (result.status !== 0) {
    return { ok: false, stderr: result.stderr?.trim() || `exit ${result.status}` };
  }
  const lines = (result.stdout ?? "").trim().split("\n");
  return {
    ok: true,
    version: lines[0],
    numpy: lines.find((l) => l.startsWith("numpy "))?.split(" ")[1] ?? null,
    pillow: lines.find((l) => l.startsWith("pillow "))?.split(" ")[1] ?? null,
  };
}

export function resolvePythonInterpreter(): string {
  const explicit = process.env.P1_PYTHON?.trim();
  const candidates = explicit ? [explicit] : ["python3", "python"];
  for (const candidate of candidates) {
    if (probe(candidate).ok) return candidate;
  }
  return candidates[0]!;
}

let cachedRuntime: PythonRuntimeInfo | null = null;

export function resolvePythonRuntime(): PythonRuntimeInfo {
  if (cachedRuntime) return cachedRuntime;
  cachedRuntime = resolvePythonRuntimeUncached();
  return cachedRuntime;
}

function resolvePythonRuntimeUncached(): PythonRuntimeInfo {
  const explicit = process.env.P1_PYTHON?.trim();
  const candidates = explicit ? [explicit] : ["python3", "python"];
  const sources = explicit ? (["P1_PYTHON"] as const) : (["python3", "python"] as const);
  for (let i = 0; i < candidates.length; i++) {
    const info = probe(candidates[i]!);
    if (info.ok) {
      return {
        interpreter: candidates[i]!,
        source: sources[i]!,
        version: info.version ?? "unknown",
        numpy: info.numpy ?? null,
        pillow: info.pillow ?? null,
      };
    }
  }
  return {
    interpreter: candidates[0]!,
    source: "fallback",
    version: "unknown",
    numpy: null,
    pillow: null,
  };
}

/**
 * For tests that genuinely need the Python scientific stack (numpy + Pillow,
 * e.g. viralMotionRenderer.py / viralVisualAtoms.py): returns an explicit
 * skip reason when no interpreter provides it (typical CI image), or null
 * when the stack is available and the test must run for real. Tests should
 * `return t.skip(reason)` instead of failing on a missing environment
 * dependency — and must not skip when this returns null.
 */
export function pythonNumpySkipReason(): string | null {
  const info = resolvePythonRuntime();
  if (info.numpy && info.pillow) return null;
  return (
    `requires Python with numpy+Pillow; probe of P1_PYTHON/python3/python found ` +
    `interpreter=${info.interpreter} numpy=${info.numpy ?? "missing"} pillow=${info.pillow ?? "missing"} ` +
    `(install numpy+Pillow or set P1_PYTHON to an interpreter that has them to run this test)`
  );
}