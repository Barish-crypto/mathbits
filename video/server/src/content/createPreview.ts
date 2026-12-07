/**
 * What Create will speak before a job starts.
 * Uses the same topic skip and sentence skip as free-produce.
 */
import { buildBrandAwareScripts } from "./brands/brandScripts.js";
import { brandTopicCandidates } from "./brands/registry.js";
import { buildThreeScripts } from "./multiScript.js";
import { pickFreshTopic, topicTooClose } from "./priorProductions.js";

export type CreatePreview = {
  topic: string;
  redirectedFrom: string | null;
  hook: string;
  script: string;
  wordCount: number;
  source: "brand_template" | "generic_template";
  usedTopics: string[];
};

export function previewCreateVoiceover(opts: {
  topic?: string;
  brandId?: string;
  nicheId?: string | null;
  hookStyle?: string;
  scriptTemplateId?: string;
  language?: string;
  priorTopics?: string[];
  priorScripts?: string[];
}): CreatePreview {
  const language = (opts.language || "vi").toLowerCase();
  const priorTopics = (opts.priorTopics || []).map((t) => t.trim()).filter(Boolean);
  const priorScripts = (opts.priorScripts || []).map((s) => s.trim()).filter(Boolean);
  const candidates = brandTopicCandidates({
    brandId: opts.brandId,
    nicheId: opts.nicheId,
  });
  let topic = (opts.topic || "").trim();
  let redirectedFrom: string | null = null;
  if (!topic || topicTooClose(topic, priorTopics)) {
    const fresh = pickFreshTopic(candidates, priorTopics);
    if (fresh && fresh !== topic) {
      redirectedFrom = topic || null;
      topic = fresh;
    }
  }
  if (!topic) topic = candidates[0] || "short form video";

  const vi = language.startsWith("vi");
  const brandScripts = vi
    ? buildBrandAwareScripts({
        topic,
        language,
        brandId: opts.brandId,
        hookStyle: opts.hookStyle,
        scriptTemplateId: opts.scriptTemplateId,
        priorScripts,
      })
    : [];
  const scripts =
    brandScripts.length >= 1
      ? brandScripts
      : buildThreeScripts({ topic, language });
  const chosen = scripts[0];
  const script = (chosen?.fullText || "").trim();
  return {
    topic,
    redirectedFrom,
    hook: chosen?.hook || "",
    script,
    wordCount: script ? script.split(/\s+/).filter(Boolean).length : 0,
    source: brandScripts.length >= 1 ? "brand_template" : "generic_template",
    usedTopics: candidates.filter((c) => topicTooClose(c, priorTopics)),
  };
}
