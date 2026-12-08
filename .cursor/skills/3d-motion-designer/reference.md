# 3D Motion Designer — reference

## Implementation map

| Piece | Path |
|-------|------|
| True-3D frame raster | `video/server/src/virtualProduction/renderTrue3d.ts` |
| World / camera / light / anim engines | `video/server/src/virtualProduction/engines/` |
| Types (`VirtualWorld`, `MeshPrim`, `CameraState`) | `video/server/src/virtualProduction/types.ts` |
| Procedural concept shots | `video/server/src/direction/proceduralShot.ts` |
| Shot encode + mode switch | `video/server/src/direction/shotRenderer.ts` |
| 2D/2.5D virtual camera (not 3D) | `video/server/src/direction/virtualCamera.ts` |
| Cinema helpers | `video/server/src/virtualProduction/cinemaCamera.ts`, `cameraPlan.ts` |

## Motion class vocabulary (do not blur)

| `motionClass` | Meaning |
|---------------|---------|
| `true_3d` | Perspective render of a 3D world |
| `2_5d_parallax` | Layered 2D planes |
| `2d_transform` / `ken_burns` / `static` | Flat framing |

`algorithm_viz` boards stay 2D even if the topic is “3D neural nets” unless a separate `procedural_3d` shot is authored.

## M19 rasteriser capabilities / limits

**Can:** boxes, planes, perspective camera, flat face colors, distance fog, palette-driven concept scenes, dolly/orbit-style paths via `cameraForMovement`.

**Cannot (unless upgraded):** arbitrary triangle meshes with AA, real-time shadows/reflections/PBR, spheres (coins ≈ flat squares), volumetric god-rays as physics.

When the brief needs more, either extend the rasteriser honestly or composite domain-accurate 2D boards over a true-3D plate — and label each layer’s motion class.

## Camera grammar ↔ teaching

| Move | Prefer when |
|------|-------------|
| `dolly_in` / `push_in` | Enter a layer / reveal detail |
| `dolly_out` | Establish whole architecture |
| `orbit_left` / `orbit_right` | Show graph/network structure |
| `pan_*` / `tilt_*` | Read along a sequence (tokens, steps) |
| `static` | Formula / HUD readability |

Key cameras to **beat boundaries** from the domain skill timeline, not to music alone.

## Neural network flythrough fixture

```json
{
  "conceptId": "nn-4layer-flythrough",
  "worldUnits": "meters_educational",
  "layers": [
    { "name": "input", "z": 0, "n": 4 },
    { "name": "hidden1", "z": 2, "n": 6 },
    { "name": "hidden2", "z": 4, "n": 6 },
    { "name": "output", "z": 6, "n": 3 }
  ],
  "nodePrim": "box",
  "edgePrim": "thin_box",
  "activationSource": "ai-visualization-engineer.demoForward",
  "camera": {
    "movement": "dolly_in",
    "holdsSec": [0.4, 0.8, 0.8, 0.8, 0.6],
    "throughLayers": true
  },
  "lights": {
    "key": "warm_upper_left",
    "fill": "cool_dim",
    "rim": "teal_edge_on_active"
  },
  "materials": {
    "idleNode": "matte_dark",
    "activeNode": "emissive_brand",
    "edgeIdle": "low_alpha",
    "edgeActive": "emissive_pulse"
  },
  "particles": {
    "mode": "along_active_edges",
    "seed": 0,
    "note": "Must follow sim-active edges only"
  },
  "render": {
    "productionMode": "procedural_3d",
    "motionClass": "true_3d",
    "fps": 30,
    "renderScale": 1,
    "out": "1080x1920"
  }
}
```

## Lighting checklist

- [ ] Subject separation without crushing HUD contrast  
- [ ] Active elements brighter than idle — still within brand palette  
- [ ] Fog supports depth cues without hiding labels  
- [ ] No “reflection” claims beyond rasteriser capability  

## Performance knobs

| Knob | Effect |
|------|--------|
| `renderScale` | Internal raster size; upscale with lanczos |
| `fps` / duration | Frame count dominates CPU raster cost |
| Instance count | Nodes×edges; merge idle edge batches when possible |
| Cache | shotRenderer procedural hash — stable scene ⇒ cache hit |
| Preview | `renderScale: 0.5`, shorter `durationSec` |

## Visual identity tokens (series bible)

Keep stable across episodes:

- Palette names (e.g. amber/teal via `parsePalette`)  
- Floor/grid language  
- Fog color + density band  
- Emissive meaning = “scientifically active” only  
- Title treatment: board chrome vs in-world labels  
- Ease curves for dolly (same easing family per series)  

## Handoff

1. Domain skill supplies activation/timeline.  
2. This skill builds `VirtualWorld` + camera path + lights.  
3. `shotRenderer` / `procedural_3d` encodes MP4.  
4. `review-video` contact sheet confirms readability + true_3d label.
