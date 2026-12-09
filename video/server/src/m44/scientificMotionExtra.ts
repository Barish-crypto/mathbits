/**
 * M4.4/M4.5 Extended Scientific Motion Builders — supports director overrides
 * (variant style, camera intensity, motion boost, visual simplification) while
 * keeping every coordinate/state strictly driven by authoritative M4.2 models.
 *
 * Concepts:
 * 1. mathematics/derivative_tangent — Secant-to-tangent geometric derivative (Δx → 0)
 * 2. physics/spacetime_curvature — 3D depressed Flamm-like spacetime grid + central mass + geodesic
 * 3. biology/protein_synthesis — DNA → mRNA transcription → Ribosome codon translation → Polypeptide
 */
import type { DomainModel, DomainState } from "../domains/types.js";
import { buildCamera2DTracks, buildSevenBeatSegments } from "./cameraDirector.js";
import { computeSafeZones, dimensionsForAspectRatio, getDomainTheme } from "./designSystem.js";
import {
  createSphereMesh,
  createTubeBetween,
  vec3,
} from "./engine3d.js";
import type {
  M44AspectRatio,
  M44DynamicSceneSpec,
  M44LightSpec,
  M44Mesh3D,
  M44Object3D,
  M44Scene3D,
  M44SceneGraph,
  M44SceneNode,
  M44Vec2,
} from "./types.js";

export interface M44DirectorOverrides {
  variantStyle?: "scientific" | "cinematic" | "conceptual" | "technical" | "documentary";
  cameraZoomScale?: number;
  motionBoost?: number;
  simplifyVisuals?: boolean;
  customBadge?: string;
}

export interface ExtraScientificSceneOptions {
  sceneId: string;
  model: DomainModel;
  states: DomainState[];
  aspectRatio?: M44AspectRatio;
  durationSec?: number;
  fps?: number;
  seed?: number;
  directorOverrides?: M44DirectorOverrides;
}

const EXTRA_3D_LIGHTS: M44LightSpec[] = [
  { id: "amb", kind: "ambient", color: "#cbd5e1", intensity: 0.45 },
  { id: "key", kind: "directional", color: "#ffffff", intensity: 0.92, direction: vec3(-0.4, -0.9, -0.35), castShadow: false },
  { id: "rim", kind: "directional", color: "#38bdf8", intensity: 0.38, direction: vec3(0.6, -0.3, 0.7) },
];

// ── 1. MATHEMATICS: GEOMETRIC DERIVATIVE (SECANT → TANGENT) ─────────────────

export function buildDerivativeTangentScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("mathematics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const ov = opts.directorOverrides ?? {};
  const style = ov.variantStyle ?? "scientific";
  const zoomMul = ov.cameraZoomScale ?? (style === "cinematic" ? 1.06 : 1.0);
  const motionBoost = ov.motionBoost ?? (style === "cinematic" ? 1.25 : 1.0);

  const a = Number(opts.model.parameters.a ?? 1);
  const b = Number(opts.model.parameters.b ?? -2);
  const c = Number(opts.model.parameters.c ?? -3);
  const f = (x: number) => a * x * x + b * x + c;
  const df = (x: number) => 2 * a * x + b;

  const stage = zones.visualStage;
  const pad = 44;
  const xMin = -2.5;
  const xMax = 5.0;
  const yMin = -5.2;
  const yMax = 6.8;
  const plotW = stage.w - pad * 2;
  const plotH = stage.h - pad * 2;
  const scaleX = plotW / (xMax - xMin);
  const scaleY = plotH / (yMax - yMin);
  const originPx: M44Vec2 = {
    x: stage.x + pad + ((0 - xMin) / (xMax - xMin)) * plotW,
    y: stage.y + pad + (1 - (0 - yMin) / (yMax - yMin)) * plotH,
  };
  const m2s = (mx: number, my: number): M44Vec2 => ({
    x: originPx.x + mx * scaleX,
    y: originPx.y - my * scaleY,
  });

  const curvePts: M44Vec2[] = [];
  for (let i = 0; i <= 96; i++) {
    const mx = -2.0 + (i / 96) * 6.2;
    const my = f(mx);
    if (my >= yMin - 0.5 && my <= yMax + 0.5) curvePts.push(m2s(mx, my));
  }

  const x0 = 2.0;
  const y0 = f(x0);
  const p0Screen = m2s(x0, y0);
  const tag = style === "cinematic" ? " [Điện ảnh]" : style === "conceptual" ? " [Trực giác]" : "";

  const segments = buildSevenBeatSegments({
    domainId: "mathematics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: `Ý nghĩa hình học của Đạo hàm${tag}`,
        subtitle: style === "conceptual" ? "Độ dốc tại ĐÚNG một điểm là gì?" : "Cát tuyến biến thành tiếp tuyến ra sao?",
        equationLines: ["f(x) = x² - 2x - 3", "Hệ số góc cát tuyến: m_PQ = Δy / Δx"],
        highlight: 1,
      },
      establish_context: {
        title: "Hai điểm P(x₀, y₀) và Q(x₀ + Δx, y)",
        subtitle: "Đường thẳng đi qua P và Q gọi là cát tuyến",
        equationLines: ["Δx = x_Q - x_P · Δy = f(x₀ + Δx) - f(x₀)", "Cát tuyến đo tốc độ biến thiên trung bình"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Cho Q tiến dần về P (Δx → 0)",
        subtitle: "Tam giác vuông (Δx, Δy) thu nhỏ liên tục",
        equationLines: ["m_PQ = [f(x₀ + Δx) - f(x₀)] / Δx", "Khi Δx → 0, tỉ số hội tụ về một giá trị duy nhất"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Giới hạn cát tuyến = Tiếp tuyến!",
        subtitle: "Tại x₀ = 2: m_PQ tiến sát f'(2) = 2(2) - 2 = 2",
        equationLines: ["f'(x₀) = lim(Δx → 0) [f(x₀ + Δx) - f(x₀)] / Δx", "Đạo hàm f'(x₀) chính là hệ số góc tiếp tuyến"],
        highlight: 1,
      },
      show_transformation: {
        title: "Trượt điểm P dọc theo đồ thị",
        subtitle: "Độ dốc tiếp tuyến f'(x) = 2x - 2 đổi liên tục",
        equationLines: ["x < 1 ⇒ f'(x) < 0 (hàm nghịch biến)", "x = 1 ⇒ f'(1) = 0 · x > 1 ⇒ f'(x) > 0"],
        highlight: 1,
      },
      explain_result: {
        title: "Liên hệ giải tích và hình học",
        subtitle: "Một công thức f'(x) mã hóa mọi tiếp tuyến",
        equationLines: ["Phương trình tiếp tuyến: y - y₀ = f'(x₀)(x - x₀)", "Mọi biến thiên tức thời đều quy về độ dốc"],
        highlight: 0,
      },
      summarize_insight: {
        title: "Tổng kết đạo hàm hình học",
        subtitle: "Cát tuyến (Δx) → Giới hạn (Δx→0) → Tiếp tuyến f'(x)",
        equationLines: ["f(x) = x² - 2x - 3 ⇒ f'(x) = 2x - 2", "Nền tảng của vật lý, tối ưu hóa và học máy"],
        highlight: 0,
      },
    },
  });

  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "Stage Panel",
      parentId: null,
      kind: "primitive2d",
      layer: 1,
      depth: 0,
      visible: true,
      opacity: 0.93,
      transform: { x: stage.x, y: stage.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "panel",
      primitive: { kind: "panel", w: stage.w, h: stage.h, cornerRadius: 24 },
    },
    {
      id: "grid",
      name: "Coordinate Grid",
      parentId: null,
      kind: "primitive2d",
      layer: 4,
      depth: 0,
      visible: !ov.simplifyVisuals,
      opacity: 0.85,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "grid",
      primitive: { kind: "grid", gridBounds: { xMin, xMax, yMin, yMax, stepX: 1, stepY: 1, originPx, scaleX, scaleY } },
    },
    {
      id: "axes",
      name: "Axes",
      parentId: null,
      kind: "primitive2d",
      layer: 5,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "axis",
      primitive: { kind: "axes", gridBounds: { xMin, xMax, yMin, yMax, stepX: 1, stepY: 1, originPx, scaleX, scaleY } },
    },
    {
      id: "particles",
      name: "Ambient Sparks",
      parentId: null,
      kind: "primitive2d",
      layer: 6,
      depth: 0,
      visible: !ov.simplifyVisuals,
      opacity: Math.min(0.8, 0.45 * motionBoost),
      transform: { x: stage.x + stage.w * 0.5, y: stage.y + stage.h * 0.5, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "curveMat",
      primitive: { kind: "particle_emitter", particleCount: Math.round(24 * motionBoost), particleSeed: 451, particleSpread: stage.w * 0.85 },
    },
    {
      id: "fn-curve",
      name: "Function Curve",
      parentId: null,
      kind: "primitive2d",
      layer: 12,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "curveMat",
      focusTarget: true,
      primitive: { kind: "curve", points: curvePts, drawProgress: 0 },
    },
    {
      id: "dx-leg",
      name: "Delta X Leg",
      parentId: null,
      kind: "primitive2d",
      layer: 14,
      depth: 0,
      visible: true,
      opacity: 0.9,
      transform: { x: p0Screen.x, y: p0Screen.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "dxMat",
      primitive: { kind: "line", x2: p0Screen.x + 120, y2: p0Screen.y, dashed: true },
    },
    {
      id: "dy-leg",
      name: "Delta Y Leg",
      parentId: null,
      kind: "primitive2d",
      layer: 14,
      depth: 1,
      visible: true,
      opacity: 0.9,
      transform: { x: p0Screen.x + 120, y: p0Screen.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "dyMat",
      primitive: { kind: "line", x2: p0Screen.x + 120, y2: p0Screen.y - 120, dashed: true },
    },
    {
      id: "secant-line",
      name: "Secant / Tangent Line",
      parentId: null,
      kind: "primitive2d",
      layer: 16,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: p0Screen.x - 160, y: p0Screen.y + 80, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "secantMat",
      focusTarget: true,
      primitive: { kind: "line", x2: p0Screen.x + 160, y2: p0Screen.y - 80 },
    },
    {
      id: "point-P",
      name: "Base Point P",
      parentId: null,
      kind: "primitive2d",
      layer: 20,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: p0Screen.x, y: p0Screen.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "pMat",
      focusTarget: true,
      primitive: { kind: "circle", radius: 13 },
    },
    {
      id: "point-Q",
      name: "Approaching Point Q",
      parentId: null,
      kind: "primitive2d",
      layer: 21,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: p0Screen.x + 100, y: p0Screen.y - 100, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "qMat",
      primitive: { kind: "circle", radius: 11 },
    },
    {
      id: "hud-progress",
      name: "Timeline Progress",
      parentId: null,
      kind: "primitive2d",
      layer: 90,
      depth: 0,
      visible: true,
      opacity: 0.95,
      transform: { x: zones.marginX, y: zones.disclaimerZone.y + zones.disclaimerZone.h + 12, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "progMat",
      primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
    },
  ];

  const camTracks = buildCamera2DTracks("mathematics", segments).map((tr) =>
    tr.property === "cameraZoom"
      ? {
          ...tr,
          keyframes: tr.keyframes.map((k) => ({ ...k, value: Number((1 + (k.value - 1) * zoomMul).toFixed(3)) })),
        }
      : tr
  );

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4501,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: style === "cinematic" ? "#050b1f" : theme.bgTop,
    backgroundBottom: style === "cinematic" ? "#111b3a" : theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "establishing", move: "zoom_in" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      grid: { id: "grid", stroke: theme.gridColor, strokeWidth: 1.2 },
      axis: { id: "axis", stroke: theme.axisColor, strokeWidth: 2.5 },
      curveMat: { id: "curveMat", stroke: style === "cinematic" ? "#22d3ee" : theme.primaryAccent, strokeWidth: 6, glowColor: "#38bdf8" },
      secantMat: { id: "secantMat", stroke: "#f43f5e", strokeWidth: 5 },
      dxMat: { id: "dxMat", stroke: "#facc15", strokeWidth: 3 },
      dyMat: { id: "dyMat", stroke: "#34d399", strokeWidth: 3 },
      pMat: { id: "pMat", fill: "#f97316", stroke: "#ffffff", strokeWidth: 3.5, glowColor: "#f97316" },
      qMat: { id: "qMat", fill: "#34d399", stroke: "#ffffff", strokeWidth: 3, glowColor: "#34d399" },
      progMat: { id: "progMat", fill: theme.primaryAccent },
    },
    lights: [],
    nodes,
    tracks: [
      ...camTracks,
      {
        id: "fn-draw",
        targetId: "fn-curve",
        property: "drawProgress",
        keyframes: [
          { tSec: 0, value: 0.05 },
          { tSec: dur * 0.18, value: 1.0, easing: "easeInOutCubic" },
          { tSec: dur, value: 1.0 },
        ],
      },
      {
        id: "prog",
        targetId: "hud-progress",
        property: "drawProgress",
        keyframes: [
          { tSec: 0, value: 0 },
          { tSec: dur, value: 1, easing: "linear" },
        ],
      },
    ],
    effects: [{ id: "vig", kind: "vignette", intensity: 0.18 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "mathematics",
      conceptId: "derivative_tangent",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Đồ thị chính xác theo giải tích f(x)=x²-2x-3, đạo hàm f'(x)=2x-2 (lim Δx→0).",
      isConceptualIllustration: false,
      units: { ...opts.model.units },
      stateIds: opts.states.map((s) => s.id),
    },
  };

  return {
    scene,
    model: opts.model,
    states: opts.states,
    evaluateDynamicAt: (tSec, base) => {
      const u = Math.max(0, Math.min(1, tSec / dur));
      // Phase 1 (0..0.55): P fixed at x0=2, Q shrinks Δx from 1.9 → 0.01 (secant → tangent)
      // Phase 2 (0.55..1.0): P sweeps across [-0.8, 3.2] carrying exact tangent line
      let curX = x0;
      let dx = 0.01;
      if (u < 0.55) {
        const shrink = Math.min(1, u / 0.52);
        dx = Math.max(0.01, 1.9 * Math.pow(1 - shrink, 1.7));
      } else {
        const sweepU = (u - 0.55) / 0.45;
        const tri = sweepU < 0.5 ? sweepU * 2 : (1 - sweepU) * 2;
        curX = -0.8 + tri * 4.0;
        dx = 0.01;
      }

      const curY = f(curX);
      const qX = curX + dx;
      const qY = f(qX);
      const secantSlope = (qY - curY) / dx;
      const exactSlope = df(curX);

      const pScr = m2s(curX, curY);
      const qScr = m2s(qX, qY);
      const cornerScr = m2s(qX, curY);
      const span = 1.45;
      const lineA = m2s(curX - span, curY - secantSlope * span);
      const lineB = m2s(curX + span, curY + secantSlope * span);

      const updatedNodes = base.nodes.map((ev) => {
        if (ev.node.id === "point-P") return { ...ev, worldX: pScr.x, worldY: pScr.y };
        if (ev.node.id === "point-Q") {
          return { ...ev, worldX: qScr.x, worldY: qScr.y, effectiveVisible: dx > 0.03 };
        }
        if (ev.node.id === "dx-leg" && ev.node.primitive) {
          return {
            ...ev,
            worldX: pScr.x,
            worldY: pScr.y,
            effectiveVisible: dx > 0.05,
            node: { ...ev.node, primitive: { ...ev.node.primitive, x2: cornerScr.x, y2: cornerScr.y } },
          };
        }
        if (ev.node.id === "dy-leg" && ev.node.primitive) {
          return {
            ...ev,
            worldX: cornerScr.x,
            worldY: cornerScr.y,
            effectiveVisible: dx > 0.05,
            node: { ...ev.node, primitive: { ...ev.node.primitive, x2: qScr.x, y2: qScr.y } },
          };
        }
        if (ev.node.id === "secant-line" && ev.node.primitive) {
          return {
            ...ev,
            worldX: lineA.x,
            worldY: lineA.y,
            node: { ...ev.node, primitive: { ...ev.node.primitive, x2: lineB.x, y2: lineB.y } },
          };
        }
        return ev;
      });

      return {
        ...base,
        nodes: updatedNodes,
        scientificValues: {
          x: Number(curX.toFixed(3)),
          y: Number(curY.toFixed(3)),
          dx: Number(dx.toFixed(4)),
          secantSlope: Number(secantSlope.toFixed(3)),
          slope: Number(exactSlope.toFixed(3)),
        },
      };
    },
  };
}

// ── 2. PHYSICS: EINSTEIN'S SPACETIME CURVATURE (3D EMBEDDING ANALOGY) ───────

export function buildSpacetimeCurvature3DScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("physics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;
  const ov = opts.directorOverrides ?? {};
  const style = ov.variantStyle ?? "scientific";
  const motionBoost = ov.motionBoost ?? (style === "cinematic" ? 1.3 : 1.0);

  const rs = Number(opts.model.parameters.rs ?? 1.2);
  const depthK = Number(opts.model.parameters.depthK ?? 4.2);
  const starMesh = createSphereMesh("central-mass", 1.05, 14, 10, "#fbbf24");
  const testBodyMesh = createSphereMesh("test-body", 0.34, 10, 7, "#38bdf8");

  const gridN = ov.simplifyVisuals ? 9 : 11;
  const halfSpan = 6.2;

  const segments = buildSevenBeatSegments({
    domainId: "physics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: style === "documentary" ? "Einstein & Độ cong Không-Thời gian" : "Độ cong Không-Thời gian là gì?",
        subtitle: "Trọng lực là hình học, không chỉ là lực kéo vô hình",
        equationLines: ["G_μν = (8πG / c⁴) T_μν  (Phương trình Einstein)", "Khối lượng-năng lượng làm cong hình học xung quanh"],
        highlight: 0,
      },
      establish_context: {
        title: "Không gian phẳng khi chưa có khối lượng",
        subtitle: "Các đường lưới tọa độ song song và thẳng đều",
        equationLines: ["Khi M = 0 ⇒ độ cong = 0 (không-thời gian phẳng)", "Vật tự do chuyển động thẳng đều theo quán tính"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Khối lượng M làm võng lưới không gian",
        subtitle: "Càng gần khối lượng lớn, độ võng z(r) càng sâu",
        equationLines: ["Minh họa nhúng 2D: z(r) = -k / √(r² + r_s²)", "Lưu ý: đây là phép tương tự hình học, không phải 4D"],
        highlight: 1,
      },
      visualize_difficult_concept: {
        title: "Đường trắc địa (Geodesic) bị uốn cong",
        subtitle: "Vật thử và tia sáng đi đường thẳng nhất trên mặt cong",
        equationLines: ["Vật chất bảo không-thời gian cách cong", "Không-thời gian bảo vật chất cách chuyển động"],
        highlight: 1,
      },
      show_transformation: {
        title: "Quỹ đạo quanh khối lượng trung tâm",
        subtitle: "Chuyển động quay sinh ra từ hình học cong liên tục",
        equationLines: ["Góc lệch tăng mạnh khi tham số va chạm b nhỏ", "Tia sáng qua gần Mặt Trời bị bẻ cong (1919)"],
        highlight: 0,
      },
      explain_result: {
        title: "Giới hạn của phép tương tự lưới cao su",
        subtitle: "Không-thời gian thực là 4D (gồm cả giãn nở thời gian)",
        equationLines: ["Lưới 2D chỉ minh họa phần cong không gian", "Trong GR thực, độ cong thời gian đóng vai trò chính"],
        highlight: 1,
      },
      summarize_insight: {
        title: "Tổng kết độ cong Không-Thời gian",
        subtitle: "Khối lượng → Độ cong → Quỹ đạo trắc địa",
        equationLines: ["G_μν = (8πG / c⁴) T_μν", "Cơ sở của GPS, thấu kính hấp dẫn & sóng hấp dẫn"],
        highlight: 0,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const massFactor = Math.min(1, u < 0.16 ? 0.1 + (u / 0.16) * 0.9 : 1);
    const zAt = (x: number, z: number) => {
      const r = Math.hypot(x, z);
      return -(depthK * massFactor) / Math.sqrt(r * r + rs * rs);
    };

    const objects: M44Object3D[] = [];
    // Build deformed 3D wireframe spacetime grid tubes
    const step = (halfSpan * 2) / (gridN - 1);
    for (let i = 0; i < gridN; i++) {
      const coord = -halfSpan + i * step;
      for (let j = 0; j < gridN - 1; j++) {
        const aCoord = -halfSpan + j * step;
        const bCoord = -halfSpan + (j + 1) * step;
        const p1 = vec3(aCoord, zAt(aCoord, coord), coord);
        const p2 = vec3(bCoord, zAt(bCoord, coord), coord);
        const q1 = vec3(coord, zAt(coord, aCoord), aCoord);
        const q2 = vec3(coord, zAt(coord, bCoord), bCoord);
        const rMid = Math.hypot((p1.x + p2.x) * 0.5, coord);
        const col = rMid < 2.6 ? "#a78bfa" : "#38bdf8";
        objects.push({
          id: `gx-${i}-${j}`,
          name: "Grid X",
          parentId: null,
          mesh: createTubeBetween(`tx-${i}-${j}`, p1, p2, 0.045, 4, col),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mgx", fill: col, ambient: 0.65, diffuse: 0.6, specular: 0.1 },
          visible: true,
        });
        objects.push({
          id: `gz-${i}-${j}`,
          name: "Grid Z",
          parentId: null,
          mesh: createTubeBetween(`tz-${i}-${j}`, q1, q2, 0.045, 4, col),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mgz", fill: col, ambient: 0.65, diffuse: 0.6, specular: 0.1 },
          visible: true,
        });
      }
    }

    // Central mass sphere sitting in well
    const wellCenterY = zAt(0, 0) + 0.9;
    objects.push({
      id: "central-star",
      name: "Central Mass M",
      parentId: null,
      mesh: starMesh,
      transform: {
        position: vec3(0, wellCenterY, 0),
        rotationRad: vec3(0, u * Math.PI * 2, 0),
        scale: vec3(0.45 + 0.55 * massFactor, 0.45 + 0.55 * massFactor, 0.45 + 0.55 * massFactor),
      },
      material: { id: "mstar", fill: "#fbbf24", ambient: 0.55, diffuse: 0.85, specular: 0.7, shininess: 28 },
      visible: true,
    });

    // Orbiting / geodesic test body moving continuously on the curved manifold
    const orbitAngle = u * Math.PI * 4.5 * motionBoost;
    const orbitR = 3.6 - 0.5 * Math.sin(u * Math.PI * 2);
    const bx = Math.cos(orbitAngle) * orbitR;
    const bz = Math.sin(orbitAngle) * orbitR;
    const by = zAt(bx, bz) + 0.36;
    objects.push({
      id: "test-body",
      name: "Geodesic Test Body",
      parentId: null,
      mesh: testBodyMesh,
      transform: { position: vec3(bx, by, bz), rotationRad: vec3(0, orbitAngle, 0), scale: vec3(1, 1, 1) },
      material: { id: "mbody", fill: "#38bdf8", ambient: 0.45, diffuse: 0.85, specular: 0.6 },
      visible: true,
    });

    // Geodesic trail segments behind test body
    const trailSteps = 16;
    for (let k = 0; k < trailSteps; k++) {
      const a0 = orbitAngle - (k / trailSteps) * 1.9;
      const a1 = orbitAngle - ((k + 1) / trailSteps) * 1.9;
      const t0 = vec3(Math.cos(a0) * orbitR, zAt(Math.cos(a0) * orbitR, Math.sin(a0) * orbitR) + 0.25, Math.sin(a0) * orbitR);
      const t1 = vec3(Math.cos(a1) * orbitR, zAt(Math.cos(a1) * orbitR, Math.sin(a1) * orbitR) + 0.25, Math.sin(a1) * orbitR);
      objects.push({
        id: `trail-${k}`,
        name: `Trail ${k}`,
        parentId: null,
        mesh: createTubeBetween(`tr-${k}`, t0, t1, 0.08, 5, "#fb7185"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mtr", fill: "#fb7185", ambient: 0.6, diffuse: 0.7, specular: 0.2 },
        visible: true,
      });
    }

    const camAz = (style === "cinematic" ? 0.5 : 0.2) + u * Math.PI * 1.6 * motionBoost;
    const camElev = style === "cinematic" ? 6.4 + Math.sin(u * Math.PI * 2) * 1.8 : 7.8;
    const camDist = style === "cinematic" ? 13.8 - Math.sin(u * Math.PI) * 1.8 : 15.2;

    const scene3D: M44Scene3D = {
      id: "spacetime-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * camDist, camElev, Math.cos(camAz) * camDist),
        target: vec3(0, -0.8, 0),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 80,
      },
      lights: EXTRA_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    const rBody = Math.hypot(bx, bz);
    return {
      scene3D,
      vals: {
        massFactor: Number(massFactor.toFixed(3)),
        r: Number(rBody.toFixed(3)),
        z: Number(zAt(bx, bz).toFixed(3)),
        rs,
        depthK,
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4502,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: style === "documentary" ? "#050712" : theme.bgTop,
    backgroundBottom: style === "documentary" ? "#10172d" : theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "establishing", move: "orbit" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      progMat: { id: "progMat", fill: theme.primaryAccent },
    },
    lights: EXTRA_3D_LIGHTS,
    nodes: [
      {
        id: "stage-panel",
        name: "3D Spacetime Frame",
        parentId: null,
        kind: "primitive2d",
        layer: 1,
        depth: 0,
        visible: true,
        opacity: 0.94,
        transform: { x: stage.x, y: stage.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        materialId: "panel",
        primitive: { kind: "panel", w: stage.w, h: stage.h, cornerRadius: 24 },
      },
      {
        id: "viewport-3d",
        name: "Spacetime 3D",
        parentId: null,
        kind: "viewport3d",
        layer: 10,
        depth: 0,
        visible: true,
        opacity: 1,
        transform: { x: stage.x + 12, y: stage.y + 12, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        focusTarget: true,
      },
      {
        id: "hud-progress",
        name: "Timeline Progress",
        parentId: null,
        kind: "primitive2d",
        layer: 90,
        depth: 0,
        visible: true,
        opacity: 0.95,
        transform: { x: zones.marginX, y: zones.disclaimerZone.y + zones.disclaimerZone.h + 12, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        materialId: "progMat",
        primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
      },
    ],
    tracks: [
      {
        id: "prog",
        targetId: "hud-progress",
        property: "drawProgress",
        keyframes: [
          { tSec: 0, value: 0 },
          { tSec: dur, value: 1, easing: "linear" },
        ],
      },
    ],
    effects: [{ id: "vig", kind: "vignette", intensity: 0.2 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "physics",
      conceptId: "spacetime_curvature",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Phép tương tự nhúng lưới 2D trong 3D — không thay thế toàn bộ metric 4D Lorentz.",
      isConceptualIllustration: true,
      units: { ...opts.model.units },
      stateIds: opts.states.map((s) => s.id),
    },
    scene3D: init3D.scene3D,
  };

  return {
    scene,
    model: opts.model,
    states: opts.states,
    evaluateDynamicAt: (tSec, base) => {
      const { scene3D, vals } = buildScene3DAt(tSec);
      return { ...base, scene3D, scientificValues: vals };
    },
  };
}

// ── 3. BIOLOGY: HOW A CELL PRODUCES PROTEINS (3D MOLECULAR PIPELINE) ────────

export function buildProteinSynthesisScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("biology");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;
  const ov = opts.directorOverrides ?? {};
  const style = ov.variantStyle ?? "scientific";
  const motionBoost = ov.motionBoost ?? (style === "cinematic" ? 1.25 : 1.0);

  const beadMesh = createSphereMesh("mol-bead", 0.36, 9, 7);
  const riboLarge = createSphereMesh("ribo-large", 1.18, 12, 8, "#8b5cf6");
  const riboSmall = createSphereMesh("ribo-small", 0.85, 11, 7, "#a78bfa");
  const polySphere = createSphereMesh("rna-poly", 0.65, 10, 7, "#facc15");

  const AA_COLORS = ["#f97316", "#38bdf8", "#34d399", "#f472b6"];

  const segments = buildSevenBeatSegments({
    domainId: "biology",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: style === "conceptual" ? "Nhà máy Protein trong Tế bào" : "Tế bào tổng hợp Protein như thế nào?",
        subtitle: "Từ bản thiết kế DNA đến chuỗi acid amin hoàn chỉnh",
        equationLines: ["Học thuyết trung tâm: DNA → mRNA → Protein", "Hai bước chính: Phiên mã (nhân) & Dịch mã (Ribosome)"],
        highlight: 0,
      },
      establish_context: {
        title: "Bước 1: Gen DNA trong nhân tế bào",
        subtitle: "Mạch khuôn 3'→5' mang trình tự bộ ba mã hóa",
        equationLines: ["DNA khuôn: TAC - CGG - AAG - CTC - ATT", "DNA ở yên trong nhân để bảo vệ thông tin gốc"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Bước 2: Phiên mã tạo mRNA",
        subtitle: "RNA Polymerase sao chép mã: A→U, T→A, C→G, G→C",
        equationLines: ["DNA: TAC-CGG-AAG-CTC-ATT", "mRNA: AUG-GCC-UUC-GAG-UAA (mang U thay T)"],
        highlight: 1,
      },
      visualize_difficult_concept: {
        title: "Bước 3: mRNA di chuyển tới Ribosome",
        subtitle: "Ribosome đọc từng bộ ba codon trên sợi mRNA",
        equationLines: ["Codon mở đầu AUG mã hóa acid amin Met", "Mỗi bộ ba nucleotide xác định đúng 1 acid amin"],
        highlight: 0,
      },
      show_transformation: {
        title: "Bước 4: Dịch mã ghép chuỗi Polypeptide",
        subtitle: "tRNA mang acid amin khớp đối mã tại Ribosome",
        equationLines: ["AUG(Met) → GCC(Ala) → UUC(Phe) → GAG(Glu)", "Liên kết peptide nối dài chuỗi acid amin"],
        highlight: 0,
      },
      explain_result: {
        title: "Bước 5: Gặp mã kết thúc UAA",
        subtitle: "Ribosome tách ra, giải phóng chuỗi Polypeptide",
        equationLines: ["UAA = Codon kết thúc (STOP)", "Chuỗi gấp cuộn thành Protein thực hiện chức năng"],
        highlight: 1,
      },
      summarize_insight: {
        title: "Tổng kết tổng hợp Protein",
        subtitle: "DNA (nhân) → Phiên mã mRNA → Dịch mã Ribosome",
        equationLines: ["Phiên mã: DNA → mRNA · Dịch mã: mRNA → Protein", "Lưu ý: sơ đồ giản lược (chưa vẽ cắt nối intron)"],
        highlight: 0,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const transcriptionP = Math.min(1, u / 0.45);
    const translationP = u < 0.42 ? 0 : Math.min(1, (u - 0.42) / 0.5);
    const aaCount = Math.min(4, Math.floor(translationP * 4.4));
    const rot = u * Math.PI * 2.2 * motionBoost;

    const objects: M44Object3D[] = [];
    // Top zone (y = +2.8): DNA double helix horizontal template (10 pairs)
    const dnaCount = 10;
    let prevTopA: { x: number; y: number; z: number } | null = null;
    let prevTopB: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i < dnaCount; i++) {
      const x = -4.2 + (i / (dnaCount - 1)) * 8.4;
      const phase = i * 0.65 + rot;
      const pA = vec3(x, 2.8 + Math.cos(phase) * 0.65, Math.sin(phase) * 0.65);
      const pB = vec3(x, 2.8 - Math.cos(phase) * 0.65, -Math.sin(phase) * 0.65);
      objects.push({
        id: `dnaA-${i}`,
        name: "DNA A",
        parentId: null,
        mesh: beadMesh,
        transform: { position: pA, rotationRad: vec3(0, 0, 0), scale: vec3(0.65, 0.65, 0.65) },
        material: { id: "mDA", fill: "#2dd4bf", ambient: 0.45, diffuse: 0.8, specular: 0.4 },
        visible: true,
      });
      objects.push({
        id: `dnaB-${i}`,
        name: "DNA B",
        parentId: null,
        mesh: beadMesh,
        transform: { position: pB, rotationRad: vec3(0, 0, 0), scale: vec3(0.65, 0.65, 0.65) },
        material: { id: "mDB", fill: "#14b8a6", ambient: 0.45, diffuse: 0.8, specular: 0.4 },
        visible: true,
      });
      if (prevTopA && prevTopB) {
        objects.push({
          id: `dbbA-${i}`,
          name: "DNA Backbone A",
          parentId: null,
          mesh: createTubeBetween(`da-${i}`, prevTopA, pA, 0.08, 5, "#2dd4bf"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mBbA", fill: "#2dd4bf", ambient: 0.5, diffuse: 0.7, specular: 0.2 },
          visible: true,
        });
        objects.push({
          id: `dbbB-${i}`,
          name: "DNA Backbone B",
          parentId: null,
          mesh: createTubeBetween(`db-${i}`, prevTopB, pB, 0.08, 5, "#0d9488"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mBbB", fill: "#0d9488", ambient: 0.5, diffuse: 0.7, specular: 0.2 },
          visible: true,
        });
      }
      prevTopA = pA;
      prevTopB = pB;
    }

    // RNA Polymerase traveling along DNA during transcription
    const polyX = -4.0 + transcriptionP * 8.0;
    objects.push({
      id: "rna-polymerase",
      name: "RNA Polymerase",
      parentId: null,
      mesh: polySphere,
      transform: { position: vec3(polyX, 2.2, 0.4), rotationRad: vec3(0, rot, 0), scale: vec3(1, 1, 1) },
      material: { id: "mPoly", fill: "#facc15", ambient: 0.5, diffuse: 0.85, specular: 0.6 },
      visible: u < 0.65,
    });

    // Middle zone (y = 0.0): mRNA strand descending from nucleus to Ribosome
    const mrnaNodes = Math.max(2, Math.round(transcriptionP * 10));
    const mrnaY = 1.6 - Math.min(1, Math.max(0, (u - 0.25) / 0.25)) * 1.9;
    let prevM: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i < mrnaNodes; i++) {
      const x = -4.0 + (i / 9) * 8.0;
      const waveY = mrnaY + Math.sin(i * 0.9 + rot * 1.4) * 0.22;
      const pt = vec3(x, waveY, Math.cos(i * 0.9 + rot) * 0.25);
      objects.push({
        id: `mrna-${i}`,
        name: `mRNA ${i}`,
        parentId: null,
        mesh: beadMesh,
        transform: { position: pt, rotationRad: vec3(0, 0, 0), scale: vec3(0.62, 0.62, 0.62) },
        material: { id: "mMrna", fill: "#f472b6", ambient: 0.5, diffuse: 0.8, specular: 0.4 },
        visible: true,
      });
      if (prevM) {
        objects.push({
          id: `mseg-${i}`,
          name: "mRNA Segment",
          parentId: null,
          mesh: createTubeBetween(`ms-${i}`, prevM, pt, 0.085, 5, "#ec4899"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mMseg", fill: "#ec4899", ambient: 0.55, diffuse: 0.7, specular: 0.2 },
          visible: true,
        });
      }
      prevM = pt;
    }

    // Bottom zone (y = -1.1): 3D bi-lobed Ribosome gliding along mRNA during translation
    const riboX = -2.8 + translationP * 5.6;
    objects.push({
      id: "ribosome-large",
      name: "Ribosome Large Subunit",
      parentId: null,
      mesh: riboLarge,
      transform: { position: vec3(riboX, -1.0, 0), rotationRad: vec3(0, rot * 0.5, 0), scale: vec3(1.15, 0.9, 0.9) },
      material: { id: "mRiboL", fill: "#8b5cf6", ambient: 0.4, diffuse: 0.85, specular: 0.5 },
      visible: u >= 0.35,
    });
    objects.push({
      id: "ribosome-small",
      name: "Ribosome Small Subunit",
      parentId: null,
      mesh: riboSmall,
      transform: { position: vec3(riboX, -2.05, 0.1), rotationRad: vec3(0, -rot * 0.5, 0), scale: vec3(1.05, 0.75, 0.85) },
      material: { id: "mRiboS", fill: "#a78bfa", ambient: 0.45, diffuse: 0.8, specular: 0.45 },
      visible: u >= 0.35,
    });

    // Growing Polypeptide amino-acid chain emerging from Ribosome!
    let prevAA: { x: number; y: number; z: number } | null = null;
    for (let k = 0; k < aaCount; k++) {
      const ax = riboX - 0.6 - k * 0.85;
      const ay = -2.8 - Math.sin(k * 1.1 + rot) * 0.45 - k * 0.28;
      const az = Math.cos(k * 1.1 + rot) * 0.55;
      const pAA = vec3(ax, ay, az);
      const col = AA_COLORS[k % AA_COLORS.length]!;
      objects.push({
        id: `aa-${k}`,
        name: `Amino Acid ${k}`,
        parentId: null,
        mesh: beadMesh,
        transform: { position: pAA, rotationRad: vec3(0, 0, 0), scale: vec3(1.15, 1.15, 1.15) },
        material: { id: `mAA${k}`, fill: col, ambient: 0.45, diffuse: 0.85, specular: 0.6 },
        visible: true,
      });
      if (prevAA) {
        objects.push({
          id: `pep-${k}`,
          name: `Peptide Bond ${k}`,
          parentId: null,
          mesh: createTubeBetween(`pb-${k}`, prevAA, pAA, 0.12, 6, "#e2e8f0"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mPep", fill: "#e2e8f0", ambient: 0.6, diffuse: 0.7, specular: 0.2 },
          visible: true,
        });
      }
      prevAA = pAA;
    }

    const camAz = Math.sin(u * Math.PI * 1.8) * (style === "cinematic" ? 0.55 : 0.32);
    const camZ = style === "cinematic" ? 13.2 - Math.sin(u * Math.PI) * 1.8 : 14.2;

    const scene3D: M44Scene3D = {
      id: "protein-synthesis-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * camZ, 0.3, Math.cos(camAz) * camZ),
        target: vec3(0, -0.3, 0),
        up: vec3(0, 1, 0),
        fovDeg: 45,
        near: 0.5,
        far: 60,
      },
      lights: EXTRA_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    return {
      scene3D,
      vals: {
        transcribedCodons: Math.min(5, Math.round(transcriptionP * 5)),
        translatedAa: aaCount,
        stageIndex: Math.min(4, Math.floor(u * 5)),
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4503,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: style === "conceptual" ? "#041c1a" : theme.bgTop,
    backgroundBottom: style === "conceptual" ? "#0b332e" : theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "establishing", move: "orbit" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      progMat: { id: "progMat", fill: theme.primaryAccent },
    },
    lights: EXTRA_3D_LIGHTS,
    nodes: [
      {
        id: "stage-panel",
        name: "Protein 3D Stage",
        parentId: null,
        kind: "primitive2d",
        layer: 1,
        depth: 0,
        visible: true,
        opacity: 0.94,
        transform: { x: stage.x, y: stage.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        materialId: "panel",
        primitive: { kind: "panel", w: stage.w, h: stage.h, cornerRadius: 24 },
      },
      {
        id: "viewport-3d",
        name: "Protein 3D Viewport",
        parentId: null,
        kind: "viewport3d",
        layer: 10,
        depth: 0,
        visible: true,
        opacity: 1,
        transform: { x: stage.x + 12, y: stage.y + 12, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        focusTarget: true,
      },
      {
        id: "hud-progress",
        name: "Timeline Progress",
        parentId: null,
        kind: "primitive2d",
        layer: 90,
        depth: 0,
        visible: true,
        opacity: 0.95,
        transform: { x: zones.marginX, y: zones.disclaimerZone.y + zones.disclaimerZone.h + 12, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        materialId: "progMat",
        primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
      },
    ],
    tracks: [
      {
        id: "prog",
        targetId: "hud-progress",
        property: "drawProgress",
        keyframes: [
          { tSec: 0, value: 0 },
          { tSec: dur, value: 1, easing: "linear" },
        ],
      },
    ],
    effects: [{ id: "vig", kind: "vignette", intensity: 0.18 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "biology",
      conceptId: "protein_synthesis",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Sơ đồ 3D Central Dogma giản lược — bỏ qua cắt nối intron/exon & gấp cuộn bậc cao.",
      isConceptualIllustration: true,
      units: { ...opts.model.units },
      stateIds: opts.states.map((s) => s.id),
    },
    scene3D: init3D.scene3D,
  };

  return {
    scene,
    model: opts.model,
    states: opts.states,
    evaluateDynamicAt: (tSec, base) => {
      const { scene3D, vals } = buildScene3DAt(tSec);
      return { ...base, scene3D, scientificValues: vals };
    },
  };
}
