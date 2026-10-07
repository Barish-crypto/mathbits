# Nâng cấp màn hình tác chiến — 08/10/2026

## Kết quả

Home ưu tiên tối đa 3 điểm đứng, Radar bây giờ/+30/+60, tổng kết ngày và nút ghi nhận nổi. Lời giải thích chuyển vào modal. Onboarding dẫn đến thêm shop, danh bạ thiếu GPS hoặc ghi nhận lần lấy hàng; không tạo dữ liệu giả.

Quick Mode chỉ cần bấm +1 ở shop gần khi GPS đủ mới. Lượt này ghi sự xuất hiện, không coi số kiện mặc định là số kiện thật. Bổ sung số liệu sau qua toast hoặc lịch sử, giữ ID, giờ và GPS. Preset chờ lưu 3/5/10/15 phút, có thể nhập phút chính xác. Nếu không có GPS, biểu mẫu vẫn dùng được.

## Kiến trúc được giữ

React 19, TypeScript, Vinext/Vite, Shadcn, Cloudflare Worker và D1 SQLite. Logic chạy local trên thiết bị. SellerProvider chia sẻ dữ liệu, GPS lấy một lần và cache với các màn hình. Danh bạ, lịch sử, biểu đồ, xuất dữ liệu, ca chạy và báo cáo cũ vẫn hoạt động.

## Database

Migration `drizzle/0004_yielding_wendell_vaughn.sql` thêm vào seller_visits:

- details_recorded mặc định 1: lịch sử cũ giữ ý nghĩa; +1 chưa bổ sung dùng 0.
- gps_accuracy và gps_timestamp nullable.

Thêm hotspot_recommendations và bảng liên kết hotspot_recommendation_sellers. Chỉ lưu tên cụm, điểm, mã seller, thời điểm hiển thị và hết hạn. Khóa duy nhất cụm/khung 30 phút chống nhân đôi. Không lưu GPS tài xế trong lịch sử đề xuất, không lưu dữ liệu khách. Điện thoại liên hệ shop cũ vẫn ở Danh bạ.

Không sửa migration 0000–0003, không xóa hoặc chuyển đổi dữ liệu cũ. Test migration dùng points có GPS, seller_visits, shifts và waits có dữ liệu để đối chiếu trước/sau. Tổng kiện bỏ qua lượt chỉ +1; độ tin cậy/tần suất vẫn tính việc gặp thật. PUT bổ sung chỉ sửa số liệu, giữ seller/giờ/GPS.

## Radar

Giữ nguyên trọng số Seller Score. Đóng băng lịch sử đã biết tại now, tính ActivityPredictionService tại now, now+30m và now+60m rồi đưa qua HotspotService với cùng điểm seller. Không đọc lịch sử tương lai. Dùng cùng clustering 800m, decay và ưu tiên khoảng cách nhẹ. Chỉ hiện cụm có ít nhất 2 seller >=3 lần gặp hoặc một seller confidence >80%.

Trend lấy chênh lệch điểm nguyên hiển thị: >=10 tăng rõ, 4–9 tăng, -3–3 ổn định, -4–-9 giảm, <=-10 giảm rõ. Cảnh báo sớm chỉ dùng từ “có thể”, không đảm bảo có đơn. Cache Radar 5 phút, đổi dữ liệu/GPS thì cập nhật; Seller Score tiếp tục cache theo revision/ngày/slot. Mốc dự báo hiển thị rõ.

## Ghi nhận nhanh và báo cáo

GPS cho +1 phải <=60 giây, sai số <=100m, cách GPS shop <=250m. Client và server cùng kiểm tra. ID cố định chống ghi trùng khi double tap/retry/concurrency. Lượt đã lưu vẫn trả về thành công khi retry, không tạo lại.

Báo cáo xếp seller, cụm GPS điểm lấy hàng và slot theo tổng tiền/tổng phút của những chuyến nhập đủ hai trường, trước xăng, kèm số mẫu. Số tiền sau xăng của ca vẫn lấy từ ca hoàn tất, không cộng tiền visit vào ca lần nữa.

“Hotspot dự đoán đúng nhiều nhất” là đối chiếu có ích: gặp seller thuộc cụm trong 60 phút sau khi thấy đề xuất. Một lượt chỉ khớp một đề xuất, chọn lần hiển thị gần nhất; mỗi đề xuất tối đa một lượt có ích. Đề xuất chưa hết hạn và chưa khớp nằm ở nhóm chờ, không vào mẫu số. Xóa lượt thì kết quả suy ra tự thay đổi. Đánh giá tất cả cửa sổ trước khi lọc 7/30 ngày để tránh tính trùng qua biên kỳ. Không gọi đây là độ chính xác phân đơn SPX; thiếu ghi nhận không chứng minh không có hàng.

## Files thay đổi

| Nhóm | Files |
|---|---|
| Home và navigation | app/page.tsx, app/globals.css, components/tactical-home.tsx |
| Dữ liệu dùng chung và ghi nhanh | components/seller-provider.tsx, components/quick-visit.tsx, components/seller-dashboard.tsx |
| Báo cáo | components/seller-performance-report.tsx, components/shift-journal.tsx, lib/services/StatisticsService.mjs |
| Services | lib/services/RadarService.mjs, lib/services/SellerVisitService.mjs, lib/services/RecommendationService.mjs, lib/services/SellerScoringService.mjs |
| API và validation | app/api/hotspot-recommendations/route.ts, app/api/seller-visits/route.ts, app/api/sellers/route.ts, lib/seller-visits.mjs |
| Database | db/schema.ts, drizzle/0004_yielding_wendell_vaughn.sql, drizzle/meta/0004_snapshot.json, drizzle/meta/_journal.json |
| Tests | tests/radar.test.mjs, tests/quick-visit.test.mjs, tests/recommendations.test.mjs, tests/radar-acceptance.mjs, tests/seller-migration.test.mjs, tests/seller-ui.test.mjs |
| Tài liệu | README.md, ACCEPTANCE.md, RADAR-UPGRADE.md |

## Nghiệm thu

55 unit test; 58 nhóm nghiệm thu API (10 danh bạ, 8 GPS, 15 ca, 14 seller, 11 Radar/Quick). TypeScript noEmit và build Worker đạt. API mới được chạy trên D1 local có migration mới.

UI kiểm tra ở 390×844 và 360×800: không tràn ngang; nút Home, Radar, Quick và navigation >=48px; dialog không tràn ngang. Thêm shop qua UI, lưu GPS TEST qua API, ghi qua UI 2 kiện/chờ 5 phút/2 đơn ghép; bổ sung 45000đ/5km/30 phút giữ nguyên 9 lần gặp. Lịch sử, Score, Home, ba mốc Radar, modal giải thích và báo cáo cập nhật đúng. Shop thử đủ lịch sử hợp thành một cụm, dữ liệu thiếu được giữ là chưa biết.

Dữ liệu TEST của phiên này chỉ ở local và được dọn sau kiểm tra. Không đưa dữ liệu thử lên production. Geolocation helper, độ mới/sai số/khoảng cách có test giả lập; GPS phần cứng/quyền thật trên Samsung A33 chưa được kiểm tra. Mục tiêu thao tác dưới 5 giây phụ thuộc mạng/GPS; không hứa thời gian đáp ứng trên thiết bị chưa thử.
