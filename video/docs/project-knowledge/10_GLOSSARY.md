# 10 — Bảng Thuật Ngữ Kỹ Thuật (Glossary)

Giải thích nhanh các thuật ngữ và định danh mã nguồn xuất hiện xuyên suốt dự án **Universal Education AI (`M1–M8.11`)**:

| Thuật ngữ / Định danh | Giải thích dễ hiểu |
|---|---|
| **Artifact (`M811ArtifactRecord`)** | Tệp đầu ra bất biến của một job (gồm `experience.mp4`, `subtitles.srt`, `frame_preview.png`, `cover.png`, `experience.html`, `quality_and_provenance.json`, `post_ready.txt`), mỗi tệp đều được băm **SHA-256** và gắn trạng thái `VALID` / `INVALID`. |
| **Atomic Tenant Lock (`activeJobByTenant`)** | Khóa đồng bộ trong bộ nhớ theo từng `tenantId` đặt ngay trước `await` đầu tiên ở `M811AutonomousCreatorService.triggerAutonomousCreate()`, ngăn bấm đúp nút Create sinh ra nhiều job trùng nhau. |
| **BFF Proxy (`proxyRouteFactory.ts`)** | Lớp API trung gian đặt ngay trong Next.js Dashboard (`dashboard/src/app/api/**`) chuyển tiếp yêu cầu sang Backend Node `:3000`, tự động đính kèm và cấp lại JWT khi hết hạn. |
| **Bounded Repair Loop (`runControlledM88RepairLoop`)** | Vòng tự sửa lỗi an toàn của M8.8 (tối đa **3 vòng**) chỉ sửa các lỗi kỹ thuật cho phép (phụ đề tràn, lệch timeline, thiếu metadata) và tái chạy đủ 15 validators sau mỗi lần sửa. |
| **Canonical 17 Skills** | 17 tệp kỹ năng chuyên môn chuẩn (`SKILL.md`) đặt tại `C:\Project\.cursor\skills\` (từ Skill 01 `algorithm-video-creator` đến Skill 17 `universal-qa-engineer`). |
| **`COST_MODE=free_only`** | Chính sách tài chính mặc định trong `server/src/providers/costPolicy.ts`, khóa cứng không cho hệ thống tự động gọi bất kỳ API trả phí nào (OpenAI, Gemini, ElevenLabs...). |
| **Curated STEM Registry (`curatedStemRegistry.ts`)** | Danh mục 66 chủ đề STEM tinh tuyển trong `server/src/m87/` có sẵn kịch bản 3 cảnh và sơ đồ hoạt họa chuyên biệt. |
| **`DurableOverhaulStateManager`** | Lớp quản lý 10 tệp checkpoint trong `.overhaul/` (`server/src/overhaul/overhaulStateManager.ts`), dùng ghi nguyên tử (`tmp` → `rename`) và xác minh SHA-256 để chống mất trạng thái khi gián đoạn. |
| **Fail-Closed** | Nguyên tắc an toàn: khi thiếu bằng chứng, hỏng tệp, sai mã băm SHA-256 hoặc vi phạm cổng chất lượng M8.8, hệ thống **bắt buộc từ chối (`BLOCKED`/`FAILED`)** thay vì âm thầm cho qua. |
| **FFmpeg / FFprobe (`trackedExecFile`)** | Bộ công cụ xử lý & soi luồng đa phương tiện cục bộ dùng để mã hóa `H.264 + AAC 48kHz`, chuẩn hóa âm lượng `-14 LUFS` (`loudnorm`), ghép cảnh (`xfade`) và kiểm chứng stream MP4. |
| **Host Execution Receipt** | Mã định danh thực (UUID của Cursor `Task` subagent) chứng minh một Skill thực sự được thực thi bởi subagent độc lập, không bị giả mạo bởi mã Node thuần. |
| **`Idempotency-Key`** | Tiêu đề HTTP cho phép gửi lại cùng một yêu cầu `POST /api/v1/autonomous-creator/create` mà vẫn nhận lại đúng job cũ (`IDEMPOTENCY_REPLAY`) thay vì tạo job mới. |
| **M6.9 Unified Envelope** | Khuôn dạng phản hồi chuẩn cho toàn bộ API `/api/v1/*`: `{ success, data | error, meta }` kèm `X-API-Version: v1` và `X-Request-Id`. |
| **`music_only` Mode** | Chế độ âm thanh mặc định của M8.11 (`voiceUsed: false`), dùng nhạc nền epic miễn phí bản quyền xoay vòng 13 bài kết hợp phụ đề tiếng Việt lớn rõ trên màn hình dọc 9:16. |
| **Orbital Disambiguation (`isChemistryOrbitalTopic` / `isAstronomyOrbitalTopic`)** | Bộ phân định ngữ nghĩa mới thêm vào `server/src/m85/unitsAndValidation.ts` để sửa `DEF-AUD-01`, tách hẳn Obitan Hóa học (`Molecular Orbitals`) khỏi Quỹ đạo Thiên văn (`Solar System Orbits`). |
| **`PARTIAL PASS`** | Phán quyết kiểm định hiện tại: lõi hệ thống và các video tinh tuyển hoạt động tốt (`2,026` test pass), nhưng chưa đạt `FULL PASS` do còn `DEF-AUD-02`, `DEF-FIN-01` và `DEF-FIN-02`. |
| **SQLite WAL Mode** | Chế độ Write-Ahead Logging bật trong `server/src/db/index.ts` giúp `reel_factory.db` đọc/ghi đồng thời ổn định hơn với `busy_timeout = 8000` và `PRAGMA foreign_keys = ON`. |
| **`standalone_offline`** | Định dạng xuất tệp HTML độc lập của M8.9 chứa toàn bộ trải nghiệm tương tác mở được trực tiếp trên trình duyệt không cần Internet. |
| **Viral Motion Engine (`viralMotionRenderer.py`)** | Trình kết xuất đồ họa chuyển động khoa học 9:16 viết bằng Python (`PIL` + `numpy`) tại `server/src/m89/`, có fallback tự động sang FFmpeg `lavfi` nếu môi trường thiếu Python. |
| **`visualFrameQa` (`visualFrameQa.ts`)** | Bước hậu kiểm thị giác chạy trên MP4 thật sau khi xuất, đo `openingLuma` (chống màn hình đen), `avgSceneDelta` và `motionDelta`. |
