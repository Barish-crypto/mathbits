/**
 * Module D — FreeLLM CameraPlan planner (+ deterministic fallback).
 */
import { extractJson, freeAgentChat } from "../agents/freeLlmAssist.js";
import { logger } from "../utils/logger.js";
import { finiteOr } from "../utils/finiteNumber.js";
import { buildFallbackCameraPlan, normalizeCameraPlan } from "./cameraPlan.js";
import type { CameraPlan, RenderMode } from "./types.js";

export interface PlanCameraOpts {
  topic: string;
  durationSec?: number;
  mode?: RenderMode;
  fps?: number;
  width?: number;
  height?: number;
  script?: string;
  useFreeLlm?: boolean;
  /** M17.1 Prompt Intelligence camera craft hint. */
  promptCraftHint?: string;
}

function buildPrompt(opts: PlanCameraOpts): string {
  const dur = finiteOr(opts.durationSec, 8);
  const fps = finiteOr(opts.fps, 24);
  const width = finiteOr(opts.width, 540);
  const height = finiteOr(opts.height, 960);
  const mode = opts.mode === "true3d" ? "true3d" : "2.5d";
  const scriptBit = opts.script ? `\nScript excerpt: ${opts.script.slice(0, 400)}` : "";
  const craftBit = opts.promptCraftHint
    ? `\nCamera craft (sanitized): ${opts.promptCraftHint.slice(0, 360)}`
    : "";
  return `You are a virtual production DP. Return ONLY minified JSON CameraPlan v1:
{"version":"1.0","worldId":"studio-default","durationSec":${dur},"fps":${fps},"width":${width},"height":${height},"mode":"${mode}","shots":[{"id":"s1","startSec":0,"endSec":${(dur / 3).toFixed(1)},"subject":"...","mood":"...","camera":{"position":{"x":0,"y":1.2,"z":4},"lookAt":{"x":0,"y":1,"z":0},"fovDeg":45,"move":"dolly_in"}}]}
Rules: 2-4 shots covering 0..${dur}; move in static|dolly_in|dolly_out|pan_left|pan_right|orbit|crane_up; mode=${mode}.
Topic: ${opts.topic}${scriptBit}${craftBit}`;
}

export async function planCameraPlanWithFreeLlm(opts: PlanCameraOpts): Promise<CameraPlan> {
  const fallback = buildFallbackCameraPlan({
    topic: opts.topic,
    durationSec: opts.durationSec,
    mode: opts.mode,
    fps: opts.fps,
    width: opts.width,
    height: opts.height,
  });

  if (opts.useFreeLlm === false) {
    return fallback;
  }

  try {
    const chat = await freeAgentChat(buildPrompt(opts), {
      label: "camera_plan",
      requireJson: true,
    });
    if (!chat?.content) return fallback;
    const parsed = extractJson<unknown>(chat.content);
    if (!parsed) {
      logger.warn("CameraPlan FreeLLM JSON extract failed — fallback");
      return fallback;
    }
    const plan = normalizeCameraPlan(parsed, {
      ...fallback,
      source: "freellm",
      topic: opts.topic,
    });
    plan.source = "freellm";
    plan.topic = opts.topic;
    return plan;
  } catch (e) {
    logger.warn("CameraPlan FreeLLM failed — fallback", {
      error: e instanceof Error ? e.message : String(e),
    });
    return fallback;
  }
}
