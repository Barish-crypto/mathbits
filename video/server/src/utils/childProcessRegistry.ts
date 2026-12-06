/**
 * M16: Track spawned child processes by scope (e.g. render job id)
 * so cancel / SIGTERM can kill FFmpeg descendants instead of orphaning them.
 */
import type { ChildProcess } from "node:child_process";
import { logger } from "./logger.js";

const scopes = new Map<string, Set<ChildProcess>>();

export function registerChild(scope: string, child: ChildProcess): void {
  if (!scope) return;
  let set = scopes.get(scope);
  if (!set) {
    set = new Set();
    scopes.set(scope, set);
  }
  set.add(child);
  const cleanup = () => {
    set!.delete(child);
    if (set!.size === 0) scopes.delete(scope);
  };
  child.once("exit", cleanup);
  child.once("error", cleanup);
}

/** Kill all children registered under scope. Returns number signaled. */
export function killScope(scope: string, signal: NodeJS.Signals = "SIGTERM"): number {
  const set = scopes.get(scope);
  if (!set || set.size === 0) return 0;
  let n = 0;
  for (const child of [...set]) {
    try {
      if (child.killed || child.exitCode != null) continue;
      child.kill(signal);
      n += 1;
    } catch (e) {
      logger.warn("killScope failed for child", {
        scope,
        pid: child.pid,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return n;
}

/** Kill every tracked child (process shutdown). */
export function killAllTracked(signal: NodeJS.Signals = "SIGTERM"): number {
  let n = 0;
  for (const scope of [...scopes.keys()]) {
    n += killScope(scope, signal);
  }
  return n;
}

export function trackedScopeCount(scope: string): number {
  return scopes.get(scope)?.size ?? 0;
}

/** Test helper — clear registry without killing. */
export function resetChildProcessRegistryForTests(): void {
  scopes.clear();
}
