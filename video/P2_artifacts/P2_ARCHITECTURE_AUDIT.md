# P2 Phase A — Kiểm toán Kiến trúc & Kế hoạch Triển Khai

**Dự án:** `C:/Project/video` (Universal Education / MathBits)  
**Mốc:** 2026-12-14 (Asia/Ho_Chi_Minh)  
**Phạm vi:** Phase A — discovery/read-only audit; **không** sửa source, test, artifact P1.1–P1.3; **không** chạy lại experiment; **không** cài dependency; **không** commit/push/deploy/publish; **không** bắt đầu P3; **không** tạo sub-agent/external AI/VLM/paid API.

**Trạng thái Phase A:** **AUDIT COMPLETE — P2 IMPLEMENTATION NOT STARTED.**  
Ba artifact mới được tạo: `P2_artifacts/P2_ARCHITECTURE_AUDIT.md`, `P2_artifacts/P2_SKILL_INTEGRATION_MATRIX.md`, `P2_artifacts/PROGRESS.md`. Không có file source/test nào bị sửa.

> **P1.3 acceptance note:** P1.3 report/PROGRESS/test log ghi 38 tests / 4 suites / 38 pass / 0 fail cho 4 file được liệt kê; riêng `p1FailureInjection.test.ts` **chưa được thực thi/import/include** trong command hay log. P2 spec quy định **không mở lại/P1.3 chỉ để sửa gap evidence này**. P2 audit ghi nhận gap lịch sử, không sửa P1.3.

> **Baseline hiện tại:** audit độc lập lịch sử `15_INDEPENDENT_ACCEPTANCE_AUDIT.md` = **PARTIAL PASS**; các repair `16`/`17`/`18` = VERIFIED; `18` ghi full regression 2,026 pass / 0 fail; `20_FINAL...` là pre-#17. Đây là baseline lịch sử, **không** phải claim full pass cho P2 hay cho toàn hệ thống hiện tại.

---

## 0. Executive summary

Hệ thống M1–M8.11 hiện có nền tảng rất đủ mạnh cho P2: one-click M8.11, M8.7 composer, M8.8 15 validators + bounded repair, M8.9 FFmpeg exporter, M8.10 11-stage orchestrator, M8.11 research/QA/render/repair, one-button UI, P1 creative/frame verification, artifact/checkpoint/sidecar systems.

Nhưng P2 target **chưa được đáp ứng đầy đủ**:

1. **17 Skills hiện là spec + routing, không phải skill-level execution.** `server/src/m810/skillRouter.ts` ghi rõ `executionMode: "LOCAL_NODE_SPEC_ONLY"`; runtime dùng 9 BaseAgents (`server/src/agents/agentRegistry.ts`) + các engine M8.1–M8.9 để thực thi. Không có dynamic Cursor `Task` subagent cho từng video production. Đây là **critical gap P2.8**, dù 17/17 `SKILL.md` tồn tại và 17/17 có routing step.
2. **Topic understanding hiện là curated/rule-based**, không phải semantic parser tổng quát. `m810/skillRouter.ts` ưu tiên curated stem registry, ontology/canonical semantic truth, fallback explicit uncertainty. Độ phủ/ambiguous/hybrid/confidence cần test 01–08 và nhiều topic ngoài curated.
3. **Research/fact integrity hiện là local/curated + deterministic**, không phải external web research. `m811/topicAndResearch.ts` dùng niche fact bank, curated stem, domain fact templates, unmatched-topic guard, explicit uncertainty. Đây là điểm tốt về honesty, nhưng P2.2 cần nguồn/permitted source và claim taxonomy mạnh hơn.
4. **Creative director/visual/scene hiện là template + P1 creative direction + M8.7 planner**, không phải AI creative director tổng quát. Creative instruction phải map tới execution handler hoặc bị classify UNSUPPORTED/METADATA_ONLY; P1 contract đã có cơ chế này, nhưng cần audit đầy đủ theo P2.3.
5. **Quality/self-repair hiện là 15 validators M8.8 + bounded repair (default 3, hard cap 5) + unified verifier + optional Grok Vision (OFF by default).** QA chủ yếu deterministic (numbers/units/contradictions/scene delta/freeze/layout/truncation); semantic visual/factual independence chưa có; Grok paid phải giữ OFF theo cost policy.
6. **One-button UI/P2.9 tương đối mạnh:** `/create` và `/` chỉ mount `M811AutonomousCreator`, đúng 1 button CREATE, zero configuration controls; gọi `POST /api/v1/autonomous-creator/create`. Có endpoint `/api/v1/composer/create` lower-level (M8.7 only) — không phải một nút CREATE thứ hai, nhưng là đường API chồng lấn cần tách ownership rõ ràng.
7. **P2 validation 01–08 chưa chạy**; P1.3 failure-injection evidence gap vẫn tồn tại theo policy. P2 không được claim “verified” khi chưa có test/MP4 evidence.

**Kết luận:** kiến trúc nền tảng đáng reuse; P2 nên **mở rộng/adapter**, không rewrite. Ưu tiên P2.1/P2.2 (semantic understanding + research/fact integrity), sau đó P2.3–P2.5 (creative/visual/scene), P2.6–P2.7 (quality/self-repair), P2.8/P2.9 (skill execution contract + single-create integration), P2.10 (validation/final report).

---

## 1. Kiến trúc hiện tại & luồng thực thi thực tế

### 1.1 Các lớp hệ thống

| Lớp | File/module | Vai trò hiện tại |
|---|---|---|
| Semantic knowledge | `server/src/m81/`, M7.9/M7.10 | Canonical semantic truth/topic context; nguồn sự thật cho downstream |
| Simulation/controller | `server/src/m82/`, `m83/`, `m84/`, `m85/`, `m86/` | Mô hình, 2D/3D, algorithm/math/science lab, controller/real-time parameter |
| Composer | `server/src/m87/composerEngine.ts`, `templatesAndPlanner.ts`, `audioAndSubtitles.ts` | Ghép scene, narration/subtitle, interactive bindings, timeline, P1 creative direction |
| Quality/repair | `server/src/m88/qualityEngine.ts`, `validators.ts`, `repairLoop.ts` | 15 validators, weighted score/release gate, bounded repair + revalidate |
| Export | `server/src/m89/videoExporter.ts`, `finalMp4Gate.ts`, `rendering/` | FFmpeg/FFprobe, MP4/SRT, frame preview/sidecar, fallback/verification |
| Orchestrator | `server/src/m810/orchestrator.ts`, `skillRouter.ts`, `types.ts` | 11 stage, routing plan, job state, errors/artifacts |
| Autonomous creator | `server/src/m811/autonomousCreator.ts`, `topicAndResearch.ts`, `agentIntegration.ts`, `unifiedContentVerifier.ts`, `visualFrameQa.ts`, `grokVisionQa.ts` | One-click job, local research, 9 agents, render/QA/repair/export, unified verification, optional Grok |
| UI | `dashboard/src/components/M811AutonomousCreator.tsx`, `dashboard/src/lib/createUiLabels.ts`, `m811OneButtonUi.test.ts` | One-button CREATE, progress/labels/honesty pills |
| Knowledge/skills | `C:/Project/.cursor/skills/<17>/SKILL.md`, `server/src/m810/skillRouter.ts` | 17 canonical skill specs; routing; historical host receipts |

### 1.2 Luồng one-click CREATE

```
Dashboard / hoặc /create
  └─ M811AutonomousCreator (1 button CREATE, zero config)
      └─ POST /api/v1/autonomous-creator/create
          └─ M811AutonomousCreatorService
              ├─ SELECTING_TOPIC (topic queue/curated pool)
              ├─ RESEARCHING (M811 local research + M810 semantic truth)
              ├─ PLANNING (M810 orchestrator / skill routing / P1 creative direction)
              ├─ GENERATING (M810 11 stages → M8.7 composer → M8.1–M8.6 engines)
              ├─ COMPOSING (M8.7 experience/audio/subtitles/interactive bindings)
              ├─ VALIDATING (M8.8 15 validators + bounded repair + unified verifier + optional Grok + subtitle repair)
              ├─ RENDERING (M8.9 FFmpeg/FFprobe, optional post-render Grok Vision)
              ├─ EXPORTING (package/artifacts/version/offline)
              └─ SAVING (frame QA/knowledge/history) → COMPLETED/FAILED/BLOCKED
```

- `M810` có 11 stage: `input_validation`, `semantic_understanding`, `domain_concept_planning`, `engine_skill_routing`, `visualization_model_execution`, `scene_composition`, `audio_subtitle_generation`, `experience_assembly`, `quality_validation`, `automatic_repair_revalidation`, `preview_and_export_prep`.
- `M811` job states: `QUEUED`, `SELECTING_TOPIC`, `RESEARCHING`, `PLANNING`, `GENERATING`, `COMPOSING`, `VALIDATING`, `RENDERING`, `EXPORTING`, `SAVING`, `COMPLETED`, `FAILED`, `CANCELLED` (xem `server/src/m811/autonomousCreator.ts`, `server/src/m811/types.ts`).
- Endpoint lower-level `POST /api/v1/composer/create` chỉ gọi `M87` compose; không phải one-click full pipeline. Dashboard/one-click dùng `/api/v1/autonomous-creator/create`. Đây là **đường API chồng lấn**, không phải UI thứ hai; cần ownership rõ ràng để tránh dual maintenance.
- `createUiLabels.ts` xác nhận một button, stage labels, audio/provider honesty, no second CREATE; `m811OneButtonUi.test.ts` kiểm tra exactly one CREATE button, zero forms/inputs, only `M811AutonomousCreator` on `/create` and `/`.

### 1.3 Skill/agent layer — điểm mấu chốt

- `server/src/m810/skillRouter.ts`:
  - `CANONICAL_17_SKILLS`: 17 skill IDs/specialties.
  - `inspectCanonical17SkillsOnDisk()`: kiểm tra 17 `SKILL.md`; `executionMode: "LOCAL_NODE_SPEC_ONLY"`.
  - `buildTraceableRoutingPlan()`: 17 routing steps, chọn skill/relevant engine theo domain; `3d-motion-designer` chỉ khi M8.3 recommends 3D/optional 3D; `video-rendering-engineer`/`algorithm-video-creator` chỉ khi `outputFormat === "video_mp4"`.
  - `skillExecutionMode` luôn là `LOCAL_NODE_SPEC_ONLY`: **skill là spec, engine là thực thi**.
- `server/src/m811/agentIntegration.ts` + `server/src/agents/agentRegistry.ts`:
  - 9 BaseAgents: `ManagerAgent`, `TrendHunterAgent`, `ResearchAgent`, `ScriptwriterAgent`, `StoryboardAgent`, `VisualGeneratorAgent`, `VideoGeneratorAgent`, `QAInspectorAgent`, `GrowthOptimizerAgent`.
  - Đây là runtime intelligence/agent pipeline; **không** phải 17 skill subagents.
- Historical evidence:
  - `docs/17-skill-parallel-overhaul/01_SKILL_CAPABILITY_AUDIT.md` ghi 17/17 `SKILL.md`, 17/17 selected/executed/verified, 26 host `Task` subagents/28 receipts cho audit/fix.
  - `docs/project-knowledge/05_SKILLS_REFERENCE.md` nêu rõ: backend HTTP dùng deterministic routing + M8 engines, **không** sinh Cursor `Task` subagent động cho từng video.
  - Đây là sự khác biệt **historical host-mediated (audit/fix)** vs **current production backend (spec/routing + engines)**. Code hiện tại là bằng chứng mạnh hơn cho trạng thái runtime.

### 1.4 Job state/checkpoint/artifact

- M8.10/M8.11 lưu job record, stage status/duration/attempts/cache/error, artifacts, versions, sidecars, quality report, repair history.
- M8.8 repair: preserve original, apply bounded repair, revalidate, record history; default 3 iterations, hard cap 5; không claim resolved nếu revalidate không confirm.
- M8.9 export: FFmpeg/FFprobe, MP4/SRT, frame preview, sidecar, fallback/verification; P1 frame verification/execution contract dùng cho P1.1–P1.3.
- Artifact/quality evidence được ghi dưới `P1_3_artifacts/` (P1.3) và các experiment folders; P2 sẽ dùng cùng quy tắc: evidence file + raw log, không chỉ metadata.

### 1.5 Quality/self-repair/export hiện tại

- **M8.8:** 15 modular validators; `M88QualityReportStore`; `validateAndRepair`; release gate; critical issues block; weighted score; repair history; preserve original.
- **M8.11 unified verifier:** layers: `scientific_fact_check`, `subtitle_localization`, `visual_frame_qa`, `grok_vision_qa` (optional), `media_release_gate` (audio truthfulness, subtitle timing, duration/artifact, M8.8 critical gate).
- **Visual Frame QA:** deterministic frame delta/motion/freeze/layout/text truncation; **không** phải semantic content understanding. Grok Vision: optional, paid Grok/xAI OFF by default (`M811_GROK_VISION_QA=0/off` default; local Ollama Vision fallback nếu cấu hình). Cost policy: `paidGrokXaiDefault=off`; UI hiển thị “local/free preferred · $0 CREATE paid switch” / “cost control (Grok off)”.
- **M8.9:** FFmpeg/FFprobe, MP4/SRT, frame preview/sidecar, P1 frame verification, fallbacks; exit code FFmpeg không đủ để claim high-quality.
- **P1.3:** 38/38 four documented suites; experiment 01–08 evidence; riêng failure-injection test chưa thực thi; P2 không reopen.

---

## 2. Năng lực có thể tái sử dụng

| Năng lực | Evidence | Ghi chú reuse |
|---|---|---|
| M8.1–M8.6 simulation/controller/plugins | code/tests P1/P2 historical | Tái sử dụng domain plugins, không clone |
| M8.7 composer/planner/audio/subtitles/interactive bindings | `composerEngine.ts`, tests | Giữ scene/model binding, timeline, P1 creative direction |
| M8.8 15 validators + bounded repair | `qualityEngine.ts`, `validators.ts`, `repairLoop.ts` | Giữ 15 validators, cap 5, revalidate, preserve original |
| M8.9 FFmpeg/FFprobe/export/sidecar | `videoExporter.ts`, P1.3 experiment | Giữ codec/stream/frame preview/sidecar/fallback |
| M8.10 11-stage orchestrator/routing/job state | `orchestrator.ts`, `skillRouter.ts`, types | Giữ stage/parallel/deps/errors/artifacts |
| M8.11 one-click/research/9 agents/QA/export | `autonomousCreator.ts`, `topicAndResearch.ts`, `agentIntegration.ts`, verifier | Giữ one-button/job/repair/QA/export; bổ sung skill execution contract |
| One-button UI | `M811AutonomousCreator`, `createUiLabels`, one-button test | Giữ exactly one CREATE/zero config; không tạo nút thứ hai |
| P1 creative/frame verification | P1.1–P1.3 artifacts/code | Giữ P1 contract; P2 map creative instruction tới handler/unsupported |
| 17 skill specs | `C:/Project/.cursor/skills` + docs | Dùng như specification/routing, không clone; bổ sung execution contract |
| Historical audits/fixes/regressions | `docs/17-skill-parallel-overhaul/15–20`, P1.3 artifacts | Học cách audit/evidence; không copy claim |

---

## 3. Missing capabilities / gaps theo yêu cầu P2

| P2 requirement | Hiện trạng | Gap/risck | Evidence |
|---|---|---|---|
| P2.1 Deep topic understanding | Curated stem registry, M8.1/M8.3/M8.5 semantic truth, domain routing, explicit uncertainty; fallback generic | Không có semantic parser tổng quát; độ phủ/ambiguity/hybrid/confidence/limitations cần test 01–08 + topic ngoài curated; nguy cơ fallback/generic | `skillRouter.ts` 83+; `topicAndResearch.ts`; `m810/types.ts` |
| P2.2 Research/fact integrity | Local/curated fact bank, domain fact templates, unmatched-topic guard, deterministic fact check; explicit uncertainty | Không external web/permitted source; claim taxonomy/citation/source reliability chưa đầy đủ; fact check là rule-based, không independent verification; không được claim external research | `topicAndResearch.ts` 1075+; `unifiedContentVerifier.ts` `runScientificFactCheck`; docs honesty |
| P2.3 AI creative director | P1 creative direction + M8.7 templates/planner; 2D/3D mode; curated topics | Không có creative director tổng quát; creative instruction có thể metadata/unsupported; cần map 1:1 tới handler hoặc UNSUPPORTED; adaptive style/color/camera/audio strategy chưa toàn diện | `m87/composerEngine.ts` 70–98/99+; P1 contract; `m810/skillRouter.ts` |
| P2.4 Domain-aware visualization | M8.1–M8.6 plugins, curated stems, algorithmViz/math/science labs, 2D/3D; generic fallback | Độ phủ ngoài curated/generic; consistency object identity/spatial/math relationships chưa được chứng minh rộng; visual relevance chưa có semantic QA | `m87`, `m81–m86`, `visualFrameQa.ts`; P1.3 MP4 evidence |
| P2.5 Scene intelligence/storytelling | M8.7 templates/planner; viral 3-beat vs educational multi-scene; scene count/duration; curated topics | Không có engine storytelling tổng quát; generic/curated fallback; narrative/visual/narration consistency chưa được test rộng; tránh lặp/empty scene cần heuristic/test | `m87/templatesAndPlanner.ts`, `composerEngine.ts`; `topicAndResearch.ts` viral registry |
| P2.6 Visual quality/production | M8.8 15 validators, M8.9 export, P1 frame verification, deterministic measurements; optional Grok | Semantic visual QA không có; Grok optional/paid off; text/layout/freeze/delta deterministic; không PSNR/SSIM substitute; cần actual MP4 01–08 + unverified properties | `m88`, `m89`, `visualFrameQa.ts`, `grokVisionQa.ts`, P1.3 artifacts |
| P2.7 Autonomous QC/self-repair | M8.8 15 validators + bounded repair 3/5 + revalidate; unified verifier; optional Grok; blocked honest | Semantic/factual independence chưa có; repair chỉ low-risk deterministic; Grok optional; cần defect injection/repair integrity/MP4 evidence; không infinite loop | `m88/repairLoop.ts`, `qualityEngine.ts`, `unifiedContentVerifier.ts` |
| P2.8 Integrate all 17 skills | 17/17 SKILL.md + 17/17 routing steps; 9 BaseAgents + M8 engines; historical host receipts for audits/fixes | **Critical gap:** production backend không execute 17 skills as skill agents; `LOCAL_NODE_SPEC_ONLY`; skip reasons không được record; cần skill execution contract/receipt/structured output/skip policy; không blind invoke | `skillRouter.ts` 22–67/1216–1446; `agentRegistry.ts`; `05_SKILLS_REFERENCE.md`; `01_SKILL_CAPABILITY_AUDIT.md` |
| P2.9 Single-create integration | One button, zero config, `/api/v1/autonomous-creator/create`; lower-level `/api/v1/composer/create` | Hai API create paths; cần ownership/consolidation; không tạo nút/btn thứ hai; regression one-button/legacy | `experienceCreatorRoutes.ts` 39+/743+; `m811OneButtonUi.test.ts`; `createUiLabels.ts` |
| P2.10 Validation/acceptance | P1.3 38/38 four suites; experiment 01–08 evidence; baseline partial pass/repairs | P2 01–08 chưa chạy; failure-injection P1.3 unverified; cần MP4/semantic/visual/execution/repair/regression/cost evidence; không claim vision semantic nếu không dùng | `P1_3_artifacts/*`, `docs/.../15–20`, experiment logs |

**Status legend:** `SPEC+ROUTING` = spec/routing only; `ENGINE-EXECUTED` = M8 engine performs; `HISTORICAL HOST` = past host-mediated audit/fix receipt; `P2.8 GAP` = critical execution gap; `P2 NOT STARTED` = no implementation/test.

---

## 4. Duplicate/overlapping modules

- **M8.7 composer vs M8.11 agent pipeline:** M8.7 là engine composition; M8.11 là orchestration/QA/export. Không xóa M8.7; gán ownership: M8.7 = scene/audio/subtitle/interactive composition; M8.11 = job/research/QA/repair/export orchestration.
- **M8.10 vs M8.11:** M8.10 = 11-stage experience orchestrator; M8.11 = one-click job layer. Giữ M8.10 cho experience/job; M8.11 cho topic selection/research/render/QA/export; tránh hai luồng stage khác nhau.
- **M8.8 vs unified verifier/Grok:** M8.8 = 15 validators/release gate; unified verifier = cross-layer media/audio/subtitle/artifact/grok/Grok. Giữ M8.8 as primary gate; unified verifier as final media release gate.
- **M8.9 vs video agent:** M8.9 = exporter; video agent = generation/composition; không dùng M8.9 để thay thế generation.
- **9 BaseAgents vs 17 skills:** 9 agents = runtime intelligence; 17 skills = specs/routing. P2.8 cần adapter/execution contract, không biến 17 thành 17 agent spam.
- **Lower-level composer vs full M811:** `/api/v1/composer/create` = M8.7 only; `/api/v1/autonomous-creator/create` = full one-click. Giữ lower-level cho internal/tests; một UI button.

---

## 5. Bottlenecks & quality weaknesses

1. **Latency/orchestration complexity:** M810 11 stages + 9 agents + M811 9 job stages + optional Grok/re-render; cần stage timing/parallel/cache/bounded retries; đo bằng thực tế, không giả định.
2. **Coverage:** curated templates mạnh cho topic có registry; topic ngoài curated có thể fallback generic/uncertain; cần 01–08 + adversarial/ambiguous/hybrid tests.
3. **QA semantics:** deterministic fact/visual checks có thể miss semantic/factual errors; Grok optional/paid off; local Ollama Vision capability phải honest; không claim semantic accuracy nếu không dùng model.
4. **Skill/agent mismatch:** 17 specs vs 9 agents vs engines; cần adapter/receipt/skip policy để tránh “17/17 selected” bị hiểu là “17/17 executed”.
5. **Duplicate maintenance:** hai create API, M8.10/M8.11, M8.8/unified verifier; cần ownership/contract tests, không merge vội.
6. **Cost/provider:** Grok/xAI paid OFF by default; local Ollama/LLM capability hạn chế; phải kiểm tra default/off và không tự switch paid; no paid VLM/image.
7. **P1.3 evidence gap:** failure-injection test chưa execute; P2 không reopen; P2 final report phải tách P1.3 historical gap.
8. **Dirty tree/artifacts:** repo có nhiều dirty/untracked; P2 không reset/clean/checkout/restore; chỉ thêm P2_artifacts và change có kiểm soát; P1.1/P1.2/P1.3 preserved.
9. **Skill files ngoài repo:** 17 canonical skills ở `/c/Project/.cursor/skills` (junction `.cursor/skills`); P2 cần packaging/reference contract nếu deploy; không copy/sync ngầm.
10. **Licensing/media:** music/audio/subtitle/artifact license/attribution; không publish/upload; P2 phải preserve provenance.

---

## 6. Current 17-skill integration status (tóm tắt; chi tiết trong matrix)

| Chỉ số | Trạng thái |
|---|---|
| `SKILL.md` tồn tại/hợp lệ | **17/17** (canonical education skills; 17 gold-trading + review-video ngoài scope P2) |
| Routing steps | **17/17** có bước trong `buildTraceableRoutingPlan`; per-job chọn subset; 3D/video conditional |
| Actual skill-level execution in one-click backend | **0/17** — `LOCAL_NODE_SPEC_ONLY`; engine M8/9 agents thực thi |
| Runtime agents | **9/9** BaseAgents (`agentRegistry.ts`) |
| Historical host-mediated execution | **17/17** có receipt lịch sử cho audit/fix (26 subagents/28 receipts); **không** phải per-video production |
| Skip reasons | **0/17** được ghi rõ cho skill không được chọn; routing plan chỉ có selected steps |
| P2.8 status | **PARTIAL at spec/routing + CRITICAL GAP at execution**; strict P2.8 “all 17 participate” chưa đạt |

**Điểm cốt lõi:** docs `01_SKILL_CAPABILITY_AUDIT` ghi 17/17 EXECUTED/VERIFIED là **historical host-mediated audit/fix**; `05_SKILLS_REFERENCE` và code `skillRouter.ts` nói backend dùng routing + engines, không dynamic Cursor Task subagents. P2.8 phải tách rõ: **EXISTS / SELECTED / INVOKED / EXECUTED / VERIFIED**. Hiện: EXISTS 17/17, SELECTED theo routing, INVOKED/EXECUTED trong production 0/17, VERIFIED lịch sử cho audit/fix. Không được dùng historical receipt để claim production 17/17.

---

## 7. Recommended P2 architecture

### 7.1 Luồng mục tiêu

```
One-button CREATE
  → P2.1 Topic Understanding (semantic/hybrid/ambiguity/confidence/limitations)
  → P2.2 Research & Fact Integrity (source/uncertainty/claim taxonomy)
  → P2.3 Creative Director (visual identity/color/camera/lighting/motion/audio strategy)
  → P2.4 Visualization Registry (domain/algorithm/math/AI/physics/biology/astro...)
  → P2.5 Scene Intelligence/Storytelling (purpose/one idea/narration/visual/transition)
  → M8.1–M8.9 engines (reuse, không clone)
  → P2.6/P2.7 Quality Gate + bounded targeted repair + revalidate
  → M8.9 export/package/version
  → M8.11 post-render QA/unified verifier/subtitle repair/final MP4 only if gate passes
```

### 7.2 Skill execution contract (P2.8)

```
17 Skill specs (SKILL.md)
  → Skill Registry/Adapter (17 adapters, không clone)
  → RoutingPlan (selected + skip reason + dependencies + parallel groups)
  → Skill Execution (deterministic M8 adapter/local model optional; no paid)
  → Structured Output (schema/version/evidence/receipt)
  → Shared Job State (no overwrite; preserve decisions)
  → QA/Receipt (actual execution evidence; skip/unsupported explicit)
```

- Mỗi skill phải có: role, inputs, outputs, schema, dependencies, execution mode, engine/tool, skip reason policy, evidence/receipt, failure/repair behavior.
- Không blind invoke 17; chỉ chọn relevant; ghi rõ skip reason.
- Không tạo 17 agent/subagent; dùng adapter/M8 module/local model nếu cần; cost $0.
- Không mark VERIFIED nếu không có execution evidence; metadata/routing ≠ execution.

### 7.3 Nguyên tắc

- Một nút CREATE; không app/module thứ hai; giữ M1–M8.11.
- Reuse M8 engines; adapter P2, không rewrite.
- Evidence over metadata: source file, test, log, MP4/FFprobe, frame QA, receipt.
- Unsupported/METADATA_ONLY/UNVERIFIED là trạng thái hợp lệ; không che.
- Bounded repair (default 3/hard cap 5), revalidate, preserve original, no infinite loop.
- $0 paid APIs; Grok/xAI/Vision OFF by default; local/free preferred; no automatic paid switch.
- Không destructive Git/reset/clean/checkout/restore; không commit/push/deploy/publish/P3; không TikTok publish.
- P1.3 gap không reopen; P1.1/P1.2/P1.3 preserved.

---

## 8. Files likely to modify (P2 implementation, sau khi audit/plan được duyệt)

| File/module | Lý do | Rủi ro/giới hạn |
|---|---|---|
| `server/src/p2/**` (new) | semantic understanding/research/creative/visualization/scene/quality adapters | Tạo mới, test riêng; không phá M8 |
| `server/src/m810/skillRouter.ts` | skill execution contract, skip reasons, routing evidence | Sửa routing/validators; regression M8.10 |
| `server/src/m811/agentIntegration.ts` | 9 agents + skill adapters/structured outputs | Agent behavior/prompt; cost/free policy |
| `server/src/m811/autonomousCreator.ts` | integrate P2 stages/evidence/repair/export | Job state/retry; P1.3/P2 regression |
| `server/src/m810/orchestrator.ts` | stage evidence/parallel/routing integration | Stage behavior; regression |
| `server/src/m87/composerEngine.ts` | creative/visual/scene adapter/P1 direction | Scene/model binding; P1.1–P1.3 |
| `server/src/m811/topicAndResearch.ts` | semantic/research/uncertainty/fact integrity | Research honesty/coverage; no external claim |
| `server/src/m811/unifiedContentVerifier.ts` | verification layers/evidence/blocking | Gate behavior; false positives/negatives |
| `server/src/m811/visualFrameQa.ts` | visual QA enhancements (if needed) | Deterministic vs semantic; cost |
| `server/src/m88/qualityEngine.ts`, `validators.ts`, `repairLoop.ts` | 15 validators/repair/quality gate | Regression; cap/repair integrity |
| `server/src/m89/videoExporter.ts` | export/evidence/fallback | FFmpeg/MP4/P1.3; no silent fallback |
| `dashboard/src/components/M811AutonomousCreator.tsx`, `createUiLabels.ts` | single-create/labels/honesty | One-button/UI regression; no second button |
| `src/agents/agentRegistry.ts` | if adding skill adapters/agent mapping | Agent catalog/behavior |
| `P2_artifacts/**` (new) | audit/matrix/progress/reports/test logs | Docs only; no source |

**P1.3 constraint:** không sửa `P1_3_artifacts/*`/P1.3 source chỉ để giải historical failure-injection gap. Nếu P2 cần touch P1.3 integration points, tách riêng, có regression/approval; P1.1/P1.2/P1.3 implementation/artifacts phải được preserve.

---

## 9. Risks, compatibility, stop conditions

- **Paid APIs/Grok:** paid Grok/xAI OFF by default; local Ollama/LLM hạn chế; không auto switch; no paid VLM/image. Risk: quality/coverage giảm nếu local model không đủ; phải honest “unsupported/not tested”.
- **Destructive changes:** không reset/clean/checkout/restore; dirty tree có user modifications; chỉ thêm P2_artifacts/change có kiểm soát; P1.1/P1.2/P1.3 preserved.
- **P1.3 gap:** failure-injection test unverified; P2 không reopen; P2 final report phải ghi rõ.
- **Semantic/factual risk:** curated/template bias; generic fallback; need adversarial topics, hybrid/ambiguous, domain isolation, no unrelated subject; no fabricated statistics/citations.
- **Visual/QA risk:** deterministic checks miss semantic; Grok optional; local Vision capability; no claim without model/evidence.
- **Repair risk:** low-risk/bounded; preserve original; revalidate; no destructive/auto-patch; stop if undiagnosable.
- **Compatibility:** M1–M8.11, P1.1–P1.3, one-button UI, existing MP4/artifacts, 9 agents, 17 specs; regression/full suite; no P3.
- **Stop conditions:** risk to production; missing dependency; local model cannot support; dirty file ambiguity; undiagnosable test failure; provider rate limit unrecoverable; never delete work/weaken tests.

---

## 10. Prioritized implementation plan (Phase A complete)

| Phase | Scope | Key files | Tests/evidence | Acceptance | Risk/effort |
|---|---|---|---|---|---|
| **B — P2.1/P2.2** | Topic understanding + research/fact integrity; structured knowledge representation; domain/hybrid/ambiguity routing; 01–08 corpus | `server/src/p2/semanticUnderstanding.ts`, `researchIntegrity.ts`; modify `skillRouter.ts`, `topicAndResearch.ts`, `autonomousCreator.ts` | Deterministic unit/integration; 01–08; ambiguous/hybrid; no external claim; maybe 2 MP4 smoke | A semantic correctness; B fact integrity; D execution integrity; H cost | High coverage/hybrid; medium latency |
| **C — P2.3/P2.4/P2.5** | Creative director; visualization registry; scene/storytelling; adaptive style/color/camera/lighting/motion/audio; 01–08 MP4 | `p2/creativeDirector.ts`, `visualizationRegistry.ts`, `scenePlanner.ts`; modify `m87`, P1 direction | Visual relevance/scene consistency tests; 01–08 MP4/FFprobe/frame evidence; unsupported handling | B visual relevance; C scene consistency; D execution integrity; G legacy | High creative/design; medium render cost/time |
| **D — P2.6/P2.7** | Production quality/self-repair; deterministic metrics + optional Grok/local vision; bounded repair/revalidate; P1 evidence | `p2/qualityGate.ts`, `boundedRepair.ts`; modify `m88`, `unifiedContentVerifier`, `visualFrameQa`, `videoExporter` | Defect injection (bitcoin neural/units/subtitle), repair integrity, 01–08 MP4; no infinite loop | E quality control; F repair integrity; G legacy | Medium/high QA; Grok off/local only |
| **E — P2.8/P2.9** | 17-skill execution contract/adapters; routing + skip reasons; structured outputs/receipts; single-create integration/ownership | `p2/skillExecution.ts`; modify `skillRouter`, `agentIntegration`, `autonomousCreator`, routes/UI if needed | 17 skills matrix/execution receipts; skip reasons; no redundant calls; one-button/legacy regression; cost policy | G legacy compatibility; H cost; P2.8/P2.9 | High integration; low paid risk if adapters |
| **F — P2.10** | Full validation: 01–08 MP4, hybrid/ambiguous, failure/repair, regression, final report/acceptance | `P2_artifacts/P2_TEST_REPORT.md`, `P2_FINAL_REPORT.md`, logs/MP4 evidence | Full targeted tests; real MP4/FFprobe/frame; P1.3 gap noted; no P3/commit/deploy/publish | A–H; final status implemented/tested/verified/partial/unsupported/not tested/blocked | High validation; preserve baseline |

**Validation topics:** 01 Bitcoin Proof of Work; 02 Neural Network Forward Propagation; 03 Dijkstra; 04 Quadratic Equations; 05 Neutron Star Pulsar Spin; 06 Photosynthesis; 07 Newton's Laws of Motion; 08 DNA Replication. Kèm hybrid/ambiguous cases (Bitcoin hybrid; pulsar hybrid; ambiguous topic with/without context) and unsupported instruction handling.

**Acceptance:** A semantic correctness (no silent unrelated subject); B visual relevance; C scene consistency; D execution integrity (no metadata-as-executed); E quality control (technical defects before completion); F repair integrity (bounded/targeted/verified); G legacy compatibility; H cost ($0/no paid APIs). Deterministic tests + actual MP4 exports; no vision-model semantic claim unless actually used; no PSNR/SSIM substitute.

**Stop conditions:** risk to production; missing dependency; local model cannot support; dirty file ambiguity; undiagnosable failure; rate limit unrecoverable; never delete/weaken tests.

---

## 11. Phase B recommendation / next action

Phase A đã hoàn thành. Phase B (P2.1/P2.2) là ưu tiên cao nhất vì P2.1 là core mission; nó tạo nền cho P2.3–P2.7 và validation. Đề xuất batch 1 (không lớn):

1. Tạo `P2_artifacts` plan/acceptance corpus + semantic knowledge representation schema (topic/domain/subdomain/core concepts/entities/relationships/mechanisms/objectives/prerequisites/misconceptions/facts/visualization/selected interpretation/confidence/limitations).
2. Implement deterministic topic understanding adapter: curated registry + M8.1/M8.3/M8.5 semantic truth + explicit ambiguity/hybrid/confidence/limitations/fallback; không external claim.
3. Implement research/fact integrity adapter: local/curated fact bank + domain templates + unmatched guard + claim/uncertainty/source metadata; không claim external web.
4. Wire routing/evidence into M8.10/M8.11; giữ 9 agents/M8 engines; thêm skill execution contract plan (không phải implementation 17/17 ngay).
5. Tests: 01–08 + hybrid/ambiguous/unsupported; schema/routing/uncertainty; cost policy; P1.3/P1.1/P1.2 regression; no experiment rerun.

**Next action:** nếu đồng ý, bắt đầu Phase B batch 1; nếu muốn, có thể 1) bắt đầu ngay B, 2) chỉ làm audit sâu P2.1 trước, 3) điều chỉnh scope/plan. Không bắt đầu implementation khi chưa chọn.

**P2 không bắt đầu P3; không commit/push/deploy/publish; không TikTok publish; không paid API.**