# AI Reel Factory — System Architecture

## Overview

AI Reel Factory is a personal AI video studio that generates short-form vertical videos (TikTok, Instagram Reels, YouTube Shorts) from topics, URLs or content briefs.

## Architecture Layers

### 1. Frontend (Dashboard)
- Next.js 14 App Router (`dashboard/`) — primary UI
- Local all-in-one: `MO-DASHBOARD.bat` serves FE at `http://127.0.0.1:3002`
- TypeScript, Tailwind CSS
- Legacy Vite React app (`client/`) retained but not the active surface
- Dark-mode responsive UI

### 2. Backend (API + Workflow Engine)
- Node.js + TypeScript — default `HOST=0.0.0.0` `PORT=3000` (LAN-reachable)
- Default CORS origin `http://127.0.0.1:3002` when `CORS_ORIGIN` unset
- SQLite (dev) / PostgreSQL (prod)
- Workflow engine with pause/resume/retry/cancel
- 12 specialized agents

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
INPUT → RESEARCH → SCRIPT → STORYBOARD → CHARACTER DESIGN →
VISUAL GENERATION → VIDEO GENERATION → VOICE → EDITING →
RENDER → QA → REPAIR → APPROVAL → PUBLISH → ANALYTICS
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