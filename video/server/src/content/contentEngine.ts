/**
 * Content Intelligence Engine — topic → scripts → hook → story → retention → facts → gate.
 */
import fs from "node:fs";
import path from "node:path";
import { generateTopicIdeas, selectBestTopic } from "./topicIntelligence.js";
import { buildThreeScripts, selectStrongestScript } from "./multiScript.js";
import { generateHooks, selectBestHook } from "./hookEngine.js";
import { buildStoryBeats, storyToSpokenScript } from "./storyArchitect.js";
import { analyzeRetention } from "./retentionEngine.js";
import { extractClaimsFromScript } from "./factCheck.js";
import { scoreContent } from "./contentScore.js";
import { fitListPromise } from "./listCoverage.js";
import { normalizeRequestedDurationSec } from "../pipeline/durationIntegrity.js";
import { isMetaResearchText } from "./researchSanitize.js";
import { buildBrandAwareScripts, resolveBrandId } from "./brands/brandScripts.js";
import { XAM_NHUNG_CO_TAM } from "./brands/xamNhungCoTam.js";
import type { ContentJobReport, ScriptVariant } from "./types.js";
import type { PromptAgentHints } from "../prompts/types.js";
import { logger } from "../utils/logger.js";
import { freeAgentChat, extractJson } from "../agents/freeLlmAssist.js";
const sanitizeMathBitsDurationClaims = (s: string, _sec?: number) => s;
const sanitizeMathBitsTopic = (s: string) => s;
import { shouldAttachDomainVisuals } from "../domains/attachDomainVisuals.js";
const isAlgorithmVisualBrief = (_t: unknown) => false;

export interface ResolveContentInput {
  jobId: string;
  topic: string;
  language?: string;
  category?: string;
  styleHint?: string;
  brandId?: string;
  nicheId?: string;
  hookStyle?: string;
  scriptTemplateId?: string;
  researchSummary?: string;
  researchClaims?: Array<{ claim: string; confidence?: number; sources?: string[]; verified?: boolean }>;
  durationTargetSec?: number;
  workDir: string;
  historyTitles?: string[];
  /** Spoken scripts from earlier jobs. Repeated sentences are dropped. */
  priorScripts?: string[];
  /** Prior QA self-improve patches injected into creative prompts. */
  lessonPatches?: string[];
  /** M17.1 Prompt Intelligence craft hints for topic/script/hook enrich. */
  promptHints?: PromptAgentHints;
}

export class ContentIntelligenceEngine {
  async resolveAll(input: ResolveContentInput): Promise<ContentJobReport> {
    const language = (input.language || "vi").toLowerCase();
    fs.mkdirSync(input.workDir, { recursive: true });

    // Optional FreeLLM topic angles (no fake stats — prompt forbids numbers-as-trends)
    let extraIdeas: string[] = [];
    try {
      const vi = language.startsWith("vi");
      const lessonBit = (input.lessonPatches || [])
        .map((p) => String(p || "").trim())
        .filter(Boolean)
        .slice(0, 4)
        .join(" | ");
      const researchCraft = input.promptHints?.researchHint
        ? vi
          ? `\nGợi ý research: ${input.promptHints.researchHint.slice(0, 240)}`
          : `\nResearch craft: ${input.promptHints.researchHint.slice(0, 240)}`
        : "";
      const prompt = vi
        ? `Đề xuất 3 góc topic short-form cho: "${input.topic}".
Chỉ trả JSON: {"ideas":["...","...","..."]}
Không bịa % trend, view, thống kê.${lessonBit ? `\nBài học QA trước: ${lessonBit.slice(0, 360)}` : ""}${researchCraft}`
        : `Suggest 3 short-form topic angles for: "${input.topic}".
JSON only: {"ideas":["...","...","..."]}
Do NOT invent trend %, views, or statistics.${lessonBit ? `\nPrior QA lessons: ${lessonBit.slice(0, 360)}` : ""}${researchCraft}`;
      const live = await freeAgentChat(prompt, { label: "ContentTopicIntel" });
      if (live) {
        const parsed = extractJson<{ ideas?: string[] }>(live.content);
        if (Array.isArray(parsed?.ideas)) extraIdeas = parsed!.ideas!.map(String).slice(0, 3);
      }
    } catch {
      /* local bank only */
    }

    const topicIdeas = generateTopicIdeas({
      seedTopic: input.topic,
      language,
      category: input.category || input.styleHint,
      extraIdeas,
      historyTitles: input.historyTitles,
    });
    let selectedTopic = selectBestTopic(topicIdeas);

    const safeSummary = isMetaResearchText(input.researchSummary || "")
      ? undefined
      : input.researchSummary;
    const claimsForScripts = (input.researchClaims || [])
      .map((c) => c.claim)
      .filter((c) => c && !isMetaResearchText(c));
    const brandId = resolveBrandId({
      brandId: input.brandId,
      styleHint: input.styleHint,
      category: input.category,
    });
    // Detect board topics early — lock local educational scripts (no brand curiosity / FreeLLM drift).
    const boardTopic =
      shouldAttachDomainVisuals(input.topic) ||
      shouldAttachDomainVisuals(selectedTopic.title) ||
      isAlgorithmVisualBrief({ topic: input.topic, brandId: brandId || undefined }) ||
      isAlgorithmVisualBrief({ topic: selectedTopic.title, brandId: brandId || undefined });

    const brandScripts = boardTopic
      ? []
      : buildBrandAwareScripts({
          topic: selectedTopic.title,
          language,
          brandId: brandId || undefined,
          styleHint: input.styleHint,
          hookStyle: input.hookStyle,
          scriptTemplateId: input.scriptTemplateId,
          researchSummary: safeSummary,
          claims: claimsForScripts,
          priorScripts: input.priorScripts,
        });
    let scripts =
      brandScripts.length >= 3
        ? brandScripts
        : buildThreeScripts({
            topic: selectedTopic.title,
            language,
            researchSummary: safeSummary,
            claims: claimsForScripts,
          });

    // FreeLLM rewrite can invent off-topic body (WASM on memory topics) — skip for board Create.
    if (!boardTopic) {
      scripts = await this.maybeEnrichScripts(
        scripts,
        selectedTopic.title,
        language,
        input.researchSummary,
        input.promptHints,
        input.priorScripts
      );
    }

    const lockedTpl = input.scriptTemplateId
      ? XAM_NHUNG_CO_TAM.scriptTemplates.find((t) => t.id === input.scriptTemplateId)
      : undefined;
    const brandPrefer =
      brandId === "xam-nhung-co-tam"
        ? lockedTpl?.preferStyle || XAM_NHUNG_CO_TAM.scriptTemplates[0]?.preferStyle
        : undefined;
    const preferStyle = boardTopic ? ("educational" as const) : brandPrefer;
    const selectedScript = selectStrongestScript(scripts, {
      niche: boardTopic ? "education" : selectedTopic.niche,
      preferStyle,
    });

    let selectedHook: import("./types.js").HookCandidate;
    let hooks: import("./types.js").HookCandidate[] = [];
    if (boardTopic) {
      // Lock educational hook — never "bạn có đang làm sai …?" lifestyle openers.
      selectedHook = {
        text: selectedScript.hook,
        style: "educational",
        strengthScore: 85,
        misleadingRisk: 0,
        relevant: true,
        rationale: "Board topic — locked educational hook (no curiosity lifestyle templates).",
      };
      const altEduHook: import("./types.js").HookCandidate = {
        text:
          language === "en"
            ? `${selectedTopic.title}: step-by-step visual breakdown.`
            : `${selectedTopic.title}: trực quan từng bước.`,
        style: "educational",
        strengthScore: 80,
        misleadingRisk: 0,
        relevant: true,
        rationale: "Secondary educational hook (no curiosity lifestyle templates).",
      };
      hooks = [selectedHook, altEduHook];
    } else {
      const brandHookExtras =
        brandId === "xam-nhung-co-tam"
          ? XAM_NHUNG_CO_TAM.hooks.slice(0, 3).map((h) =>
              h.templateVi
                .replace(/\{label\}/g, selectedTopic.title.slice(0, 40))
                .replace(/\{topic\}/g, selectedTopic.title.slice(0, 40))
            )
          : [];
      hooks = generateHooks({
        topic: selectedTopic.title,
        script: selectedScript,
        language,
        extra: [
          ...(selectedScript.style === "curiosity" ? [] : [selectedScript.hook]),
          ...brandHookExtras,
        ],
      });
      hooks = await this.maybeEnrichHooks(
        hooks,
        selectedTopic.title,
        language,
        selectedScript.hook,
        input.promptHints
      );
      selectedHook = selectBestHook(hooks);
    }

    let story = buildStoryBeats({
      hook: selectedHook.text,
      script: { ...selectedScript, hook: selectedHook.text },
      topic: selectedTopic.title,
      language,
      durationTargetSec: input.durationTargetSec,
    });

    let spoken = storyToSpokenScript(
      story.map((b) => (b.role === "hook" ? { ...b, text: selectedHook.text } : b)),
      input.durationTargetSec
    );
    const retention = analyzeRetention({ script: spoken, beats: story, language });
    spoken = retention.optimizedScript;

    // Promised-N coverage ("3 bước" → Bước 1/2/3 within the word budget, or lower the promise).
    const listFit = fitListPromise({
      hook: selectedHook.text,
      body: stripHookEcho(spoken, selectedHook.text),
      cta: selectedScript.cta,
      language,
      durationSec: normalizeRequestedDurationSec(input.durationTargetSec ?? 22, 22),
    });
    if (listFit.changed) {
      const fittedHook = listFit.hook;
      selectedHook = { ...selectedHook, text: fittedHook };
      story = story.map((b) => (b.role === "hook" ? { ...b, text: fittedHook } : b));
      spoken = listFit.body;
    }

    // Rebuild final script — dedupe CTA if retention/spoken already ends with it
    selectedTopic = {
      ...selectedTopic,
      title: sanitizeMathBitsTopic(selectedTopic.title) || selectedTopic.title,
    };
    selectedHook = {
      ...selectedHook,
      text: sanitizeMathBitsDurationClaims(selectedHook.text),
    };
    const optimizedScript = sanitizeMathBitsDurationClaims(
      dedupeSpokenScript(
        [
          selectedHook.text,
          stripHookEcho(spoken, selectedHook.text),
          listFit.changed ? listFit.cta : selectedScript.cta,
        ]
          .map((x) => x.trim())
          .filter(Boolean)
          .join(" ")
      )
    );

    const claims = extractClaimsFromScript(optimizedScript, input.researchClaims);
    const scored = scoreContent({
      hook: selectedHook,
      script: {
        ...selectedScript,
        hook: selectedHook.text,
        fullText: optimizedScript,
        wordCount: optimizedScript.split(/\s+/).length,
      },
      story,
      retentionIssues: retention.issues,
      claims,
    });

    // One regeneration pass if gate fails (swap to next script style)
    let contentPassed = scored.contentPassed;
    let failReasons = scored.failReasons;
    let scores = scored.scores;
    let finalScript = optimizedScript;
    let finalSelected = selectedScript;
    let finalHook = selectedHook;
    let finalStory = story;
    let finalRetention = retention.issues;
    let finalClaims = claims;

    if (!contentPassed) {
      const alt = scripts.find((s) => s.style !== selectedScript.style) || selectedScript;
      const altHooks = generateHooks({ topic: selectedTopic.title, script: alt, language });
      let altHook = selectBestHook(altHooks);
      let altStory = buildStoryBeats({
        hook: altHook.text,
        script: { ...alt, hook: altHook.text },
        topic: selectedTopic.title,
        language,
        durationTargetSec: input.durationTargetSec,
      });
      let altSpoken = storyToSpokenScript(altStory, input.durationTargetSec);
      const altRet = analyzeRetention({ script: altSpoken, beats: altStory, language });
      const altFit = fitListPromise({
        hook: altHook.text,
        body: stripHookEcho(altRet.optimizedScript, altHook.text),
        cta: alt.cta,
        language,
        durationSec: normalizeRequestedDurationSec(input.durationTargetSec ?? 22, 22),
      });
      let altBody = altRet.optimizedScript;
      let altCta = alt.cta;
      if (altFit.changed) {
        const fittedHook = altFit.hook;
        altHook = { ...altHook, text: fittedHook };
        altStory = altStory.map((b) => (b.role === "hook" ? { ...b, text: fittedHook } : b));
        altBody = altFit.body;
        altCta = altFit.cta;
      }
      altSpoken = dedupeSpokenScript(
        [altHook.text, stripHookEcho(altBody, altHook.text), altCta].join(" ")
      );
      const altClaims = extractClaimsFromScript(altSpoken, input.researchClaims);
      const altScored = scoreContent({
        hook: altHook,
        script: { ...alt, hook: altHook.text, fullText: altSpoken, wordCount: altSpoken.split(/\s+/).length },
        story: altStory,
        retentionIssues: altRet.issues,
        claims: altClaims,
      });
      const altOverall =
        typeof altScored.scores.overall === "number" && Number.isFinite(altScored.scores.overall)
          ? altScored.scores.overall
          : -1;
      const curOverall =
        typeof scores.overall === "number" && Number.isFinite(scores.overall) ? scores.overall : -1;
      if (altOverall >= curOverall) {
        contentPassed = altScored.contentPassed;
        failReasons = altScored.failReasons;
        scores = altScored.scores;
        finalScript = altSpoken;
        finalSelected = alt;
        finalHook = altHook;
        finalStory = altStory;
        finalRetention = altRet.issues;
        finalClaims = altClaims;
      }
    }

    const report: ContentJobReport = {
      jobId: input.jobId,
      seedTopic: input.topic,
      selectedTopic,
      topicIdeas,
      scripts,
      selectedScript: {
        ...finalSelected,
        hook: finalHook.text,
        fullText: finalScript,
        wordCount: finalScript.split(/\s+/).length,
      },
      hooks,
      selectedHook: finalHook,
      story: finalStory,
      retentionIssues: finalRetention,
      optimizedScript: finalScript,
      claims: finalClaims,
      scores,
      contentPassed,
      failReasons,
      language,
    };

    fs.writeFileSync(path.join(input.workDir, "content_report.json"), JSON.stringify(report, null, 2), "utf8");
    logger.info("content intelligence resolved", {
      jobId: input.jobId,
      topic: selectedTopic.title,
      style: finalSelected.style,
      overall: scores.overall,
      contentPassed,
    });
    return report;
  }

  private async maybeEnrichScripts(
    scripts: ScriptVariant[],
    topic: string,
    language: string,
    research?: string,
    promptHints?: PromptAgentHints,
    priorScripts?: string[]
  ): Promise<ScriptVariant[]> {
    const vi = language.startsWith("vi");
    const priors = (priorScripts || []).map((s) => s.trim()).filter(Boolean);
    const avoid = priors
      .map((s) => s.replace(/\s+/g, " ").trim().slice(0, 140))
      .filter(Boolean)
      .slice(0, 3)
      .join(" | ");
    const craft = promptHints?.scriptHint
      ? `\nCraft guidance: ${promptHints.scriptHint.slice(0, 280)}`
      : "";
    const avoidLine = avoid
      ? vi
        ? `\nKhông lặp các câu đã dùng: ${avoid}`
        : `\nDo not repeat lines already used: ${avoid}`
      : "";
    const prompt = vi
      ? `Viết 3 biến thể voiceover ngắn (mỗi cái hook+body+cta) về "${topic}".
Research: ${(research || "").slice(0, 200)}${craft}${avoidLine}
JSON: {"variants":[{"style":"curiosity|storytelling|educational","hook":"...","body":"...","cta":"..."}]}
Không bịa số liệu/%/view. Mỗi biến thể phải khác các video trước.`
      : `Write 3 short voiceover variants (hook+body+cta each) about "${topic}".
Research: ${(research || "").slice(0, 200)}${craft}${avoidLine}
JSON: {"variants":[{"style":"curiosity|storytelling|educational","hook":"...","body":"...","cta":"..."}]}
Do NOT invent statistics, %, or view counts. Each variant must differ from earlier videos.`;
    try {
      const live = await freeAgentChat(prompt, { label: "ContentMultiScript" });
      if (!live) return scripts;
      const parsed = extractJson<{
        variants?: Array<{ style?: string; hook?: string; body?: string; cta?: string }>;
      }>(live.content);
      if (!Array.isArray(parsed?.variants) || parsed!.variants!.length < 2) return scripts;
      const byStyle = new Map(scripts.map((s) => [s.style, s]));
      for (const v of parsed!.variants!) {
        const style = String(v.style || "") as ScriptVariant["style"];
        if (!byStyle.has(style) || !v.hook || !v.body) continue;
        const cta = String(v.cta || byStyle.get(style)!.cta);
        const fullText = dedupeSpokenScript([v.hook, v.body, cta].join(" "));
        // Reject FreeLLM variants that promise N items but under-deliver
        const { detectListCoverageGap } = await import("./contentScore.js");
        if (detectListCoverageGap(fullText)) continue;
        if (/tiết sai chỗ/i.test(String(v.hook))) continue;
        const { scriptTooClose } = await import("./priorProductions.js");
        if (scriptTooClose(fullText, priors)) continue;
        byStyle.set(style, {
          ...byStyle.get(style)!,
          hook: String(v.hook).trim(),
          body: String(v.body).trim(),
          cta,
          fullText,
          wordCount: fullText.split(/\s+/).length,
        });
      }
      return scripts.map((s) => byStyle.get(s.style) || s);
    } catch {
      return scripts;
    }
  }

  /** Optional FreeLLM hook alts via versioned prod-prompts-v1.3 — gated locally. */
  private async maybeEnrichHooks(
    hooks: import("./types.js").HookCandidate[],
    topic: string,
    language: string,
    scriptHint: string,
    promptHints?: PromptAgentHints
  ): Promise<import("./types.js").HookCandidate[]> {
    try {
      const { renderProductionPrompt } = await import("../prompts/productionPrompts.js");
      const { gateHookText } = await import("../prompts/promptQualityGates.js");
      const hookCraft = promptHints?.hookHint
        ? `\nHook craft: ${promptHints.hookHint.slice(0, 240)}`
        : "";
      const rendered = renderProductionPrompt(
        "hook",
        { topic, scriptHint: (scriptHint || "").slice(0, 120) },
        { language }
      );
      const live = await freeAgentChat(`${rendered.text}${hookCraft}`, {
        label: "ContentHookIntel",
        requireJson: true,
      });
      if (!live) return hooks;
      const parsed = extractJson<{ hooks?: string[] }>(live.content);
      if (!Array.isArray(parsed?.hooks) || !parsed!.hooks!.length) return hooks;
      const extras = parsed!.hooks!.map(String).filter((h) => {
        const g = gateHookText(h, { topic });
        return g.passed || g.failReasons.every((r) => r === "topic_relevance");
      });
      if (!extras.length) return hooks;
      const style = (hooks[0]?.style || "curiosity") as import("./types.js").ScriptStyle;
      const hintBody = (scriptHint || "").trim().slice(0, 240);
      return generateHooks({
        topic,
        script: {
          style,
          label: style,
          hook: extras[0],
          // Hook-only enrichment: reuse script hint, never invent filler body copy.
          body: hintBody || extras[0],
          cta: "",
          fullText: extras[0],
          wordCount: extras[0].split(/\s+/).length,
        },
        language,
        extra: [...extras, ...hooks.map((h) => h.text)],
      });
    } catch {
      return hooks;
    }
  }
}

function stripHookEcho(spoken: string, hook: string): string {
  let s = spoken.trim();
  if (s.toLowerCase().startsWith(hook.toLowerCase().slice(0, Math.min(20, hook.length)))) {
    // remove duplicated hook prefix if story flatten already included it
    const idx = s.indexOf(". ");
    if (idx > 0 && idx < 120) s = s.slice(idx + 2);
  }
  return s.replace(new RegExp(`^${escapeReg(hook)}\\s*`, "i"), "").trim();
}

/** Collapse duplicated sentences / repeated CTA tails. */
export function dedupeSpokenScript(script: string): string {
  let s = (script || "").replace(/\s+/g, " ").trim();
  if (!s) return s;
  const parts = s
    .split(/(?<=[.!?…])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const key = p.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, "");
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    out.push(p);
  }
  s = out.join(" ").replace(/\s+/g, " ").trim();
  // Collapse exact consecutive phrase repeats (CTA pasted twice without period)
  const half = Math.floor(s.length / 2);
  if (half >= 24) {
    const a = s.slice(0, half).trim();
    const b = s.slice(half).trim();
    if (a === b) return a;
  }
  return s;
}

function escapeReg(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
