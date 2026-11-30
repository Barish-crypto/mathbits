"""Rules that the EA must keep after the v2.01 fixes.

These mirror the decision rules in GOLD_SCALPER_V2.mq5. They do not compile MQL5.
The Strategy Tester run is the execution check.
"""


def breaks_structure(is_buy, signal_close, prior_high, prior_low):
    """Signal close must break the prior bars, not the signal bar itself."""
    if is_buy:
        return signal_close > prior_high
    return signal_close < prior_low


def prior_extremes(bars):
    """bars[0] is the signal bar as (high, low, close). Extremes exclude it."""
    if len(bars) < 2:
        raise ValueError("need a signal bar and at least one prior bar")
    prior = bars[1:]
    return max(b[0] for b in prior), min(b[1] for b in prior)


def consecutive_losses(exit_nets_oldest_first):
    """Count the newest losing exits until a non-loss. A scratch resets the streak."""
    count = 0
    for net in reversed(exit_nets_oldest_first):
        if net < 0.0:
            count += 1
        else:
            break
    return count


def filling_mode(symbol_filling_mask):
    """Map SYMBOL_FILLING_MODE bits to one ORDER_FILLING value. FOK, then IOC, else RETURN."""
    symbol_fok = 1
    symbol_ioc = 2
    order_fok = 0
    order_ioc = 1
    order_return = 2
    if symbol_filling_mask & symbol_fok:
        return order_fok
    if symbol_filling_mask & symbol_ioc:
        return order_ioc
    return order_return


def test_bos_ignores_signal_bar_high():
    # Close is inside the signal bar, but above every prior high.
    bars = [(110.0, 100.0, 105.0), (104.0, 99.0, 103.0), (102.0, 98.0, 101.0)]
    prior_high, prior_low = prior_extremes(bars)
    assert prior_high == 104.0
    assert prior_low == 98.0
    assert breaks_structure(True, bars[0][2], prior_high, prior_low)
    # The old check compared the close with a high that included 110, so it could not pass.
    assert not (bars[0][2] > max(b[0] for b in bars))


def test_bos_sell_and_equal_is_not_a_break():
    bars = [(100.0, 90.0, 95.0), (101.0, 96.0, 100.0), (103.0, 97.0, 102.0)]
    prior_high, prior_low = prior_extremes(bars)
    assert breaks_structure(False, 95.0, prior_high, prior_low)
    assert not breaks_structure(True, prior_high, prior_high, prior_low)
    assert not breaks_structure(False, prior_low, prior_high, prior_low)


def test_consecutive_losses_counts_past_two():
    assert consecutive_losses([-1.0, -1.0, -1.0]) == 3
    assert consecutive_losses([-1.0, -1.0, 0.5]) == 0
    assert consecutive_losses([0.5, -1.0, -0.2, -0.4]) == 3
    assert consecutive_losses([-1.0, 0.0, -1.0]) == 1
    assert consecutive_losses([]) == 0


def daily_halt(pnl, trades=0, consec=0, loss_limit=10.0, max_trades=20, max_consec=4, money_halt=True):
    """Loss, trade count, and losing streak pause new entries for the day."""
    if money_halt and pnl <= -loss_limit:
        return "loss"
    if max_trades > 0 and trades >= max_trades:
        return "trades"
    if max_consec > 0 and consec >= max_consec:
        return "consec"
    return None


def profit_target_pauses_for_the_day(daily_pnl, target=10.0, money_halt=True):
    """Today's closed profit pauses new entries. The next day starts from zero and trades again."""
    return money_halt and daily_pnl >= target


def fallback_allowed(enabled, now, block_until):
    """A losing close pauses fallback. A later bar can enter again without anyone reattaching the EA."""
    return enabled and now >= block_until


def cooldown_after_close(closed_at, net, cooldown_min=30):
    if net < 0.0:
        return closed_at + cooldown_min * 60
    return closed_at


def be_lock(initial_r, buffer_points=10, point=0.01):
    """Once the trade reaches 1R, lock half of that risk. The point buffer is only the floor."""
    return max(buffer_points * point, 0.5 * initial_r)


def test_profit_target_pauses_until_the_next_day():
    assert profit_target_pauses_for_the_day(9.99) is False
    assert profit_target_pauses_for_the_day(10.0) is True
    assert profit_target_pauses_for_the_day(10.0, money_halt=False) is False
    assert profit_target_pauses_for_the_day(0.0) is False
    assert daily_halt(-10.0) == "loss"
    assert daily_halt(-10.0, money_halt=False) is None
    assert daily_halt(-2.0) is None
    assert daily_halt(0.0, trades=20) == "trades"
    assert daily_halt(0.0, trades=20, max_trades=0) is None
    assert daily_halt(0.0, trades=4) is None
    assert daily_halt(0.0, consec=4) == "consec"
    assert daily_halt(0.0, consec=4, max_consec=0) is None
    assert fallback_allowed(True, 1000, 1000) is True
    assert fallback_allowed(True, 1000, 2800) is False
    assert fallback_allowed(False, 3000, 0) is False
    assert cooldown_after_close(1000, -3.48, 0) == 1000
    assert cooldown_after_close(1000, -3.48, 30) == 2800
    assert cooldown_after_close(1000, 0.10, 0) == 1000
    assert be_lock(2.0) == 1.0
    assert be_lock(0.10) == 0.10
    assert stop_distance(3.49, 0.2, 40.0) == 3.49
    assert stop_distance(4.0, 0.2, 30.0) is None


def advance_setup(stage, bos, retest, confirm):
    """One closed bar can complete only the current stage."""
    if stage == 1 and bos:
        return 2, False
    if stage == 2 and retest:
        return 3, False
    if stage == 3 and confirm:
        return 0, True
    return stage, False


def test_entry_stages_are_sequential():
    stage, enter = advance_setup(1, True, True, True)
    assert (stage, enter) == (2, False)
    stage, enter = advance_setup(stage, True, True, True)
    assert (stage, enter) == (3, False)
    stage, enter = advance_setup(stage, True, True, True)
    assert (stage, enter) == (0, True)
    stage, enter = advance_setup(1, False, True, True)
    assert (stage, enter) == (1, False)
    stage, enter = advance_setup(2, True, False, True)
    assert (stage, enter) == (2, False)


def fallback_direction(h1, m5, last_bullish):
    """When the two timeframes disagree, follow H1, then M5, then the last M1 candle."""
    if h1 == "up":
        return "buy"
    if h1 == "down":
        return "sell"
    if m5 == "up":
        return "buy"
    if m5 == "down":
        return "sell"
    return "buy" if last_bullish else "sell"


def test_fallback_direction_prefers_h1():
    assert fallback_direction("up", "down", False) == "buy"
    assert fallback_direction("down", "up", True) == "sell"
    assert fallback_direction("flat", "down", True) == "sell"
    assert fallback_direction("flat", "flat", False) == "sell"
    assert fallback_direction("flat", "flat", True) == "buy"


def confirmation_candle(open_, high, low, close, is_buy, body_min=0.25):
    """A confirmation candle closes in direction and has a real body. 0.25 rejects a doji."""
    span = high - low
    if span <= 0.0:
        return False
    if abs(close - open_) / span < body_min:
        return False
    if is_buy:
        return close > open_
    return close < open_


def test_confirmation_accepts_a_quarter_body():
    assert confirmation_candle(10.0, 11.0, 9.0, 10.5, True)
    assert confirmation_candle(10.0, 10.4, 9.6, 10.4, True, 0.5)
    assert not confirmation_candle(10.0, 11.0, 9.0, 10.4, True)
    assert not confirmation_candle(10.2, 10.4, 9.8, 10.0, True)
    assert not confirmation_candle(10.0, 10.0, 10.0, 10.0, True)
    assert confirmation_candle(10.2, 10.4, 9.8, 10.0, False)


def stop_distance(atr_dist, min_dist, entry, max_percent=10.0, loss_cap=None):
    """Cut a wide ATR stop down to the dollar cap. Refuse only past the percent ceiling."""
    if entry <= 0.0 or max_percent <= 0.0:
        return None
    dist = max(atr_dist, min_dist)
    if loss_cap is not None and dist > loss_cap:
        dist = max(loss_cap, min_dist)
    if dist > entry * max_percent / 100.0:
        return None
    return dist


def profit_lock(entry, price, stop, spread_price, is_buy=True, point=0.01):
    """Once the gain clears two spreads, trail the stop one spread-gap behind and never back through entry."""
    profit = (price - entry) if is_buy else (entry - price)
    need = spread_price * 2.0
    floor = point * 20.0
    if need < floor:
        need = floor
    if profit < need:
        return stop
    lock = (price - need) if is_buy else (price + need)
    if is_buy and lock < entry:
        lock = entry
    if not is_buy and lock > entry:
        lock = entry
    if is_buy:
        return lock if lock > stop else stop
    return lock if stop == 0 or lock < stop else stop


def same_side_is_chasing(want_buy, price, last_was_buy, last_price, room):
    """The same side must come back by the room before another entry."""
    if want_buy != last_was_buy:
        return False
    if want_buy:
        return price > last_price - room
    return price < last_price + room


def measured_pullback(bar_open, bar_close, extreme, stop_dist, want_buy):
    """The last closed minute must reverse, and the dip must cover half the stop without reaching a full stop."""
    if stop_dist <= 0:
        return "none"
    if want_buy and not (bar_close < bar_open):
        return "none"
    if not want_buy and not (bar_close > bar_open):
        return "none"
    depth = (extreme - bar_close) if want_buy else (bar_close - extreme)
    if depth < stop_dist * 0.5:
        return "shallow"
    if depth >= stop_dist:
        return "deep"
    return "ok"


def two_bars_stalled(newer, middle, older, is_buy):
    """Two closed bars that do not extend the move are a stall."""
    if is_buy:
        return newer <= middle and middle <= older
    return newer >= middle and middle >= older


def score_is_proved(skipped_wins, kept_wins):
    """Later skipped trades must contain more losses than wins, and lose more often than the kept trades."""
    skip_n = len(skipped_wins)
    keep_n = len(kept_wins)
    if skip_n < 5 or keep_n < 5:
        return False
    skip_losses = skip_n - sum(skipped_wins)
    keep_losses = keep_n - sum(kept_wins)
    if skip_losses <= (skip_n - skip_losses):
        return False
    return (skip_losses / skip_n) > (keep_losses / keep_n)


def test_v3_enters_on_a_closed_pullback():
    assert measured_pullback(10.0, 9.2, 10.0, 1.5, True) == "ok"
    assert measured_pullback(10.0, 9.8, 10.0, 1.5, True) == "shallow"
    assert measured_pullback(10.0, 8.4, 10.0, 1.5, True) == "deep"
    assert measured_pullback(10.0, 11.0, 10.0, 1.5, True) == "none"
    assert measured_pullback(10.0, 10.8, 9.6, 1.5, False) == "ok"
    assert two_bars_stalled(5.0, 6.0, 7.0, True) is True
    assert two_bars_stalled(8.0, 6.0, 7.0, True) is False
    assert two_bars_stalled(9.0, 8.0, 7.0, False) is True
    assert score_is_proved([0, 0, 0, 1, 0], [1, 1, 1, 1, 0]) is True
    assert score_is_proved([1, 1, 1, 0, 0], [1, 1, 1, 0, 0]) is False
    assert score_is_proved([0, 0, 0, 0, 0], [0, 0, 0, 0, 0]) is False
    assert score_is_proved([0, 0], [1, 1, 1, 1, 1]) is False


def test_take_profit_follows_the_price():
    assert profit_lock(3640.0, 3640.2, 3638.5, 0.15) == 3638.5
    assert profit_lock(3640.0, 3641.0, 3638.5, 0.15) == 3640.7
    assert profit_lock(3640.0, 3639.0, 3641.5, 0.15, is_buy=False) == 3639.3
    assert same_side_is_chasing(True, 3644.8, True, 3644.38, 0.75) is True
    assert same_side_is_chasing(True, 3643.0, True, 3644.38, 0.75) is False
    assert same_side_is_chasing(False, 3645.0, True, 3644.38, 0.75) is False


def test_stop_stays_within_ten_percent_of_entry():
    assert stop_distance(1.5, 0.2, 3666.0) == 1.5
    assert stop_distance(30.0, 0.2, 3666.0) == 30.0
    assert stop_distance(366.6, 0.2, 3666.0) == 366.6
    assert stop_distance(366.7, 0.2, 3666.0) is None
    assert stop_distance(0.1, 0.2, 3666.0) == 0.2
    assert stop_distance(4.0, 0.2, 3630.0, loss_cap=1.5) == 1.5
    assert stop_distance(1.0, 0.2, 3630.0, loss_cap=1.5) == 1.0
    assert stop_distance(0.1, 0.2, 3630.0, loss_cap=1.5) == 0.2


def confirm_deadline(old_expire, retest_bar, retest_lookback):
    """Confirmation gets its own bars after the retest. A longer existing window stays."""
    extra = retest_bar + retest_lookback * 60
    return extra if extra > old_expire else old_expire


def test_confirmation_window_extends_after_retest():
    assert confirm_deadline(1000, 900, 6) == 1260
    assert confirm_deadline(2000, 900, 6) == 2000


def choose_entry(day, hour, half_hour, forty_five, m5):
    """One side at a time. The day side is the hold. The bounce is a single scalp."""
    def agreed(left, right):
        if left not in ("up", "down") or left != right:
            return None
        return left

    swing = agreed(day, hour)
    pull = agreed(forty_five, half_hour)
    if swing and pull and swing != pull:
        if m5 == swing:
            return swing, "main"
        if m5 == pull:
            return pull, "scalp"
        return None, None
    side = swing or pull
    if side is None or m5 != side:
        return None, None
    return side, "scalp" if swing is None else "main"


def dca_room_ok(is_buy, price, stop, step):
    """Do not add when the next fill would sit on the stop."""
    if step <= 0 or stop <= 0:
        return False
    room = (price - stop) if is_buy else (stop - price)
    return room > step


def completed_m45_closes(m15_bars):
    """Three completed 15-minute bars become one 45-minute close. A partial group is dropped."""
    closes = []
    bucket = None
    count = 0
    close = None
    for minute, price in m15_bars:
        group = minute // 45
        if bucket is None:
            bucket, count, close = group, 1, price
            continue
        if group == bucket:
            count += 1
            close = price
            continue
        if count >= 3:
            closes.append(close)
        bucket, count, close = group, 1, price
    if count >= 3:
        closes.append(close)
    return closes


def dca_should_add(is_buy, anchor, price, step, adds_done, max_adds):
    """Add the same lot after price moves one step against the last fill. Stop at the cap."""
    if step <= 0 or adds_done >= max_adds:
        return False
    if is_buy:
        return price <= anchor - step
    return price >= anchor + step


def test_dca_adds_only_against_the_trade():
    assert dca_should_add(False, 3641.0, 3644.0, 2.0, 0, 3) is True
    assert dca_should_add(False, 3641.0, 3642.0, 2.0, 0, 3) is False
    assert dca_should_add(True, 3641.0, 3638.0, 2.0, 0, 3) is True
    assert dca_should_add(True, 3641.0, 3640.0, 2.0, 0, 3) is False
    assert dca_should_add(False, 3644.0, 3647.0, 2.0, 3, 3) is False
    assert dca_should_add(True, 3600.0, 3590.0, 2.0, 19, 20) is True
    assert dca_should_add(True, 3600.0, 3590.0, 2.0, 20, 20) is False


def test_higher_timeframes_gate_the_m1_entry():
    assert choose_entry("up", "up", "up", "up", "up") == ("up", "main")
    assert choose_entry("down", "down", "down", "down", "down") == ("down", "main")
    assert choose_entry("down", "down", "down", "down", "up") == (None, None)
    assert choose_entry("down", "down", "up", "up", "down") == ("down", "main")
    assert choose_entry("down", "down", "up", "up", "up") == ("up", "scalp")
    assert choose_entry("down", "down", "up", "up", "flat") == (None, None)
    assert choose_entry("up", "down", "up", "up", "up") == ("up", "scalp")
    assert choose_entry("up", "up", "flat", "flat", "up") == ("up", "main")
    assert choose_entry("up", "flat", "up", "down", "up") == (None, None)
    assert dca_room_ok(True, 3630.0, 3628.0, 1.5) is True
    assert dca_room_ok(True, 3628.4, 3628.0, 0.5) is False
    assert completed_m45_closes([(0, 1.0), (15, 2.0), (30, 3.0), (45, 4.0)]) == [3.0]
    assert completed_m45_closes([(0, 1.0), (15, 2.0), (30, 3.0), (45, 4.0), (60, 5.0), (75, 6.0)]) == [3.0, 6.0]


def risk_budget(equity, risk_pct=0.5, max_pct=1.0):
    """Size from the default percent, and never above the hard cap."""
    budget = equity * risk_pct / 100.0
    cap = equity * max_pct / 100.0
    if max_pct > 0.0 and budget > cap:
        return cap
    return budget


def min_lot_allowed(min_loss, equity, risk_pct=0.5, max_pct=1.0):
    """The smallest lot must fit the budget. A bigger loss means no trade."""
    return min_loss <= risk_budget(equity, risk_pct, max_pct)


def percent_loss_hit(pnl, basis, percent):
    limit = basis * percent / 100.0
    return limit > 0.0 and pnl <= -limit


def test_minimum_lot_must_fit_the_risk_cap():
    assert risk_budget(100.0) == 0.5
    assert risk_budget(100.0, 2.0, 1.0) == 1.0
    assert min_lot_allowed(0.40, 100.0) is True
    assert min_lot_allowed(0.80, 100.0) is False
    assert min_lot_allowed(4.64, 94.61) is False
    assert percent_loss_hit(-2.0, 100.0, 2.0) is True
    assert percent_loss_hit(-1.9, 100.0, 2.0) is False
    assert percent_loss_hit(-5.0, 100.0, 5.0) is True
    assert percent_loss_hit(0.0, 0.0, 2.0) is False
    assert stop_distance(6.0, 0.2, 3655.0) == 6.0


def test_filling_mode_uses_symbol_mask_once():
    assert filling_mode(1) == 0
    assert filling_mode(2) == 1
    assert filling_mode(3) == 0
    assert filling_mode(0) == 2


def effective_stop_for_account(equity, risk_pct=0.25, max_loss_usd=0.25, atr_dist=1.5, min_dist=0.20, tick_size=0.01, loss_per_unit=1.0):
    """Mirror V6.02 FIX-01: cap SL at min(max_loss_usd, equity * risk_pct%) floored to tick_size."""
    import math
    budget = equity * risk_pct / 100.0
    cap_usd = min(max_loss_usd, budget) if budget > 0.0 else max_loss_usd
    cap_dist = cap_usd / loss_per_unit
    if cap_dist > min_dist:
        cap_dist = math.floor(cap_dist / tick_size) * tick_size
    dist = max(atr_dist, min_dist)
    if cap_dist > 0.0 and dist > cap_dist:
        dist = max(cap_dist, min_dist)
    min_lot_loss = dist * loss_per_unit
    return dist if min_lot_loss <= budget + 1e-9 else None


def daily_consec_losses(deals_oldest_first, day_start):
    """Mirror V6.02 FIX-02: only count closed positions on/after day_start."""
    count = 0
    seen_pos = set()
    for deal_time, pos_id, net in reversed(deals_oldest_first):
        if deal_time < day_start:
            continue
        if pos_id in seen_pos:
            continue
        seen_pos.add(pos_id)
        if net < 0.0:
            count += 1
        else:
            break
    return count


def adjust_peak_for_balance(peak_equity, equity, balance_deltas):
    """Mirror V6.02 SAFE-03: deposits/withdrawals adjust peak_equity without triggering false DD."""
    peak = max(peak_equity, equity)
    for delta in balance_deltas:
        if delta != 0.0:
            peak = max(equity, peak + delta)
    dd_pct = (peak - equity) / peak * 100.0 if peak > 0.0 else 0.0
    return peak, dd_pct


def position_closed_net(deals):
    """Mirror V6.02 FIX-06: sum IN + partial/final OUT deals; known only if an OUT deal exists."""
    total = 0.0
    known = False
    for entry, profit, swap, comm in deals:
        if entry == "out":
            known = True
        total += profit + swap + comm
    return (round(total, 6) if known else None), known


def session_allows_hour(hour, start_hour, end_hour):
    """Mirror V6.02 SAFE-05: support both intraday and overnight ranges."""
    if start_hour <= end_hour:
        return start_hour <= hour < end_hour
    return hour >= start_hour or hour < end_hour


def test_v602_preservation_fixes():
    # FIX-01: Account at $100, $99.75 (after 1 loss), $80.00 still trades; $79.00 refuses safely.
    assert effective_stop_for_account(100.0) == 0.25
    assert effective_stop_for_account(99.75) == 0.24
    assert effective_stop_for_account(80.0) == 0.20
    assert effective_stop_for_account(79.0) is None

    # FIX-02: 3 losses yesterday (t=100..300) do not lock today (day_start=1000).
    deals = [(100, 1, -0.25), (200, 2, -0.25), (300, 3, -0.25)]
    assert daily_consec_losses(deals, day_start=1000) == 0
    deals.append((1100, 4, -0.24))
    assert daily_consec_losses(deals, day_start=1000) == 1

    # SAFE-03: Withdrawing $20 profit from $120 -> $100 keeps DD at 0%.
    peak, dd = adjust_peak_for_balance(120.0, 100.0, [-20.0])
    assert peak == 100.0 and dd == 0.0

    # FIX-06: IN commission + OUT profit summed; un-synced history returns known=False.
    net, known = position_closed_net([("in", 0.0, 0.0, -0.07), ("out", 0.05, 0.0, 0.0)])
    assert known is True and net == -0.02
    net_missing, known_missing = position_closed_net([("in", 0.0, 0.0, -0.07)])
    assert known_missing is False and net_missing is None

    # SAFE-05: Intraday and overnight session checks.
    assert session_allows_hour(10, 7, 20) is True
    assert session_allows_hour(20, 7, 20) is False
    assert session_allows_hour(23, 22, 5) is True
    assert session_allows_hour(4, 22, 5) is True
    assert session_allows_hour(12, 22, 5) is False


if __name__ == "__main__":
    test_bos_ignores_signal_bar_high()
    test_bos_sell_and_equal_is_not_a_break()
    test_consecutive_losses_counts_past_two()
    test_profit_target_pauses_until_the_next_day()
    test_entry_stages_are_sequential()
    test_fallback_direction_prefers_h1()
    test_confirmation_accepts_a_quarter_body()
    test_v3_enters_on_a_closed_pullback()
    test_take_profit_follows_the_price()
    test_stop_stays_within_ten_percent_of_entry()
    test_confirmation_window_extends_after_retest()
    test_dca_adds_only_against_the_trade()
    test_higher_timeframes_gate_the_m1_entry()
    test_filling_mode_uses_symbol_mask_once()
    test_minimum_lot_must_fit_the_risk_cap()
    test_v602_preservation_fixes()
    print("ok")
