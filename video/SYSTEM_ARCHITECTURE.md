# AI Knowledge Universe — System Architecture

## Overview

AI Knowledge Universe is an extensible knowledge and scientific visualization platform. Interactive learning and cinematic educational video must share one knowledge + simulation source of truth. The legacy AI Reel Factory free-produce path remains the educational video export substrate (`server/src/direction/`, FFmpeg, TTS).

See `docs/M30.1_KNOWLEDGE_ARCHITECTURE.md` for the M30.1 foundation (taxonomy, knowledge objects, algorithm execution contracts).

## Architecture Layers

### 1. Frontend (Dashboard)
- Next.js 14 App Router (`dashboard/`) — only UI
- Local all-in-one: `MO-DASHBOARD.bat` serves FE at `http://127.0.0.1:3002`
- TypeScript, Tailwind CSS
- Dark-mode responsive UI

### 2. Backend (API + Workflow Engine)
- Node.js + TypeScript — default `HOST=0.0.0.0` `PORT=3000` (LAN-reachable)
- Default CORS origin `http://127.0.0.1:3002` when `CORS_ORIGIN` unset
- SQLite (dev) / PostgreSQL (prod)
- Workflow engine with pause/resume/retry/cancel
- 9 pipeline agents (`AGENT_CATALOG`; CharacterDesigner / VoiceEditor / Publisher outside spine)

### 3. Rendering Engine
- FFmpeg for video composition
- FFprobe for quality verification
- 9:16 vertical (1080x1920, 30 FPS, H.264 MP4, AAC)

### 4. AI Provider Gateway
- Provider-agnostic LLM gateway
- OpenAI-compatible endpoints
- Support for OpenAI, Gemini, FreeLLMAPI
- Pluggable adapters for image/video/voice/avatar

### 5. Publishing Integrations
- TikTok Content Posting API (mock)
- Instagram Graph API (mock)
- YouTube Data API v3 (mock)
- OAuth authorization (mock)

### 6. Analytics & Growth
- Platform-specific analytics adapters (mock)
- Performance comparison and A/B testing (mock)
- AI-assisted recommendations

## Data Flow

```
INPUT → RESEARCH → SCRIPT → STORYBOARD →
VISUAL GENERATION → VIDEO GENERATION → QA → METADATA → ANALYTICS
(Publish / TTS / character design: outside default free-produce spine)
```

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