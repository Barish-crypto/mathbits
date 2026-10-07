# Học seller và đo hiệu quả điểm đứng

## Dùng trên app

1. Mở Seller → chọn shop → “App học gì về seller này?” để xem thứ và khung 2 giờ thường gặp, số ngày hỗ trợ, dự báo theo ngày cụ thể trong 7 ngày tính cả hôm nay.
2. Ở Điểm đứng, chọn “Bắt đầu đo một điểm” hoặc mở hotspot → “Thử điểm này”. Có thể đo cụm có GPS chưa đủ lịch sử dự báo; không tự nâng cụm yếu thành đề xuất cao.
3. Bắt đầu trước khi di chuyển tới điểm. Kết thúc sau chuyến cuối thuộc lần thử. Nhập thu nhập và xăng của lần thử, không gồm tiền thu hộ. Đồng hồ tính toàn bộ thời gian, gồm đường tới điểm, chờ và chạy rỗng. Xăng ước tính làm kết quả là ước tính.
4. Xem Báo cáo → “Điểm đứng có giúp kiếm tốt hơn?”. Có thể sửa kết quả, xóa lần thử sai hoặc xuất toàn bộ nhật ký JSON. Chỉ thao tác khi đã dừng xe.

## Học hành vi và dự báo

SellerBehaviorService dùng lịch sử đã biết trong 60 ngày. Nhóm theo thứ Việt Nam và slot 2 giờ trên cả 24 giờ; mỗi ô chỉ tính tối đa một trọng số trên mỗi ngày. Trọng số exp(-ageDays/30) ưu tiên ngày gần đây; nhiều đơn cùng ngày không giả thành nhiều ngày hỗ trợ. Trạng thái lịch sử theo số ngày riêng biệt: <5 ít lịch sử, 5–9 đang học ổn định, >=10 nhiều lịch sử; đây không phải độ tin cậy thống kê.

Dự báo chọn khung từng xuất hiện cho đúng thứ/ngày sắp tới, dùng lại ActivityPredictionService. Hôm nay dùng giờ hiện tại nếu tâm slot đã qua nhưng slot chưa hết; ngày tương lai dùng tâm slot. Không dùng lượt tương lai để học. Số ngày hỗ trợ được đếm lại tại mốc tương lai, bỏ các lượt sẽ quá hạn 60 ngày. <3 ngày hỗ trợ trong ô hoặc Activity chưa đủ dữ liệu thì hiện “Chưa đủ dữ liệu theo thứ/giờ”. Không giả định lịch lễ, ngày lương hoặc thuật toán Shopee/SPX.

Giữ nguyên Seller Score, Radar và clustering. Hồ sơ cache theo dữ liệu/mốc 5 phút. Home có thể hiện kết quả lần thử cùng thứ/giờ trong 60 ngày nếu cụm có dữ liệu; không thay điểm lịch sử bằng số tiền của một mẫu đơn lẻ.

## So sánh thu nhập

Mỗi lần thử hoàn tất có net = income - fuel và rate = net / toàn bộ giờ. Không chỉ lấy thời gian đang giao đơn. Giá trị 0 hợp lệ, thiếu xăng/tiền thì chưa hoàn tất; kết quả lỗ vẫn hiển thị. Loại bản ghi tương lai, đang chạy, duration ngoài 1 phút–24 giờ hoặc không đủ dữ liệu.

Đối chứng là những lần thử điểm khác cùng thứ, cùng slot 2 giờ bắt đầu và nhóm độ dài (<1h, 1–2h, >2–4h, >4h). Không coi các cụm có seller trùng nhau là hai điểm độc lập khi thành viên cụm thay đổi. Snapshot mã seller được giữ kể cả khi shop bị xóa.

Trong mỗi khung, baseline là tổng tiền sau xăng / tổng giờ của điểm khác. Chuẩn hóa baseline theo phân bổ giờ đã thử tại điểm đang xét: tổng(baseline khung × giờ của điểm đang xét trong khung) / tổng giờ có đối chứng. Điều này tránh so hai điểm có phân bố giờ khác nhau bằng trung bình tổng đơn giản. Delta chỉ dùng phần giờ có đối chứng; headline tiền/giờ vẫn ghi kết quả toàn bộ, coverage hiện rõ. Không tính phần trăm nếu baseline <=0; gần bằng nhau trong sai số số thực coi là tương đương.

Chỉ nhận xét “Quan sát: hiệu quả hơn/thấp hơn/tương đương” khi có >=5 mẫu mỗi phía, >=3 ngày riêng biệt mỗi phía và >=60% thời gian của điểm có đối chứng. Đây là ngưỡng hỗ trợ thực dụng, không phải kiểm định ý nghĩa thống kê hoặc chứng minh nguyên nhân. Thưởng, thời tiết, loại đơn, lựa chọn điểm và cách ước tính xăng có thể ảnh hưởng. Khuyến khích thử luân phiên các điểm vào thời điểm tương tự. Chưa đủ mẫu thì vẫn xem số liệu nhưng không kết luận tăng thu nhập.

Các bộ lọc 7/30/tất cả dùng ngày Việt Nam và cùng bộ lọc báo cáo hiện có. Không cộng tiền lần thử vào tổng ca hay tiền chuyến, tránh đếm đôi. “Ghé seller sau đề xuất” vẫn là chỉ báo riêng, không được coi là tăng thu nhập.

## Database/API và files

Migration `drizzle/0005_wide_ultimatum.sql` chỉ thêm standing_sessions, index theo thứ/slot/thời gian và khóa unique cho tối đa một lần thử đang chạy. Giữ nguyên points, seller_visits, shifts, waits, hotspot_recommendations và các liên kết cũ. Có test đối chiếu dữ liệu trước/sau.

Snapshot gồm ID, tên cụm, mã seller, thời điểm bắt đầu/kết thúc, thứ/slot, thu nhập, xăng, km/số đơn tùy chọn. Không lưu GPS tài xế hoặc thông tin khách. POST có ID client để retry/concurrency không ghi đôi; replay kiểm tra trước độ mới. PUT sửa kết quả, giữ giờ bắt đầu và cụm. GET lấy từ D1 bền vững, DELETE chỉ xóa đúng lần thử. Các thao tác ghi có origin guard, giới hạn payload và danh sách trường.

Files mới: lib/services/SellerBehaviorService.mjs, lib/services/IncomeLearningService.mjs, lib/standing-sessions.mjs, app/api/standing-sessions/route.ts, components/seller-behavior.tsx, components/standing-journal.tsx, drizzle/0005_wide_ultimatum.sql, drizzle/meta/0005_snapshot.json, tests/learning.test.mjs, tests/learning-migration.test.mjs, tests/learning-acceptance.mjs, SELLER-LEARNING.md.

Files sửa: db/schema.ts, drizzle/meta/_journal.json, app/page.tsx, app/globals.css, components/seller-provider.tsx, components/seller-dashboard.tsx, components/tactical-home.tsx, components/seller-performance-report.tsx, tests/radar-acceptance.mjs, README.md, ACCEPTANCE.md. Test Radar được sửa để cụm thử có thể liên thông với seller sẵn có gần đó thay vì giả định fixture luôn đứng riêng.

## Nghiệm thu

65 unit test và 69 nhóm API (58 bộ cũ + 11 learning) đạt; TypeScript noEmit và build Worker đạt. Test gồm ngày/thứ/slot, ưu tiên dữ liệu mới, dedupe ngày, forecast không nhìn trước, loại lịch sử quá hạn ở mốc tương lai, baseline chuẩn hóa theo khung, độ dài khác nhau, thiếu dữ liệu, mẫu lặp cùng ngày, lỗ/zero, coverage, cụm trùng seller, concurrency/retry/corrections, privacy và migration an toàn.

UI local 390×844 và 360×800: xem hồ sơ học seller và dự báo theo ngày; bắt đầu lần thử, đổi tab, kết thúc sau 132,653 giây, nhập 5000đ thu nhập/1000đ xăng/2km/1 đơn. D1 lưu completed với net 4000đ. Báo cáo hiện một mẫu, chưa có đối chứng và “Chưa đủ mẫu so sánh”, không kết luận kiếm tốt hơn. Không tràn ngang; nút modal đo đạt 48px. Fixture của phiên chỉ ở local, đã dọn; không đưa dữ liệu thử vào production. GPS phần cứng trên A33 vẫn cần người dùng thử như đã nêu ở phiên trước.
