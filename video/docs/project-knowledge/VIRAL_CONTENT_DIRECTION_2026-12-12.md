# Viral Content Direction Audit & Format Proposals (2026-12-12)

> **Scope**: M8.11 STEM video factory (`C:\Project\video`) — 18-second vertical 1080×1920 60 FPS Vietnamese STEM shorts orchestrated by `autonomousCreator.ts` + `agentIntegration.ts`, sourced from `m87/curatedStemRegistry.ts` + `m811/topicAndResearch.ts`, and rendered by `m89/viralMotionBridge.ts` + `m89/viralMotionRenderer.py`.
>
> **Evidence & Honesty Note**: No live TikTok analytics, view counts, or paid social-listening APIs were queried in this offline audit. All platform-retention and engagement explanations below are explicitly labeled as **hypotheses** grounded in structural inspection of the repository's actual scripts, hooks, and renderer layout.

---

## 1. Audit of Current Content

### 1.1 Inventory Summary

| Component | Count | Source File |
|---|---:|---|
| Autonomous curated topic catalog | 66 topics (8 domains) | `video/server/src/m811/topicAndResearch.ts` (`AUTONOMOUS_CURATED_CATALOG`) |
| Data-driven curated STEM specs (Wave 48–49) | 35 specs (8 domains) | `video/server/src/m87/curatedStemRegistry.ts` (`CURATED_STEM_REGISTRY`) |
| Dedicated visual modes / archetypes | 29 visual modes + 37 diagram types | `video/server/src/m89/viralMotionBridge.ts`, `viralMotionRenderer.py` |

Domains covered across the 35 curated specs:
- **Algorithms (5)**: `huffman_coding`, `bloom_filter`, `trie_autocomplete`, `knapsack_dp`, `consistent_hashing`
- **Mathematics (5)**: `monte_carlo_pi`, `euler_identity`, `monty_hall`, `mandelbrot_fractal`, `central_limit_theorem`
- **Physics (5)**: `doppler_effect`, `special_relativity`, `superconductivity`, `bernoulli_principle`, `nuclear_fusion`
- **AI / ML (5)**: `gradient_descent`, `kmeans_clustering`, `diffusion_models`, `q_learning`, `cnn_convolution`
- **Biology (3)**: `mrna_vaccine`, `atp_synthase`, `epigenetics`
- **Chemistry (4)**: `catalyst_activation`, `solid_state_battery`, `hydrogen_bonding`, `electrolysis_water`
- **Astronomy (4)**: `gravitational_lensing`, `neutron_star_pulsar`, `cosmic_microwave_background`, `lagrange_points`
- **Cryptography (4)**: `diffie_hellman`, `zero_knowledge_proof`, `elliptic_curve_crypto`, `merkle_tree`

### 1.2 Current Format Characteristics

- **Duration & Pacing**: Fixed **18 seconds** (`agentDurationTargetSec = 18`), split into **3 scenes × 6 seconds** (`curatedStemRegistry.ts`).
- **Visual Style**: 1080×1920 (9:16), 60 FPS dark-mode animated 2D STEM motion graphics (`viralMotionRenderer.py`). Each scene displays: domain badge, 2-line top hook header (`getViralHookLines`), animated diagram stage (Scene 0: topic archetype → Scene 1: process chain → Scene 2: concept map), 3 metric `statPills`, 3 bullet `conceptCards`, `KEY:` formula footer, and 2-line bottom Vietnamese captions.
- **Audio / Narration (Safe Fast update)**: Viral curated topics default to `voice_and_music` (Edge TTS `vi-VN-HoaiMyNeural` + ducked BGM + transition SFX). Explainers remain `music_only` unless `M811_AUDIO_MODE` / explicit opt overrides.
- **Narrative Structure**: Baseline catalog still uses textbook explainer arcs; **18 viral specs** now use format-specific 3-beat boards (`myth_vs_fact` / `quiz_reveal` / `surprising_number`).
- **Agent Script/Storyboard Pipeline (Safe Fast)**: All 9 agents + M89 exporter are format-aware (Manager 3-beat/~18s, curated script/storyboard/research fallbacks, Growth hashtags, QA viral gates, compact renderer badges).

### 1.3 Why Current Videos May Underperform *(Hypotheses)*

1. **Hypothesis — Textbook-first openings lack cognitive conflict**: Most Scene 1 titles and scripts open with definitions or jargon (`ASCII`, `Min-Heap`, `Bernoulli`, `Arrhenius`, `Weierstrass`) rather than challenging a belief a casual viewer already holds. Only a handful of existing specs (`monty_hall`, `hydrogen_bonding`, `epigenetics`, `consistent_hashing`) open with a counterintuitive contrast.
2. **Hypothesis — Weak first 2 seconds (no curiosity gap)**: Many `getViralHookLines` entries read like lecture subtitles (*"Bài toán Cái túi: Quy hoạch động tối ưu giá trị..."*, *"Bên trong pin Thể Rắn..."*) instead of creating immediate tension or an unresolved question in ≤ 2 seconds.
3. **Hypothesis — Format fatigue across the channel**: Running 35+ topics through the identical "1. Definition → 2. Formula → 3. Applications" template makes consecutive uploads feel visually and structurally repetitive.
4. **Hypothesis — High reading load in `music_only` mode**: Because there is no voiceover by default, dense technical opening sentences compete with 3 stat pills, 3 cards, and a `KEY:` formula within 6 seconds.
5. **Minor typography debt in legacy specs**: Several older entries in `curatedStemRegistry.ts` still use ASCII `~` before numbers (`~100 vòng/giây`, `~50 kg ATP/ngày`, `~1 ms`, `~150 triệu °C`) in raw spec text; new formats should enforce `≈` or Vietnamese wording (`khoảng`) at the source.

---

## 2. Three Candidate New Content Formats

All three candidates are constrained to **18 seconds (3 × 6s)**, **1080×1920 60 FPS**, `music_only` Vietnamese captions, and **zero paid APIs**.

| Criterion | Candidate A: **Myth vs. Fact** *(Recommended)* | Candidate B: **One Surprising Number** | Candidate C: **2-Second Quiz & Reveal** |
|---|---|---|---|
| **Vietnamese Name** | Lầm tưởng vs. Sự thật (Sự thật ngược trực giác) | Một con số gây sốc | Thử thách 2 giây & Lật kèo |
| **First-2s Hook Pattern** | State a widespread misconception and immediately break it in ≤ 6–10 words (≤ 2.0s), e.g. *"Không trọng lực trên ISS? SAI!"* | Lead with one verified, jaw-dropping number + concrete scale, e.g. *"8.87 mm: kích thước Trái Đất nếu thành Hố Đen!"* | Pose a rapid A-vs-B bet, e.g. *"Bi sắt và lông vũ trong chân không — vật nào rơi trước?"* |
| **18s Scene Structure** | **S1 (0–6s)**: Myth + immediate counter-fact hook<br>**S2 (6–12s)**: Visual proof & governing formula<br>**S3 (12–18s)**: Everyday analogy / surprising payoff | **S1 (0–6s)**: Shocking number + comparison<br>**S2 (6–12s)**: Equation that produces the number<br>**S3 (12–18s)**: Human-scale perspective | **S1 (0–6s)**: A/B question + tension hold<br>**S2 (6–12s)**: Reveal answer + physical/math law<br>**S3 (12–18s)**: General rule + follow-up prompt |
| **Reused Renderer Scene Type** | `concept` visualMode + existing `concept_map` (or dedicated archetype) — **no Python renderer edits needed** | `concept` visualMode + `statPills` + existing diagrams (`pulsar_beam`, `blackhole`, `concept_map`) | `concept` (`three_doors` / `concept_map`) or `physics` (ideally wants a countdown/split UI in Python later) |
| **Scientific Inaccuracy Risk** | **Low–Medium**: Risk of strawmanning the myth or omitting regime conditions. Mitigated by explicit formula/regime in S2 + Skill 12 `scientific_fact_check`. | **Medium**: Sensational numbers often drop units, orders of magnitude, or assumptions (e.g., density approximations). | **Low–Medium**: Must state boundary conditions clearly (e.g., vacuum vs. air drag) to avoid misleading quiz answers. |
| **Expected Effort** | **Low** (extends `CuratedStemTopicSpec` + `viralMotionBridge.ts` + `agentIntegration.ts` prompts + static audit tests) | **Low–Medium** (same schema extension, but requires careful unit/scale verification per number) | **Medium** (best experience needs a new countdown/A-B visual component in `viralMotionRenderer.py`) |

---

## 3. Recommendation & Rationale

**Selected Format: Candidate A — `myth_vs_fact` ("Lầm tưởng vs. Sự thật")**

1. **Directly targets the audit's top failure modes (hypothesis)**: Leading with a familiar misconception creates instant pattern-interrupt and cognitive dissonance within the first 2 seconds, while naturally motivating comments (*"Trước giờ mình tưởng..."*).
2. **Native fit for the 3-scene × 6s architecture**: Myth+Refutation (S1) → Scientific Mechanism & Formula (S2) → Everyday Payoff (S3) maps 1-to-1 onto the existing 3-scene `CuratedStemTopicSpec` without touching `viralMotionRenderer.py`.
3. **High scientific integrity**: Because Scene 2 must prove *why* the myth is wrong with an explicit equation and SI units, every claim is directly auditable by `runScientificFactCheck` (Skill 12).
4. **Minimal, low-risk engineering footprint**: Reuses `concept_map` (truthful scene-derived labels), `getViralHookLines`, and `M811AgentSession` prompt patches (`lessonPatches` + `promptHints`).

### Pilot Implementation Topic
- **ID**: `iss_microgravity_myth` (`contentFormat: "myth_vs_fact"`, `domain: "astronomy"`, `diagramType: "concept_map"`)
- **Hook (≤ 2.0s)**: `"Không trọng lực trên ISS? SAI!"` (6 words ≈ 1.9s at 3.2 wps) / Overlay: `"Không trọng lực trên ISS? SAI!"` + `"Trái Đất vẫn hút mạnh tới 89%!"`
- **Verified Physics**: At ISS altitude \(h \approx 400\text{ km}\) and Earth mean radius \(R \approx 6371\text{ km}\), gravitational acceleration is \(g(h) = g_0 (R / (R + h))^2 \approx 9.81 \times (6371/6771)^2 \approx 8.69\text{ m/s}^2 \approx 88.5\% \approx 89\%\) of surface gravity; orbital speed is \(v \approx 7.66\text{ km/s}\) (27,600 km/h). Weightlessness is continuous free fall (microgravity), not absence of gravity.

---

## 4. Safe Fast Implementation Status (2026-12-12)

Bounded improve loop (2 min/tick, 1 change/wave, test+commit) shipped the following — still killable with **tạm dừng**:

| Area | Status |
|---|---|
| Viral topic pool | **26** topics (12 myth + 6 quiz + 8 number); viral-first default via `resolveM811PreferViral` |
| 9-agent suite | Format-aware (Manager/Trend/Research/Script/Storyboard/Visual/Video/QA/Growth) |
| Audio | Viral → `voice_and_music`; TTS +18%; BGM duck 0.16; punchier SFX |
| Renderer | Compact HUD for myth/quiz/**surprising_number** (CON SỐ SỐC badges) |
| QA | Viral 3-beat / hook-shape / duration / audio gates |

Explicit `preferViralFormats: false` or `M811_PREFER_VIRAL=0` turns viral-first off. Explicit `audioMode: music_only` still wins over topic defaults.
