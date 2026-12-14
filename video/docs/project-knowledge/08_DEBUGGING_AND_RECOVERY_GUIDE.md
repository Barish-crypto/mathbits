# 08 — Cẩm Nang Gỡ Lỗi & Phục Hồi Hệ Thống (Failure & Debugging Guide)

Tài liệu này cung cấp đường dẫn thật và câu lệnh thực tế trên Windows PowerShell để chẩn đoán lỗi, truy vết job hỏng, phát hiện lệch chủ đề / lệch hình ảnh / lệch phụ đề, chạy lại an toàn và phục hồi sau gián đoạn.

---

## 1. Các điểm lỗi phổ biến & Lan truyền lỗi (Error Propagation)

| Điểm lỗi | Mã lỗi & Nơi phát sinh | Cách lan truyền & Ảnh hưởng |
|---|---|---|
| **Sai phân loại miền / Lệch tiêu đề sau dịch** | `m810/skillRouter.ts`, `m89/videoLocalization.ts`, `m89/viralMotionBridge.ts` | Không làm crash job mà gây **lệch nội dung thầm lặng** (như `DEF-AUD-01` trước đây và `DEF-FIN-01` trên `Quantum Computing`). Phải kiểm tra bằng `post_ready.txt`, `subtitles.srt` và trích khung hình. |
| **Cổng chất lượng M8.8 chặn xuất bản** | `QUALITY_GATE_BLOCKED` (`m811/autonomousCreator.ts:652`) | Sau khi chạy 15 validators và hết tối đa 3 vòng tự sửa (`repairLoop.ts`), vẫn còn `criticalIssues` → job dừng ở `VALIDATING` → `FAILED` (`recoverable: false`). |
| **Lỗi dựng video Python / FFmpeg / FFprobe** | `VIDEO_RENDER_FAILED` (`m811/autonomousCreator.ts:712`) | Nếu Python (`viralMotionRenderer.py`) lỗi, `videoExporter.ts` tự hạ cấp sang FFmpeg `lavfi`. Nếu FFmpeg/FFprobe vẫn lỗi hoặc MP4 không giải mã được → job dừng ở `RENDERING` → `FAILED` (`recoverable: true`). |
| **Backend khởi động lại khi job đang chạy** | `RECOVERY_BACKEND_RESTART` (`m811/autonomousCreator.ts:168`) | `loadAndRecoverStore()` tự chuyển job đang dở từ `M811_ACTIVE_STATES` sang `FAILED`, giải phóng khóa tenant để nút Create không bị treo vĩnh viễn. |
| **Lỗi JWT / Auth 401 hoặc 503 ở Dashboard** | `server/src/index.ts`, `dashboard/src/lib/backend.ts` | Khi `JWT_SECRET` rỗng/placeholder → backend trả `503`. Khi token hết hạn → BFF tự mint lại nếu `DEMO_AUTH_ENABLED=true`. |
| **Trùng click Create hoặc hết hạn retry** | `ACTIVE_LOCK_DEDUP` / `M811_RETRY_LIMIT_EXCEEDED` | Bấm Create liên tiếp trả `200` + job đang chạy (không lỗi). `retryJob()` chặn ở lần thử lại thứ 3. |

---

## 2. Vị trí Log & Tệp Artifact quan trọng

- **Log máy chủ / dashboard cục bộ (nếu khởi chạy qua script):** `C:\Project\video\m671_server.log`, `C:\Project\video\m671_dashboard.log`.
- **Sổ cái Job M8.11:** `C:\Project\video\server\data\m811_autonomous\m811_jobs.json`.
- **Thư mục Artifact của từng Job M8.11:** `C:\Project\video\server\data\m811_autonomous\artifacts\<jobId>\`
  - `experience.mp4` — video cuối cùng
  - `subtitles.srt` — tệp phụ đề khớp thời lượng
  - `frame_preview.png` — ảnh trích tự động tại `0.5s`
  - `cover.png` — ảnh bìa TikTok 9:16
  - `post_ready.txt` — tiêu đề đã Việt hóa, domain, caption, hashtag và dòng ghi công nhạc
  - `quality_and_provenance.json` — toàn bộ `topicSelection`, `research`, `semanticTruth`, `skillRouting`, `modelsExecuted`, `qualityReport`, `visualFrameQa`, `musicAttribution`
  - `experience.html` — bản tương tác offline
- **Lịch sử báo cáo M8.8:** `C:\Project\video\server\data\m88_quality_reports.json`.
- **Lịch sử job/version M8.10:** `C:\Project\video\server\data\m810_creator\m810_jobs.json` & `m810_versions.json`.
- **Trạng thái chiến dịch Overhaul:** `C:\Project\video\.overhaul\` (`current_state.json`, `recovery_log.md`, `RESUME_INSTRUCTIONS.md`, `task_registry.json`, `checkpoint_history.json`).

---

## 3. Quy trình từng bước truy vết một Job Create bị lỗi hoặc nghi ngờ

### Bước 1: Xem danh sách job gần nhất & lỗi cụ thể
```powershell
$jobs = Get-Content C:\Project\video\server\data\m811_autonomous\m811_jobs.json -Raw | ConvertFrom-Json
$jobs | Select-Object -First 10 jobId, state, @{N='topic';E={$_.topicSelection.selectedTopic}}, @{N='domain';E={$_.topicSelection.domain}}, @{N='error';E={$_.error.code}} | Format-Table -AutoSize
```

### Bước 2: Kiểm tra chi tiết lịch sử chuyển trạng thái & lỗi của 1 `jobId`
```powershell
$id = "m811_job_1796994994699_dd4d20"
$job = (Get-Content C:\Project\video\server\data\m811_autonomous\m811_jobs.json -Raw | ConvertFrom-Json) | Where-Object { $_.jobId -eq $id }
$job.stateHistory | Format-Table from, to, durationMs, detail -AutoSize
$job.error
$job.warnings
```

### Bước 3: Phát hiện lệch chủ đề (Topic / Domain Mismatch)
Kiểm tra nhanh 3 nơi **bắt buộc phải khớp nhau**:
1. `post_ready.txt` (dòng `Chủ đề: ... (domain)`)
2. `subtitles.srt` (từ ngữ giải thích có đúng lĩnh vực không)
3. `quality_and_provenance.json` (`semanticTruth.domain`, `semanticTruth.excludedConcepts`, `research.domainVerificationChecks`)

```powershell
$dir = "C:\Project\video\server\data\m811_autonomous\artifacts\$id"
Get-Content "$dir\post_ready.txt"
Get-Content "$dir\subtitles.srt"
```

### Bước 4: Phát hiện lệch hình ảnh (Visual Mismatch) bằng trích xuất dải 4 khung hình thật
Không bao giờ chỉ tin `state: COMPLETED` hay `visualFrameQa: PASSED`. Hãy ghép 4 khung hình đại diện (0.5s, 25%, 55%, 85% thời lượng) thành 1 ảnh ngang rồi xem trực tiếp:
```powershell
$mp4 = "$dir\experience.mp4"
ffmpeg -y -i $mp4 -vf "fps=4/18,scale=360:-1,tile=4x1" "$env:TEMP\inspect_strip.png"
```
Kiểm tra trực quan: nhãn góc trên (`HÓA HỌC`, `THIÊN VĂN`, `MẬT MÃ`...), sơ đồ trung tâm, thẻ thông số, thanh `KEY:` phía dưới và phụ đề có bị tràn hay lạc chủ đề không.

### Bước 5: Kiểm tra đồng bộ âm thanh, codec và phụ đề (`ffprobe`)
```powershell
ffprobe -v error -print_format json -show_format -show_streams $mp4
```
Các tiêu chuẩn bắt buộc đối với video M8.11 hiện hành:
- Video: `codec_name = h264`, `width = 1080`, `height = 1920`, `r_frame_rate = 30/1`, `pix_fmt = yuv420p`.
- Audio: `codec_name = aac`, `sample_rate = 48000`, `channels = 2` (lưu ý 5 video Wave 1–2 lịch sử dùng `44100`).
- Thời lượng audio và video chênh lệch gần bằng `0` (`-shortest` + `apad`), cue cuối của `subtitles.srt` không vượt quá `format.duration`.

---

## 4. Chạy lại an toàn & Khôi phục công việc bị gián đoạn

### 4.1. Chạy lại 1 job M8.11 bị lỗi (`FAILED`)
- Qua API (chỉ cho phép khi `state === "FAILED"`, tối đa 2 lần):
  `POST /api/v1/autonomous-creator/jobs/<jobId>/retry` (kèm header `Authorization: Bearer <JWT>`).
- Hoặc bật chế độ test FFmpeg `lavfi` dự phòng nếu nghi ngờ lỗi từ Python renderer:
  đặt `M89_DISABLE_VIRAL_ENGINE=1` trước khi khởi chạy `server`.

### 4.2. Kiểm tra phục hồi & hồi quy không cần chạy server sống
```powershell
cd C:\Project\video\server
npm run typecheck
npx tsx --test src/overhaul/overhaulStateManager.test.ts src/m811/masterCampaignBenchmark.test.ts
npm test
```
```powershell
cd C:\Project\video\dashboard
npx tsc --noEmit
npm test
```

### 4.3. Phục hồi chiến dịch dài từ `.overhaul/`
1. Đọc `C:\Project\video\.overhaul\RESUME_INSTRUCTIONS.md` và `current_state.json` để xác định checkpoint mới nhất (hiện là `ckpt_0008_9681d2`).
2. Không làm lại các tác vụ đã ở trạng thái `VERIFIED` trong `task_registry.json`.
3. Lưu ý `DEF-AUD-02` đang mở: hiện `overhaul_manifest.json` và `OVH_02_TOPIC_DOMAIN_RESEARCH_EDU` vẫn cần đồng bộ khi tiến hành sửa `DEF-AUD-02`.
