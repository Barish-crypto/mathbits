# Tích hợp validator vào production exporter (Barish wire) — vòng backstop

Trạng thái: **NOT VERIFIED** — repo MathBits production chưa truy cập được
(GitHub flagged). Đây là điểm gọi + schema để Barish áp validator lên
production plan thật; re-QA của Paul cần CREATE mới 10/10 sau khi wire.
Không có bằng chứng nào trong vòng này cho thấy exporter production đã
chạy các cổng dưới đây.

## Module giao (hai gói dùng chung một bộ src/test, đồng bộ nguyên văn)

- `src/visual_scenes_vertical.ts` — DesignPlan + validator; helper dùng
  chung: `normalizeText` (bỏ dấu), `checkLearnerText` (G2/G6),
  `entitiesInLabel` (bỏ dấu), hằng số `MAX_FREEZE_SEC = 1`,
  `MAX_VISUAL_LEAD_SEC = 0.5`, `MAX_VISUAL_LAG_SEC = 0.5`,
  `MAX_SPEECH_WORDS_PER_SEC = 4.5`, `MAX_MORPH_SEC = 3`, `isPulseKind`.
- `src/production_plan.ts` — `validateProductionPlan(plan, opts?)` ngang
  DesignPlan: G2 learner-text bỏ dấu, G6 generic A/B, G7 tỉ lệ bar theo
  claim, entity bắt buộc cho bar/chip/hero, overlap mọi cặp solid +
  caption/title zone, G9 lead+lag ±0,5s, đồng bộ claimId
  cue/event/caption/title/overlay, tốc độ nói ≤4,5 từ/s, morph ≤3s,
  pulse thuần không tính chuyển động cơ chế cho freeze/beat.
- `src/timing_manifest.ts` — `validateTimingManifest(manifest, opts?)`:
  lag ±0,5s, event claimId bắt buộc thuộc cue.claimIds, số/entity trong
  text cue phải có claim, tốc độ nói, chồng cue bất kỳ, `titleCues`
  (title gắn cue/claim, không dẫn cue quá 0,5s), pulse không lấp freeze.
- `test/` — 121 test (71 vòng trước + 50 defect-injection backstop trong
  `test/backstop_gates.test.ts`); chạy `node --test test/*.test.ts`
  (Node ≥ 22 chạy TS trực tiếp). Không phụ thuộc ngoài.

## Điểm gọi trong exporter

Ngay **trước khi render mỗi video**, sau khi DesignPlan/overlay/animation
đã chốt và **trước** khi xuất frame đầu tiên:

```ts
import { validateProductionPlan } from "./production_plan.ts";
import { validateTimingManifest } from "./timing_manifest.ts";

const errors = [
  ...validateProductionPlan(productionPlan),
  ...validateTimingManifest(timingManifest),
];
if (errors.length) {
  throw new Error("visual plan failed gates:\n" + errors.join("\n"));
}
```

Nếu plan production hiện tại khác schema, viết adapter mỏng map sang
schema này tại điểm gọi — đừng sửa cổng cho vừa dữ liệu lỗi.

## Thay đổi schema vòng backstop (adapter phải cấp)

1. **Mọi animation event có `claimId`** (bắt buộc) và claim đó phải nằm
   trong `claimIds` của cue gắn với event. Event không claimId = reject.
2. **Claim của bar/chip/hero bắt buộc khai `entity`**; bỏ entity không
   còn tắt được cổng P9. Mọi text gọi tên entity (label/overlay/title/
   caption/cue) phải có claim của đúng entity đó.
3. **Title là cue có timing**: production scene khai
   `title/titleClaimIds/titleCueId/titleStartSec`; manifest khai
   `titleCues[]` {text, startSec, endSec, cueId, claimIds}. Title không
   hiện trước cue liên quan quá 0,5s. Scene có title mà manifest không
   có titleCues = reject.
4. **Narration cue**: số và entity trong text cue phải khớp claimIds
   (cue có số mà claimIds rỗng = reject); tốc độ nói ≤4,5 từ/s (đếm từ
   có chữ/số, bỏ token dấu câu); cue chồng nhau bất kỳ = reject.
5. **Pulse thuần** (`kind: "pulse"`) là trang trí: không tính vào freeze
   coverage, không thỏa visual beat của cue. Beat cơ chế thật
   (grow_count/morph/light_beat/slide/drain/fade_rise/punch_in) mới tính.
6. Rect là bbox thật renderer vẽ; mọi cặp solid (text/data/chip/bar/
   hero/node/pill) không giao nhau, không nằm trong caption/title zone.
   Kind trang trí được miễn overlap: globe/coin/edge/track/beam/icon.
7. Morph 0,3–3s, easing + fromState≠toState. Event/overlay/cue kết thúc
   ≤ scene end (P1/P11 giữ nguyên).

## Kiểm chứng sau khi wire (cho re-QA Paul)

- Chạy 121 test trong repo production.
- CREATE mới: inject lại các defect b442987 + 31 case backstop của Paul,
  validator phải reject hết; plan sạch pass.
- Probe MP4 1080×1920/24fps, nhìn frame giữa morph + giữa đếm số:
  hero=chip cùng khung, morph không che số/nhãn, caption ≤2 dòng.
- Giọng thật: chờ manifest + audio VieNeu của Vương; G8/G10 đo trên
  artifact có tiếng (hiện NOT_RUN, mẫu không audio).
