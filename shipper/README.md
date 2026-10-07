# Sổ tay Shipper

Website cá nhân cho Sinh lưu shop và điểm giao nhận thuộc ShopeeFood, SPX, Shopee, Delivery hoặc dịch vụ khác.

## Chức năng

- Thêm, sửa, xóa điểm; lưu tên, địa chỉ, điện thoại và ghi chú.
- Tìm kiếm không dấu, lọc dịch vụ, gọi điện và mở Google Maps.
- Dữ liệu chính lưu trong D1; bản đọc gần nhất trên thiết bị hỗ trợ xem khi mất mạng. Cần mạng để thêm/sửa/xóa và khôi phục.
- Sao lưu JSON; khôi phục thêm điểm vào danh bạ hiện tại, có xác nhận và thông báo bản trùng khi nhập lại.
- PWA với biểu tượng, manifest và trang ngoại tuyến. Website triển khai mặc định riêng tư cho chủ sở hữu.

## Kiểm tra

- `node --test tests/*.test.mjs`: kiểm thử xác thực, tìm kiếm, sao lưu, liên kết, manifest và service worker.
- `node tests/acceptance.mjs`: nghiệm thu API trên máy chủ cục bộ; dùng TEST_BASE_URL khi đổi URL. Tự dọn dữ liệu test.
- `node node_modules/typescript/bin/tsc --noEmit`: kiểm tra kiểu.
- `node scripts/run-framework.mjs build`: build tương thích Cloudflare Workers.

## Dữ liệu và sử dụng

Chưa có dữ liệu shop thật. Tệp sao lưu chứa thông tin danh bạ; giữ tệp ở nơi riêng tư. Dữ liệu ngoại tuyến chỉ là bản đọc gần nhất, không thay thế bản lưu trên máy chủ.

Mở website bằng trình duyệt điện thoại và chọn thêm vào màn hình chính khi trình duyệt hỗ trợ. Lần đầu cần mạng và mở website để chuẩn bị trang ngoại tuyến.

## GPS

Trong biểu mẫu thêm/sửa điểm, bấm **Lấy vị trí hiện tại** khi đang đứng tại shop. Cho phép trình duyệt truy cập vị trí, kiểm tra tọa độ và sai số, sau đó bấm **Lưu điểm**. Tọa độ chỉ được gửi lên danh bạ khi lưu; hệ thống không theo dõi vị trí liên tục. Có thể bấm **Bỏ GPS** để quay về chỉ đường bằng địa chỉ. GPS không tự chuyển tọa độ thành địa chỉ, nên vẫn cần nhập địa chỉ.

`node tests/gps-acceptance.mjs` nghiệm thu migration không mất dữ liệu, lưu/cập nhật/bỏ tọa độ, từ chối tọa độ sai và nhập sao lưu GPS hoặc sao lưu cũ.
## Nhật ký ca và báo cáo

- Mục **Ca chạy**: bắt đầu ca với thời gian và số km đồng hồ; chỉ một ca đang chạy. Có thể ghi phút chờ tại shop đã lưu, hoặc ghi chưa gắn shop.
- Khi kết thúc ca, nhập số km cuối, thu nhập, tiền xăng, số đơn và khu vực chính. Thu nhập không gồm tiền thu hộ; không cộng thưởng/tip hai lần.
- Ca đã kết thúc có thể sửa số liệu kết thúc hoặc khu vực. Có thể xóa ghi nhận chờ sai. Xóa ca sẽ xóa các lần chờ thuộc ca; xóa shop vẫn giữ tên shop trong lịch sử chờ.
- **Báo cáo**: lọc 7 ngày, 30 ngày hoặc tất cả theo ngày bắt đầu ca tại Việt Nam. Tiền sau xăng mỗi giờ tính bằng tổng thu nhập trừ tổng xăng, chia tổng thời lượng ca, bao gồm chờ.
- Theo khu vực chính và giờ bắt đầu ca là so sánh toàn ca, không phải đo chi tiết từng đoạn đường/giờ. Chưa trừ bảo dưỡng, hao mòn xe và chi phí khác.
- **Xuất nhật ký** tải tệp JSON ca và ghi nhận chờ. Đây là tệp lưu/xem số liệu, chưa có chức năng nhập lại nhật ký. Sao lưu/khôi phục danh bạ giữ nguyên chức năng cũ.
- Nhật ký cần kết nối mạng để tải và ghi dữ liệu. Danh bạ ngoại tuyến vẫn hoạt động như trước.
- `node --test tests/shifts.test.mjs` kiểm tra phép tính và xác thực; `node tests/shifts-acceptance.mjs` nghiệm thu vòng đời ca trên máy chủ cục bộ. Test CSS theme cần build trước.
