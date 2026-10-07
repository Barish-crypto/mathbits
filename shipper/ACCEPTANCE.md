# Nghiệm thu phiên bản 1

## Học seller và đo điểm đứng — 08/10/2026

65 unit test, 69 nhóm API, TypeScript noEmit và build Worker đạt. Hồ sơ thứ/giờ và dự báo theo ngày dùng số ngày hỗ trợ riêng biệt; so thu nhập sau xăng có đối chứng cùng thứ/giờ/độ dài, coverage và ngưỡng mẫu. Migration 0005 chỉ thêm nhật ký lần thử, test bảo toàn dữ liệu cũ.

Mobile 390×844/360×800 không tràn ngang. Luồng bắt đầu → đổi tab → kết thúc → nhập tiền/xăng → D1 → báo cáo đạt; một mẫu không được kết luận tăng thu nhập. Fixture mới chỉ ở local, đã dọn. Chi tiết files/thuật toán/giới hạn: [SELLER-LEARNING.md](SELLER-LEARNING.md).

## Nâng cấp màn hình tác chiến — 08/10/2026

- 55 unit test và 58 nhóm nghiệm thu API đạt: giữ dữ liệu cũ, Quick Mode/GPS gần và mới, chống trùng, bổ sung giữ ID/thời gian/GPS, Radar 0/30/60, clustering, confidence, lịch sử đề xuất và privacy.
- TypeScript noEmit và build Cloudflare Worker đạt.
- Mobile 390×844 và 360×800: không tràn ngang, nút Home/Quick/Radar/navigation >=48px. Luồng UI thêm seller, ghi 2 kiện/chờ 5 phút/2 đơn ghép, bổ sung 45000đ/5km/30 phút; giữ nguyên 9 lượt và cập nhật lịch sử, Score, Home, Radar, báo cáo.
- Migration 0004 giữ points có GPS, seller_visits, shifts, waits đã có dữ liệu; thêm metadata và bảng lịch sử đề xuất.
- Fixtures mới chỉ ở local, đã dọn. GPS phần cứng/quyền trên Samsung A33 chưa kiểm tra; Geolocation và điều kiện proximity/freshness có test giả lập.
- Chi tiết files, database, thuật toán và giới hạn: [RADAR-UPGRADE.md](RADAR-UPGRADE.md).

Ngày: 07/10/2026.

- 6 test tự động đạt: xác thực dữ liệu, tìm kiếm không dấu và bộ lọc, kiểm tra tệp sao lưu, liên kết gọi/chỉ đường, fallback ngoại tuyến, manifest và biểu tượng PWA.
- 10 nhóm nghiệm thu API cục bộ đạt: thêm, đọc dữ liệu đã lưu, sửa, dữ liệu sai, Origin sai, tệp chứa điểm sai, nhập nhiều điểm, sửa điểm không tồn tại, xóa và tài nguyên PWA.
- Kiểm tra kiểu TypeScript đạt.
- Build Cloudflare Workers đạt.
- Giao diện: đã tạo điểm qua biểu mẫu, xác nhận tên/địa chỉ/ghi chú và liên kết gọi/chỉ đường xuất hiện; bố cục 390 × 844 không bị tràn ngang ở luồng danh bạ.
- Tích hợp WebMCP là tiện ích bổ sung: đã thấy đăng ký đúng schema, nhưng gọi thử bị hệ thống xét duyệt từ chối do dịch vụ xét duyệt quá tải. Chưa nghiệm thu tích hợp này.
- Cài PWA lên thiết bị thật và thử mất sóng thực tế cần kiểm tra thêm trên điện thoại của người dùng; logic fallback đã có test tự động đạt.

Dữ liệu thử được lưu trong cơ sở dữ liệu cục bộ, không đưa lên dữ liệu sản xuất.

## Phiên bản GPS

- 14 test tự động đạt, gồm lấy GPS chính xác, lỗi quyền/hết thời gian chờ/không có định vị, kiểm tra biên tọa độ, chỉ đường bằng GPS, sao lưu và chỉ đường trong trang ngoại tuyến.
- 10 nhóm nghiệm thu cũ và 8 nhóm nghiệm thu GPS đạt trên cơ sở dữ liệu cục bộ.
- TypeScript và build được kiểm tra trước khi triển khai.
- Đã xác nhận biểu mẫu hiển thị nút GPS và hướng dẫn chỉ lấy vị trí khi đứng tại shop.
- Migration bổ sung hai cột nullable, giữ nguyên điểm cũ. Sao lưu cũ vẫn nhập được.
- Test thiết bị dùng vị trí giả lập qua API Geolocation chuẩn. Chưa kiểm tra độ chính xác GPS phần cứng hoặc cấp quyền thực tế trên điện thoại của Sinh.
- Kiểm tra hồi quy nền biểu mẫu/menu: test tái hiện thiếu CSS nền trên build cũ; sau khi ánh xạ theme, test build và kiểm tra giao diện đạt.
## Phiên bản nhật ký ca

- 9 test mới kiểm tra phép tính 400–500k/12 giờ/100k xăng, bình quân theo tổng giờ, trường hợp lỗ/0 km/0 thu nhập, xác thực giờ/km/tiền/đơn, múi giờ Việt Nam, nhóm khu vực và chờ quán trùng tên.
- 15 nhóm nghiệm thu API mới đạt: ca duy nhất, bắt đầu đồng thời, lưu/đọc, ghi chờ, dữ liệu sai, kết thúc, sửa, giữ tên shop khi xóa shop, xóa ca kéo theo chờ và giữ nguyên danh bạ.
- Giao diện đã chạy đầy đủ: bắt đầu ca 08:00, ghi 15 phút chờ, kết thúc 20:00 với 400000đ thu nhập/100000đ xăng/200 km/25 đơn. Báo cáo hiển thị 300000đ sau xăng và 25000đ/giờ.
- Đã sửa và nghiệm thu điều khiển datetime-local giữ đúng giờ người dùng nhập trước khi lưu.
- Báo cáo 390 × 844 hiển thị hai cột chỉ số, bảng có vùng cuộn riêng, không tràn ngang toàn trang.
- Migration mới chỉ thêm bảng shifts/waits và chỉ mục. Migrations cũ giữ nguyên.
- Dữ liệu test chỉ nằm trong cơ sở dữ liệu cục bộ; không đưa lên dữ liệu sản xuất.

## Phiên bản Seller Score / Smart Hotspot

- Giữ kiến trúc React/Vinext và D1 SQLite. Migration 0003 chỉ thêm seller_visits/index; test SQLite áp dụng trên database có danh bạ, ca, chờ xác nhận mọi dòng cũ giữ nguyên, FK/cascade hoạt động.
- 41 test tự động đạt: bộ cũ và scoring, frequency theo ngày, confidence, decay, percentile cá nhân/đồng hạng, thiếu dữ liệu, weekday/giờ Việt Nam, activity, khung nổi bật, clustering, khoảng cách, cache, thống kê ngày, validation/privacy và migration.
- 47 nhóm nghiệm thu API đạt: 10 danh bạ + 8 GPS + 15 ca + 14 seller. Có kiểm tra retry/concurrency không tăng lượt trùng, null khác 0, sửa shop giữ lịch sử, xóa lượt cập nhật tổng, origin và dữ liệu khách bị từ chối, bảo toàn dữ liệu cũ.
- TypeScript và build Worker đạt trước triển khai. Theme modal/dropdown vẫn đạt.
- UI local: 2 shop thử gần nhau thành một hotspot; mở lý do và shop bên trong; chi tiết có tổng, confidence và các biểu đồ 7/30 ngày. Tìm seller lọc đúng.
- UI lưu một chuyến 3 kiện, chờ 3 phút, 2 đơn ghép, 45000đ, 5 km, 30 phút, Hải Châu, đơn xấu; database ghi đúng toàn bộ và tăng tổng lên 17 lượt/83 kiện/35 phút/1 đơn xấu.
- UI lưu lần gặp đầu chỉ với số kiện mặc định, mọi trường tùy chọn trống: lưu thành công, confidence tăng ngay từ 0% lên 20%, hiện Chưa đủ dữ liệu. Clock được cập nhật khi có dữ liệu mới để visit vừa lưu không bị xem là tương lai đến slot tiếp theo.
- Trung bình có trọng số được tính với giá trị mốc để các giá trị bằng đúng ngưỡng 5 kiện/3 phút giữ nguyên. Percentile đồng hạng có tolerance; hai lỗi số thực đều có test chống hồi quy.
- Viewport 390×844: trang không tràn ngang; biểu mẫu có scrollWidth bằng clientWidth 356px, nền opaque và opacity 1. Năm tab vẫn dùng được.
- Tổng tiền/km/giờ/đơn/sau xăng lấy từ ca đã kết thúc, dữ liệu chuyến hiển thị riêng có số mẫu, tránh cộng trùng. Khu giao không bị dùng để đặt tên nơi chờ.
- Dữ liệu và ảnh nghiệm thu chỉ ở local, fixture mới được dọn; không đưa dữ liệu thử lên sản xuất. GPS phần cứng/quyền thật trên điện thoại của Sinh chưa kiểm tra; test Geolocation giả lập và luồng lỗi đã đạt. WebMCP bổ sung giữ nguyên trạng thái nghiệm thu đã nêu ở bản trước.
