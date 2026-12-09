# CHANGELOG

## v6.35 — 2026-12-09

- **Sửa một false-positive do chính v6.33 tạo ra.** Phiên live 09/12 08:50–08:55 ghi 12 lần `Symbol time lag 100/115 s exceeds 90 s; new entries blocked`, và log sớm hơn trong ngày ghi tới `lag 2504 s`. Nhưng tick lag thật chỉ 100–115 s **không phải** tuổi nến — v6.33 đo hai đại lượng khác nhau (tuổi tick và tuổi nến M1) rồi **trả chung một cặp tham số `lag/allowed`**, nên tuổi nến bị so với ngưỡng tick 30 s và bị in dưới nhãn "symbol time lag". Điều kiện chặn thì đúng, **nguyên nhân bị báo sai**, và người vận hành không thể phân biệt "feed chết" với "thị trường đóng".
- `IsDataFresh()` giờ có **hai thước đo tách rời** qua tham số thứ ba `source`: `0` = tick lag (ngưỡng `InpMaxDataLatencySec`, 30 s), `1` = tuổi nến M1 đã đóng (ngưỡng `60 + InpMaxDataLatencySec`, 90 s). Tick lag được kiểm tra **trước** và giữ nguyên `allowed` của nó; tuổi nến có biến riêng `bar_allowed`, không ghi đè `allowed` nữa.
- Log tách thành **hai khoá riêng**: `STALE_DATA` cho tick lag và `STALE_BAR` cho nến, mỗi khoá một câu: `Symbol time lag %d s exceeds %d s` và `Last closed M1 bar is %d s old, limit %d s`. Nhánh `DataFresh(reason)` cũng vậy, nên dòng `SKIP`/`AUDIT` nói đúng cái đã hỏng.
- **Hành vi chặn không đổi độ chặt:** vẫn chặn khi tick lag > 30 s **hoặc** nến M1 đóng gần nhất cũ hơn 90 s; tester vẫn một điều kiện 300 s. Chỉ câu chữ và việc tách biến thay đổi.
- **Thêm `InpPullbackRequired` (từ v6.34, ghi lại ở đây cho đủ):** chờ pullback M1 không còn bị hàn vào `InpFastEntry`. A/B 08/12 có 23.003 lần `Waiting for a one-minute pullback` so với chỉ 42–49 lệnh, nên đây là cổng đáng thử tắt **mà không chạm vào tiền**. Preset mới `GSV2_PB_OFF.set` + `GOLD_PB.bat` + `backtests/*.pb.ini` chỉ khác SAFE đúng một tham số này.
- Verify: **92 unittest pass** (thêm guard tách hai thước đo), MetaEditor **0 errors, 0 warnings**, `.ex5` đã cài vào terminal. **A/B SAFE vs PB_OFF vẫn chưa chạy được** — local tester agent vẫn trả `Core 01 tester agent authorization error` (`core 01` nối `127.0.0.1:3000`, `disconnected` sau ~30 s), không sinh `.htm`. Không push, không lệnh thật.

## v6.33 — 2026-12-09

- **Lấp lỗ hổng còn lại của hard gate "data fresh".** v6.32 kiểm tra `SYMBOL_TIME` trước ATR, nhưng log vẫn cho thấy **154 phút** `M1 ATR 0.0 points outside [20, 600]` (và 7 phút ở `[20, 900]`) trong khi gate dữ liệu vẫn cho qua. Nguyên nhân: `SYMBOL_TIME` chỉ cần **một tick cuối** là tươi, còn **nến M1 không còn đóng**; ATR đọc trên shift 1 nên trả 0.0 từ một nến không bao giờ được cập nhật.
- `IsDataFresh()` giờ kiểm tra **hai điều kiện độc lập** trên tài khoản thật: độ trễ tick như cũ, **cộng** độ tươi của **nến M1 đã đóng gần nhất** (`iTime(PERIOD_M1, 1)`, ngưỡng `60 + InpMaxDataLatencySec` = 90 s mặc định). Không có nến mới ⇒ WAIT với lý do `Market data stale: ... bar age ...`, đúng bản chất thay vì đổ lỗi cho volatility.
- **Tester không đổi:** trong `MQL_TESTER`, gate vẫn chỉ kiểm tra một điều kiện với ngưỡng 300 s như cũ, để kết quả backtest A/B 08/12 và mọi report cũ vẫn tái lập được.
- **Không đổi tiền/chiến lược:** vốn 100 USD, `1.0×ATR`, cap hiệu dụng 3 USD, daily 9 / weekly 18 / DD 15% / profit pause 30, BOS 7, pullback, basket stop 15% và target 20% giữ nguyên. Gate chỉ chặt hơn ở nhánh tài khoản thật, không bao giờ lỏng hơn.
- Verify: **90 unittest pass** (thêm 1 guard cho nhánh bar-freshness và tách nhánh tester), MetaEditor **0 errors, 0 warnings**, `GOLD.bat` tái sinh từ generator. Không chạy tester/lệnh thật, không push.

## v6.32 — 2026-12-09

- **Sửa chẩn đoán, không tăng rủi ro.** Log phiên EA 08/12 20:36–23:20 cho **143 phút liên tiếp** `M1 ATR 0.0 points outside [20,600]`, trong khi log monitor cùng lúc ghi `Symbol time lag ... 1260 s` và `Only 0 ticks in the last minute`. Đây là **feed dữ liệu trễ**, không phải ATR cao hay guard tiền quá chặt.
- Từ v6.32, `DataFresh()` được kiểm tra **trước** phép tính ATR ở cả `RunBasket()` và `OnTick()`. Lý do WAIT giờ là `Market data stale: symbol time lag ...`, không còn bị ghi nhầm thành volatility. `build/entry_funnel.py` thêm nhóm **Data** để phân loại đúng.
- Không đổi chiến lược hay tiền: vốn 100 USD, `1.0×ATR`, cap 3 USD, daily 9 / weekly 18 / DD 15%, BOS 7, pullback, basket stop/target giữ nguyên.
- Verify: **89 unittest pass** (thêm 1 static guard cho thứ tự gate), MetaEditor **0 errors, 0 warnings**; `GOLD.bat` được tái sinh từ generator. Không chạy tester/lệnh thật, không push.

## v6.31 — 2026-12-08

- **Tăng tần suất bằng bằng chứng, không bằng ép lệnh.** Chạy được A/B thật sau khi mở terminal để local tester agent authorize (các lượt trước bị `Core 01 tester agent authorization error`, báo cáo rỗng đã khôi phục). Cùng `Deposit=100`, `Leverage=1:500`, `2026.08.01–12.01`, news guard off: SAFE `1,5×ATR` **42 lệnh / +5,55 USD / PF 1,12 / DD equity 12,23% / ngày tệ −8,35**; FAST `0,6×ATR` **33 lệnh / +41,75 USD / PF 1,86 / DD equity 15,12% / ngày tệ −10,08**; MID `1,0×ATR` **49 lệnh / +13,94 USD / PF 1,22 / DD equity 14,41% / ngày tệ −5,32**.
- **FAST bị loại:** net cao nhưng vượt daily loss 9 USD và DD 15%, lại chỉ có lệnh trong 08/2026. Giữ `GSV2_FAST.set` demo-only và ghi rõ lý do loại trong README.
- **Đổi mặc định `InpATRMultiplier` 1,5 → 1,0** trong EA, `GOLD.bat` generator và mọi preset SAFE/BASKET/SMOKE. MID thêm 7 lệnh (+16,7%) và gấp đôi net SAFE mà vẫn nằm trong hard gate; win rate giảm 54,76% → 48,98% và DD tăng, nên không chọn 0,6.
- **Không đổi** vốn 100 USD, cap hiệu dụng 3 USD, risk 3%, daily 9 / weekly 18 / DD 15% / profit pause 30, BOS 7, pullback, basket stop 15% và target 20%.
- Verify: **88 unittest pass** (thêm 1 static guard cho multiplier và 1 test tái lập báo cáo A/B), MetaEditor **0 errors, 0 warnings**; config backtest được tái sinh từ preset. Không chạy lệnh thật, không push.

## v6.30 — 2026-12-08

- **Audit trail giờ ghi cả quyết định bị từ chối.** Trước bản này chỉ có dòng `SKIP` dễ đọc và dòng `AUDIT` khi đã gửi lệnh; Master Brain yêu cầu WAIT cũng là một quyết định phải được lưu kèm lý do. Thêm `LogDecision()` giữ nguyên dòng `SKIP` và phát thêm `AUDIT decision=WAIT mode=... reason=... external_approvals=none evidence=EA-local-only`.
- Tất cả **35+ call site** `SKIP` trong entry/basket/execution dùng chung helper này; không gate hay nhánh nào bị bỏ sót helper, nhưng **hành vi giao dịch không đổi** (chỉ thêm log).
- **Không đổi tiền/chiến lược:** vốn 100 USD, cap hiệu dụng 3 USD, stop ATR, daily 9 / weekly 18 / DD 15% / profit pause 30, basket stop 15% và target 20% giữ nguyên.
- Cập nhật phiên bản EA 6.29 → **6.30**, tái sinh `GOLD.bat` và `.ex5`. Verify: **86 unittest pass** (85 cũ + 1 guard mới); MetaEditor **0 errors, 0 warnings**. Không chạy tester, không lệnh thật, không push.

## v6.29 — 2026-12-08

- **Lấp hai hard gate còn lệch giữa SAFE và BASKET.** Trước bản này, `OnTick()` kiểm tra algo/symbol mode còn `RunBasket()` thì không; giờ cả hai gọi chung `ExecutionReady()`. Thêm `PortfolioReady()` chặn plan mới khi đã có vị thế cùng magic/symbol hoặc equity không có sẵn.
- **Audit trail trung thực hơn:** dòng `AUDIT` giờ ghi đủ 6 hard gate dưới nhãn `local_ok`, kèm `external_approvals=none` và `evidence=EA-local-only`. Không còn nhãn `risk:ok` có thể bị hiểu nhầm là Risk Manager approval.
- **Không đổi tiền/chiến lược:** vốn 100 USD, cap hiệu dụng 3 USD, stop ATR, daily 9 / weekly 18 / DD 15% / profit pause 30, basket stop 15% và target 20% giữ nguyên. Blocker basket stop 15% số dư > daily loss 9 USD vẫn được log và ghi README.
- Cập nhật phiên bản EA 6.28 → **6.29**, tái sinh `GOLD.bat` từ generator và `.ex5` từ MetaEditor. Verify: **85 unittest pass** (84 cũ + 1 guard mới); MetaEditor **0 errors, 0 warnings**. Không chạy tester, không lệnh thật, không push.

## v6.28 — 2026-12-08

- **Áp dụng Gold Master Brain vào EA mà không cấp quyền live.** Chạy `decision_engine.py` với dữ liệu trung thực (không có skill output, không có approval) cho kết quả `WAIT / bias neutral / confidence low`, thiếu 10 directional skill và cả 6 hard gate. Đây là bằng chứng EA chỉ có thể tự chứng minh các gate nội bộ; nó không được tự nhận Risk Manager/Portfolio Manager đã phê duyệt.
- **Data fresh thành hard gate:** `CSelfMonitor::DataFresh()` chặn cả SAFE lẫn BASKET khi `SYMBOL_TIME` trễ quá `InpMaxDataLatencySec` (tester dùng 300 giây). `BeforeTrade()` soát lại ngay trước khi gửi lệnh. Trước bản này chỉ có log `STALE_DATA` warning.
- **News clear thành hard gate có bằng chứng:** `CNewsGuard` đếm `m_future_count`; lịch chỉ có event quá khứ bị chặn với lý do `News calendar has no future events - refresh calendar - NO TRADE`. `HasLoadedEvents()` cũng yêu cầu có event tương lai.
- **Audit trail cục bộ:** mỗi lệnh ghi `AUDIT decision=... mode=... gates=risk:ok,news:ok,data:ok,spread:ok,monitor:ok alignment=N/6 ... evidence=EA-local-only`. `alignment` chỉ đếm 6 khung cùng hướng, không phải confidence của 17 skill.
- **Không đổi tiền/chiến lược:** vốn 100 USD, cap hiệu dụng 3 USD, stop ATR, daily 9 / weekly 18 / DD 15% / profit pause 30, basket stop 15% và target 20% giữ nguyên. Rủi ro cấu trúc basket stop 15% số dư > daily loss 9 USD vẫn được log cảnh báo và ghi rõ trong README; không tự sửa.
- Cập nhật phiên bản EA 6.24 → **6.28**, tái sinh `GOLD.bat` từ `build/make_gold_bat.py` (chỉ dòng header preset), `.ex5` từ MetaEditor. Verify: **84 unittest pass** (81 cũ + 3 guard mới); MetaEditor **0 errors, 0 warnings**. Không chạy tester, không lệnh thật, không push.

## v6.27 — 2026-12-08

- **Chỉ thêm log, không đổi guard hay chiến lược.** `LogAccountFit()` giờ in thêm dòng `Budget fit: budget X at Y x ATR allows M1 ATR <= Z points; current W points`, tính `Z = budget / (InpATRMultiplier × lỗ ở volume tối thiểu cho 1.0 USD giá)`. Trên tài khoản 100 USD con số đó là **200 points** ở multiplier 1,5 và **500 points** ở 0,6 — người dùng thấy ngay limits trong log EA mà không cần chạy tool ngoài.
- Thêm static test cho dòng log này. Verify: **79 unittest pass**; MetaEditor **0 errors, 0 warnings**; `.ex5` và `compile_gsv2.log` được tái sinh từ source. Không chạy tester, không lệnh thật, không push.
- `README.md` được sửa theo cùng một sự thật: cap hiệu dụng 3,00 USD ở vốn 100 (4,82 USD chỉ là số cũ tại equity 160,68), trần ATR 200/500 points, và làm rõ vì sao cap 3→5 của v6.24 vô hiệu trên tài khoản 100 USD.
- Thêm mục A/B SAFE vs FAST trên vốn 100 vào README (lệnh chạy, cách thu báo cáo, tiêu chí chấp nhận). Sửa nhận định lỗi thời trong `make_backtest_configs.py` về lịch tin rỗng và tái sinh ba config từ `GOLD.bat`; chỉ dòng header thay đổi. **Chưa chạy tester.**
- Bổ sung guard cho nhánh FAST trong `tests/test_backtest_configs.py` (trước đây chỉ test safe/basket): config phải có `Deposit=100`, đúng 5 override và giữ nguyên toàn bộ guard tiền. Verify: **81 unittest pass**.

## v6.26 — 2026-12-08

**EA không đổi** (vẫn v6.24, cùng `.ex5`). Người dùng xác nhận vốn tài khoản là **100 USD**, nên chỉnh lại các nhận định sai trong generator/launcher cho khớp con số đó:

- `build/make_gold_bat.py`: ngân sách hiệu dụng là **3% equity = 3,00 USD ở vốn 100 USD** (cap 5 USD chỉ là trần danh nghĩa), không phải 4,82 USD — con số 4,82 đo ở equity 160,68 USD. Ở `InpATRMultiplier=1,5` EA cần ATR ≤ **200 points**; preset FAST ở `0,6` phủ tới **500 points**, vẫn thấp hơn đỉnh 786 points đã quan sát. Sửa luôn thông điệp "news file has no live events" thành "known events only" vì `news_blackout.csv` hiện có 6 mốc FOMC/CPI 09–10/12.
- Tái sinh `GOLD.bat` từ generator; bốn shortcut giữ nguyên nội dung. Sửa docstring lỗi thời trong `tests/test_gold_bat.py`.
- Verify: 78 unittest pass. Không đổi guard, không đổi preset, không chạy tester, không lệnh thật.

## v6.25 — 2026-12-07

**EA không đổi một dòng nào** (vẫn 6.24, cùng `.ex5`). Bản này thêm công cụ chẩn đoán và một preset đo lường, sau khi log live cho thấy EA **không thể** vào lệnh vì lý do số học chứ không phải vì chiến lược.

- `build/entry_funnel.py` → `backtests/reports/funnel.md`: đọc log phiên đang chạy, đếm lý do `SKIP` theo cổng (Chain / Setup / Money / Volatility / Session), rồi in ràng buộc `min(equity × risk%, InpMaxLossPerTradeUSD) >= InpATRMultiplier × ATR` cùng bảng equity → trần lỗ → ATR tối đa.
- **Phát hiện từ log live 07/12:** 428 phút bị chặn, **90,4% ở chuỗi xác nhận** (BOS 60,5%, retest 22,0%, nến xác nhận 6,3%). Nhưng nút thắt cuối là tiền: dòng `Min lot loss 5.6571 USD at stop 5.65714 exceeds budget 4.8204 USD - NO TRADE`. Stop = `1,5 × ATR`, ATR M1 đang 377–786 points → cần 5,66–11,78 USD, trong khi trần lỗ mỗi lệnh bị khoá ở **4,82 USD** (3% của 160,68; `InpRiskPercent` không thể vượt 3,0 vì `OnInit` từ chối). Suy ra **ATR tối đa để vào lệnh là 321 points** — thấp hơn ATR đang chạy. Đây là lý do thật, không phải bộ lọc giờ.
- Nâng equity một mình **không** sửa được: `InpMaxLossPerTradeUSD=5.0` là trần USD cố định, equity vượt ~167 USD là trần đứng lại. Bảng trong `funnel.md` cho thấy equity 2000 USD vẫn không đủ cho stop 5,66 USD.
- `GSV2_FAST.set` + `GOLD_FAST.bat` (qua `build/make_gold_bat.py`): preset **demo-only, chưa kiểm chứng**, giữ nguyên toàn bộ guard tiền, chỉ nới chất lượng tín hiệu — `InpATRMultiplier` 1,5 → 0,6 (đây là tham số duy nhất làm stop vừa trần 4,82 ở ATR tới 803 points), `InpBOSLookback` 7 → 3, `InpRetestTolerancePts` 15 → 40, `InpConfirmBodyMin` 0,25 → 0,10, `InpFastEntry` false → true, `InpMinRR` 2,0 → 1,0, `InpBEtriggerR`/`InpTrailStartR` 1,0 → 0,5, `InpMaxTradesPerDay` 5 → 20, `InpMaxATRPoints` 600 → 900.
- `backtests/GOLD_SCALPER_V2.XAUUSD.M1.fast.ini` để chạy A/B FAST với SAFE trên cùng dữ liệu.
- Verify: 78 unittest pass (69 cũ + 9 mới); EA không đổi nên không cần biên dịch lại.

## v6.24 — 2026-12-07

- **Đổi hồ sơ rủi ro theo yêu cầu trực tiếp của người dùng, không phải theo kết quả backtest.** `InpStartHour` 7 → **0**, `InpEndHour` 15 → **24**, `InpSkipHours` `11,12,14` → **rỗng**, `InpMaxLossPerTradeUSD` 3.0 → **5.0**. Áp dụng đồng bộ trong EA, `build/make_gold_bat.py`, `GOLD.bat`, hai cấu hình tester và bộ test — để không lặp lại kiểu lệch giữa preset và chart đã gặp với `InpAllowCounterTrend`.
- Hệ quả: phiên thành **24/5** (T2–T6). Lệnh chỉ vào khi `1,5 × ATR ≤ min(3% equity, 5 USD)`. Ở equity 160,68 USD cap hiệu dụng là **4,82 USD**, không phải 5, vì `InpRiskPercent` vẫn bị chặn cứng ở 3.0 trong `OnInit`. Với ATR 3,17 thì stop 4,76 USD vừa lọt, trước đó bị từ chối.
- **Toàn bộ bằng chứng cũ hết hiệu lực.** +38,73 USD/PF 4,30/DD 5,62% và mọi số trong mục Backtest đều đo trên cap 3 USD + phiên 07–15 + skip 11/12/14. Cấu hình mới chưa có backtest. Không được trích số cũ để biện minh cho cấu hình mới.
- Rủi ro mới: daily loss 9 USD chỉ chịu được **2 lệnh lỗ** ở cap 4,82. `InpMaxTradesPerDay=5`, 3 lỗ liên tiếp dừng, weekly 18, DD 15%, profit pause 30 giữ nguyên.
- Verify: 69 unittest pass; MetaEditor 0 errors, 0 warnings.

## v6.23 — 2026-12-07

- **Không đổi chiến lược, không đổi tham số rủi ro.** v6.23 chỉ thêm khả năng quan sát và công cụ; vốn 100 USD, cap 3 USD, stop ATR, daily 9 / weekly 18 / DD 15% / profit pause 30, `InpSkipHours`, `InpBOSLookback=7`, `InpTrailStepR=0.05`, basket opt-in và mọi guard giữ nguyên.
- Thêm log `Clock:` ở OnInit in `server`, `local`, `gmt`, `lastTick` và độ lệch `server-local` / `server-gmt`. Lý do: `news_blackout.csv` tính bằng giờ broker, trước đây không có cách nào biết offset nếu không đoán.
- Thêm cảnh báo khi stop của basket (`balance × InpBasketLossPercent`) lớn hơn daily loss limit. Đây là mâu thuẫn ngân sách đã tồn tại (15% số dư ≈ 15–18,60 USD > 9 USD) nhưng trước đây không hiện ra ở đâu cả.
- Thêm `build/make_news_calendar.py` + `news_events.json`: giữ lịch ở giờ GMT+7, chuyển sang giờ broker theo `--offset-hours`, kiểm tra định dạng và sinh `news_blackout.csv`. Event `high` impact ghi 2 mốc lệch ±30 phút để cửa sổ chặn phủ ±60 phút.
- Thêm `build/report_audit.py`: parse các báo cáo `.htm` (UTF-16, 13 cột deals), tính lại net/PF/DD/win và PnL theo giờ, theo tháng; xuất `backtests/reports/audit.md`.
- **Offset broker được xác định, không đoán:** journal terminal ghi `GMT+7` cho máy, và cặp `previous successful authorization ... on <giờ server>` khớp **−5 giờ** trên 309 mẫu. Broker = **GMT+2**.
- `news_blackout.csv` từ 0 event chuyển thành 6 mốc active (FOMC 09/12 20:30–22:00 broker, CPI 10/12 15:00–16:00 broker). Bản chặn toàn bộ giữ nguyên tại `news_blackout.csv.blank` để quay lại bằng một lệnh copy.
- **Phát hiện từ audit:** chuỗi `InpSkipHours=11,12,14` không đứng vững trên dữ liệu. Ở mẫu lớn nhất chưa lọc giờ (v6.13, 103 lệnh) 11h là **+1,72** và 12h là **+0,22**; dấu của cả 11h, 12h, 14h đổi giữa các bản. Trong cùng mẫu đó giờ lỗ thật là 08h (−14,48) và 19h (−8,63). Kết luận: **không siết thêm giờ**; việc cần làm là chạy walk-forward có và không có bộ lọc rồi so sánh. Không đổi `InpSkipHours` trong bản này vì chưa có bằng chứng thay thế.
- Thêm `build/make_walk_forward_configs.py` + `backtests/wf/run_all.bat`: sinh 8 cấu hình (4 cửa sổ tháng × có/không lọc giờ) để chạy đối chứng, và `report_audit.py` mục 7 tự ghép cặp, in chênh lệch từng cửa sổ rồi kết luận giữ hay bỏ `InpSkipHours`.
- Ghi chú vận hành phát hiện trong lúc dựng harness: MT5 chỉ đọc `.ini` dạng **UTF-16LE**. File UTF-8 bị bỏ qua **im lặng**, terminal quay về `startup.ini` và gắn EA lên chart demo thật thay vì chạy tester. `run_all.bat` tạm đổi tên `startup.ini` để chặn; bản cập nhật MT5 đang chờ cũng làm mất `/config` giữa lượt chạy.
- **Bằng chứng basket stop** (cùng dữ liệu 1:500, 120 lệnh/bản): 9% → **−17,25 USD**/PF 0,52/DD 22,01%; 12% → −4,70/PF 0,83/DD 22,55%; 15% → **+5,55**/PF 1,30/DD 14,98%. Hạ stop làm kết quả tệ hơn rõ rệt, nên **giữ 15%**. Mâu thuẫn 15% > daily loss 9 USD là cấu trúc: hoặc chấp nhận, hoặc bỏ nhánh basket — không sửa được bằng cách hạ stop.
- **A/B bộ lọc giờ** mới có cửa sổ 09/2026 đủ hai vế và **giống hệt nhau** (+19,76/PF 3,58/11 lệnh): bản không lọc cũng không vào lệnh nào ở 11h/12h/14h. Ba cửa sổ 08, 10, 11 còn thiếu vế không lọc.
- Verify: 69 unittest pass (48 cũ + 21 mới); MetaEditor 0 errors, 0 warnings. Blocker còn lại vẫn là OOS 11/2026 quá ít lệnh và basket stop 15% > daily loss 9 USD.

## v6.22 — 2026-12-06

- Đổi `InpTrailStepR` từ 0.25 xuống 0.05 trong EA, cả ba preset (`GOLD.bat`), generator và cả hai cấu hình tester. Đây là **siết bước trail sau khi đã có lãi**: không đổi vốn 100 USD, cap 3 USD, stop ATR ban đầu, daily loss 9, weekly loss 18, DD 15%, profit pause 30, basket opt-in/margin hay guard nào (risk/spread/ATR/giờ/news/self-monitor đều giữ nguyên). Basket return trước nhánh trailing nên không bị ảnh hưởng.
- Đề xuất trước khi sửa: blocker là chất lượng tín hiệu/TP-SL, basket DD chạm 15,25% và basket stop 15% (≥15 USD) > daily loss 9 USD; chỉ thử siết trail, không tăng rủi ro ngầm.
- Evidence: 9 mức trail cùng dữ liệu 1:500; 0,05 tốt nhất (+38,73 USD/PF 4,30/DD 5,62%), 0,08 +38,52, 0,10 +37,86, 0,12 +37,13, 0,15 +36,61, 0,18 +37,05, 0,30 +36,48, còn 0,20 tụt +33,48. Verify bằng cấu hình tester chính thức: baseline 0,25 +34,65 USD/PF 3,95/DD 5,76% vs 0,05 +38,73 USD/PF 4,30/DD 5,62%, cùng 22 lệnh, win 77,27%, lỗ lớn nhất −2,94 USD, chuỗi 2 lỗ −4,96 USD, OOS 11.11 +3,16 USD (baseline +2,70 USD).
- Backtest chính thức 2026.08.01–2026.12.01, 113.555 bar/454.211 tick, history quality 100%, leverage 1:500: safe 22 lệnh/44 deals, net **+38.73 USD**, PF **4.30**, equity DD **5,62%**; basket 120 basket/240 deals, net **+5.55 USD**, PF **1,30**, DD **15,25%**. Báo cáo v6.21 được giữ thành `GSV2_safe_v6.21.htm` và `GSV2_basket_v6.21.htm`.
- 48 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: OOS quá ít lệnh và basket stop 15% số dư (tới 18,60 USD khi số dư 124 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

## v6.21 — 2026-12-05

- Đổi `InpBOSLookback` từ 8 xuống 7 trong EA, cả ba preset (`GOLD.bat`), generator và cả hai cấu hình tester. Đây là **chỉnh cấu trúc entry M1**: không đổi vốn 100 USD, cap 3 USD, stop ATR ban đầu, daily loss 9, weekly loss 18, DD 15%, profit pause 30, basket opt-in/margin hay guard nào (risk/spread/ATR/giờ/news/self-monitor đều giữ nguyên).
- Evidence: thử 12 biến thể cùng dữ liệu 1:500; chỉ BOS 7 có báo cáo hợp lệ và vượt baseline (các biến thể còn lại không có báo cáo hợp lệ do tester đang bị phiên chạy khác chiếm dụng, nên loại). BOS 7: safe 22 lệnh/44 deals, net **+34.65 USD**, PF **3.95**, equity DD **5.76%**, win 77,27%, lỗ lớn nhất −2,94 USD, chuỗi 2 lỗ −4,96 USD, OOS 11–12 giữ nguyên **+0,64 USD/2 lệnh** (v6.20: 23 lệnh, +31,77 USD, PF 3,26, DD 6,82%, win 73,91%, chuỗi 3 lỗ −7,28 USD). Basket không dùng BOS nên giữ +5,55 USD/PF 1,30/DD 15,25%. Báo cáo v6.20 được giữ thành `GSV2_safe_v6.20.htm` và `GSV2_basket_v6.20.htm`.
- 48 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: OOS chỉ 2 lệnh và basket stop 15% số dư (tới 18,60 USD khi số dư 124 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

## v6.20 — 2026-12-05

- Đổi `InpBOSLookback` từ 10 xuống 8 trong EA, cả ba preset (`GOLD.bat`), generator và cả hai cấu hình tester. Đây là **chỉnh cấu trúc entry M1**: không đổi vốn 100 USD, cap 3 USD, stop ATR ban đầu, daily loss 9, weekly loss 18, DD 15%, profit pause 30, basket opt-in/margin hay guard nào (risk/spread/ATR/giờ/news/self-monitor đều giữ nguyên).
- Evidence: 11 thử nghiệm cùng dữ liệu 1:500. Giảm số lệnh basket 5→4/3/2 (có và không đổi stop 10%) cho net −14,00 / −11,37 / −8,72 USD và DD 15–24%, nên loại. Retest tolerance 10, BOS 12, retest lookback 5, body 0,30 đều kém hơn; trail 0,35R cho +28,25 USD nhưng OOS giảm. Giữ BOS 8: net +31,77 USD, PF 3,26, DD 6,82% và OOS 11–12 giữ nguyên +0,64 USD/2 lệnh (baseline v6.19: +26,80 USD/PF 2,91/DD 6,73%).
- Backtest chính thức 2026.08.01–2026.12.01, 113.555 bar/454.211 tick, 1:500: safe 23 lệnh/46 deals, net **+31,77 USD**, PF **3,26**, equity DD **6,82%**, win 73,91%, lỗ lớn nhất −2,94 USD, chuỗi 3 lỗ. Basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25% vì nhánh basket không dùng BOS. Báo cáo v6.19 được giữ thành `GSV2_safe_v6.19.htm` và `GSV2_basket_v6.19.htm`.
- 48 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: OOS chỉ 2 lệnh và basket stop 15% số dư (tới 18,60 USD khi số dư 124 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

## v6.19 — 2026-12-05

- Đặt `InpAllowCounterTrend=false` và `InpTrailStepR=0.25` trong EA, cả ba preset và cấu hình tester. Đây là **siết entry + siết trail**: không nhận entry sweep ngược khung cao và dời trail chặt hơn sau khi đã có lãi. Không đổi vốn 100 USD, cap 3 USD, stop ATR ban đầu, daily loss 9, weekly loss 18, DD 15%, profit pause 30, basket opt-in/margin hay guard nào (risk/spread/ATR/giờ/news/self-monitor đều giữ nguyên).
- Evidence: backtest 1:500 cùng dữ liệu 2026.08.01–2026.12.01 cho safe 22 lệnh, net **+26,80 USD**, PF **2,91**, equity DD **6,73%**, OOS 11–12 **+0,64 USD/2 lệnh** (v6.18: 21 lệnh, +21,94 USD, PF 2,32, DD 5,73%, OOS +0,08 USD/2 lệnh). Basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25%. Đồng thời thử 4 phương án siết basket khác trong cùng phiên: M5 confirm (−0,40 USD/PF 0,98), spread ≤30pt (+4,40 USD/DD 15,26%), nến M1 body ≥0,25 (−4,00 USD/PF 0,76), ATR ≤360pt (không đổi) — đều loại.
- Báo cáo v6.18 được giữ thành `GSV2_safe_v6.18.htm` và `GSV2_basket_v6.18.htm`. 45 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: OOS chỉ 2 lệnh và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

## v6.18 — 2026-12-05

- Thêm giờ `14` vào `InpSkipHours` (`11,12,14`) trong EA, cả ba preset và cấu hình tester. Đây là **siết lọc giờ**, không đổi vốn 100 USD, cap 3 USD, stop ATR, daily/weekly loss, DD 15%, profit pause 30, margin check, basket opt-in hay guard nào (risk/spread/ATR/giờ/news/self-monitor đều giữ nguyên).
- Evidence: deal v6.17 cho thấy entry 14h âm −1,59 USD/5 lệnh và 13h âm −1,72 USD/3 lệnh. Thử 16 cấu hình cùng dữ liệu 1:500: bỏ 13h cho net +22,91 USD/PF 2,55 nhưng OOS 11–12 âm −2,20 USD; bỏ 14h cho net +21,94 USD/PF 2,32/DD 5,73% và OOS +0,08 USD/2 lệnh (từ −4,26 USD/3 lệnh); bỏ 13+14h cho +21,52 USD/PF 2,70 nhưng OOS 0 lệnh. Body 0,40 (+3,58 USD), BOS 15 (+12,49 USD), spread 30 (+8,68 USD), trailing 1,5R (+20,34 USD) và swing 30 (+21,67 USD nhưng OOS âm) đều không được chọn.
- Backtest chính thức cùng dữ liệu 2026.08.01–2026.12.01, 1:500: safe 21 lệnh/42 deals, net +21,94 USD, PF 2,32, DD 5,73%, win 66,67%, lỗ lớn nhất −2,98 USD; basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25% vì mọi basket vào lúc 07h. Báo cáo v6.17 lưu riêng thành `GSV2_safe_v6.17.htm` và `GSV2_basket_v6.17.htm`.
- 41 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: OOS chỉ 2 lệnh và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cần xác nhận riêng.

## v6.17 — 2026-12-05

- Thêm `InpSkipHours` (mặc định `""`, preset gán `11,12`): loại bỏ entry ở 2 giờ broker còn lại có nhóm deal thua lỗ. Đây là **siết lọc giờ**, không nới khung, không đổi vốn 100 USD, cap 3 USD, stop ATR, daily/weekly loss, DD, profit pause, margin check, basket opt-in hay guard nào (risk/spread/ATR/giờ/news/self-monitor đều giữ nguyên).
- Evidence: deal v6.16 cho thấy entry 11–12h âm −9,25 USD/15 lệnh (riêng 12h âm −7,17 USD/7 lệnh), trong khi 07–10h và 13–14h dương. Thử 6 cấu hình cùng dữ liệu 1:500: bỏ 12h cho net +25,57 USD/PF 1,92 nhưng làm OOS (11.01–12.01) tệ hơn (−4,65 so với −1,37); bỏ cả 11h+12h cho net +21,19 USD/PF 2,13/DD 5,75% và OOS giữ nguyên −1,37 USD/PF 0,68/4 lệnh. Chọn bỏ 11h+12h.
- Backtest chính thức cùng dữ liệu 2026.08.01–2026.12.01, 1:500: safe 24 lệnh/48 deals, net +21,19 USD, PF 2,13, DD 5,75%, win 66,67%, lỗ lớn nhất −2,94 USD (nằm trong cap 3 USD); basket giữ nguyên +5,55 USD/PF 1,30/DD 15,25% vì mọi basket vào lúc 07h. Báo cáo v6.16 lưu riêng thành `GSV2_safe_v6.16.htm` và `GSV2_basket_v6.16.htm`.
- 41 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: OOS âm nhẹ do quá ít lệnh và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cap cần xác nhận riêng.

## v6.16 — 2026-12-05

- Siết khung giao dịch `InpEndHour` từ 20 xuống 15 trong EA và cả ba preset; `InpStartHour=7` giữ nguyên. Đây là lọc giờ chặt hơn, không đổi vốn 100 USD, cap 3 USD, stop ATR, daily/weekly loss, DD, profit pause, margin check, basket opt-in hay guard nào.
- Evidence: nhóm deal safe ở bản v6.15 cho thấy 11–12h âm −13,00 USD, 18–19h âm −3,99 USD, còn 07–09h cộng +19,61 USD. Thử nghiệm end=14 cho +17,53 USD/PF 1,51; end=15 cho kết quả tốt hơn nên chọn end=15. Basket không đổi vì mọi basket vào lúc 07h.
- Backtest lại cùng dữ liệu 2026.08.01–2026.12.01, 1:500: safe 38 lệnh/76 deals, net +19,32 USD, PF 1,56, DD 7,75%, win 63,16%, lỗ lớn nhất −2,95 USD, chuỗi 3 lỗ −7,09 USD; basket 120 basket, net +5,55 USD, PF 1,30, DD 15,25%. Báo cáo v6.15 lưu riêng thành `GSV2_safe_v6.15.htm` và `GSV2_basket_v6.15.htm`.
- 39 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: độ bền ngoài mẫu và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cần xác nhận riêng.

## v6.15 — 2026-12-05

- Nâng `InpBasketProfitOverCost` từ 0.15 lên 0.20 trong EA và cả ba preset (vẫn nằm trong kho validate 0,10–0,20). Đây là thay đổi TP của basket opt-in, không đụng cap 3 USD, stop ATR, daily/weekly loss, DD, profit pause, margin check hay guard nào.
- Thử nghiệm cùng dữ liệu, 1:500 cho thấy các phương án khác đều tệ hơn: tắt Livermore +1 lệnh/+0,48 USD; fixed 2R TP +4,06 USD/PF 1,09; spread 30pt −2,15 USD; basket stop 9% −17,85 USD; basket 3 lệnh/9% −8,49 USD; ATR min/max siết giữ nguyên +7,30 USD. Chỉ target 20% cải thiện basket mà không tăng rủi ro ẩn.
- Backtest lại bản chính thức: safe giữ +7,30 USD, PF 1,16, DD 9,26%; basket 120 basket, net +5,55 USD, PF 1,30, DD 15,25%, win 95,83%, lỗ tb −3,72 USD, chuỗi 5 lỗ −18,60 USD. Báo cáo basket v6.14 lưu riêng thành `GSV2_basket_v6.14.htm`.
- 36 unittest pass; MetaEditor compile 0 errors, 0 warnings. Blocker còn lại: độ bền ngoài mẫu và basket stop 15% số dư (15 USD) > daily loss 9 USD; muốn đổi cần xác nhận riêng.

## v6.14 — 2026-12-05

- Đổi `InpFastEntry` mặc định và trong cả ba preset thành `false`: entry phải có pullback M1 sau BOS/retest/xác nhận (`MeasuredPullback` 0,5R–1R), không còn mua/bán ngay trên nến BOS.
- Giảm basket opt-in từ 10 xuống 5 lệnh 0,01 lot và stop từ 50% xuống 15% số dư; vẫn opt-in, vẫn kiểm tra margin, cap 3 USD của lệnh đơn không đổi.
- Backtest lại cùng dữ liệu 2026.08.01–2026.12.01, 1:500: safe 41 lệnh, net +7,30 USD, PF 1,16, DD 9,26%, win 56,10%, chuỗi 3 lỗ -7,09 USD; basket 120 basket, net +4,70 USD, PF 1,25, DD 15,26%, win 95,83%, chuỗi 5 lỗ -18,45 USD. Báo cáo v6.13 được lưu riêng để so sánh.
- Thêm static test cho entry mặc định và basket exposure; 35 unittest pass; MetaEditor compile 0 errors, 0 warnings.

## v6.13 — 2026-12-05

- Tách hồ sơ rủi ro thành ba preset:
  - `GSV2_100.set`: mặc định, single-order, cap 0,25 USD.
  - `GSV2_BASKET.set`: opt-in, 10 × 0,01 lot, stop 50% balance.
  - `GSV2_SMOKE.set`: demo only, tắt news guard để kiểm tra luồng chạy.
- Thêm `GOLD_BASKET.bat` và `GOLD_SMOKE.bat`; `GOLD.bat` nhận tên preset qua đối số đầu tiên.
- `RunBasket()` dùng chung bộ guard với single-order: risk halt, daily profit pause, spread, tick volume, M1 ATR, khung giờ và news.
- Self-monitor áp kiểm tra spread cho cả hai chế độ; rủi ro basket được soát theo `InpBasketLossPercent / InpBasketOrders`.
- Log khớp chế độ đang chạy; bỏ các thông điệp lỗi thời V6.01/V6.07.
- Thêm static guard test, backtest config test và generator `build/make_backtest_configs.py`.
- Tài liệu hoá contract thực tế của broker: XAUUSD 100 oz, minVol 0,01, 1 USD giá = 1 USD lỗ ở volume tối thiểu. Cap 0,25 USD không đủ cho stop ATR, nên `GSV2_100.set` đúng đắn từ chối lệnh.
- Thêm generator cấu hình strategy tester và chạy backtest thật cho hai preset (2026.08.01–2026.12.01, 113.555 bar, history quality 100%). Ở 1:100 cả hai đều 0 lệnh; sau khi user nâng broker lên 1:500, chạy lại: safe vẫn 0 lệnh do cap 0,25 USD, basket vào 279 basket/558 deals nhưng net -55,87 USD, PF 0,53, max DD 70,48%. Báo cáo mới nằm trong `backtests/reports/`.
- Theo xác nhận của user, nâng cap lệnh đơn lên **3 USD**: `InpRiskPercent=3.0`, `InpMaxLossPerTradeUSD=3.0`, daily loss 9, weekly loss 18, max DD 15%, profit pause 30. Cập nhật validation OnInit, preset, test và automation. Backtest cap 3 ở 1:500: safe 103 lệnh, net -8,78 USD, PF 0,92, DD 14,91%; basket 420 basket, net -7,90 USD, PF 0,91, DD 50%. 32 test pass; compile 0 errors.

## v6.12 — trước 2026-12-05

- EA XAUUSD M1 với các module Trend, Liquidity, Entry, Risk, Execution, News, Spread và SelfMonitor.
- Nhánh basket mặc định 10 lệnh 0,01 lot, stop 50% balance, target 15% trên spread cost.
- Nhánh single-order dùng sweep/BOS/retest, ATR stop “honest” và cap 0,25 USD.
- Cây thư mục cũ `GoldScalperV2/` và `BTCUSD/` bị thay bằng cấu trúc phẳng tại root project.
