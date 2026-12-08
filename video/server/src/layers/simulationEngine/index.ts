/**
 * Layer 2 — Simulation Engine: motion / interaction over time.
 * Computational discrete sims are live; physics/scientific kernels remain separate.
 */
export {
  runSimulation,
  simulateHashMap,
  hashKey,
  listSimulationIds,
  type SimFrame,
  type SimKind,
  type SimBucket,
  type SimulationResult,
} from "./sims.js";

export {
  vizFrameAt,
  lerpVizFrame,
  expandMotionFrames,
  denseFramesForKind,
  sliceStepsForShot,
  type VizFrame,
  type AlgorithmTimeline,
} from "../../direction/algorithmViz.js";
