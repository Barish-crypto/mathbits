# P1 — AI Creative Director & Semantic Intelligence

- Timestamp (UTC): 2026-12-13T08:11:28Z
- Project root: `C:/Project/video`
- Git worktree root: `C:/Project`
- Branch: `main`
- HEAD: `2bbc6f18a83c4cb82108663cdd0f426401ee62a7` (unchanged)
- Scope: P1 implementation, regression benchmark, M8.11 integration evidence, and final report. P0.1 was preserved.
- Safety rules observed: no reset/clean/checkout/overwrite/commit/push, no real publish/upload, no new dependencies, no UI changes, no threshold weakening, no failed/skipped test converted to PASS.

---

## 0. Final classifications

| Check | Classification | Basis |
|---|---|---|
| P1 semantic layer (7 benchmark topics + Vietnamese Bitcoin regression) | **VERIFIED** | 7/7 benchmark cases pass; 7/7 cross-domain negative tests pass; curated confidence 0.97 |
| P1 Creative Director layer (3 scenes per topic, schema validation) | **VERIFIED** | 7/7 creative plans pass; every scene is tied to a core concept; 3 required visual mediums per case |
| P1 → M8.7 scene attachment | **VERIFIED** | Test 2 composes an M8.7 experience with the P1 direction; every scene carries a `creativeDirection` |
| P1 → M8.11 one-click CREATE | **VERIFIED** | P1 tests 3–4 complete curated jobs; separate 20s real-MP4 job has P1 on every M8.10 scene |
| P1 benchmark | **VERIFIED (7/7)** | Domain, required concepts, dependency graph, scene relevance, required mediums, cross-domain cleanliness |
| TypeScript | **VERIFIED** | `tsc --noEmit` exit 0, 0 errors |
| M8.10 / M8.9 regression suite | **VERIFIED** | 25/25 pass across 3 suites |
| M8.11 full suite | **VERIFIED** | 23/23 pass, 0 fail |
| Full repository test suite | **NOT RE-RUN AFTER P1** | P0 baseline recorded 914/984 pass with 70 unrelated harness/environment failures. P1 did not modify those assertions. |
| P1 completion | **COMPLETE (P1 scope)** | Implementation, benchmark, integration evidence, and report produced. No publish/deploy. |
| Cinematic quality claim | **NOT CLAIMED** | P1 produces a creative direction plan and feeds it to M8.7/M8.9. No cinematic/qualitative review was performed. |

---

## 1. Architecture before and after

### Before P1

```text
M8.11 CREATE
  → M8.10 semantic truth / research
  → M8.1–M8.7 visualization, controller, composer
  → M8.8 mandatory quality gate + bounded repair
  → M8.9 FFmpeg rendering / packaging
  → publish safety
```

M8.10 already had domain-aware semantic truth and 17-skill routing, but P1 had no explicit typed "topic understanding" contract and no separate creative-direction contract. The creative plan was implicit in the existing pipeline.

### After P1

```text
M8.11 CREATE (existing one-click UI unchanged)
  → topic selection
  → P1 semantic understanding (curated typed contract)
      ├─ valid: continue
      └─ invalid/absent: warning P1_COVERAGE_LEGACY → existing M8.10 semantic pipeline
                          (never claimed as P1 curated; hard fail if no semantic at all)
  → M8.10 research / fact-checking
  → P1 Creative Director (typed scene directions + rationale)
  → M8.10 compose M8.7 experience and apply P1 direction to every scene
  → M8.1–M8.7 domain models / controller / visual generation
  → M8.8 quality gate + bounded repair
  → M8.9 real FFmpeg 9:16 rendering / packaging
  → publish safety (not executed)
```

Key integration point: M8.11 passes `p1SemanticUnderstanding` and `p1CreativeDirection` into the existing M8.10 `createOneClick` request. M8.10 composes the M8.7 experience and calls `applyP1CreativeDirection`, which attaches a P1 scene direction to every M8.7 scene. M8.9 then renders the existing experience; the renderer is unchanged.

No new CREATE button, no separate manual workflow, no Remotion/Three.js migration, no new dependencies.

---

## 2. Files changed

### P1 new files (untracked)

| File | Purpose |
|---|---|
| `server/src/p1/types.ts` | Typed semantic and creative contracts (`p1.semantic.v1`, `p1.creative.v1`) |
| `server/src/p1/semanticUnderstanding.ts` | Curated, typed semantic specs and topic routing |
| `server/src/p1/creativeDirector.ts` | Domain/subdomain-specific creative direction and 3-scene plans |
| `server/src/p1/validation.ts` | Schema validation, reference integrity, confidence bounds, scene/concept relevance |
| `server/src/p1/benchmark.ts` | 7-topic regression benchmark + 7 cross-domain negative tests |
| `server/src/p1/p1.test.ts` | P1 integration tests (benchmark, M8.7 attachment, M8.11 curated jobs) |
| `server/src/p1/index.ts` | Public exports |

### P1 modified tracked files

| File | Diff | Purpose |
|---|---:|---|
| `server/src/m811/autonomousCreator.ts` | +449 / −197 | Compute/validate P1 semantic + creative, attach to job, pass into M8.10, preserve legacy/failure semantics |
| `server/src/m811/types.ts` | +78 / −30 | Add P1 fields/coverage mode to M8.11 job contract |
| `server/src/m810/orchestrator.ts` | +38 / −17 | Accept/forward P1 semantic and creative direction into M8.10 composition |
| `server/src/m810/types.ts` | +11 / −2 | Add P1 fields to M8.10 request |
| `server/src/m87/composerEngine.ts` | +45 / −9 | Add `applyP1CreativeDirection` and attach directions to M8.7 scenes |
| `server/src/m87/types.ts` | +7 / −2 | Add `creativeDirection` to M8.7 scene type |

P1 source diff: **628 insertions, 257 deletions** across 6 modified files, plus 7 new files.

No UI files were modified. M8.11's existing one-click CREATE UI is unchanged.

### SHA-256 of P1 implementation files

| File | SHA-256 |
|---|---|
| `server/src/p1/benchmark.ts` | `00a6ae9830bd20db0eb470c2349eedd15bff22bcab94244da7167d91dc637c90` |
| `server/src/p1/creativeDirector.ts` | `45299fb711239a29da875eeba580ef1c49e10b0bb1c14fbbfc47a928f38cae66` |
| `server/src/p1/index.ts` | `55092150a00212cc7d1b7e2d01e7a07ad16f61e6d4e8165258d26cc3aa98b303` |
| `server/src/p1/p1.test.ts` | `aea80027adaaf39c56c5c04241d5cea7c6e908548944dbb5fc52f3aa1c139c0f` |
| `server/src/p1/semanticUnderstanding.ts` | `ad805c6bca8abf10e01bf2fcd0acca2cb5a831a92dd600b05750f8e301a3db24` |
| `server/src/p1/types.ts` | `dce0456eb4b9f5237f5d19a0d7ba1694b585403f4a7eb65aa4e86ad3c24d3898` |
| `server/src/p1/validation.ts` | `a22fb661bb3e1ca78ad9f16062791b069cdc8029461dd05780a1d6db3fe1234a` |
| `server/src/m87/composerEngine.ts` | `3cac673d8836008941642edb408af8840f25a4c810ff347a2a6396872547b89a` |
| `server/src/m87/types.ts` | `ef778facbdefc655c85d65b7aed357312738c026e0534f35a9d0a25334c545a6` |
| `server/src/m810/orchestrator.ts` | `7d8db6c1148e0f49cce7d622467ce51c43c63e18175967723805d08e096fd80c` |
| `server/src/m810/types.ts` | `e958e12b7e26d7989eb114949d2498049a5094760a91b2bc2c466bd9c1a09967` |
| `server/src/m811/autonomousCreator.ts` | `c736df324f188f59c6f735bc98794f6c36fe706663657c8d7c2794c87e829a8c` |
| `server/src/m811/types.ts` | `bb74710ccfb5264b96f34f020d319698cde078058d3ba76ad4853b80581311b4` |

`git diff --check` on the P1 source files: **exit 0, no whitespace errors**.

---

## 3. Semantic schema and validation

`P1SemanticUnderstanding` uses schema `p1.semantic.v1`. Required fields and rules:

| Field | Requirement | Purpose |
|---|---|---|
| `schemaVersion` | exactly `p1.semantic.v1` | Contract version |
| `originalTopic` / `normalizedTopic` / `language` | non-empty; language `en`/`vi`/`other` | Preserve user intent and routing |
| `primarySubject` | non-empty | What the topic actually is |
| `domain` / `subdomain` | non-empty | Scientific/technical domain and subdomain |
| `coreConcepts[]` | ≥3, unique IDs, non-empty id/name/definition | Core concepts and roles |
| `relatedConcepts[]` | optional list | Adjacent concepts |
| `conceptDependencies[]` | ≥2, references only known concept IDs, non-empty relation | Causal/mechanistic graph |
| `mechanisms[]` | ≥1, non-empty fields, known concept IDs, causal chain ≥2 steps | Mechanisms and causal relationships |
| `equationsOrAlgorithms[]` | ≥1, id/expression/meaning/variables | Equations or algorithms |
| `learningObjective` | non-empty | Learning objective |
| `commonMisconceptions[]` | ≥1 | Misconceptions |
| `visualizableProcesses[]` | ≥2 | Visualizable processes |
| `accuracyConstraints[]` | ≥2 | Scientific accuracy constraints |
| `excludedConcepts[]` | ≥1; no core concept may equal an exclusion | Cross-domain exclusion |
| `unresolvedAmbiguities[]` | optional | Unresolved ambiguity |
| `confidence` | `[0.85, 1]` | Confidence |
| `needsClarification` | must be false for curated P1 | No generic fallback |
| `source` | must be `curated` | Prevents claiming an unsupported result |

Validation rejects missing fields, duplicate concept IDs, dangling dependency/mechanism references, empty causal chains, confidence outside range, non-curated source, and a core concept that also appears in `excludedConcepts`.

### Example: Bitcoin (condensed)

```json
{
  "schemaVersion": "p1.semantic.v1",
  "originalTopic": "Bitcoin Algorithm",
  "domain": "cryptography",
  "subdomain": "proof_of_work_hashing",
  "primarySubject": "Bitcoin Proof-of-Work and blockchain block validation",
  "coreConcepts": [
    { "id": "sha256", "name": "SHA-256", "role": "core" },
    { "id": "block_header", "name": "Block Header", "role": "core" },
    { "id": "nonce", "name": "Nonce", "role": "core" },
    { "id": "difficulty_target", "name": "Difficulty Target", "role": "core" },
    { "id": "proof_of_work", "name": "Proof of Work", "role": "core" },
    { "id": "blockchain", "name": "Blockchain", "role": "core" },
    { "id": "block_validation", "name": "Block Validation", "role": "core" }
  ],
  "conceptDependencies": [
    { "from": "block_header", "to": "sha256", "relation": "is_hashed_by" },
    { "from": "nonce", "to": "block_header", "relation": "is_inside" },
    { "from": "sha256", "to": "difficulty_target", "relation": "is_compared_to" },
    { "from": "difficulty_target", "to": "proof_of_work", "relation": "defines_success" },
    { "from": "proof_of_work", "to": "block_validation", "relation": "supports" },
    { "from": "block_validation", "to": "blockchain", "relation": "appends_to" }
  ],
  "mechanisms": [
    {
      "id": "nonce_search",
      "title": "Nonce search until the target is met",
      "conceptIds": ["nonce", "block_header", "sha256", "difficulty_target"],
      "causalChain": ["Choose nonce", "Hash header", "Compare digest to target", "Repeat if not below target"]
    }
  ],
  "equationsOrAlgorithms": [
    { "id": "double_sha256", "expression": "digest = SHA256(SHA256(header))" },
    { "id": "target_comparison", "expression": "numeric(digest) < target" }
  ],
  "learningObjective": "Explain how Bitcoin uses block headers, nonces, double SHA-256 hashing, difficulty targets, and block validation to secure and extend a blockchain.",
  "commonMisconceptions": [
    "SHA-256 is encryption and can be reversed to recover the header.",
    "Finding a valid hash means the miner has arbitrary control over the canonical chain.",
    "A valid proof-of-work alone is sufficient; nodes still enforce consensus and validity rules."
  ],
  "excludedConcepts": ["neural networks", "backpropagation", "dna", "gradient descent"],
  "confidence": 0.97,
  "needsClarification": false,
  "source": "curated"
}
```

The Vietnamese topic `Thuật toán Bitcoin` maps to the same spec via normalized matching. It resolves to `cryptography / proof_of_work_hashing`, includes `sha256`, `nonce`, `proof_of_work`, and `block_validation`, and does **not** include `artificial_neural_network`.

---

## 4. Creative Director schema and output examples

`P1CreativeDirection` uses schema `p1.creative.v1`. Required fields:

| Field | Requirement |
|---|---|
| `creativeApproach` | non-empty; names the storytelling approach |
| `visualIdentity` | palette ≥2 colors, non-empty typography and motif |
| `medium` | non-empty; one of the six P1 visual-medium categories |
| `cameraMovement`, `lighting`, `colorGrade`, `transitions`, `pacing` | non-empty |
| `sceneDirections[]` | ≥3, unique indices, non-empty objective/visualMetaphor/camera/lightingColor/transition/pacing/rationale; each scene must mention at least one core concept name |
| `visualMetaphors[]` | list of metaphors used |
| `accuracyNotes[]` | ≥1 |
| `confidence` | `[0.9, 1]` |
| `rationaleSummary` | non-empty explanation |

The six P1 visual-medium categories are: `scientific_simulation`, `mathematical_visualization`, `algorithm_animation`, `abstract_conceptual`, `cinematic_explainer`, `historical_documentary`.

### Example: Bitcoin Algorithm — 3-scene plan

| # | Objective | Visual medium | Visual metaphor | Why it is appropriate |
|---|---|---|---|---|
| 0 | Show the block header and its fields | `abstract_conceptual` | A data card anchored to the previous block, with a nonce slot intentionally empty | Makes the header's commitments concrete before any hashing is shown |
| 1 | Show double SHA-256 and nonce search until the target is met | `algorithm_animation` | A nonce dial feeding a deterministic hash machine into a target gate; failed attempts loop, a valid digest opens the gate | Shows the deterministic hash and search loop without inventing random hashes or implying magic |
| 2 | Show block validation and blockchain linkage | `scientific_simulation` | Block slots locking to the previous hash; a validator gate checks the target and consensus rules before appending | Connects proof-of-work to block validation and the chain without claiming PoW is the only rule |

Creative identity: isometric cryptographic chain / mining-puzzle explainer; navy/amber/cyan palette; condensed technical sans + monospace hash readout; slow push-in, lateral tracking, timed cuts; deliberate pacing with acceleration on the nonce loop and deceleration on acceptance.

This plan is not a generic storyboard with text replaced: each scene has a distinct medium, metaphor, camera, lighting, transition, pacing, and an explicit rationale tied to a core concept. The same pattern is defined separately for the other six benchmark domains (neural network, pulsar/astronomy, recursion, quantum entanglement, genetic algorithms, sorting/merge sort/A*/DNA/projectile where covered).

The layer is a **deterministic curated creative contract**, not a generative LLM director. It is auditable and topic-specific for covered domains, but it does not claim to invent a brand-new direction for an arbitrary unseen topic at inference time. That limitation is explicit in section 11.

---

## 5. 17-Skill orchestration behavior

P1 does **not** create 17 independently executing agents. The canonical 17 entries remain skill specifications, and M8.10 remains the router/executor that selects relevant skills per task. P1 only adds the semantic and creative contracts that feed the existing pipeline.

Evidence from `src/m810/m810.test.ts` test 1:

- `inspectCanonical17SkillsOnDisk()` returns 17 skills, and every canonical `SKILL.md` exists on disk.
- `Thuật toán Bitcoin` routes to `algorithm-animator`, does **not** include `ai-visualization-engineer`, and does **not** include `video-rendering-engineer` for a `none` output format.
- `Neural Network Forward Propagation` routes to `ai-visualization-engineer`, `3d-motion-designer`, and `video-rendering-engineer` for a `video_mp4` output.
- Domain routing changes by domain and output format: Bitcoin is cryptography/proof-of-work; neural networks is AI; genetic algorithms is algorithms; A* is algorithms; DNA replication is biology; Newtonian mechanics is physics; calculus is mathematics; quantum physics is physics.

Execution modes remain honest: skills report `LOCAL_NODE_SPEC_ONLY` where they are specifications, not independent runtime agents. Actual work is performed by the existing M8.1–M8.9 engines and agent sessions, with skill routing recorded as a plan.

---

## 6. Regression benchmark results

Scoring is structured, not keyword overlap. Each case asserts:

1. correct domain/subdomain;
2. required concept IDs are present;
3. dependency graph exists and references known concepts;
4. creative direction exists and is schema-valid;
5. every one of the 3 scenes is tied to a core concept;
6. required visual mediums are present;
7. forbidden cross-domain concept IDs are absent from semantic concepts and creative text.

| # | Topic | Domain / subdomain | Core concepts | Dependencies | Scenes | Visual mediums | Result |
|---|---|---|---:|---:|---:|---|---|
| 1 | Bitcoin Algorithm | `cryptography / proof_of_work_hashing` | 7 | 6 | 3 | `abstract_conceptual`, `algorithm_animation`, `scientific_simulation` | **PASS** |
| 2 | Neural Network Forward Propagation | `ai / feedforward_neural_networks` | 6 | 5 | 3 | `abstract_conceptual`, `mathematical_visualization`, `algorithm_animation` | **PASS** |
| 3 | Neutron Star Pulsar Spin | `astronomy / pulsar_spin_and_magnetic_beams` | 8 | 5 | 3 | `scientific_simulation`, `cinematic_explainer`, `scientific_simulation` | **PASS** |
| 4 | Recursive Algorithms | `computer_science / algorithms_recursion` | 9 | 5 | 3 | `abstract_conceptual`, `algorithm_animation`, `algorithm_animation` | **PASS** |
| 5 | Quantum Entanglement | `physics / quantum_information_entanglement` | 8 | 6 | 3 | `abstract_conceptual`, `scientific_simulation`, `cinematic_explainer` | **PASS** |
| 6 | Genetic Algorithms | `computer_science / algorithms_genetic` | 6 | 6 | 3 | `scientific_simulation`, `algorithm_animation`, `scientific_simulation` | **PASS** |
| 7 | Sorting Algorithms | `computer_science / algorithms_sorting` | 8 | 6 | 3 | `algorithm_animation`, `algorithm_animation`, `scientific_simulation` | **PASS** |

Result: **7/7 benchmark cases pass, 0 failures.**

### Cross-domain negative tests

| Topic | Forbidden concept IDs checked | Result |
|---|---|---|
| `Thuật toán Bitcoin` | `artificial_neural_network`, `neural_network`, `genetic_algorithm`, `sorting_algorithms` | **PASS** |
| `Neural Network Forward Propagation` | `bitcoin`, `blockchain`, `sha256`, `genetic_algorithm`, `sorting_algorithms` | **PASS** |
| `Neutron Star Pulsar Spin` | `bitcoin`, `sha256`, `neural_network`, `genetic_algorithm`, `sorting_algorithms` | **PASS** |
| `Recursive Algorithms` | `bitcoin`, `sha256`, `neural_network`, `quantum_entanglement` | **PASS** |
| `Quantum Entanglement` | `bitcoin`, `sha256`, `neural_network`, `genetic_algorithm`, `sorting_algorithms` | **PASS** |
| `Genetic Algorithms` | `bitcoin`, `sha256`, `neural_network`, `quantum_entanglement`, `sorting_algorithms` | **PASS** |
| `Sorting Algorithms` | `bitcoin`, `sha256`, `neural_network`, `quantum_entanglement`, `genetic_algorithm` | **PASS** |

Result: **7/7 negative tests pass.** The Vietnamese Bitcoin case is the explicit regression: it resolves to cryptography/proof-of-work and does not leak neural-network concepts.

---

## 7. M8.11 integration evidence

### Existing lifecycle preserved

M8.11 still uses its 15-state validated lifecycle, atomic per-tenant lock, idempotency/replay, retry/recovery, M8.10 composition, M8.8 mandatory quality gate, M8.9 rendering/packaging, and publishing safety. P1 adds fields and a pre-composition semantic/creative stage; it does not create a second CREATE path or a new UI workflow.

Job fields exposed by P1:

- `p1SemanticUnderstanding`
- `p1CreativeDirection`
- `p1SemanticValid`
- `p1CreativeValid`
- `p1CoverageMode` (`curated` or `legacy_m810`)

Failure semantics:

- No P1 semantic or invalid semantic: warning `P1_COVERAGE_LEGACY`, fall back to existing M8.10, do **not** claim P1 curated. If there is no semantic at all, throw `P1_SEMANTIC_UNAVAILABLE` (recoverable) rather than a generic fallback.
- P1 semantic valid but P1 creative missing/invalid: throw `P1_CREATIVE_UNAVAILABLE` (recoverable) rather than silently substituting a generic direction.
- Legacy M8.10 remains available for uncovered topics; it is explicitly labeled, not claimed as P1.

### P1 integration tests

| Test | Scenario | Evidence |
|---|---|---|
| P1 test 1 | 7-topic benchmark + 7 negatives + Vietnamese Bitcoin IDs | 7/7 pass; Bitcoin has `sha256`, `nonce`, `proof_of_work`, `block_validation`; no `artificial_neural_network` |
| P1 test 2 | Compose M8.7 with P1 direction | `validation.valid=true`; experience has ≥3 scenes; every scene has `creativeDirection`; scene 0 index 0 |
| P1 test 3 | M8.11 one-click CREATE, `Merge Sort Algorithm`, `produceVideo:false` | `COMPLETED`, `p1CoverageMode=curated`, semantic/creative valid, `computer_science/algorithms_merge_sort`, 6 concepts, ≥3 scene directions, experience ID present |
| P1 test 4 | M8.11 one-click CREATE, `Thuật toán Bitcoin`, `produceVideo:false` | `COMPLETED`, `curated`, `cryptography/proof_of_work_hashing`, SHA-256/nonce/PoW/block-validation present, no `artificial_neural_network`, ≥3 scene directions |

### Separate real 20s MP4 integration run

A one-off M8.11 job with `produceVideo:true`, `durationTargetSec:20`, `sceneCount:3`, `audioMode:"music_only"` completed and was inspected through the M8.10 job with the same `experienceId`:

| Observation | Value |
|---|---|
| Job state | `COMPLETED` |
| P1 coverage mode | `curated` |
| P1 semantic valid / creative valid | `true` / `true` |
| P1 domain/subdomain | `computer_science / algorithms_merge_sort` |
| P1 concept count / scene directions | 6 / 3 |
| M8.10 experience ID | same as M8.11 `experienceId` |
| M8.10 scene count | 3 |
| Every M8.10 scene has P1 `creativeDirection` | **true** |
| Scene creative indices | `[0, 1, 2]` |
| Scene creative mediums | `algorithm_animation`, `algorithm_animation`, `scientific_simulation` |
| Quality release decision | `APPROVED_WITH_WARNINGS` |
| Critical quality failures | 0 |
| MP4 validation | `VALID` |
| MP4 dimensions / duration | 1080×1920, 20.016667s |
| MP4 size | 3,962,065 bytes, exists on disk |
| External paid API calls | 0 |

The free LLM/agent attempts in the log failed with `fetch failed` and fell back to template fallback; the P1 curated semantic/creative layer still applied. This is consistent with the zero-paid-calls policy and with the honest fallback model.

### Full M8.11 suite

`npx tsx --test src/m811/m811.test.ts` → **23/23 pass, 0 fail**, including real 18s/60s MP4s, audio-mode behavior, idempotency/retry, quality-gate poisoning, and publishing safety. The P1-specific 20s MP4 run is additional evidence, not a replacement for the suite.

---

## 8. Tests run and exact results

| Command | Result |
|---|---|
| `cd /c/Project/video/server && npx tsc --noEmit` | **exit 0, 0 errors** |
| `npx tsx --test src/m87/m87.test.ts src/m811/unifiedContentVerifier.test.ts src/p1/p1.test.ts` | **30 tests, 9 suites, 30 pass, 0 fail** (6,877.6 ms) |
| `npx tsx --test src/m810/m810.test.ts src/m89/m89.test.ts src/m89/videoExporter.targetDuration.test.ts` | **25 tests, 3 suites, 25 pass, 0 fail** (61,872.6 ms) |
| `npx tsx --test src/m811/m811.test.ts` | **23 tests, 1 suite, 23 pass, 0 fail** (487,335.1 ms) |
| P1 benchmark + negative tests (script) | **7/7 benchmark pass; 7/7 negative pass** |
| One-off M8.11 20s real MP4 with P1 | **COMPLETED**, curated P1 on every M8.10 scene, valid MP4, 0 critical failures |

Notes:

- The P1 core run includes `src/m87/m87.test.ts`, `src/m811/unifiedContentVerifier.test.ts`, and `src/p1/p1.test.ts`.
- The M8.10/M8.9 run includes the full M8.10 suite, the real FFmpeg M8.9 export suite, and the M8.9 target-duration regression suite.
- The M8.11 run is the full 23-test suite; it includes real MP4 and audio-failure cases.
- Full repository suite: **not re-run after P1**. P0 baseline: 914/984 pass, 70 unrelated harness/environment failures. No P1 assertion was weakened to make a test pass.

---

## 9. Actual model/provider and cost behavior

- **P1 semantic/creative:** `source: "curated"`, confidence 0.97/0.96, no model calls. These are typed local contracts, not an LLM inference result.
- **M8.10/M8.11 agent attempts:** logs show `freellm:chat failed ... fetch failed` and `freeAgentChat failed — agent will use template fallback`; prompts.chat was initialized with `mock: true`; no hosted model result was accepted as P1 semantic/creative output.
- **M8.11 one-off:** `externalPaidApiCalls = 0`; audio mode `music_only`; `voiceUsed=false`; local FFmpeg/FFprobe rendering; no paid switch. The M8.11 suite asserts the default `providerPolicy` is `LOCAL_FREE_PREFERRED_NO_PAID_SWITCH`.
- **No Remotion/Three.js/new dependencies.** Existing M8.9 renderer and M8.8 quality gate are preserved.
- The architecture remains free/local-first, with explicit fallback and honest degradation. P1 does not claim local LLM inference; it claims curated deterministic semantic/creative contracts plus the existing pipeline's fallback behavior.

---

## 10. Known limitations

1. **P1 is curated, not generative.** The semantic and creative layers are typed specs for covered domains. They are not an LLM that invents a new semantic or visual direction for an arbitrary unseen topic. Unsupported topics return `null`, trigger `P1_COVERAGE_LEGACY`, and use the existing M8.10 pipeline; they are not claimed as P1 curated.
2. **Topic coverage is bounded.** The benchmark covers seven topics plus the Vietnamese Bitcoin regression and related merge-sort/A*/DNA/projectile specs in the implementation. It is not a universal topic taxonomy or a claim of full domain coverage.
3. **Creative direction is per domain/subdomain**, not per unique phrasing. Two topics in the same subdomain share the same creative spec. This is deliberate for auditability, but it is not a per-unique-topic generative director.
4. **P1 does not render or grade cinematic quality.** It supplies scene directions; M8.7 composes scenes and M8.9 renders. The 20s MP4 is a valid render, not a cinematic/qualitative review.
5. **M8.11 top-level job does not embed the full M8.7 scene list** in the inspected result; the M8.10 job with the same `experienceId` does. P1 integration was verified through the M8.10 job plus the M8.7 composer test.
6. **The one-off MP4 was `APPROVED_WITH_WARNINGS`**, with 0 critical failures. It is not a zero-warning approval.
7. **Full repository suite was not re-run after P1.** P0's 70 unrelated harness/environment failures remain outside P1 scope.
8. **No publish/deploy was performed.** M31/publishing safety remains non-publishing; no real upload occurred.

---

## 11. Git status and preservation evidence

- HEAD before and after: `2bbc6f18a83c4cb82108663cdd0f426401ee62a7`.
- No commit, push, reset, clean, destructive checkout, blanket restore, or overwrite was performed.
- P1 modified tracked files: 6 (`m811/autonomousCreator.ts`, `m811/types.ts`, `m810/orchestrator.ts`, `m810/types.ts`, `m87/composerEngine.ts`, `m87/types.ts`) — 628 insertions / 257 deletions.
- P1 new files: 7 under `server/src/p1/`.
- `git diff --check` on P1 source files: exit 0.
- Pre-existing dirty runtime/data JSON and pre-existing source modifications (`selfImproveRails.ts`, `m69/routes/experienceCreatorRoutes.ts`, P0 files, etc.) were preserved, not reverted.
- `git status` still shows many pre-existing untracked reports/runtime/evolution artifacts. The tree is not clean, but those were not touched by this P1 work.

---

## 12. Stop condition

P1 implementation and evidence collection are complete for the requested scope. No publish, deploy, or real upload was performed. No Remotion/Three.js migration was started. No cinematic-quality claim is made.