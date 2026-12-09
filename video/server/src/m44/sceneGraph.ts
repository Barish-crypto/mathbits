/**
 * M4.4 Phase B — Universal Scene Graph, Keyframe Interpolation, Easing & Evaluator.
 *
 * Strictly typed, deterministic scene evaluation:
 * given the exact same M44SceneGraph and timestamp tSec, evaluateSceneAt()
 * always produces identical node transforms, opacities, drawProgress, and camera state.
 */
import type {
  M44AnimationTrack,
  M44Camera2D,
  M44EasingName,
  M44EvaluatedNode,
  M44EvaluatedScene,
  M44Keyframe,
  M44SceneGraph,
  M44SceneNode,
  M44ValidationIssue,
  M44ValidationResult,
  M44Vec2,
} from "./types.js";

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function applyEasing(name: M44EasingName = "linear", rawT: number): number {
  const t = clamp01(rawT);
  switch (name) {
    case "easeInQuad":
      return t * t;
    case "easeOutQuad":
      return 1 - (1 - t) * (1 - t);
    case "easeInOutQuad":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "easeInCubic":
      return t * t * t;
    case "easeOutCubic":
      return 1 - Math.pow(1 - t, 3);
    case "easeInOutCubic":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case "easeOutBack": {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    case "springSmooth": {
      // Critically damped smooth spring approximation reaching 1 at t=1
      return 1 - Math.exp(-6 * t) * Math.cos(Math.PI * 1.5 * t) * (1 - t);
    }
    case "linear":
    default:
      return t;
  }
}

export function sampleTrack(keyframes: M44Keyframe[], tSec: number): number | undefined {
  if (!keyframes.length) return undefined;
  const first = keyframes[0]!;
  if (keyframes.length === 1 || tSec <= first.tSec) return first.value;
  const last = keyframes[keyframes.length - 1]!;
  if (tSec >= last.tSec) return last.value;

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i]!;
    const b = keyframes[i + 1]!;
    if (tSec >= a.tSec && tSec <= b.tSec) {
      const span = b.tSec - a.tSec;
      if (span <= 1e-9) return b.value;
      const u = (tSec - a.tSec) / span;
      const e = applyEasing(b.easing ?? a.easing ?? "linear", u);
      return a.value + (b.value - a.value) * e;
    }
  }
  return last.value;
}

export function samplePolylineAt(points: M44Vec2[], progress01: number): M44Vec2 {
  if (!points.length) return { x: 0, y: 0 };
  if (points.length === 1) return points[0]!;
  const p = clamp01(progress01);
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1]!.x - points[i]!.x, points[i + 1]!.y - points[i]!.y);
    segLengths.push(len);
    total += len;
  }
  if (total <= 1e-9) return points[0]!;
  const target = p * total;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i]!;
    if (acc + len >= target || i === segLengths.length - 1) {
      const localU = len > 1e-9 ? clamp01((target - acc) / len) : 0;
      const a = points[i]!;
      const b = points[i + 1]!;
      return {
        x: a.x + (b.x - a.x) * localU,
        y: a.y + (b.y - a.y) * localU,
      };
    }
    acc += len;
  }
  return points[points.length - 1]!;
}

/**
 * Validate typed M44SceneGraph invariants:
 * - Positive dimensions, fps, duration
 * - Unique node IDs, valid parent references, zero cycles
 * - Valid keyframe ordering & finite numbers
 * - Scientific binding present
 */
export function validateSceneGraph(scene: M44SceneGraph): M44ValidationResult {
  const issues: M44ValidationIssue[] = [];

  if (!scene.sceneId?.trim()) {
    issues.push({ severity: "error", code: "SG_ID", message: "sceneId must be non-empty" });
  }
  if (!(scene.width > 0 && scene.height > 0)) {
    issues.push({ severity: "error", code: "SG_DIMS", message: `Invalid canvas dimensions ${scene.width}x${scene.height}` });
  }
  if (!(scene.durationSec > 0 && Number.isFinite(scene.durationSec))) {
    issues.push({ severity: "error", code: "SG_DUR", message: `Invalid durationSec: ${scene.durationSec}` });
  }
  if (!(scene.fps >= 1 && scene.fps <= 120)) {
    issues.push({ severity: "error", code: "SG_FPS", message: `Invalid fps: ${scene.fps}` });
  }

  const nodeMap = new Map<string, M44SceneNode>();
  for (const n of scene.nodes) {
    if (!n.id?.trim()) {
      issues.push({ severity: "error", code: "SG_NODE_ID", message: "Node missing id" });
      continue;
    }
    if (nodeMap.has(n.id)) {
      issues.push({ severity: "error", code: "SG_DUP_ID", message: `Duplicate node id: ${n.id}`, nodeId: n.id });
    }
    nodeMap.set(n.id, n);
    if (!Number.isFinite(n.opacity) || n.opacity < 0 || n.opacity > 1) {
      issues.push({ severity: "error", code: "SG_OPACITY", message: `Node ${n.id} opacity out of [0,1]`, nodeId: n.id });
    }
    if (n.materialId && !scene.materials[n.materialId]) {
      issues.push({ severity: "warning", code: "SG_MAT_MISSING", message: `Node ${n.id} references missing material ${n.materialId}`, nodeId: n.id });
    }
  }

  // Parent checks + cycle detection
  for (const n of scene.nodes) {
    if (n.parentId !== null && !nodeMap.has(n.parentId)) {
      issues.push({
        severity: "error",
        code: "SG_PARENT_MISSING",
        message: `Node ${n.id} references missing parent ${n.parentId}`,
        nodeId: n.id,
      });
      continue;
    }
    const visited = new Set<string>([n.id]);
    let cur = n.parentId;
    while (cur) {
      if (visited.has(cur)) {
        issues.push({
          severity: "error",
          code: "SG_CYCLE",
          message: `Hierarchy cycle detected involving node ${n.id}`,
          nodeId: n.id,
        });
        break;
      }
      visited.add(cur);
      cur = nodeMap.get(cur)?.parentId ?? null;
    }
  }

  // Track validation
  for (const tr of scene.tracks) {
    if (tr.targetId !== "camera2D" && tr.targetId !== "camera3D" && !nodeMap.has(tr.targetId)) {
      issues.push({
        severity: "warning",
        code: "SG_TRACK_TARGET",
        message: `Track ${tr.id} targets unknown node ${tr.targetId}`,
      });
    }
    if (!tr.keyframes.length) {
      issues.push({ severity: "error", code: "SG_TRACK_EMPTY", message: `Track ${tr.id} has no keyframes` });
      continue;
    }
    for (let i = 0; i < tr.keyframes.length; i++) {
      const kf = tr.keyframes[i]!;
      if (!Number.isFinite(kf.tSec) || !Number.isFinite(kf.value)) {
        issues.push({ severity: "error", code: "SG_KF_NAN", message: `Track ${tr.id} has non-finite keyframe` });
      }
      if (i > 0 && kf.tSec < tr.keyframes[i - 1]!.tSec) {
        issues.push({
          severity: "error",
          code: "SG_KF_ORDER",
          message: `Track ${tr.id} keyframes not monotonic at index ${i}`,
        });
      }
    }
  }

  // Segment continuity
  if (scene.segments.length > 0) {
    for (let i = 0; i < scene.segments.length; i++) {
      const seg = scene.segments[i]!;
      if (!(seg.endSec > seg.startSec)) {
        issues.push({ severity: "error", code: "SG_SEG_SPAN", message: `Segment ${seg.segmentId} invalid span` });
      }
      if (i > 0 && Math.abs(seg.startSec - scene.segments[i - 1]!.endSec) > 0.05) {
        issues.push({
          severity: "warning",
          code: "SG_SEG_GAP",
          message: `Gap/overlap between segment ${scene.segments[i - 1]!.segmentId} and ${seg.segmentId}`,
        });
      }
    }
  }

  if (!scene.scientificBinding?.domainId || !scene.scientificBinding?.conceptId) {
    issues.push({ severity: "error", code: "SG_SCI_BINDING", message: "Scene must declare scientificBinding" });
  }

  return {
    ok: !issues.some((i) => i.severity === "error"),
    issues,
  };
}

/**
 * Evaluate the complete Scene Graph at timestamp `tSec` deterministically.
 * Resolves parent-child transforms, animation tracks, path following, camera, and segment transitions.
 */
export function evaluateSceneAt(scene: M44SceneGraph, rawTSec: number): M44EvaluatedScene {
  const tSec = Math.max(0, Math.min(scene.durationSec, Number.isFinite(rawTSec) ? rawTSec : 0));

  // Index tracks by targetId
  const trackMap = new Map<string, M44AnimationTrack[]>();
  for (const tr of scene.tracks) {
    const arr = trackMap.get(tr.targetId) ?? [];
    arr.push(tr);
    trackMap.set(tr.targetId, arr);
  }

  // Evaluate 2D camera
  const camTracks = trackMap.get("camera2D") ?? [];
  const camera2D: M44Camera2D = { ...scene.camera2D };
  for (const tr of camTracks) {
    const val = sampleTrack(tr.keyframes, tSec);
    if (val === undefined) continue;
    if (tr.property === "cameraX" || tr.property === "x") camera2D.x = val;
    else if (tr.property === "cameraY" || tr.property === "y") camera2D.y = val;
    else if (tr.property === "cameraZoom" || tr.property === "scale") camera2D.zoom = Math.max(0.25, val);
    else if (tr.property === "rotationDeg") camera2D.rotationDeg = val;
  }

  // Active segment & transition alpha
  let activeSegment = scene.segments[0] ?? null;
  for (const seg of scene.segments) {
    if (tSec >= seg.startSec && tSec <= seg.endSec) {
      activeSegment = seg;
      break;
    }
  }
  let transitionAlpha = 1;
  if (activeSegment) {
    if (activeSegment.transitionIn.kind === "fade" && activeSegment.transitionIn.durationSec > 0) {
      const local = tSec - activeSegment.startSec;
      if (local < activeSegment.transitionIn.durationSec) {
        transitionAlpha = Math.min(transitionAlpha, clamp01(local / activeSegment.transitionIn.durationSec));
      }
    }
    if (activeSegment.transitionOut.kind === "fade" && activeSegment.transitionOut.durationSec > 0) {
      const remain = activeSegment.endSec - tSec;
      if (remain < activeSegment.transitionOut.durationSec) {
        transitionAlpha = Math.min(transitionAlpha, clamp01(remain / activeSegment.transitionOut.durationSec));
      }
    }
  }

  // Local evaluation of each node
  const nodeById = new Map<string, M44SceneNode>();
  for (const n of scene.nodes) nodeById.set(n.id, n);

  interface LocalEval {
    x: number;
    y: number;
    rotationDeg: number;
    scaleX: number;
    scaleY: number;
    opacity: number;
    visible: boolean;
    drawProgress: number;
    highlight: number;
    pathProgress: number;
  }

  const localMap = new Map<string, LocalEval>();
  for (const n of scene.nodes) {
    const loc: LocalEval = {
      x: n.transform.x,
      y: n.transform.y,
      rotationDeg: n.transform.rotationDeg,
      scaleX: n.transform.scaleX,
      scaleY: n.transform.scaleY,
      opacity: n.opacity,
      visible: n.visible,
      drawProgress: n.primitive?.drawProgress ?? 1,
      highlight: n.primitive?.highlight ?? 0,
      pathProgress: 0,
    };
    if (n.activeWindow) {
      const [s, e] = n.activeWindow;
      if (tSec < s || tSec > e) {
        loc.visible = false;
        loc.opacity = 0;
      }
    }
    const tracks = trackMap.get(n.id) ?? [];
    for (const tr of tracks) {
      const v = sampleTrack(tr.keyframes, tSec);
      if (v === undefined) continue;
      switch (tr.property) {
        case "x":
          loc.x = v;
          break;
        case "y":
          loc.y = v;
          break;
        case "rotationDeg":
          loc.rotationDeg = v;
          break;
        case "scaleX":
          loc.scaleX = v;
          break;
        case "scaleY":
          loc.scaleY = v;
          break;
        case "scale":
          loc.scaleX = v;
          loc.scaleY = v;
          break;
        case "opacity":
          loc.opacity = clamp01(v);
          break;
        case "drawProgress":
          loc.drawProgress = clamp01(v);
          break;
        case "highlight":
          loc.highlight = clamp01(v);
          break;
        case "pathProgress":
          loc.pathProgress = clamp01(v);
          if (n.primitive?.followPath?.length) {
            const pt = samplePolylineAt(n.primitive.followPath, loc.pathProgress);
            loc.x = pt.x;
            loc.y = pt.y;
          }
          break;
      }
    }
    localMap.set(n.id, loc);
  }

  // Hierarchical world transform resolution (memoized)
  const worldCache = new Map<string, M44EvaluatedNode>();
  const resolveWorld = (nodeId: string, depthGuard = 0): M44EvaluatedNode => {
    const cached = worldCache.get(nodeId);
    if (cached) return cached;
    const node = nodeById.get(nodeId)!;
    const loc = localMap.get(nodeId)!;

    if (!node.parentId || !nodeById.has(node.parentId) || depthGuard > 32) {
      const res: M44EvaluatedNode = {
        node,
        worldX: loc.x,
        worldY: loc.y,
        worldRotationDeg: loc.rotationDeg,
        worldScaleX: loc.scaleX,
        worldScaleY: loc.scaleY,
        effectiveOpacity: clamp01(loc.opacity),
        effectiveVisible: loc.visible && loc.opacity > 0.001,
        drawProgress: loc.drawProgress,
        highlight: loc.highlight,
        pathProgress: loc.pathProgress,
        material: node.materialId ? scene.materials[node.materialId] : undefined,
      };
      worldCache.set(nodeId, res);
      return res;
    }

    const parent = resolveWorld(node.parentId, depthGuard + 1);
    const rad = (parent.worldRotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx = loc.x * parent.worldScaleX;
    const sy = loc.y * parent.worldScaleY;
    const worldX = parent.worldX + sx * cos - sy * sin;
    const worldY = parent.worldY + sx * sin + sy * cos;

    const res: M44EvaluatedNode = {
      node,
      worldX,
      worldY,
      worldRotationDeg: parent.worldRotationDeg + loc.rotationDeg,
      worldScaleX: parent.worldScaleX * loc.scaleX,
      worldScaleY: parent.worldScaleY * loc.scaleY,
      effectiveOpacity: clamp01(parent.effectiveOpacity * loc.opacity),
      effectiveVisible: parent.effectiveVisible && loc.visible && parent.effectiveOpacity * loc.opacity > 0.001,
      drawProgress: loc.drawProgress,
      highlight: loc.highlight,
      pathProgress: loc.pathProgress,
      material: node.materialId ? scene.materials[node.materialId] : undefined,
    };
    worldCache.set(nodeId, res);
    return res;
  };

  const evaluatedNodes = scene.nodes
    .map((n) => resolveWorld(n.id))
    .sort((a, b) => a.node.layer - b.node.layer || a.node.depth - b.node.depth);

  return {
    sceneId: scene.sceneId,
    tSec,
    width: scene.width,
    height: scene.height,
    backgroundTop: scene.backgroundTop,
    backgroundBottom: scene.backgroundBottom,
    camera2D,
    nodes: evaluatedNodes,
    activeSegment,
    transitionAlpha,
    scene3D: scene.scene3D,
    scientificValues: {},
  };
}
