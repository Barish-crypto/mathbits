import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { resolvePythonInterpreter } from "./pythonRuntime.js";
import type { M87ComposedExperience } from "../m87/types.js";
import { isAstronomyOrbitalTopic, isChemistryOrbitalTopic } from "../m85/unitsAndValidation.js";
import {
  findCuratedStemSpec,
  resolveCuratedDiagramLabels,
  resolveCuratedDiagramType,
  resolveCuratedVietnameseTitle,
  type CuratedContentFormat,
} from "../m87/curatedStemRegistry.js";
import { chooseVisualGrammar } from "./visualGrammar.js";
import { numbersIn } from "../m811/numbers.js";

import {
  M89_KNOWN_MECHANISM_PRIMITIVES,
  assessM89SceneGraph,
  cloneDrawableM89SceneGraph,
  type M89SceneMechanism,
  type M89SceneVisualAsset,
} from "./types.js";

/**
 * Chuỗi meta nội bộ (board/plan/scene/fallback/hiện dần...) không bao giờ
 * được vẽ lên khung — lọc ngay ở bridge, renderer Python lọc lần nữa.
 */
const META_TEXT_RE =
  /(\bboard\b|\bplan\b|\bscene\b|\bfallback\b|\bprimitive\b|\bmechanism\b|\blayout\b|\boverlay\b|\brenderer?\b|\bonScreenText\b|\bvisualEvents?\b|\btextAnchors?\b|\bconceptCards?\b|\bstatPills?\b|\bdesignplan\b|hiện dần|theo\s+(scene|cảnh|plan|thiết kế)|đúng\s+(plan|thiết kế)|chữ\s*\/\s*số|sơ đồ cơ chế|mô phỏng\s*&\s*sơ đồ|reveal dần|chip sự kiện|caption cue|theo từng cảnh|hiện theo nhịp)/i;

export function isRendererMetaText(txt: unknown): boolean {
  return META_TEXT_RE.test(String(txt ?? ""));
}

export function cleanRendererText(txt: unknown, fallback = ""): string {
  const s = String(txt ?? "").replace(/\s+/g, " ").trim();
  if (!s) return fallback;
  return isRendererMetaText(s) ? fallback : s;
}

const EN_STOPWORDS = new Set([
  "the", "of", "and", "to", "in", "is", "are", "was", "were", "why", "how",
  "what", "when", "with", "from", "that", "this", "it", "its", "on", "for",
  "as", "at", "by", "an", "be", "or", "not", "but", "than", "then", "into",
  "over", "under", "because", "which", "their", "they", "you", "your",
]);

/** Phụ đề Anh lọt vào video Việt: nhiều stopword Anh, không dấu tiếng Việt. */
export function looksEnglishCaption(txt: unknown): boolean {
  const s = String(txt ?? "");
  if (/[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(s)) return false;
  const words = s.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length < 3) return false;
  const hits = words.filter((w) => EN_STOPWORDS.has(w)).length;
  return hits >= 3 || (hits >= 2 && hits / words.length >= 0.35);
}

export function normLabelKey(txt: unknown): string {
  return String(txt ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/^\d+\s*[.)]\s*/, "")
    .replace(/[^\p{L}\p{N}\s%°.,/+-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lọc meta + dedupe nguyên văn, giữ thứ tự. */
export function dedupeRendererLabels(labels: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const lab of labels ?? []) {
    const s = cleanRendererText(lab, "");
    const key = normLabelKey(s);
    if (s && key && !seen.has(key)) {
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

export interface RendererVisualEvent {
  atSec: number;
  kind: string;
  label: string;
}

/**
 * Dedupe nhãn bước/event trong cảnh và toàn video: nhãn đã hiện ở cảnh
 * trước (seenAcrossScenes) hoặc trùng chữ đã neo trong cảnh (alreadyShown)
 * thì không vẽ lại nguyên văn.
 */
export function dedupeVisualEventsForRender(
  events: RendererVisualEvent[] | undefined,
  seenAcrossScenes: Set<string>,
  alreadyShown: unknown[] = []
): RendererVisualEvent[] {
  const shown = new Set(alreadyShown.map(normLabelKey).filter(Boolean));
  const out: RendererVisualEvent[] = [];
  for (const e of events ?? []) {
    const label = cleanRendererText(e?.label, "");
    const key = normLabelKey(label);
    if (!label || !key || shown.has(key) || seenAcrossScenes.has(key)) continue;
    seenAcrossScenes.add(key);
    out.push({ ...e, label });
  }
  return out;
}

/**
 * Contract stat payoff vòng 3 ở bridge: stat/evidence payoff không hiện
 * trước mốc payoff. Nguồn gate theo thứ tự: anchorBadge.startSec /
 * payoffAtSec tường minh từ plan; nếu caller chưa truyền (exporter chưa
 * nối anchorBadge), suy từ nhãn plan đã mask — nhãn "Nhiệt độ kênh sét
 * ? K" ở scene sớm + bản đầy đủ "… 30.000 K" ở scene payoff cho biết số
 * bị gate và scene bắt đầu được hiện. Stat pill curated/default (cùng
 * triplet mọi scene, vd sét 30.000 K/5.772 K) phải mask "?" trước gate
 * thay vì lộ đáp án hook từ frame đầu; nhãn scene đã mask giữ nguyên "?".
 */
export interface RendererAnchorBadge {
  text: string;
  claimId?: string;
  zone?: string;
  /** Giây bắt đầu hiện text thật; trước đó placeholderText. */
  startSec?: number;
  placeholderText?: string;
}

export interface PayoffStatGate {
  /** Giây bắt đầu được hiện stat payoff trên timeline render. */
  gateSec: number;
  /** Số payoff bị mask trước gateSec (chuẩn hoá numbersIn). */
  numbers: ReadonlySet<string>;
  source: "anchor_badge" | "payoff_at_sec" | "masked_plan_labels";
}

const labelTemplateKey = (text: string): string =>
  String(text ?? "")
    .toLowerCase()
    .replace(/\d+(?:[.,]\d+)*/g, "#")
    .replace(/\?/g, "#")
    .replace(/\s+/g, " ")
    .trim();

export function resolvePayoffStatGate(params: {
  anchorBadge?: RendererAnchorBadge | null;
  payoffAtSec?: number | null;
  payoffText?: string | null;
  payoffStatNumbers?: ReadonlyArray<string> | null;
  /** Nhãn từng scene plan (đã mask trước payoff) để suy gate khi thiếu timing tường minh. */
  planLabelScenes?: ReadonlyArray<ReadonlyArray<string>>;
  totalDurationSec: number;
}): PayoffStatGate | null {
  const numbers = new Set<string>(
    (params.payoffStatNumbers ?? []).flatMap((n) => numbersIn(String(n)))
  );
  for (const text of [params.payoffText ?? "", params.anchorBadge?.text ?? ""]) {
    for (const n of numbersIn(text)) {
      if (Number(n) >= 3 || /\./.test(n)) numbers.add(n);
    }
  }
  // Suy số + scene gate từ cặp nhãn mask/đầy đủ cùng template.
  let inferredGateScene: number | null = null;
  let inferredPlanScenes = 0;
  const labelScenes = params.planLabelScenes ?? [];
  inferredPlanScenes = labelScenes.length;
  const maskedTemplates = new Map<string, number>();
  labelScenes.forEach((labels, sceneIdx) => {
    for (const label of labels ?? []) {
      if (String(label).includes("?")) {
        const key = labelTemplateKey(label);
        if (key && !maskedTemplates.has(key)) maskedTemplates.set(key, sceneIdx);
      }
    }
  });
  if (maskedTemplates.size > 0) {
    labelScenes.forEach((labels, sceneIdx) => {
      for (const label of labels ?? []) {
        const key = labelTemplateKey(label);
        const maskedAt = maskedTemplates.get(key);
        if (maskedAt === undefined || sceneIdx <= maskedAt) continue;
        const labelNumbers = numbersIn(String(label))
          .filter((n) => Number(n) >= 3 || /\./.test(n));
        if (labelNumbers.length === 0) continue;
        labelNumbers.forEach((n) => numbers.add(n));
        if (inferredGateScene === null || sceneIdx < inferredGateScene) {
          inferredGateScene = sceneIdx;
        }
      }
    });
  }
  if (numbers.size === 0) return null;
  if (params.anchorBadge?.startSec !== undefined) {
    return { gateSec: params.anchorBadge.startSec, numbers, source: "anchor_badge" };
  }
  if (params.payoffAtSec !== undefined && params.payoffAtSec !== null) {
    return { gateSec: params.payoffAtSec, numbers, source: "payoff_at_sec" };
  }
  if (inferredGateScene !== null && inferredPlanScenes > 0) {
    return {
      gateSec: Number(
        ((inferredGateScene / inferredPlanScenes) * params.totalDurationSec).toFixed(2)
      ),
      numbers,
      source: "masked_plan_labels",
    };
  }
  // Có số payoff tường minh nhưng không có timing nào: gate tới cuối
  // video thay vì lộ từ frame đầu (caller phải truyền startSec/payoffAtSec
  // để stat được hiện đúng mốc).
  if (params.anchorBadge || params.payoffText || (params.payoffStatNumbers?.length ?? 0) > 0) {
    return { gateSec: params.totalDurationSec, numbers, source: "payoff_at_sec" };
  }
  return null;
}

/** Mask số payoff thành "?" trong text pill (đồng bộ maskPayoffNumbers). */
export function maskPayoffStatText(
  text: string,
  gate: PayoffStatGate | null,
  sceneStartSec: number
): string {
  if (!gate || sceneStartSec >= gate.gateSec - 0.01) return text;
  return String(text ?? "").replace(/\d+(?:[.,]\d+)*/g, (token) =>
    numbersIn(token).some((n) => gate.numbers.has(n)) ? "?" : token);
}

/** Stat pill của scene: trước gate hiện placeholder "?", từ gate hiện thật. */
export function gateStatPillsForScene(
  pills: ReadonlyArray<readonly [string, string]>,
  gate: PayoffStatGate | null,
  sceneStartSec: number
): Array<[string, string]> {
  return pills.map(([label, value]) => [
    maskPayoffStatText(label, gate, sceneStartSec),
    maskPayoffStatText(value, gate, sceneStartSec),
  ]);
}

/**
 * Anchor badge cho một scene: trước startSec chỉ placeholderText ("?"
 * mặc định) hoặc ẩn nếu placeholder rỗng; từ startSec hiện text thật.
 * Badge thiếu startSec nhưng chứa số payoff bị gate theo payoff gate
 * (không hiện text thật từ frame đầu).
 */
export function resolveAnchorBadgeForScene(
  badge: RendererAnchorBadge | null | undefined,
  gate: PayoffStatGate | null,
  sceneStartSec: number
): { text: string; placeholder: boolean; startSec: number; zone: string } | null {
  if (!badge?.text?.trim()) return null;
  const containsGatedNumber = gate !== null &&
    numbersIn(badge.text).some((n) => gate.numbers.has(n));
  const startSec = badge.startSec ??
    (containsGatedNumber ? gate!.gateSec : 0);
  const placeholderText = badge.placeholderText ?? "?";
  if (sceneStartSec < startSec - 0.01) {
    return placeholderText.trim()
      ? { text: placeholderText, placeholder: true, startSec, zone: badge.zone ?? "upper_right" }
      : null;
  }
  return { text: badge.text, placeholder: false, startSec, zone: badge.zone ?? "upper_right" };
}

/**
 * Chỉ số scene plan cho scene compose theo tỉ lệ timeline: clamp
 * Math.min(i, len-1) cũ lấy nhãn scene payoff (cuối plan) hiện từ scene
 * compose sớm khi compose nhiều scene hơn plan. Resample tỉ lệ giữ nhãn
 * payoff ở đúng đoạn cuối timeline.
 */
export function planSceneIndexForComposeScene(
  composeIndex: number,
  composeSceneCount: number,
  planSceneCount: number
): number {
  if (planSceneCount <= 0) return 0;
  if (composeSceneCount <= 0) return Math.min(composeIndex, planSceneCount - 1);
  return Math.min(
    planSceneCount - 1,
    Math.floor((composeIndex / composeSceneCount) * planSceneCount)
  );
}

/**
 * Mechanism truyền nguyên vẹn (elements/process/graph); primitive lạ hạ
 * về text_board_fallback + warning cho payload metadata/layout_qa.
 * Graph hợp lệ (có node kind thuộc registry) được giữ nguyên vẹn kể cả
 * khi primitive lạ — renderer vẽ graph thay board chữ. Graph hỏng
 * (rỗng / mọi node kind lạ) thì bỏ graph + warning rõ, không vẽ bừa.
 */
export function resolveMechanismForRender(
  mechanism: M89SceneMechanism | null | undefined,
  sceneIndex: number
): { mechanism: M89SceneMechanism | null; warning: string | null } {
  if (!mechanism) return { mechanism: null, warning: null };
  const primitive = String(mechanism.primitive ?? "");
  const elements = [...(mechanism.elements ?? [])];
  const process = mechanism.process ?? "";
  const graphAssessment = assessM89SceneGraph(mechanism.graph);
  const graph = cloneDrawableM89SceneGraph(mechanism.graph);
  const graphBroken = graphAssessment.status === "empty" || graphAssessment.status === "undrawable";
  const graphBrokenNote = graphAssessment.status === "empty"
    ? "scene graph rỗng (không có node) đã bị bỏ"
    : `scene graph không vẽ được (mọi node kind lạ: ${graphAssessment.unknownKinds.join(", ")}) đã bị bỏ`;
  const graphPartialNote = graphAssessment.status === "partial"
    ? `scene graph giữ nguyên (${graphAssessment.drawableNodeCount}/${graphAssessment.nodeCount} node vẽ được, kind lạ ${graphAssessment.unknownKinds.join(", ")} bị renderer bỏ qua)`
    : null;
  if (M89_KNOWN_MECHANISM_PRIMITIVES.has(primitive)) {
    const warnings = [
      ...(graphBroken ? [`scene ${sceneIndex}: ${graphBrokenNote}`] : []),
      ...(graphPartialNote ? [`scene ${sceneIndex}: ${graphPartialNote}`] : []),
    ];
    return {
      mechanism: { primitive, elements, process, ...(graph ? { graph } : {}) },
      warning: warnings.length > 0 ? warnings.join("; ") : null,
    };
  }
  if (graph) {
    return {
      mechanism: { primitive: "text_board_fallback", elements, process, graph },
      warning:
        `scene ${sceneIndex}: primitive lạ '${primitive}' -> text_board_fallback ` +
        `nhưng scene graph hợp lệ (${graphAssessment.drawableNodeCount}/${graphAssessment.nodeCount} node vẽ được) ` +
        `được giữ nguyên để renderer vẽ graph` +
        (graphPartialNote ? `; ${graphPartialNote}` : ""),
    };
  }
  return {
    mechanism: { primitive: "text_board_fallback", elements, process },
    warning:
      `scene ${sceneIndex}: primitive lạ '${primitive}' -> text_board_fallback (board chữ/số sạch)` +
      (graphBroken ? `; ${graphBrokenNote}` : ""),
  };
}

/** Resolve viral/explainer content format for renderer payload (myth/quiz/number → compact HUD). */
export function resolveExperienceContentFormat(
  topic: string,
  title?: string
): CuratedContentFormat {
  return findCuratedStemSpec(`${topic} ${title || ""}`)?.contentFormat ?? "explainer";
}

/** Stable seed for procedural visual atoms (generate → slice → animate). */
export function hashTopicSeed(topic: string): number {
  let h = 2166136261;
  for (let i = 0; i < topic.length; i++) {
    h ^= topic.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Enable Viral Visual Atoms for concept_map Scene-1 hooks.
 * Env kill: M811_VISUAL_ATOMS=0. Default on for viral formats; off for plain explainer.
 */
export function resolveVisualAtomsEnabled(
  contentFormat: CuratedContentFormat,
  diagramType: string,
  motif?: "brain" | "orbit" | "generic"
): boolean {
  const env = (process.env.M811_VISUAL_ATOMS || "1").trim().toLowerCase();
  if (env === "0" || env === "false" || env === "off") return false;
  if (env === "force" || env === "always") return true;
  // Motif generic = plasma/checkerboard trừu tượng che kín diagram cảnh 1
  // (job máu tĩnh mạch thật): chỉ mosaic khi motif có nghĩa STEM đọc được.
  if (motif === "generic") return false;
  if (diagramType !== "concept_map") return false;
  return (
    contentFormat === "myth_vs_fact" ||
    contentFormat === "quiz_reveal" ||
    contentFormat === "surprising_number"
  );
}

/** Assemble = mosaic fly-in; cascade = L→R reveal; orbit = assembled parallax. */
export function resolveVisualAtomsMode(
  contentFormat: CuratedContentFormat
): "assemble" | "cascade" | "orbit" {
  if (contentFormat === "quiz_reveal") return "cascade";
  if (contentFormat === "surprising_number") return "orbit";
  return "assemble";
}

/**
 * Topic-semantic atom motif so Scene-1 is not abstract plasma.
 * Review job m811_job_1797090350168 (10% brain myth): plasma tiles failed STEM readability.
 */
export function resolveVisualAtomsMotif(topic: string, title?: string): "brain" | "orbit" | "generic" {
  const t = `${topic || ""} ${title || ""}`.toLowerCase();
  if (
    /n[aã]o\b|brain|fmri|neuron|nơ-?ron|cortex|hippocamp|synapse|xin[aá]p|động kinh|epilep/.test(
      t
    )
  ) {
    return "brain";
  }
  if (
    /orbit|hành tinh|planet|black\s*hole|lỗ đen|iss|microgravity|thiên văn|astronomy|nasa|gravity|trọng lực/.test(
      t
    )
  ) {
    return "orbit";
  }
  return "generic";
}
import type { SceneSimulationSnapshot } from "./sceneSimulationStates.js";
import { resolveDomainTheme, resolveBrandName } from "./motionGraphics.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  localizeMetricLabel,
  localizeMetricValue,
  localizeSceneContent,
  localizeTopicTitle,
  localizeViralConceptCardLine,
  localizeViralStatPillValue,
  resolveCuratedSceneKeyLine,
  expandCaptionCuesToKaraoke,
  curatedBeatForScene,
  type M89VideoLocale,
} from "./videoLocalization.js";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RENDERER_SCRIPT = path.join(__dirname, "viralMotionRenderer.py");

let cachedAvailable: boolean | null = null;

export async function isViralMotionEngineAvailable(): Promise<boolean> {
  if (process.env.M89_DISABLE_VIRAL_ENGINE === "1") return false;
  if (cachedAvailable !== null) return cachedAvailable;
  if (!fs.existsSync(RENDERER_SCRIPT)) {
    cachedAvailable = false;
    return false;
  }
  try {
    await execFileAsync(resolvePythonInterpreter(), ["-c", "import PIL, numpy"], { timeout: 6000 });
    cachedAvailable = true;
  } catch {
    cachedAvailable = false;
  }
  return cachedAvailable;
}

export type ViralVisualMode =
  | "sorting"
  | "binary_search"
  | "ai"
  | "cryptography"
  | "astar"
  | "physics"
  | "biology"
  | "mathematics"
  | "chemistry"
  | "astronomy"
  | "genetic"
  | "photosynthesis"
  | "newton"
  | "fourier"
  | "pendulum"
  | "idealgas"
  | "blackhole"
  | "bayes"
  | "pagerank"
  | "dijkstra"
  | "fibonacci"
  | "crispr"
  | "quantum"
  | "doubleslit"
  | "transformer"
  | "gametheory"
  | "chaos"
  | "rsa"
  | "action_potential"
  /** Neutral concept illustration: no topic-specific physics/math claims. Used when no accurate dedicated visual exists. */
  | "concept";

export function resolveViralVisualMode(
  topic: string,
  title: string,
  domainKind: string
): { visualMode: ViralVisualMode; sortMode: "quick_sort" | "merge_sort" | "bubble_sort" } {
  // Curated Wave 48-49 STEM specs always route to the concept stage with their dedicated animated STEM
  // archetype so legacy broad patterns (e.g. DNA/biology, Bohr/chemistry, SHA/crypto) can never hijack them.
  if (findCuratedStemSpec(topic)) {
    return { visualMode: "concept", sortMode: "merge_sort" };
  }
  const txt = `${topic} ${title}`.toLowerCase();
  if (/\brsa\b|public\s*key|khóa công khai|khoa cong khai/.test(txt)) {
    return { visualMode: "rsa", sortMode: "merge_sort" };
  }
  if (/chaos|butterfly|lorenz|hỗn loạn|hon loan|cánh bướm|canh buom/.test(txt)) {
    return { visualMode: "chaos", sortMode: "merge_sort" };
  }
  if (/game\s*theory|prisoner|nash|lý thuyết trò chơi|ly thuyet tro choi|tiến thoái lưỡng nan|tien thoai luong nan|tù nhân|tu nhan/.test(txt)) {
    return { visualMode: "gametheory", sortMode: "merge_sort" };
  }
  if (/transformer|self-?attention|attention|chú ý|chu y|\bllm\b/.test(txt)) {
    return { visualMode: "transformer", sortMode: "merge_sort" };
  }
  if (/double\s*slit|two\s*slit|khe\s*đôi|khe\s*doi|hai\s*khe|khe\s*kép|khe\s*kep|giao\s*thoa/.test(txt)) {
    return { visualMode: "doubleslit", sortMode: "merge_sort" };
  }
  if (/quantum\s*comput|quantum\s*gate|máy\s*tính\s*lượng\s*tử|may\s*tinh\s*luong\s*tu/.test(txt)) {
    return { visualMode: "concept", sortMode: "merge_sort" };
  }
  if (/quantum|entanglement|vướng víu lượng tử|vuong viu luong tu|rối lượng tử|roi luong tu|lượng tử|luong tu|bell'?s?\s*inequality/.test(txt)) {
    return { visualMode: "quantum", sortMode: "merge_sort" };
  }
  if (/binary\s*search|tìm kiếm nhị phân|tim kiem nhi phan/.test(txt)) {
    return { visualMode: "binary_search", sortMode: "merge_sort" };
  }
  if (/action\s*potential|neuron\s*action|xung\s*thần\s*kinh|điện\s*thế\s*hoạt\s*động/.test(txt)) {
    return { visualMode: "action_potential", sortMode: "merge_sort" };
  }
  if (/crispr|cas9|gene\s*edit|chỉnh sửa gen|chinh sua gen/.test(txt)) {
    return { visualMode: "crispr", sortMode: "merge_sort" };
  }
  if (/genetic\s*algorithm|di truyền/.test(txt)) {
    return { visualMode: "genetic", sortMode: "merge_sort" };
  }
  if (/photosynthesis|quang hợp|quang hop/.test(txt)) {
    return { visualMode: "photosynthesis", sortMode: "merge_sort" };
  }
  if (/fourier|biến đổi fourier|phổ tần số|\bfft\b/.test(txt)) {
    return { visualMode: "fourier", sortMode: "merge_sort" };
  }
  if (/pendulum|con lắc/.test(txt)) {
    return { visualMode: "pendulum", sortMode: "merge_sort" };
  }
  if (/ideal\s*gas|pv\s*=\s*nrt|khí lý tưởng|khi ly tuong/.test(txt)) {
    return { visualMode: "idealgas", sortMode: "merge_sort" };
  }
  if (/newton|cơ học newton|co hoc newton|định luật newton|dinh luat newton/.test(txt)) {
    return { visualMode: "newton", sortMode: "merge_sort" };
  }
  if (/pagerank|page\s*rank|xếp hạng trang|xep hang trang|google\s*search/.test(txt)) {
    return { visualMode: "pagerank", sortMode: "merge_sort" };
  }
  if (/dijkstra|đường đi ngắn nhất|duong di ngan nhat/.test(txt)) {
    return { visualMode: "dijkstra", sortMode: "merge_sort" };
  }
  if (/a\*|astar|pathfinding|tìm đường/.test(txt)) {
    return { visualMode: "astar", sortMode: "merge_sort" };
  }
  if (/quick\s*sort|sắp xếp nhanh|sap xep nhanh/.test(txt)) {
    return { visualMode: "sorting", sortMode: "quick_sort" };
  }
  if (/bubble\s*sort|sắp xếp nổi bọt|sap xep noi bot/.test(txt)) {
    return { visualMode: "sorting", sortMode: "bubble_sort" };
  }
  if (/merge\s*sort|sắp xếp trộn|sap xep tron|sorting/.test(txt)) {
    return { visualMode: "sorting", sortMode: "merge_sort" };
  }
  if (/\bdna\b|nhân đôi dna|nhan doi dna|dịch mã gen|dich ma gen/.test(txt)) {
    return { visualMode: "biology", sortMode: "merge_sort" };
  }
  if (isChemistryOrbitalTopic(txt) || /atomic\s*structure|bohr|acid[- ]?base|\bph\s*(?:scale|=|level)|thang\s*ph|cấu trúc nguyên tử|nguyên tử bohr/.test(txt)) {
    return { visualMode: "chemistry", sortMode: "merge_sort" };
  }
  if (/black\s*hole|hố đen|ho den|lỗ đen|lo den|event\s*horizon|chân trời sự kiện|schwarzschild/.test(txt)) {
    return { visualMode: "blackhole", sortMode: "merge_sort" };
  }
  if (/bayes|bayesian|định lý bayes|dinh ly bayes|xác suất có điều kiện|xac suat co dieu kien/.test(txt)) {
    return { visualMode: "bayes", sortMode: "merge_sort" };
  }
  if (/fibonacci|golden\s*ratio|tỉ lệ vàng|tỷ lệ vàng|ti le vang|ty le vang|xoắn ốc vàng|xoan oc vang/.test(txt)) {
    return { visualMode: "fibonacci", sortMode: "merge_sort" };
  }
  if (isAstronomyOrbitalTopic(txt)) {
    return { visualMode: "astronomy", sortMode: "merge_sort" };
  }
  // Domain fallbacks only use a domain visual when the topic actually matches that visual's subject.
  // Anything else gets the neutral concept illustration (never a projectile arc, merge-sort bars,
  // a DNA helix, a neural net or a calculus plot for an unrelated topic).
  if (domainKind === "ai" && /neural|neuron|nơ-?ron|backprop|perceptron|deep learning|mạng nơ/.test(txt)) {
    return { visualMode: "ai", sortMode: "merge_sort" };
  }
  if (/bitcoin|sha-?256|proof of work|blockchain|cryptographic\s*hash|hàm\s*băm|ham\s*bam/.test(txt)) {
    return { visualMode: "cryptography", sortMode: "merge_sort" };
  }
  if (domainKind === "physics" && /projectile|ném xiên|nem xien|free\s*fall|rơi tự do|roi tu do|trajectory|quỹ đạo ném|trọng trường|gravity/.test(txt)) {
    return { visualMode: "physics", sortMode: "merge_sort" };
  }
  if (domainKind === "mathematics" && /calculus|derivative|integral|đạo hàm|dao ham|tích phân|tich phan|giải tích|giai tich/.test(txt)) {
    return { visualMode: "mathematics", sortMode: "merge_sort" };
  }
  return { visualMode: "concept", sortMode: "merge_sort" };
}

/**
 * Only these visual modes have 1-to-1 bound M8.4 simulation telemetry whose output keys
 * are fully localized in Vietnamese and match the exact topic being rendered:
 *   - ai (neural forward pass), astar (A* open/closed sets), genetic (generation/fitness), astronomy (Kepler orbits).
 * All other modes either receive unrelated generic/kinematics/pendulum/A* simulation snapshots
 * or unlocalized camelCase English variables, so they use their curated Vietnamese `defaultInsightByMode`.
 */
const MODES_WITHOUT_SIMULATION_STAT_PILLS: ReadonlySet<ViralVisualMode> = new Set<ViralVisualMode>([
  "transformer",
  "action_potential",
  "concept",
  "sorting",
  "binary_search",
  "cryptography",
  "physics",
  "biology",
  "mathematics",
  "chemistry",
  "photosynthesis",
  "newton",
  "fourier",
  "pendulum",
  "idealgas",
  "blackhole",
  "bayes",
  "pagerank",
  "dijkstra",
  "fibonacci",
  "crispr",
  "quantum",
  "doubleslit",
  "gametheory",
  "chaos",
  "rsa",
]);

export function shouldUseSimulationStatPills(visualMode: ViralVisualMode, rawPillCount: number): boolean {
  return !MODES_WITHOUT_SIMULATION_STAT_PILLS.has(visualMode) && rawPillCount >= 2;
}

export function getViralHookLines(topic: string, title: string, locale: M89VideoLocale): string[] {
  const txt = `${topic} ${title}`.toLowerCase();
  if (locale === "vi") {
    const curatedSpec = findCuratedStemSpec(txt);
    if (curatedSpec?.viralHookLines) {
      return [...curatedSpec.viralHookLines];
    }
    // Wave 48 — +12 STEM topics (each line <= 34 chars for zero 9:16 mobile clipping)
    if (/huffman/.test(txt)) {
      return ["Cách ZIP nén file nhỏ đi 50%", "mà KHÔNG MẤT 1 BIT nào: Huffman!"];
    }
    if (/bloom\s*filter/.test(txt)) {
      return ["Kiểm tra 1 TỶ tài khoản trong 1ms", "bằng mảng bit: Bloom Filter!"];
    }
    if (/monte\s*carlo/.test(txt)) {
      return ["Ném phi tiêu NGẪU NHIÊN lại", "tính ra số Pi: Monte Carlo!"];
    }
    if (/euler'?s?\s*identity|beautiful\s*equation/.test(txt)) {
      return ["Phương trình đẹp nhất Toán học:", "e^(iπ) + 1 = 0 nối 5 hằng số!"];
    }
    if (/doppler/.test(txt)) {
      return ["Vì sao còi xe cứu thương đổi giọng", "khi chạy ngang? Hiệu ứng Doppler!"];
    }
    if (/time\s*dilation|special\s*relativity/.test(txt)) {
      return ["Bay gần tốc độ ánh sáng —", "Thời gian TRÔI CHẬM LẠI thế nào?"];
    }
    if (/gradient\s*descent/.test(txt)) {
      return ["Cách AI tự học từ sai số:", "Thuật toán leo dốc Gradient!"];
    }
    if (/k-?means|unsupervised\s*cluster/.test(txt)) {
      return ["Không cần nhãn — AI tự gom nhóm", "dữ liệu bằng K-Means thế nào?"];
    }
    if (/action\s*potential|neuron\s*action/.test(txt)) {
      return ["Não phát xung điện 100 m/s", "nhờ kênh ion Na+/K+ thế nào?"];
    }
    if (/catalyst|activation\s*energy/.test(txt)) {
      return ["Chất xúc tác tăng tốc phản ứng", "gấp TRIỆU lần mà không hao hụt!"];
    }
    if (/gravitational\s*lensing/.test(txt)) {
      return ["Thiên hà bẻ cong ánh sáng như", "thấu kính khổng lồ trong vũ trụ!"];
    }
    if (/diffie-?hellman/.test(txt)) {
      return ["Tạo chung MẬT KHẨU BÍ MẬT", "giữa nơi công cộng: Diffie-Hellman!"];
    }
    // Wave 49 — +24 STEM topics (each line <= 34 chars for zero 9:16 mobile clipping)
    if (/trie|prefix\s*tree/.test(txt)) {
      return ["Gõ 2 chữ đã gợi ý cả câu:", "Cây tiền tố Trie nhanh cỡ nào?"];
    }
    if (/knapsack|dynamic\s*programming/.test(txt)) {
      return ["Bài toán Cái túi: Quy hoạch động", "tối ưu giá trị trong tích tắc!"];
    }
    if (/consistent\s*hashing/.test(txt)) {
      return ["Thêm máy chủ không sập cache:", "Vòng băm Consistent Hashing!"];
    }
    if (/monty\s*hall/.test(txt)) {
      return ["Đổi cửa tăng GẤP ĐÔI tỉ lệ thắng?", "Nghịch lý xác suất Monty Hall!"];
    }
    if (/mandelbrot|fractal/.test(txt)) {
      return ["Công thức 3 ký tự z² + c tạo ra", "vũ trụ vô hạn Mandelbrot!"];
    }
    if (/central\s*limit|bell\s*curve/.test(txt)) {
      return ["Vì sao mọi thứ trong tự nhiên", "đều hội tụ về Hình Chuông?"];
    }
    if (/superconduct/.test(txt)) {
      return ["Điện trở BẰNG 0 — Tàu đệm từ", "bay lơ lửng nhờ Siêu dẫn!"];
    }
    if (/bernoulli|airplane\s*lift/.test(txt)) {
      return ["Máy bay 400 tấn bay lên trời", "nhờ định luật Bernoulli thế nào?"];
    }
    if (/nuclear\s*fusion/.test(txt)) {
      return ["Nhiệt hạch: Mặt Trời đốt Hydro", "tạo năng lượng sạch vô tận!"];
    }
    if (/diffusion\s*model/.test(txt)) {
      return ["Từ nhiễu hạt trắng vẽ thành ảnh:", "Bí mật AI Diffusion Models!"];
    }
    if (/q-?learning|reinforcement\s*learning/.test(txt)) {
      return ["AI tự chơi game phá đảo kỷ lục", "nhờ Học tăng cường Q-Learning!"];
    }
    if (/convolutional|\bcnn\b/.test(txt)) {
      return ["AI nhìn ảnh như mắt người nhờ", "Mạng tích chập CNN thế nào?"];
    }
    if (/mrna\s*vaccine/.test(txt)) {
      return ["Vaccine mRNA dạy tế bào tạo", "lá chắn miễn dịch thế nào?"];
    }
    if (/atp\s*synthase/.test(txt)) {
      return ["Động cơ nano quay 9.000 vòng/phút", "trong từng tế bào: ATP Synthase!"];
    }
    if (/epigenetics/.test(txt)) {
      return ["Cùng 1 bộ gen nhưng khác số phận:", "Công tắc bật-tắt Epigenetics!"];
    }
    if (/solid-?state\s*battery|lithium\s*ion/.test(txt)) {
      return ["Bên trong pin Thể Rắn: Ion chạy", "qua điện phân rắn siêu an toàn!"];
    }
    if (/hydrogen\s*bonding|water\s*anomaly/.test(txt)) {
      return ["Vì sao băng NỔI trên mặt nước?", "Bí mật liên kết Hydro kỳ diệu!"];
    }
    if (/electrolysis/.test(txt)) {
      return ["Dùng dòng điện tách nước thành", "khí Hydro xanh: Điện phân!"];
    }
    if (/neutron\s*star|pulsar/.test(txt)) {
      return ["1 thìa sao Neutron nặng TỶ tấn", "và quay 700 vòng mỗi giây!"];
    }
    if (/cosmic\s*microwave|big\s*bang/.test(txt)) {
      return ["Bức xạ nền vũ trụ: Bức ảnh", "em bé của Big Bang 13.8 tỷ năm!"];
    }
    if (/lagrange\s*point/.test(txt)) {
      return ["Bãi đỗ xe giữa không gian: Điểm", "Lagrange giữ kính James Webb!"];
    }
    if (/zero\s*knowledge|\bzkp\b/.test(txt)) {
      return ["Chứng minh bạn biết mật khẩu", "mà KHÔNG HỀ TIẾT LỘ nó: ZKP!"];
    }
    if (/elliptic\s*curve|\becc\b/.test(txt)) {
      return ["Khóa ngắn gấp 10 lần RSA nhưng", "bảo mật tương đương: Mật mã ECC!"];
    }
    if (/merkle\s*tree/.test(txt)) {
      return ["Xác minh 1 giao dịch trong hàng", "triệu bản ghi: Cây Merkle!"];
    }
    if (/quick\s*sort|sắp xếp nhanh/.test(txt)) {
      return ["QuickSort nhanh thần tốc...", "nhưng 1 lỗi làm nó chậm O(n^2)!"];
    }
    if (/merge\s*sort|sắp xếp trộn/.test(txt)) {
      return ["Tại sao Merge Sort KHÔNG BAO GIỜ", "rơi vào bẫy O(n^2)?"];
    }
    if (/bubble\s*sort|sắp xếp nổi bọt/.test(txt)) {
      return ["Bubble Sort nổi bọt thế nào?", "Vì sao chậm với mảng dữ liệu lớn?"];
    }
    if (/binary\s*search|tìm kiếm nhị phân|tim kiem nhi phan/.test(txt)) {
      return ["1 TRIỆU phần tử — Tìm đúng", "chỉ trong 20 BƯỚC?!"];
    }
    if (/\brsa\b|public\s*key|asymmetric\s*encrypt|khóa công khai|khoa cong khai/.test(txt)) {
      return ["Nhân 2 số nguyên tố mất 1 giây —", "Tách ngược RSA tốn HÀNG TỶ NĂM?!"];
    }
    if (/chaos\s*theory|butterfly\s*effect|lorenz|hỗn loạn|hon loan|cánh bướm|canh buom/.test(txt)) {
      return ["Sai số 0.0001 — Dự báo thời tiết", "vỡ vụn bởi Hiệu ứng Cánh bướm?!"];
    }
    if (/bitcoin|sha-?256|proof of work|blockchain/.test(txt)) {
      return ["Đổi đúng 1 KÝ TỰ — Toàn bộ", "mã băm Bitcoin nổ tung!"];
    }
    if (/transformer|self-?attention|attention|chú ý|chu y/.test(txt)) {
      return ["Bí mật giúp AI hiểu cả đoạn văn:", "Công thức Attention Transformer!"];
    }
    if (/neural|mạng nơ-ron|deep learning|backprop/.test(txt)) {
      return ["Mạng Nơ-ron học cách dự đoán", "chỉ bằng phép nhân ma trận?"];
    }
    if (/dijkstra|đường đi ngắn nhất|duong di ngan nhat/.test(txt)) {
      return ["Google Maps tìm đường ngắn nhất", "giữa TRIỆU ngã tư nhờ Dijkstra!"];
    }
    if (/a\*|astar|pathfinding|tìm đường/.test(txt)) {
      return ["Cách Google Maps & trò chơi tìm", "đường ngắn nhất trong 1ms!"];
    }
    if (/pendulum|con lắc/.test(txt)) {
      return ["Quả nặng gấp 10 lần — Con lắc", "có lắc nhanh hơn KHÔNG?!"];
    }
    if (/projectile|ném xiên|gravity|trọng trường/.test(txt)) {
      return ["Ném cùng 1 lực — Trên Sao Hỏa", "bay XA GẤP 2.6 LẦN Trái Đất!"];
    }
    if (/crispr|cas9|gene\s*edit|chỉnh sửa gen|chinh sua gen/.test(txt)) {
      return ["CRISPR-Cas9: Chiếc kéo sinh học", "sửa lỗi DNA chính xác từng gen!"];
    }
    if (/dna|adn|helix|nhân đôi/.test(txt)) {
      return ["3 TỶ cặp base DNA tự nhân đôi", "gần như KHÔNG SAI SÓT!"];
    }
    if (/photosynthesis|quang hợp/.test(txt)) {
      return ["Cây xanh biến ÁNH SÁNG + CO2", "thành OXY & ĐƯỜNG bằng cách nào?"];
    }
    if (/genetic\s*algorithm|di truyền/.test(txt)) {
      return ["AI tiến hóa lời giải tối ưu", "y hệt CHỌN LỌC TỰ NHIÊN!"];
    }
    if (/newton|định luật newton|cơ học/.test(txt)) {
      return ["Chỉ 3 định luật F = m·a mà giải", "được cả TÊN LỬA lẫn QUỸ ĐẠO!"];
    }
    if (/fourier/.test(txt)) {
      return ["Tách 1 bản nhạc hỗn độn thành", "từng sóng sin bằng Fourier?!"];
    }
    if (/calculus|derivative|integral|giải tích|đạo hàm/.test(txt)) {
      return ["Đạo hàm & Tích phân thực chất", "là 2 mặt của cùng 1 đồng xu!"];
    }
    if (/ideal\s*gas|pv\s*=\s*nrt|khí lý tưởng/.test(txt)) {
      return ["Tại sao lốp xe dễ nổ mùa hè?", "Bí mật phương trình PV = nRT!"];
    }
    if (/pagerank|page\s*rank|xếp hạng trang|xep hang trang|google\s*search/.test(txt)) {
      return ["Thuật toán PageRank giúp Google", "xếp hạng HÀNG TỶ trang web!"];
    }
    if (/fibonacci|golden\s*ratio|tỉ lệ vàng|tỷ lệ vàng|ti le vang|ty le vang|xoắn ốc vàng|xoan oc vang/.test(txt)) {
      return ["Dãy Fibonacci & Tỷ lệ Vàng 1.618:", "Mật mã ẩn giấu khắp tự nhiên!"];
    }
    if (/game\s*theory|prisoner'?s?\s*dilemma|nash\s*equilibrium|lý thuyết trò chơi|ly thuyet tro choi|tù nhân/.test(txt)) {
      return ["Cùng chọn lợi nhất lại cùng thua?", "Bẫy Cân bằng Nash của Tù nhân!"];
    }
    if (/double\s*slit|two\s*slit|hai khe|khe kép|khe kep/.test(txt)) {
      return ["Bắn từng hạt lại ra vân sóng?!", "Đặt máy dò là vân sóng biến mất!"];
    }
    if (/quantum\s*comput|quantum\s*gate|máy\s*tính\s*lượng\s*tử|may\s*tinh\s*luong\s*tu/.test(txt)) {
      return ["1 Qubit vừa là 0 VỪA là 1?!", "Cổng lượng tử giao thoa ra sao?"];
    }
    if (/eigenvalue|eigenvector|trị riêng|tri rieng|vectơ riêng|vecto rieng/.test(txt)) {
      return ["Ma trận xoay mọi hướng, trừ 1?", "Bí mật Trị riêng & Vectơ riêng!"];
    }
    if (/maxwell\s*'?s?\s*equation|phương trình maxwell|phuong trinh maxwell/.test(txt)) {
      return ["4 phương trình Maxwell chứng minh", "ÁNH SÁNG chính là sóng điện từ!"];
    }
    if (/general\s*relativity|tương đối rộng|tuong doi rong/.test(txt)) {
      return ["Trọng lực không phải lực hút?!", "Vật chất bẻ cong không-thời gian!"];
    }
    if (/turing\s*machine|halting\s*problem|máy turing|may turing|bài toán dừng|bai toan dung/.test(txt)) {
      return ["Có bài toán máy tính BÓ TAY?!", "Nghịch lý Bài toán Dừng của Turing!"];
    }
    if (/plate\s*tectonic|subduction|kiến tạo mảng|kien tao mang/.test(txt)) {
      return ["Lục địa đang trôi 1–10 cm/năm!", "Đới hút chìm tạo động đất ra sao?"];
    }
    if (/quantum|entanglement|vướng víu lượng tử|vuong viu luong tu|lượng tử|luong tu|bell'?s?\s*inequality/.test(txt)) {
      return ["2 hạt cách nhau CẢ THIÊN HÀ", "vẫn đồng bộ tức thì nhờ lượng tử?"];
    }
    if (/bayes|bayesian|định lý bayes|xác suất có điều kiện/.test(txt)) {
      return ["Xét nghiệm chuẩn 99% — Nhưng", "dương tính chỉ có 16.7%?!"];
    }
    if (/black\s*hole|event\s*horizon|schwarzschild|hố đen|chân trời sự kiện/.test(txt)) {
      return ["Nén Trái Đất thành Hố Đen:", "Nhỏ hơn 1 VIÊN BI 8.87mm?!"];
    }
    if (isChemistryOrbitalTopic(txt)) {
      return ["Obitan nguyên tử chồng lấn nhau", "tạo liên kết σ, π giữ chặt phân tử!"];
    }
    if (/chem|atom|molecule|acid|base|thang\s*(?:đo|do)\s*ph|\bpH\b|hóa học|nguyên tử|phân tử/.test(txt) || /\bpH\b/.test(String(topic ?? ""))) {
      return ["Mỗi bậc pH thay đổi độ axit", "GẤP 10 LẦN — Bạn có biết?!"];
    }
    if (isAstronomyOrbitalTopic(txt)) {
      return ["Muốn thoát khỏi lực hút Sao Mộc?", "Tên lửa phải bay 59.5 km/GIÂY!"];
    }
  }
  const localized = localizeTopicTitle(topic, title, locale);
  return [localized];
}

/** Hook của DesignPlan đã duyệt thắng hook suy từ topic/template. */
export function resolvePlanHookLines(
  hookText: string | undefined,
  topic: string,
  title: string,
  locale: M89VideoLocale
): string[] {
  const hook = hookText?.replace(/\s+/g, " ").trim();
  return hook ? [hook] : getViralHookLines(topic, title, locale);
}

export async function renderViralMotionVideoOnly(params: {
  experience: M87ComposedExperience;
  sceneSnapshots: SceneSimulationSnapshot[] | null;
  sceneDurs: number[];
  width: number;
  height: number;
  fps?: number;
  bitrateKbps: number;
  locale?: M89VideoLocale;
  brandName?: string;
  visualGrammar?: string;
  visualGrammars?: string[];
  visualLabels?: string[][];
  hookText?: string;
  visualOnScreenText?: string[][];
  visualLayouts?: string[];
  visualEvents?: Array<Array<{ atSec: number; kind: string; label: string }>>;
  visualMechanisms?: Array<M89SceneMechanism | null>;
  visualMechanismWarnings?: string[];
  visualTextAnchors?: Array<Array<{ text: string; element: string; mechanism: string }>>;
  visualAssets?: Array<M89SceneVisualAsset | null>;
  /** Anchor badge plan vòng 3: text thật chỉ từ startSec, trước đó placeholder. */
  anchorBadge?: RendererAnchorBadge | null;
  /** Mốc payoff plan: stat payoff chỉ hiện từ giây này. */
  payoffAtSec?: number | null;
  /** Payoff text plan để trích số stat bị gate. */
  payoffText?: string | null;
  payoffStatNumbers?: string[];
  eyePath?: Array<{ focalPoint?: { x: number; y: number }; focalZone?: string; captionAnchor?: string }>;
  tempDir: string;
  destVideoPath: string;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<boolean> {
  const available = await isViralMotionEngineAvailable();
  if (!available) return false;

  const {
    experience,
    sceneSnapshots,
    sceneDurs,
    width,
    height,
    bitrateKbps,
    tempDir,
    destVideoPath,
    timeoutMs,
  } = params;
  const fps = Number(params.fps ?? 60);
  const locale: M89VideoLocale = params.locale ?? DEFAULT_M89_VIDEO_LOCALE;
  const brandName = resolveBrandName(params.brandName);
  const theme = resolveDomainTheme(experience.domain, experience.topic, locale);
  const { visualMode, sortMode } = resolveViralVisualMode(
    experience.topic,
    experience.title,
    theme.kind
  );
  const hookLines = dedupeRendererLabels(
    resolvePlanHookLines(params.hookText, experience.topic, experience.title, locale)
  );
  if (hookLines.length === 0) hookLines.push(cleanRendererText(experience.title, "Khám phá cơ chế"));
  const seenEventLabels = new Set<string>();
  const mechanismWarnings: string[] = [...(params.visualMechanismWarnings ?? [])];

  const activeSession = experience.activeControllerSessionId
    ? experience.controllerSessions[experience.activeControllerSessionId]
    : Object.values(experience.controllerSessions)[0];
  const baseOutputs = activeSession?.outputs ?? {};

  // Gate stat payoff: timing tường minh từ plan thắng; thiếu thì suy từ
  // nhãn plan đã mask (visualLabels/visualOnScreenText từng scene).
  const payoffGate = resolvePayoffStatGate({
    anchorBadge: params.anchorBadge ?? null,
    payoffAtSec: params.payoffAtSec ?? null,
    payoffText: params.payoffText ?? null,
    payoffStatNumbers: params.payoffStatNumbers ?? null,
    planLabelScenes: (() => {
      const hasMasked = (scenes?: string[][]) =>
        (scenes ?? []).some((labels) => labels.some((l) => l.includes("?")));
      if (hasMasked(params.visualLabels)) return params.visualLabels!;
      if (hasMasked(params.visualOnScreenText)) return params.visualOnScreenText!;
      return params.visualLabels ?? params.visualOnScreenText ?? [];
    })(),
    totalDurationSec: sceneDurs.reduce((a, b) => a + b, 0),
  });
  const sceneStartSecs = sceneDurs.map((_, i) =>
    Number(sceneDurs.slice(0, i).reduce((a, b) => a + b, 0).toFixed(2)));

  const scenesPayload = experience.scenes.map((scene, i) => {
    const dur = sceneDurs[i] ?? Math.max(2, Number(scene.durationSec) || 6);
    const sceneStartSec = sceneStartSecs[i] ?? 0;
    const loc = localizeSceneContent(scene, experience, i, locale);
    const snap = sceneSnapshots?.[i];
    const outputs = snap?.outputs ?? baseOutputs;
    // Filter out dry boolean "SAI"/"ĐÚNG" spreadsheet flags and keep punchy numeric/formula chips
    const rawPills: Array<[string, string]> = Object.entries(outputs)
      .filter(([k, v]) => !/^(verified|isvalidblock|complementarityverified)$/i.test(k.replace(/[^a-z0-9]/gi, "")) && String(v).toLowerCase() !== "false")
      .slice(0, 3)
      .map(([k, v]) => [localizeMetricLabel(k, locale), localizeMetricValue(String(v), locale)]);
    const defaultInsightByMode: Record<ViralVisualMode, Array<[string, string]>> = {
      binary_search: [["MỤC TIÊU", "31"], ["n = 1 TRIỆU", "<= 20 BƯỚC"], ["TỐC ĐỘ", "O(log2 n)"]],
      cryptography: [["HÀM BĂM", "SHA-256"], ["TUYẾT LỞ", "~50% BIT ĐẢO"], ["XÁC MINH", "O(1)"]],
      ai: [["KÍCH HOẠT", "ReLU / Sigmoid"], ["TỐI ƯU", "Hạ Gradient"], ["MẤT MÁT", "MSE Giảm dần"]],
      astar: [["CÔNG THỨC", "f = g + h"], ["TỐI ƯU", "Ngắn nhất"], ["ỨNG DỤNG", "Bản đồ & Trò chơi"]],
      physics: [["TRÁI ĐẤT", "40.8m (g=9.81)"], ["SAO HỎA", "107.8m (g=3.71)"], ["TỈ LỆ", "XA GẤP 2.6x"]],
      biology: [["QUY MÔ", "3 TỶ CẶP BASE"], ["NGUYÊN TẮC", "A-T | C-G"], ["CƠ CHẾ", "Bán bảo toàn"]],
      mathematics: [["HÀM SỐ", "f(x) = x^2"], ["ĐẠO HÀM", "f'(1.5) = 3.0"], ["TÍCH PHÂN", "Diện tích 9.00"]],
      chemistry: [["NGUYÊN TỬ", "Bohr 6e-"], ["THANG pH", "0..14 (-log[H+])"], ["PHẢN ỨNG", "2H2+O2->2H2O"]],
      astronomy: [["QUỸ ĐẠO", "Kepler II"], ["TRÁI ĐẤT", "v_esc 11.2 km/s"], ["SAO MỘC", "v_esc 59.5 km/s"]],
      genetic: [["THẾ HỆ", "1 -> 40"], ["CƠ CHẾ", "Lai ghép & Đột biến"], ["THÍCH NGHI", "98% Tối ưu"]],
      photosynthesis: [["ĐẦU VÀO", "6CO2 + 6H2O"], ["NĂNG LƯỢNG", "Quang năng -> ATP"], ["ĐẦU RA", "Glucose + 6O2"]],
      newton: [["ĐỊNH LUẬT I", "ΣF = 0 (Quán tính)"], ["ĐỊNH LUẬT II", "F = m · a"], ["ĐỊNH LUẬT III", "Phản lực tên lửa"]],
      fourier: [["PHÂN RÃ", "f1 + 3f1 + 5f1"], ["BIẾN ĐỔI", "Thời gian -> Tần số"], ["TỐC ĐỘ FFT", "O(N log N)"]],
      pendulum: [["CHU KỲ", "T = 2π·√(L/g)"], ["BẢO TOÀN", "Cơ năng không đổi"], ["GÓC LỆCH", "θ(t) = θ0·cos(ωt)"]],
      idealgas: [["PHƯƠNG TRÌNH", "PV = nRT"], ["ĐẲNG NHIỆT", "V giảm -> P tăng"], ["ĐẲNG TÍCH", "T tăng -> P tăng"]],
      blackhole: [["BÁN KÍNH Rs", "Rs = 2GM / c²"], ["TRÁI ĐẤT", "Rs = 8.87 mm"], ["GIÃN THỜI GIAN", "τ = t·√(1-Rs/r)"]],
      bayes: [["CÔNG THỨC", "P(A|B)=P(B|A)P(A)/P(B)"], ["TỈ LỆ NỀN", "P(A) = 1% (1/100)"], ["HẬU NGHIỆM", "P(A|+) = 16.7%"]],
      pagerank: [["CÔNG THỨC", "PR=(1-d)+d·ΣPR/C"], ["HỆ SỐ D", "d = 0.85"], ["HỘI TỤ", "Lặp lũy thừa Markov"]],
      dijkstra: [["NỚI LỎNG", "d[v]=min(d[v],d[u]+w)"], ["HÀNG ĐỢI", "Ưu tiên Min-Heap"], ["ĐỘ PHỨC TẠP", "O((V+E) log V)"]],
      fibonacci: [["TỈ LỆ VÀNG", "φ = (1+√5)/2 ≈ 1.618"], ["DÃY SỐ", "1, 1, 2, 3, 5, 8, 13"], ["GÓC VÀNG", "137.5° (Hướng dương)"]],
      crispr: [["ENZYME", "Cas9 + sgRNA"], ["MỤC TIÊU", "PAM (NGG)"], ["SỬA CHỮA", "Cắt đôi -> HDR/NHEJ"]],
      quantum: [["TRẠNG THÁI", "|Ψ-> = (|↑↓>-|↓↑>)/√2"], ["BELL CHSH", "S = 2√2 ≈ 2.83 > 2"], ["ĐO LƯỜNG", "Khóa spin ngược tức thì"]],
      doubleslit: [["CÔNG THỨC", "d · sin(θ) = m · λ"], ["CƯỜNG ĐỘ", "I = I₀ cos²(Δφ/2)"], ["QUAN SÁT", "Sóng <-> 2 vạch"]],
      transformer: [["CÔNG THỨC", "softmax(QKᵀ/√d_k)V"], ["CƠ CHẾ", "Multi-Head Q/K/V"], ["XỬ LÝ", "Song song"]],
      gametheory: [["CÂN BẰNG NASH", "(Phản bội, Phản bội)"], ["TỐI ƯU PARETO", "(Hợp tác, Hợp tác)"], ["CHIẾN LƯỢC LẶP", "Tit-for-Tat -> Hợp tác"]],
      chaos: [["HỆ LORENZ", "σ=10, ρ=28, β=8/3"], ["SAI SỐ ĐẦU", "δ₀ = 10^-6"], ["LYAPUNOV", "λ ≈ 0.906 > 0"]],
      rsa: [["CỬA SẬP", "N = p × q (2048-bit)"], ["MÃ HÓA", "C = M^e mod N"], ["GIẢI MÃ", "M = C^d mod N"]],
      sorting: [["SO SÁNH", "Trực tiếp"], ["ĐỔI CHỖ", "Từng bước"], ["TỐC ĐỘ", "O(n log n)"]],
      action_potential: [["ĐIỆN THẾ NGHỈ", "-70 mV"], ["NGƯỠNG KÍCH", "-55 mV"], ["ĐỈNH XUNG", "+40 mV (100 m/s)"]],
      concept: [["LOẠI", "Minh họa khái niệm"], ["SỐ LIỆU", "Xem công thức"], ["NỘI DUNG", "Theo bài học"]],
    };
    let statPills = shouldUseSimulationStatPills(visualMode, rawPills.length) ? rawPills : defaultInsightByMode[visualMode];
    if (visualMode === "chemistry" && isChemistryOrbitalTopic(`${experience.topic} ${experience.title}`)) {
      statPills = [
        ["OBITAN NGUYÊN TỬ", "1s (Cầu) & 2p (Tạ)"],
        ["LIÊN KẾT LCAO", "σ, π vs σ*, π*"],
        ["LAI HÓA CH₄", "sp³ (109.5°)"],
      ];
    }
    // For data-driven concept scenes, build topic-grounded pills & cards instead of generic boilerplate.
    const curatedStem = findCuratedStemSpec(`${experience.topic} ${experience.title}`);
    // Beat curated tiến triển theo đoạn cảnh, không i%3 quay vòng (ca dơi).
    const curatedBeat = curatedStem
      ? curatedBeatForScene(i, experience.scenes.length, curatedStem.scenes.length)
      : null;
    const curatedScene = curatedStem && curatedBeat ? curatedStem.scenes[curatedBeat.beat] : undefined;
    const cleanConcepts = (scene.conceptsCovered ?? [])
      .map((c) => cleanRendererText(c, ""))
      .filter(
        (c) =>
          c.length > 0 &&
          !/^(model parameters|computed dynamics|mechanism|relationships|core mechanism|parameters|interactive exploration|verification)$/i.test(c) &&
          c.toLowerCase() !== experience.topic.trim().toLowerCase()
      );
    const hookFull = hookLines.join(" ").trim();
    const localizedTopic = localizeTopicTitle(experience.title || experience.topic, experience.topic, locale).trim();
    const shortTopicLabel =
      localizedTopic.length <= 26
        ? localizedTopic
        : localizedTopic.slice(0, 26).replace(/\s+\S*$/, "").trim() || localizedTopic.slice(0, 26);
    // Nhãn/board plan resample theo tỉ lệ timeline, không clamp lấy nhãn
    // scene payoff hiện ở scene compose sớm; nhãn đã mask "?" giữ nguyên.
    const boardLines = dedupeRendererLabels(
      params.visualOnScreenText?.[
        planSceneIndexForComposeScene(i, experience.scenes.length, params.visualOnScreenText.length)
      ] ?? []
    );
    const planLabels = dedupeRendererLabels(
      params.visualLabels?.[
        planSceneIndexForComposeScene(i, experience.scenes.length, params.visualLabels.length)
      ] ?? []
    );
    const conceptCards: string[] = curatedScene
      ? curatedScene.cards.map((_, ci) =>
          curatedScene.cards[(ci + (curatedBeat?.subBeat ?? 0)) % curatedScene.cards.length]!)
      : [];
    if (!curatedScene) {
      // Plan đã duyệt là nguồn sự thật cho card/pill: số/chữ của cảnh
      // thắng concept template và fallback generic.
      for (const line of [...boardLines, ...planLabels]) {
        if (conceptCards.length >= 3) break;
        if (!conceptCards.some((x) => x.toLowerCase() === line.toLowerCase())) conceptCards.push(line);
      }
      if (i === 0 && hookFull && conceptCards.length < 3) conceptCards.push(hookFull);
      for (const c of cleanConcepts) {
        if (conceptCards.length >= 3) break;
        if (!conceptCards.some((x) => x.toLowerCase() === c.toLowerCase())) conceptCards.push(c);
      }
      if (conceptCards.length < 3 && loc.purpose) {
        const pClean = cleanRendererText(loc.purpose, "");
        if (pClean && !conceptCards.includes(pClean)) conceptCards.push(pClean);
      }
      while (conceptCards.length < 3) {
        const fallbackSteps = [
          `Cơ chế cốt lõi của ${experience.topic}`,
          `Nguyên lý vận hành & yếu tố quyết định (${theme.badge})`,
          `Ý nghĩa & ứng dụng thực tế trong đời sống`,
        ];
        conceptCards.push(fallbackSteps[conceptCards.length]!);
      }
    }
    const conceptKeyLine = cleanRendererText(
      curatedStem
        ? resolveCuratedSceneKeyLine(curatedStem.keyFormula, i)
        : `KEY: ${hookFull || experience.topic}`,
      `KEY: ${hookFull || "Ý cốt lõi"}`
    );
    if (visualMode === "concept") {
      if (curatedStem) {
        const pillTriplet = curatedStem.statPills.map(
          ([k, v]) =>
            [localizeMetricLabel(k, locale), localizeViralStatPillValue(v, locale)] as [string, string]
        );
        // Chip nhãn giữ nguyên vị trí mọi cảnh: xoay vòng mỗi scene làm
        // người xem phải đọc lại từ đầu (lỗi video thật máu tĩnh mạch).
        statPills = pillTriplet;
      } else {
        const focusLabel = cleanConcepts[0] ?? (i === 0 ? "Cơ chế cốt lõi" : i === 1 ? "Tham số & quy luật" : "Ứng dụng thực tế");
        const sceneLabels = params.visualLabels?.[
          planSceneIndexForComposeScene(i, experience.scenes.length, params.visualLabels.length)
        ] ?? [];
        // Pill phải phục vụ claim của cảnh: nhãn số có đối tượng hoặc
        // card trọng tâm của chính cảnh, không panel generic đứng yên.
        statPills = sceneLabels.length >= 2
          ? [
              ["SỐ LIỆU", sceneLabels[0]!.slice(0, 26)],
              ["ĐỐI CHIẾU", sceneLabels[1]!.slice(0, 26)],
              ["TRỌNG TÂM", focusLabel.slice(0, 22)],
            ]
          : conceptCards.slice(0, 3).map((card, ci) =>
              ["BƯỚC " + (ci + 1), card.slice(0, 26)] as [string, string]);
      }
    }

    // Scale cues proportionally to rendered scene duration
    const rawDur = Math.max(0.5, Number(scene.durationSec) || dur);
    const scale = dur / rawDur;
    // Caption karaoke cụm 2-4 từ (hướng video mẫu π): mở rộng cue sẵn có,
    // timing chia tỉ lệ theo từ trong cue gốc, không bịa timing từng từ.
    const captionFallback =
      cleanRendererText(loc.purpose, "") ||
      dedupeRendererLabels(conceptCards)[0] ||
      cleanRendererText(loc.title, "");
    const cleanCueText = (txt: string) => {
      const clean = cleanRendererText(txt, "");
      if (!clean || (locale === "vi" && looksEnglishCaption(clean))) return captionFallback;
      return clean;
    };
    const rawCues = (loc.subtitleCues.length > 0
      ? loc.subtitleCues.map((c) => ({
          startSec: Number(((Number(c.startSec) || 0) * scale).toFixed(3)),
          endSec: Number(((Number(c.endSec) || rawDur) * scale).toFixed(3)),
          text: cleanCueText(c.text),
        }))
      : [{ startSec: 0, endSec: dur, text: captionFallback }]
    ).filter((c, ci, arr) => c.text && (ci === 0 || normLabelKey(c.text) !== normLabelKey(arr[ci - 1]!.text)));
    const cues = expandCaptionCuesToKaraoke(rawCues);

    const localizedCards = dedupeRendererLabels(
      conceptCards.slice(0, 3).map((c) => localizeViralConceptCardLine(c, locale))
    );

    return {
      sceneId: scene.sceneId,
      title: cleanRendererText(loc.title, hookFull),
      purpose: cleanRendererText(loc.purpose, ""),
      durationSec: dur,
      startSec: sceneStartSec,
      // Stat pill tôn trọng timing scene + gate payoff: curated/default
      // triplet chứa stat payoff bị mask "?" trước gate, nhãn plan đã
      // mask giữ nguyên, từ gate hiện số thật.
      statPills: gateStatPillsForScene(statPills, payoffGate, sceneStartSec),
      // Anchor badge đã resolve theo scene: trước startSec placeholder
      // "?" (hoặc null = ẩn), từ startSec text thật.
      anchorBadge: resolveAnchorBadgeForScene(params.anchorBadge, payoffGate, sceneStartSec),
      cues,
      conceptCards: localizedCards,
      conceptSummary: cleanRendererText(loc.purpose, "") || hookFull || cleanRendererText(experience.topic, "Ý cốt lõi"),
      conceptKeyLine,
      diagramType: resolveCuratedDiagramType(curatedStem),
      // Grammar tổng quát: generic concept_map render cảnh động theo cơ chế,
      // không hộp chữ tĩnh; eyePath plan lái vị trí điểm hút từng scene.
      // Grammar từng cảnh theo claim từ DesignPlan; không có plan thì suy
      // từ nội dung cảnh, không một grammar cho mọi cảnh.
      visualGrammar:
        params.visualGrammars?.[Math.min(i, Math.max(0, (params.visualGrammars?.length ?? 1) - 1))] ??
        params.visualGrammar ??
        chooseVisualGrammar(`${experience.topic} ${loc.title} ${loc.purpose} ${conceptCards.join(" ")}`),
      visualLabels: planLabels,
      boardLines,
      // Bố cục + sự kiện hình từ DesignPlan; thiếu plan thì luân phiên
      // layout theo cảnh và suy sự kiện từ caption cues của chính cảnh.
      layoutMode:
        params.visualLayouts?.[Math.min(i, Math.max(0, (params.visualLayouts?.length ?? 1) - 1))] ??
        ["mechanism_full", "comparison_split", "step_build", "zoom_callout"][i % 4],
      visualEvents: dedupeVisualEventsForRender(
        params.visualEvents?.[Math.min(i, Math.max(0, (params.visualEvents?.length ?? 1) - 1))] ??
          cues.slice(0, 5).map((c, ci) => ({
            atSec: Number(Math.max(0, c.startSec).toFixed(2)),
            kind: ["reveal", "label", "arrow", "highlight", "transform"][ci % 5]!,
            label: c.text.split(/\s+/).slice(0, 6).join(" "),
          })),
        seenEventLabels,
        [
          ...boardLines, ...planLabels, ...localizedCards,
          ...(params.visualMechanisms?.[Math.min(i, Math.max(0, (params.visualMechanisms?.length ?? 1) - 1))]?.elements ?? []),
          params.visualMechanisms?.[Math.min(i, Math.max(0, (params.visualMechanisms?.length ?? 1) - 1))]?.process ?? "",
        ]
      ),
      eyePath: params.eyePath?.[Math.min(i, Math.max(0, (params.eyePath?.length ?? 1) - 1))] ?? null,
      mechanism: (() => {
        const resolved = resolveMechanismForRender(
          params.visualMechanisms?.[Math.min(i, Math.max(0, (params.visualMechanisms?.length ?? 1) - 1))] ?? null,
          i
        );
        if (resolved.warning && !mechanismWarnings.includes(resolved.warning)) {
          mechanismWarnings.push(resolved.warning);
        }
        return resolved.mechanism;
      })(),
      textAnchors:
        params.visualTextAnchors?.[Math.min(i, Math.max(0, (params.visualTextAnchors?.length ?? 1) - 1))] ?? [],
      // Asset gắn đúng scene của plan, không clamp nhân bản sang scene
      // compose thừa (ảnh minh họa sai cảnh tệ hơn procedural). Truyền
      // nguyên vẹn; renderer fallback + warning khi file thiếu/hỏng.
      ...(params.visualAssets?.[i] ? { asset: params.visualAssets[i] } : {}),
      diagramLabels: resolveCuratedDiagramLabels(curatedStem) ?? undefined,
      // Centre label for the generic concept_map archetype (topic name, never invented data)
      // Chữ trung tâm concept-map không được là tiếng Anh chưa Việt hóa
      // (ca thật "Heat Loss Through Head"): không dịch được thì dùng nhãn
      // Việt trung tính thay vì đốt chữ Anh giữa khung.
      conceptCenter: (() => {
        const raw = localizeViralConceptCardLine(
          resolveCuratedVietnameseTitle(curatedStem) ?? shortTopicLabel,
          locale
        );
        if (locale !== "vi") return raw;
        const enWords = raw.match(/\b(heat|loss|through|head|body|why|how|what|the|of|and|myth|fact|science)\b/gi) ?? [];
        const hasVi = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(raw);
        return enWords.length >= 2 && !hasVi ? "Ý cốt lõi" : raw;
      })(),
      // Viral Visual Atoms: generate → slice → animate (Scene 1 concept_map hook)
      visualAtoms: resolveVisualAtomsEnabled(
        resolveExperienceContentFormat(experience.topic, experience.title),
        resolveCuratedDiagramType(curatedStem),
        resolveVisualAtomsMotif(experience.topic || "", experience.title)
      ),
      visualAtomsMode: resolveVisualAtomsMode(
        resolveExperienceContentFormat(experience.topic, experience.title)
      ),
      visualAtomsSeed: hashTopicSeed(experience.topic || experience.title || "mathbits"),
      visualAtomsMotif: resolveVisualAtomsMotif(experience.topic || "", experience.title),
      accentAlt: theme.accentAlt,
    };
  });

  const totalDurationSec = Number(sceneDurs.reduce((a, b) => a + b, 0).toFixed(2));
  const payload = {
    width,
    height,
    fps,
    bitrateKbps,
    accent: theme.accent,
    accentAlt: theme.accentAlt,
    domainKind: theme.kind,
    domainBadge: theme.badge,
    visualMode,
    sortMode,
    contentFormat: resolveExperienceContentFormat(experience.topic, experience.title),
    brandName,
    hookLines,
    totalDurationSec,
    // Contract vòng 3 cho renderer: anchor badge text thật chỉ từ
    // startSec (trước đó placeholderText/ẩn), stat payoff chỉ từ
    // payoffGateSec. Per-scene statPills/anchorBadge đã gate sẵn ở bridge.
    anchorBadge: params.anchorBadge
      ? {
          text: params.anchorBadge.text,
          zone: params.anchorBadge.zone ?? "upper_right",
          startSec: params.anchorBadge.startSec ?? payoffGate?.gateSec ?? 0,
          placeholderText: params.anchorBadge.placeholderText ?? "?",
        }
      : null,
    payoffGateSec: payoffGate?.gateSec ?? null,
    // Mốc kết quả chạm đất (payoff.atSec) tách khỏi cổng stat a = g
    // (anchorBadge.startSec): renderer hiện kết quả trước, công thức sau.
    payoffResultSec: params.payoffAtSec ?? null,
    scenes: scenesPayload,
    mechanismWarnings,
  };

  const payloadPath = path.join(tempDir, "viral_payload.json");
  fs.writeFileSync(payloadPath, JSON.stringify(payload), "utf8");

  try {
    await execFileAsync(resolvePythonInterpreter(), [RENDERER_SCRIPT, payloadPath, destVideoPath], {
      signal: params.signal,
      // Family chi tiết 60fps (Birthday/Ice/Vacuum) vẽ ~0,11s/frame:
      // 42s = 2520 frame dễ vượt 420s khi máy bận song song, timeout
      // giết render tốt thành VIDEO_RENDER_FAILED. Đồng bộ sàn 900s
      // với ffmpeg trong videoExporter, trần 30 phút khớp stage.
      timeout: Math.min(1_800_000, Math.max(timeoutMs, 900_000)),
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (err) {
    const e = err as { stderr?: string; stdout?: string; killed?: boolean; signal?: string };
    const tail = String(e.stderr || e.stdout || "").trim().split("\n").slice(-12).join("\n");
    throw new Error(
      `viral renderer failed${e.killed ? ` (timeout/signal ${e.signal ?? "killed"})` : ""}` +
        (tail ? `: ${tail}` : `: ${err instanceof Error ? err.message : String(err)}`)
    );
  }

  return fs.existsSync(destVideoPath) && fs.statSync(destVideoPath).size > 20_000;
}
