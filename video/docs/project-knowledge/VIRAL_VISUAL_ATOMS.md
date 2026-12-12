# Viral Visual Atoms — generate → slice → animate

**Owner:** `server/src/m89/viralVisualAtoms.py` + `viralMotionRenderer.draw_concept_stage`  
**Bridge:** `viralMotionBridge.ts` (`resolveVisualAtomsEnabled` / `Mode` / `hashTopicSeed`)  
**Singularity target:** `viral_visual_atoms_engage` (Skill 15 closed-loop)

## Pipeline

1. **Generate** procedural seed image (local `$0`, no Grok/xAI)
2. **Slice** into a 2×3 (default) mosaic of atoms
3. **Animate** tiles: `assemble` | `cascade` | `orbit`

Used on **Scene 1** when `diagramType=concept_map` and content is viral (`myth_vs_fact` / `quiz_reveal` / `surprising_number`).

## Controls

| Control | Effect |
|---------|--------|
| `M811_VISUAL_ATOMS=1` (default) | On for viral concept_map |
| `M811_VISUAL_ATOMS=0` | Kill switch |
| `M811_VISUAL_ATOMS=force` | Force on for all |

## Honesty

Atoms add TikTok hook energy. Scientific labels still come from curated cards / formulas — atoms do **not** invent STEM claims.
