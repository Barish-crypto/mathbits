# Vì sao EA vào lệnh ít

Sinh tự động bởi `build/entry_funnel.py` từ log của phiên đang chạy.
Mỗi nến M1 EA ghi đúng một dòng `SKIP`, nên tỉ lệ dưới đây là **phần trăm số phút được xét**, không phải phần trăm số tín hiệu.

## 1. Cổng nào đang chặn

| Cổng | Số phút | Tỉ lệ |
|---|---:|---:|
| Chain | 390 | 90.5% |
| Volatility | 20 | 4.6% |
| Setup | 18 | 4.2% |
| Other | 2 | 0.5% |
| Money | 1 | 0.2% |
| **Tổng** | **431** | **100%** |

### Chi tiết

| Lý do | Số phút | Tỉ lệ |
|---|---:|---:|
| M1 BOS not confirmed | 259 | 60.1% |
| M1 retest not confirmed | 97 | 22.5% |
| M1 confirmation candle rejected | 27 | 6.3% |
| Waiting for an M5 liquidity sweep | 18 | 4.2% |
| Waiting for a one-minute pullback | 4 | 0.9% |
| Setup expired before M1 confirmation | 2 | 0.5% |
| Price has not pulled back after the last exit | 2 | 0.5% |
| M1 ATR 609.5 points outside [20, 600] | 1 | 0.2% |
| M1 ATR 616.3 points outside [20, 600] | 1 | 0.2% |
| M1 ATR 605.0 points outside [20, 600] | 1 | 0.2% |
| M1 ATR 623.1 points outside [20, 600] | 1 | 0.2% |
| M1 ATR 629.4 points outside [20, 600] | 1 | 0.2% |

## 2. Phép tính quyết định

Một lệnh chỉ tồn tại được khi

```
min(equity × risk%, InpMaxLossPerTradeUSD)  >=  InpATRMultiplier × ATR
```

Tham số đang chạy: `InpRiskPercent=3.00`, `InpMaxLossPerTradeUSD=5.00`, `InpATRMultiplier=1.50`.

- Equity suy ra từ log: **160.68 USD** (từ budget 4.8204 USD).
- Ngân sách 3%: **4.8204 USD**; trần cứng `InpMaxLossPerTradeUSD`: **5.00 USD** → trần hiệu dụng **4.8204 USD** (đang bị chặn bởi **risk%**).
- Stop tối đa = trần hiệu dụng = **4.8204 USD** giá.
- Suy ra ATR tối đa để vào được lệnh: **321 points** (3.2136 USD).
- ATR suy ra từ lệnh đã được xét: **377 points** (3.77 USD) → cần stop **5.66 USD**.
- ATR cao nhất trong log: **786 points** (7.86 USD) → cần stop **11.78 USD** (đỉnh biến động, không phải trường hợp điển hình).
- Dòng `NO TRADE` thật trong log: stop **5.6571 USD** > budget **4.8204 USD**.

→ **Không thể vào lệnh.** Stop bắt buộc lớn hơn trần hiệu dụng.

Điểm quan trọng: trên tài khoản này `InpRiskPercent` bị chặn cứng ở 3.0 ngay trong `OnInit`, nên **không tham số nào trong preset nâng được trần 4,82 USD** — trừ `InpATRMultiplier`.

## 3. Cần bao nhiêu để chạy được ở ATR hiện tại

| Equity | Trần hiệu dụng | ATR tối đa (points) | Cần stop | Đủ? | Bị chặn bởi |
|---:|---:|---:|---:|:--:|---|
| 100 | 3.00 | 200 | 5.66 | **không** | risk% |
| 150 | 4.50 | 300 | 5.66 | **không** | risk% |
| 200 | 5.00 | 333 | 5.66 | **không** | MaxLossPerTradeUSD |
| 300 | 5.00 | 333 | 5.66 | **không** | MaxLossPerTradeUSD |
| 400 | 5.00 | 333 | 5.66 | **không** | MaxLossPerTradeUSD |
| 500 | 5.00 | 333 | 5.66 | **không** | MaxLossPerTradeUSD |
| 1000 | 5.00 | 333 | 5.66 | **không** | MaxLossPerTradeUSD |
| 2000 | 5.00 | 333 | 5.66 | **không** | MaxLossPerTradeUSD |

Bảng này cho thấy hai điều ít ai để ý:

1. Nâng equity một mình **không** giúp gì, vì `InpMaxLossPerTradeUSD` là trần USD cố định. Equity vượt ~167 USD là trần đứng lại ở 5,00 USD.
2. Muốn vào lệnh ở ATR 377 points thì phải nâng **cả** equity **và** `InpMaxLossPerTradeUSD` lên trên 5.66 USD.

## 4. Ba cách tăng tần suất, xếp theo mức độ can thiệp

| Cách | Tác động lên tần suất | Cái giá |
|---|---|---|
| Hạ `InpATRMultiplier` 1,5 → 0,6 | Stop vừa trần 4,82 USD ở ATR tới ~800 points, tức vào được ngay hôm nay | Stop nằm trong nhiễu M1; chưa có backtest |
| Nới chuỗi xác nhận (`InpBOSLookback` 7→3, `InpRetestTolerancePts` 15→40, `InpConfirmBodyMin` 0,25→0,10) | Cắt phần lớn 88% số phút bị chặn | Nhiều tín hiệu giả; **vẫn vô dụng** khi ATR vượt trần tiền |
| Nạp thêm vốn + nâng `InpMaxLossPerTradeUSD` | Giữ nguyên chất lượng tín hiệu | Cần equity ≥ 189 USD **và** cap ≥ 5.66 USD |

Cách 1 và 2 không loại trừ nhau. Cách 3 là cách duy nhất **không** đánh đổi chất lượng.

