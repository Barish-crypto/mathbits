# 09 — Trạng Thái Hiện Tại Của Dự Án (Current Project Status)

**Phán quyết nghiệm thu độc lập mới nhất:** **`PARTIAL PASS`**  
**Bằng chứng thẩm định có hiệu lực cao nhất:** `docs/17-skill-parallel-overhaul/20_FINAL_INDEPENDENT_ACCEPTANCE_AUDIT.md` (checkpoint `ckpt_0008_9681d2`, ngày 2026-12-11).  
*(Lưu ý: Tuyên bố `FULL PASS` trước đây trong `14_FINAL_ACCEPTANCE_REPORT.md` đã bị hạ cấp và thay thế bởi các đợt kiểm định độc lập `#15` và `#20`.)*

---

## 1. Các thành phần đang hoạt động ổn định (Working & Verified)

- **Luồng Create Một Nút Bấm M8.11 cho danh mục chủ đề đã tinh tuyển / đã sửa lỗi:**
  - `7 / 7` video MP4 hiện hành đã được kiểm định trực tiếp bằng `ffprobe`, `post_ready.txt`, `subtitles.srt` và soi từng khung hình:
    1. `Bitcoin Proof-of-Work` (`m811_job_1796988788150_5bb545`, 30s) — **PASS**
    2. `Backpropagation` (`m811_job_1796988841455_b3dfa2`, 24s) — **PASS**
    3. `Fourier Transform` (`m811_job_1796988885433_fc2a76`, 18s) — **PASS**
    4. `Photosynthesis` (`m811_job_1796988921591_721886`, 18s) — **PASS**
    5. `Projectile Motion` (`m811_job_1796988957135_0cf6a7`, 18s) — **PASS**
    6. `Molecular Orbitals — Đã sửa` (`m811_job_1796994994699_dd4d20`, 18s, `48000 Hz`) — **PASS**
    7. `Solar System Orbits — Kiểm tra hồi quy âm` (`m811_job_1796994822417_393320`, 18s, `48000 Hz`) — **PASS**
- **Hệ thống kiểm thử tự động toàn kho (`DEF-AUD-03` — `VERIFIED`):**
  - `server`: `npm run typecheck` exit `0`; `npm test` (`182` tệp) → **`1,691 passed / 0 failed / 1 skipped`** (1 test Pexels/Pixabay cố ý bỏ qua khi offline không dùng API key).
  - `dashboard`: `npx tsc --noEmit` exit `0`; `npm test` (`26` tệp) → **`185 passed / 0 failed / 0 skipped`**; `npm run build` exit `0` (`143/143` routes).
  - `C:\Project\.cursor\universal-education-ai` (M1–M4 core): `npm test` (`14` tệp) → **`150 passed / 0 failed / 0 skipped`**.
  - **Tổng cộng:** **`2,026 passed / 0 failed / 1 offline skip`** trên **`222` tệp kiểm thử**.
- **Bảo mật, chống giả mạo & Fail-Closed:**
  - Chặn giả mạo SHA-256, chặn giả mạo execution receipt, chặn path traversal (`assertSafeContainedRealpath`), chặn MP4 hỏng/thiếu, chặn JWT rỗng/placeholder, tự sửa phụ đề tràn có giới hạn (tối đa 3 vòng).
- **17 Canonical Skills:** `17/17` tồn tại trên đĩa, hợp lệ frontmatter và có `28` UUID thực thi thật của Host Subagent (gồm 26 agent chiến dịch + Skill 16 `3f195225-b46a-4845-aecd-dbfaed29eab7` + Skill 17 `01ce46af-46f7-4a55-81b9-4b09af6a7b06`).

---

## 2. Trạng thái thực tế của `DEF-AUD-01` đến `DEF-AUD-04` và các lỗi mới (`DEF-FIN-01..03`)

| Mã lỗi | Mức độ | Trạng thái thực tế | Bằng chứng cụ thể |
|---|---|---|---|
| **`DEF-AUD-01`** | P0 | **`VERIFIED` (Đã sửa)** | `16_DEF_AUD_01_REPAIR_REPORT.md`, `ckpt_0005_41349a`. Đã tách rạch ròi `isChemistryOrbitalTopic` vs `isAstronomyOrbitalTopic` qua 10 tệp. Video `Molecular Orbitals` mới (`m811_job_1796994994699_dd4d20`) và `Solar System Orbits` (`m811_job_1796994822417_393320`) đều đúng tuyệt đối. |
| **`DEF-AUD-02`** | P2 | **`NOT_VERIFIED` (ĐANG MỞ)** | **Chưa có tệp `17_DEF_AUD_02_REPAIR_REPORT.md`**. Dù unit test `overhaulStateManager.test.ts` pass `6/6`, trên đĩa `.overhaul/` vẫn lệch: `overhaul_manifest.json` cũ từ `12:49:15 PM`, `OVH_02_TOPIC_DOMAIN_RESEARCH_EDU` kẹt `RUNNING`, `file_ownership.json` trộn lẫn 2 gốc đường dẫn (`server/src/...` vs `video/server/src/...`) và thiếu 28 tệp từ `integration_registry.json`. |
| **`DEF-AUD-03`** | P2 | **`VERIFIED` (Hoàn tất)** | `18_DEF_AUD_03_FULL_REGRESSION_REPORT.md`, `ckpt_0006_9b5783`. Toàn bộ `222` tệp kiểm thử (`2,026 pass / 0 fail`) + `tsc` server/dashboard + `next build` đều xanh. |
| **`DEF-AUD-04`** | P3 | **`VERIFIED` (Chỉ tài liệu)** | `docs/17-skill-parallel-overhaul/INDEX.md` & `19_DEF_AUD_04_DOCUMENTATION_REPORT.md`, `ckpt_0007_9ddd7f`. Bảo toàn `48/48` tệp lịch sử, lập chỉ mục `50/50`, `71/71` liên kết hợp lệ. |
| **`DEF-FIN-01`** *(Mới phát hiện)* | **P1/P2** | **ĐANG MỞ** | Kiểm định đối kháng trên `"Quantum Computing"` phát hiện lỗi trùng từ khóa `quantum` đơn lẻ: `m89/videoLocalization.ts` dịch thành `"Lưỡng tính sóng-hạt trong Vật lý lượng tử"` (Wave-Particle Duality), `m89/viralMotionBridge.ts:105` gán `visualMode: "quantum"` + hook `"2 hạt cách nhau CẢ THIÊN HÀ"` (Quantum Entanglement), còn M8.7 chỉ tạo 2 cảnh generic. |
| **`DEF-FIN-02`** *(Mới phát hiện)* | **P2** | **ĐANG MỞ** | 4/6 chủ đề học thuật lạ chưa nằm trong danh mục (`Eigenvalues and Eigenvectors`, `Maxwell's Equations`, `Turing Machine Halting Problem`, `Plate Tectonics Subduction`) rơi về `general_science` / `science` với nhãn mặc định gây hiểu nhầm `"algorithms"`, chỉ có 2 cảnh boilerplate (`gen_concept_intro`, `gen_interactive_lab`) và giữ nguyên tiêu đề tiếng Anh chưa dịch. |
| **`DEF-FIN-03`** *(Mới phát hiện)* | **P3** | **ĐANG MỞ** | (1) Gói ngoài `C:\Project\.cursor\universal-education-ai` có 3 lỗi `tsc --noEmit` có sẵn (`router.ts:317,340`, `skill16.test.ts:66`) dù `150/150` test runtime pass; (2) `dashboard/` thiếu `.eslintrc.json` nên `npm run lint` bật hộp thoại cấu hình tương tác và thoát mã `1`. |

---

## 3. Nợ kỹ thuật & Thành phần rời rạc cần biết

1. **Song song 2 hệ sinh thái Pipeline & Persistence:** Luồng chính M8.11 lưu JSON (`m811_jobs.json`) + dựng video bằng Python/FFmpeg `music_only`; luồng Studio/Legacy M1–M6 lưu SQLite (`reel_factory.db`) + dựng video có TTS/stock. Hai hệ thống này chưa hợp nhất kho job.
2. **Thư mục rỗng:** `C:\Project\video\shared\` và `C:\Project\video\client\` rỗng hoàn toàn.
3. **5 video Wave 1–2 cũ** có âm thanh `44100 Hz` trong khi `videoExporter.ts` hiện hành đã chuẩn hóa lên `48000 Hz` (`-ar 48000`).
4. **Khoảng trống kiểm chứng (Missing Evidence):** Chưa có báo cáo sửa lỗi `17_DEF_AUD_02_REPAIR_REPORT.md`, và chưa có bộ MP4 kiểm định E2E riêng cho các chủ đề học thuật lạ ngoài danh mục 66 chủ đề STEM.

---

## 4. Điều kiện tối thiểu để đạt `FULL PASS` trong tương lai

Chỉ cần xử lý gọn 3 hạng mục (không tạo M9):
1. Hoàn tất **`DEF-AUD-02`** (đồng bộ nguyên tử 10 tệp `.overhaul/` + chuẩn hóa gốc đường dẫn + test + báo cáo `#17`).
2. Sửa **`DEF-FIN-01`** (phân tách `quantum computing` / `qubit` / `quantum gate` khỏi `entanglement` và `wave-particle duality` + test hồi quy + kiểm tra đối chiếu tiêu đề ở M8.8).
3. Cải thiện **`DEF-FIN-02`** (mở rộng phân loại domain cơ bản, đổi badge mặc định của `science`/`general_science` từ `"algorithms"` sang `"science"`, đảm bảo chủ đề mới có 3 cảnh có ngữ nghĩa).
