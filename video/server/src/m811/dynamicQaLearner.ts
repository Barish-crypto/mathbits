/**
 * M8.11 — Dynamic JSON Self-Learner for Grok Vision QA Findings
 *
 * Persists newly discovered Vietnamese compound word pairs (to prevent subtitle
 * cue boundary splits) and English diagram/localization labels into a JSON rule
 * store after each M8.11 Create run.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { GrokVisionFinding, M811GrokVisionQaResult } from "./grokVisionQa.js";

/** Khuyến nghị trọng số format học từ chỉ số TikTok thật (lát cắt 7). */
export interface M811FormatLearningRule {
  weights: Record<"A" | "B" | "C", number>;
  decision: string;
  winner: "A" | "B" | "C" | null;
  cut: Array<"A" | "B" | "C">;
  sampleCounts: Record<"A" | "B" | "C", number>;
  reasons: string[];
  updatedAt: string;
}

export interface M811LearnedRules {
  version: 1;
  updatedAt: string;
  viCompoundPairs: string[];
  labelTranslations: Record<string, string>;
  formatLearning?: M811FormatLearningRule;
}

export interface ExtractedLearnedRules {
  viCompoundPairs: string[];
  labelTranslations: Record<string, string>;
}

export interface LearnFromGrokQaResult {
  addedCompounds: string[];
  addedLabels: string[];
  storePath: string;
}

const VI_LOWER_WORD =
  "[a-eg-ik-vxyàáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]{1,10}";

const VI_COMPOUND_TWO_WORDS_RE = new RegExp(`^(${VI_LOWER_WORD})\\s+(${VI_LOWER_WORD})$`, "u");

const SPLIT_CUE_PAIR_RE = new RegExp(
  `(?:'(${VI_LOWER_WORD})'|"(${VI_LOWER_WORD})"|«(${VI_LOWER_WORD})»|“(${VI_LOWER_WORD})”|‘(${VI_LOWER_WORD})’)` +
    `\\s*(?:\\||\\/|->|→)\\s*` +
    `(?:'(${VI_LOWER_WORD})'|"(${VI_LOWER_WORD})"|«(${VI_LOWER_WORD})»|“(${VI_LOWER_WORD})”|‘(${VI_LOWER_WORD})’)`,
  "gu"
);

const ENGLISH_UI_STOP_WORDS = new Set([
  "subtitle",
  "subtitles",
  "cue",
  "cues",
  "line",
  "lines",
  "frame",
  "frames",
  "scene",
  "scenes",
  "video",
  "audio",
  "text",
  "caption",
  "captions",
  "word",
  "words",
  "split",
  "break",
  "high",
  "medium",
  "low",
  "other",
  "layout",
  "diagram",
  "numeric",
  "localization",
]);

const PROPER_NOUN_EXCLUSIONS = new Set([
  // Space agencies, missions, observatories & facilities
  "wmap",
  "planck",
  "cobe",
  "nasa",
  "esa",
  "jaxa",
  "jwst",
  "hubble",
  "chandra",
  "fermi",
  "voyager",
  "kepler",
  "gaia",
  "ligo",
  "cern",
  "lhc",
  "iter",
  "iss",
  "apollo",
  "artemis",
  "euclid",
  "spitzer",
  "cassini",
  "galileo",
  // Notable scientists & proper names
  "einstein",
  "newton",
  "maxwell",
  "bohr",
  "dirac",
  "feynman",
  "hawking",
  "schrodinger",
  "heisenberg",
  "euler",
  "gauss",
  "fourier",
  "laplace",
  "lagrange",
  "hamilton",
  "faraday",
  "curie",
  "darwin",
  "mendel",
  "turing",
  "dijkstra",
  "pythagoras",
  "fibonacci",
  "bayes",
  "markov",
  "shannon",
  "boltzmann",
  "kelvin",
  "celsius",
  "doppler",
  "penzias",
  "wilson",
  "guth",
  "linde",
  "friedmann",
  "lemaitre",
  // Planets & named astronomical objects
  "earth",
  "mars",
  "venus",
  "mercury",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "milky way",
  "andromeda",
  "orion",
  "polaris",
  "sirius",
  // Brand / tech / format tokens
  "mathbits",
  "tiktok",
  "youtube",
  "sha-256",
  "aes",
  "rsa",
  "utf-8",
  "ascii",
  "html",
  "css",
  "svg",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "mp4",
  "srt",
  "json",
  "ffmpeg",
  "python",
  "grok",
  "xai",
  "ui",
  "qa",
  "api",
  "url",
  "http",
  "https",
  "fps",
  "cpu",
  "gpu",
  "dna",
  "rna",
  "atp",
  "rk4",
  "mse",
  "ai",
  "ml",
]);

const KNOWN_EN_TO_VI_LABELS: Record<string, string> = {
  recombination: "Tái kết hợp",
  "cosmic microwave": "Vi sóng vũ trụ",
  "cosmic microwave background": "Bức xạ nền vi sóng vũ trụ",
  "big bang": "Vụ Nổ Lớn",
  inflation: "Lạm phát vũ trụ",
  "dark matter": "Vật chất tối",
  "dark energy": "Năng lượng tối",
  redshift: "Dịch chuyển đỏ",
  blueshift: "Dịch chuyển xanh",
  "event horizon": "Chân trời sự kiện",
  singularity: "Kỳ dị",
  "accretion disk": "Đĩa bồi tụ",
  "gravitational lensing": "Thấu kính hấp dẫn",
  "gravitational waves": "Sóng hấp dẫn",
  expansion: "Giãn nở",
  "thermal equilibrium": "Cân bằng nhiệt",
  "blackbody spectrum": "Phổ vật đen",
  "photon decoupling": "Tách photon",
  supernova: "Siêu tân tinh",
  "neutron star": "Sao neutron",
  "white dwarf": "Sao lùn trắng",
  "black hole": "Hố đen",
  galaxy: "Thiên hà",
  nebula: "Tinh vân",
  orbit: "Quỹ đạo",
  velocity: "Vận tốc",
  acceleration: "Gia tốc",
  momentum: "Động lượng",
  energy: "Năng lượng",
  frequency: "Tần số",
  wavelength: "Bước sóng",
  amplitude: "Biên độ",
  temperature: "Nhiệt độ",
  density: "Mật độ",
  pressure: "Áp suất",
  time: "Thời gian",
  distance: "Khoảng cách",
  input: "Đầu vào",
  output: "Đầu ra",
  "hidden layer": "Lớp ẩn",
  "gradient descent": "Giảm độ dốc",
  backpropagation: "Lan truyền ngược",
  "loss function": "Hàm mất mát",
  divide: "Chia",
  conquer: "Trị",
  merge: "Trộn",
  sorted: "Đã sắp xếp",
  unsorted: "Chưa sắp xếp",
  pivot: "Phần tử chốt",
  nucleus: "Hạt nhân",
  orbital: "Vân đạo",
  reaction: "Phản ứng",
  catalyst: "Chất xúc tác",
  equilibrium: "Cân bằng",
  replication: "Nhân đôi",
  transcription: "Phiên mã",
  translation: "Dịch mã",
  derivative: "Đạo hàm",
  integral: "Tích phân",
  tangent: "Tiếp tuyến",
  slope: "Độ dốc",
};

function createEmptyLearnedRules(): M811LearnedRules {
  return {
    version: 1,
    updatedAt: "",
    viCompoundPairs: [],
    labelTranslations: {},
  };
}

export function resolveLearnedRulesPath(storePath?: string): string {
  if (storePath && storePath.trim()) {
    return path.resolve(storePath.trim());
  }
  const fromEnv = process.env.M811_LEARNED_RULES_PATH?.trim();
  if (fromEnv) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), "data", "m811_learned_rules.json");
}

function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

export function loadLearnedRules(storePath?: string): M811LearnedRules {
  const targetPath = resolveLearnedRulesPath(storePath);
  if (!fs.existsSync(targetPath)) {
    return createEmptyLearnedRules();
  }
  try {
    const raw = fs.readFileSync(targetPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<M811LearnedRules>;
    if (!parsed || typeof parsed !== "object") {
      return createEmptyLearnedRules();
    }

    const compoundSet = new Set<string>();
    if (Array.isArray(parsed.viCompoundPairs)) {
      for (const item of parsed.viCompoundPairs) {
        if (typeof item === "string") {
          const normalized = item.normalize("NFC").trim().replace(/\s+/g, " ");
          if (normalized) compoundSet.add(normalized);
        }
      }
    }

    const labelTranslations: Record<string, string> = {};
    if (
      parsed.labelTranslations &&
      typeof parsed.labelTranslations === "object" &&
      !Array.isArray(parsed.labelTranslations)
    ) {
      const entries = Object.entries(parsed.labelTranslations)
        .filter(([k, v]) => typeof k === "string" && typeof v === "string" && k.trim().length > 0 && v.trim().length > 0)
        .sort(([a], [b]) => a.localeCompare(b, "en"));
      for (const [k, v] of entries) {
        labelTranslations[k.trim()] = v.trim();
      }
    }

    const rawRule = (parsed as Partial<M811LearnedRules>).formatLearning;
    const formatLearning =
      rawRule &&
      typeof rawRule === "object" &&
      rawRule.weights &&
      typeof rawRule.weights === "object"
        ? (rawRule as M811FormatLearningRule)
        : undefined;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
      viCompoundPairs: [...compoundSet].sort((a, b) => a.localeCompare(b, "vi")),
      labelTranslations,
      ...(formatLearning ? { formatLearning } : {}),
    };
  } catch {
    return createEmptyLearnedRules();
  }
}

function extractQuotedSpans(text: string): string[] {
  const spans: string[] = [];
  const patterns: RegExp[] = [
    /(?:^|[\s(\[,:;])'([^'\n]{2,80})'(?=[\s)\],.:;!?]|$)/g,
    /"([^"\n]{2,80})"/g,
    /«([^»\n]{2,80})»/g,
    /“([^”\n]{2,80})”/g,
    /(?:^|[\s(\[,:;])‘([^’\n]{2,80})’(?=[\s)\],.:;!?]|$)/g,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const captured = (m[1] ?? "").trim().replace(/\s+/g, " ");
      if (captured) spans.push(captured);
    }
  }
  return spans;
}

function isLikelyVietnameseCompound(candidate: string): boolean {
  const normalized = candidate.normalize("NFC").trim().replace(/\s+/g, " ");
  const match = VI_COMPOUND_TWO_WORDS_RE.exec(normalized);
  if (!match) return false;
  const w1 = match[1]!;
  const w2 = match[2]!;
  if (ENGLISH_UI_STOP_WORDS.has(w1) || ENGLISH_UI_STOP_WORDS.has(w2)) {
    return false;
  }
  return true;
}

function isProperNounOrAcronym(label: string): boolean {
  const lower = label.toLowerCase();
  if (PROPER_NOUN_EXCLUSIONS.has(lower)) return true;

  // All-caps acronyms (2-6 letters/digits, e.g. WMAP, COBE, NASA, JWST)
  if (/^[A-Z0-9-]{2,6}$/.test(label) && !KNOWN_EN_TO_VI_LABELS[lower]) {
    return true;
  }

  // Multi-word proper noun if every word is an excluded proper noun
  const words = lower.split(/\s+/).filter(Boolean);
  if (words.length > 0 && words.every((w) => PROPER_NOUN_EXCLUSIONS.has(w))) {
    return true;
  }

  return false;
}

function isExtractableEnglishLabel(candidate: string): boolean {
  const trimmed = candidate.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2 || trimmed.length > 60) return false;

  // Reject anything with Vietnamese or non-ASCII diacritics
  if (/[^\x20-\x7E]/.test(trimmed)) return false;

  // Allow standard ASCII label characters
  if (!/^[A-Za-z0-9\s\-/&+.()]+$/.test(trimmed)) return false;

  // Must contain at least one English alphabetic word of length >= 2
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;

  // Reject file names (e.g. t_6s.jpg, final.mp4) and URLs
  if (/\.(jpg|jpeg|png|webp|mp4|srt|json|html|svg|ts|js)$/i.test(trimmed)) return false;
  if (/https?:\/\//i.test(trimmed)) return false;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 6) return false;

  // Reject pure UI stop words (single word like "diagram", "frame")
  if (words.length === 1 && ENGLISH_UI_STOP_WORDS.has(words[0]!.toLowerCase())) {
    return false;
  }

  if (isProperNounOrAcronym(trimmed)) return false;

  return true;
}

export function extractLearnedRulesFromGrokFindings(
  findings: ReadonlyArray<GrokVisionFinding>
): ExtractedLearnedRules {
  const compoundSet = new Set<string>();
  const labelTranslations: Record<string, string> = {};
  const seenLabelsLower = new Set<string>();

  for (const item of findings) {
    if (!item || typeof item.finding !== "string") continue;
    const text = item.finding.normalize("NFC");

    if (item.category === "subtitle") {
      for (const span of extractQuotedSpans(text)) {
        if (isLikelyVietnameseCompound(span)) {
          compoundSet.add(span.normalize("NFC").trim().replace(/\s+/g, " "));
        }
      }

      // Also catch split-cue notation such as `"phát" | "hiện"` or `'kết' | 'tụ'`
      SPLIT_CUE_PAIR_RE.lastIndex = 0;
      let splitMatch: RegExpExecArray | null;
      while ((splitMatch = SPLIT_CUE_PAIR_RE.exec(text)) !== null) {
        const left = splitMatch[1] ?? splitMatch[2] ?? splitMatch[3] ?? splitMatch[4] ?? splitMatch[5];
        const right = splitMatch[6] ?? splitMatch[7] ?? splitMatch[8] ?? splitMatch[9] ?? splitMatch[10];
        if (left && right) {
          const pair = `${left} ${right}`.normalize("NFC");
          if (isLikelyVietnameseCompound(pair)) {
            compoundSet.add(pair);
          }
        }
      }
    } else if (item.category === "diagram" || item.category === "localization") {
      for (const span of extractQuotedSpans(text)) {
        if (!isExtractableEnglishLabel(span)) continue;
        const lower = span.toLowerCase();
        if (seenLabelsLower.has(lower)) continue;
        seenLabelsLower.add(lower);
        const known = KNOWN_EN_TO_VI_LABELS[lower];
        labelTranslations[span] = known ?? `[TODO:vi] ${span}`;
      }
    }
  }

  return {
    viCompoundPairs: [...compoundSet].sort((a, b) => a.localeCompare(b, "vi")),
    labelTranslations: Object.fromEntries(
      Object.entries(labelTranslations).sort(([a], [b]) => a.localeCompare(b, "en"))
    ),
  };
}

export function learnFromGrokVisionQa(
  grokResult: M811GrokVisionQaResult | null | undefined,
  storePath?: string
): LearnFromGrokQaResult {
  const targetPath = resolveLearnedRulesPath(storePath);
  if (!grokResult || !Array.isArray(grokResult.findings) || grokResult.findings.length === 0) {
    return { addedCompounds: [], addedLabels: [], storePath: targetPath };
  }

  const existing = loadLearnedRules(targetPath);
  const extracted = extractLearnedRulesFromGrokFindings(grokResult.findings);

  const existingCompoundSet = new Set(existing.viCompoundPairs.map((p) => p.normalize("NFC").toLowerCase()));
  const addedCompounds: string[] = [];
  const mergedCompounds = [...existing.viCompoundPairs];

  for (const pair of extracted.viCompoundPairs) {
    const key = pair.normalize("NFC").toLowerCase();
    if (!existingCompoundSet.has(key)) {
      existingCompoundSet.add(key);
      mergedCompounds.push(pair);
      addedCompounds.push(pair);
    }
  }

  const existingLabelKeysLower = new Set(Object.keys(existing.labelTranslations).map((k) => k.toLowerCase()));
  const addedLabels: string[] = [];
  const mergedLabels: Record<string, string> = { ...existing.labelTranslations };

  for (const [label, translation] of Object.entries(extracted.labelTranslations)) {
    const lower = label.toLowerCase();
    if (!existingLabelKeysLower.has(lower)) {
      existingLabelKeysLower.add(lower);
      mergedLabels[label] = translation;
      addedLabels.push(label);
    }
  }

  if (addedCompounds.length > 0 || addedLabels.length > 0) {
    const nextRules: M811LearnedRules = {
      version: 1,
      ...(existing.formatLearning ? { formatLearning: existing.formatLearning } : {}),
      updatedAt: new Date().toISOString(),
      viCompoundPairs: mergedCompounds.sort((a, b) => a.localeCompare(b, "vi")),
      labelTranslations: Object.fromEntries(
        Object.entries(mergedLabels).sort(([a], [b]) => a.localeCompare(b, "en"))
      ),
    };
    atomicWriteJson(targetPath, nextRules);
  }

  return {
    addedCompounds: addedCompounds.sort((a, b) => a.localeCompare(b, "vi")),
    addedLabels: addedLabels.sort((a, b) => a.localeCompare(b, "en")),
    storePath: targetPath,
  };
}
