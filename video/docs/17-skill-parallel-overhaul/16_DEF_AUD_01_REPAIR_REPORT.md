# P0 Repair Report — `DEF-AUD-01`: Universal Domain Routing & Visual Localization Hijack

**Date:** 2026-12-11  
**Workspace:** `C:\Project\video` (`M1–M8.11` architecture only; no M9, no paid APIs, no Git commit/push/deploy)  
**Defect ID:** `DEF-AUD-01` (P0 — Critical false acceptance)  
**Status:** **`VERIFIED`**  
**Historical Audit Report Preserved:** `docs/17-skill-parallel-overhaul/15_INDEPENDENT_ACCEPTANCE_AUDIT.md` (confirmed unmodified)

---

## 1. Original Failure Evidence

Inspected original failed artifact directory:  
`C:\Project\video\server\data\m811_autonomous\artifacts\m811_job_1796990208063_c26848\`

| Artifact | Observed Defect on Failed Job `m811_job_1796990208063_c26848` |
|---|---|
| `quality_and_provenance.json` | Initial `topicSelection.selectedTopic = "Molecular Orbitals"`, `topicSelection.domain = "chemistry"`, `semanticTruth.subdomain = "molecular_orbitals_and_chemical_bonding"`, and `research.establishedFacts` accurately described atomic s/p/d orbitals, σ/π bonding vs σ*/π* antibonding orbitals, and sp/sp²/sp³ hybridization — **yet downstream generation silently hijacked the subject to Astronomy**. |
| `post_ready.txt` | Reported `Chủ đề: Hệ Mặt Trời — Quỹ đạo hành tinh theo Kepler (chemistry)` with Jupiter 59.5 km/s escape-velocity caption and `#ThienVanHoc`. |
| `subtitles.srt` | 100% Solar System / Kepler narration (Mercury 88-day orbit, Kepler II elliptical perihelion speedup, Earth 11.2 km/s vs Jupiter 59.5 km/s). Zero mention of orbitals, electrons, or chemical bonds. |
| `audit_frames/Molecular_Orbitals_strip.png` | Displayed `THIÊN VĂN` badge and Solar System / Kepler visuals overlaid with bottom Carbon `SYMBOL: C | NAME: Carbon | SỐ HIỆU NGUYÊN TỬ: 6` metric cards — a severe cross-domain visual/narration hijack that previously passed metadata-only gates (`state === COMPLETED`, `visualFrameQa === PASSED`). |

**Original Failed Visual Strip (Before Repair):**

![Failed Molecular Orbitals Frame Strip (Before Repair)](C:/Project/video/docs/17-skill-parallel-overhaul/audit_frames/Molecular_Orbitals_strip.png)

---

## 2. Complete Root-Cause Trace

Tracing the live data flow from `M8.10` → `M8.5` → `M8.7` → `M8.9` → `M8.11` revealed that the hijack did **not** occur in the initial `m810/skillRouter.ts` classification alone — it propagated across **six downstream modules** that contained unguarded bare `/orbit/` substring matches evaluated **before** chemistry or without consulting canonical domain context:

1. **`server/src/m87/templatesAndPlanner.ts` (`selectTemplateForSemanticContext`, line 170):**  
   Evaluated `/solar system|orbit|kepler|planet|.../.test(topicFolded)` **before** the chemistry branch (`line 173`), matching bare `orbit` inside `"Molecular Orbitals"` and selecting `"spatial_3d_exploration"` instead of `"chemistry_demonstration"`.
2. **`server/src/m87/templatesAndPlanner.ts` (`buildSemanticExperiencePlan`, line 3081) — Primary Hijack Origin:**  
   `"Molecular Orbitals"` missed the narrow Bohr/pH chemistry regex (`line 3014`) and fell into the astronomy block (`/astro|solar|planet|kepler|orbit|.../.test(f)`) without checking `semanticContext.primaryDomain` or chemistry orbital context. It overwrote the entire 3-scene experience plan with `title: "${topic} — Solar System & Kepler Lab"`, `domain: "astronomy"`, and astronomy scene keys `astro_solar_orbits`, `astro_kepler_second`, `astro_escape_velocity`.
3. **`server/src/m89/videoLocalization.ts` (`CURATED_TOPIC_TITLES_VI`, `SCENE_TEMPLATES_VI_BY_KEY`, and fallback scene key resolver):**  
   Because M8.7 polluted `experience.title` with `"Solar System & Kepler Lab"` and emitted `astro_*` scene keys, M8.9 localization matched `"Hệ Mặt Trời — Quỹ đạo hành tinh theo Kepler"` and rendered Vietnamese Solar System / Kepler subtitles.
4. **`server/src/m89/motionGraphics.ts` (`resolveDomainTheme`, lines 251–252):**  
   Checked `/physics|projectile|orbit|.../.test(d)` **before** chemistry and set `isAstro = /astronomy|planet|orbit|kepler|solar|.../.test(d)`, matching bare `orbit` even when `domain === "chemistry"` and assigning the `THIÊN VĂN` badge.
5. **`server/src/m89/viralMotionBridge.ts` (`resolveViralVisualMode` & `getViralHookLines`, lines 167 & 428):**  
   Matched polluted `"solar system|kepler"` titles and bare `|orbit|` in `getViralHookLines`, routing orbital topics to `visualMode: "astronomy"` and the Jupiter 59.5 km/s hook.
6. **`server/src/m811/topicAndResearch.ts` (line 1407) & `server/src/m89/viralMotionRenderer.py` (`draw_chemistry_stage` & `takeaway_str`):**  
   `topicAndResearch.ts` used bare `|orbit|` in its astronomy check, and `viralMotionRenderer.py`'s `"chemistry"` stage previously only rendered Bohr/pH/`2H2+O2->2H2O` (and a Bohr/pH bottom `KEY:` ticker), which would have mismatched Molecular Orbitals scripts even after domain routing was fixed.

---

## 3. Minimal, Semantically Safe Repair

Instead of adding an ad-hoc `!/molecular orbital/i` negation to a single regex or creating a competing router, we centralized contextual orbital disambiguation inside the existing `M8.5` validation contract (`server/src/m85/unitsAndValidation.ts`) and wired all downstream consumers to respect canonical domain + context:

### Files Changed (10 Existing Files Only)

| # | File | Minimal Change Summary |
|---|---|---|
| 1 | `server/src/m85/unitsAndValidation.ts` | Exported canonical contextual helpers `isChemistryOrbitalTopic(topic)` and `isAstronomyOrbitalTopic(topic)` (which strictly returns `false` when `isChemistryOrbitalTopic(topic)` is true and never matches bare `orbit`). Wired both into `matchScienceRouteForTopic`. |
| 2 | `server/src/m810/skillRouter.ts` | Routed all 5 chemistry orbital variants (`Molecular Orbitals`, `Atomic Orbitals`, `Hybridization of Atomic Orbitals`, `Orbital Hybridization`, `Electron Orbitals`) to `chemistry` (`molecular_orbitals_and_chemical_bonding`) and all 3 planetary/Kepler topics (`Solar System Orbits`, `Kepler's Laws of Planetary Motion`, `Planetary Orbital Mechanics`) to `astronomy` (guarding `mechanics` physics rule with `!isAstronomyOrbitalTopic(f)`). |
| 3 | `server/src/m87/templatesAndPlanner.ts` | Updated `selectTemplateForSemanticContext` to route `isChemistryOrbitalTopic` → `"chemistry_demonstration"` before astronomy and use `isAstronomyOrbitalTopic`. Added a dedicated 3-scene Chemistry Molecular Orbitals blueprint (`chem_atomic_orbitals`, `chem_molecular_bonding`, `chem_orbital_hybridization`) in `buildSemanticExperiencePlan` and guarded the astronomy blueprint with `semanticContext.primaryDomain !== "chemistry" && isAstronomyOrbitalTopic(f)`. |
| 4 | `server/src/m89/motionGraphics.ts` | Guarded physics/astronomy branch in `resolveDomainTheme` against `chemistry` domain and `isChemistryOrbitalTopic(d)`; replaced bare `|orbit|` in `isAstro` with `isAstronomyOrbitalTopic(d)`. |
| 5 | `server/src/m89/videoLocalization.ts` | Added `CURATED_TOPIC_TITLES_VI` entry (`"Obitan Phân tử & Nguyên tử — Liên kết σ, π và Lai hóa"`) before astronomy, added Vietnamese `SCENE_TEMPLATES_VI_BY_KEY` templates for `chem_atomic_orbitals`, `chem_molecular_bonding`, and `chem_orbital_hybridization`, and guarded the `astro_solar_orbits` fallback with `!isChemistryOrbitalTopic(topicProbe)`. |
| 6 | `server/src/m89/viralMotionBridge.ts` | Wired `isChemistryOrbitalTopic` → `visualMode: "chemistry"` before astronomy in `resolveViralVisualMode`, added chemistry orbital hook lines in `getViralHookLines`, replaced bare `|orbit|` with `isAstronomyOrbitalTopic`, and added orbital-specific Vietnamese `statPills` (`1s (Cầu) & 2p (Tạ)`, `σ, π vs σ*, π*`, `sp³ (109.5°)`). |
| 7 | `server/src/m89/viralMotionRenderer.py` | Added `orbital_mode` to `draw_chemistry_stage` rendering 30fps animated **1s spherical & 2p dumbbell orbitals with nodal plane** (Scene 0), **LCAO σ bonding vs σ* antibonding orbitals** (Scene 1), and **rotating 3D CH₄ sp³ tetrahedral hybridization at 109.5°** (Scene 2), plus orbital-aligned bottom `KEY:` ticker (`KEY: Obitan 1s/2p | LCAO σ, π vs σ*, π* | Lai hóa sp³ (109.5°)`). Preserved Bohr/pH/`2H2+O2->2H2O` visuals for non-orbital chemistry topics. |
| 8 | `server/src/m811/topicAndResearch.ts` | Added verified LCAO/orbital hybridization chemistry facts in `conductAutonomousResearch` and replaced bare `|orbit|` in the astronomy branch with `isAstronomyOrbitalTopic(topicKey)`. |
| 9 | `server/src/m811/tiktokIntegration.ts` | Added Molecular/Atomic Orbitals viral caption templates in `buildViralCaption` so `post_ready.txt` outputs chemistry orbital captions and `#HoaHoc`. |
| 10 | `server/src/m811/masterCampaignBenchmark.test.ts` | Added full downstream pipeline regression suite `DEF-AUD-01 Regression — Chemistry Orbitals vs Astronomy Orbits Full Downstream Pipeline` covering all 10 required topics end-to-end. |

---

## 4. Regression Tests & Actual Results

Extended `server/src/m811/masterCampaignBenchmark.test.ts` to verify all **10 required topics** across the complete downstream pipeline (`buildM810SemanticTruth` → `conductAutonomousResearch` → `buildSemanticExperiencePlan` → `resolveDomainTheme` → `resolveViralVisualMode` → `localizeTopicTitle` → `localizeSceneContent` → `getViralHookLines`):

| Input Topic | Expected Domain | Observed Domain | Visual Mode / Badge | Status |
|---|---|---|---|---|
| `Molecular Orbitals` | Chemistry | `chemistry` | `chemistry` / `HÓA HỌC` | **PASS** |
| `Atomic Orbitals` | Chemistry | `chemistry` | `chemistry` / `HÓA HỌC` | **PASS** |
| `Hybridization of Atomic Orbitals` | Chemistry | `chemistry` | `chemistry` / `HÓA HỌC` | **PASS** |
| `Orbital Hybridization` | Chemistry | `chemistry` | `chemistry` / `HÓA HỌC` | **PASS** |
| `Electron Orbitals` | Chemistry | `chemistry` | `chemistry` / `HÓA HỌC` | **PASS** |
| `Solar System Orbits` | Astronomy | `astronomy` | `astronomy` / `THIÊN VĂN` | **PASS** |
| `Kepler's Laws of Planetary Motion` | Astronomy | `astronomy` | `astronomy` / `THIÊN VĂN` | **PASS** |
| `Planetary Orbital Mechanics` | Astronomy | `astronomy` | `astronomy` / `THIÊN VĂN` | **PASS** |
| `Bitcoin Algorithm` | CS / Cryptography | `cryptography` | `cryptography` / `MẬT MÃ` | **PASS** |
| `Neural Network Architecture` | Artificial Intelligence | `ai` | `ai` / `AI` | **PASS** |

### Raw Verification Commands & Exit Codes

- `npx tsc --noEmit` (in `C:\Project\video\server`): **PASS** (exit `0`, `0` errors)
- `python -m py_compile src/m89/viralMotionRenderer.py`: **PASS** (exit `0`)
- `npx tsx --test src/m811/masterCampaignBenchmark.test.ts src/m89/m89.test.ts src/m89/viralConceptRouting.test.ts src/m87/m87.test.ts src/m810/m810.test.ts src/m85/m85.test.ts`: **PASS** (exit `0`, **`83 passed / 0 failed / 0 skipped`** across 14 suites, including all 66/66 catalog-wide guardrails and all 13 failure-injection tests).

---

## 5. Real End-to-End Regeneration & Visual Inspection Evidence

Two brand-new live jobs were produced through the genuine `M811AutonomousCreatorService.triggerAutonomousCreate({ async: false, produceVideo: true })` Create workflow:

### A. NEW `Molecular Orbitals` Job — `m811_job_1796994994699_dd4d20`

- **Artifact Directory:** `C:\Project\video\server\data\m811_autonomous\artifacts\m811_job_1796994994699_dd4d20\`
- **Canonical Topic & Domain:** `selectedTopic: "Molecular Orbitals"`, `domain: "chemistry"`, `subdomain: "molecular_orbitals_and_chemical_bonding"`.
- **Research Evidence:** 3 verified chemistry facts (1s/2p 3D quantum probability clouds, LCAO constructive σ/π bonding vs destructive σ*/π* antibonding, sp/sp²/sp³ hybridization & bond order); `chem_molecular_orbitals_lcao: passed = true`.
- **Storyboard & Final Script:** 3 chemistry scenes (`sc-1-chem_atomic_orbitals`, `sc-2-chem_molecular_bonding`, `sc-3-chem_orbital_hybridization`).
- **`post_ready.txt`:** `Chủ đề: Obitan Phân tử & Nguyên tử — Liên kết σ, π và Lai hóa (chemistry)`, caption about σ vs σ* stability & CH₄ sp³ 109.5°, hashtags `#MathBits #HoaHoc #HocCungTikTok #KienThucThuVi #STEM`.
- **`subtitles.srt`:** 10 non-overlapping Vietnamese cues (`00:00:00,000` → `00:00:18,000`) matching every scene's script with zero astronomy terms.
- **Rendered MP4 (`experience.mp4`):** `4,721,959 bytes`, `18.00s`, `h264 1080x1920 @30fps`, `aac 48000 Hz stereo`.
- **M8.8 QA Report:** `overallStatus: "PASS"`, `weightedScore: 97.3`, `15/15` validators passed, `0` critical issues, `0` warnings; `visualFrameQa: PASSED` (`openingLuma: 40.86`, `avgSceneDelta: 10.23`, `motionDelta: 3.01`).
- **Extracted Contact Sheet:** `C:\Project\video\docs\17-skill-parallel-overhaul\def_aud_01_frames\Molecular_Orbitals_repaired_strip.png`

![Repaired Molecular Orbitals Frame Strip (After Repair)](C:/Project/video/docs/17-skill-parallel-overhaul/def_aud_01_frames/Molecular_Orbitals_repaired_strip.png)

**Visual Inspection Findings:**
- Top badge displays **`HÓA HỌC | 1/3` → `2/3` → `3/3`** across all scenes.
- Scene 1 renders 1s spherical probability cloud + 2p dumbbell opposite-phase lobes (`+` / `−`) with dashed nodal plane.
- Scene 2 renders LCAO constructive σ bonding orbital vs destructive σ* antibonding orbital with nodal plane and bond-order formula.
- Scene 3 (frames 3 & 4 showing continuous 3D rotation) renders tetrahedral CH₄ sp³ hybrid orbitals at `109.5°`.
- Bottom stat pills (`1s (Cầu) & 2p (Tạ)` | `σ, π vs σ*, π*` | `sp³ (109.5°)`) and `KEY:` ticker (`KEY: Obitan 1s/2p | LCAO σ, π vs σ*, π* | Lai hóa sp³ (109.5°)`) are 100% aligned with Molecular Orbitals.
- **Note on visual catch during E2E:** First E2E pass (`m811_job_1796994784506_0dc524`) revealed a generic Bohr/pH bottom `KEY:` ticker bar; visual inspection caught it immediately, `viralMotionRenderer.py` was patched to read `hookLines`/`scenes` for orbital mode, and the final verified job `m811_job_1796994994699_dd4d20` eliminated that mismatch completely.

### B. NEW `Solar System Orbits` Job — `m811_job_1796994822417_393320` (Negative Regression Proof)

- **Artifact Directory:** `C:\Project\video\server\data\m811_autonomous\artifacts\m811_job_1796994822417_393320\`
- **Canonical Topic & Domain:** `selectedTopic: "Solar System Orbits"`, `normalizedTopic: "Solar System Orbits and Kepler Laws"`, `domain: "astronomy"`, `subdomain: "orbital_mechanics_and_planetary_science"`.
- **Storyboard & Script:** `sc-1-astro_solar_orbits`, `sc-2-astro_kepler_second`, `sc-3-astro_escape_velocity`.
- **`post_ready.txt`:** `Chủ đề: Hệ Mặt Trời — Quỹ đạo hành tinh theo Kepler (astronomy)`, `#ThienVanHoc`.
- **`subtitles.srt`:** 11 cues (`00:00:00,000` → `00:00:18,000`) covering Mercury 88-day orbit, Kepler II elliptical speedup, and Earth `11.2 km/s` vs Jupiter `59.5 km/s` escape velocity.
- **Rendered MP4 (`experience.mp4`):** `3,719,865 bytes`, `18.00s`, `h264 1080x1920 @30fps`, `aac 48000 Hz stereo`.
- **Extracted Contact Sheet:** `C:\Project\video\docs\17-skill-parallel-overhaul\def_aud_01_frames\Solar_System_Orbits_verified_strip.png`

![Verified Solar System Orbits Frame Strip](C:/Project/video/docs/17-skill-parallel-overhaul/def_aud_01_frames/Solar_System_Orbits_verified_strip.png)

---

## 6. Real Host Agent Execution Receipts

| Role | Skill | Host Task Agent ID | Mode | Outcome |
|---|---|---|---|---|
| **Debugger & Repair** | Skill 16 (`universal-debugger`) | `3f195225-b46a-4845-aecd-dbfaed29eab7` | Real Cursor host `Task` subagent | Implemented centralized `isChemistryOrbitalTopic` / `isAstronomyOrbitalTopic` repair across M8.5/M8.7/M8.9/M8.10/M8.11 + 10-topic regression suite (`83/83` pass). |
| **Independent QA** | Skill 17 (`universal-qa-engineer`) | `01ce46af-46f7-4a55-81b9-4b09af6a7b06` | Real Cursor host `Task` subagent (read-only) | Re-ran `tsc --noEmit`, `py_compile`, `83/83` tests, `ffprobe`, provenance/SRT/caption reads, and pixel-level visual inspection of both new contact sheets; returned **`VERIFIED (PASS)`**. |

---

## 7. Remaining Risks

1. **Other Ambiguous Cross-Domain Homonyms (Future Audits):** While `orbit` / `orbital` is now contextually disambiguated centrally across M8.5/M8.7/M8.9/M8.10/M8.11, other polysemous scientific terms (e.g., `"field"` in physics vs algebra, `"cell"` in biology vs electrochemistry, `"network"` in CS vs neuroscience, `"wave"` in physics vs acoustics) should continue using domain-first routing rather than isolated substring regexes.
2. **Untouched Defects Outside Scope:** Per the stop condition, `DEF-AUD-02`, `DEF-AUD-03`, and `DEF-AUD-04` were **not** started in this repair cycle.
3. **Working Tree State:** Per strict rules, no automatic Git commit or push was performed; all 10 edited files and new report/frame artifacts remain ready for user review.
