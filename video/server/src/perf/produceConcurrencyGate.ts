/**
 * M17 free-produce concurrency gate — caps parallel pipelines using adaptive plan.
 * Distinct from QuotaStore daily target slots (queued vs running).
 */
import { resolveAdaptiveConcurrency } from "./adaptiveConcurrency.js";

let active = 0;
const waiters: Array<() => void> = [];

export function getActiveProducePipelines(): number {
  return active;
}

export function getProduceWaiters(): number {
  return waiters.length;
}

/** Acquire a running produce slot (queues if at cap). */
export async function acquireProduceSlot(
  env: NodeJS.ProcessEnv = process.env
): Promise<{ max: number }> {
  const max = resolveAdaptiveConcurrency(env).produceConcurrency;
  if (active < max) {
    active += 1;
    return { max };
  }
  await new Promise<void>((resolve) => {
    waiters.push(() => {
      active += 1;
      resolve();
    });
  });
  return { max };
}

export function releaseProduceSlot(): void {
  active = Math.max(0, active - 1);
  const next = waiters.shift();
  if (next) next();
}

export function resetProduceConcurrencyGateForTests(): void {
  active = 0;
  waiters.length = 0;
}
