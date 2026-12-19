/**
 * SceneGraph DSL — đồ thị cảnh có kiểu cho renderer/QA/bridge (contract
 * "scene-graph.v1"). SceneMechanism.graph mô tả vật thể/quan hệ thật của
 * cảnh (bể chứa, chất lỏng, khối nổi, mũi tên lực, cột so sánh...) thay vì
 * để renderer đoán từ primitive + elements. Python/QA/bridge dựa vào đúng
 * contract này: version/seed/nodes/edges, kind/relation trong registry,
 * label neo mechanism.elements, state chuẩn hoá.
 *
 * Module này KHÔNG import designPlan (designPlan import ngược lại) để tránh
 * vòng lặp: mechanism vào deriveSceneGraph là cấu trúc tối thiểu
 * {primitive, elements, process}.
 */
import { numbersIn } from "./numbers.js";

export const SCENE_GRAPH_VERSION = "scene-graph.v1" as const;

export type SceneGraphNodeKind =
  | "container"
  | "liquid"
  | "solid_block"
  | "particle_field"
  | "node_link"
  | "layer_stack"
  | "bar_compare"
  | "number_line"
  | "grid_cells"
  | "arrow_flow"
  | "thermometer"
  | "balance"
  | "wave"
  | "orbit"
  | "timeline_steps"
  | "tree_nodes"
  | "concept_node";

export const SCENE_GRAPH_NODE_KINDS: readonly SceneGraphNodeKind[] = [
  "container",
  "liquid",
  "solid_block",
  "particle_field",
  "node_link",
  "layer_stack",
  "bar_compare",
  "number_line",
  "grid_cells",
  "arrow_flow",
  "thermometer",
  "balance",
  "wave",
  "orbit",
  "timeline_steps",
  "tree_nodes",
  "concept_node",
] as const;

export type SceneGraphEdgeRelation =
  | "inside"
  | "above"
  | "below"
  | "beside"
  | "flows_to"
  | "connects"
  | "contrasts"
  | "causes";

export const SCENE_GRAPH_EDGE_RELATIONS: readonly SceneGraphEdgeRelation[] = [
  "inside",
  "above",
  "below",
  "beside",
  "flows_to",
  "connects",
  "contrasts",
  "causes",
] as const;

export type SceneGraphTone =
  | "hot"
  | "cold"
  | "neutral"
  | "accent"
  | "positive"
  | "negative";

export interface SceneGraphNodeState {
  temperature?: number;
  /** Mực/độ đầy chuẩn hoá 0..1. */
  level?: number;
  /** Tỉ lệ chuẩn hoá 0..1 (vd phần chìm của vật nổi). */
  ratio?: number;
  value?: number;
  tone?: SceneGraphTone;
}

export interface SceneGraphNode {
  id: string;
  kind: SceneGraphNodeKind;
  label: string;
  role?: string;
  state?: SceneGraphNodeState;
  values?: number[];
}

export interface SceneGraphEdge {
  from: string;
  to: string;
  relation: SceneGraphEdgeRelation;
  label?: string;
}

export interface SceneGraph {
  version: typeof SCENE_GRAPH_VERSION;
  seed: number;
  nodes: SceneGraphNode[];
  edges: SceneGraphEdge[];
}

/** Mechanism tối thiểu deriveSceneGraph cần (SceneMechanism thỏa cấu trúc). */
export interface SceneGraphMechanismInput {
  primitive: string;
  elements: string[];
  process: string;
}

function fold(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/** Chữ meta/planning nội bộ — đồng bộ ý với isMetaText của designPlan. */
const META_LABEL_PATTERNS: RegExp[] = [
  /\bboard\b/i,
  /\bplan\b/i,
  /\bscene\b/i,
  /\bfallback\b/i,
  /text_board|process_flow|two_state|mechanism_full|comparison_split|step_build|zoom_callout|scene-graph|scene_graph/i,
  /hiện dần/i,
  /đúng plan|theo plan|theo scene|trong scene|scene này/i,
  /\boverlay\b|\bcaption cue\b/i,
];

function isMetaLabel(text: string): boolean {
  return META_LABEL_PATTERNS.some((re) => re.test(text));
}

/** Số thuần (kèm đơn vị/% trần) — không phải vật thể/khái niệm visual. */
function isPureNumberLabel(text: string): boolean {
  const t = text.trim();
  if (!t || !/\d/.test(t)) return false;
  return (
    /^[\d\s.,%‰°+\-*/=<>≈≤≥:;()^]+$/.test(t) ||
    /^\d[\d.,]*\s*(%|g\/cm³|g\/cm3|kg\/m³|kg\/m3|°c|độ c)$/i.test(t)
  );
}

const TONES: readonly string[] = ["hot", "cold", "neutral", "accent", "positive", "negative"];

/**
 * Mảnh từ đơn lẻ không phải khái niệm trọn (bị cắt khỏi cụm như
 * "Mặt Trời" -> "trời", "đốt nóng" -> "đốt"). Node không bao giờ mang
 * nhãn mảnh nguyên văn; builder mở rộng thành cụm trọn từ ngữ cảnh.
 */
const FRAGMENT_WORDS = new Set([
  "troi", "dot", "mat", "be", "nong", "lanh", "am", "chay", "hut", "day",
  "keo", "quay", "truyen", "phat", "hap", "sinh", "tang", "giam", "no",
  "tan", "dong", "chuyen", "bien", "xay", "dien", "giu", "mang", "dua",
  "lam", "gay", "tao", "chua", "gom", "nam", "sang", "toi", "cao", "thap",
]);
const VERB_FRAGMENT_WORDS = new Set([
  "dot", "chay", "hut", "day", "keo", "quay", "truyen", "phat", "hap",
  "sinh", "tang", "giam", "no", "tan", "chuyen", "bien", "lam", "gay", "tao",
]);

/** Tên biến thô (t_sét, ΔT, v0, x_1) — không bao giờ lên nhãn node. */
export function isRawVariableLabel(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return false;
  if (/[Δδ]/.test(t)) return true;
  return t
    .split(/\s+/)
    .some((tok) => /^[A-Za-zÀ-ỹ][\wÀ-ỹ]*_[\wÀ-ỹ]+$/.test(tok) || /^[a-zA-Z]\d+$/.test(tok));
}

/** Element/nhãn là mảnh từ đơn hoặc tên biến thô, không phải cụm trọn. */
export function isFragmentLabel(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return true;
  if (isRawVariableLabel(t)) return true;
  const words = t.split(/\s+/);
  return words.length === 1 && FRAGMENT_WORDS.has(fold(words[0]!));
}

/** Cụm trọn thay tên biến thô theo ngữ cảnh (ΔT -> chênh lệch nhiệt độ). */
function rawVariablePhrase(text: string, foldedContext: string): string {
  const t = fold(text);
  if (/[Δδ]/.test(text) || /(^|_)dt$|delta/.test(t)) return "chênh lệch nhiệt độ";
  if (/set|plasma/.test(t)) return "nhiệt độ kênh sét";
  if (/^t(_|$)/.test(t) || /nhiet/.test(t)) return "nhiệt độ đang xét";
  if (/^v(_|$)|van toc/.test(t)) return "vận tốc đang xét";
  if (/^p(_|$)|ap suat/.test(t)) return "áp suất đang xét";
  if (/set|plasma|ion/.test(foldedContext)) return "nhiệt độ kênh sét";
  return "đại lượng đang xét";
}

/** Lọc tên biến thô khỏi nhãn bất kỳ, thay bằng cụm trọn. */
function sanitizeNodeLabel(label: string, foldedContext = ""): string {
  let out = String(label || "").replace(/\s+/g, " ").trim();
  out = out.replace(/Δ\s*T\b/g, "chênh lệch nhiệt độ").replace(/[Δδ]/g, "chênh lệch ");
  out = out
    .split(/\s+/)
    .map((tok) =>
      /^[A-Za-zÀ-ỹ][\wÀ-ỹ]*_[\wÀ-ỹ]+$/.test(tok) || /^[a-zA-Z]\d+$/.test(tok)
        ? rawVariablePhrase(tok, foldedContext)
        : tok
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}

/**
 * Cổng liên quan primitive (vòng 3): wave/balance/orbit/plasma chỉ hợp lệ
 * khi ngữ cảnh THẬT về họ đó. Nhận diện chặt trên text đã fold:
 * - "sóng xung kích"/"tiếng sấm" bị gỡ trước khi xét wave: nhắc thoáng
 *   qua trong claim sét không biến scene thành sóng âm; chỉ khi scene
 *   thật về âm thanh lan truyền/dao động môi trường mới có wave.
 * - "nóng hơn/gấp" và "lực" trơ không thành balance: cần cân bằng
 *   lực/khối lượng/mô-men/đòn bẩy thật; "cân bằng nhiệt/hóa học" bị gỡ.
 * - "Mặt Trời/quay" trơ không thành orbit: cần quỹ đạo/quay quanh thật.
 */
function stripIncidental(folded: string): string {
  return folded
    .replace(/song xung kich/g, " ")
    .replace(/tieng sam/g, " ")
    .replace(/can bang (nhiet|hoa hoc|phuong trinh|sinh thai)/g, " ")
    .replace(/gi set/g, " ");
}

export function isWaveRelevant(foldedText: string): boolean {
  const t = stripIncidental(foldedText);
  return (
    /\bsong (am|anh sang|dien tu|nuoc|bien|radio|vi song|hong ngoai|tu ngoai|co hoc|hap dan)\b/.test(t) ||
    /\bbuoc song\b|\bnguon song\b|\bsong (lan|truyen|phat|dao dong)\b/.test(t) ||
    /\btan so (song|am thanh|dao dong)\b/.test(t) ||
    (/\bdao dong\b/.test(t) && /\b(lan truyen|truyen qua|moi truong)\b/.test(t)) ||
    (/\bam thanh\b/.test(t) && /\b(truyen|lan|dao dong|song|tan so)\b/.test(t)) ||
    (/\bsong\b/.test(t) && /\b(lan truyen|truyen qua|phat ra|dao dong)\b/.test(t))
  );
}

export function isBalanceRelevant(foldedText: string): boolean {
  const t = stripIncidental(foldedText);
  return (
    /\bcan (dia|thang bang)\b|\bdon bay\b/.test(t) ||
    (/\bcan bang\b/.test(t) &&
      /\b(luc|khoi luong|trong luong|mo men|don bay|vat)\b/.test(t)) ||
    (/\b(luc keo|luc day|luc nang|trong luc|gia toc)\b/.test(t) &&
      /\b(can bang|doi nhau|triet tieu|dung yen)\b/.test(t)) ||
    /\bhai luc\b.*\b(doi nhau|triet tieu|can bang)\b/.test(t)
  );
}

export function isOrbitRelevant(foldedText: string): boolean {
  const t = stripIncidental(foldedText);
  return (
    /\bquy dao\b|\bquay quanh\b|\bquay vong quanh\b|\bbay quanh\b/.test(t) ||
    /\bchuyen dong tron\b/.test(t) ||
    (/\b(ve tinh|hanh tinh|mat trang)\b/.test(t) && /\b(quanh|quy dao|hap dan)\b/.test(t)) ||
    (/\bhap dan\b/.test(t) && /\b(quay|quy dao)\b/.test(t))
  );
}

export function isLightningRelevant(foldedText: string): boolean {
  const t = stripIncidental(foldedText);
  return (
    /\b(tia set|kenh set|set danh|sam set|kenh plasma|plasma set)\b/.test(t) ||
    (/\bplasma\b/.test(t) && /\b(set|ion|kenh|dien)\b/.test(t)) ||
    (/\bion hoa\b/.test(t) && /\b(khong khi|kenh|set|plasma)\b/.test(t)) ||
    (/\bphong dien\b/.test(t) && /\b(set|may|khong khi)\b/.test(t)) ||
    // "sét" trơ chỉ tính khi có ngữ cảnh sét thật đi kèm ("Sét nóng
    // hơn Mặt Trời"): text đã fold nên "set" cũng là động từ tiếng Anh
    // ("direction that set the projectile's motion") — bare /\bset\b/
    // từng dựng graph kênh plasma sét cho scene ném xiên.
    (/\bset\b/.test(t) &&
      /\b(mat troi|nhiet|plasma|dien|may|sam|tia|kenh|khong khi|ion|nong)\b/.test(t))
  );
}

/** Role tổ hợp kênh plasma sét (kind registry giữ nguyên 17 cho tương thích). */
export const LIGHTNING_ROLES = [
  "storm_cloud",
  "plasma_channel",
  "ground",
  "ionized_air",
  "lightning_temperature",
  "temperature_compare",
  "sun",
] as const;

/**
 * Role họ số mũ/Avogadro (vòng 4): cơ thể người pictogram + trường hạt
 * nguyên tử + thang lũy thừa mười đếm bậc độ lớn, cầu nối mol/hằng số
 * Avogadro, phân tử nước/nguyên tử thành phần, trao đổi nguyên tử.
 */
export const EXPONENT_ROLES = [
  "human_body",
  "atom_field",
  "exponent_ladder",
  "mole_bridge",
  "avogadro_constant",
  "body_mass",
  "water_molecule",
  "element_atom",
  "atom_exchange",
] as const;

export function isExponentRelevant(foldedText: string): boolean {
  const t = foldedText;
  return (
    /\bavogadro\b|\bnguyen tu\b|\batom\b|\bso mol\b|\bluy thua\b/.test(t) ||
    /10[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(t)
  );
}

/**
 * Nhãn graph ghép máy móc từ đối tượng generic ("trạng thái của giá
 * trị", "liên kết của giá trị", "cột tỉ lệ của giá trị", "trục số của
 * giá trị" — frame thật job Avogadro). Đồng bộ ý với
 * isGenericMechanismLabel của designPlan (module này không import
 * designPlan để tránh vòng lặp).
 */
const GENERIC_GRAPH_OBJECTS = new Set([
  "gia tri", "khai niem", "khai niem dang xet", "dai luong",
  "dai luong dang xet", "trang thai", "lien ket", "doi tuong",
  "noi dung", "co che", "phan tu", "yeu to", "thong so", "tham so",
]);
const GENERIC_GRAPH_FRAMES = [
  "trang thai", "lien ket", "cot ti le", "truc so", "cot gia tri",
  "o du lieu", "buoc xu ly", "qua trinh bien doi", "ket qua",
  "ky vong", "quy luat", "so hang tiep theo", "moc", "truc",
  "cot so sanh", "so lieu so sanh", "trang thai con lai",
];

export function isGenericGraphLabel(text: string): boolean {
  const folded = fold(String(text || ""))
    .replace(/[?.!,;:"“”'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!folded) return true;
  if (GENERIC_GRAPH_OBJECTS.has(folded) || /^gia tri [a-z]$/.test(folded)) {
    return true;
  }
  const template = folded.match(
    /^(.+?) (la noi co che dien ra|thay doi trang thai|dang bien doi ro dan|duoc doi chieu ro dan)$/
  );
  if (template && GENERIC_GRAPH_OBJECTS.has(template[1]!)) return true;
  for (const frame of GENERIC_GRAPH_FRAMES) {
    const prefix = `${frame} cua `;
    if (folded.startsWith(prefix)) {
      const object = folded.slice(prefix.length).trim();
      if (GENERIC_GRAPH_OBJECTS.has(object) || /^gia tri [a-z]$/.test(object)) {
        return true;
      }
    }
  }
  const anchored = folded.match(/(?:gan voi|—|-)\s*(.+)$/);
  if (anchored && GENERIC_GRAPH_OBJECTS.has(anchored[1]!.trim())) return true;
  return false;
}

/**
 * Chữ ký graph (tập kind+label+edge, bỏ seed/id) để bắt graph lặp
 * nguyên trạng qua nhiều scene — dùng chung builder/validator/QA.
 */
export function sceneGraphSignature(graph: SceneGraph): string {
  const normalize = (text: unknown): string =>
    String(text ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^\p{L}\p{N}\s%°.,/+-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const keyById = new Map(
    nodes.map((n) => [String(n.id ?? ""), `${n.kind}:${normalize(n.label)}`])
  );
  const nodePart = nodes
    .map((n) => `${n.kind}:${normalize(n.label)}`)
    .sort()
    .join(",");
  const edgePart = edges
    .map((e) =>
      `${keyById.get(String(e.from ?? "")) ?? e.from}->` +
      `${keyById.get(String(e.to ?? "")) ?? e.to}:` +
      `${normalize(e.relation)}:${normalize(e.label)}`
    )
    .sort()
    .join(",");
  return `${nodePart}|${edgePart}`;
}

const GATED_KINDS: Record<string, (t: string) => boolean> = {
  wave: isWaveRelevant,
  balance: isBalanceRelevant,
  orbit: isOrbitRelevant,
};

/** Ngữ cảnh scene để validator xét liên quan primitive. */
export interface SceneGraphContext {
  claimText?: string;
  objective?: string;
  process?: string;
}

/**
 * Validate SceneGraph theo contract; trả lỗi có mã (rỗng = qua).
 * mechanismElements (nếu cấp): mọi label node phải neo một element —
 * label bằng element hoặc chứa element (so khớp không dấu/hoa thường).
 * Graph vắng mặt không qua đây (validator designPlan chỉ gọi khi có graph,
 * plan cũ tương thích ngược).
 */
export function validateSceneGraph(
  graph: SceneGraph,
  mechanismElements?: readonly string[] | null,
  context?: string | SceneGraphContext | null
): string[] {
  const errors: string[] = [];
  if (!graph || typeof graph !== "object" || !Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    return ["SCENE_GRAPH_EMPTY: graph không có node nào (tối thiểu 2 node, 1 cạnh)"];
  }
  if (graph.version !== SCENE_GRAPH_VERSION) {
    errors.push(
      `SCENE_GRAPH_BAD_VERSION: version "${String(graph.version)}" không phải "${SCENE_GRAPH_VERSION}"`
    );
  }
  if (typeof graph.seed !== "number" || !Number.isInteger(graph.seed) || graph.seed < 0) {
    errors.push(`SCENE_GRAPH_BAD_STATE: seed "${String(graph.seed)}" phải là số nguyên >= 0`);
  }
  const edges = Array.isArray(graph.edges) ? graph.edges : [];
  if (graph.nodes.length < 2 || edges.length === 0) {
    errors.push(
      `SCENE_GRAPH_EMPTY: graph có ${graph.nodes.length} node/${edges.length} cạnh, tối thiểu 2 node 1 cạnh`
    );
  }

  const elements = (mechanismElements ?? []).map((e) => String(e).trim()).filter(Boolean);
  // Element mảnh/tên biến thô không phải mỏ neo hợp lệ: nhãn cụm trọn
  // thay thế không bị bắt chứa mảnh nguyên văn (vòng 3, bệnh "trời/đốt").
  const anchorElements = elements.filter((e) => !isFragmentLabel(e));
  const foldedElements = anchorElements.map((e) => fold(e));
  // Trọng tâm scene (objective/process) thắng claim toàn chủ đề: claim
  // nhắc "sóng xung kích/tiếng sấm" không cứu wave ở scene về nhiệt sét,
  // và claim sét không cứu plasma ở scene thật về sóng âm. Focus chung
  // chung (không tín hiệu họ nào) mới xét theo claim.
  // Elements là một phần trọng tâm scene (deriveSceneGraph tính cả
  // elements vào focus): scene ném xiên element "quỹ đạo" + process
  // nhắc "cân bằng mới" không bị chặn orbit oan, trong khi wave lạc
  // trong scene thuật toán (elements không về sóng) vẫn bị chặn.
  const focusText =
    context && typeof context !== "string"
      ? `${context.objective ?? ""} ${context.process ?? ""} ${elements.join(" ")}`
      : "";
  const claimContextText =
    typeof context === "string" ? context : (context?.claimText ?? "");
  const foldedFocus = fold(focusText);
  const focusHasFamily =
    isWaveRelevant(foldedFocus) ||
    isBalanceRelevant(foldedFocus) ||
    isOrbitRelevant(foldedFocus) ||
    isLightningRelevant(foldedFocus) ||
    isExponentRelevant(foldedFocus);
  const foldedContext = focusHasFamily ? foldedFocus : fold(`${claimContextText} ${focusText}`);
  const foldedElementText = fold(elements.join(" "));
  // Không có context tường minh: chỉ chặn khi elements tự khai một họ
  // cạnh tranh mạnh (sét/plasma) mà kind cổng không liên quan tới chính
  // elements — graph cũ/elements chung chung không bị chặn oan.
  const elementDomainCompetes =
    isLightningRelevant(foldedElementText) || /\bmat do\b|\bbang noi\b/.test(foldedElementText);
  const ids = new Set<string>();
  const kindById = new Map<string, string>();
  for (const node of graph.nodes) {
    const id = String(node?.id ?? "").trim();
    if (!id) {
      errors.push("SCENE_GRAPH_DUPLICATE_ID: node thiếu id");
      continue;
    }
    if (ids.has(id)) {
      errors.push(`SCENE_GRAPH_DUPLICATE_ID: id node "${id}" bị trùng`);
    }
    ids.add(id);
    kindById.set(id, String(node.kind));
    if (!(SCENE_GRAPH_NODE_KINDS as readonly string[]).includes(node.kind)) {
      errors.push(
        `SCENE_GRAPH_UNKNOWN_KIND: node "${id}" kind "${String(node.kind)}" không thuộc registry (${SCENE_GRAPH_NODE_KINDS.join(", ")})`
      );
    }
    const label = String(node.label ?? "").trim();
    if (label && isFragmentLabel(label)) {
      errors.push(
        `SCENE_GRAPH_FRAGMENT_LABEL: node "${id}" label "${label}" là mảnh từ/tên biến thô, phải là cụm trọn suy từ ngữ cảnh`
      );
    }
    if (label && isGenericGraphLabel(label)) {
      errors.push(
        `SCENE_GRAPH_GENERIC_LABEL: node "${id}" label "${label}" ghép máy móc từ đối tượng generic — nhãn phải là đối tượng thật của claim (cơ thể người, nguyên tử, thang lũy thừa...), không "trạng thái/liên kết/cột tỉ lệ/trục số của giá trị"`
      );
    }
    // Cổng liên quan primitive: wave/balance/orbit và tổ hợp plasma chỉ
    // được xuất hiện khi ngữ cảnh scene thật về họ đó.
    const role = String(node.role ?? "");
    const isPlasmaRole = (LIGHTNING_ROLES as readonly string[]).includes(role);
    const isExponentRole = (EXPONENT_ROLES as readonly string[]).includes(role);
    const gate = GATED_KINDS[String(node.kind)];
    if (gate || isPlasmaRole || isExponentRole) {
      const relevant = isPlasmaRole
        ? isLightningRelevant
        : isExponentRole
          ? isExponentRelevant
          : gate!;
      const what = isPlasmaRole
        ? `role "${role}" (kênh plasma sét)`
        : isExponentRole
          ? `role "${role}" (họ số mũ/Avogadro)`
          : `kind "${String(node.kind)}"`;
      if (foldedContext.trim()) {
        if (!relevant(foldedContext)) {
          errors.push(
            `SCENE_GRAPH_IRRELEVANT_PRIMITIVE: node "${id}" ${what} không liên quan ngữ cảnh scene (claim/objective/process không về họ này)`
          );
        }
      } else if (elements.length > 0 && elementDomainCompetes && !relevant(foldedElementText)) {
        errors.push(
          `SCENE_GRAPH_IRRELEVANT_PRIMITIVE: node "${id}" ${what} không liên quan mechanism elements (${elements.join(", ")})`
        );
      }
    }
    if (!label || isMetaLabel(label) || isPureNumberLabel(label)) {
      errors.push(
        `SCENE_GRAPH_LABEL_UNANCHORED: node "${id}" label "${label}" rỗng/meta/số thuần, không neo phần tử visual thật`
      );
    } else if (foldedElements.length > 0 && !isFragmentLabel(label)) {
      const foldedLabel = fold(label);
      // Nhãn tổ hợp plasma neo chính phần tử nó vẽ (mây/kênh plasma/mặt
      // đất/không khí ion hóa) — không bắt chứa element khi element là
      // mảnh hoặc khái niệm so sánh (Mặt Trời) không nằm trong mọi nhãn.
      const plasmaSelfAnchored =
        isPlasmaRole &&
        /\b(may|plasma|tia set|kenh set|mat dat|mat troi|ion hoa|nhiet ke|nhiet do)\b/.test(foldedLabel);
      const exponentSelfAnchored =
        isExponentRole &&
        /\b(co the nguoi|nguyen tu|thang luy thua|so mol|avogadro|phan tu nuoc|trao doi khi|khoi luong)\b/.test(foldedLabel);
      if (!plasmaSelfAnchored && !exponentSelfAnchored &&
          !foldedElements.some((el) => el && foldedLabel.includes(el))) {
        errors.push(
          `SCENE_GRAPH_LABEL_UNANCHORED: node "${id}" label "${label}" không khớp mechanism element nào (${elements.join(", ")})`
        );
      }
    }
    const state = node.state;
    if (state !== undefined) {
      if (!state || typeof state !== "object") {
        errors.push(`SCENE_GRAPH_BAD_STATE: node "${id}" state không phải object`);
      } else {
        for (const key of ["level", "ratio"] as const) {
          const v = state[key];
          if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1)) {
            errors.push(
              `SCENE_GRAPH_BAD_STATE: node "${id}" state.${key}=${String(v)} ngoài khoảng 0..1`
            );
          }
        }
        for (const key of ["temperature", "value"] as const) {
          const v = state[key];
          if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) {
            errors.push(
              `SCENE_GRAPH_BAD_STATE: node "${id}" state.${key}=${String(v)} không phải số hữu hạn`
            );
          }
        }
        if (state.tone !== undefined && !TONES.includes(state.tone)) {
          errors.push(
            `SCENE_GRAPH_BAD_STATE: node "${id}" state.tone="${String(state.tone)}" không thuộc ${TONES.join("|")}`
          );
        }
      }
    }
    if (node.values !== undefined) {
      if (
        !Array.isArray(node.values) ||
        node.values.length === 0 ||
        node.values.some((v) => typeof v !== "number" || !Number.isFinite(v))
      ) {
        errors.push(
          `SCENE_GRAPH_BAD_STATE: node "${id}" values phải là mảng số hữu hạn không rỗng`
        );
      }
    }
  }

  const connected = new Set<string>();
  for (const edge of edges) {
    const from = String(edge?.from ?? "");
    const to = String(edge?.to ?? "");
    if (!ids.has(from) || !ids.has(to)) {
      errors.push(
        `SCENE_GRAPH_BAD_RELATION: cạnh ${from} -> ${to} (${String(edge?.relation)}) trỏ tới node không tồn tại`
      );
      continue;
    }
    if (!(SCENE_GRAPH_EDGE_RELATIONS as readonly string[]).includes(edge.relation)) {
      errors.push(
        `SCENE_GRAPH_BAD_RELATION: cạnh ${from} -> ${to} relation "${String(edge.relation)}" không thuộc registry (${SCENE_GRAPH_EDGE_RELATIONS.join(", ")})`
      );
    }
    // Tự nối chính nó chỉ hợp lệ cho orbit (quỹ đạo khép kín quanh chính nó).
    if (from === to && kindById.get(from) !== "orbit") {
      errors.push(
        `SCENE_GRAPH_BAD_RELATION: node "${from}" tự nối chính nó (chỉ orbit được phép)`
      );
    }
    connected.add(from);
    connected.add(to);
  }
  if (graph.nodes.length > 1) {
    for (const node of graph.nodes) {
      const id = String(node?.id ?? "").trim();
      if (id && ids.has(id) && !connected.has(id)) {
        errors.push(
          `SCENE_GRAPH_ORPHAN_NODE: node "${id}" (${String(node.kind)}) không có cạnh nào nối vào graph`
        );
      }
    }
  }
  return errors;
}

/** Seed deterministic từ claim + sceneIndex (hash djb2, không ngẫu nhiên). */
export function sceneGraphSeed(claimText: string, sceneIndex: number): number {
  const key = `${sceneIndex}\u0000${claimText}`;
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** Số thập phân trong claim, giữ nguyên thang viết (0.917 / 0,917 / 1.000). */
function decimalNumbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\d+(?:[.,]\d+)?/g)) {
    const raw = m[0];
    const sep = raw.includes(".") ? "." : raw.includes(",") ? "," : null;
    if (!sep) {
      out.push(Number(raw));
      continue;
    }
    const [intPart, fracPart] = raw.split(sep) as [string, string];
    // "1.000.000" phân nghìn không khớp regex một dấu ngăn; một dấu ngăn
    // với phần nguyên nhỏ là thập phân (mật độ 0.917/1.000), phần nguyên
    // dài + nhóm 3 chữ số là phân nghìn (1.000 người -> 1000).
    if (intPart.length >= 2 && fracPart.length === 3 && Number(intPart) >= 10) {
      out.push(Number(intPart + fracPart));
    } else {
      out.push(Number(`${intPart}.${fracPart}`));
    }
  }
  return out.filter((n) => Number.isFinite(n));
}

/** Nhiệt độ °C trong claim, theo thứ tự xuất hiện (30.000°C = 30000). */
function temperaturesIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(-?\d+(?:[.,]\d+)?)\s*(?:°\s*c|độ\s*c)/gi)) {
    const raw = m[1]!;
    // Trong ngữ cảnh °C, "5.500/30.000" là phân nghìn kiểu Việt (thập
    // phân viết dấu phẩy 5,5); dấu chấm + đúng 3 chữ số = hàng nghìn.
    const thousands = /^-?\d{1,3}\.\d{3}$/.test(raw);
    out.push(thousands ? Number(raw.replace(".", "")) : Number(raw.replace(",", ".")));
  }
  return out.filter((n) => Number.isFinite(n));
}

/**
 * Cặp số mật độ trong claim (vd 0.917 và 1.000 g/cm³, hoặc 917/1000 kg/m³).
 * Chỉ lấy số thật trong claim — không bịa mật độ khi claim không nêu.
 */
function densityNumbersIn(text: string): number[] {
  const folded = fold(text);
  const decimals = decimalNumbersIn(text).filter((n) => n > 0.05 && n <= 5 && !Number.isInteger(n));
  const nearUnit = /(g\/cm|kg\/m|mat do|khoi luong rieng|ρ)/.test(folded);
  if (decimals.length >= 2) return decimals.slice(0, 2);
  if (decimals.length === 1 && nearUnit) {
    // Một mật độ thập phân + mốc 1.000 viết nguyên "1" cạnh đơn vị.
    const ints = decimalNumbersIn(text).filter((n) => n === 1);
    if (ints.length > 0 && decimals[0]! < 1) return [decimals[0]!, 1];
    return decimals;
  }
  if (nearUnit) {
    const big = decimalNumbersIn(text).filter((n) => n >= 100 && n <= 3000);
    if (big.length >= 2) return big.slice(0, 2);
  }
  return decimals;
}

class GraphBuilder {
  readonly nodes: SceneGraphNode[] = [];
  readonly edges: SceneGraphEdge[] = [];
  private readonly usedIds = new Set<string>();

  constructor(
    private readonly elements: string[],
    private readonly foldedContext = ""
  ) {}

  /**
   * Label bắt buộc chứa một mechanism element (validator neo label).
   * Call-site phải tự viết label chứa element trong câu (vd "lực đẩy giữ
   * cục băng"); ghép dự phòng cuối cùng mới dùng " — element", tuyệt đối
   * không đuôi ngoặc "(element)" xấu trên hình. Nhãn mảnh/tên biến thô
   * bị thay bằng cụm trọn trước khi neo.
   */
  anchored(preferred: string, element?: string): string {
    let label = sanitizeNodeLabel(
      preferred.trim().replace(/\s*\([^)]*\)\s*$/, "").trim(),
      this.foldedContext
    );
    if (isFragmentLabel(label)) {
      const whole = this.elements.find((el) => !isFragmentLabel(el));
      label = whole ? `${label} của ${whole}` : rawVariablePhrase(label, this.foldedContext);
    }
    const folded = fold(label);
    if (this.elements.some((el) => el && !isFragmentLabel(el) && folded.includes(fold(el))))
      return label;
    const anchor =
      element && this.elements.includes(element) && !isFragmentLabel(element)
        ? element
        : this.elements.find((el) => !isFragmentLabel(el));
    return anchor ? `${label} — ${anchor}` : label;
  }

  pick(pattern: RegExp, fallbackIndex = 0): string {
    return (
      this.elements.find((el) => pattern.test(fold(el))) ??
      this.elements[fallbackIndex] ??
      this.elements[0] ??
      "khái niệm đang xét"
    );
  }

  add(
    kind: SceneGraphNodeKind,
    label: string,
    opts: {
      id?: string;
      role?: string;
      state?: SceneGraphNodeState;
      values?: number[];
      anchorElement?: string;
      /** false: nhãn tự neo phần tử nó vẽ (tổ hợp plasma), không ghép element. */
      anchor?: boolean;
    } = {}
  ): string {
    let id = opts.id ?? `${kind}_${this.nodes.filter((n) => n.kind === kind).length + 1}`;
    while (this.usedIds.has(id)) id = `${id}_x`;
    this.usedIds.add(id);
    const node: SceneGraphNode = {
      id,
      kind,
      label:
        opts.anchor === false
          ? sanitizeNodeLabel(label, this.foldedContext)
          : this.anchored(label, opts.anchorElement),
    };
    if (opts.role) node.role = opts.role;
    if (opts.state && Object.keys(opts.state).length > 0) node.state = opts.state;
    if (opts.values && opts.values.length > 0) node.values = opts.values;
    this.nodes.push(node);
    return id;
  }

  edge(from: string, to: string, relation: SceneGraphEdgeRelation, label?: string): void {
    if (from === to) return;
    if (this.edges.some((e) => e.from === from && e.to === to && e.relation === relation)) return;
    this.edges.push(label ? { from, to, relation, label } : { from, to, relation });
  }
}

interface DeriveContext {
  claimText: string;
  objective: string;
  mechanism: SceneGraphMechanismInput;
  boardLines: string[];
  /** Khái niệm danh từ từ claim (designPlan extractClaimNounConcepts). */
  concepts: string[];
  text: string;
  folded: string;
  /** Trọng tâm scene: objective + process + elements (đã sửa mảnh). */
  focusFolded: string;
  claimFolded: string;
  /** Biến thể deterministic 0..2 theo sceneIndex + mệnh đề objective. */
  variant: number;
  sceneIndex: number;
  elements: string[];
  b: GraphBuilder;
}

const CONCEPT_STOPWORDS = new Set([
  "la", "cua", "va", "trong", "khi", "duoc", "mot", "cac", "nay", "do",
  "cho", "voi", "tu", "den", "theo", "bang", "qua", "hon", "nhat", "cung",
  "da", "se", "bi", "o", "tai", "ve", "nhu", "neu", "thi", "ma", "nen",
  "vi", "hay", "hoac", "khong", "co", "can", "phai", "moi", "sau", "truoc",
  "tren", "duoi", "giua", "vao", "ra", "len", "xuong", "lai", "rat",
  "nhieu", "it", "giup", "lam", "gay", "tao", "chua", "gom", "nam",
  "tang", "giam", "doi", "thay", "bien", "chuyen", "phat", "thu", "hap",
  "truyen", "sinh", "xay", "dien", "keo", "day", "giu", "mang", "dua",
  "chi", "con", "van", "dung", "duoc dung", "dang", "tung", "deu", "cang", "khoang", "gan",
  "xa", "cao", "thap", "nhanh", "cham", "manh", "yeu", "khac", "giong",
  "thuong", "luon", "dau", "cuoi", "ben", "phia", "huong", "the", "is",
  "are", "of", "and", "or", "to", "in", "on", "for", "with", "a", "an",
]);

/**
 * Trích khái niệm danh từ đơn giản từ claim/objective khi caller không
 * truyền concepts: cụm từ nội dung liên tiếp, ưu tiên cụm có tên riêng
 * và cụm chưa trùng element (nội dung mới cho graph mỏng).
 */
function extractClaimConceptsSimple(text: string, elements: string[]): string[] {
  const tokens = text
    .replace(/\([^)]*\)/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/[?.!,;:"“”'()[\]]/g, ""))
    .filter(Boolean);
  const isContent = (tok: string): boolean => {
    if (/\d/.test(tok) || !/[A-Za-zÀ-ỹ]/.test(tok)) return false;
    const folded = fold(tok).replace(/[^a-z-]/g, "");
    return folded.length >= 2 && !CONCEPT_STOPWORDS.has(folded);
  };
  const phrases: Array<{ text: string; proper: boolean; at: number }> = [];
  let run: string[] = [];
  let runAt = 0;
  const flush = () => {
    for (let i = 0; i < run.length; i += 3) {
      const chunk = run.slice(i, i + 3);
      if (chunk.length >= 2 || (chunk.length === 1 && chunk[0]!.length >= 5)) {
        phrases.push({
          text: chunk.join(" ").toLowerCase(),
          proper: chunk.some((w) => /^[A-ZÀ-Ỹ]/.test(w)),
          at: runAt + i,
        });
      }
    }
    run = [];
  };
  tokens.forEach((tok, i) => {
    if (isContent(tok)) {
      if (run.length === 0) runAt = i;
      run.push(tok);
    } else {
      flush();
    }
  });
  flush();
  const foldedElements = elements.map((e) => fold(e));
  return phrases
    .filter((ph) => !isMetaLabel(ph.text) && !isPureNumberLabel(ph.text))
    .sort((a, b) => {
      const aNew = foldedElements.some((el) => fold(a.text).includes(el)) ? 1 : 0;
      const bNew = foldedElements.some((el) => fold(b.text).includes(el)) ? 1 : 0;
      return aNew - bNew || Number(b.proper) - Number(a.proper) || a.at - b.at;
    })
    .map((ph) => ph.text)
    .filter((t, i, arr) => arr.findIndex((x) => fold(x) === fold(t)) === i)
    .slice(0, 6);
}

const EXPANSION_STOPWORDS = new Set([
  ...CONCEPT_STOPWORDS,
  "lan", "gap", "khoang", "toi", "len", "xuong", "qua", "hon", "nhat",
]);

/**
 * Mở rộng element mảnh thành cụm trọn từ ngữ cảnh: concept chứa mảnh
 * ("bề mặt mặt trời" chứa "trời") thắng; không thì mở rộng quanh vị trí
 * mảnh xuất hiện trong claim/objective (động từ mở phải: "đốt nóng
 * không khí"; danh từ mở trái: "bề mặt Mặt Trời"). Tên biến thô thay
 * bằng cụm khái niệm. Element trọn giữ nguyên.
 */
function repairElement(
  element: string,
  contextText: string,
  concepts: string[]
): string {
  const el = element.trim();
  if (isRawVariableLabel(el)) return rawVariablePhrase(el, fold(contextText));
  if (!isFragmentLabel(el)) return sanitizeNodeLabel(el, fold(contextText));
  const foldedEl = fold(el);
  const concept = concepts
    .map((c) => sanitizeNodeLabel(String(c).trim(), fold(contextText)))
    .find(
      (c) =>
        c.split(/\s+/).length >= 2 &&
        !isFragmentLabel(c) &&
        fold(c).split(/\s+/).includes(foldedEl)
    );
  if (concept) return concept;
  const tokens = contextText
    .replace(/\([^)]*\)/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/[?.!,;:"“”'()[\]]/g, ""))
    .filter(Boolean);
  const at = tokens.findIndex((t) => fold(t) === foldedEl);
  if (at >= 0) {
    const isContentTok = (tok: string | undefined): tok is string =>
      !!tok && !/\d/.test(tok) && !EXPANSION_STOPWORDS.has(fold(tok));
    if (VERB_FRAGMENT_WORDS.has(foldedEl)) {
      const phrase = [tokens[at]!];
      for (let i = at + 1; i < tokens.length && phrase.length < 3; i++) {
        if (!isContentTok(tokens[i])) break;
        phrase.push(tokens[i]!);
      }
      if (phrase.length >= 2) return phrase.join(" ").toLowerCase();
    } else {
      const phrase = [tokens[at]!];
      for (let i = at - 1; i >= 0 && phrase.length < 4; i--) {
        if (!isContentTok(tokens[i])) break;
        phrase.unshift(tokens[i]!);
      }
      if (phrase.length >= 2) {
        return phrase.join(" ").replace(/^./, (c) => c.toLowerCase());
      }
      for (let i = at + 1; i < tokens.length && phrase.length < 3; i++) {
        if (!isContentTok(tokens[i])) break;
        phrase.push(tokens[i]!);
      }
      if (phrase.length >= 2) return phrase.join(" ").toLowerCase();
    }
  }
  // Không tìm thấy ngữ cảnh: cụm trọn theo họ nhận diện được, không mảnh trơ.
  const foldedCtx = fold(contextText);
  if (foldedEl === "troi" && /mat troi/.test(foldedCtx)) return "bề mặt Mặt Trời";
  if (isLightningRelevant(foldedCtx)) {
    if (VERB_FRAGMENT_WORDS.has(foldedEl)) return "không khí bị đốt nóng";
    return "kênh plasma của tia sét";
  }
  return `${el} trong cơ chế đang xét`;
}

function repairElements(
  elements: string[],
  contextText: string,
  concepts: string[]
): string[] {
  const repaired = elements.map((el) => repairElement(el, contextText, concepts));
  // Element generic ("giá trị", "khái niệm đang xét") không phải đối
  // tượng thật: thay bằng khái niệm danh từ thật từ claim chưa dùng,
  // không để nhãn graph ghép "trạng thái/liên kết/cột tỉ lệ của giá trị".
  const used = new Set(repaired.map((e) => fold(e)));
  const replacements = [
    ...concepts,
    ...extractClaimConceptsSimple(contextText, repaired),
  ]
    .map((c) => sanitizeNodeLabel(String(c).trim(), fold(contextText)))
    .filter((c) => c && !isGenericGraphLabel(c) && !isFragmentLabel(c) &&
      !isMetaLabel(c) && !isPureNumberLabel(c));
  const fixed = repaired.map((el) => {
    if (!isGenericGraphLabel(el)) return el;
    const replacement = replacements.find((c) => !used.has(fold(c)));
    if (!replacement) return el;
    used.add(fold(replacement));
    return replacement;
  });
  return fixed.filter(
    (e, i, arr) => e && arr.findIndex((x) => fold(x) === fold(e)) === i
  );
}

/**
 * Graph mỏng (<3 node, vd process_flow chỉ 1 element như enzyme ->
 * chất phản ứng + arrow) được bổ sung concept node từ khái niệm danh
 * từ thật trong claim. Không sửa mechanism.elements (QA/textAnchors
 * giữ nguyên): label concept neo element tự nhiên trong câu
 * ("enzyme xúc tác gắn với chất phản ứng").
 */
function enrichThinGraph(ctx: DeriveContext): void {
  const { b } = ctx;
  if (b.nodes.length >= 3) return;
  if (b.nodes.length === 0) {
    b.add("concept_node", ctx.elements[0]!, { role: "claim_concept" });
  }
  const candidates = [
    ...ctx.concepts,
    ...extractClaimConceptsSimple(`${ctx.claimText} ${ctx.objective}`, ctx.elements),
  ]
    .map((c) =>
      repairElement(
        sanitizeNodeLabel(String(c).trim().split(/\s+/).slice(0, 4).join(" "), ctx.folded),
        `${ctx.claimText} ${ctx.objective}`,
        ctx.concepts
      )
    )
    .filter((c) => c && !isMetaLabel(c) && !isPureNumberLabel(c) && !isFragmentLabel(c))
    .filter((c, i, arr) => arr.findIndex((x) => fold(x) === fold(c)) === i);
  for (const concept of candidates) {
    if (b.nodes.length >= 3) break;
    const foldedConcept = fold(concept);
    // Concept đã được node hiện có thể hiện thì không thêm trùng.
    if (b.nodes.some((n) => fold(n.label).includes(foldedConcept))) continue;
    const containing = ctx.elements.find((el) => foldedConcept.includes(fold(el)));
    const shared = ctx.elements.find((el) =>
      fold(el).split(" ").some((w) => w.length >= 3 && foldedConcept.includes(w))
    );
    const anchor = containing ?? shared ?? ctx.elements[0]!;
    const label = containing ? concept : `${concept} gắn với ${anchor}`;
    const id = b.add("concept_node", label, { role: "claim_concept", anchorElement: anchor });
    b.edge(id, b.nodes[0]!.id, "connects");
  }
  // Claim không trích được khái niệm nào: node bổ sung lấy mệnh đề cơ
  // chế thật của scene, không template generic "trạng thái của X".
  const processClause = String(ctx.mechanism.process || "")
    .split(/;|,\s+/)
    .map((c) => c.trim())
    .find((c) => c.split(/\s+/).length >= 4 && !isGenericGraphLabel(c));
  const fallbacks = [
    ...(processClause ? [processClause] : []),
    `${ctx.elements[0]} trong cơ chế đang diễn ra`,
  ];
  for (const label of fallbacks) {
    if (b.nodes.length >= 3) break;
    if (b.nodes.some((n) => fold(n.label) === fold(label))) continue;
    const id = b.add("concept_node", label, { role: "claim_concept" });
    b.edge(id, b.nodes[0]!.id, "connects");
  }
}

function buildBuoyancy(ctx: DeriveContext): void {
  const { b, claimText } = ctx;
  const solidEl = b.pick(/bang|vat/, 0);
  const liquidEl = b.pick(/nuoc long|chat long/, ctx.elements.length - 1);
  const densities = densityNumbersIn(claimText);
  let ratio: number | undefined;
  if (densities.length >= 2) {
    const [lo, hi] = [Math.min(...densities), Math.max(...densities)];
    if (hi > 0 && lo < hi) ratio = Number((lo / hi).toFixed(3));
  } else if (densities.length === 1 && densities[0]! < 1) {
    ratio = Number(densities[0]!.toFixed(3));
  }
  const container = b.add("container", `bể chứa ${liquidEl}`, { role: "vessel" });
  const liquid = b.add("liquid", liquidEl, { role: "liquid", state: { level: 0.62, tone: "neutral" } });
  const solid = b.add("solid_block", solidEl, {
    role: "floating_body",
    state: {
      ...(ratio !== undefined ? { ratio } : {}),
      tone: /bang/.test(fold(solidEl)) ? "cold" : "accent",
    },
  });
  const arrow = b.add("arrow_flow", `lực đẩy giữ ${solidEl} nổi`, {
    role: "buoyant_force",
    anchorElement: solidEl,
  });
  b.edge(liquid, container, "inside");
  b.edge(solid, container, "inside");
  b.edge(solid, liquid, "above", "phần nổi trên mặt chất lỏng");
  b.edge(arrow, solid, "flows_to", "lực đẩy cân bằng trọng lượng");
  if (densities.length >= 2) {
    const bar = b.add("bar_compare", `mật độ ${solidEl} và ${liquidEl}`, {
      role: "density_compare",
      values: densities,
    });
    b.edge(bar, container, "beside");
  }
}

function buildMolecularLattice(ctx: DeriveContext): void {
  const { b } = ctx;
  const latticeEl = b.pick(/mang/, 0);
  const particleEl = b.pick(/phan tu/, 1);
  const open = b.add("node_link", latticeEl, { role: "open_lattice", state: { tone: "cold" } });
  const denseBase = /nuoc/.test(fold(particleEl)) ? "nước lỏng" : "chất lỏng";
  const denseLabel = `${denseBase} với ${particleEl} sát nhau`;
  const dense = b.add("node_link", denseLabel, {
    role: "liquid_network",
    anchorElement: particleEl,
    state: { tone: "neutral" },
  });
  const particles = b.add("particle_field", particleEl, { role: "molecules" });
  b.edge(open, dense, "contrasts", "mạng mở chiếm thể tích lớn hơn");
  b.edge(particles, open, "inside");
  b.edge(particles, dense, "connects");
}

function buildStratified(ctx: DeriveContext): void {
  const { b, claimText } = ctx;
  const iceEl = b.pick(/lop bang/, 0);
  const liquidEl = b.pick(/nuoc duoi|nuoc long/, 1);
  const bottomEl = b.pick(/day/, ctx.elements.length - 1);
  const temps = temperaturesIn(claimText);
  const layers = b.add("layer_stack", `các lớp tới ${bottomEl}`, { role: "stratified_layers" });
  const liquid = b.add("liquid", liquidEl, {
    role: "liquid_layer",
    state: {
      level: 0.7,
      tone: "neutral",
      ...(temps.length > 0 ? { temperature: temps[0] } : {}),
    },
  });
  const ice = b.add("solid_block", iceEl, { role: "ice_layer", state: { tone: "cold" } });
  b.edge(ice, liquid, "above", "lớp băng cách nhiệt phía trên");
  b.edge(liquid, layers, "inside");
  b.edge(ice, layers, "inside");
}

function buildTwoState(ctx: DeriveContext): void {
  const { b, folded, claimText, mechanism } = ctx;
  const hotEl = ctx.elements.find((el) => /nong|am/.test(fold(el)));
  const coldEl = ctx.elements.find((el) => /lanh/.test(fold(el)));
  if (hotEl && coldEl && hotEl !== coldEl) {
    const temps = temperaturesIn(claimText);
    const hotTemp = temps.length >= 2 ? Math.max(...temps) : undefined;
    const coldTemp = temps.length >= 2 ? Math.min(...temps) : undefined;
    const hot = b.add("container", hotEl, {
      role: "hot_state",
      state: { tone: "hot", ...(hotTemp !== undefined ? { temperature: hotTemp } : {}) },
    });
    const cold = b.add("container", coldEl, {
      role: "cold_state",
      state: { tone: "cold", ...(coldTemp !== undefined ? { temperature: coldTemp } : {}) },
    });
    const hotLiquid = b.add("liquid", `nước trong ${hotEl}`, {
      role: "hot_liquid",
      state: { level: 0.65, tone: "hot" },
    });
    const coldLiquid = b.add("liquid", `nước trong ${coldEl}`, {
      role: "cold_liquid",
      state: { level: 0.65, tone: "cold" },
    });
    const thermometer = b.add("thermometer", `nhiệt kế đo ${hotEl} và ${coldEl}`, {
      role: "temperature_gauge",
      anchorElement: hotEl,
    });
    const processFolded = fold(mechanism.process);
    const surfaceEl = ctx.elements.find((el) => /mat thoang|mat nuoc/.test(fold(el)));
    const arrowLabel = /bay hoi|boc hoi/.test(processFolded + folded)
      ? `hơi bay lên từ ${surfaceEl ?? hotEl}`
      : /doi luu/.test(processFolded + folded)
        ? `dòng đối lưu trong ${hotEl} đi lên`
        : `nhiệt thoát khỏi ${hotEl}`;
    const arrow = b.add("arrow_flow", arrowLabel, { role: "process_flow", anchorElement: hotEl });
    b.edge(hotLiquid, hot, "inside");
    b.edge(coldLiquid, cold, "inside");
    b.edge(hot, cold, "contrasts", "nóng đóng băng trước lạnh");
    b.edge(thermometer, hot, "beside");
    b.edge(thermometer, cold, "beside");
    b.edge(arrow, hotLiquid, "above");
    b.edge(arrow, hot, "flows_to");
    return;
  }
  // Đối lập khái niệm (trước/sau, tăng/giảm...): hai nút khái niệm đối
  // chiếu + cột số nếu claim có số so sánh thật.
  const [first, second] = [ctx.elements[0]!, ctx.elements[1] ?? ctx.elements[0]!];
  const a = b.add("concept_node", first, { role: "state_a", state: { tone: "accent" } });
  const c = b.add("concept_node", second === first ? `trạng thái còn lại của ${first}` : second, {
    role: "state_b",
    anchorElement: first,
    state: { tone: "neutral" },
  });
  b.edge(a, c, "contrasts");
  const nums = decimalNumbersIn(claimText).slice(0, 4);
  if (nums.length >= 2) {
    const bar = b.add("bar_compare", `so sánh ${first} và ${second}`, {
      role: "value_compare",
      values: nums,
    });
    b.edge(bar, a, "beside");
    b.edge(bar, c, "beside");
  }
}

function boardValues(ctx: DeriveContext): number[] {
  const fromBoard = ctx.boardLines.flatMap((line) => numbersIn(line).map(Number));
  const values = (fromBoard.length >= 2 ? fromBoard : decimalNumbersIn(ctx.claimText))
    .filter((n) => Number.isFinite(n))
    .slice(0, 12);
  return values;
}

function buildAlgorithm(ctx: DeriveContext): void {
  const { b } = ctx;
  const values = boardValues(ctx);
  const grid = b.add("grid_cells", `ô dữ liệu của ${ctx.elements[0]}`, {
    role: "data_cells",
    ...(values.length > 0 ? { values } : {}),
  });
  const bar = b.add("bar_compare", `cột giá trị của ${ctx.elements[0]}`, {
    role: "value_bars",
    ...(values.length > 0 ? { values } : {}),
  });
  const arrow = b.add("arrow_flow", `bước xử lý ${ctx.elements[0]}`, { role: "step_flow" });
  b.edge(grid, arrow, "flows_to");
  b.edge(arrow, bar, "flows_to");
  for (const el of ctx.elements.slice(0, 3)) {
    const concept = b.add("concept_node", el, { role: "algorithm_concept" });
    b.edge(concept, grid, "connects");
  }
}

function buildRatio(ctx: DeriveContext): void {
  const { b, claimText } = ctx;
  const nums = decimalNumbersIn(claimText).slice(0, 6);
  const bar = b.add("bar_compare", `cột tỉ lệ của ${ctx.elements[0]}`, {
    role: "ratio_bars",
    ...(nums.length > 0 ? { values: nums } : {}),
  });
  const line = b.add("number_line", `trục số của ${ctx.elements[0]}`, {
    role: "ratio_axis",
    ...(nums.length > 0 ? { values: nums } : {}),
  });
  const concept = b.add("concept_node", ctx.elements[0]!, { role: "ratio_concept" });
  b.edge(bar, line, "beside");
  b.edge(concept, bar, "connects");
}

function buildTimeline(ctx: DeriveContext): void {
  const { b, claimText } = ctx;
  const years = decimalNumbersIn(claimText).filter((n) => n >= 100 && n <= 9999);
  const steps = b.add("timeline_steps", `các mốc của ${ctx.elements[0]} theo thời gian`, {
    role: "timeline",
    ...(years.length > 0 ? { values: years.slice(0, 8) } : {}),
  });
  let prev = steps;
  for (const el of ctx.elements.slice(0, 4)) {
    const node = b.add("concept_node", el, { role: "milestone" });
    b.edge(prev, node, prev === steps ? "connects" : "flows_to");
    prev = node;
  }
  if (ctx.elements.length === 0) {
    const node = b.add("concept_node", `mốc của ${ctx.elements[0]}`, { role: "milestone" });
    b.edge(steps, node, "connects");
  }
}

function buildStructure(ctx: DeriveContext): void {
  const { b } = ctx;
  const tree = b.add("tree_nodes", ctx.elements[0]!, { role: "structure_root" });
  const linkEl = ctx.elements[1];
  const link = b.add("node_link", linkEl ?? `liên kết của ${ctx.elements[0]}`, {
    role: "structure_links",
    anchorElement: ctx.elements[0],
  });
  b.edge(tree, link, "connects");
  for (const el of ctx.elements.slice(2, 5)) {
    const node = b.add("concept_node", el, { role: "structure_part" });
    b.edge(link, node, "connects");
  }
}

/** Chuỗi khái niệm từ elements (process_flow/transformation/fallback). */
function buildConceptChain(ctx: DeriveContext, relation: SceneGraphEdgeRelation): void {
  const { b, claimText, variant } = ctx;
  const shown = ctx.elements.slice(0, 5);
  // Phần tử nhấn mạnh luân phiên theo biến thể: scene cùng họ không
  // giống hệt nhau, nhưng thứ tự khái niệm giữ nguyên mạch claim.
  const emphasis = shown.length > 0 ? variant % shown.length : 0;
  const ids = shown.map((el, i) =>
    b.add("concept_node", el, {
      role: i === emphasis && variant > 0 ? "emphasis" : i === 0 ? "cause" : "effect",
      state: { tone: i === emphasis ? "accent" : "neutral" },
    })
  );
  if (ids.length === 1) {
    const arrow = b.add("arrow_flow", `quá trình biến đổi của ${ctx.elements[0]}`, {
      role: "process_flow",
    });
    b.edge(ids[0]!, arrow, "flows_to");
    ids.push(arrow);
  }
  for (let i = 1; i < ids.length; i++) {
    b.edge(
      ids[i - 1]!,
      ids[i]!,
      (i + variant) % 2 === 1 ? relation : "flows_to"
    );
  }
  if (variant === 2 && ids.length >= 2) {
    const arrow = b.add(
      "arrow_flow",
      `quá trình nối ${shown[emphasis]} với phần còn lại`,
      { role: "process_flow", anchorElement: shown[emphasis] }
    );
    b.edge(ids[emphasis]!, arrow, "flows_to");
  }
  const nums = decimalNumbersIn(claimText).slice(0, 4);
  if (nums.length >= 2) {
    const bar = b.add("bar_compare", `số liệu so sánh của ${ctx.elements[0]}`, {
      role: "value_compare",
      values: nums,
    });
    b.edge(bar, ids[ids.length - 1]!, "beside");
  }
}

/**
 * Liên quan theo trọng tâm scene: focus (objective/process/elements)
 * có tín hiệu họ nào thì quyết theo focus; focus chung chung mới xét
 * claim toàn chủ đề. Nhờ vậy "sóng xung kích/tiếng sấm" trong claim
 * không biến scene nhiệt sét thành sóng âm, và 3 scene cùng claim
 * không bị ép cùng một họ.
 */
function relevantInScene(
  ctx: DeriveContext,
  relevant: (t: string) => boolean
): boolean {
  if (relevant(ctx.focusFolded)) return true;
  const focusHasFamily =
    isWaveRelevant(ctx.focusFolded) ||
    isBalanceRelevant(ctx.focusFolded) ||
    isOrbitRelevant(ctx.focusFolded) ||
    isLightningRelevant(ctx.focusFolded) ||
    isExponentRelevant(ctx.focusFolded) ||
    /xac suat|ngau nhien|day so|cap so/.test(ctx.focusFolded);
  return !focusHasFamily && relevant(ctx.claimFolded);
}

/**
 * Tổ hợp kênh plasma sét (kind registry giữ 17, role chuyên biệt cho
 * renderer): đám mây giông -> kênh plasma/tia sét -> mặt đất, kèm
 * không khí ion hóa hoặc nhiệt kế/thanh so sánh nhiệt độ theo biến thể.
 * Nhãn neo đúng phần tử nó vẽ; số nhiệt độ chỉ lấy từ claim.
 */
function buildLightning(ctx: DeriveContext): void {
  const { b, claimText, variant } = ctx;
  const setEl = ctx.elements.find((el) => /set|plasma/.test(fold(el)));
  const sunEl =
    ctx.elements.find((el) => /mat troi/.test(fold(el))) ??
    (/mat troi/.test(ctx.claimFolded) ? "bề mặt Mặt Trời" : undefined);
  const temps = temperaturesIn(claimText);
  const hotTemp = temps.length > 0 ? Math.max(...temps) : undefined;
  const cloud = b.add(
    "particle_field",
    setEl ? `đám mây giông sinh ${setEl}` : "đám mây giông tích điện",
    { role: "storm_cloud", anchor: false, state: { tone: "neutral", ratio: 0.8 } }
  );
  const plasma = b.add(
    "arrow_flow",
    setEl && /kenh|plasma/.test(fold(setEl))
      ? setEl
      : setEl
        ? `kênh plasma của ${setEl}`
        : "kênh plasma của tia sét",
    {
      role: "plasma_channel",
      anchor: false,
      state: { tone: "hot", ...(hotTemp !== undefined ? { temperature: hotTemp } : {}) },
    }
  );
  const ground = b.add(
    "layer_stack",
    setEl ? `mặt đất dưới ${setEl}` : "mặt đất nơi tia sét chạm xuống",
    { role: "ground", anchor: false, state: { tone: "neutral" } }
  );
  b.edge(cloud, plasma, "above", "phóng điện từ đám mây xuống");
  b.edge(plasma, ground, "above", "tia sét chạm mặt đất");
  const ionizedLabel = setEl
    ? `không khí bị ion hóa quanh ${setEl}`
    : "không khí bị ion hóa quanh kênh sét";
  if (variant === 1) {
    // Nhấn so sánh nhiệt độ: nhiệt kế + thanh nhiệt độ sét vs Mặt Trời.
    const thermometer = b.add(
      "thermometer",
      setEl ? `nhiệt kế đo ${setEl}` : "nhiệt kế đo kênh sét",
      {
        role: "lightning_temperature",
        anchor: false,
        state: { tone: "hot", ...(hotTemp !== undefined ? { temperature: hotTemp } : {}) },
      }
    );
    b.edge(plasma, thermometer, "beside");
    let sun: string | undefined;
    if (sunEl) {
      // Mặt Trời là phần tử thật có hình (pictogram sun), không chỉ chữ
      // trong nhãn thanh so sánh.
      sun = b.add("concept_node", sunEl, {
        role: "sun",
        anchor: false,
        state: { tone: "hot" },
      });
      b.edge(thermometer, sun, "beside");
    }
    if (temps.length >= 2) {
      const bar = b.add(
        "bar_compare",
        sunEl
          ? "nhiệt độ kênh sét so với Mặt Trời"
          : "thanh so sánh nhiệt độ kênh sét",
        {
          role: "temperature_compare",
          anchor: false,
          values: temps.slice(0, 2),
          state: { tone: "hot" },
        }
      );
      // Thanh so sánh dưới Mặt Trời (cột phải): nhãn không va nhãn mặt đất.
      if (sun) b.edge(sun, bar, "above");
      else b.edge(ground, bar, "beside");
    } else {
      const ionized = b.add("particle_field", ionizedLabel, {
        role: "ionized_air",
        anchor: false,
        state: { tone: "accent", ratio: 0.7 },
      });
      b.edge(ground, ionized, "beside");
    }
  } else if (variant === 2) {
    // Nhấn ion hóa + nhiệt tỏa: không khí ion hóa cạnh kênh, mũi tên nhiệt.
    const ionized = b.add("particle_field", ionizedLabel, {
      role: "ionized_air",
      anchor: false,
      state: { tone: "accent", ratio: 0.85 },
    });
    b.edge(plasma, ionized, "beside");
    const heat = b.add(
      "arrow_flow",
      setEl ? `nhiệt tỏa ra từ ${setEl}` : "nhiệt tỏa ra từ kênh sét",
      { role: "heat_radiation", anchor: false, state: { tone: "hot" } }
    );
    b.edge(ground, heat, "beside");
  } else {
    // Biến thể kênh: mây -> plasma -> đất + không khí ion hóa quanh kênh.
    const ionized = b.add("particle_field", ionizedLabel, {
      role: "ionized_air",
      anchor: false,
      state: { tone: "accent", ratio: 0.7 },
    });
    b.edge(plasma, ionized, "beside");
  }
  // Sub-variant theo vòng scene: cùng biến thể quay lại phải thêm
  // node thật khác (nhiệt tỏa/nhiệt kế/Mặt Trời/ion hóa) để signature
  // graph không lặp nguyên trạng >=3 scene trong video dài.
  // Lệch pha với variant (sceneIndex%3) để tổ hợp variant×sub đủ 9
  // signature khác nhau khi builder thử variantOffset chống lặp.
  const sub = Math.floor(Math.abs(ctx.sceneIndex) / 3) % 3;
  const roles = new Set(b.nodes.map((n) => n.role));
  const addHeat = (): void => {
    const heat = b.add(
      "arrow_flow",
      setEl ? `nhiệt tỏa ra từ ${setEl}` : "nhiệt tỏa ra từ kênh sét",
      { role: "heat_radiation", anchor: false, state: { tone: "hot" } }
    );
    b.edge(ground, heat, "beside");
  };
  const addThermometer = (): void => {
    const thermometer = b.add(
      "thermometer",
      setEl ? `nhiệt kế đo ${setEl}` : "nhiệt kế đo kênh sét",
      {
        role: "lightning_temperature",
        anchor: false,
        state: { tone: "hot", ...(hotTemp !== undefined ? { temperature: hotTemp } : {}) },
      }
    );
    b.edge(plasma, thermometer, "beside");
  };
  const addSun = (): void => {
    if (!sunEl) return;
    const sun = b.add("concept_node", sunEl, {
      role: "sun",
      anchor: false,
      state: { tone: "hot" },
    });
    b.edge(plasma, sun, "beside");
  };
  const addIonized = (): void => {
    const ionized = b.add("particle_field", ionizedLabel, {
      role: "ionized_air",
      anchor: false,
      state: { tone: "accent", ratio: 0.75 },
    });
    b.edge(plasma, ionized, "beside");
  };
  if (sub === 0 && !roles.has("heat_radiation")) addHeat();
  else if (sub === 1 && !roles.has("lightning_temperature")) addThermometer();
  else if (sub === 2 && sunEl && !roles.has("sun")) addSun();
  else if (!roles.has("ionized_air")) addIonized();
  else if (!roles.has("heat_radiation")) addHeat();
}

/**
 * Họ mới nhận diện từ claim khi primitive generic (process_flow /
 * transformation / text_board_fallback): sóng, xác suất, quỹ đạo, cân
 * bằng/lực, dãy số, tỉ lệ/phần trăm. Trả true nếu đã dựng graph.
 */
/**
 * Họ số mũ/Avogadro: cơ thể người (pictogram) chứa trường hạt nguyên
 * tử chuyển động + thang lũy thừa mười đếm bậc độ lớn; biến thể cầu
 * nối mol/hằng số Avogadro, phân tử nước/nguyên tử thành phần, trao
 * đổi nguyên tử. Số mũ đích chỉ lấy từ claim (a×10^n), không bịa.
 */
function buildExponentScale(ctx: DeriveContext): void {
  const { b, claimText } = ctx;
  const variant = ((ctx.variant % 4) + 4) % 4;
  const superscripts: Record<string, string> = {
    "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  };
  const exponents = [...claimText.matchAll(/[×x]\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)]
    .map((m) => Number([...m[1]!].map((c) => superscripts[c] ?? "").join("")))
    .filter((n) => Number.isFinite(n) && n > 0);
  const target = exponents.length > 0 ? Math.max(...exponents) : 27;
  const rungs: number[] = [];
  for (let e = 0; e < target; e += 3) rungs.push(e);
  if (rungs[rungs.length - 1] !== target) rungs.push(target);
  const el = (pattern: RegExp, fallback: string): string =>
    ctx.elements.find((e) => pattern.test(fold(e))) ?? fallback;
  const bodyEl = el(/co the nguoi|mot mol chat/, "cơ thể người");
  const fieldEl = el(/nguyen tu trong co the/, "nguyên tử trong cơ thể");
  const ladderEl = el(/thang luy thua/, "thang lũy thừa mười");
  const addBody = (): string =>
    b.add("concept_node", bodyEl, {
      role: "human_body",
      anchor: false,
      state: { tone: "accent", ratio: 0.85 },
    });
  const addField = (): string =>
    b.add("particle_field", fieldEl, {
      role: "atom_field",
      anchor: false,
      state: { tone: "accent", ratio: 0.95 },
    });
  const addLadder = (): string =>
    b.add("number_line", ladderEl, {
      role: "exponent_ladder",
      anchor: false,
      values: rungs,
      state: { tone: "positive", value: target, ratio: Math.min(1, target / 27) },
    });
  // Sub-variant theo vòng scene: cùng biến thể quay lại sau 4 scene
  // phải thêm node thật khác (Avogadro/phân tử nước/trường hạt) để
  // signature graph không lặp nguyên trạng >=3 scene.
  const sub = Math.abs(ctx.sceneIndex) % 3;
  const addAvogadro = (): string =>
    b.add("concept_node", el(/avogadro/, "hằng số Avogadro"), {
      role: "avogadro_constant",
      anchor: false,
      state: { tone: "positive" },
    });
  const addWater = (): string =>
    b.add("node_link", el(/phan tu nuoc/, "phân tử nước"), {
      role: "water_molecule",
      anchor: false,
      state: { tone: "cold", ratio: 0.55 },
    });
  if (variant === 1) {
    const massEl = el(/khoi luong/, "khối lượng cơ thể");
    const moleEl = el(/so mol/, "số mol");
    const avogadroEl = el(/avogadro/, "hằng số Avogadro");
    const mass = b.add("concept_node", massEl, {
      role: "body_mass",
      anchor: false,
      state: { tone: "neutral" },
    });
    const mole = b.add("arrow_flow", moleEl, {
      role: "mole_bridge",
      anchor: false,
      state: { tone: "accent" },
    });
    const avogadro = b.add("concept_node", avogadroEl, {
      role: "avogadro_constant",
      anchor: false,
      state: { tone: "positive" },
    });
    const ladder = addLadder();
    b.edge(mass, mole, "flows_to", "chia khối lượng mol");
    b.edge(mole, avogadro, "flows_to", "nhân hằng số Avogadro");
    b.edge(avogadro, ladder, "flows_to", "ra số hạt nguyên tử");
    if (sub === 1) {
      const field = addField();
      b.edge(ladder, field, "flows_to", "số hạt lấp đầy cơ thể");
    } else if (sub === 2) {
      const body = addBody();
      b.edge(body, mass, "connects", "cân khối lượng cơ thể");
    }
    return;
  }
  if (variant === 2) {
    const waterEl = el(/phan tu nuoc/, "phân tử nước");
    const hydroEl = el(/nguyen tu hydro/, "nguyên tử hydro");
    const oxyEl = el(/nguyen tu oxy/, "nguyên tử oxy");
    const water = b.add("node_link", waterEl, {
      role: "water_molecule",
      anchor: false,
      state: { tone: "cold", ratio: 0.55 },
    });
    const hydro = b.add("particle_field", hydroEl, {
      role: "element_atom",
      anchor: false,
      state: { tone: "accent", ratio: 0.8 },
    });
    const oxy = b.add("particle_field", oxyEl, {
      role: "element_atom",
      anchor: false,
      state: { tone: "negative", ratio: 0.6 },
    });
    const body = addBody();
    b.edge(hydro, water, "inside");
    b.edge(oxy, water, "inside");
    b.edge(water, body, "flows_to", "nước chiếm phần lớn cơ thể");
    if (sub === 1) {
      const ladder = addLadder();
      b.edge(body, ladder, "beside", "đếm theo bậc mười");
    } else if (sub === 2) {
      const field = addField();
      b.edge(field, body, "inside");
    }
    return;
  }
  if (variant === 3) {
    const exchangeEl = el(/trao doi khi/, "trao đổi khí");
    const body = addBody();
    const exchange = b.add("arrow_flow", exchangeEl, {
      role: "atom_exchange",
      anchor: false,
      state: { tone: "positive" },
    });
    const field = addField();
    const ladder = addLadder();
    b.edge(exchange, body, "flows_to", "nguyên tử mới đi vào");
    b.edge(field, body, "inside");
    b.edge(body, ladder, "beside", "bậc độ lớn giữ nguyên");
    if (sub === 1) {
      const water = addWater();
      b.edge(water, body, "inside");
    } else if (sub === 2) {
      const avogadro = addAvogadro();
      b.edge(avogadro, ladder, "beside", "mốc đếm hạt theo mol");
    }
    return;
  }
  const body = addBody();
  const field = addField();
  const ladder = addLadder();
  b.edge(field, body, "inside");
  b.edge(body, ladder, "beside", "đếm theo bậc mười");
  b.edge(field, ladder, "causes", "số hạt quyết định bậc thang");
  if (sub === 1) {
    const avogadro = addAvogadro();
    b.edge(avogadro, ladder, "beside", "mốc đếm hạt theo mol");
  } else if (sub === 2) {
    const water = addWater();
    b.edge(water, body, "inside");
  }
}

function buildGenericFamily(ctx: DeriveContext): boolean {
  const { b, claimText, variant } = ctx;
  const el0 = ctx.elements[0]!;
  // Kênh plasma sét thắng wave/balance/orbit nhắc thoáng: chỉ khi trọng
  // tâm scene thật về âm thanh lan truyền mới nhường cho wave.
  const soundFocus =
    isWaveRelevant(ctx.focusFolded) &&
    /am thanh|tieng sam|dao dong/.test(ctx.focusFolded);
  if (relevantInScene(ctx, isLightningRelevant) && !soundFocus) {
    buildLightning(ctx);
    return true;
  }
  if (/xac suat|ngau nhien|dong xu|xuc xac/.test(ctx.folded)) {
    const percents = [...claimText.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) =>
      Number(m[1]!.replace(",", "."))
    );
    const nums = percents.length > 0 ? percents : decimalNumbersIn(claimText).slice(0, 4);
    const field = b.add("particle_field", `${el0} cho các kết quả ngẫu nhiên`, {
      role: "outcomes",
    });
    const bar = b.add("bar_compare", `tỉ lệ khả năng của ${el0}`, {
      role: "probability_bars",
      ...(nums.length > 0 ? { values: nums } : {}),
    });
    const concept = b.add(
      "concept_node",
      variant === 0 ? el0 : variant === 1 ? `kết quả của ${el0}` : `kỳ vọng của ${el0}`,
      { role: "probability_concept" }
    );
    b.edge(concept, field, "connects");
    b.edge(field, bar, variant === 2 ? "causes" : "flows_to");
    return true;
  }
  if (relevantInScene(ctx, isWaveRelevant)) {
    const waveEl = b.pick(/song|nguon/, 0);
    const wave = b.add("wave", `${waveEl} phát sóng lan truyền`, {
      role: "wave",
      anchorElement: waveEl,
    });
    const field = b.add("particle_field", `môi trường quanh ${waveEl} dao động`, {
      role: "medium",
      anchorElement: waveEl,
    });
    b.edge(wave, field, "flows_to");
    if (variant === 1) {
      const source = b.add("concept_node", `nguồn phát của ${waveEl}`, {
        role: "wave_source",
        anchorElement: waveEl,
      });
      b.edge(source, wave, "causes");
    } else if (variant === 2) {
      const nums = decimalNumbersIn(claimText).slice(0, 4);
      const bar = b.add("bar_compare", `biên độ sóng của ${waveEl}`, {
        role: "wave_amplitude",
        anchorElement: waveEl,
        ...(nums.length > 0 ? { values: nums } : {}),
      });
      b.edge(field, bar, "flows_to");
    } else {
      const arrow = b.add("arrow_flow", `hướng truyền sóng từ ${waveEl}`, {
        role: "propagation",
        anchorElement: waveEl,
      });
      b.edge(arrow, wave, "flows_to");
    }
    return true;
  }
  if (relevantInScene(ctx, isOrbitRelevant)) {
    const orbit = b.add("orbit", `${el0} trên quỹ đạo quay`, { role: "orbit" });
    const center = b.add(
      "concept_node",
      variant === 1 ? `tâm quỹ đạo của ${el0}` : el0,
      { role: "orbit_center" }
    );
    b.edge(orbit, center, "connects");
    if (variant === 2) {
      const stars = b.add("particle_field", `không gian quanh quỹ đạo của ${el0}`, {
        role: "orbit_space",
      });
      b.edge(stars, orbit, "connects");
    } else {
      const arrow = b.add("arrow_flow", `hướng chuyển động của ${el0}`, { role: "motion" });
      b.edge(arrow, orbit, "flows_to");
    }
    return true;
  }
  if (/day so|cap so cong|cap so nhan|so hang|fibonacci/.test(ctx.folded)) {
    const values = boardValues(ctx);
    const line = b.add("number_line", `${el0} trên trục số`, {
      role: "sequence_axis",
      ...(values.length > 0 ? { values } : {}),
    });
    const grid = b.add("grid_cells", `các số hạng của ${el0}`, {
      role: "sequence_terms",
      ...(values.length > 0 ? { values } : {}),
    });
    const concept = b.add(
      "concept_node",
      variant === 0 ? el0 : variant === 1 ? `quy luật của ${el0}` : `số hạng tiếp theo của ${el0}`,
      { role: "sequence_concept" }
    );
    b.edge(grid, line, "flows_to");
    b.edge(concept, grid, variant === 2 ? "causes" : "connects");
    return true;
  }
  if (relevantInScene(ctx, isBalanceRelevant)) {
    const balance = b.add("balance", `cân bằng lực trên ${el0}`, { role: "force_balance" });
    const concept = b.add("concept_node", el0, { role: "force_concept" });
    b.edge(concept, balance, "above");
    if (variant === 1) {
      const counter = b.add("arrow_flow", `lực đối lại giữ ${el0} đứng yên`, {
        role: "counter_force",
      });
      b.edge(counter, balance, "flows_to");
    } else if (variant === 2) {
      const nums = decimalNumbersIn(claimText).slice(0, 4);
      const bar = b.add("bar_compare", `độ lớn hai lực trên ${el0}`, {
        role: "force_magnitudes",
        ...(nums.length > 0 ? { values: nums } : {}),
      });
      b.edge(bar, balance, "beside");
    } else {
      const arrow = b.add("arrow_flow", `lực tác dụng lên ${el0}`, { role: "applied_force" });
      b.edge(arrow, balance, "flows_to");
    }
    return true;
  }
  if (/phan tram|ti le|ty le|%/.test(ctx.folded)) {
    buildRatio(ctx);
    return true;
  }
  return false;
}

/**
 * Suy SceneGraph từ mechanism + claim của scene. Luôn trả graph không rỗng
 * (tối thiểu 2 node 1 cạnh), label neo mechanism.elements, số liệu
 * (mật độ/tỉ lệ/values/nhiệt độ) chỉ lấy từ claim/boardLines, seed
 * deterministic theo claim + sceneIndex.
 */
export function deriveSceneGraph(params: {
  claimText: string;
  objective: string;
  mechanism: SceneGraphMechanismInput;
  sceneIndex: number;
  boardLines?: string[];
  /**
   * Khái niệm danh từ từ claim (vd extractClaimNounConcepts của
   * designPlan) để bổ sung concept node cho graph mỏng; vắng mặt thì
   * tự trích đơn giản từ claimText/objective.
   */
  concepts?: string[];
  /** Biến thể hình tường minh (họ exponent 0..3); vắng mặt suy từ sceneIndex. */
  variant?: number;
}): SceneGraph {
  const elements = (params.mechanism.elements ?? [])
    .map((e) => String(e).trim())
    .filter(Boolean)
    .filter((e, i, arr) => arr.findIndex((x) => fold(x) === fold(e)) === i);
  // Element mảnh/tên biến thô được sửa thành cụm trọn từ ngữ cảnh trước
  // khi dựng graph: nhãn node không bao giờ là "trời"/"đốt"/"t_sét".
  const contextText = `${params.claimText ?? ""} ${params.objective ?? ""} ${params.mechanism.process ?? ""}`;
  const repaired = repairElements(elements, contextText, params.concepts ?? []);
  const safeElements = repaired.length > 0 ? repaired : ["khái niệm đang xét"];
  const foldedAll = fold(`${contextText} ${safeElements.join(" ")}`);
  const b = new GraphBuilder(safeElements, foldedAll);
  // Biến thể deterministic: sceneIndex luân phiên phần tử nhấn mạnh,
  // mệnh đề objective (ion hóa/nhiệt độ/kênh) dịch pha biến thể — cùng
  // objective lặp 3 scene vẫn khác nhau nhờ sceneIndex.
  const objectiveFolded = fold(params.objective ?? "");
  const objectiveOffset = /ion hoa|khong khi/.test(objectiveFolded)
    ? 2
    : /nhiet|nong hon|so sanh|mat troi|gap/.test(objectiveFolded)
      ? 1
      : 0;
  const sceneIdx = Math.abs(Math.trunc(params.sceneIndex ?? 0));
  const ctx: DeriveContext = {
    claimText: params.claimText ?? "",
    objective: params.objective ?? "",
    mechanism: params.mechanism,
    boardLines: params.boardLines ?? [],
    concepts: params.concepts ?? [],
    text: contextText,
    folded: foldedAll,
    focusFolded: fold(
      `${params.objective ?? ""} ${params.mechanism.process ?? ""} ${safeElements.join(" ")}`
    ),
    claimFolded: fold(params.claimText ?? ""),
    variant: params.variant ?? (sceneIdx + objectiveOffset) % 3,
    sceneIndex: sceneIdx,
    elements: safeElements,
    b,
  };

  // Trọng tâm scene là sét/plasma: tổ hợp kênh plasma thắng primitive
  // generic/so sánh/tỉ lệ (bệnh vòng 3: sét bị vẽ sóng âm/cân thăng
  // bằng). Primitive chuyên biệt khác (nổi/mạng/lớp/algoritm) giữ nguyên.
  const lightningFocus =
    isLightningRelevant(ctx.focusFolded) &&
    !(
      isWaveRelevant(ctx.focusFolded) &&
      /am thanh|tieng sam|dao dong/.test(ctx.focusFolded)
    );
  const genericPrimitive = [
    "process_flow",
    "transformation",
    "text_board_fallback",
    "two_state_comparison",
    "ratio_board",
  ].includes(params.mechanism.primitive);
  if (lightningFocus && genericPrimitive) {
    buildLightning(ctx);
  } else switch (params.mechanism.primitive) {
    case "buoyancy_density":
      buildBuoyancy(ctx);
      break;
    case "molecular_lattice":
      buildMolecularLattice(ctx);
      break;
    case "stratified_layers":
      buildStratified(ctx);
      break;
    case "exponent_scale":
      buildExponentScale(ctx);
      break;
    case "two_state_comparison":
      buildTwoState(ctx);
      break;
    case "algorithm_board":
      buildAlgorithm(ctx);
      break;
    case "ratio_board":
      buildRatio(ctx);
      break;
    case "timeline_board":
      buildTimeline(ctx);
      break;
    case "structure_diagram":
      buildStructure(ctx);
      break;
    case "process_flow":
    case "transformation":
      if (!buildGenericFamily(ctx)) {
        buildConceptChain(ctx, params.mechanism.primitive === "transformation" ? "causes" : "flows_to");
      }
      break;
    case "text_board_fallback":
    default:
      // Primitive lạ/generic: nhận diện họ từ claim, còn lại chuỗi khái
      // niệm từ elements — tuyệt đối không graph rỗng.
      if (!buildGenericFamily(ctx)) buildConceptChain(ctx, "causes");
      break;
  }

  // Đa dạng hoá signature theo vòng scene cho họ graph deterministic
  // theo claim (băng nổi/tỉ lệ/cấu trúc...): scene vòng sau thêm node
  // concept thật từ claim (0/1/2 node phụ theo floor(scene/3)%3, kind
  // luân phiên) để builder/repair chống lặp graph >=3 scene có biến
  // thể thật mà thử. Họ exponent/lightning có sub-variant riêng.
  if (params.mechanism.primitive !== "exponent_scale") {
    const extraCount = Math.floor(sceneIdx / 3) % 3;
    const labelPool = [
      ...ctx.concepts,
      ...extractClaimConceptsSimple(contextText, safeElements),
      ...safeElements,
    ]
      .map((c) => sanitizeNodeLabel(String(c).trim(), fold(contextText)))
      .filter((c) => c && !isGenericGraphLabel(c) && !isFragmentLabel(c) &&
        !isMetaLabel(c) && !isPureNumberLabel(c));
    const extraKinds = ["particle_field", "node_link", "arrow_flow", "concept_node"] as const;
    for (let k = 0; k < extraCount && labelPool.length > 0; k++) {
      const concept = labelPool[(sceneIdx + k) % labelPool.length]!;
      const existing = new Set(b.nodes.map((n) => fold(n.label)));
      const label = existing.has(fold(concept))
        ? `${concept} trong cơ chế`
        : concept;
      if (existing.has(fold(label))) continue;
      const id = b.add(extraKinds[(sceneIdx + k) % extraKinds.length]!, label, {
        role: "claim_concept",
      });
      if (b.nodes.length > 1) b.edge(id, b.nodes[0]!.id, "connects");
    }
  }

  // Graph mỏng được bổ sung concept thật từ claim tới >=3 node.
  enrichThinGraph(ctx);

  // Lưới an toàn contract: không bao giờ trả graph rỗng/orphan.
  if (b.nodes.length < 2) {
    const first = b.nodes[0]?.id ?? b.add("concept_node", safeElements[0]!, { role: "concept" });
    const second = b.add("arrow_flow", `quá trình biến đổi của ${safeElements[0]}`, {
      role: "process_flow",
    });
    b.edge(first, second, "flows_to");
  }
  const connected = new Set(b.edges.flatMap((e) => [e.from, e.to]));
  const anchorId = b.nodes[0]!.id;
  for (const node of b.nodes) {
    if (node.id !== anchorId && !connected.has(node.id)) {
      b.edge(node.id, anchorId, "connects");
    }
  }
  if (b.edges.length === 0) b.edge(b.nodes[0]!.id, b.nodes[1]!.id, "connects");

  return {
    version: SCENE_GRAPH_VERSION,
    seed: sceneGraphSeed(params.claimText ?? "", params.sceneIndex ?? 0),
    nodes: b.nodes,
    edges: b.edges,
  };
}
