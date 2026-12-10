# MathBits Backend Consolidation Plan (Post-M31)

**Goal:** Reduce architectural sprawl across 39 accumulated subsystems (M1–M30 + M8.1–M8.11) without breaking existing tests, APIs, or the one-click M8.11 `CREATE` workflow.

---

## 1. Core Production Spine (KEEP & INVEST)

These modules form the real end-to-end production path (`CREATE → Full HD 9:16 VI MP4 + Music Only + MathBits Brand`):

| Layer | Canonical Modules | Responsibility |
|---|---|---|
| **Autonomous Entry** | `server/src/m811/` | Zero-config 1-click `CREATE`, 15-state job machine, topic rotation, `tiktokIntegration.ts` |
| **Experience & Simulation** | `server/src/m81/`–`m87/`, `m810/` | Semantic truth, real math/physics/crypto/AI/algo simulations, scene composition |
| **Quality & QA** | `server/src/m88/`, `server/src/analysis/` (M15.3) | 15-validator M8.8 gate, FFprobe deep inspection, calibrated subtitle sync |
| **Full HD Video Rendering** | `server/src/m89/` (`motionGraphics.ts`, `videoExporter.ts`, `videoLocalization.ts`) | 1080×1920 30fps H.264 High Profile, Vietnamese UI/SRT, MathBits brand, TikTok safe zones |
| **Music-Only Audio** | `server/src/audio/` (M14) | Local Pixabay/epic music library, track rotation, `-14 LUFS` loudnorm, silence/clipping checks |
| **API & Security** | `server/src/m69/`, `server/src/api/` | Unified `/api/v1/*` routes, RBAC, multi-tenant isolation, `MAINTENANCE_MODE` gate |
| **Governance & Future** | `server/src/distribution/` (M28), `businessIntelligence/` (M29), `autopilot/` (M30) | Metadata/format packaging, honest local stats (`NOT_CONNECTED` for TikTok), governance |

---

## 2. Candidate Legacy / Overlapping Modules (PHASED CONSOLIDATION)

| Phase | Target Area | Action | Risk / Gate |
|---|---|---|---|
| **Phase 1 (Done)** | Dashboard surface (`/`, `/create`) | Slim top nav to 4 core links (`Create`, `Studio`, `Jobs`, `Settings`); collapse History and All Studios/Modules by default | Zero backend risk; all 39 routes remain accessible by URL |
| **Phase 2 (Optional)** | Duplicate create/orchestration pages (`/m43`, `/m45`, `/m5`, `/m6`, `/studio-home`, `/creator-studio`, `/virtual-studio`) | Mark as `legacy/internal` in UI; consolidate developer tools under `/studio` only | Update route smoke tests before removing any page |
| **Phase 3 (Optional)** | Redundant server pipelines (`m43/`, `m45/`, `m5/`, `m61`–`m67` overlapping orchestrators) | Freeze new features; route any remaining callers through M8.11/M8.10; archive only after 100% test coverage confirms zero active imports | Never delete without running full `npm test` across `server/` and `dashboard/` |

---

## 3. Rules for Future Changes

1. **No new milestone silos** (do not create M8.12–M8.18 or M32+ as separate parallel systems).
2. **All visual/audio/script improvements go directly into the Core Spine** (`m89/`, `m811/`, `m87/`, `audio/`).
3. **Never touch `trade/`** and keep `$0` local-first policy + `music_only` default.
