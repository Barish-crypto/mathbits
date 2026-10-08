# Audit Sổ tay Shipper — 08/10/2026

Phạm vi: kiểm chứng và hoàn thiện hệ thống hiện có; giữ dữ liệu, danh bạ, GPS, nhật ký ca, báo cáo và ghi nhận nhanh. Không rewrite. Demo chỉ trong bộ nhớ ở development.

## 1. Những gì đã tồn tại

React 19 + TypeScript, Vinext/Vite; Cloudflare Worker cung cấp API, D1/SQLite + Drizzle lưu dữ liệu. Tính toán chạy local qua các service độc lập. Seller Score, dự đoán hoạt động cùng thứ/gần giờ, cụm GPS 800 m, Radar 0/+30/+60, Confidence và so sánh phiên đo đã có thuật toán thật, không chỉ UI.

Seller behavior dùng sellerId để gom lịch sử; timestamp để suy ra ngày/thứ/giờ Việt Nam và tuổi dữ liệu. dayOfWeek/hour lưu bởi server để phục vụ dữ liệu lịch sử; tính lại từ timestamp tránh tin field giờ do client gửi. GPS shop xác định cụm; GPS tài xế chỉ hỗ trợ khoảng cách. Package/wait/grouping/earning/distance/duration tham gia Score; ActivityProbability học thời điểm xuất hiện, không suy đoán doanh thu từ trường còn trống. Ghi nhận +1 chưa bổ sung số liệu không được coi là một kiện hoặc một lần không ghép.

## 2. Các phần trước audit còn thiếu

Không phát hiện toàn bộ hệ thống nào chỉ có UI. Tuy nhiên, lịch sử đề xuất trước đây chỉ lưu điểm hiện tại và đối chiếu lượt ghé trong 60 phút; chưa lưu dự báo tương lai/confidence hoặc liên kết với phiên đo. Phiên đo đã tính tiền sau xăng/giờ nhưng thiếu đơn/giờ, tiền/km và danh sách lượt seller trong phiên. Chưa có demo clock/debug screen. Đã hoàn thiện các phần này trong phạm vi audit.

## 3. Lỗi và sửa chữa

- Hệ số hỗ trợ dự đoán dùng số visits, có thể bị thổi phồng bởi nhiều đơn cùng ngày. Đổi sang số ngày quan sát độc lập; mỗi ngày cùng thứ vẫn chỉ đóng góp một match lớn nhất.
- Trend xuất hiện cả khi confidence thấp. Chỉ hiển thị trend/cảnh báo tăng khi confidence cụm ≥60%; Home nói “Chưa đủ dữ liệu” khi thấp hơn.
- Màn hình seller có thể giữ ActivityProbability cũ đến hai giờ. Cache tách Score theo revision/ngày/slot và activity theo 5 phút; không tính lại toàn bộ Score mỗi render.
- Khung giờ mạnh có thể lấy từ thứ khác khi không có dữ liệu cùng thứ. Bỏ fallback này; không có dữ liệu cùng thứ thì không dựng khung giờ.
- Ô datetime-local chỉ dùng onChange không cập nhật state trong kiểm tra trình duyệt. Bổ sung onInput cho đồng hồ demo và giờ kết thúc phiên đo; đã kiểm tra đổi 09:00 →14:30 thật sự đổi thứ tự/điểm Radar.
- Đồng hồ SSR dùng Date.now có thể hydration mismatch qua ranh giới phút. Dùng giá trị ban đầu cố định, cập nhật sau mount và placeholder khi tải; đã kiểm tra Home không còn error overlay.
- Nút đo từ đề xuất phải chờ event được lưu, tránh âm thầm tạo phiên đo không liên kết. API kiểm tra event đúng cụm, đã phát hành trước lúc bắt đầu và chưa hết hạn.
- Đổi tiêu đề “Hotspot dự đoán đúng” thành “Hiệu quả đề xuất · lượt ghé seller” để không gọi trùng khớp lịch sử là accuracy phân đơn.

## 4. File thay đổi

Logic: `ActivityPredictionService`, `AnalyticsCache`, `HotspotService`, `RadarService`, `RecommendationService`, `IncomeLearningService`, `SellerVisitService`, `standing-sessions` và `PointEffectivenessService` mới.

API: `app/api/hotspot-recommendations/route.ts`, `app/api/standing-sessions/route.ts`.

UI: Home tactical, seller dashboard/provider/behavior, standing journal, seller performance report; các dependency/lifecycle liên quan trong page/quick-visit. Demo: `lib/dev/audit-demo.mjs`, `components/audit-debug.tsx`, `app/dev/audit/page.tsx`.

Schema/migration: `db/schema.ts`, `drizzle/0006_eminent_nextwave.sql`, snapshot/journal tương ứng. Tests: `tests/audit.test.mjs`, `tests/audit-acceptance.mjs`, cập nhật hai bài migration cũ để kiểm tra đúng các cột/version mục tiêu. `eslint.config.mjs` bỏ thư mục build/runtime sinh tự động; cấu hình diagnostics theo Vinext không dùng React Compiler và các adapter JSON/D1 hiện hữu. Rules of Hooks và exhaustive-deps vẫn kiểm tra; các lifecycle cố ý một lần có giải thích tại dòng. Lint sạch không đồng nghĩa đã chuyển toàn bộ boundary động sang kiểu dữ liệu cụ thể.

## 5. Schema và migration

Append migration 0006, không sửa migration đã phát hành 0000–0005, không xóa/backfill giả dữ liệu cũ:

- `hotspot_recommendations`: thêm nullable `predicted_30`, `predicted_60`, `confidence`. `score` là predictedScore; `created_at` là timestamp; `hotspot_key` là ID cụm ổn định từ seller IDs. Dedupe cùng cụm mỗi 30 phút giữ snapshot lần hiển thị đầu tiên.
- `standing_sessions`: thêm nullable `recommendation_id` tham chiếu event, ON DELETE SET NULL để giữ phiên đo.
- Duration và actual result là phép chiếu xác định từ start/end/income/fuel/orders/km đã lưu, trả qua GET/export cùng `actualResult`; không lưu nhiều bản của cùng phép tính có thể lệch sau khi sửa.
- `sellerVisitIds` đối chiếu lịch sử bền vững theo seller thuộc cụm và timestamp nằm trong phiên. Không tạo bản sao visit: sửa/xóa ghi nhận nhầm sẽ cập nhật kết quả đối chiếu. Không phải nhật ký bất biến của visit bị xóa; không đếm seller ngoài cụm.
- Recommendation outcome lấy liên kết event → session → actualResult, hỗ trợ nhiều lần đo một event. Đây là dữ liệu quan sát cá nhân, chưa phải bằng chứng nhân quả.

Migration được kiểm tra trên SQLite có hàng cũ; trường mới mặc định null. Có test giữ phiên đo khi xóa event. Demo không gọi API hay seed DB production.

## 6. ActivityProbability

Xét lịch sử hợp lệ trong 60 ngày; bỏ lượt tương lai. Với timestamp mục tiêu theo giờ Việt Nam:

1. Chỉ lấy cùng thứ. Với khoảng cách phút vòng 24h `delta`, match = exp(-0.5 × (delta/60)^2). Có thể phân biệt 09/10/14/15 giờ, không chỉ so tổng visits hoặc slot hai giờ.
2. Mỗi ngày lấy match cao nhất. Cơ hội là các ngày cùng thứ từ ngày bắt đầu quan sát đến ngày mục tiêu, tối đa 60 ngày.
3. Trọng số ngày `w = exp(-offsetDays/30)`. `hits = sum(w × match)`, `opportunities = sum(w)`.
4. `estimate = (hits + 0.25)/(opportunities + 1)`; `reliability = min(1, distinctObservedDays/7)`; `probability = clamp(estimate × reliability, 0, 1)`. Dưới 3 visits cap 0.39; dưới 4 visits nhãn “Chưa đủ dữ liệu”.

Đây là chỉ số khả năng hoạt động từ ghi nhận, không xác suất chính xác. Ngày không ghi không chứng minh seller nghỉ; ngày lễ, thời tiết và thời gian tài xế offline chưa được quan sát. Biểu đồ profile vẫn có slot hai giờ để đọc gọn; engine dự đoán dùng phút.

Seller Score giữ sáu trọng số 25/20/15/15/15/10 và decay exp(-ageDays/30); Confidence visit-count 20/40/60/80/100%; AdjustedScore = raw × (0.5 + confidence ×0.5). Reliability theo ngày của prediction là hệ số riêng, không giả vờ số lần gặp là các ngày độc lập.

## 7. Hotspot Score

Gom connected components khi hai shop cách <800 m; chuỗi shop có thể tạo cụm rộng hơn 800 m. Mỗi seller đóng góp `adjustedScore × activityProbability × exp(-ageLastSeenDays/30)`.

`raw = sum(contributions)`; `quality = 100 × (1-exp(-raw/150))`. Cần ít nhất hai seller đủ lịch sử hoặc một seller confidence >80% để đề xuất; cụm chưa đủ điều kiện cap base 39. Điểm cuối `min(100, base × distanceMultiplier)` với <1km:1.10, 1–<3:1.05, 3–5:1, >5–8:0.90, >8:0.75; chưa có GPS:1. Khoảng cách đường thẳng đến shop mốc.

Confidence cụm là trung bình confidence seller, trọng số contribution; không phải confidence interval thống kê. Giải thích hiển thị số seller phù hợp giờ, seller mạnh và gần đây, khung giờ shop mốc.

## 8. Radar

Chuẩn bị duy nhất lịch sử đã biết ở now, giữ Seller Score hiện tại; gọi ActivityPredictionService và HotspotService riêng tại now, now+30 phút và now+60 phút. Không cộng điểm ngẫu nhiên, không đọc lượt tương lai. Cluster ID dựa member IDs giúp đối chiếu đúng cụm giữa các mốc. Cache tối đa 5 phút hoặc đổi dữ liệu/GPS.

Trend dùng chênh lệch điểm làm tròn như số người dùng thấy: ≥10 tăng rõ, 4–9 tăng, -3–3 ổn định, -9–-4 giảm, ≤-10 giảm rõ. Không hiện khi confidence <60%.

## 9. Point Effectiveness

`net = income-fuel`; `net/hour = sum(net)/sum(hours)`; từng phiên `orders/hour = orders/hours`, `net/km = net/km`. Km=0/không nhập → null; đơn=0 là dữ liệu hợp lệ, chưa nhập → null. Bao gồm cả thời gian chờ và đường chạy rỗng đã nằm trong thời gian đo. Không cộng phiên đo vào tổng ca chạy để tránh đếm đôi.

PointEffectivenessService kế thừa phép đối chiếu của IncomeLearningService: chỉ so cụm không trùng seller, cùng thứ, slot hai giờ lúc bắt đầu và nhóm độ dài; chuẩn hóa đối chứng theo phân bố giờ của điểm đang xét. Phải ≥5 mẫu mỗi phía, ≥3 ngày độc lập mỗi phía và ≥60% thời gian có đối chứng mới đưa nhận xét. Chỉ ghi “Quan sát: hiệu quả hơn/thấp hơn/tương đương”.

Test 480.000đ/420 phút =68.571đ/giờ và430.000đ/510 phút =50.588đ/giờ. Không lấy tổng tiền hay trung bình cộng các rate để xếp hiệu suất. Thưởng, loại đơn, thời tiết và cách lựa chọn điểm vẫn có thể gây thiên lệch.

## 10. Test và nghiệm thu

76 unit tests đạt, gồm thứ đúng/sai, giờ đúng/sai, recency, low confidence, trend boundaries, Radar +30/+60 và không leak future, GPS clusters5/3/2, multiplier, cache, net/hour, orders/hour, net/km/null/zero, migration giữ hàng cũ/FK và guard development.

76 nhóm nghiệm thu API đạt: danh bạ10, GPS8, ca chạy15, seller14, radar11, learning11, audit7. Audit chạy luồng thật qua Worker/D1 local: snapshot điểm30/60/confidence → session liên kết → visit trong phiên → kết thúc → actualResult; kiểm tra retry, mã event sai, sửa kết quả, loss/zero/km thiếu, xóa lượt ghi nhầm. Dữ liệu test được dọn theo ID riêng.

Browser: demo NOW/+30/+60 đổi điểm thật; chọn T3 09:00→14:30 đổi cụm dẫn đầu; mở debug xem contributions. Không tràn ngang ở390×844 và360×800. Home dữ liệu thật thiếu GPS vẫn onboarding, không tạo Radar giả. Home có dữ liệu kiểm tra card confidence thấp và ẩn trend. Không kiểm tra GPS vật lý/permission trên Samsung A33; kết quả không thay thế nghiệm thu phần cứng.

## 11. Build

TypeScript noEmit đạt; lint không errors/warnings; production build đạt. Worker production local: `/`200, `/api/standing-sessions`200, `/dev/audit`404. Demo/debug có guard server NODE_ENV; production user không truy cập được. Không đổi audience private của Site.
