# 06 — Tham Chiếu Cơ Sở Dữ Liệu, Lưu Trữ & API (Database & API Reference)

## 1. Kiến trúc lưu trữ thực tế (Dual Persistence Model)

Hệ thống sử dụng **hai lớp lưu trữ song song**:

1. **Tệp JSON ghi nguyên tử (`tmp` → `rename`) + Thư mục Artifact trên đĩa** — dùng bởi **luồng Create M8.7–M8.11 hiện hành**:
   - `server/data/m811_autonomous/m811_jobs.json` — tối đa 150 job M8.11 gần nhất (`M811AutonomousJob[]`).
   - `server/data/m811_autonomous/m811_topic_queue.json` — hàng đợi chủ đề ưu tiên của người dùng.
   - `server/data/m811_autonomous/artifacts/<jobId>/` — chứa `experience.mp4`, `subtitles.srt`, `frame_preview.png`, `cover.png`, `experience.html`, `post_ready.txt`, `quality_and_provenance.json`.
   - `server/data/m810_creator/m810_jobs.json` & `m810_versions.json` — lịch sử job & các phiên bản trải nghiệm bất biến (Save/Duplicate/Compare/Restore).
   - `server/data/m88_quality_reports.json` — lịch sử append-only 60 báo cáo kiểm định M8.8 gần nhất.
   - `server/data/m89_exports/recent_music_tracks.json` — 12 bản nhạc gần nhất để xoay vòng không lặp.
   - `.overhaul/` — 10 tệp JSON/Markdown bền vững cho checkpoint chiến dịch (`DurableOverhaulStateManager`).

2. **Cơ sở dữ liệu SQLite (WAL mode, `PRAGMA foreign_keys = ON`, `busy_timeout = 8000`)** tại `server/data/reel_factory.db` (`server/src/db/index.ts`, `server/src/db/schema.sql`) — dùng bởi **luồng Studio/Workflow cổ điển, Knowledge Graph và AI Teacher**.

---

## 2. Các bảng SQLite chính & Quan hệ (`server/src/db/schema.sql`)

| Nhóm | Tên bảng | Cột khóa & Quan hệ chính | Vai trò |
|---|---|---|---|
| **Người dùng & Dự án** | `users`, `projects`, `characters` | `projects.user_id → users.id`; `characters.user_id → users.id` | Quản lý chủ sở hữu (multi-tenant) & dự án |
| **Nhà cung cấp AI** | `ai_providers`, `model_configs`, `usage_records`, `cost_records`, `budget_policies` | `model_configs.provider_id → ai_providers.id`; `cost_records.video_job_id → video_jobs.id` | Cấu hình provider, theo dõi chi phí & trần ngân sách |
| **Pipeline Video Cổ Điển** | `video_jobs`, `workflows`, `workflow_events`, `agent_runs` | `workflows.video_job_id → video_jobs.id`; `agent_runs.workflow_id → workflows.id` | Vòng đời job cổ điển (`created`..`completed`/`failed`/`cancelled`), checkpoint stage |
| **Nội dung & Media** | `scripts`, `storyboards`, `scenes`, `media_assets`, `generated_clips`, `voice_assets`, `render_jobs`, `asset_provenance` | Đều nối khóa ngoại về `video_jobs.id` (`scenes → storyboards.id`) | Lưu kịch bản, cảnh quay, clip, giọng đọc, tệp xuất và nguồn gốc bản quyền |
| **QA & Tự sửa (SQLite)** | `quality_checks`, `qa_runs`, `qa_checks`, `qa_findings`, `repair_attempts`, `approval_requests` | `qa_checks → qa_runs → video_jobs`; `repair_attempts → qa_findings` | Lưu kết quả QA, phát hiện lỗi, tối đa 3 lần sửa có `idempotency_key` |
| **Xuất bản & Phân tích** | `social_accounts`, `oauth_credentials`, `publishing_jobs`, `published_posts`, `analytics_snapshots`, `audit_logs` | `oauth_credentials → social_accounts`; `analytics_snapshots → published_posts` | Tài khoản TikTok/IG/YouTube, token mã hóa AES-GCM, lịch sử đăng & kiểm toán |
| **Đồ thị Tri thức (M30.3)** | `kg_nodes`, `kg_aliases`, `kg_edges`, `kg_edge_evidence` | `kg_edges.(source/target)_node_id → kg_nodes.id`; `kg_edge_evidence → kg_edges.id` | Lưu khái niệm, bí danh, quan hệ có bằng chứng xác minh |
| **Gia sư AI (M30.4)** | `teacher_learners`, `teacher_sessions` | `teacher_sessions.learner_id → teacher_learners.learner_id` | Lưu tiến độ người học & phiên học tương tác |
| **Migration** | `schema_migrations` | `id PRIMARY KEY` | Sổ cái migration nhẹ khởi chạy tự động trong `getDb()` |

---

## 3. Các nhóm API Endpoint quan trọng

Tất cả endpoint `/api/v1/*` đều tuân theo **M6.9 Unified Envelope** (`server/src/m69/contracts.ts`):
- Thành công: `{ success: true, data: ..., meta: { requestId, correlationId, timestamp, apiVersion: "v1", schemaVersion } }`
- Lỗi: `{ success: false, error: { code, message, details }, meta: ... }`
- Xác thực mặc định: `Authorization: Bearer <JWT>` (trừ `GET /health`, `POST /api/auth/token`, `GET /oauth/callback`).

### 3.1. Nhóm M8.11 — One-Click Autonomous Creator *(Luồng Create chính)* (`server/src/m69/routes/experienceCreatorRoutes.ts`)

| Method & Path | Đầu vào | Đầu ra & Mã HTTP | Ghi chú |
|---|---|---|---|
| `GET /api/v1/autonomous-creator/status` | — | `200` `{ systemState, activeJob, totalCompleted, totalFailed, remainingTopicsCount, maintenanceMode, recentHistory[] }` | Miễn rate limit (`index.ts:294`) |
| `POST /api/v1/autonomous-creator/create` | Header tùy chọn `Idempotency-Key`; Body `{ topic?: string, sync?: boolean, produceVideo?: boolean }` | `202` (mới) hoặc `200` (`deduplicated: true`) chứa `M811TriggerResult` | Khóa atomic theo `tenantId`; chặn nếu `MAINTENANCE_MODE=true` hoặc role `viewer` |
| `GET /api/v1/autonomous-creator/jobs` | — | `200` `{ jobs: M811AutonomousJob[], total }` | Lọc theo tenant hiện tại |
| `GET /api/v1/autonomous-creator/jobs/:jobId` | — | `200` `M811AutonomousJob` | Miễn rate limit cho polling |
| `GET /api/v1/autonomous-creator/jobs/:jobId/video` | Header tùy chọn `Range: bytes=...` | `200` / `206 Partial Content` (`video/mp4`) | Stream trực tiếp qua `res.sendFile` + kiểm tra containment |
| `GET /api/v1/autonomous-creator/jobs/:jobId/download?artifactId=...` | `artifactId` (tùy chọn) | Stream tệp tương ứng (`mp4`/`srt`/`png`/`html`/`json`) | Chỉ phục vụ artifact có `validationStatus === "VALID"` |
| `POST /api/v1/autonomous-creator/jobs/:jobId/cancel` | — | `200` `M811AutonomousJob` | Gửi tín hiệu hủy tới M8.11 & M8.10 |
| `POST /api/v1/autonomous-creator/jobs/:jobId/retry` | `{ sync?: boolean }` | `202` `M811AutonomousJob` | Chỉ cho job `FAILED`, tối đa 2 lần thử lại |

### 3.2. Các nhóm API v1 khác (6 Sub-Router trong `server/src/m69/routes/`)

- **Platform Meta (`platformMetaRoutes.ts`):** `/api/v1/meta`, `/api/v1/capabilities`, `/api/v1/openapi.json`, `/api/v1/auth/*`.
- **M7 Intelligence (`intelligenceRoutes.ts`):** `/api/v1/intelligence/*` (Topic understanding, research, curriculum, concept graph, simulation, narration, evaluation).
- **Unified Jobs & Workflows (`jobsWorkflowRoutes.ts`):** `/api/v1/jobs/*`, `/api/v1/batches/*`, `/api/v1/workflows/*`.
- **Artifacts, Knowledge & Observability (`artifactsObservabilityRoutes.ts`):** `/api/v1/artifacts/*`, `/api/v1/knowledge/*`, `/api/v1/observability/*`, `/api/v1/events/stream` (SSE).
- **M8.1–M8.6 Interactive Labs (`interactiveLabsRoutes.ts`):** `/api/v1/visualizations/*`, `/api/v1/simulations/*`, `/api/v1/experiences-3d/*`, `/api/v1/math-algo-lab/*`, `/api/v1/science-lab/*`, `/api/v1/controller/*`.
- **M8.7–M8.10 Composer, Quality, Exporter & Universal Creator (`experienceCreatorRoutes.ts`):**
  - `/api/v1/composer/templates`, `/api/v1/composer/create`, `/api/v1/composer/experiences/:id` (`GET`/`PATCH`/`DELETE`/`timeline`/`interact`)
  - `/api/v1/quality/validators`, `/api/v1/quality/evaluate`, `/api/v1/quality/reports`
  - `/api/v1/exports/formats`, `/api/v1/exports/profiles`, `/api/v1/exports/jobs/*`
  - `/api/v1/universal-creator/skills`, `/api/v1/universal-creator/create`, `/api/v1/universal-creator/jobs/:id/*`, `/api/v1/universal-creator/versions/*`
- **Legacy `/api/*` (`server/src/api/routes/` — 7 Sub-Routers):** `/health`, `/api/auth/token`, `/api/jobs/*`, `/api/free-pipeline/*`, `/api/m43/*`, `/api/m45/*`, `/api/m5/*`, `/api/m6/*`, `/api/knowledge/*`, `/api/teacher/*`, `/api/publish/*`, `/api/analytics/*`.

---

## 4. Kiểu dữ liệu TypeScript cốt lõi & Máy trạng thái Job

- **`M811JobState` (15 trạng thái — `server/src/m811/types.ts`):**
  `IDLE` → `QUEUED` → `SELECTING_TOPIC` → `RESEARCHING` → `PLANNING` → `GENERATING` → `COMPOSING` → `VALIDATING` (⇄ `REPAIRING`) → `RENDERING` → `EXPORTING` → `SAVING` → `COMPLETED` | `FAILED` | `CANCELLED`.
  Hàm `assertValidM811Transition(from, to)` chặn mọi chuyển trạng thái sai luật. `FAILED` chỉ được phép quay về `QUEUED` qua `retryJob()`.
- **`M810SemanticTruth` (`server/src/m810/types.ts`):** `{ normalizedTopic, domain, subdomain, coreConcepts[], excludedConcepts[], language }`.
- **`M87ComposedExperience` (`server/src/m87/types.ts`):** `{ experienceId, topic, title, domain, scenes[], timeline, controllerSessions, metadata }`.
- **`M88QualityReport` (`server/src/m88/types.ts`):** `{ reportId, experienceId, overallStatus, weightedScore, overallEvidenceCoverage, validatorResults[15], criticalIssues[], warnings[], releaseGate }`.
- **`M811ArtifactRecord` (`server/src/m811/types.ts`):** `{ artifactId, jobId, kind, fileName, filePath, mimeType, bytes, sha256, validationStatus, validationChecks[], mediaDetails? }`.

---

## 5. Danh mục Biến môi trường (Chỉ tên biến & mục đích — Không ghi giá trị bí mật)

Nguồn: `C:\Project\video\.env.example`, `server/src/index.ts`, `dashboard/src/lib/backend.ts`:

| Nhóm | Tên biến môi trường | Mục đích |
|---|---|---|
| **Runtime & Mạng** | `PORT`, `BACKEND_URL`, `BACKEND_LAN_URL`, `LAN_IP`, `CORS_ORIGIN`, `MAX_BODY_BYTES`, `AUTO_SEED_DEMO`, `MAINTENANCE_MODE`, `MAINTENANCE_MESSAGE` | Cổng chạy server (`3000`), URL kết nối từ Dashboard (có fallback LAN), bật/tắt demo seed và chế độ bảo trì |
| **Lưu trữ & FFmpeg** | `DATABASE_PATH`, `FFMPEG_PATH`, `FFPROBE_PATH`, `M89_DISABLE_VIRAL_ENGINE` | Đường dẫn SQLite, đường dẫn thực thi `ffmpeg`/`ffprobe` trên Windows, công tắc tắt engine Python nếu cần debug `lavfi` |
| **Bảo mật & Auth** | `JWT_SECRET`, `ENCRYPTION_KEY`, `AUTH_REQUIRED`, `DEMO_AUTH_ENABLED`, `DEMO_AUTH_ALLOW_ADMIN`, `JWT_EXPIRES_SEC`, `BACKEND_API_TOKEN`, `API_BEARER_TOKEN`, `BOOTSTRAP_API_TOKEN`, `NIGHTLY_API_TOKEN_FILE`, `RATE_LIMIT_ENABLED` | Xác thực JWT HS256, mã hóa OAuth AES-GCM, giới hạn tốc độ 60 req/phút/IP |
| **Chính sách chi phí** | `PROVIDER_MODE`, `COST_MODE`, `DAILY_VIDEO_TARGET`, `DAILY_COST_CEILING_USD`, `EMERGENCY_STOP`, `LLM_RATE_LIMIT_PER_MIN` | Khóa mặc định `COST_MODE=free_only` không tự chuyển sang API trả phí |
| **Provider tùy chọn (Luồng Studio cũ)** | `LLM_PROVIDER`, `LLM_FALLBACK_ORDER`, `FREELLM_API_KEY`, `FREELLM_BASE_URL`, `FREELLM_MODEL`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `POLLINATIONS_BASE_URL`, `PEXELS_API_KEY`, `PIXABAY_API_KEY`, `EPIDEMIC_SOUND_MCP_API_KEY`, `EDGE_TTS_VOICE_VI`, `EDGE_TTS_VOICE_EN`, `VOICE_PROVIDER`, `IMAGE_PROVIDER`, `VIDEO_PROVIDER`, `STORAGE_PROVIDER`, `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET` | Các adapter ngoài/miễn phí dùng cho luồng studio/SQLite (không bắt buộc cho luồng M8.11) |
| **Xuất bản MXH (Tùy chọn)** | `PUBLISH_PROVIDER`, `PUBLISH_DRY_RUN`, `PIPELINE_AUTO_PUBLISH`, `OAUTH_REDIRECT_URI`, `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `INSTAGRAM_APP_ID`, `YOUTUBE_CLIENT_ID` | OAuth & đăng tải mạng xã hội (mặc định tắt tự động đăng `PIPELINE_AUTO_PUBLISH=false`) |
