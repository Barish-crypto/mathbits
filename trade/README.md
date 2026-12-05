# GOLD SCALPER V2

EA MetaTrader 5 cho XAUUSD khung M1, phiên bản 6.13.

## Hồ sơ rủi ro

- `GSV2_100.set` — mặc định. Một lệnh tại một thời điểm, tối đa 0,25 USD mỗi lệnh. Không DCA, không fallback.
- `GSV2_BASKET.set` — opt-in. Mỗi entry là 10 lệnh 0,01 lot. Basket đóng khi lỗ 50% số dư hoặc đạt target 15% trên chi phí spread. Đây **không** phải cap 0,25 USD.
- `GSV2_SMOKE.set` — **demo only**. Giống `GSV2_100.set` nhưng tắt news guard để kiểm tra luồng chạy trong thời gian ngắn. Không dùng cho live.

Chạy launcher:

```bat
GOLD.bat
GOLD_BASKET.bat
GOLD_SMOKE.bat
```

Có thể chọn trực tiếp: `GOLD.bat GSV2_BASKET.set` hoặc `GOLD.bat GSV2_SMOKE.set`.

`GOLD.bat` biên dịch EA, cài `.ex5`, ghi cả ba preset thư mục `MQL5\Presets` của terminal, tạo `startup.ini` và khởi động MT5. Mặc định luôn là hồ sơ an toàn.

## Lịch tin tức

`news_blackout.csv` hiện không có event active. News guard sẽ chặn mọi entry ở cả hai chế độ thật. Để giao dịch, hãy thêm event thật theo giờ server broker, hoặc dùng `GSV2_SMOKE.set` cho demo test ngắn hạn.

## Contract broker đã kiểm tra

Log EA hiện có tại terminal cho biết:

```text
currency=USD scale=1 size=100.00 minVol=0.0100 step=0.0100 lossPer1.0atMin=1.0000
spread=0.15000 ... 0.23000
```

Đây là XAUUSD chuẩn 100 oz: ở volume tối thiểu 0,01, mỗi 1.0 USD biến động giá tương đương 1 USD lỗ. Với stop ATR thường gặp, lỗ tối thiểu là **2,6–4,5 USD**, trong khi cap là **0,25 USD**. EA đã ghi `NO TRADE` và tính ra mức volume cho phép chỉ **0,0557–0,0958 oz**, thấp hơn minimum 1 oz của broker.

Kết luận: `GSV2_100.set` không thể vào lệnh trên broker này. Đây là hành vi đúng của guard, không phải lỗi EA. Muốn giao dịch single-order cần tài khoản có contract nhỏ hơn (cent/oz) hoặc chấp nhận nâng cap rủi ro lên mức broker hỗ trợ.

## Guard được áp dụng

Cả hai chế độ đều đi qua: daily/weekly loss, drawdown, max trades/ngày, consecutive losses, daily profit pause, spread, tick volume, M1 ATR, khung giờ, news và self-monitor/safe mode. Với basket, self-monitor soát rủi ro theo ngân sách mỗi lệnh của basket (`InpBasketLossPercent / InpBasketOrders`), không dùng cap 0,25 USD.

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
| `GSV2_100.set` | 0 | 0.00 | 0.00 | 0.00% | Cap 0,25 USD chặn stop ATR; lỗ tối thiểu 1,4–4,5 USD |
| `GSV2_BASKET.set` | 279 basket / 558 deals | -55.87 | 0.53 | 70.48% | Vào lệnh được nhưng lỗ ròng; win 92,83% mà lỗ trung bình -5,94 USD |

Ở 1:500, margin basket ~7,3 USD/lệnh × 10 ≈ 73 USD nên đã vừa với deposit 100 USD. Blocker giờ chuyển từ **margin** sang **chất lượng tín hiệu và cấu trúc TP/SL**: chuỗi 10 lỗ liên tiếp làm mất 74,70 USD. Muốn single-order chạy vẫn cần nâng cap; muốn basket có lãi cần chỉnh entry/TP/stop, không phải nới rủi ro ngầm.

## Kiểm tra

```bash
python -m unittest discover -s tests -v
```

Bộ test hiện có 31 test, gồm static guard test đọc trực tiếp mã nguồn MQL5 và test cấu hình backtest để tránh basket path bị tụt guard trong tương lai.

Biên dịch lại bằng MetaEditor:

```bash
"C:\Program Files\MetaTrader 5\MetaEditor64.exe" /compile:"C:\Project\trade\GOLD_SCALPER_V2.mq5" /log:"C:\Project\trade\compile_gsv2.log"
```
