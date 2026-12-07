/**
 * M30.1 easing curves — pure functions plus equivalent FFmpeg expression
 * generators (so the JS preview/evaluator and the rendered pixels agree).
 */
import type { Easing } from "./types.js";

export const EASINGS: readonly Easing[] = ["linear", "ease_in", "ease_out", "ease_in_out", "smoothstep"];

function clamp01(u: number): number {
  if (!Number.isFinite(u)) return 0;
  return u < 0 ? 0 : u > 1 ? 1 : u;
}

/** Eased progress for u ∈ [0,1]; input is clamped. Cubic variants. */
export function ease(easing: Easing | undefined, u: number): number {
  const x = clamp01(u);
  switch (easing ?? "ease_in_out") {
    case "linear":
      return x;
    case "ease_in":
      return x * x * x;
    case "ease_out":
      return 1 - (1 - x) ** 3;
    case "smoothstep":
      return x * x * (3 - 2 * x);
    case "ease_in_out":
    default:
      return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  }
}

/** Peak velocity of the eased curve relative to linear (dE/du max). */
export function peakVelocityFactor(easing: Easing | undefined): number {
  switch (easing ?? "ease_in_out") {
    case "linear":
      return 1;
    case "ease_in":
    case "ease_out":
      return 3;
    case "smoothstep":
      return 1.5;
    case "ease_in_out":
    default:
      return 3;
  }
}

/**
 * FFmpeg expression for the eased value of `u` (an expression already in
 * [0,1]). `u` is referenced several times, so pass a cheap term such as
 * `ld(0)`.
 */
export function easeExpr(easing: Easing | undefined, u: string): string {
  switch (easing ?? "ease_in_out") {
    case "linear":
      return `(${u})`;
    case "ease_in":
      return `(${u})*(${u})*(${u})`;
    case "ease_out":
      return `(1-pow(1-(${u}),3))`;
    case "smoothstep":
      return `(${u})*(${u})*(3-2*(${u}))`;
    case "ease_in_out":
    default:
      return `if(lt(${u},0.5),4*pow(${u},3),1-pow(2-2*(${u}),3)/2)`;
  }
}
