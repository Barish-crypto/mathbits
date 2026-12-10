# M7.5 Architecture Decision Record

1. **Module Location:** `C:/Project/video/server/src/m75/` (`schema_version: "m7.5.v1"`), zero duplicate scene graph, timeline, or renderer.
2. **Real Execution via Existing M4.4 Renderer:** Every Phase Q experiment renders real animated H.264 MP4 clips + keyframe PNG/SVG frames through `server/src/m44/renderer.ts` (`renderM44SceneToMp4`) + `engine2d.ts` + `engine3d.ts`, using at least **3 genuinely distinct visual approaches**:
   - **Approach 1 (`TRUE_3D_RENDER` — M4.4 CPU 3D Z-buffer spatial simulation):** Fourier Series, Spacetime Curvature, Photosynthesis, Neural Network Backpropagation, Projectile Motion, Electromagnetic Induction.
   - **Approach 2 (`2D_DIAGRAM_AND_WAVEFUNCTION` — M4.4 2D analytical heatmap/contour + orbital energy diagram):** Molecular Orbitals (`1s + 1s -> sigma / sigma*` constructive & destructive interference, nodal plane, energy splitting, explicit QM approximation disclaimer).
   - **Approach 3 (`ALGORITHM_SIMULATION` — M4.4 2D deterministic recursive split/merge state visualization):** Merge Sort (live recursion tree, subarray partition hierarchy, pairwise comparison bars, sorted output).
3. **API v1 Surface (`server/src/m69/router.ts` & `openapi.ts`):**
   - `POST /api/v1/visual-director/plan` (creator/admin, idempotent, persists SQLite `m75_visual_plans` + M6.4 artifact + M6.5 traceability + M6.2 workflow DAG `wf-m75-*`)
   - `GET /api/v1/visual-director/plans` (owner-scoped)
   - `GET /api/v1/visual-director/plans/:id`
   - `GET /api/v1/visual-director/plans/:id/quality`
   - `GET /api/v1/visual-director/capabilities` (real runtime capabilities probe)
   - Enrich `POST /api/v1/create/plan` with `visual_direction_plan` summary.
4. **Create UI (`dashboard/src/components/CreateUnifiedStudio.tsx`):** Add collapsible Auto/Custom M7.5 Visual Direction controls (`data-testid="m75-visual-controls"`) + live visual preview (`data-testid="m75-visual-panel"`).
5. **Scientific & Conceptual Hard Gate:** Invalid geometry, misleading motion, false scale, subtitle overlap, unsupported renderer claims, or M7.3 scientific contradictions set `scientific_visual_hard_gate_passed = false` and `status = BLOCKED_VISUAL_GATE`.
