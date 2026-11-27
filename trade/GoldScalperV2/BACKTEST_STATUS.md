# BÁO CÁO BACKTEST — GOLD SCALPER V2

**Ngày:** 2026-11-27 (cập nhật 15:50, bản v2.04)  
**Kết luận ngắn:** v2.04 đã tách thứ tự M1 thành BOS, rồi retest, rồi nến xác nhận. Backtest cùng kỳ vẫn **0 giao dịch, số dư 100.00 USD**. 325 setup qua BOS, 54 qua retest, không setup nào qua nến xác nhận trước khi hết cửa sổ 16 phút. Không có bằng chứng lợi nhuận.

## 0b. Lần chạy v2.04 (thứ tự vào lệnh)

Cùng filter nới như v2.01 (`config` trong `_installer/config_v202.ini`, report `backtest_reports/GSV2_seq.htm`). Tester chạy 1,3 giây, history quality của các lần trước vẫn là nguồn dữ liệu này.

| Bước | Số lần |
|---|---|
| BOS được chấp nhận, chuyển sang chờ retest | 325 |
| Retest được chấp nhận, chuyển sang chờ nến xác nhận | 54 |
| Bar bị loại ở nến xác nhận | 104 |
| Setup hết hạn trước khi xác nhận | 391 |
| Lệnh gửi | 0 |

Phần dưới giữ lần chạy v2.01 và v2.00 để đối chiếu.

**Ngày gốc bên dưới:** 2026-11-27 (cập nhật 15:32, bản v2.01)  
**Kết luận ngắn:** v2.01 biên dịch sạch (0 error, 0 warning) và đã backtest lại kỳ 2026.08.01–2026.11.27. **Kết quả: 0 giao dịch, số dư cuối 100.00 USD.** Không có bằng chứng EA có lợi nhuận.

## 0. Lần chạy v2.01 (sau khi sửa CheckBOS)

Cùng dữ liệu MetaQuotes-Demo, XAUUSD M1, model 1 minute OHLC, history quality 100%, 110.990 bar / 443.951 tick. Filter môi trường được nới giống lần chạy trước (`InpStartHour=0`, `InpEndHour=24`, `InpMinTickVolume=1`, `InpMaxSpreadPoints=1000`, `InpMaxATRPoints=9999`) để lệnh không bị chặn bởi spread demo trước khi tới chiến lược. Cấu hình: `_installer/config_bosfix.ini`. Báo cáo: `backtest_reports/GSV2_bosfix.htm`.

| Chỉ số | v2.00 relaxed | v2.01 |
|---|---|---|
| Giao dịch | 0 | **0** |
| Lợi nhuận ròng | 0.00 USD | **0.00 USD** |
| M1 BOS chưa xác nhận | 3.226 | **2.991** |
| M1 retest chưa xác nhận | 0 | **49** |
| Nến xác nhận bị loại | 0 | **27** |

BOS không còn là điều kiện bất khả thi: 76 bar đã qua BOS (49 dừng ở retest, 27 dừng ở nến xác nhận). Không bar nào đủ cả ba điều kiện M1, nên chưa có lệnh để kiểm chứng `Trade.mqh`, dời SL, hay chuỗi thua trên lệnh thật.

Khi thiếu `news_blackout.csv` trong sandbox tester, log ghi `WARN ... err=5004`. File có mặt thì cảnh báo không lặp.

Phần dưới đây là lần chạy v2.00, giữ lại để đối chiếu.

---

## 1. Môi trường

| Hạng mục | Trạng thái |
|---|---|
| MT5 | **Đã cài** `C:\Program Files\MetaTrader 5\` (build 6333) |
| MetaEditor | **Có**, biên dịch `0 errors, 0 warnings` → `GOLD_SCALPER_V2.ex5` (44 KB) |
| Demo account | **Có** — MetaQuotes-Demo #5059553114, vốn 100 USD |
| XAUUSD | **Có** — contract 100, tick 0.01, tickValue 1.0, volMin 0.01, stops 0, freeze 0 |
| Lịch sử | Tải được ~4 tháng (2026-08 → 2026-11), 110.990 bars M1 / 443.951 ticks, History Quality 100% |

---

## 2. Kết quả backtest (report: `backtest_reports/GSV2_backtest.htm`)

| Chỉ số | Giá trị |
|---|---|
| Giao dịch | **0** |
| Tổng lợi nhuận ròng | **0.00 USD** |
| Profit Factor | **0.00** (không có giao dịch) |
| Expectancy | **0.00** |
| Max Drawdown | **0.00 USD (0.00%)** |
| Tổng phí | **0.00 USD** |
| Win Rate | **Không xác định** (mẫu rỗng) |
| Kết thúc | Balance 100.00 USD |

**Yêu cầu ≥200 giao dịch: KHÔNG ĐẠT.**

---

## 3. Tại sao 0 giao dịch — phân tích từ log tester

Log: `Tester/logs/20261127.log` và `Agent-127.0.0.1-3000/logs/20261127.log`.

EA chạy đúng (OnInit → OnTick → OnDeinit), nhưng mọi bar đều bị bộ lọc từ chối:

| Lý do skip | Số lần (lần chạy relaxed) |
|---|---|
| Không có M5 liquidity sweep | 58.944 |
| Multi-timeframe trend conflict/neutral | 44.025 |
| Sweep hướng ngược xu hướng | 4.795 |
| M1 BOS chưa xác nhận | 3.226 |

### Các filter môi trường demo (lần chạy mặc định)
- **Khung giờ** 7–20: server time ghi nhận 20–21 → "Outside trading session" 43.982 lần.
- **Spread vàng demo** ~258–261 điểm > ngưỡng 50 → bị chặn.
- **Tick volume M1** 13–29 < ngưỡng 30 → bị chặn.
- **ATR** 600–1000 điểm > ngưỡng 600 → bị chặn.

### Lần chạy "relaxed"
Tôi đã chạy lần 2 với `InpStartHour=0, InpEndHour=24, InpMinTickVolume=1, InpMaxSpreadPoints=1000, InpMaxATRPoints=9999` (`_installer/config_relaxed.ini`). **Vẫn 0 giao dịch** vì các filter chiến lược cốt lõi (H1+M5 cùng hướng + M5 sweep + M1 BOS/retest) không có cơ hội hội tụ trong 4 tháng dữ liệu.

**Không nới các điều kiện chiến lược cốt lõi để ép có lệnh** — điều đó vi phạm nguyên tắc "không đánh đổi an toàn tài khoản để tăng số lượng giao dịch".

---

## 4. Kết luận trung thực

- EA **biên dịch sạch** và **chạy ổn định** trong tester (test passed, shutdown đúng).
- EA **không tạo ra giao dịch nào** trên dữ liệu MetaQuotes-Demo 4 tháng, chủ yếu do chiến lược rất chọn lọc + đặc thù spread/volume của demo.
- **Không có số liệu Win Rate / Profit Factor / Expectancy / Drawdown có ý nghĩa** vì mẫu rỗng.
- **Không tuyên bố EA có lợi nhuận.**
- Cần dữ liệu dài hơn (nhiều năm, từ broker có lịch sử sâu) và/hoặc broker có spread vàng thật (~20–50 điểm) để đánh giá đúng.

---

## 5. File bàn giao

- `backtest_reports/GSV2_backtest.htm` — report chạy mặc định
- `backtest_reports/GSV2_relaxed.htm` — report chạy filter nới
- `_installer/config_backtest.ini`, `_installer/config_relaxed.ini` — cấu hình tái hiện
- `backtest_reports/GSV2_backtest.png` — biểu đồ equity (phẳng 100 USD)

---

## 6. Giới hạn chưa kiểm chứng

1. Chưa có mẫu giao dịch → mọi nhận định về hiệu suất đều vô hiệu.
2. `Trade.mqh` nội bộ chưa được exercise bằng lệnh thật (vì 0 lệnh).
3. MetaQuotes-Demo spread vàng bất thường (~260 điểm) — không đại diện broker thật.
4. Lịch sử chỉ ~4 tháng — không đủ cho IS/OOS sau khi lọc.
5. Slippage/requote/partial fill chưa được kiểm tra.
6. Magic conflict, news CSV múi giờ: chưa kiểm chứng.

---

## 7. Tuyên bố

EA là công cụ nghiên cứu, **chưa chứng minh lợi nhuận**. Bảo toàn vốn được ưu tiên: không có tín hiệu đạt chuẩn thì đứng ngoài — và backtest này cho thấy EA đúng là đã đứng ngoài.
