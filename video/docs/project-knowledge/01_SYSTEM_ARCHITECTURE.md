# 01 — Kiến Trúc Hệ Thống Toàn Diện (Complete System Architecture)

Tài liệu này mô tả kiến trúc **thực tế phát hiện từ mã nguồn** của **Universal Education AI (`M1–M8.11`)** thông qua **8 sơ đồ Mermaid** tương ứng trực tiếp với các tệp, lớp và hàm đang chạy trên đĩa.

---

## Sơ đồ 1: Kiến trúc hệ thống cấp cao (High-Level System Architecture)

```mermaid
flowchart TB
    User["Người dùng (Trình duyệt)"]
    subgraph FE["Dashboard — Next.js 14 (dashboard/, cổng 3002)"]
        Pages["39 Trang UI (/ & /create -> M811AutonomousCreator)"]
        BFF["157 Route Proxy BFF (/api/* & /api/v1/*)<br/>proxyRouteFactory.ts + backend.ts"]
    end

    subgraph BE["Backend API — Node 24 HTTP Server (server/, cổng 3000)"]
        HTTP["server/src/index.ts<br/>CORS + Security Headers + RateLimit + JWT AuthN"]
        Router["ApiRouter (server/src/api/routes.ts)"]
        V1["M6.9 Unified API v1 (/api/v1/*)<br/>6 Sub-Routers (m69/routes/)"]
        Legacy["Legacy API (/api/*)<br/>7 Sub-Routers (api/routes/)"]
        M811["M8.11 Autonomous Creator<br/>M811AutonomousCreatorService"]
        M810["M8.10 Universal Orchestrator<br/>M810UniversalExperienceCreator"]
        Engines["M8.1–M8.8 Labs, Composer & Quality Gate"]
        M89["M8.9 Exporter + viralMotionBridge.ts"]
        OldPipe["Legacy WorkflowEngine + M4.3 + Rendering"]
    end

    subgraph LocalTools["Công cụ chạy cục bộ (Zero-Cost)"]
        Py["Python: viralMotionRenderer.py<br/>(PIL + NumPy)"]
        FF["FFmpeg / FFprobe<br/>(H.264 1080x1920 + AAC 48kHz)"]
    end

    subgraph Storage["Lưu trữ bền vững"]
        JSONStore["JSON & Artifacts<br/>server/data/m811_autonomous/<br/>server/data/m810_creator/<br/>server/data/m89_exports/"]
        SQLite["SQLite WAL<br/>server/data/reel_factory.db<br/>(27 bảng)"]
        Overhaul[".overhaul/ (10 tệp)<br/>DurableOverhaulStateManager"]
        SkillsDir["C:/Project/.cursor/skills/<br/>17 Canonical SKILL.md"]
        CorePkg["C:/Project/.cursor/universal-education-ai/<br/>Gói lõi M1–M4 độc lập"]
    end

    User --> Pages --> BFF --> HTTP --> Router
    Router --> V1
    Router --> Legacy
    V1 --> M811 --> M810 --> Engines --> M89
    M89 --> Py --> FF
    M89 --> FF
    M811 --> JSONStore
    M810 --> SkillsDir
    Legacy --> OldPipe --> SQLite
    OldPipe -.->|knowledgeBridge.ts| CorePkg
    BE -.-> Overhaul
```

---

## Sơ đồ 2: Kiến trúc Backend (`server/src/`)

```mermaid
flowchart LR
    Req["IncomingMessage (node:http)"] --> Mid["index.ts Middleware<br/>1. applySecurityHeaders<br/>2. readBody (MAX_BODY_BYTES=2MB)<br/>3. Content-Type check (/api/v1)<br/>4. apiLimiter (60 req/min)<br/>5. requireAuth (JWT HS256)"]
    Mid --> AR["ApiRouter.handle()<br/>api/routes.ts"]

    AR -->|/api/v1/*| M69["handleM69V1Request()<br/>m69/router.ts"]
    AR -->|/api/*| Leg["dispatchLegacyApiSubRouters()<br/>api/routes/index.ts"]

    subgraph M69Sub["6 Sub-Router của M6.9 (m69/routes/)"]
        R1["platformMetaRoutes.ts<br/>(Meta, Auth, Capabilities)"]
        R2["intelligenceRoutes.ts<br/>(M7.1–M7.10 Intelligence)"]
        R3["jobsWorkflowRoutes.ts<br/>(Jobs, Batches, Workflows)"]
        R4["artifactsObservabilityRoutes.ts<br/>(M6.4–M6.8, SSE Events)"]
        R5["interactiveLabsRoutes.ts<br/>(M8.1–M8.6 Labs & Controller)"]
        R6["experienceCreatorRoutes.ts<br/>(M8.7–M8.11 Composer/QA/Export/Create)"]
    end

    subgraph LegSub["7 Sub-Router Legacy (api/routes/)"]
        L1["coreOpsJobsRoutes.ts"]
        L2["freePipelineMediaRoutes.ts"]
        L3["m4m5PipelineRoutes.ts"]
        L4["m6PlatformRoutes.ts"]
        L5["knowledgeTeacherRoutes.ts"]
        L6["studioCreativeRoutes.ts"]
        L7["creatorGrowthRoutes.ts"]
    end

    M69 --> M69Sub
    Leg --> LegSub
    R6 --> SendFile["res.sendFile() + assertSafeContainedRealpath<br/>(HTTP Range 206 streaming MP4)"]
```

---

## Sơ đồ 3: Giao tiếp Dashboard → Backend (Next.js BFF Proxy & Tự động cấp lại JWT)

```mermaid
sequenceDiagram
    autonumber
    participant UI as Trình duyệt (M811AutonomousCreator.tsx)
    participant BFF as Next.js Route Handler (/api/v1/autonomous-creator/...)
    participant Lib as dashboard/src/lib/backend.ts
    participant BE as Backend Node HTTP (:3000)

    UI->>BFF: POST /api/v1/autonomous-creator/create<br/>(Header: Idempotency-Key, Body: { topic? })
    BFF->>Lib: proxyToBackend(target, { method, headers, body })
    Lib->>Lib: resolveBackendUrl()<br/>(Thử 127.0.0.1:3000/health -> fallback LAN IPv4)
    Lib->>Lib: resolveBackendToken()<br/>(BACKEND_API_TOKEN / .nightly_api_token)
    alt Token hết hạn hoặc chưa có
        Lib->>BE: POST /api/auth/token (nếu DEMO_AUTH_ENABLED=true)
        BE-->>Lib: JWT HS256 mới
        Lib->>Lib: persistBackendToken() lưu lại token
    end
    Lib->>BE: Forward Request + Authorization: Bearer <JWT>
    BE-->>Lib: 202 Accepted { success: true, data: { job, deduplicated } }
    Lib-->>BFF: Response JSON nguyên trạng
    BFF-->>UI: 202 Accepted

    loop Polling mỗi ~1.5s đến khi COMPLETED / FAILED / CANCELLED
        UI->>BFF: GET /api/v1/autonomous-creator/jobs/{jobId}
        BFF->>BE: Forward GET (miễn Rate Limit cho read-only M8.11 poll)
        BE-->>UI: M811AutonomousJob (state, stateHistory, artifacts)
    end

    UI->>BFF: GET /api/v1/autonomous-creator/jobs/{jobId}/video (Range bytes=...)
    BFF->>BE: Stream MP4 qua res.sendFile() (206 Partial Content)
    BE-->>UI: Video player phát trực tiếp experience.mp4
```

---

## Sơ đồ 4: Điều phối 17 Skills và Đa Tác Tử (Skill & Agent Orchestration)

Kiến trúc thực tế có **2 lớp điều phối** cần phân biệt rõ:
- **Lớp Thiết kế/Thực thi Host-Native (`C:\Project\.cursor\universal-education-ai\`):** Dùng trong phiên làm việc AI trên IDE (Cursor `Task` subagent có receipt UUID thật) hoặc chạy tuần tự khi đứng trong tiến trình Node độc lập.
- **Lớp Điều phối Runtime Sản xuất Video (`server/src/m810/skillRouter.ts` + `orchestrator.ts`):** Chạy quyết định (deterministic) trong mọi yêu cầu tạo video, kiểm tra sự tồn tại của 17 `SKILL.md` trên đĩa và ánh xạ tới các động cơ M8.1–M8.9.

```mermaid
flowchart TB
    Req["Chủ đề đầu vào"] --> Sem["buildM810SemanticTruth()<br/>server/src/m810/skillRouter.ts"]
    Sem --> CheckDisk["inspectCanonical17SkillsOnDisk()<br/>Quét 17 SKILL.md tại .cursor/skills/"]
    Sem --> RoutePlan["buildTraceableRoutingPlan()<br/>Ánh xạ năng lực -> Skill -> Động cơ thực thi"]

    RoutePlan --> S02["Skill 02: algorithm-researcher<br/>-> topicAndResearch.ts"]
    RoutePlan --> S03["Skill 03–06: Animator/Math/Physics/AI<br/>-> M8.1–M8.6 Labs"]
    RoutePlan --> S08["Skill 08–09: Scriptwriter & Storyboard<br/>-> M8.7 Composer"]
    RoutePlan --> S10["Skill 10–11: Video & Audio Engineer<br/>-> M8.9 VideoExporter + MusicLibrary"]
    RoutePlan --> S12["Skill 12 & 17: Fact-Checker & QA<br/>-> M8.8 Quality Engine (15 Validators)"]
    RoutePlan --> S16["Skill 16: universal-debugger<br/>-> M8.8 Bounded Repair Loop"]

    subgraph HostLayer["Lớp M2/M2.1/M2.2 Host Multi-Agent (universal-education-ai/)"]
        H1["HostOrchestrator + CursorTaskAdapter"]
        H2{"Có Host Task API?"}
        H3["Chạy song song Subagent thật<br/>Ghi ExecutionReceipt (UUID thật)"]
        H4["Fallback SequentialAdapter<br/>(Không giả mạo receipt)"]
        H1 --> H2
        H2 -->|Có| H3
        H2 -->|Không| H4
    end
```

---

## Sơ đồ 5: Toàn bộ Pipeline Create-to-MP4 (15 Trạng thái M8.11)

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> QUEUED: triggerAutonomousCreate()<br/>(Khóa per-tenant + Idempotency)
    QUEUED --> SELECTING_TOPIC: selectAutonomousTopic()
    SELECTING_TOPIC --> RESEARCHING: buildM810SemanticTruth() +<br/>conductAutonomousResearch()
    RESEARCHING --> PLANNING: Lập kế hoạch cảnh & 17-Skill routing
    PLANNING --> GENERATING: M810.createOneClick()<br/>(M8.1–M8.6 thực thi mô phỏng)
    GENERATING --> COMPOSING: M8.7 composeFromTopic()<br/>(Cảnh + Timeline + Phụ đề)
    COMPOSING --> VALIDATING: M8.8 evaluateExperience()<br/>(15 bộ kiểm định)
    VALIDATING --> REPAIRING: Phát hiện lỗi có thể tự sửa
    REPAIRING --> VALIDATING: runControlledM88RepairLoop()<br/>(Tái kiểm định sau sửa)
    VALIDATING --> RENDERING: APPROVED / APPROVED_WITH_WARNINGS
    RENDERING --> EXPORTING: M8.9 exportVideoMp4()<br/>(Python viralMotionRenderer.py / FFmpeg + FFprobe)
    EXPORTING --> SAVING: M8.9 standalone_offline HTML
    SAVING --> COMPLETED: M31 TikTok + cover.png + visualFrameQa +<br/>post_ready.txt + quality_and_provenance.json

    QUEUED --> FAILED
    SELECTING_TOPIC --> FAILED
    RESEARCHING --> FAILED
    PLANNING --> FAILED
    GENERATING --> FAILED
    COMPOSING --> FAILED
    VALIDATING --> FAILED: BLOCKED (Critical failure)
    REPAIRING --> FAILED
    RENDERING --> FAILED: FFmpeg/FFprobe fail
    EXPORTING --> FAILED
    SAVING --> FAILED
    FAILED --> QUEUED: retryJob() (tối đa 2 lần)

    QUEUED --> CANCELLED
    RENDERING --> CANCELLED
    COMPLETED --> [*]
    CANCELLED --> [*]
```

---

## Sơ đồ 6: Luồng dữ liệu giữa các mô-đun (Data Flow Between Modules)

```mermaid
flowchart LR
    T["topic: string"] -->|M8.10 skillRouter| ST["M810SemanticTruth<br/>(domain, subdomain,<br/>coreConcepts, excludedConcepts)"]
    ST -->|M8.11 topicAndResearch| RES["M811ResearchRecord<br/>(establishedFacts,<br/>domainVerificationChecks)"]
    ST -->|M8.7 templatesAndPlanner| PLAN["M87SemanticPlan<br/>(template, scenes[],<br/>controllerBindings)"]
    PLAN -->|M8.1–M8.6 Labs| SIM["M86ControllerSession<br/>(real numerical outputs,<br/>state snapshots)"]
    SIM -->|M8.7 composerEngine| EXP["M87ComposedExperience<br/>(scenes, timeline,<br/>subtitleCues, controls)"]
    EXP -->|M8.8 qualityEngine| QR["M88QualityReport<br/>(weightedScore, criticalIssues,<br/>releaseGate.decision)"]
    EXP -->|M8.9 videoLocalization +<br/>sceneSimulationStates| PAYLOAD["Render Payload JSON<br/>(localized titles, hooks,<br/>visualMode, keyframes)"]
    PAYLOAD -->|viralMotionRenderer.py| VONLY["video_only.mp4<br/>(H.264 1080x1920 30fps)"]
    VONLY -->|FFmpeg + musicLibrary| MP4["experience.mp4<br/>(+ AAC 48kHz -14 LUFS)<br/>+ subtitles.srt + frame_preview.png"]
    MP4 -->|M8.11 visualFrameQa +<br/>tiktokIntegration| BUNDLE["Thư mục Artifact Hoàn Chỉnh<br/>experience.mp4, subtitles.srt,<br/>cover.png, post_ready.txt,<br/>experience.html, quality_and_provenance.json"]
```

---

## Sơ đồ 7: Vòng đời Tự sửa chữa & Kiểm định Chất lượng (Autonomous Repair & QA Lifecycle)

```mermaid
flowchart TB
    Start["M87ComposedExperience"] --> Eval1["M8.8 evaluateExperience()<br/>Chạy 15 validators trong validators.ts"]
    Eval1 --> Gate1{"computeM88QualityScoreAndGates()<br/>Có criticalIssues hoặc lỗi tự sửa?"}
    Gate1 -->|Không lỗi critical| Pass["Release Gate:<br/>APPROVED / APPROVED_WITH_WARNINGS"]
    Gate1 -->|Có lỗi| CheckRepair{"autoRepair=true &<br/>số vòng < maxIterations (3)?"}
    CheckRepair -->|Không| Block["Release Gate: BLOCKED<br/>(Chặn xuất bản, trả lỗi rõ ràng)"]
    CheckRepair -->|Có| Loop["runControlledM88RepairLoop()<br/>m88/repairLoop.ts"]
    Loop --> Strat["Áp dụng chiến lược sửa an toàn:<br/>• Sửa tràn thời lượng phụ đề<br/>• Sửa độ lệch sync timeline<br/>• Điền khuyết metadata/accessibility<br/>(KHÔNG ngụy tạo kết quả toán/SHA-256)"]
    Strat --> ReEval["Tái chạy đủ 15 validators độc lập"]
    ReEval --> Gate2{"Hết criticalIssues?"}
    Gate2 -->|Có| Pass
    Gate2 -->|Vẫn còn critical| Block
    Pass --> Render["M8.9 Render MP4 + FFprobe Gate"]
    Render --> FrameQA["M8.11 runVisualFrameQa()<br/>Kiểm tra luma mở đầu, scene delta, motion delta"]
    FrameQA --> Final["Lưu provenance & artifact có SHA-256"]
```

---

## Sơ đồ 8: Vòng đời Checkpoint và Khôi phục sau Gián đoạn (Checkpoint & Recovery Lifecycle)

Hệ thống có **2 cơ chế phục hồi độc lập** cho 2 mục đích khác nhau:
1. **Phục hồi cấp công việc M8.11 (`M811AutonomousCreatorService.loadAndRecoverStore`)** khi backend restart giữa lúc đang dựng video.
2. **Phục hồi cấp chiến dịch Overhaul (`.overhaul/` + `DurableOverhaulStateManager`)** khi quá trình phát triển/kiểm định dài bị ngắt quãng.

```mermaid
flowchart TB
    subgraph M811Rec["1. Phục hồi Runtime Backend (m811/autonomousCreator.ts)"]
        Boot["Backend khởi động lại"] --> Load["loadAndRecoverStore()<br/>Đọc server/data/m811_autonomous/m811_jobs.json"]
        Load --> Active{"Có job đang ở<br/>M811_ACTIVE_STATES?"}
        Active -->|Có| FailHonest["Chuyển trung thực sang FAILED<br/>code: RECOVERY_BACKEND_RESTART<br/>Giải phóng tenant lock"]
        Active -->|Không| Ready["Sẵn sàng nhận nút Create mới"]
        FailHonest --> Retry["Cho phép retryJob() tối đa 2 lần"]
    end

    subgraph OvhRec["2. Phục hồi Chiến dịch (.overhaul/ — overhaulStateManager.ts)"]
        StartOvh["reconcileAndPlanResume()"] --> Read10["Đọc checkpoint_history.json,<br/>task_registry.json, file_ownership.json,<br/>verification_registry.json"]
        Read10 --> HashCheck["Kiểm tra SHA-256 tệp trên đĩa<br/>so với checkpoint cuối"]
        HashCheck --> Stale{"Phát hiện tệp thiếu/rỗng/<br/>lệch hash hoặc claim VERIFIED<br/>thiếu bằng chứng?"}
        Stale -->|Có| Flag["Đánh dấu cần kiểm tra lại /<br/>từ chối VERIFIED không có chứng cứ"]
        Stale -->|Không| Skip["Bỏ qua các task đã VERIFIED<br/>Chỉ tiếp tục task còn lại"]
        Skip --> NextCkpt["createCheckpoint() ghi nguyên tử<br/>(tmp -> rename) + cập nhật RESUME_INSTRUCTIONS.md"]
    end
```
