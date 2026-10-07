# Nghiệm thu phiên bản 1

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
