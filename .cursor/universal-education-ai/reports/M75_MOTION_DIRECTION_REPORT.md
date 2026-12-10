# M7.5 Motion & Temporal Direction Report

**Source:** `C:/Project/video/server/src/m75/cameraLightingMotionAssets.ts` (`planMotionAndTimelineSync`)

## 14 Motion Types & 6 Easing Curves

- **Motion Types (14):** `TRANSLATION`, `ROTATION`, `SCALING`, `MORPHING`, `PATH_FOLLOWING`, `EXPANSION`, `CONTRACTION`, `ASSEMBLY`, `DISASSEMBLY`, `PARTICLE_MOVEMENT`, `WAVE_PROPAGATION`, `GRAPH_EVOLUTION`, `STATE_TRANSITION`, `CAMERA_MOVEMENT`.
- **Easing (6):** `LINEAR`, `EASE_IN`, `EASE_OUT`, `EASE_IN_OUT`, `SPRING`, `PHYSICS_DRIVEN`.
- **Anti-Misleading-Motion Hard Gate:** Every motion event requires `causality`, `dependencies`, `narration_segment_id`, `subtitle_segment_id`, `validation_reference`, and `decorative_only: false`. Decorative or physically misleading motions are blocked by `MISLEADING_MOTION` (`m75.test.ts` test #6b).
