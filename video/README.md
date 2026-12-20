# MathBits (AI Knowledge Universe)

> Product: **Autonomous Universal Education Creator** — nhập chủ đề bất kỳ → AI hiểu đúng (TopicBrief, cổng bằng chứng) → tự thiết kế (DesignPlan format A/B/C) → tự xem lại/tự sửa (QAReport 100 điểm, repair ≤3 vòng) → xuất MP4 hoàn chỉnh.
> Orchestrator duy nhất: **M8.11** (`server/src/m811`). Create UI: một nút **CREATE** ở `/create` (không form cấu hình; ngoại lệ duy nhất là form trả lời clarification khi job chờ làm rõ chủ đề).

Legacy name: AI Reel Factory. Learning UI at `/knowledge`; export at `/create`.

Pipeline (M8.11):

`TOPIC → TopicBrief → DesignPlan → M8.10 compose (storyboard lái scene/timing/representation) → M8.9 render → QAReport/repair → MP4 + cover/caption/provenance`

Chủ đề general ngoài curated đi đường general research có nguồn thật (OpenAlex/Crossref) → explainer Format C; claim sourced tiếng Anh được bản địa hóa có validator. Chủ đề không kiểm chứng được bị refuse/hỏi lại/sửa tiền đề. Đăng bài luôn cần đồng ý riêng của chủ tài khoản (auto-publish TikTok là opt-in `M811_TIKTOK_AUTO_PUBLISH=1`, mặc định tắt).

Thoại Format C được preflight thật (synth thử câu ngắn bằng đúng voice) trước compose/render: provider hỏng thì `voice_only` dừng sớm kèm hướng dẫn cài `pip install edge-tts`, còn `voice_and_music` hạ cấp có chủ đích xuống Format B music-only (caption chữ thay narration, dashboard báo hạ cấp trước khi render) thay vì render dài rồi fail QA critical. Âm thanh cuối được chuẩn hoá loudness hai lượt đo–áp dụng (measured loudnorm) về −14±1 LUFS, true peak ≤ −1,5 dBTP, đo lại sau chuẩn hoá cho QA/provenance.


Luồng tạo tay: mở dashboard `/create` → nhấn **CREATE** → job chạy 15 trạng thái (QUEUED → … → COMPLETED/FAILED/CANCELLED), dashboard poll trạng thái mỗi 2 giây, lỗi hiện kèm mã/stage ngay trên trang. Hook/board/caption của DesignPlan đi trọn cả đường render viral/Python lẫn fallback FFmpeg lavfi. Job lỗi bất ngờ trong handler vẫn về FAILED kèm `error` hiển thị được, không kẹt trạng thái active; restart server khôi phục job dở dang thành FAILED (`RECOVERY_BACKEND_RESTART`) và giữ lock cho job đang chờ clarification.

- **Board kinds + niches:** Merge Sort / Bubble Sort / Binary Search from Algorithm Engine; graph / hash_map / concept cells from Simulation. Niches (VI): Sắp xếp · Tìm kiếm · Độ phức tạp · Cấu trúc dữ liệu · Đồ thị & ML. Topic title wins over niche for kind detect. UI locale VI/EN (`mathbits.uiLang`).

## Stack

| Layer | Tech |
|-------|------|
| Backend | Node.js 22+ / TypeScript (`tsx`), native `node:http` + `node:sqlite` |
| DB | SQLite (dev) — 32 tables in `server/src/db/schema.sql` |
| Workflow | Durable-ish engine (pause / resume / cancel) + 9 pipeline agents |
| Rendering | FFmpeg / FFprobe (9:16, 1080×1920, 30fps, H.264) |
| AI | Pluggable LLM gateway (FreeLLMAPI / OpenAI / Gemini) + image/voice/video/storage adapters |
| Frontend | **dashboard/** Next.js 14 + Tailwind (only UI) |
| Deploy | `docker-compose.yml` + `server/Dockerfile` (optional) |

## Project structure

```
video/
  server/          # API, agents, workflow, render, publish, analytics
  dashboard/       # Next.js App Router UI
  docs/            # API + installation guides
  .env.example     # Placeholder secrets only — copy to .env
  PROJECT_STATUS.md
  DEPLOYMENT_GUIDE.md
```

## Quick start (Windows)

### Prerequisites

- Node.js 22+ (`C:\Program Files\nodejs` recommended)
- FFmpeg 4.4+ with ffprobe (`winget install --id Gyan.FFmpeg --scope user`)

### Configure

```powershell
cd C:\Project\video
Copy-Item .env.example .env
# Edit .env — never commit real keys
```

### Backend

```powershell
cd C:\Project\video\server
npm install   # tsx/typescript đã nằm trong devDependencies
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
$env:PORT = "3000"
npx tsx src/index.ts
# Health: http://127.0.0.1:3000/health
```

### Dashboard

```powershell
cd C:\Project\video\dashboard
npm install
$env:BACKEND_URL = "http://127.0.0.1:3000"
npm run dev -- -p 3001
# UI: http://127.0.0.1:3001
```

Dashboard `/api/*` routes **proxy** to the backend (`BACKEND_URL`).

### Tests

```powershell
cd C:\Project\video\server
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
npm test
```

### Typecheck

```powershell
cd C:\Project\video\server
npx tsc --noEmit -p tsconfig.json
```

## Provider modes (mock vs real)

Providers default to **real**. They **do not pretend success** when credentials are missing/placeholders.

| Area | Explicit mock | Real requirement |
|------|---------------|------------------|
| LLM | `LLM_PROVIDER=mock` | `FREELLM_API_KEY` (preferred) and/or OpenAI/Gemini |
| Image | `IMAGE_PROVIDER=mock` | `IMAGE_API_KEY` |
| Voice | `VOICE_PROVIDER=mock` | `VOICE_API_KEY` |
| Video | `VIDEO_PROVIDER=mock` | `VIDEO_API_KEY` + `VIDEO_BASE_URL` |
| Storage | `STORAGE_PROVIDER=local\|mock` | S3 endpoint + keys |
| Publish | `PUBLISH_PROVIDER=mock` | Platform OAuth client credentials + completed OAuth |

See `.env.example` for full variable list (placeholders only).

## Ảnh stock có license (sidecar Openverse)

`tools/asset_fetch/fetch_openverse_assets.py` chạy ngoài runtime server:
đọc DesignPlan JSON, suy từ khóa tiếng Anh từ `visual.mechanism` từng scene,
tìm ảnh Openverse chỉ license CC0/CC BY/CC BY-SA (lọc thương mại), tải vào
cache kèm `attribution.json`, ghi `scene.visual.asset` vào bản sao plan.
Không lấy được ảnh hoặc gặp HTTP 429 (rate limit ẩn danh) thì scene giữ
procedural kèm lý do, dừng ngay không retry dồn dập. Credit stock hiện trong
provenance, caption `post_ready.txt` và dashboard (nguồn hình từng scene) để
duyệt trước đăng. Chi tiết: [tools/asset_fetch/README.md](tools/asset_fetch/README.md).

## Docs

- [Vận hành tại Muse và máy Windows](docs/OPERATIONS_MUSE.md)
- [Installation](docs/INSTALLATION.md)
- [API](docs/API.md)
- [Deployment](DEPLOYMENT_GUIDE.md)
- [Project status](PROJECT_STATUS.md)
- [Known limitations](KNOWN_LIMITATIONS.md)
- [System architecture](SYSTEM_ARCHITECTURE.md)

## Autonomous Creator status (lát cắt 1–6)

| Lát cắt | Status |
|---------|--------|
| 1 TopicBrief + cổng bằng chứng | Done trên main |
| 2 DesignPlan format/storyboard | Done trên main |
| 3 QAReport 100 điểm + self-repair ≤3 vòng | Done trên main |
| 4 DesignPlan lái render/packaging | Done trên main |
| 5 General research có nguồn + clarification resume | Done trên main |
| 6 Compose theo storyboard + bản địa hóa claim + golden-topic harness | Done trên main; job thật end-to-end trên Windows và full suite CI còn chờ xác nhận |

## Security notes

- Never commit `.env`
- `.env.example` must contain **placeholders only**
- Rotate any key that was ever committed historically
