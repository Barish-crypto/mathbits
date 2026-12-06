/**
 * Prompt → VirtualScene via M17.1 PromptIntelligenceCore (local/$0 fallbacks).
 */
import { PromptIntelligenceCore } from "../prompts/promptIntelligenceCore.js";
import { applyHardwareCapsToGeometry } from "./hardwareCaps.js";
import { VirtualAnimationEngine, VirtualCameraEngine, VirtualWorldEngine } from "./engines/index.js";
import type { RenderMode } from "./types.js";
import type { VirtualScene } from "./scene/types.js";
import { saveVirtualScene } from "./scene/store.js";

export type PromptToWorldResult = {
  scene: VirtualScene;
  scenePath: string;
  hints: string[];
  sourceUsed: string[];
  spendCents: number;
};

function inferMode(topic: string, hints: string[]): RenderMode {
  const blob = `${topic} ${hints.join(" ")}`.toLowerCase();
  if (/2\.5d|parallax| ken |stock|faceless layer/.test(blob)) return "2.5d";
  return "true3d";
}

function inferCameraMove(hints: string[]): VirtualScene["cameras"][0]["state"]["move"] {
  const blob = hints.join(" ").toLowerCase();
  if (/dolly.?in|push.?in/.test(blob)) return "dolly_in";
  if (/dolly.?out|pull.?out/.test(blob)) return "dolly_out";
  if (/orbit|circle/.test(blob)) return "orbit";
  if (/crane|rise/.test(blob)) return "crane_up";
  if (/pan.?left/.test(blob)) return "pan_left";
  if (/pan.?right/.test(blob)) return "pan_right";
  return "orbit";
}

export async function promptToWorld(opts: {
  prompt: string;
  language?: string;
  durationSec?: number;
  mode?: RenderMode;
  persist?: boolean;
  mock?: boolean;
}): Promise<PromptToWorldResult> {
  const prompt = String(opts.prompt || "").trim() || "cinematic product studio";
  const language = opts.language || "vi";
  const geom = applyHardwareCapsToGeometry({
    durationSec: opts.durationSec ?? 4,
    width: 540,
    height: 960,
    fps: 24,
  });

  const core = new PromptIntelligenceCore();
  const pack = await core.resolveForPipeline({
    topic: prompt,
    language,
    forceMock: opts.mock !== false, // default mock/$0 local for VP demos unless explicitly live
  });

  const hints = [
    pack.hints?.storyboardHint,
    pack.hints?.visualHint,
    pack.hints?.vsCameraHint,
    pack.hints?.scriptHint,
  ]
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.slice(0, 240));

  const mode = opts.mode ?? inferMode(prompt, hints);
  const world = new VirtualWorldEngine();
  let scene = world.createDefaultScene({
    topic: prompt,
    mode,
    width: geom.width,
    height: geom.height,
    fps: geom.fps,
    durationSec: geom.durationSec,
    source: "prompt_to_world",
    name: `Prompt: ${prompt}`.slice(0, 80),
  });

  const move = inferCameraMove(hints);
  const cam = new VirtualCameraEngine();
  scene = cam.setActiveState(scene, { move, fovDeg: /wide|establishing/.test(hints.join(" ").toLowerCase()) ? 55 : 42 });
  scene = new VirtualAnimationEngine().withSubjectDemoAnimation(scene);
  scene = {
    ...scene,
    meta: {
      ...scene.meta,
      promptHints: hints,
      source: "prompt_to_world",
      honesty: {
        renderMode: mode,
        interactiveViewport: "real_projection",
        offlineRender: "cpu_software",
        notes: [
          "Built via M17.1 PromptIntelligenceCore with local/$0 fallbacks",
          `source=${pack.provenance?.sourceUsed || "local"}`,
          mode === "2.5d" ? "2.5d parallax mode" : "true3d CPU raster",
        ],
      },
    },
  };

  const scenePath = opts.persist === false ? "" : saveVirtualScene(scene);
  return {
    scene,
    scenePath,
    hints,
    sourceUsed: [String(pack.provenance?.sourceUsed || "safe_default")],
    spendCents: 0,
  };
}
