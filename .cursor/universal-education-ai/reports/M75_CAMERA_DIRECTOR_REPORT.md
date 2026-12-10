# M7.5 Autonomous Camera Director Report

**Source:** `C:/Project/video/server/src/m75/cameraLightingMotionAssets.ts` (`planCameraDirection`)

## 16 Supported Camera Operations

`WIDE_SHOT`, `MEDIUM_SHOT`, `CLOSE_UP`, `EXTREME_CLOSE_UP`, `ORBIT`, `PAN`, `TILT`, `DOLLY`, `ZOOM`, `TRACK`, `FOLLOW`, `STATIC`, `TOP_DOWN`, `ISOMETRIC`, `PERSPECTIVE`, `SPLIT_VIEW`.

## Educational Intent & Comfort Guardrails

- `INTRODUCE_QUESTION` -> `WIDE_SHOT` establishing full frame.
- `REVEAL_GOVERNING_PRINCIPLE` -> `STATIC` camera so equations & symbols stay rock-steady.
- `ANIMATE_MECHANISM` -> `TRACK` (3D) or `CLOSE_UP` (2D) following active causal state.
- `HIGHLIGHT_COMPONENTS` -> bounded `ORBIT` (`<= 18 deg`) in 3D or `MEDIUM_SHOT` in 2D.
- `COMPARE_ALTERNATIVES` -> `SPLIT_VIEW`.
- Hard comfort gate rejects disorienting zooms (`> 1.5x`) or extreme orbits (`> 180 deg`) (`m75.test.ts` test #6d).
