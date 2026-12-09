/**
 * M4.4 Phase E — Scientific Motion Engine.
 *
 * Integrates M4.2 DomainPlugin models directly so scientific state is ALWAYS
 * the authoritative source for 2D/3D animation.
 *
 * Specialized rich cinematic builders:
 * - Mathematics: quadratic_function (animated coordinate plane, progressive parabola draw-on,
 *   area shading, vertex & roots, moving point P(x,y), exact live tangent slope y'=2ax+b).
 * - Physics: projectile_motion (true 3D spatial arena with perspective ground plane,
 *   3D trajectory curve, 3D projectile sphere with ground shadow, live 3D velocity
 *   components v/vx/vy and gravity g arrows, orbiting/tracking 3D camera).
 * - Biology: dna_replication (true 3D rotating double helix, strand separation fork,
 *   color-coded A-T / C-G base pairing, semi-conservative synthesis into 2 daughter helices,
 *   explicit conceptual simplification disclaimer).
 * - Generic M4.2 adapter for all other supported DomainPlugin concepts (chemistry, astronomy, CS, algorithms).
 */
import type { DomainModel, DomainSceneFrame, DomainState } from "../domains/types.js";
import { buildCamera2DTracks, buildSevenBeatSegments } from "./cameraDirector.js";
import { computeSafeZones, dimensionsForAspectRatio, getDomainTheme } from "./designSystem.js";
import {
  createCubeMesh,
  createCylinderMesh,
  createPlaneMesh,
  createSphereMesh,
  createTubeBetween,
  createVectorArrow3D,
  vec3,
} from "./engine3d.js";
import type {
  M44AspectRatio,
  M44DynamicSceneSpec,
  M44EvaluatedScene,
  M44LightSpec,
  M44Mesh3D,
  M44Object3D,
  M44Scene3D,
  M44SceneGraph,
  M44SceneNode,
  M44Vec2,
} from "./types.js";

import {
  buildDerivativeTangentScene,
  buildProteinSynthesisScene,
  buildSpacetimeCurvature3DScene,
  type M44DirectorOverrides,
} from "./scientificMotionExtra.js";
import {
  buildEnergyConservationScene,
  buildPhotosynthesisScene,
} from "./scientificMotionM5.js";
import {
  buildElectromagneticInductionScene,
  buildFourierSeriesScene,
  buildNeuralLearningScene,
} from "./scientificMotionM6.js";

export type { M44DirectorOverrides };

export interface BuildScientificSceneOptions {
  sceneId: string;
  model: DomainModel;
  states: DomainState[];
  frames?: DomainSceneFrame[];
  aspectRatio?: M44AspectRatio;
  durationSec?: number;
  fps?: number;
  seed?: number;
  directorOverrides?: M44DirectorOverrides;
}

const DEFAULT_3D_LIGHTS: M44LightSpec[] = [
  { id: "amb", kind: "ambient", color: "#cbd5e1", intensity: 0.42 },
  {
    id: "key",
    kind: "directional",
    color: "#ffffff",
    intensity: 0.92,
    direction: vec3(-0.45, -0.88, -0.35),
    castShadow: true,
  },
  {
    id: "rim",
    kind: "directional",
    color: "#38bdf8",
    intensity: 0.35,
    direction: vec3(0.6, -0.25, 0.7),
  },
];

// ── 1. MATHEMATICS: QUADRATIC FUNCTION ──────────────────────────────────────

function buildQuadraticScene(opts: BuildScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("mathematics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;

  const a = Number(opts.model.parameters.a ?? 1);
  const b = Number(opts.model.parameters.b ?? -2);
  const c = Number(opts.model.parameters.c ?? -3);
  const vx = -b / (2 * a);
  const vy = a * vx * vx + b * vx + c;
  const disc = b * b - 4 * a * c;
  const roots =
    disc > 0
      ? [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)].sort((u, v) => u - v)
      : disc === 0
        ? [vx]
        : [];

  // Coordinate plane mapped cleanly inside visualStage
  const stage = zones.visualStage;
  const pad = 42;
  const xMin = -3.2;
  const xMax = 5.2;
  const yMin = -5.5;
  const yMax = 6.5;
  const plotW = stage.w - pad * 2;
  const plotH = stage.h - pad * 2;
  const scaleX = plotW / (xMax - xMin);
  const scaleY = plotH / (yMax - yMin);
  const originPx: M44Vec2 = {
    x: stage.x + pad + ((0 - xMin) / (xMax - xMin)) * plotW,
    y: stage.y + pad + (1 - (0 - yMin) / (yMax - yMin)) * plotH,
  };
  const mathToScreen = (mx: number, my: number): M44Vec2 => ({
    x: originPx.x + mx * scaleX,
    y: originPx.y - my * scaleY,
  });

  // Sample exact parabola polyline from mathematical model
  const parabolaPts: M44Vec2[] = [];
  const xPlotStart = -2.2;
  const xPlotEnd = 4.2;
  const samples = 96;
  for (let i = 0; i <= samples; i++) {
    const mx = xPlotStart + (i / samples) * (xPlotEnd - xPlotStart);
    const my = a * mx * mx + b * mx + c;
    if (my >= yMin - 0.5 && my <= yMax + 0.5) {
      parabolaPts.push(mathToScreen(mx, my));
    }
  }

  // Area between roots (-1..3) under x-axis
  const areaPts: M44Vec2[] = [];
  if (roots.length === 2) {
    for (let i = 0; i <= 40; i++) {
      const mx = roots[0]! + (i / 40) * (roots[1]! - roots[0]!);
      areaPts.push(mathToScreen(mx, a * mx * mx + b * mx + c));
    }
  }

  const vPx = mathToScreen(vx, vy);
  const r0Px = roots[0] !== undefined ? mathToScreen(roots[0], 0) : null;
  const r1Px = roots[1] !== undefined ? mathToScreen(roots[1], 0) : null;

  const segments = buildSevenBeatSegments({
    domainId: "mathematics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Hàm bậc hai y = x² - 2x - 3",
        subtitle: "Vì sao đồ thị luôn là parabol đối xứng?",
        equationLines: ["y = ax² + bx + c  (a = 1, b = -2, c = -3)", "Trục đối xứng: x = -b / (2a) = 1"],
        highlight: 0,
      },
      establish_context: {
        title: "Hệ trục tọa độ Oxy",
        subtitle: "Mỗi cặp (x, y) thỏa phương trình tạo nên đường cong",
        equationLines: ["Miền khảo sát: x ∈ [-2, 4]", "a = 1 > 0 ⇒ bề lõm hướng lên"],
        highlight: 1,
      },
      reveal_mechanism: {
        title: "Vẽ parabol từng điểm",
        subtitle: "Giá trị y giảm tới đỉnh rồi tăng đối xứng",
        equationLines: ["y = (x - 1)² - 4", "Đỉnh I(1, -4) là giá trị nhỏ nhất"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Đỉnh I(1, -4) & hai nghiệm",
        subtitle: "Cắt trục hoành tại x₁ = -1 và x₂ = 3",
        equationLines: ["x² - 2x - 3 = (x + 1)(x - 3) = 0", "Nghiệm: x₁ = -1, x₂ = 3 · Đỉnh I(1, -4)"],
        highlight: 1,
      },
      show_transformation: {
        title: "Tiếp tuyến di chuyển theo P(x, y)",
        subtitle: "Độ dốc y' = 2x - 2 đổi dấu đúng tại đỉnh",
        equationLines: ["Đạo hàm tức thời: y' = 2x - 2", "Tại đỉnh x = 1 ⇒ y'(1) = 0 (nằm ngang)"],
        highlight: 0,
      },
      explain_result: {
        title: "Miền âm & ý nghĩa hình học",
        subtitle: "Với -1 < x < 3 thì y < 0 (nằm dưới trục Ox)",
        equationLines: ["y < 0 khi x ∈ (-1, 3)", "y > 0 khi x < -1 hoặc x > 3"],
        highlight: 0,
      },
      summarize_insight: {
        title: "Tổng kết parabol y = x² - 2x - 3",
        subtitle: "Đỉnh · Nghiệm · Tiếp tuyến gắn chặt trong một công thức",
        equationLines: ["Đỉnh I(1, -4) · Nghiệm x = -1, 3", "Đạo hàm y' = 2x - 2 xác định độ dốc"],
        highlight: 1,
      },
    },
  });

  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "Stage Card",
      parentId: null,
      kind: "primitive2d",
      layer: 1,
      depth: 0,
      visible: true,
      opacity: 0.92,
      transform: { x: stage.x, y: stage.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "panel",
      primitive: { kind: "panel", w: stage.w, h: stage.h, cornerRadius: 24 },
    },
    {
      id: "coord-grid",
      name: "Coordinate Grid",
      parentId: null,
      kind: "primitive2d",
      layer: 5,
      depth: 0,
      visible: true,
      opacity: 0.85,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "grid",
      primitive: {
        kind: "grid",
        gridBounds: { xMin, xMax, yMin, yMax, stepX: 1, stepY: 1, originPx, scaleX, scaleY },
      },
    },
    {
      id: "coord-axes",
      name: "Coordinate Axes",
      parentId: null,
      kind: "primitive2d",
      layer: 6,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "axis",
      primitive: {
        kind: "axes",
        gridBounds: { xMin, xMax, yMin, yMax, stepX: 1, stepY: 1, originPx, scaleX, scaleY },
      },
    },
    {
      id: "symmetry-axis",
      name: "Symmetry Axis x=1",
      parentId: null,
      kind: "primitive2d",
      layer: 8,
      depth: 0,
      visible: true,
      opacity: 0,
      transform: { x: vPx.x, y: stage.y + pad, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "symAxis",
      primitive: { kind: "line", x2: vPx.x, y2: stage.y + stage.h - pad, dashed: true },
    },
    {
      id: "area-under-curve",
      name: "Negative Region Shading",
      parentId: null,
      kind: "primitive2d",
      layer: 9,
      depth: 0,
      visible: true,
      opacity: 0,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "areaMat",
      primitive: { kind: "area_fill", points: areaPts, baselineY: originPx.y, drawProgress: 1 },
    },
    {
      id: "parabola-curve",
      name: "Parabola y=x^2-2x-3",
      parentId: null,
      kind: "primitive2d",
      layer: 12,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "curvePrimary",
      scientificRef: "quadratic.curve",
      focusTarget: true,
      primitive: { kind: "curve", points: parabolaPts, drawProgress: 0 },
    },
    {
      id: "tangent-line",
      name: "Live Tangent Line",
      parentId: null,
      kind: "primitive2d",
      layer: 16,
      depth: 0,
      visible: true,
      opacity: 0,
      transform: { x: vPx.x - 140, y: vPx.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "tangentMat",
      scientificRef: "quadratic.tangent",
      primitive: { kind: "line", x2: vPx.x + 140, y2: vPx.y },
    },
    {
      id: "vertex-dot",
      name: "Vertex I(1,-4)",
      parentId: null,
      kind: "primitive2d",
      layer: 18,
      depth: 0,
      visible: true,
      opacity: 0,
      transform: { x: vPx.x, y: vPx.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "vertexMat",
      scientificRef: "quadratic.vertex",
      focusTarget: true,
      primitive: { kind: "circle", radius: 13 },
    },
    ...(r0Px
      ? [
          {
            id: "root-0",
            name: "Root x1=-1",
            parentId: null,
            kind: "primitive2d" as const,
            layer: 18,
            depth: 1,
            visible: true,
            opacity: 0,
            transform: { x: r0Px.x, y: r0Px.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
            materialId: "rootMat",
            scientificRef: "quadratic.root0",
            primitive: { kind: "circle" as const, radius: 11 },
          },
        ]
      : []),
    ...(r1Px
      ? [
          {
            id: "root-1",
            name: "Root x2=3",
            parentId: null,
            kind: "primitive2d" as const,
            layer: 18,
            depth: 2,
            visible: true,
            opacity: 0,
            transform: { x: r1Px.x, y: r1Px.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
            materialId: "rootMat",
            scientificRef: "quadratic.root1",
            primitive: { kind: "circle" as const, radius: 11 },
          },
        ]
      : []),
    {
      id: "moving-point",
      name: "Moving Point P(x,y)",
      parentId: null,
      kind: "primitive2d",
      layer: 22,
      depth: 0,
      visible: true,
      opacity: 1,
      transform: { x: vPx.x, y: vPx.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "pointMat",
      scientificRef: "quadratic.point",
      focusTarget: true,
      primitive: { kind: "circle", radius: 14 },
    },
    {
      id: "ambient-particles",
      name: "Subtle Math Sparks",
      parentId: null,
      kind: "primitive2d",
      layer: 3,
      depth: 0,
      visible: true,
      opacity: 0.55,
      transform: { x: stage.x + stage.w * 0.5, y: stage.y + stage.h * 0.5, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "curvePrimary",
      primitive: { kind: "particle_emitter", particleCount: 28, particleSeed: 44, particleSpread: stage.w * 0.85 },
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
      materialId: "progressMat",
      primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
    },
  ];

  const tracks = [
    ...buildCamera2DTracks("mathematics", segments),
    {
      id: "curve-draw",
      targetId: "parabola-curve",
      property: "drawProgress" as const,
      keyframes: [
        { tSec: 0, value: 0.02, easing: "linear" as const },
        { tSec: dur * 0.12, value: 0.15, easing: "easeOutQuad" as const },
        { tSec: dur * 0.36, value: 1.0, easing: "easeInOutCubic" as const },
        { tSec: dur, value: 1.0, easing: "linear" as const },
      ],
    },
    {
      id: "sym-op",
      targetId: "symmetry-axis",
      property: "opacity" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur * 0.28, value: 0 },
        { tSec: dur * 0.35, value: 0.75, easing: "easeOutQuad" as const },
        { tSec: dur, value: 0.75 },
      ],
    },
    {
      id: "vertex-op",
      targetId: "vertex-dot",
      property: "opacity" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur * 0.33, value: 0 },
        { tSec: dur * 0.4, value: 1, easing: "easeOutBack" as const },
        { tSec: dur, value: 1 },
      ],
    },
    {
      id: "root0-op",
      targetId: "root-0",
      property: "opacity" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur * 0.38, value: 0 },
        { tSec: dur * 0.44, value: 1, easing: "easeOutBack" as const },
        { tSec: dur, value: 1 },
      ],
    },
    {
      id: "root1-op",
      targetId: "root-1",
      property: "opacity" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur * 0.42, value: 0 },
        { tSec: dur * 0.48, value: 1, easing: "easeOutBack" as const },
        { tSec: dur, value: 1 },
      ],
    },
    {
      id: "tangent-op",
      targetId: "tangent-line",
      property: "opacity" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur * 0.5, value: 0 },
        { tSec: dur * 0.56, value: 0.95, easing: "easeOutQuad" as const },
        { tSec: dur * 0.92, value: 0.95 },
        { tSec: dur, value: 0.6 },
      ],
    },
    {
      id: "area-op",
      targetId: "area-under-curve",
      property: "opacity" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur * 0.72, value: 0 },
        { tSec: dur * 0.8, value: 0.85, easing: "easeInOutQuad" as const },
        { tSec: dur, value: 0.7 },
      ],
    },
    {
      id: "progress-track",
      targetId: "hud-progress",
      property: "drawProgress" as const,
      keyframes: [
        { tSec: 0, value: 0 },
        { tSec: dur, value: 1, easing: "linear" as const },
      ],
    },
  ];

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4401,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: theme.bgTop,
    backgroundBottom: theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "establishing", move: "static" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      grid: { id: "grid", stroke: theme.gridColor, strokeWidth: 1.2 },
      axis: { id: "axis", stroke: theme.axisColor, strokeWidth: 2.5 },
      symAxis: { id: "symAxis", stroke: "#f59e0b", strokeWidth: 2.5 },
      areaMat: { id: "areaMat", fill: "#38bdf8", stroke: "#38bdf8", strokeWidth: 1 },
      curvePrimary: { id: "curvePrimary", stroke: theme.primaryAccent, strokeWidth: 6, glowColor: "#38bdf8" },
      tangentMat: { id: "tangentMat", stroke: "#f43f5e", strokeWidth: 4.5 },
      vertexMat: { id: "vertexMat", fill: "#f59e0b", stroke: "#fef3c7", strokeWidth: 3, glowColor: "#f59e0b" },
      rootMat: { id: "rootMat", fill: "#34d399", stroke: "#d1fae5", strokeWidth: 3, glowColor: "#34d399" },
      pointMat: { id: "pointMat", fill: "#f43f5e", stroke: "#ffffff", strokeWidth: 3.5, glowColor: "#fb7185" },
      progressMat: { id: "progressMat", fill: theme.primaryAccent },
    },
    lights: [],
    nodes,
    tracks,
    effects: [{ id: "vig", kind: "vignette", intensity: 0.2 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "mathematics",
      conceptId: "quadratic_function",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Đồ thị chính xác theo hàm y = x² - 2x - 3 trên mặt phẳng tọa độ Euclid.",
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
      // Smooth continuous x(t) sweeping across [-1.8, 3.8] with exact y = ax^2+bx+c & exact tangent y' = 2ax+b
      const u = Math.max(0, Math.min(1, tSec / dur));
      const saw = (u * 3) % 2;
      const sweepPhase = saw <= 1 ? saw : 2 - saw;
      const curX = -1.8 + sweepPhase * 5.6;
      const curY = a * curX * curX + b * curX + c;
      const slope = 2 * a * curX + b;
      const pScreen = mathToScreen(curX, curY);

      // Exact tangent line segment passing through (curX, curY) with mathematical slope `slope`
      const dxMath = 1.25;
      const tanA = mathToScreen(curX - dxMath, curY - slope * dxMath);
      const tanB = mathToScreen(curX + dxMath, curY + slope * dxMath);

      const updatedNodes = base.nodes.map((ev) => {
        if (ev.node.id === "moving-point") {
          return { ...ev, worldX: pScreen.x, worldY: pScreen.y };
        }
        if (ev.node.id === "tangent-line" && ev.node.primitive) {
          return {
            ...ev,
            worldX: tanA.x,
            worldY: tanA.y,
            node: {
              ...ev.node,
              primitive: { ...ev.node.primitive, x2: tanB.x, y2: tanB.y },
            },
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
          slope: Number(slope.toFixed(3)),
          vertexX: vx,
          vertexY: vy,
          root0: roots[0] ?? "none",
          root1: roots[1] ?? "none",
        },
      };
    },
  };
}

// ── 2. PHYSICS: 3D PROJECTILE MOTION ────────────────────────────────────────

function buildProjectile3DScene(opts: BuildScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("physics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;

  const v0 = Number(opts.model.parameters.v0 ?? 20);
  const angleDeg = Number(opts.model.parameters.angleDeg ?? 45);
  const g = Number(opts.model.parameters.g ?? 9.81);
  const th = (angleDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(th);
  const vy0 = v0 * Math.sin(th);
  const T = (2 * vy0) / g;
  const range = vx0 * T;
  const maxH = (vy0 * vy0) / (2 * g);

  // Map physics meters into clean 3D scene units (center X at 0, ground at y = 0)
  const worldScale = 14 / Math.max(20, range);
  const physTo3D = (px: number, py: number) =>
    vec3((px - range * 0.5) * worldScale, Math.max(0, py) * worldScale, 0);

  // Pre-build reusable static 3D meshes once for blazing CPU performance
  const groundMesh = createPlaneMesh("ground-plane", 22, 12, "#131c36");
  const pedestalMesh = createCylinderMesh("launch-pad", 0.55, 0.7, 0.35, 10, "#475569");
  const targetMesh = createCylinderMesh("land-pad", 0.65, 0.65, 0.14, 12, "#10b981");
  const projectileMesh = createSphereMesh("projectile-ball", 0.42, 12, 8, "#f97316");

  // 3D trajectory segmented tube meshes (32 exact segments from physics equations)
  const trajSegs: M44Mesh3D[] = [];
  const segCount = 32;
  for (let i = 0; i < segCount; i++) {
    const t0 = (i / segCount) * T;
    const t1 = ((i + 1) / segCount) * T;
    const p0 = physTo3D(vx0 * t0, vy0 * t0 - 0.5 * g * t0 * t0);
    const p1 = physTo3D(vx0 * t1, vy0 * t1 - 0.5 * g * t1 * t1);
    trajSegs.push(createTubeBetween(`traj-seg-${i}`, p0, p1, 0.085, 6, "#38bdf8"));
  }

  // Subtle 3D ground grid strips along X and Z
  const gridStrips: M44Mesh3D[] = [];
  for (let gx = -9; gx <= 9; gx += 3) {
    gridStrips.push(createTubeBetween(`gx-${gx}`, vec3(gx, 0.03, -5.5), vec3(gx, 0.03, 5.5), 0.025, 4, "#334155"));
  }
  for (let gz = -4; gz <= 4; gz += 2) {
    gridStrips.push(createTubeBetween(`gz-${gz}`, vec3(-10, 0.03, gz), vec3(10, 0.03, gz), 0.025, 4, "#334155"));
  }

  const stage = zones.visualStage;
  const segments = buildSevenBeatSegments({
    domainId: "physics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Chuyển động ném xiên 3D",
        subtitle: "Vì sao vật bay theo đúng đường parabol?",
        equationLines: [`v₀ = ${v0} m/s · θ = ${angleDeg}° · g = ${g} m/s²`, "Mô hình lý tưởng: bỏ qua lực cản không khí"],
        highlight: 0,
      },
      establish_context: {
        title: "Hệ quy chiếu không gian & trọng lực",
        subtitle: "Trọng trường đều kéo vật xuống với a_y = -g",
        equationLines: ["a_x = 0 (không có lực theo phương ngang)", "a_y = -g = -9.81 m/s²"],
        highlight: 1,
      },
      reveal_mechanism: {
        title: "Phân tích vận tốc v = (v_x, v_y)",
        subtitle: "v_x không đổi · v_y giảm đều theo thời gian",
        equationLines: ["v_x = v₀ cosθ = const", "v_y(t) = v₀ sinθ - g·t"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Điểm cao nhất H_max",
        subtitle: "Tại đỉnh quỹ đạo: v_y = 0 nhưng v_x ≠ 0",
        equationLines: [`H_max = ${maxH.toFixed(2)} m tại t = ${(T / 2).toFixed(2)} s`, "Gia tốc trọng trường g vẫn luôn hướng xuống"],
        highlight: 0,
      },
      show_transformation: {
        title: "Quỹ đạo toàn phần & bóng chiếu",
        subtitle: "Hình chiếu mặt đất chuyển động thẳng đều",
        equationLines: ["x(t) = v₀ cosθ · t", "y(t) = v₀ sinθ · t - ½ g t²"],
        highlight: 1,
      },
      explain_result: {
        title: "Tầm bay xa R và thời gian bay T",
        subtitle: `T ≈ ${T.toFixed(2)} s · R ≈ ${range.toFixed(1)} m`,
        equationLines: [`R = v₀² sin(2θ) / g ≈ ${range.toFixed(2)} m`, `T = 2 v₀ sinθ / g ≈ ${T.toFixed(2)} s`],
        highlight: 0,
      },
      summarize_insight: {
        title: "Tổng kết ném xiên lý tưởng",
        subtitle: "Hai chuyển động độc lập ghép thành parabol",
        equationLines: ["Phương ngang: thẳng đều (v_x = const)", "Phương đứng: biến đổi đều (a_y = -g)"],
        highlight: 1,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; stateVals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    // Continuous 3-cycle flight with smooth 3D camera sweep (no initial pause, zero dead frames)
    const cyclePhase = (u * 3) % 1;
    const physT = cyclePhase * T;
    const x = vx0 * physT;
    const y = Math.max(0, vy0 * physT - 0.5 * g * physT * physT);
    const vx = vx0;
    const vy = vy0 - g * physT;

    const p3 = physTo3D(x, y);
    const velScale = 0.14;
    const vTip = vec3(p3.x + vx * velScale, p3.y + vy * velScale, p3.z);
    const vxTip = vec3(p3.x + vx * velScale, p3.y, p3.z);
    const vyTip = vec3(p3.x, p3.y + vy * velScale, p3.z);
    const gTip = vec3(p3.x, Math.max(0.05, p3.y - 1.55), p3.z);

    // Continuous smooth 3D camera orbit & gentle tracking
    const orbitAz = -0.55 + u * 1.15;
    const camDist = 14.8 - Math.sin(u * Math.PI * 2) * 1.6;
    const camY = 5.0 + Math.sin(u * Math.PI * 1.5) * 1.4;
    const trackX = p3.x * 0.25;

    const visibleSegs = Math.max(1, Math.ceil(cyclePhase * segCount));
    const objects: M44Object3D[] = [
      {
        id: "ground",
        name: "Ground Plane",
        parentId: null,
        mesh: groundMesh,
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "gnd", fill: "#16203a", ambient: 0.55, diffuse: 0.65, specular: 0.05, doubleSided: true },
        visible: true,
        castShadow: false,
      },
      ...gridStrips.map((gm, idx) => ({
        id: `grid-${idx}`,
        name: `Grid ${idx}`,
        parentId: null,
        mesh: gm,
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "gline", fill: "#334155", ambient: 0.7, diffuse: 0.4, specular: 0 },
        visible: true,
        castShadow: false,
      })),
      {
        id: "launch-pad",
        name: "Launch Pad",
        parentId: null,
        mesh: pedestalMesh,
        transform: { position: physTo3D(0, 0.17), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "pad", fill: "#64748b", ambient: 0.35, diffuse: 0.8, specular: 0.3 },
        visible: true,
        castShadow: false,
      },
      {
        id: "land-pad",
        name: "Landing Marker",
        parentId: null,
        mesh: targetMesh,
        transform: { position: physTo3D(range, 0.07), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "lpad", fill: "#10b981", ambient: 0.45, diffuse: 0.75, specular: 0.2 },
        visible: true,
        castShadow: false,
      },
      ...trajSegs.slice(0, visibleSegs).map((seg, idx) => ({
        id: `traj-${idx}`,
        name: `Trajectory Segment ${idx}`,
        parentId: null,
        mesh: seg,
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "traj", fill: "#38bdf8", ambient: 0.55, diffuse: 0.7, specular: 0.25 },
        visible: true,
        castShadow: false,
      })),
      {
        id: "projectile",
        name: "Projectile Sphere",
        parentId: null,
        mesh: projectileMesh,
        transform: { position: p3, rotationRad: vec3(0, physT * 2, 0), scale: vec3(1, 1, 1) },
        material: { id: "proj", fill: "#f97316", ambient: 0.35, diffuse: 0.85, specular: 0.65, shininess: 28 },
        visible: true,
        castShadow: true,
        scientificRef: "projectile.position",
      },
      {
        id: "vec-v",
        name: "Velocity Vector v",
        parentId: null,
        mesh: createVectorArrow3D("arrow-v", p3, vTip, 0.075, 0.2, "#fb923c"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mv", fill: "#fb923c", ambient: 0.5, diffuse: 0.8, specular: 0.3 },
        visible: true,
        castShadow: false,
        scientificRef: "projectile.velocity",
      },
      {
        id: "vec-vx",
        name: "Horizontal Velocity vx",
        parentId: null,
        mesh: createVectorArrow3D("arrow-vx", p3, vxTip, 0.06, 0.16, "#22d3ee"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mvx", fill: "#22d3ee", ambient: 0.5, diffuse: 0.8, specular: 0.2 },
        visible: true,
        castShadow: false,
      },
      {
        id: "vec-vy",
        name: "Vertical Velocity vy",
        parentId: null,
        mesh: createVectorArrow3D("arrow-vy", p3, vyTip, 0.06, 0.16, "#facc15"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mvy", fill: "#facc15", ambient: 0.5, diffuse: 0.8, specular: 0.2 },
        visible: Math.abs(vy) > 0.6,
        castShadow: false,
      },
      {
        id: "vec-g",
        name: "Gravity Vector g",
        parentId: null,
        mesh: createVectorArrow3D("arrow-g", p3, gTip, 0.06, 0.17, "#f43f5e"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mg", fill: "#f43f5e", ambient: 0.5, diffuse: 0.8, specular: 0.2 },
        visible: true,
        castShadow: false,
      },
    ];

    const scene3D: M44Scene3D = {
      id: "projectile-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(trackX + Math.sin(orbitAz) * camDist, camY, Math.cos(orbitAz) * camDist),
        target: vec3(trackX, 1.85, 0),
        up: vec3(0, 1, 0),
        fovDeg: 42,
        near: 0.5,
        far: 80,
      },
      lights: DEFAULT_3D_LIGHTS,
      objects,
      groundPlaneY: 0,
      enableShadows: true,
    };

    return {
      scene3D,
      stateVals: {
        t: Number(physT.toFixed(3)),
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        vx: Number(vx.toFixed(3)),
        vy: Number(vy.toFixed(3)),
        ax: 0,
        ay: -g,
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4402,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: theme.bgTop,
    backgroundBottom: theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "establishing", move: "orbit" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      progressMat: { id: "progressMat", fill: theme.primaryAccent },
      badgeV: { id: "badgeV", fill: "#fb923c" },
      badgeVx: { id: "badgeVx", fill: "#22d3ee" },
      badgeVy: { id: "badgeVy", fill: "#facc15" },
      badgeG: { id: "badgeG", fill: "#f43f5e" },
    },
    lights: DEFAULT_3D_LIGHTS,
    nodes: [
      {
        id: "stage-frame",
        name: "3D Viewport Frame",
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
        name: "Projectile 3D Stage",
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
        materialId: "progressMat",
        primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
      },
    ],
    tracks: [
      {
        id: "progress-track",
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
      domainId: "physics",
      conceptId: "projectile_motion",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Giả định lý tưởng: không lực cản không khí, trọng trường đều g = 9.81 m/s², mặt đất phẳng.",
      isConceptualIllustration: false,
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
      const { scene3D, stateVals } = buildScene3DAt(tSec);
      return { ...base, scene3D, scientificValues: stateVals };
    },
  };
}

// ── 3. BIOLOGY: 3D DNA REPLICATION ──────────────────────────────────────────

function buildDnaReplication3DScene(opts: BuildScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("biology");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;

  // Reusable small spheres for backbone & bases
  const nodeSphere = createSphereMesh("dna-node", 0.28, 8, 6);
  const helicaseSphere = createSphereMesh("helicase", 0.62, 10, 7, "#facc15");

  const BASE_PAIRS: Array<{ left: string; right: string; colL: string; colR: string }> = [
    { left: "A", right: "T", colL: "#38bdf8", colR: "#fb7185" },
    { left: "C", right: "G", colL: "#34d399", colR: "#f59e0b" },
    { left: "G", right: "C", colL: "#f59e0b", colR: "#34d399" },
    { left: "T", right: "A", colL: "#fb7185", colR: "#38bdf8" },
    { left: "A", right: "T", colL: "#38bdf8", colR: "#fb7185" },
    { left: "G", right: "C", colL: "#f59e0b", colR: "#34d399" },
    { left: "C", right: "G", colL: "#34d399", colR: "#f59e0b" },
    { left: "T", right: "A", colL: "#fb7185", colR: "#38bdf8" },
    { left: "A", right: "T", colL: "#38bdf8", colR: "#fb7185" },
    { left: "C", right: "G", colL: "#34d399", colR: "#f59e0b" },
    { left: "G", right: "C", colL: "#f59e0b", colR: "#34d399" },
    { left: "T", right: "A", colL: "#fb7185", colR: "#38bdf8" },
  ];

  const segments = buildSevenBeatSegments({
    domainId: "biology",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Nhân đôi DNA (Bán bảo toàn)",
        subtitle: "Làm sao một chuỗi xoắn kép tạo ra hai bản sao giống hệt?",
        equationLines: ["Nguyên tắc bổ sung: A ↔ T  ·  C ↔ G", "Mô hình minh họa 3D giản lược (không phải MD)"],
        highlight: 0,
      },
      establish_context: {
        title: "Cấu trúc xoắn kép ban đầu",
        subtitle: "Hai mạch khung đường-phosphate liên kết qua cặp base",
        equationLines: ["Mạch khuôn 1 (xanh ngọc) ↔ Mạch khuôn 2 (hồng)", "Liên kết hydro giữ cặp A-T và C-G"],
        highlight: 1,
      },
      reveal_mechanism: {
        title: "Giai đoạn 1: Enzyme Helicase tháo xoắn",
        subtitle: "Phá vỡ liên kết hydro, mở chạc chữ Y",
        equationLines: ["Helicase (vàng) tách đôi 2 mạch khuôn", "Tạo chạc chữ Y chuẩn bị tổng hợp"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Giai đoạn 2: Bắt cặp bổ sung nucleotide",
        subtitle: "A luôn khớp T · C luôn khớp G trên cả hai mạch",
        equationLines: ["Mạch khuôn A → gắn T mới", "Mạch khuôn C → gắn G mới"],
        highlight: 0,
      },
      show_transformation: {
        title: "Giai đoạn 3: DNA Polymerase kéo dài mạch mới",
        subtitle: "Hai mạch mới (vàng & xanh dương) hình thành song song",
        equationLines: ["Mỗi mạch khuôn cũ làm khuôn cho 1 mạch mới", "Bán bảo toàn = 1 mạch cũ + 1 mạch mới"],
        highlight: 1,
      },
      explain_result: {
        title: "Giai đoạn 4: Hai phân tử DNA con hoàn chỉnh",
        subtitle: "Giống hệt nhau và giống DNA mẹ ban đầu",
        equationLines: ["2× DNA con = mỗi phân tử giữ 50% mạch gốc", "Đảm bảo truyền đạt thông tin di truyền chính xác"],
        highlight: 0,
      },
      summarize_insight: {
        title: "Tổng kết nhân đôi bán bảo toàn",
        subtitle: "Tháo xoắn → Bổ sung A-T/C-G → 2 DNA con",
        equationLines: ["Nguyên tắc bổ sung + bán bảo toàn", "Lưu ý: sơ đồ giản lược (bỏ qua chi tiết Okazaki)"],
        highlight: 1,
      },
    },
  });

  const buildDna3DAt = (tSec: number): { scene3D: M44Scene3D; stateVals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    // Map timeline u to authoritative biology states:
    // 0..0.22: intact rotating double helix (sep=0)
    // 0.22..0.55: helicase unzips from bottom upward (sep: 0 → 1)
    // 0.55..0.84: daughter strands synthesize & pair (synth: 0 → 1)
    // 0.84..1.00: two complete daughter helices side by side (daughterCount = 2)
    const separation = u < 0.2 ? 0 : u < 0.58 ? (u - 0.2) / 0.38 : 1;
    const synthesis = u < 0.45 ? 0 : u < 0.85 ? (u - 0.45) / 0.4 : 1;
    const stageIdx = u < 0.2 ? 0 : u < 0.4 ? 1 : u < 0.55 ? 2 : u < 0.84 ? 3 : 4;
    const daughterCount = stageIdx >= 4 ? 2 : 1;

    const rotY = u * Math.PI * 3.2;
    const objects: M44Object3D[] = [];
    const rungCount = BASE_PAIRS.length;
    const ySpan = 9.2;
    const radius = 1.65;

    const prevL: Array<{ x: number; y: number; z: number }> = [];
    const prevR: Array<{ x: number; y: number; z: number }> = [];
    const prevNewL: Array<{ x: number; y: number; z: number }> = [];
    const prevNewR: Array<{ x: number; y: number; z: number }> = [];

    // Fork position travels bottom (index 0) -> top (index rungCount-1)
    const forkIndexF = separation * (rungCount + 1);

    for (let i = 0; i < rungCount; i++) {
      const bp = BASE_PAIRS[i]!;
      const y = -ySpan * 0.5 + (i / (rungCount - 1)) * ySpan;
      const twist = rotY + i * 0.52;
      const cosT = Math.cos(twist);
      const sinT = Math.sin(twist);

      // How separated is this specific rung?
      const localUnzip = Math.max(0, Math.min(1, (forkIndexF - i) / 3.0));
      const splitOffset = localUnzip * 2.15;

      // Parent left strand (teal) & parent right strand (magenta)
      const pL = vec3(-splitOffset + cosT * radius * (1 - localUnzip * 0.35), y, sinT * radius);
      const pR = vec3(splitOffset - cosT * radius * (1 - localUnzip * 0.35), y, -sinT * radius);

      objects.push({
        id: `pL-${i}`,
        name: `Parent Left ${i}`,
        parentId: null,
        mesh: nodeSphere,
        transform: { position: pL, rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mPL", fill: "#2dd4bf", ambient: 0.4, diffuse: 0.8, specular: 0.45 },
        visible: true,
        castShadow: false,
      });
      objects.push({
        id: `pR-${i}`,
        name: `Parent Right ${i}`,
        parentId: null,
        mesh: nodeSphere,
        transform: { position: pR, rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mPR", fill: "#f472b6", ambient: 0.4, diffuse: 0.8, specular: 0.45 },
        visible: true,
        castShadow: false,
      });

      // Backbone connector tubes
      if (i > 0) {
        objects.push({
          id: `bbL-${i}`,
          name: `Backbone Left ${i}`,
          parentId: null,
          mesh: createTubeBetween(`tL-${i}`, prevL[i - 1]!, pL, 0.13, 6, "#14b8a6"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mBbL", fill: "#14b8a6", ambient: 0.45, diffuse: 0.75, specular: 0.25 },
          visible: true,
          castShadow: false,
        });
        objects.push({
          id: `bbR-${i}`,
          name: `Backbone Right ${i}`,
          parentId: null,
          mesh: createTubeBetween(`tR-${i}`, prevR[i - 1]!, pR, 0.13, 6, "#ec4899"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mBbR", fill: "#ec4899", ambient: 0.45, diffuse: 0.75, specular: 0.25 },
          visible: true,
          castShadow: false,
        });
      }
      prevL.push(pL);
      prevR.push(pR);

      // Intact base-pair rung before unzipping
      if (localUnzip < 0.45) {
        const mid = vec3((pL.x + pR.x) * 0.5, y, (pL.z + pR.z) * 0.5);
        objects.push({
          id: `rungL-${i}`,
          name: `Base ${bp.left}`,
          parentId: null,
          mesh: createTubeBetween(`rl-${i}`, pL, mid, 0.11, 5, bp.colL),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mrL", fill: bp.colL, ambient: 0.5, diffuse: 0.7, specular: 0.2 },
          visible: true,
          castShadow: false,
        });
        objects.push({
          id: `rungR-${i}`,
          name: `Base ${bp.right}`,
          parentId: null,
          mesh: createTubeBetween(`rr-${i}`, mid, pR, 0.11, 5, bp.colR),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mrR", fill: bp.colR, ambient: 0.5, diffuse: 0.7, specular: 0.2 },
          visible: true,
          castShadow: false,
        });
      }

      // Synthesized daughter strands (gold & sky) pairing with separated parent templates!
      const synthThreshold = synthesis * rungCount;
      if (localUnzip >= 0.45 && i < synthThreshold) {
        const dL = vec3(pL.x + 1.35 * (0.4 + 0.6 * Math.abs(cosT)), y, -pL.z * 0.65);
        const dR = vec3(pR.x - 1.35 * (0.4 + 0.6 * Math.abs(cosT)), y, -pR.z * 0.65);

        objects.push({
          id: `newL-${i}`,
          name: `Daughter Strand Left ${i}`,
          parentId: null,
          mesh: nodeSphere,
          transform: { position: dL, rotationRad: vec3(0, 0, 0), scale: vec3(0.92, 0.92, 0.92) },
          material: { id: "mNL", fill: "#facc15", ambient: 0.45, diffuse: 0.8, specular: 0.45 },
          visible: true,
          castShadow: false,
        });
        objects.push({
          id: `newR-${i}`,
          name: `Daughter Strand Right ${i}`,
          parentId: null,
          mesh: nodeSphere,
          transform: { position: dR, rotationRad: vec3(0, 0, 0), scale: vec3(0.92, 0.92, 0.92) },
          material: { id: "mNR", fill: "#38bdf8", ambient: 0.45, diffuse: 0.8, specular: 0.45 },
          visible: true,
          castShadow: false,
        });
        // Base pair bonds to new strands
        objects.push({
          id: `newBondL-${i}`,
          name: `New Bond L ${i}`,
          parentId: null,
          mesh: createTubeBetween(`nbl-${i}`, pL, dL, 0.095, 5, bp.colR),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mNbl", fill: bp.colR, ambient: 0.55, diffuse: 0.7, specular: 0.2 },
          visible: true,
          castShadow: false,
        });
        objects.push({
          id: `newBondR-${i}`,
          name: `New Bond R ${i}`,
          parentId: null,
          mesh: createTubeBetween(`nbr-${i}`, pR, dR, 0.095, 5, bp.colL),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mNbr", fill: bp.colL, ambient: 0.55, diffuse: 0.7, specular: 0.2 },
          visible: true,
          castShadow: false,
        });
        if (prevNewL.length > 0 && prevNewL[prevNewL.length - 1]) {
          objects.push({
            id: `nbbL-${i}`,
            name: `New Backbone L ${i}`,
            parentId: null,
            mesh: createTubeBetween(`ntL-${i}`, prevNewL[prevNewL.length - 1]!, dL, 0.11, 5, "#eab308"),
            transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
            material: { id: "mNbbL", fill: "#eab308", ambient: 0.45, diffuse: 0.75, specular: 0.25 },
            visible: true,
            castShadow: false,
          });
        }
        if (prevNewR.length > 0 && prevNewR[prevNewR.length - 1]) {
          objects.push({
            id: `nbbR-${i}`,
            name: `New Backbone R ${i}`,
            parentId: null,
            mesh: createTubeBetween(`ntR-${i}`, prevNewR[prevNewR.length - 1]!, dR, 0.11, 5, "#0ea5e9"),
            transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
            material: { id: "mNbbR", fill: "#0ea5e9", ambient: 0.45, diffuse: 0.75, specular: 0.25 },
            visible: true,
            castShadow: false,
          });
        }
        prevNewL.push(dL);
        prevNewR.push(dR);
      }
    }

    // Helicase glowing sphere right at the active replication fork
    if (separation > 0.03 && separation < 0.96) {
      const forkY = -ySpan * 0.5 + separation * ySpan;
      objects.push({
        id: "helicase-enzyme",
        name: "Helicase Conceptual Marker",
        parentId: null,
        mesh: helicaseSphere,
        transform: { position: vec3(0, forkY, 0), rotationRad: vec3(0, rotY, 0), scale: vec3(1, 1, 1) },
        material: { id: "mHeli", fill: "#facc15", ambient: 0.5, diffuse: 0.85, specular: 0.65, shininess: 24 },
        visible: true,
        castShadow: false,
      });
    }

    // Close-up dolly zoom during base-pairing beat, wide overview at start/end
    const camZ = 13.8 - Math.sin(u * Math.PI) * 2.1;
    const camX = Math.sin(u * Math.PI * 1.6) * 2.4;

    const scene3D: M44Scene3D = {
      id: "dna-replication-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(camX, 0.4, camZ),
        target: vec3(0, 0, 0),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 60,
      },
      lights: DEFAULT_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    return {
      scene3D,
      stateVals: {
        stageIndex: stageIdx,
        strandSeparation: Number(separation.toFixed(3)),
        synthesisProgress: Number(synthesis.toFixed(3)),
        daughterCount,
      },
    };
  };

  const init3D = buildDna3DAt(0);
  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4403,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: theme.bgTop,
    backgroundBottom: theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "establishing", move: "orbit" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      progressMat: { id: "progressMat", fill: theme.primaryAccent },
    },
    lights: DEFAULT_3D_LIGHTS,
    nodes: [
      {
        id: "stage-frame",
        name: "3D Bio Stage",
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
        name: "DNA 3D Helix",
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
        materialId: "progressMat",
        primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
      },
    ],
    tracks: [
      {
        id: "progress-track",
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
      domainId: "biology",
      conceptId: "dna_replication",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Mô hình 3D giản lược — không mô phỏng động lực phân tử (MD) hay Okazaki chi tiết.",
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
      const { scene3D, stateVals } = buildDna3DAt(tSec);
      return { ...base, scene3D, scientificValues: stateVals };
    },
  };
}

// ── 4. GENERIC M4.2 DOMAIN ADAPTER ──────────────────────────────────────────

function buildGenericDomainScene(opts: BuildScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme(opts.model.domainId);
  const dur = Math.max(15, opts.durationSec ?? 50);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;
  const frames = opts.frames ?? [];

  const copy = {
    title: opts.model.title,
    subtitle: opts.model.assumptions[0] ?? "Trực quan hóa theo trạng thái mô hình khoa học",
    equationLines: frames[0]?.equationLines ?? [opts.model.title],
    highlight: 0,
  };
  const segments = buildSevenBeatSegments({
    domainId: opts.model.domainId,
    durationSec: dur,
    titles: {
      introduce_question: copy,
      establish_context: copy,
      reveal_mechanism: copy,
      visualize_difficult_concept: copy,
      show_transformation: copy,
      explain_result: copy,
      summarize_insight: copy,
    },
  });

  // Convert M4.2 DomainSceneFrame primitives to M4.4 nodes dynamically per frame
  const mapDomainPrimitives = (frame: DomainSceneFrame | undefined): M44SceneNode[] => {
    if (!frame) return [];
    const out: M44SceneNode[] = [];
    for (const pr of frame.primitives) {
      if (pr.kind === "curve" || pr.kind === "orbit") {
        out.push({
          id: `dom-${pr.id}`,
          name: pr.id,
          parentId: null,
          kind: "primitive2d",
          layer: 12,
          depth: 0,
          visible: true,
          opacity: 1,
          transform: { x: 0, y: 0, rotationDeg: 0, scaleX: 1, scaleY: 1 },
          materialId: "primary",
          primitive: { kind: "curve", points: pr.points ?? [], drawProgress: 1 },
        });
      } else if (pr.kind === "vector" || pr.kind === "bond") {
        const p0 = pr.points?.[0] ?? { x: pr.x, y: pr.y };
        const p1 = pr.points?.[1] ?? { x: pr.x + 80, y: pr.y };
        out.push({
          id: `dom-${pr.id}`,
          name: pr.id,
          parentId: null,
          kind: "primitive2d",
          layer: 14,
          depth: 0,
          visible: true,
          opacity: 1,
          transform: { x: p0.x, y: p0.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
          materialId: "secondary",
          primitive: { kind: pr.kind === "vector" ? "arrow" : "line", x2: p1.x, y2: p1.y },
        });
      } else if (pr.kind === "particle" || pr.kind === "point" || pr.kind === "molecule") {
        out.push({
          id: `dom-${pr.id}`,
          name: pr.id,
          parentId: null,
          kind: "primitive2d",
          layer: 16,
          depth: 0,
          visible: true,
          opacity: 1,
          transform: { x: pr.x, y: pr.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
          materialId: "accent",
          primitive: { kind: "circle", radius: Number(pr.style?.r ?? 14) },
        });
      } else if (pr.kind === "panel") {
        out.push({
          id: `dom-${pr.id}`,
          name: pr.id,
          parentId: null,
          kind: "primitive2d",
          layer: 10,
          depth: 0,
          visible: true,
          opacity: 0.9,
          transform: { x: pr.x, y: pr.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
          materialId: "panel",
          primitive: { kind: "panel", w: pr.w ?? 200, h: pr.h ?? 100, cornerRadius: 14 },
        });
      }
    }
    return out;
  };

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 4499,
    durationSec: dur,
    fps,
    width,
    height,
    aspectRatio,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: theme.bgTop,
    backgroundBottom: theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "wide", move: "static" },
    materials: {
      panel: { id: "panel", fill: theme.panelFill, stroke: theme.panelBorder, strokeWidth: 2 },
      primary: { id: "primary", stroke: theme.primaryAccent, strokeWidth: 5, glowColor: theme.primaryAccent },
      secondary: { id: "secondary", stroke: theme.secondaryAccent, strokeWidth: 4 },
      accent: { id: "accent", fill: theme.tertiaryAccent, stroke: "#ffffff", strokeWidth: 2.5, glowColor: theme.tertiaryAccent },
      progressMat: { id: "progressMat", fill: theme.primaryAccent },
    },
    lights: [],
    nodes: [
      {
        id: "stage-panel",
        name: "Domain Stage",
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
        id: "hud-progress",
        name: "Timeline Progress",
        parentId: null,
        kind: "primitive2d",
        layer: 90,
        depth: 0,
        visible: true,
        opacity: 0.95,
        transform: { x: zones.marginX, y: zones.disclaimerZone.y + zones.disclaimerZone.h + 12, rotationDeg: 0, scaleX: 1, scaleY: 1 },
        materialId: "progressMat",
        primitive: { kind: "progress_bar", w: zones.visualStage.w, h: 8, progress: 0 },
      },
    ],
    tracks: [
      ...buildCamera2DTracks(opts.model.domainId, segments),
      {
        id: "progress-track",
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
      domainId: opts.model.domainId,
      conceptId: opts.model.conceptId,
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: frames[0]?.simplificationNote ?? opts.model.assumptions[0] ?? "Mô hình giáo khoa trực quan.",
      isConceptualIllustration: true,
      units: { ...opts.model.units },
      stateIds: opts.states.map((s) => s.id),
    },
  };

  return {
    scene,
    model: opts.model,
    states: opts.states,
    evaluateDynamicAt: (tSec, base) => {
      const idx = frames.length
        ? Math.min(frames.length - 1, Math.floor((tSec / dur) * frames.length))
        : 0;
      const frame = frames[idx];
      const extraNodes = mapDomainPrimitives(frame).map((n) => ({
        node: n,
        worldX: n.transform.x,
        worldY: n.transform.y,
        worldRotationDeg: 0,
        worldScaleX: 1,
        worldScaleY: 1,
        effectiveOpacity: n.opacity,
        effectiveVisible: true,
        drawProgress: 1,
        highlight: 0,
        pathProgress: 0,
        material: n.materialId ? scene.materials[n.materialId] : undefined,
      }));
      return {
        ...base,
        nodes: [...base.nodes, ...extraNodes].sort((a, b) => a.node.layer - b.node.layer),
        scientificValues: { frameIndex: idx, stateId: frame?.stateId ?? "state-0" },
      };
    },
  };
}

/**
 * Primary factory: build an M4.4 Dynamic Scene driven authoritatively by an M4.2 DomainModel + DomainState[].
 */
export function buildScientificMotionScene(opts: BuildScientificSceneOptions): M44DynamicSceneSpec {
  if (opts.model.domainId === "mathematics" && opts.model.conceptId === "fourier_series") {
    return buildFourierSeriesScene(opts);
  }
  if (opts.model.domainId === "mathematics" && opts.model.conceptId === "derivative_tangent") {
    return buildDerivativeTangentScene(opts);
  }
  if (opts.model.domainId === "mathematics" && opts.model.conceptId === "quadratic_function") {
    return buildQuadraticScene(opts);
  }
  if (opts.model.domainId === "physics" && opts.model.conceptId === "electromagnetic_induction") {
    return buildElectromagneticInductionScene(opts);
  }
  if (opts.model.domainId === "physics" && opts.model.conceptId === "spacetime_curvature") {
    return buildSpacetimeCurvature3DScene(opts);
  }
  if (opts.model.domainId === "physics" && opts.model.conceptId === "energy_conservation") {
    return buildEnergyConservationScene(opts);
  }
  if (opts.model.domainId === "physics" && opts.model.conceptId === "projectile_motion") {
    return buildProjectile3DScene(opts);
  }
  if (opts.model.domainId === "biology" && opts.model.conceptId === "photosynthesis") {
    return buildPhotosynthesisScene(opts);
  }
  if (opts.model.domainId === "biology" && opts.model.conceptId === "protein_synthesis") {
    return buildProteinSynthesisScene(opts);
  }
  if (opts.model.domainId === "biology" && opts.model.conceptId === "dna_replication") {
    return buildDnaReplication3DScene(opts);
  }
  if (opts.model.domainId === "computer_science" && opts.model.conceptId === "neural_learning") {
    return buildNeuralLearningScene(opts);
  }
  return buildGenericDomainScene(opts);
}

/**
 * Verify that evaluated animation frames obey the exact underlying M4.2 scientific equations.
 * Detects broken mathematical relationships, invalid transitions, or fabricated values.
 */
export function verifyScientificMotionSync(
  model: DomainModel,
  evaluatedSamples: M44EvaluatedScene[]
): { ok: boolean; errors: string[]; checkedSamples: number } {
  const errors: string[] = [];
  if (!evaluatedSamples.length) {
    return { ok: false, errors: ["No evaluated samples provided"], checkedSamples: 0 };
  }

  for (const ev of evaluatedSamples) {
    const vals = ev.scientificValues;
    if (model.domainId === "mathematics" && (model.conceptId === "quadratic_function" || model.conceptId === "derivative_tangent")) {
      const a = Number(model.parameters.a ?? 1);
      const b = Number(model.parameters.b ?? -2);
      const c = Number(model.parameters.c ?? -3);
      const x = Number(vals.x);
      const y = Number(vals.y);
      const slope = Number(vals.slope);
      const expY = a * x * x + b * x + c;
      const expSlope = 2 * a * x + b;
      if (!Number.isFinite(x) || Math.abs(y - expY) > 1e-2) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: y=${y} != ax^2+bx+c (${expY.toFixed(3)})`);
      }
      if (!Number.isFinite(slope) || Math.abs(slope - expSlope) > 1e-2) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: slope=${slope} != 2ax+b (${expSlope.toFixed(3)})`);
      }
    } else if (model.domainId === "physics" && model.conceptId === "spacetime_curvature") {
      const mf = Number(vals.massFactor);
      const r = Number(vals.r);
      const z = Number(vals.z);
      const rs = Number(vals.rs ?? model.parameters.rs ?? 1.2);
      const depthK = Number(vals.depthK ?? model.parameters.depthK ?? 4.2);
      const expZ = -(depthK * mf) / Math.sqrt(r * r + rs * rs);
      if (!Number.isFinite(z) || Math.abs(z - expZ) > 2e-2 || (mf > 0 && z >= 0)) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: spacetime embedding z=${z} != ${expZ.toFixed(3)}`);
      }
    } else if (model.domainId === "physics" && model.conceptId === "energy_conservation") {
      const U = Number(vals.U);
      const K = Number(vals.K);
      const E = Number(vals.E);
      const totalE = Number(vals.totalE ?? model.parameters.E ?? 49.05);
      if (!Number.isFinite(U) || !Number.isFinite(K) || U < -1e-2 || K < -1e-2 || Math.abs(U + K - totalE) > 0.15 || Math.abs(E - totalE) > 0.15) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: energy conservation violated U+K=${(U + K).toFixed(2)} != E=${totalE.toFixed(2)}`);
      }
    } else if (model.domainId === "biology" && model.conceptId === "photosynthesis") {
      if (Number(vals.co2In) !== 6 || Number(vals.h2oIn) !== 6 || Number(vals.o2Out) !== 6 || Number(vals.glucoseOut) !== 1) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: photosynthesis stoichiometry mismatch`);
      }
    } else if (model.domainId === "physics" && model.conceptId === "electromagnetic_induction") {
      const N = Number(vals.turnsN ?? model.parameters.turnsN ?? 10);
      const dPhiDt = Number(vals.dPhiDt);
      const emf = Number(vals.emf);
      if (!Number.isFinite(emf) || Math.abs(emf + N * dPhiDt) > 2e-2) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: Faraday law mismatch emf=${emf} != -N*dPhi/dt (${(-N * dPhiDt).toFixed(3)})`);
      }
    } else if (model.domainId === "mathematics" && model.conceptId === "fourier_series") {
      const nHarm = Number(vals.harmonicCount);
      if (!(nHarm >= 1 && nHarm <= 6) || !Number.isFinite(Number(vals.partialSum))) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: invalid Fourier state harmonicCount=${nHarm}`);
      }
    } else if (model.domainId === "computer_science" && model.conceptId === "neural_learning") {
      const loss = Number(vals.loss);
      if (!Number.isFinite(loss) || loss < 0) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: invalid neural MSE loss=${loss}`);
      }
    } else if (model.domainId === "biology" && model.conceptId === "protein_synthesis") {
      const aa = Number(vals.translatedAa);
      const cod = Number(vals.transcribedCodons);
      if (!(aa >= 0 && aa <= 4) || !(cod >= 0 && cod <= 5)) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: protein synthesis counts out of range (cod=${cod}, aa=${aa})`);
      }
    } else if (model.domainId === "physics" && model.conceptId === "projectile_motion") {
      const v0 = Number(model.parameters.v0 ?? 20);
      const angleDeg = Number(model.parameters.angleDeg ?? 45);
      const g = Number(model.parameters.g ?? 9.81);
      const th = (angleDeg * Math.PI) / 180;
      const t = Number(vals.t);
      const x = Number(vals.x);
      const y = Number(vals.y);
      const vx = Number(vals.vx);
      const vy = Number(vals.vy);
      const expX = v0 * Math.cos(th) * t;
      const expY = Math.max(0, v0 * Math.sin(th) * t - 0.5 * g * t * t);
      const expVx = v0 * Math.cos(th);
      const expVy = v0 * Math.sin(th) - g * t;
      if (Math.abs(x - expX) > 2e-2 || Math.abs(y - expY) > 2e-2) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: projectile (${x},${y}) != (${expX.toFixed(2)},${expY.toFixed(2)})`);
      }
      if (Math.abs(vx - expVx) > 2e-2 || Math.abs(vy - expVy) > 2e-2) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: velocity (${vx},${vy}) != (${expVx.toFixed(2)},${expVy.toFixed(2)})`);
      }
      if (Number(vals.ax) !== 0 || Math.abs(Number(vals.ay) + g) > 1e-3) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: acceleration (${vals.ax},${vals.ay}) != (0, -${g})`);
      }
    } else if (model.domainId === "biology" && model.conceptId === "dna_replication") {
      const sep = Number(vals.strandSeparation);
      const daughters = Number(vals.daughterCount);
      if (!(sep >= 0 && sep <= 1)) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: strandSeparation ${sep} out of [0,1]`);
      }
      if (daughters !== 1 && daughters !== 2) {
        errors.push(`t=${ev.tSec.toFixed(2)}s: invalid daughterCount ${daughters}`);
      }
    }
  }

  return { ok: errors.length === 0, errors, checkedSamples: evaluatedSamples.length };
}
