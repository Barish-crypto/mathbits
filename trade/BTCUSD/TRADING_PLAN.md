# Kế hoạch BTC 100 USDT, trần ngày +10 USDT

Khung quy tắc rủi ro cho tài khoản **100 USDT**, cặp **BTCUSDT perpetual**, margin **isolated**. Đạt lãi **+10 USDT** trong ngày thì đóng hết lệnh và dừng. Ngày không có setup thì lãi 0 là đúng kế hoạch.

Đây là quy tắc vận hành, không phải cam kết lợi nhuận.

## Kết luận về mục tiêu

**10 USDT lãi mỗi ngày trên vốn 100 USDT là 10%/ngày.** Giữ đúng mức đó 22 ngày giao dịch là +220 USDT/tháng (220%). Gộp lãi thì `(1,10)^30 ≈ 17,4 lần` vốn. Đây không phải kỳ vọng của một hệ thống bền. Ngày +10 USDT là **trần chốt lời**.

Kỳ vọng vận hành, **nếu có edge**, là khoảng **+0,5 đến +2 USDT/ngày** với rủi ro 1 USDT mỗi lệnh. Ngày +6 đến +10 USDT là đuôi phải khi xu hướng chạy, không phải định mức.

Đòn bẩy chỉ dùng để đủ ký quỹ. Khoảng cách stop và khối lượng quyết định số tiền mất. Con số 5x trên sàn là trần ký quỹ, không phải mục tiêu rủi ro.

## Vì sao mỗi lệnh chỉ rủi ro 1 USDT

Ví dụ minh họa, BTC = 100.000 USDT (số tròn; thay bằng giá thật khi vào lệnh):

- Stop 0,40% = 400 USDT trên 1 BTC.
- Rủi ro **1 USDT** → khối lượng `1 / 400 = 0,0025 BTC`, notional 250 USDT. Ký quỹ isolated ~50 USDT với đòn bẩy 5x. Thanh lý nằm khoảng **20%** ngược chiều, stop ở **0,40%**. Lệnh này lãi 10 USDT chỉ khi giá chạy **4%** (10R).
- Một lệnh thắng 2R = 10 USDT đòi rủi ro **5 USDT** (5% tài khoản): khối lượng 0,0125 BTC, notional 1.250 USDT, khoảng **25x** nếu chỉ ký 50 USDT. Thanh lý gần **4%**. Râu nến 4% trên BTC đủ để trượt stop xóa nhiều ngày thắng. Hai lệnh lỗ = −10 USDT. Năm lệnh lỗ = −25 USDT, chưa tính trượt giá.

Quy tắc cứng:

- Không martingale.
- Không gấp khối lượng sau lệnh lỗ.
- Không all-in để đủ 10 USDT cuối ngày.

## Thị trường và công cụ

- Cặp: **BTCUSDT perpetual**, margin **isolated**.
- Đòn bẩy trần trên sàn: **5x**.
- Tối đa **2 lệnh mới/ngày**.
- Không grid. Không DCA khi lệnh đang lỗ.
- Phí: vòng vào-ra taker ~0,05% × 2. Notional 250 USDT ≈ **0,25 USDT phí**, bằng 25% rủi ro 1 USDT. Vào lệnh bằng **limit** (maker) khi khớp được trong vùng.
- Đóng hoặc đứng ngoài nếu phải giữ qua kỳ funding với phí funding ngược chiều > **0,03%/kỳ**.
- Đứng ngoài **15 phút** trước và sau CPI, FOMC, NFP (lịch USD).

## Công thức khối lượng

Tính lại mỗi lệnh. `stop_phan_tram` là số thập phân (0,40% = 0,004).

```text
qty_BTC = risk_USDT / (gia_BTC * stop_phan_tram)
notional = qty_BTC * gia_BTC
ky_quy_isolated ≈ notional / 5
```

`risk_USDT` mặc định = **1**.

Nếu `ky_quy_isolated` > **50 USDT** thì bỏ setup, hoặc nới stop theo cấu trúc giá trong khoảng 0,25%–0,60%. Giữ nguyên rủi ro 1 USDT.

Làm tròn qty xuống bước khối lượng của sàn. Sau khi làm tròn, kiểm lại:

```text
rui_ro_thuc = qty_BTC * gia_BTC * stop_phan_tram
```

`rui_ro_thuc` cộng phí ước tính phải ≤ **1 USDT**. Vượt thì giảm qty.

## Ba mức chặn

### Mỗi lệnh

- Lỗ tối đa **1 USDT**, đã gồm phí ước tính.
- Đặt stop trên sàn ngay khi lệnh khớp.

### Mỗi ngày (giờ Việt Nam, UTC+7)

- Lỗ thực tế chạm **−3 USDT**: đóng mọi vị thế, hủy lệnh chờ, không mở lệnh mới đến ngày hôm sau.
- Lãi chạm **+6 USDT**: không mở lệnh mới. Phần vị thế còn lại chỉ được giữ khi stop đã kéo về giá hòa (đã gồm phí).
- Lãi chạm **+10 USDT**: đóng hết, kết thúc ngày.

### Mỗi tuần và mốc vốn

- Equity ≤ **90 USDT**: rủi ro mỗi lệnh còn **0,5 USDT** cho đến khi equity về lại 100.
- Equity ≤ **80 USDT**: dừng tiền thật. Xem lại 20 lệnh gần nhất trước khi giao dịch tiếp.
- Rủi ro 1 USDT tính trên **vốn ban đầu 100**, giữ nguyên cho đến khi equity ≥ **130 USDT**.
- Khi equity ≥ 130 USDT: rút hoặc khóa bớt lãi, đặt mốc vốn mới. Rủi ro mỗi lệnh = **1% mốc mới**. Trần lãi ngày = **10% mốc mới**, chốt hết khi chạm trần. Giữ nguyên tỷ lệ, chờ mốc mới được ghi lại trước khi nâng số USDT rủi ro.

## Setup: H1 định hướng, M15 hồi

Một setup. Đúng hướng H1 đã chọn trong ngày.

### Định hướng H1

Chọn một chiều trước 20:00 và giữ cả cửa sổ:

- **Tăng:** nến H1 đóng cửa trên EMA20, và đáy H1 gần nhất cao hơn đáy H1 trước (HH/HL).
- **Giảm:** nến H1 đóng cửa dưới EMA20, và đỉnh H1 gần nhất thấp hơn đỉnh H1 trước (LH/LL).
- **Đứng ngoài:** EMA20 H1 nằm ngang và giá cắt lên cắt xuống EMA20, hoặc bộ lọc bậc n trả `dung_ngoai`. Cả ngày không có lệnh.

### Bộ lọc phương trình bậc n

Fit đa thức trên **7 nến H1 đóng cửa** gần nhất, cũ đến mới. x = 0 là nến cũ nhất, x = 6 là nến vừa đóng.

```text
P(x) = a_n x^n + a_{n-1} x^{n-1} + ... + a_1 x + a_0
```

Hệ số a_0…a_n làm tổng bình phương (giá đóng − P(x)) nhỏ nhất.

Chọn bậc khi đặt lệnh:

- Thử **n = 2**.
- RMSE lớn hơn **0,20%** giá đóng cuối thì hạ **n = 1** và fit lại trên cùng 7 nến.
- Bậc dùng để vào lệnh dừng ở 2. Bậc cao hơn bẻ cong ngoài mẫu 7 nến.

RMSE là căn của trung bình (giá đóng − P(x))², chia cho giá đóng cuối.

Độ dốc tại nến cuối:

```text
P'(x) = n*a_n*x^(n-1) + ... + 2*a_2*x + a_1
do_doc = P'(6) / P(6)
```

Cổng hướng, cộng với EMA20 và cấu trúc ở trên:

- Long khi `do_doc` ≥ **+0,15%** mỗi nến.
- Short khi `do_doc` ≤ **−0,15%** mỗi nến.
- `|do_doc|` dưới 0,15%, hoặc |giá đóng cuối − P(6)| / giá đóng cuối lớn hơn **0,25%**: đứng ngoài.

Qty, stop, TP1, TP2 và trần ngày giữ nguyên công thức rủi ro. Thoát lệnh tại 1,5R và 3R. Nghiệm của P(x) không phải giá thoát.

Lệnh tại thư mục BTCUSD, 7 giá đóng H1 từ cũ đến mới:

```text
python polynomial_bias.py 99000 99095 99220 99375 99560 99775 100020
```

Bảy giá này nằm trên P(x) = 99000 + 80x + 15x². Kết quả:

```text
huong=long bac=2 do_doc_pct=0.260 rmse_pct=0.000
```

P'(6) = 260 USDT mỗi nến, khoảng **0,260%** của P(6) = 100.020. Câu hướng là “chỉ long”. Khối lượng vẫn tính từ rủi ro 1 USDT và stop thật, không lấy từ đa thức.

### Vào lệnh M15

Cùng chiều H1:

- Giá hồi về EMA20 M15, hoặc về đỉnh/đáy vừa bị phá.
- Có nến M15 từ chối theo chiều H1: pin bar hoặc engulfing, đóng cửa theo chiều đã chọn.
- Đặt **limit** tại giữa vùng từ chối.
- Bỏ lệnh nếu giá đã chạy quá **0,15%** khỏi vùng từ chối.

### Stop và chốt lời

- Stop đặt ngoài râu nến từ chối, cộng buffer **0,05%**.
- Khoảng cách stop hợp lệ: **0,25%–0,60%** so với giá vào. Ngoài khoảng này thì bỏ setup.
- **TP1 = 1,5R.** Đóng **50%** khối lượng. Kéo stop phần còn lại về giá vào, đã cộng/trừ phí để hòa vốn thật.
- Phần còn lại: **TP2 = 3R**, hoặc đóng khi nến M15 đóng cửa ngược chiều và giá đóng cửa thủng EMA20 M15.
- Giữ nguyên stop đã đặt. Không nhồi thêm vào lệnh đang lỗ.

### Ví dụ lệnh tăng

Giá vào 100.000, stop 0,40% tại 99.600:

- Qty **0,0025 BTC**. Rủi ro ~1 USDT trước phí.
- TP1 ≈ **100.600**. Cả lệnh tại 1,5R lãi 1,5 USDT; đóng một nửa hiện thực hóa **0,75 USDT**.
- TP2 ≈ **101.200**. Nửa còn lại tại 3R thêm **1,5 USDT**.
- Chạm cả TP1 và TP2 = **+2,25 USDT** trước phí (2,25R). Đó là một ngày tốt của hệ này.

Ngày +10 USDT với rủi ro 1 USDT cần vài lệnh thắng liên tiếp và phần còn lại chạy xa hơn 3R. Playbook cho phép giữ runner đến trần ngày. Playbook không yêu cầu ngày nào cũng tới đó.

## Nhịp ngày (UTC+7)

- **19:30–20:00:** đánh dấu hướng H1, đỉnh/đáy ngày trước, biên phiên Á. Chạy bộ lọc bậc n trên 7 giá đóng H1. Viết một câu trùng kết quả lệnh: “chỉ long”, “chỉ short”, hoặc “đứng ngoài”.
- **20:00–23:30:** cửa sổ vào lệnh. Tối đa 2 lệnh mới.
- **Sau 23:30:** không mở lệnh mới. Lệnh đang mở chỉ được siết stop hoặc đóng.
- Trước **19:30** và sau **00:30:** không vào lệnh mới.

## Nhật ký mỗi lệnh

Một dòng cho mỗi lệnh:

| Trường | Ghi gì |
| --- | --- |
| Ngày | Ngày theo UTC+7 |
| Chiều | Long hoặc short |
| Giá vào | Giá khớp |
| Stop | Giá stop trên sàn |
| Qty | BTC sau khi làm tròn |
| R | Kết quả theo R, sau phí |
| Phí | USDT |
| Đúng setup | Có hoặc không, chấm theo checklist, tách khỏi thắng/thua |
| Bậc n | 1 hoặc 2, lấy từ dòng `bac=` |
| Độ dốc | `do_doc_pct` của 7 nến H1 |

Sau **20 lệnh** mới đánh giá hệ thống:

- Giữ nguyên quy tắc khi lợi nhuận kỳ vọng trên mỗi lệnh **> 0** sau phí, và số lệnh đúng setup **≥ 50%** số lệnh đã vào.
- Khi lợi nhuận kỳ vọng ≤ 0: dừng tiền thật. Giữ nguyên đòn bẩy trần 5x trong lúc sửa setup hoặc đứng ngoài.

## Checklist trước lệnh

Tất cả mục dưới đây phải là “có” thì mới được đặt lệnh. Một mục “không” thì đứng ngoài.

1. Trong cửa sổ **20:00–23:30** UTC+7, và ngoài 15 phút trước/sau CPI, FOMC, NFP.
2. Hôm nay chưa chạm **−3 USDT**, chưa chạm **+6 USDT**, và chưa có đủ **2 lệnh mới**.
3. Equity > **80 USDT**. Nếu equity ≤ 90 thì `risk_USDT` đang là **0,5**.
4. Đã viết một câu hướng H1: chỉ long, chỉ short, hoặc đứng ngoài. Lệnh này cùng câu đó.
5. H1 thỏa EMA20 và cấu trúc HH/HL hoặc LH/LL. Phương trình bậc n trên cùng 7 nến cho cùng hướng, độ dốc mỗi nến từ 0,15% trở lên, độ lệch giá đóng cuối so với P(6) tối đa 0,25%.
6. M15 có hồi về EMA20 hoặc về mức vừa phá, kèm pin bar hoặc engulfing đóng theo hướng.
7. Limit đặt tại giữa vùng từ chối. Giá chưa chạy quá **0,15%** khỏi vùng.
8. Stop ngoài râu nến + **0,05%**, và cách entry **0,25%–0,60%**.
9. `qty` làm tròn xong, `rui_ro_thuc` + phí ước tính ≤ rủi ro cho phép (1 hoặc 0,5 USDT).
10. `ky_quy_isolated` ≤ **50 USDT**, đòn bẩy sàn ≤ **5x**, margin isolated.
11. Funding ngược chiều, nếu phải giữ qua kỳ tới, ≤ **0,03%**.
12. TP1 = **1,5R** (đóng 50%), TP2 = **3R**, stop sẽ có trên sàn ngay khi khớp.

Sau khi khớp: ghi một dòng nhật ký. Khi lãi ngày ≥ 6 USDT thì ngừng mục 2 cho lệnh mới. Khi lãi ngày ≥ 10 USDT hoặc lỗ ngày ≤ −3 USDT thì đóng hết.
