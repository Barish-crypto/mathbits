# 07 — Giải Thích Kỹ Thuật Động Cơ Sản Xuất Video (Video Production Technical Explanation)

Tài liệu này đi sâu vào **cách hệ thống thực sự biến một chủ đề bất kỳ thành tệp MP4 giáo dục hoàn chỉnh** trong luồng M8.11 hiện hành (kèm so sánh với năng lực của luồng Studio M4–M6 cũ).

---

## 1. Cách hệ thống hiểu chủ đề & phân loại lĩnh vực

1. **Chuẩn hóa chủ đề & phân định lĩnh vực (`server/src/m810/skillRouter.ts` → `buildM810SemanticTruth()`):**
   - Nhận chuỗi `topic` (tiếng Anh hoặc tiếng Việt), chuẩn hóa ký tự và kiểm tra tập luật ưu tiên theo miền kiến thức (`cryptography`, `ai`, `chemistry`, `astronomy`, `biology`, `physics`, `mathematics`, `algorithms`, `computer_science`, và mặc định `general_science`).
   - **Phân tách từ khóa đa nghĩa (đã sửa ở `DEF-AUD-01`):** Gọi `isChemistryOrbitalTopic()` và `isAstronomyOrbitalTopic()` trong `server/src/m85/unitsAndValidation.ts` để đảm bảo `"Molecular Orbitals"`, `"Atomic Orbitals"`, `"Orbital Hybridization"` luôn định tuyến vào `chemistry` (kèm `excludedConcepts` chặn khái niệm hành tinh/Kepler), còn `"Solar System Orbits"` / `"Kepler's Laws"` đi vào `astronomy`.
   - **Hạn chế hiện hữu (đã kiểm chứng):** Từ khóa `quantum` đơn lẻ vẫn còn lệch subtopic (`DEF-FIN-01`: `"Quantum Computing"` bị kéo vào nhánh vật lý lượng tử chung) và các chủ đề học thuật lạ chưa có luật từ khóa rơi về `general_science` (`DEF-FIN-02`).

## 2. Cách nghiên cứu thông tin & kiểm tra tính chính xác khoa học

1. **Nghiên cứu cục bộ không bịa trích dẫn (`server/src/m811/topicAndResearch.ts` → `conductAutonomousResearch()`):**
   - Rút trích `establishedFacts`, `modelAssumptions`, `uncertainties`, `sourceProvenance` từ kho tri thức cục bộ (`local_fact_bank`, `canonical_semantic_model`, `verified_simulation_engine`) — luôn đặt `fabricatedCitations: false`.
   - Chạy `domainVerificationChecks[]` (kiểm tra tính nhất quán giữa domain và nội dung chủ đề). Nếu không đủ căn cứ khớp domain (ví dụ `Enzyme Kinetics Michaelis-Menten`), kiểm tra trả `passed: false` một cách trung thực thay vì bịa đặt.
2. **Cổng kiểm định 15 bộ kiểm tra (`server/src/m88/validators.ts`):**
   - `val_semantic_quality`, `val_concept_coverage`, `val_scientific_correctness`, `val_algorithm_correctness` (chạy lại SHA-256 thực bằng `node:crypto` để phát hiện chuỗi 64-hex giả mạo), `val_visual_semantic_consistency`, `val_simulation_integrity`, `val_interaction_functionality`, `val_2d_3d_rendering`, `val_audio_quality`, `val_narration_relevance`, `val_subtitle_sync`, `val_timeline_consistency`, `val_accessibility`, `val_performance`, `val_experience_completeness`.

## 3. Tạo kịch bản, Storyboard & Lựa chọn hình ảnh / Mô phỏng

1. **Lập kế hoạch cảnh quay (`server/src/m87/templatesAndPlanner.ts` → `buildSemanticExperiencePlan()`):**
   - Tra cứu danh mục 66 chủ đề STEM tinh tuyển trong `server/src/m87/curatedStemRegistry.ts` hoặc các mẫu chuyên biệt (Bitcoin 5 cảnh, Neural Network 4 cảnh, Molecular Orbitals 3 cảnh `chem_atomic_orbitals`/`chem_molecular_bonding`/`chem_orbital_hybridization`, Solar System 3 cảnh `astro_*`, DNA 3 cảnh, Photosynthesis 3 cảnh, Fourier 3 cảnh, Projectile 3 cảnh...).
   - Nếu chủ đề chưa nằm trong danh mục → tạo kế hoạch dự phòng 2 cảnh (`gen_concept_intro`, `gen_interactive_lab`).
2. **Chạy mô phỏng số thực (`server/src/m86/controller.ts` → `M8.1`–`M8.5`):**
   - Ví dụ: Bitcoin chạy băm SHA-256 thực tế cho từng nonce; Projectile Motion giải phương trình vi phân bằng RK4; Fourier tính tổng sóng hài; Molecular Orbitals tính hình học sp³ `109.5°` và tổ hợp LCAO σ/σ*.
   - `server/src/m89/sceneSimulationStates.ts` (`buildSceneSimulationSnapshots`) chụp các trạng thái số thực theo thời điểm để truyền xuống bộ vẽ khung hình.
3. **Việt hóa kịch bản, Hook & Chọn chế độ đồ họa (`server/src/m89/`):**
   - `videoLocalization.ts`: `localizeTopicTitle()`, `localizeSceneContent()`, `localizeMetricLabel()` chuyển đổi tiêu đề, lời dẫn, phụ đề sang tiếng Việt ngắn gọn, đúng nhịp 9:16.
   - `viralMotionBridge.ts`: `resolveViralVisualMode(topic, title, domain)` chọn 1 trong **29 chế độ hoạt họa** (`cryptography`, `ai`, `chemistry`, `astronomy`, `biology`, `photosynthesis`, `fourier`, `physics`, `sorting`, `rsa`, `transformer`, `concept`...) và `getViralHookLines()` tạo câu mở đầu thu hút 3 giây đầu.
   - `motionGraphics.ts`: `resolveDomainTheme()` chọn bảng màu, nhãn lĩnh vực (`HÓA HỌC`, `THIÊN VĂN`, `MẬT MÃ`, `TRÍ TUỆ NHÂN TẠO`, `TOÁN HỌC`, `VẬT LÝ`, `SINH HỌC`...) và bố cục vùng an toàn TikTok (`tiktokSafeZoneCompliant`).

## 4. Dựng hình động (Python Pillow/NumPy + FFmpeg)

Hệ thống có **2 tầng dựng hình** trong `server/src/m89/videoExporter.ts`:
- **Tầng ưu tiên (Primary — Viral Motion Engine):**
  - `viralMotionBridge.ts` kiểm tra `python -c "import PIL, numpy"`.
  - Nếu có (môi trường hiện tại đã cài sẵn), gọi `server/src/m89/viralMotionRenderer.py` xuất trực tiếp các khung hình RGBA 1080×1920 @30fps (đồ thị vector sắc nét, quỹ đạo 3D xoay, nhãn số động, thanh `KEY:` chân trang, phụ đề lớn rõ dễ đọc) rồi đẩy qua ống dẫn `ffmpeg` (`libx264`, `-profile:v high`, `-level 4.1`, `-pix_fmt yuv420p`, `-b:v 5500k`, `+faststart`).
- **Tầng dự phòng (Fallback — FFmpeg `lavfi`):**
  - Khi không có Python/PIL hoặc đặt `M89_DISABLE_VIRAL_ENGINE=1`, `videoExporter.ts` dựng từng đoạn cảnh bằng `buildSceneMotionGraphics()` (`lavfi` + `drawtext` từ file UTF-8) và ghép chuyển cảnh mượt bằng bộ lọc `xfade` (`smoothleft` / `fade`, 0.35s).

## 5. Âm thanh, Nhạc nền & Phụ đề

- **Trong luồng Create M8.11 hiện hành (`audioMode: "music_only"`, `voiceUsed: false`):**
  - Không dùng giọng đọc TTS để tránh giọng máy cứng và giữ nhịp video học tập thị giác nhanh trên TikTok.
  - `audio/musicLibrary.ts` (`resolveTrendEpicMusic`) chọn từ kho **13 bản nhạc epic miễn phí bản quyền cục bộ** (3 Pixabay + 10 Incompetech), tự động loại trừ 12 bài gần nhất (`recent_music_tracks.json`) để không lặp, ghi nhận đầy đủ bản quyền (`buildMusicAttribution()` — tự thêm dòng `CC BY 4.0` vào `post_ready.txt` cho track Incompetech). Nếu thiếu file nhạc cục bộ → dự phòng bằng `renderMoodMusic()` tạo nhạc tổng hợp bằng FFmpeg `lavfi`.
  - Bộ lọc FFmpeg chuẩn hóa âm thanh chuẩn nền tảng:
    `loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.35,afade=t=out:...,apad=whole_dur=...`
    mã hóa `aac`, `192k`, `48000 Hz`, `2 kênh (stereo)`.
  - `buildExperienceSrt()` tạo `subtitles.srt` đồng bộ đơn điệu theo thời lượng thực tế sau `xfade`, đảm bảo mỗi cue ≥ `0.3s` và không chồng chéo thời gian.
- **Trong luồng Studio/SQLite cũ (`m43/`, `workflows/freeLivePipeline.ts`, `audio/voicePlanner.ts`):**
  - Hỗ trợ TTS miễn phí bằng Python `edge-tts` (`vi-VN-HoaiMyNeural` / `en-US-JennyNeural`) hoặc `FreeLLM TTS`, tính dấu thời gian từ (`wordTimestamps.ts`), trộn giọng + nhạc nền (`audioMixEngine.ts`).

## 6. Kiểm định MP4 & Khung hình sau khi dựng

1. **Cổng FFprobe & Giải mã khung hình (`m89/videoExporter.ts` → `validateExportedMp4()`):**
   - Gọi `ffprobe -v error -print_format json -show_format -show_streams experience.mp4`.
   - Kiểm tra file tồn tại, không vượt giới hạn dung lượng, có video stream hợp lệ (đúng `1080×1920`, codec `h264`, thời lượng khớp), có audio stream (`aac`) khi `expectAudio=true`, và trích xuất thành công `frame_preview.png` ở giây `0.5` để chứng minh video giải mã được thật sự.
2. **Kiểm tra thị giác khung hình (`m811/visualFrameQa.ts` → `runVisualFrameQa()`):**
   - Giải mã các khung hình đại diện từ MP4, tính độ sáng mở đầu (`openingLuma`, phát hiện màn hình đen), độ khác biệt giữa các cảnh (`avgSceneDelta`, phát hiện cảnh tĩnh lặp) và độ chuyển động (`motionDelta`).
   - Đồng thời `generateTikTokCoverImage()` tạo ảnh bìa `cover.png` 9:16 ngay trong thư mục artifact.

---

## 7. Ma trận Phân loại Năng lực (Local / Free / External / Optional / Unavailable)

| Năng lực | Phân loại | Ghi chú thực tế |
|---|---|---|
| Node 24 HTTP Server + SQLite WAL + SHA-256 (`node:crypto`) | **LOCAL / FREE (Bắt buộc)** | 0 npm runtime dependencies; chạy offline hoàn toàn |
| Mô phỏng khoa học M8.1–M8.6 + Composer M8.7 + Quality Gate M8.8 | **LOCAL / FREE (Bắt buộc)** | 100% cục bộ, tất định, 0 chi phí |
| Đồ họa động Python (`viralMotionRenderer.py` với `PIL` + `numpy`) | **LOCAL / FREE (Khuyến nghị, có fallback)** | Đã cài sẵn trên máy; nếu thiếu tự hạ cấp sang FFmpeg `lavfi` |
| Dựng & kiểm định MP4 (`ffmpeg` / `ffprobe` 9.1) | **LOCAL / FREE (Bắt buộc)** | Tự động dò PATH & đường dẫn winget (`utils/platform.ts`) |
| Nhạc nền epic 13 track (Pixabay + Incompetech) & FFmpeg synth | **LOCAL / FREE (Sẵn có)** | Xoay vòng không lặp, có ghi công tự động trong `post_ready.txt` |
| TTS miễn phí (`edge-tts`), `Ollama` local, `FreeLLMAPI` self-hosted, `Pollinations` | **OPTIONAL / FREE** | Chỉ dùng trong luồng Studio/SQLite cũ; M8.11 không phụ thuộc mạng |
| Kho ảnh/nhạc cần API key (`Pexels`, `Pixabay API`, `Epidemic Sound MCP`) | **OPTIONAL / EXTERNAL** | Tắt/skip duyên dáng khi không cấu hình key (1 test bỏ qua offline) |
| LLM/Voice trả phí (`OpenAI`, `Gemini`, `ElevenLabs`) & `S3/R2` | **EXTERNAL / BLOCKED BY DEFAULT** | Bị khóa cứng bởi `COST_MODE=free_only` (`providers/costPolicy.ts`) |
| Tự động đăng tải MXH (`TikTok`, `Instagram`, `YouTube`) | **OPTIONAL / DISABLED BY DEFAULT** | `PIPELINE_AUTO_PUBLISH=false`; chỉ sinh gói `post_ready.txt` + `cover.png` cục bộ |
| Sinh Cursor `Task` subagent trực tiếp từ HTTP server Node | **UNAVAILABLE IN NODE RUNTIME** | Chỉ khả dụng qua Host IDE; Node runtime dùng router tất định hoặc `SequentialAdapter` |
