# M4.4 Scene Graph Report

**Source Paths:** `C:/Project/video/server/src/m44/types.ts`, `C:/Project/video/server/src/m44/sceneGraph.ts`  
**Status:** **IMPLEMENTED**

## 1. Typed Scene Representation (`M44SceneGraph`)
No arbitrary unvalidated JSON is accepted as a scene representation. Every scene conforms to `M44SceneGraph`:
- `sceneId`, `seed`, `durationSec`, `fps`, `width`, `height`, `aspectRatio`, `coordinateSystem`
- `camera2D: M44Camera2D` and optional `scene3D: M44Scene3D`
- `materials: Record<string, M44MaterialSpec>`, `lights: M44LightSpec[]`
- `nodes: M44SceneNode[]` with `parentId`, `layer`, `depth`, `visible`, `opacity`, `transform: M44Transform2D`, `primitive`, `scientificRef`, `focusTarget`, `activeWindow`
- `tracks: M44AnimationTrack[]` with monotonic `M44Keyframe[]` and easing (`linear`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeOutBack`, `springSmooth`)
- `effects: M44EffectSpec[]`, `segments: M44SceneSegment[]` (with `transitionIn`/`transitionOut`), `audioRefs: M44AudioRef[]`, `scientificBinding: M44ScientificBinding`

## 2. Strict Validation (`validateSceneGraph`)
Rejects:
- Missing/invalid `sceneId`, non-positive `width`/`height`/`durationSec`, invalid `fps`
- Duplicate node IDs (`SG_DUP_ID`), missing parent references (`SG_PARENT_MISSING`), parent-child cycles (`SG_CYCLE`), out-of-range opacity (`SG_OPACITY`)
- Empty tracks, `NaN`/`Infinity` keyframes (`SG_KF_NAN`), non-monotonic keyframe timestamps (`SG_KF_ORDER`)
- Missing `scientificBinding` (`SG_SCI_BINDING`)

## 3. Deterministic Evaluation (`evaluateSceneAt(scene, tSec)`)
- Memoized recursive world-matrix/2D transform resolver (`parent.worldX + sx*cos - sy*sin`, rotation accumulation, scale multiplication, opacity inheritance).
- Supports path following (`samplePolylineAt`), draw-on (`drawProgress`), highlight intensity, camera zoom/pan interpolation, and fade-in/out `transitionAlpha`.
- Determinism verified in `m44.test.ts` via SHA256 equality across repeated SVG & RGBA buffer evaluations.
