/**
 * Five-layer MathBits stack — interactive learning and TikTok export share these contracts.
 *
 * 1. Algorithm Engine  — real execution, step events
 * 2. Simulation Engine — motion / interaction over time (state = f(t))
 * 3. Rendering Engine  — lavfi 2D boards today; Three.js/WebGL/WebGPU later for web preview
 * 4. Virtual Camera    — cinematic 2D + VP 3D cameras
 * 5. Learning + Export — teacher/knowledge UI and free-produce MP4
 */
export type EngineLayer =
  | "algorithm"
  | "simulation"
  | "rendering"
  | "virtual_camera"
  | "learning_export";

export interface LayerManifest {
  version: "layers-1.0.0";
  layers: Record<
    EngineLayer,
    {
      status: "live" | "partial" | "planned";
      module: string;
      notes: string[];
    }
  >;
}

export function layerManifest(): LayerManifest {
  return {
    version: "layers-1.0.0",
    layers: {
      algorithm: {
        status: "live",
        module: "server/src/layers/algorithmEngine",
        notes: ["bubble_sort + binary_search deterministic engines", "no LLM-invented states"],
      },
      simulation: {
        status: "live",
        module: "server/src/layers/simulationEngine",
        notes: [
          "Computational discrete sims for every AlgorithmVizKind (hash_map, sorting, …)",
          "vizFrameAt(t) board motion",
          "Scientific/physics kernel still separate (inventory E)",
        ],
      },
      rendering: {
        status: "partial",
        module: "server/src/layers/renderingEngine",
        notes: ["FFmpeg lavfi algorithm boards + CPU true-3D plates", "Three.js/WebGL planned for web preview"],
      },
      virtual_camera: {
        status: "live",
        module: "server/src/layers/virtualCamera",
        notes: ["direction/virtualCamera (2D)", "virtualProduction/cinemaCamera (3D)"],
      },
      learning_export: {
        status: "partial",
        module: "server/src/layers/learningExport",
        notes: ["knowledge + teacher interactive", "free-produce TikTok export", "shared AlgorithmExecutionResult"],
      },
    },
  };
}
