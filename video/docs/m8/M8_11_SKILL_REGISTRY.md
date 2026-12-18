# M8.11 — Registry skill tích hợp MathBits

Ngày lập: 18/12/2026 · Trạng thái: kiểm kê + map chặng, chưa sửa code pipeline
Đi kèm: `M8_11_SKILL_CONTRACT_MAP.md` (contract TopicBrief/DesignPlan/QAReport)

## Nguyên tắc (kế thừa kế hoạch tích hợp)

1. Skill ở **lớp agent**, sản xuất artifact đưa vào pipeline qua cổng duyệt
   sẵn có. Không nhét skill/dependency vào runtime server (zero-dependency).
2. Mỗi skill map vào **đúng một chặng**; artifact có contract + provenance
   (nguồn, license, chi phí) rõ ràng.
3. **Human approval** ở mọi cổng; skill không tự đăng bài.
4. Bằng chứng mạng xã hội chỉ để chọn chủ đề/hook, **không** thành claim
   toán; claim lên màn hình qua contract `topic-brief.v1`.
5. Registry này là nguồn sự thật duy nhất về skill nào ở đâu, chặng nào,
   trạng thái tích hợp nào. Thêm skill mới = thêm dòng vào đây trước.

Chặng pipeline: **S1** chọn chủ đề → **S2** research → **S3** TopicBrief →
**S4** DesignPlan → **S5** compose/render → **S6** QA → **S7** sau đăng →
**S8** để dành (ngoài pipeline lõi).

Trạng thái: `đã dùng thật` (có artifact trong Phase 1) · `một phần`
(cài/kiểm chứng xong, chưa vào pipeline) · `chưa tích hợp` · `để dành`.

## 1. Skill phía Muse — `~/workspace/custom-skills/` (33 skill)

### Nhóm research ScrapeCreators v1.0.0 (13 skill, cần API key + credit)

Nguồn: ScrapeCreators social-media-research-skills. Key qua Secure Vault,
không ghi vào file/chat. Trần ngân sách người dùng đặt: **100 credit tổng**,
đã ghi nhận 45/100 sau Phase 1 đợt A/B/C (18/12/2026), còn tối đa 55.
Endpoint cấm khi chưa duyệt riêng: audience 26 credit, Google ads chi tiết
25, transcript AI fallback +10.

| Skill | Chặng | Contract vào → ra | Cổng duyệt | Trạng thái |
|---|---|---|---|---|
| trend-discovery | S1 | ngách/kênh → topic ứng viên + bằng chứng trend | duyệt danh sách topic | đã dùng thật (đợt A) |
| outlier-post-finder | S1 | kênh → outlier ratio so mặt bằng kênh | duyệt shortlist | đã dùng thật (đợt A/B) |
| competitor-social-research | S1 | kênh đối thủ → hồ sơ + format thắng | duyệt shortlist | đã dùng thật (đợt B) |
| scrapecreators-api | S2 | truy vấn API → JSON thô + ledger credit | trần credit từng đợt | đã dùng thật (A/B/C) |
| comment-mining | S2 | video → câu hỏi/hiểu lầm/nhu cầu series | vào ResearchBrief | đã dùng thật (đợt C) |
| transcript-intelligence | S2 | video → cấu trúc hook→payoff | vào ResearchBrief | đã dùng thật (đợt C) |
| content-repurposing | S3 | ResearchBrief → biến thể hook/caption | cổng TopicBrief | chưa tích hợp (Phase 2) |
| social-listening-brief | S7 | video đã đăng + analytics → báo cáo vòng lặp | duyệt topic vòng sau | chưa tích hợp (Phase 5) |
| audience-research | S7 | kênh → tệp khán giả (endpoint 26 credit) | duyệt credit riêng | để dành (Phase 5) |
| creator-profile-teardown | S7 | một kênh → positioning/pillar/hook | duyệt topic vòng sau | để dành (Phase 5) |
| ad-library-teardown | S8 | thư viện quảng cáo → teardown messaging | — | để dành (quảng cáo) |
| influencer-prospecting | S8 | ngách → danh sách creator collab | — | để dành (collab) |
| product-demand-research | S8 | tín hiệu nhu cầu → voice-of-customer | — | để dành (sản phẩm) |

### Nhóm sáng tạo/thiết kế (5 skill, không credit)

| Skill | Nguồn/phiên bản | Chặng | Contract vào → ra | Trạng thái |
|---|---|---|---|---|
| nuwa-skill (huashu-nuwa) | alchaincyf/nuwa-skill | S3 | quyết định giọng → persona MathBits (giọng, nhịp, mở/kết) áp vào TopicBrief/hook | chưa tích hợp (Phase 2, chờ chốt giọng) |
| motion-design | LottieFiles v1.0.0 | S4 | DesignPlan → motion token duration/easing/choreography tường minh | chưa tích hợp (Phase 2) |
| cinematic-video-master | tianlaiyinge, V2.4 | S4 | TopicBrief → prompt cover/B-roll/mở đầu (board vẫn hình chính) | chưa tích hợp (Phase 2) |
| openverse | wrapper API công khai tự dựng | S4 | nhu cầu asset → ảnh/audio CC + license + attribution vào provenance | một phần (API kiểm chứng, quota ẩn danh 429 khi thử) |
| last30days | mvanhorn v4.10.0 | S1 | chủ đề → tín hiệu 30 ngày (Reddit/HN/Polymarket/GitHub chạy ngay; X/YouTube/TikTok cần key/phiên) | một phần (chưa setup lần đầu) |

### Nhóm Remotion (14 skill, framework 4.0.550 tại `~/workspace/tools/remotion`)

Nguồn: remotion-dev/skills. Không credit; **license đã kiểm tra 18/12/2026: pilot miễn phí;
sản xuất miễn phí nếu đội ≤3 người, ≥4 người thuộc Automators ~0,01 USD/render
tối thiểu 100 USD/tháng (quy mô đội chưa chốt). Vai trò: sidecar Phase 3,
không thêm dependency vào server.

| Skill | Chặng | Vai trò trong pilot | Trạng thái |
|---|---|---|---|
| remotion-best-practices | S5 | router/quy ước chung | đã dùng pilot + adapter |
| remotion-create | S5 | scaffold package sidecar | đã dùng (sidecar `~/workspace/tools/remotion-pilot`) |
| remotion-markup | S5 | composition algorithm board | đã dùng (BoardComposition tổng quát qua adapter DesignPlan) |
| remotion-interactivity | S5 | cấu trúc layer/timing sửa được trong Studio | chưa tích hợp |
| remotion-elements | S5 | component title/chart/caption có sẵn | chưa tích hợp |
| remotion-captions | S5 | caption hiển thị/animation | chưa tích hợp |
| remotion-multimedia | S5 | audio/video qua Mediabunny | chưa tích hợp |
| remotion-render | S5 | export MP4/still để A/B với FFmpeg | đã dùng (A01/A02/A05, QAReport chính thức 91/100 cả ba) |
| remotion-studio | S5 | preview/duyệt trực quan | chưa tích hợp |
| remotion-docs | S5 | tra cứu tài liệu | chưa tích hợp |
| remotion-license | S5 | kiểm tra điều kiện license trước pilot | đã kiểm tra (xem ghi chú đầu nhóm) |
| remotion-maps | S8 | animation bản đồ, ngoài format hiện tại | để dành |
| remotion-saas | S8 | dựng app Remotion, ngoài phạm vi | để dành |
| remotion-upgrade | S8 | nâng cấp package khi cần | để dành |

### Công cụ kèm theo (không phải skill thuần)

| Công cụ | Vị trí/phiên bản | Chặng | Contract | Trạng thái |
|---|---|---|---|---|
| run-concat + Concat MCP | `~/workspace/tools/concat-app`, v0.2.14, 50 tools MCP headless | S5/S6 | project/clip/captions/export/preview ngoài pipeline | một phần (MCP kiểm chứng, chưa test export thật, GUI không chạy trên máy này) |
| Scrapling | venv Python, 0.5.4 | S2 | fallback cào trang công khai khi API không có | một phần (smoke test xong, chưa dùng thật) |
| librosa | venv Python, 1.0.1 | S5 | nhạc → beat grid cho chuyển cảnh khớp nhịp (Phase 4) | một phần (smoke test xong) |
| Remotion framework | `~/workspace/tools/remotion`, 4.0.550 + React 19 | S5 | sidecar render A/B Phase 3 | đã dùng (sidecar adapter DesignPlan → Remotion + QAReport, ngoài repo) |

## 2. Skill trong repo — `.cursor/skills/` (36 skill)

18 skill video/giáo dục phục vụ pipeline hiện tại; 18 skill gold/trade
phục vụ `trade/` (MT5 XAUUSD), **ngoài phạm vi tích hợp video**, không map
vào chặng M8.11.

Video/giáo dục: algorithm-video-creator, algorithm-animator,
algorithm-researcher, mathematics-visualizer, ai-visualization-engineer,
physics-simulator, 3d-motion-designer, storyboard-architect,
educational-scriptwriter, educational-platform-architect,
interactive-learning-experience-designer, audio-narration-engineer,
video-rendering-engineer, review-video, scientific-accuracy-fact-checker,
universal-qa-engineer, universal-debugger, supreme-ai-orchestrator.

Gold/trade (để ngoài): 17 skill `gold-*` (gồm gold-trading-master-brain)
+ xauusd-technical-analysis.

## 3. Trùng lặp / bổ sung với skill repo

| Skill Muse | Skill repo gần nhất | Quan hệ |
|---|---|---|
| trend/outlier/competitor/comment/transcript | algorithm-researcher | **Bổ sung**: repo nghiên cứu kiến thức thuật toán; skill mới cấp dữ liệu thị trường thật (view/outlier/comment) mà repo không có |
| nuwa-skill | educational-scriptwriter | Bổ sung nếu dùng tạo persona MathBits riêng; trùng nếu chỉ viết kịch bản |
| motion-design | 3d-motion-designer, algorithm-animator | Bổ sung ở tầng token timing/easing cho DesignPlan; repo mạnh hình 3D/animation cơ chế |
| cinematic-video-master | storyboard-architect | Trùng một phần storyboard; chỉ dùng cho cover/B-roll/prompt, không thay storyboard board |
| openverse | — | Bổ sung hoàn toàn: repo chưa có nguồn asset license + attribution |
| remotion-* | video-rendering-engineer, algorithm-animator | Trùng vai renderer: chỉ pilot sidecar A/B, không thay FFmpeg khi chưa thắng rõ |
| librosa | audio-narration-engineer | Bổ sung beat grid; repo lo TTS/nhạc/mix |
| run-concat | video-rendering-engineer, review-video | Trùng một phần edit/export; vai trò phụ trợ preview/caption khi cần |
| social-listening/audience/creator-teardown | review-video, universal-qa-engineer | Bổ sung phản hồi khán giả thật; repo QA nội bộ/chất lượng file |
| last30days | algorithm-researcher | Bổ sung tín hiệu thời sự 30 ngày ngoài TikTok |

Kết luận: không skill Muse nào thay thế skill repo; giá trị nằm ở dữ liệu
thị trường (S1/S2/S7), persona/motion token/asset license (S3/S4) và pilot
renderer (S5). Skill repo giữ vai cơ chế hình, kịch bản giáo dục, QA nội bộ.

## 4. Lộ trình slice tiếp theo (Phase 2 → 5)

### Phase 2 — Persona, hook, motion token, asset (không tốn credit)

- **Slice 2.1 Persona MathBits + biến thể hook** — nuwa-skill +
  content-repurposing. Ra: tài liệu persona + 3 biến thể hook cho mỗi
  TopicBrief đã duyệt, qua validator hook ≤9 từ. Xong khi: persona được
  duyệt và áp nhất quán lên A01/A02/A05. **Cần Abigail chốt giọng**:
  học thuật / nhanh-gọn TikTok / hài hước (đề xuất làm 3 mẫu để chọn).
- **Slice 2.2 Motion token vào DesignPlan** — motion-design. Ra: trường
  token duration/easing tường minh trong artifact phía agent + bảng quy đổi
  cho compose hiện tại, không sửa runtime. Xong khi: DesignPlan A01 có
  token và render thử QA không tụt dưới 92 của A02/A05.
- **Slice 2.3 Asset provenance + Openverse dry-run** — openverse +
  cinematic-video-master. Ra: quy ước trường license/attribution trong
  provenance và 1 cover mẫu có attribution đầy đủ. Xong khi: cover qua
  cổng duyệt, không asset không rõ quyền. Cần quyết định nguồn nhạc đăng
  thật (procedural hiện tại vs track có license).

### Phase 3 — Pilot Remotion sidecar (không credit, có rủi ro license)

- **Slice 3.1 Kiểm tra license + scaffold sidecar** — remotion-license,
  remotion-create. Xong khi: kết luận license bằng văn bản và package
  sidecar render được 1 composition tĩnh. **Cần Abigail chốt**: pilot ngay
  hay chờ Phase 2 ổn định; chấp nhận điều kiện license hay không.
- **Slice 3.2 Board component + A/B golden set** — remotion-markup,
  interactivity, elements, captions, render, studio. Ra: báo cáo A/B
  FFmpeg vs Remotion (chất lượng hình, mượt, thời gian render, dung
  lượng, vòng repair QA) trên A02/A05/A01. Xong khi: quyết định giữ/chuyển
  renderer có số liệu.

### Phase 4 — Âm thanh theo nhịp

- **Slice 4.1 Beat grid librosa** — librosa. Ra: beat grid JSON từ nhạc
  bản thử + điểm chuyển cảnh khớp beat trong DesignPlan. Xong khi: render
  khớp beat, QA audio không lỗi, loudness về mục tiêu −14±1 LUFS (điểm yếu
  5/10 hiện tại). Không tốn credit.
- **Slice 4.2 Đánh giá Concat** — run-concat. Test export thật 1 video,
  quyết định vai trò phụ trợ hay bỏ. Xong khi: có MP4 export thật + so
  sánh thời gian/chất lượng với pipeline.

### Phase 5 — Vòng lặp sau đăng (cần video đã đăng + duyệt credit)

- **Slice 5.1 Báo cáo vòng lặp tuần đầu** — comment-mining,
  social-listening-brief nối analytics DB. Ra: topic vòng sau có căn cứ.
  Chi phí: comment theo lượt, duyệt trần riêng trong 55 credit còn lại.
- **Slice 5.2 Audience/creator teardown định kỳ** — audience-research
  (26 credit/lượt, duyệt riêng), creator-profile-teardown. Chỉ khi có
  câu hỏi cụ thể.

## 5. Ba slice làm ngay được (không tốn credit)

1. **2.2 Motion token** — không cần quyết định, cải thiện trực tiếp A01.
2. **2.1 Persona 3 mẫu giọng** — làm mẫu trước, Abigail chọn sau.
3. **3.1 Kiểm tra license Remotion** — trả lời rủi ro lớn nhất của
   Phase 3 bằng văn bản, chưa cần dựng pilot.

Quyết định cần người dùng chốt: (a) giọng persona, (b) pilot Remotion ngay
hay sau Phase 2 + chấp nhận license, (c) nguồn nhạc/asset khi đăng thật.
