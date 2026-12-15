# GHI Topic Package → MathBits TopicBrief

Cầu nối Thảo (hệ nghiên cứu GHI) → Barish/MathBits: Thảo xuất **một gói
chủ đề máy-đọc-được** (`ghi-topic-package.v1`), MathBits validate fail-loud
rồi map thẳng vào contract `TopicBrief` (`topic-brief.v1`) ở trạng thái
RESEARCHING của M8.11 — orchestrator duy nhất, không pipeline song song.

Code: `server/src/m811/ghiTopicAdapter.ts`
(`validateGhiTopicPackage` / `parseGhiTopicPackage` /
`adaptGhiPackageToTopicBrief`), test `ghiTopicAdapter.test.ts`.
Wiring CREATE: `createOptions.ts` (defaults từ gói), `autonomousCreator.ts`
(validate trước khi tạo job/trừ credit, RESEARCHING dùng adapter),
`m69/routes/experienceCreatorRoutes.ts` (nhận `ghiPackage` trong body).

## Cách gửi

```http
POST /api/v1/autonomous-creator/create
Content-Type: application/json
Idempotency-Key: <key duy nhất cho request>
```

Body tối thiểu: `{ "ghiPackage": { ...gói... } }` — `topic`,
`language`, `durationTargetSec`, `sceneCount` lấy mặc định từ gói khi
caller không set tường minh; caller set tường minh vẫn thắng. Nếu gửi cả
`topic` tường minh thì phải trùng topic trong gói (khác = chặn
`GHI_PACKAGE_INVALID`, chống bait-switch bằng chứng). Gói sai bị chặn
trước khi tạo job/trừ credit, API trả `VALIDATION_ERROR` với mã
`GHI_PACKAGE_INVALID: ...` liệt kê mọi lỗi.

Đăng bài lên tài khoản của Abigail luôn cần Abigail duyệt riêng — adapter
chỉ tạo job/MP4 + provenance, không tự đăng.

## Schema `ghi-topic-package.v1`

| Trường | Luật |
|---|---|
| `schemaVersion` | đúng `"ghi-topic-package.v1"` |
| `packageId` | không trống, ổn định theo nội dung gói |
| `topic` | không trống, ≤200 ký tự |
| `language` | `"vi"` hoặc `"en"` |
| `domain` / `subdomain?` / `intent?` | domain không trống; intent thuộc TopicBriefIntent |
| `coreIdea`, `learningObjective`, `hook`, `payoff` | không trống |
| `visualMechanism` | cơ chế hình ảnh gắn với claim, không trang trí |
| `eyePath` | mảng điểm hút mắt theo thứ tự cảnh/nhịp (nguyên tắc đường mắt là lõi) |
| `durationTargetSec?` / `sceneCount?` | 8..120s / 1..24 cảnh, ≥1.5s mỗi cảnh |
| `dataVintage` | vintage chuẩn của chuỗi số liệu trong gói |
| `claims` | 1..8, id duy nhất (xem dưới) |
| `sources` | ≥1, id duy nhất (xem dưới) |
| `falsifiers` | ≥1, mỗi cái có `statement/metric/threshold/horizon` |
| `limitations?`, `misconceptions?`, `counterevidence?`, `excludedConcepts?` | giữ nguyên vào TopicBrief (ambiguity non-blocking + warnings), không nuốt mất |

### Claim

`{ id, text, kind, topicBriefKind, confidence, sourceIds, mustShowOnScreen?, numeric?, mixedVintageReason? }`

- `kind`: `fact | inference | hypothesis | counterevidence`.
- `topicBriefKind`: `definition | mechanism | quantity | causal | historical | comparison`.
- `confidence` trong [0,1]; confidence cuối tính lại từ chất lượng
  nguồn/kind — inference không bị nâng thành fact cứng,
  hypothesis/counterevidence không làm xương sống/`mustShowOnScreen`.
- `fact` bắt buộc có nguồn primary/secondary; `sourceIds` phải tồn tại.
- Ít nhất một claim fact có nguồn làm xương sống.

### Source

`{ id, title, publisher, url, accessedAt, vintage, kind, year? }` —
`kind` là `primary | secondary`, `url` phải là https không khoảng trắng
(chuẩn hóa URL có dấu cách thành `%20` trước khi gửi).

### Luật vintage (quan trọng)

Claim số liệu (text có chữ số, hoặc `numeric: true`) dùng nguồn có
`vintage` khác `dataVintage` của gói sẽ bị **chặn**, trừ khi khai báo rõ
`mixedVintageReason` ở claim hoặc ở gói (vd chuỗi cũ chỉ minh họa một
quý, số liệu phụ ngoài chuỗi chính). Trộn vintage lặng lẽ — lỗi đã gặp
ở gói COFER gốc (56,77% brief cũ vs 56,52% chuỗi đã sửa) — không qua
được adapter. Trộn có khai báo thì qua kèm warning `GHI_PACKAGE: ...`.

### Falsifier

Mỗi falsifier phải đo được: `metric` + `threshold` + `horizon`. Falsifier
được ghi vào warnings/provenance của job để đối chiếu khi có dữ liệu mới;
luận điểm không có falsifier thì không phải gói GHI.

## Kết quả map

- TopicBrief `coverage.mode = "sourced_research"`,
  `downgrade = "explainer_only"` (Format C), gate `downgraded_proceed`
  khi gói đạt chuẩn.
- Fact/inference có nguồn → claim `sourced`, `evidenceRef` truy tới
  provenance gồm URL + vintage từng nguồn và entry `ghi:<packageId>`.
- Chủ đề bẫy (dự đoán thị trường, chẩn đoán y tế cá nhân, tiền đề sai…)
  vẫn bị chặn/hỏi lại như thường — gói GHI không lách evidence gate.
- Idempotency fingerprint gồm hash nội dung gói; retry giữ nguyên
  `requestOptions` nên gói không rơi mất.

## Ví dụ đầy đủ: gói COFER đã kiểm tra (dùng được ngay)

Payload dưới đây gửi thẳng vào CREATE được (topic 137 ký tự, 90s/15
cảnh, tiếng Việt). Số liệu nói khoảng 0,8–0,9 điểm phần trăm/năm trong
giai đoạn 2024Q1–2026Q2 — không phải hằng số dài hạn.

```json
{
  "ghiPackage": {
    "schemaVersion": "ghi-topic-package.v1",
    "packageId": "ghi-cofer-usd-erosion-2026q2",
    "topic": "Vì sao đô la vẫn chiếm 56,7% dự trữ ngoại hối toàn cầu nhưng đang mòn khoảng 0,8–0,9 điểm phần trăm mỗi năm khi loại bỏ biến động tỷ giá?",
    "language": "vi",
    "domain": "economics",
    "subdomain": "international_reserves",
    "intent": "number_story",
    "coreIdea": "Khóa mạng lưới giữ đô la ở mức đa số dự trữ, trong khi xói mòn chủ động chậm làm tỷ trọng giảm dần sau khi loại bỏ định giá tỷ giá.",
    "learningObjective": "Người xem phân biệt được biến động tỷ trọng dự trữ do định giá tỷ giá với xói mòn chủ động, và biết falsifier của luận điểm mòn chậm.",
    "hook": "100 đồng dự trữ toàn cầu, 57 đồng là đô la — nhưng ngôi vương đang mòn.",
    "payoff": "Đô la chưa mất ngôi, nhưng sau khi bóc lớp tỷ giá nó mòn khoảng 0,8–0,9 điểm phần trăm mỗi năm trong 2024Q1–2026Q2.",
    "visualMechanism": "Cân hai lớp: lớp định giá tỷ giá làm kim nhảy mạnh từng quý, lớp nắm giữ thật chỉ trượt chậm; hai đường headline/hằng tỷ giá tách nhau trên biểu đồ.",
    "eyePath": [
      "con số 56,7% lớn ở trên",
      "euro 20,6% ở dưới để thấy khoảng cách",
      "đường headline rơi mạnh 2025Q2",
      "bóc lớp tỷ giá 92% sang phải",
      "đường hằng tỷ giá 58,62 xuống 56,52 chạy chéo xuống",
      "ổ khóa mạng lưới ở tâm",
      "falsifier hai chiều ở dưới"
    ],
    "durationTargetSec": 90,
    "sceneCount": 15,
    "dataVintage": "cofer-2026q2-revised-2026-09-30",
    "claims": [
      {
        "id": "c1_usd_share_2026q2",
        "text": "Đô la chiếm 56,70% dự trữ ngoại hối toàn cầu ở 2026Q2, giảm từ 57,18% ở 2026Q1; euro chiếm 20,60%.",
        "kind": "fact",
        "topicBriefKind": "quantity",
        "confidence": 0.95,
        "sourceIds": [
          "imf_cofer_2026q2"
        ],
        "mustShowOnScreen": true
      },
      {
        "id": "c2_fx_valuation_2025q2",
        "text": "Ở 2025Q2 tỷ trọng đô la giảm 57,79% xuống 56,32% nhưng nếu tỷ giá không đổi chỉ giảm 0,12 điểm phần trăm, tức tỷ giá giải thích khoảng 92% cú giảm quý đó.",
        "kind": "fact",
        "topicBriefKind": "quantity",
        "confidence": 0.9,
        "sourceIds": [
          "imf_cofer_2025q2"
        ],
        "mixedVintageReason": "Chuỗi allocated cũ chỉ minh họa hiệu ứng định giá của riêng quý 2025Q2, không trộn vào chuỗi headline đã sửa 2026Q2."
      },
      {
        "id": "c3_constant_fx_erosion",
        "text": "Ở hằng tỷ giá, tỷ trọng đô la giảm 58,62% ở 2024Q1 xuống 56,52% ở 2026Q2, tương đương khoảng 0,8–0,9 điểm phần trăm mỗi năm trong giai đoạn này.",
        "kind": "inference",
        "topicBriefKind": "quantity",
        "confidence": 0.8,
        "sourceIds": [
          "balance_of_power_constant_fx"
        ],
        "mustShowOnScreen": true
      },
      {
        "id": "c4_network_lockin_level",
        "text": "Khóa mạng lưới giải thích mức còn cao của đô la: vẫn hơn một nửa dự trữ và gấp khoảng 2,75 lần euro.",
        "kind": "inference",
        "topicBriefKind": "mechanism",
        "confidence": 0.75,
        "sourceIds": [
          "imf_cofer_2026q2"
        ]
      },
      {
        "id": "c5_gold_diversification",
        "text": "Ngân hàng trung ương mua ròng 863,3 tấn vàng năm 2025 sau 1.092,4 tấn năm 2024, gợi ý đa dạng hóa chậm; vàng nằm ngoài COFER nên không tự chứng minh tỷ trọng đô la giảm vì vàng.",
        "kind": "inference",
        "topicBriefKind": "causal",
        "confidence": 0.7,
        "sourceIds": [
          "wgc_central_bank_gold_2025"
        ],
        "mixedVintageReason": "Số mua vàng WGC theo năm 2024–2025 là bằng chứng phụ ngoài COFER, không trộn vào chuỗi tỷ trọng COFER 2026Q2."
      },
      {
        "id": "c6_counterevidence",
        "text": "Tỷ trọng hằng tỷ giá từng quay lên trong 2024Q4–2025Q2 và tốc độ mòn nhạy điểm đầu-cuối, nên 0,8–0,9 điểm/năm không phải hằng số dài hạn.",
        "kind": "counterevidence",
        "topicBriefKind": "comparison",
        "confidence": 0.8,
        "sourceIds": [
          "balance_of_power_constant_fx"
        ]
      }
    ],
    "sources": [
      {
        "id": "imf_cofer_2026q2",
        "title": "IMF Data Brief: Currency Composition of Official Foreign Exchange Reserves, 2026Q2",
        "publisher": "IMF",
        "url": "https://data.imf.org/en/news/imf-data-brief-september-30",
        "accessedAt": "2026-12-15",
        "vintage": "cofer-2026q2-revised-2026-09-30",
        "kind": "primary",
        "year": 2026
      },
      {
        "id": "imf_cofer_2025q2",
        "title": "IMF Data Brief: Currency Composition of Official Foreign Exchange Reserves, 2025Q2",
        "publisher": "IMF",
        "url": "https://data.imf.org/en/news/october%201%202025%20cofer",
        "accessedAt": "2026-12-15",
        "vintage": "cofer-2025q2-allocated-2025-10-01",
        "kind": "primary",
        "year": 2025
      },
      {
        "id": "balance_of_power_constant_fx",
        "title": "The dollar's share of reserves, with exchange rates held constant (IMF COFER + BIS calculations)",
        "publisher": "Balance of Power",
        "url": "https://balanceofpower.lwilsesamson.com/cycle/dollar-reserve-share-constant-rates",
        "accessedAt": "2026-12-15",
        "vintage": "cofer-2026q2-revised-2026-09-30",
        "kind": "secondary",
        "year": 2026
      },
      {
        "id": "wgc_central_bank_gold_2025",
        "title": "Gold Demand Trends Full Year 2025: Central banks",
        "publisher": "World Gold Council",
        "url": "https://www.gold.org/goldhub/research/gold-demand-trends/gold-demand-trends-full-year-2025/central-banks",
        "accessedAt": "2026-12-15",
        "vintage": "wgc-gdt-fy2025",
        "kind": "primary",
        "year": 2026
      }
    ],
    "falsifiers": [
      {
        "id": "f1_erosion_stops",
        "statement": "Xói mòn chậm bị bác bỏ theo hướng dừng mòn nếu tỷ trọng hằng tỷ giá quay lên trên 58% và giữ ít nhất 4 quý.",
        "metric": "COFER USD share at constant exchange rates",
        "threshold": ">58% sustained 4 quarters",
        "horizon": "mỗi quý COFER mới"
      },
      {
        "id": "f2_fast_flip",
        "statement": "Xói mòn chậm bị bác bỏ theo hướng lật nhanh nếu tỷ trọng hằng tỷ giá giảm hơn 2 điểm phần trăm mỗi năm trong 2 năm liên tiếp.",
        "metric": "COFER USD share at constant exchange rates, annual change",
        "threshold": "<-2pp/year for 2 consecutive years",
        "horizon": "2 năm liên tiếp"
      }
    ],
    "limitations": [
      "Chuỗi hằng tỷ giá là tính toán thứ cấp từ COFER+BIS; IMF không công bố chuỗi hằng tỷ giá chính thức.",
      "Khoảng 10–11% dự trữ được IMF suy đoán cấu thành tiền tệ từ phương pháp 2025Q3.",
      "Tốc độ 0,8–0,9 điểm/năm nhạy điểm đầu-cuối của giai đoạn 2024Q1–2026Q2, không phải hằng số dài hạn."
    ],
    "misconceptions": [
      "Tỷ trọng đô la giảm một quý mạnh nghĩa là ngân hàng trung ương bán tháo đô la — phần lớn có thể chỉ là định giá tỷ giá.",
      "Đô la mòn chậm nghĩa là sắp mất ngôi — mức 56,7% vẫn là đa số tuyệt đối."
    ],
    "counterevidence": [
      "Tỷ trọng hằng tỷ giá quay lên 56,94% ở 2024Q4 lên 57,41% ở 2025Q2 trước khi giảm tiếp."
    ],
    "excludedConcepts": [
      "dự đoán giá vàng",
      "khuyến nghị đầu tư",
      "phi đô la hóa hoàn toàn"
    ]
  },
  "durationTargetSec": 90,
  "language": "vi"
}
```
