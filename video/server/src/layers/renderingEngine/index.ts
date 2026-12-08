/**
 * Layer 3 — Rendering Engine.
 * Today: FFmpeg lavfi algorithm boards + CPU true-3D.
 * Planned: Three.js / WebGL / WebGPU for interactive web preview.
 */
export {
  renderArrayBarsPng,
  renderAlgorithmClipMp4,
  renderAlgorithmTimelineMp4,
  attachAlgorithmVisuals,
  buildArrayBarsLavfi,
  buildSearchBoardSvg,
} from "../../direction/algorithmViz.js";
export { buildCompositionGraph, explainProductionMode } from "../../direction/sceneComposer.js";
export { renderShotClip } from "../../direction/shotRenderer.js";
export { renderDirectedSequence } from "../../direction/sequenceRenderer.js";
export { renderTrue3dFrame } from "../../virtualProduction/renderTrue3d.js";
