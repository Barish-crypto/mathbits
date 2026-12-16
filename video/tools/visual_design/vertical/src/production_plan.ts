// Production-plan validator — verdict c9ed5481 (Paul) closing condition:
// "áp validator lên production plan" including overlayCues + animation
// timing, hardened in the backstop round (verdict 64d945e8: Paul injected
// 31 cases and the production validator let production-class defects
// through that the DesignPlan validator already rejected).
//
// Gates, at DesignPlan parity or stricter:
//   G2 learner text (diacritic-insensitive): planning/receipt/grammar
//      labels, "CẢNH x", footer KEY, visual_intent pill — in overlay,
//      caption, title, element label/valueLabel
//   G6 generic A/B and unlabelled bar/node rejected
//   G7 bar width ratio == claim value ratio; entity mandatory on
//      bar/chip/hero claims (dropping claim.entity must not disarm P9);
//      any text naming an entity must carry that entity's claimId
//   G3 bbox overlap between every solid pair (text/data/chip/bar/hero/
//      node), overlay vs element/title/caption, element vs caption/title
//      zone; overlay clipped/stale; caption <= 2 lines
//   G5 freeze > 1s; a pure pulse does NOT count as mechanism motion
//   G9 lead AND completion lag <= 0,5s vs the bound narration cue;
//      event claimId mandatory and must belong to its cue's claimIds;
//      caption/title/cue/overlay numbers+entities bound to claims;
//      speech rate <= 4,5 words/s; cue overlap (any) rejected;
//      morph 0,3s..3s with easing + fromState != toState
//   P1/P11 every event/overlay/cue ends by scene end
//
// INTEGRATION STATUS: NOT VERIFIED against the real production repo
// (unreachable, GitHub flagged). See INTEGRATION.md for the call site and
// input schema Barish wires; re-QA still needs a fresh production CREATE.

import type { Claim, Rect } from "./visual_scenes_vertical.ts";
import {
  entitiesInLabel, estimateTextWidth, wrapTextLines, checkLearnerText,
  isGenericLabel, isPulseKind, speechWordsPerSec, countWords,
  numbersInText, CAPTION_MAX_LINES, CAPTION_PAD_X, MIN_FONT_PX,
  MAX_FREEZE_SEC, MAX_VISUAL_LEAD_SEC, MAX_VISUAL_LAG_SEC,
  MAX_SPEECH_WORDS_PER_SEC, MAX_MORPH_SEC, BAR_SCALE_TOLERANCE,
} from "./visual_scenes_vertical.ts";

export type ProductionElement = {
  id: string;
  kind: string; // bar | chip | hero_number | text | node | vault | pill | ...
  rect: Rect;
  label?: string;
  labelRect?: Rect; // edge label bbox, explicit so it can be gated
  fontSize?: number;
  value?: number;
  valueLabel?: string;
  claimId?: string;
  forId?: string; // chip -> element it labels
};

export type OverlayCue = {
  id: string;
  text: string;
  rect: Rect;
  startSec: number; // scene-local
  endSec: number; // scene-local; must be <= scene duration (no stale text)
  fontSize?: number;
  claimId?: string;
  cueId?: string; // narration cue this overlay belongs to (title timing)
};

export type AnimationEvent = {
  id: string;
  kind: string; // grow_count | punch_in | fade_rise | morph | pulse | ...
  targetId?: string; // element animated
  startSec: number; // scene-local
  endSec: number; // scene-local; must be <= scene duration (P1/P11)
  cueId?: string; // narration cue this visual beat belongs to (G9)
  claimId?: string; // mandatory: claim this beat visualizes (G9 3-layer sync)
  easing?: string; // required for morph
  fromState?: string; // required for morph
  toState?: string; // required for morph, must differ from fromState
};

export type NarrationCue = {
  id: string;
  text: string;
  startSec: number; // scene-local
  endSec: number;
  claimIds?: string[];
};

export type ProductionScene = {
  id: string;
  durationSec: number;
  title?: string;
  titleRect?: Rect; // defaults to plan.zones.title
  titleClaimIds?: string[];
  titleCueId?: string; // narration cue the title belongs to
  titleStartSec?: number; // when the title appears (must not lead its cue)
  caption: string;
  captionFontSize?: number;
  captionClaimIds?: string[];
  elements: ProductionElement[];
  overlayCues?: OverlayCue[];
  animationEvents?: AnimationEvent[];
  narrationCues?: NarrationCue[];
};

export type ProductionPlan = {
  topic: string;
  canvas: { w: number; h: number };
  zones: { title: Rect; stage: Rect; caption: Rect };
  claims: Claim[];
  scenes: ProductionScene[];
};

export type ProductionGateOptions = {
  maxFreezeSec?: number; // default MAX_FREEZE_SEC (1s)
  maxVisualLeadSec?: number; // default MAX_VISUAL_LEAD_SEC (0,5s)
  maxVisualLagSec?: number; // default MAX_VISUAL_LAG_SEC (0,5s)
  maxSpeechWordsPerSec?: number; // default MAX_SPEECH_WORDS_PER_SEC (4,5)
};

// Decorative kinds whose bbox legitimately sits behind/over the stage
// (globe backdrop, coin, edge line, track under its knob, balance beam).
// Everything else is "solid": solid bboxes must never intersect each other
// or the caption/title zones.
const DECORATIVE_KINDS = new Set(["globe", "coin", "edge", "track", "beam", "icon", "decoration", "background"]);
const ENTITY_CLAIM_KINDS = new Set(["bar", "chip", "hero_number"]);

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function validateProductionPlan(plan: ProductionPlan, opts: ProductionGateOptions = {}): string[] {
  const errors: string[] = [];
  const maxFreeze = opts.maxFreezeSec ?? MAX_FREEZE_SEC;
  const maxLead = opts.maxVisualLeadSec ?? MAX_VISUAL_LEAD_SEC;
  const maxLag = opts.maxVisualLagSec ?? MAX_VISUAL_LAG_SEC;
  const maxSpeech = opts.maxSpeechWordsPerSec ?? MAX_SPEECH_WORDS_PER_SEC;
  const { w, h } = plan.canvas;
  const inSafeZone = (r: Rect) => r.x >= 48 && r.y >= 70 && r.x + r.w <= w - 48 && r.y + r.h <= h - 140;

  const claims = new Map<string, Claim>();
  for (const c of plan.claims ?? []) {
    if (claims.has(c.claimId)) errors.push(`duplicate claimId "${c.claimId}"`);
    claims.set(c.claimId, c);
  }
  if (claims.size === 0) errors.push("plan.claims missing/empty: every number on frame needs a claimId");

  // Text naming an entity must be bound to a claim of that entity; a claim
  // without entity cannot bind anything (backstop P9 hole).
  const checkEntityBinding = (text: string | undefined, claimId: string | undefined, where: string) => {
    if (!text) return;
    const named = entitiesInLabel(text);
    if (named.length === 0) return;
    if (!claimId) {
      errors.push(`${where}: text names entity ${named.join("/")} but has no claimId ("${text}")`);
      return;
    }
    const claim = claims.get(claimId);
    if (!claim) { errors.push(`${where}: unknown claimId "${claimId}"`); return; }
    if (!claim.entity) {
      errors.push(`${where}: text names entity ${named.join("/")} but claim ${claimId} declares no entity ("${text}")`);
      return;
    }
    for (const n of named) {
      if (n !== claim.entity) {
        errors.push(`${where}: label names entity ${n} but claim ${claimId} is entity ${claim.entity} (label-claim entity mismatch) ("${text}")`);
      }
    }
  };
  // Free text (title/caption/cue) bound to a claimId list: every number must
  // match a declared claim, every named entity must be covered by one.
  const checkFreeText = (text: string, claimIds: string[] | undefined, where: string) => {
    const declared = (claimIds ?? []).map((id) => {
      const c = claims.get(id);
      if (!c) errors.push(`${where}: unknown claimId "${id}"`);
      return c;
    }).filter(Boolean) as Claim[];
    for (const n of numbersInText(text)) {
      if (!declared.some((c) => Math.abs(c.value - n) <= 0.01)) {
        errors.push(`${where}: number ${n} does not match any declared claim [${(claimIds ?? []).join(", ") || "none"}] ("${text}")`);
      }
    }
    const declaredEntities = new Set(declared.map((c) => c.entity).filter(Boolean));
    for (const named of entitiesInLabel(text)) {
      if (!declaredEntities.has(named)) {
        errors.push(`${where}: text names entity ${named} but no declared claim covers it ("${text}")`);
      }
    }
  };

  for (const scene of plan.scenes) {
    const dur = scene.durationSec;
    const elements = scene.elements ?? [];
    const overlays = scene.overlayCues ?? [];
    const events = scene.animationEvents ?? [];
    const cues = scene.narrationCues ?? [];
    const byId = new Map(elements.map((e) => [e.id, e]));
    const cueById = new Map(cues.map((c) => [c.id, c]));
    const titleRect = scene.titleRect ?? plan.zones.title;

    // --- Title: learner text, claim binding, timing vs its cue ---
    if (scene.title) {
      checkLearnerText(scene.title, `${scene.id}.title`, errors);
      checkFreeText(scene.title, scene.titleClaimIds, `${scene.id}.title`);
      const tCue = scene.titleCueId ? cueById.get(scene.titleCueId) : undefined;
      if (scene.titleCueId && !tCue) errors.push(`${scene.id}.title: unknown narration cueId "${scene.titleCueId}"`);
      if (tCue && scene.titleStartSec !== undefined && tCue.startSec - scene.titleStartSec > maxLead + 1e-9) {
        errors.push(`${scene.id}.title: title appears at ${scene.titleStartSec}s, leading its narration cue ${tCue.id} (${tCue.startSec}s) by ${(tCue.startSec - scene.titleStartSec).toFixed(2)}s > ${maxLead}s max (G9 title timing)`);
      }
      for (const id of scene.titleClaimIds ?? []) {
        if (tCue && !(tCue.claimIds ?? []).includes(id)) {
          errors.push(`${scene.id}.title: title claim ${id} is not in cue ${tCue.id} claimIds (title/cue claim sync)`);
        }
      }
    }

    // --- Caption: learner text, <= 2 lines, numbers+entities bound ---
    checkLearnerText(scene.caption, `${scene.id}.caption`, errors);
    const capFont = scene.captionFontSize ?? 44;
    if (capFont < MIN_FONT_PX) errors.push(`${scene.id}.caption: fontSize ${capFont} < ${MIN_FONT_PX}px minimum`);
    const capLines = wrapTextLines(scene.caption, capFont, plan.zones.caption.w - 2 * CAPTION_PAD_X);
    if (capLines.length > CAPTION_MAX_LINES) {
      errors.push(`${scene.id}.caption: wraps to ${capLines.length} lines > ${CAPTION_MAX_LINES} max ("${scene.caption}")`);
    }
    checkFreeText(scene.caption, scene.captionClaimIds, `${scene.id}.caption`);

    // --- Elements ---
    for (const el of elements) {
      const where = `${scene.id}.${el.id}`;
      if (el.label) checkLearnerText(el.label, where, errors);
      if (el.valueLabel) checkLearnerText(el.valueLabel, where, errors);
      if (!inSafeZone(el.rect)) {
        errors.push(`${where}: element escapes phone safe zone (clipped at frame edge) rect=${JSON.stringify(el.rect)}`);
      }
      if (el.fontSize !== undefined && el.fontSize < MIN_FONT_PX) {
        errors.push(`${where}: fontSize ${el.fontSize} < ${MIN_FONT_PX}px minimum`);
      }
      if (el.label && el.fontSize) {
        const lines = wrapTextLines(el.label, el.fontSize, el.rect.w - 24);
        if (lines.length > 2 || lines.some((l) => estimateTextWidth(l, el.fontSize!) > el.rect.w - 16)) {
          errors.push(`${where}: label "${el.label}" does not fit its box (clipped)`);
        }
      }
      const labelNumbers = el.label ? numbersInText(el.label) : [];
      if ((el.value !== undefined || el.valueLabel || labelNumbers.length > 0) && !el.claimId) {
        errors.push(`${where}: element carries a number but has no claimId`);
      }
      const claim = el.claimId ? claims.get(el.claimId) : undefined;
      if (el.claimId && !claim) errors.push(`${where}: unknown claimId "${el.claimId}"`);
      if (claim) {
        if (el.value !== undefined && Math.abs(el.value - claim.value) > 0.005) {
          errors.push(`${where}: value ${el.value} does not match claim ${claim.claimId} (${claim.value})`);
        }
        for (const n of labelNumbers) {
          if (Math.abs(n - claim.value) > 0.01) {
            errors.push(`${where}: label number ${n} does not match claim ${claim.claimId} (${claim.value}) ("${el.label}")`);
          }
        }
        // Entity mandatory on bar/chip/hero claims (backstop P9): removing
        // claim.entity and relabelling must reject, not disarm the gate.
        if (ENTITY_CLAIM_KINDS.has(el.kind) && !claim.entity) {
          errors.push(`${where}: ${el.kind} claim ${claim.claimId} declares no entity (entity gate cannot run)`);
        }
      }
      checkEntityBinding(el.label, el.claimId, where);
      // G6: real mechanism labels only.
      if (el.kind === "bar") {
        if (!el.label || isGenericLabel(el.label)) errors.push(`${where}: bar without a real mechanism label`);
        if (el.value === undefined || !el.valueLabel) errors.push(`${where}: bar without a real value/valueLabel`);
        if (!el.claimId) errors.push(`${where}: bar without claimId`);
        if (claim?.entity && el.label && !entitiesInLabel(el.label).includes(claim.entity)) {
          errors.push(`${where}: bar label does not name its claim entity ${claim.entity} ("${el.label}")`);
        }
      }
      if (el.kind === "node" && (!el.label || el.label.trim().length < 4 || isGenericLabel(el.label))) {
        errors.push(`${where}: network node without a real label`);
      }
      if (el.kind === "edge") {
        if (!el.label || el.label.trim().length < 4) errors.push(`${where}: network edge without a mechanism relation label`);
        if (!el.labelRect) errors.push(`${where}: edge without labelRect (label bbox must be explicit to gate overlap)`);
      }
      if (el.kind === "chip" && labelNumbers.length > 0) {
        const target = el.forId ? byId.get(el.forId) : undefined;
        if (!el.forId) errors.push(`${where}: numeric chip without forId`);
        else if (!target) errors.push(`${where}: chip forId "${el.forId}" not found in scene`);
        else if (target.claimId !== el.claimId) {
          errors.push(`${where}: chip claim ${el.claimId ?? "none"} does not match ${el.forId} claim ${target.claimId ?? "none"}`);
        }
      }
    }

    // G7 ratio: bars share one px-per-claim-value scale, so a swapped
    // USD/EUR width pair rejects even when labels/values are untouched.
    const bars = elements.filter((e) => e.kind === "bar" && e.claimId && claims.get(e.claimId));
    if (bars.length > 1) {
      const scales = bars.map((b) => b.rect.w / claims.get(b.claimId!)!.value);
      const lo = Math.min(...scales), hi = Math.max(...scales);
      if (hi / lo > 1 + BAR_SCALE_TOLERANCE) {
        errors.push(`${scene.id}: bar widths not proportional to claim values (px-per-value ${scales.map((s) => s.toFixed(2)).join("/")} — width ratio must equal value ratio)`);
      }
    }

    // --- Overlap: every solid pair + caption/title zones (backstop 4) ---
    const solid = elements.filter((e) => !DECORATIVE_KINDS.has(e.kind));
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        if (overlaps(solid[i].rect, solid[j].rect)) {
          errors.push(`${scene.id}: elements ${solid[i].id} (${solid[i].kind}) and ${solid[j].id} (${solid[j].kind}) overlap`);
        }
      }
      if (overlaps(solid[i].rect, plan.zones.caption)) {
        errors.push(`${scene.id}: element ${solid[i].id} (${solid[i].kind}) overlaps caption zone`);
      }
      if (scene.title && overlaps(solid[i].rect, titleRect)) {
        errors.push(`${scene.id}: element ${solid[i].id} (${solid[i].kind}) overlaps title zone`);
      }
      // Edge label bboxes against solid elements.
      for (const el of elements) {
        if (el.labelRect && el.id !== solid[i].id && overlaps(el.labelRect, solid[i].rect)) {
          errors.push(`${scene.id}: label of ${el.id} overlaps element ${solid[i].id} (${solid[i].kind})`);
        }
      }
    }

    // --- Overlay cues: learner text, entity/number binding, overlap ---
    for (const ov of overlays) {
      const where = `${scene.id}.overlay.${ov.id}`;
      checkLearnerText(ov.text, where, errors);
      if (!(ov.startSec >= 0)) errors.push(`${where}: overlay starts at ${ov.startSec}s < 0`);
      if (!(ov.endSec > ov.startSec)) errors.push(`${where}: overlay end ${ov.endSec}s <= start ${ov.startSec}s`);
      if (ov.endSec > dur + 1e-9) {
        errors.push(`${where}: overlay ends at ${ov.endSec}s > scene duration ${dur}s (stale text hangs on stage)`);
      }
      if (!inSafeZone(ov.rect)) {
        errors.push(`${where}: overlay escapes phone safe zone (clipped) rect=${JSON.stringify(ov.rect)}`);
      }
      const font = ov.fontSize ?? 36;
      const lines = wrapTextLines(ov.text, font, ov.rect.w - 24);
      if (lines.length > 2 || lines.length * (font + 8) > ov.rect.h + 8) {
        errors.push(`${where}: overlay text "${ov.text}" does not fit its box (clipped)`);
      }
      for (const el of solid) {
        if (overlaps(ov.rect, el.rect)) {
          errors.push(`${where}: overlay bbox overlaps element ${el.id} (${el.kind}) — overlay must not cover data/text ("${ov.text}")`);
        }
      }
      if (overlaps(ov.rect, plan.zones.caption)) {
        errors.push(`${where}: overlay overlaps caption zone`);
      }
      if (scene.title && overlaps(ov.rect, titleRect)) {
        errors.push(`${where}: overlay overlaps title zone`);
      }
      checkEntityBinding(ov.text, ov.claimId, where);
      for (const n of numbersInText(ov.text)) {
        const claim = ov.claimId ? claims.get(ov.claimId) : undefined;
        if (!claim || Math.abs(claim.value - n) > 0.01) {
          errors.push(`${where}: overlay number ${n} does not match its claim ${ov.claimId ?? "none"} ("${ov.text}")`);
        }
      }
      // Overlay timing vs its narration cue (title-timing class).
      const oCue = ov.cueId ? cueById.get(ov.cueId) : undefined;
      if (ov.cueId && !oCue) errors.push(`${where}: unknown narration cueId "${ov.cueId}"`);
      if (oCue && oCue.startSec - ov.startSec > maxLead + 1e-9) {
        errors.push(`${where}: overlay leads narration cue ${oCue.id} by ${(oCue.startSec - ov.startSec).toFixed(2)}s > ${maxLead}s max (G9)`);
      }
      if (oCue && ov.claimId && !(oCue.claimIds ?? []).includes(ov.claimId)) {
        errors.push(`${where}: overlay claim ${ov.claimId} is not in cue ${oCue.id} claimIds (overlay/cue claim sync)`);
      }
    }
    for (let i = 0; i < overlays.length; i++) {
      for (let j = i + 1; j < overlays.length; j++) {
        const a = overlays[i], b = overlays[j];
        const timeOverlap = a.startSec < b.endSec && b.startSec < a.endSec;
        if (timeOverlap && overlaps(a.rect, b.rect) && a.text !== b.text) {
          errors.push(`${scene.id}: overlays ${a.id} and ${b.id} overlap in space+time with different text (stale text on stage)`);
        }
      }
    }

    // --- Narration cues: overlap, speech rate, number/entity binding ---
    const sortedCues = [...cues].sort((a, b) => a.startSec - b.startSec);
    for (let i = 0; i < sortedCues.length; i++) {
      const cue = sortedCues[i];
      const where = `${scene.id}.cue.${cue.id}`;
      if (!(cue.endSec > cue.startSec)) errors.push(`${where}: end <= start`);
      if (cue.startSec < 0) errors.push(`${where}: narration starts at ${cue.startSec}s < 0`);
      if (cue.endSec > dur + 1e-9) errors.push(`${where}: narration ends at ${cue.endSec}s > scene duration ${dur}s`);
      if (i > 0 && cue.startSec < sortedCues[i - 1].endSec - 1e-9) {
        errors.push(`${where}: narration cue overlaps previous cue ${sortedCues[i - 1].id}`);
      }
      const rate = speechWordsPerSec(cue.text, cue.startSec, cue.endSec);
      if (rate > maxSpeech + 1e-9) {
        errors.push(`${where}: speech rate ${rate.toFixed(2)} words/s (${countWords(cue.text)} words in ${(cue.endSec - cue.startSec).toFixed(2)}s) > ${maxSpeech} words/s max (narration sanity)`);
      }
      checkFreeText(cue.text, cue.claimIds, where);
      // Every cue needs a real (non-pulse) visual beat overlapping it.
      const hasBeat = events.some((ev) =>
        !isPulseKind(ev.kind) && (ev.cueId === cue.id || !ev.cueId) &&
        ev.startSec < cue.endSec && cue.startSec < ev.endSec);
      if (!hasBeat) {
        errors.push(`${where}: narration cue has no overlapping animation event ("${cue.text}")`);
      }
    }

    // --- Animation events ---
    const intervals: [number, number][] = [];
    for (const ev of events) {
      const where = `${scene.id}.event.${ev.id}`;
      if (!(ev.startSec >= 0)) errors.push(`${where}: event ${ev.kind} starts at ${ev.startSec}s < 0`);
      if (!(ev.endSec > ev.startSec)) errors.push(`${where}: event ${ev.kind} end ${ev.endSec}s <= start ${ev.startSec}s`);
      if (ev.endSec > dur + 1e-9) {
        errors.push(`${where}: event ${ev.kind} ends at ${ev.endSec}s > scene duration ${dur}s (unfinished at scene end)`);
      }
      // Pulse is decoration: it never fills the freeze gate.
      if (!isPulseKind(ev.kind)) {
        intervals.push([Math.max(0, ev.startSec), Math.min(dur, ev.endSec)]);
      }
      if (ev.kind === "morph") {
        if (!ev.easing) errors.push(`${where}: morph without declared easing`);
        if (!ev.fromState || !ev.toState) errors.push(`${where}: morph without fromState/toState`);
        else if (ev.fromState === ev.toState) errors.push(`${where}: morph fromState == toState ("${ev.fromState}") — no transformation`);
        const d = ev.endSec - ev.startSec;
        if (d < 0.3) errors.push(`${where}: morph duration ${d.toFixed(2)}s < 0,3s (snap, not a morph)`);
        if (d > MAX_MORPH_SEC + 1e-9) errors.push(`${where}: morph duration ${d.toFixed(2)}s > ${MAX_MORPH_SEC}s max (mechanism unreadable mid-flight)`);
      }
      // G9 three-layer sync: event must declare its claim, the claim must
      // belong to its cue, and the beat must neither lead the cue start
      // nor finish lagging the cue end by more than 0,5s.
      if (!ev.claimId) {
        errors.push(`${where}: animation event has no claimId (cue/event/caption sync cannot be checked)`);
      } else if (!claims.has(ev.claimId)) {
        errors.push(`${where}: unknown claimId "${ev.claimId}"`);
      }
      const cue = ev.cueId ? cueById.get(ev.cueId) : undefined;
      if (ev.cueId && !cue) errors.push(`${where}: unknown narration cueId "${ev.cueId}"`);
      if (cue) {
        if (cue.startSec - ev.startSec > maxLead + 1e-9) {
          errors.push(`${where}: visual leads narration cue ${cue.id} by ${(cue.startSec - ev.startSec).toFixed(2)}s > ${maxLead}s max (G9)`);
        }
        if (ev.endSec - cue.endSec > maxLag + 1e-9) {
          errors.push(`${where}: visual lags narration cue ${cue.id} — finishes ${(ev.endSec - cue.endSec).toFixed(2)}s after cue end > ${maxLag}s max (G9 lag)`);
        }
        if (ev.claimId && !(cue.claimIds ?? []).includes(ev.claimId)) {
          errors.push(`${where}: event claim ${ev.claimId} is not in cue ${cue.id} claimIds [${(cue.claimIds ?? []).join(", ") || "none"}] (event/cue claim sync)`);
        }
      } else if (!ev.cueId && ev.claimId) {
        const declaring = cues.filter((c) => (c.claimIds ?? []).includes(ev.claimId!));
        if (declaring.length > 0) {
          const first = Math.min(...declaring.map((c) => c.startSec));
          if (first - ev.startSec > maxLead + 1e-9) {
            errors.push(`${where}: visual for claim ${ev.claimId} leads its narration by ${(first - ev.startSec).toFixed(2)}s > ${maxLead}s max (G9)`);
          }
        }
      }
      if (ev.kind === "grow_count" && ev.targetId) {
        const target = byId.get(ev.targetId);
        const claim = target?.claimId ? claims.get(target.claimId) : undefined;
        if (target && claim && ev.endSec > dur + 1e-9) {
          const frac = Math.max(0, Math.min(1, (dur - ev.startSec) / (ev.endSec - ev.startSec)));
          const shown = claim.value * frac;
          errors.push(`${where}: chip ${target.id} count-up unfinished at scene end — shows ~${shown.toFixed(2)} not claim ${claim.valueLabel} (G7)`);
        }
      }
    }

    // Freeze gate (G5) on mechanism motion only — pulses excluded above.
    if (events.length === 0) {
      errors.push(`${scene.id}: no animation events declared (freeze cannot be verified — declare timing)`);
    } else if (intervals.length === 0) {
      errors.push(`${scene.id}: only pulse events declared — pulse is not mechanism motion, freeze cannot be verified (G5)`);
    } else {
      const iv = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
      let cursor = 0;
      for (const [a, b] of iv) {
        if (a - cursor > maxFreeze + 1e-9) {
          errors.push(`${scene.id}: freeze ${(a - cursor).toFixed(2)}s from ${cursor.toFixed(2)}s to ${a.toFixed(2)}s > ${maxFreeze}s max static gap (G5)`);
        }
        cursor = Math.max(cursor, b);
      }
      if (dur - cursor > maxFreeze + 1e-9) {
        errors.push(`${scene.id}: freeze ${(dur - cursor).toFixed(2)}s at scene tail (${cursor.toFixed(2)}s..${dur}s) > ${maxFreeze}s max static gap (G5)`);
      }
    }
  }
  return errors;
}

// A clean production-shaped plan derived from the COFER hook scene: the
// shape Barish's exporter should emit, used by tests as the passing base
// and by INTEGRATION.md as the worked example.
export function buildSampleProductionPlan(): ProductionPlan {
  return {
    topic: "COFER hook — production plan mẫu",
    canvas: { w: 1080, h: 1920 },
    zones: {
      title: { x: 72, y: 84, w: 936, h: 216 },
      stage: { x: 72, y: 330, w: 936, h: 1120 },
      caption: { x: 72, y: 1520, w: 936, h: 200 },
    },
    claims: [
      { claimId: "cofer-usd-share", value: 56.7, valueLabel: "56,70%", entity: "USD" },
      { claimId: "cofer-eur-share", value: 20.6, valueLabel: "20,60%", entity: "EUR" },
      { claimId: "cofer-rest-share", value: 22.7, valueLabel: "22,70%", entity: "REST" },
    ],
    scenes: [{
      id: "prod-hook",
      durationSec: 5,
      title: "Hơn nửa dự trữ thế giới chỉ nằm trong USD",
      titleClaimIds: ["cofer-usd-share"],
      titleCueId: "cue-1",
      titleStartSec: 0,
      caption: "USD chiếm 56,70% dự trữ toàn cầu, euro chỉ 20,60% — vì sao?",
      captionFontSize: 44,
      captionClaimIds: ["cofer-usd-share", "cofer-eur-share"],
      elements: [
        { id: "hero-number", kind: "hero_number", label: "56,70%", value: 56.7, valueLabel: "56,70%", claimId: "cofer-usd-share", rect: { x: 72, y: 560, w: 936, h: 270 }, fontSize: 232 },
        { id: "label-usd", kind: "text", label: "USD — đô la Mỹ", claimId: "cofer-usd-share", rect: { x: 96, y: 958, w: 640, h: 44 }, fontSize: 36 },
        { id: "bar-usd", kind: "bar", label: "USD — đô la Mỹ", value: 56.7, valueLabel: "56,70%", claimId: "cofer-usd-share", rect: { x: 96, y: 1010, w: 697, h: 62 }, fontSize: 34 },
        { id: "chip-usd", kind: "chip", label: "56,70%", claimId: "cofer-usd-share", forId: "bar-usd", rect: { x: 811, y: 1014, w: 190, h: 54 }, fontSize: 34 },
        { id: "label-eur", kind: "text", label: "EUR — euro", claimId: "cofer-eur-share", rect: { x: 96, y: 1138, w: 640, h: 44 }, fontSize: 36 },
        { id: "bar-eur", kind: "bar", label: "EUR — euro", value: 20.6, valueLabel: "20,60%", claimId: "cofer-eur-share", rect: { x: 96, y: 1190, w: 253, h: 62 }, fontSize: 34 },
        { id: "chip-eur", kind: "chip", label: "20,60%", claimId: "cofer-eur-share", forId: "bar-eur", rect: { x: 367, y: 1194, w: 190, h: 54 }, fontSize: 34 },
      ],
      overlayCues: [
        { id: "ov-source", text: "Nguồn: IMF COFER", rect: { x: 96, y: 1340, w: 420, h: 56 }, startSec: 3.4, endSec: 4.9, fontSize: 32 },
      ],
      narrationCues: [
        { id: "cue-1", text: "Hơn nửa dự trữ thế giới nằm trong một đồng tiền.", startSec: 0, endSec: 2.5, claimIds: ["cofer-usd-share"] },
        { id: "cue-2", text: "Đô la Mỹ chiếm 56,70%, euro chỉ 20,60%.", startSec: 2.5, endSec: 5, claimIds: ["cofer-usd-share", "cofer-eur-share"] },
      ],
      animationEvents: [
        { id: "ev-hero", kind: "punch_in", targetId: "hero-number", startSec: 0.1, endSec: 0.9, cueId: "cue-1", claimId: "cofer-usd-share" },
        { id: "ev-hero-count", kind: "grow_count", targetId: "hero-number", startSec: 0.9, endSec: 2.4, cueId: "cue-1", claimId: "cofer-usd-share" },
        { id: "ev-bar-usd", kind: "grow_count", targetId: "bar-usd", startSec: 2.4, endSec: 3.9, cueId: "cue-2", claimId: "cofer-usd-share" },
        { id: "ev-chip-usd", kind: "grow_count", targetId: "chip-usd", startSec: 2.4, endSec: 3.9, cueId: "cue-2", claimId: "cofer-usd-share" },
        { id: "ev-bar-eur", kind: "grow_count", targetId: "bar-eur", startSec: 3.1, endSec: 4.4, cueId: "cue-2", claimId: "cofer-eur-share" },
        { id: "ev-chip-eur", kind: "grow_count", targetId: "chip-eur", startSec: 3.1, endSec: 4.4, cueId: "cue-2", claimId: "cofer-eur-share" },
        { id: "ev-settle", kind: "light_beat", targetId: "bar-usd", startSec: 4.4, endSec: 5, cueId: "cue-2", claimId: "cofer-usd-share" },
      ],
    }],
  };
}
