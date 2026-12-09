# M7.3 Existing Reasoning Inventory (Phase A)

- **Date:** 2026-12-10
- **Rule:** Reuse all existing verified models and registries; zero duplicate knowledge graphs or claim stores.

## 1. Reusable Registries & Provenance Infrastructure

1. **M6.5 Knowledge Traceability (`server/src/m65/traceabilityEngine.ts`):**
   - `registerSource`, `registerEvidence`, `registerClaim`, `verifyClaim`, `recordContradiction`, `evaluateJobTraceability`.
   - Reused directly by M7.3 to link reasoning verdicts and counterexamples back to real stored claims/evidence.
2. **M6.4 Universal Artifact Registry (`server/src/m64/`):**
   - SHA256 content-addressed immutable storage with `schema_version: "1.0"`, owner isolation, and integrity re-verification.
   - Reused directly by M7.3 to persist every `ScientificReasoningCase` verdict bundle as an immutable artifact.
3. **M6.2 DAG Validator (`server/src/m62/dagValidator.ts`):**
   - `validateWorkflowDefinition` validates M7.3 reasoning workflows (`wf-m73-*`) without building a second DAG engine.
4. **M6.8 Telemetry Store (`server/src/m68/telemetryStore.ts`):**
   - Records structured logs and distributed trace spans (`startSpan` / `finishSpan`) for reasoning failures and validation execution.
5. **M7.1 & M7.2 Engines (`server/src/m71/`, `server/src/m72/`):**
   - Provide `TopicUnderstandingPlan`, `ResearchPlan`, `M72SourceRecord`, `M72EvidenceItem`, and `M72ClaimRecord`.
6. **M4.2 Domain Plugins (`server/src/domains/plugins/*.ts`):**
   - `mathematicsPlugin` (quadratic, derivative, integral, limits, Fourier series)
   - `physicsPlugin` (projectile motion, electromagnetic induction, spacetime curvature, Newton's laws, energy conservation)
   - `chemistryPlugin` (water molecule VSEPR 104.5°, atomic structure, chemical bond)
   - `biologyPlugin` (DNA replication, protein synthesis, photosynthesis, cell structure)
   - `astronomyPlugin` (circular orbit, solar system scale)
   - `computerSciencePlugin` (neural forward pass, neural learning, memory hierarchy)
   - `algorithmsPlugin` (Merge Sort, Binary Search, Quick Sort, BFS/DFS)
7. **M3 Reasoning Primitives (`universal-education-ai/src/knowledge/reasoning/reasoning.ts`):**
   - Analogy labeling, graph-path non-causality caveats, missing-evidence reporting, contradiction preservation.
