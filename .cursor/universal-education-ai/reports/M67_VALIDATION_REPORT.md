# M6.7 — Template Validation Engine Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/validationEngine.ts`

## 1. Six Validation Layers

| Layer | Enforcement Checks | Live Integration |
|---|---|---|
| `STRUCTURAL` | Non-empty ID/name, strict semver `X.Y.Z`, non-empty domains/topics/components, unique component IDs, satisfied component dependencies | Component registry (`M67_SCENE_COMPONENTS`) |
| `WORKFLOW` | Presence of executable `WorkflowDefinition`, DAG acyclicity, node contract schemas, edge references, entry/terminal nodes | Real M6.2 `validateWorkflowDefinition()` |
| `DOMAIN` | Every `supported_domains` entry exists in M4.2 registry; **CRITICAL anti-fabrication guard** rejecting any `UNSUPPORTED` domain claiming `IMPLEMENTED`/`PARTIAL`/`EXPERIMENTAL` | Real M4.2 `domainCapabilityMatrix()` |
| `KNOWLEDGE` | `require_claim_provenance === true`, `block_on_critical_contradiction === true`, `allow_paid_apis === false` | M6.5 knowledge traceability policy |
| `RESOURCE` | Rejects GPU/VRAM requirements (`requires_gpu` or `vram_mb > 0`) when `host.gpuAvailable === false`; verifies RAM ≤ host total RAM and positive CPU/disk budgets | Real M6.3 `measureHostResources()` |
| `QUALITY` | Audio sample rate ≥ `44100 Hz`, FPS ∈ `[24, 60]`, `require_scientific_gate_pass === true`, `human_review_default === "NOT_VERIFIED"` | M4.5 / M6 QC policy |

## 2. Gate Enforcement Results (`src/m67/m67.test.ts`)

- All 68 seeded library templates pass structural, workflow, knowledge, resource, and quality checks; all 50 supported templates activate cleanly (`ACTIVE`) while all 18 `UNSUPPORTED` templates remain safely `DISABLED`.
- Synthetic invalid templates tested and rejected before execution:
  1. `tpl-econ-supply-demand` altered to `capability_status: "IMPLEMENTED"` → **REJECTED** (`DOMAIN` layer fail).
  2. `tpl-math-fourier-signal` altered to `vram_mb: 4096` on CPU-only host → **REJECTED** (`RESOURCE` layer fail).
  3. `tpl-math-fourier-signal` altered to `version: "not-semver"` + `require_claim_provenance: false` → **REJECTED** (`STRUCTURAL` + `KNOWLEDGE` layer fail).
