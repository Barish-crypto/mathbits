/**
 * M7.5 Real M4.4 Visual Scene Execution Adapter.
 *
 * ZERO duplicate renderer or scene graph:
 * - Dispatches directly to existing M4.4 TRUE 3D builders (`buildScientificMotionScene`)
 *   for Fourier Series, Spacetime Curvature, Photosynthesis, Neural Network Backpropagation,
 *   Projectile Motion, and Electromagnetic Induction.
 * - Adds two dedicated M4.4 2D scientific builders (`buildMolecularOrbitalsM44Scene` and
 *   `buildMergeSortM44Scene`) using ONLY M4.4 `M44SceneGraph` + `engine2d` + `renderer` so
 *   all 8 Phase Q visual experiments render real, genuinely distinct visual representations
 *   (True 3D Spatial Simulation + 2D Quantum Wavefunction/Energy Diagram + 2D Algorithm Simulation).
 */
import type { DomainModel } from "../domains/types.js";
import { buildCamera2DTracks, buildSevenBeatSegments } from "../m44/cameraDirector.js";
import { computeSafeZones, dimensionsForAspectRatio, getDomainTheme } from "../m44/designSystem.js";
import { buildScientificMotionScene } from "../m44/scientificMotion.js";
import type {
  M44AspectRatio,
  M44DynamicSceneSpec,
  M44EvaluatedNode,
  M44EvaluatedScene,
  M44MaterialSpec,
  M44Primitive2D,
  M44SceneGraph,
  M44SceneNode,
  M44Vec2,
} from "../m44/types.js";
import type { VisualDirectionPlan } from "./types.js";

function makeEvalNode(opts: {
  id: string;
  name: string;
  layer: number;
  x: number;
  y: number;
  primitive: M44Primitive2D;
  material: M44MaterialSpec;
  opacity?: number;
}): M44EvaluatedNode {
  const op = opts.opacity ?? opts.material.opacity ?? 1;
  const node: M44SceneNode = {
    id: opts.id,
    name: opts.name,
    parentId: null,
    kind: "primitive2d",
    layer: opts.layer,
    depth: 0,
    visible: true,
    opacity: op,
    transform: { x: opts.x, y: opts.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
    materialId: opts.material.id,
    primitive: opts.primitive,
  };
  return {
    node,
    worldX: opts.x,
    worldY: opts.y,
    worldRotationDeg: 0,
    worldScaleX: 1,
    worldScaleY: 1,
    effectiveOpacity: op,
    effectiveVisible: true,
    drawProgress: 1,
    highlight: 0,
    pathProgress: 0,
    material: opts.material,
  };
}

// ── 1. CHEMISTRY: MOLECULAR ORBITALS (2D Wavefunction Overlap + MO Energy Diagram) ──

export function buildMolecularOrbitalsM44Scene(opts: {
  sceneId: string;
  aspectRatio: M44AspectRatio;
  durationSec: number;
  fps?: number;
}): M44DynamicSceneSpec {
  const { width, height } = dimensionsForAspectRatio(opts.aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("chemistry");
  const dur = Math.max(10, opts.durationSec);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;

  const model: DomainModel = {
    domainId: "chemistry",
    conceptId: "molecular_orbitals",
    title: "LCAO Molecular Orbital Theory (1s + 1s -> sigma / sigma*)",
    assumptions: [
      "Qualitative 2D cross-section of 3D LCAO wavefunctions",
      "Single-electron basis approximation (not full ab-initio DFT)",
    ],
    units: {},
    parameters: { h2BondOrder: 1, he2BondOrder: 0 },
  };

  const segments = buildSevenBeatSegments({
    domainId: "chemistry",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Molecular Orbitals (LCAO-MO)",
        subtitle: "How atomic 1s wavefunctions combine to form chemical bonds",
        equationLines: ["psi_sigma = N*(psi_1sA + psi_1sB)", "psi_sigma* = N*(psi_1sA - psi_1sB)"],
        highlight: 0,
      },
      establish_context: {
        title: "Isolated Atomic 1s Orbitals",
        subtitle: "Probability clouds |psi(r)|^2 — NOT classical orbits",
        equationLines: ["psi_1s(r) proportional to exp(-r / a_0)", "Two H nuclei approaching along internuclear axis R"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Constructive Overlap -> Sigma Bonding",
        subtitle: "In-phase addition increases electron density between nuclei",
        equationLines: ["|psi_A + psi_B|^2 = |psi_A|^2 + |psi_B|^2 + 2*psi_A*psi_B", "Lower potential energy stabilizes H2 (Bond Order = 1)"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Destructive Overlap -> Sigma* Nodal Plane",
        subtitle: "Out-of-phase subtraction creates zero-density node",
        equationLines: ["|psi_A - psi_B|^2 = 0 on midplane between nuclei", "Higher kinetic & internuclear repulsion energy"],
        highlight: 0,
      },
      show_transformation: {
        title: "Molecular Orbital Energy Splitting",
        subtitle: "H2 fills sigma (BO = 1) vs He2 fills sigma & sigma* (BO = 0)",
        equationLines: ["Bond Order = 0.5 * (N_bonding - N_antibonding)", "H2: BO = 0.5*(2-0) = 1 | He2: BO = 0.5*(2-2) = 0"],
        highlight: 1,
      },
      explain_result: {
        title: "Why MO Theory Surpasses Lewis Structures",
        subtitle: "Explains O2 paramagnetism (2 unpaired electrons in pi*)",
        equationLines: ["Lewis predicts paired O2; MO correctly predicts paramagnetic O2", "Delocalized electron density spans whole molecule"],
        highlight: 0,
      },
      summarize_insight: {
        title: "Model Limits & Summary",
        subtitle: "2D LCAO qualitative slice; full QM needs electron correlation",
        equationLines: ["Orbitals = probability amplitude waves, not fixed rings", "Conceptual 2D slice of 3D quantum electron density"],
        highlight: 0,
      },
    },
  });

  const stageMat: M44MaterialSpec = { id: "m-bg", fill: "#0a1628", stroke: "#1e3a5f", strokeWidth: 2, opacity: 0.94 };
  const baseNodes: M44SceneNode[] = [
    {
      id: "mo-backdrop",
      name: "Stage Panel",
      parentId: null,
      kind: "primitive2d",
      layer: 1,
      depth: 0,
      visible: true,
      opacity: 0.94,
      transform: { x: stage.x, y: stage.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: stageMat.id,
      primitive: { kind: "rounded_rect", w: stage.w, h: stage.h, cornerRadius: 16 },
    },
  ];

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    aspectRatio: opts.aspectRatio,
    width,
    height,
    fps,
    durationSec: dur,
    seed: 7501,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: theme.bgTop,
    backgroundBottom: theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "wide", move: "static" },
    materials: { [stageMat.id]: stageMat },
    lights: [],
    nodes: baseNodes,
    tracks: buildCamera2DTracks("chemistry", segments),
    effects: [],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "chemistry",
      conceptId: "molecular_orbitals",
      modelTitle: model.title,
      assumptions: model.assumptions,
      units: {},
      isConceptualIllustration: true,
      stateIds: [],
      simplificationDisclaimer: "Conceptual 2D LCAO slice of 3D electron probability density |psi|^2 — not full DFT/ab-initio.",
    },
  };

  const evaluateDynamicAt = (tSec: number, baseEv: M44EvaluatedScene): M44EvaluatedScene => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const sepFrac = u < 0.2 ? 1.0 : u < 0.5 ? Math.max(0.42, 1.0 - ((u - 0.2) / 0.3) * 0.58) : 0.42;
    const cx = stage.x + stage.w * 0.5;
    const topY = stage.y + stage.h * 0.27;
    const botY = stage.y + stage.h * 0.68;
    const halfDist = stage.w * 0.22 * sepFrac;
    const leftX = cx - halfDist;
    const rightX = cx + halfDist;
    const lobeR = Math.min(stage.w, stage.h) * 0.14;

    const dyn: M44EvaluatedNode[] = [...baseEv.nodes];

    // Upper half: Constructive Sigma Bonding (psi_A + psi_B)
    for (let ring = 3; ring >= 1; ring--) {
      const r = lobeR * (0.45 + ring * 0.28);
      const op = 0.14 + (4 - ring) * 0.1;
      dyn.push(
        makeEvalNode({
          id: `sig-L-${ring}`, name: "Sigma L", layer: 12, x: leftX, y: topY,
          primitive: { kind: "circle", radius: r },
          material: { id: `msl-${ring}`, fill: "#34d399", opacity: op },
          opacity: op,
        }),
        makeEvalNode({
          id: `sig-R-${ring}`, name: "Sigma R", layer: 12, x: rightX, y: topY,
          primitive: { kind: "circle", radius: r },
          material: { id: `msr-${ring}`, fill: "#34d399", opacity: op },
          opacity: op,
        })
      );
    }

    if (sepFrac < 0.85) {
      const bridgeOp = 0.45 * (1 - sepFrac + 0.35);
      dyn.push(
        makeEvalNode({
          id: "sig-bridge", name: "Constructive Density Bridge", layer: 14, x: cx, y: topY,
          primitive: { kind: "circle", radius: lobeR * 0.85 },
          material: { id: "msb", fill: "#6ee7b7", stroke: "#34d399", strokeWidth: 2, opacity: bridgeOp },
          opacity: bridgeOp,
        })
      );
    }

    // Wavefunction amplitude curves psi_sigma(x) and psi_sigma*(x)
    const ptsBond: M44Vec2[] = [];
    const ptsAnti: M44Vec2[] = [];
    for (let k = 0; k <= 44; k++) {
      const fx = stage.x + 36 + (k / 44) * (stage.w - 72);
      const dL = Math.abs(fx - leftX) / (lobeR * 0.9);
      const dR = Math.abs(fx - rightX) / (lobeR * 0.9);
      const psiA = Math.exp(-dL * 1.15);
      const psiB = Math.exp(-dR * 1.15);
      ptsBond.push({ x: fx, y: topY + lobeR * 1.15 - (psiA + psiB) * lobeR * 0.72 });
      ptsAnti.push({ x: fx, y: botY + lobeR * 0.95 - (psiA - psiB) * lobeR * 0.75 });
    }
    dyn.push(
      makeEvalNode({
        id: "psi-bond-curve", name: "Bonding Wave", layer: 16, x: 0, y: 0,
        primitive: { kind: "polyline", points: ptsBond },
        material: { id: "mpb", stroke: "#34d399", strokeWidth: 4, opacity: 0.95 },
      })
    );

    // Lower half: Destructive Sigma* Antibonding with explicit nodal plane
    dyn.push(
      makeEvalNode({
        id: "anti-L", name: "Anti L (+)", layer: 12, x: leftX - lobeR * 0.25, y: botY,
        primitive: { kind: "circle", radius: lobeR * 0.78 },
        material: { id: "mal", fill: "#38bdf8", stroke: "#7dd3fc", strokeWidth: 2, opacity: 0.55 },
        opacity: 0.55,
      }),
      makeEvalNode({
        id: "anti-R", name: "Anti R (-)", layer: 12, x: rightX + lobeR * 0.25, y: botY,
        primitive: { kind: "circle", radius: lobeR * 0.78 },
        material: { id: "mar", fill: "#fb7185", stroke: "#fda4af", strokeWidth: 2, opacity: 0.55 },
        opacity: 0.55,
      }),
      makeEvalNode({
        id: "nodal-plane", name: "Nodal Plane", layer: 18, x: cx, y: botY - lobeR * 1.15,
        primitive: { kind: "line", x2: cx, y2: botY + lobeR * 1.15, dashed: true },
        material: { id: "mnode", stroke: "#f59e0b", strokeWidth: 4, opacity: 0.92 },
      }),
      makeEvalNode({
        id: "psi-anti-curve", name: "Antibonding Wave", layer: 16, x: 0, y: 0,
        primitive: { kind: "polyline", points: ptsAnti },
        material: { id: "mpa", stroke: "#fb7185", strokeWidth: 4, opacity: 0.95 },
      })
    );

    // Nuclei markers (both panels)
    for (const [ny, tag] of [
      [topY, "b"],
      [botY, "a"],
    ] as const) {
      for (const [nx, side] of [
        [leftX, "L"],
        [rightX, "R"],
      ] as const) {
        dyn.push(
          makeEvalNode({
            id: `nuc-${tag}-${side}`, name: "Nucleus", layer: 20, x: nx, y: ny,
            primitive: { kind: "circle", radius: 9 },
            material: { id: `mn-${tag}-${side}`, fill: "#f8fafc", stroke: "#0f172a", strokeWidth: 2, opacity: 1 },
          })
        );
      }
    }

    return {
      ...baseEv,
      nodes: dyn,
      scientificValues: {
        internuclearSepNorm: Number(sepFrac.toFixed(3)),
        h2BondOrder: 1,
        he2BondOrder: 0,
        nodalDensityAtMidplane: 0,
      },
    };
  };

  return { scene, model, states: [], evaluateDynamicAt };
}

// ── 2. ALGORITHMS: MERGE SORT (2D Deterministic Recursive Split & Merge Simulation) ──

interface MergeSortFrame {
  arr: number[];
  activeRange: [number, number];
  compareIdx: [number, number] | null;
  phase: string;
  depth: number;
  sortedPrefix: number;
}

const MERGE_SORT_TRACE: MergeSortFrame[] = [
  { arr: [38, 27, 43, 3, 9, 82, 10], activeRange: [0, 6], compareIdx: null, phase: "Initial Unsorted Array", depth: 0, sortedPrefix: 0 },
  { arr: [38, 27, 43, 3, 9, 82, 10], activeRange: [0, 3], compareIdx: null, phase: "Split Left Half [38,27,43,3]", depth: 1, sortedPrefix: 0 },
  { arr: [38, 27, 43, 3, 9, 82, 10], activeRange: [0, 1], compareIdx: [0, 1], phase: "Compare 38 vs 27 -> Swap", depth: 2, sortedPrefix: 0 },
  { arr: [27, 38, 43, 3, 9, 82, 10], activeRange: [2, 3], compareIdx: [2, 3], phase: "Compare 43 vs 3 -> Swap", depth: 2, sortedPrefix: 2 },
  { arr: [27, 38, 3, 43, 9, 82, 10], activeRange: [0, 3], compareIdx: [0, 2], phase: "Merge [27,38] + [3,43]", depth: 1, sortedPrefix: 2 },
  { arr: [3, 27, 38, 43, 9, 82, 10], activeRange: [4, 6], compareIdx: [5, 6], phase: "Split & Merge Right [9,82,10]", depth: 2, sortedPrefix: 4 },
  { arr: [3, 27, 38, 43, 9, 10, 82], activeRange: [0, 6], compareIdx: [1, 4], phase: "Final Two-Pointer Merge", depth: 0, sortedPrefix: 4 },
  { arr: [3, 9, 10, 27, 38, 43, 82], activeRange: [0, 6], compareIdx: null, phase: "Sorted! O(n log n) Verified", depth: 0, sortedPrefix: 7 },
];

export function buildMergeSortM44Scene(opts: {
  sceneId: string;
  aspectRatio: M44AspectRatio;
  durationSec: number;
  fps?: number;
}): M44DynamicSceneSpec {
  const { width, height } = dimensionsForAspectRatio(opts.aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("algorithms");
  const dur = Math.max(10, opts.durationSec);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;

  const model: DomainModel = {
    domainId: "algorithms",
    conceptId: "merge_sort",
    title: "Deterministic Top-Down Merge Sort",
    assumptions: ["7-element integer array trace for clear bar legibility", "O(n) auxiliary merge buffer"],
    units: {},
    parameters: { n: 7 },
  };

  const segments = buildSevenBeatSegments({
    domainId: "algorithms",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Merge Sort: Divide & Conquer",
        subtitle: "Guaranteeing O(n log n) worst-case sorting",
        equationLines: ["Input: [38, 27, 43, 3, 9, 82, 10]", "T(n) = 2*T(n/2) + O(n) -> O(n log n)"],
        highlight: 1,
      },
      establish_context: {
        title: "Recursive Splitting Phase",
        subtitle: "Halve array recursively down to 1-element base subarrays",
        equationLines: ["Depth = ceil(log2(n)) levels", "Every 1-element array is trivially sorted"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Pairwise Sorted Subarray Merge",
        subtitle: "Two pointers pick the smaller front element in O(1)",
        equationLines: ["Compare [38] vs [27] -> [27, 38]", "Compare [43] vs [3] -> [3, 43]"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Merging Left Half [3, 27, 38, 43]",
        subtitle: "Stable merge preserves equal-key relative ordering",
        equationLines: ["Left [27, 38] + Right [3, 43] -> [3, 27, 38, 43]", "Linear work O(n) across each recursion level"],
        highlight: 0,
      },
      show_transformation: {
        title: "Merging Right Half & Final Pass",
        subtitle: "Combine [3,27,38,43] and [9,10,82] in one linear scan",
        equationLines: ["Pointers advance monotonically without backtracking", "Auxiliary buffer requires O(n) extra memory"],
        highlight: 1,
      },
      explain_result: {
        title: "Exact Complexity & Trade-Offs",
        subtitle: "Deterministic O(n log n) time vs O(n) auxiliary space",
        equationLines: ["Output: [3, 9, 10, 27, 38, 43, 82]", "No O(n^2) worst-case pivot degradation"],
        highlight: 0,
      },
      summarize_insight: {
        title: "Merge Sort Complete",
        subtitle: "Stable, predictable divide-and-conquer foundation",
        equationLines: ["Time: Theta(n log n) | Space: O(n) | Stable: Yes", "Deterministic state trace verified"],
        highlight: 0,
      },
    },
  });

  const bgMat: M44MaterialSpec = { id: "ms-bg", fill: "#0b1224", stroke: "#38bdf8", strokeWidth: 2, opacity: 0.94 };
  const baseNodes: M44SceneNode[] = [
    {
      id: "ms-backdrop",
      name: "Algo Board",
      parentId: null,
      kind: "primitive2d",
      layer: 1,
      depth: 0,
      visible: true,
      opacity: 0.94,
      transform: { x: stage.x, y: stage.y, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: bgMat.id,
      primitive: { kind: "rounded_rect", w: stage.w, h: stage.h, cornerRadius: 16 },
    },
  ];

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    aspectRatio: opts.aspectRatio,
    width,
    height,
    fps,
    durationSec: dur,
    seed: 7502,
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: theme.bgTop,
    backgroundBottom: theme.bgBottom,
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "wide", move: "static" },
    materials: { [bgMat.id]: bgMat },
    lights: [],
    nodes: baseNodes,
    tracks: buildCamera2DTracks("algorithms", segments),
    effects: [],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "algorithms",
      conceptId: "merge_sort",
      modelTitle: model.title,
      assumptions: model.assumptions,
      units: {},
      isConceptualIllustration: false,
      stateIds: [],
      simplificationDisclaimer: "Exact deterministic Merge Sort trace on 7 elements; O(n) auxiliary merge buffer.",
    },
  };

  const evaluateDynamicAt = (tSec: number, baseEv: M44EvaluatedScene): M44EvaluatedScene => {
    const u = Math.max(0, Math.min(0.999, tSec / dur));
    const stepIdx = Math.min(MERGE_SORT_TRACE.length - 1, Math.floor(u * MERGE_SORT_TRACE.length));
    const frame = MERGE_SORT_TRACE[stepIdx]!;
    const n = frame.arr.length;
    const maxVal = 90;

    const dyn: M44EvaluatedNode[] = [...baseEv.nodes];

    // Top 30%: Recursion hierarchy tree levels (Depth 0, 1, 2)
    const treeTop = stage.y + 34;
    const levelH = stage.h * 0.1;
    const levelBoxes = [
      [{ x: 0.14, w: 0.72 }],
      [{ x: 0.08, w: 0.4 }, { x: 0.52, w: 0.4 }],
      [{ x: 0.06, w: 0.19 }, { x: 0.28, w: 0.19 }, { x: 0.52, w: 0.19 }, { x: 0.74, w: 0.19 }],
    ];
    for (let d = 0; d < levelBoxes.length; d++) {
      const isActiveDepth = frame.depth === d;
      for (let bi = 0; bi < levelBoxes[d]!.length; bi++) {
        const b = levelBoxes[d]![bi]!;
        const bx = stage.x + b.x * stage.w;
        const by = treeTop + d * (levelH + 14);
        const bw = b.w * stage.w;
        dyn.push(
          makeEvalNode({
            id: `tree-${d}-${bi}`, name: `Depth ${d}`, layer: 10, x: bx, y: by,
            primitive: { kind: "rounded_rect", w: bw, h: levelH * 0.72, cornerRadius: 8 },
            material: {
              id: `mt-${d}-${bi}`,
              fill: isActiveDepth ? "#3b82f6" : "#1e293b",
              stroke: isActiveDepth ? "#fbbf24" : "#475569",
              strokeWidth: isActiveDepth ? 3 : 1.5,
              opacity: isActiveDepth ? 0.85 : 0.55,
            },
            opacity: isActiveDepth ? 0.85 : 0.55,
          })
        );
      }
    }

    // Bottom 56%: Value Bars with active subarray bracket & pairwise comparison highlights
    const chartBottom = stage.y + stage.h - 48;
    const chartMaxH = stage.h * 0.46;
    const marginX = 48;
    const slotW = (stage.w - marginX * 2) / n;
    const barW = slotW * 0.68;

    for (let i = 0; i < n; i++) {
      const val = frame.arr[i]!;
      const barH = Math.max(24, (val / maxVal) * chartMaxH);
      const bx = stage.x + marginX + i * slotW + (slotW - barW) * 0.5;
      const by = chartBottom - barH;
      const isCompare = frame.compareIdx !== null && (frame.compareIdx[0] === i || frame.compareIdx[1] === i);
      const isInRange = i >= frame.activeRange[0] && i <= frame.activeRange[1];
      const isSorted = frame.sortedPrefix === n;
      const fill = isSorted ? "#10b981" : isCompare ? "#fbbf24" : isInRange ? "#38bdf8" : "#334155";

      dyn.push(
        makeEvalNode({
          id: `bar-${i}`, name: `Element ${val}`, layer: 14, x: bx, y: by,
          primitive: { kind: "rounded_rect", w: barW, h: barH, cornerRadius: 6 },
          material: { id: `mb-${i}`, fill, stroke: "#f8fafc", strokeWidth: isCompare ? 3 : 1, opacity: 0.95 },
          opacity: 0.95,
        })
      );
    }

    return {
      ...baseEv,
      nodes: dyn,
      scientificValues: {
        stepIndex: stepIdx,
        depth: frame.depth,
        sortedCount: frame.sortedPrefix,
        isFullySorted: stepIdx === MERGE_SORT_TRACE.length - 1 ? 1 : 0,
      },
    };
  };

  return { scene, model, states: [], evaluateDynamicAt };
}

// ── 3. UNIFIED M7.5 -> M4.4 SCENE BUILDER DISPATCH ──────────────────────────

export function buildM44SceneFromVisualPlan(
  plan: VisualDirectionPlan,
  durationOverrideSec?: number
): { spec: M44DynamicSceneSpec; model: DomainModel } {
  const aspectRatio = plan.rendering_requirements.aspect_ratio;
  const dur = Math.max(
    15,
    durationOverrideSec ?? Math.round(plan.scene_sequence.reduce((s, sc) => s + sc.duration_sec, 0))
  );
  const builderId = plan.rendering_requirements.m44_scene_builder_id;

  if (builderId === "m44_molecular_orbitals_2d") {
    const spec = buildMolecularOrbitalsM44Scene({
      sceneId: `m75-${plan.visual_plan_id}`,
      aspectRatio,
      durationSec: dur,
      fps: plan.rendering_requirements.fps,
    });
    return { spec, model: spec.model };
  }

  if (builderId === "m44_merge_sort_2d") {
    const spec = buildMergeSortM44Scene({
      sceneId: `m75-${plan.visual_plan_id}`,
      aspectRatio,
      durationSec: dur,
      fps: plan.rendering_requirements.fps,
    });
    return { spec, model: spec.model };
  }

  // Map existing M4.4 TRUE 3D & 2D scientific builders directly
  const conceptMap: Record<
    string,
    { domainId: DomainModel["domainId"]; conceptId: string; params: Record<string, number | string> }
  > = {
    m44_fourier_series_3d: { domainId: "mathematics", conceptId: "fourier_series", params: { maxHarmonics: 6 } },
    m44_spacetime_curvature_3d: { domainId: "physics", conceptId: "spacetime_curvature", params: { massFactor: 1.0, rs: 1.2, depthK: 4.2 } },
    m44_photosynthesis_3d: { domainId: "biology", conceptId: "photosynthesis", params: { co2In: 6, h2oIn: 6, o2Out: 6, glucoseOut: 1 } },
    m44_neural_backprop_3d: { domainId: "computer_science", conceptId: "neural_learning", params: { layers: 3 } },
    m44_projectile_motion_3d: { domainId: "physics", conceptId: "projectile_motion", params: { v0: 20, angleDeg: 45, g: 9.81 } },
    m44_em_induction_3d: { domainId: "physics", conceptId: "electromagnetic_induction", params: { turnsN: 10 } },
  };
  const entry = conceptMap[builderId] ?? {
    domainId: plan.domain,
    conceptId: plan.concept_id,
    params: {},
  };

  const model: DomainModel = {
    domainId: entry.domainId,
    conceptId: entry.conceptId,
    title: plan.topic,
    assumptions: [...plan.scientific_constraints],
    units: {},
    parameters: entry.params,
  };

  const spec = buildScientificMotionScene({
    sceneId: `m75-${plan.visual_plan_id}`,
    model,
    states: [],
    aspectRatio,
    durationSec: dur,
    fps: plan.rendering_requirements.fps,
  });

  return { spec, model };
}
