# Bản Đồ Tri Thức Dự Án — Universal Education AI (`M1–M8.11`)

Bộ tài liệu này lập bản đồ đầy đủ, trung thực và đối chiếu trực tiếp từ mã nguồn hiện tại của **`C:\Project\video`** (không sao chép mù quáng báo cáo lịch sử, không chỉnh sửa mã nguồn sản phẩm).

---

## Mục lục toàn bộ 12 tài liệu

| # | Tài liệu | Nội dung chính |
|---|---|---|
| 00 | [00_PROJECT_OVERVIEW.md](./00_PROJECT_OVERVIEW.md) | Tổng quan mục tiêu, cấu trúc thư mục thực tế trên đĩa, phát hiện 2 pipeline song song (M8.11 JSON vs M1–M6 SQLite) và chính sách 0 chi phí |
| 01 | [01_SYSTEM_ARCHITECTURE.md](./01_SYSTEM_ARCHITECTURE.md) | **8 sơ đồ Mermaid** thực tế: Hệ thống tổng thể, Backend, Dashboard→Backend BFF, 17-Skill Orchestration, Pipeline 15 trạng thái, Data Flow, Autonomous Repair & QA, Checkpoint & Recovery |
| 02 | [02_CREATE_TO_MP4_WORKFLOW.md](./02_CREATE_TO_MP4_WORKFLOW.md) | Truy vết từng dòng code từ nút **Create** trên giao diện đến tệp `experience.mp4`, `subtitles.srt`, `cover.png`, `post_ready.txt` |
| 03 | [03_MODULE_CATALOG.md](./03_MODULE_CATALOG.md) | Danh mục mô-đun theo mức sử dụng thực tế: Active (M8.1–M8.11, M6.9–M6.10), Secondary (SQLite/Studio M4–M7), và các thành phần trùng lặp / rời rạc / rỗng (`shared/`, `client/`) |
| 04 | [04_MILESTONE_MAPPING.md](./04_MILESTONE_MAPPING.md) | Ánh xạ chi tiết **M1–M8.11** theo 5 lớp: Planned → Implemented → Integrated → Actually Invoked → Independently Verified |
| 05 | [05_SKILLS_REFERENCE.md](./05_SKILLS_REFERENCE.md) | Bảng tham chiếu đầy đủ **17 Canonical Skills**, phân biệt 5 cấp (`EXISTS`, `SELECTED`, `INVOKED`, `EXECUTED`, `VERIFIED`) kèm UUID receipt thật |
| 06 | [06_DATABASE_AND_API_REFERENCE.md](./06_DATABASE_AND_API_REFERENCE.md) | Tham chiếu 27 bảng SQLite, kho JSON ghi nguyên tử, các nhóm API `/api/v1/*` & `/api/*`, kiểu TypeScript cốt lõi, máy trạng thái 15 bước và danh mục tên biến môi trường |
| 07 | [07_VIDEO_PRODUCTION_ENGINE.md](./07_VIDEO_PRODUCTION_ENGINE.md) | Giải thích kỹ thuật sâu về hiểu chủ đề, nghiên cứu, kiểm chứng khoa học, mô phỏng, Việt hóa, Python Pillow/NumPy + FFmpeg + FFprobe + `visualFrameQa` và ma trận năng lực Local/Free/External |
| 08 | [08_DEBUGGING_AND_RECOVERY_GUIDE.md](./08_DEBUGGING_AND_RECOVERY_GUIDE.md) | Cẩm nang gỡ lỗi thực chiến: vị trí log/artifact, lệnh PowerShell truy vết job lỗi, trích 4 khung hình kiểm tra lệch chủ đề/hình ảnh, kiểm tra `ffprobe` và phục hồi sau gián đoạn |
| 09 | [09_CURRENT_PROJECT_STATUS.md](./09_CURRENT_PROJECT_STATUS.md) | Trạng thái trung thực hiện tại (**`PARTIAL PASS`**), cập nhật `DEF-AUD-01..04`, các lỗi mới phát hiện `DEF-FIN-01..03`, kết quả `2,026` test và điều kiện đạt `FULL PASS` |
| 10 | [10_GLOSSARY.md](./10_GLOSSARY.md) | Bảng tra cứu nhanh các thuật ngữ kiến trúc và định danh mã nguồn |

---

## Top 10 tệp mã nguồn quan trọng nhất cần đọc trước

Nếu bạn muốn tự đọc thẳng vào mã nguồn để nắm toàn bộ hệ thống nhanh nhất, hãy đọc đúng 10 tệp sau theo thứ tự:

1. `server/src/index.ts` — Máy chủ HTTP Node 24 gốc (security headers, rate limit, JWT AuthN, streaming MP4 HTTP Range 206).
2. `server/src/api/routes.ts` — Bộ định tuyến gốc tách `/api/v1/*` (M6.9) và `/api/*` (Legacy).
3. `server/src/m69/routes/experienceCreatorRoutes.ts` — Nơi tiếp nhận toàn bộ API của M8.7–M8.11 (bao gồm `/api/v1/autonomous-creator/*`).
4. `server/src/m811/autonomousCreator.ts` — Trái tim của luồng Create một nút bấm (15 trạng thái, khóa tenant, crash recovery, đóng gói artifact & TikTok).
5. `server/src/m810/orchestrator.ts` & `server/src/m810/skillRouter.ts` — Bộ điều phối 11 stage, phân loại chủ đề `buildM810SemanticTruth` và định tuyến 17 Skills.
6. `server/src/m87/templatesAndPlanner.ts` & `server/src/m87/composerEngine.ts` — Lập kế hoạch cảnh quay, ghép kết quả mô phỏng M8.1–M8.6 và biên soạn trải nghiệm.
7. `server/src/m88/validators.ts` & `server/src/m88/repairLoop.ts` — Cổng chất lượng 15 bộ kiểm định (gồm kiểm chứng SHA-256 thật) & vòng tự sửa tối đa 3 lần.
8. `server/src/m89/videoExporter.ts` & `server/src/m89/viralMotionBridge.ts` — Dựng video MP4 9:16 bằng Python `viralMotionRenderer.py` / FFmpeg, nhạc nền `-14 LUFS`, phụ đề `.srt` và cổng `ffprobe`.
9. `dashboard/src/components/M811AutonomousCreator.tsx` & `dashboard/src/lib/backend.ts` — Giao diện nút Create mặc định tại `/` và lớp BFF proxy tự cấp lại JWT / fallback LAN.
10. `server/src/db/schema.sql` & `server/src/overhaul/overhaulStateManager.ts` — Lược đồ 27 bảng SQLite (pipeline Studio/KG/Teacher) và hệ thống checkpoint `.overhaul/`.

---

## Liên kết chéo sang hồ sơ kiểm định độc lập

- Chỉ mục báo cáo chiến dịch & kiểm định: [`docs/17-skill-parallel-overhaul/INDEX.md`](../17-skill-parallel-overhaul/INDEX.md)
- Báo cáo kiểm định nghiệm thu độc lập mới nhất: [`docs/17-skill-parallel-overhaul/20_FINAL_INDEPENDENT_ACCEPTANCE_AUDIT.md`](../17-skill-parallel-overhaul/20_FINAL_INDEPENDENT_ACCEPTANCE_AUDIT.md)
