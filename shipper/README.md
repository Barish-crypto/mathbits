# Sổ tay Shipper

Học thứ/ngày/giờ của seller và đối chiếu hiệu quả điểm đứng sau xăng qua nhật ký lần thử: [SELLER-LEARNING.md](SELLER-LEARNING.md). Dùng “Bắt đầu đo một điểm” ở Home, kết thúc rồi nhập tiền/xăng; xem so sánh cùng thứ/giờ trong Báo cáo. Lần thử là thống kê riêng, không cộng trùng vào tổng ca.

## Bản nâng cấp Radar và Quick Mode

Home có tối đa 3 điểm đứng, Radar bây giờ/+30/+60, onboarding theo dữ liệu và nút ghi nhận nổi. Có thể ghi +1 ở shop gần khi GPS mới, rồi bổ sung số liệu trong cùng lượt. Báo cáo thêm hiệu quả cụm lấy hàng và lịch sử đề xuất có ích. Chi tiết kiến trúc, migration, thuật toán, files và nghiệm thu: [RADAR-UPGRADE.md](RADAR-UPGRADE.md).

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

## Seller Score và Smart Hotspot

- **Điểm đứng** mở đầu ứng dụng: tối đa 3 cụm shop, điểm đề xuất, khung nổi bật, seller bên trong và lý do. Không tạo điểm đứng giả khi chưa có dữ liệu. **GPS của tôi** lấy vị trí một lần để ưu tiên nhẹ cụm gần; khoảng cách là đường thẳng đến shop mốc.
- **Seller** giữ toàn bộ điểm hiện có, xếp theo điểm đã điều chỉnh. Bấm tên xem tổng, điểm thành phần, lần gặp và biểu đồ giờ/thứ/ngày với bộ lọc 7/30 ngày.
- **Ghi nhận seller** chỉ bắt buộc số kiện (mặc định 1); phút chờ, tiền, km, phút chuyến, khu giao và đánh dấu ngon/xấu là tùy chọn. Chờ trống khác chờ 0 phút. Có đơn ghép nghĩa là >=2 đơn. Dấu ngon/xấu là thống kê riêng, không tự thay đổi công thức điểm. Nhập sai số liệu: bấm Bổ sung trong lịch sử; chọn sai shop thì xóa rồi nhập lại.
- Giờ/thứ tự ghi theo Việt Nam. GPS lần gặp tự lấy nếu đã cấp quyền; nếu chưa thì chỉ hỏi khi bấm GPS. Không chặn lưu khi chưa có GPS. GPS lần gặp không sửa GPS shop vì tài xế có thể đang ở nơi khác. Lưu GPS shop ở Danh bạ để tham gia hotspot. Không theo dõi GPS nền.
- Xuất lịch sử thành JSON (chưa hỗ trợ nhập lại lịch sử), không xuất điện thoại. Số liên hệ shop cũ vẫn ở Danh bạ. Lịch sử từ chối trường ngoài danh sách; không lưu điện thoại hoặc danh tính khách.
- Xóa shop sẽ xóa lịch sử seller của shop đó; các ca và tên shop trong lịch sử chờ được giữ. Hộp xác nhận giải thích điều này.
- **Hôm nay** lấy tổng tiền/km/giờ/đơn/sau xăng từ ca bắt đầu hôm nay đã kết thúc. Số liệu chuyến hiển thị riêng để tránh cộng trùng. Seller/khu giao/khung hiệu quả nhất xếp theo tổng tiền chia tổng phút của các lần gặp nhập đủ hai trường, trước xăng; hiển thị số mẫu. Khu giao không dùng làm tên điểm đứng.

### Kiến trúc và migration

Giữ React 19/TypeScript/Vinext/Vite, Shadcn, Cloudflare Worker và D1 SQLite. Không đổi package manager hoặc rewrite. `SellerProvider` tải dữ liệu và chia sẻ cache; `seller-dashboard.tsx` quản lý hiển thị/biểu mẫu. Bốn service thuần chạy trên thiết bị trong `lib/services/`: `SellerScoringService`, `ActivityPredictionService`, `HotspotService`, `StatisticsService`.

Migration `0003_fluffy_nuke.sql` chỉ thêm `seller_visits` và 2 chỉ mục seller/thời gian. Không sửa migrations 0000–0002 hoặc dữ liệu `points`, `shifts`, `waits`. Seller cũ có 0 lần gặp, ngày đầu/gần nhất null, vẫn hiển thị. `GET /api/sellers` dùng một D1 batch đọc lịch sử và LEFT JOIN các tổng: count, min/max ngày, tổng kiện/chờ, lần ghép, ngon/xấu. Tổng suy ra từ nguồn lịch sử nên không lệch khi xóa ghi nhận; không nhân bản bộ đếm vào points.

`POST /api/seller-visits` xác thực danh sách trường, derive thứ/giờ Việt Nam, FK shop và origin. UUID phía client và khóa chính chống trùng kể cả hai yêu cầu đồng thời. Lưu lại cùng ID không ghi đè bản cũ; ID của shop khác bị từ chối. `DELETE` tự cập nhật tổng theo dữ liệu còn lại. Không biến lịch sử chờ cũ thành visit giả vì thiếu số kiện và số liệu chuyến.

### Những quy tắc được chọn rõ ràng

- Điểm dùng trọng số 25/20/15/15/15/10 đã yêu cầu. Frequency đếm ngày khác nhau trong 30 ngày; các trung bình, tỷ lệ ghép, consistency và percentile dùng `exp(-ageDays/30)`. Không có lịch sử: frequency 0, các thành phần chưa biết 50, confidence 0. Wait/Profit thiếu dữ liệu 50. Kiện trung bình dùng khoảng >=1/2/3/4/5; chờ dùng các khoảng liên tục <=3/5/8/12 phút. Giờ ngoài 06–20h vẫn ở mẫu số consistency và xuất hiện trên biểu đồ, không tự trở thành slot mạnh.
- Profit cần >=5 chuyến cá nhân có tiền, km >0 và phút >0. Bình quân có trọng số của tiền/giờ và tiền/km của seller được so với phân vị có trọng số của các chuyến cá nhân; lấy trung bình hai phân vị. >=90%:100, >=75%:85, >=25%:60, >=10%:35, còn lại:15. Đồng hạng dùng giữa nhóm và tolerance số thực; không dùng ngưỡng tiền cố định.
- Confidence cho 0/1/2–3/4–6/7–10/>10 lần = 0/20/40/60/80/100%. Hiển thị điểm gốc × (0,5 + confidence × 0,5). Trung bình/đơn ghép trong chi tiết có trọng số; tổng kiện/chờ là tổng thực.
- Activity là chỉ số ước lượng từ tối đa 60 ngày, cùng thứ, độ khớp giờ Gaussian với độ rộng 60 phút. Mỗi ngày chỉ lấy độ khớp cao nhất. Số cơ hội cùng thứ từ ngày gặp đầu (trong 60 ngày) có decay; shrink với một mẫu prior 25%, nhân mức hỗ trợ `min(1,lượt gần đây/7)`. <3 lượt hiện Chưa đủ dữ liệu, cap 39%. Thiếu ghi nhận không chứng minh shop đóng cửa. Khung nổi bật chọn cặp bin 30 phút mạnh nhất cùng thứ (fallback 60 ngày), mở rộng 15 phút từ giờ thực đã ghi. Dự đoán thuận lợi đến chỉ hiện khi đang trong khung, activity >=60% và cụm đủ hỗ trợ.
- Hotspot dùng thành phần liên thông giữa các shop cách <800 m; chuỗi shop có thể rộng hơn 800 m, mỗi shop chỉ góp một lần. Đóng góp = điểm đã điều chỉnh × activity × decay lần gần nhất. Tổng chuẩn hóa độc lập `100*(1-exp(-tổng/150))`, không ép cụm tốt nhất thành 100. Cụm đủ hỗ trợ nếu >=2 seller có >=3 lượt hoặc 1 seller confidence >80%; cụm yếu cap điểm gốc 39 và luôn ghi Chưa đủ dữ liệu. Mức Cao cần >=60 điểm; seller mạnh có điểm >80, thường hoạt động có activity >=40% và đủ lượt. Tên là “Quanh [shop mốc]”, chỉ đường tới shop góp điểm cao nhất; không giả vờ biết địa giới hay chỗ đậu xe. GPS nhân nhẹ 1,10/1,05/1/0,90/0,75 theo mốc 1/3/5/8 km. Không biết thuật toán phân đơn Shopee/SPX, không đảm bảo có đơn.
- Cache local giữ điểm/activity/hotspot theo revision dữ liệu + ngày Việt Nam + slot 2 giờ. Đồng hồ đổi phút không tính lại. Sửa/import danh bạ hoặc ghi/xóa visit tải lại; dữ liệu không đổi không tăng revision. Quay lại trang/có mạng tải để phát hiện thay đổi từ thiết bị khác. GPS mới chỉ xếp lại hotspot, không tính lại Seller Score.

### Kiểm tra phiên bản seller

Build trước test theme, rồi chạy `node --test tests/*.test.mjs`, `node tests/seller-acceptance.mjs` và ba script nghiệm thu cũ. Test migration áp dụng SQL lên SQLite có sẵn shop/ca/chờ để chứng minh giữ dữ liệu, index/FK và cascade đúng. Tests và dữ liệu UI chỉ dùng local, tự dọn; không đưa mẫu lên sản xuất. Quyền/độ chính xác GPS phần cứng cần xác nhận trên điện thoại thật; các lỗi GPS đã kiểm tra qua Geolocation giả lập.
