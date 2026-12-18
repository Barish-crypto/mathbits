# M8.11 — Bản đồ contract cho skill (Phase 0)

Ngày lập: 18/12/2026
Nguồn: đọc trực tiếp `server/src/m811/topicBrief.ts`, `designPlan.ts`,
`qaReport.ts`, `goldenTopics.ts`, `types.ts` (gốc `video/`).
Mục đích: giao diện duy nhất cho skill bên ngoài (research, persona,
motion, asset, evaluator) đưa artifact vào pipeline M8.11. Skill không
dựng schema song song và không ghi đè quyết định của các cổng duyệt.

## Kết luận quan trọng nhất

Hai việc trong Phase 0 hoá ra **đã có sẵn trong code**, không cần dựng lại:

1. Ba contract đã có schema version, builder và validator riêng:
   `topic-brief.v1`, `design-plan.v1`, `qa-report.v1`.
2. Golden set đã có sẵn **18 case** (`goldenTopics.ts`), gồm thuật toán,
   toán, vật lý, sinh học, hoá học, CS/AI, kinh tế, lịch sử/khái niệm và
   7 case bẫy (mơ hồ, sai tiền đề, ngoài phạm vi, y tế, số liệu bịa,
   thiếu bằng chứng). Harness này đo tầng contract, không đo chất lượng MP4.

Dùng bản đồ dưới đây làm giao diện cho skill. Không tạo schema song song.

## 1. TopicBrief — `topic-brief.v1`

Builder: `buildTopicBrief` · Validator: `validateTopicBrief`
Gate: `proceed` / `downgraded_proceed` / `blocked`

Trường lõi: `rawTopic`, `normalizedTopic`, `language` (vi/en/other),
`intent`, `domain`, `subdomain`, `audience`, `learningObjective`,
`coreIdea`, `claims[]`, `misconceptions[]`, `excludedConcepts[]`,
`ambiguities[]`, `representationCandidates[]`, `coverage`, `provenance[]`.

Mỗi claim có `claimId`, `text`, `kind`, `verifiability`
(`executable` / `canonical` / `sourced` / `unverifiable`), `evidenceRef`,
`confidence`, `mustShowOnScreen`, và `localizedText` tuỳ chọn.

Luật skill phải tuân:

- Claim `executable`/`canonical`/`sourced` bắt buộc có `evidenceRef`.
- Claim `sourced` phải truy được tới `provenance[]` thật: từng id trong
  `evidenceRef` (nối bằng `+`) phải tồn tại trong provenance, kèm
  title/DOI/URL/year khi có. EvidenceRef bịa sẽ bị validator chặn.
- Claim `unverifiable` không được `mustShowOnScreen`, không làm xương sống.
- `coverage.confidence < 0.4`, không có claim kiểm chứng được, hoặc
  downgrade `refuse`/`needs_clarification` thì gate `blocked`.
- `explainer_only` vẫn đi tiếp nhưng bị hạ cấp (`downgraded_proceed`).
- Confidence do builder tính từ loại bằng chứng; skill không nên ghi cứng.

Hệ quả cho Phase 1: trend/outlier/comment từ ScrapeCreators là **bằng chứng
chọn chủ đề và hook**, không tự biến thành claim toán đã kiểm chứng. Muốn
vào TopicBrief dạng `sourced` thì phải có nguồn truy vết được trong
provenance; còn lại chỉ nên nằm ở ResearchBrief phía ngoài pipeline.

## 2. DesignPlan — `design-plan.v1`

Builder: `buildDesignPlan` (trả `null` khi brief refuse/clarify hoặc không
có claim kiểm chứng) · Validator: `validateDesignPlan`
Gate: `proceed` / `blocked`

Format: `A_music_only` / `B_hook_board` / `C_explainer_voice`.
Representation lấy từ TopicBrief; `explainer_only` không được dùng
`algorithm_board`/`domain_simulation` (mô phỏng chính xác giả tạo).

Luật skill phải tuân:

- Hook và payoff phải gắn `claimId` verified + `mustShowOnScreen`; mọi con
  số trong hook/payoff/milestone phải nằm trong claim, `coreIdea` hoặc
  chủ đề gốc. Từ hứa lố không có trong claim sẽ bị chặn.
- Hook tối đa 9 từ (Format B/C); `cover.title` tối đa 5 từ;
  `captionPost.hashtags` từ 3 đến 5.
- Overlay trên khung chỉ còn `label` và `milestone`; hook/payoff là
  metadata cho cover/caption, không hiện chữ lớn giữa khung.
  Milestone tối đa 2,5 giây, tối đa 6 từ và phải chứa số.
- Mỗi scene có `claimIds[]` (chỉ claim verified), `visual.grammar`,
  `visual.layoutMode`, `visual.events[]`, `captionCues[]`, `eyePath`,
  `overlayTexts[]`, `musicCue`, `transition`. Scene trang trí
  (không claim) không được chứa số liệu.
- Từ 6 scene trở lên: cần ít nhất 3 `layoutMode` luân phiên, không đứng
  yên quá 2 scene liên tiếp; khoảng trống sự kiện hình trong scene
  không quá 2,2 giây. Caption cue tối đa 8 từ và 52 ký tự.
- Format A/B bắt buộc `music_only` và không narration; Format C bắt buộc
  có thoại.

### Khoảng trống thật cho skill mới

- **Motion token chưa tồn tại dưới dạng easing/duration tường minh.**
  Hiện có `layoutMode`, `events[].atSec/kind`, `eyePath`, `transition`
  (chuỗi tự do) và `musicCue` (chuỗi tự do). Pilot Remotion nên map các
  trường này sang sequence/component trước, chưa sửa schema; chỉ thêm
  motion token khi A/B chứng minh cần.
- **Asset/license chưa có trường riêng trong DesignPlan.**
  `provenance[]` chỉ có `sourceId/kind/label`. Openverse/Cinematic muốn
  đưa asset vào thì cần manifest phụ (license, attribution, URL) hoặc
  mở rộng schema có version mới — không nhét vào `label`.

## 3. QAReport — `qa-report.v1`

Builder: `buildQaReport` · Ngưỡng publish: **85/100** ·
Evidence coverage tối thiểu: **0,85** · Repair tối đa: **3 vòng**

Rubric: academic 25 (bắt buộc), rhythm_retention 20, visual 15 (bắt buộc),
text 15, audio 10, packaging 15.

Luật skill phải tuân:

- Thiếu bằng chứng bắt buộc (`mandatoryEvidence` = UNAVAILABLE) hoặc
  evidence coverage dưới 0,85 thì điểm bị cap ở 84 — không publishable,
  dù điểm thô cao. Thiếu bằng chứng không bao giờ mặc định PASS.
- Decision: `publishable` / `repair` / `fail`. Publishable cần đạt ngưỡng,
  đủ coverage, không critical và không error.
- Repair chỉ sửa lỗi deterministic: `overlay_text`, `caption_timing`,
  `scene_duration`, `label_fix`, `audio_mix`, `hook_rewrite`, `eye_path`,
  `visual_grammar`, `progression_rewrite`. Lỗi học thuật/bản quyền/nội dung
  sai là không sửa tự động được — phải fail trung thực.
- Mỗi issue có `code`, `severity`, `evidenceRef`, `target` (đường dẫn trong
  DesignPlan) và `autoRepairable`; skill sửa phải ghi RepairAction
  before/after và revalidate.

Hệ quả cho Phase 5: comment-mining/social-listening chỉ nên bổ sung tín
hiệu sau đăng, không được ghi đè decision của QAReport trước đăng.

## 4. Golden set: đề xuất 3 topic render để đo trước/sau

Không cần chọn golden set mới. Từ 18 case sẵn có, 3 case này phủ đủ ba
đường đi khác nhau khi cần render thật để A/B:

1. **Binary Search: 1.000.000 số, chỉ 20 lần đoán** — đường `proceed`,
   thuật toán executable, algorithm board.
2. **Merge Sort vs Bubble Sort** — đường so sánh, hai thuật toán.
3. **Vì sao bầu trời xanh** — đường `downgrade` với claim sourced từ
   nguồn thật, explainer.

Các case bẫy vẫn giữ ở tầng contract test, không cần render.

## 5. Cách skill dùng bản đồ này

- **Research (Phase 1):** đầu ra là ResearchBrief nằm ngoài pipeline
  (topic ứng viên, hook, bằng chứng trend/outlier/comment). Chỉ claim có
  nguồn truy vết được mới được nâng thành claim `sourced` trong TopicBrief.
- **Persona/kịch bản (Phase 2):** viết trong giới hạn hook/payoff/overlay
  ở mục 2; mọi con số phải truy về claim verified.
- **Motion/Remotion (Phase 3):** map `layoutMode`, `visual.events[]`,
  `eyePath`, `transition`, `musicCue` sang sequence/component; chưa thêm
  motion token vào schema khi chưa có bằng chứng A/B.
- **Asset (Phase 2):** license/attribution/URL đi kèm manifest phụ cho
  tới khi schema có trường riêng; không nhét vào `provenance[].label`.
- **Evaluator (Phase 5):** tín hiệu sau đăng chỉ bổ sung cho vòng chọn
  chủ đề tiếp theo, không ghi đè decision của QAReport trước đăng.
- Mọi artifact do skill tạo vẫn qua human approval như pipeline hiện tại.

## 6. Luồng tạo tay trong dashboard (2026-12-18)

- Nút duy nhất: **CREATE** ở `/create` → `POST /api/v1/autonomous-creator/create`
  (idempotency key + lock một job/tenant) → job 15 trạng thái, dashboard poll
  `GET /jobs/:id` mỗi 2 giây (timeout 15 giây/fetch), lỗi hiện mã + stage.
- `hookText` + `visualOnScreenText` + `visualLabels` của DesignPlan đi trọn
  binding → storyboard → export → cả hai đường render: viral/Python
  (`draw_plan_board`) và fallback FFmpeg lavfi (`buildSceneMotionGraphics`
  nhận `hookText`/`boardLines`/`visualLabels`, panel board hiện dần theo cảnh).
- Lưới an toàn lifecycle: lỗi trong chính handler (persist/transition) ép job
  về `FAILED` kèm `error.code=LIFECYCLE_UNHANDLED`, không kẹt active/khóa nút.
  Restart: job active dở dang → `FAILED/RECOVERY_BACKEND_RESTART`; job
  `AWAITING_CLARIFICATION` giữ lock tenant; store job hỏng được đổi tên
  `.corrupt-<ts>` + log, không nuốt im lặng.
- Human approval trước đăng giữ nguyên; auto-publish TikTok opt-in
  `M811_TIKTOK_AUTO_PUBLISH=1`, mặc định tắt.
