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
