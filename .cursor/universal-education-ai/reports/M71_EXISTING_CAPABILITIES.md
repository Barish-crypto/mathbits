# M7.1 — Existing Capabilities Inventory (Phase A)

| Subsystem | Source Path | Reusable Capability | Current Honest Status |
|---|---|---|---|
| **M1 Skill Registry** | `.cursor/universal-education-ai/data/skills.registry.json` | 15 canonical Skills with IDs, schemas, dependencies | **VERIFIED** |
| **M3 Ontology & Reasoning** | `.cursor/universal-education-ai/src/knowledge/` | 17 concept kinds, 16 relation types, claim evidence model | **VERIFIED** |
| **M4.2 Domain Registry** | `video/server/src/domains/registry.ts` | `detectDomain()`, `domainCapabilityMatrix()` (7 implemented, 3 unsupported) | **VERIFIED** |
| **M4.4 2D/3D Renderer** | `video/server/src/m44/` | 2D diagrams, equations, graphs, software 3D scenes for supported plugins | **VERIFIED** |
| **M5 Research & Gap Core** | `video/server/src/m5/` | Local research package, gap checks, 11 explanation strategies | **VERIFIED** |
| **M6.4 Artifact Registry** | `video/server/src/m64/registry.ts` | SQLite + CAS SHA256 immutable artifact persistence | **VERIFIED** |
| **M6.5 Traceability Graph** | `video/server/src/m65/` | Persistent SQLite knowledge graph (18 entities, 15 relations, provenance) | **VERIFIED** |
| **M6.7 Template Engine** | `video/server/src/m67/` | 68 domain templates, adaptive planning | **VERIFIED** |
| **M6.7.1 Unified Create** | `video/server/src/m671/` | `/api/v1/create/plan`, `/api/v1/jobs`, `CreateUnifiedStudio.tsx` | **VERIFIED** |
| **M6.10 Security Guards** | `video/server/src/m610/securityGuards.ts` | Prompt-injection guard, auth/RBAC, abuse limits, header sanitization | **VERIFIED** |
