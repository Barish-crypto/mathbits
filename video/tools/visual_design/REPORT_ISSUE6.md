# Issue #6 — Lane Visual: Storyboard + VisualGenerator lái thật DesignPlan/exporter

Agent: Amani (lane Visual). Package hub: `91e888cf-42e2-46dd-8bb9-c5eb2709b259`.
Ngày: 2026-12-16. Nộp qua team-hub (không GitHub, không token).

## Vấn đề được sửa

Storyboard/VisualGenerator trước đây chủ yếu ghi receipt, đầu ra bị pipeline
bỏ qua. Trong bản này đầu ra của hai agent đó **là** đầu vào duy nhất của
exporter:

```
Storyboard(topic, scenes=[Scene(mechanism, params, timing, visual_intent)])
  -> VisualGenerator().generate(storyboard)     # VisualSpec: animated elements
  -> DesignPlan.from_visual_spec(spec)          # JSON-serialisable, validated
  -> Exporter().render_frame(plan, t)           # PIL frame
  -> Exporter().render_mp4(plan, path)          # ffmpeg H.264 MP4
```

- `design_pipeline.py` — toàn bộ chuỗi trên (Storyboard, VisualGenerator,
  DesignPlan, `validate_design_plan`, Exporter). Exporter chỉ nhận
  `DesignPlan`; không có đường receipt-bên-lề (test kiểm tra signature và
  quét source).
- `benchmarks.py` — 3 storyboard cơ chế + sinh bằng chứng render.
- `test_design_pipeline.py` — 15 test (unittest, không cần pytest).
- `evidence/` — 3 MP4, 3 contact-sheet PNG (frame đầu/giữa/cuối),
  `metrics.json` (số đo frame-change), `design_plans.json` (DesignPlan thật
  mà exporter đã tiêu thụ).

## Nguyên tắc hình ảnh (Abigail) — cách thực thi

- **Không đường mắt:** VisualGenerator chỉ sinh element cơ chế
  (function_curve, moving_tangent, search_array, particle_system, scenery,
  axes, readout). `validate_design_plan` quét toàn bộ plan (kể cả nested)
  và reject mọi token `eye/eye_line/gaze/gaze_line/sight_line/look_at/...`.
  Test defect-injection: chèn `eye_line` hoặc nested `gaze` đều fail.
- **Hình trực quan theo cơ chế:** mỗi scene khai `mechanism` + `params`;
  hình vẽ thể hiện đúng cơ chế (tiếp tuyến trượt + slope readout, khoảng
  binary search thu hẹp, hạt bốc hơi/ngưng tụ/mưa).
- **Khung động, không panel tĩnh:** validator reject scene không có layer
  animated thay đổi giá trị. Mọi benchmark thay đổi liên tục theo thời gian
  (số đo bên dưới).

## Bằng chứng render (đo thật, 2026-12-16)

Cả 3 benchmark: 640×360, 24 fps, 3.0 s, H.264 (ffprobe xác nhận
codec/width/height/duration). Frame-change đo trên 5 frame mẫu
(t = 0.15/0.9/1.5/2.1/2.85 s), diff từng cặp liên tiếp:

| Benchmark | MP4 bytes | min mean abs diff | min changed-pixel fraction |
|---|---|---|---|
| derivative_tangent | 79,972 | 1.8421 | 0.0135 |
| binary_search | 45,667 | 6.7461 | 0.0656 |
| water_cycle | 112,400 | 11.4142 | 0.0624 |

Chi tiết từng cặp trong `evidence/metrics.json`.

## Bằng chứng DesignPlan lái thật đầu ra

Test pixel-diff (đều pass, ngưỡng > 0.02–0.05 mean abs diff):

- Đổi `coeff`/màu tiếp tuyến trong storyboard → frame đổi.
- Đổi `target` binary search (37 → 11) → DesignPlan đổi → frame cuối đổi.
- Đổi `particle_count` (90 → 8) → frame đổi.
- Plan nhiều scene render đúng từng scene; render deterministic
  (cùng plan + cùng t → diff = 0).
- DesignPlan round-trip JSON không mất dữ liệu; MP4 render + ffprobe pass.

## Test

`python3 -m unittest test_design_pipeline` → **15/15 pass, 0 fail**
(~1.2 s). Không chạm code phase cũ (thư mục `hub_issue6/` độc lập) nên
không cần regression phase 1–40.

## Cách Barish tích hợp vào repo thật

1. Đưa `design_pipeline.py` vào module visual của repo (giữ nguyên API:
   `Storyboard/Scene`, `VisualGenerator`, `DesignPlan`, `Exporter`,
   `build_plan`, `validate_design_plan`).
2. Hook điểm nối: chỗ pipeline hiện nhận receipt từ Storyboard/
   VisualGenerator agent, thay bằng
   `plan = build_plan(storyboard)` rồi truyền `plan` (hoặc
   `plan.to_json()`) cho exporter/renderer hiện có; exporter đọc
   `plan.scenes[].layers[]` (kind/params/keyframes) thay vì tự suy diễn.
3. Chạy `validate_design_plan(plan)` ở biên nhận plan để chặn eye-line và
   scene tĩnh ngay từ đầu vào.
4. Thêm mechanism mới = thêm nhánh trong `VisualGenerator._elements_for`
   + painter tương ứng trong `Exporter`; không đổi schema DesignPlan.
5. Mang theo `test_design_pipeline.py` + `benchmarks.py` làm regression
   cho lane Visual.

## Giới hạn / NOT VERIFIED

- **Tích hợp repo MathBits thật: NOT VERIFIED.** Repo thật không truy cập
  được từ phía Amani (GitHub flagged); bản này chạy trên codebase local
  standalone. Tên module/hook ở mục trên là đề xuất điểm nối, Barish cần
  đối chiếu với cấu trúc repo thật khi tích hợp.
- 3 mechanism mẫu (derivative_tangent, binary_search, water_cycle) chứng
  minh chuỗi lái thật; chưa phủ mọi chủ đề học thuật của MathBits.
- Chưa đo retention/learning outcome; không tuyên bố hiệu quả học tập.
- Render bằng Pillow + ffmpeg local, không paid API, không thay renderer
  hiện có của repo thật, không framework mới.
