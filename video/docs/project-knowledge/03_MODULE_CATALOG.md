# 03 — Danh Mục Từng Mô-đun (Module-by-Module Catalog)

Tài liệu này phân loại các mô-đun chính trong `C:\Project\video` dựa trên **bằng chứng import, call site và thực thi thực tế**, tách biệt rõ:
- **ACTIVE (Đang chạy trên luồng Create chính M8.11)**
- **ACTIVE-STUDIO / SECONDARY (Đang hoạt động qua API/Trang Studio phụ hoặc SQLite pipeline)**
- **LEGACY / DUPLICATE / DISCONNECTED / EMPTY (Trùng lặp chức năng, rời rạc hoặc chưa nối vào luồng chính)**

---

## A. Các mô-đun cốt lõi đang chạy trên luồng Create chính (`ACTIVE`)

### 1. `server/src/m811/` — Zero-Configuration Autonomous Creator
- **Bài toán giải quyết:** Biến toàn bộ quá trình nghiên cứu, mô phỏng, kiểm định và xuất video thành 1 nút bấm không cần cấu hình.
- **Nhận vào:** `M811TriggerOptions` (`tenantId`, `ownerId`, `topic?`, `idempotencyKey?`).
- **Tạo ra:** `M811AutonomousJob` (15 trạng thái) + thư mục artifact hoàn chỉnh (`experience.mp4`, `subtitles.srt`, `cover.png`, `post_ready.txt`, `experience.html`, `quality_and_provenance.json`).
- **Phụ thuộc vào:** `m810/`, `m89/`, `m85/unitsAndValidation.ts`, `knowledgeAndLearningBridge.ts`, `tiktokIntegration.ts`, `visualFrameQa.ts`.
- **Ai phụ thuộc vào nó:** `m69/routes/experienceCreatorRoutes.ts`, Dashboard `M811AutonomousCreator.tsx`.
- **Chế độ lỗi:** Lỗi ở M8.8 (`QUALITY_GATE_BLOCKED`), lỗi FFmpeg (`VIDEO_RENDER_FAILED`), restart giữa chừng (`RECOVERY_BACKEND_RESTART`).
- **Kiểm thử:** `m811.test.ts`, `masterCampaignBenchmark.test.ts`.

### 2. `server/src/m810/` — Unified One-Click Universal Experience Orchestrator
- **Bài toán giải quyết:** Điều phối 11 stage phụ thuộc có kiểm soát cache, phiên bản hóa (save/duplicate/compare/restore) và ánh xạ 17 canonical Skills.
- **Nhận vào:** `M810CreateRequest` (`topic`, `language`, `audienceLevel`, `seed`, `options`).
- **Tạo ra:** `M810CreationJob` (chứa `M810SemanticTruth`, `routingPlan`, `M87ComposedExperience`, `M88QualityReport`, `versionId`).
- **Phụ thuộc vào:** `m87/`, `m88/`, `m89/`, `m85/unitsAndValidation.ts`, thư mục `.cursor/skills/*/SKILL.md`.
- **Ai phụ thuộc vào nó:** `m811/autonomousCreator.ts`, `m69/routes/experienceCreatorRoutes.ts`, Dashboard `M810OneClickExperienceCreator.tsx`.
- **Chế độ lỗi:** Phân loại chủ đề mơ hồ rơi vào `general_science` (`DEF-FIN-02`) hoặc `physics` chung cho `Quantum Computing` (`DEF-FIN-01`).
- **Kiểm thử:** `m810.test.ts`.

### 3. `server/src/m89/` — Universal Experience Exporter & Viral Motion Video Renderer
- **Bài toán giải quyết:** Xuất trải nghiệm M8.7 thành video dọc MP4 thật (`1080×1920 @30fps`), phụ đề `.srt`, ảnh xem trước và gói web tương tác offline (`standalone_offline`).
- **Nhận vào:** `M87ComposedExperience` + `M89ExportOptions` (`aspectRatio`, `audioMode`, `locale`, `excludeMusicTracks`).
- **Tạo ra:** `M89ExportJob` + tệp `experience.mp4`, `subtitles.srt`, `frame_preview.png`, `experience.html`.
- **Phụ thuộc vào:** Python `viralMotionRenderer.py` (`PIL`, `numpy`), `ffmpeg`/`ffprobe` (`utils/trackedExec.ts`), `audio/musicLibrary.ts`, `m85/unitsAndValidation.ts`, `m87/curatedStemRegistry.ts`.
- **Ai phụ thuộc vào nó:** `m810/orchestrator.ts`, `m811/autonomousCreator.ts`, `m69/routes/experienceCreatorRoutes.ts`.
- **Chế độ lỗi:** Substring matching rộng trong `viralMotionBridge.ts` & `videoLocalization.ts` (đã sửa `orbit` trong `DEF-AUD-01`, còn lỗi `quantum` ở `DEF-FIN-01`); fallback badge mặc định `"algorithms"` trong `motionGraphics.ts` (`DEF-FIN-02`); thiếu Python thì hạ cấp về FFmpeg `lavfi`.
- **Kiểm thử:** `m89.test.ts`, `viralConceptRouting.test.ts`, `m89.transformerRegression.test.ts`.

### 4. `server/src/m88/` — Interactive Experience Quality Engine & Bounded Repair Loop
- **Bài toán giải quyết:** Cổng kiểm định bắt buộc gồm **15 validator độc lập** (`validators.ts`), tách biệt điểm bằng chứng và chặn xuất bản nếu có lỗi nghiêm trọng (`criticalIssues`), kèm vòng tự sửa an toàn tối đa 3 lần (`repairLoop.ts`).
- **Nhận vào:** `M87ComposedExperience` + `M88ValidationContext`.
- **Tạo ra:** `M88QualityReport` (lưu append-only tại `server/data/m88_quality_reports.json`).
- **Phụ thuộc vào:** `m87/`, `m84/cryptoLab.ts` (xác minh lại SHA-256 thật chống tautology).
- **Ai phụ thuộc vào nó:** `m810/orchestrator.ts`, `m811/autonomousCreator.ts`, `m69/routes/experienceCreatorRoutes.ts`.
- **Chế độ lỗi:** Chưa có validator đối chiếu chéo giữa tiêu đề sau dịch (`m89/videoLocalization.ts`) với chủ đề gốc để bắt `DEF-FIN-01`.
- **Kiểm thử:** `m88.test.ts`, `m811/masterCampaignBenchmark.test.ts`.

### 5. `server/src/m87/` — Multi-Modal Experience Composer & Curated STEM Registry
- **Bài toán giải quyết:** Ghép kế hoạch ngữ nghĩa (`templatesAndPlanner.ts`), danh mục STEM tinh tuyển (`curatedStemRegistry.ts` — 66 chủ đề), các phiên mô phỏng (`m86/`), lời thoại/phụ đề (`audioAndSubtitles.ts`) thành 1 trải nghiệm thống nhất.
- **Nhận vào:** `{ topic, audienceLevel, simulateAudioFailure?, simulateModelFailure? }`.
- **Tạo ra:** `M87ComposedExperience` (`scenes[]`, `timeline`, `controllerSessions`, `subtitleCues`).
- **Phụ thuộc vào:** `m81/`..`m86/`, `m85/unitsAndValidation.ts`.
- **Ai phụ thuộc vào nó:** `m810/`, `m88/`, `m89/`.
- **Chế độ lỗi:** Chủ đề học thuật lạ chưa nằm trong danh mục sẽ rơi về mẫu 2 cảnh chung (`gen_concept_intro`, `gen_interactive_lab` — `DEF-FIN-02`).
- **Kiểm thử:** `m87.test.ts`, `nonPhysicsFallback.test.ts`.

### 6. `server/src/m81/` – `server/src/m86/` — Động cơ Trực quan hóa, Mô phỏng & Phòng thí nghiệm STEM
- **M8.1 (`m81/`):** Dựng cảnh trực quan hóa ngữ nghĩa (`sceneBuilder.ts`, `typeRegistry.ts`).
- **M8.2 (`m82/`):** Runtime mô phỏng theo bước thời gian & thí nghiệm (`runtime.ts`, `engines.ts`).
- **M8.3 (`m83/`):** Studio không gian 2D/3D (`modePlanner.ts`, `renderer.ts`, `sceneBuilders.ts`).
- **M8.4 (`m84/`):** Phòng thí nghiệm Toán học, Thuật toán & Mật mã học thực (`algorithms.ts`, `cryptoLab.ts` dùng `node:crypto` SHA-256 thật, `mathEngine.ts`, `expressionEngine.ts`).
- **M8.5 (`m85/`):** Phòng thí nghiệm Khoa học (`physicsLab.ts`, `chemistryLab.ts`, `biologyAndSpaceLab.ts`, `unitsAndValidation.ts` — nơi đặt bộ định tuyến `isChemistryOrbitalTopic` / `isAstronomyOrbitalTopic`).
- **M8.6 (`m86/`):** Bộ điều khiển thí nghiệm thời gian thực (`controller.ts`, `parameterRegistry.ts`, `presetsAndComparison.ts`) — cầu nối trực tiếp được M8.7 gọi để sinh dữ liệu số thực cho từng cảnh.
- **Trạng thái:** **ACTIVE** (đều được gọi trực tiếp qua M8.6 → M8.7 → M8.10 → M8.11 và có đầy đủ test `m81.test.ts`..`m86.test.ts`).

### 7. `server/src/m69/` + `server/src/security/` + `server/src/m610/` — Cổng API v1 & Lớp Bảo mật
- **Bài toán giải quyết:** Chuẩn hóa mọi API `/api/v1/*` theo envelope thống nhất (`success`, `data`, `error`, `meta`, `X-API-Version`, `X-Request-Id`), SSE event bus (`realtimeBus.ts`), OpenAPI (`openapi.ts`), xác thực JWT HS256 (`security/jwt.ts`, `authMiddleware.ts`), giới hạn tốc độ (`rateLimiter.ts`), mã hóa OAuth (`encryption.ts`), kiểm tra path containment (`m610/securityGuards.ts`).
- **Trạng thái:** **ACTIVE** (mọi request đi qua `server/src/index.ts`).

### 8. `server/src/audio/musicLibrary.ts` — Thư viện Nhạc nền Miễn phí & Tạo nhạc FFmpeg
- **Bài toán giải quyết:** Cung cấp nhạc nền epic không lời cho M8.9/M8.11 (xoay vòng 13 track thực miễn phí bản quyền — 3 Pixabay + 10 Incompetech, có ghi công CC BY 4.0 khi cần; dự phòng bằng `renderMoodMusic` qua FFmpeg `lavfi`).
- **Trạng thái:** **ACTIVE**.

---

## B. Các mô-đun hoạt động thứ cấp (`ACTIVE-STUDIO / SECONDARY`)

| Thư mục | Vai trò | Trạng thái thực tế |
|---|---|---|
| `server/src/db/` | SQLite WAL (`reel_factory.db`, 27 bảng) + migration nhẹ | **ACTIVE-SECONDARY:** Dùng bởi server boot (`AUTO_SEED_DEMO`), `/api/*` legacy, `workflows/`, `knowledgeGraph/`, `teacher/`. **Không** lưu job M8.11 (M8.11 lưu JSON riêng). |
| `server/src/workflows/` | `WorkflowEngine` (10 stage SQLite) & `freeLivePipeline.ts` | **ACTIVE-SECONDARY / LEGACY:** Chạy demo seed khi khởi động và phục vụ `/api/free-pipeline/*`, `/api/jobs/*`. Không được gọi bởi M8.11. |
| `server/src/m43/`, `m44/`, `m45/`, `m5/`, `m6/`–`m68/` | Pipeline giáo dục M4–M6 (Timeline, Domain Renderer, Artifacts, Knowledge Traceability, Multi-Job Queue, Template Intelligence, Observability) | **ACTIVE-SECONDARY:** Có route riêng dưới `/api/v1/*` và panel tương ứng trong Dashboard (`M62WorkflowPanel`..`M69UnifiedOpsDashboard`), đầy đủ test, nhưng tách biệt với luồng M8.11 một nút bấm. |
| `server/src/m71/`–`m711/` | Bộ động cơ trí tuệ M7 (Topic Understanding, Research, Curriculum, Concept Graph, Visual Planning, Simulation, Narration, Evaluation, Canonical Semantics, Unified Production) | **ACTIVE-SECONDARY:** Mở qua `/api/v1/intelligence/*` (`intelligenceRoutes.ts`). Luồng M8.11 chỉ dùng khái niệm tương đương nội bộ trong `m810/skillRouter.ts` và `m811/topicAndResearch.ts`. |
| `server/src/rendering/` | `ffmpegRenderer.ts`, `renderJobManager.ts`, `finalMp4Gate.ts`, `videoInspector.ts`, `m41Subtitles.ts` | **ACTIVE-SECONDARY:** Dùng cho pipeline SQLite / M4–M6 và các bài test gate MP4. M8.9 có renderer riêng (`videoExporter.ts` + `viralMotionRenderer.py`). |
| `server/src/providers/` | Cổng kết nối `LLMGateway` (FreeLLMAPI/Ollama/OpenAI/Gemini), `ImageProvider`, `VoiceProvider` (`edge-tts`), `StorageProvider` (local/S3 SigV4), `costPolicy.ts` | **ACTIVE-SECONDARY:** Dùng trong luồng free/studio pipeline; M8.11 hoạt động thuần cục bộ không gọi LLM ngoài để đảm bảo tốc độ và 0 chi phí. |
| `server/src/overhaul/` | `DurableOverhaulStateManager` + `checkpointCli.ts` | **ACTIVE (Ops/Audit):** Quản lý `.overhaul/`, test `overhaulStateManager.test.ts` pass `6/6`, nhưng chưa tự đồng bộ 10/10 tệp live (`DEF-AUD-02`). |

---

## C. Các mô-đun trùng lặp, rời rạc, cổ điển hoặc rỗng (Discrepancies & Technical Debt)

| Mô-đun / Đường dẫn | Phân loại | Bằng chứng thực tế từ mã nguồn |
|---|---|---|
| `C:\Project\video\shared\` & `C:\Project\video\client\` | **RỖNG (DEAD DIRS)** | Hoàn toàn không có tệp nào bên trong; không có import nào tham chiếu. |
| `C:\Project\.cursor\universal-education-ai\` vs `server/src/m810/skillRouter.ts` | **TÁCH BIỆT / TRÙNG VAI TRÒ** | Gói M1–M4 ngoài repo có `registry.ts`, `router.ts`, `orchestrator/`, `knowledge/`, `video/`. Tuy nhiên trong `server/src/`, chỉ có `m43/knowledgeBridge.ts` tham chiếu động `knowledge/service.ts` và `m71`/`m72` đọc `skills.registry.json`; luồng M8.10–M8.11 tự cài đặt bộ router 17-Skill độc lập. Ngoài ra gói này đang có 3 lỗi `tsc` có sẵn (`router.ts:317,340`, `skill16.test.ts:66`). |
| Hai hệ thống lưu trữ Job: `video_jobs` (SQLite) vs `m811_jobs.json` / `m810_jobs.json` (JSON) | **TRÙNG LẶP KIẾN TRÚC** | Người dùng bấm Create ở `/` tạo job trong `server/data/m811_autonomous/m811_jobs.json`, **không** xuất hiện trong bảng SQLite `video_jobs` (trang `/jobs` cũ). |
| Hai hệ thống dựng Video: `rendering/ffmpegRenderer.ts` + `direction/` + `m43/orchestrator.ts` vs `m89/videoExporter.ts` + `viralMotionRenderer.py` | **TRÙNG LẶP PIPELINE** | Pipeline cũ hướng tới video có giọng đọc TTS + ảnh stock/AI + đạo diễn cảnh; pipeline M8.9/M8.11 hiện hành hướng tới đồ họa chuyển động khoa học bằng Python Pillow/NumPy + nhạc nền không lời + phụ đề tiếng Việt. |
| `server/src/agents/`, `autopilot/`, `businessIntelligence/`, `cinematic/`, `continuity/`, `creative/`, `creatorStudio/`, `distribution/`, `domains/`, `evolution/`, `layers/`, `learning/`, `productionQa/`, `prompts/`, `publishing/`, `research/`, `scheduler/`, `strategy/`, `studio/`, `teacher/`, `virtualProduction/`, `visual/` | **MÔ-ĐUN STUDIO MỞ RỘNG / CỔ ĐIỂN** | Đều tồn tại mã nguồn thật, có route dưới `/api/*` và trang tương ứng trong `dashboard/src/app/*`, nhưng **không nằm trên đường dẫn bắt buộc của nút Create M8.11** (trừ một phần `knowledgeGraph` / `learning` được kết nối nhẹ qua `m811/knowledgeAndLearningBridge.ts`). |
