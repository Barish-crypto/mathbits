/**
 * M30.1 scene & environment composer: FFmpeg -filter_complex bodies per ProductionMode
 * and the deterministic ProductionMode rule table.
 *
 * Every graph reads [0:v] and ends in [vcomp] (yuv420p, outW×outH, fps, exactly durationSec).
 * Stills are expected to be looped by the renderer (-loop 1 -framerate fps); motion filters
 * advance per input frame, so a single non-looped frame would render as a held still.
 */
import type {
  AlignmentResult,
  BuildCompositionGraph,
  ChooseProductionMode,
  CompiledCamera,
  CompositionGraphInput,
  MotionClass,
  ProductionMode,
  ShotAssetRef,
  ShotSpec,
  ShotType,
} from "./types.js";

export type AtmosphereKind = "vignette" | "haze" | "fog" | "light_leak";

export interface CompositionGraphResult {
  filterComplex: string;
  outputLabel: "[vcomp]";
  motionClass: MotionClass;
  layers: number;
}

/**
 * Optional extension of the contract input. `backgroundInputLabel` (e.g. "[1:v]") lets
 * "hybrid" use a second renderer input — typically a pre-rendered procedural clip — as the
 * background plane instead of the blurred photo.
 */
export type CompositionGraphInputExt = CompositionGraphInput & { backgroundInputLabel?: string };

/** Foreground card width as a fraction of output width (inset_card and friends). */
export const CARD_WIDTH_FRACTION = 0.88;
/** Max card height as a fraction of output height (keeps tall photos inside the frame). */
export const CARD_MAX_HEIGHT_FRACTION = 0.62;
/** split: photo occupies the top 60% of the frame. */
export const SPLIT_TOP_FRACTION = 0.6;
/** Background blur runs at 1/BG_DOWNSCALE resolution, then upscales (blurred content loses nothing). */
const BG_DOWNSCALE = 4;
/** Gaussian sigma at the downscaled background resolution (×4 ≈ full-res equivalent). */
export const BG_BLUR_SIGMA: Readonly<Record<ShotSpec["depthOfField"], number>> = {
  shallow: 14,
  medium: 9,
  deep: 5,
};
/** Background plane overscan so the drift never reveals edges. */
const BG_OVERSCAN = 1.08;
/** Foreground eased translation (fraction of outW, total travel) and zoom range. */
const FG_TRAVEL_X = 0.05;
const FG_RISE_Y = 0.012;
const FG_ZOOM_FROM = 1.0;
const FG_ZOOM_TO = 1.05;
/** Background travels opposite and slower than the foreground (fraction of outW, total). */
const BG_TRAVEL_X = 0.03;
const STOCK_OVERSCAN = 1.05;

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

function num(n: number): string {
  return String(Number(n.toFixed(5)));
}

function positive(n: number, fallback: number): number {
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Eased 0..1 progress over the shot as an FFmpeg expression of `t` (seconds). */
function smoothT(durationSec: number): string {
  const p = `clip(t/${num(durationSec)},0,1)`;
  return `(${p})*(${p})*(3-2*(${p}))`;
}

/** Eased 0..1 progress for zoompan, driven by output frame number `on`. */
function smoothOn(frames: number): string {
  const p = `clip(on/${Math.max(1, frames - 1)},0,1)`;
  return `(${p})*(${p})*(3-2*(${p}))`;
}

/**
 * Cover-crop to aspect then scale. Same framing as
 * `scale=W:H:force_original_aspect_ratio=increase,crop=W:H`, but never upscales the
 * full source first (a 1600×1067 still → 2160×3840 canvas would otherwise scale to 5758×3840).
 */
export function coverCanvas(w: number, h: number, flags = "bicubic"): string {
  const ar = num(w / h);
  return (
    `crop=w='trunc(min(iw,ih*${ar})/2)*2':h='trunc(min(ih,iw/${ar})/2)*2',` +
    `scale=${w}:${h}:flags=${flags},setsar=1`
  );
}

export function parseAtmosphere(atmosphere: string | undefined): AtmosphereKind[] {
  if (!atmosphere) return [];
  const out = new Set<AtmosphereKind>();
  for (const raw of atmosphere.toLowerCase().split(/[\s,+;|/]+/)) {
    const tok = raw.replace(/-/g, "_");
    if (!tok || tok === "none") continue;
    if (tok === "vignette") out.add("vignette");
    else if (tok === "haze" || tok === "hazy") out.add("haze");
    else if (tok === "fog" || tok === "foggy" || tok === "mist" || tok === "misty") out.add("fog");
    else if (tok === "light_leak" || tok === "lightleak" || tok === "leak" || tok === "glow") out.add("light_leak");
  }
  if (out.has("fog")) out.delete("haze");
  const order: AtmosphereKind[] = ["fog", "haze", "light_leak", "vignette"];
  return order.filter((k) => out.has(k));
}

interface Ctx {
  outW: number;
  outH: number;
  fps: number;
  durationSec: number;
  frames: number;
}

/**
 * Atmosphere planes are generated at 1/4 resolution with lavfi `gradients` (RGBA, alpha
 * carries the opacity) and upscaled — no per-pixel geq on the full frame.
 */
function appendAtmosphere(parts: string[], inLabel: string, kinds: AtmosphereKind[], c: Ctx): { label: string; planes: number } {
  let cur = inLabel;
  let planes = 0;
  const qW = even(c.outW / 4);
  const qH = even(c.outH / 4);
  const srcDur = num(c.durationSec + 1);
  kinds.forEach((kind, i) => {
    const next = `[atm${i}]`;
    if (kind === "vignette") {
      parts.push(`${cur}vignette=angle=PI/5${next}`);
    } else {
      let src: string;
      if (kind === "haze" || kind === "fog") {
        const [top, bottom, color] = kind === "fog" ? [0.06, 0.2, "0xC8D2DC"] : [0.03, 0.1, "0xFFFFFF"];
        src =
          `gradients=s=${qW}x${qH}:r=${c.fps}:d=${srcDur}:type=linear:nb_colors=2:speed=0.00001` +
          `:c0=${color}@${top}:c1=${color}@${bottom}:x0=${qW / 2}:y0=0:x1=${qW / 2}:y1=${qH}`;
      } else {
        src =
          `gradients=s=${qW}x${qH}:r=${c.fps}:d=${srcDur}:type=radial:nb_colors=2:speed=0.015` +
          `:c0=0xFFA040@0.26:c1=0xFF4080@0:x0=${Math.round(qW * 0.12)}:y0=${Math.round(qH * 0.1)}` +
          `:x1=${Math.round(qW * 0.85)}:y1=${Math.round(qH * 0.65)}`;
      }
      parts.push(`${src},scale=${c.outW}:${c.outH}:flags=bilinear,setsar=1[atmsrc${i}]`);
      parts.push(`${cur}[atmsrc${i}]overlay=0:0:eof_action=pass:shortest=0${next}`);
      planes += 1;
    }
    cur = next;
  });
  return { label: cur, planes };
}

/** Normalise to exactly outW×outH, fps, durationSec, yuv420p (clone-pads short sources). */
function appendTail(parts: string[], inLabel: string, c: Ctx): void {
  const d = num(c.durationSec);
  parts.push(
    `${inLabel}scale=${c.outW}:${c.outH},setsar=1,fps=${c.fps},` +
      `tpad=stop_mode=clone:stop_duration=${d},trim=duration=${d},setpts=PTS-STARTPTS,format=yuv420p[vcomp]`
  );
}

function honest2dClass(cam: CompiledCamera): MotionClass {
  // A camera filter on a single still can never be more than a 2D transform.
  return cam.motionClass === "true_3d" || cam.motionClass === "2_5d_parallax" ? "2d_transform" : cam.motionClass;
}

/** Blurred, darkened background plane from `src` → outW×outH, moving opposite to the foreground. */
function appendBlurredBackground(
  parts: string[],
  src: string,
  input: CompositionGraphInput,
  c: Ctx,
  out: string
): void {
  const sigma = BG_BLUR_SIGMA[input.depthOfField] ?? BG_BLUR_SIGMA.medium;
  const bw = even(c.outW / BG_DOWNSCALE);
  const bh = even(c.outH / BG_DOWNSCALE);
  const prep = `${coverCanvas(bw, bh, "bilinear")},gblur=sigma=${sigma},eq=brightness=-0.07:saturation=0.82`;
  const bg = input.backgroundCamera;
  if (bg) {
    // Compiled cameras (prepareFilter set) loop a single canvas frame themselves.
    const single = bg.prepareFilter ? "trim=end_frame=1,setpts=PTS-STARTPTS," : "";
    parts.push(
      `${src}${single}${prep},scale=${bg.workW}:${bg.workH}:flags=bilinear,setsar=1,${bg.filter},scale=${c.outW}:${c.outH},setsar=1${out}`
    );
    return;
  }
  const BW = even(c.outW * BG_OVERSCAN);
  const BH = even(c.outH * BG_OVERSCAN);
  const s = smoothT(c.durationSec);
  const ax = num(c.outW * BG_TRAVEL_X);
  parts.push(
    `${src}${prep},scale=${BW}:${BH}:flags=bilinear,setsar=1,` +
      `crop=${c.outW}:${c.outH}:x='(iw-ow)/2+${ax}*(0.5-${s})':y='(ih-oh)/2'${out}`
  );
}

interface CardLayout {
  boxW: number;
  boxH: number;
  /** Card centre in output pixels. */
  cx: number;
  cy: number;
  /** split: cover-crop to the box instead of fitting inside it. */
  cover: boolean;
  travelX: number;
  riseY: number;
}

function cardLayout(composition: ShotSpec["composition"], c: Ctx): CardLayout {
  if (composition === "split") {
    const boxH = even(c.outH * SPLIT_TOP_FRACTION);
    return { boxW: c.outW, boxH, cx: c.outW / 2, cy: boxH / 2, cover: true, travelX: 0, riseY: 0 };
  }
  const boxW = even(c.outW * CARD_WIDTH_FRACTION);
  const boxH = even(c.outH * CARD_MAX_HEIGHT_FRACTION);
  const yFrac = composition === "negative_space_top" ? 0.6 : composition === "symmetrical" ? 0.5 : 0.46;
  const xShift = composition === "rule_of_thirds_left" ? -0.03 : composition === "rule_of_thirds_right" ? 0.03 : 0;
  return {
    boxW,
    boxH,
    cx: c.outW * (0.5 + xShift),
    cy: c.outH * yFrac,
    cover: false,
    travelX: c.outW * FG_TRAVEL_X,
    riseY: c.outH * FG_RISE_Y,
  };
}

/**
 * Foreground plane: photo as a card with a soft drop shadow on a transparent canvas,
 * eased zoom via zoompan (alpha preserved) and eased x/y via overlay expressions of t.
 */
function appendForegroundCard(parts: string[], src: string, bgLabel: string, input: CompositionGraphInput, c: Ctx, out: string): void {
  const L = cardLayout(input.composition, c);
  const margin = even(c.outW * 0.06);
  const FW = L.boxW + 2 * margin;
  const FH = L.boxH + 2 * margin;
  const shadowOff = Math.round(c.outH * 0.012);
  const fit = L.cover
    ? coverCanvas(L.boxW, L.boxH)
    : `scale=${L.boxW}:${L.boxH}:force_original_aspect_ratio=decrease:flags=bicubic,setsar=1`;
  parts.push(`${src}${fit},format=yuva420p,split=2[fgcard][fgshsrc]`);
  parts.push(`[fgcard]pad=${FW}:${FH}:(ow-iw)/2:(oh-ih)/2:color=black@0[fgcardc]`);
  parts.push(
    `[fgshsrc]format=rgba,colorchannelmixer=rr=0:gg=0:bb=0:aa=0.6,` +
      `pad=${FW}:${FH}:(ow-iw)/2:(oh-ih)/2+${shadowOff}:color=black@0,` +
      `scale=${even(FW / 4)}:${even(FH / 4)}:flags=bilinear,gblur=sigma=5,scale=${FW}:${FH}:flags=bilinear[fgshadow]`
  );
  const z = smoothOn(c.frames);
  parts.push(
    `[fgshadow][fgcardc]overlay=0:0:format=auto,format=yuva420p,` +
      `zoompan=z='${num(FG_ZOOM_FROM)}+${num(FG_ZOOM_TO - FG_ZOOM_FROM)}*${z}':` +
      `x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${FW}x${FH}:fps=${c.fps}[fglayer]`
  );
  const s = smoothT(c.durationSec);
  const x = `${num(L.cx - FW / 2)}+${num(L.travelX)}*(${s}-0.5)`;
  const y = `${num(L.cy - FH / 2)}-${num(L.riseY)}*${s}`;
  parts.push(`${bgLabel}[fglayer]overlay=x='${x}':y='${y}':eof_action=repeat${out}`);
}

function buildLayered(input: CompositionGraphInputExt, c: Ctx, parts: string[]): number {
  const procBg = input.mode === "hybrid" && input.backgroundInputLabel;
  if (procBg) {
    parts.push(`[0:v]setsar=1[fgsrc]`);
    const sigma = Math.max(1, Math.round((BG_BLUR_SIGMA[input.depthOfField] ?? 9) / 3));
    const bw = even(c.outW / 2);
    const bh = even(c.outH / 2);
    parts.push(
      `${input.backgroundInputLabel}${coverCanvas(bw, bh, "bilinear")},gblur=sigma=${sigma},` +
        `eq=brightness=-0.04,scale=${c.outW}:${c.outH}:flags=bicubic,setsar=1,fps=${c.fps}[bgplane]`
    );
  } else {
    parts.push(`[0:v]setsar=1,split=2[bgsrc][fgsrc]`);
    appendBlurredBackground(parts, "[bgsrc]", input, c, "[bgplane]");
  }
  appendForegroundCard(parts, "[fgsrc]", "[bgplane]", input, c, "[layered]");
  return 2;
}

/** Returns a -filter_complex body reading [0:v] and producing [vcomp]. */
export const buildCompositionGraph: BuildCompositionGraph = (rawInput) => {
  const input = rawInput as CompositionGraphInputExt;
  const c: Ctx = {
    outW: even(positive(input.outW, 1080)),
    outH: even(positive(input.outH, 1920)),
    fps: Math.round(positive(input.fps, 30)),
    durationSec: positive(input.durationSec, 3),
    frames: 0,
  };
  c.frames = Math.max(1, Math.round(c.durationSec * c.fps));
  const parts: string[] = [];
  const atm = parseAtmosphere(input.atmosphere);
  let base: string;
  let motionClass: MotionClass;
  let layers: number;

  switch (input.mode) {
    case "2_5d_layered":
    case "hybrid": {
      layers = buildLayered(input, c, parts);
      base = "[layered]";
      motionClass = "2_5d_parallax";
      break;
    }
    case "stock_composite": {
      const SW = even(c.outW * STOCK_OVERSCAN);
      const SH = even(c.outH * STOCK_OVERSCAN);
      const s = smoothT(c.durationSec);
      parts.push(
        `[0:v]${coverCanvas(SW, SH)},fps=${c.fps},` +
          `crop=${c.outW}:${c.outH}:x='(iw-ow)*(0.25+0.5*${s})':y='(ih-oh)*(0.6-0.2*${s})'[stock]`
      );
      base = "[stock]";
      motionClass = "2d_transform";
      layers = 1;
      break;
    }
    case "procedural_3d": {
      parts.push(`[0:v]${coverCanvas(c.outW, c.outH, "lanczos")}[proc]`);
      base = "[proc]";
      motionClass = "true_3d";
      layers = 1;
      break;
    }
    case "2d_composition":
    default: {
      const cam = input.camera;
      // A compiled camera generates every frame from one canvas frame; give it exactly the prep it was built for.
      const prep = cam.prepareFilter ?? coverCanvas(cam.workW, cam.workH);
      parts.push(`[0:v]${prep},${cam.filter}[cam]`);
      base = "[cam]";
      motionClass = honest2dClass(cam);
      layers = 1;
      break;
    }
  }

  const a = appendAtmosphere(parts, base, atm, c);
  appendTail(parts, a.label, c);
  return { filterComplex: parts.join(";"), outputLabel: "[vcomp]", motionClass, layers: layers + a.planes };
};

// ───────────────────────── Production mode rules ─────────────────────────

export interface ProductionModeRule {
  id: string;
  when: string;
  mode: ProductionMode | "procedural_3d_or_2d";
}

/** Evaluated top to bottom; first match wins. */
export const PRODUCTION_MODE_RULES: readonly ProductionModeRule[] = [
  { id: "video_asset", when: "primary usable asset is a video", mode: "stock_composite" },
  { id: "procedural_asset", when: "primary asset is an already-rendered procedural clip (passthrough)", mode: "procedural_3d" },
  { id: "algorithm_viz_still", when: "algorithm viz still board (svg)", mode: "2d_composition" },
  { id: "algorithm_viz_realtime", when: "algorithm viz realtime encode", mode: "stock_composite" },
  { id: "algorithm_viz_motion", when: "algorithm viz pre-encoded motion clip", mode: "stock_composite" },
  { id: "svg_still", when: "generic svg still asset", mode: "2d_composition" },
  {
    id: "no_usable_asset",
    when: "no photo/ai_image/video asset (svg / solid_fallback / none), or alignment uncertain with contradictions → procedural_3d if available, else 2d_composition",
    mode: "procedural_3d_or_2d",
  },
  { id: "close_photo_punch_in", when: "photo + shotType close_up / extreme_close_up / macro", mode: "2d_composition" },
  {
    id: "off_aspect_wide_photo",
    when: "photo with width/height > 0.75 + shotType extreme_wide / wide / establishing / medium / tracking",
    mode: "2_5d_layered",
  },
  { id: "default", when: "anything else", mode: "2d_composition" },
];

/** Photo aspect above this (w/h) is too far from 9:16 (0.5625) to fill the frame cleanly. */
export const OFF_ASPECT_THRESHOLD = 0.75;
const CLOSE_SHOTS: ReadonlySet<ShotType> = new Set(["close_up", "extreme_close_up", "macro"]);
const LAYERED_SHOTS: ReadonlySet<ShotType> = new Set(["extreme_wide", "wide", "establishing", "medium", "tracking"]);
const PHOTO_KINDS: ReadonlySet<ShotAssetRef["kind"]> = new Set(["photo", "ai_image"]);

type ModeShot = Parameters<ChooseProductionMode>[0] & { alignment?: AlignmentResult };
type ModeResources = Parameters<ChooseProductionMode>[1];

function primaryAsset(assets: ShotAssetRef[] | undefined): ShotAssetRef | undefined {
  return (assets ?? []).find((a) => a && typeof a.localPath === "string" && a.localPath.trim().length > 0);
}

export function explainProductionMode(shot: ModeShot, resources: ModeResources): { mode: ProductionMode; ruleId: string } {
  const asset = primaryAsset(shot.visualAssets);
  if (asset?.provider === "algorithm_viz") {
    // Timeline = state f(t) rendered at encode time (not a frozen still + fake camera).
    if (asset.attribution?.realtime || asset.kind === "video") {
      return {
        mode: "stock_composite",
        ruleId: asset.kind === "video" && !asset.attribution?.realtime ? "algorithm_viz_motion" : "algorithm_viz_realtime",
      };
    }
    return { mode: "2d_composition", ruleId: "algorithm_viz_still" };
  }
  if (asset?.kind === "video") return { mode: "stock_composite", ruleId: "video_asset" };
  if (asset?.kind === "procedural") return { mode: "procedural_3d", ruleId: "procedural_asset" };
  // MathBits algorithm board stills must stay 2D — never replace with abstract procedural_3d.
  if (asset?.kind === "svg" && asset.provider === "algorithm_viz") {
    return { mode: "2d_composition", ruleId: "algorithm_viz_still" };
  }
  if (asset?.kind === "svg") {
    return { mode: "2d_composition", ruleId: "svg_still" };
  }

  const usable = !!asset && PHOTO_KINDS.has(asset.kind);
  const al = shot.alignment;
  const contradicted = !!al && al.confidence === "uncertain" && al.contradictions.length > 0;
  if (!usable || contradicted) {
    return { mode: resources.proceduralAvailable ? "procedural_3d" : "2d_composition", ruleId: "no_usable_asset" };
  }
  if (asset && PHOTO_KINDS.has(asset.kind)) {
    if (CLOSE_SHOTS.has(shot.shotType)) return { mode: "2d_composition", ruleId: "close_photo_punch_in" };
    const w = asset.width ?? 0;
    const h = asset.height ?? 0;
    if (w > 0 && h > 0 && w / h > OFF_ASPECT_THRESHOLD && LAYERED_SHOTS.has(shot.shotType)) {
      return { mode: "2_5d_layered", ruleId: "off_aspect_wide_photo" };
    }
  }
  return { mode: "2d_composition", ruleId: "default" };
}

export const chooseProductionMode: ChooseProductionMode = (shot, resources) =>
  explainProductionMode(shot as ModeShot, resources).mode;
