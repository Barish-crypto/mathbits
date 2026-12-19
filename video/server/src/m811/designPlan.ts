/**
 * DesignPlan — contract "tự thiết kế" của Autonomous Universal Education Creator.
 *
 * Cắm vào trạng thái PLANNING của M8.11, ngay sau TopicBrief (RESEARCHING).
 * Builder suy ra DesignPlan từ TopicBrief + selection/research/P1 creative hiện
 * có; validator chặn thiết kế hứa quá claim, chữ trên hình không truy về claim
 * đã kiểm chứng, storyboard vượt thời lượng, và representation mô phỏng giả
 * tạo khi TopicBrief đã hạ cấp explainer_only. Chủ đề refuse /
 * needs_clarification không bao giờ có DesignPlan.
 *
 * DesignPlan là nguồn sự thật cho lớp chữ Format B: overlayCues sinh tự động
 * từ hook/label/payoff/comment prompt và được autonomousCreator truyền thẳng
 * vào đường render M8.9 (trừ khi người dùng đã cấp textOverlay tường minh).
 */
import type { M810SemanticTruth } from "../m810/types.js";
import type { P1CreativeDirection } from "../p1/types.js";
import {
  buildFormatBOverlayCues,
  type M89TextOverlayCue,
} from "../m89/textOverlay.js";
import type { EyeFocalZone, EyeMotionKind, SceneEyePath } from "../m89/types.js";
import { chooseSceneVisualGrammar, chooseVisualGrammar, type VisualGrammar } from "../m89/visualGrammar.js";
export type { VisualGrammar };
export type { EyeFocalZone, EyeMotionKind };
import type {
  TopicBrief,
  TopicBriefClaim,
  TopicBriefRepresentationKind,
} from "./topicBrief.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";
import { claimDisplayText } from "./claimLocalization.js";
import { pickWeightedFormat, type M811FormatId } from "./formatMetrics.js";
import { numbersIn } from "./numbers.js";
export { numbersIn };
import {
  deriveSceneGraph,
  sceneGraphSignature,
  validateSceneGraph,
  type SceneGraph,
} from "./sceneGraph.js";
export { deriveSceneGraph, sceneGraphSignature, validateSceneGraph };
export type {
  SceneGraph,
  SceneGraphEdge,
  SceneGraphEdgeRelation,
  SceneGraphNode,
  SceneGraphNodeKind,
  SceneGraphNodeState,
  SceneGraphTone,
} from "./sceneGraph.js";
export { SCENE_GRAPH_EDGE_RELATIONS, SCENE_GRAPH_NODE_KINDS, SCENE_GRAPH_VERSION } from "./sceneGraph.js";

export const DESIGN_PLAN_SCHEMA_VERSION = "design-plan.v1" as const;

export type DesignPlanFormat = "A_music_only" | "B_hook_board" | "C_explainer_voice";
export type DesignPlanRepresentation = TopicBriefRepresentationKind;
export type DesignPlanOverlayRole = "hook" | "label" | "payoff" | "comment_prompt" | "milestone";

export interface DesignPlanOverlayText {
  role: DesignPlanOverlayRole;
  text: string;
  startSec: number;
  endSec: number;
  safeZone: "top" | "center" | "bottom";
  /** Claim mà chữ này khẳng định; null chỉ cho comment_prompt (câu hỏi). */
  claimId: string | null;
}

export type DesignPlanEyePath = SceneEyePath;

/**
 * Khung hình động (Abigail 2026-12-15 tối, ca dơi): bố cục luân phiên theo
 * beat và sự kiện hình thật trong cảnh — element/label/mũi tên/sóng/cột/
 * nút xuất hiện-biến đổi-highlight mỗi ~1.2-2s, renderer thực thi, không
 * một khung cứng + panel tĩnh suốt video.
 */
export type SceneLayoutMode =
  | "mechanism_full"
  | "comparison_split"
  | "step_build"
  | "zoom_callout";

export const SCENE_LAYOUT_MODES: SceneLayoutMode[] = [
  "mechanism_full",
  "comparison_split",
  "step_build",
  "zoom_callout",
];

export type SceneVisualEventKind =
  | "reveal"
  | "label"
  | "arrow"
  | "wave"
  | "bar"
  | "node"
  | "highlight"
  | "zoom"
  | "transform";

export interface SceneVisualEvent {
  /** Giây tính từ đầu cảnh. */
  atSec: number;
  kind: SceneVisualEventKind;
  /** Nhãn ngắn truy về claim/caption của cảnh, hiện khi sự kiện xảy ra. */
  label: string;
}

/** Bố cục cảnh: luân phiên 4 mode, hai cảnh kề nhau không cùng bố cục. */
export function layoutModeForScene(sceneIndex: number): SceneLayoutMode {
  return SCENE_LAYOUT_MODES[Math.abs(sceneIndex) % SCENE_LAYOUT_MODES.length]!;
}

const EVENT_KINDS_BY_GRAMMAR: Record<VisualGrammar, SceneVisualEventKind[]> = {
  flow: ["reveal", "wave", "arrow", "highlight", "transform"],
  ratio_area: ["reveal", "bar", "label", "bar", "highlight"],
  comparison: ["reveal", "bar", "arrow", "highlight", "label"],
  transformation: ["reveal", "transform", "highlight", "label", "zoom"],
  cycle: ["reveal", "node", "arrow", "highlight", "transform"],
  force_motion: ["reveal", "arrow", "transform", "highlight", "zoom"],
  structure: ["reveal", "node", "node", "highlight", "zoom"],
  algorithm: ["reveal", "highlight", "arrow", "transform", "label"],
  timeline: ["reveal", "node", "label", "highlight", "zoom"],
};

/**
 * Sự kiện hình trong một cảnh: nhịp 1.2-2s, nhãn lấy từ cụm caption/claim
 * của chính cảnh (không bịa dữ kiện), loại sự kiện theo grammar cơ chế.
 */
const EVENT_LABEL_PHASES = [
  "lúc bắt đầu",
  "khi biến đổi tiếp diễn",
  "khi trạng thái rõ dần",
  "ở điểm cân bằng",
  "khi đối chiếu kết quả",
  "ở trạng thái cuối",
  "khi kiểm chứng lại",
  "ở mốc tiếp theo",
];

export function buildSceneVisualEvents(input: {
  spanSec: number;
  grammar: VisualGrammar;
  labels: string[];
  layoutMode?: SceneLayoutMode;
  /**
   * Nhãn đã dùng ở các scene trước (dedupe toàn plan): nhãn event không
   * lặp nguyên văn trong scene và không lặp quá 2 lần toàn plan — lỗi
   * job băng nổi "mặt nước: tinh thể băng lan dần" x4 mỗi scene.
   */
  usedLabels?: Set<string>;
}): SceneVisualEvent[] {
  const span = Math.max(0.5, input.spanSec);
  // Không cap cứng 16: cảnh dài tường minh (vd 60s/3 cảnh, thân 48s) cần
  // ~27 sự kiện mới giữ gap <=2.2s của validator; cap cũ làm planner tự
  // chặn chính plan của mình (LOW_VISUAL_EVENT_DENSITY gap 3s).
  const count = Math.max(2, Math.ceil(span / 1.8));
  const kinds = EVENT_KINDS_BY_GRAMMAR[input.grammar] ?? EVENT_KINDS_BY_GRAMMAR.flow;
  const shortenLabel = (l: string): string => {
    // Nhãn vai storyboard đứng đầu objective/anchor ("Hiểu lầm thường
    // gặp: ...") là planning language: gỡ prefix vai trước khi cắt mệnh
    // đề, nếu không clause đầu tiên chính là nhãn vai trần (job Avogadro
    // repair sinh STEP_LABEL_REPEATED từ chính đường này).
    const clean = displayLabelText(stripRoleLabelPrefix(l)).replace(/[.;:]$/, "");
    // Placeholder gate ngắn "? lần đoán" chờ payoff là nhãn hợp lệ.
    if (/^\?\s+\S+( \S+)?$/.test(clean)) return clean;
    // Nhãn bước phải là mệnh đề trọn: không cắt theo số từ thành mảnh cụt
    // ("quang cầu trong quá trình", "trời trong quá khi" — job sét vòng 3).
    // Nhãn dài thì lấy mệnh đề con trọn đầu tiên vừa khung; không có mệnh
    // đề trọn nào vừa thì bỏ nhãn thay vì cắt ngang.
    if (words(clean).length <= 10 && !isTruncatedText(clean) &&
        !isStepLabelFragment(clean)) {
      return clean;
    }
    const clauses = clean
      .split(/(?<=[,;:])\s+|\s+—\s+/)
      .map((c) => c.trim().replace(/[,;:]$/, ""))
      .filter(Boolean)
      // Mệnh đề dài >10 từ tách tại liên từ thành mệnh đề con trọn
      // ("phân tử nước gồm nguyên tử hydro và nguyên tử oxy" -> phần
      // đầu 7 từ) thay vì bỏ nhãn thành event rỗng.
      .flatMap((c) => words(c).length > 10
        ? [c, ...c.split(/\s+(?:và|thành|trong|khi|quanh|trước|sau|trên|dưới|bằng|theo|với|nên|ở|cùng|không|của|cho|ra|xuống|lên)\s+/)
            .map((p) => p.trim()).filter(Boolean)]
        : [c]);
    // Ưu tiên mệnh đề nội dung dài nhất: "cơ thể người: nguyên tử dày
    // đặc khắp mọi mô" không rút thành element trần "cơ thể người".
    const validClauses = clauses.filter((clause) =>
      words(clause).length >= 3 && words(clause).length <= 10 &&
      !isTruncatedText(clause) && !isStepLabelFragment(clause) &&
      !isGenericRoleLabel(clause) && !isGenericMechanismLabel(clause) &&
      !clause.includes("?"));
    if (validClauses.length > 0) {
      return validClauses.sort((a, b) => words(b).length - words(a).length)[0]!;
    }
    // Không mệnh đề trọn nào vừa khung: bỏ nhãn, không cắt ngang.
    return "";
  };
  const cleanLabels = [...new Set(
    input.labels
      .map(shortenLabel)
      // Placeholder gate ngắn "? lần đoán" là nhãn chờ payoff hợp lệ;
      // "?" giữa mệnh đề che số ("khoảng? nguyên tử") mới bị loại.
      .filter((l) => l && (/^\?\s+\S+( \S+)?$/.test(l) ||
        (words(l).length >= 3 && !isTruncatedText(l) && !isStepLabelFragment(l) && !isRawVariableLabel(l) && !hasNonViNumberFormat(l) && !/\.\.\.|…/.test(l) && !isMetaText(l) && !isPureNumberText(l) && !isGenericRoleLabel(l) && !isGenericMechanismLabel(l) && !hasMaskedStatPlaceholder(l) && !l.includes("?"))))
  )];
  // Mọi nhãn ứng viên bị cổng generic/placeholder/công thức loại:
  // suy nhãn dự phòng từ chính label gốc đã gỡ token công thức/số che,
  // không bao giờ để event label rỗng (validator chặn plan).
  if (cleanLabels.length === 0) {
    for (const raw of input.labels) {
      const cleaned = displayLabelText(stripRoleLabelPrefix(raw))
        .replace(/[?≈=<>·…]/g, " ")
        .replace(/\.\.\./g, " ")
        .split(/\s+/)
        .filter((w) => w && !/^[\d.,()^]+$/.test(w) && !/^[A-Za-z]\(/.test(w) &&
          !/^[A-Za-z]$/.test(w))
        .slice(0, 8)
        .join(" ")
        .trim();
      if (words(cleaned).length >= 3 && !isTruncatedText(cleaned) &&
          !isStepLabelFragment(cleaned) && !isMetaText(cleaned) &&
          !isGenericRoleLabel(cleaned) && !isGenericMechanismLabel(cleaned)) {
        cleanLabels.push(cleaned);
        break;
      }
    }
    if (cleanLabels.length === 0) {
      cleanLabels.push("cơ chế đang diễn ra trên hình");
    }
  }
  const used = input.usedLabels ?? new Set<string>();
  // Dedupe theo dạng chuẩn hoá (validator/QA so nhãn không phân biệt hoa
  // thường/dấu): "Binary Search..." và "binary Search..." là một nhãn.
  const labelKey = (l: string) => fold(l).replace(/\s+/g, " ").trim();
  for (const existing of [...used]) used.add(labelKey(existing));
  const inScene = new Set<string>();
  const pickLabel = (i: number): string => {
    // Ưu tiên nhãn nội dung chưa dùng ở bất kỳ scene nào.
    for (let k = 0; k < cleanLabels.length; k++) {
      const cand = cleanLabels[(i + k) % cleanLabels.length]!;
      if (!used.has(labelKey(cand)) && !inScene.has(labelKey(cand))) return cand;
    }
    // Hết nhãn gốc: biến thể theo giai đoạn của chính nội dung scene,
    // vẫn neo phần tử/cơ chế, không mảnh cụt, không lặp nguyên văn.
    // Không cắt base theo số từ (sinh "trời trong quá khi"): base là mệnh
    // đề trọn, giai đoạn đứng trước dấu hai chấm thành mệnh đề trọn.
    const base = (cleanLabels[i % Math.max(1, cleanLabels.length)] ?? "cơ chế đang diễn ra")
      .replace(/[:;,]$/, "");
    for (let k = 0; k < EVENT_LABEL_PHASES.length * 2; k++) {
      const phase = EVENT_LABEL_PHASES[(i + k) % EVENT_LABEL_PHASES.length]!;
      const phaseCap = phase.charAt(0).toUpperCase() + phase.slice(1);
      const cand = words(base).length <= 7
        ? `${phaseCap}: ${base.charAt(0).toLowerCase()}${base.slice(1)}`
        : `${base} — ${phase}`;
      if (!used.has(labelKey(cand)) && !inScene.has(labelKey(cand)) &&
          !isTruncatedText(cand) && !isStepLabelFragment(cand)) return cand;
    }
    // Đếm theo toàn plan để nhãn dự phòng cũng không lặp giữa các
    // scene; hậu tố chữ cái, không số (số đếm có thể trùng stat
    // payoff và bị cổng PAYOFF_STAT_LEAK bắt oan).
    const suffix =
      String.fromCharCode(65 + Math.floor(used.size / 26) % 26) +
      String.fromCharCode(65 + (used.size % 26));
    return `${base} (bước ${suffix})`;
  };
  const events: SceneVisualEvent[] = [];
  for (let i = 0; i < count; i++) {
    const label = cleanLabels.length ? pickLabel(i) : "";
    if (label) {
      inScene.add(labelKey(label));
      used.add(labelKey(label));
    }
    events.push({
      atSec: i === 0 ? 0.2 : round2((span * i) / count),
      kind: input.layoutMode === "zoom_callout" && i === count - 1 ? "zoom" : kinds[i % kinds.length]!,
      label,
    });
  }
  return events;
}

/** Khoảng trống sự kiện hình dài nhất trong cảnh (giây). */
export function maxVisualEventGapSec(spanSec: number, events: SceneVisualEvent[] | undefined): number {
  if (!events || events.length === 0) return spanSec;
  const times = [0, ...events.map((e) => e.atSec).sort((a, b) => a - b), spanSec];
  let gap = 0;
  for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i]! - times[i - 1]!);
  return Number(gap.toFixed(2));
}

/** Primitive visual mã hoá cơ chế của scene (chữ phải sát visual). */
export type SceneMechanismPrimitive =
  | "two_state_comparison"
  | "process_flow"
  | "transformation"
  | "ratio_board"
  | "structure_diagram"
  | "timeline_board"
  | "algorithm_board"
  | "text_board_fallback"
  // Họ vật lý tổng quát (vòng 2, job băng nổi): vật nổi/chìm theo mật độ,
  // mạng liên kết phân tử, lớp phân tầng cách nhiệt — renderer vẽ vật thể
  // thật thay vì board chữ/số generic.
  | "buoyancy_density"
  | "molecular_lattice"
  | "stratified_layers"
  // Họ số mũ/Avogadro (vòng 4, job Human Body 7e27 Atoms): cơ thể người
  // + trường hạt nguyên tử + thang lũy thừa mười đếm bậc độ lớn.
  | "exponent_scale";

/**
 * Registry primitive renderer hỗ trợ. Validator/QA chặn primitive ngoài
 * danh sách này (plan bịa primitive thì renderer không vẽ được cơ chế).
 */
export const SCENE_MECHANISM_PRIMITIVES: readonly SceneMechanismPrimitive[] = [
  "two_state_comparison",
  "process_flow",
  "transformation",
  "ratio_board",
  "structure_diagram",
  "timeline_board",
  "algorithm_board",
  "text_board_fallback",
  "buoyancy_density",
  "molecular_lattice",
  "stratified_layers",
  "exponent_scale",
] as const;

export function isSupportedMechanismPrimitive(primitive: string): boolean {
  return (SCENE_MECHANISM_PRIMITIVES as readonly string[]).includes(primitive);
}

/** Cặp chữ–visual: chữ này chỉ đúng phần tử visual đang hiện, truy về claim. */
export interface SceneTextAnchor {
  text: string;
  /** Phần tử visual chữ neo vào (phải nằm trong mechanism.elements). */
  element: string;
  /** Cơ chế đang diễn ra trên phần tử đó lúc chữ hiện. */
  mechanism: string;
  claimId: string;
}

export interface SceneMechanism {
  primitive: SceneMechanismPrimitive;
  claimId: string;
  /** Phần tử visual chính hiện trên khung (vd "cốc nóng", "cốc lạnh"). */
  elements: string[];
  /** Quá trình/biến đổi đang diễn ra (vd "hơi bay, mực nước giảm"). */
  process: string;
  /**
   * Đồ thị cảnh DSL "scene-graph.v1" (vật thể + quan hệ + state) cho
   * renderer/QA/bridge. deriveSceneMechanism luôn gắn; plan cũ không có
   * graph vẫn hợp lệ (tương thích ngược), có graph thì validator kiểm.
   */
  graph?: SceneGraph;
}

/**
 * Asset hình của scene (contract ảnh stock/generated, 2026-12-18).
 * Asset KHÔNG thay mechanism: scene có asset vẫn bắt buộc mechanism +
 * textAnchors như cũ, asset chỉ là lớp hình nền/minh họa mang cơ chế đó.
 * Không khai asset = procedural như cũ, plan cũ tương thích ngược toàn bộ.
 * Vùng focal/anchor chuẩn hoá 0..1 theo khung 9:16 (x,y góc trên-trái).
 */
export type SceneVisualAssetSource = "procedural" | "licensed_stock" | "generated";

export interface SceneAssetRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SceneVisualAsset {
  source: SceneVisualAssetSource;
  /** Đường dẫn file local renderer đọc (ưu tiên khi đã tải về). */
  path?: string;
  /** URL gốc/remote của asset khi chưa tải về local. */
  url?: string;
  /** License ghi rõ, vd "CC BY 4.0", "CC0 1.0", "CC BY-SA 3.0". */
  license?: string;
  /** Dòng ghi công tác giả/nguồn, vd "Nguyen Van A / Wikimedia Commons". */
  attribution?: string;
  /** Trang nguồn của asset (bắt buộc với licensed_stock). */
  sourceUrl?: string;
  /** Provider tạo ảnh (bắt buộc với generated), vd "openai". */
  provider?: string;
  /** Model tạo ảnh (bắt buộc với generated), vd "gpt-image-1". */
  model?: string;
  /**
   * Phần tử mechanism asset này thật sự thể hiện; nếu khai phải là tập
   * con của mechanism.elements — lệch là ASSET_MECHANISM_MISMATCH.
   */
  mechanismElements?: string[];
  /** Vùng chủ thể chính trong khung, chuẩn hoá 0..1. */
  focalRegion?: SceneAssetRegion;
  /** Vùng của từng phần tử mechanism (khóa = tên element), 0..1. */
  anchorRegions?: Record<string, SceneAssetRegion>;
  /**
   * Thống kê ảnh renderer ghi lại sau khi tải/tạo (nếu có): meanLuma
   * thang 0..255, lumaVariance = phương sai luma từng pixel cùng thang.
   * QA dùng để bắt ảnh đen/trắng/trống (ASSET_IMAGE_BLANK).
   */
  imageStats?: { meanLuma?: number; lumaVariance?: number };
  /** Trường phụ cho dashboard/provenance duyệt credit (sidecar ghi). */
  licenseUrl?: string;
  title?: string;
  creator?: string;
  /** Lý do giữ procedural khi sidecar không tìm được asset hợp lệ. */
  reason?: string;
}

/**
 * Phân loại license asset: chỉ nhóm cho phép thương mại CC0 / CC BY /
 * CC BY-SA (kèm biến thể ghi rõ "Creative Commons Attribution...") mới
 * qua cổng. NC/ND/editorial/personal-use/all-rights-reserved là
 * non_commercial; license lạ không nhận diện được là unknown — cả hai
 * đều bị chặn ASSET_LICENSE_NOT_COMMERCIAL ở validator/QA.
 */
export function classifyAssetLicense(
  license: string | null | undefined
): "commercial" | "non_commercial" | "unknown" | "missing" {
  const raw = String(license ?? "").trim();
  if (!raw) return "missing";
  const t = raw.toUpperCase().replace(/_/g, " ");
  if (
    /\bNC\b/.test(t) ||
    /NON[-\s]?COMMERCIAL/.test(t) ||
    /\bND\b/.test(t) ||
    /NO[-\s]?DERIVATIVES/.test(t) ||
    /EDITORIAL/.test(t) ||
    /PERSONAL USE/.test(t) ||
    /ALL RIGHTS RESERVED/.test(t) ||
    /RIGHTS MANAGED/.test(t)
  ) {
    return "non_commercial";
  }
  if (
    /\bCC0\b/.test(t) ||
    /CREATIVE COMMONS ZERO/.test(t) ||
    /CC[-\s]?BY[-\s]?SA\b/.test(t) ||
    /ATTRIBUTION[-\s]SHAREALIKE/.test(t) ||
    /CC[-\s]?BY(?![-\s]?(NC|ND|SA)\b)/.test(t) ||
    /CREATIVE COMMONS ATTRIBUTION/.test(t)
  ) {
    return "commercial";
  }
  return "unknown";
}

function assetRegionErrors(label: string, region: SceneAssetRegion): string[] {
  const errors: string[] = [];
  const { x, y, w, h } = region ?? ({} as SceneAssetRegion);
  const nums = [x, y, w, h];
  if (nums.some((n) => typeof n !== "number" || !Number.isFinite(n))) {
    errors.push(`ASSET_REGION_INVALID: ${label} phải là {x,y,w,h} số hữu hạn chuẩn hoá 0..1`);
    return errors;
  }
  if (x < 0 || y < 0 || w <= 0 || h <= 0 || x > 1 || y > 1 || w > 1 || h > 1 ||
      x + w > 1 + 1e-6 || y + h > 1 + 1e-6) {
    errors.push(
      `ASSET_REGION_INVALID: ${label} {x:${x},y:${y},w:${w},h:${h}} ngoài khung 0..1 (x+w, y+h phải <= 1, w/h > 0)`
    );
  }
  return errors;
}

/**
 * Validate contract asset của một scene; trả danh sách lỗi có mã chặn
 * (rỗng = qua). Nguồn sự thật dùng chung cho validateDesignPlan và
 * QAReport. mechanismElements = elements của mechanism scene (nếu có):
 * asset khai mechanismElements/anchorRegions lệch tập đó là mismatch.
 */
export function validateSceneVisualAsset(
  asset: SceneVisualAsset,
  mechanismElements?: readonly string[] | null
): string[] {
  const errors: string[] = [];
  if (!asset || typeof asset !== "object") {
    return ["ASSET_SOURCE_INVALID: visual.asset không phải object contract asset"];
  }
  if (asset.source !== "procedural" && asset.source !== "licensed_stock" &&
      asset.source !== "generated") {
    errors.push(
      `ASSET_SOURCE_INVALID: asset.source "${String(asset.source)}" không thuộc procedural|licensed_stock|generated`
    );
    return errors;
  }
  if (asset.source === "licensed_stock") {
    const licenseClass = classifyAssetLicense(asset.license);
    if (licenseClass === "missing") {
      errors.push("ASSET_LICENSE_MISSING: licensed_stock thiếu license ghi rõ (CC0/CC BY/CC BY-SA)");
    } else if (licenseClass !== "commercial") {
      errors.push(
        `ASSET_LICENSE_NOT_COMMERCIAL: license "${asset.license}" không thuộc nhóm cho phép thương mại CC0/CC BY/CC BY-SA`
      );
    }
    if (!String(asset.attribution ?? "").trim()) {
      errors.push("ASSET_ATTRIBUTION_MISSING: licensed_stock thiếu attribution ghi công tác giả/nguồn");
    }
    if (!String(asset.sourceUrl ?? "").trim()) {
      errors.push("ASSET_ATTRIBUTION_MISSING: licensed_stock thiếu sourceUrl trang nguồn của asset");
    }
  }
  if (asset.source === "generated") {
    if (!String(asset.provider ?? "").trim() || !String(asset.model ?? "").trim()) {
      errors.push(
        `ASSET_PROVENANCE_MISSING: generated bắt buộc provider + model (provider="${asset.provider ?? ""}", model="${asset.model ?? ""}")`
      );
    }
  }
  const elementSet = new Set((mechanismElements ?? []).map((e) => fold(e.trim())));
  if (asset.mechanismElements !== undefined) {
    if (!Array.isArray(asset.mechanismElements) || asset.mechanismElements.length === 0) {
      errors.push("ASSET_MECHANISM_MISMATCH: mechanismElements khai mà rỗng — asset không thể hiện phần tử mechanism nào");
    } else {
      for (const el of asset.mechanismElements) {
        if (!elementSet.has(fold(String(el).trim()))) {
          errors.push(
            `ASSET_MECHANISM_MISMATCH: mechanismElements "${el}" không nằm trong mechanism.elements (${(mechanismElements ?? []).join(", ") || "thiếu mechanism"})`
          );
        }
      }
    }
  }
  if (asset.focalRegion !== undefined) {
    errors.push(...assetRegionErrors("focalRegion", asset.focalRegion));
  }
  if (asset.anchorRegions !== undefined) {
    for (const [element, region] of Object.entries(asset.anchorRegions)) {
      if (mechanismElements && mechanismElements.length > 0 &&
          !elementSet.has(fold(element.trim()))) {
        errors.push(
          `ASSET_MECHANISM_MISMATCH: anchorRegions khóa "${element}" không nằm trong mechanism.elements (${mechanismElements.join(", ")})`
        );
      }
      errors.push(...assetRegionErrors(`anchorRegions["${element}"]`, region));
    }
  }
  return errors;
}

/** Clone sâu asset để plan không chia sẻ tham chiếu với input caller. */
export function cloneSceneVisualAsset(asset: SceneVisualAsset): SceneVisualAsset {
  return {
    ...asset,
    ...(asset.mechanismElements ? { mechanismElements: [...asset.mechanismElements] } : {}),
    ...(asset.focalRegion ? { focalRegion: { ...asset.focalRegion } } : {}),
    ...(asset.anchorRegions
      ? {
          anchorRegions: Object.fromEntries(
            Object.entries(asset.anchorRegions).map(([k, v]) => [k, { ...v }])
          ),
        }
      : {}),
    ...(asset.imageStats ? { imageStats: { ...asset.imageStats } } : {}),
  };
}

/**
 * Attribution dạng hiển thị trong caption: không mang token phân đoạn
 * đứng riêng ("A / B", "A — B") — audit chữ lên hình chặn các token đó.
 */
function displayAttribution(attribution: string): string {
  return attribution
    .replace(/\|/g, ";")
    .replace(/\s+[|/\\&+—–-]\s+/g, ", ")
    .trim();
}

/** Dòng credit hiển thị cho một asset; null khi procedural/không credit. */
export function assetCreditLine(asset: SceneVisualAsset): string | null {
  if (!asset || asset.source === "procedural") return null;
  if (asset.source === "licensed_stock") {
    const attribution = displayAttribution(String(asset.attribution ?? ""));
    if (!attribution) return null;
    const license = String(asset.license ?? "").trim();
    return license && !fold(attribution).includes(fold(license))
      ? `Ảnh: ${attribution} (${license})`
      : `Ảnh: ${attribution}`;
  }
  const provider = String(asset.provider ?? "").trim();
  const model = String(asset.model ?? "").trim();
  if (!provider && !model) return null;
  return `Ảnh tạo bởi ${provider || "?"}${model ? ` (${model})` : ""}`;
}

export interface AssetCredit {
  source: SceneVisualAssetSource;
  credit: string;
  license: string | null;
  attribution: string | null;
  sourceUrl: string | null;
  provider: string | null;
  model: string | null;
  sceneIndices: number[];
}

/**
 * Gom credit asset từng scene (dedupe asset dùng lại nhiều scene) —
 * dữ liệu sẵn cho captionPost/provenance và dashboard hiển thị nguồn
 * từng scene qua sceneIndices. Plan procedural cũ trả [].
 */
export function collectAssetCredits(
  plan: Pick<DesignPlan, "scenes">
): AssetCredit[] {
  const byKey = new Map<string, AssetCredit>();
  for (const scene of plan.scenes ?? []) {
    const asset = scene.visual?.asset;
    if (!asset || asset.source === "procedural") continue;
    const credit = assetCreditLine(asset);
    if (!credit) continue;
    const key = [
      asset.source,
      fold(String(asset.sourceUrl ?? "")),
      fold(String(asset.attribution ?? "")),
      fold(String(asset.provider ?? "")),
      fold(String(asset.model ?? "")),
      fold(String(asset.path ?? asset.url ?? "")),
    ].join("|");
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.sceneIndices.includes(scene.sceneIndex)) {
        existing.sceneIndices.push(scene.sceneIndex);
      }
      continue;
    }
    byKey.set(key, {
      source: asset.source,
      credit,
      license: asset.license?.trim() || null,
      attribution: asset.attribution?.trim() || null,
      sourceUrl: asset.sourceUrl?.trim() || null,
      provider: asset.provider?.trim() || null,
      model: asset.model?.trim() || null,
      sceneIndices: [scene.sceneIndex],
    });
  }
  return [...byKey.values()];
}

/** Credit stock đã xuất hiện trong captionPost hoặc provenance chưa. */
export function assetCreditPresent(
  plan: Pick<DesignPlan, "captionPost" | "provenance">,
  asset: SceneVisualAsset
): boolean {
  const raw = String(asset.attribution ?? "").trim();
  if (!raw) return false;
  const needles = [fold(raw), fold(displayAttribution(raw))];
  const haystacks = [
    plan.captionPost?.text ?? "",
    ...(plan.provenance ?? []).map((p) => p.label),
  ];
  return haystacks.some((h) => needles.some((n) => n && fold(h).includes(n)));
}

function assetProvenanceSourceId(credit: AssetCredit): string {
  const key = `${credit.source}|${credit.sourceUrl ?? ""}|${credit.attribution ?? ""}|${credit.provider ?? ""}|${credit.model ?? ""}`;
  let hash = 5381;
  for (let i = 0; i < key.length; i++) hash = ((hash << 5) + hash + key.charCodeAt(i)) >>> 0;
  return `scene_asset_${hash.toString(36)}`;
}

/**
 * Gắn credit asset vào captionPost (chỉ licensed_stock, dedupe, không
 * lặp nếu đã có) + provenance (stock kèm sourceUrl, generated kèm
 * provider/model, kèm sceneIndices cho dashboard). Plan không asset
 * stock/generated trả nguyên plan — caption/provenance cũ không đổi.
 */
export function withAssetCredits(plan: DesignPlan): DesignPlan {
  const credits = collectAssetCredits(plan);
  if (credits.length === 0) return plan;
  const captionLines = credits
    .filter((c) => c.source === "licensed_stock" && c.attribution)
    .filter((c) => {
      const caption = fold(plan.captionPost.text);
      return !caption.includes(fold(c.attribution!)) &&
        !caption.includes(fold(displayAttribution(c.attribution!)));
    })
    .map((c) => c.credit)
    // Credit không qua audit chữ caption (vd tên tác giả CJK) thì chỉ
    // nằm ở provenance — QA chấp nhận credit ở một trong hai nơi.
    .filter((line) => auditOnScreenText(line, "vi").length === 0);
  const provenance = [...plan.provenance];
  for (const credit of credits) {
    const sourceId = assetProvenanceSourceId(credit);
    if (provenance.some((p) => p.sourceId === sourceId)) continue;
    const detail = credit.sourceUrl ? ` — ${credit.sourceUrl}` : "";
    provenance.push({
      sourceId,
      kind: credit.source,
      label: `scene ${credit.sceneIndices.join(",")}: ${credit.credit}${detail}`,
    });
  }
  return {
    ...plan,
    captionPost: captionLines.length
      ? { ...plan.captionPost, text: `${plan.captionPost.text}\n${captionLines.join("\n")}` }
      : plan.captionPost,
    provenance,
  };
}

/**
 * Cổng ngữ nghĩa CONTRACT+QA (vòng 2, job băng nổi 2026-12-18): chữ meta
 * của planner ("board chữ/số đúng plan hiện dần theo scene") lọt lên màn
 * hình, element là số trần/hook/nhãn vai scene, anchor tautology
 * (text == element) đều phải bị chặn ở validator và trừ điểm QA thật.
 * Các helper này là nguồn sự thật dùng chung cho cả hai cổng.
 */
const META_TEXT_PATTERNS: RegExp[] = [
  /\bboard\b/i,
  /\bplan\b/i,
  /\bscene\b/i,
  /\bfallback\b/i,
  /text_board|process_flow|two_state|mechanism_full|comparison_split|step_build|zoom_callout/i,
  /hiện dần/i,
  /đúng plan|theo plan|theo scene|trong scene|scene này/i,
  /thân bài cảnh|chủ thể động dẫn mắt|chừa khoảng trống|hook nghịch lý|payoff sớm|anchor badge/i,
  // "hook số" (card curated) là nhãn planning tiếng Anh, không phải
  // đối tượng visual (frame thật job Avogadro).
  /\bhook\b/i,
  /claim truy|chứng minh bằng claim/i,
  /\boverlay\b|\bcaption cue\b/i,
];

/** Chữ meta/planning nội bộ — tuyệt đối không được hiện cho người xem. */
export function isMetaText(text: string): boolean {
  const t = String(text || "");
  return META_TEXT_PATTERNS.some((re) => re.test(t));
}

/** Số thuần (kèm đơn vị/% trần) — không phải vật thể/khái niệm visual. */
export function isPureNumberText(text: string): boolean {
  const t = String(text || "").trim();
  if (!t || !/\d/.test(t)) return false;
  return /^[\d\s.,%‰°+\-*/=<>≈≤≥:;()^]+$/.test(t) ||
    /^\d[\d.,]*\s*(%|g\/cm³|g\/cm3|kg\/m³|kg\/m3|°c|độ c)$/i.test(t);
}

/** Nhãn vai/beat của storyboard — không phải phần tử visual thật. */
const GENERIC_ROLE_LABELS = new Set([
  "co che nhan qua", "gioi han can nho", "hieu lam thuong gap",
  "bien doi tiep theo", "vi du cu the", "con so co nguon",
  "kiem chung lai", "truong hop nguoc", "ung dung thuc te",
  "dieu kien quyet dinh", "chuoi nhan qua", "moc so sanh",
  "dieu kien bien", "chuoi he qua", "bang chung bo sung",
  "ket luan tung phan", "co che", "gioi han", "ket luan", "vi du",
  "ung dung", "kiem chung", "hook", "payoff", "comment", "comment prompt",
  "than bai", "mo dau", "tong ket", "giai thich", "noi dung chinh",
  "khai niem chinh", "y chinh", "diem chinh",
]);

export function isGenericRoleLabel(text: string): boolean {
  const folded = fold(String(text || "")).replace(/[?.!,;:]+$/g, "").replace(/\s+/g, " ").trim();
  return GENERIC_ROLE_LABELS.has(folded);
}

/**
 * Gỡ prefix nhãn vai storyboard ("Hiểu lầm thường gặp: ...", "Kiểm
 * chứng lại: ...") khỏi chữ nội dung. Objective/anchor giữ prefix vai
 * cho mạch cảnh, nhưng nhãn bước/caption không bao giờ được là nhãn
 * vai trần — repair vòng 1 job Avogadro cắt clause đầu thành đúng
 * nhãn vai và tự sinh STEP_LABEL_REPEATED.
 */
export function stripRoleLabelPrefix(text: string): string {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const colon = t.indexOf(": ");
  if (colon > 0 && isGenericRoleLabel(t.slice(0, colon))) {
    return t.slice(colon + 2).trim();
  }
  return t;
}

/**
 * Đối tượng generic không phải vật thể/khái niệm thật: "giá trị" (sản
 * phẩm humanize biến lạ N_A -> "giá trị a" rồi trích thành element),
 * "khái niệm đang xét", "đại lượng", "trạng thái", "liên kết" đứng
 * trần... Element/nhãn neo vào các từ này là hộp chữ generic lặp khắp
 * khung hình (frame thật job Avogadro: "trạng thái của giá trị",
 * "liên kết của giá trị", "cột tỉ lệ của giá trị", "trục số của giá
 * trị", "giá trị là nơi cơ chế diễn ra" x4).
 */
const GENERIC_OBJECT_PHRASES = new Set([
  "gia tri", "khai niem", "khai niem dang xet", "khai niem chinh",
  "dai luong", "dai luong dang xet", "trang thai", "lien ket",
  "doi tuong", "noi dung", "co che", "phan tu", "yeu to",
  "thong so", "tham so", "bien so", "ket qua", "hien tuong dang xet",
]);

export function isGenericObjectPhrase(text: string): boolean {
  const folded = fold(String(text || ""))
    .replace(/[?.!,;:"“”'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!folded) return true;
  if (GENERIC_OBJECT_PHRASES.has(folded)) return true;
  // "giá trị a" / "giá trị x": placeholder biến, không phải đối tượng.
  if (/^gia tri [a-z]$/.test(folded)) return true;
  return false;
}

/**
 * Nhãn ghép máy móc "X của Y" khi Y không phải đối tượng thật, hoặc
 * template element trần ("giá trị là nơi cơ chế diễn ra", "giá trị
 * thay đổi trạng thái"). X là khung vẽ (trạng thái/liên kết/cột tỉ
 * lệ/trục số/cột giá trị/ô dữ liệu/bước xử lý/quá trình biến đổi...)
 * và Y generic/mảnh thì nhãn không nói gì về cơ chế — cấm ở builder,
 * validator và QA. Y là đối tượng thật ("cột tỉ lệ của cơ thể người",
 * "trạng thái của cục băng") vẫn hợp lệ.
 */
const GENERIC_LABEL_FRAMES = [
  "trang thai", "lien ket", "cot ti le", "truc so", "cot gia tri",
  "o du lieu", "buoc xu ly", "qua trinh bien doi", "qua trinh cua",
  "ket qua", "ky vong", "quy luat", "so hang tiep theo", "moc",
  "truc", "cot so sanh", "so lieu so sanh", "trang thai con lai",
  "tam quy dao", "nguon phat", "huong chuyen dong", "bien do song",
  "do lon hai luc", "ti le kha nang", "cac moc", "cac so hang",
];

export function isGenericMechanismLabel(text: string): boolean {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return true;
  if (isGenericObjectPhrase(t) || isGenericRoleLabel(t)) return true;
  const folded = fold(t).replace(/[?.!,;:]+$/g, "").trim();
  // Template element trần ghép máy móc từ element generic.
  const template = folded.match(
    /^(.+?) (la noi co che dien ra|thay doi trang thai|dang bien doi ro dan|duoc doi chieu ro dan)$/
  );
  if (template && isGenericObjectPhrase(template[1]!)) return true;
  for (const frame of GENERIC_LABEL_FRAMES) {
    const prefix = `${frame} cua `;
    if (folded.startsWith(prefix)) {
      const object = folded.slice(prefix.length).trim();
      // Fragment check trên text gốc có dấu: "trao đổi khí" là đối
      // tượng thật, bản fold "trao doi khi" bị verb-fragment bắt oan.
      const rawObject = t.slice(prefix.length).trim();
      if (isGenericObjectPhrase(object) || isMechanismElementFragment(rawObject)) {
        return true;
      }
    }
  }
  // "X gắn với giá trị" / "X — giá trị": neo vào đối tượng generic.
  const anchored = folded.match(/(?:gan voi|—|-)\s*(.+)$/);
  if (anchored && isGenericObjectPhrase(anchored[1]!.trim())) return true;
  // Template pha/beat không chứa đối tượng thật nào của claim.
  if (/^(khi|luc|o) (bien doi tiep dien|trang thai (ro dan|thay doi)|doi chieu ket qua|kiem chung lai)(,? trang thai thay doi)?$/.test(folded)) {
    return true;
  }
  if (/^(co che bat dau tu nguyen nhan truc tiep|ung dung thuc te dung dung co che|diem quyet dinh cuoi cung nam o buoc)$/.test(folded)) {
    return true;
  }
  return false;
}

/** Chữ chứa placeholder che stat payoff ("?×?²⁷", "? kg") — không lên nhãn bước. */
export function hasMaskedStatPlaceholder(text: string): boolean {
  const t = String(text || "");
  return /\?\s*[×x]\s*\?/.test(t) || /(^|\s)\?\s*(kg|g|mol|nguyên tử|atom)\b/i.test(t) ||
    /\?\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(t) ||
    /\b(khoảng|chứa|đạt|gấp)\?\s/.test(t);
}

/**
 * Element mechanism không phải vật thể/khái niệm thật: số thuần, hook/câu
 * hỏi, nhãn vai generic, chữ meta, hoặc mệnh đề dài nguyên câu.
 */
export function isNonPhysicalMechanismElement(element: string): boolean {
  const t = String(element || "").trim();
  if (!t) return true;
  if (isMetaText(t) || isPureNumberText(t) || isGenericRoleLabel(t)) return true;
  if (isGenericObjectPhrase(t) || isGenericMechanismLabel(t)) return true;
  if (isMechanismElementFragment(t) || isRawVariableLabel(t)) return true;
  if (/\?/.test(t)) return true;
  const folded = fold(t);
  if (/^(vi sao|tai sao|ban doan|chon a|dap an cua ban|dieu nay|ban nghi sao)\b/.test(folded)) return true;
  if (words(t).length > 6) return true;
  return false;
}

function normalizeAnchorText(text: string): string {
  return fold(String(text || ""))
    .replace(/[?.!,;:"“”'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Anchor tautology: chữ chỉ lặp lại tên phần tử, không mô tả gì thêm. */
export function isTextAnchorTautology(text: string, element: string): boolean {
  const a = normalizeAnchorText(text);
  const e = normalizeAnchorText(element);
  if (!a || !e) return false;
  if (a === e) return true;
  const [shorter, longer] = a.length <= e.length ? [a, e] : [e, a];
  // Một phía là tiền tố gần trọn phía kia (vd element cắt từ chính hook).
  return longer.startsWith(shorter) &&
    shorter.length / longer.length >= 0.7 &&
    words(longer).length - words(shorter).length <= 3;
}

/**
 * Vòng 3 (job "Sét nóng hơn Mặt Trời?" 90s): element graph/mechanism là
 * mảnh từ vô nghĩa ("trời", "đốt", "trực giác", "dòng cực", "trời nhìn",
 * "nhưng kênh plasma sét", "đạt nhiệt"), tên biến thô (t_sét, KEY: T_sét,
 * ΔT) và số sai định dạng (20000,000 / 5,772) lọt lên hình. Các helper
 * dưới là nguồn sự thật dùng chung cho builder (lọc/biến đổi ở nguồn sinh
 * nhãn) và validator (chặn plan mô phỏng bệnh bằng mã rõ).
 */
const FRAGMENT_STARTERS = new Set([
  "nhung", "khi", "trong", "de", "vi", "nen", "va", "ma", "thi", "la",
  "cua", "voi", "cho", "tu", "den", "theo", "bang", "qua", "neu", "hay",
  "hoac", "con", "cung", "da", "se", "dang", "bi", "duoc", "o", "tai",
  "ve", "nhu", "sau", "truoc", "rat", "cang", "chi", "van", "tung",
]);
const SINGLE_FRAGMENT_WORDS = new Set([
  // Mảnh của cụm ghép / động từ / trạng từ / liên từ đứng một mình.
  "troi", "dot", "dat", "nhin", "truc", "giac", "cuc", "ngot", "kich",
  "hoa", "tang", "giam", "nhanh", "cham", "dung", "sai", "lon", "nho",
  "mo", "dong", "truoc", "sau", "nong", "lanh", "am", "sang", "toi",
  "manh", "yeu", "cao", "thap", "rat", "nhieu", "it", "luon", "thuong",
  "nhung", "khi", "trong", "de", "vi", "nen", "va", "ma", "thi", "la",
  "tao", "gay", "lam", "giup", "khien", "day", "keo", "giu", "dua",
  "truyen", "phat", "sinh", "xay", "dang", "bi", "duoc",
]);
const EXACT_FRAGMENT_PHRASES = new Set([
  "truc giac", "dong cuc", "troi nhin", "dat nhiet", "trong qua trinh",
  "trong qua khi", "qua trinh", "trang thai", "dieu nay", "hien tuong",
  // Frame thật job Avogadro.
  "uong lien tuc", "hook so", "lon phu thuoc", "uoc luong bac",
  "gia tri",
]);
const FRAGMENT_END_WORDS = new Set([
  "cuc", "trong", "qua", "khi", "va", "la", "cua", "de", "voi", "cho",
  "tu", "den", "theo", "bang", "rat", "dang", "bi", "duoc", "mot",
  "cac", "nay", "do", "nhung", "nen", "vi", "ma", "thi", "truc", "ngot",
  "ion",
]);
const VERB_FRAGMENT_WORDS = new Set([
  "nhin", "dot", "dat", "tao", "gay", "khien", "day", "keo", "dua",
  "sinh", "xay",
]);

/**
 * Element là mảnh từ/cụm cụt, không phải cụm danh từ trọn: bắt đầu bằng
 * liên từ/giới từ (nhưng/khi/trong/để/vì/nên...), một từ động/trạng/liên
 * từ, kết thúc bằng từ treo, hoặc cụm mảnh đã biết từ job thật.
 */
const FRAGMENT_STARTERS_EXACT = new Set([
  "nhưng", "khi", "trong", "để", "vì", "nên", "và", "mà", "thì", "là",
  "của", "với", "cho", "từ", "đến", "theo", "bằng", "qua", "nếu", "hay",
  "hoặc", "còn", "cũng", "đã", "sẽ", "đang", "bị", "được", "ở", "tại",
  "về", "như", "sau", "trước", "rất", "càng", "chỉ", "vẫn", "từng", "cực",
]);
const FRAGMENT_END_EXACT = new Set([
  "cực", "trong", "quá", "khi", "và", "là", "của", "để", "với", "cho",
  "từ", "đến", "theo", "bằng", "rất", "đang", "bị", "được", "một",
  "các", "này", "đó", "nhưng", "nên", "vì", "mà", "thì", "trực", "ngột",
  "ion",
]);
function wordInSet(word: string, exact: ReadonlySet<string>, foldedSet: ReadonlySet<string>): boolean {
  const lower = word.toLowerCase();
  if (exact.has(lower)) return true;
  // Chữ không dấu vẫn bị bắt theo dạng fold; chữ có dấu khác nghĩa
  // (băng/bằng, cơ/có) không bị bắt oan.
  return !VI_DIACRITIC_RE.test(lower) && foldedSet.has(fold(lower));
}

export function isMechanismElementFragment(element: string): boolean {
  const t = String(element || "").trim().replace(/[?.!,;:]+$/, "");
  if (!t) return true;
  const rawWords = t.split(/\s+/).filter(Boolean);
  const fw = fold(t).replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
  if (fw.length === 0) return true;
  if (EXACT_FRAGMENT_PHRASES.has(fw.join(" "))) return true;
  if (wordInSet(rawWords[0]!, FRAGMENT_STARTERS_EXACT, FRAGMENT_STARTERS)) return true;
  if (fw.length === 1 && SINGLE_FRAGMENT_WORDS.has(fw[0]!) &&
      !["băng", "cơ", "mặt", "điện", "động"].includes(rawWords[0]!.toLowerCase())) return true;
  if (wordInSet(rawWords[rawWords.length - 1]!, FRAGMENT_END_EXACT, FRAGMENT_END_WORDS)) return true;
  if (fw.join(" ").includes("trong qua")) return true;
  // Động từ ở đầu/cuối cụm ngắn: "đạt nhiệt", "trời nhìn" — không phải
  // cụm danh từ. Cụm dài có động từ ở giữa là mệnh đề, xử lý nơi khác.
  const verbExact = new Set(["nhìn", "đốt", "đạt", "tạo", "gây", "khiến", "đẩy", "kéo", "đưa", "sinh", "xây"]);
  if (wordInSet(rawWords[0]!, verbExact, VERB_FRAGMENT_WORDS)) return true;
  if (fw.length <= 3 &&
      wordInSet(rawWords[rawWords.length - 1]!, verbExact, VERB_FRAGMENT_WORDS)) return true;
  if (/(nhiet nang|dong nang|the nang)$/.test(fw.join(" "))) return false;
  if (isTruncatedText(t)) return true;
  return false;
}

/**
 * Nhãn bước là mảnh cụt, không phải mệnh đề trọn: kết thúc bằng cụm treo
 * ("...trong quá trình", "...trong quá khi"), bắt đầu bằng mảnh từ ghép
 * ("ngột...", "kích...") hoặc liên từ cụt.
 */
export function isStepLabelFragment(label: string): boolean {
  const t = String(label || "").trim().replace(/[?.!,;:]+$/, "");
  if (!t) return true;
  const fw = fold(t).replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
  if (fw.length < 3) return true;
  if (["ngot", "kich", "hoa", "troi", "dot"].includes(fw[0]!)) return true;
  // "băng" (chủ ngữ thật) fold trùng "bằng" (giới từ mảnh): xét chữ gốc.
  const rawFirst = t.split(/\s+/).filter(Boolean)[0]?.toLowerCase() ?? "";
  if (FRAGMENT_STARTERS.has(fw[0]!) && fw[0] !== "khi" && fw[0] !== "trong" &&
      !["băng", "cơ", "mặt", "điện", "động"].includes(rawFirst)) return true;
  const joined = fw.join(" ");
  if (/(trong qua trinh|trong qua khi|qua trinh|dang trong|bat dau trong)$/.test(joined)) return true;
  if (joined.includes("trong qua khi")) return true;
  const rawLast = t.split(/\s+/).filter(Boolean).pop() ?? "";
  if (wordInSet(rawLast, FRAGMENT_END_EXACT, FRAGMENT_END_WORDS)) return true;
  if (isTruncatedText(t)) return true;
  return false;
}

const VARIABLE_BASE_NAMES: Record<string, string> = {
  t: "nhiệt độ", v: "vận tốc", p: "áp suất", m: "khối lượng",
  "ρ": "mật độ", f: "tần số", e: "năng lượng", h: "độ cao",
  l: "chiều dài", r: "bán kính", a: "gia tốc", n: "số hạt",
  k: "hằng số", q: "điện tích", i: "cường độ dòng điện",
};
const VARIABLE_SUBSCRIPT_NAMES: Record<string, string> = {
  "sét": "kênh sét", "set": "kênh sét", "plasma": "kênh plasma sét",
  "quangcầu": "quang cầu", "quang cầu": "quang cầu",
  "mặt trời": "quang cầu Mặt Trời", "mat troi": "quang cầu Mặt Trời",
  "băng": "băng", "bang": "băng", "nước": "nước", "nuoc": "nước",
};

/**
 * Biến đổi tên biến thô thành nhãn tiếng người ở nguồn sinh nhãn:
 * "KEY: T_sét" -> "nhiệt độ kênh sét", "t_quang cầu" -> "nhiệt độ quang
 * cầu", "ΔT" -> "chênh lệch nhiệt độ", "ρ_băng" -> "mật độ băng".
 * Ký hiệu không còn đứng riêng trên hình; muốn giữ ký hiệu thì đặt trong
 * ngoặc sau nhãn tiếng người (validator cho phép dạng đó).
 */
export function humanizeVariableLabels(text: string): string {
  let out = String(text || "");
  out = out.replace(/\bKEY\s*:\s*/gi, "");
  // Hằng số có tên thật: N_A là số Avogadro, không phải "giá trị a"
  // (gốc bệnh payoff/element generic job Human Body 7e27 Atoms).
  out = out
    .replace(/\bN_A\b/g, "số Avogadro")
    .replace(/\bN_bp\b/g, "số cặp bazơ")
    .replace(/\bk_B\b/g, "hằng số Boltzmann")
    .replace(/\bN_A(?=[\s·≈=<>),.;:]|$)/g, "số Avogadro");
  out = out.replace(/Δ\s*T\b/g, "chênh lệch nhiệt độ");
  out = out.replace(/Δ\s*([A-Za-zÀ-ỹ]+)/g, (_m, sub: string) =>
    `chênh lệch ${VARIABLE_SUBSCRIPT_NAMES[fold(sub)] ?? sub.toLowerCase()}`);
  const subscriptRe =
    /(?<![A-Za-zÀ-ỹρΡ])([A-Za-zρΡ])_(quang\s+cầu|mặt\s+trời|[A-Za-zÀ-ỹ]+(?:\s+(?:cầu|trời))?|\d+)/gi;
  out = out.replace(subscriptRe, (match, base: string, subRaw: string, offset: number) => {
    const sub = subRaw.replace(/\s+/g, " ").trim();
    const baseName = VARIABLE_BASE_NAMES[base.toLowerCase()] ?? VARIABLE_BASE_NAMES[base];
    const subName =
      VARIABLE_SUBSCRIPT_NAMES[sub.toLowerCase()] ??
      VARIABLE_SUBSCRIPT_NAMES[fold(sub)] ??
      (/^\d+$/.test(sub) ? `thứ ${sub}` : sub.toLowerCase());
    // Biến lạ không có tên tiếng người: bỏ ký hiệu thay vì sinh
    // placeholder generic "giá trị a" (element/nhãn generic lặp khắp
    // khung). Chỉ số một chữ cái cũng không thành tên đối tượng.
    if (!baseName && subName.length <= 2) return "";
    const label = baseName
      ? subName.length <= 2 && !/^\d+$/.test(sub)
        ? baseName
        : `${baseName} ${subName}`
      : subName;
    const before = out.slice(0, offset).trimEnd();
    const sentenceStart = before.length === 0 || /[.!?:]$/.test(before);
    return sentenceStart && /^[A-ZÀ-Ỹ]/.test(match)
      ? label.charAt(0).toUpperCase() + label.slice(1)
      : label;
  });
  return out.replace(/\s+/g, " ").trim();
}

/** Nhãn còn mang tên biến thô ngoài ngoặc: t_sét, KEY:, ΔT đứng riêng. */
export function isRawVariableLabel(text: string): boolean {
  const withoutParens = String(text || "").replace(/\([^)]*\)/g, " ");
  if (/\bKEY\s*:/i.test(withoutParens)) return true;
  if (/Δ\s*[A-Za-z]/.test(withoutParens)) return true;
  if (/(?:^|[\s:;,=<>≈])([A-Za-zρ])_[A-Za-zÀ-ỹ0-9]/.test(withoutParens)) return true;
  return false;
}

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Chuẩn hoá mọi số trong nhãn/stat/bar về vi-VN nhất quán: phân nghìn
 * bằng dấu chấm, thập phân bằng dấu phẩy ("20.000 K", "30.000 K",
 * "5.772 K", "0,917 g/cm³"). Sửa cả dạng sai của job thật:
 * "20000,000" (phần thập phân ,000 thừa) -> "20.000", "5,772" (phân
 * nghìn kiểu Anh) -> "5.772", "30000" trần -> "30.000".
 */
/**
 * Số phiên bản/license (CC BY 4.0, CC0 1.0, Attribution 4.0, v2.1) không
 * phải số thập phân: dấu chấm là một phần tên phiên bản, không đổi sang
 * dấu phẩy và không bị cổng NUMBER_FORMAT_NOT_VI chặn (credit asset
 * trong captionPost là ca thật vòng 3).
 */
function isVersionNumberContext(before: string): boolean {
  return /(?:\bcc\s*(?:by(?:-sa)?|0)?|\bby-sa|\battribution|\bsharealike|\bcreative commons|\blicen[cs]e|\bversion|\bphiên bản|\bv)\s*$/i
    .test(before);
}

export function formatViNumberText(text: string): string {
  // Hệ số của lũy thừa mười là thập phân: "6.022×10²³" (kiểu Anh) phải
  // thành "6,022×10²³", không đọc thành phân nghìn 6022 (badge job
  // Avogadro hiện "6.022" không đơn vị, sai thang).
  const src = String(text || "").replace(
    /(\d+)\.(\d+)(?=\s*[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹])/g,
    "$1,$2"
  );
  const formatted = src.replace(/\d+(?:[.,]\d+)*/g, (token, offset: number) => {
    const before = src.slice(Math.max(0, offset - 40), offset).toLowerCase();
    const after = src.slice(offset + token.length, offset + token.length + 16);
    if (isVersionNumberContext(before)) return token;
    // Hệ số lũy thừa mười: thập phân dấu phẩy, không phân nghìn.
    if (/^\s*[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(after)) {
      return token.replace(".", ",");
    }
    // Năm (năm 2026, 2026Q2) không phải số lượng: giữ nguyên.
    if (/^\d{4}$/.test(token) && Number(token) >= 1000 && Number(token) <= 2099 &&
        (/\bnăm\s*$/.test(before) || /^Q\d/.test(after))) {
      return token;
    }
    const densityUnit = /^\s*(g\/cm³|g\/cm3|kg\/m³|kg\/m3)/i.test(after);
    const parts = token.split(/[.,]/);
    if (parts.length === 1) {
      return token.length >= 4 ? groupThousands(token) : token;
    }
    const [intPart, ...rest] = parts as [string, ...string[]];
    // "20000,000": nhóm đầu >3 chữ số nên dấu ngăn không thể là phân
    // nghìn hợp lệ — đó là phần thập phân ,000 thừa, bỏ đi.
    if (intPart.length > 3 && rest.every((p) => /^0+$/.test(p))) {
      return groupThousands(intPart);
    }
    if (intPart.length > 3) {
      return `${groupThousands(intPart)},${rest.join("")}`;
    }
    const isThousandsGroups = rest.every((p) => p.length === 3);
    if (isThousandsGroups && intPart !== "0" && !densityUnit) {
      return groupThousands(parts.join(""));
    }
    // Thập phân: 2.45 -> 2,45; 0.917 -> 0,917; 1.000 g/cm³ -> 1,000.
    return `${groupThousands(intPart)},${rest.join("")}`;
  });
  return formatted
    .replace(/(\d)\s*(K|GHz|eV)\b/g, "$1 $2")
    .replace(/(\d)\s+°C/g, "$1°C");
}

/** Số trong nhãn chưa chuẩn vi-VN (lẫn dấu phân nghìn/thập phân). */
export function hasNonViNumberFormat(text: string): boolean {
  const src = String(text || "");
  for (const m of src.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const token = m[0];
    const after = src.slice(m.index! + token.length, m.index! + token.length + 16);
    const before = src.slice(Math.max(0, m.index! - 40), m.index!).toLowerCase();
    if (isVersionNumberContext(before)) continue;
    // Hệ số lũy thừa mười: "6.022×10²³" sai thang vi-VN (phải 6,022),
    // "6,022×10²³" là thập phân đúng, không phải phân nghìn kiểu Anh.
    if (/^\s*[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(after)) {
      if (token.includes(".")) return true;
      continue;
    }
    if (/^\d{4}$/.test(token) && Number(token) >= 1000 && Number(token) <= 2099 &&
        (/\bnăm\s*$/.test(before) || /^Q\d/.test(after))) continue;
    if (/^\d{5,}$/.test(token)) return true;
    if (/^\d{4,}[.,]\d+$/.test(token)) return true;
    // Phân nghìn kiểu Anh: 5,772 / 30,000 / 1,000,000 (trừ thập phân
    // 0,917 và mật độ 1,000 g/cm³ là thập phân vi-VN đúng).
    if (/^[1-9]\d{0,2}(,\d{3})+$/.test(token) &&
        !/^\s*(g\/cm³|g\/cm3|kg\/m³|kg\/m3)/i.test(after)) return true;
    // Thập phân dấu chấm kiểu Anh: 2.45 / 0.917 (1.000 là phân nghìn vi).
    if (/^\d+\.\d{1,2}$/.test(token)) return true;
    if (/^0\.\d{3}$/.test(token)) return true;
    if (/^\d\.\d{3}$/.test(token) &&
        /^\s*(g\/cm³|g\/cm3|kg\/m³|kg\/m3)/i.test(after)) return true;
  }
  return false;
}

/** Nhãn hiển thị chuẩn: tiếng người + số vi-VN, áp ở mọi nguồn sinh nhãn. */
export function displayLabelText(text: string): string {
  return formatViNumberText(humanizeVariableLabels(sanitizeOnScreenText(text)));
}

/**
 * Tập số stat payoff bị gate trước mốc payoff (dùng chung builder/
 * validator/QA): số trong payoff text, bỏ số generic 0/1/2 và bỏ cơ số
 * 10 của biểu thức lũy thừa ("7×10²⁷": đáp án là hệ số+số mũ, cơ số 10
 * xuất hiện ở mọi thang lũy thừa — gate cả 10 làm hằng số Avogadro
 * 6,022×10²³ và "10²⁷" cơ chế bị mask oan thành "?×?²⁷").
 */
export function payoffGateNumberSet(payoffText: string): Set<string> {
  const text = String(payoffText || "");
  const exponentBases = (text.match(/[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]/g) ?? []).length;
  const nums = numbersIn(text).filter((n) => Number(n) >= 3 || /\./.test(n));
  const out = new Set<string>();
  let basesLeft = exponentBases;
  for (const n of nums) {
    if (n === "10" && basesLeft > 0) {
      basesLeft -= 1;
      continue;
    }
    out.add(n);
  }
  return out;
}

/** Ẩn số payoff thành dấu hỏi trước mốc payoff (stat pill/nhãn/bar). */
export function maskPayoffNumbers(
  text: string,
  payoffNumbers: ReadonlySet<string>
): string {
  if (payoffNumbers.size === 0) return text;
  // Biểu thức lũy thừa che nguyên cụm: "7×10²⁷" -> "?", không để lại
  // mảnh "?×?²⁷" vô nghĩa trên hình.
  const maskedExponent = String(text || "").replace(
    /\d+(?:[.,]\d+)?\s*[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
    (expr) => (numbersIn(expr).some((n) => payoffNumbers.has(n)) ? "?" : expr)
  );
  return maskedExponent.replace(/\d+(?:[.,]\d+)*/g, (token) =>
    numbersIn(token).some((n) => payoffNumbers.has(n)) ? "?" : token);
}

const VI_DIACRITIC_RE = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
const ENGLISH_CONTENT_WORDS = new Set([
  "the", "is", "are", "of", "and", "or", "to", "in", "on", "for", "with",
  "why", "how", "what", "when", "floats", "float", "ice", "quiz", "myth",
  "blood", "blue", "veins", "search", "sort", "algorithm", "counting",
  "your", "you", "this", "that", "from", "water", "hot", "cold",
]);
const VI_CONTENT_WORDS = new Set([
  "vi", "sao", "bang", "noi", "nuoc", "mat", "do", "la", "cua", "va",
  "trong", "khi", "duoc", "mot", "cac", "nay", "cho", "voi", "tu",
  "den", "theo", "hon", "nhat", "khong", "co", "lam", "can", "moi",
]);

/**
 * Chữ ngoại ngữ so với ngôn ngữ job (cover subtitle tiếng Anh trên video
 * tiếng Việt và ngược lại cơ bản). Công thức/ký hiệu/tên riêng ngắn
 * (O(n log n), Mpemba) không bị chặn.
 */
export function isForeignLanguageText(text: string, language: string): boolean {
  const t = String(text || "").trim();
  if (!t) return false;
  const alphaWords = words(t).filter((w) => /[A-Za-zÀ-ỹ]/.test(w));
  if (alphaWords.length < 2) return false;
  const foldedWords = alphaWords.map((w) => fold(w).replace(/[^a-z]/g, ""));
  if (language === "vi") {
    if (VI_DIACRITIC_RE.test(t)) return false;
    const englishHits = foldedWords.filter((w) => ENGLISH_CONTENT_WORDS.has(w)).length;
    const titleCase = alphaWords.filter((w) => /^[A-Z][a-z]+$/.test(w.replace(/[^A-Za-z]/g, ""))).length;
    return alphaWords.length >= 3 && (englishHits >= 2 || titleCase >= 3) ||
      alphaWords.length >= 2 && englishHits >= 2;
  }
  if (language === "en") {
    if (VI_DIACRITIC_RE.test(t)) {
      const viHits = foldedWords.filter((w) => VI_CONTENT_WORDS.has(w)).length;
      return alphaWords.length >= 3 && viHits >= 2;
    }
    return false;
  }
  return false;
}

export interface DesignPlanScene {
  sceneIndex: number;
  startSec: number;
  endSec: number;
  objective: string;
  claimIds: string[];
  visual: {
    kind: DesignPlanRepresentation;
    description: string;
    onScreenText: string[];
    /** Grammar hình trực quan của riêng cảnh này theo cơ chế claim. */
    grammar: VisualGrammar;
    /** Nhãn số kèm đối tượng + đơn vị + mốc (vd "Đô la 56,70% · 2026Q2"). */
    labels: string[];
    /** Bố cục cảnh luân phiên theo beat, renderer đổi composition thật. */
    layoutMode?: SceneLayoutMode;
    /** Sự kiện hình trong cảnh (nhịp ~1.2-2s), renderer thực thi reveal. */
    events?: SceneVisualEvent[];
    /** Cơ chế visual của scene: primitive + phần tử + quá trình, gắn claim. */
    mechanism?: SceneMechanism;
    /** Mọi chữ cơ chế của scene neo vào phần tử visual tương ứng. */
    textAnchors?: SceneTextAnchor[];
    /**
     * Asset hình stock/generated của scene (tùy chọn). Không khai =
     * procedural như cũ. Asset không thay mechanism/textAnchors.
     */
    asset?: SceneVisualAsset;
  };
  narration: string | null;
  captionCues: Array<{ startSec: number; endSec: number; text: string; anchor?: DesignPlanEyePath["captionAnchor"]; highlight?: string }>;
  eyePath: DesignPlanEyePath;
  overlayTexts: DesignPlanOverlayText[];
  musicCue: string | null;
  transition: string;
}

export interface DesignPlan {
  schemaVersion: typeof DESIGN_PLAN_SCHEMA_VERSION;
  jobId: string;
  topicBriefRef: string;
  format: DesignPlanFormat;
  representation: DesignPlanRepresentation;
  /** Grammar hình trực quan chủ đạo; từng cảnh có grammar riêng theo claim. */
  visualGrammar?: VisualGrammar;
  rendererBinding: { engine: string; modelId: string | null; fallbackEngine: string | null };
  durationTargetSec: number;
  hook: { text: string; visual: string; claimId: string; promise: string };
  payoff: { text: string; claimId: string; atSec: number };
  loopOrCommentPrompt: string;
  scenes: DesignPlanScene[];
  /** Cues sẵn sàng cho đường render M8.9; rỗng ở Format A. */
  overlayCues: M89TextOverlayCue[];
  /**
   * Mốc số/năm verified nhấn lớn ngắn hạn (hướng video mẫu π 2026-12-15):
   * mỗi mốc truy về claim verified, hiện <=2.5s ở phần dưới-trung tâm qua
   * overlay role milestone; không phải hook chữ lớn giữa khung kéo dài.
   */
  milestones?: Array<{ text: string; claimId: string; atSec: number; durationSec: number }>;
  /**
   * Điểm neo bất biến (mẫu xu hướng 2026-12-15): badge số/ký hiệu verified
   * cố định một góc, mọi chuyển động quay quanh nó; kết bằng thử thách số
   * cụ thể từ claim. Vòng 3 (job sét): stat payoff KHÔNG lộ ở frame đầu —
   * badge chỉ hiện từ startSec (= payoff.atSec khi text chứa số payoff);
   * trước mốc đó renderer chỉ được hiện placeholderText ("?") hoặc ẩn.
   * Plan cũ không có startSec mà text chứa số payoff bị validator chặn
   * PAYOFF_STAT_LEAK.
   */
  anchorBadge?: {
    text: string;
    claimId: string;
    zone: "upper_right";
    /** Giây bắt đầu được hiện text thật; trước đó ẩn/dấu hỏi. */
    startSec?: number;
    /** Chữ hiện trước startSec (mặc định "?"). */
    placeholderText?: string;
  };
  /**
   * Mốc hiện payoff/stat evidence: atSec phải >= payoff.atSec khi text
   * chứa số payoff (vòng 3 bỏ "payoff sớm frame đầu" vì lộ đáp án hook).
   */
  payoffEarly?: { text: string; claimId: string; atSec: number };
  challengeEnding?: { text: string; claimId: string };
  /** Khảo sát TikTok 997 mục 2026-12-15: series, chọn A/B, khung tóm tắt lưu. */
  series?: { part: number; label: string };
  endingChoice?: { text: string; claimId: string };
  summaryFrame?: { lines: string[]; claimIds: string[] };
  audio: {
    mode: "music_only" | "voice_and_music" | "voice_only";
    voiceId: string | null;
    musicPolicy: "local_attributed" | "generated" | "none";
    /** Mặc định -14 LUFS; vòng repair audio_mix bù delta đo được (-17..-11). */
    loudnessTargetLufs: number;
  };
  cover: { title: string; subtitle: string | null };
  captionPost: { text: string; hashtags: string[] };
  accuracyNotes: string[];
  confidence: number;
  provenance: Array<{ sourceId: string; kind: string; label: string }>;
  createdAt: string;
}

export interface DesignPlanValidation {
  valid: boolean;
  gate: "proceed" | "blocked";
  errors: string[];
  warnings: string[];
}

export interface BuildDesignPlanInput {
  brief: TopicBrief;
  selection?: M811TopicSelectionRecord | null;
  research?: M811ResearchRecord | null;
  semanticTruth?: M810SemanticTruth | null;
  p1Creative?: P1CreativeDirection | null;
  durationTargetSec?: number;
  /**
   * Số scene người dùng ép tường minh (production options). Bỏ trống thì
   * storyboard mặc định 4 scene hook/thân/payoff/comment; có giá trị thì
   * storyboard phải đúng số scene đó — option tường minh không bị plan
   * ghi đè lặng lẽ.
   */
  sceneCount?: number;
  /** Audio mode đã resolve ở M8.11 (music_only / voice_and_music / voice_only). */
  audioMode?: string | null;
  preferViralFormats?: boolean;
  /** Ép format cho thử nghiệm A/B/C; bỏ trống thì builder tự chọn theo spec. */
  formatOverride?: DesignPlanFormat;
  /**
   * Trọng số format học từ chỉ số TikTok thật (lát cắt 7). Chỉ ảnh hưởng
   * lựa chọn A/B ở đường mặc định khi trọng số lệch nhau (đủ mẫu); bằng
   * nhau/thiếu thì giữ nguyên hành vi cũ (B). Không ép C khi audio không
   * có thoại và không đổi đường sourced_research/voice.
   */
  formatWeights?: Record<M811FormatId, number>;
  /** Hook script/curated đã duyệt: một nguồn duy nhất cho hook plan. */
  scriptHook?: string | null;
  /**
   * Asset hình theo sceneIndex (stock/generated đã chọn trước khi dựng
   * plan). Builder giữ nguyên asset vào scene.visual.asset và gom credit
   * vào captionPost/provenance. Bỏ trống = procedural toàn bộ như cũ.
   */
  sceneAssets?: Record<number, SceneVisualAsset>;
  now?: Date;
}

const VERIFIED = new Set(["executable", "canonical", "sourced"]);
const PRECISE_SIMULATION: ReadonlySet<DesignPlanRepresentation> = new Set([
  "algorithm_board",
  "domain_simulation",
]);
// Abigail 2026-12-15: mặc định 90s mọi format; duration tường minh vẫn thắng.
export const M811_DEFAULT_VIDEO_DURATION_SEC = 90;
const FORMAT_DEFAULT_DURATION: Record<DesignPlanFormat, number> = {
  A_music_only: M811_DEFAULT_VIDEO_DURATION_SEC,
  B_hook_board: M811_DEFAULT_VIDEO_DURATION_SEC,
  C_explainer_voice: M811_DEFAULT_VIDEO_DURATION_SEC,
};
/** Từ hứa lố: chỉ được xuất hiện nếu chính claim cũng nói vậy. */
const OVERPROMISE_WORDS = [
  "nhanh nhat", "tot nhat", "pha vo", "khong the tin", "sieu", "than thanh",
  "dam bao", "chac chan 100", "moi luc moi noi", "khong bao gio sai",
];

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}
function clamp01(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(3))));
}
function round2(n: number): number {
  return Number(n.toFixed(2));
}
function words(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}
/**
 * Chữ lên hình không được mang dấu phân đoạn nội bộ của registry/claim
 * ("Hb-O₂ đỏ tươi | deoxy-Hb...") hay prefix title tiếng Anh chưa Việt hóa
 * ("Blood Blue Veins Myth: ...") — lỗi thật job máu tĩnh mạch 2026-12-14:
 * hook rút gọn 8 từ cắt đúng vào token "|" thành "Hb-O₂ đỏ tươi |?".
 */
export function sanitizeOnScreenText(text: string): string {
  // Tên biến thô (KEY: T_sét, t_quang cầu, ΔT) thành nhãn tiếng người
  // ngay ở nguồn chữ lên hình, không đợi validator chặn.
  let clean = humanizeVariableLabels(text.replace(/\s+/g, " ").trim());
  // Bỏ prefix "English Title:" khi phần sau đã là tiếng Việt có dấu.
  const colon = clean.indexOf(": ");
  if (colon > 0) {
    const prefix = clean.slice(0, colon);
    const rest = clean.slice(colon + 2);
    const prefixWords = words(prefix);
    const prefixHasVi = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(prefix);
    const restHasVi = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(rest);
    if (!prefixHasVi && restHasVi && prefixWords.length >= 2 && prefixWords.length <= 6) {
      clean = rest;
    }
  }
  clean = clean
    .replace(/\s*\|\s*/g, "; ")
    .replace(/;\s*;/g, ";")
    .replace(/\s+([?.!,;:])/g, "$1")
    .trim();
  return clean;
}

const ENGLISH_ON_SCREEN_WORDS = new Set([
  "the", "is", "are", "of", "and", "or", "to", "in", "on", "for", "with",
  "blood", "blue", "veins", "vein", "myth", "search", "sort", "algorithm",
  "how", "why", "what", "when", "your", "you", "this", "that", "from",
]);

/**
 * Audit chữ lên hình cho video tiếng Việt: ký tự rác phân đoạn, hoặc câu
 * tiếng Anh chưa Việt hóa (không dấu tiếng Việt + nhiều từ Anh/title-case).
 * Công thức/ký hiệu ngắn (O(n log n), Hb-O₂) không bị chặn.
 */
export function auditOnScreenText(text: string, language: string): string[] {
  const issues: string[] = [];
  if (/\|/.test(text)) issues.push(`chứa ký tự phân đoạn "|" nội bộ: "${text}"`);
  // Chữ Hán/Hiragana/Katakana/Hangul sót trên hình (lỗi video mẫu π):
  // không thuộc claim tiếng Việt thì chặn, tránh chữ lạ không truy vết được.
  if (/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(text)) {
    issues.push(`chứa chữ lạ CJK không thuộc claim: "${text}"`);
  }
  if (/(^|\s)[|/\\&+—–-](\s|$|[?.!])/.test(text.replace(/\s+/g, " ").trim())) {
    issues.push(`kết thúc/bắt đầu bằng token phân đoạn cụt: "${text}"`);
  }
  if (language === "vi") {
    const alphaWords = words(text).filter((w) => /[A-Za-zÀ-ỹ]/.test(w));
    const hasViDiacritic = /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(text);
    const englishHits = alphaWords.filter((w) =>
      ENGLISH_ON_SCREEN_WORDS.has(w.toLowerCase().replace(/[^a-z]/g, ""))
    ).length;
    const titleCase = alphaWords.filter((w) => /^[A-Z][a-z]+$/.test(w.replace(/[^A-Za-z]/g, ""))).length;
    if (!hasViDiacritic && alphaWords.length >= 4 && (englishHits >= 2 || titleCase >= 4)) {
      issues.push(`chưa Việt hóa cho video tiếng Việt: "${text}"`);
    }
  }
  return issues;
}

/**
 * Title tiếng Anh chưa Việt hóa lọt trong câu có dấu tiếng Việt
 * ("Hiểu ý cốt lõi của Blood Blue Veins Myth"): auditOnScreenText chỉ
 * chặn câu Anh khi không có dấu, nên builder phải tự loại ứng viên
 * hook/payoff/objective mang >=2 từ Anh nội dung khi job tiếng Việt.
 * Tên riêng một từ (Binary Search, Merge Sort) không bị chặn.
 */
function hasUnlocalizedEnglishWords(text: string, language: string): boolean {
  if (language !== "vi") return false;
  const hits = words(text).filter((w) =>
    ENGLISH_ON_SCREEN_WORDS.has(w.toLowerCase().replace(/[^a-z]/g, ""))
  ).length;
  return hits >= 2;
}

function shorten(text: string, maxWords: number): string {
  const clean = sanitizeOnScreenText(text).replace(/[.;:]$/, "");
  const ws = words(clean);
  const picked = ws.length <= maxWords ? ws : ws.slice(0, maxWords);
  // Không để câu rút gọn kết thúc bằng token cụt (phân đoạn/liên từ).
  while (
    picked.length > 1 &&
    /^[|/\\&+—–\-;:,]$/.test(picked[picked.length - 1]!)
  ) {
    picked.pop();
  }
  return picked.join(" ").replace(/[.;:]$/, "");
}

const DANGLING_END_WORDS = new Set([
  "trong", "của", "và", "là", "để", "khi", "với", "cho", "vào", "ở", "tại",
  "theo", "bằng", "qua", "từ", "đến", "hay", "hoặc", "nhưng", "nên", "thì",
  "mà", "vì", "các", "một", "này", "đó", "=>", "—", "–", "-",
  // Động từ/giới từ treo cuối mệnh đề bị cắt: "chứa khoảng", "liên tục
  // thay", "gồm", "hơn" (so sánh thiếu vế sau).
  "khoảng", "thay", "gồm", "chứa", "hơn", "gấp", "nhiêu", "bao",
  // Nửa đầu cụm ghép bị cắt ngang (hiện tượng, cơ chế, toàn bộ, hấp thụ,
  // liên kết, đối lưu, chuyển động, biến đổi, năng lượng...).
  "hiện", "cơ", "toàn", "hấp", "liên", "đối", "chuyển", "biến", "phát",
  "truyền", "năng", "thế", "tinh", "phân", "mật", "cân", "cục",
  "trực", "quyết", "quy", "điều", "trình",
]);

/** Chữ cắt cụt: kết thúc bằng từ treo/dấu phân đoạn/placeholder. */
export function isTruncatedText(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/(\.\.\.|…)$/.test(t)) return true;
  if (/hoạt động thế$/i.test(t.replace(/[?.!,;:]+$/, ""))) return true;
  const ws = words(t.replace(/[?.!,;:]+$/, ""));
  const last = (ws[ws.length - 1] ?? "").toLowerCase();
  // Câu hỏi kết thúc "thì?/sao?/không?" là trọn nghĩa, không phải cụt.
  if (/\?$/.test(t) && ["thì", "sao", "không", "nào", "chưa", "nhiêu"].includes(last)) return false;
  return DANGLING_END_WORDS.has(last);
}

/**
 * Rút gọn giữ mệnh đề trọn: cắt tại biên mệnh đề (=>, dấu phẩy, ngoặc)
 * thay vì cắt ngang câu thành payoff/cover cụt ("...trong điều kiện.").
 */
export function shortenCompleteClause(text: string, maxWords: number): string {
  const clean = sanitizeOnScreenText(text)
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+([?.!,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean.includes("=>") && words(clean).length <= maxWords && !isTruncatedText(clean)) return clean;
  // Ưu tiên vế sau "=>" nếu trọn và vừa (KEY: X => Y -> payoff là Y).
  const arrow = clean.split(/=>/).map((x) => x.trim()).filter(Boolean);
  if (arrow.length > 1) {
    const rhs = arrow[arrow.length - 1]!.replace(/\([^)]*\)\s*$/, "").trim();
    if (words(rhs).length <= maxWords && !isTruncatedText(rhs)) return rhs;
  }
  const clauses = clean
    .replace(/\([^)]*\)/g, "")
    .split(/(?<=[,;:])\s+|\s+—\s+/)
    .map((c) => c.trim().replace(/[,;:]$/, ""))
    .filter(Boolean);
  let picked = "";
  for (const clause of clauses) {
    const cand = picked ? `${picked}, ${clause}` : clause;
    if (words(cand).length > maxWords) break;
    picked = cand;
  }
  if (picked && !isTruncatedText(picked)) return picked;
  // Không mệnh đề nào vừa: rút gọn rồi lùi tới khi hết từ treo.
  const ws = words(clean.replace(/\([^)]*\)/g, "")).slice(0, maxWords);
  while (ws.length > 2 && isTruncatedText(ws.join(" "))) ws.pop();
  return ws.join(" ").replace(/[,;:]$/, "");
}

/** Đoạn hiển thị đầu tiên có tiếng Việt; tránh lấy nguyên title/KEY ghép. */
function displaySegment(text: string): string {
  const clean = sanitizeOnScreenText(text);
  const segments = clean.split(/;\s*/).map((x) => x.trim()).filter(Boolean);
  const vi = segments.find((x) => /[àáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(x));
  return vi ?? segments[0] ?? clean;
}
function firstSentence(text: string): string {
  // Dấu chấm thập phân (2.45 GHz) không phải hết câu: cắt tại đó sinh payoff
  // cụt "...Vi sóng 2" và validator truy vết số chặn job thật (Microwave
  // Radiation Myth, 2026-12-15). Chỉ [.!?] không nằm giữa hai chữ số mới
  // kết thúc câu.
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    const prev = text[i - 1] ?? "";
    const next = text[i + 1] ?? "";
    if (ch === "." && /\d/.test(prev) && /\d/.test(next)) continue;
    return text.slice(0, i + 1).trim();
  }
  return text.trim();
}
function formatViNumber(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
function hashtag(raw: string): string | null {
  const slug = fold(raw).replace(/[^a-z0-9]+/g, "");
  return slug.length >= 3 ? `#${slug.slice(0, 30)}` : null;
}

function verifiedClaims(brief: TopicBrief): TopicBriefClaim[] {
  return brief.claims.filter((c) => VERIFIED.has(c.verifiability));
}
function coreClaimOf(brief: TopicBrief): TopicBriefClaim | null {
  const verified = verifiedClaims(brief);
  return verified.find((c) => c.mustShowOnScreen) ?? verified[0] ?? null;
}

function selectRepresentation(
  brief: TopicBrief,
  input: BuildDesignPlanInput
): { kind: DesignPlanRepresentation; feasibility: number; reason: string } {
  const explainerOnly = brief.coverage.downgrade === "explainer_only";
  const candidates = [...brief.representationCandidates]
    .filter((c) => !explainerOnly || !PRECISE_SIMULATION.has(c.kind))
    .sort((a, b) => b.feasibility - a.feasibility);

  // Ý định so sánh / sửa sai đọc tốt nhất trên bảng đối chiếu, kể cả khi
  // TopicBrief chưa liệt kê candidate này.
  if ((brief.intent === "compare" || brief.intent === "myth_bust") && !explainerOnly) {
    const board = candidates.find((c) => PRECISE_SIMULATION.has(c.kind));
    if (!board || board.feasibility < 0.8) {
      return {
        kind: "comparison_board",
        feasibility: 0.7,
        reason: "Intent compare/myth_bust: hai phía đặt cạnh nhau để người xem thấy điểm khác/sai.",
      };
    }
  }
  if (candidates[0]) return candidates[0];
  return {
    kind: "concept_explainer",
    feasibility: 0.6,
    reason: "Đường hạ cấp an toàn khi không candidate nào khả thi.",
  };
}

function selectFormat(
  brief: TopicBrief,
  representation: DesignPlanRepresentation,
  input: BuildDesignPlanInput
): DesignPlanFormat {
  if (input.formatOverride) return input.formatOverride;
  // Chủ đề general có nguồn thật (lát cắt 5): explainer thoại + caption
  // (Format C) là đường chính, claim sourced cần lời dẫn để truy vết.
  if (brief.coverage.mode === "sourced_research") return "C_explainer_voice";
  const audio = (input.audioMode ?? "").toLowerCase();
  if (audio === "voice_and_music" || audio === "voice_only") return "C_explainer_voice";
  if (brief.coverage.downgrade === "explainer_only" && representation === "concept_explainer") {
    // Explainer không thoại vẫn cần hook chữ để giữ retention: Format B.
    return "B_hook_board";
  }
  // Mặc định viral: board/simulation luôn kèm hook chữ (B). Format A là nhóm
  // đối chứng của thử nghiệm. Khi chỉ số TikTok thật đủ mẫu và trọng số học
  // được lệch nhau, chọn A/B theo trọng số (xác định theo job/topic); chưa
  // đủ mẫu thì trọng số bằng nhau và hành vi cũ (B) được giữ nguyên.
  if (input.formatWeights) {
    const picked = pickWeightedFormat(
      ["A", "B"],
      input.formatWeights,
      `${brief.jobId}:${brief.normalizedTopic}`
    );
    if (picked === "A") return "A_music_only";
    if (picked === "B") return "B_hook_board";
  }
  return "B_hook_board";
}

/**
 * Mọi số trong hook/payoff phải truy về claim lõi, chủ đề gốc hoặc coreIdea
 * — đúng tập validator cho phép. Fallback lấy chữ từ nguồn khác (learning
 * objective, claim verified khác, misconception) có thể mang số lạ (vd "1")
 * mà claimId vẫn là claim lõi, làm job chết DESIGN_PLAN_BLOCKED dù số đó
 * có thật ở nguồn khác. Chặn ở nguồn sinh chữ, không nới validator.
 */
function numbersTraceable(
  text: string,
  brief: TopicBrief,
  coreClaim: TopicBriefClaim
): boolean {
  const allowed = new Set([
    ...numbersIn(coreClaim.text),
    ...numbersIn(coreClaim.localizedText ?? ""),
    ...numbersIn(brief.rawTopic),
    ...numbersIn(brief.coreIdea),
  ]);
  return numbersIn(text).every((n) => allowed.has(n));
}

function deriveHook(
  brief: TopicBrief,
  coreClaim: TopicBriefClaim,
  scriptHook?: string | null
): string {
  const clean = (text: string) =>
    auditOnScreenText(text, brief.language).length === 0 &&
    !hasUnlocalizedEnglishWords(text, brief.language) &&
    !isTruncatedText(text) &&
    numbersTraceable(text, brief, coreClaim);
  // Fallback tiếng Việt khi mọi nguồn curated đều là tiếng Anh nội bộ:
  // hook chỉ còn ở cover/caption, nhưng cover/caption vẫn phải tiếng Việt.
  const fallback = (): string => {
    const topicRaw = shorten(brief.normalizedTopic, 8).replace(/[?.!]$/, "");
    const topicQ = `${topicRaw.charAt(0).toUpperCase()}${topicRaw.slice(1)}?`;
    // Cấm hook generic không nói gì về nội dung (lỗi Mpemba): fallback
    // cuối là câu hỏi từ learningObjective/claim của chính chủ đề.
    const objectiveQ = `${shortenCompleteClause(firstSentence(brief.learningObjective), 8).replace(/[?.!]$/, "")}?`;
    if (clean(objectiveQ) && words(objectiveQ).length >= 3) return objectiveQ;
    const claimQ = `${shortenCompleteClause(firstSentence(displaySegment(claimDisplayText(coreClaim))), 8).replace(/[?.!]$/, "")}?`;
    return clean(claimQ) ? claimQ : topicQ;
  };
  const ensure = (candidate: string): string => (clean(candidate) ? candidate : fallback());
  // Một nguồn hook duy nhất: hook script/curated đã duyệt thắng hook suy
  // từ topic (lỗi Mpemba: plan "Điều này hoạt động thế nào?" lệch script
  // "Nước ấm đông nhanh hơn không?").
  const script = (scriptHook ?? "").replace(/\s+/g, " ").trim();
  if (script && words(script).length <= 9 && clean(script) && !isTruncatedText(script)) {
    return /[?.!]$/.test(script) ? script : `${script}?`;
  }
  if (brief.intent === "myth_bust" && brief.misconceptions[0]) {
    return ensure(`${shorten(brief.misconceptions[0].replace(/[.?]$/, ""), 8)}?`);
  }
  // Chủ đề chứa sẵn cặp số của payoff (vd "Binary Search: 1.000.000 số, chỉ
  // 20 lần đoán"): đoạn sau dấu hai chấm là hook đúng bản chất, số đã nằm
  // trong claim cốt lõi.
  const afterColon = brief.rawTopic.split(":").slice(1).join(":").trim();
  const topicNumbers = numbersIn(brief.rawTopic);
  const claimNumbers = new Set(numbersIn(coreClaim.text));
  if (
    afterColon &&
    topicNumbers.length >= 2 &&
    topicNumbers.every((n) => claimNumbers.has(n)) &&
    words(afterColon).length <= 9
  ) {
    return ensure(`${shorten(afterColon, 9)}.`);
  }
  if (brief.intent === "compare") {
    return ensure(`${shorten(brief.normalizedTopic, 7)}: ai thắng?`);
  }
  if (brief.intent === "quiz") {
    return ensure(`${shorten(brief.normalizedTopic, 8)}?`);
  }
  // Chủ đề đã là câu hỏi trọn (vd "Sét nóng hơn Mặt Trời?") thì đó là
  // hook — không lấy mệnh đề claim chứa stat payoff làm hook lộ đáp án.
  const topicQuestion = brief.rawTopic.replace(/\s+/g, " ").trim();
  if (/\?$/.test(topicQuestion) && words(topicQuestion).length <= 9) {
    return ensure(topicQuestion);
  }
  // Họ số nguyên tử/Avogadro: câu hỏi chủ thể thật, không cắt objective
  // thành "Hiểu vì sao cơ thể người chứa khoảng?" (job Human Body).
  const exponentContext = fold(
    `${brief.rawTopic} ${brief.normalizedTopic} ${claimDisplayText(coreClaim)}`
  );
  if (/avogadro|nguyen tu|atom/.test(exponentContext) &&
      exponentStatsIn(claimDisplayText(coreClaim)).length > 0) {
    const question = /co the|nguoi/.test(exponentContext)
      ? "Cơ thể bạn chứa bao nhiêu nguyên tử?"
      : "Một mol chứa bao nhiêu hạt?";
    if (clean(question)) return question;
  }
  // Claim sourced tiếng Anh chưa dịch không được thành hook chữ Anh trên
  // video tiếng Việt: fallback tiếng Việt thay vì chặn job.
  return ensure(`${shorten(firstSentence(displaySegment(brief.coreIdea)), 8)}?`);
}

/**
 * Payoff phải là mệnh đề trọn có số liệu thật khi claim có stat, không
 * placeholder/biến/mảnh công thức cụt. Bệnh job Human Body 7e27 Atoms:
 * payoff "N ≈ · giá trị a." qua validator proceed vì chỉ kiểm tra cắt
 * cụt theo từ treo. Các cổng dưới chặn đúng họ đó ở builder (ứng viên
 * payoff), validator (PAYOFF_NOT_PROPOSITION) và QA/repair.
 */
export function payoffPropositionIssues(
  text: string,
  claimText?: string | null
): string[] {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const issues: string[] = [];
  if (!t) return ["payoff trống"];
  if (isTruncatedText(t)) issues.push("payoff cắt cụt");
  if (isMetaText(t) || isGenericRoleLabel(t) || isGenericMechanismLabel(t)) {
    issues.push("payoff là nhãn vai/meta/generic, không phải mệnh đề");
  }
  if (/\bKEY\s*:/i.test(t) || /\.\.\.|…/.test(t) || hasMaskedStatPlaceholder(t)) {
    issues.push("payoff chứa placeholder/KEY/che số");
  }
  if (/\bgia tri [a-z]\b/.test(fold(t)) || /\bgiá trị [a-z]\b/i.test(t)) {
    issues.push("payoff chứa placeholder biến \"giá trị x\"");
  }
  if (isRawVariableLabel(t)) issues.push("payoff chứa tên biến thô");
  // Mảnh công thức: biến một chữ cái đứng riêng (N, n, m, M) ngoài đơn
  // vị, phương trình biến, ngoặc công thức (m / M), toán tử treo.
  const unitLetters = new Set(["K", "m", "g", "s", "A", "V", "W", "J", "N"]);
  const tokens = t.split(/\s+/).map((w) => w.replace(/^[("“]+|[)"”?.!,;:]+$/g, ""));
  const bareVariables = tokens.filter(
    (w) => /^[A-Za-z]$/.test(w) && !unitLetters.has(w)
  );
  // "N" chỉ là đơn vị Newton khi đứng sau số; đứng đầu/trước toán tử là biến.
  const nAsVariable = /(^|\s)N\s*[≈=<>·]/.test(t) || /^N\s/.test(t);
  if (bareVariables.length > 0 || nAsVariable) {
    issues.push(
      `payoff chứa biến đứng riêng (${[...bareVariables, ...(nAsVariable ? ["N"] : [])].join(", ")}) — mảnh công thức, không phải mệnh đề`
    );
  }
  if (/(^|\s)[A-Za-z]\s*[≈=]\s*(\(|[A-Za-z]\b|·)/.test(t) ||
      /\([A-Za-z]\s*\/\s*[A-Za-z]\)/.test(t) ||
      /[≈=·+\-/]\s*[?.!]?$/.test(t) || /^[≈=·]/.test(t)) {
    issues.push("payoff là mảnh công thức cụt");
  }
  if (words(t).length < 4) {
    issues.push("payoff quá ngắn, không phải mệnh đề trọn");
  }
  // Claim có stat thật (lũy thừa/đơn vị/số lớn) thì payoff phải mang số
  // liệu đó, không câu trung tính không số.
  if (claimText) {
    const claimHasStat =
      /[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(claimText) ||
      /\d[\d.,]*\s*(K\b|°C|%|GHz|eV|kg|g\/mol)/.test(claimText);
    if (claimHasStat && numbersIn(t).length === 0) {
      issues.push("claim có số liệu thật nhưng payoff không chứa số nào");
    }
  }
  return issues;
}

export function isPayoffProposition(
  text: string,
  claimText?: string | null
): boolean {
  return payoffPropositionIssues(text, claimText).length === 0;
}

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
  "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
};

export interface ExponentStat {
  /** Biểu thức hiển thị chuẩn vi-VN, vd "7×10²⁷" / "6,022×10²³". */
  expr: string;
  coefficient: string;
  exponent: number;
  index: number;
}

/** Mọi biểu thức a×10^n (số mũ thượng) trong text, chuẩn hoá hệ số vi-VN. */
export function exponentStatsIn(text: string): ExponentStat[] {
  const out: ExponentStat[] = [];
  for (const m of String(text || "").matchAll(
    /(\d+(?:[.,]\d+)?)\s*[×x]\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g
  )) {
    const coefficient = m[1]!.replace(".", ",");
    const exponent = Number(
      [...m[2]!].map((c) => SUPERSCRIPT_DIGITS[c] ?? "").join("")
    );
    out.push({
      expr: `${coefficient}×10${m[2]}`,
      coefficient,
      exponent,
      index: m.index!,
    });
  }
  return out;
}

/**
 * Mệnh đề stat trọn suy từ claim lũy thừa/Avogadro: chủ thể thật +
 * động từ + số liệu thật của claim, không mảnh công thức. Trả null khi
 * claim không có biểu thức lũy thừa hoặc mệnh đề không truy vết được.
 */
function deriveExponentPayoff(
  brief: TopicBrief,
  coreClaim: TopicBriefClaim
): string | null {
  const claims = [coreClaim, ...verifiedClaims(brief).filter(
    (c) => c.claimId !== coreClaim.claimId
  )];
  for (const claim of claims) {
    const text = claimDisplayText(claim);
    const stats = exponentStatsIn(text);
    if (stats.length === 0) continue;
    const context = fold(`${brief.rawTopic} ${brief.normalizedTopic} ${text}`);
    const bodyContext = /co the|nguoi|atom|nguyen tu/.test(context);
    for (const stat of stats) {
      const candidates: string[] = [];
      if (bodyContext && stat.exponent >= 25) {
        const mass = text.match(/(\d+(?:[.,]\d+)?)\s*kg/i)?.[1]?.replace(".", ",");
        candidates.push(
          mass
            ? `Cơ thể ${mass} kg chứa khoảng ${stat.expr} nguyên tử.`
            : `Cơ thể người chứa khoảng ${stat.expr} nguyên tử.`
        );
      }
      if (/avogadro|mol/.test(context) && stat.exponent >= 20 && stat.exponent <= 24) {
        candidates.push(
          `Một mol chứa khoảng ${stat.expr} hạt, theo hằng số Avogadro.`
        );
      }
      if (candidates.length === 0 && stat.exponent >= 12) {
        const concept = extractClaimNounConcepts(text, brief.learningObjective)
          .find((c) => !isGenericObjectPhrase(c));
        if (concept) {
          candidates.push(
            `${concept.charAt(0).toUpperCase()}${concept.slice(1)} đạt khoảng ${stat.expr}.`
          );
        }
      }
      for (const candidate of candidates) {
        if (isPayoffProposition(candidate, text) &&
            auditOnScreenText(candidate, brief.language).length === 0 &&
            numbersTraceable(candidate, brief, coreClaim)) {
          return candidate;
        }
      }
    }
  }
  return null;
}

/**
 * Mệnh đề nội dung sạch của một claim cho headline/narration/payoff:
 * claim công thức KEY (N ≈ (m/M)·N_A | ≈ 7×10²⁷ atom...) không được
 * lên headline/thoại nguyên văn — lấy mệnh đề stat trọn hoặc mệnh đề
 * con sạch biến nhất của chính claim.
 */
export function claimPropositionText(claimText: string): string {
  const humanized = formatViNumberText(humanizeVariableLabels(
    sanitizeOnScreenText(String(claimText || ""))
  ));
  const segments = humanized
    .split(/\s*[|;]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const scored = segments
    .map((segment) => {
      const clean = segment.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
      let score = 0;
      if (/\d/.test(clean)) score += 2;
      if (exponentStatsIn(clean).length > 0) score += 4;
      if (words(clean).length >= 5) score += 2;
      if (payoffPropositionIssues(clean).length === 0) score += 3;
      if (/[≈=·]/.test(clean)) score -= 3;
      if (/(^|\s)[A-Za-z]\s*[≈=<>·]/.test(clean)) score -= 4;
      if (isMetaText(clean)) score -= 4;
      return { clean, score };
    })
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.clean;
  if (best && words(best).length >= 3) return best;
  return humanized;
}

function derivePayoff(brief: TopicBrief, coreClaim: TopicBriefClaim): string {
  const claimText = claimDisplayText(coreClaim);
  // Mọi ứng viên payoff phải là mệnh đề trọn (không placeholder/biến/
  // mảnh công thức) + sạch audit + số truy vết được về claim lõi.
  const acceptable = (candidate: string): boolean =>
    isPayoffProposition(candidate, claimText) &&
    auditOnScreenText(candidate, brief.language).length === 0 &&
    !hasUnlocalizedEnglishWords(candidate, brief.language) &&
    numbersTraceable(candidate, brief, coreClaim);
  // Họ lũy thừa/Avogadro: mệnh đề stat trọn từ biểu thức a×10^n của
  // claim ("Cơ thể 70 kg chứa khoảng 7×10²⁷ nguyên tử"), không lấy
  // vế công thức KEY làm payoff (bệnh "N ≈ · giá trị a").
  const exponentPayoff = deriveExponentPayoff(brief, coreClaim);
  if (exponentPayoff) return exponentPayoff;
  // Cặp stat so sánh cùng đơn vị (30.000 K vs 5.772 K gấp 5 lần) là
  // payoff thật: payoff chỉ "5 lần." làm gate không biết số nào phải ẩn
  // trước mốc payoff và stat pill lộ ngay frame đầu (job sét).
  const unitStats = claimText.match(/\d[\d.,]*\s*(?:K\b|°C|%|GHz|eV)/g) ?? [];
  if (unitStats.length >= 2) {
    const candidate = `${shortenCompleteClause(firstSentence(displaySegment(claimText)), 16).replace(/[.]$/, "")}.`;
    if (acceptable(candidate)) return candidate;
  }
  const m = claimText.match(
    /(tối đa\s+)?(\d[\d.,]*\s*(?:lần đoán|lần|bước|giây|phần trăm|%|ngày|năm))/i
  );
  if (m) {
    const isMax = Boolean(m[1]) || /tối đa/i.test(coreClaim.text);
    const phrase = `${isMax ? "Tối đa " : ""}${m[2]}`.trim();
    const payoff = `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
    if (acceptable(payoff)) return payoff;
  }
  // Mệnh đề sạch của chính claim lõi (claim công thức đã gỡ vế biến),
  // rồi objective/claim verified khác — tất cả qua cổng mệnh đề.
  // Toán tử rời trong claim curated ("'Xanh' = tán xạ ... + thành
  // mạch") đọc thành chữ ("là ... và ...") để mệnh đề lõi qua audit
  // thay vì rơi xuống learningObjective mang title tiếng Anh.
  const verbalizeOperators = (text: string): string =>
    text.replace(/\s=\s/g, " là ").replace(/\s\+\s/g, " và ");
  const clauseCandidates = [
    verbalizeOperators(claimPropositionText(claimText)),
    verbalizeOperators(firstSentence(displaySegment(claimText))),
    firstSentence(brief.learningObjective),
    ...verifiedClaims(brief).map((c) =>
      verbalizeOperators(claimPropositionText(claimDisplayText(c)))),
  ];
  for (const raw of clauseCandidates) {
    const candidate = `${shortenCompleteClause(raw, 14).replace(/[.]$/, "")}.`;
    if (acceptable(candidate)) return candidate;
  }
  // Stat có nhãn đối tượng+đơn vị: dựng mệnh đề theo đơn vị thật.
  for (const labeled of labeledNumbers(claimText)) {
    const verb = /K\b|°C/.test(labeled)
      ? "đạt"
      : /%/.test(labeled)
        ? "chiếm"
        : /kg/.test(labeled)
          ? "nặng"
          : null;
    if (!verb) continue;
    const match = labeled.match(/^(.*?)\s+(\d[\d.,]*\s*(?:K|°C|%|kg))$/);
    if (!match) continue;
    const candidate = `${match[1]} ${verb} ${match[2]}.`;
    if (acceptable(candidate)) return candidate;
  }
  return "Xem hình sẽ thấy toàn bộ cơ chế.";
}

/**
 * Payoff mệnh đề trọn suy lại từ TopicBrief cho QA repair: plan cũ mang
 * payoff placeholder/mảnh công thức được sửa bằng đúng đường builder,
 * số liệu vẫn truy về claim lõi đã kiểm chứng.
 */
export function derivePayoffProposition(brief: TopicBrief): string | null {
  const coreClaim = coreClaimOf(brief);
  if (!coreClaim) return null;
  const payoff = displayLabelText(derivePayoff(brief, coreClaim));
  return isPayoffProposition(payoff, claimDisplayText(coreClaim)) ? payoff : null;
}

function deriveLabel(
  brief: TopicBrief,
  coreClaim: TopicBriefClaim
): { text: string; claimId: string } | null {
  const f = fold(coreClaim.text);
  if (f.includes("mot nua") && (f.includes("doan") || f.includes("loai"))) {
    return { text: "Mỗi lần đoán, loại một nửa", claimId: coreClaim.claimId };
  }
  const second = verifiedClaims(brief).find(
    (c) => c.mustShowOnScreen && c.claimId !== coreClaim.claimId
  );
  if (second) {
    const label = shorten(firstSentence(displaySegment(claimDisplayText(second))), 7);
    // Label là chữ thật trên hình: chưa Việt hóa thì bỏ label, không chặn
    // job. claimId phải là claim sinh ra label (không phải claim lõi) để
    // validator truy vết số đúng nguồn.
    return auditOnScreenText(label, brief.language).length === 0
      ? { text: label, claimId: second.claimId }
      : null;
  }
  return null;
}

function deriveCommentPrompt(brief: TopicBrief, coreClaim: TopicBriefClaim): string {
  // Cặp số kiểu log2: nhân đôi dữ kiện, hỏi lại — đáp án suy ra được từ payoff.
  const nums = numbersIn(brief.rawTopic).map(Number).filter((n) => Number.isFinite(n));
  if (nums.length >= 2) {
    const [big, small] = [Math.max(...nums), Math.min(...nums)];
    if (big >= 1000 && small >= 2 && Math.abs(Math.log2(big) - small) <= 1.5) {
      return `${formatViNumber(big * 2)} số thì mấy lần? Comment đáp án nhé`;
    }
  }
  if (brief.intent === "myth_bust") return "Bạn từng tin điều ngược lại không?";
  if (brief.intent === "compare") return "Bạn chọn phía nào? Comment lý do nhé";
  if (brief.intent === "quiz") return "Đáp án của bạn là gì? Comment nhé";
  if (brief.misconceptions[0]) {
    // Never quote the misconception verbatim on screen: truncated false
    // claims ("SHA-256 is encryption and can be...") read as assertions and
    // trip semantic quality gates. Ask about it without restating it.
    return "Bạn từng tin điều ngược lại không? Comment nhé";
  }
  void coreClaim;
  return "Ví dụ nào bạn muốn xem tiếp theo?";
}

/**
 * Số trên màn hình phải kèm đối tượng + đơn vị + mốc thời gian đúng claim:
 * "Đô la 56,70% · 2026Q2", "Euro 20,60%", không số trần ghép sai ngữ cảnh
 * (lỗi live: "Giảm từ 57,18%" rồi "Chiếm 20,60%" không rõ của ai).
 */
export function labeledNumbers(claimText: string): string[] {
  // Nhãn stat tiếng người + số vi-VN: "Kênh plasma sét 30.000 K",
  // "Quang cầu Mặt Trời 5.772 K" — không t_sét, không 30000,000/5,772.
  const text = humanizeVariableLabels(String(claimText || ""));
  const out: string[] = [];
  // Stat lũy thừa mười có nhãn đối tượng trọn: "Nguyên tử trong cơ thể
  // 7×10²⁷", "Hằng số Avogadro 6,022×10²³" — không badge số trần
  // "6.022" thiếu đơn vị/nhãn (frame thật job Avogadro).
  for (const stat of exponentStatsIn(text)) {
    const folded = fold(text);
    const label = /avogadro|mol/.test(folded) && stat.exponent <= 24
      ? `Hằng số Avogadro ${stat.expr}`
      : /co the|nguoi|atom|nguyen tu/.test(folded)
        ? `Nguyên tử trong cơ thể ${stat.expr}`
        : `Bậc độ lớn ${stat.expr}`;
    if (!out.includes(label)) out.push(label);
  }
  const entities = [
    "nhiệt độ kênh sét", "nhiệt độ kênh plasma sét", "kênh plasma sét",
    "kênh sét", "tia sét", "quang cầu mặt trời", "quang cầu", "mặt trời",
    "nhiệt độ quang cầu", "đô la", "euro", "vàng", "dự trữ ngoại hối",
    "tỷ trọng đô la", "ngân hàng trung ương", "mật độ băng", "mật độ nước",
    "cơ thể người", "khối lượng cơ thể", "hằng số avogadro", "số avogadro",
    "phân tử nước", "khối lượng mol", "nước", "người",
    "khoảng tìm kiếm", "số ứng viên",
  ];
  for (const m of text.matchAll(/(\d[\d.,]*\s*(?:%|K\b|°C|điểm phần trăm|tấn|tỷ|triệu|nghìn tỷ|g\/cm³|g\/cm3|kg|g\/mol)?)/g)) {
    const rawNum = m[1]!.trim();
    if (!/%|K\b|°C|điểm|tấn|tỷ|triệu|g\/cm|kg|g\/mol/.test(rawNum) && !/\d[.,]\d/.test(rawNum)) continue;
    const before = text.slice(Math.max(0, m.index! - 80), m.index!).toLowerCase();
    const after = text.slice(m.index! + rawNum.length, m.index! + rawNum.length + 64);
    // Hệ số/cơ số lũy thừa đã có nhãn trọn ở trên; không sinh thêm
    // nhãn "6.022" trần sai thang/thiếu đơn vị.
    if (/^\s*[×x]\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(after) || /[×x]\s*$/.test(before)) continue;
    const num = formatViNumberText(rawNum);
    const entity = entities
      .filter((e) => before.includes(e))
      // Đơn vị khối lượng không neo hằng số Avogadro ("Số avogadro
      // 70 kg" sai đối tượng): entity phải hợp đơn vị của số.
      .filter((e) => !(/kg|g\/mol/.test(rawNum) && /avogadro/.test(e)))
      .sort((a, b) =>
        (before.lastIndexOf(b) + b.length) - (before.lastIndexOf(a) + a.length) ||
        b.length - a.length)[0];
    const when = after.match(/ở\s+(\d{4}Q\d|\d{4})/)?.[1] ?? before.match(/(\d{4}Q\d|năm\s+\d{4})/)?.[1];
    const entityLabel = entity
      ? entity.replace(/mặt trời/g, "Mặt Trời")
      : null;
    const label = [
      entityLabel ? entityLabel.charAt(0).toUpperCase() + entityLabel.slice(1) : null,
      num,
      when ? `· ${when}` : null,
    ].filter(Boolean).join(" ");
    // Nhãn stat phải có đối tượng hoặc đơn vị: số trần "6,022" không
    // thành badge/nhãn (thiếu đơn vị, không biết của cái gì). Riêng "%"
    // không phải đối tượng: "1%"/"99%" trần (claim Bayes: tỉ lệ mắc/độ
    // nhạy không neo được entity tiếng Việt) là số thuần theo đúng
    // isPureNumberText mà validator milestone dùng — builder phát ra
    // thì plan tự chết DESIGN_PLAN_BLOCKED. Chỉ nhãn có chữ đối tượng
    // ("Đô la 56,70%") mới qua.
    const hasEntityOrUnit = Boolean(entityLabel) ||
      /%|K\b|°C|điểm|tấn|tỷ|triệu|g\/cm|kg|g\/mol/.test(rawNum);
    if (label && hasEntityOrUnit && !isPureNumberText(label) &&
        !out.includes(label) &&
        !isRawVariableLabel(label) && !isGenericMechanismLabel(label)) out.push(label);
    if (out.length >= 3) break;
  }
  return out;
}

/**
 * Cụm ghép tiếng Việt không bao giờ bị cắt ngang khi chunk caption
 * (job sét vòng 3: "Ngột tạo sóng xung" / "Kích đó là tiếng sấm" do cắt
 * "đột ngột" và "sóng xung kích"). Chunker coi mỗi cụm là một đơn vị.
 */
const CAPTION_COMPOUNDS = [
  "sóng xung kích", "kênh plasma sét", "quang cầu mặt trời",
  "không khí bị ion hóa", "dòng điện cực mạnh", "nhiệt độ kênh sét",
  "đột ngột", "xung kích", "ion hóa", "không khí", "kênh plasma",
  "plasma sét", "quang cầu", "mặt trời", "tiếng sấm", "dòng điện",
  "nhiệt độ", "áp suất", "năng lượng", "chuyển động", "biến đổi",
  "cơ chế", "hiện tượng", "liên kết", "phân tử", "mật độ", "trọng lực",
  "đối lưu", "bay hơi", "kết tinh", "đóng băng", "mặt nước", "lớp băng",
  "đáy hồ", "trực giác", "phóng điện", "giãn nở", "khoảng trống",
  "mạng liên kết", "tinh thể", "cách nhiệt", "phân tầng",
  "nguyên nhân", "kết luận", "đối tượng", "điều kiện", "trường hợp",
  "ứng dụng", "giới hạn", "kiểm chứng", "quy mô", "khoảnh khắc",
  "trực tiếp", "quyết định", "nhân quả", "hiểu lầm", "con số",
  "trạng thái", "bề mặt", "thể tích", "khối lượng", "vận tốc",
  "gia tốc", "tần số", "bước sóng", "ánh sáng", "âm thanh",
  // Ca dơi/π: cụm ghép thường bị cắt ngang khi chunk cap 5 từ.
  "bổ sung", "hoạt động", "vật thể", "sinh học", "siêu âm", "thị giác",
  "bóng tối", "định hướng", "khoảng cách", "hình dạng", "hoàn toàn",
  "hầu hết", "quá trình", "kết quả", "khả năng", "đặc biệt",
  "thông thường", "thực tế", "sự thật", "chứng minh", "đa giác",
  "nội tiếp", "ngoại tiếp", "đường tròn", "hằng số", "ban đêm",
  "điện trường", "xoay chiều", "lưỡng cực", "dao động", "vi sóng",
  "bức xạ", "ma sát", "liên tục", "dội lại", "vật cản", "con mồi",
  "phát sóng", "thành ngữ", "bắt đầu", "cụ thể", "giả định",
  "tình huống", "dự đoán", "đối chiếu", "làm rõ", "bay đêm",
  "phần trăm", "điểm phần trăm", "quỹ đạo", "mặt đất", "hấp dẫn",
  "rơi tự do", "thang máy", "mặt trăng", "trái đất", "trạm iss",
  // Họ Avogadro/số lớn: không tách "nguyên | tử", "cơ | thể".
  "nguyên tử", "cơ thể", "cơ thể người", "phân tử nước", "số avogadro",
  "hằng số avogadro", "khối lượng mol", "bậc độ lớn", "lũy thừa mười",
  "trao đổi khí", "ăn uống", "hằng số", "số mol", "số hạt",
];
const CAPTION_FRAGMENT_STARTERS = new Set([
  "ngot", "kich", "hoa", "troi", "dot", "giac",
]);

/** Chunk caption bắt đầu bằng mảnh từ ghép (ngột/kích/hóa...) là vỡ cụm. */
export function isCaptionChunkFragment(chunk: string): boolean {
  const first = String(chunk || "").trim().split(/\s+/)[0] ?? "";
  return wordInSet(
    first.replace(/[?.!,;:]+$/, ""),
    new Set(["ngột", "kích", "hóa", "trời", "đốt", "giác", "tử"]),
    CAPTION_FRAGMENT_STARTERS
  );
}

/**
 * Caption karaoke cắt theo cụm nghĩa: bảo vệ từ ghép, cắt tại biên mệnh
 * đề, cụm tối đa 5 từ (cap karaoke), không chunk bắt đầu mảnh từ,
 * dedupe chunk lặp liên tiếp. Số trong caption chuẩn vi-VN, tên biến
 * thành tiếng người.
 */
export function chunkCaption(text: string): string[] {
  // Gạch ngang dài là biên mệnh đề, không mở đầu chunk caption
  // ("... (header)) — The block header..." -> "..., The block...").
  const clean = formatViNumberText(sanitizeOnScreenText(text))
    .replace(/\s+[—–]\s+/g, ", ")
    .replace(/^[—–-]\s*/, "");
  if (!clean) return [];
  const rawWords = clean.split(/\s+/).filter(Boolean);
  // Gom từ ghép thành đơn vị không cắt được.
  interface Unit { text: string; wordCount: number; clauseEnd: boolean }
  const units: Unit[] = [];
  const stripPunct = (w: string) => w.replace(/[?.!,;:]+$/, "");
  for (let i = 0; i < rawWords.length;) {
    let matched = 0;
    for (let len = Math.min(4, rawWords.length - i); len >= 2; len--) {
      const cand = rawWords.slice(i, i + len).map(stripPunct).join(" ").toLowerCase();
      if (CAPTION_COMPOUNDS.includes(cand)) { matched = len; break; }
    }
    // Số + đơn vị là một đơn vị không cắt: "1,000 g/cm³", "30.000 K",
    // "5 phần trăm", "5 điểm phần trăm", "20 độ C".
    const nextWords = rawWords.slice(i + 1, i + 4).map(stripPunct);
    const numberUnit = matched || !/\d/.test(rawWords[i]!)
      ? 0
      : /^điểm$/i.test(nextWords[0] ?? "") &&
          /^phần$/i.test(nextWords[1] ?? "") && /^trăm$/i.test(nextWords[2] ?? "")
        ? 4
        : /^phần$/i.test(nextWords[0] ?? "") && /^trăm$/i.test(nextWords[1] ?? "")
          ? 3
          : /^độ$/i.test(nextWords[0] ?? "") && /^[CF]$/i.test(nextWords[1] ?? "")
            ? 3
            : i + 1 < rawWords.length &&
                /^(K|°C|g\/cm³|g\/cm3|kg\/m³|%|GHz|eV|km\/h|km|cm|mm|kg|m|giây|phút|lần|bước|cạnh|năm|ngày|tấn|tỷ|triệu|nghìn)[?.!,;:]*$/i
                  .test(rawWords[i + 1]!)
              ? 2
              : 0;
    const take = matched || numberUnit || 1;
    const slice = rawWords.slice(i, i + take);
    units.push({
      text: slice.join(" "),
      wordCount: take,
      clauseEnd: /[,;:.!?]$/.test(slice[slice.length - 1]!),
    });
    i += take;
  }
  // Chia chunk bằng quy hoạch động trên đơn vị từ ghép: cap karaoke
  // cứng 5 từ/chunk (validator cho 8 nhưng nhịp karaoke π là 2-5),
  // <=52 ký tự, ưu tiên cụm 3-5 từ, cắt tại biên mệnh đề, không kết
  // thúc bằng từ treo (là/và/của/trong/bằng...), không mở đầu bằng
  // mảnh từ ghép. Greedy cũ gộp phần còn lại <=2 từ thành chunk 8 từ
  // rồi chuyển từ treo sang chunk sau thành 9 từ (ca dơi) — DP cân
  // bằng toàn câu nên không cần merge/repair phá cap.
  const MAX_CHUNK_WORDS = 5;
  const DANGLING_CHUNK_END = new Set([
    "là", "và", "của", "trong", "khi", "để", "với", "cho", "từ", "đến",
    "theo", "bằng", "qua", "nhưng", "nên", "vì", "mà", "thì", "ở", "tại",
    "hơn", "nhất", "cũng", "đã", "sẽ", "đang", "bị", "được",
  ]);
  const chunkText = (from: number, to: number) =>
    units.slice(from, to).map((u) => u.text).join(" ");
  const chunkCost = (from: number, to: number): number => {
    const wordsInChunk = units.slice(from, to).reduce((n, u) => n + u.wordCount, 0);
    const text = chunkText(from, to);
    const isLast = to === units.length;
    const isOnly = from === 0 && isLast;
    if (!isOnly && wordsInChunk > MAX_CHUNK_WORDS) return Infinity;
    if (!isOnly && text.length > 52) return Infinity;
    let cost = Math.abs(wordsInChunk - 4) * 2;
    if (!isOnly && wordsInChunk === 1) cost += 100;
    if (!isOnly && wordsInChunk === 2) cost += 25;
    const lastUnit = units[to - 1]!;
    const lastWord = lastUnit.text.split(/\s+/).pop()!
      .replace(/[?.!,;:]+$/, "").toLowerCase();
    if (!isLast && DANGLING_CHUNK_END.has(lastWord) && !lastUnit.clauseEnd) {
      cost += 60;
    }
    if (lastUnit.clauseEnd && !isLast) cost -= 10;
    if (from > 0 && isCaptionChunkFragment(text)) cost += 100;
    // Chunk nối tiếp mở đầu bằng liên từ treo là nhịp đọc được nhưng
    // kém hơn cắt trước mệnh đề; phạt nhẹ để DP tránh khi có lựa chọn.
    const firstWord = units[from]!.text.split(/\s+/)[0]!
      .replace(/[?.!,;:]+$/, "").toLowerCase();
    if (from > 0 && ["và", "nhưng", "mà", "thì", "nên", "rồi"].includes(firstWord)) {
      cost += 6;
    }
    return cost;
  };
  // dp[i] = chi phí tối thiểu chunk units[i..]; next[i] = biên cắt.
  const dp = new Array<number>(units.length + 1).fill(Infinity);
  const next = new Array<number>(units.length + 1).fill(units.length);
  dp[units.length] = 0;
  for (let i = units.length - 1; i >= 0; i--) {
    let wordsSoFar = 0;
    for (let j = i + 1; j <= units.length; j++) {
      wordsSoFar += units[j - 1]!.wordCount;
      if (wordsSoFar > MAX_CHUNK_WORDS && !(i === 0 && j === units.length)) break;
      const cost = chunkCost(i, j) + dp[j]!;
      if (cost < dp[i]!) {
        dp[i] = cost;
        next[i] = j;
      }
    }
    // Đơn vị đơn lẻ dài hơn cap (cụm ghép >5 từ, hiện không có trong
    // registry) vẫn phải ra chunk thay vì mất chữ.
    if (!Number.isFinite(dp[i]!)) {
      dp[i] = 1000 + dp[i + 1]!;
      next[i] = i + 1;
    }
  }
  const chunks: string[] = [];
  for (let i = 0; i < units.length;) {
    const j = Math.max(i + 1, next[i]!);
    chunks.push(chunkText(i, j));
    i = j;
  }
  // Dedupe chunk lặp liên tiếp (so khớp không dấu/hoa thường).
  const deduped: string[] = [];
  for (const chunk of chunks) {
    const key = fold(chunk).replace(/\s+/g, " ").trim();
    if (deduped.length && fold(deduped[deduped.length - 1]!).replace(/\s+/g, " ").trim() === key) {
      continue;
    }
    deduped.push(chunk.charAt(0).toUpperCase() + chunk.slice(1));
  }
  return deduped;
}

/**
 * Mốc số/năm đáng nhớ từ claim verified: năm, số + đơn vị, hoặc số thập
 * phân đặc trưng (π ≈ 3,1416). Chỉ lấy số thật trong claim — validator
 * truy vết lại, số bịa không qua được.
 */
function deriveMilestones(
  brief: TopicBrief,
  duration: number,
  labelCue: M89TextOverlayCue | null,
  payoffGate?: { payoffStartSec: number; payoffNumbers: ReadonlySet<string> }
): Array<{ text: string; claimId: string; atSec: number; durationSec: number }> {
  const found: Array<{ text: string; claimId: string }> = [];
  const seen = new Set<string>();
  const pattern =
    /(\d[\d.,]*\s*(?:K\b|°C|cạnh|năm|lần|bước|giây|ngày|%|GHz|eV|km\/h|chữ số|phần trăm))|(năm\s+\d{3,4})|(\d+[.,]\d{2}(?!\d)|\d+[.,]\d{4,})/gi;
  for (const claim of verifiedClaims(brief)) {
    const text = claimDisplayText(claim);
    for (const labeled of labeledNumbers(text)) {
      const key = labeled.toLowerCase();
      // Cùng cổng với validator milestone/overlay (MILESTONE_WITHOUT_UNIT):
      // badge số trần "1%" hay nhãn generic không thành milestone, kẻo
      // builder tự sinh plan bị validator chặn (regression Bayes vòng 4).
      if (seen.has(key) || words(labeled).length > 6 ||
          isPureNumberText(labeled) || isGenericMechanismLabel(labeled)) continue;
      seen.add(key);
      found.push({ text: labeled, claimId: claim.claimId });
      if (found.length >= 2) break;
    }
    if (found.length >= 2) break;
    for (const m of text.matchAll(pattern)) {
      const milestone = displayLabelText(m[0]).replace(/\s+/g, " ").trim();
      const key = milestone.toLowerCase();
      // Badge/milestone phải có đơn vị hoặc nhãn đối tượng trọn: số
      // trần thập phân ("6.022" hệ số Avogadro) không thành badge.
      if (!milestone || seen.has(key) || words(milestone).length > 4 ||
          !/[A-Za-zÀ-ỹ%]/.test(milestone) || isPureNumberText(milestone)) continue;
      seen.add(key);
      found.push({ text: milestone, claimId: claim.claimId });
      if (found.length >= 2) break;
    }
    if (found.length >= 2) break;
  }
  // Rải mốc trong thân bài, tránh chồng label cue; mỗi mốc 2s. Mốc chứa
  // số payoff (stat/evidence của đáp án) bị gate tới sau payoffStart —
  // không lộ "30.000 K vs 5.772 K gấp 5 lần" ngay frame đầu (job sét).
  const out: Array<{ text: string; claimId: string; atSec: number; durationSec: number }> = [];
  let cursor = 3.5;
  let gatedCursor = payoffGate?.payoffStartSec ?? 3.5;
  for (const item of found) {
    const isPayoffStat = payoffGate !== undefined &&
      numbersIn(item.text).some((n) => payoffGate.payoffNumbers.has(n));
    let at = isPayoffStat ? gatedCursor : cursor;
    if (!isPayoffStat && labelCue && at < labelCue.toSec && at + 2 > labelCue.fromSec) {
      at = round2(labelCue.toSec + 0.5);
    }
    if (at + 2 > duration - 1) break;
    if (!isPayoffStat && at + 2 > duration - 7) break;
    out.push({ ...item, atSec: round2(at), durationSec: 2 });
    if (isPayoffStat) gatedCursor = at + 2.5;
    else cursor = at + 4;
  }
  return out.sort((a, b) => a.atSec - b.atSec);
}

const EYE_PATH_SEQUENCE: Array<Omit<DesignPlanEyePath, "rationale">> = [
  { focalZone: "upper_left", focalPoint: { x: 0.22, y: 0.24 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right" },
  { focalZone: "upper_right", focalPoint: { x: 0.78, y: 0.26 }, motionKind: "scan", motionDirection: "right_to_left", captionAnchor: "lower_left" },
  { focalZone: "center_left", focalPoint: { x: 0.20, y: 0.50 }, motionKind: "flow", motionDirection: "left_to_right", captionAnchor: "lower_right" },
  { focalZone: "center_right", focalPoint: { x: 0.80, y: 0.54 }, motionKind: "split_merge", motionDirection: "right_to_left", captionAnchor: "lower_left" },
  { focalZone: "upper_left", focalPoint: { x: 0.26, y: 0.30 }, motionKind: "orbit", motionDirection: "arc", captionAnchor: "lower_right" },
  { focalZone: "lower_right", focalPoint: { x: 0.76, y: 0.64 }, motionKind: "converge", motionDirection: "inward", captionAnchor: "lower_left" },
  { focalZone: "center", focalPoint: { x: 0.50, y: 0.44 }, motionKind: "converge", motionDirection: "inward", captionAnchor: "lower_center" },
  { focalZone: "lower_left", focalPoint: { x: 0.24, y: 0.62 }, motionKind: "sweep", motionDirection: "bottom_to_top", captionAnchor: "lower_right" },
];
function eyePathForScene(
  sceneIndex: number, totalScenes: number,
  representation: DesignPlanRepresentation, claimText: string
): DesignPlanEyePath {
  // Payoff (scene áp chót khi >=3) hội tụ về trung tâm: mắt đi khắp khung
  // theo cơ chế rồi chốt ở kết quả; scene cuối lệch trái để loop về đầu.
  const isPayoff = totalScenes >= 5 && sceneIndex === totalScenes - 2;
  const isLast = totalScenes >= 3 && sceneIndex === totalScenes - 1;
  const base = isPayoff
    ? EYE_PATH_SEQUENCE[6]!
    : isLast
      ? EYE_PATH_SEQUENCE[7]!
      : EYE_PATH_SEQUENCE[sceneIndex % 6]!;
  const motionKind: EyeMotionKind =
    representation === "algorithm_board"
      ? (sceneIndex % 3 === 0 ? "narrow" : sceneIndex % 3 === 1 ? "split_merge" : "scan")
      : representation === "domain_simulation"
        ? (sceneIndex % 2 === 0 ? "flow" : "sweep")
        : base.motionKind;
  return {
    ...base,
    focalPoint: { ...base.focalPoint },
    motionKind,
    rationale: `Mắt bám ${motionKind} tại ${base.focalZone} theo claim: ${shorten(firstSentence(claimText), 10)}`,
  };
}
export function eyePathTravel(scenes: Array<{ eyePath?: DesignPlanEyePath }>): number {
  let travel = 0;
  for (let i = 1; i < scenes.length; i++) {
    const a = scenes[i - 1]?.eyePath?.focalPoint, b = scenes[i]?.eyePath?.focalPoint;
    if (a && b) travel += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return Number(travel.toFixed(3));
}


/**
 * Cơ chế visual của scene từ claim của chính scene (chữ phải sát visual,
 * Abigail 2026-12-18): so sánh hai trạng thái khi claim có cặp đối lập,
 * quá trình vật lý/khoa học khi claim nêu cơ chế, còn lại board chữ/số
 * đúng plan — cấm hình generic không liên quan tới chữ đang hiện.
 */
const CONTRAST_PAIRS: Array<[RegExp, string, string]> = [
  // Element đối lập là cụm danh từ trọn, không mảnh một từ động/trạng từ.
  [/nóng.*lạnh|lạnh.*nóng|ấm.*lạnh/i, "cốc nóng", "cốc lạnh"],
  [/trước.*sau|sau.*trước/i, "trạng thái trước", "trạng thái sau"],
  [/tăng.*giảm|giảm.*tăng/i, "mức tăng", "mức giảm"],
  [/nhanh.*chậm|chậm.*nhanh/i, "chuyển động nhanh", "chuyển động chậm"],
  [/đúng.*sai|sai.*đúng/i, "đáp án đúng", "đáp án sai"],
  [/lớn.*nhỏ|nhỏ.*lớn/i, "kích thước lớn", "kích thước nhỏ"],
  [/mở.*đóng|đóng.*mở|đậy kín/i, "nắp mở", "nắp đậy kín"],
];
const PROCESS_KEYWORDS: Array<[RegExp, string, string]> = [
  [/sóng xung kích|tiếng sấm/i, "sóng xung kích", "sóng xung kích lan ra và yếu dần thành tiếng sấm"],
  [/ion hóa không khí|không khí[^.]{0,24}ion hóa|ion hóa quanh/i, "không khí bị ion hóa", "không khí bị ion hóa và giãn nở đột ngột"],
  [/plasma/i, "kênh plasma sét", "kênh plasma sét nóng lên trong khoảnh khắc phóng điện"],
  [/quang cầu/i, "quang cầu Mặt Trời", "quang cầu Mặt Trời nóng đều trên bề mặt"],
  [/dòng điện cực mạnh|dòng điện/i, "dòng điện cực mạnh", "dòng điện cực mạnh chạy qua không khí"],
  [/bay hơi|bốc hơi/i, "mặt thoáng", "hơi bay lên, mực nước giảm"],
  [/đối lưu/i, "dòng đối lưu", "đối lưu đưa nước nóng lên mặt thoáng"],
  [/siêu lạnh/i, "cốc lạnh", "dưới 0°C chưa kết tinh"],
  [/đậy kín|kín nắp|khuấy đều/i, "nắp kín", "chặn bay hơi, lạnh đóng trước"],
  [/kết tinh|đóng băng|đông/i, "mặt nước", "tinh thể băng lan dần"],
  [/hấp thụ|quang hợp/i, "lá cây", "ánh sáng được hấp thụ"],
  [/phản ứng|oxy hóa/i, "chất phản ứng", "biến đổi thành sản phẩm"],
  [/truyền nhiệt|dẫn nhiệt|tỏa nhiệt/i, "bề mặt tiếp xúc", "nhiệt truyền qua bề mặt"],
  [/áp suất/i, "cột áp suất", "áp suất thay đổi theo trạng thái"],
  [/sóng|dao động/i, "nguồn sóng", "sóng lan ra môi trường"],
  [/điện áp|mạch điện/i, "mạch điện", "dòng điện chạy qua mạch"],
  [/lực|gia tốc|trọng lực/i, "vật thể", "lực làm vật đổi chuyển động"],
];

/**
 * Họ vật lý tổng quát (vòng 2): nhận diện từ claim/objective của scene.
 * Thứ tự ưu tiên: lớp phân tầng > mạng phân tử > nổi/chìm — claim lớp hồ
 * có chữ "nổi", claim mạng H-bond có chữ "mật độ", không được nuốt nhau.
 * Process có biến thể theo sceneIndex để mechanism không giống hệt qua
 * nhiều scene claim/objective khác (QA VISUAL_REPEATED_ACROSS_CLAIMS).
 */
interface PhysicsFamily {
  primitive: SceneMechanismPrimitive;
  pattern: RegExp;
  elements: (text: string) => string[];
  processes: string[];
}
const PHYSICS_FAMILIES: PhysicsFamily[] = [
  {
    // Sét/plasma (vòng 3, job "Sét nóng hơn Mặt Trời?"): element là cụm
    // danh từ trọn theo đúng đối tượng claim nhắc tới, process xoay theo
    // scene để mechanism không giống hệt qua nhiều scene.
    primitive: "process_flow",
    pattern: /tia sét|kênh plasma|plasma sét|quang cầu|sóng xung kích|tiếng sấm|ion hóa không khí|sét[^.]{0,60}(nóng|nhiệt độ|plasma)/i,
    elements: (text) => {
      const candidates: Array<[RegExp, string]> = [
        [/kênh plasma|plasma sét|tia sét|sét/i, "kênh plasma sét"],
        [/quang cầu|mặt trời/i, "quang cầu Mặt Trời"],
        [/ion hóa|không khí/i, "không khí bị ion hóa"],
        [/dòng điện/i, "dòng điện cực mạnh"],
        [/sóng xung kích/i, "sóng xung kích"],
        [/tiếng sấm|sấm/i, "tiếng sấm"],
      ];
      const picked = candidates.filter(([re]) => re.test(text)).map(([, el]) => el);
      // Kênh plasma sét là vật thể trung tâm của họ này: luôn có mặt để
      // graph/nhãn neo đúng phần tử đang vẽ, kể cả scene sóng/tiếng sấm.
      if (!picked.includes("kênh plasma sét")) picked.unshift("kênh plasma sét");
      for (const fallback of ["không khí bị ion hóa", "sóng xung kích"]) {
        if (picked.length >= 3) break;
        if (!picked.includes(fallback)) picked.push(fallback);
      }
      return picked.slice(0, 4);
    },
    processes: [
      "dòng điện cực mạnh ion hóa không khí, tạo kênh plasma sét nóng lên đột ngột",
      "kênh plasma sét nóng hơn quang cầu Mặt Trời trong khoảnh khắc phóng điện",
      "không khí bị ion hóa giãn nở đột ngột quanh kênh plasma sét",
      "sóng xung kích lan ra từ kênh plasma sét và yếu dần thành tiếng sấm",
      "nhiệt độ kênh plasma sét tăng vọt khi dòng điện cực mạnh chạy qua không khí",
      "quang cầu Mặt Trời nóng đều, còn kênh plasma sét nóng tập trung trong chớp mắt",
      "không khí quanh kênh plasma sét bị nén rồi giãn ra thành sóng xung kích",
      "tiếng sấm là sóng xung kích yếu dần khi lan xa khỏi kênh plasma sét",
    ],
  },
  {
    primitive: "stratified_layers",
    pattern: /cách nhiệt|phân tầng|đáy hồ|lớp băng[^.]{0,40}(mặt|trên)|nước dưới[^.]{0,30}lớp băng|4\s*°?\s*c[^.]{0,30}đáy|đáy[^.]{0,30}4\s*°?\s*c/i,
    elements: () => ["lớp băng trên mặt hồ", "nước dưới lớp băng", "đáy hồ"],
    processes: [
      "lớp băng trên mặt cách nhiệt, nước dưới lớp băng giữ ấm hơn",
      "nước ở 4°C nặng nhất chìm xuống đáy hồ, đáy hồ không đóng băng",
      "các lớp nước phân tầng theo nhiệt độ, lớp mặt đóng băng trước",
      "lớp băng mặt ngăn nhiệt thoát ra, sinh vật dưới đáy hồ còn nước lỏng",
      "nhiệt độ giảm dần từ đáy hồ lên lớp băng trên mặt",
      "nước lạnh nhẹ hơn ở sát lớp băng, nước ấm hơn nằm sâu bên dưới",
      "lớp băng mặt dày lên chậm vì nước dưới lớp băng còn giữ nhiệt",
      "đáy hồ giữ nước lỏng suốt mùa lạnh nhờ lớp băng cách nhiệt phía trên",
    ],
  },
  {
    primitive: "molecular_lattice",
    pattern: /mạng[^.]{0,30}(liên kết|h-bond|hydro|tinh thể)|liên kết hydro|h-bond|phân tử nước|cấu trúc mở|khoảng trống[^.]{0,30}mạng/i,
    elements: (text) =>
      /nước|băng/i.test(text)
        ? ["mạng liên kết hydro", "phân tử nước", "khoảng trống trong mạng"]
        : ["mạng liên kết phân tử", "phân tử", "khoảng trống trong mạng"],
    processes: [
      "mạng liên kết hydro giữ các phân tử nước xa nhau, tạo khoảng trống",
      "khi đông, phân tử nước sắp xếp thành cấu trúc mở nhiều khoảng trống",
      "khoảng trống trong mạng làm thể tích tăng, mật độ giảm",
      "liên kết hydro cố định vị trí phân tử nước trong mạng tinh thể",
      "mạng tinh thể mở chiếm thể tích lớn hơn nước lỏng cùng khối lượng",
      "phân tử nước bị giữ ở khoảng cách xa nhau trong mạng liên kết",
      "khoảng trống giữa các phân tử nước làm băng nhẹ hơn nước lỏng",
      "cấu trúc mạng liên kết hydro không sụp xuống khi nước đóng băng",
    ],
  },
  {
    primitive: "buoyancy_density",
    pattern: /nổi|chìm|mật độ|khối lượng riêng|lực đẩy|ác-si-mét|archimedes|ρ/i,
    elements: (text) =>
      /băng/i.test(text)
        ? ["cục băng", "mặt nước", "nước lỏng"]
        : ["vật thể", "mặt chất lỏng", "chất lỏng"],
    processes: [
      "vật nổi với phần chìm dưới mặt chất lỏng, phần còn lại ở trên mặt",
      "mật độ vật nhỏ hơn mật độ chất lỏng nên lực đẩy giữ vật ở mặt chất lỏng",
      "trọng lượng vật cân bằng với lực đẩy của phần chất lỏng bị chiếm chỗ",
      "mực mặt chất lỏng cắt qua vật tại vị trí cân bằng nổi",
      "phần chìm của vật chiếm chỗ chất lỏng và nhận lực đẩy hướng lên",
      "vật nhẹ hơn chất lỏng cùng thể tích nên không chìm xuống đáy",
      "lực đẩy tăng theo phần thể tích chìm tới khi cân bằng trọng lượng",
      "vật dừng ở mặt chất lỏng thay vì chìm hẳn xuống dưới",
    ],
  },
];

const NOUN_STOPWORDS = new Set([
  "la", "cua", "va", "trong", "khi", "duoc", "mot", "cac", "nay", "do",
  "cho", "voi", "tu", "den", "theo", "bang", "qua", "hon", "nhat", "cung",
  "da", "se", "bi", "o", "tai", "ve", "nhu", "neu", "thi", "ma", "nen",
  "vi", "hay", "hoac", "khong", "co", "can", "phai", "moi", "sau", "truoc",
  "tren", "duoi", "giua", "quanh", "vao", "ra", "len", "xuong", "lai",
  "rat", "nhieu", "it", "thanh", "giup", "nhung", "de",
  "lam", "gay", "tao", "chua", "gom", "nam", "dung", "quay", "tang",
  "giam", "doi", "thay", "bien", "chuyen", "dich", "phat", "thu", "hap",
  "truyen", "sinh", "xay", "keo", "day", "giu", "mang", "dua",
  "chi", "con", "van", "dang", "tung", "deu", "cang", "khoang", "gan",
  "xa", "moi", "cu", "khac", "giong", "thuong", "luon", "dau", "cuoi",
  "ben", "phia", "huong",
  // Động từ/mảnh ghép làm vỡ cụm danh từ (job sét: đốt/đạt/nhìn/trực giác;
  // enzyme: "tiêu hao" là động từ, không phải element vật thể/khái niệm).
  "dot", "dat", "nhin", "khien", "truc", "giac", "ngot", "kich",
  "tieu", "hao",
  // Job Avogadro: "uống liên tục", "lớn phụ thuộc", "ước lượng bậc"
  // là mảnh động/trạng từ, không phải element.
  "uong", "tho", "hit", "nuot", "phu", "thuoc", "uoc", "luong",
  "lien", "tuc", "hook", "gia", "tri", "phan", "lon",
  "the", "is", "are", "of", "and", "or", "to", "in", "on", "for", "with",
  "a", "an", "that", "this", "from", "through", "without", "into",
]);

/** Cụm danh từ trọn đã biết: quét trước, thắng mọi cách cắt run generic. */
const KNOWN_NOUN_PHRASES = [
  // Họ Avogadro/số lớn: element thật, không mảnh "ước lượng bậc",
  // "uống liên tục", "lớn phụ thuộc", "hook số".
  "nguyên tử trong cơ thể", "hằng số Avogadro", "số Avogadro",
  "thang lũy thừa mười", "khối lượng cơ thể", "cơ thể người",
  "phân tử nước", "khối lượng mol", "bậc độ lớn", "số hạt nguyên tử",
  "nguyên tử hydro", "nguyên tử oxy", "nguyên tử carbon",
  "nguyên tử nitơ", "số mol", "trao đổi khí",
  "nhiệt độ kênh plasma sét", "kênh plasma sét", "quang cầu Mặt Trời",
  "không khí bị ion hóa", "dòng điện cực mạnh", "nhiệt độ kênh sét",
  "nhiệt độ quang cầu", "sóng xung kích", "chênh lệch nhiệt độ",
  "mạng liên kết hydro", "lớp băng trên mặt hồ", "nước dưới lớp băng",
  "khoảng trống trong mạng", "kênh plasma", "quang cầu", "Mặt Trời",
  "Trái Đất", "tiếng sấm", "dòng điện", "không khí", "nhiệt độ",
  "phân tử nước", "mặt nước", "đáy hồ", "lớp băng", "cục băng",
  "nước lỏng", "tia sét", "áp suất", "năng lượng", "trọng lực",
];

/**
 * Đối tượng/khái niệm danh từ rút từ claim cho fallback: cụm danh từ
 * TRỌN (kênh plasma sét, quang cầu Mặt Trời, dòng điện cực mạnh, không
 * khí bị ion hóa), không mảnh một từ động/trạng/liên từ, không cụm bắt
 * đầu nhưng/khi/trong/để/vì/nên. Run generic bị cắt tại động từ/liên
 * từ/số/dấu câu và bị tỉa mép mảnh; run dài không bị chặt 4 từ tùy tiện
 * thành mảnh cụt như trước (nguồn bệnh job sét).
 */
export function extractClaimNounConcepts(claimText: string, objective = ""): string[] {
  const stripRole = (t: string) => {
    const colon = t.indexOf(": ");
    if (colon > 0 && isGenericRoleLabel(t.slice(0, colon))) return t.slice(colon + 2);
    return t;
  };
  const collect = (raw: string): string[] => {
    const text = stripRole(sanitizeOnScreenText(raw))
      .replace(/\([^)]*\)/g, " ")
      .replace(/[ρ≈≤≥<>]=?/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const phrases: Array<{ text: string; at: number; proper: boolean; known: boolean }> = [];
    const foldedText = fold(text);
    for (const phrase of KNOWN_NOUN_PHRASES) {
      const idx = foldedText.indexOf(fold(phrase));
      if (idx >= 0) {
        phrases.push({ text: phrase, at: idx, proper: /[A-ZÀ-Ỹ]/.test(phrase), known: true });
      }
    }
    const tokens = text.split(/\s+/).filter(Boolean);
    const cleanTok = (tok: string) => tok.replace(/[?.!,;:"“”'()[\]]/g, "");
    const isContent = (tok: string): boolean => {
      const clean = cleanTok(tok);
      if (!clean || /\d/.test(clean)) return false;
      if (!/[A-Za-zÀ-ỹ]/.test(clean)) return false;
      const folded = fold(clean).replace(/[^a-z-]/g, "");
      if (folded.length < 2) return false;
      // Từ có dấu trùng dạng không dấu với stopword nhưng là danh từ:
      // cơ (≠ có), mặt (≠ mất), điện (≠ diễn), động (≠ đồng).
      if (["cơ", "mặt", "điện", "động", "hóa", "dòng", "băng", "đất", "trời"].includes(clean.toLowerCase())) return true;
      return !NOUN_STOPWORDS.has(folded);
    };
    let run: string[] = [];
    let runAt = 0;
    const flush = () => {
      // Tỉa mép mảnh: "trời" không đứng đầu cụm (chỉ trong Mặt Trời),
      // tính từ treo ở mép (cực/rất) không mở/đóng cụm danh từ.
      while (run.length && ["troi", "cuc", "rat"].includes(fold(run[0]!))) run.shift();
      while (run.length && ["cuc", "rat", "troi"].includes(fold(run[run.length - 1]!))) run.pop();
      if (run.length >= 2) {
        const cand = run.length <= 4 ? run : run.slice(0, 4);
        const candText = cand.join(" ");
        if (!isMechanismElementFragment(candText)) {
          phrases.push({
            text: candText,
            at: runAt,
            proper: cand.some((w) => /^[A-ZÀ-Ỹ]/.test(w)),
            known: false,
          });
        } else if (run.length > 4) {
          const tail = run.slice(-4).join(" ");
          if (!isMechanismElementFragment(tail)) {
            phrases.push({ text: tail, at: runAt, proper: false, known: false });
          }
        }
      }
      // Một từ đơn generic không bao giờ là element (mảnh); tên riêng
      // một từ cũng bỏ — element phải là cụm trọn hoặc cụm đã biết.
      run = [];
    };
    tokens.forEach((tok, i) => {
      if (isContent(tok)) {
        if (run.length === 0) runAt = i;
        run.push(cleanTok(tok));
        if (/[.;:]$/.test(tok)) flush();
      } else {
        flush();
      }
    });
    flush();
    const valid = phrases.filter((ph) =>
      !isNonPhysicalMechanismElement(ph.text) &&
      !isMechanismElementFragment(ph.text) &&
      (!isTruncatedText(ph.text) || /(nhiệt năng|động năng|thế năng)$/i.test(ph.text)) &&
      words(ph.text).length >= 2);
    // Bỏ cụm bị cụm dài hơn chứa trọn ("kênh plasma" khi đã có
    // "kênh plasma sét"; "Mặt Trời" khi đã có "quang cầu Mặt Trời").
    const deduped = valid.filter((ph, i) =>
      !valid.some((other, j) =>
        j !== i &&
        fold(other.text).includes(fold(ph.text)) &&
        words(other.text).length > words(ph.text).length) &&
      valid.findIndex((o) => fold(o.text) === fold(ph.text)) === i);
    return deduped
      .sort((a, b) =>
        Number(b.known) - Number(a.known) ||
        Number(b.proper) - Number(a.proper) ||
        words(b.text).length - words(a.text).length ||
        a.at - b.at)
      .slice(0, 4)
      .sort((a, b) => a.at - b.at)
      .map((ph) => ph.text.charAt(0).toLowerCase() + ph.text.slice(1));
  };
  const fromClaim = collect(claimText);
  if (fromClaim.length >= 2) return fromClaim;
  const merged = [...fromClaim];
  for (const cand of collect(objective)) {
    if (!merged.some((m) => fold(m) === fold(cand))) merged.push(cand);
    if (merged.length >= 4) break;
  }
  return merged.slice(0, 4);
}

/** Mệnh đề nội dung thật rút từ claim cho process fallback (không meta). */
function claimContentClause(claimText: string, objective: string): string {
  const candidates = [
    claimPropositionText(claimText),
    firstSentence(displaySegment(claimText)),
    firstSentence(stripRoleLabelPrefix(objective)),
  ];
  for (const cand of candidates) {
    let clause = shortenCompleteClause(cand.replace(/[?.!]$/, ""), 12);
    // Cắt đúng trước đơn vị của số ("... nhanh hơn trong không khí
    // khoảng 4" + "lần"): mệnh đề cụt, và khi số payoff bị mask thành
    // "?" trước mốc payoff thì thành "... khoảng ?" bị validator chặn
    // trống/cụt. Nới giới hạn để lấy trọn cụm số + đơn vị, chỉ nhận
    // khi phần thêm đúng là đơn vị (1-2 từ) chứ không kéo mệnh đề sau.
    if (/\d$/.test(clause)) {
      const extended = shortenCompleteClause(cand.replace(/[?.!]$/, ""), 15);
      const added = words(extended).slice(words(clause).length);
      if (
        extended.startsWith(clause) &&
        added.length >= 1 && added.length <= 2 &&
        /^(lần|phần trăm|%|giây|phút|giờ|ngày|năm|kg|km|m|độ|bước)$/i.test(
          added.join(" ").replace(/[?.!,;:]$/, "")
        )
      ) {
        clause = extended;
      }
    }
    if (
      clause && words(clause).length >= 3 && !isMetaText(clause) &&
      !isPureNumberText(clause) && !isTruncatedText(clause) && !/\?/.test(clause) &&
      payoffPropositionIssues(clause).length === 0
    ) {
      const display = formatViNumberText(clause);
      return display.charAt(0).toLowerCase() + display.slice(1);
    }
  }
  const objectiveClause = shortenCompleteClause(
    stripRoleLabelPrefix(objective).replace(/[?.!]$/, ""),
    10
  );
  return objectiveClause
    ? objectiveClause.charAt(0).toLowerCase() + objectiveClause.slice(1)
    : "nội dung của chủ đề được làm rõ dần";
}

/**
 * Họ cơ chế số mũ/Avogadro (vòng 4): claim số hạt khổng lồ (nguyên tử
 * trong cơ thể, hằng số Avogadro, bậc độ lớn a×10^n với n>=12) không
 * rơi xuống ratio_board/structure generic với element "giá trị". Bốn
 * biến thể hình thật luân phiên theo scene + trọng tâm objective:
 * 0 cơ thể + trường nguyên tử + thang lũy thừa, 1 cầu nối mol
 * (khối lượng -> số mol -> hằng số Avogadro -> thang), 2 phân tử
 * nước/nguyên tử thành phần, 3 trao đổi nguyên tử ra/vào cơ thể.
 */
export function exponentMechanismFamily(params: {
  claimText: string;
  objective: string;
  sceneIndex: number;
  variantOffset?: number;
}): { variant: number; elements: string[]; process: string } | null {
  const fullText = `${params.claimText} ${params.objective}`;
  const folded = fold(fullText);
  const stats = exponentStatsIn(params.claimText);
  // Dạng trần "10²⁷–10²⁸" (không hệ số ×) cũng là bậc độ lớn khổng lồ.
  const bareExponent = [...params.claimText.matchAll(/10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)]
    .some((m) => Number([...m[1]!].map((c) => SUPERSCRIPT_DIGITS[c] ?? "").join("")) >= 12);
  const bigExponent = stats.some((s) => s.exponent >= 12) || bareExponent;
  const atomContext = /avogadro|nguyen tu|\batom\b|so mol|hang so avogadro/.test(folded);
  if (!atomContext && !bigExponent) return null;
  // Claim nguyên tử trao đổi trong cơ thể (không số mũ trong chính
  // claim) vẫn thuộc họ này; claim cấu trúc nguyên tử Bohr thì không.
  if (!bigExponent && !/avogadro|so mol/.test(folded) &&
      !(/nguyen tu|\batom\b/.test(folded) && /co the|trao doi/.test(folded))) {
    return null;
  }
  const bodyContext = /co the|nguoi|trao doi|an uong|hop chat huu co/.test(folded) ||
    (/nguyen tu/.test(folded) && /khoi luong/.test(folded));
  const waterContext = /nuoc|h₂o|h2o|hydro|oxy/.test(folded);
  const objectiveFolded = fold(params.objective);
  const claimFolded = fold(params.claimText);
  // Trọng tâm scene quyết định biến thể trực tiếp (objective mol ->
  // cầu nối mol, trao đổi -> dòng nguyên tử, bậc độ lớn/cơ thể ->
  // trường hạt + thang); không trọng tâm rõ thì luân phiên scene.
  // variantOffset (chống lặp graph) dịch biến thể khỏi trọng tâm.
  const focusVariant = /mol|avogadro/.test(objectiveFolded)
    ? 1
    : /trao doi|an uong/.test(objectiveFolded) ||
        (/trao doi|an uong/.test(claimFolded) && !/mol|avogadro/.test(objectiveFolded))
      ? 3
      : /nuoc|hydro|oxy|phan tu/.test(objectiveFolded)
        ? 2
        : /bac do lon|thang luy thua|co the/.test(objectiveFolded)
          ? 0
          : null;
  const offset = Math.abs(params.variantOffset ?? 0);
  const baseVariant = focusVariant ?? Math.abs(params.sceneIndex) % 4;
  const variant = (baseVariant + offset) % 4;
  const sub = (Math.floor(Math.abs(params.sceneIndex) / 4) + offset) % 3;
  const body = bodyContext ? "cơ thể người" : "một mol chất";
  const variants: Array<{ elements: string[]; processes: string[] }> = [
    {
      elements: [body, "nguyên tử trong cơ thể", "thang lũy thừa mười"],
      processes: [
        "nguyên tử trong cơ thể dày đặc khắp mọi mô, thang lũy thừa mười đếm bậc độ lớn của chúng",
        "mỗi bậc thang lũy thừa mười nhân số nguyên tử lên mười lần, cơ thể người nằm ở bậc rất cao",
        "trường hạt nguyên tử lấp đầy cơ thể người, số hạt vượt xa mọi thang đếm thông thường",
      ],
    },
    {
      elements: [
        bodyContext ? "khối lượng cơ thể" : "khối lượng mol",
        "số mol",
        "hằng số Avogadro",
        "thang lũy thừa mười",
      ],
      processes: [
        "khối lượng chia cho khối lượng mol cho số mol, hằng số Avogadro biến số mol thành số hạt",
        "số mol nhân hằng số Avogadro ra số nguyên tử, thang lũy thừa mười cho thấy bậc độ lớn",
        "từ gam cân được tới số hạt khổng lồ: số mol là cầu nối, hằng số Avogadro là hệ số nhân",
      ],
    },
    {
      elements: waterContext
        ? ["phân tử nước", "nguyên tử hydro", "nguyên tử oxy", body]
        : ["nguyên tử trong cơ thể", "phân tử nước", body, "thang lũy thừa mười"],
      processes: [
        "phân tử nước gồm nguyên tử hydro và nguyên tử oxy, nhân lên khắp cơ thể người thành số hạt khổng lồ",
        "mỗi phân tử nước đóng góp ba nguyên tử, cộng dồn qua toàn bộ cơ thể người",
        "nguyên tử hydro và nguyên tử oxy chiếm phần lớn số hạt trong cơ thể người",
      ],
    },
    {
      elements: [body, "trao đổi khí", "nguyên tử trong cơ thể", "thang lũy thừa mười"],
      processes: [
        "trao đổi khí và ăn uống đưa nguyên tử mới vào cơ thể, nguyên tử cũ rời đi liên tục",
        "số nguyên tử trong cơ thể gần như giữ nguyên bậc độ lớn dù từng hạt luôn thay đổi",
        "cơ thể người là dòng chảy nguyên tử: hạt vào qua hơi thở, hạt ra qua trao đổi chất",
      ],
    },
  ];
  const picked = variants[variant]!;
  return {
    variant,
    elements: picked.elements.filter((e) => !isNonPhysicalMechanismElement(e)),
    process: picked.processes[sub % picked.processes.length]!,
  };
}

export function deriveSceneMechanism(params: {
  claimText: string;
  objective: string;
  grammar: VisualGrammar;
  claimId: string;
  boardLines: string[];
  sceneIndex?: number;
  /**
   * Dịch biến thể deterministic khi builder/repair chống lặp graph:
   * cùng claim/objective nhưng biến thể hình/process khác, không lặp
   * nguyên trạng graph qua >=3 scene.
   */
  variantOffset?: number;
}): SceneMechanism {
  const sceneIdx =
    (typeof params.sceneIndex === "number" ? Math.abs(params.sceneIndex) : 0) +
    Math.abs(params.variantOffset ?? 0);
  // Đầu vào claim/objective/boardLines có thể mang tên biến thô/số sai
  // định dạng: chuẩn hoá trước khi trích element/process/graph.
  params = {
    ...params,
    claimText: formatViNumberText(humanizeVariableLabels(params.claimText)),
    objective: formatViNumberText(humanizeVariableLabels(params.objective)),
    boardLines: params.boardLines.map((l) => displayLabelText(l)),
  };
  // Mọi nhánh return đều gắn SceneGraph DSL suy từ mechanism + claim.
  const withGraph = (
    mech: Omit<SceneMechanism, "graph">,
    graphVariant?: number
  ): SceneMechanism => ({
    ...mech,
    graph: deriveSceneGraph({
      claimText: params.claimText,
      objective: params.objective,
      mechanism: mech,
      sceneIndex: sceneIdx,
      boardLines: params.boardLines,
      // Khái niệm danh từ từ claim để graph mỏng (1 element) có >=3
      // node nội dung thật mà không phải sửa mechanism.elements.
      concepts: extractClaimNounConcepts(params.claimText, params.objective),
      ...(graphVariant !== undefined ? { variant: graphVariant } : {}),
    }),
  });
  const fullText = `${params.claimText} ${params.objective}`;
  // Họ số mũ/Avogadro thắng mọi họ generic: element thật (cơ thể
  // người, số mol, hằng số Avogadro, thang lũy thừa mười), primitive
  // riêng, graph biến thể theo scene — không ratio_board "giá trị".
  const exponentFamily = exponentMechanismFamily({
    claimText: params.claimText,
    objective: params.objective,
    sceneIndex: typeof params.sceneIndex === "number" ? Math.abs(params.sceneIndex) : 0,
    variantOffset: Math.abs(params.variantOffset ?? 0),
  });
  if (exponentFamily) {
    return withGraph(
      {
        primitive: "exponent_scale",
        claimId: params.claimId,
        elements: exponentFamily.elements,
        process: exponentFamily.process,
      },
      exponentFamily.variant
    );
  }
  // Họ vật lý thắng contrast/process generic: claim mật độ băng không
  // được rơi xuống board chữ/số hay "tinh thể lan dần" lặp mọi scene.
  const family = PHYSICS_FAMILIES.find((f) => f.pattern.test(fullText));
  if (family) {
    const variantIdx = sceneIdx + Math.floor(sceneIdx / family.processes.length);
    let process = family.processes[variantIdx % family.processes.length]!;
    if (family.primitive === "buoyancy_density" && /băng/i.test(fullText)) {
      process = process
        .replace(/vật nổi/g, "cục băng nổi")
        .replace(/mật độ vật/g, "mật độ băng")
        .replace(/giữ vật/g, "giữ cục băng")
        .replace(/trọng lượng vật/g, "trọng lượng cục băng")
        .replace(/mặt chất lỏng/g, "mặt nước")
        .replace(/mật độ chất lỏng/g, "mật độ nước")
        .replace(/phần chất lỏng/g, "phần nước")
        .replace(/cắt qua vật/g, "cắt qua cục băng")
        .replace(/phần chìm của vật/g, "phần chìm của cục băng")
        .replace(/chiếm chỗ chất lỏng/g, "chiếm chỗ nước lỏng")
        .replace(/vật nhẹ hơn chất lỏng/g, "băng nhẹ hơn nước lỏng")
        .replace(/vật dừng ở mặt chất lỏng/g, "cục băng dừng ở mặt nước");
    }
    return withGraph({
      primitive: family.primitive,
      claimId: params.claimId,
      elements: family.elements(fullText).filter((e) => !isNonPhysicalMechanismElement(e)),
      process,
    });
  }
  // Scene tiến triển theo mệnh đề claim: mỗi scene tập trung một mệnh đề
  // cơ chế (bay hơi -> đối lưu -> siêu lạnh -> đậy kín) thay vì lặp một
  // mechanism tổng hợp nguyên xi mọi cảnh.
  const clauses = params.claimText
    .split(/;|(?<=[.!?])\s+|,(?=\s*(?:bay hơi|đối lưu|siêu lạnh|đậy kín|khuấy|kết tinh|đóng băng|và|nhưng|nên|vì|khi|để|mà)\s)/)
    .map((c) => c.trim())
    .filter((c) => c.length > 8 && words(c).length >= 4);
  const focus =
    clauses.length > 1 && typeof params.sceneIndex === "number"
      ? clauses[sceneIdx % clauses.length]!
      : params.claimText;
  const text = `${focus} ${params.objective}`;
  const processes = PROCESS_KEYWORDS.filter(([re]) => re.test(text));
  const contrast = CONTRAST_PAIRS.find(([re]) => re.test(fullText));
  const elements: string[] = [];
  if (contrast) elements.push(contrast[1], contrast[2]);
  for (const [, element] of processes) {
    if (!elements.includes(element)) elements.push(element);
  }
  const processVariants = [
    "theo thời gian",
    "khi trạng thái đổi dần",
    "tới điểm cân bằng mới",
    "trong điều kiện đang xét",
    "ở giai đoạn kế tiếp",
    "khi đối chiếu hai phía",
    "tới trạng thái ổn định",
    "trong tình huống kiểm chứng",
  ];
  const variantIdx = sceneIdx + Math.floor(sceneIdx / processVariants.length);
  const phaseSuffix = variantIdx % processVariants.length === 0
    ? ""
    : ` ${processVariants[variantIdx % processVariants.length]}`;
  const process = processes.length
    ? processes.map(([, , p]) => p).join("; ") + phaseSuffix
    : contrast
      ? `so sánh ${contrast[1]} với ${contrast[2]} ${processVariants[variantIdx % processVariants.length]}`
      : "";
  if (contrast || processes.length > 0) {
    const cleanElements = elements
      .filter((e) => !isNonPhysicalMechanismElement(e) && !isMechanismElementFragment(e));
    // Element mỏng/mảnh thì bổ cụm danh từ trọn từ mệnh đề focus của scene.
    if (cleanElements.length < 2) {
      for (const concept of extractClaimNounConcepts(focus, params.objective)) {
        if (!cleanElements.includes(concept)) cleanElements.push(concept);
        if (cleanElements.length >= 3) break;
      }
    }
    return withGraph({
      primitive: contrast ? "two_state_comparison" : "process_flow",
      claimId: params.claimId,
      elements: cleanElements.slice(0, 4),
      process: formatViNumberText(process),
    });
  }
  // Fallback: element là đối tượng/khái niệm danh từ từ claim (không lấy
  // boardLines số/hook/nhãn vai), process là mệnh đề nội dung thật của
  // claim. Grammar đặc thù (algorithm/structure/...) giữ primitive của
  // nó; grammar generic rơi về text_board_fallback.
  const byGrammar: Partial<Record<VisualGrammar, SceneMechanismPrimitive>> = {
    comparison: "two_state_comparison",
    transformation: "transformation",
    ratio_area: "ratio_board",
    structure: "structure_diagram",
    timeline: "timeline_board",
    algorithm: "algorithm_board",
  };
  const focusConcepts = extractClaimNounConcepts(focus, params.objective);
  const concepts = focusConcepts.length >= 2
    ? focusConcepts
    : extractClaimNounConcepts(params.claimText, params.objective);
  const clause = claimContentClause(focus, params.objective);
  const fallbackVariant = sceneIdx + Math.floor(sceneIdx / 8);
  const fallbackProcess = fallbackVariant % 8 === 0
    ? clause
    : `${clause} ${processVariants[fallbackVariant % processVariants.length]}`;
  // Không trích được khái niệm: element từ headline objective thật của
  // scene, không element generic "khái niệm đang xét" lặp mọi khung.
  const objectiveElement = shortenCompleteClause(
    stripRoleLabelPrefix(params.objective).replace(/[?.!]$/, ""),
    4
  ).toLowerCase();
  const fallbackElements = concepts.length
    ? concepts
    : objectiveElement && !isNonPhysicalMechanismElement(objectiveElement)
      ? [objectiveElement]
      : ["nội dung của chủ đề"];
  return withGraph({
    primitive: byGrammar[params.grammar] ?? "text_board_fallback",
    claimId: params.claimId,
    elements: fallbackElements,
    process: fallbackProcess,
  });
}

/** Neo từng chữ cơ chế của scene vào phần tử visual nó gọi tên. */
export function buildSceneTextAnchors(params: {
  texts: string[];
  mechanism: SceneMechanism;
}): SceneTextAnchor[] {
  const anchors: SceneTextAnchor[] = [];
  const elements = params.mechanism.elements.filter(
    (e) => e.trim() && !isNonPhysicalMechanismElement(e)
  );
  const fallbackElement = elements[0] ?? params.mechanism.elements[0] ?? "khái niệm đang xét";
  const mechanismText = isMetaText(params.mechanism.process) || !params.mechanism.process.trim()
    ? `trạng thái của ${fallbackElement} đang biến đổi`
    : displayLabelText(params.mechanism.process);
  const descriptiveText = (element: string): string => {
    const text = shortenCompleteClause(`${element}: ${mechanismText}`, 10);
    return text && !isTextAnchorTautology(text, element) && !isTruncatedText(text)
      ? text
      : `${element} đang biến đổi theo cơ chế của nó`;
  };
  for (const raw of params.texts) {
    const rawText = displayLabelText(
      stripRoleLabelPrefix(String(raw || "").replace(/\s+/g, " ").trim())
    );
    if (!rawText || isTruncatedText(rawText) || isMetaText(rawText) ||
        isGenericMechanismLabel(rawText) || hasMaskedStatPlaceholder(rawText)) continue;
    const folded = fold(rawText);
    const matched =
      elements.find((el) => folded.includes(fold(el))) ??
      PROCESS_KEYWORDS.find(([re]) => re.test(rawText))?.[1];
    const element =
      matched && elements.includes(matched) ? matched : fallbackElement;
    // Tautology (text == element, vd "Vì sao băng nổi" neo chính nó) bị
    // thay bằng chữ mô tả neo element; chữ meta không bao giờ thành anchor.
    const text = isTextAnchorTautology(rawText, element) ||
        isGenericRoleLabel(rawText)
      ? descriptiveText(element)
      : rawText;
    if (isMetaText(text) || isTextAnchorTautology(text, element)) continue;
    if (!anchors.some((a) => a.text === text)) {
      anchors.push({
        text,
        element,
        mechanism: mechanismText,
        claimId: params.mechanism.claimId,
      });
    }
  }
  if (anchors.length === 0) {
    // Objective/overlay đều cụt/meta: neo bằng mô tả cơ chế đang hiện
    // thay vì để scene chữ treo không anchor hoặc anchor tautology.
    anchors.push({
      text: descriptiveText(fallbackElement),
      element: fallbackElement,
      mechanism: mechanismText,
      claimId: params.mechanism.claimId,
    });
  }
  return anchors;
}

/**
 * Dựng DesignPlan từ TopicBrief. Trả null khi brief bị chặn
 * (refuse / needs_clarification / không claim kiểm chứng được):
 * không thiết kế video cho chủ đề chưa hiểu đúng.
 */
export function buildDesignPlan(input: BuildDesignPlanInput): DesignPlan | null {
  const { brief } = input;
  if (brief.coverage.downgrade === "refuse" || brief.coverage.downgrade === "needs_clarification") {
    return null;
  }
  const coreClaim = coreClaimOf(brief);
  if (!coreClaim) return null;

  const rep = selectRepresentation(brief, input);
  const format = selectFormat(brief, rep.kind, input);
  const duration = Math.max(
    8,
    Math.min(120, Math.round(input.durationTargetSec ?? FORMAT_DEFAULT_DURATION[format]))
  );
  const audioMode: DesignPlan["audio"]["mode"] =
    format === "C_explainer_voice"
      ? (input.audioMode ?? "").toLowerCase() === "voice_only"
        ? "voice_only"
        : "voice_and_music"
      : "music_only";

  const hookText = displayLabelText(deriveHook(brief, coreClaim, input.scriptHook));
  const payoffText = displayLabelText(derivePayoff(brief, coreClaim));
  const label = format === "A_music_only" ? null : deriveLabel(brief, coreClaim);
  const labelText = label ? displayLabelText(label.text) : null;
  const commentPrompt = deriveCommentPrompt(brief, coreClaim);
  // Chữ thật sự hiển thị (cover/caption/thoại) không lấy learningObjective
  // tiếng Anh nội bộ của registry curated; objective chỉ dùng khi sạch audit.
  const objectiveClean =
    auditOnScreenText(brief.learningObjective, brief.language).length === 0 &&
    !hasUnlocalizedEnglishWords(brief.learningObjective, brief.language);
  const displayObjective = displayLabelText(objectiveClean
    ? shorten(firstSentence(brief.learningObjective), 18)
    : payoffText.replace(/\.$/, ""));

  // Payoff phải nằm trong ngưỡng QA (qaReport: max(21/25, duration-10)):
  // planner cũ đặt duration-7 nên video 90s payoff 83s tự vi phạm QA 80s.
  const payoffStart = round2(Math.max(4, Math.min(duration - 7, Math.max(21, duration - 10))));
  const commentStart = round2(Math.max(payoffStart + 1, duration - 3));
  // Hướng Abigail 2026-12-14: hook đã có ở cover/caption/tiêu đề, KHÔNG
  // hiển thị hook/payoff/comment chữ lớn giữa khung nữa — khung hình dành
  // cho mô phỏng/hình minh họa động kể chuyện. Overlay plan chỉ giữ nhãn
  // ngắn (label) nếu có; hook/payoff vẫn là metadata cho cover/caption/QA.
  const labelCue: M89TextOverlayCue | null =
    format === "A_music_only" || !labelText
      ? null
      : buildFormatBOverlayCues({
          hook: hookText,
          label: labelText,
          payoff: payoffText,
          commentPrompt,
          durationSec: duration,
        }).find((c) => c.role === "label") ?? null;
  // Số payoff/stat evidence: số trong payoff (fallback số claim lõi),
  // bỏ số generic 0/1/2. Mọi stat pill/milestone/anchorBadge/nhãn chứa
  // các số này chỉ hiện từ payoffStart; trước đó ẩn/dấu hỏi (job sét).
  const payoffNumbers = payoffGateNumberSet(payoffText);
  if (payoffNumbers.size === 0) {
    for (const n of numbersIn(coreClaim.text)) {
      if (Number(n) >= 3 || /\./.test(n)) payoffNumbers.add(n);
    }
  }
  if (labelCue && labelCue.fromSec < payoffStart &&
      numbersIn(labelCue.text).some((n) => payoffNumbers.has(n))) {
    const labelDur = Math.min(3, labelCue.toSec - labelCue.fromSec);
    labelCue.fromSec = payoffStart;
    labelCue.toSec = round2(Math.min(duration - 1, payoffStart + labelDur));
  }
  const milestones =
    format === "A_music_only"
      ? []
      : deriveMilestones(brief, duration, labelCue, {
          payoffStartSec: payoffStart,
          payoffNumbers,
        });
  const overlayCues: M89TextOverlayCue[] = [
    ...(labelCue ? [labelCue] : []),
    ...milestones.map((m) => ({
      fromSec: m.atSec,
      toSec: round2(m.atSec + m.durationSec),
      text: m.text,
      role: "milestone" as const,
    })),
  ].sort((a, b) => a.fromSec - b.fromSec);

  const anchorMilestone =
    milestones.find((m) => numbersIn(m.text).some((n) => payoffNumbers.has(n))) ??
    milestones[0];
  const anchorBadge = anchorMilestone
    ? {
        text: anchorMilestone.text,
        claimId: anchorMilestone.claimId,
        zone: "upper_right" as const,
        // Contract gate: renderer chỉ hiện text thật từ startSec, trước
        // đó hiện placeholderText "?" — không lộ stat payoff frame đầu.
        startSec: anchorMilestone.atSec,
        placeholderText: "?",
      }
    : undefined;
  const payoffEarly = { text: payoffText, claimId: coreClaim.claimId, atSec: payoffStart };
  const challengeNums = numbersIn(coreClaim.text);
  const challengeEnding = {
    text: challengeNums.length
      ? `Thử thách: đổi số ${formatViNumberText(challengeNums[0]!)} thì kết quả sao? Comment đáp án nhé`
      : commentPrompt,
    claimId: coreClaim.claimId,
  };
  const series = { part: 1, label: "P1" };
  const endingChoice = {
    text: "Dừng lại đoán trước: chọn A hay B? Comment lựa chọn nhé",
    claimId: coreClaim.claimId,
  };
  const summaryFrame = {
    lines: [payoffText, anchorBadge ? `Mốc nhớ: ${anchorBadge.text}` : shortenCompleteClause(displayObjective, 8)],
    claimIds: [coreClaim.claimId],
  };
  const creative = input.p1Creative ?? null;
  const visualDescription = (fallback: string, sceneIndex: number): string => {
    const dir = creative?.sceneDirections[sceneIndex];
    return dir ? `${dir.visualMetaphor} (${dir.visualMedium}, ${dir.camera})` : fallback;
  };
  const transition = (sceneIndex: number): string =>
    creative?.sceneDirections[sceneIndex]?.transition ?? "cut";

  // Câu thoại từ claim: claim công thức KEY thành mệnh đề stat trọn,
  // không đọc biến "N bằng n nhân số Avogadro với n bằng m trên M".
  const narrationClaimSentence = (claim: TopicBriefClaim): string => {
    const claimText = claimDisplayText(claim);
    const stats = exponentStatsIn(claimText);
    const foldedClaim = fold(claimText);
    for (const stat of stats) {
      if (/co the|nguoi|atom|nguyen tu/.test(foldedClaim) && stat.exponent >= 25) {
        return `Cơ thể người chứa khoảng ${stat.expr} nguyên tử`;
      }
      if (/avogadro|mol/.test(foldedClaim) && stat.exponent >= 20 && stat.exponent <= 24) {
        return `Một mol chứa khoảng ${stat.expr} hạt theo hằng số Avogadro`;
      }
    }
    return shorten(firstSentence(claimPropositionText(claimText)), 22)
      .replace(/[.;:]$/, "");
  };

  // Nội dung sâu theo thời lượng (90s mặc định): hook -> hiểu lầm -> cơ chế
  // từng bước từ MỌI claim verified -> ví dụ/giới hạn -> payoff -> A/B.
  // Chỉ dùng claim/hiểu lầm đã có trong TopicBrief, không bịa thêm dữ kiện.
  const narrationSentences =
    format === "C_explainer_voice"
      ? [
          firstSentence(hookText),
          ...(brief.misconceptions[0]
            ? [`Nhiều người nghĩ: ${shorten(brief.misconceptions[0].replace(/[.?]$/, ""), 16)}. Nhưng cơ chế thật khác hẳn.`]
            : []),
          `${shorten(displayObjective, 18)}.`,
          ...verifiedClaims(brief).map(
            (c, i) => `Bước ${i + 1}: ${narrationClaimSentence(c)}.`
          ),
          ...(brief.excludedConcepts.length
            ? [`Giới hạn cần nhớ: video này chưa xét ${brief.excludedConcepts.slice(0, 2).join(", ")}.`]
            : []),
          payoffText,
          endingChoice.text,
          commentPrompt,
        ].filter((s, i, arr) => s && arr.indexOf(s) === i)
      : [];

  const overlayFor = (role: DesignPlanOverlayRole): DesignPlanOverlayText[] => {
    const cueRole = role === "comment_prompt" ? "comment" : role;
    return overlayCues
      .filter((c) => c.role === cueRole)
      .map((c) => ({
        role,
        text: c.text,
        startSec: c.fromSec,
        endSec: c.toSec,
        safeZone: role === "hook" || role === "payoff" ? ("top" as const) : ("bottom" as const),
        claimId: role === "comment_prompt" ? null : coreClaim.claimId,
      }));
  };

  // Storyboard bounds: mặc định 4 scene hook/thân/payoff/comment. Khi
  // người dùng ép sceneCount, giữ nguyên nhịp hook/payoff/comment nhưng
  // gộp (ít scene) hoặc tách thân bài (nhiều scene) cho đúng số đã ép.
  // Nhịp cảnh ngắn theo ý (hướng video mẫu π): mặc định thân bài tách
  // thành nhiều cảnh ngắn đổi hình liên tục thay một cảnh thân 15s đứng
  // yên — 24s thành 6 scene (thân 3 cảnh ~5s), 28s thành 7 scene.
  // sceneCount tường minh của người dùng vẫn thắng tuyệt đối.
  const requestedScenes = Number.isInteger(input.sceneCount)
    ? Math.max(1, Math.min(24, input.sceneCount!))
    : Math.max(6, Math.min(18, Math.round(duration / 6)));
  // Headline cảnh là chữ NGƯỜI XEM đọc trên màn hình — suy từ claim của
  // cảnh, tuyệt đối không phải planning language ("Thân bài cảnh 1: nêu
  // hiểu lầm...", lỗi live COFER 2026-12-15 lọt nguyên lên khung hình).
  const sceneClaimFor = (b: number) => {
    const cycle = verifiedClaims(brief);
    return cycle[b % Math.max(1, cycle.length)] ?? coreClaim;
  };
  const headlineForClaim = (claim: TopicBriefClaim, fallback: string): string => {
    const claimText = claimDisplayText(claim);
    // Claim công thức lũy thừa: headline là cụm chủ thể thật, không vế
    // biến "N ≈ (m / M) · số Avogadro" hay stat bị che "? atom".
    if (exponentStatsIn(claimText).length > 0) {
      const foldedClaim = fold(claimText);
      if (/co the|nguoi|atom|nguyen tu/.test(foldedClaim) &&
          exponentStatsIn(claimText).some((s) => s.exponent >= 25)) {
        return "Nguyên tử trong cơ thể người";
      }
      if (/avogadro|mol/.test(foldedClaim)) {
        return "Hằng số Avogadro và số mol";
      }
    }
    const text = shortenCompleteClause(
      firstSentence(claimPropositionText(claimText)),
      9
    ).replace(/[.;:]$/, "");
    return text && auditOnScreenText(text, brief.language).length === 0 &&
        payoffPropositionIssues(text).length === 0
      ? text
      : fallback;
  };
  const viewerBeats = [
    "Hiểu lầm thường gặp",
    "Cơ chế nhân quả",
    "Biến đổi tiếp theo",
    "Ví dụ cụ thể",
    "Con số có nguồn",
    "Giới hạn cần nhớ",
    "Kiểm chứng lại",
    "Trường hợp ngược",
    "Ứng dụng thực tế",
    "Điều kiện quyết định",
    "Chuỗi nhân quả",
    // Đủ beat riêng cho tối đa 15 cảnh thân (18 cảnh tổng): objective
    // không được trùng khi headline claim quay vòng.
    "Mốc so sánh",
    "Điều kiện biên",
    "Chuỗi hệ quả",
    "Bằng chứng bổ sung",
    "Kết luận từng phần",
  ];
  const bodyObjectiveFor = (b: number): string =>
    `${viewerBeats[b % viewerBeats.length]}: ${headlineForClaim(sceneClaimFor(b), shortenCompleteClause(displayObjective, 9))}`;
  const bodyObjective = bodyObjectiveFor(0);
  const hookObjective = shorten(firstSentence(hookText), 10).replace(/[?.!]$/, "");
  const payoffObjective = shorten(firstSentence(payoffText), 10).replace(/[.]$/, "");
  const commentObjective = "Bạn đoán sao? Chọn A hay B nhé";
  let sceneBounds: Array<[number, number]>;
  let sceneObjectives: string[];
  let sceneRoles: Array<Array<"hook" | "label" | "payoff" | "comment_prompt">>;
  if (requestedScenes === 1) {
    sceneBounds = [[0, duration]];
    sceneObjectives = [`${hookObjective} ${bodyObjective} ${payoffObjective}`];
    sceneRoles = [["hook", "label", "payoff", "comment_prompt"]];
  } else if (requestedScenes === 2) {
    sceneBounds = [[0, 2], [2, duration]];
    sceneObjectives = [hookObjective, `${bodyObjective} ${payoffObjective}`];
    sceneRoles = [["hook"], ["label", "payoff", "comment_prompt"]];
  } else if (requestedScenes === 3) {
    sceneBounds = [[0, 2], [2, payoffStart], [payoffStart, duration]];
    sceneObjectives = [hookObjective, bodyObjective, `${payoffObjective} ${commentObjective}`];
    sceneRoles = [["hook"], ["label"], ["payoff", "comment_prompt"]];
  } else {
    const bodyParts = requestedScenes - 3;
    const bodySpan = Math.max(0.5, payoffStart - 2);
    sceneBounds = [[0, 2]];
    sceneObjectives = [hookObjective];
    sceneRoles = [["hook"]];
    let bodyCursor = 2;
    for (let b = 0; b < bodyParts; b++) {
      const start = bodyCursor;
      const remaining = payoffStart - bodyCursor;
      const partsLeft = bodyParts - b;
      let end = b === bodyParts - 1 ? payoffStart : round2(bodyCursor + remaining / partsLeft);
      bodyCursor = end;
      sceneBounds.push([start, end]);
      sceneObjectives.push(bodyObjectiveFor(b));
      sceneRoles.push(b === 0 ? ["label"] : []);
    }
    sceneBounds.push([payoffStart, commentStart], [commentStart, duration]);
    sceneObjectives.push(payoffObjective, commentObjective);
    sceneRoles.push(["payoff"], ["comment_prompt"]);
  }
  // Label cue phải nằm trọn trong một scene (validator) mà không ép cảnh
  // thân đầu dài ra phá nhịp ngắn: dời label vào scene chứa điểm bắt đầu
  // của nó (hoặc scene kế tiếp nếu còn <1.5s), rồi gỡ chồng mốc số.
  if (labelCue) {
    const host = sceneBounds.find(([a, b]) => labelCue.fromSec >= a && labelCue.fromSec < b)
      ?? sceneBounds[1] ?? sceneBounds[0]!;
    if (labelCue.toSec > host[1]) {
      if (host[1] - labelCue.fromSec >= 1.5) {
        labelCue.toSec = round2(host[1]);
      } else {
        const next = sceneBounds[sceneBounds.indexOf(host) + 1] ?? host;
        labelCue.fromSec = round2(next[0] + 0.2);
        labelCue.toSec = round2(Math.min(next[1], labelCue.fromSec + 2.5));
      }
    }
    for (const cue of overlayCues) {
      if (cue.role === "milestone" && cue.fromSec < labelCue.toSec && cue.toSec > labelCue.fromSec) {
        const dur = cue.toSec - cue.fromSec;
        cue.fromSec = round2(labelCue.toSec + 0.3);
        cue.toSec = round2(cue.fromSec + dur);
        const m = milestones.find((x) => x.text === cue.text);
        if (m) m.atSec = cue.fromSec;
      }
    }
    overlayCues.sort((a, b) => a.fromSec - b.fromSec);
  }
  // Tiến triển 90s (Abigail 2026-12-15, ca Birthday lặp 3 cảnh x5):
  // mỗi scene một ý mới, cấm lặp nguyên narration/caption/hình. Arc riêng
  // cho birthday; chủ đề khác đi mạch hiểu lầm->cơ chế->ví dụ->số->giới
  // hạn->ứng dụng, câu thoại từng scene khác nhau từ claim verified.
  const isBirthday = /birthday|sinh nhật/i.test(`${brief.normalizedTopic} ${brief.rawTopic}`);
  const birthdayArc = [
    "Chỉ cần bao nhiêu người để khả năng trùng sinh nhật vượt một nửa?",
    "Đoán đầu tiên thường là khoảng một trăm tám mươi ba người.",
    "Nhưng câu hỏi không hỏi ai trùng với một ngày cố định.",
    "Mỗi người mới bước vào tạo cặp với mọi người đã có mặt.",
    "Mười người đã tạo bốn mươi lăm cặp ghép khác nhau.",
    "Hai mươi người tạo tới một trăm chín mươi cặp ghép.",
    "Xác suất trùng lúc này đã khoảng bốn mươi mốt phần trăm.",
    "Thêm người thứ hai mươi ba, số cặp thành hai trăm năm mươi ba.",
    "Xác suất có ít nhất một cặp trùng vượt năm mươi phần trăm.",
    "Ba mươi người thì xác suất trùng khoảng bảy mươi phần trăm.",
    "Năm mươi người thì gần như chắc chắn có cặp trùng.",
    "Bảy mươi người, xác suất trùng tới chín mươi chín phẩy chín phần trăm.",
    "Giả định ở đây là sinh nhật phân bố đều trong năm.",
    "Cùng cơ chế cặp ghép này làm tấn công băm nhanh hơn nhiều.",
    "Vậy hai mươi ba người đã đủ, bạn đoán đúng không?",
  ];
  const claimsCycle = verifiedClaims(brief);
  const progressionNarration: string[] = sceneBounds.map((_, i) => {
    if (isBirthday && requestedScenes >= 6) {
      if (requestedScenes <= birthdayArc.length) {
        // Sample the arc evenly so short plans still reach the 23-person payoff.
        const idx = Math.round((i * (birthdayArc.length - 1)) / Math.max(1, requestedScenes - 1));
        return birthdayArc[idx]!;
      }
      if (i < birthdayArc.length) return birthdayArc[i]!;
      const extra = [
        "Đếm lại số cặp ở mốc này để kiểm chứng kết quả.",
        "So sánh mốc này với mốc trước, tốc độ tăng đã rõ.",
        "Thử thay đổi giả định, kết luận vẫn giữ nguyên hướng.",
        "Ứng dụng thêm một tình huống nữa cùng cơ chế cặp ghép.",
        "Tóm tắt chuỗi đếm cặp trước khi chốt đáp án.",
        "Kiểm tra trường hợp biên cuối cùng của bài toán.",
        "Đối chiếu trực giác ban đầu với số cặp thực tế.",
        "Chốt lại vì sao đáp án nhỏ hơn dự đoán rất nhiều.",
        "Mở rộng sang nhóm đông hơn, xác suất tiến gần chắc chắn.",
      ];
      return extra[(i - birthdayArc.length) % extra.length]! +
        (i - birthdayArc.length >= extra.length ? ` (phần ${Math.floor((i - birthdayArc.length) / extra.length) + 2})` : "");
    }
    if (i === 0) return firstSentence(hookText);
    if (i === sceneBounds.length - 1) return endingChoice.text;
    if (i === sceneBounds.length - 2) return payoffText;
    const b = i - 1;
    const claim = claimsCycle[b % Math.max(1, claimsCycle.length)] ?? coreClaim;
    // Ít claim hơn số cảnh: mỗi lần quay lại claim phải đào một mệnh đề
    // khác của chính claim đó (sub-beat thật), không phát lại nguyên câu
    // claim với khung dẫn khác như vòng lặp 3 beat ca dơi.
    const claimClauses = claimPropositionText(claimDisplayText(claim))
      .split(/(?<=[.!?;:])\s+|,\s+(?=(?:và|nhưng|nên|vì|khi|để|mà)\s)/)
      .map((c) => c.trim().replace(/[.;:]$/, ""))
      .filter((c) => words(c).length >= 4 &&
        payoffPropositionIssues(c).length === 0);
    const claimRound = Math.floor(b / Math.max(1, claimsCycle.length));
    const claimText = claimClauses.length > 1
      ? shorten(claimClauses[claimRound % claimClauses.length]!, 20)
      : narrationClaimSentence(claim);
    const frames = [
      `Hiểu lầm nằm ở chỗ nhìn sai đối tượng cần đếm. ${claimText}.`,
      `Cơ chế bắt đầu từ nguyên nhân trực tiếp này. ${claimText}.`,
      `Khi biến đổi tiếp diễn, trạng thái thay đổi theo. ${claimText}.`,
      `Ví dụ cụ thể làm cơ chế dễ thấy hơn. ${claimText}.`,
      `Con số có nguồn cho thấy quy mô thật. ${claimText}.`,
      `Trường hợp biên cho biết kết luận dừng ở đâu. ${claimText}.`,
      `Kiểm chứng bằng tình huống khác vẫn cùng cơ chế. ${claimText}.`,
      `Đối chiếu trường hợp ngược làm rõ điều kiện quyết định. ${claimText}.`,
      `Ứng dụng thực tế dùng đúng cơ chế này. ${claimText}.`,
      `Giới hạn giả định cần nhớ trước khi kết luận. ${claimText}.`,
      `Chuỗi nhân quả tới đây đã đủ để dự đoán. ${claimText}.`,
      `Điểm quyết định cuối cùng nằm ở bước này. ${claimText}.`,
    ];
    const round = Math.floor(b / frames.length);
    return frames[b % frames.length]! +
      (round > 0 ? ` Ở vòng đào sâu ${round + 1}, xét thêm một lớp điều kiện nữa.` : "");
  });
  const lastSceneIndex = sceneBounds.length - 1;
  const payoffSceneIndex = requestedScenes >= 3 ? lastSceneIndex - (requestedScenes === 3 ? 0 : 1) : lastSceneIndex;
  // Dedupe nhãn event toàn plan (vòng 2): một nhãn bước chỉ hiện một lần
  // trong cả video, không lặp "mặt nước: tinh thể băng lan dần" mọi scene.
  const usedEventLabels = new Set<string>();
  const usedMechanismKeys = new Map<string, number>();
  const usedGraphSignatures = new Map<string, number>();
  const scenes: DesignPlanScene[] = sceneBounds.map(([startSec, endSec], i) => {
    const overlayTexts = [
      ...sceneRoles[i]!.filter((r) => r !== "label").flatMap((role) => overlayFor(role)),
      // Label/mốc số thuộc scene chứa trọn khoảng thời gian của cue.
      ...overlayCues
        .filter((c) => (c.role === "label" || c.role === "milestone")
          // Scene cuối là comment/loop: không chữ overlay trong scene
          // (cue milestone gate ở payoff vẫn nằm trong overlayCues).
          && i < sceneBounds.length - 1
          && c.fromSec >= startSec - 0.01 && c.toSec <= endSec + 0.01)
        .map((c) => ({
          role: c.role as DesignPlanOverlayRole,
          text: c.text,
          startSec: c.fromSec,
          endSec: c.toSec,
          safeZone: "bottom" as const,
          claimId:
            c.role === "milestone"
              ? milestones.find((m) => m.text === c.text)?.claimId ?? coreClaim.claimId
              : label?.claimId ?? coreClaim.claimId,
        })),
    ];
    // Narration theo vai scene: hook câu đầu, comment câu cuối, payoff câu
    // áp chót, phần còn lại chia cho các scene thân bài.
    const narrationForScene = (): string | null => {
      if (format !== "C_explainer_voice") return null;
      if (requestedScenes >= 6) return progressionNarration[i] ?? null;
      if (narrationSentences.length === 0) return null;
      const n = narrationSentences.length;
      if (requestedScenes === 4) {
        return (
          narrationSentences
            .slice(
              i === 0 ? 0 : i === 1 ? 1 : i === 2 ? n - 2 : n - 1,
              i === 0 ? 1 : i === 1 ? n - 2 : i === 2 ? n - 1 : n
            )
            .join(" ") || null
        );
      }
      if (i === 0 && requestedScenes > 1) return narrationSentences[0] ?? null;
      if (i === lastSceneIndex && requestedScenes >= 3) {
        return requestedScenes === 3
          ? narrationSentences.slice(Math.max(1, n - 2)).join(" ") || null
          : narrationSentences[n - 1] ?? null;
      }
      if (i === payoffSceneIndex && requestedScenes > 3) return narrationSentences[n - 2] ?? null;
      const bodySentences = narrationSentences.slice(1, Math.max(1, n - 2));
      const bodyScenes = sceneBounds
        .map((_, idx) => idx)
        .filter((idx) => idx > 0 && idx < payoffSceneIndex);
      const pos = Math.max(0, bodyScenes.indexOf(i));
      const per = Math.max(1, Math.ceil(bodySentences.length / Math.max(1, bodyScenes.length)));
      return bodySentences.slice(pos * per, (pos + 1) * per).join(" ") || null;
    };
    const narration = narrationForScene();
    // Music-only (Format B, gồm hạ cấp từ C khi thoại không dùng được)
    // vẫn cần caption đọc được: lấy từ objective của cảnh — chữ neo đúng
    // mechanism đang hiện — thay vì để trống rồi compose tự suy template.
    const beforePayoff = startSec < payoffStart - 0.01;
    const gateText = (t: string): string => {
      const display = displayLabelText(t);
      return beforePayoff ? maskPayoffNumbers(display, payoffNumbers) : display;
    };
    const captionChunks = narration
      ? chunkCaption(narration)
      : format === "B_hook_board"
        ? chunkCaption(sceneObjectives[i]!).map((c) => gateText(c))
        : [];
    const sceneClaim = i === 0 || i >= payoffSceneIndex ? coreClaim : sceneClaimFor(i - 1);
    const sceneGrammar = chooseSceneVisualGrammar(
      claimDisplayText(sceneClaim), i, brief.normalizedTopic
    );
    // Nhãn số phải kèm đối tượng/đơn vị: số trần "0.917" không lên hình.
    const sceneLabels = labeledNumbers(claimDisplayText(sceneClaim))
      .filter((l) => /[A-Za-zÀ-ỹ]/.test(l) && !isPureNumberText(l) && !isMetaText(l) &&
        !isGenericMechanismLabel(l))
      .map((l) => gateText(l))
      .filter((l) => !hasMaskedStatPlaceholder(l));
    const span = Math.max(0.5, endSec - startSec);
    // Chống lặp mechanism + scene graph toàn plan: cùng signature
    // graph (kind+label+edge) hoặc cùng mechanism không xuất hiện lần
    // thứ ba — thử biến thể deterministic kế tiếp (variantOffset) cho
    // tới khi hình thật sự khác (job Avogadro graph lặp scene 0,3,9 và
    // repair vòng 1 không hết vì chỉ xoay grammar).
    const mechanismKeyOf = (m: SceneMechanism): string =>
      `${m.primitive}|${m.elements.join(",")}|${m.process}`;
    let mechanism: SceneMechanism | null = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = deriveSceneMechanism({
        claimText: claimDisplayText(sceneClaim),
        objective: gateText(sceneObjectives[i]!),
        grammar: sceneGrammar,
        claimId: sceneClaim.claimId,
        boardLines: [...sceneLabels, gateText(sceneObjectives[i]!)],
        sceneIndex: i,
        variantOffset: attempt,
      });
      if (beforePayoff) {
        candidate.process = maskPayoffNumbers(candidate.process, payoffNumbers);
      }
      mechanism = candidate;
      const graphSig = candidate.graph ? sceneGraphSignature(candidate.graph) : "";
      // Scene payoff giữ biến thể trọng tâm (cơ thể + trường hạt +
      // thang) kể cả mechanism trùng process — process được gắn
      // mệnh đề objective ở dưới để không giống hệt lần thứ ba.
      if (((usedMechanismKeys.get(mechanismKeyOf(candidate)) ?? 0) < 2 ||
           i === payoffSceneIndex) &&
          (usedGraphSignatures.get(graphSig) ?? 0) < 2) {
        break;
      }
    }
    mechanism = mechanism!;
    {
      const mechKey = mechanismKeyOf(mechanism);
      const seenCount = usedMechanismKeys.get(mechKey) ?? 0;
      if (seenCount >= 2) {
        const objectiveClause = gateText(
          stripRoleLabelPrefix(sceneObjectives[i]!).replace(/[?.!]$/, ""));
        if (words(objectiveClause).length >= 3 && !isMetaText(objectiveClause) &&
            !isStepLabelFragment(objectiveClause) &&
            !hasMaskedStatPlaceholder(objectiveClause)) {
          mechanism.process =
            `${mechanism.process}; ${objectiveClause.charAt(0).toLowerCase()}${objectiveClause.slice(1)}`;
        } else {
          mechanism.process = `${mechanism.process} ở bước kiểm chứng thứ ${seenCount + 1}`;
        }
      }
      const finalKey = mechanismKeyOf(mechanism);
      usedMechanismKeys.set(finalKey, (usedMechanismKeys.get(finalKey) ?? 0) + 1);
      if (mechanism.graph) {
        const sig = sceneGraphSignature(mechanism.graph);
        usedGraphSignatures.set(sig, (usedGraphSignatures.get(sig) ?? 0) + 1);
      }
    }
    const textAnchors = buildSceneTextAnchors({
      texts: [
        gateText(sceneObjectives[i]!),
        ...overlayTexts.map((o) => gateText(o.text)),
        ...(narration ? [gateText(shortenCompleteClause(firstSentence(narration), 10))] : []),
      ],
      mechanism,
    });
    // Nhãn bước/sự kiện sinh từ nội dung scene/mechanism: mỗi phần tử neo
    // một mệnh đề cơ chế riêng, cộng objective/narration của chính scene —
    // cụm trọn nghĩa, không mảnh cụt, dedupe toàn plan qua usedEventLabels.
    const processClauses = mechanism.process
      .split(/;|,\s+/)
      .map((c) => c.trim())
      .filter((c) => words(c).length >= 3);
    const objectiveContent = gateText(stripRoleLabelPrefix(sceneObjectives[i]!));
    // Nhãn bước là mệnh đề cơ chế thật của scene, không template ghép
    // máy móc từ element ("giá trị là nơi cơ chế diễn ra" x4, "cơ thể
    // người thay đổi trạng thái" vô nghĩa). Chỉ ghép element với mệnh
    // đề khi mệnh đề thật sự nhắc element đó hoặc element là đối tượng
    // thật và mệnh đề trọn vừa khung; còn lại dùng chính mệnh đề cơ
    // chế/anchor/narration của scene.
    const elementProcessLabels = mechanism.elements.flatMap((el) => {
      if (isGenericObjectPhrase(el) || isNonPhysicalMechanismElement(el)) return [];
      const clause = processClauses.find(
        (c) => fold(c).includes(fold(el))
      ) ?? processClauses[0] ?? mechanism.process;
      const gatedClause = gateText(clause);
      if (words(gatedClause).length >= 3 && words(gatedClause).length <= 10 &&
          !isTruncatedText(gatedClause) && !isStepLabelFragment(gatedClause) &&
          fold(gatedClause).includes(fold(el))) {
        return [gatedClause];
      }
      if (words(gatedClause).length >= 3 &&
          words(el).length + words(gatedClause).length <= 10 &&
          !isTruncatedText(gatedClause) && !isStepLabelFragment(gatedClause)) {
        return [`${el}: ${gatedClause}`];
      }
      return [];
    });
    const completeLabel = (t: string): boolean =>
      words(t).length >= 3 && !isTruncatedText(t) && !isStepLabelFragment(t) &&
      !isRawVariableLabel(t) && !hasNonViNumberFormat(t) &&
      !/[≈<>]/.test(t) && !/\.\.\.|…/.test(t) &&
      !isGenericRoleLabel(t) && !isGenericMechanismLabel(t) &&
      !hasMaskedStatPlaceholder(t) && !t.includes("?") &&
      payoffPropositionIssues(t).length === 0;
    const eventLabels = [
      ...elementProcessLabels,
      ...processClauses.map((c) => gateText(c)),
      ...textAnchors
        .map((a) => stripRoleLabelPrefix(a.text).replace(/[?.!]$/, ""))
        .filter((t) => completeLabel(t) && words(t).length <= 9),
      ...(completeLabel(objectiveContent) && words(objectiveContent).length <= 8
        ? [objectiveContent]
        : []),
      ...(narration
        ? narration.split(/(?<=[.!?])\s+/)
            .map((sent) => gateText(sent.replace(/[.!?]$/, "")))
            .filter((sent) => completeLabel(sent) && words(sent).length <= 9)
        : []),
      ...sceneLabels.filter((l) => completeLabel(l)),
    ].filter(
      (l, idx, arr) =>
        l && completeLabel(l) && !isMetaText(l) && !isPureNumberText(l) &&
        arr.indexOf(l) === idx
    );
    return {
      sceneIndex: i,
      startSec: round2(startSec),
      endSec: round2(endSec),
      objective: gateText(sceneObjectives[i]!),
      claimIds: [sceneClaim.claimId],
      visual: {
        kind: rep.kind,
        description: visualDescription(
          `Hình trực quan ${sceneGrammar} cho "${brief.normalizedTopic}": ${sceneLabels.join(" · ") || sceneObjectives[i]}`,
          i
        ),
        onScreenText: overlayTexts.map((o) => gateText(o.text)),
        grammar: sceneGrammar,
        labels: sceneLabels,
        layoutMode: layoutModeForScene(i),
        mechanism,
        textAnchors,
        ...(input.sceneAssets?.[i]
          ? { asset: cloneSceneVisualAsset(input.sceneAssets[i]!) }
          : {}),
        events: buildSceneVisualEvents({
          spanSec: span,
          grammar: sceneGrammar,
          layoutMode: layoutModeForScene(i),
          labels: eventLabels.length
            ? eventLabels
            : [gateText(mechanism.process), objectiveContent],
          usedLabels: usedEventLabels,
        }),
      },
      narration,
      captionCues: captionChunks.map((text, ci) => ({
        startSec: round2(startSec + (span * ci) / Math.max(1, captionChunks.length)),
        endSec: round2(startSec + (span * (ci + 1)) / Math.max(1, captionChunks.length)),
        text,
        anchor: eyePathForScene(i, sceneBounds.length, rep.kind, claimDisplayText(coreClaim)).captionAnchor,
        highlight: (text.match(/\d[\d.,]*|π/) ?? text.split(/\s+/).sort((a, b) => b.length - a.length))[0],
      })),
      eyePath: eyePathForScene(i, sceneBounds.length, rep.kind, claimDisplayText(coreClaim)),
      overlayTexts,
      musicCue: audioMode === "voice_only" ? null : i === lastSceneIndex ? "fade_out_loop" : "epic_bed_sync",
      transition: transition(i),
    };
  });

  const hashtags = [
    "#MathBits",
    hashtag(brief.domain),
    hashtag(words(brief.normalizedTopic.split(":")[0]!).slice(0, 2).join(" ")),
    brief.domain === "algorithms" ? "#thuattoan" : "#STEM",
    "#hocmoingay",
  ].filter((h, i, arr): h is string => Boolean(h) && arr.indexOf(h) === i).slice(0, 3);

  const accuracyNotes = [
    ...(brief.coverage.downgradeReason ? [brief.coverage.downgradeReason] : []),
    ...(brief.localization && brief.localization.status !== "not_needed"
      ? [`Bản địa hóa claim sourced: ${brief.localization.status} (${brief.localization.localizedClaimIds.length} đã dịch qua validator, ${brief.localization.unlocalizedClaimIds.length} giữ nguyên văn).`]
      : []),
    ...(rep.kind === "analogy_scene"
      ? ["Ví von chỉ là cầu nối trực giác; điểm sai lệch của ví von phải được nêu trong video hoặc caption."]
      : []),
    ...(creative?.accuracyNotes ?? []),
    ...(brief.excludedConcepts.length
      ? [`Ngoài phạm vi video này: ${brief.excludedConcepts.slice(0, 4).join(", ")}.`]
      : []),
  ];

  // Cover subtitle theo ngôn ngữ job (vòng 2): video tiếng Việt không
  // mang normalizedTopic tiếng Anh ("Ice Floats Why Quiz") lên cover —
  // dùng payoff/coreIdea rút gọn tiếng Việt; không ứng viên sạch thì null.
  const coverTitle = ((): string => {
    const fromHook = displayLabelText(
      shortenCompleteClause(hookText.replace(/[?.!]$/, ""), 5));
    // Hook dài hơn 5 từ bị cắt thành mảnh cụt ("Cơ thể bạn chứa bao"):
    // cover lấy cụm chủ thể thật của claim lõi thay vì mảnh câu hỏi.
    const hookTruncated = words(hookText.replace(/[?.!]$/, "")).length > 5;
    if (!hookTruncated && fromHook && words(fromHook).length >= 2 &&
        !isTruncatedText(fromHook)) {
      return fromHook;
    }
    const concepts = extractClaimNounConcepts(
      claimDisplayText(coreClaim),
      brief.learningObjective
    ).filter((c) => words(c).length >= 2 && words(c).length <= 5 &&
      !isGenericObjectPhrase(c));
    const concept =
      concepts.find((c) => /nguyên tử|cơ thể/i.test(c)) ?? concepts[0];
    if (concept) {
      return displayLabelText(concept.charAt(0).toUpperCase() + concept.slice(1));
    }
    return fromHook;
  })();
  const coverSubtitle = ((): string | null => {
    const candidates =
      brief.language === "vi"
        ? [
            firstSentence(displaySegment(brief.coreIdea)),
            displayObjective,
            payoffText.replace(/\.$/, ""),
            firstSentence(displaySegment(claimDisplayText(coreClaim))),
          ]
        : [
            brief.normalizedTopic.split(":")[0]!,
            payoffText.replace(/\.$/, ""),
            firstSentence(displaySegment(brief.coreIdea)),
          ];
    for (const cand of candidates) {
      // Subtitle là chữ hiển thị: số phải chuẩn vi-VN ngay khi dựng
      // ("Vi sóng 2.45 GHz" -> "2,45 GHz"), không để validator chặn plan.
      const subtitle = displayLabelText(
        shortenCompleteClause(cand.replace(/[?.!]$/, ""), 8));
      if (
        subtitle && words(subtitle).length >= 2 && !isTruncatedText(subtitle) &&
        !hasNonViNumberFormat(subtitle) && !isRawVariableLabel(subtitle) &&
        !/[≈<>]/.test(subtitle) &&
        !isMetaText(subtitle) && !isForeignLanguageText(subtitle, brief.language) &&
        auditOnScreenText(subtitle, brief.language).length === 0 &&
        fold(subtitle) !== fold(coverTitle)
      ) {
        return subtitle;
      }
    }
    return null;
  })();

  const plan: DesignPlan = {
    schemaVersion: DESIGN_PLAN_SCHEMA_VERSION,
    jobId: brief.jobId,
    topicBriefRef: `${brief.schemaVersion}:${brief.jobId}`,
    format,
    representation: rep.kind,
    visualGrammar: chooseVisualGrammar(`${brief.normalizedTopic} ${brief.learningObjective} ${brief.claims.map((c) => c.text).join(" ")}`),
    rendererBinding: {
      engine:
        rep.kind === "algorithm_board"
          ? "algorithm_engine"
          : rep.kind === "domain_simulation"
            ? "domain_plugin"
            : rep.kind === "concept_explainer"
              ? "explainer_renderer"
              : "diagram_renderer",
      modelId:
        input.semanticTruth?.relevantAlgorithms[0] ??
        input.semanticTruth?.relevantScientificModels[0] ??
        null,
      fallbackEngine: rep.kind === "concept_explainer" ? null : "explainer_renderer",
    },
    durationTargetSec: duration,
    hook: {
      text: hookText,
      visual: visualDescription(`Trạng thái gây tò mò nhất của ${rep.kind} ngay frame đầu.`, 0),
      claimId: coreClaim.claimId,
      promise: shorten(firstSentence(brief.learningObjective), 16),
    },
    payoff: { text: payoffText, claimId: coreClaim.claimId, atSec: payoffStart },
    loopOrCommentPrompt: commentPrompt,
    scenes,
    overlayCues,
    milestones,
    anchorBadge,
    payoffEarly,
    challengeEnding,
    series,
    endingChoice,
    summaryFrame,
    audio: {
      mode: audioMode,
      voiceId: null,
      musicPolicy: audioMode === "voice_only" ? "none" : "local_attributed",
      loudnessTargetLufs: -14,
    },
    cover: {
      title: coverTitle,
      subtitle: coverSubtitle,
    },
    captionPost: {
      text: displayLabelText(`${hookText} ${displayObjective}. ${commentPrompt}`),
      hashtags,
    },
    accuracyNotes,
    confidence: clamp01(brief.coverage.confidence * 0.7 + rep.feasibility * 0.3),
    provenance: [
      { sourceId: "topic_brief", kind: "contract", label: `TopicBrief ${brief.coverage.mode}` },
      { sourceId: "format_spec", kind: "spec", label: "Spec format A/B/C (MathBits)" },
      ...(creative
        ? [{ sourceId: "p1_creative_direction", kind: "curated_spec", label: creative.creativeApproach }]
        : []),
      ...(input.selection?.contentFormat
        ? [{
            sourceId: "curated_content_format",
            kind: "selection",
            label: `contentFormat=${input.selection.contentFormat}`,
          }]
        : []),
      ...(input.research
        ? [{
            sourceId: "m811_research",
            kind: "research",
            label: `${input.research.domainVerificationChecks.filter((c) => c.passed).length} domain check pass`,
          }]
        : []),
    ],
    createdAt: (input.now ?? new Date()).toISOString(),
  };
  // Credit stock/generated gom vào captionPost/provenance ngay khi dựng;
  // plan procedural trả nguyên, không đổi caption/provenance cũ.
  return withAssetCredits(plan);
}

/**
 * Hạ cấp có chủ đích Format C → B_hook_board khi preflight thoại thất bại
 * TRƯỚC compose/render. Giữ nguyên thời lượng, số cảnh, hook đã duyệt và
 * toàn bộ claim/mechanism; chỉ bỏ narration, audio thành music_only và
 * caption sinh từ objective từng cảnh. Nhờ vậy job vẫn ra video xem được
 * với plan/QA nhất quán, thay vì render dài rồi fail critical
 * FORMAT_C_VOICE_MISSING (job Mpemba 2026-12-18). Trả null nếu plan gốc
 * không phải Format C hoặc rebuild không qua được builder.
 */
export function downgradeDesignPlanToMusicOnly(
  plan: DesignPlan,
  input: Omit<BuildDesignPlanInput, "formatOverride" | "audioMode" | "durationTargetSec" | "sceneCount" | "scriptHook">
): DesignPlan | null {
  if (plan.format !== "C_explainer_voice") return null;
  // Asset stock/generated của plan gốc sống sót qua hạ cấp (credit được
  // builder gom lại vào caption/provenance của plan mới).
  const sceneAssets: Record<number, SceneVisualAsset> = { ...(input.sceneAssets ?? {}) };
  for (const scene of plan.scenes) {
    if (scene.visual.asset) sceneAssets[scene.sceneIndex] = scene.visual.asset;
  }
  const downgraded = buildDesignPlan({
    ...input,
    formatOverride: "B_hook_board",
    audioMode: "music_only",
    durationTargetSec: plan.durationTargetSec,
    sceneCount: plan.scenes.length,
    scriptHook: plan.hook.text,
    sceneAssets,
  });
  if (!downgraded) return null;
  downgraded.accuracyNotes = [
    ...downgraded.accuracyNotes,
    "Hạ cấp Format C → B (music-only) trước render vì provider thoại không dùng được; caption chữ thay narration.",
  ];
  downgraded.provenance = [
    ...downgraded.provenance,
    { sourceId: "voice_preflight_downgrade", kind: "contract", label: "C_explainer_voice → B_hook_board (voice unavailable)" },
  ];
  return downgraded;
}

export function validateDesignPlan(plan: DesignPlan, brief: TopicBrief): DesignPlanValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const claimMap = new Map(brief.claims.map((c) => [c.claimId, c]));
  // Vòng 3: cổng chữ hiển thị dùng chung — biến thô, số chưa chuẩn
  // vi-VN, stat payoff lộ trước mốc payoff đều bị chặn bằng mã rõ.
  // Chỉ số thật trong payoff text mới là stat payoff bị gate; payoff
  // không số thì không suy diễn số claim lõi thành đáp án bị lộ.
  const payoffGateNumbers = payoffGateNumberSet(plan.payoff.text);
  const containsPayoffNumber = (text: string): boolean =>
    numbersIn(text).some((n) => payoffGateNumbers.has(n));
  const checkDisplayText = (label: string, text: string) => {
    if (isRawVariableLabel(text)) {
      errors.push(
        `RAW_VARIABLE_LABEL: ${label} chứa tên biến thô "${text}" — nhãn phải tiếng người (vd "Nhiệt độ kênh sét"), ký hiệu chỉ trong ngoặc`
      );
    }
    if (hasNonViNumberFormat(text)) {
      errors.push(
        `NUMBER_FORMAT_NOT_VI: ${label} chứa số chưa chuẩn vi-VN "${text}" — phân nghìn dấu chấm, thập phân dấu phẩy (20.000 K, 5.772 K)`
      );
    }
  };

  if (plan.schemaVersion !== DESIGN_PLAN_SCHEMA_VERSION) {
    errors.push("schemaVersion không đúng design-plan.v1");
  }
  if (plan.jobId !== brief.jobId) errors.push("jobId không khớp TopicBrief");
  if (brief.coverage.downgrade === "refuse" || brief.coverage.downgrade === "needs_clarification") {
    errors.push(`TopicBrief ${brief.coverage.downgrade} thì không được có DesignPlan`);
  }
  if (
    brief.coverage.downgrade === "explainer_only" &&
    PRECISE_SIMULATION.has(plan.representation)
  ) {
    errors.push(
      `explainer_only không được chọn representation mô phỏng chính xác giả tạo: ${plan.representation}`
    );
  }
  if (!(plan.confidence >= 0 && plan.confidence <= 1)) errors.push("confidence ngoài [0,1]");
  if (words(plan.cover.title).length > 5) errors.push("cover.title vượt 5 từ");
  if (isTruncatedText(plan.cover.title)) {
    errors.push(`cover.title cắt cụt: "${plan.cover.title}"`);
  }
  if (isMetaText(plan.cover.title)) {
    errors.push(`META_TEXT_ON_SCREEN: cover.title chứa chữ meta/planning: "${plan.cover.title}"`);
  }
  if (plan.cover.subtitle) {
    if (isMetaText(plan.cover.subtitle)) {
      errors.push(`META_TEXT_ON_SCREEN: cover.subtitle chứa chữ meta/planning: "${plan.cover.subtitle}"`);
    }
    if (isForeignLanguageText(plan.cover.subtitle, brief.language) ||
        auditOnScreenText(plan.cover.subtitle, brief.language).length > 0) {
      errors.push(
        `FOREIGN_LANGUAGE_TEXT: cover.subtitle "${plan.cover.subtitle}" không đúng ngôn ngữ job (${brief.language})`
      );
    }
    if (isTruncatedText(plan.cover.subtitle)) {
      errors.push(`cover.subtitle cắt cụt: "${plan.cover.subtitle}"`);
    }
  }
  if (/^điều này hoạt động thế nào\??$/i.test(plan.hook.text.trim())) {
    errors.push("hook generic không sát nội dung: hook phải là câu hỏi của chính chủ đề/script");
  }
  if (isTruncatedText(plan.payoff.text)) {
    errors.push(`payoff cắt cụt: "${plan.payoff.text}"`);
  }
  // Payoff là mệnh đề trọn có số liệu thật khi claim có stat: chặn
  // placeholder/biến/mảnh công thức ("N ≈ · giá trị a") bằng mã rõ.
  {
    const payoffClaim = claimMap.get(plan.payoff.claimId);
    const payoffIssues = payoffPropositionIssues(
      plan.payoff.text,
      payoffClaim ? claimDisplayText(payoffClaim) : null
    );
    if (payoffIssues.length > 0) {
      errors.push(
        `PAYOFF_NOT_PROPOSITION: payoff "${plan.payoff.text}" không phải mệnh đề trọn: ${payoffIssues.join("; ")}`
      );
    }
  }
  if (isTruncatedText(plan.hook.text)) {
    errors.push(`hook cắt cụt: "${plan.hook.text}"`);
  }
  if (plan.format !== "A_music_only" && words(plan.hook.text).length > 9) {
    errors.push("hook vượt 9 từ (spec Format B/C)");
  }
  if (plan.format === "A_music_only" && plan.overlayCues.length > 0) {
    errors.push("Format A là đối chứng music_only, không được có overlay cues");
  }
  for (const cue of plan.overlayCues) {
    checkDisplayText(`overlay ${cue.role}`, cue.text);
    if (cue.fromSec < plan.payoff.atSec - 0.01 && containsPayoffNumber(cue.text)) {
      errors.push(
        `PAYOFF_STAT_LEAK: overlay ${cue.role} "${cue.text}" hiện số payoff từ ${cue.fromSec}s trước mốc payoff ${plan.payoff.atSec}s — stat/evidence payoff chỉ hiện sau mốc payoff, trước đó ẩn/dấu hỏi`
      );
    }
    if (cue.role !== "label" && cue.role !== "milestone") {
      errors.push(
        `overlay ${cue.role} chữ lớn giữa khung bị cấm: hook/payoff thuộc cover/caption, khung hình dành cho hình ảnh trực quan`
      );
    }
    if (cue.role === "milestone") {
      if (cue.toSec - cue.fromSec > 2.5) {
        errors.push("overlay milestone hiện quá 2.5s — mốc số chỉ nhấn ngắn hạn, không che chủ thể");
      }
      if (words(cue.text).length > 6 || !/\d/.test(cue.text) ||
          !/[A-Za-zÀ-ỹ%]/.test(cue.text) || isPureNumberText(cue.text) ||
          isGenericMechanismLabel(cue.text)) {
        errors.push(`overlay milestone phải là số kèm đối tượng/đơn vị/mốc ngắn, không badge số trần thiếu đơn vị: "${cue.text}"`);
      }
    }
  }
  for (const milestone of plan.milestones ?? []) {
    checkDisplayText("milestone", milestone.text);
    if (milestone.atSec < plan.payoff.atSec - 0.01 && containsPayoffNumber(milestone.text)) {
      errors.push(
        `PAYOFF_STAT_LEAK: milestone "${milestone.text}" hiện số payoff từ ${milestone.atSec}s trước mốc payoff ${plan.payoff.atSec}s`
      );
    }
    const claim = claimMap.get(milestone.claimId);
    if (!claim || !VERIFIED.has(claim.verifiability)) {
      errors.push(`milestone "${milestone.text}": claimId ${milestone.claimId} không verified`);
      continue;
    }
    const claimNumbers = new Set([
      ...numbersIn(claim.text),
      ...numbersIn(claim.localizedText ?? ""),
    ]);
    for (const n of numbersIn(milestone.text)) {
      if (!claimNumbers.has(n) && !numbersIn(brief.rawTopic).includes(n)) {
        errors.push(`milestone "${milestone.text}": số "${n}" không có trong claim — hứa quá bằng chứng`);
      }
    }
    if (milestone.durationSec > 2.5) {
      errors.push(`milestone "${milestone.text}": durationSec vượt 2.5s`);
    }
    if (!/[A-Za-zÀ-ỹ%]/.test(milestone.text) || isPureNumberText(milestone.text) ||
        isGenericMechanismLabel(milestone.text)) {
      errors.push(
        `MILESTONE_WITHOUT_UNIT: milestone "${milestone.text}" là badge số trần thiếu đơn vị/nhãn đối tượng trọn`
      );
    }
  }
  if (plan.format !== "C_explainer_voice" && plan.audio.mode !== "music_only") {
    errors.push("Format A/B phải music_only");
  }
  if (plan.format === "C_explainer_voice" && plan.audio.mode === "music_only") {
    errors.push("Format C phải có thoại (voice_and_music hoặc voice_only)");
  }
  if (plan.captionPost.hashtags.length < 3 || plan.captionPost.hashtags.length > 5) {
    errors.push("captionPost.hashtags phải 3..5");
  }

  // Hook/payoff phải truy về claim mustShow đã kiểm chứng và không hứa quá:
  // mọi số trong hook/payoff phải nằm trong claim hoặc chính chủ đề gốc.
  const allowedNumbers = new Set([
    ...numbersIn(brief.rawTopic),
    ...numbersIn(brief.coreIdea),
  ]);
  const checkPromise = (
    label: string,
    text: string,
    claimId: string,
    requireMustShow = true
  ) => {
    const claim = claimMap.get(claimId);
    if (!claim) {
      errors.push(`${label}: claimId ${claimId} không tồn tại trong TopicBrief`);
      return;
    }
    if (!VERIFIED.has(claim.verifiability) || (requireMustShow && !claim.mustShowOnScreen)) {
      errors.push(`${label}: claim ${claimId} phải verified${requireMustShow ? " + mustShowOnScreen" : ""}`);
    }
    const claimNumbers = new Set([...numbersIn(claim.text), ...numbersIn(claim.localizedText ?? "")]);
    for (const n of numbersIn(text)) {
      if (!claimNumbers.has(n) && !allowedNumbers.has(n)) {
        errors.push(`${label}: số "${n}" không có trong claim/chủ đề — hứa quá bằng chứng`);
      }
    }
    const foldedText = fold(text);
    const foldedClaim = fold(`${claim.text} ${brief.coreIdea}`);
    for (const w of OVERPROMISE_WORDS) {
      if (foldedText.includes(w) && !foldedClaim.includes(w)) {
        errors.push(`${label}: từ hứa lố "${w}" không có trong claim`);
      }
    }
  };
  checkPromise("hook", plan.hook.text, plan.hook.claimId);
  checkPromise("payoff", plan.payoff.text, plan.payoff.claimId);
  // Hook/payoff không còn hiển thị giữa khung (Abigail 2026-12-14): chúng là
  // metadata nội bộ, audit Việt hóa ở đó chỉ cảnh báo. Chặn cứng áp đúng chữ
  // thật sự hiển thị: cover, caption đăng bài, overlay label trên hình.
  for (const [label, text] of [
    ["hook (metadata)", plan.hook.text],
    ["payoff (metadata)", plan.payoff.text],
  ] as Array<[string, string]>) {
    for (const issue of auditOnScreenText(text, brief.language)) {
      warnings.push(`${label}: ${issue}`);
    }
  }
  for (const [label, text] of [
    ["cover.title", plan.cover.title],
    ...(plan.cover.subtitle ? [["cover.subtitle", plan.cover.subtitle] as [string, string]] : []),
    ["captionPost", plan.captionPost.text],
    ["comment_prompt", plan.loopOrCommentPrompt],
  ] as Array<[string, string]>) {
    checkDisplayText(label, text);
    for (const issue of auditOnScreenText(text, brief.language)) {
      errors.push(`${label}: ${issue}`);
    }
  }
  if (plan.hook.claimId !== plan.payoff.claimId) {
    warnings.push("hook và payoff khác claimId — kiểm tra hook hứa đúng payoff");
  }

  // Storyboard: thứ tự, không vượt thời lượng, claim truy vết, chữ trên hình.
  let decorativeScenes = 0;
  const shownClaimIds = new Set<string>();
  let prevEnd = 0;
  for (const scene of plan.scenes) {
    if (scene.startSec < prevEnd - 0.01) {
      errors.push(`scene ${scene.sceneIndex}: chồng thời gian với scene trước`);
    }
    if (scene.endSec <= scene.startSec) {
      errors.push(`scene ${scene.sceneIndex}: endSec phải lớn hơn startSec`);
    }
    if (scene.endSec > plan.durationTargetSec + 0.01) {
      errors.push(
        `scene ${scene.sceneIndex}: vượt thời lượng ${plan.durationTargetSec}s (end ${scene.endSec}s)`
      );
    }
    prevEnd = Math.max(prevEnd, scene.endSec);
    if (scene.claimIds.length === 0) {
      decorativeScenes += 1;
      if (scene.visual.onScreenText.some((t) => numbersIn(t).length > 0)) {
        errors.push(`scene ${scene.sceneIndex}: scene trang trí không được chứa số liệu`);
      }
    }
    for (const id of scene.claimIds) {
      const claim = claimMap.get(id);
      if (!claim) errors.push(`scene ${scene.sceneIndex}: claimId ${id} không tồn tại`);
      else if (!VERIFIED.has(claim.verifiability)) {
        errors.push(`scene ${scene.sceneIndex}: claim ${id} chưa kiểm chứng (${claim.verifiability})`);
      } else shownClaimIds.add(id);
    }
    for (const overlay of scene.overlayTexts) {
      if (overlay.startSec < scene.startSec - 0.01 || overlay.endSec > scene.endSec + 0.01) {
        errors.push(`scene ${scene.sceneIndex}: overlay ${overlay.role} nằm ngoài scene`);
      }
      if (overlay.role === "comment_prompt") continue;
      if (!overlay.claimId) {
        errors.push(`scene ${scene.sceneIndex}: overlay ${overlay.role} thiếu claimId`);
      } else {
        checkPromise(
          `overlay ${overlay.role}`,
          overlay.text,
          overlay.claimId,
          overlay.role !== "milestone"
        );
      }
    }
    if (plan.format !== "C_explainer_voice" && scene.narration) {
      errors.push(`scene ${scene.sceneIndex}: Format A/B không có narration`);
    }
    scene.captionCues.forEach((cue, cueIdx) => {
      // Karaoke: chỉ cue đầu scene bắt đầu viết thường mới là mảnh cụt;
      // cụm nối tiếp của cùng câu viết thường là nhịp đọc hợp lệ.
      if (cueIdx === 0 && /^[a-zàáâãèéêìíòóôõùúýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(cue.text.trim())) {
        errors.push(`scene ${scene.sceneIndex}: caption cue bắt đầu bằng mảnh câu viết thường: "${cue.text}"`);
      }
      // Caption sourced tiếng Anh chưa dịch do lớp localization/QA ghi
      // nhận riêng; validator plan chỉ chặn ký tự rác trong caption.
      if (/\|/.test(cue.text)) {
        errors.push(`scene ${scene.sceneIndex}: caption cue chứa ký tự phân đoạn "|": "${cue.text}"`);
      }
      if (cue.text.length > 52) {
        errors.push(`scene ${scene.sceneIndex}: caption cue vượt 2 dòng x 26 ký tự`);
      }
      if (words(cue.text).length > 8) {
        errors.push(
          `scene ${scene.sceneIndex}: caption cue ${words(cue.text).length} từ — caption cụm nghĩa 4-7 từ đổi nhịp thường xuyên, không câu dài đứng yên: "${cue.text}"`
        );
      }
      if (cue.endSec > plan.durationTargetSec + 0.01) {
        errors.push(`scene ${scene.sceneIndex}: caption cue vượt thời lượng`);
      }
      checkDisplayText(`scene ${scene.sceneIndex} caption`, cue.text);
      if (isCaptionChunkFragment(cue.text)) {
        errors.push(
          `CAPTION_CHUNK_FRAGMENT: scene ${scene.sceneIndex}: caption chunk bắt đầu bằng mảnh từ ghép: "${cue.text}" — chunker phải cắt theo cụm nghĩa, không tách từ ghép`
        );
      }
      const prevCue = scene.captionCues[cueIdx - 1]?.text.trim() ?? "";
      if (prevCue && fold(prevCue).replace(/\s+/g, " ") === fold(cue.text.trim()).replace(/\s+/g, " ")) {
        errors.push(
          `CAPTION_CHUNK_REPEATED: scene ${scene.sceneIndex}: caption chunk lặp liên tiếp: "${cue.text}"`
        );
      }
      if (prevCue) {
        const prevFold = fold(prevCue).replace(/[?.!,;:]+$/, "");
        const curFold = fold(cue.text.trim());
        const splitCompound = CAPTION_COMPOUNDS.some((compound) => {
          const parts = fold(compound).split(" ");
          for (let k = 1; k < parts.length; k++) {
            // Biên từ thật: "chiều | Làm" không phải tách "hiểu lầm"
            // (fold "chieu" chứa "hieu" + "lam") — so khớp nguyên từ.
            const prefix = parts.slice(0, k).join(" ");
            const suffix = parts.slice(k).join(" ");
            if ((prevFold === prefix || prevFold.endsWith(` ${prefix}`)) &&
                (curFold === suffix || curFold.startsWith(`${suffix} `) ||
                 curFold.startsWith(`${suffix}.`) || curFold.startsWith(`${suffix},`))) {
              return true;
            }
          }
          return false;
        });
        if (splitCompound) {
          errors.push(
            `CAPTION_CHUNK_FRAGMENT: scene ${scene.sceneIndex}: caption tách từ ghép qua biên chunk: "${prevCue}" | "${cue.text}"`
          );
        }
      }
    });
  }
  // Hình trực quan theo cơ chế (Abigail 2026-12-15 bỏ đường mắt): mỗi
  // cảnh phải có grammar riêng, không timeline chấm tròn cho mọi cảnh,
  // và chữ trên màn hình cấm planning language nội bộ.
  const PLANNING_TEXT = /thân bài cảnh|chứng minh bằng|claim truy|chủ thể động dẫn mắt|chừa khoảng trống|hook nghịch lý|payoff sớm|anchor badge|scene \d+\/|cảnh \d+:/i;
  for (const scene of plan.scenes) {
    if (!scene.visual.grammar) {
      errors.push(`scene ${scene.sceneIndex}: thiếu visual.grammar hình trực quan theo cơ chế`);
    }
    // Chữ phải sát visual: mechanism gắn claim của scene, phần tử thật,
    // mọi anchor neo vào phần tử đang hiện; chữ cơ chế không có visual
    // tương ứng hoặc nhãn treo/cụt đều bị chặn ở planner.
    const mech = scene.visual.mechanism;
    if (!mech) {
      errors.push(`scene ${scene.sceneIndex}: thiếu visual.mechanism (chữ không neo visual)`);
    } else {
      if (!scene.claimIds.includes(mech.claimId)) {
        errors.push(`scene ${scene.sceneIndex}: mechanism claimId ${mech.claimId} không thuộc claim của scene`);
      }
      if (!isSupportedMechanismPrimitive(mech.primitive)) {
        errors.push(
          `UNKNOWN_MECHANISM_PRIMITIVE: scene ${scene.sceneIndex}: primitive "${mech.primitive}" không thuộc registry renderer (${SCENE_MECHANISM_PRIMITIVES.join(", ")})`
        );
      }
      if (!mech.elements.length || mech.elements.some((e) => !e.trim() || isTruncatedText(e))) {
        errors.push(`scene ${scene.sceneIndex}: mechanism.elements trống/cụt`);
      }
      for (const element of mech.elements) {
        if (isMechanismElementFragment(element)) {
          errors.push(
            `MECHANISM_ELEMENT_FRAGMENT: scene ${scene.sceneIndex}: element "${element}" là mảnh từ/cụm cụt — element phải là cụm danh từ trọn, không bắt đầu nhưng/khi/trong/để/vì/nên, không mảnh một từ động/trạng/liên từ`
          );
        } else if (isMetaText(element)) {
          errors.push(`META_TEXT_ON_SCREEN: scene ${scene.sceneIndex}: mechanism element chứa chữ meta: "${element}"`);
        } else if (isNonPhysicalMechanismElement(element)) {
          errors.push(
            `MECHANISM_ELEMENT_NOT_PHYSICAL: scene ${scene.sceneIndex}: element "${element}" là số thuần/hook/câu hỏi/nhãn vai, không phải vật thể/khái niệm thật`
          );
        }
      }
      if (!mech.process.trim() || isTruncatedText(mech.process)) {
        errors.push(`scene ${scene.sceneIndex}: mechanism.process trống/cụt`);
      }
      if (isMetaText(mech.process)) {
        errors.push(`META_TEXT_ON_SCREEN: scene ${scene.sceneIndex}: mechanism.process chứa chữ meta/planning: "${mech.process}"`);
      }
      checkDisplayText(`scene ${scene.sceneIndex} mechanism.process`, mech.process);
      if (scene.startSec < plan.payoff.atSec - 0.01 && containsPayoffNumber(mech.process)) {
        errors.push(
          `PAYOFF_STAT_LEAK: scene ${scene.sceneIndex}: mechanism.process hiện số payoff trước mốc payoff ${plan.payoff.atSec}s: "${mech.process}"`
        );
      }
      // SceneGraph DSL: có graph thì phải qua contract scene-graph.v1
      // (label neo elements, không orphan/kind/relation lạ, state chuẩn);
      // graph vắng mặt vẫn hợp lệ cho plan cũ. Context claim/objective/
      // process của chính scene là bắt buộc để cổng
      // SCENE_GRAPH_IRRELEVANT_PRIMITIVE chặn cứng primitive lạc họ
      // (wave/balance/orbit/plasma sét) thay vì chỉ suy từ elements.
      if (mech.graph !== undefined) {
        const mechClaim = claimMap.get(mech.claimId);
        for (const graphError of validateSceneGraph(mech.graph, mech.elements, {
          // Bản hiển thị (v_quỹ đạo -> vận tốc quỹ đạo) + bản gốc:
          // derive graph xét claimDisplayText, validator xét cùng ngữ
          // cảnh đó mới không chặn orbit ISS oan vì tên biến thô.
          claimText: mechClaim
            ? `${humanizeVariableLabels(claimDisplayText(mechClaim))} ${mechClaim.text}`.trim()
            : "",
          objective: scene.objective,
          process: mech.process,
        })) {
          errors.push(`scene ${scene.sceneIndex}: ${graphError}`);
        }
      }
      const anchors = scene.visual.textAnchors ?? [];
      if (anchors.length === 0) {
        errors.push(`scene ${scene.sceneIndex}: thiếu textAnchors (chữ treo không neo phần tử visual)`);
      }
      for (const anchor of anchors) {
        if (!mech.elements.includes(anchor.element)) {
          errors.push(
            `scene ${scene.sceneIndex}: chữ "${anchor.text}" neo phần tử "${anchor.element}" không có trên visual (${mech.elements.join(", ")})`
          );
        }
        if (anchor.claimId !== mech.claimId) {
          errors.push(`scene ${scene.sceneIndex}: textAnchor claimId lệch mechanism claimId`);
        }
        if (isTruncatedText(anchor.text)) {
          errors.push(`scene ${scene.sceneIndex}: textAnchor cắt cụt: "${anchor.text}"`);
        }
        if (isMetaText(anchor.text) || isMetaText(anchor.mechanism) || isMetaText(anchor.element)) {
          errors.push(
            `META_TEXT_ON_SCREEN: scene ${scene.sceneIndex}: textAnchor chứa chữ meta/planning: "${anchor.text}" / "${anchor.mechanism}"`
          );
        }
        if (isTextAnchorTautology(anchor.text, anchor.element)) {
          errors.push(
            `TEXT_ANCHOR_TAUTOLOGY: scene ${scene.sceneIndex}: chữ "${anchor.text}" chỉ lặp lại phần tử "${anchor.element}", không mô tả cơ chế`
          );
        }
        checkDisplayText(`scene ${scene.sceneIndex} textAnchor`, anchor.text);
        checkDisplayText(`scene ${scene.sceneIndex} textAnchor.element`, anchor.element);
        if (scene.startSec < plan.payoff.atSec - 0.01 && containsPayoffNumber(anchor.text)) {
          errors.push(
            `PAYOFF_STAT_LEAK: scene ${scene.sceneIndex}: textAnchor hiện số payoff trước mốc payoff ${plan.payoff.atSec}s: "${anchor.text}"`
          );
        }
      }
    }
    // Asset stock/generated: license/attribution/provenance/mechanism
    // khớp/region là cổng chặn cứng. Asset không thay mechanism — scene
    // có asset mà thiếu mechanism/anchors vẫn lỗi ở khối trên như cũ.
    if (scene.visual.asset) {
      for (const assetError of validateSceneVisualAsset(
        scene.visual.asset,
        mech?.elements ?? null
      )) {
        errors.push(`scene ${scene.sceneIndex}: ${assetError}`);
      }
      if (scene.visual.asset.source !== "procedural" &&
          !scene.visual.asset.path && !scene.visual.asset.url) {
        warnings.push(
          `scene ${scene.sceneIndex}: asset ${scene.visual.asset.source} chưa có path/url — renderer chưa có file để vẽ`
        );
      }
      if (scene.visual.asset.source === "licensed_stock" &&
          scene.visual.asset.attribution &&
          !assetCreditPresent(plan, scene.visual.asset)) {
        warnings.push(
          `scene ${scene.sceneIndex}: ASSET_CREDIT_MISSING credit stock chưa có trong captionPost/provenance (gọi withAssetCredits) — QA sẽ chặn publishable`
        );
      }
    }
    const sceneEventLabels = new Map<string, number>();
    for (const ev of scene.visual.events ?? []) {
      if (isTruncatedText(ev.label) || /\.\.\.|…/.test(ev.label)) {
        errors.push(`scene ${scene.sceneIndex}: nhãn bước cụt/placeholder: "${ev.label}"`);
      }
      if (isMetaText(ev.label)) {
        errors.push(`META_TEXT_ON_SCREEN: scene ${scene.sceneIndex}: nhãn bước chứa chữ meta: "${ev.label}"`);
      }
      if (isPureNumberText(ev.label) || isGenericRoleLabel(ev.label) ||
          isGenericMechanismLabel(ev.label) || hasMaskedStatPlaceholder(ev.label)) {
        errors.push(
          `STEP_LABEL_NOT_CONTENT: scene ${scene.sceneIndex}: nhãn bước "${ev.label}" là số thuần/nhãn vai/nhãn generic ghép máy móc, không neo nội dung cơ chế`
        );
      }
      if (isStepLabelFragment(ev.label)) {
        errors.push(
          `STEP_LABEL_FRAGMENT: scene ${scene.sceneIndex}: nhãn bước "${ev.label}" là mảnh cụt — nhãn bước phải là mệnh đề trọn`
        );
      }
      checkDisplayText(`scene ${scene.sceneIndex} nhãn bước`, ev.label);
      if (scene.startSec < plan.payoff.atSec - 0.01 && containsPayoffNumber(ev.label)) {
        errors.push(
          `PAYOFF_STAT_LEAK: scene ${scene.sceneIndex}: nhãn bước "${ev.label}" hiện số payoff trước mốc payoff ${plan.payoff.atSec}s`
        );
      }
      const key = ev.label.trim().toLowerCase();
      if (key) sceneEventLabels.set(key, (sceneEventLabels.get(key) ?? 0) + 1);
    }
    for (const [label, count] of sceneEventLabels) {
      if (count > 1) {
        errors.push(
          `STEP_LABEL_REPEATED: scene ${scene.sceneIndex}: nhãn bước "${label}" lặp nguyên văn ${count} lần trong một scene`
        );
      }
    }
    // Caption vỡ cụm: bắt đầu bằng mảnh đơn vị, hoặc số tách khỏi đơn vị.
    scene.captionCues.forEach((cue, cueIdx) => {
      const t = cue.text.trim();
      if (/^(độ\s*[CF]\b|°[CF]\b|phần trăm\b)/i.test(t)) {
        errors.push(`scene ${scene.sceneIndex}: caption vỡ cụm số+đơn vị: "${t}"`);
      }
      const next = scene.captionCues[cueIdx + 1]?.text.trim() ?? "";
      if (/\d$/.test(t) && /^(độ|°|%|phần trăm|giây|phút|lần|bước)/i.test(next)) {
        errors.push(`scene ${scene.sceneIndex}: caption tách số khỏi đơn vị: "${t}" | "${next}"`);
      }
      if (/hiệu ứng$/i.test(t) && /^[A-ZÀ-Ỹ]/.test(next)) {
        errors.push(`scene ${scene.sceneIndex}: caption tách tên riêng: "${t}" | "${next}"`);
      }
    });
    // Số trong narration phải truy về claim của scene/chủ đề.
    if (scene.narration) {
      const allowed = new Set<string>([...allowedNumbers]);
      // Số truy về bất kỳ claim nào của brief (narration được nhắc số
      // của claim khác trong cùng video), không chỉ claim của scene.
      for (const claim of brief.claims) {
        numbersIn(claim.text).forEach((n) => allowed.add(n));
        numbersIn(claim.localizedText ?? "").forEach((n) => allowed.add(n));
      }
      // Số ví dụ suy ra trong plan (board/milestone/label đã qua cổng
      // claim) được narration nhắc lại; số chỉ có trong script mà không
      // ở claim/board nào (70°C Mpemba) vẫn bị chặn.
      for (const sc of plan.scenes) {
        for (const t of [...sc.visual.labels, ...sc.visual.onScreenText]) {
          numbersIn(t).forEach((n) => allowed.add(n));
        }
      }
      for (const m of plan.milestones ?? []) numbersIn(m.text).forEach((n) => allowed.add(n));
      for (const n of numbersIn(scene.narration)) {
        if (!allowed.has(n)) {
          // Cảnh báo ở planner (số ví dụ suy ra có thể hợp lệ), cổng QA
          // sát nội dung chặn publishable nếu không truy được evidence.
          warnings.push(
            `scene ${scene.sceneIndex}: số "${n}" trong narration không truy về claim/evidence`
          );
        }
      }
    }
    for (const text of [...scene.visual.onScreenText, ...scene.visual.labels]) {
      checkDisplayText(`scene ${scene.sceneIndex} label`, text);
      if (isGenericMechanismLabel(text)) {
        errors.push(
          `GENERIC_MECHANISM_LABEL: scene ${scene.sceneIndex}: nhãn "${text}" ghép máy móc từ đối tượng generic, không phải đối tượng thật của claim`
        );
      }
      if (scene.startSec < plan.payoff.atSec - 0.01 && containsPayoffNumber(text)) {
        errors.push(
          `PAYOFF_STAT_LEAK: scene ${scene.sceneIndex}: nhãn/stat "${text}" hiện số payoff trước mốc payoff ${plan.payoff.atSec}s — trước mốc chỉ ẩn/dấu hỏi`
        );
      }
    }
    for (const text of [scene.objective, ...scene.visual.onScreenText, ...scene.visual.labels]) {
      if (PLANNING_TEXT.test(text) || isMetaText(text)) {
        errors.push(
          `META_TEXT_ON_SCREEN: scene ${scene.sceneIndex}: planning/meta text nội bộ lọt lên màn hình: "${text}"`
        );
      }
    }
    if (isGenericRoleLabel(scene.objective)) {
      errors.push(
        `META_TEXT_ON_SCREEN: scene ${scene.sceneIndex}: objective chỉ là nhãn vai "${scene.objective}", không có nội dung claim`
      );
    }
  }
  // Nhãn bước lặp toàn plan: >2 lần nguyên văn là vòng lặp nhãn, không
  // phải tiến triển nội dung (job băng nổi lặp x4 mỗi scene, nhiều scene).
  {
    const planEventLabels = new Map<string, number>();
    for (const scene of plan.scenes) {
      for (const ev of scene.visual.events ?? []) {
        const key = ev.label.trim().toLowerCase();
        if (key) planEventLabels.set(key, (planEventLabels.get(key) ?? 0) + 1);
      }
    }
    for (const [label, count] of planEventLabels) {
      if (count > 1) {
        errors.push(
          `STEP_LABEL_REPEATED: nhãn bước "${label}" lặp nguyên văn ${count} lần toàn plan — dedupe toàn plan, mỗi nhãn bước chỉ hiện một lần`
        );
      }
    }
    const mechanismKeys = new Map<string, number>();
    for (const scene of plan.scenes) {
      const mech = scene.visual.mechanism;
      if (!mech) continue;
      const key = `${mech.primitive}|${mech.elements.join(",")}|${mech.process}`;
      mechanismKeys.set(key, (mechanismKeys.get(key) ?? 0) + 1);
    }
    for (const [key, count] of mechanismKeys) {
      if (count >= 3) {
        errors.push(
          `MECHANISM_REPEATED: mechanism giống hệt ${count} scene (${key}) — mechanism/process phải đa dạng theo mệnh đề scene, không giống hệt >=3 scene`
        );
      }
    }
    // Scene graph lặp nguyên trạng (cùng kind+label+edge) >=3 scene
    // claim/objective khác là hình không đổi theo nội dung, kể cả khi
    // process viết khác (job Avogadro graph lặp scene 0,3,9).
    const graphGroups = new Map<string, typeof plan.scenes>();
    for (const scene of plan.scenes) {
      const graph = scene.visual.mechanism?.graph;
      if (!graph) continue;
      const sig = sceneGraphSignature(graph);
      graphGroups.set(sig, [...(graphGroups.get(sig) ?? []), scene]);
    }
    for (const group of graphGroups.values()) {
      if (group.length >= 3 &&
          (new Set(group.map((s) => s.objective)).size >= 2 ||
           new Set(group.flatMap((s) => s.claimIds)).size >= 2)) {
        errors.push(
          `VISUAL_REPEATED_ACROSS_CLAIMS: scene graph lặp nguyên trạng qua ${group.length} scene (scene ${group.map((s) => s.sceneIndex).join(",")}) trong khi claim/objective khác — builder/repair phải đổi biến thể hình thật`
        );
      }
    }
  }
  if (
    plan.scenes.length >= 6 &&
    plan.representation !== "algorithm_board" &&
    plan.representation !== "domain_simulation"
  ) {
    const grammars = new Set(plan.scenes.map((sc) => sc.visual.grammar));
    if (grammars.size < 3) {
      errors.push(`hình trực quan chỉ có ${grammars.size} grammar (${[...grammars].join(",")}) — mỗi cảnh một hình theo cơ chế, cần >=3`);
    }
    const timelineCount = plan.scenes.filter((sc) => sc.visual.grammar === "timeline").length;
    if (timelineCount > Math.ceil(plan.scenes.length / 3)) {
      errors.push(`timeline chấm tròn chiếm ${timelineCount}/${plan.scenes.length} cảnh — timeline chỉ cho mốc lịch sử thật`);
    }
  }
  // Khung hình động (ca dơi 2026-12-15): bố cục luân phiên >=3 mode và
  // sự kiện hình mỗi <=2.2s trong cảnh — khung cứng/panel tĩnh bị chặn
  // ngay ở planner, không đợi render xong mới phát hiện.
  if (plan.scenes.length >= 6) {
    const layouts = new Set(plan.scenes.map((sc) => sc.visual.layoutMode).filter(Boolean));
    if (layouts.size < 3) {
      errors.push(`STATIC_LAYOUT: chỉ ${layouts.size} bố cục (${[...layouts].join(",") || "thiếu"}) cho ${plan.scenes.length} cảnh — cần >=3 mode luân phiên theo beat`);
    }
    let sameRun = 1;
    for (let i = 1; i < plan.scenes.length; i++) {
      sameRun = plan.scenes[i]!.visual.layoutMode &&
        plan.scenes[i]!.visual.layoutMode === plan.scenes[i - 1]!.visual.layoutMode
        ? sameRun + 1 : 1;
      if (sameRun > 2) {
        errors.push(`STATIC_LAYOUT: bố cục ${plan.scenes[i]!.visual.layoutMode} đứng yên ${sameRun} cảnh liên tiếp`);
        break;
      }
    }
  }
  for (const scene of plan.scenes) {
    const span = scene.endSec - scene.startSec;
    if (span >= 3.5) {
      const gap = maxVisualEventGapSec(span, scene.visual.events);
      if (gap > 2.2) {
        errors.push(`LOW_VISUAL_EVENT_DENSITY: scene ${scene.sceneIndex} (${span.toFixed(1)}s) có khoảng trống sự kiện hình ${gap}s > 2.2s — chữ/hình phải xuất hiện-thay đổi mỗi ~1.2-2s`);
      }
      if ((scene.visual.events ?? []).some((e) => !e.label.trim())) {
        errors.push(`scene ${scene.sceneIndex}: sự kiện hình thiếu nhãn truy về claim`);
      }
    }
  }
  // Cấm lặp cảnh (ca Birthday 3 cảnh gốc lặp 5 vòng thành 15): hash nội
  // dung scene — objective/narration/caption/hình trùng nguyên văn là lỗi.
  {
    const seenScene = new Map<string, number>();
    for (const scene of plan.scenes) {
      const key = [scene.objective, scene.narration ?? "", scene.captionCues.map((c) => c.text).join(" "), scene.visual.description]
        .join("|").toLowerCase().replace(/\s+/g, " ").trim();
      const prev = seenScene.get(key);
      if (prev !== undefined) {
        errors.push(`SCENE_REPEATED: scene ${scene.sceneIndex} lặp nguyên scene ${prev} (objective/narration/caption/hình) — 90s phải tiến triển ý mới, không loop`);
      } else seenScene.set(key, scene.sceneIndex);
      for (const cue of scene.captionCues) {
        const t = cue.text.trim();
        if (/^[—\-–]/.test(t)) errors.push(`scene ${scene.sceneIndex}: caption bắt đầu bằng dấu gạch mảnh cụt: "${t}"`);
        if (words(t).length === 1 && !/^\d/.test(t)) errors.push(`scene ${scene.sceneIndex}: caption một từ cụt: "${t}"`);
      }
    }
    const narrations = plan.scenes.map((sc) => (sc.narration ?? "").trim().toLowerCase()).filter(Boolean);
    if (new Set(narrations).size !== narrations.length) {
      errors.push("SCENE_REPEATED: narration trùng lặp giữa các scene — mỗi scene một ý tiến triển mới");
    }
  }
  if (decorativeScenes > 1) errors.push("tối đa 1 scene trang trí không claim");
  if (plan.scenes.length === 0) errors.push("storyboard trống");
  if (plan.scenes[0] && plan.scenes[0].startSec !== 0) {
    errors.push("scene đầu phải bắt đầu ở 0s (hook từ frame đầu)");
  }
  for (const claim of brief.claims) {
    if (claim.mustShowOnScreen && VERIFIED.has(claim.verifiability) && !shownClaimIds.has(claim.claimId)) {
      warnings.push(`${claim.claimId}: mustShowOnScreen nhưng chưa xuất hiện trong storyboard`);
    }
  }
  if (!plan.visualGrammar) errors.push("visualGrammar thiếu: mọi chủ đề phải có grammar hình động theo cơ chế, không concept-map hộp chữ tĩnh");
  if (plan.payoff.atSec > plan.durationTargetSec) errors.push("payoff.atSec vượt thời lượng");
  if (plan.anchorBadge) {
    checkPromise("anchorBadge", plan.anchorBadge.text, plan.anchorBadge.claimId, false);
    checkDisplayText("anchorBadge", plan.anchorBadge.text);
    if (containsPayoffNumber(plan.anchorBadge.text) &&
        (plan.anchorBadge.startSec === undefined ||
         plan.anchorBadge.startSec < plan.payoff.atSec - 0.01)) {
      errors.push(
        `PAYOFF_STAT_LEAK: anchorBadge "${plan.anchorBadge.text}" chứa số payoff nhưng startSec=${plan.anchorBadge.startSec ?? "thiếu"} trước mốc payoff ${plan.payoff.atSec}s — badge chỉ hiện text thật từ startSec >= payoff, trước đó ẩn/dấu hỏi`
      );
    }
  }
  if (plan.payoffEarly) {
    checkDisplayText("payoffEarly", plan.payoffEarly.text);
    if (plan.payoffEarly.atSec < plan.payoff.atSec - 0.01 &&
        containsPayoffNumber(plan.payoffEarly.text)) {
      errors.push(
        `PAYOFF_STAT_LEAK: payoffEarly hiện stat payoff từ ${plan.payoffEarly.atSec}s trước mốc payoff ${plan.payoff.atSec}s — stat/evidence payoff chỉ hiện sau mốc payoff`
      );
    }
  }
  if (plan.challengeEnding) {
    checkPromise("challengeEnding", plan.challengeEnding.text, plan.challengeEnding.claimId, false);
  }

  return {
    valid: errors.length === 0,
    gate: errors.length === 0 ? "proceed" : "blocked",
    errors,
    warnings,
  };
}
