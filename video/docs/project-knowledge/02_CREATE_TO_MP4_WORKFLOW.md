# 02 — Luồng Thực Thi Create-to-MP4 Chi Tiết (Complete Create Workflow)

Tài liệu này truy vết **chính xác đường chạy thực tế** của một thao tác bấm nút **Create** trên giao diện cho tới khi sinh ra tệp `experience.mp4` hoàn chỉnh trên đĩa. Không trộn lẫn thiết kế dự kiến với mã nguồn thực chạy.

---

## Tổng quan đường chạy thực tế

- **Trang khởi phát:** `/` (`dashboard/src/app/page.tsx`) hoặc `/create` (`dashboard/src/app/create/page.tsx`) — cả hai đều render trực tiếp component `M811AutonomousCreator` (`dashboard/src/components/M811AutonomousCreator.tsx`).
- **Tuyến API:** `POST /api/v1/autonomous-creator/create` → Next.js BFF Proxy → Backend `ApiRouter` → M6.9 `experienceCreatorRoutes.ts` → `M811AutonomousCreatorService.triggerAutonomousCreate()`.
- **Nơi lưu trạng thái & đầu ra:** `server/data/m811_autonomous/m811_jobs.json` và thư mục `server/data/m811_autonomous/artifacts/<jobId>/`.

---

## Truy vết từng giai đoạn (Stage-by-Stage Execution Trace)

### Giai đoạn 0: Giao diện người dùng & BFF Proxy

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | Người dùng bấm nút **Create** (tùy chọn nhập `topic` hoặc để trống cho chế độ hoàn toàn tự động) trong `M811AutonomousCreator.tsx`. |
| **Entry-point file** | `dashboard/src/components/M811AutonomousCreator.tsx` → `dashboard/src/app/api/v1/autonomous-creator/[...path]/route.ts` (hoặc route cụ thể) → `dashboard/src/lib/proxyRouteFactory.ts` & `dashboard/src/lib/backend.ts`. |
| **Main function** | `handleCreate` gọi `fetch("/api/v1/autonomous-creator/create", { method: "POST", headers: { "Idempotency-Key": ... }, body: JSON.stringify({ topic }) })` → `proxyToBackend()`. |
| **Input data** | `{ topic?: string }` + header `Idempotency-Key`. |
| **Output data** | HTTP `202 Accepted` (tạo mới) hoặc `200 OK` (`deduplicated: true`) chứa `M811TriggerResult` (`{ job, deduplicated, reason }`). |
| **Next module** | `server/src/index.ts` → `ApiRouter.handle()` (`server/src/api/routes.ts`) → `handleM69V1Request()` (`server/src/m69/router.ts`) → `handleExperienceCreatorRoutes()` (`server/src/m69/routes/experienceCreatorRoutes.ts:595`). |
| **Error handling** | Nếu `MAINTENANCE_MODE=true` → trả `RESOURCE_UNAVAILABLE`. Nếu role là `viewer` → `PERMISSION_DENIED`. Nếu JWT hết hạn ở BFF → `backend.ts` tự xin cấp lại token qua `/api/auth/token` (khi demo auth bật) và thử lại 1 lần. |
| **Retry behavior** | Giao diện poll `GET /api/v1/autonomous-creator/jobs/{jobId}` (được miễn rate-limit trong `server/src/index.ts:294`) cho đến khi job đạt trạng thái kết thúc (`COMPLETED`, `FAILED`, `CANCELLED`). |
| **Persistence** | Token JWT tạm lưu ở `server/data/.nightly_api_token` (best-effort). |
| **Relevant tests** | `dashboard/src/lib/m811OneButtonUi.test.ts`, `dashboard/src/lib/proxyRouteFactory.test.ts`, `dashboard/src/lib/backendAuth.test.ts`, `dashboard/src/lib/backendCache.test.ts`. |

---

### Giai đoạn 1: Khóa nguyên tử, chống bấm trùng & Xếp hàng (`IDLE` → `QUEUED`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | `handleExperienceCreatorRoutes` gọi `getSharedM811AutonomousCreator().triggerAutonomousCreate(...)`. |
| **Entry-point file** | `server/src/m811/autonomousCreator.ts` (dòng 336–422). |
| **Main function** | `M811AutonomousCreatorService.triggerAutonomousCreate(opts: M811TriggerOptions)`. |
| **Input data** | `{ tenantId, ownerId, idempotencyKey?, topic?, async: true, produceVideo: true }`. |
| **Output data** | Khởi tạo `M811AutonomousJob` với `jobId = m811_job_<timestamp>_<6hex>`, chuyển sang `QUEUED`, đặt khóa `activeJobByTenant.set(tenantId, jobId)` đồng bộ trước mọi `await`. |
| **Next module** | Khởi chạy bất đồng bộ `this.executeJobLifecycle(job, opts)` (với `.finally()` luôn nhả `releaseTenantLock`). |
| **Error handling** | Bấm nút Create liên tiếp sẽ không tạo job trùng mà trả lại job đang chạy (`reason: "ACTIVE_LOCK_DEDUP"`) hoặc replay theo `Idempotency-Key` (`reason: "IDEMPOTENCY_REPLAY"`). |
| **Retry behavior** | Nếu job lỗi (`FAILED`), API `POST /api/v1/autonomous-creator/jobs/:id/retry` gọi `retryJob()` tối đa **2 lần** (`M811_RETRY_LIMIT_EXCEEDED` ở lần 3). |
| **Persistence** | `this.persistStore()` ghi nguyên tử (`tmp` → `rename`) vào `server/data/m811_autonomous/m811_jobs.json` (giữ tối đa 150 job gần nhất). |
| **Relevant tests** | `server/src/m811/m811.test.ts`. |

---

### Giai đoạn 2: Chọn chủ đề & Khử trùng lặp (`QUEUED` → `SELECTING_TOPIC`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | Bước 1 trong `executeJobLifecycle()` (`server/src/m811/autonomousCreator.ts:476–500`). |
| **Entry-point file** | `server/src/m811/topicAndResearch.ts`, `server/src/m811/knowledgeAndLearningBridge.ts`. |
| **Main function** | `selectAutonomousTopic(...)`, `loadProducedTopicsFromKnowledgeGraph(...)`, `loadLearningDomainStats(...)`. |
| **Input data** | `opts.topic` (nếu người dùng gõ tay), danh sách chủ đề đã sản xuất từ `m811_jobs.json` + Knowledge Graph, hàng đợi `m811_topic_queue.json`, và `AUTONOMOUS_CURATED_CATALOG`. |
| **Output data** | `M811TopicSelectionRecord` (`selectedTopic`, `normalizedTopic`, `domain`, `language`, `sourcePriorityUsed`, `candidatesEvaluated`, `trendingClaimed: false`). |
| **Next module** | Giai đoạn 3 (`RESEARCHING`). |
| **Error handling** | Nếu người dùng không nhập chủ đề, hệ thống chấm điểm ưu tiên theo 5 nguồn (`USER_TOPIC_QUEUE` → `SAVED_BACKLOG` → `CONFIGURED_SERIES` → `BRAND_NICHE_CANDIDATES` → `AUTONOMOUS_CURATED_CATALOG`) và loại bỏ chủ đề quá giống các video đã làm. |
| **Persistence** | Cập nhật `job.topicSelection` và ghi `m811_jobs.json`. |
| **Relevant tests** | `server/src/m811/m811.test.ts`, `server/src/m811/masterCampaignBenchmark.test.ts`. |

---

### Giai đoạn 3: Hiểu ngữ nghĩa & Nghiên cứu có kiểm chứng (`SELECTING_TOPIC` → `RESEARCHING` → `PLANNING`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | Bước 2 & 3 trong `executeJobLifecycle()` (`server/src/m811/autonomousCreator.ts:502–518`). |
| **Entry-point file** | `server/src/m810/skillRouter.ts`, `server/src/m811/topicAndResearch.ts`, `server/src/m85/unitsAndValidation.ts`. |
| **Main function** | `buildM810SemanticTruth(selectedTopic, language)` và `conductAutonomousResearch(canonicalSemantic)`. |
| **Input data** | `selection.selectedTopic`, `selection.language`. |
| **Output data** | `M810SemanticTruth` (`normalizedTopic`, `domain`, `subdomain`, `coreConcepts`, `excludedConcepts`) và `M811ResearchRecord` (`establishedFacts`, `modelAssumptions`, `uncertainties`, `domainVerificationChecks`, `fabricatedCitations: false`). |
| **Next module** | Giai đoạn 4 (`GENERATING` qua `M810UniversalExperienceCreator`). |
| **Error handling** | Không bao giờ bịa đặt trích dẫn ngoài (`fabricatedCitations: false`). Kiểm tra phân tách Hóa học vs Thiên văn qua `isChemistryOrbitalTopic()` / `isAstronomyOrbitalTopic()` (`m85/unitsAndValidation.ts`) để chống lỗi `DEF-AUD-01`. |
| **Persistence** | Lưu `job.semanticTruth` và `job.research` vào `m811_jobs.json`. |
| **Relevant tests** | `server/src/m810/m810.test.ts`, `server/src/m811/masterCampaignBenchmark.test.ts`. |

---

### Giai đoạn 4 & 5: Thực thi mô phỏng & Biên soạn đa phương thức (`PLANNING` → `GENERATING` → `COMPOSING`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | `this.m810.createOneClick(...)` (`server/src/m811/autonomousCreator.ts:531–595`). |
| **Entry-point file** | `server/src/m810/orchestrator.ts` → `server/src/m87/composerEngine.ts` & `templatesAndPlanner.ts` → các lab `server/src/m81/`..`m86/`. |
| **Main function** | `M810UniversalExperienceCreator.createOneClick()` chạy 11 stage nội bộ (trong đó `domain_concept_planning` và `engine_skill_routing` cùng `parallelGroup: 2`), gọi `M87ExperienceComposerEngine.composeFromTopic()` và `M86RealtimeExperimentController`. |
| **Input data** | `{ topic, language, audienceLevel: "intermediate", experienceType: "auto", outputFormat: "none", depth: "standard", seed, options: { autoRepair: true, preferLocalFreeProviders: true, useCache: true } }`. |
| **Output data** | `M810CreationJob` chứa `experience: M87ComposedExperience` (gồm `scenes[]`, `subtitleCues[]`, `controllerSessions` có kết quả số thực từ mô phỏng M8.1–M8.6), `routingPlan`, `qualityReport`, `versionId`. |
| **Next module** | Giai đoạn 6 (`VALIDATING`). |
| **Error handling** | Nếu `m810Job.status === "FAILED"` → ném lỗi `CORE_GENERATION_FAILED` (recoverable). Lỗi audio tùy chọn ở tầng M8.7 chỉ ghi cảnh báo (`DEGRADED_OPTIONAL_AUDIO`), không chặn luồng vì M8.11 sẽ dựng nhạc riêng ở M8.9. |
| **Persistence** | Lưu tại `server/data/m810_creator/m810_jobs.json` và `m810_versions.json`, đồng thời đồng bộ tóm tắt vào `m811_jobs.json`. |
| **Relevant tests** | `server/src/m810/m810.test.ts`, `server/src/m87/m87.test.ts`, `server/src/m86/m86.test.ts`, `server/src/m84/m84.test.ts`, `server/src/m85/m85.test.ts`. |

---

### Giai đoạn 6 & 7: Cổng kiểm định 15 bộ kiểm tra M8.8 & Tự sửa có giới hạn (`COMPOSING` → `VALIDATING` ⇄ `REPAIRING`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | Thực thi bên trong `M810.createOneClick()` (stage `quality_validation` và `automatic_repair_revalidation`) và kiểm tra chốt chặn trong `M811AutonomousCreatorService` (`server/src/m811/autonomousCreator.ts:598–657`). |
| **Entry-point file** | `server/src/m88/qualityEngine.ts`, `server/src/m88/validators.ts` (15 validators), `server/src/m88/scoringAndGates.ts`, `server/src/m88/repairLoop.ts`. |
| **Main function** | `M88InteractiveExperienceQualityEngine.evaluateExperience()`, `runControlledM88RepairLoop()`. |
| **Input data** | `M87ComposedExperience` + `M88ValidationContext`. |
| **Output data** | `M88QualityReport` (`weightedScore`, `overallEvidenceCoverage`, `criticalIssues[]`, `warnings[]`, `releaseGate.decision`: `APPROVED` | `APPROVED_WITH_WARNINGS` | `BLOCKED`). |
| **Next module** | Nếu `APPROVED` hoặc `APPROVED_WITH_WARNINGS` → chuyển sang `RENDERING`. Nếu `BLOCKED` → ném `QUALITY_GATE_BLOCKED` (`recoverable: false`) và chuyển job sang `FAILED`. |
| **Error handling & Retry** | Vòng tự sửa `runControlledM88RepairLoop` giới hạn tối đa **3 vòng**, chỉ sửa các lỗi an toàn (phụ đề tràn thời gian, lệch timeline, thiếu metadata); **từ chối tuyệt đối** các lỗi nghiêm trọng như giả mạo SHA-256 (`CORRUPTED_ALGORITHM_OUTPUT`) hoặc sai mô hình (`WRONG_MODEL_FOR_TOPIC`). |
| **Persistence** | Append-only tại `server/data/m88_quality_reports.json` (giữ 60 báo cáo gần nhất). |
| **Relevant tests** | `server/src/m88/m88.test.ts`, `server/src/m811/masterCampaignBenchmark.test.ts`. |

---

### Giai đoạn 8: Dựng video thực 9:16 MP4 + Nhạc nền + Phụ đề + FFprobe (`VALIDATING` → `RENDERING`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | `this.m810.exportFromJob({ formatId: "video_mp4", options: { aspectRatio: "9:16", width: 1080, height: 1920, fps: 30, bitrateKbps: 5500, audioMode: "music_only", locale: "vi", ... } })` (`server/src/m811/autonomousCreator.ts:670–801`). |
| **Entry-point file** | `server/src/m89/exportManager.ts` → `server/src/m89/videoExporter.ts` → `server/src/m89/viralMotionBridge.ts` → `server/src/m89/viralMotionRenderer.py` (hoặc fallback `server/src/m89/motionGraphics.ts`) + `server/src/audio/musicLibrary.ts`. |
| **Main function** | `exportVideoMp4()`, `renderViralMotionVideoOnly()`, `resolveTrendEpicMusic()`, `buildExperienceSrt()`, `validateExportedMp4()`. |
| **Input data** | `M87ComposedExperience`, danh sách `excludeMusicTracks` (12 bài gần nhất để xoay vòng 13 bài nhạc miễn phí không bị lặp), `locale: "vi"`. |
| **Output data** | `experience.mp4` (`h264`, `1080x1920`, `30fps`, `yuv420p`, `aac 192k 48000Hz stereo`, `loudnorm -14 LUFS`, `+faststart`), `subtitles.srt`, và `frame_preview.png` (trích ở giây `0.5`). |
| **Next module** | `validateExportedMp4()` chạy `ffprobe` thật kiểm tra codec, độ phân giải, thời lượng, âm thanh, và giải mã khung hình → nếu hợp lệ, copy sang `server/data/m811_autonomous/artifacts/<jobId>/` kèm mã băm SHA-256 rồi sang `EXPORTING`. |
| **Error handling** | Nếu Python (`PIL`/`numpy`) lỗi hoặc bị tắt (`M89_DISABLE_VIRAL_ENGINE=1`), tự động dự phòng sang FFmpeg `lavfi` + `xfade`. Nếu `ffprobe` báo không hợp lệ → ném `VIDEO_RENDER_FAILED` (`recoverable: true`). |
| **Persistence** | Thư mục tạm trong `server/data/m89_exports/`, bản sao bất biến trong `server/data/m811_autonomous/artifacts/<jobId>/`, lịch sử nhạc tại `server/data/m89_exports/recent_music_tracks.json`. |
| **Relevant tests** | `server/src/m89/m89.test.ts`, `server/src/m89/viralConceptRouting.test.ts`, `server/src/m89/m89.transformerRegression.test.ts`. |

---

### Giai đoạn 9 & 10: Xuất gói tương tác Offline, Đóng gói TikTok, Visual Frame QA & Lưu Provenance (`RENDERING` → `EXPORTING` → `SAVING` → `COMPLETED`)

| Thuộc tính | Giá trị thực tế trong mã nguồn |
|---|---|
| **Trigger** | `executeJobLifecycle()` dòng 805–1012 (`server/src/m811/autonomousCreator.ts`). |
| **Entry-point file** | `server/src/m89/exportManager.ts` (`standalone_offline`), `server/src/m811/tiktokIntegration.ts`, `server/src/m811/visualFrameQa.ts`, `server/src/m811/knowledgeAndLearningBridge.ts`. |
| **Main function** | `exportFromJob({ formatId: "standalone_offline" })`, `runM31TikTokIntegration()`, `generateTikTokCoverImage()`, `runVisualFrameQa()`, `recordJobToKnowledgeAndLearning()`. |
| **Output data** | Trọn bộ artifact trong `server/data/m811_autonomous/artifacts/<jobId>/`:<br/>1. `experience.mp4` (SHA-256)<br/>2. `subtitles.srt` (SHA-256)<br/>3. `frame_preview.png` (SHA-256)<br/>4. `cover.png` (ảnh bìa 9:16 TikTok)<br/>5. `experience.html` (gói tương tác offline)<br/>6. `post_ready.txt` (tiêu đề, caption, hashtag, ghi công bản quyền nhạc)<br/>7. `quality_and_provenance.json` (toàn bộ bằng chứng nghiên cứu, routing 17 Skills, M8.8 report, visualFrameQa, thời lượng từng bước & bộ nhớ RSS). |
| **Error handling** | Lỗi ở `standalone_offline` hoặc `runM31TikTokIntegration` được ghi vào `job.warnings` (không hủy video MP4 đã kiểm định xong). `visualFrameQa` đo độ sáng khung mở đầu (`openingLuma`), biến thiên giữa cảnh (`avgSceneDelta`) và độ chuyển động (`motionDelta`). |
| **Completion** | Ghi `job.performance` (`externalPaidApiCalls: 0`, `estimatedPaidCostUsd: 0`), chuyển trạng thái `COMPLETED`, giải phóng khóa tenant. |
| **Relevant tests** | `server/src/m811/m811.test.ts`, `server/src/m811/masterCampaignBenchmark.test.ts`. |
