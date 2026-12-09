# M7.1 — Visual Representation Recommendation Report

**Date:** 2026-12-10  
**Implementation:** `recommendVisualRepresentations()` in `C:/Project/video/server/src/m71/analysisEngines.ts`

## 1. Supported Representation Taxonomy (All 16 Types)
`TEXT_EXPLANATION`, `MATHEMATICAL_EQUATIONS`, `GRAPHS`, `CHARTS`, `DIAGRAM_2D`, `SCENE_3D`, `PHYSICAL_SIMULATION`, `CHEMICAL_STRUCTURES`, `BIOLOGICAL_PROCESSES`, `TIMELINE`, `FLOWCHART`, `NETWORK_GRAPH`, `ALGORITHM_ANIMATION`, `INTERACTIVE_VISUALIZATION`, `COMPARATIVE_VISUALIZATION`, `GEOGRAPHIC_MAP`.

Each recommendation specifies `representation_type`, `concepts_represented`, `educational_purpose`, `required_input_data`, `capability_requirement`, `complexity`, `scientific_constraints`, `support_status`, and `m4_renderer_note`.

## 2. Strict Grounding in Real M4.2 & M4.4 Capabilities
- `recommendVisualRepresentations()` queries live M4.2 `domainCapabilityMatrix()` on every call.
- **Never fabricates `IMPLEMENTED`:**
  - Because M4.2 `mathematicsPlugin`, `physicsPlugin`, `chemistryPlugin`, `biologyPlugin`, and `computerSciencePlugin` honestly report `PARTIAL` capability (covering specific verified concepts rather than all subfields), their domain visual recommendations accurately report `PARTIAL` alongside `TEXT_EXPLANATION` (`IMPLEMENTED` for M4-supported domains).
  - For unsupported domains such as **Geography** (`"Geographic map of tectonic plate river basins"`) and **History**, `GEOGRAPHIC_MAP` and `TIMELINE` strictly report `UNSUPPORTED`, and even `TEXT_EXPLANATION` degrades to `PARTIAL` (script-only, no visual plugin) — ZERO representations are marked `IMPLEMENTED` (verified by unit test in `m71.test.ts`).
  - For **Interdisciplinary** topics, `COMPARATIVE_VISUALIZATION` honestly reports `PARTIAL` (M4.4 supports 2D split-panel diagrams, while automated cross-domain scientific verification awaits M7.2).
