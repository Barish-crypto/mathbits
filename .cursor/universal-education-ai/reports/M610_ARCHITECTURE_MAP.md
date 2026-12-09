# M6.10 — Final Platform Architecture Map (Phase A)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    BROWSER / OPERATOR CLIENT (LAN/Local)                │
│     /create (Studio) · /dashboard (18-View Ops) · /jobs/[id] (Detail)   │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTP/SSE (Same-Origin Next.js :3002)
┌───────────────────────────────────▼─────────────────────────────────────┐
│              NEXT.JS DASHBOARD PROXY (:3002, dashboard/src/)            │
│   /api/v1/[...path] (JWT Bearer attach · Binary Range · SSE Passthrough)│
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTP + Bearer JWT (HS256) (:3000)
┌───────────────────────────────────▼─────────────────────────────────────┐
│            BACKEND HTTP EDGE (server/src/index.ts + security/)          │
│   CORS · Security Headers · 2MB Cap · Rate Limit · JWT Auth + Revoke    │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼─────────────────────────────────────┐
│        M6.9 UNIFIED API v1 FACADE (51+ routes) + M6.10 HARDENING        │
│  Envelopes · 14 Error Codes · Cross-User Isolation · Abuse Caps · SSE   │
└───────┬───────────────────────────┬───────────────────────────┬─────────┘
        │                           │                           │
┌───────▼───────────┐   ┌───────────▼───────────┐   ┌───────────▼─────────┐
│ M6 OS LAYER       │   │ M4 PRODUCTION ENGINE  │   │ STORAGE & SUBPROC   │
│ M6.1 Job Control  │   │ M4.1 Quality/Render   │   │ SQLite reel_factory │
│ M6.2 DAG Workflow │   │ M4.2 Domain Models    │   │ M6.4 Local CAS FS   │
│ M6.3 Scheduler    │   │ M4.3 16-Stage Orch    │   │ JSONL Logs (Redacted│
│ M6.4 Artifact Reg │   │ M4.4 2D/3D Motion     │   │ FFmpeg/FFprobe      │
│ M6.5 Traceability │   │ M4.5 AI Director      │   │ (execFile, no shell)│
│ M6.6 Multi-Job    │   │ M5 Production Intel   │   │ Sanitized Child Env │
│ M6.7 Templates    │   └───────────────────────┘   └─────────────────────┘
│ M6.7.1 Create Svc │
│ M6.8 Obs/Recovery │
└───────────────────┘
```
