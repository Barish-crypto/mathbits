# MathBits — Autonomous Universal Education Creator workflow

## Product spine

Đích đến: nhập một chủ đề bất kỳ → AI hiểu đúng → tự thiết kế → tự xem lại → tự sửa → xuất MP4 hoàn chỉnh. **M8.11 (`server/src/m811`) là orchestrator duy nhất**; không dựng hệ autonomous song song.

`TOPIC → TopicBrief (RESEARCHING, cổng bằng chứng) → DesignPlan (PLANNING, format A/B/C + storyboard) → M8.10 compose (storyboard directive lái scene count/timing/representation) → M8.9 render → QAReport 100 điểm + repair tối đa 3 vòng → MP4 + cover/caption/provenance`

Defaults:

- Format A `music_only` (đối chứng), B hook board (mặc định viral), C explainer thoại + caption (chủ đề general có nguồn thật). Duration mặc định 90s mọi format (Abigail 2026-12-15), ~15 cảnh ngắn ~6s; duration tường minh vẫn thắng.
- Claim sourced tiếng Anh được bản địa hóa sang tiếng Việt bằng free LLM + validator số liệu/thuật ngữ khóa; không dịch được thì giữ nguyên văn và đánh dấu `unlocalized` trong QA/provenance.
- Chủ đề không kiểm chứng được bị refuse/hỏi lại/sửa tiền đề trung thực; QA dưới 85 hoặc thiếu bằng chứng bắt buộc thì không publishable.
- Đăng bài lên tài khoản người dùng luôn cần đồng ý riêng, kể cả khi auto-publisher sẵn sàng kỹ thuật.

## Nguyên tắc đường mắt (cốt lõi, Abigail 2026-12-15)

Nội dung xoay quanh việc bắt mắt người xem chuyển động nhiều hơn theo cơ chế học thuật — không phải ý tưởng trang trí. Mỗi scene có điểm hút mắt (focal zone/point) đổi vị trí có chủ đích (trái/phải/trên/dưới/trung tâm theo đường Z/vòng cung/chéo), phần tử chính di chuyển dẫn mắt (tia quét, khung thu hẹp, cột tách/gộp, hạt chảy, đa giác kẹp dần), caption karaoke vàng cụm ngắn đặt gần nhưng không che điểm hút. DesignPlan mang `eyePath` từng scene + validator chặn đường mắt tĩnh/cùng một vùng; Visual Frame QA đo tâm chuyển động thật trên MP4 (`eyePath.pathLength>=0.35`, `distinctZones>=3` khi >=3 scene), QAReport issue `EYE_PATH_STATIC` sửa được bằng repair đổi focal/caption anchor rồi re-render. Chuyển động phải gắn ý nghĩa claim, không rung lắc trang trí gây mỏi.

Mẫu xu hướng kiến thức 2026-12-15 đã áp: hook nghịch lý có số + payoff sớm frame đầu (không intro/định nghĩa), anchor badge bất biến góc trên-phải từ milestone verified, biên đạo mắt 3 nhịp số trên → vật chuyển động tâm → caption cụm 2-4 từ dưới có keyword highlight, kết thử thách số cụ thể từ claim verified kéo comment. Đã áp theo quyết định Abigail 2026-12-15: mặc định 90s, nội dung sâu hook/hiểu lầm/cơ chế từng bước/ví dụ/giới hạn/payoff/A-B, hộp công thức lưu bài riêng (cover/caption đã mang payoff; thêm hộp dễ che stage).

Khảo sát TikTok quy mô lớn (997 mục thô, mở sâu 30) đã áp: khung đầu nghịch lý/câu hỏi ngắn dải trên + hình hoàn chỉnh, mắt 3 nhịp câu hỏi trên → hình giữa khoanh/viết dần công thức → đáp án/caption băng vàng highlight dưới, dừng đoán + kết chọn A/B (khoảng trống thách đố 2/30), khung cuối bảng tóm tắt để lưu (lưu/thích 12-21% ở video học tốt), caption tối đa 3 hashtag đúng chủ đề, series P1/P2. Tránh letterbox đăng lại và karaoke một từ giữa che hình. Thời lượng: Abigail quyết mặc định 90s (2026-12-15); 30 chủ đề curated concept_map đã nâng lên 6 cụm cảnh cơ chế orbit_gravity/pressure_phase/wave_medium/body_sense/scale_pairs/material_state.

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
