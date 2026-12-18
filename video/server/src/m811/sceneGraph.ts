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
 * Validate SceneGraph theo contract; trả lỗi có mã (rỗng = qua).
 * mechanismElements (nếu cấp): mọi label node phải neo một element —
 * label bằng element hoặc chứa element (so khớp không dấu/hoa thường).
 * Graph vắng mặt không qua đây (validator designPlan chỉ gọi khi có graph,
 * plan cũ tương thích ngược).
 */
export function validateSceneGraph(
  graph: SceneGraph,
  mechanismElements?: readonly string[] | null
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
  const foldedElements = elements.map((e) => fold(e));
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
    if (!label || isMetaLabel(label) || isPureNumberLabel(label)) {
      errors.push(
        `SCENE_GRAPH_LABEL_UNANCHORED: node "${id}" label "${label}" rỗng/meta/số thuần, không neo phần tử visual thật`
      );
    } else if (foldedElements.length > 0) {
      const foldedLabel = fold(label);
      if (!foldedElements.some((el) => el && foldedLabel.includes(el))) {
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

/** Nhiệt độ °C trong claim, theo thứ tự xuất hiện. */
function temperaturesIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(-?\d+(?:[.,]\d+)?)\s*(?:°\s*c|độ\s*c)/gi)) {
    out.push(Number(m[1]!.replace(",", ".")));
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

  constructor(private readonly elements: string[]) {}

  /**
   * Label bắt buộc chứa một mechanism element (validator neo label).
   * Call-site phải tự viết label chứa element trong câu (vd "lực đẩy giữ
   * cục băng"); ghép dự phòng cuối cùng mới dùng " — element", tuyệt đối
   * không đuôi ngoặc "(element)" xấu trên hình.
   */
  anchored(preferred: string, element?: string): string {
    const label = preferred.trim().replace(/\s*\([^)]*\)\s*$/, "").trim();
    const folded = fold(label);
    if (this.elements.some((el) => el && folded.includes(fold(el)))) return label;
    const anchor = element && this.elements.includes(element) ? element : this.elements[0];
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
    } = {}
  ): string {
    let id = opts.id ?? `${kind}_${this.nodes.filter((n) => n.kind === kind).length + 1}`;
    while (this.usedIds.has(id)) id = `${id}_x`;
    this.usedIds.add(id);
    const node: SceneGraphNode = {
      id,
      kind,
      label: this.anchored(label, opts.anchorElement),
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
    .map((c) => String(c).trim().split(/\s+/).slice(0, 4).join(" "))
    .filter((c) => c && !isMetaLabel(c) && !isPureNumberLabel(c))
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
  // Claim không trích được khái niệm nào: vẫn đủ 3 node neo element.
  const fallbacks = [
    `trạng thái của ${ctx.elements[0]}`,
    `quá trình của ${ctx.elements[0]} tiếp diễn`,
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
  const { b, claimText } = ctx;
  const ids = ctx.elements.slice(0, 5).map((el, i) =>
    b.add("concept_node", el, {
      role: i === 0 ? "cause" : "effect",
      state: { tone: i === 0 ? "accent" : "neutral" },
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
    b.edge(ids[i - 1]!, ids[i]!, i % 2 === 1 ? relation : "flows_to");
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
 * Họ mới nhận diện từ claim khi primitive generic (process_flow /
 * transformation / text_board_fallback): sóng, xác suất, quỹ đạo, cân
 * bằng/lực, dãy số, tỉ lệ/phần trăm. Trả true nếu đã dựng graph.
 */
function buildGenericFamily(ctx: DeriveContext): boolean {
  const { b, folded, claimText } = ctx;
  const el0 = ctx.elements[0]!;
  if (/xac suat|ngau nhien|dong xu|xuc xac/.test(folded)) {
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
    const concept = b.add("concept_node", el0, { role: "probability_concept" });
    b.edge(concept, field, "connects");
    b.edge(field, bar, "flows_to");
    return true;
  }
  if (/song|dao dong|buoc song|tan so|rung dong/.test(folded)) {
    const waveEl = b.pick(/song|nguon/, 0);
    const wave = b.add("wave", `${waveEl} phát sóng lan truyền`, {
      role: "wave",
      anchorElement: waveEl,
    });
    const field = b.add("particle_field", `môi trường quanh ${waveEl} dao động`, {
      role: "medium",
      anchorElement: waveEl,
    });
    const arrow = b.add("arrow_flow", `hướng truyền sóng từ ${waveEl}`, {
      role: "propagation",
      anchorElement: waveEl,
    });
    b.edge(wave, field, "flows_to");
    b.edge(arrow, wave, "flows_to");
    return true;
  }
  if (/quy dao|quay quanh|chuyen dong tron|hanh tinh|ve tinh|quay vong/.test(folded)) {
    const orbit = b.add("orbit", `${el0} trên quỹ đạo quay`, { role: "orbit" });
    const center = b.add("concept_node", el0, { role: "orbit_center" });
    const arrow = b.add("arrow_flow", `hướng chuyển động của ${el0}`, { role: "motion" });
    b.edge(orbit, center, "connects");
    b.edge(arrow, orbit, "flows_to");
    return true;
  }
  if (/day so|cap so cong|cap so nhan|so hang|fibonacci/.test(folded)) {
    const values = boardValues(ctx);
    const line = b.add("number_line", `${el0} trên trục số`, {
      role: "sequence_axis",
      ...(values.length > 0 ? { values } : {}),
    });
    const grid = b.add("grid_cells", `các số hạng của ${el0}`, {
      role: "sequence_terms",
      ...(values.length > 0 ? { values } : {}),
    });
    const concept = b.add("concept_node", el0, { role: "sequence_concept" });
    b.edge(grid, line, "flows_to");
    b.edge(concept, grid, "connects");
    return true;
  }
  if (/can bang|luc|gia toc|trong luc/.test(folded)) {
    const balance = b.add("balance", `cân bằng lực trên ${el0}`, { role: "force_balance" });
    const arrow = b.add("arrow_flow", `lực tác dụng lên ${el0}`, { role: "applied_force" });
    const concept = b.add("concept_node", el0, { role: "force_concept" });
    b.edge(concept, balance, "above");
    b.edge(arrow, balance, "flows_to");
    return true;
  }
  if (/phan tram|ti le|ty le|%/.test(folded)) {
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
}): SceneGraph {
  const elements = (params.mechanism.elements ?? [])
    .map((e) => String(e).trim())
    .filter(Boolean)
    .filter((e, i, arr) => arr.findIndex((x) => fold(x) === fold(e)) === i);
  const safeElements = elements.length > 0 ? elements : ["khái niệm đang xét"];
  const b = new GraphBuilder(safeElements);
  const ctx: DeriveContext = {
    claimText: params.claimText ?? "",
    objective: params.objective ?? "",
    mechanism: params.mechanism,
    boardLines: params.boardLines ?? [],
    concepts: params.concepts ?? [],
    text: `${params.claimText ?? ""} ${params.objective ?? ""} ${params.mechanism.process ?? ""}`,
    folded: fold(
      `${params.claimText ?? ""} ${params.objective ?? ""} ${params.mechanism.process ?? ""} ${safeElements.join(" ")}`
    ),
    elements: safeElements,
    b,
  };

  switch (params.mechanism.primitive) {
    case "buoyancy_density":
      buildBuoyancy(ctx);
      break;
    case "molecular_lattice":
      buildMolecularLattice(ctx);
      break;
    case "stratified_layers":
      buildStratified(ctx);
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
