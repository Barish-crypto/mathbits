/**
 * M5 Phase O — Extended M4.4 3D Scientific Motion Builders for Live Experiments.
 *
 * 1. `buildEnergyConservationScene` (`physics/energy_conservation`):
 *    3D parabolic frictionless track, oscillating mass sphere, live kinetic/potential/total
 *    3D energy bar columns enforcing exact U + K = E conservation at every frame.
 * 2. `buildPhotosynthesisScene` (`biology/photosynthesis`):
 *    3D cutaway chloroplast with thylakoid grana stacks, animated incident photon spheres,
 *    H2O -> O2 photolysis particles, ATP/NADPH energy shuttles to a rotating 3D Calvin cycle ring.
 */
import { buildSevenBeatSegments } from "./cameraDirector.js";
import { computeSafeZones, dimensionsForAspectRatio, getDomainTheme } from "./designSystem.js";
import {
  createCubeMesh,
  createCylinderMesh,
  createSphereMesh,
  createTubeBetween,
  vec3,
} from "./engine3d.js";
import type { ExtraScientificSceneOptions } from "./scientificMotionExtra.js";
import type {
  M44DynamicSceneSpec,
  M44LightSpec,
  M44Object3D,
  M44Scene3D,
  M44SceneGraph,
  M44SceneNode,
} from "./types.js";

const M5_3D_LIGHTS: M44LightSpec[] = [
  { id: "amb", kind: "ambient", color: "#cbd5e1", intensity: 0.48 },
  { id: "key", kind: "directional", color: "#ffffff", intensity: 0.92, direction: vec3(-0.4, -0.9, -0.35), castShadow: false },
  { id: "rim", kind: "directional", color: "#38bdf8", intensity: 0.38, direction: vec3(0.6, -0.3, 0.7) },
];

// ── 1. PHYSICS: CONSERVATION OF ENERGY ──────────────────────────────────────

export function buildEnergyConservationScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("physics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const ov = opts.directorOverrides ?? {};
  const motionBoost = ov.motionBoost ?? 1.0;

  const mass = Number(opts.model.parameters.mass ?? 2.0);
  const g = Number(opts.model.parameters.g ?? 9.81);
  const hMax = Number(opts.model.parameters.hMax ?? 5.0);
  const Etotal = mass * g * hMax;

  const stage = zones.visualStage;
  const ballMesh = createSphereMesh("energy-ball", 0.42, 12, 16, "#38bdf8");
  const uBarMesh = createCubeMesh("u-bar", 1.0, "#f59e0b");
  const kBarMesh = createCubeMesh("k-bar", 1.0, "#10b981");
  const eBarMesh = createCubeMesh("e-bar", 1.0, "#a855f7");
  const basePlate = createCubeMesh("base-plate", 1.0, "#1e293b");

  const segments = buildSevenBeatSegments({
    domainId: "physics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Bảo toàn Cơ năng hoạt động thế nào?",
        subtitle: "Năng lượng không tự sinh ra hay mất đi",
        equationLines: ["E = U + K = const (hệ kín không ma sát)", `m = ${mass} kg · g = ${g} m/s² · h₀ = ${hMax} m`],
        highlight: 0,
      },
      establish_context: {
        title: "Hệ máng cong Parabol lý tưởng",
        subtitle: "Thả vật từ độ cao h₀ với vận tốc đầu v = 0",
        equationLines: ["Tại đỉnh: U = mgh₀ đạt cực đại", "Động năng K = ½mv² = 0"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Chuyển hóa Thế năng → Động năng",
        subtitle: "Khi độ cao h giảm, tốc độ v tăng tương ứng",
        equationLines: ["U(t) = m·g·h(t) giảm dần", "K(t) = ½·m·v(t)² tăng đúng bằng phần giảm của U"],
        highlight: 1,
      },
      visualize_difficult_concept: {
        title: "Đáy quỹ đạo: Động năng cực đại",
        subtitle: "h = 0 ⇒ U = 0, toàn bộ năng lượng là Động năng",
        equationLines: ["v_max = √(2·g·h₀)", `E = ${Etotal.toFixed(1)} J luôn không đổi`],
        highlight: 1,
      },
      show_transformation: {
        title: "Động năng → Thế năng khi đi lên",
        subtitle: "Vật lên tới đúng độ cao h₀ ở phía đối diện",
        equationLines: ["Cột tím E = U (vàng) + K (xanh lá)", "Tổng độ cao hai cột luôn khớp E"],
        highlight: 0,
      },
      explain_result: {
        title: "Giả định mô hình lý tưởng",
        subtitle: "Bỏ qua ma sát, lực cản không khí và tổn hao nhiệt",
        equationLines: ["Trong thực tế: E_cơ giảm do sinh nhiệt Q", "Tổng E_toàn phần = E_cơ + Q vẫn bảo toàn"],
        highlight: 1,
      },
      summarize_insight: {
        title: "Định luật Bảo toàn Năng lượng",
        subtitle: "Năng lượng chỉ chuyển hóa từ dạng này sang dạng khác",
        equationLines: ["U(t) + K(t) = E = const", "Nền tảng của Cơ học, Nhiệt động & Vật lý hiện đại"],
        highlight: 0,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const phase = u * Math.PI * 5.0 * motionBoost;
    const xPos = 3.0 * Math.cos(phase);
    const hNorm = (xPos / 3.0) * (xPos / 3.0); // [0..1]
    const h = hMax * hNorm;
    const U = mass * g * h;
    const K = Math.max(0, Etotal - U);
    const v = Math.sqrt((2 * K) / mass);

    const objects: M44Object3D[] = [
      {
        id: "base-plate",
        name: "Base",
        parentId: null,
        mesh: basePlate,
        transform: { position: vec3(0, -1.65, 0), rotationRad: vec3(0, 0, 0), scale: vec3(7.8, 0.14, 2.8) },
        material: { id: "mbase", fill: "#1e293b", ambient: 0.6, diffuse: 0.6, specular: 0.1 },
        visible: true,
      },
    ];

    // Parabolic 3D track tubes
    const segs = 22;
    for (let i = 0; i < segs; i++) {
      const x1 = -3.2 + (i / segs) * 6.4;
      const x2 = -3.2 + ((i + 1) / segs) * 6.4;
      const y1 = -1.2 + 2.4 * ((x1 / 3.2) ** 2);
      const y2 = -1.2 + 2.4 * ((x2 / 3.2) ** 2);
      objects.push({
        id: `track-${i}`,
        name: "Track",
        parentId: null,
        mesh: createTubeBetween(`tt-${i}`, vec3(x1, y1, -0.3), vec3(x2, y2, -0.3), 0.08, 6, "#60a5fa"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mtrk", fill: "#60a5fa", ambient: 0.55, diffuse: 0.8, specular: 0.3 },
        visible: true,
      });
    }

    // Oscillating sphere on track
    const ballY = -1.2 + 2.4 * hNorm + 0.42;
    objects.push({
      id: "mass-sphere",
      name: "Oscillating Mass",
      parentId: null,
      mesh: ballMesh,
      transform: { position: vec3(xPos, ballY, -0.3), rotationRad: vec3(0, phase, 0), scale: vec3(1, 1, 1) },
      material: { id: "mball", fill: "#38bdf8", ambient: 0.5, diffuse: 0.85, specular: 0.7, shininess: 24 },
      visible: true,
    });

    // Live 3D Energy Bar Columns (U amber, K emerald, E purple) in front
    const barScaleMax = 2.6;
    const uH = Math.max(0.08, (U / Etotal) * barScaleMax);
    const kH = Math.max(0.08, (K / Etotal) * barScaleMax);
    const eH = barScaleMax;
    const barBaseY = -1.55;
    objects.push(
      {
        id: "bar-U",
        name: "Potential U",
        parentId: null,
        mesh: uBarMesh,
        transform: { position: vec3(-1.3, barBaseY + uH * 0.5, 1.4), rotationRad: vec3(0, 0, 0), scale: vec3(0.55, uH, 0.55) },
        material: { id: "mu", fill: "#f59e0b", ambient: 0.6, diffuse: 0.85, specular: 0.3 },
        visible: true,
      },
      {
        id: "bar-K",
        name: "Kinetic K",
        parentId: null,
        mesh: kBarMesh,
        transform: { position: vec3(0.0, barBaseY + kH * 0.5, 1.4), rotationRad: vec3(0, 0, 0), scale: vec3(0.55, kH, 0.55) },
        material: { id: "mk", fill: "#10b981", ambient: 0.6, diffuse: 0.85, specular: 0.3 },
        visible: true,
      },
      {
        id: "bar-E",
        name: "Total E",
        parentId: null,
        mesh: eBarMesh,
        transform: { position: vec3(1.3, barBaseY + eH * 0.5, 1.4), rotationRad: vec3(0, 0, 0), scale: vec3(0.55, eH, 0.55) },
        material: { id: "me", fill: "#a855f7", ambient: 0.6, diffuse: 0.85, specular: 0.3 },
        visible: true,
      }
    );

    const camAz = 0.28 * Math.sin(u * Math.PI * 2);
    const scene3D: M44Scene3D = {
      id: "energy-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * 9.5, 2.2, Math.cos(camAz) * 9.5),
        target: vec3(0, 0.1, 0.2),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 60,
      },
      lights: M5_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    return {
      scene3D,
      vals: {
        h: Number(h.toFixed(3)),
        v: Number(v.toFixed(3)),
        U: Number(U.toFixed(2)),
        K: Number(K.toFixed(2)),
        E: Number((U + K).toFixed(2)),
        totalE: Number(Etotal.toFixed(2)),
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "3D Energy Stage",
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
      name: "Energy 3D",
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
      opacity: 1,
      transform: { x: 48, y: height - 22, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "progMat",
      primitive: { kind: "rect", w: width - 96, h: 6, cornerRadius: 3 },
    },
  ];

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 5002,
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
      progMat: { id: "progMat", fill: theme.primaryAccent },
    },
    lights: M5_3D_LIGHTS,
    nodes,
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
    effects: [{ id: "vig", kind: "vignette", intensity: 0.16 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "physics",
      conceptId: "energy_conservation",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Mô hình lý tưởng không ma sát và không lực cản không khí (U + K = E = const).",
      isConceptualIllustration: false,
      units: { ...opts.model.units },
      stateIds: opts.states.map((s) => s.id),
    },
  };

  return {
    scene: { ...scene, scene3D: init3D.scene3D },
    model: opts.model,
    states: opts.states,
    evaluateDynamicAt: (tSec, base) => {
      const cur = buildScene3DAt(tSec);
      return {
        ...base,
        scene3D: cur.scene3D,
        scientificValues: cur.vals,
      };
    },
  };
}

// ── 2. BIOLOGY: PHOTOSYNTHESIS (CHLOROPLAST THYLAKOID + CALVIN CYCLE) ───────

export function buildPhotosynthesisScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("biology");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const ov = opts.directorOverrides ?? {};
  const motionBoost = ov.motionBoost ?? 1.0;

  const stage = zones.visualStage;
  const thylakoidDisc = createCylinderMesh("thy-disc", 0.68, 0.68, 0.22, 14, "#10b981");
  const photonMesh = createSphereMesh("photon", 0.2, 8, 10, "#fde047");
  const waterMesh = createSphereMesh("h2o", 0.22, 8, 10, "#38bdf8");
  const oxygenMesh = createSphereMesh("o2", 0.22, 8, 10, "#e0f2fe");
  const atpMesh = createSphereMesh("atp", 0.25, 8, 10, "#f97316");
  const calvinNodeMesh = createSphereMesh("calvin-c", 0.26, 10, 12, "#a855f7");
  const glucoseMesh = createSphereMesh("glucose", 0.38, 10, 14, "#fbbf24");
  const stromaTray = createCubeMesh("stroma", 1.0, "#064e3b");

  const segments = buildSevenBeatSegments({
    domainId: "biology",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Quang hợp chuyển ánh sáng thành hóa năng thế nào?",
        subtitle: "Bên trong lục lạp (Chloroplast) của tế bào thực vật",
        equationLines: ["6 CO₂ + 6 H₂O + Ánh sáng → C₆H₁₂O₆ + 6 O₂", "Gồm 2 pha: Pha sáng (Thylakoid) & Chu trình Calvin (Stroma)"],
        highlight: 0,
      },
      establish_context: {
        title: "Cấu trúc Lục lạp: Thylakoid & Chất nền Stroma",
        subtitle: "Các chồng đĩa Thylakoid (Grana) chứa sắc tố Diệp lục",
        equationLines: ["Trái: Chồng Thylakoid xanh lục hấp thụ photon", "Phải: Chất nền Stroma diễn ra cố định CO₂"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Pha sáng: Photon kích thích Diệp lục & Quang phân ly H₂O",
        subtitle: "Ánh sáng tách phân tử nước giải phóng khí O₂",
        equationLines: ["2 H₂O + photon → 4 H⁺ + 4 e⁻ + O₂↑", "Tạo chênh lệch proton để tổng hợp ATP & NADPH"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Vận chuyển năng lượng: ATP & NADPH sang Stroma",
        subtitle: "Cầu nối hóa học từ pha sáng sang pha tối",
        equationLines: ["ATP mang năng lượng liên kết phosphat", "NADPH mang điện tử khử năng lượng cao"],
        highlight: 1,
      },
      show_transformation: {
        title: "Chu trình Calvin: Cố định CO₂ tạo đường Glucose",
        subtitle: "RuBisCO gắn CO₂ vào RuBP qua 3 bước lặp lại",
        equationLines: ["Cố định Carbon → Khử (dùng ATP, NADPH) → Tái tạo RuBP", "6 vòng tạo 1 phân tử C₆H₁₂O₆ (từ 2 G3P)"],
        highlight: 1,
      },
      explain_result: {
        title: "Giới hạn mô hình sơ đồ hóa",
        subtitle: "Tỉ lệ kích thước phân tử và tốc độ phản ứng đã đơn giản hóa",
        equationLines: ["Không mô phỏng đủ 10+ enzyme trung gian (PSII, PSI, Cyt b6f)", "Đúng phương trình cân bằng và vị trí hai pha trong lục lạp"],
        highlight: 1,
      },
      summarize_insight: {
        title: "Tổng kết Quang hợp",
        subtitle: "Quang năng → ATP/NADPH → Hóa năng trong Glucose",
        equationLines: ["6 CO₂ + 6 H₂O + ánh sáng → C₆H₁₂O₆ + 6 O₂", "Nguồn oxy và năng lượng nền tảng cho sinh quyển Trái Đất"],
        highlight: 0,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const phase = u * Math.PI * 2 * motionBoost;
    const objects: M44Object3D[] = [
      {
        id: "stroma-tray",
        name: "Chloroplast Stroma Floor",
        parentId: null,
        mesh: stromaTray,
        transform: { position: vec3(0, -1.65, 0), rotationRad: vec3(0, 0, 0), scale: vec3(7.6, 0.16, 4.0) },
        material: { id: "mstr", fill: "#064e3b", ambient: 0.65, diffuse: 0.6, specular: 0.1 },
        visible: true,
      },
    ];

    // Left: 2 stacks of 4 Thylakoid grana discs
    const stackCenters = [vec3(-2.3, -1.3, -0.4), vec3(-1.3, -1.3, 0.7)];
    stackCenters.forEach((sc, si) => {
      for (let k = 0; k < 4; k++) {
        objects.push({
          id: `thy-${si}-${k}`,
          name: "Thylakoid Disc",
          parentId: null,
          mesh: thylakoidDisc,
          transform: { position: vec3(sc.x, sc.y + k * 0.34, sc.z), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mthy", fill: "#10b981", ambient: 0.55, diffuse: 0.85, specular: 0.35 },
          visible: true,
        });
      }
    });

    // Animated incident photons striking Thylakoid
    for (let p = 0; p < 3; p++) {
      const pu = (u * 3.0 + p * 0.33) % 1;
      objects.push({
        id: `photon-${p}`,
        name: "Incident Photon",
        parentId: null,
        mesh: photonMesh,
        transform: {
          position: vec3(-3.4 + pu * 1.4, 2.4 - pu * 2.5, -0.4 + p * 0.4),
          rotationRad: vec3(0, 0, 0),
          scale: vec3(1, 1, 1),
        },
        material: { id: "mph", fill: "#fde047", ambient: 0.9, diffuse: 0.8, specular: 0.4 },
        visible: true,
      });
    }

    // H2O entering and O2 rising from photolysis
    const wU = (u * 2.4) % 1;
    objects.push(
      {
        id: "h2o-in",
        name: "Water H2O",
        parentId: null,
        mesh: waterMesh,
        transform: { position: vec3(-3.3 + wU * 1.1, -1.1 + wU * 0.4, 0.7), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mh2o", fill: "#38bdf8", ambient: 0.65, diffuse: 0.85, specular: 0.5 },
        visible: true,
      },
      {
        id: "o2-out",
        name: "Oxygen O2 Release",
        parentId: null,
        mesh: oxygenMesh,
        transform: { position: vec3(-1.5, 0.1 + wU * 2.1, 0.6), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mo2", fill: "#e0f2fe", ambient: 0.8, diffuse: 0.8, specular: 0.4 },
        visible: true,
      }
    );

    // ATP/NADPH energy carriers shuttling from Thylakoid (-0.8) to Calvin Cycle (+1.6)
    for (let a = 0; a < 2; a++) {
      const au = (u * 2.2 + a * 0.5) % 1;
      objects.push({
        id: `atp-shuttle-${a}`,
        name: "ATP/NADPH Shuttle",
        parentId: null,
        mesh: atpMesh,
        transform: {
          position: vec3(-0.8 + au * 2.2, 0.15 + Math.sin(au * Math.PI) * 0.65, a === 0 ? -0.25 : 0.45),
          rotationRad: vec3(0, phase, 0),
          scale: vec3(1, 1, 1),
        },
        material: { id: "matp", fill: a === 0 ? "#f97316" : "#fb7185", ambient: 0.7, diffuse: 0.85, specular: 0.5 },
        visible: true,
      });
    }

    // Right: Rotating 6-node 3D Calvin Cycle ring in Stroma
    const calvinCenter = vec3(1.85, 0.0, 0.1);
    const calvinR = 1.25;
    for (let i = 0; i < 6; i++) {
      const a0 = phase * 1.4 + (i / 6) * Math.PI * 2;
      const a1 = phase * 1.4 + ((i + 1) / 6) * Math.PI * 2;
      const p0 = vec3(calvinCenter.x + Math.cos(a0) * calvinR, calvinCenter.y + Math.sin(a0) * calvinR, calvinCenter.z);
      const p1 = vec3(calvinCenter.x + Math.cos(a1) * calvinR, calvinCenter.y + Math.sin(a1) * calvinR, calvinCenter.z);
      objects.push(
        {
          id: `calvin-node-${i}`,
          name: "Calvin Intermediate",
          parentId: null,
          mesh: calvinNodeMesh,
          transform: { position: p0, rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mcal", fill: "#a855f7", ambient: 0.6, diffuse: 0.85, specular: 0.5 },
          visible: true,
        },
        {
          id: `calvin-arc-${i}`,
          name: "Calvin Reaction Arc",
          parentId: null,
          mesh: createTubeBetween(`ct-${i}`, p0, p1, 0.06, 5, "#c084fc"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mcarc", fill: "#c084fc", ambient: 0.6, diffuse: 0.8, specular: 0.2 },
          visible: true,
        }
      );
    }

    // Glucose output product emerging below Calvin cycle
    const gScale = 0.55 + 0.55 * Math.min(1, u * 1.6);
    objects.push({
      id: "glucose-out",
      name: "Glucose C6H12O6",
      parentId: null,
      mesh: glucoseMesh,
      transform: {
        position: vec3(1.85, -1.25, 0.9),
        rotationRad: vec3(0, phase, 0),
        scale: vec3(gScale, gScale, gScale),
      },
      material: { id: "mglu", fill: "#fbbf24", ambient: 0.65, diffuse: 0.9, specular: 0.6 },
      visible: true,
    });

    const camAz = 0.25 * Math.sin(u * Math.PI * 2);
    const scene3D: M44Scene3D = {
      id: "photosynthesis-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * 9.8, 2.0, Math.cos(camAz) * 9.8),
        target: vec3(0, -0.15, 0.1),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 60,
      },
      lights: M5_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    return {
      scene3D,
      vals: {
        stage: u < 0.45 ? "light_dependent_thylakoid" : "calvin_cycle_stroma",
        stoichiometry: "6 CO2 + 6 H2O -> C6H12O6 + 6 O2",
        co2In: 6,
        h2oIn: 6,
        o2Out: 6,
        glucoseOut: 1,
        atpProduced: Math.round(18 * u),
        nadphProduced: Math.round(12 * u),
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "3D Chloroplast Stage",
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
      name: "Chloroplast 3D",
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
      opacity: 1,
      transform: { x: 48, y: height - 22, rotationDeg: 0, scaleX: 1, scaleY: 1 },
      materialId: "progMat",
      primitive: { kind: "rect", w: width - 96, h: 6, cornerRadius: 3 },
    },
  ];

  const scene: M44SceneGraph = {
    version: "m4.4",
    sceneId: opts.sceneId,
    seed: opts.seed ?? 5003,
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
      progMat: { id: "progMat", fill: theme.primaryAccent },
    },
    lights: M5_3D_LIGHTS,
    nodes,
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
    effects: [{ id: "vig", kind: "vignette", intensity: 0.16 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "biology",
      conceptId: "photosynthesis",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer:
        "Sơ đồ hóa khái niệm lục lạp (Thylakoid + Chu trình Calvin); tỉ lệ phân tử và các enzyme trung gian đã được đơn giản hóa cho mục đích giáo dục.",
      isConceptualIllustration: true,
      units: { ...opts.model.units },
      stateIds: opts.states.map((s) => s.id),
    },
  };

  return {
    scene: { ...scene, scene3D: init3D.scene3D },
    model: opts.model,
    states: opts.states,
    evaluateDynamicAt: (tSec, base) => {
      const cur = buildScene3DAt(tSec);
      return {
        ...base,
        scene3D: cur.scene3D,
        scientificValues: cur.vals,
      };
    },
  };
}
