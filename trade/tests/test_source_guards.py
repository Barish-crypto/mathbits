"""Static guards for the MQL5 source.

Python cannot execute MQL5 here, so these tests read the source and assert the
guard chain inside RunBasket is still present.
"""
import os
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SOURCE = os.path.join(ROOT, "GOLD_SCALPER_V2.mq5")


def read_source():
    with open(SOURCE, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def run_basket_body(src):
    start = src.index("void RunBasket()")
    end = src.index("\nvoid OnTick()", start)
    return src[start:end]


class SourceGuardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.src = read_source()
        cls.body = run_basket_body(cls.src)

    def test_version_is_6_35(self):
        self.assertIn('#property version   "6.35"', self.src)
        self.assertNotIn('#property version   "6.34"', self.src)
        self.assertNotIn('#property version   "6.33"', self.src)

    def test_startup_log_reports_atr_ceiling_for_small_account(self):
        # On a 100 USD account the 3% budget is 3.00 USD, so the nominal 5 USD
        # cap never binds. Startup must state the ATR that can actually trade.
        self.assertIn(
            "Budget fit: budget %.2f at %.2f x ATR allows M1 ATR <= %.0f points",
            self.src)
        self.assertIn("budget / (InpATRMultiplier * loss_per_unit)", self.src)

    def test_bos_lookback_is_seven(self):
        self.assertIn("InpBOSLookback        = 7", self.src)
        self.assertNotIn("InpBOSLookback        = 8", self.src)

    def test_countertrend_scalp_is_off(self):
        self.assertIn("InpAllowCounterTrend  = false", self.src)
        self.assertNotIn("InpAllowCounterTrend  = true", self.src)

    def test_strict_livermore_requires_htf_trend_and_breakout_filters(self):
        self.assertIn("Livermore setup rejected: D1/H1 trend neutral", self.src)
        self.assertIn("if(body_ratio < InpConfirmBodyMin) return false;", self.src)
        self.assertIn("if(s[0].tick_volume < InpMinTickVolume) return false;", self.src)
        self.assertIn("Spread %I64d points exceeds limit %.0f", self.src)

    def test_trailing_step_is_tighter(self):
        self.assertIn("InpTrailStepR         = 0.05", self.src)
        self.assertNotIn("InpTrailStepR         = 0.25", self.src)
        self.assertNotIn("InpTrailStepR         = 0.5", self.src)

    def test_session_covers_the_whole_broker_day(self):
        # 0..24 makes the outside-session test unreachable, so every weekday
        # bar is eligible. Requested by the user on 2026-12-07.
        self.assertIn("InpStartHour          = 0", self.src)
        self.assertIn("InpEndHour            = 24", self.src)
        self.assertNotIn("InpEndHour            = 15", self.src)

    def test_hour_exclusion_is_empty_but_still_implemented(self):
        # The filter stays in the code so it can be switched back on with one
        # preset edit; it is simply empty in the shipped profile.
        self.assertIn('InpSkipHours          = ""', self.src)
        self.assertNotIn('InpSkipHours          = "11,12,14"', self.src)
        body = self.src[self.src.index("bool TimeFilterOK"):self.src.index("// The score learns")]
        self.assertIn("StringSplit(InpSkipHours, ',', excluded)", body)
        self.assertIn("Inside an excluded hour", body)

    def test_pullback_entry_is_the_default(self):
        self.assertIn("InpFastEntry          = false", self.src)
        self.assertIn("MeasuredPullback(want_buy, stop_dist)", self.src)

    def test_basket_exposure_is_reduced(self):
        self.assertIn("InpBasketOrders         = 5", self.src)
        self.assertIn("InpBasketLossPercent    = 15.0", self.src)

    def test_active_cap_is_five_usd(self):
        # Raised from 3.0 to 5.0 by explicit user decision on 2026-12-07 so an
        # ATR stop wider than 3 USD is no longer refused outright. The 3 percent
        # risk budget still caps the real loss at min(3% equity, 5 USD).
        self.assertIn("InpRiskPercent        = 3.0", self.src)
        self.assertIn("InpMaxLossPerTradeUSD = 5.0", self.src)
        self.assertIn("InpRiskPercent > 3.0", self.src)
        self.assertNotIn("InpMaxLossPerTradeUSD = 3.0", self.src)

    def test_basket_target_is_twenty_percent_over_cost(self):
        self.assertIn("InpBasketProfitOverCost = 0.20", self.src)
        self.assertNotIn("InpBasketProfitOverCost = 0.15", self.src)
        self.assertIn("InpBasketProfitOverCost > 0.20", self.src)

    def test_basket_default_is_opt_in(self):
        self.assertIn("InpBasketEnabled        = false", self.src)

    def test_run_basket_keeps_every_guard(self):
        required = [
            "g_risk.CanTrade(reason)",
            "InpDailyProfitTargetUSD",
            "g_spread.IsSpreadOK(reason)",
            "g_spread.IsLiquidityOK(reason)",
            "InpMinATRPoints",
            "TimeFilterOK(reason)",
            "g_news.CanTrade(reason)",
            "g_monitor.BeforeTrade()",
        ]
        for token in required:
            self.assertIn(token, self.body, token)
        self.assertNotIn("g_news.HasLoadedEvents()", self.body)

    def test_self_monitor_applies_spread_to_both_modes(self):
        self.assertNotIn(
            "!InpBasketEnabled && SymbolInfoInteger(m_symbol, SYMBOL_SPREAD)",
            self.src,
        )

    def test_self_monitor_uses_basket_budget(self):
        audit = self.src[self.src.index("void AuditTrades()"):self.src.index("void Check()")]
        self.assertIn("InpBasketEnabled", audit)
        self.assertIn("InpBasketLossPercent", audit)
        self.assertIn("InpBasketOrders", audit)

    def test_description_matches_the_shipped_behaviour(self):
        line = [l for l in self.src.splitlines() if l.startswith("#property description")][0]
        self.assertIn("V6.35", line)
        self.assertIn("whole broker day", line)
        self.assertIn("0.05R trail", line)
        self.assertIn("7-bar M1 BOS", line)
        self.assertIn("1.0xATR stop", line)
        self.assertIn("data-fresh gate before ATR", line)
        self.assertNotIn("0.25R trail", line)

    def test_startup_log_does_not_advertise_an_old_version(self):
        self.assertIn('"V6.35 preservation rules', self.src)
        self.assertNotIn('"V6.34 preservation rules', self.src)

    def test_atr_multiplier_default_is_the_validated_1_0(self):
        # A/B on 100 USD: 1.0 gave 49 trades, net +13.94, DD equity 14.41%.
        # 0.6 breached daily loss and DD; 1.5 had fewer entries.
        self.assertIn("InpATRMultiplier      = 1.0", self.src)
        self.assertNotIn("InpATRMultiplier      = 1.5", self.src)

    def test_pullback_wait_is_an_explicit_switch(self):
        # Entry counts were dominated by the extra pullback bar: the 100 USD A/B
        # logged 23,003 "Waiting for a one-minute pullback" skips. It must be a
        # named input, and turning it off must not touch the money guards.
        self.assertIn("input bool    InpPullbackRequired   = true;", self.src)
        self.assertIn("bool use_pullback = (!InpPullbackRequired || InpFastEntry);", self.src)
        self.assertIn("int pullback = (use_pullback ? 3 : MeasuredPullback(want_buy, stop_dist));", self.src)
        # The risk caps stay hard-coded regardless of the new switch.
        for guard in ("InpRiskPercent > 3.0", "InpDailyLossLimitUSD <= 0.0",
                      "InpMaxDrawdownPercent <= 0.0", "InpMaxLossPerTradeUSD <= 0.0"):
            self.assertIn(guard, self.src)
        self.assertNotIn("!InpPullbackRequired ||", self.src.split("INIT_PARAMETERS_INCORRECT")[0].split("Unsafe inputs")[0])

    def test_market_data_freshness_is_a_hard_gate(self):
        # Master Brain hard gate: stale data forces WAIT. A warning is not a gate.
        self.assertIn("bool DataFresh(string &reason) const", self.src)
        self.assertIn("bool IsDataFresh(int &lag, int &allowed) const", self.src)
        self.assertIn("else if(!DataFresh(reason)) { }", self.src)
        on_tick = self.src[self.src.index("void OnTick()"):]
        self.assertIn("g_monitor.DataFresh(reason)", self.body)
        self.assertIn("g_monitor.DataFresh(reason)", on_tick)

    def test_data_fresh_is_reported_before_atr_in_both_paths(self):
        # A stale feed makes ATR read 0.0; the log must say "Market data stale",
        # not "M1 ATR 0.0 points", otherwise the funnel blames volatility.
        on_tick = self.src[self.src.index("void OnTick()"):]
        for body in (self.body, on_tick):
            fresh = body.index("g_monitor.DataFresh(reason)")
            atr = body.index("double atr_pts =")
            self.assertLess(fresh, atr)

    def test_data_fresh_also_checks_the_last_closed_m1_bar(self):
        # 09/12 log: 154 minutes of "M1 ATR 0.0 outside [20,900]" with no new
        # closed M1 bar. A tick-time check alone passes while ATR stays stale,
        # so freshness must also look at the last closed M1 bar.
        self.assertIn("iTime(m_symbol, PERIOD_M1, 1)", self.src)
        self.assertIn("int bar_age", self.src)
        self.assertIn("int bar_allowed = 60 + m_max_latency_sec", self.src)
        # Backtests keep the relaxed single check so tester runs stay valid.
        body = self.src[self.src.index("bool IsDataFresh(int &lag, int &allowed, int &source) const"):]
        body = body[:body.index("string KeySafe()")]
        tester_branch = body[body.index("if(tester)"):body.index("// Tick lag first")]
        self.assertIn("return (lag <= allowed)", tester_branch)
        self.assertNotIn("iTime(", tester_branch)

    def test_the_two_staleness_clocks_are_reported_separately(self):
        # 09/12 live log printed "Symbol time lag 2504 s exceeds 30 s" while the
        # tick lag was fine: the value was a closed-market M1 bar age measured
        # against the 30 s tick threshold. Each clock must report its own limit.
        self.assertIn("int bar_allowed = 60 + m_max_latency_sec", self.src)
        self.assertIn('"Last closed M1 bar is %d s old, limit %d s; new entries blocked"', self.src)
        self.assertIn('"Symbol time lag %d s exceeds %d s; new entries blocked"', self.src)
        self.assertIn('"Market data stale: last closed M1 bar is %d s old, limit %d s"', self.src)
        # The tick check must run before the bar check so `lag` is never stale
        # when the bar comparison replaces it.
        body = self.src[self.src.index("bool IsDataFresh(int &lag, int &allowed, int &source) const"):]
        body = body[:body.index("string KeySafe()")]
        self.assertLess(body.index("// Tick lag first"), body.index("int bar_age"))
        # `allowed` must still be the tick threshold when the tick comparison
        # runs; the bar limit lives in its own local.
        tick_part = body[body.index("// Tick lag first"):body.index("// Newest CLOSED M1 bar")]
        self.assertIn("if(lag > allowed) return false;", tick_part)
        self.assertNotIn("bar_allowed", tick_part)

    def test_news_calendar_must_have_future_events(self):
        # A calendar made only of past events cannot prove "news clear".
        self.assertIn("m_future_count", self.src)
        self.assertIn("if(t > now) m_future_count++", self.src)
        self.assertIn("News calendar has no future events", self.src)
        self.assertIn("return m_enabled && m_usable && m_future_count > 0", self.src)

    def test_entry_audit_trail_is_local_only(self):
        # Never claim a 17-skill approval that MT5 cannot observe.
        self.assertIn("void LogEntryAudit(bool want_buy, const string mode)", self.src)
        self.assertIn("gates=risk:local_ok,portfolio:local_ok,news:local_ok,data:local_ok,execution:local_ok,monitor:local_ok,spread:local_ok", self.src)
        self.assertIn("external_approvals=none", self.src)
        self.assertIn("evidence=EA-local-only", self.src)
        self.assertIn('LogEntryAudit(want_buy, "BASKET")', self.body)
        on_tick = self.src[self.src.index("void OnTick()"):]
        self.assertIn('LogEntryAudit(want_buy, scalp ? "SCALP" : "PLAN")', on_tick)

    def test_every_skip_writes_a_structured_wait_audit(self):
        # Master Brain audit: WAIT is a decision, not an invisible side effect.
        self.assertIn("void LogDecision(const string level, const string reason)", self.src)
        self.assertIn('if(level != "SKIP") return;', self.src)
        self.assertIn("decision=WAIT mode=%s reason=%s", self.src)
        self.assertNotIn('g_logger.Log("SKIP",', self.src)
        self.assertGreater(self.src.count('LogDecision("SKIP",'), 30)

    def test_execution_and_portfolio_gates_are_shared_by_both_paths(self):
        # BASKET previously lacked the terminal/algo/symbol readiness check.
        self.assertIn("bool ExecutionReady(string &reason)", self.src)
        self.assertIn("bool PortfolioReady(string &reason)", self.src)
        on_tick = self.src[self.src.index("void OnTick()"):]
        for body in (self.body, on_tick):
            self.assertIn("if(!ExecutionReady(reason))", body)
            self.assertIn("if(!PortfolioReady(reason))", body)
        self.assertNotIn("if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED)", on_tick)

    def test_startup_logs_the_server_clock_offset(self):
        # The news calendar is written in broker time, so the offset has to be
        # readable from the log instead of guessed.
        self.assertIn("Clock: server=", self.src)
        self.assertIn("TimeGMT()", self.src)
        self.assertIn("server-gmt=", self.src)

    def test_startup_warns_when_the_basket_stop_exceeds_the_daily_limit(self):
        body = self.src[self.src.index("Basket risk budget"):]
        self.assertIn("Basket risk budget", self.src)
        self.assertIn("basket_stop > InpDailyLossLimitUSD", body)
        self.assertIn("exceeds the daily loss limit", body)

    def test_demo_only_default_blocks_real_account_without_opt_in(self):
        self.assertIn("input bool    InpAllowRealAccount   = false;", self.src)
        self.assertIn("AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL", self.src)

    def test_m1_bar_age_measures_from_bar_close_not_open(self):
        # iTime(..., PERIOD_M1, 1) returns bar OPEN time; age must be measured from close (open + 60s).
        self.assertIn("datetime last_bar_close = last_bar + 60;", self.src)
        self.assertIn("int bar_age = (int)(symbol_time - last_bar_close);", self.src)

    def test_reinit_resets_trading_ready_so_indicators_rebuild(self):
        # MT5 preserves global variables across REASON_PARAMETERS / REASON_CHARTCHANGE.
        # OnDeinit releases indicator handles via g_trend.Deinit(), so g_trading_ready
        # must be reset to false or StartWhenServerReady() skips re-init and ATR reads 0.0.
        on_init = self.src[self.src.index("int OnInit()"):self.src.index("void OnTimer()")]
        on_deinit = self.src[self.src.index("void OnDeinit("):self.src.index("ENUM_TREND AgreePair(")]
        self.assertIn("g_trading_ready = false;", on_init)
        self.assertIn("g_trading_ready = false;", on_deinit)


if __name__ == "__main__":
    unittest.main()
