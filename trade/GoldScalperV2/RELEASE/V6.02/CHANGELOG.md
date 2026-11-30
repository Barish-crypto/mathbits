# CHANGELOG — GOLD SCALPER V2

## [6.02] - 2026-11-30
### Sửa lỗi bắt buộc
- **FIX-01 (`GOLD_SCALPER_V2.mq5`)**: Giới hạn trần lỗ lệnh tối thiểu theo `min(InpMaxLossPerTradeUSD, Equity * InpRiskPercent%)` và làm tròn xuống theo `tick_size` trong `TryOpenMarket()` và `EntryStopDistance()`, tránh khóa giao dịch vĩnh viễn trên tài khoản 100 USD sau lệnh thua đầu tiên khi equity giảm xuống dưới 100 USD.
- **FIX-02 (`CRiskEngine::RefreshDailyState`)**: Lọc `deal_time >= day_start` và tách theo `DEAL_POSITION_ID` khi đếm chuỗi thua liên tiếp (`consec`), đảm bảo reset đúng khi sang ngày mới.
- **FIX-03 (`CRiskEngine::RefreshDailyState` / `CanTrade`)**: Tách trạng thái lỗi `HistorySelect()` tạm thời (`m_history_ok`) khỏi `m_halted`, tránh khóa EA cả ngày khi mất kết nối thoáng qua.
- **FIX-04 (`CExecutionEngine::ManagePositions`)**: Bổ sung kiểm tra trực tiếp `SYMBOL_TRADE_STOPS_LEVEL` và `SYMBOL_TRADE_FREEZE_LEVEL` trước `PositionModify()`, thêm bước đệm `0.5 * point` và `tick_size` cho Break-Even, throttle lỗi modify 2 giây, ghi log `ERROR` khi `PositionClose()` thất bại, và chỉ log `"Move stalled"` sau khi `PositionModify()` thành công.
- **FIX-05 (`CExecutionEngine::OpenPosition`, `Trade.mqh`)**: Bổ sung `CTrade::ResultVolume()`, xác minh vị thế thực tế (`POSITION_PRICE_OPEN`, `POSITION_SL`, `POSITION_VOLUME`, `POSITION_IDENTIFIER`), xử lý trường hợp `TRADE_RETCODE_PLACED` (`deal == 0`), và tự động gắn lại SL hoặc đóng khẩn cấp nếu broker mở lệnh không có SL.
- **FIX-06 (`CExecutionEngine::ClosedNet` / `OnPositionClosed`)**: Cộng đủ lãi/lỗ + swap + commission của toàn bộ deal `IN`/`OUT` theo `POSITION_IDENTIFIER`; không ghi nhãn giả `-1.0` vào `setup_examples` khi `known == false` mà đưa vào hàng đợi `PopResolvedClose()` thử lại ở các tick sau.
- **FIX-07 (`CExecutionEngine::LossCapDistance` / `ManagePositions`)**: Truyền `POSITION_VOLUME` thực tế vào `LossCapDistance()`, chỉ lưu `SaveRiskDistance()` sau khi `PositionModify()` thành công, và bổ sung fallback `R` khi SL ở đúng điểm hòa vốn (`sl == open`) sau restart.
- **FIX-08 (`OnTick`)**: Kiểm tra `stop_dist <= 0.0` trước `MeasuredPullback()` để ghi đúng lý do `[SKIP]`.

### Cải thiện độ an toàn
- **SAFE-01 (`OnTick`, `TryOpenMarket`)**: Kích hoạt lại bộ lọc biến động `InpMinATRPoints` / `InpMaxATRPoints` và từ chối vào lệnh nếu `sl_dist <= spread_price`.
- **SAFE-02 (`OnInit`, `OnDeinit`, `OnTick`)**: Chặn tài khoản Netting (`ACCOUNT_MARGIN_MODE_RETAIL_NETTING`), thêm khóa đơn thể `GlobalVariable` theo `(login, symbol, magic)` chống chạy trùng nhiều chart (bỏ qua trong `MQL_TESTER`), kiểm tra `TERMINAL_TRADE_ALLOWED` / `MQL_TRADE_ALLOWED` / `SYMBOL_TRADE_MODE_FULL`, và gọi `g_broker.Refresh(false)` mỗi nến M1 mới.
- **SAFE-03 (`CRiskEngine`)**: Điều chỉnh `m_peak_equity` theo giao dịch nạp/rút (`DEAL_TYPE_BALANCE` / `DEAL_TYPE_CREDIT`) qua `GSV2_BAL_*` để rút lãi không kích hoạt khóa Peak Drawdown 8%.
- **SAFE-04 (`SetupScore`, `CExecutionEngine::RestoreLastExitToday`)**: Cô lập file `setup_pending_<login>_<symbol>_<magic>.csv` và `setup_examples_<login>_<symbol>_<magic>.csv` kèm đối chiếu `position_id`; khôi phục `m_last_exit_*` sau restart và đồng bộ hệ giá `Bid`/`Ask` trong `SameSideIsChasing()`.
- **SAFE-05 (`TimeFilterOK`, `CNewsGuard::Reload`)**: Hỗ trợ khung giờ giao dịch qua đêm khi `InpStartHour > InpEndHour` và cảnh báo rõ nếu file tin tức có 0 sự kiện hoạt động.

### Cải thiện hiệu suất & vận hành
- **PERF-01 (`CTrendEngine`)**: Cache kết quả xu hướng 5 khung theo nến M1 mới (`UpdateCache()`) và nạp 450 nến M15 cho `ComputeTrendM45()`.
- **PERF-02 (`CTradeLogger`, `LoadSetupRows`, `FitSetupScore`)**: Mở log ở chế độ append + `FileFlush()`, cấp phát mảng `LoadSetupRows()` theo block (`reserve = 64`), và trượt cửa sổ huấn luyện `FitSetupScore()` trên tối đa 200 lệnh gần nhất.

## [6.01] - 2026-11-30 (Baseline)
- Bản gốc trước khi audit và nâng cấp V6.02 (lưu tại `backups/v6.01_baseline_20261130/`).
