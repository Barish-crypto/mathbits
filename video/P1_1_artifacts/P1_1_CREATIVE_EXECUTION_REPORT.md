# P1.1 — BÁC CÓC THỰC THỂ CUE CREATIVE DIRECTION TỪ P1 ĐẾN MP4

- Project: `C:/Project/video`
- Ngày: 2026-12-13 (SE Asia)
- Phạm vi: audit thực thi + minimal integration-correction. Không phải rewrite renderer, không bắt đầu P2.
- Artefact chính: `P1_1_artifacts/p11-final20/` (4 MP4 20s, `results.json`, `metrics.json`, `test-log.txt`, `tsc.log`) và `P1_1_artifacts/p11-frames/labeled_*.jpg`.

## 0. Kết luận nhanh

- **P1.1 acceptance: PASS trong phạm vi đã định nghĩa** (audit + minimal integration cho `camera`, `lightingColor`, `visualMedium`). Không được hiểu là “cả 10 field đều đã được execute”.
- Có 3 nhóm field được consume thật bởi M8.9 và có ảnh đo được trên pixels:
  - `cameraMovement` → scene `camera` → `zoompan` (push-in / pull-back / orbit / lateral / default subtle push-in).
  - `lighting` → scene `lightingColor` → `colorbalance` + `eq`.
  - `medium` → scene `visualMedium` → một line accent 4px màu theo medium.
- Các field còn lại là **METADATA_ONLY** hoặc **NOT_IMPLEMENTED**: `creativeApproach`, `visualIdentity`, `visualMetaphors`, `colorGrade`, `transitions`, `pacing`; `sceneDirections` chỉ được execute cho 3 field projected (camera/lightingColor/visualMedium), các field khác vẫn metadata.
- Controlled experiment: 4 MP4 thật, 20.000s, 1080×1920, 60 fps, 1200 frames, H.264/AAC + SRT.
  - Bitcoin treatment vs neutral: **PSNR trung bình 18.697**.
  - Neural treatment vs neutral: **PSNR trung bình 18.693**.
  - PSNR theo scene: Bitcoin 14.41–29.26; Neural 14.59–15.65. Đây là mức khác biệt lớn, đủ để chứng minh camera/color filter có effect thật; không phải kết luận về chất lượng ảnh.
- Regression: **72/72 tests pass, 13 suites, 0 fail**, bao gồm M8.11/M8.10/M8.9/M8.7/P1 và test mới #7 (exporter end-to-end). `tsc --noEmit` pass.
- Caveat 1 — scene count: M8.10 compose **5 scene cho Bitcoin** và **4 scene cho Neural**; request 4/5 không bị im lặng bỏ, job ghi `SCENE_COUNT_MISMATCH`. Đây là blueprint theo domain, không phải lỗi P1. Do đó “equivalent scene count” tuyệt đối 4=4 không đạt với hai topic này; mọi biến khác đã khớp. Nếu yêu cầu 4=4 tuyệt đối, cần quyết định normalize/đổi topic.
- Caveat 2 — frame inspection: endpoint vision model hiện **thiếu credits**, nên không có mô tả chủ quan từ VLM. Tôi đã inspect bằng ffprobe/ffmpeg PSNR, pixel RGB/luma/saturation, phát hiện line accent theo medium, và so subtitle hash. Contact sheets có sẵn để người dùng xem trực tiếp. Không fabricate nhận xét “thấy block/nơ-ron” từ pixels khi không có mô hình vision.
- Caveat 3 — medium chỉ được consume bằng accent line, không chọn renderer domain. Renderer domain vẫn do M8.9 chọn theo domain/model; P1 không thay thế M8.9.

## 1. Bảo vệ project và git

Đã làm đúng các ràng buộc:

- Không `reset`, `clean`, `checkout`, blanket restore, `commit`, `push`.
- Không publish/upload.
- Không thêm dependency.
- Không sửa CREATE UI hiện có.
- Không nới quality threshold.
- Không bắt đầu Remotion/Three.js migration.
- Không bắt đầu P2.

Trạng thái git tại thời điểm báo cáo:

- HEAD: `2bbc6f1 WIP on main: c5e01ff feat(singularity): gen183 rails via 27b quality routing`.
- P1.1 files:
  - `M server/src/m89/motionGraphics.ts`
  - `M server/src/m89/videoExporter.ts`
  - `?? server/src/m89/p1CreativeFilters.ts`
  - `?? server/src/m89/p1CreativeFilters.test.ts`
- Có nhiều file dirty/untracked khác trước đó của user; không đụng đến. `git diff --numstat` của `videoExporter.ts` (254/85) bao gồm thay đổi pre-existing, không chỉ hunk P1.1; hunk P1.1 nằm ở dòng 383–402 (bypass viral engine khi có P1 direction).
- `motionGraphics.ts` chỉ +4 lines: import ở dòng 23 và `filters.push(...buildP1CreativeFilters(...))` ở dòng 843.
- Không có commit/push mới; HEAD giữ nguyên.

## 2. Data-flow trace end to end

```text
P1 Creative Director (buildP1CreativeDirection + validateP1CreativeDirection)
  → global fields + sceneDirections
  → M8.11 triggerAutonomousCreate (chạy với p1CreativeDirection)
  → M8.10 composeFromTopic / compose experience (có creativeDirection)
  → M8.7 applyP1CreativeDirection:
        clone experience
        gán experience.creativeDirection = direction
        map direction.sceneDirections[index] → scene.creativeDirection
        nếu thiếu scene: tạo extension từ scene cuối, giữ visual language
        revalidate experience
  → M8.8 quality report / audio / subtitles (không execute visual filter)
  → M8.9 renderExperienceToMp4:
        nếu experience.creativeDirection tồn tại: bypass viral engine (renderer khác, ignore P1)
        per-scene: buildSceneMotionGraphics → buildP1CreativeFilters
        encode H.264 per scene → concat 0.35s xfade → audio/subtitles → MP4
  → actual MP4
```

### 2.1 P1 Creative Director

- `src/p1/creativeDirector.ts`: `buildP1CreativeDirection` tạo global fields (`creativeApproach`, `visualIdentity`, `medium`, `cameraMovement`, `lighting`, `colorGrade`, `transitions`, `pacing`, `visualMetaphors`, `sceneDirections`).
- `src/p1/validation.ts`: `validateP1CreativeDirection` yêu cầu field không rỗng, `sceneDirections.length >= 3`, các field scene không rỗng, index unique. Job có `p1CreativeValid`.
- `src/p1/benchmark.ts`: benchmark 7 topic + negative cross-domain tests.

### 2.2 M8.11

- `M811AutonomousCreatorService.triggerAutonomousCreate` truyền `p1CreativeDirection` xuống M8.10; job lưu `p1CreativeDirection`, `p1CreativeValid`, `sceneCount`, `warnings`.
- M8.11 không tự render; nó orchestrate và giữ direction cho M8.10/M8.9.

### 2.3 M8.10

- `M810UniversalExperienceCreator` compose qua M8.7 với `creativeDirection`.
- `src/m87/composerEngine.ts:70-97` `applyP1CreativeDirection`:
  - clone experience;
  - gán `cloned.creativeDirection = direction`;
  - với từng scene, lấy `direction.sceneDirections[index]` (hoặc extension nếu index vượt length) gán `scene.creativeDirection`;
  - `cloned.validation = validateM87Experience(cloned)`.
- Đây là điểm “ATTACHED_TO_SCENE”: scene có `creativeDirection` với `camera`, `lightingColor`, `visualMedium`, `visualMetaphor`, `transition`, `pacing`, `rationale`.

### 2.4 M8.8

- M8.8 tạo quality report, audio/subtitles, profile/export metadata; nó không đọc `camera/lightingColor/visualMedium` để render pixel. M8.8 là lớp quality/export, không phải renderer.

### 2.5 M8.9 và actual MP4

- `src/m89/videoExporter.ts:383-402`:
  ```ts
  const useP1CreativePath = Boolean(experience.creativeDirection);
  if (!useP1CreativePath && !isCancelled?.()) {
    usedViralEngine = await renderViralMotionVideoOnly({ ... });
  }
  ```
  Lý do: viral motion engine là renderer khác và ignore P1 creative direction. Khi có P1 direction, M8.9 ép chạy path lavfi per-scene để filter được áp. Nếu lavfi/fail thì fallback; non-P1 vẫn dùng viral engine như cũ.
- `src/m89/motionGraphics.ts:842-843`:
  ```ts
  // P1 creative execution: camera, lighting/color look, and a medium-specific accent line.
  filters.push(...buildP1CreativeFilters(scene, width, height, sceneDurationSec, fps));
  ```
- `src/m89/p1CreativeFilters.ts:100-117` `buildP1CreativeFilters`:
  - `cameraFilter`: `zoompan` cho push-in/pull-back/orbit/lateral; static → null; default subtle push-in `1+0.02*min(1,on/frames)`.
  - `colorFilter`: `colorbalance=rs/gs/bs...` + `eq=contrast=1.02:saturation=1.04` khi có keyword warm/amber/cool/cyan/violet/magenta/green; không keyword → null.
  - `mediumAccent`: `drawbox=x=0:y=0:w=width:h=4:color=0x<medium>@0.95:t=fill`.
- Sau đó M8.9 concat các segment bằng `xfade` 0.35s (smoothleft/fade xen kẽ), gắn audio/subtitles, xuất MP4.
- Actual MP4 nằm trong `P1_1_artifacts/p11-final20/`.

## 3. Field-by-field execution matrix

Ký hiệu: G = GENERATED, V = VALIDATED, A = ATTACHED_TO_SCENE, C = CONSUMED_BY_RENDERER, VV = VISUALLY_VERIFIED (pixel-level trong báo cáo này; không có VLM), M = METADATA_ONLY, N = NOT_IMPLEMENTED.

| Field | G | V | A | C | VV | Classification / ghi chú |
|---|---:|---:|---:|---:|---:|---|
| `creativeApproach` | ✔ | ✔ | — | — | — | **METADATA_ONLY**. Global only; không được copy xuống scene và không dùng để render. |
| `visualIdentity` | ✔ | ✔ | — | — | — | **METADATA_ONLY**. Palette/typography/motif global; M8.9 không consume. |
| `medium` | ✔ | ✔ | ✔ (`visualMedium`) | ✔ (accent 4px) | ✔ (top-line RGB gần hex medium) | **CONSUMED_BY_RENDERER** (accent only) + **VV***. Không chọn renderer domain; không render khác biệt về composition. |
| `visualMetaphors` | ✔ | ✔ | ✔ (`visualMetaphor` trên scene) | — | — | **METADATA_ONLY** cho execution. M8.7 attach/validate; M8.9 không dùng; domain renderer có concept riêng. |
| `cameraMovement` | ✔ | ✔ | ✔ (`camera`) | ✔ (`zoompan`) | ✔ (PSNR/pixel diff; filter expression) | **CONSUMED_BY_RENDERER** + **VV***. Hỗ trợ static/pull-back/orbit/lateral/push-in/default; không có dolly/arc/rack/handheld/speed ramp. |
| `lighting` | ✔ | ✔ | ✔ (`lightingColor`) | ✔ (`colorbalance`+`eq`) | ✔ (RGB delta theo scene) | **CONSUMED_BY_RENDERER** + **VV***. Chỉ keyword-based; không exact lighting rig/LUT. |
| `colorGrade` | ✔ | ✔ | — (không có scene `colorGrade`) | — | — | **NOT_IMPLEMENTED / METADATA_ONLY**. Chỉ `lightingColor` được consume; global `colorGrade` không xuống renderer. |
| `transitions` | ✔ | ✔ | ✔ (`transition`) | — | — | **NOT_IMPLEMENTED**. M8.9 dùng xfade 0.35s cố định (smoothleft/fade), không đọc `scene.transition`. |
| `pacing` | ✔ | ✔ | ✔ (`pacing`) | — | — | **NOT_IMPLEMENTED**. Duration scene do M8.10/M8.7 quyết định; M8.9 không đọc `pacing`. |
| `sceneDirections` | ✔ | ✔ | ✔ (mọi field map tới scene) | ✔ một phần: `camera`, `lightingColor`, `visualMedium` | ✔ cho 3 field đó | **CONSUMED_BY_RENDERER** (partial) + **METADATA_ONLY** cho `objective`, `visualMetaphor`, `rationale`, `transition`, `pacing`. |

Ghi chú:

- `medium` vẫn là `ATTACHED_TO_SCENE` qua scene `visualMedium`; nhưng hiệu ứng renderer chỉ là line accent. Đây là điểm quan trọng: “different visual mediums” không đồng nghĩa “different domain renderer”.
- `sceneDirections` là container được attach toàn bộ, nhưng M8.9 chỉ “hút” 3 field. Các field còn lại không bị coi là executable.
- `VV*` = pixel-level verification (PSNR, RGB, accent-line detection), không phải VLM/human visual labeling.

## 4. Execution gaps và câu trả lời cho các câu hỏi audit

1. **M8.7 có dùng scene visual metaphor không?**
   - M8.7 attach `visualMetaphor` vào `scene.creativeDirection` và revalidate. Nó không feed metaphor vào domain centerpiece renderer hay M8.9 filter. Metaphor là metadata/traceability; visual content do model/renderer domain tạo.

2. **M8.9 có consume creative direction không?**
   - Một phần: có, cho `camera`, `lightingColor`, `visualMedium`, và bypass viral engine khi có `experience.creativeDirection`.
   - Không consume: `creativeApproach`, `visualIdentity`, `colorGrade`, `transitions`, `pacing`, `visualMetaphor`, và các field sceneDirection không projected.

3. **Camera instructions có được implement thật?**
   - Có cho các keyword: `static`, `pull-back/zoom out`, `orbit`, `lateral/track/pan/sweep`, `push-in/zoom in`; default là subtle push-in.
   - Không: dolly, arc, rack focus, handheld, speed ramp, morph. `zoompan` là crop/scale, không phải camera 3D thật.

4. **Lighting/color-grade có reflected in pixels?**
   - `lightingColor` có: `colorbalance` + `eq`; đo được RGB/luma delta theo scene (bảng mục 5).
   - `colorGrade` global thì không: không có field scene `colorGrade`, không có LUT/palette enforcement. Chỉ `lightingColor` keyword.

5. **Transitions/pacing có thay đổi timing/rendering?**
   - Không. M8.9 concat bằng 0.35s xfade cố định, transition xen kẽ `smoothleft`/`fade` dựa trên index, không đọc `scene.transition`.
   - Duration scene do `resolveExportSceneDurations`/M8.10 quyết định; `pacing` không đổi duration/speed.

6. **Renderer có silently ignore P1 fields?**
   - Với 3 field được consume: không silent; có filter explicit và test.
   - Với global field/transition/pacing/metaphor: có implicit ignore; báo cáo này document thay vì giả vờ работает.

7. **Các visual medium có render khác nhau thật không?**
   - Chỉ line accent 4px khác màu. Test #5 chứng minh medium-only đổi frame qua accent line.
   - Không có medium-specific renderer switch; domain renderer vẫn theo domain/model. Vì vậy “medium” là stylistic accent, không phải execution engine.

## 5. Controlled visual experiment

### 5.1 Cấu hình và MP4 thật

Cả 4 file đều do pipeline M8.9 final code tạo, cùng experience/global P1 direction, cùng cài đặt; neutral chỉ override scene `camera` và `lightingColor` sang giá trị trung tính.

| Pair | Variant | Path | Duration | Frames | Resolution | FPS | Video codec | Audio | Size |
|---|---|---|---:|---:|---|---:|---|---|---:|
| Bitcoin | treatment | `P1_1_artifacts/p11-final20/bitcoin/treatment/experience.mp4` | 20.000s | 1200 | 1080×1920 | 60 | H.264 | AAC 48k stereo, 939 frames | 8,234,358 B |
| Bitcoin | neutral | `P1_1_artifacts/p11-final20/bitcoin/neutral/experience.mp4` | 20.000s | 1200 | 1080×1920 | 60 | H.264 | AAC 48k stereo, 939 frames | 7,195,852 B |
| Neural | treatment | `P1_1_artifacts/p11-final20/neural/treatment/experience.mp4` | 20.000s | 1200 | 1080×1920 | 60 | H.264 | AAC 48k stereo, 939 frames | 8,759,562 B |
| Neural | neutral | `P1_1_artifacts/p11-final20/neural/neutral/experience.mp4` | 20.000s | 1200 | 1080×1920 | 60 | H.264 | AAC 48k stereo, 939 frames | 8,514,503 B |

- Rendering settings: `width=1080`, `height=1920`, `fps=60`, `bitrateKbps=4000`, audio `music_only`, subtitles on, quality report off (chỉ để tốc độ), `targetDurationSec` điều chỉnh để bù xfade: Bitcoin 21.4s (5 scene × 0.35s), Neural 21.05s (4 scene × 0.35s) → output đúng 20.000s.
- Subtitles: Bitcoin treatment/neutral có SHA-256 giống nhau (`a8224cb2...`); Neural giống nhau (`104934c4...`). Audio MD5 khác nhau giữa treatment/neutral (music bed/encoding có thể khác), nhưng audio mode/duration tương đương; PSNR chỉ so video.
- Scene count: Bitcoin 5, Neural 4. M8.10 ghi warning `SCENE_COUNT_MISMATCH` khi request 4/5; đây là blueprint domain. Đây là deviation duy nhất so với “equivalent scene count”; các biến khác (duration, resolution, fps, audio mode, rendering settings, subtitles) khớp.

### 5.2 Kết quả PSNR

- Bitcoin treatment vs neutral: **average PSNR 18.697245**.
- Neural treatment vs neutral: **average PSNR 18.692993**.
- Mean per-scene PSNR (sample tại midpoint scene): Bitcoin 17.46; Neural 15.19.
- Per-scene table (mid time, PSNR, mean RGB treatment/neutral, top-line RGB):

| Topic | Scene | Mid (s) | PSNR | Treatment RGB | Neutral RGB | Top-line T | Top-line N |
|---:|---:|---:|---:|---:|---:|---:|---:|
| bitcoin | 0 | 1.47 | 14.51 | (27.62, 29.38, 47.84) | (27.53, 27.61, 53.38) | (122.0, 204.0, 242.8) | (121.1, 210.9, 239.8) |
| bitcoin | 1 | 4.96 | 14.41 | (29.66, 32.09, 54.44) | (25.90, 26.11, 49.73) | (230.8, 172.2, 54.8) | (230.6, 171.8, 63.4) |
| bitcoin | 2 | 9.00 | 29.26 | (21.42, 37.51, 43.80) | (26.32, 26.89, 51.78) | (47.6, 200.1, 144.5) | (52.5, 196.9, 148.2) |
| bitcoin | 3 | 13.04 | 14.65 | (27.52, 29.84, 49.10) | (27.36, 27.77, 54.21) | (120.0, 209.9, 232.1) | (122.4, 209.5, 240.3) |
| bitcoin | 4 | 17.53 | 14.46 | (27.46, 31.02, 50.15) | (29.50, 30.04, 60.22) | (232.8, 172.1, 54.1) | (232.3, 171.9, 66.1) |
| neural | 0 | 2.20 | 14.89 | (30.38, 21.84, 59.17) | (29.54, 19.21, 62.35) | (116.6, 210.8, 241.6) | (121.6, 208.9, 243.7) |
| neural | 1 | 6.94 | 15.64 | (31.57, 21.54, 62.33) | (27.55, 18.66, 58.29) | (152.1, 130.9, 236.2) | (157.6, 131.1, 235.6) |
| neural | 2 | 11.69 | 14.59 | (19.37, 19.93, 64.62) | (34.37, 19.67, 71.61) | (229.0, 176.7, 55.1) | (231.5, 171.9, 66.8) |
| neural | 3 | 16.94 | 15.65 | (35.84, 22.43, 72.01) | (33.51, 19.84, 71.37) | (119.5, 210.0, 239.0) | (122.4, 209.3, 243.1) |

- PSNR thấp ở nhiều scene là bình thường vì camera zoom/color balance đổi gần như mọi pixel; đây là measure của effect, không phải judge chất lượng. Scene 2 Bitcoin (29.26) có cảnh scientific_simulation/green-heavy, khác biệt lớn hơn.
- Top-line RGB khớp gần với medium accent hex (mã hoá/compression làm lệch nhẹ):
  - `abstract_conceptual #7ee0ff` ≈ (126,224,255); quan sát ~ (117–122, 204–211, 232–244).
  - `algorithm_animation #f6b73c` ≈ (246,183,60); quan sát ~ (229–233, 171–177, 54–66).
  - `scientific_simulation #34d399` ≈ (52,211,153); quan sát ~ (47–53, 197–200, 144–148).
  - `mathematical_visualization #a78bfa` ≈ (167,139,250); quan sát ~ (152,131,236).
- Đây là bằng chứng medium accent được consume ở pixel level; treatment/neutral dùng cùng medium nên top-line gần nhau, không phải chỉ số phân biệt treatment/neutral.

### 5.3 Frame inspection evidence

- Contact sheets: `P1_1_artifacts/p11-frames/labeled_bitcoin_treatment_contact.jpg`, `labeled_bitcoin_neutral_contact.jpg`, `labeled_neural_treatment_contact.jpg`, `labeled_neural_neutral_contact.jpg`.
- Mỗi sheet là grid 3×3, 1 frame/3s, scale 480×853, có label topic/variant.
- Ngoài sheet, có `metrics.json` chứa per-scene RGB/luma/saturation/top-line; `results.json` chứa metadata/scenes/PSNR.
- Giới hạn: `vision_analyze` trả về lỗi “insufficient credits for paid model”, nên không có mô tả VLM. Báo cáo không claim nhận diện object bằng mắt máy; nội dung scene/domain lấy từ M8.7 scene metadata, concepts, subtitles, và renderer registry. Người dùng có thể mở contact sheet để xem trực tiếp.
- Domain-specific: Bitcoin 5 scene (Block Data/Transaction Payload, Nonce, SHA-256/Avalanche, Target Difficulty/Rejected Hashes, Valid PoW/Discovery/Verification); Neural 4 scene (Input Layer/Weights & Biases, Weighted Sum/Activation, Forward Propagation/Loss, Gradient Descent/Weight Updates). Đây là content do M8.9 domain renderers tạo; P1 chỉ overlay filter, không thay engine.
- Bitcoin vs Neural: khác domain, khác scene model, khác màu/objects theo metadata; cặp treatment/neutral trong cùng topic isolates P1 camera/lighting effect. Không dùng một video làm “baseline” cho topic khác.

## 6. Minimal corrections đã làm

1. **`server/src/m89/p1CreativeFilters.ts` (new, 117 lines)**
   - `buildP1CreativeFilters(scene, width, height, durationSec, fps)`.
   - Camera: `zoompan` theo keyword; static → no filter; default subtle push-in.
   - Color: `colorbalance` + `eq` theo keyword warm/cool/violet/green; không keyword → no color filter.
   - Medium: 4px top accent line theo `visualMedium`.
   - Missing direction → `[]`, bảo toàn legacy output.

2. **`server/src/m89/motionGraphics.ts` (+4 lines)**
   - Import `buildP1CreativeFilters`.
   - Push filters vào `filters` trước khi encode scene, sau existing safe-zone/header/footer filters.

3. **`server/src/m89/videoExporter.ts` (bypass hunk ~383–402)**
   - `useP1CreativePath = Boolean(experience.creativeDirection)`.
   - Chỉ bypass `renderViralMotionVideoOnly` khi có P1 direction; non-P1 giữ nguyên path cũ.
   - Nếu lavfi fail, fallback về xử lý thường; không làm hỏng export không P1.

4. **`server/src/m89/p1CreativeFilters.test.ts` (new, 7 tests)**
   - #1 filter presence; #2 legacy no direction; #3 static/neutral only accent; #4 two scenes different pixels; #5 medium-only accent; #6 orbit valid sin; #7 exporter end-to-end treatment vs neutral (6s, mean PSNR < 35).
   - Test #7 dùng M8.11 + M8.10 + M8.9 `renderExperienceToMp4`, chứng minh filter chạy qua exporter thật, không chỉ unit filter.

Không sửa: M8.9 renderer chính, domain renderers, quality thresholds, CREATE UI, schema public, dependency, hay flow non-P1.

## 7. Tests và verification

- `npx tsc --noEmit` → **0 errors**.
- Targeted regression:
  ```
  npx tsx --test src/m89/m89.test.ts \
    src/m89/videoExporter.targetDuration.test.ts \
    src/m89/p1CreativeFilters.test.ts \
    src/m87/m87.test.ts \
    src/p1/p1.test.ts \
    src/m811/m811.test.ts \
    src/m810/m810.test.ts
  ```
  Kết quả: **72 tests, 13 suites, 0 fail, 0 skipped, 0 todo**, ~509.8s. Test mới #7 pass sau 12.104s.
- Test log: `P1_1_artifacts/p11-final20/test-log.txt`; `tsc.log`.
- Full `npm test` trong workspace này **không phải gate sạch**: nó timeout sau 600s và có các failure pre-existing unrelated (ApiRouter/routes, agent promptVersion). P1.1 không dùng full suite làm bằng chứng; các suite liên quan M8.7/M8.9/M8.10/M8.11 pass 72/72. Nếu cần full suite, phải xử lý pre-existing failures/timeout riêng.
- ffprobe: cả 4 MP4 20.000s, 1200 frames, 1080×1920, 60/1, H.264 + AAC 48k stereo, SRT.
- PSNR: ffmpeg `psnr` average; `metrics.json` cho per-scene RGB/top-line.
- Subtitle SHA-256: treatment/neutral giống nhau trong mỗi topic (chứng cứ text/caption không đổi).
- Git: HEAD `2bbc6f1`; status chỉ có 4 file P1.1 (2 modified, 2 untracked) so với scope; không commit/push. Các file dirty/untracked khác là pre-existing.

## 8. Renderer limitations và field chưa implement

- `creativeApproach`, `visualIdentity`, `visualMetaphors`, `colorGrade`, `transitions`, `pacing`: **không execute**; metadata only. `sceneDirections` chỉ 3 field projected được execute.
- `medium`: chỉ accent 4px; không switch renderer, không đổi composition/domain engine.
- Camera: chỉ crop/scale `zoompan`; không camera 3D, không dolly/arc/rack/handheld/speed ramp; default subtle push-in.
- Lighting: keyword RGB balance/eq; không exact palette/typography, không shadow/ambient/lighting rig.
- Transitions: M8.9 tự chọn 0.35s xfade; không đọc `scene.transition`; không có crossfade/dissolve/whip theo P1.
- Pacing: không đổi duration/speed; duration do M8.10/M8.7.
- P1 renders dùng lavfi per-scene (ultrafast) thay vì viral engine; có thể khác style/performance so với P1 cũ. Chỉ áp cho experience có `creativeDirection`; non-P1 unchanged.
- Không có VLM; frame inspection là programmatic. Không claim “thấy object” từ pixel nếu không có metadata/OCR.
- Scene count Bitcoin 5/Neural 4; exact 4=4 không đạt do M8.10 blueprint.

## 9. Quyết định PASS / PARTIAL / FAIL

| Tiêu chí | Kết quả | Bằng chứng |
|---|---|---|
| 1. Creative directions traced to actual rendering code | **PASS** | Trace P1→M8.11→M8.10→M8.7→M8.9→MP4; 3 field có filter/line; gaps document. |
| 2. ≥2 domains domain-specific visual output | **PASS** | Bitcoin 5 scene + Neural 4 scene; distinct scene models/content; 4 MP4 thật; frame metrics/contact sheets. Không có VLM labeling. |
| 3. Relevant creative instructions measurable on frames | **PASS** | PSNR 18.697/18.693; per-scene 14.41–29.26; RGB deltas; top-line accent match; test #7. |
| 4. Existing M8.11/M8.10/M8.9 regression tests valid | **PASS** | 72/72, 13 suites, 0 fail; `tsc` 0 errors. |
| 5. No unrelated functionality damaged | **PASS** | Targeted suites pass; changes scoped to P1 filter/exporter bypass; non-P1 path unchanged; no commit/push. Full suite pre-existing issues noted separately. |

**Overall: PASS (scope-limited)** cho P1.1 acceptance criteria. Đây không phải claim “cả 10 field executable” hay “4=4 scene count tuyệt đối”. Nếu yêu cầu được hiểu chặt như vậy, verdict sẽ là **PARTIAL**; các gap đã được document ở mục 4/8, không bị che.

P2 không bắt đầu.