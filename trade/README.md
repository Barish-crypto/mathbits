# GOLD SCALPER V2

EA MetaTrader 5 cho XAUUSD khung M1, phiên bản 6.13.

## Hồ sơ rủi ro

- `GSV2_100.set` — mặc định. Một lệnh tại một thời điểm, tối đa 0,25 USD mỗi lệnh. Không DCA, không fallback.
- `GSV2_BASKET.set` — opt-in. Mỗi entry là 10 lệnh 0,01 lot. Basket đóng khi lỗ 50% số dư hoặc đạt target 15% trên chi phí spread. Đây **không** phải cap 0,25 USD.

Chạy launcher:

```bat
GOLD.bat
GOLD.bat GSV2_BASKET.set
```

`GOLD.bat` biên dịch EA, cài `.ex5`, ghi cả hai preset thư mục `MQL5\Presets` của terminal, tạo `startup.ini` và khởi động MT5. Mặc định luôn là hồ sơ an toàn.

## Lịch tin tức

`news_blackout.csv` hiện không có event active. News guard sẽ chặn mọi entry ở cả hai chế độ. Để giao dịch, hãy thêm event thật theo giờ server broker hoặc chủ động tắt `InpNewsGuardEnabled` trong preset khi đã hiểu rủi ro.

## Guard được áp dụng

Cả hai chế độ đều đi qua: daily/weekly loss, drawdown, max trades/ngày, consecutive losses, daily profit pause, spread, tick volume, M1 ATR, khung giờ, news và self-monitor/safe mode. Với basket, self-monitor soát rủi ro theo ngân sách mỗi lệnh của basket (`InpBasketLossPercent / InpBasketOrders`), không dùng cap 0,25 USD.

## Kiểm tra

```bash
python -m unittest discover -s tests -v
```

Bộ test hiện có 25 test, gồm static guard test đọc trực tiếp mã nguồn MQL5 để tránh basket path bị tụt guard trong tương lai.

Biên dịch lại bằng MetaEditor:

```bash
"C:\Program Files\MetaTrader 5\MetaEditor64.exe" /compile:"C:\Project\trade\GOLD_SCALPER_V2.mq5" /log:"C:\Project\trade\compile_gsv2.log"
```
