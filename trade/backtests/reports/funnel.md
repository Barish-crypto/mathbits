# Vì sao EA vào lệnh ít

Sinh tự động bởi `build/entry_funnel.py` từ log của phiên đang chạy.
Mỗi nến M1 EA ghi đúng một dòng `SKIP`, nên tỉ lệ dưới đây là **phần trăm số phút được xét**, không phải phần trăm số tín hiệu.

## 1. Cổng nào đang chặn

| Cổng | Số phút | Tỉ lệ |
|---|---:|---:|
| Livermore | 31 | 100.0% |
| **Tổng** | **31** | **100%** |

### Chi tiết

| Lý do | Số phút | Tỉ lệ |
|---|---:|---:|
| Livermore setup rejected: D1/H1 trend neutral | 31 | 100.0% |

## 2. Phép tính quyết định

Một lệnh chỉ tồn tại được khi

```
min(equity × risk%, InpMaxLossPerTradeUSD)  >=  InpATRMultiplier × ATR
```

Tham số đang chạy: `InpRiskPercent=3.00`, `InpMaxLossPerTradeUSD=5.00`, `InpATRMultiplier=1.00`.

## 4. Ba cách tăng tần suất, xếp theo mức độ can thiệp

| Cách | Tác động lên tần suất | Cái giá |
|---|---|---|
| Hạ `InpATRMultiplier` 1,0 → 0,6 | Stop vừa trần 4,82 USD ở ATR tới ~800 points, tức vào được ngay hôm nay | Đã backtest nhưng VI PHẠM daily loss 9 USD và DD 15%; chỉ demo |
| Nới chuỗi xác nhận (`InpBOSLookback` 7→3, `InpRetestTolerancePts` 15→40, `InpConfirmBodyMin` 0,25→0,10) | Cắt phần lớn 88% số phút bị chặn | Nhiều tín hiệu giả; **vẫn vô dụng** khi ATR vượt trần tiền |
| Nạp thêm vốn + nâng `InpMaxLossPerTradeUSD` | Giữ nguyên chất lượng tín hiệu | Cần equity ≥ 200 USD **và** cap ≥ 6.00 USD |

Cách 1 và 2 không loại trừ nhau. Cách 3 là cách duy nhất **không** đánh đổi chất lượng.

