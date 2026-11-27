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


def daily_halt(pnl, trades=0, consec=0, loss_limit=10.0, max_trades=20, max_consec=4):
    """Loss, trade count, and losing streak pause new entries for the day."""
    if pnl <= -loss_limit:
        return "loss"
    if trades >= max_trades:
        return "trades"
    if consec >= max_consec:
        return "consec"
    return None


def profit_target_pauses_for_the_day(daily_pnl, target=10.0):
    """Today's closed profit pauses new entries. The next day starts from zero and trades again."""
    return daily_pnl >= target


def fallback_allowed(enabled, trades_sent):
    """A finished fallback does not turn the EA off. The next flat bar may enter again."""
    return enabled


def test_profit_target_pauses_until_the_next_day():
    assert profit_target_pauses_for_the_day(9.99) is False
    assert profit_target_pauses_for_the_day(10.0) is True
    assert profit_target_pauses_for_the_day(0.0) is False
    assert daily_halt(-10.0) == "loss"
    assert daily_halt(-2.0) is None
    assert daily_halt(0.0, trades=20) == "trades"
    assert daily_halt(0.0, trades=4) is None
    assert daily_halt(0.0, consec=4) == "consec"
    assert fallback_allowed(True, trades_sent=1) is True
    assert fallback_allowed(False, trades_sent=0) is False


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


def stop_distance(atr_dist, min_dist, loss_per_price, daily_limit):
    """Keep the ATR stop. Cap it at the daily loss. Never shrink it to the 0.5% budget."""
    if loss_per_price <= 0.0 or daily_limit <= 0.0:
        return None
    dist = max(atr_dist, min_dist)
    if dist * loss_per_price <= daily_limit:
        return dist
    capped = daily_limit / loss_per_price
    if capped < min_dist:
        return None
    if atr_dist > 0.0 and capped < atr_dist * 0.5:
        return None
    return capped


def test_stop_stays_wide_enough_for_gold():
    # 1.5 price of risk used to be squeezed until the loss fit a 0.50 budget.
    assert stop_distance(1.5, 0.2, 1.0, 2.0) == 1.5
    assert stop_distance(3.0, 0.2, 1.0, 2.0) == 2.0
    assert stop_distance(4.0, 0.2, 1.0, 2.0) == 2.0
    assert stop_distance(4.2, 0.2, 1.0, 2.0) is None
    assert stop_distance(0.4, 0.2, 1.0, 2.0) == 0.4
    assert stop_distance(0.1, 0.2, 1.0, 2.0) == 0.2


def confirm_deadline(old_expire, retest_bar, retest_lookback):
    """Confirmation gets its own bars after the retest. A longer existing window stays."""
    extra = retest_bar + retest_lookback * 60
    return extra if extra > old_expire else old_expire


def test_confirmation_window_extends_after_retest():
    assert confirm_deadline(1000, 900, 6) == 1260
    assert confirm_deadline(2000, 900, 6) == 2000


def test_filling_mode_uses_symbol_mask_once():
    assert filling_mode(1) == 0
    assert filling_mode(2) == 1
    assert filling_mode(3) == 0
    assert filling_mode(0) == 2


if __name__ == "__main__":
    test_bos_ignores_signal_bar_high()
    test_bos_sell_and_equal_is_not_a_break()
    test_consecutive_losses_counts_past_two()
    test_profit_target_pauses_until_the_next_day()
    test_entry_stages_are_sequential()
    test_fallback_direction_prefers_h1()
    test_confirmation_accepts_a_quarter_body()
    test_stop_stays_wide_enough_for_gold()
    test_confirmation_window_extends_after_retest()
    test_filling_mode_uses_symbol_mask_once()
    print("ok")
