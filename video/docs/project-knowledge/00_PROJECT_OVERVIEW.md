# 00 — Tổng Quan Dự Án (Project Overview)

**Dự án:** Universal Education AI (`C:\Project\video`)  
**Kho Git:** `C:\Project` (nhánh `main`)  
**Phạm vi hiện tại:** Kiến trúc đa mô-đun từ **M1 đến M8.11** (cùng lõi M1–M4 tại `C:\Project\.cursor\universal-education-ai\`)  
**Ngày lập bản đồ tri thức:** 2026-12-11 *(chỉ đọc mã nguồn, không chỉnh sửa logic sản phẩm)*

---

## 1. Dự án này làm gì?

**Universal Education AI** (tên package gốc `ai-reel-factory`) là hệ thống tạo nội dung và video giáo dục tự động theo định dạng dọc **9:16 (1080×1920, 30fps, H.264 + AAC 48kHz)** phục vụ học tập và xuất bản video ngắn (ví dụ TikTok / Reels / Shorts), kết hợp với gói trải nghiệm tương tác offline (`standalone_offline` HTML).

Mục tiêu cốt lõi của hệ thống là **“Một cú nhấp chuột (One-Click Create)”**:
1. Người dùng mở Dashboard (`/` hoặc `/create`) — chỉ cần bấm nút **Create** (có thể để trống chủ đề để hệ thống tự chọn từ catalog/queue, hoặc nhập chủ đề bất kỳ).
2. Hệ thống tự động hiểu chủ đề, phân loại lĩnh vực khoa học, truy xuất kiến thức & sự kiện nền tảng, lập kế hoạch cảnh quay, chạy mô phỏng toán/lý/hóa/sinh/thuật toán/mật mã/AI, biên soạn trải nghiệm đa phương thức, kiểm định chất lượng 15 bộ kiểm tra (**M8.8**) kèm tự sửa có giới hạn, dựng video thực bằng **Python (`PIL` + `numpy`) + FFmpeg** (**M8.9**), kiểm định lại file MP4 bằng **FFprobe + giải mã khung hình**, và lưu trọn bộ tệp đầu ra (`experience.mp4`, `subtitles.srt`, `cover.png`, `post_ready.txt`, `quality_and_provenance.json`, `experience.html`).

---

## 2. Cấu trúc thư mục thực tế phát hiện được trên đĩa

Khác với nhiều tài liệu lịch sử, đây là cấu trúc **thực tế hiện có** khi quét trực tiếp `C:\Project\video`:

| Đường dẫn thực tế | Vai trò thực tế | Ghi chú xác minh |
|---|---|---|
| `C:\Project\video\server\` | Backend API & toàn bộ động cơ sản xuất video (`ai-reel-factory`, TypeScript ESM chạy trên Node 24) | **Không dùng dependency runtime bên ngoài** (`"dependencies": {}` trong `server/package.json`); sử dụng trực tiếp `node:http`, `node:sqlite`, `node:crypto`, `node:child_process`. Chứa **78 thư mục con** trong `server/src/`. |
| `C:\Project\video\dashboard\` | Giao diện web Next.js 14.2.35 + React 18 + Tailwind CSS (`ai-reel-factory-dashboard`) | Chứa **39 trang** (`src/app/**/page.tsx`), **157 route proxy BFF** (`src/app/api/**/route.ts`), và **24 component studio** (`src/components/`). |
| `C:\Project\video\shared\` | Thư mục rỗng | Phát hiện **0 tệp** bên trong. Không có mã dùng chung thực tế. |
| `C:\Project\video\client\` | Thư mục rỗng | Phát hiện **0 tệp** bên trong. Dự án chỉ dùng `dashboard/` làm frontend. |
| `C:\Project\video\scripts\` | Tệp script vận hành / kiểm tra / tiện ích dòng lệnh | Chứa các công cụ hỗ trợ local trên Windows/PowerShell. |
| `C:\Project\video\docs\` | Tài liệu kỹ thuật, báo cáo kiểm thử và lịch sử overhaul | Bao gồm `docs/17-skill-parallel-overhaul/` (51 tệp lịch sử & kiểm định) và bộ tài liệu tri thức hiện tại `docs/project-knowledge/`. |
| `C:\Project\video\.overhaul\` | Bộ 10 tệp trạng thái bền vững (`DurableOverhaulStateManager`) | Lưu checkpoint, task registry, verification registry, file ownership và hướng dẫn resume. |
| `C:\Project\video\.evolution\` | Dữ liệu trạng thái của mô-đun `server/src/evolution/` | Dùng cho kiểm toán tiến hóa hệ thống. |
| `C:\Project\video\.cursor\` | Junction tới `C:\Project\.cursor\` (chứa 17 canonical Skills) | `server/src/m810/skillRouter.ts` đọc trực tiếp `SKILL.md` từ thư mục này. |
| `C:\Project\.cursor\universal-education-ai\` | Gói lõi độc lập **M1–M4** (`universal-education-ai-m1` v4.0.0) | Chứa registry 17 Skills, M2 Multi-Agent Orchestrator, M2.1/M2.2 Host Bridge, M3 Knowledge Engine, M4 Video Engine. |
| `C:\Project\video\MO-DASHBOARD.bat`, `docker-compose.yml`, `.env.example` | Khởi chạy local Windows & cấu hình môi trường | Mặc định Backend chạy cổng `3000`, Dashboard cổng `3002` (hoặc `3001` theo biến `CORS_ORIGIN`). |

---

## 3. Phát hiện kiến trúc quan trọng nhất: Hai hệ sinh thái pipeline cùng tồn tại

Khi đọc mã nguồn thực tế, điều quan trọng nhất cần nắm rõ là dự án hiện có **hai chuỗi xử lý song song** hình thành qua các giai đoạn lịch sử:

1. **Luồng Create Một Nút Bấm Hiện Hành (Active Production Path — M8.11 → M8.10 → M8.1–M8.9):**
   - Giao diện mặc định tại `/` (`dashboard/src/app/page.tsx`) và `/create` (`dashboard/src/app/create/page.tsx`) đều render `M811AutonomousCreator`.
   - Gọi `/api/v1/autonomous-creator/*` → `server/src/m69/routes/experienceCreatorRoutes.ts` → `M811AutonomousCreatorService` (`server/src/m811/autonomousCreator.ts`).
   - Lưu trạng thái công việc dưới dạng **tệp JSON ghi nguyên tử** tại `server/data/m811_autonomous/m811_jobs.json` và artifact tại `server/data/m811_autonomous/artifacts/<jobId>/`.
   - Dựng video mặc định ở chế độ **nhạc nền không lời (`audioMode: "music_only"`, `voiceUsed: false`)** kết hợp **phụ đề tiếng Việt đốt cứng / `.srt`**, dựng hình động bằng `server/src/m89/viralMotionRenderer.py` (Python Pillow + NumPy) hoặc dự phòng bằng FFmpeg `lavfi`.

2. **Luồng Studio & Pipeline Cổ Điển (Legacy / Multi-Stage SQLite Path — M1–M6):**
   - Dùng cơ sở dữ liệu SQLite (`server/data/reel_factory.db`) qua `server/src/db/index.ts` và `server/src/db/schema.sql` (27 bảng).
   - Đi qua `WorkflowEngine` (`server/src/workflows/engine.ts`), `freeLivePipeline.ts`, `m43/orchestrator.ts`, `rendering/renderJobManager.ts`, và các endpoint `/api/*` cũ + một phần `/api/v1/jobs/*`.
   - Hỗ trợ đọc giọng nói TTS (`edge-tts` / `FreeLLM TTS`), tìm ảnh stock miễn phí (`Pexels` / `Pixabay` / `Pollinations`), đạo diễn cảnh quay (`direction/`), và đăng mạng xã hội (`publishing/`).
   - Khi khởi động server (`server/src/index.ts`), nếu `AUTO_SEED_DEMO=true` (mặc định), server vẫn tự tạo 1 workflow mẫu `demo-job-1` trong SQLite qua `workflowEngine.executePipeline`.

---

## 4. Chính sách chi phí & vận hành thực tế

- **Chính sách mặc định:** `COST_MODE=free_only`, `providerPolicy = "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH"` (`server/src/providers/costPolicy.ts`, `server/src/m811/autonomousCreator.ts`).
- **Tự chạy 100% cục bộ không tốn tiền:** Toàn bộ pipeline M8.11 hiện tại chạy hoàn toàn cục bộ bằng Node.js 24, Python (`PIL` + `numpy`), `ffmpeg`/`ffprobe`, kho nhạc miễn phí bản quyền cục bộ (`audio/musicLibrary.ts`), và kho tri thức/mô phỏng cục bộ (`externalPaidApiCalls: 0`, `estimatedPaidCostUsd: 0`).
- **Bảo mật mặc định bật:** `AUTH_REQUIRED=true` dùng JWT HS256 (`server/src/security/jwt.ts`, `authMiddleware.ts`), giới hạn tần suất (`RATE_LIMIT_ENABLED=true`, 60 req/phút/IP), tiêu đề bảo mật HTTP đầy đủ (`CSP`, `X-Frame-Options: DENY`, `nosniff`), và kiểm tra chặn path traversal (`assertSafeContainedRealpath` trong `server/src/m610/securityGuards.ts`).

---

## 5. Bản đồ đọc nhanh bộ tài liệu này

- Muốn xem **toàn cảnh kiến trúc bằng sơ đồ Mermaid** → đọc [01_SYSTEM_ARCHITECTURE.md](./01_SYSTEM_ARCHITECTURE.md).
- Muốn lần theo **từng dòng code từ nút Create đến file MP4** → đọc [02_CREATE_TO_MP4_WORKFLOW.md](./02_CREATE_TO_MP4_WORKFLOW.md).
- Muốn tra cứu **vai trò từng module & module nào cũ/rời rạc** → đọc [03_MODULE_CATALOG.md](./03_MODULE_CATALOG.md).
- Muốn xem **M1–M8.11 và 17 Skills thực sự chạy đến đâu** → đọc [04_MILESTONE_MAPPING.md](./04_MILESTONE_MAPPING.md) và [05_SKILLS_REFERENCE.md](./05_SKILLS_REFERENCE.md).
- Muốn xem **trạng thái hiện tại & các lỗi đang mở (`PARTIAL PASS`)** → đọc [09_CURRENT_PROJECT_STATUS.md](./09_CURRENT_PROJECT_STATUS.md).
