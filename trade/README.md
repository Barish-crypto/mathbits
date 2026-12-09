# GOLD SCALPER V2

EA MetaTrader 5 cho XAUUSD khung M1, phiên bản 6.35.

## Hồ sơ rủi ro

- `GSV2_100.set` — mặc định. Một lệnh tại một thời điểm, stop **1,0×ATR** (từ v6.31). Cap danh nghĩa **5 USD**, nhưng cap hiệu dụng là `min(3% equity, 5 USD)`: ở **vốn 100 USD con số này là 3,00 USD**, còn 4,82 USD là số đo cũ tại equity 160,68 USD. Risk 3%/equity, daily loss 9 USD, weekly loss 18 USD, max DD 15%, profit pause 30 USD. Không DCA, không fallback.
- `GSV2_BASKET.set` — opt-in. Mỗi entry là 5 lệnh 0,01 lot. Basket đóng khi lỗ 15% số dư hoặc đạt target 20% trên chi phí spread. Đây **không** phải cap 5 USD của lệnh đơn.
- `GSV2_SMOKE.set` — **demo only**. Giống `GSV2_100.set` nhưng tắt news guard để kiểm tra luồng chạy trong thời gian ngắn. Không dùng cho live.
- `GSV2_FAST.set` — **demo only, ĐÃ BACKTEST NHƯNG BỊ LOẠI**. Giữ nguyên guard tiền nhưng nới chất lượng tín hiệu: stop `0,6×ATR`, BOS 3 nến, retest 40pt, body 0,10, bỏ pullback, `InpMinRR=1,0`, 20 lệnh/ngày. Backtest 100 USD cho net +41,75 USD nhưng **vi phạm daily loss (−10,08 > 9 USD) và DD equity (15,12% > 15%)**, và chỉ có lệnh trong 08/2026. Không dùng làm mặc định, không dùng tiền thật.

Chạy launcher:

```bat
GOLD.bat
GOLD_BASKET.bat
GOLD_SMOKE.bat
GOLD_FAST.bat
```

Có thể chọn trực tiếp: `GOLD.bat GSV2_BASKET.set`, `GOLD.bat GSV2_SMOKE.set`, `GOLD.bat GSV2_FAST.set`.

`GOLD.bat` biên dịch EA, cài `.ex5`, ghi cả bốn preset vào thư mục `MQL5\Presets` của terminal, tạo `startup.ini` và khởi động MT5. Mặc định luôn là hồ sơ an toàn.

## Lịch tin tức

`news_blackout.csv` do `build/make_news_calendar.py` sinh ra từ `news_events.json`. Nguồn ghi bằng **giờ GMT+7**, script chuyển sang **giờ server broker**.

Broker của tài khoản demo là **GMT+2**, tức lệch **−5 giờ** so với GMT+7. Offset này không phải giả định: nó được đối chiếu từ journal terminal (`previous successful authorization ... on`) với giờ máy trên hơn 300 lần đăng nhập.

```bash
python build/make_news_calendar.py --offset-hours -5      # sinh lại CSV
python build/make_news_calendar.py --offset-hours -5 --dry-run   # xem trước
```

Event `high` impact được ghi thành **2 mốc lệch ±30 phút**. Cộng với `InpNewsBlackoutMin=30`, cửa sổ chặn phủ ±60 phút quanh giờ thật, nên nếu offset sai 1 giờ thì vẫn còn bảo vệ.

Muốn quay lại trạng thái chặn toàn bộ (an toàn nhất): `copy news_blackout.csv.blank news_blackout.csv`.

Đọc offset thực tế từ log EA, dòng bắt đầu bằng `Clock:` — nếu `server-gmt` khác `+2`, chạy lại script với `--offset-hours` tương ứng.

Danh sách event hiện chỉ gồm những gì đã biết (FOMC 09–10/12, CPI 10/12). **Bổ sung từ lịch chính thức trước khi giao dịch thật.**

## Contract broker đã kiểm tra

Log EA hiện có tại terminal cho biết:

```text
currency=USD scale=1 size=100.00 minVol=0.0100 step=0.0100 lossPer1.0atMin=1.0000
spread=0.15000 ... 0.23000
```

Đây là XAUUSD chuẩn 100 oz: ở volume tối thiểu 0,01, mỗi 1.0 USD biến động giá tương đương 1 USD lỗ. Với stop ATR thường gặp, lỗ tối thiểu là **1,4–4,5 USD**. Cap cũ 0,25 USD khiến EA liên tục ghi `NO TRADE`; sau khi user xác nhận nâng cap lên **3 USD**, đa số tín hiệu đã vào được. Cap danh nghĩa hiện là 5 USD, nhưng ở vốn 100 USD ngân sách 3% vẫn là **3,00 USD**, nên mọi stop trên 3,00 USD bị từ chối đúng guard.

## Guard được áp dụng

Cả hai chế độ đều đi qua: daily/weekly loss, drawdown, max trades/ngày, consecutive losses, daily profit pause, spread, tick volume, M1 ATR, khung giờ, news và self-monitor/safe mode. Từ v6.24 phiên mở **toàn bộ ngày broker** (`InpStartHour=0`, `InpEndHour=24`, `InpSkipHours` rỗng) theo yêu cầu người dùng; cơ chế lọc giờ vẫn còn trong code, chỉ cần điền lại `InpSkipHours` là bật lại. Cấu hình này **chưa có backtest** — mọi số ở mục Backtest bên dưới đều đo trên profile cũ (phiên 07–15, skip 11/12/14); riêng cap 3 USD của bản cũ bằng đúng ngân sách hiệu dụng hiện tại trên vốn 100 USD, nên số liệu đó vẫn dùng được cho khía cạnh tiền. Mặc định `InpFastEntry=false`: sau BOS/retest/xác nhận, entry chỉ được gửi khi có pullback M1 sâu tối thiểu 0,5R nhưng không vượt quá stop; không còn vào ngay trên nến BOS. Mặc định `InpAllowCounterTrend=false`: M5 sweep không được phép đi ngược khung D1/H1 đã xác nhận; `InpTrailStepR=0.05` siết bước trail sau khi có lãi, nhưng stop ATR ban đầu không đổi. Với basket, self-monitor soát rủi ro theo ngân sách mỗi lệnh của basket (`InpBasketLossPercent / InpBasketOrders`), không dùng cap 5 USD của lệnh đơn.

## Hard gates theo Gold Master Brain (v6.35)

EA không gọi 17 skill bên ngoài được, nên không tự nhận "đã có Risk Manager/Portfolio Manager phê duyệt" hay confidence từ dữ liệu không có. Những gì MT5 quan sát được thì biến thành gate cứng, dùng chung cho SAFE và BASKET:

- **Risk / news / data**: risk halt, lịch tin có event tương lai, và dữ liệu tươi theo **hai thước đo tách rời** trên tài khoản thật — độ trễ tick (`SYMBOL_TIME` so với `TimeCurrent()`) không quá `InpMaxDataLatencySec` (**30 giây**), **và** tuổi của nến M1 đã đóng gần nhất không quá **60 + 30 = 90 giây** (tester giữ 300 giây, chỉ một điều kiện). Từ v6.32 gate data fresh được kiểm tra **trước** ATR ở cả SAFE và BASKET; v6.33 thêm điều kiện nến vì `SYMBOL_TIME` có thể tươi nhờ một tick cuối trong khi nến M1 không còn đóng và ATR đọc `0.0`. **v6.35 tách hẳn hai thước đo**: trước đó cả hai dùng chung một cặp tham số nên tuổi nến (có lúc 2504 s lúc thị trường đóng) bị in thành `Symbol time lag 2504 s exceeds 30 s`; giờ tick lag báo qua khoá `STALE_DATA` với ngưỡng 30 giây, tuổi nến báo qua khoá `STALE_BAR` với ngưỡng 90 giây. Điều kiện chặn không đổi, chỉ chẩn đoán đúng nguyên nhân. `BeforeTrade()` cũng soát lại trước khi gửi lệnh.
- **Execution readiness**: terminal cho phép algo, symbol ở chế độ FULL. Trước v6.29 gate này chỉ có ở nhánh SAFE; BASKET đã được bổ sung.
- **Portfolio**: không mở plan mới khi đã có vị thế cùng magic/symbol; equity phải có sẵn. Đây là gate cục bộ, **không phải** Portfolio Manager approval bên ngoài.
- **Monitor / spread**: safe mode và spread vẫn là gate chặn entry ở cả hai nhánh.
- **Audit trail**: mỗi lệnh ghi `AUDIT decision=BUY|SELL ... external_approvals=none evidence=EA-local-only`; mỗi lần từ chối cũng ghi `AUDIT decision=WAIT mode=SAFE|BASKET reason=... external_approvals=none evidence=EA-local-only`. Dòng entry có đủ 6 hard gate dưới nhãn `local_ok` và `alignment=N/6`; `alignment` chỉ là số khung D1/H1/M45/M30/M5/M1 cùng hướng, không phải confidence của 17 skill.

Các thay đổi này **không đổi** vốn, cap 3 USD hiệu dụng, stop ATR, daily/weekly halt, drawdown, profit pause, basket stop/target hay bộ lọc tín hiệu. Rủi ro còn lại: basket stop 15% số dư vẫn lớn hơn daily loss 9 USD; đây là quyết định cấu trúc đã có từ trước, không tự sửa trong bản này.

## Backtest

Tạo cấu hình tester từ preset:

```bash
python build/make_backtest_configs.py
```

Hai file kết quả là `backtests/GOLD_SCALPER_V2.XAUUSD.M1.safe.ini` và `backtests/GOLD_SCALPER_V2.XAUUSD.M1.basket.ini`. Chúng dùng chung tài khoản demo `5059836009`, khoảng `2026.08.01–2026.12.01` và tắt news guard để tránh zero-trade run do lịch rỗng.

Chạy từ PowerShell:

```powershell
$exe = "C:\Program Files\MetaTrader 5\terminal64.exe"
Start-Process $exe -ArgumentList "/config:C:\Project\trade\backtests\GOLD_SCALPER_V2.XAUUSD.M1.safe.ini" -Wait
Start-Process $exe -ArgumentList "/config:C:\Project\trade\backtests\GOLD_SCALPER_V2.XAUUSD.M1.basket.ini" -Wait
```

Báo cáo đã được chép vào `backtests/reports/`.

### Kết quả thực tế

Cùng một dữ liệu: **113.555 bar M1, 454.211 tick, history quality 100%**, deposit 100 USD, **leverage 1:500**, khoảng 2026.08.01–2026.12.01.

| Profile | Giao dịch | Lợi nhuận ròng | Profit factor | Max DD | Nhận xét |
|---|---:|---:|---:|---:|---|
| `GSV2_100.set` | 22 lệnh / 44 deals | +38.73 | 4.30 | 5.62% | Win 77,27%; lỗ lớn nhất -2,94 USD; chuỗi 2 lỗ -4,96 USD |
| `GSV2_BASKET.set` | 120 basket / 240 deals | +5.55 | 1.30 | 15.25% | Win 95,83%; lỗ tb -3,72 USD; chuỗi 5 lỗ -18,60 USD |

Bản v6.13 ở cùng dữ liệu từng có safe −8,78 USD (PF 0,92, DD 14,91%) và basket −7,90 USD (PF 0,91, DD 50%, chuỗi 10 lỗ −92,10 USD); báo cáo cũ được giữ thành `GSV2_safe_v6.13.htm` và `GSV2_basket_v6.13.htm`. Việc bắt pullback và giảm basket xuống 5 lệnh/stop 15% chuyển cả hai sang lãi ròng mà **không đổi cap 3 USD, stop ATR hay guard**. v6.15 nâng target basket từ 15% lên 20% chi phí spread (vẫn trong kho validate 0,10–0,20): basket +4,70 → +5,55 USD, PF 1,25 → 1,30; báo cáo được giữ thành `GSV2_safe_v6.15.htm` và `GSV2_basket_v6.15.htm`. v6.16 chỉ siết khung giờ `InpEndHour` 20 → 15 (7–15 giờ broker): nhóm deal safe cho thấy 11–12h âm −13,00 USD và 18–19h âm −3,99 USD, trong khi 07–09h cộng +19,61 USD. Cùng dữ liệu, safe 41 → 38 lệnh, +7,30 → +19,32 USD, PF 1,16 → 1,56, DD 9,26% → 7,75%, win 56,10% → 63,16%; basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25% vì mọi basket vào lúc 07h. Đây chỉ là lọc giờ chặt hơn: không đổi vốn, cap 3 USD, stop ATR, daily/weekly halt, DD, profit pause, margin check hay guard nào. Blocker tiếp theo là độ bền mẫu ngoài khoảng backtest và việc basket stop 15% số dư (15 USD) lớn hơn daily loss 9 USD — đã thử hạ về 9% nhưng backtest cho −17,85 USD, nên cần xác nhận riêng. Muốn đổi cap cũng cần xác nhận riêng.

v6.17 chỉ thêm `InpSkipHours=11,12` vào cả ba preset: các deal safe ở v6.16 cho thấy entry lúc 11h âm −2,08 USD/8 lệnh và 12h âm −7,17 USD/7 lệnh. Thử nghiệm cùng dữ liệu cho thấy bỏ 12h đơn thuần làm OOS 11–01 tệ hơn (−4,65 USD so với −1,37), trong khi bỏ cả 11–12 giữ OOS không đổi (−1,37/PF 0,68) và cải thiện toàn mẫu: safe 38 → 24 lệnh, +19,32 → +21,19 USD, PF 1,56 → 2,13, DD 7,75% → 5,75%; basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25% vì mọi basket vào lúc 07h. Báo cáo v6.16 được giữ thành `GSV2_safe_v6.16.htm` và `GSV2_basket_v6.16.htm`. Đây chỉ là loại bỏ entry ở giờ kém chất lượng: không đổi vốn, cap 3 USD, stop ATR, daily/weekly halt, DD, profit pause, margin check, basket opt-in hay guard nào. Blocker vẫn là độ bền ngoài mẫu (OOS 11–01 chỉ 4 lệnh) và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cần xác nhận riêng.

v6.18 chỉ thêm giờ `14` vào `InpSkipHours` (`11,12,14`) trong EA, ba preset và cấu hình tester. Deal v6.17 cho thấy entry 14h âm −1,59 USD/5 lệnh và 13h âm −1,72 USD/3 lệnh. Thử 16 cấu hình cùng dữ liệu 1:500: bỏ riêng 13h cho net +22,91 USD/PF 2,55 nhưng OOS 11–12 vẫn âm −2,20 USD; bỏ riêng 14h cho net +21,94 USD/PF 2,32/DD 5,73% và đưa OOS từ −4,26 USD/3 lệnh lên +0,08 USD/2 lệnh; bỏ cả 13+14h được +21,52 USD/PF 2,70 nhưng không còn lệnh OOS để kiểm chứng. Các chỉnh entry/TP khác đều kém hơn (body 0,40 chỉ +3,58 USD; BOS 15 +12,49 USD; spread 30 +8,68 USD; trailing 1,5R +20,34 USD). Chọn bỏ 14h. Báo cáo v6.17 được giữ thành `GSV2_safe_v6.17.htm` và `GSV2_basket_v6.17.htm`. Đây chỉ là siết lọc giờ: không đổi vốn, cap 3 USD, stop ATR, daily/weekly halt, DD, profit pause, margin check, basket opt-in hay guard nào. Blocker vẫn là OOS chỉ 2 lệnh và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cần xác nhận riêng.

v6.19 đặt `InpAllowCounterTrend=false` và `InpTrailStepR=0.25` trong EA, ba preset và cấu hình tester: sweep M5 không được đi ngược D1/H1, còn trail được siết sau khi có lãi. Cùng dữ liệu 1:500, safe đi từ 21 lệnh/+21,94 USD/PF 2,32/DD 5,73% lên 22 lệnh/+26,80 USD/PF 2,91/DD 6,73%; OOS 11–12 từ +0,08 USD lên +0,64 USD/2 lệnh; basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25%. Bốn phương án siết basket thay thế trong cùng phiên (M5 confirm, spread ≤30pt, nến M1 body ≥0,25, ATR ≤360pt) đều không vượt baseline nên bị loại. Báo cáo v6.18 được giữ thành `GSV2_safe_v6.18.htm` và `GSV2_basket_v6.18.htm`. Đây chỉ là siết entry và trail: không đổi vốn, cap 3 USD, stop ATR ban đầu, daily/weekly halt, DD 15%, profit pause, margin check, basket opt-in hay guard nào. Blocker vẫn là OOS chỉ 2 lệnh và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

v6.20 đổi `InpBOSLookback` 10 → 8 trong EA, ba preset và cấu hình tester (chỉnh cấu trúc entry M1). Mười một biến thể cùng dữ liệu 1:500 được thử: giảm basket 5→4/3/2 lệnh (kể cả stop 10%) cho net −14,00 / −11,37 / −8,72 USD với DD tới 24%, retest tolerance 10, BOS 12, retest lookback 5 và body 0,30 đều kém hơn baseline; trail 0,35R cho +28,25 USD nhưng làm OOS giảm. BOS 8 được chọn: safe 23 lệnh, +31,77 USD, PF 3,26, DD 6,82%, OOS 11–12 giữ nguyên +0,64 USD/2 lệnh; basket giữ +5,55 USD/PF 1,30/DD 15,25% vì nhánh basket không dùng BOS. Báo cáo v6.19 được giữ thành `GSV2_safe_v6.19.htm` và `GSV2_basket_v6.19.htm`. Đây chỉ là chỉnh entry: không đổi vốn, cap 3 USD, stop ATR ban đầu, daily/weekly halt, DD 15%, profit pause, margin check, basket opt-in hay guard nào. Blocker vẫn là OOS chỉ 2 lệnh và basket stop 15% số dư (tới 18,60 USD ở số dư 124 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

v6.21 đổi `InpBOSLookback` 8 → 7 trong EA, ba preset và cấu hình tester (chỉ chỉnh cấu trúc entry M1). Mười hai biến thể cùng dữ liệu 1:500 được thử, nhưng chỉ BOS 7 có báo cáo tester hợp lệ trong phiên này (các phiên còn lại bị terminal chạy khác chiếm dụng nên không dùng làm bằng chứng). BOS 7 cho safe 22 lệnh, +34,65 USD, PF 3,95, DD 5,76%, win 77,27%, lỗ lớn nhất −2,94 USD, chuỗi 2 lỗ −4,96 USD; OOS 11–12 giữ nguyên +0,64 USD/2 lệnh. Basket không dùng BOS nên giữ +5,55 USD/PF 1,30/DD 15,25%. Báo cáo v6.20 được giữ thành `GSV2_safe_v6.20.htm` và `GSV2_basket_v6.20.htm`. Đây chỉ là chỉnh entry: không đổi vốn, cap 3 USD, stop ATR ban đầu, daily/weekly halt, DD 15%, profit pause, margin check, basket opt-in hay guard nào. Blocker vẫn là OOS chỉ 2 lệnh và basket stop 15% số dư (tới 18,60 USD ở số dư 124 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

v6.22 đổi `InpTrailStepR` 0,25 → 0,05 trong EA, ba preset và cấu hình tester (chỉ siết bước trail sau khi đã có lãi). Chín cấu hình trail cùng dữ liệu 1:500 được thử: 0,05 cho +38,73 USD/PF 4,30/DD 5,62%, 0,08 +38,52 USD/PF 4,28, 0,10 +37,86 USD/PF 4,22, 0,12 +37,13 USD, 0,15 +36,61 USD, 0,18 +37,05 USD, 0,30 +36,48 USD; 0,20 làm net tụt về +33,48 USD. Verify lại bằng cấu hình tester chính thức xác nhận baseline 0,25 là +34,65 USD/PF 3,95/DD 5,76%, còn 0,05 là +38,73 USD/PF 4,30/DD 5,62% với cùng 22 lệnh, win 77,27%, lỗ lớn nhất −2,94 USD, chuỗi 2 lỗ −4,96 USD, OOS 11.11 +3,16 USD thay vì +2,70 USD. Basket không đi qua nhánh trailing nên giữ +5,55 USD/PF 1,30/DD 15,25%. Báo cáo v6.21 được giữ thành `GSV2_safe_v6.21.htm` và `GSV2_basket_v6.21.htm`. Đây chỉ là siết trail: không đổi vốn, cap 3 USD, stop ATR ban đầu, daily/weekly halt, DD 15%, profit pause, margin check, basket opt-in hay guard nào. Blocker vẫn là OOS quá ít lệnh và basket stop 15% số dư (tới 18,60 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

## Walk-forward A/B bộ lọc giờ

Audit cho thấy `InpSkipHours=11,12,14` không đứng vững, nên cần một thí nghiệm đối chứng: cùng mã, cùng dữ liệu, chỉ khác bộ lọc giờ.

```bash
python build/make_walk_forward_configs.py      # 8 config: 4 cửa sổ tháng x (có lọc / không lọc)
backtests\wf\run_all.bat                       # chạy lần lượt, thu báo cáo vào backtests/reports/
python build/report_audit.py                   # mục 7 của audit.md tự ghép cặp và kết luận
```

Mỗi cửa sổ là một tháng (08, 09, 10, 11/2026) để một bộ lọc chỉ tốt trong một chế độ thị trường sẽ hiện ra thành một tháng lỗ, thay vì bị trung bình hoá.

**Cảnh báo khi chạy:** MT5 chỉ đọc file `.ini` dạng **UTF-16LE**. Nếu đưa file UTF-8, terminal **bỏ qua im lặng** và nạp `startup.ini` ở thư mục dự án — tức là gắn EA lên chart demo thật thay vì chạy tester. `run_all.bat` đã tạm đổi tên `startup.ini` trong lúc chạy để chặn đúng trường hợp này.

Nếu MT5 đang có bản cập nhật chờ, nó sẽ tự khởi động lại giữa lượt chạy và làm mất tham số `/config`. Hãy để terminal cập nhật xong trước khi chạy `run_all.bat`.

## A/B SAFE vs FAST vs MID trên vốn 100 USD

Ba config dùng `Deposit=100`, `Leverage=1:500`, cùng khoảng `2026.08.01–12.01`, news guard tắt để đối chiếu công bằng. SAFE/mặc định giữ chain gốc, FAST nới chain + `0,6×ATR`, MID chỉ đổi `InpATRMultiplier` 1,5 → 1,0 và giữ nguyên mọi guard/chain. Mọi guard tiền giữ nguyên ở cả ba.

### Kết quả thật 08/12/2026

| Profile | Lệnh | Net | PF | DD equity | Ngày tệ nhất | Tháng có lệnh | Quyết định |
|---|---:|---:|---:|---:|---:|---|---|
| SAFE `1,5×ATR` | 42 | +5,55 | 1,12 | 12,23% | −8,35 | 08,09,10,11 | Có lệnh nhưng ít |
| FAST `0,6×ATR` | 33 | +41,75 | 1,86 | **15,12%** | **−10,08** | chỉ 08 | **Loại**: vượt daily loss 9 và DD 15% |
| MID `1,0×ATR` | **49** | +13,94 | 1,22 | 14,41% | −5,32 | 08,09,11 | **Chọn làm mặc định v6.31** |

MID thêm 7 lệnh (+16,7%) và gấp đôi net so với SAFE mà vẫn nằm trong daily loss 9 USD và DD 15%. Đổi lại: win rate giảm 54,76% → 48,98%, DD equity tăng 12,23% → 14,41%; đây là lý do không chọn FAST dù net của nó cao hơn.

```powershell
$exe = "C:\Program Files\MetaTrader 5\terminal64.exe"
$proj = "C:\Project\trade"
$term = "$env:APPDATA\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075"
Rename-Item "$proj\startup.ini" startup.ini.off
& $exe "/config:$proj\backtests\GOLD_SCALPER_V2.XAUUSD.M1.safe.ini"
& $exe "/config:$proj\backtests\GOLD_SCALPER_V2.XAUUSD.M1.fast.ini"
Rename-Item "$proj\startup.ini.off" startup.ini
Copy-Item "$term\GSV2_safe.htm","$term\GSV2_fast.htm" "$proj\backtests\reports\"
python build\report_audit.py --print
```

Tiêu chí chấp nhận không phải "net cao hơn" mà là: daily loss 9 USD không bị vượt, DD equity không chạm 15%, và có lệnh ở hơn một tháng. FAST trượt tiêu chí đầu và thứ hai; MID đạt cả ba.

Cảnh báo vận hành: `.ini` phải UTF-16LE (nếu không, terminal nạp `startup.ini` và gắn EA lên chart demo thật); trước khi chạy `/config`, mở terminal MT5 một lần để local tester agent được authorize, nếu không log sẽ báo `Core 01 tester agent authorization error` và báo cáo ra rỗng. Đã gặp lỗi này và khôi phục báo cáo rỗng trước khi chạy lại thành công. Không chạy lệnh thật.

## Audit báo cáo backtest

```bash
python build/report_audit.py            # ghi backtests/reports/audit.md
python build/report_audit.py --print    # kèm bảng tóm tắt ra màn hình
```

Script đọc trực tiếp các file `.htm` (UTF-16) trong `backtests/reports/`, lấy **bảng deals** chứ không lấy phần tóm tắt, rồi tính lại net, profit factor, drawdown trên đường cân bằng, win rate, PnL theo giờ vào lệnh và theo tháng.

Mục đích là để mọi con số trong changelog kiểm chứng được: bản v6.22 ra đúng 22 lệnh, +38,73 USD, PF 4,30, win 77,27%; bản v6.13 ra đúng 103 lệnh, −8,78 USD, PF 0,92.

Lưu ý: DD trong audit là drawdown trên **đường cân bằng** (chỉ lệnh đã đóng), nên thấp hơn DD trên equity mà tester báo — v6.22 là 3,66% cân bằng so với 5,62% equity.

## Vì sao EA vào lệnh ít

```bash
python build/entry_funnel.py            # ghi backtests/reports/funnel.md
python build/entry_funnel.py --print    # in ra màn hình
```

Script đọc log của **phiên đang chạy**, đếm lý do `SKIP` theo từng cổng, rồi in phép tính quyết định:

```
min(equity × risk%, InpMaxLossPerTradeUSD)  >=  InpATRMultiplier × ATR
```

Đây là ràng buộc cứng, không phải heuristic. `InpRiskPercent` bị chặn ở 3,0 ngay trong `OnInit`, nên trên **vốn 100 USD** trần lỗ mỗi lệnh là **3,00 USD** dù đổi bất kỳ tham số nào trong preset (con số 4,82 USD trong log cũ thuộc equity 160,68 USD). Với stop mặc định `1,0 × ATR` (v6.31), EA chỉ vào lệnh khi **ATR ≤ 300 points**; ở `0,6 × ATR` (FAST) là **≤ 500 points**. Từ v6.27 dòng log `Budget fit:` in trực tiếp hai con số 300/500 này lúc EA khởi động. ATR M1 377–786 points vẫn vượt cả hai trần, nên chưa thể nói EA sẽ vào lệnh ngay khi thị trường đang khó.

Hệ quả cần nhớ: nâng equity một mình **không** giải quyết được, vì `InpMaxLossPerTradeUSD` là trần USD cố định; chỉ khi equity vượt ~166,70 USD thì 3% equity mới lớn hơn cap 5,00 USD và cap bắt đầu đứng yên. Muốn vào lệnh ở ATR 377 points mà vẫn giữ stop 1,5×ATR phải nâng **đồng thời** equity ≥ 189 USD **và** cap ≥ 5,66 USD — nhưng v6.31 đã chọn stop 1,0×ATR để tăng tần suất mà không đụng vốn/cap.

Ba cách tăng tần suất, xếp theo mức can thiệp: hạ `InpATRMultiplier` (**đã chọn 1,0** sau A/B; 0,6 bị loại vì vượt daily loss/DD), nới chuỗi xác nhận (cắt phần lớn số phút bị chặn nhưng vẫn vô dụng khi ATR vượt trần tiền), hoặc nạp thêm vốn kèm nâng cap (cách duy nhất không đánh đổi chất lượng tín hiệu).

## Kiểm tra

```bash
python -m unittest discover -s tests -v
```

Bộ test hiện có 78 test, gồm static guard test đọc trực tiếp mã nguồn MQL5, test cấu hình backtest, test bộ phân tích báo cáo và test lịch tin — để tránh basket path bị tụt guard, parser đọc sai cột, hoặc file tin bị ghi sai định dạng mà không ai biết.

Biên dịch lại bằng MetaEditor:

```bash
"C:\Program Files\MetaTrader 5\MetaEditor64.exe" /compile:"C:\Project\trade\GOLD_SCALPER_V2.mq5" /log:"C:\Project\trade\compile_gsv2.log"
```
