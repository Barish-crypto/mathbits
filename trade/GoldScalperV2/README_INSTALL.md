# GOLD SCALPER V2 — Hướng dẫn cài đặt & vận hành

## 0. Trạng thái kiểm chứng (ĐỌC ĐẦU TIÊN)

| Hạng mục | Trạng thái |
|---|---|
| Mã nguồn MQL5 | v2.04 (`GOLD_SCALPER_V2.mq5`, `Trade.mqh`) |
| **Biên dịch MetaEditor** | **0 errors, 0 warnings** |
| **Backtest** | **Đã chạy** 2026.08.01–2026.11.27. v2.04 tách BOS → retest → nến xác nhận: `backtest_reports/GSV2_seq.htm` |
| **Kết quả** | **0 giao dịch, lợi nhuận ròng 0.00 USD.** 325 lần qua BOS, 54 lần qua retest, không lần nào qua nến xác nhận |

Chi tiết và lý do 0 lệnh nằm trong `BACKTEST_STATUS.md`. Báo cáo đó là bản v2.01, trước khi có target lời ngày. Không chạy trên tài khoản thật.

---

## 1. Cài đặt

1. Mở MetaTrader 5 → menu **File → Open Data Folder**.
2. Copy **cả 2 file** `GOLD_SCALPER_V2.mq5` và `Trade.mqh` vào `MQL5/Experts/`
   (`Trade.mqh` là bản CTrade tối giản đi kèm — **bắt buộc**, nếu thiếu sẽ lỗi include).
3. Copy `news_blackout.csv` vào `MQL5/Files/` (thư mục Files, **không phải** Experts).
4. Trong MetaEditor, mở file → nhấn **F7 (Compile)**. Đọc kỹ tab Errors/Warnings.
5. Trong MT5, chuột phải vào Expert Advisors → **Refresh**.
6. Kéo EA vào biểu đồ **XAUUSD**.

### Cấu hình bắt buộc trong tab Inputs
- `InpRiskPercent = 0.5`
- `InpDailyLossLimitUSD = 2.0`
- `InpDailyProfitTargetUSD = 2.0`
- `InpMaxTradesPerDay = 4`
- `InpMaxConsecLosses = 2`
- `InpMinRR = 2.0`
- `InpMagic` nên giữ nguyên `20261127` (tránh trùng EA khác).

### Cấu hình khuyến nghị
- Khung thời gian biểu đồ: bất kỳ (EA tự đọc H1/M5/M1).
- Bật **AutoTrading** và cho phép algo trading cho terminal.
- Vốn demo: 100 USD để kiểm tra hành vi giả định.

---

## 2. Kiến trúc module

| Module | Trách nhiệm |
|---|---|
| `TrendEngine` | EMA 50/200 trên H1 & M5, ATR M5/M1 |
| `LiquidityEngine` | Phát hiện quét đáy/đỉnh thanh khoản M5 |
| `EntryEngine` | BOS M1 → retest → nến xác nhận |
| `RiskEngine` | 0,5% equity, lỗ ngày $2, 4 lệnh/ngày, 2 thua liên tiếp. Lời đã chốt đủ target thì tắt EA |
| `BrokerEngine` | Đọc quy cách broker, `OrderCalcProfit`, `OrderCalcMargin` |
| `SpreadGuard` | Spread & thanh khoản (tick volume) |
| `NewsGuard` | Khung giờ cấm giao dịch theo CSV |
| `ExecutionEngine` | Đặt lệnh, kiểm tra retcode, BE, trailing có điều kiện |
| `TradeLogger` | Ghi `MQL5/Files/GOLD_SCALPER_V2.log` |

---

## 3. Quy trình vào lệnh

1. H1 EMA50 > EMA200 **và** M5 EMA50 > EMA200 → chỉ BUY. Ngược lại → chỉ SELL.
2. M5: nến đã đóng quét xuống dưới đáy 20 nến trước rồi đóng lại trên → liquidity sweep.
3. M1 theo thứ tự, mỗi bước một bar đã đóng: BOS phá đỉnh/đáy các nến trước, bar sau retest vùng quét, bar sau nữa mới cần nến thân > 50% range. Cửa sổ chờ là `InpBOSLookback + InpRetestLookback` phút.
4. Tính SL = 1.5 × ATR(M1), không nhỏ hơn `SYMBOL_TRADE_STOPS_LEVEL × 1.5`.
5. TP = SL_distance × 2.
6. **Bắt buộc**: `OrderCalcProfit()` ở volume tối thiểu. Nếu lỗ dự kiến > 0,5% equity → **KHÔNG GIAO DỊCH**.
7. `OrderCalcMargin()` kiểm tra margin khả dụng.
8. Gửi lệnh, kiểm tra `ResultRetcode()` và `ResultDeal()`.

---

## 4. Bảo vệ vốn (không thể tắt bằng input)

- Không Martingale, không Grid, không bình quân, không gồng lỗ.
- Mỗi lệnh có SL cố định từ lúc vào; **không bao giờ nới rộng SL**.
- Break-even chỉ dịch SL theo hướng có lợi.
- Trailing chỉ sau 1.5R và chỉ tiến về phía có lợi.
- Khi lời đã chốt tính từ lúc bật EA đạt `InpDailyProfitTargetUSD` (mặc định 2 USD), EA tự gỡ và dừng bài test. Hết dữ liệu lịch sử thì tester vẫn phải dừng, dù chưa đủ 2 USD.
- Dừng mở lệnh mới đến hết ngày khi: lỗ ≥ $2 **hoặc** đủ 4 lệnh **hoặc** 2 lệnh thua liên tiếp. Lệnh đang mở giữ SL/TP của nó. Sang ngày mới thì đếm lại.
- Một lệnh đang mở → bỏ mọi tín hiệu mới.

---

## 5. News blackout CSV

Đặt trong `MQL5/Files/news_blackout.csv`, mỗi dòng một mốc thời gian **theo giờ broker**:

```
# YYYY.MM.DD HH:MM
2026.12.04 13:30
2026.12.11 13:30
```

EA mặc định cấm giao dịch ±30 phút quanh mỗi mốc. File được reload mỗi giờ.
Nếu broker dùng giờ khác với kinh tế Mỹ, **phải tự quy đổi**.

---

## 6. Các bước kiểm chứng còn phải làm (bắt buộc trước khi dùng thật)

1. Biên dịch F7 trong MetaEditor, sửa mọi error/warning.
2. Chạy **Strategy Tester** với dữ liệu XAUUSD chất lượng cao (tick hoặc M1 real volume).
3. Tối thiểu 200 giao dịch. Nạp đủ lịch sử để đạt mẫu đó.
4. Tách **in-sample** (ví dụ 70%) / **out-of-sample** (30%), không chồng lấp.
5. Tính: Win Rate, Profit Factor, Expectancy, Max Drawdown, tổng commission+swap.
6. Chạy lại với vốn 100 USD, kiểm tra có bị từ chối lệnh do volume tối thiểu không.
7. Forward test demo ít nhất 2–4 tuần trước khi cân nhắc tiền thật.

Dùng `analyze_backtest.py` để tính các chỉ số từ file báo cáo CSV của MT5.

---

## 7. Giới hạn đã biết

- v2.01 đã biên dịch và đã backtest trên cùng kỳ 08–11/2026. Mẫu vẫn **0 lệnh**, nên Win Rate, Profit Factor và Expectancy vẫn không tồn tại.
- NewsGuard chỉ là lịch tĩnh do người dùng cung cấp; **không đọc lịch kinh tế trực tiếp**.
- Vốn 100 USD rất dễ bị chặn bởi `SYMBOL_VOLUME_MIN` của broker — EA sẽ từ chối lệnh, đây là hành vi đúng.
- Mô phỏng trong Strategy Tester không tái tạo được spread trượt và thanh khoản thực.
- M1 BOS/retest là heuristic đơn giản, chưa tối ưu theo từng broker.
- Không có slippage modeling nâng cao trong EA.
