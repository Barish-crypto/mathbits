# P2 — Skill Integration Matrix (17 Canonical Skills)

**Dự án:** `C:/Project/video`  
**Phạm vi:** Phase A discovery/planning; **không** implementation P2.  
**Ngày:** 2026-12-14 (Asia/Ho_Chi_Minh)  
**Skill specs:** `C:/Project/.cursor/skills/<skillId>/SKILL.md` (junction `C:\Project\video\.cursor\skills\`).  
**Scope:** 17 canonical education skills. 17 `gold-*` trading skills và `review-video` ngoài scope P2; không được nhầm vào 17/17.

---

## 1. Kết luận nhanh

- **17/17 `SKILL.md` tồn tại** và có frontmatter hợp lệ (`name`, `description`).
- **17/17** có routing step trong `buildTraceableRoutingPlan` (`server/src/m810/skillRouter.ts`): `route_orchestrate`, `route_research`, `route_domain_engine` (chia AI/math/science/algorithm), `route_spatial` (conditional), `route_script_storyboard`, `route_storyboard`, `route_interactive_design`, `route_audio_subtitles`, `route_fact_check`, `route_qa_gate`, `route_safe_repair`, `route_platform_packaging`, `route_video_render`, `route_video_workflow`.
- **Hiện tại runtime một-click không execute 17 skills như skill agents.** `skillExecutionMode: "LOCAL_NODE_SPEC_ONLY"`; engine M8.1–M8.9 + 9 BaseAgents (`server/src/agents/agentRegistry.ts`) thực thi. Đây là **P2.8 critical execution gap**.
- **Historical host-mediated:** 17/17 có receipt lịch sử cho audit/fix (26 Cursor `Task` subagents / 28 receipts trong `01_SKILL_CAPABILITY_AUDIT.md`); đây **không** phải execution production từng video.
- **Skip reasons:** routing plan hiện chỉ ghi selected skills; không ghi lý do skill không được chọn. P2.8 cần skip-reason policy và execution receipt.
- **Không blind invoke 17:** chỉ chọn skill relevant; ghi skip reason; tránh redundant calls; không overwrite quyết định của skill khác; shared job state.

### Status legend

| Nhãn | Nghĩa |
|---|---|
| `SPEC+ROUTING` | `SKILL.md` tồn tại + có routing step; engine/agent nearest capability thực thi; **chưa** có skill-level execution contract/receipt |
| `ENGINE-MAPPED` | Đã có engine/agent nearest capability; vẫn cần skill execution contract |
| `HISTORICAL HOST` | Có receipt host-mediated lịch sử cho audit/fix; không phải production per-video |
| `P2.8 GAP` | Critical gap: P2.8 “all 17 participate” strict chưa đạt |
| `P2 NOT STARTED` | Chưa implement/test P2 |

---

## 2. Ma trận 17 skills

| # | Skill ID | Role / trách nhiệm | Inputs | Outputs | Dependencies | Current routing step / nearest runtime engine | Current execution mode | Historical host evidence | P2 target execution contract | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| 01 | `algorithm-video-creator` | Orchestrator workflow video education; điều phối research/script/storyboard/render/audio/QA; product defaults | Topic, audience, format, constraints, job state | Production job/plan, orchestration plan, final MP4/package | 02, 03, 08, 09, 10, 11 | `route_video_workflow` (MP4 only) / M8.9 MP4+SRT + M8.11 job orchestration | `SPEC+ROUTING`; engine executes job/export, not skill agent | Yes — historical host receipt (audit/fix) | Orchestrator adapter: one job lifecycle, dependency schedule, skip/unsupported reasons, no redundant fan-out; receipt + structured plan | `SPEC+ROUTING; P2.8 GAP` |
| 02 | `algorithm-researcher` | Research/domain classification/fact discovery; structured knowledge; source/uncertainty | Raw topic, language, audience, constraints | `M810SemanticTruth`, `M811ResearchRecord`/claims, domain verification checks | 12 | `route_research` / M7.9/M7.10 semantic layer + M8.11 local research | `SPEC+ROUTING`; M8.11 research engine, not skill agent | Yes — historical host receipt | Research adapter: curated/external permitted source metadata, claim taxonomy, uncertainty, no fabricated stats/citations; receipt | `SPEC+ROUTING; P2.8 GAP` |
| 03 | `algorithm-animator` | Algorithm/data-structure state visualization, step animation, deterministic simulation | Algorithm spec, inputs, scene/model state | Frame/step states, animation plan, simulation output | 02, 04 | `route_domain_engine` fallback / M8.2/M8.4 + M8.6 | `SPEC+ROUTING`; M8.2/M8.4 engine, not skill agent | Yes — historical host receipt | Deterministic simulator/animation adapter; state model, time/step, evidence; no generic stock visuals | `SPEC+ROUTING; P2.8 GAP` |
| 04 | `mathematics-visualizer` | Math theorem/formula/function visualization, graphs/Fourier/transform, 2D/3D math | Expressions, functions, parameters, domain/range | Graph/data, transform/Fourier data, scene visuals | 12 | `route_domain_engine` math / M8.4 + M8.6 | `SPEC+ROUTING`; M8.4 engine, not skill agent | Yes — historical host receipt | Math visualization adapter; formula/graph/transform correctness, units/limits, evidence; no decorative-only visuals | `SPEC+ROUTING; P2.8 GAP` |
| 05 | `physics-simulator` | Physics/law modeling, numerical simulation, SI units, astrophysics/quantum care | Physical parameters, initial conditions, domain | RK4/state/energy/trajectory, verification checks | 12 | `route_domain_engine` science / M8.5 + M8.6 | `SPEC+ROUTING`; M8.5 engine, not skill agent | Yes — historical host receipt | Physics/simulation adapter; equations/units/assumptions/uncertainty; no unrelated domain fallback | `SPEC+ROUTING; P2.8 GAP` |
| 06 | `ai-visualization-engineer` | AI/ML/neural network/transformer/LLM visualization, signal flow/training/inference | Architecture, weights/activations, inputs, scene | Forward/backward states, layer/network visuals, simulation output | 02, 04 | `route_domain_engine` AI / M8.1 + M8.2 + M8.6 | `SPEC+ROUTING`; M8.1/M8.2 engine, not skill agent | Yes — historical host receipt | AI visualization adapter; architecture/activation/parameter correctness, deterministic where possible, evidence | `SPEC+ROUTING; P2.8 GAP` |
| 07 | `3d-motion-designer` | 3D spatial geometry, camera/lighting/materials, cinematic motion; 2D fallback | Storyboard/scene geometry, mode (2D/3D/optional 3D) | 3D scene/camera/motion description, render/compose inputs | 03–06, 09 | `route_spatial` conditional / M8.3 2D/3D engine | `SPEC+ROUTING`; M8.3 conditional, not skill agent | Yes — historical host receipt | Conditional 3D adapter: only when M8.3 recommends 3D/optional 3D; 2D fallback; camera/lighting/motion evidence | `SPEC+ROUTING; P2.8 GAP` |
| 08 | `educational-scriptwriter` | Pedagogical script/hook/explanation/narration structure; synchronized captions | Verified facts/research, audience, depth, duration | Scene script, hook, narration, caption cues | 02, 12 | `route_script_storyboard` / M8.7 + Storyboard | `SPEC+ROUTING`; M8.7/audio engine, not skill agent | Yes — historical host receipt | Script adapter: pedagogy/hook/one idea/scene purpose, narration-subtitle sync, unsupported/plain text handling; evidence | `SPEC+ROUTING; P2.8 GAP` |
| 09 | `storyboard-architect` | Scene planning/composition/camera/timing/transitions; visual storytelling | Script, model/scene states, duration | `M87ComposedExperience` scenes/timeline/parameter bindings | 07, 08 | `route_storyboard` / M8.7 Multi-Modal Scene Planner | `SPEC+ROUTING`; M8.7 planner, not skill agent | Yes — historical host receipt | Storyboard adapter: scene purpose/one idea/visual/transition/timing, stable sceneIds/model refs, no empty/decorative scenes; evidence | `SPEC+ROUTING; P2.8 GAP` |
| 10 | `video-rendering-engineer` | FFmpeg/WebCodecs/compositing/encoding, MP4/SRT, FFprobe/quality evidence | `M87ComposedExperience`, music, subtitles, render settings | `experience.mp4`, cover/preview, SRT, sidecar, stream/quality report | 07, 09, 11 | `route_video_render` / M8.9 Video Exporter | `SPEC+ROUTING`; M8.9 exporter, not skill agent | Yes — historical host receipt | Render/QA adapter: deterministic FFmpeg/FFprobe, no silent fallback, preserve original/repaired, evidence; optional paid render off | `SPEC+ROUTING; P2.8 GAP` |
| 11 | `audio-narration-engineer` | TTS narration, music/mixing, loudness, subtitle sync, audio mode/fallback honesty | Script, scene durations, music history, audio mode | Audio mix/TTS, SRT/VTT, timing/loudness report | 08 | `route_audio_subtitles` / M8.7 Audio/Subtitle + M14 | `SPEC+ROUTING`; M8.7/M14 engine, not skill agent | Yes — historical host receipt | Audio adapter: voice/music modes, fallback honesty, sync/loudness, no fabricated audio; evidence | `SPEC+ROUTING; P2.8 GAP` |
| 12 | `scientific-accuracy-fact-checker` | Scientific/math/crypto verification, formulas/units/tautology SHA-256, assumptions/uncertainty | Script/simulation/research, numbers/claims | Verification results/defects/repair recommendations | 02 | `route_fact_check` / M8.8 Quality Engine | `SPEC+ROUTING`; M8.8 validator, not skill agent | Yes — historical host receipt | Fact-check adapter: claim taxonomy, independent deterministic checks + optional local/QA; no external claim unless source; evidence | `SPEC+ROUTING; P2.8 GAP` |
| 13 | `interactive-learning-experience-designer` | Interactive controls/presets/parameter sensitivity/assessments; offline/interactive package | Simulation/lesson, parameters, UX requirements | Control bindings, presets, UI/interactive package | 03–06, 09 | `route_interactive_design` / M8.6 Real-Time Parameter & Experiment Controller | `SPEC+ROUTING`; M8.6 controller, not skill agent | Yes — historical host receipt | Interactive adapter: bindings/presets/accessibility/offline package, deterministic controls; evidence | `SPEC+ROUTING; P2.8 GAP` |
| 14 | `educational-platform-architect` | Platform/API/versioning/security/architecture, not a per-video renderer | Global requirements, schemas, constraints | Architecture/schemas/API/version/security design | All | `route_platform_packaging` / M8.9 + M8.10 version store | `SPEC+ROUTING`; architecture/export layer, not skill agent | Yes — historical host receipt | Architecture adapter: API/version/security/package contracts; no runtime video magic; evidence | `SPEC+ROUTING; P2.8 GAP` |
| 15 | `supreme-ai-orchestrator` | Overall orchestration/dependency/parallel/checkpoint/kill switch/quality gating | High-level requirement, job state | Orchestration plan/workflow/progress | 01–14, 16, 17 | `route_orchestrate` / M8.10 + M7.9/M7.10 | `SPEC+ROUTING`; M8.10 orchestrator, not skill agent | Yes — historical host receipt | Orchestration contract: dependency/parallel/checkpoint/kill switch/bounded repair; explicit skip/unsupported; receipt | `SPEC+ROUTING; P2.8 GAP` |
| 16 | `universal-debugger` | Root-cause analysis/safe repair/regression/evidence | Failure/test/artifact/stack/quality report | Patch/repair plan/history/regression evidence | 17 | `route_safe_repair` / M8.8 Controlled Repair Loop | `SPEC+ROUTING`; M8.8 repair loop, not skill agent | Yes — historical host receipt (2 receipts incl. DEF-AUD-01) | Repair adapter: bounded/targetable/low-risk, preserve original, revalidate, no destructive/auto-patch; receipt | `SPEC+ROUTING; P2.8 GAP` |
| 17 | `universal-qa-engineer` | Independent QA/acceptance/MP4/frame/checkpoint verification; release decision | Code/test/MP4/artifact/checkpoint/quality report | Acceptance/QA report/failure/repair recommendation | Independent of 16 | `route_qa_gate` / M8.8 + `visualFrameQa.ts` | `SPEC+ROUTING`; M8.8/QA frame, not skill agent | Yes — historical host receipt (2 receipts incl. DEF-AUD-01) | Independent QA adapter: no self-grading, actual MP4/frame/FFprobe evidence, blocked/honest statuses, receipt | `SPEC+ROUTING; P2.8 GAP` |

---

## 3. Điều kiện chọn / skip policy

- **Per-job subset:** routing plan chọn skill theo domain/mode/output; không phải 17/17 cho mỗi video. Ví dụ:
  - `3d-motion-designer` chỉ khi `recommendedMode` là `3D` hoặc `2D_WITH_OPTIONAL_3D`; nếu không, skip reason = “M8.3 không cần 3D/2D fallback”.
  - `video-rendering-engineer` và `algorithm-video-creator` workflow chỉ khi `outputFormat === "video_mp4"`; nếu không, skip reason = “output không phải MP4”.
  - `ai-visualization-engineer` chỉ domain `ai`; `mathematics-visualizer` domain `mathematics`; `physics-simulator` domain science; `algorithm-animator` fallback algorithm/other.
- **P2.8 gap:** hiện không có skip reason; chỉ có selected skill/engine/rationale. P2 target: mỗi skill không chọn phải có `skipReason`/`skipCategory` (irrelevant/conditional/disabled/not applicable) và ghi vào job trace.
- **No redundant calls:** một capability chỉ một adapter/engine; nếu nhiều skill cùng capability, chọn primary + ghi phụ/trợ giúp, không invoke nhiều lần.
- **No overwrite:** skill output chỉ vào schema/field được phép; shared job state preserve; conflict → explicit blocked/escalation, không tự ghi đè.

---

## 4. Historical evidence vs current runtime

| Hạng mục | Historical host-mediated | Current production backend |
|---|---|---|
| 17 `SKILL.md` | 17/17 tồn tại, hợp lệ | 17/17 tồn tại, hợp lệ |
| Routing/selection | 17/17 selected trong audit campaign | 17/17 có routing step; per-job subset; conditional |
| Skill-level invocation | Host `Task` subagents; 26 subagents/28 receipts cho audit/fix | Không dynamic Cursor `Task` per video; `LOCAL_NODE_SPEC_ONLY` |
| Actual execution | 17/17 historical EXECUTED/VERIFIED trong campaign | 0/17 skill-level execution; 9 BaseAgents + M8 engines |
| Verification | Historical QA/audit/MP4/frame evidence | P1.3 38/38 four suites + experiment evidence; P2 chưa chạy |
| Skip reasons | Campaign dispatch plan | Chưa có explicit skip reasons |
| P2.8 status | Historical/full for audit/fix | **PARTIAL spec/routing + CRITICAL GAP execution** |

**Đừng dùng historical receipt để claim production 17/17.** P2 final report phải tách: historical audit/fix vs current one-click backend vs P2 implementation/test.

---

## 5. P2 target contract (mỗi skill)

Mỗi adapter cần có:

1. **Identity/version:** skill ID, version, schema version, owner.
2. **Inputs/outputs:** typed schema; structured JSON; no raw metadata-only outputs.
3. **Execution mode:** deterministic M8 adapter / local model optional / unsupported; no paid by default.
4. **Dependencies/order:** routing plan, parallel group, failure handling.
5. **Skip policy:** when not selected, explicit reason; when supported-but-not-executed, explicit status.
6. **Evidence/receipt:** actual execution result, output hash/path, test/MP4/frame evidence; no fabricated receipt.
7. **Quality/self-repair:** validation, repair recommendation, bounded repair/revalidate; preserve original.
8. **Cost/privacy:** no paid API; local/free preferred; no external claim unless source.
9. **Compatibility:** M1–M8.11/P1.1–P1.3/job state/artifact; no destructive changes.
10. **Status:** `SPEC+ROUTING` → `ENGINE-MAPPED` → `SKILL-EXECUTED` → `VERIFIED` only with evidence.

---

## 6. Integration status summary

- `EXISTS`: **17/17**.
- `ROUTED`: **17/17** có bước; per-job subset.
- `INVOKED/EXECUTED` production skill-level: **0/17**.
- `HISTORICAL HOST`: **17/17** audit/fix receipts (26 subagents/28 records).
- `VERIFIED` P2: **0/17** (P2 chưa implement/test).
- `P2.8`: **CRITICAL GAP**; strict “all 17 participate” chưa đạt.
- Next: implement skill execution contract/adapters in Phase E, with skip reasons/evidence; không bắt đầu P3/commit/deploy/publish.

**Người thực hiện:** Hermes/Desktop. **Trạng thái:** Phase A planning artifact; không source/test/artifact P1.1–P1.3 modification.