/**
 * M6.9 Sub-Router 2 — M7.1–M7.10 Intelligence Engines.
 *
 * Most M7 engines (research, reasoning, explanations, visual-director,
 * narrative, educational-quality, production-intelligence) were deleted in
 * the M8.11 prune (f134a69); those prefixes answer an intentional 503
 * DEPENDENCY_UNAVAILABLE instead of fabricating engine output.
 *
 * M7.8 audio-intelligence survived (src/m78 AdaptiveAudioEngine), so its
 * endpoints are served for real here: live capability probe, plan creation,
 * plan listing/lookup, and execution with viewer RBAC on the mutator.
 */
import type { DatabaseSync } from "node:sqlite";
import { AdaptiveAudioEngine } from "../../m78/audioEngine.js";
import type { M78AudioRequest } from "../../m78/types.js";
import { requireMutatorRole, type M69RouteContext, type M69SubRouterModule } from "./types.js";

const PRUNED_PREFIXES = [
  "/api/v1/research/",
  "/api/v1/reasoning/",
  "/api/v1/explanations/",
  "/api/v1/visual-director/",
  "/api/v1/narrative/",
  "/api/v1/educational-quality/",
  "/api/v1/production-intelligence/",
];

const AUDIO_PREFIX = "/api/v1/audio-intelligence/";

/** One engine per database handle so plans persist across requests. */
const engines = new WeakMap<DatabaseSync, AdaptiveAudioEngine>();

function audioEngine(db: DatabaseSync): AdaptiveAudioEngine {
  let engine = engines.get(db);
  if (!engine) {
    engine = new AdaptiveAudioEngine({ db });
    engines.set(db, engine);
  }
  return engine;
}

function bodyRecord(ctx: M69RouteContext): Record<string, unknown> {
  return ctx.req.body && typeof ctx.req.body === "object"
    ? (ctx.req.body as Record<string, unknown>)
    : {};
}

async function handleAudioIntelligence(ctx: M69RouteContext): Promise<boolean> {
  const { path, method, sendOk, sendErr } = ctx;
  if (!path.startsWith(AUDIO_PREFIX)) return false;
  const engine = audioEngine(ctx.db);
  const rest = path.slice(AUDIO_PREFIX.length);

  if (method === "GET" && rest === "capabilities") {
    sendOk({ capabilities: await engine.getCapabilities() });
    return true;
  }

  if (method === "POST" && rest === "plan") {
    const body = bodyRecord(ctx);
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topic) {
      sendErr("VALIDATION_ERROR", "audio plan requires a non-empty topic", { field: "topic" });
      return true;
    }
    const plan = await engine.createPlan(body as unknown as M78AudioRequest);
    sendOk({ audio_plan: plan }, { status: 201 });
    return true;
  }

  if (method === "GET" && rest === "plans") {
    sendOk({ audio_plans: engine.listPlans() });
    return true;
  }

  if (method === "GET" && rest.startsWith("plans/")) {
    const id = decodeURIComponent(rest.slice("plans/".length));
    const found = engine.getPlanById(id);
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Audio plan ${id} not found`, { planId: id });
      return true;
    }
    sendOk({ audio_plan: found.plan, execution: found.result });
    return true;
  }

  if (method === "POST" && rest === "execute") {
    if (!requireMutatorRole(ctx.user, "audio-intelligence execute", sendErr)) return true;
    const body = bodyRecord(ctx);
    const planId = typeof body.planId === "string" ? body.planId : "";
    const found = planId ? engine.getPlanById(planId) : null;
    if (!found) {
      sendErr("RESOURCE_NOT_FOUND", `Audio plan ${planId || "(missing)"} not found`, { planId });
      return true;
    }
    const execution = await engine.executePlan(found.plan);
    sendOk(
      { audio_plan: execution.plan, execution },
      { status: execution.status === "BLOCKED" ? 422 : 200 }
    );
    return true;
  }

  sendErr("RESOURCE_NOT_FOUND", `Unknown audio-intelligence route ${method} ${path}`, {
    method,
    path,
  });
  return true;
}

export const intelligenceSubRouter: M69SubRouterModule = {
  id: "m69.routes.intelligence-m7",
  domain: "intelligence_m7",
  handler: async (ctx) => {
    if (await handleAudioIntelligence(ctx)) return true;
    if (!PRUNED_PREFIXES.some((p) => ctx.path.startsWith(p))) return false;
    ctx.sendErr(
      "DEPENDENCY_UNAVAILABLE",
      "M7 intelligence engines were pruned from this build; endpoint is intentionally unavailable",
      { method: ctx.method, path: ctx.path }
    );
    return true;
  },
};
