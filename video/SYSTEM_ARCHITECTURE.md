# MathBits — System Architecture

## Overview

**MathBits** is the TikTok-facing product: topic + brand niche → Algorithm / Simulation Engine → **one animated board** `f(t)` → **music_only** bed → QA → Jobs. Default export is a vertical **20–25s** MP4 (no TTS, no caption, no Create hook).

The wider Knowledge Universe labs (Teacher, Graph, Virtual Studio, …) share knowledge + simulation contracts; free-produce remains the educational video export path (`server/src/direction/`, FFmpeg). See `docs/M30.1_KNOWLEDGE_ARCHITECTURE.md` for taxonomy / algorithm execution foundations.

## Architecture Layers

### 1. Frontend (Dashboard)
- Next.js 14 App Router (`dashboard/`) — only UI
- Local all-in-one: `MO-DASHBOARD.bat` serves FE at `http://127.0.0.1:3002`
- TypeScript, Tailwind CSS
- Primary product: Home · Create · Jobs · Knowledge · Settings
- UI locale VI/EN (`mathbits.uiLang` / `LangSwitch`); Ops board at `/dashboard`

### 2. Backend (API + Workflow Engine)
- Node.js + TypeScript — default `HOST=127.0.0.1` `PORT=3000` (loopback-only; set `HOST=0.0.0.0` explicitly for LAN, as `MO-DASHBOARD.bat` does)
- Default CORS origin `http://127.0.0.1:3002` when `CORS_ORIGIN` unset
- SQLite (dev) / PostgreSQL (prod)
- Workflow engine with pause/resume/retry/cancel
- 9 pipeline agents (`AGENT_CATALOG`; CharacterDesigner / VoiceEditor / Publisher outside spine)

### 3. Rendering Engine
- FFmpeg for video composition / realtime board encode
- FFprobe for quality verification
- 9:16 vertical (1080×1920, 30 FPS, H.264 MP4, AAC)
- Algorithm boards: bars · cells · buckets · graph (+ concept cells for non-search kinds)

### 4. AI Provider Gateway
- Provider-agnostic LLM gateway
- OpenAI-compatible endpoints
- Support for OpenAI, Gemini, FreeLLMAPI
- Pluggable adapters for image/video/voice/avatar (voice unused on music_only default)

### 5. Publishing Integrations
- TikTok Content Posting API (mock)
- Instagram Graph API (mock)
- YouTube Data API v3 (mock)
- OAuth authorization (mock) — outside automatic free-produce

### 6. Analytics & Growth
- Platform-specific analytics adapters (mock)
- Performance comparison and A/B testing (mock)
- AI-assisted recommendations

## Data Flow (MathBits free-produce)

```
TOPIC (+ niche) → detectAlgorithmVizKind (topic first)
  → Algorithm Engine | Computational Simulation
  → 1 board animate f(t)
  → music_only epic bed (Pixabay local → Epidemic optional → lavfi; motion-accent sync)
  → QA → Jobs (completed | qa_failed with inspectable MP4)
```

**M4.2 Create wire:** IMPLEMENTED domain topics → `attachDomainVisuals` → `domain_viz` board (music_only). Lab script `m42-live-experiments.mts` remains for batch experiments; inventory **C**; audit under `server/outputs/m42/independent-audit/`.

Brand niches (VI): **Sắp xếp** · **Tìm kiếm** · **Độ phức tạp** · **Cấu trúc dữ liệu** · **Đồ thị & ML cơ bản**.

## Database Schema

32 tables organized into:
- Core: users, projects, video_jobs, workflows
- Content: scripts, storyboards, scenes, characters
- Media: media_assets, generated_clips, voice_assets, render_jobs
- AI: ai_providers, model_configs, usage_records, cost_records
- Publishing: social_accounts, oauth_credentials, publishing_jobs, published_posts
- Analytics: analytics_snapshots
- QA: qa_runs, qa_checks, qa_findings, repair_attempts
- System: audit_logs, workflow_events, asset_provenance, budget_policies, approval_requests

## Security

- Encrypted OAuth tokens at rest
- Input validation and sanitization
- Rate limiting
- Structured logging (no secrets in logs)
- Health checks

## Deployment

- Local: Node.js + FFmpeg + SQLite
- Cloud: Docker (planned)
- Hybrid: Local orchestration + cloud AI APIs
