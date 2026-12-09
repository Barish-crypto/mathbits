/**
 * M6 Phase N — Extended M4.4 3D Scientific Motion Builders for Multi-Job Live Experiments.
 *
 * 1. `buildFourierSeriesScene` (`mathematics/fourier_series`):
 *    3D harmonic wave stack (k=1, 3, 5, 7) + rotating epicycle vectors summing into a square wave.
 * 2. `buildElectromagneticInductionScene` (`physics/electromagnetic_induction`):
 *    3D bar magnet oscillating through an N-turn copper solenoid coil + live magnetic flux Φ(t)
 *    & Faraday induced EMF ε = -N·dΦ/dt indicator columns.
 * 3. `buildNeuralLearningScene` (`computer_science/neural_learning`):
 *    3D layered neural network (Input → Hidden → Output) showing forward signal pulses,
 *    backpropagation error pulses, weight thickening, and monotonically decreasing MSE loss bar.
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

const M6_3D_LIGHTS: M44LightSpec[] = [
  { id: "amb", kind: "ambient", color: "#cbd5e1", intensity: 0.48 },
  { id: "key", kind: "directional", color: "#ffffff", intensity: 0.92, direction: vec3(-0.4, -0.9, -0.35), castShadow: false },
  { id: "rim", kind: "directional", color: "#38bdf8", intensity: 0.4, direction: vec3(0.6, -0.3, 0.7) },
];

// ── 1. MATHEMATICS: FOURIER SERIES (3D HARMONICS + EPICYCLES) ───────────────

export function buildFourierSeriesScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("mathematics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;

  const jointMesh = createSphereMesh("epi-joint", 0.16, 8, 10, "#fbbf24");
  const penMesh = createSphereMesh("epi-pen", 0.22, 10, 12, "#22d3ee");
  const floorMesh = createCubeMesh("f-floor", 1.0, "#0f172a");

  const segments = buildSevenBeatSegments({
    domainId: "mathematics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Chuỗi Fourier hoạt động như thế nào?",
        subtitle: "Mọi tín hiệu tuần hoàn đều phân tích thành sóng sin",
        equationLines: ["f(x) = (4/π) Σ [sin((2m-1)x) / (2m-1)]", "Cộng các sóng hài bậc lẻ k = 1, 3, 5, 7..."],
        highlight: 0,
      },
      establish_context: {
        title: "Sóng cơ bản k = 1 (tần số gốc)",
        subtitle: "Một vòng tròn quay đơn lẻ tạo ra sóng hình sin thuần",
        equationLines: ["y₁(x) = (4/π) · sin(x)", "Biên độ lớn nhất và chu kỳ cơ bản T = 2π"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Cộng thêm các sóng hài bậc cao k = 3, 5",
        subtitle: "Các vòng tròn nhỏ quay nhanh gấp 3, 5 lần bán kính 1/k",
        equationLines: ["y₃(x) = (4/3π) · sin(3x)", "Đỉnh sóng dần dẹt phẳng, cạnh đứng dần dựng lên"],
        highlight: 1,
      },
      visualize_difficult_concept: {
        title: "Tổng hợp vector quay (Epicycles)",
        subtitle: "Mũi tên cuối cùng vẽ trực tiếp dạng sóng vuông theo thời gian",
        equationLines: ["R_k = 4 / (k·π), ω_k = k·ω₀", "Mỗi vòng nối tiếp đóng góp một thành phần tần số"],
        highlight: 0,
      },
      show_transformation: {
        title: "Hội tụ về Sóng vuông (Square Wave)",
        subtitle: "Khi số bậc N tăng, sai số bình phương trung bình giảm về 0",
        equationLines: ["N = 1 → 2 → 4 → 6 sóng hài lẻ", "Xuất hiện hiện tượng Gibbs (~9%) gần điểm gián đoạn"],
        highlight: 1,
      },
      explain_result: {
        title: "Ý nghĩa trong xử lý tín hiệu & vật lý",
        subtitle: "Chuyển từ miền thời gian sang miền tần số",
        equationLines: ["Biên độ giảm theo tỉ lệ 1/k với k lẻ", "Nền tảng nén âm thanh MP3, ảnh JPEG & phân tích phổ"],
        highlight: 0,
      },
      summarize_insight: {
        title: "Tổng kết Chuỗi Fourier",
        subtitle: "Tổng các dao động điều hòa đơn giản tái tạo sóng phức tạp",
        equationLines: ["f_N(x) = (4/π) Σ_{m=1..N} sin((2m-1)x)/(2m-1)", "Công cụ giải tích trung tâm của Toán học & Kỹ thuật"],
        highlight: 0,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const phase = u * Math.PI * 6.0;
    const harmonicCount = u < 0.2 ? 1 : u < 0.45 ? 2 : u < 0.7 ? 4 : 6;
    const objects: M44Object3D[] = [
      {
        id: "f-floor",
        name: "Floor",
        parentId: null,
        mesh: floorMesh,
        transform: { position: vec3(0, -1.9, 0), rotationRad: vec3(0, 0, 0), scale: vec3(8.2, 0.12, 3.8) },
        material: { id: "mfl", fill: "#0f172a", ambient: 0.65, diffuse: 0.5, specular: 0.1 },
        visible: true,
      },
    ];

    // Left side: Rotating 3D epicycle chain at x=-2.1
    let cx = -2.1;
    let cy = 0.2;
    const cz = 0.5;
    const harmColors = ["#38bdf8", "#a855f7", "#f59e0b", "#10b981", "#f43f5e", "#eab308"];
    for (let m = 0; m < harmonicCount; m++) {
      const k = 2 * m + 1;
      const r = (4 / (Math.PI * k)) * 1.15;
      const nx = cx + r * Math.cos(k * phase);
      const ny = cy + r * Math.sin(k * phase);
      objects.push(
        {
          id: `epi-arm-${m}`,
          name: `Harmonic k=${k}`,
          parentId: null,
          mesh: createTubeBetween(`ea-${m}`, vec3(cx, cy, cz), vec3(nx, ny, cz), 0.06, 6, harmColors[m % harmColors.length]!),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: `mea-${m}`, fill: harmColors[m % harmColors.length]!, ambient: 0.75, diffuse: 0.85, specular: 0.4 },
          visible: true,
        },
        {
          id: `epi-joint-${m}`,
          name: "Joint",
          parentId: null,
          mesh: jointMesh,
          transform: { position: vec3(cx, cy, cz), rotationRad: vec3(0, 0, 0), scale: vec3(0.8, 0.8, 0.8) },
          material: { id: "mj", fill: "#fbbf24", ambient: 0.8, diffuse: 0.8, specular: 0.4 },
          visible: true,
        }
      );
      cx = nx;
      cy = ny;
    }

    // Pen tip connecting epicycle sum to synthesized waveform on right
    const waveStartX = -0.3;
    const waveLen = 3.9;
    objects.push(
      {
        id: "epi-pen",
        name: "Synthesizer Tip",
        parentId: null,
        mesh: penMesh,
        transform: { position: vec3(cx, cy, cz), rotationRad: vec3(0, phase, 0), scale: vec3(1, 1, 1) },
        material: { id: "mpen", fill: "#22d3ee", ambient: 0.85, diffuse: 0.9, specular: 0.6 },
        visible: true,
      },
      {
        id: "bridge-line",
        name: "Projection Link",
        parentId: null,
        mesh: createTubeBetween("bline", vec3(cx, cy, cz), vec3(waveStartX, cy, cz), 0.04, 5, "#94a3b8"),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mbl", fill: "#94a3b8", ambient: 0.7, diffuse: 0.7, specular: 0.2 },
        visible: true,
      }
    );

    // Synthesized 3D square-wave partial sum curve
    const evalFourier = (theta: number, N: number) => {
      let s = 0;
      for (let m = 0; m < N; m++) {
        const k = 2 * m + 1;
        s += (4 / (Math.PI * k)) * Math.sin(k * theta);
      }
      return s;
    };
    const pts = 26;
    for (let i = 0; i < pts; i++) {
      const f0 = i / pts;
      const f1 = (i + 1) / pts;
      const th0 = phase - f0 * Math.PI * 2.2;
      const th1 = phase - f1 * Math.PI * 2.2;
      const y0 = 0.2 + evalFourier(th0, harmonicCount) * 1.15;
      const y1 = 0.2 + evalFourier(th1, harmonicCount) * 1.15;
      objects.push({
        id: `wave-seg-${i}`,
        name: "Fourier Wave",
        parentId: null,
        mesh: createTubeBetween(
          `ws-${i}`,
          vec3(waveStartX + f0 * waveLen, y0, cz),
          vec3(waveStartX + f1 * waveLen, y1, cz),
          0.075,
          6,
          "#22d3ee"
        ),
        transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mws", fill: "#22d3ee", ambient: 0.7, diffuse: 0.9, specular: 0.5 },
        visible: true,
      });
    }

    // Background separated harmonic ribbons (k=1, 3) at z=-1.0
    for (let m = 0; m < Math.min(2, harmonicCount); m++) {
      const k = 2 * m + 1;
      const zLayer = -0.7 - m * 0.7;
      for (let i = 0; i < 16; i++) {
        const f0 = i / 16;
        const f1 = (i + 1) / 16;
        const y0 = 0.2 + (4 / (Math.PI * k)) * Math.sin(k * (phase - f0 * Math.PI * 2.2)) * 1.15;
        const y1 = 0.2 + (4 / (Math.PI * k)) * Math.sin(k * (phase - f1 * Math.PI * 2.2)) * 1.15;
        objects.push({
          id: `comp-${m}-${i}`,
          name: `Harmonic ${k}`,
          parentId: null,
          mesh: createTubeBetween(
            `hc-${m}-${i}`,
            vec3(waveStartX + f0 * waveLen, y0, zLayer),
            vec3(waveStartX + f1 * waveLen, y1, zLayer),
            0.045,
            5,
            harmColors[m]!
          ),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: `mhc-${m}`, fill: harmColors[m]!, ambient: 0.6, diffuse: 0.75, specular: 0.2 },
          visible: true,
        });
      }
    }

    const camAz = 0.3 * Math.sin(u * Math.PI * 2);
    const scene3D: M44Scene3D = {
      id: "fourier-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * 9.8, 1.9, Math.cos(camAz) * 9.8),
        target: vec3(0.4, 0.0, 0.0),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 60,
      },
      lights: M6_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    const currentSum = evalFourier(phase, harmonicCount);
    return {
      scene3D,
      vals: {
        harmonicCount,
        phase: Number(phase.toFixed(4)),
        partialSum: Number(currentSum.toFixed(4)),
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "Fourier 3D Frame",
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
      name: "Fourier 3D",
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
      name: "Progress",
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
    seed: opts.seed ?? 6001,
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
    lights: M6_3D_LIGHTS,
    nodes,
    tracks: [
      { id: "prog", targetId: "hud-progress", property: "drawProgress", keyframes: [{ tSec: 0, value: 0 }, { tSec: dur, value: 1, easing: "linear" }] },
    ],
    effects: [{ id: "vig", kind: "vignette", intensity: 0.16 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "mathematics",
      conceptId: "fourier_series",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Tổng riêng chuỗi Fourier cho sóng vuông chuẩn hóa biên độ 1 với N=1..6 sóng hài lẻ.",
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
      const cur = buildScene3DAt(tSec);
      return { ...base, scene3D: cur.scene3D, scientificValues: cur.vals };
    },
  };
}

// ── 2. PHYSICS: ELECTROMAGNETIC INDUCTION (FARADAY & LENZ 3D) ───────────────

export function buildElectromagneticInductionScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("physics");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;

  const turnsN = Number(opts.model.parameters.turnsN ?? 10);
  const phiMax = Number(opts.model.parameters.phiMax ?? 0.5);
  const omega = Number(opts.model.parameters.omega ?? Math.PI);

  const northMesh = createCubeMesh("mag-n", 1.0, "#ef4444");
  const southMesh = createCubeMesh("mag-s", 1.0, "#3b82f6");
  const barMesh = createCubeMesh("em-bar", 1.0, "#f59e0b");
  const emfBarMesh = createCubeMesh("emf-bar", 1.0, "#10b981");
  const electronMesh = createSphereMesh("e-charge", 0.14, 8, 10, "#fde047");
  const basePlate = createCubeMesh("em-base", 1.0, "#1e293b");

  const segments = buildSevenBeatSegments({
    domainId: "physics",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Cảm ứng điện từ sinh ra dòng điện ra sao?",
        subtitle: "Từ trường biến thiên tạo ra suất điện động (Faraday 1831)",
        equationLines: ["ε = -N · (dΦ_B / dt)", `Cuộn dây N = ${turnsN} vòng · Φ_max = ${phiMax} Wb`],
        highlight: 0,
      },
      establish_context: {
        title: "Nam châm vĩnh cửu & Cuộn dây đồng N vòng",
        subtitle: "Khi nam châm đứng yên, từ thông Φ_B không đổi ⇒ ε = 0",
        equationLines: ["Φ_B = B · S · cos(θ)", "Không có sự biến thiên từ thông thì không có dòng cảm ứng"],
        highlight: 1,
      },
      reveal_mechanism: {
        title: "Đưa nam châm chuyển động xuyên qua cuộn dây",
        subtitle: "Từ thông Φ_B(t) tăng/giảm liên tục tạo suất điện động ε(t)",
        equationLines: ["Φ_B(t) = Φ_max · cos(ωt)", "dΦ_B/dt đạt cực đại khi nam châm chuyển động nhanh nhất"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Định luật Lenz: Dấu trừ trong công thức Faraday",
        subtitle: "Dòng điện cảm ứng luôn chống lại sự biến thiên từ thông",
        equationLines: ["ε = -N · dΦ_B / dt", "Nam châm lại gần ⇒ cuộn dây tạo từ trường đẩy ngược lại"],
        highlight: 0,
      },
      show_transformation: {
        title: "Đảo chiều dòng điện khi nam châm rút ra",
        subtitle: "Cột vàng Φ_B lệch pha π/2 so với cột xanh suất điện động ε",
        equationLines: ["ε(t) = N · Φ_max · ω · sin(ωt)", "Cơ năng chuyển động → Điện năng xoay chiều"],
        highlight: 0,
      },
      explain_result: {
        title: "Giả định mô hình lý tưởng",
        subtitle: "Bỏ qua điện cảm tự cảm và tổn hao nhiệt trên dây dẫn",
        equationLines: ["Mô hình minh họa nguyên lý cốt lõi của máy phát điện", "Định luật bảo toàn năng lượng vẫn hoàn toàn được thỏa mãn"],
        highlight: 1,
      },
      summarize_insight: {
        title: "Tổng kết Cảm ứng điện từ",
        subtitle: "Biến thiên từ thông → Suất điện động → Dòng điện cảm ứng",
        equationLines: ["ε = -N · dΦ_B / dt (Faraday–Lenz)", "Nền tảng của máy phát điện, máy biến áp & lưới điện"],
        highlight: 0,
      },
    },
  });

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const simT = u * 6.0;
    const phi = phiMax * Math.cos(omega * simT);
    const dPhiDt = -phiMax * omega * Math.sin(omega * simT);
    const emf = -turnsN * dPhiDt;
    const emfMax = turnsN * phiMax * omega;

    const objects: M44Object3D[] = [
      {
        id: "em-base",
        name: "Lab Bench",
        parentId: null,
        mesh: basePlate,
        transform: { position: vec3(0, -1.8, 0), rotationRad: vec3(0, 0, 0), scale: vec3(8.0, 0.14, 3.6) },
        material: { id: "meb", fill: "#1e293b", ambient: 0.6, diffuse: 0.6, specular: 0.1 },
        visible: true,
      },
    ];

    // Copper solenoid coil (6 loops) centered at x = +1.0
    const coilR = 1.05;
    for (let loop = 0; loop < 6; loop++) {
      const lx = -0.1 + loop * 0.44;
      const segs = 12;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        objects.push({
          id: `coil-${loop}-${s}`,
          name: "Copper Winding",
          parentId: null,
          mesh: createTubeBetween(
            `cw-${loop}-${s}`,
            vec3(lx, Math.sin(a0) * coilR, Math.cos(a0) * coilR),
            vec3(lx, Math.sin(a1) * coilR, Math.cos(a1) * coilR),
            0.065,
            5,
            "#d97706"
          ),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mcop", fill: "#d97706", ambient: 0.55, diffuse: 0.85, specular: 0.5 },
          visible: true,
        });
      }
    }

    // Oscillating bar magnet (North red, South blue) moving along x axis
    const magX = -1.6 + 1.9 * Math.cos(omega * simT);
    objects.push(
      {
        id: "mag-south",
        name: "Magnet S",
        parentId: null,
        mesh: southMesh,
        transform: { position: vec3(magX - 0.55, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1.1, 0.52, 0.52) },
        material: { id: "ms", fill: "#3b82f6", ambient: 0.55, diffuse: 0.85, specular: 0.4 },
        visible: true,
      },
      {
        id: "mag-north",
        name: "Magnet N",
        parentId: null,
        mesh: northMesh,
        transform: { position: vec3(magX + 0.55, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1.1, 0.52, 0.52) },
        material: { id: "mn", fill: "#ef4444", ambient: 0.55, diffuse: 0.85, specular: 0.4 },
        visible: true,
      }
    );

    // Induced current electrons orbiting along coil proportional to EMF sign
    for (let e = 0; e < 6; e++) {
      const ang = (e / 6) * Math.PI * 2 + Math.sin(omega * simT) * 2.5 + u * Math.PI * 4;
      objects.push({
        id: `elec-${e}`,
        name: "Induced Charge",
        parentId: null,
        mesh: electronMesh,
        transform: { position: vec3(0.1 + e * 0.36, Math.sin(ang) * (coilR + 0.14), Math.cos(ang) * (coilR + 0.14)), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mel", fill: emf >= 0 ? "#fde047" : "#38bdf8", ambient: 0.9, diffuse: 0.9, specular: 0.5 },
        visible: true,
      });
    }

    // Live 3D Flux Φ_B and Induced EMF ε gauge bars on right
    const phiH = Math.max(0.12, Math.abs(phi / phiMax) * 1.8);
    const emfH = Math.max(0.12, Math.abs(emf / emfMax) * 1.8);
    objects.push(
      {
        id: "gauge-phi",
        name: "Magnetic Flux Φ",
        parentId: null,
        mesh: barMesh,
        transform: { position: vec3(3.0, -1.6 + phiH * 0.5, 0.7), rotationRad: vec3(0, 0, 0), scale: vec3(0.42, phiH, 0.42) },
        material: { id: "mgphi", fill: "#f59e0b", ambient: 0.65, diffuse: 0.85, specular: 0.3 },
        visible: true,
      },
      {
        id: "gauge-emf",
        name: "Induced EMF ε",
        parentId: null,
        mesh: emfBarMesh,
        transform: { position: vec3(3.6, -1.6 + emfH * 0.5, 0.7), rotationRad: vec3(0, 0, 0), scale: vec3(0.42, emfH, 0.42) },
        material: { id: "mgemf", fill: emf >= 0 ? "#10b981" : "#f43f5e", ambient: 0.65, diffuse: 0.85, specular: 0.3 },
        visible: true,
      }
    );

    const camAz = 0.28 * Math.sin(u * Math.PI * 2);
    const scene3D: M44Scene3D = {
      id: "em-induction-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * 9.8, 2.2, Math.cos(camAz) * 9.8),
        target: vec3(0.5, -0.1, 0),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 60,
      },
      lights: M6_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    return {
      scene3D,
      vals: {
        turnsN,
        phi: Number(phi.toFixed(4)),
        dPhiDt: Number(dPhiDt.toFixed(4)),
        emf: Number(emf.toFixed(4)),
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "EM 3D Frame",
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
      name: "EM Induction 3D",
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
      name: "Progress",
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
    seed: opts.seed ?? 6002,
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
    lights: M6_3D_LIGHTS,
    nodes,
    tracks: [
      { id: "prog", targetId: "hud-progress", property: "drawProgress", keyframes: [{ tSec: 0, value: 0 }, { tSec: dur, value: 1, easing: "linear" }] },
    ],
    effects: [{ id: "vig", kind: "vignette", intensity: 0.16 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "physics",
      conceptId: "electromagnetic_induction",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Mô hình lý tưởng Định luật Faraday ε = -N·dΦ_B/dt (bỏ qua tự cảm và điện trở dây).",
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
      const cur = buildScene3DAt(tSec);
      return { ...base, scene3D: cur.scene3D, scientificValues: cur.vals };
    },
  };
}

// ── 3. COMPUTER SCIENCE: HOW A NEURAL NETWORK LEARNS (3D BACKPROP) ──────────

export function buildNeuralLearningScene(opts: ExtraScientificSceneOptions): M44DynamicSceneSpec {
  const aspectRatio = opts.aspectRatio ?? "vertical_9x16";
  const { width, height } = dimensionsForAspectRatio(aspectRatio);
  const zones = computeSafeZones(width, height);
  const theme = getDomainTheme("computer_science");
  const dur = Math.max(15, opts.durationSec ?? 52);
  const fps = opts.fps ?? 30;
  const stage = zones.visualStage;

  const neuronIn = createSphereMesh("nn-in", 0.34, 10, 12, "#38bdf8");
  const neuronHid = createSphereMesh("nn-hid", 0.34, 10, 12, "#a855f7");
  const neuronOut = createSphereMesh("nn-out", 0.38, 10, 12, "#10b981");
  const pulseMesh = createSphereMesh("nn-pulse", 0.18, 8, 10, "#fde047");
  const lossBarMesh = createCubeMesh("nn-loss", 1.0, "#f43f5e");
  const floorMesh = createCubeMesh("nn-floor", 1.0, "#0f172a");

  const segments = buildSevenBeatSegments({
    domainId: "computer_science",
    durationSec: dur,
    titles: {
      introduce_question: {
        title: "Mạng nơ-ron học bằng cách nào?",
        subtitle: "Tối ưu hóa trọng số tự động qua dữ liệu và sai số",
        equationLines: ["Dự đoán ŷ = σ(w·x + b) · Mất mát L = ½(ŷ - y)²", "Mục tiêu: chỉnh trọng số w để sai số L giảm dần về 0"],
        highlight: 0,
      },
      establish_context: {
        title: "Kiến trúc 3 lớp: Đầu vào → Lớp ẩn → Đầu ra",
        subtitle: "Mỗi cạnh nối mang một trọng số w quyết định mức độ ảnh hưởng",
        equationLines: ["Trái (xanh dương): Dữ liệu đầu vào x", "Giữa (tím): Lớp ẩn trích xuất đặc trưng · Phải: Dự đoán ŷ"],
        highlight: 0,
      },
      reveal_mechanism: {
        title: "Bước 1 — Lan truyền xuôi (Forward Pass)",
        subtitle: "Tín hiệu nhân trọng số và đi qua hàm kích hoạt tới đầu ra",
        equationLines: ["z = Σ w_i · x_i + b → a = σ(z)", "So sánh dự đoán ŷ với đáp án thật y để đo sai số L"],
        highlight: 0,
      },
      visualize_difficult_concept: {
        title: "Bước 2 — Lan truyền ngược (Backpropagation)",
        subtitle: "Áp dụng quy tắc dây chuyền tính đạo hàm ∂L/∂w ngược từ cuối về đầu",
        equationLines: ["∂L/∂w = (ŷ - y) · ŷ(1 - ŷ) · x", "Tín hiệu đỏ truyền ngược báo cho từng trọng số cần tăng hay giảm"],
        highlight: 0,
      },
      show_transformation: {
        title: "Bước 3 — Cập nhật Gradient Descent qua nhiều Epoch",
        subtitle: "Cột sai số Loss (đỏ) hạ thấp dần sau mỗi vòng lặp huấn luyện",
        equationLines: ["w_mới = w_cũ - η · (∂L/∂w) với tốc độ học η = 0.35", "Dự đoán ŷ hội tụ sát giá trị mục tiêu y = 0.90"],
        highlight: 0,
      },
      explain_result: {
        title: "Giới hạn mô hình giáo khoa",
        subtitle: "Mạng minh họa nhỏ gọn giúp thấy rõ cơ chế đạo hàm ngược",
        equationLines: ["Thực tế mạng sâu có hàng triệu đến hàng tỷ tham số", "Nhưng lõi toán học vẫn là Forward → Loss → Backprop → Update"],
        highlight: 1,
      },
      summarize_insight: {
        title: "Tổng kết Cách Mạng Nơ-ron Học",
        subtitle: "Vòng lặp 4 bước: Dự đoán → Đo lỗi → Đạo hàm ngược → Cập nhật",
        equationLines: ["w ← w - η · ∇_w L", "Cơ chế nền tảng của Deep Learning & Trí tuệ Nhân tạo hiện đại"],
        highlight: 0,
      },
    },
  });

  // Precompute deterministic training trajectory across 12 epochs
  const lr = Number(opts.model.parameters.lr ?? 0.35);
  const targetY = Number(opts.model.parameters.targetY ?? 0.9);
  const trajectory: Array<{ epoch: number; w: number; yHat: number; loss: number }> = [];
  let wCur = Number(opts.model.parameters.initW ?? 0.15);
  for (let ep = 0; ep < 12; ep++) {
    const yHat = 1 / (1 + Math.exp(-wCur));
    const err = yHat - targetY;
    const loss = 0.5 * err * err;
    trajectory.push({ epoch: ep, w: wCur, yHat, loss });
    wCur -= lr * err * yHat * (1 - yHat);
  }
  const maxLoss = trajectory[0]!.loss;

  const inNodes = [vec3(-2.6, 0.9, 0), vec3(-2.6, -0.7, 0)];
  const hidNodes = [vec3(-0.3, 1.3, 0.2), vec3(-0.3, 0.1, -0.2), vec3(-0.3, -1.1, 0.2)];
  const outNodes = [vec3(2.0, 0.1, 0)];

  const buildScene3DAt = (tSec: number): { scene3D: M44Scene3D; vals: Record<string, number | string> } => {
    const u = Math.max(0, Math.min(1, tSec / dur));
    const epIdx = Math.min(trajectory.length - 1, Math.floor(u * trajectory.length));
    const curState = trajectory[epIdx]!;
    const cyclePhase = (u * 6.0) % 1; // 0..0.5 forward pulse, 0.5..1.0 backward error pulse
    const isBackprop = cyclePhase >= 0.5;
    const pulseT = isBackprop ? (cyclePhase - 0.5) * 2 : cyclePhase * 2;

    const objects: M44Object3D[] = [
      {
        id: "nn-floor",
        name: "Stage Floor",
        parentId: null,
        mesh: floorMesh,
        transform: { position: vec3(0, -1.9, 0), rotationRad: vec3(0, 0, 0), scale: vec3(8.4, 0.12, 3.6) },
        material: { id: "mnf", fill: "#0f172a", ambient: 0.65, diffuse: 0.5, specular: 0.1 },
        visible: true,
      },
    ];

    // Neurons
    inNodes.forEach((p, i) =>
      objects.push({
        id: `in-${i}`,
        name: "Input Neuron",
        parentId: null,
        mesh: neuronIn,
        transform: { position: p, rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "min", fill: "#38bdf8", ambient: 0.6, diffuse: 0.85, specular: 0.5 },
        visible: true,
      })
    );
    hidNodes.forEach((p, i) =>
      objects.push({
        id: `hid-${i}`,
        name: "Hidden Neuron",
        parentId: null,
        mesh: neuronHid,
        transform: { position: p, rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mhid", fill: "#a855f7", ambient: 0.6, diffuse: 0.85, specular: 0.5 },
        visible: true,
      })
    );
    outNodes.forEach((p, i) =>
      objects.push({
        id: `out-${i}`,
        name: "Output Neuron",
        parentId: null,
        mesh: neuronOut,
        transform: { position: p, rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mout", fill: "#10b981", ambient: 0.6, diffuse: 0.9, specular: 0.6 },
        visible: true,
      })
    );

    // Weighted edges (thickness adapts with training epoch)
    const edgeThick = 0.04 + 0.035 * (epIdx / Math.max(1, trajectory.length - 1));
    let eid = 0;
    for (const a of inNodes) {
      for (const b of hidNodes) {
        objects.push({
          id: `e-ih-${eid++}`,
          name: "Weight Edge",
          parentId: null,
          mesh: createTubeBetween(`eih-${eid}`, a, b, edgeThick, 5, isBackprop ? "#fb7185" : "#64748b"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mew", fill: isBackprop ? "#fb7185" : "#64748b", ambient: 0.6, diffuse: 0.8, specular: 0.3 },
          visible: true,
        });
      }
    }
    for (const a of hidNodes) {
      for (const b of outNodes) {
        objects.push({
          id: `e-ho-${eid++}`,
          name: "Weight Edge",
          parentId: null,
          mesh: createTubeBetween(`eho-${eid}`, a, b, edgeThick, 5, isBackprop ? "#f43f5e" : "#38bdf8"),
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "mew2", fill: isBackprop ? "#f43f5e" : "#38bdf8", ambient: 0.6, diffuse: 0.8, specular: 0.3 },
          visible: true,
        });
      }
    }

    // Animated signal / gradient pulses moving forward (gold) or backward (crimson)
    const lerpV = (p0: ReturnType<typeof vec3>, p1: ReturnType<typeof vec3>, t: number) =>
      vec3(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, p0.z + (p1.z - p0.z) * t);
    const pulsePaths: Array<[ReturnType<typeof vec3>, ReturnType<typeof vec3>]> = isBackprop
      ? [
          [outNodes[0]!, hidNodes[0]!],
          [outNodes[0]!, hidNodes[2]!],
          [hidNodes[1]!, inNodes[0]!],
        ]
      : [
          [inNodes[0]!, hidNodes[0]!],
          [inNodes[1]!, hidNodes[2]!],
          [hidNodes[1]!, outNodes[0]!],
        ];
    pulsePaths.forEach(([p0, p1], idx) => {
      objects.push({
        id: `pulse-${idx}`,
        name: isBackprop ? "Gradient Pulse" : "Forward Pulse",
        parentId: null,
        mesh: pulseMesh,
        transform: { position: lerpV(p0, p1, pulseT), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
        material: { id: "mpul", fill: isBackprop ? "#f43f5e" : "#fde047", ambient: 0.9, diffuse: 0.9, specular: 0.5 },
        visible: true,
      });
    });

    // Descending MSE Loss 3D bar on right
    const lossH = Math.max(0.16, (curState.loss / maxLoss) * 2.5);
    objects.push({
      id: "loss-bar",
      name: "MSE Loss",
      parentId: null,
      mesh: lossBarMesh,
      transform: { position: vec3(3.35, -1.7 + lossH * 0.5, 0.5), rotationRad: vec3(0, 0, 0), scale: vec3(0.55, lossH, 0.55) },
      material: { id: "mloss", fill: "#f43f5e", ambient: 0.7, diffuse: 0.85, specular: 0.3 },
      visible: true,
    });

    const camAz = 0.25 * Math.sin(u * Math.PI * 2);
    const scene3D: M44Scene3D = {
      id: "neural-learning-3d",
      viewport: { x: stage.x + 12, y: stage.y + 12, w: stage.w - 24, h: stage.h - 24 },
      camera: {
        projection: "perspective",
        position: vec3(Math.sin(camAz) * 9.8, 1.8, Math.cos(camAz) * 9.8),
        target: vec3(0.2, 0.0, 0),
        up: vec3(0, 1, 0),
        fovDeg: 44,
        near: 0.5,
        far: 60,
      },
      lights: M6_3D_LIGHTS,
      objects,
      enableShadows: false,
    };

    return {
      scene3D,
      vals: {
        epoch: curState.epoch,
        weight: Number(curState.w.toFixed(4)),
        yHat: Number(curState.yHat.toFixed(4)),
        loss: Number(curState.loss.toFixed(5)),
        phase: isBackprop ? "backpropagation" : "forward_pass",
      },
    };
  };

  const init3D = buildScene3DAt(0);
  const nodes: M44SceneNode[] = [
    {
      id: "stage-panel",
      name: "NN 3D Frame",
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
      name: "Neural Learning 3D",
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
      name: "Progress",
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
    seed: opts.seed ?? 6003,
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
    lights: M6_3D_LIGHTS,
    nodes,
    tracks: [
      { id: "prog", targetId: "hud-progress", property: "drawProgress", keyframes: [{ tSec: 0, value: 0 }, { tSec: dur, value: 1, easing: "linear" }] },
    ],
    effects: [{ id: "vig", kind: "vignette", intensity: 0.16 }],
    segments,
    audioRefs: [],
    scientificBinding: {
      domainId: "computer_science",
      conceptId: "neural_learning",
      modelTitle: opts.model.title,
      assumptions: [...opts.model.assumptions],
      simplificationDisclaimer: "Minh họa mạng nơ-ron nhỏ gọn với lan truyền ngược + Gradient Descent xác định qua 12 epoch.",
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
      const cur = buildScene3DAt(tSec);
      return { ...base, scene3D: cur.scene3D, scientificValues: cur.vals };
    },
  };
}
