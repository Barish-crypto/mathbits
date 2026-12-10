# M7.5 Existing Renderer & Pipeline Map

```
ExplanationPlan (M7.4) + TopicUnderstanding (M7.1) + M7.3 Scientific Constraints
       │
       ▼
M7.5 Autonomous Visual Director (server/src/m75/)
  ├─ Representation Intelligence (22 representations grounded in real runtime capabilities)
  ├─ Scene Composition + 10 Layout Patterns + 11-Beat Adaptive Shot Grammar
  ├─ 2D/3D Decision Engine (TRUE_3D_RENDER vs 2.5D_LAYERED vs 2D_RENDERED_3D_STYLE vs 2D)
  ├─ Camera Director (16 camera ops), Style/Lighting/Material/Color Director (10 styles)
  ├─ Motion & Temporal Direction (14 motion types + exact M4.3 timeline sync)
  ├─ Asset Intelligence (M4.4 AssetManager + M6.4 CAS SHA256)
  ├─ Resource-Aware Planning (M6.3 measureHostResources + logged downgrades)
  └─ 15-Dimension Visual Quality Evaluator (Scientific & Conceptual HARD GATE) + Bounded Refinement
       │
       ▼
Existing M4.4 Scene Graph + 2D Engine (`engine2d.ts`) + CPU 3D Engine (`engine3d.ts`)
       │
       ▼
Existing M4.4 Streaming FFmpeg Pipeline (`renderer.ts`: rawvideo RGBA -> libx264 + TrueType HUD)
   & Existing M4.3 / M6.7.1 Production Orchestrator
       │
       ▼
M6.4 Immutable Artifacts (SHA256) + M6.5 Traceability + M4.3/FFprobe Verification
```
