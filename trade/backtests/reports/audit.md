# Audit báo cáo backtest

Sinh tự động bởi `build/report_audit.py` từ các file `.htm` trong `backtests/reports/`.
Mọi con số dưới đây được tính lại từ bảng deals, không lấy từ phần tóm tắt của báo cáo.

> **DD ở đây là drawdown trên đường cân bằng** (chỉ tính lệnh đã đóng). Báo cáo của tester ghi drawdown trên equity, nên số equity thường cao hơn — ví dụ bản mới nhất: 3,66% cân bằng so với 5,62% equity trong changelog. Cả hai đúng, chỉ khác cách đo.

## 1. So sánh các bản

| File | Profile | Lệnh | Net | PF | DD cân bằng | Win |
|---|---|---:|---:|---:|---:|---:|
| GSV2_basket.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.13.htm | basket | 420 | -7.90 | 0.91 | 50.00% | 97.62% |
| GSV2_basket_v6.14.htm | basket | 120 | +4.70 | 1.25 | 14.98% | 95.83% |
| GSV2_basket_v6.15.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.16.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.17.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.18.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.19.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.20.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_basket_v6.21.htm | basket | 120 | +5.55 | 1.30 | 14.98% | 95.83% |
| GSV2_safe.htm | safe | 22 | +38.73 | 4.30 | 3.66% | 77.27% |
| GSV2_safe_v6.13.htm | safe | 103 | -8.78 | 0.92 | 14.91% | 50.98% |
| GSV2_safe_v6.15.htm | safe | 41 | +7.30 | 1.16 | 7.87% | 56.10% |
| GSV2_safe_v6.16.htm | safe | 38 | +19.32 | 1.56 | 6.60% | 63.16% |
| GSV2_safe_v6.17.htm | safe | 24 | +21.19 | 2.13 | 4.10% | 66.67% |
| GSV2_safe_v6.18.htm | safe | 21 | +21.94 | 2.32 | 4.10% | 66.67% |
| GSV2_safe_v6.19.htm | safe | 22 | +26.80 | 2.91 | 5.62% | 72.73% |
| GSV2_safe_v6.20.htm | safe | 23 | +31.77 | 3.26 | 5.51% | 73.91% |
| GSV2_safe_v6.21.htm | safe | 22 | +34.65 | 3.95 | 3.75% | 77.27% |

## 2. PnL theo giờ — mẫu lớn nhất không lọc giờ (6.13, 103 lệnh)

Đây là bản duy nhất có mẫu đủ lớn và **chưa** chặn giờ nào, nên dùng để đánh giá giờ thay vì cộng dồn nhiều bản (cộng dồn sẽ đếm trùng cùng một lệnh ở nhiều bản).

| Giờ | Số lệnh | Net | Win |
|---:|---:|---:|---:|
| 07 | 53 | +9.64 | 54.7% |
| 08 | 17 | -14.48 | 35.3% |
| 09 | 3 | -1.81 | 33.3% |
| 10 | 8 | +2.45 | 50.0% |
| 11 | 7 | +1.72 | 71.4% |
| 12 | 5 | +0.22 | 60.0% |
| 13 | 2 | -2.18 | 0.0% |
| 14 | 2 | -0.14 | 50.0% |
| 18 | 1 | +4.43 | 100.0% |
| 19 | 5 | -8.63 | 40.0% |

## 3. Độ ổn định của các giờ đang bị chặn (11, 12, 14)

Cùng một giờ nhưng khác phiên bản cho dấu khác nhau nghĩa là mẫu quá nhỏ, không phải quy luật.

| Bản | Lệnh | 11h | 12h | 14h |
|---|---:|---:|---:|---:|
| latest | 22 | — | — | — |
| 6.13 | 103 | +1.72 (n=7) | +0.22 (n=5) | -0.14 (n=2) |
| 6.15 | 41 | -3.38 (n=7) | -9.62 (n=5) | +1.79 (n=2) |
| 6.16 | 38 | -2.08 (n=8) | -7.17 (n=7) | +1.79 (n=2) |
| 6.17 | 24 | — | — | -1.59 (n=5) |
| 6.18 | 21 | — | — | — |
| 6.19 | 22 | — | — | — |
| 6.20 | 23 | — | — | — |
| 6.21 | 22 | — | — | — |

## 4. PnL theo tháng

| Tháng | latest | 6.13 | 6.15 | 6.16 | 6.17 | 6.18 | 6.19 | 6.20 | 6.21 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2026-08 | +12.70 | +0.25 | +4.37 | +4.30 | +5.24 | +5.12 | +10.90 | +10.90 | +10.90 |
| 2026-09 | +19.76 | +1.98 | +0.89 | +9.77 | +12.87 | +12.87 | +15.67 | +18.36 | +18.36 |
| 2026-10 | +5.17 | -8.60 | +2.67 | +5.88 | +7.34 | +3.87 | -0.41 | +1.87 | +4.75 |
| 2026-11 | +1.10 | -2.41 | -0.63 | -0.63 | -4.26 | +0.08 | +0.64 | +0.64 | +0.64 |

## 5. Bản mới nhất của mỗi profile

### GSV2_safe_v6.21.htm

- Tham số: BOS=7, trail=0.25, skip=11,12,14, end=15
- Lệnh: **22**, deals: 45
- Net: **+34.65 USD**, kết thúc: 134.65 USD
- PF: **3.95** (lãi gộp 46.39 / lỗ gộp 11.74)
- DD cân bằng: **3.75%**, win: **77.27%**
- Theo giờ: 07h: +10.45 (n=6); 08h: +3.83 (n=3); 09h: +3.32 (n=2); 10h: +8.73 (n=6); 13h: +8.32 (n=5)

### GSV2_basket_v6.21.htm

- Tham số: BOS=7, trail=0.25, skip=11,12,14, end=15
- Lệnh: **120**, deals: 241
- Net: **+5.55 USD**, kết thúc: 105.55 USD
- PF: **1.30** (lãi gộp 24.15 / lỗ gộp 18.60)
- DD cân bằng: **14.98%**, win: **95.83%**
- Theo giờ: 07h: +1.11 (n=24)

## 6. Kết luận kiểm chứng

- **11h**: dấu đổi giữa các bản → không đủ bằng chứng để chặn.
- **12h**: dấu đổi giữa các bản → không đủ bằng chứng để chặn.
- **14h**: dấu đổi giữa các bản → không đủ bằng chứng để chặn.

Kết luận tổng: chuỗi `InpSkipHours=11,12,14` hiện dựa trên mẫu rất nhỏ và không ổn định. Không nên siết thêm giờ; việc cần làm là chạy lại **có và không có** bộ lọc này trên cùng một walk-forward đủ dài rồi so sánh, thay vì thêm giờ dựa trên vài lệnh lẻ.

## 7. A/B bộ lọc giờ trên từng cửa sổ

Chưa có báo cáo walk-forward. Sinh cấu hình rồi chạy một lần:

```bash
python build/make_walk_forward_configs.py
backtests\wf\run_all.bat
python build/report_audit.py
```

## 8. Basket stop: 9% / 12% / 15% số dư

Chưa có báo cáo. Các file `bs_*.ini` đã nằm trong `backtests/wf/`; chạy `run_all.bat` rồi chạy lại script này.

