/**
 * AdaptiveProductionPlanner — choose 2D/stock/SVG/VP/hybrid with rationale.
 * Owned by ManagerAgent. Uses probed hardware — never dual-CPU/120GB narratives.
 */
import os from "node:os";
import { probeVpHardware } from "../virtualProduction/hardwareCaps.js";
import type {
  AdaptiveProductionDecision,
  CreativeBrief,
  CreativeConcept,
  ProductionMethod,
} from "./types.js";

export class AdaptiveProductionPlanner {
  plan(
    brief: CreativeBrief,
    concept: CreativeConcept,
    opts?: {
      forceMethod?: ProductionMethod;
      preferVp?: boolean;
      lowResources?: boolean;
    }
  ): AdaptiveProductionDecision {
    const hw = probeVpHardware();
    const cpuLogical = os.cpus().length;
    const totalMemGiB = Math.round((os.totalmem() / 1024 ** 3) * 10) / 10;
    const low =
      opts?.lowResources === true ||
      totalMemGiB < 8 ||
      cpuLogical < 4 ||
      (hw.gpu.vramMiB != null && hw.gpu.vramMiB < 2048);

    const resourceSnapshot: AdaptiveProductionDecision["resourceSnapshot"] = {
      cpuLogical,
      totalMemGiB,
      gpuName: hw.gpu.name,
      gpuVramMiB: hw.gpu.vramMiB,
      offlineGpuRender: "unimplemented",
    };

    if (opts?.forceMethod) {
      return {
        method: opts.forceMethod,
        rationale: [`forced method=${opts.forceMethod}`],
        resourceSnapshot,
        fallbackChain: fallbacksFor(opts.forceMethod),
        vpMode: vpModeFor(opts.forceMethod),
        estimatedRisk: opts.forceMethod === "vp_true3d" ? "high" : "medium",
      };
    }

    const rationale: string[] = [];
    let method: ProductionMethod = "free_2d_stock";
    let risk: AdaptiveProductionDecision["estimatedRisk"] = "low";

    if (low) {
      method = brief.genre === "product" || brief.genre === "futuristic" ? "free_2d_svg" : "free_2d_stock";
      rationale.push("low resource profile — prefer free 2D over VP true3d");
      rationale.push(`cpuLogical=${cpuLogical}, memGiB=${totalMemGiB}`);
      risk = "medium";
    } else if (opts?.preferVp || brief.genre === "futuristic" || brief.genre === "product") {
      // Offline GPU render is unimplemented — true3d is CPU software and capped.
      if (brief.durationTargetSec <= 12 && totalMemGiB >= 16 && !low) {
        method = "vp_true3d";
        rationale.push("short duration + sufficient RAM — try VP true3d (CPU software)");
        rationale.push("GPU offline render remains unimplemented — do not claim NVENC/path tracing");
        risk = "high";
      } else {
        method = "vp_25d";
        rationale.push("genre benefits from parallax — VP 2.5d");
        risk = "medium";
      }
    } else if (brief.genre === "nature" || brief.genre === "educational") {
      method = "free_2d_stock";
      rationale.push("nature/edu → photographic stock plates via free 2D path");
      risk = "low";
    } else if (concept.visualThesis.toLowerCase().includes("orbit") && !low) {
      method = "hybrid";
      rationale.push("orbit language in thesis — hybrid: stock plates + VP accent shot if available");
      risk = "medium";
    } else {
      method = "free_2d_stock";
      rationale.push("default free 2D stock path");
    }

    rationale.push(`genre=${brief.genre}`, `durationTargetSec=${brief.durationTargetSec}`);
    rationale.push(`visualThesis=${concept.visualThesis.slice(0, 80)}`);

    return {
      method,
      rationale,
      resourceSnapshot,
      fallbackChain: fallbacksFor(method),
      vpMode: vpModeFor(method),
      estimatedRisk: risk,
    };
  }
}

function vpModeFor(method: ProductionMethod): "2.5d" | "true3d" | undefined {
  if (method === "vp_true3d") return "true3d";
  if (method === "vp_25d" || method === "hybrid") return "2.5d";
  return undefined;
}

function fallbacksFor(method: ProductionMethod): ProductionMethod[] {
  switch (method) {
    case "vp_true3d":
      return ["vp_25d", "free_2d_stock", "free_2d_svg"];
    case "vp_25d":
      return ["free_2d_stock", "free_2d_svg"];
    case "hybrid":
      return ["free_2d_stock", "vp_25d", "free_2d_svg"];
    case "free_2d_stock":
      return ["free_2d_svg"];
    case "free_2d_svg":
      return ["free_2d_svg"];
    default:
      return ["free_2d_svg"];
  }
}
