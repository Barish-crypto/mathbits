# M7.1 — Known Limitations & Future Handoff (M7.2 Boundary)

**Date:** 2026-12-10

To maintain strict scientific and architectural honesty, the following limitations of M7.1 are explicitly documented:

1. **No Live Literature / Primary Source Retrieval Yet (Deferred to M7.2):**
   - M7.1 structures topics, concepts, prerequisites, misconceptions, and knowledge gaps *before* research. It does NOT browse external papers, textbooks, or DOI registries.
   - All unverified scientific concepts are explicitly tagged `UNRESEARCHED_INFORMATION` / `UNRESEARCHED_REQUIRES_M72`. M7.1 never presents deterministic or LLM output as scientifically verified truth.

2. **Seeded Deep Concept Graph vs. Novel Long-Tail Topics:**
   - Rich multi-concept graphs with formal notation and misconception databases are built in for core STEM and interdisciplinary clusters (and extensible via `registerCanonicalConceptSeed` & `registerUniversalDomain`).
   - Completely novel or esoteric topics outside seeded concepts fall back deterministically to a conservative structural concept skeleton (`PARTIAL` / `UNKNOWN`) with `GENUINE_KNOWLEDGE_GAP` and `UNRESEARCHED_INFORMATION` flags until M7.2 research populates sourced definitions.

3. **Unsupported M4.2/M4.4 Domains Remain Honestly Blocked for Video Rendering:**
   - Domains such as Geography, History, Economics, Philosophy, Linguistics, Earth Science, Engineering, and Neuroscience can be understood, decomposed, and analyzed by M7.1, but M7.1 honestly reports `UNSUPPORTED` for M4 video production (`m4_production_supported: false`) because M4.2/M4.4 visual plugins do not implement renderers for them.

4. **Local LLM Summarization Optional & Non-Authoritative:**
   - Default operation is `DETERMINISTIC_LOCAL` (`paid_api_used: false`). Optional local Ollama enrichment (`use_local_model: true`) is strictly bounded, isolated from verified facts, and falls back deterministically (`FALLBACK_AFTER_MODEL_FAILURE`) when Ollama is offline or errors.

5. **Canonical Skill Selection Does Not Dispatch Live Host Subagents:**
   - M7.1 verifies canonical M1 skill metadata against `skills.registry.json` and `SKILL.md` files, and honestly records `host_agent_dispatched: false` (`SELECTED_ONLY_NO_HOST_DISPATCH`). Independent external host-agent review was not performed for the 6 live experiments and is disclosed transparently in `m71_live_experiments_evidence.json`.

6. **Pre-Existing TypeScript Warnings in `server/src/m610/m610.test.ts`:**
   - Full `npx tsc --noEmit` in `server/` reports zero errors in `src/m71/` and `src/m69/`, while pre-existing strict test-only type mismatches in `src/m610/m610.test.ts` (outside M7.1 scope) remain untouched; runtime `tsx --test src/m610/m610.test.ts` passes 100%.
