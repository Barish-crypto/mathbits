# MathBits — Autonomous Universal Education Creator workflow

## Product spine

Đích đến: nhập một chủ đề bất kỳ → AI hiểu đúng → tự thiết kế → tự xem lại → tự sửa → xuất MP4 hoàn chỉnh. **M8.11 (`server/src/m811`) là orchestrator duy nhất**; không dựng hệ autonomous song song.

`TOPIC → TopicBrief (RESEARCHING, cổng bằng chứng) → DesignPlan (PLANNING, format A/B/C + storyboard) → M8.10 compose (storyboard directive lái scene count/timing/representation) → M8.9 render → QAReport 100 điểm + repair tối đa 3 vòng → MP4 + cover/caption/provenance`

Defaults:

- Format A `music_only` (đối chứng), B hook board (mặc định viral), C explainer thoại + caption (chủ đề general có nguồn thật). Duration mặc định 90s mọi format (Abigail 2026-12-15), ~15 cảnh ngắn ~6s; duration tường minh vẫn thắng.
- Claim sourced tiếng Anh được bản địa hóa sang tiếng Việt bằng free LLM + validator số liệu/thuật ngữ khóa; không dịch được thì giữ nguyên văn và đánh dấu `unlocalized` trong QA/provenance.
- Chủ đề không kiểm chứng được bị refuse/hỏi lại/sửa tiền đề trung thực; QA dưới 85 hoặc thiếu bằng chứng bắt buộc thì không publishable.
- Đăng bài lên tài khoản người dùng luôn cần đồng ý riêng, kể cả khi auto-publisher sẵn sàng kỹ thuật.

## Nguyên tắc hình ảnh trực quan (cốt lõi, Abigail 2026-12-15 tối)

Abigail bỏ nguyên tắc đường mắt sau khi xem render COFER thật ("bỏ cái đường mắt đi thay vào đó là hình ảnh trực quan"). Trung tâm thiết kế là **hình minh họa trực quan đúng cơ chế học thuật**: mỗi cảnh một hình kể đúng claim của cảnh — tỷ trọng thì cột/khối tỷ lệ so sánh (USD 56,7 vs EUR 20,6), mòn hằng tỷ giá thì cột trượt 58,62→56,52, hiệu ứng tỷ giá thì kim nhảy vs trượt chậm, khóa mạng lưới thì nút mạng kết nối, vàng thì khối vàng tăng. Chủ thể lớn, rõ, chiếm khung, chuyển động theo cơ chế (cột mọc, kim trượt, khối chuyển), không chấm timeline + hộp trống, không vòng điểm hút trang trí.

Luật cứng rút từ lỗi live COFER: (1) grammar chọn **từng cảnh theo claim** (`scene.visual.grammar`, >=3 grammar/15 cảnh, timeline chỉ cho mốc lịch sử thật — rule `năm \d` không được thắng tỷ trọng/%); (2) số trên màn hình kèm **đối tượng + đơn vị + mốc** ("Đô la 56,70% · 2026Q2"), không số trần ghép sai ngữ cảnh; (3) chữ trên màn hình là nội dung cho người xem, **cấm planning language** ("Thân bài cảnh 1: ...") — validator chặn; (4) caption không cắt giữa cụm danh từ (đô la/dự trữ ngoại hối/tỷ trọng/phần trăm); (5) nhãn domain theo TopicBrief.domain (economics → KINH TẾ), regex mơ hồ kiểu `\bph\b` khớp "phần trăm" là bug đã sửa hai lần, đừng tái phạm. `eyePath` còn trong schema để tương thích nhưng không còn là gate: `EYE_PATH_STATIC` chỉ warning tham khảo.

Mặc định 90s/15 cảnh, hook nghịch lý có số + payoff sớm, nội dung sâu hook/hiểu lầm/cơ chế từng bước/ví dụ/giới hạn/payoff/A-B, caption cụm ngắn keyword highlight, kết thử thách số từ claim verified, tối đa 3 hashtag đúng chủ đề, series P1/P2.

## Khung hình động (Abigail 2026-12-15 tối, ca dơi)

Video dơi 85s cứng nhắc: 3 beat curated quay vòng 5 lần, panel gen/phân tử không liên quan, caption vỡ cụm, renderer Python crash ở cảnh ≥4 (`body_sense` index tuple 3 phần tử) nên rơi xuống fallback lavfi tĩnh. Chuẩn từ vòng này: (1) mỗi cảnh có **sub-beat sự kiện hình** (`scene.visual.events`: reveal/label/arrow/wave/bar/node/highlight/zoom, nhịp ~1.2–2s, nhãn truy về claim) và **bố cục luân phiên ≥3 mode** (`mechanism_full`/`comparison_split`/`step_build`/`zoom_callout`) — renderer Python + fallback lavfi đều thực thi, metadata suông không đủ; (2) beat curated tiến triển theo đoạn cảnh (`curatedBeatForScene`), không `sceneIndex % 3`; ít claim thì đào mệnh đề/sub-beat khác, không loop; (3) mọi chữ/số/panel trên màn hình phục vụ claim của cảnh — metric mô phỏng không liên quan chủ đề bị gỡ, số fallback bịa trong grammar bị cấm; (4) caption **cụm nghĩa 4–7 từ**, không cắt cụm ghép tiếng Việt (bổ sung/hoạt động/vật thể/sinh học…); (5) QA chặn publish `STATIC_LAYOUT`/`LOW_VISUAL_EVENT_DENSITY`/`IRRELEVANT_GENERIC_LABEL`/`SCENE_REPEATED`/caption fragment, repair đổi layout/grammar/thêm sub-beat/rechunk, không hạ gate. Chủ đề dơi có sân khấu echolocation thật: mắt → phát sóng → chạm vật cản/con mồi → echo về → đo khoảng cách/hình dạng.

## Philosophy

Agents are modular workflow steps with typed I/O — not long-lived independent LLM processes. The free path uses **9 pipeline agents** (`AGENT_CATALOG` / `expectedAgentCount() === 9`). CharacterDesigner / VoiceEditor / Publisher stay **outside** the default spine (OAuth dry-run / unit tests only).

## Kind detection

`detectAlgorithmVizKind(topic, nicheId)`:

1. Match the **topic title** first (Merge Sort, Bubble, Binary, BFS/DFS, Hash map, Stack/Queue, …)
2. Use **niche** only when the topic is empty/generic  
   Niches (VI): Sắp xếp · Tìm kiếm · Độ phức tạp · Cấu trúc dữ liệu · Đồ thị & ML cơ bản

Board sources:

| Kind | Source |
|------|--------|
| `merge_sort`, `bubble_sort`, `binary_search` | Algorithm Engine (real execution steps) |
| `graph`, `hash_map`, `stack_queue`, `big_o`, … | Computational Simulation Engine |
| Cells that are not Binary/Linear Search | Concept cells board (never `binary_search.py`) |

## Autonomous stages (M8.11 lifecycle)

```
QUEUED → SELECTING_TOPIC → RESEARCHING (TopicBrief + general research có nguồn
  + clarification resume + claim localization)
  → PLANNING (DesignPlan) → GENERATING/COMPOSING (M8.10 + storyboard adapter)
  → VALIDATING ⇄ REPAIRING (QAReport, tối đa 3 vòng, best-so-far)
  → RENDERING → EXPORTING → SAVING → COMPLETED/FAILED/CANCELLED
  (AWAITING_CLARIFICATION khi chủ đề mơ hồ)
```

## Agent interface (unchanged shape)

```typescript
export interface AgentInput {
  requestId: string;
  userId: string;
  timestamp: string;
}

export interface AgentOutput {
  success: boolean;
  data?: unknown;
  error?: string;
  durationMs: number;
}
```

## Persistent state

- `video_jobs` — `scripting` → `generating_*` → `completed` | `qa_failed`
- `workflow_events`, `qa_runs`, `cost_records`, duration/visual/audio reports under `outputs/free/<jobId>/`

## UI

Dashboard primary nav: Home · Create · Jobs · Knowledge · Settings  
UI language: VI/EN via `mathbits.uiLang` (`LangSwitch`). Content language on Create is separate.

## Implementation map

| Piece | Location |
|-------|----------|
| Orchestrator M8.11 | `server/src/m811/autonomousCreator.ts` |
| Hiểu đúng | `server/src/m811/topicBrief.ts`, `server/src/m811/generalResearch.ts`, `server/src/m811/claimLocalization.ts` |
| Gói chủ đề GHI (Thảo) → TopicBrief | `server/src/m811/ghiTopicAdapter.ts` (+ `.test.ts`), schema/payload `docs/GHI_TOPIC_PACKAGE.md` |
| Tự thiết kế | `server/src/m811/designPlan.ts`, `server/src/m811/designPlanRender.ts` |
| Compose theo storyboard | `server/src/m810/orchestrator.ts`, `server/src/m87/storyboardAdapter.ts` |
| Tự xem lại / tự sửa | `server/src/m811/qaReport.ts` |
| Golden-topic regression | `server/src/m811/goldenTopics.ts` (+ `.test.ts`, fixture không mạng) |
| Render MP4 | `server/src/m89/videoExporter.ts` |
| Sims | `server/src/layers/simulationEngine/sims.ts` |
| Brand niches | `server/src/content/brands/xamNhungCoTam.ts` |
| Agent catalog | `server/src/agents/` (`AGENT_CATALOG`) |
| Create UI | `dashboard/src/app/create` |

## Status

| Metric | Value |
|--------|-------|
| Autonomous spine | M8.11 · TopicBrief → DesignPlan → QAReport/repair → MP4 |
| Golden topics | 18 chủ đề đa domain + bẫy ở tầng contract (`goldenTopics.test.ts`) |
| Docs | This file = source of truth for MathBits agent workflow |
