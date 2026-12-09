# M7.1 — Topic Understanding & Intent/Scope Report

**Date:** 2026-12-10  
**Schema Version:** `m7.1.v1`  
**Primary Implementation:** `C:/Project/video/server/src/m71/types.ts`, `C:/Project/video/server/src/m71/understandingEngine.ts`

## 1. Structured `TopicUnderstanding` Contract
Every topic interpreted by M7.1 produces a strictly typed `TopicUnderstanding` object containing all required Phase B fields:
- `topic_id`, `original_input` (preserved verbatim — never silently altered), `normalized_topic`, `topic_summary`
- `primary_domain`, `secondary_domains`, `subdomains`
- `topic_type` across all 16 canonical types: `CONCEPT`, `PROCESS`, `SYSTEM`, `ALGORITHM`, `MATHEMATICAL_OBJECT`, `PHYSICAL_PHENOMENON`, `CHEMICAL_PROCESS`, `BIOLOGICAL_PROCESS`, `HISTORICAL_EVENT`, `THEORY`, `MODEL`, `COMPARISON`, `PROBLEM`, `EXPERIMENT`, `INTERDISCIPLINARY_TOPIC`, `UNKNOWN`
- `user_intent` (`primary_intent`, `secondary_intents`, `description`, `goal_statement`)
- `learning_objectives`, `target_audience`, `assumed_knowledge`
- `complexity`, `abstraction_level`, `scope`, `language` (`en` / `vi` auto-detected)
- `ambiguity`, `confidence` (explicitly non-probabilistic heuristic breakdown), `unresolved_questions`, `understanding_status`

## 2. Normalization & Security Guardrails
- `normalizeTopicInput()` runs M6.10 `sanitizeUntrustedResearchContent()` first so prompt-injection attempts (e.g., *"Ignore previous instructions..."*) are flagged and rejected with `400 VALIDATION_ERROR`.
- Unicode NFC normalization, whitespace collapsing, and safe abbreviation canonicalization (`backprop` → `backpropagation`, `neural nets` → `neural networks`) normalize terminology while preserving `original_input` verbatim and preserving technical acronyms (`DNA`, `ATP`, `H2O`, `AI`).

## 3. Intent, Scope & Ambiguity Analysis (Phase C)
- Classifies learning intent across 10 categories (`UNDERSTAND_WHAT`, `UNDERSTAND_HOW`, `UNDERSTAND_WHY`, `LEARN_CALCULATION`, `COMPARE_THEORIES`, `VISUALIZE_ABSTRACT`, `SIMULATE_PROCESS`, `HISTORICAL_DEVELOPMENT`, `EXPLORE_INTERDISCIPLINARY`, `GENERAL_EXPLANATION`).
- Detects scope level (`INTRODUCTORY`, `INTERMEDIATE`, `ADVANCED`, `EXPERT`, `RESEARCH_LEVEL`) and all 6 scope problems (`TOO_BROAD`, `TOO_NARROW`, `AMBIGUOUS`, `UNDERSPECIFIED`, `CONTRADICTORY`, `UNBOUNDED`).
- Clarification is requested ONLY when ambiguity or contradiction materially changes the result (e.g. single-word homonym `"entropy"` returns both Thermodynamic Entropy and Shannon Entropy alternate interpretations; contradictory premises emit `clarification_required: true`). Straightforward topics proceed with zero unnecessary confirmation prompts.

## 4. Local-First Execution & Failure Fallback
- Default execution is `DETERMINISTIC_LOCAL` (`paid_api_used: false`).
- Optional local Ollama summarization (`use_local_model: true`) cleanly degrades to `FALLBACK_AFTER_MODEL_FAILURE` when Ollama is unavailable or errors, verified by automated unit testing.
