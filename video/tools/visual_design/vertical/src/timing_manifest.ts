// Timing manifest — package 2c555f6b "Animation bám lời kể kiểu
// manim/3Blue1Brown", hardened in the backstop round (verdict e75d9602).
//
// Contract: every narration sentence has a corresponding mechanism
// transformation, bound three ways — cue.claimIds, event.claimId and the
// on-frame text (title/caption) must agree; the picture neither leads nor
// lags the voice by more than 0,5s; titles are gated like overlays (the
// lock-in title used to appear ~1,5s before its cue); speech rate is
// sanity-checked (<= 4,5 words/s — the old sample ran 5,2 on three cues);
// a pure pulse is not mechanism motion and cannot fill the freeze gate.
//
// Vương owns the real narration timing; his manifest + VieNeu audio had
// NOT arrived in the hub inbox as of 2026-12-16 late evening, so
// buildSampleTimingManifest() is a hand-built COFER narration rhythm for
// the 20s sample. Sync against the real voice track is NOT VERIFIED /
// NOT_EVALUATED until Vương's timing replaces the sample numbers (schema
// stays the same — only startSec/endSec change). G8/G10 NOT_RUN.

import type { Claim } from "./visual_scenes_vertical.ts";
import {
  MAX_FREEZE_SEC, MAX_VISUAL_LEAD_SEC, MAX_VISUAL_LAG_SEC,
  MAX_SPEECH_WORDS_PER_SEC, MAX_MORPH_SEC,
  entitiesInLabel, numbersInText, checkLearnerText, isPulseKind,
  speechWordsPerSec, countWords,
} from "./visual_scenes_vertical.ts";

export type ManifestNarrationCue = {
  id: string;
  text: string;
  startSec: number; // timeline-absolute
  endSec: number;
  claimIds: string[];
};

export type ManifestAnimationEvent = {
  id: string;
  kind: string; // punch_in | grow_count | morph | light_beat | slide | drain
  sceneId: string;
  cueId: string; // narration cue this beat visualizes
  claimId: string; // mandatory: claim this beat visualizes (3-layer sync)
  targetId?: string;
  startSec: number; // timeline-absolute
  endSec: number;
  easing?: string; // required for morph; allowed set below
  fromState?: string; // morph only
  toState?: string; // morph only
};

export type ManifestScene = {
  id: string;
  title: string;
  startSec: number;
  endSec: number;
  mechanismState: string; // e.g. "shares-bars" | "lockin-network" | "peg-vault"
};

// On-frame title as a timed, claim-bound cue — not a scene decoration.
// A title may not appear more than maxLead before its narration cue
// (backstop: "lockin" title at 6,0s led cue-4 content at 7,5s by ~1,5s).
export type ManifestTitleCue = {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  cueId: string; // narration cue this title belongs to
  claimIds: string[];
};

export type TimingManifest = {
  topic: string;
  totalDurationSec: number;
  timingSource: string; // who produced the cue timings (honesty field)
  claims: Claim[];
  scenes: ManifestScene[];
  titleCues: ManifestTitleCue[];
  narrationCues: ManifestNarrationCue[];
  animationEvents: ManifestAnimationEvent[];
};

export const ALLOWED_EASINGS = new Set([
  "linear", "ease-in", "ease-out", "ease-in-out", "ease-out-back", "spring",
]);

export type ManifestGateOptions = {
  maxFreezeSec?: number;
  maxVisualLeadSec?: number;
  maxVisualLagSec?: number;
  maxSpeechWordsPerSec?: number;
};

export function validateTimingManifest(m: TimingManifest, opts: ManifestGateOptions = {}): string[] {
  const errors: string[] = [];
  const maxFreeze = opts.maxFreezeSec ?? MAX_FREEZE_SEC;
  const maxLead = opts.maxVisualLeadSec ?? MAX_VISUAL_LEAD_SEC;
  const maxLag = opts.maxVisualLagSec ?? MAX_VISUAL_LAG_SEC;
  const maxSpeech = opts.maxSpeechWordsPerSec ?? MAX_SPEECH_WORDS_PER_SEC;
  const claims = new Map((m.claims ?? []).map((c) => [c.claimId, c]));
  const scenes = new Map((m.scenes ?? []).map((s) => [s.id, s]));
  const cues = new Map((m.narrationCues ?? []).map((c) => [c.id, c]));

  if (!(m.totalDurationSec > 0)) errors.push("manifest totalDurationSec must be > 0");
  if (!m.timingSource) errors.push("manifest timingSource missing (who timed the narration?)");
  for (const c of m.claims ?? []) {
    if (!c.entity) errors.push(`claim ${c.claimId}: declares no entity (entity gate cannot run)`);
  }
  for (const sc of m.scenes ?? []) {
    if (sc.title) checkLearnerText(sc.title, `scene ${sc.id}.title`, errors);
  }
  // Scene titles without timed title cues are ungated text on frame.
  if ((m.scenes ?? []).some((s) => s.title) && !(m.titleCues?.length)) {
    errors.push("manifest has scene titles but no titleCues (title timing/claim sync cannot be checked)");
  }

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

  // --- Narration cues: overlap (any), speech rate, claim binding, beat ---
  const sortedCues = [...(m.narrationCues ?? [])].sort((a, b) => a.startSec - b.startSec);
  for (let i = 0; i < sortedCues.length; i++) {
    const cue = sortedCues[i];
    if (!(cue.endSec > cue.startSec)) errors.push(`cue ${cue.id}: end ${cue.endSec}s <= start ${cue.startSec}s`);
    if (cue.startSec < 0 || cue.endSec > m.totalDurationSec + 1e-9) {
      errors.push(`cue ${cue.id}: [${cue.startSec},${cue.endSec}] outside timeline 0..${m.totalDurationSec}`);
    }
    if (i > 0 && cue.startSec < sortedCues[i - 1].endSec - 1e-9) {
      errors.push(`cue ${cue.id}: overlaps previous narration cue`);
    }
    const rate = speechWordsPerSec(cue.text, cue.startSec, cue.endSec);
    if (rate > maxSpeech + 1e-9) {
      errors.push(`cue ${cue.id}: speech rate ${rate.toFixed(2)} words/s (${countWords(cue.text)} words in ${(cue.endSec - cue.startSec).toFixed(2)}s) > ${maxSpeech} words/s max (narration sanity)`);
    }
    // Numbers/entities spoken must be claimed: 99,99% in cue text, or a
    // numeric cue with empty claimIds, rejects here.
    checkFreeText(cue.text, cue.claimIds, `cue ${cue.id}`);
    const beats = (m.animationEvents ?? []).filter((ev) =>
      !isPulseKind(ev.kind) && ev.cueId === cue.id &&
      ev.startSec < cue.endSec && cue.startSec < ev.endSec);
    if (beats.length === 0) {
      errors.push(`cue ${cue.id}: narration sentence has no overlapping animation event ("${cue.text}")`);
    }
  }

  // --- Title cues: learner text, claim binding, lead vs bound cue ---
  for (const tc of m.titleCues ?? []) {
    const where = `title ${tc.id}`;
    checkLearnerText(tc.text, where, errors);
    if (!(tc.endSec > tc.startSec)) errors.push(`${where}: end ${tc.endSec}s <= start ${tc.startSec}s`);
    if (tc.startSec < 0 || tc.endSec > m.totalDurationSec + 1e-9) {
      errors.push(`${where}: [${tc.startSec},${tc.endSec}] outside timeline 0..${m.totalDurationSec}`);
    }
    checkFreeText(tc.text, tc.claimIds, where);
    const cue = cues.get(tc.cueId);
    if (!cue) errors.push(`${where}: unknown narration cueId "${tc.cueId}"`);
    else {
      if (cue.startSec - tc.startSec > maxLead + 1e-9) {
        errors.push(`${where}: title appears at ${tc.startSec}s, leading its narration cue ${cue.id} (${cue.startSec}s) by ${(cue.startSec - tc.startSec).toFixed(2)}s > ${maxLead}s max (G9 title timing)`);
      }
      for (const id of tc.claimIds ?? []) {
        if (!(cue.claimIds ?? []).includes(id)) {
          errors.push(`${where}: title claim ${id} is not in cue ${cue.id} claimIds (title/cue claim sync)`);
        }
      }
    }
  }

  // --- Animation events: claim sync, lead+lag, morph, scene bounds ---
  const intervals: [number, number][] = [];
  for (const ev of m.animationEvents ?? []) {
    const where = `event ${ev.id}`;
    if (!(ev.endSec > ev.startSec)) errors.push(`${where}: end ${ev.endSec}s <= start ${ev.startSec}s`);
    if (ev.startSec < 0) errors.push(`${where}: starts at ${ev.startSec}s < 0`);
    const scene = scenes.get(ev.sceneId);
    if (!scene) errors.push(`${where}: unknown sceneId "${ev.sceneId}"`);
    else {
      if (ev.startSec < scene.startSec - 1e-9) {
        errors.push(`${where}: starts at ${ev.startSec}s before scene ${scene.id} start ${scene.startSec}s`);
      }
      if (ev.endSec > scene.endSec + 1e-9) {
        errors.push(`${where}: ends at ${ev.endSec}s > scene ${scene.id} end ${scene.endSec}s (unfinished at scene end)`);
      }
    }
    if (!ev.claimId) {
      errors.push(`${where}: animation event has no claimId (cue/event/caption sync cannot be checked)`);
    } else if (!claims.has(ev.claimId)) {
      errors.push(`${where}: unknown claimId "${ev.claimId}"`);
    }
    const cue = cues.get(ev.cueId);
    if (!cue) errors.push(`${where}: unknown narration cueId "${ev.cueId}"`);
    else {
      if (cue.startSec - ev.startSec > maxLead + 1e-9) {
        errors.push(`${where}: visual leads narration cue ${cue.id} by ${(cue.startSec - ev.startSec).toFixed(2)}s > ${maxLead}s max (G9)`);
      }
      if (ev.endSec - cue.endSec > maxLag + 1e-9) {
        errors.push(`${where}: visual lags narration cue ${cue.id} — finishes ${(ev.endSec - cue.endSec).toFixed(2)}s after cue end > ${maxLag}s max (G9 lag)`);
      }
      if (ev.claimId && !(cue.claimIds ?? []).includes(ev.claimId)) {
        errors.push(`${where}: event claim ${ev.claimId} is not in cue ${cue.id} claimIds [${(cue.claimIds ?? []).join(", ") || "none"}] (event/cue claim sync)`);
      }
    }
    if (ev.kind === "morph") {
      if (!ev.easing) errors.push(`${where}: morph without declared easing`);
      else if (!ALLOWED_EASINGS.has(ev.easing)) errors.push(`${where}: morph easing "${ev.easing}" not in allowed set`);
      if (!ev.fromState || !ev.toState) errors.push(`${where}: morph without fromState/toState`);
      else if (ev.fromState === ev.toState) errors.push(`${where}: morph fromState == toState ("${ev.fromState}") — no transformation`);
      const d = ev.endSec - ev.startSec;
      if (d < 0.3) errors.push(`${where}: morph duration ${d.toFixed(2)}s < 0,3s (snap, not a morph)`);
      if (d > MAX_MORPH_SEC + 1e-9) errors.push(`${where}: morph duration ${d.toFixed(2)}s > ${MAX_MORPH_SEC}s max (mechanism unreadable mid-flight)`);
    }
    // Pulse is decoration: excluded from freeze coverage.
    if (!isPulseKind(ev.kind)) {
      intervals.push([Math.max(0, ev.startSec), Math.min(m.totalDurationSec, ev.endSec)]);
    }
  }

  // Freeze gate over the whole timeline: picture never stands still, and
  // repeated declared pulses cannot paper over a static mechanism.
  if ((m.animationEvents ?? []).length === 0) {
    errors.push("manifest has no animation events (freeze cannot be verified)");
  } else if (intervals.length === 0) {
    errors.push("manifest has only pulse events — pulse is not mechanism motion, freeze cannot be verified");
  } else {
    const iv = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    let cursor = 0;
    for (const [a, b] of iv) {
      if (a - cursor > maxFreeze + 1e-9) {
        errors.push(`freeze ${(a - cursor).toFixed(2)}s from ${cursor.toFixed(2)}s to ${a.toFixed(2)}s > ${maxFreeze}s max static gap`);
      }
      cursor = Math.max(cursor, b);
    }
    if (m.totalDurationSec - cursor > maxFreeze + 1e-9) {
      errors.push(`freeze ${(m.totalDurationSec - cursor).toFixed(2)}s at timeline tail (${cursor.toFixed(2)}s..${m.totalDurationSec}s) > ${maxFreeze}s max static gap`);
    }
  }
  return errors;
}

// 20s COFER hook sample, retimed in the backstop round so every cue is
// speakable (<= ~3,6 words/s; was 5,2 on three cues) and every title
// appears on its cue's beat. Cue timings are a hand-built narration
// rhythm pending Vương's real voice timing — NOT VERIFIED against audio,
// G9 voice sync NOT_EVALUATED, G8/G10 NOT_RUN. Scene states morph:
// shares-bars -> lockin-network -> peg-vault -> shares-recap.
export function buildSampleTimingManifest(): TimingManifest {
  const USD = "cofer-usd-share", EUR = "cofer-eur-share";
  return {
    topic: "COFER — vì sao USD chiếm ưu thế (hook 20s bám lời kể)",
    totalDurationSec: 20,
    timingSource: "sample-hand-built (chờ timing thật của Vương — chưa có trong hub inbox 2026-12-16; giọng thật NOT_EVALUATED)",
    claims: [
      { claimId: USD, value: 56.7, valueLabel: "56,70%", entity: "USD" },
      { claimId: EUR, value: 20.6, valueLabel: "20,60%", entity: "EUR" },
      { claimId: "cofer-rest-share", value: 22.7, valueLabel: "22,70%", entity: "REST" },
    ],
    scenes: [
      { id: "hook-shares", title: "Hơn nửa dự trữ thế giới chỉ nằm trong USD", startSec: 0, endSec: 7.8, mechanismState: "shares-bars" },
      { id: "lockin", title: "Càng nhiều người dùng USD, càng khó rời bỏ", startSec: 5.5, endSec: 12.8, mechanismState: "lockin-network" },
      { id: "peg-vault", title: "Giữ tỷ giá đứng yên không hề miễn phí", startSec: 12.8, endSec: 18.2, mechanismState: "peg-vault" },
      { id: "recap", title: "Vòng khóa tự nuôi chính nó", startSec: 18.2, endSec: 20, mechanismState: "shares-recap" },
    ],
    titleCues: [
      { id: "title-hook", text: "Hơn nửa dự trữ thế giới chỉ nằm trong USD", startSec: 0, endSec: 5.5, cueId: "cue-1", claimIds: [USD] },
      // Lock-in title lands WITH cue-4 (7,8s), not at scene/morph start —
      // the backstop defect was this title leading its content by ~1,5s.
      { id: "title-lockin", text: "Càng nhiều người dùng USD, càng khó rời bỏ", startSec: 7.8, endSec: 12.8, cueId: "cue-4", claimIds: [USD] },
      { id: "title-peg", text: "Giữ tỷ giá đứng yên không hề miễn phí", startSec: 12.8, endSec: 18.2, cueId: "cue-6", claimIds: [] },
      { id: "title-recap", text: "Vòng khóa tự nuôi chính nó", startSec: 18.2, endSec: 20, cueId: "cue-8", claimIds: [] },
    ],
    narrationCues: [
      { id: "cue-1", text: "Hơn nửa dự trữ thế giới nằm trong một đồng tiền.", startSec: 0, endSec: 3.1, claimIds: [USD] },
      { id: "cue-2", text: "Đô la Mỹ chiếm 56,70%, euro chỉ 20,60%.", startSec: 3.1, endSec: 5.5, claimIds: [USD, EUR] },
      { id: "cue-3", text: "Vì sao không ai rời bỏ được nó?", startSec: 5.5, endSec: 7.8, claimIds: [USD] },
      { id: "cue-4", text: "Dự trữ, thanh toán, nợ — tất cả khóa vào USD.", startSec: 7.8, endSec: 10.5, claimIds: [USD] },
      { id: "cue-5", text: "Mỗi vòng dùng chung, vòng khóa càng chắc.", startSec: 10.5, endSec: 12.8, claimIds: [USD] },
      { id: "cue-6", text: "Giữ tỷ giá yên, ngân hàng trung ương bán dự trữ.", startSec: 12.8, endSec: 15.9, claimIds: [USD] },
      { id: "cue-7", text: "Két vơi dần — giá của sự đứng yên.", startSec: 15.9, endSec: 18.2, claimIds: [USD] },
      { id: "cue-8", text: "Và 56,70% tự nuôi chính nó.", startSec: 18.2, endSec: 20, claimIds: [USD] },
    ],
    animationEvents: [
      { id: "ev-coin-punch", kind: "punch_in", sceneId: "hook-shares", cueId: "cue-1", claimId: USD, targetId: "coin-hero", startSec: 0.05, endSec: 0.8, easing: "ease-out-back" },
      { id: "ev-hero-count", kind: "grow_count", sceneId: "hook-shares", cueId: "cue-1", claimId: USD, targetId: "hero-number", startSec: 0.15, endSec: 2.9, easing: "ease-out" },
      { id: "ev-pool-fill", kind: "grow_count", sceneId: "hook-shares", cueId: "cue-1", claimId: USD, targetId: "reserve-pool", startSec: 0.6, endSec: 3.1, easing: "ease-out" },
      { id: "ev-bars-grow", kind: "grow_count", sceneId: "hook-shares", cueId: "cue-2", claimId: USD, targetId: "bars", startSec: 3.15, endSec: 5.3, easing: "ease-out" },
      { id: "ev-bars-eur", kind: "grow_count", sceneId: "hook-shares", cueId: "cue-2", claimId: EUR, targetId: "bar-eur", startSec: 3.15, endSec: 5.3, easing: "ease-out" },
      { id: "ev-morph-bars-network", kind: "morph", sceneId: "lockin", cueId: "cue-3", claimId: USD, targetId: "bars-to-nodes", startSec: 5.9, endSec: 7.6, easing: "ease-in-out", fromState: "shares-bars", toState: "lockin-network" },
      { id: "ev-question-rise", kind: "fade_rise", sceneId: "hook-shares", cueId: "cue-3", claimId: USD, targetId: "question-mark", startSec: 5.5, endSec: 6.4, easing: "ease-out" },
      { id: "ev-edges-light", kind: "light_beat", sceneId: "lockin", cueId: "cue-4", claimId: USD, targetId: "edges", startSec: 7.8, endSec: 10.4, easing: "linear" },
      { id: "ev-nodes-beat", kind: "light_beat", sceneId: "lockin", cueId: "cue-5", claimId: USD, targetId: "nodes", startSec: 10.5, endSec: 12.7, easing: "linear" },
      { id: "ev-morph-network-vault", kind: "morph", sceneId: "peg-vault", cueId: "cue-6", claimId: USD, targetId: "nodes-to-vault", startSec: 12.8, endSec: 14.2, easing: "ease-in-out", fromState: "lockin-network", toState: "peg-vault" },
      { id: "ev-knob-slide", kind: "slide", sceneId: "peg-vault", cueId: "cue-6", claimId: USD, targetId: "knob", startSec: 14.2, endSec: 15.8, easing: "ease-out" },
      { id: "ev-vault-drain", kind: "drain", sceneId: "peg-vault", cueId: "cue-7", claimId: USD, targetId: "vault", startSec: 15.9, endSec: 18.1, easing: "ease-in-out" },
      { id: "ev-morph-vault-recap", kind: "morph", sceneId: "recap", cueId: "cue-8", claimId: USD, targetId: "vault-to-hero", startSec: 18.2, endSec: 19.0, easing: "ease-in-out", fromState: "peg-vault", toState: "shares-recap" },
      { id: "ev-recap-count", kind: "grow_count", sceneId: "recap", cueId: "cue-8", claimId: USD, targetId: "hero-number", startSec: 18.2, endSec: 20.0, easing: "ease-out" },
    ],
  };
}
