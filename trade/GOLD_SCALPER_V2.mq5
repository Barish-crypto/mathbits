//+------------------------------------------------------------------+
//|                                            GOLD_SCALPER_V2.mq5    |
//|  Liquidity Sweep Scalper for XAUUSD - Initial Capital: 100 USD    |
//|                                                                  |
//|  MODULES: TrendEngine, LiquidityEngine, EntryEngine, RiskEngine,  |
//|           BrokerEngine, SpreadGuard, NewsGuard, ExecutionEngine,  |
//|           TradeLogger                                            |
//|                                                                  |
//|  PRESERVATION-FIRST: No Martingale / Grid / Averaging / Recovery  |
//+------------------------------------------------------------------+

#include "Trade.mqh"

#property copyright "Autonomous Quant Developer"
#property version   "6.35"
#property description "V6.35: whole broker day, 5 USD cap, 1.0xATR stop, 7-bar M1 BOS, optional pullback wait, 0.05R trail, 20% basket target; data-fresh gate before ATR with separate tick-lag and M1-bar diagnostics."

//--- Enums -----------------------------------------------------------
enum ENUM_TREND  { TREND_UP, TREND_DOWN, TREND_NEUTRAL };
enum ENUM_SIGNAL { SIGNAL_NONE, SIGNAL_BUY, SIGNAL_SELL };
// How many timeframes must agree before an entry may be planned.
// 0 reproduces V6.04 exactly; it is kept so the old behaviour stays auditable.
enum ENUM_FRAME_MODE
{
   FRAME_STRICT      = 0, // V6.04: D1/H1, M45/M30 and M5 must all agree
   FRAME_SWING_M5    = 1, // D1/H1 and M5 must agree; M45/M30 may not oppose
   FRAME_SWING_ONLY  = 2, // D1/H1 only; M45/M30 and M5 are advisory
   FRAME_M5_FALLBACK = 3  // First non-neutral of D1/H1, M45/M30, M5 decides
};
// Safe-mode cause codes. Persisted numerically so state survives a restart.
enum ENUM_MON_CODE
{
   MON_OK=0, MON_CONNECTION=1, MON_ALGO=2, MON_DATA=3, MON_PRICE=4,
   MON_MISSING_SL=5, MON_DUPLICATE=6, MON_MARGIN=7, MON_RISK=8,
   MON_ORDER=9, MON_MODIFY=10, MON_RETRY=11
};

//--- Broker specification snapshot ----------------------------------
struct SBrokerSpecs
{
   double contract_size;
   double tick_size;
   double tick_value;
   double tick_value_loss;
   double volume_min;
   double volume_max;
   double volume_step;
   int    stops_level;      // points
   int    freeze_level;     // points
   int    digits;
   double point;
   bool   valid;
};

//--- Inputs ----------------------------------------------------------
input double  InpRiskPercent        = 3.0;      // Risk percent of equity per trade
input bool    InpDailyMoneyHalt     = true;     // Required: pause entries at daily profit/loss threshold
input bool    InpContinuousDemo     = false;   // Retired. Loss, drawdown and trade-count halts always stay on.
input double  InpDailyLossLimitUSD  = 9.0;      // Daily realized + floating loss limit in account currency
input double  InpDailyProfitTargetUSD = 30.0;   // Pause ceiling in account currency. Not a quota.
input double  InpWeeklyLossLimitUSD = 18.0;     // Weekly realized + floating loss limit
input double  InpMaxDrawdownPercent = 15.0;     // Peak-equity drawdown lock; persisted per account/magic
input int     InpMaxTradesPerDay    = 5;        // Required positive daily entry cap
input int     InpMaxConsecLosses    = 3;        // Required positive consecutive-loss halt
input double  InpMinRR              = 2.0;      // Minimum Risk:Reward ratio
input bool    InpFlexibleTP         = true;    // DEMO: let the runner trail instead of a fixed 2R TP
input double  InpRunnerR            = 8.0;      // Runner target in R when flexible TP is on
input bool    InpFallbackEntry      = false;    // Must remain false; unsafe fallback is rejected at init
input double  InpMaxLossPerTradeUSD = 5.0;      // Maximum loss of one minimum-lot order
input double  InpMaxStopPercent     = 10.0;     // Maximum stop distance as a percent of the entry price
input bool    InpDcaEnabled         = false;    // Must remain false; DCA is disabled in this build
input int     InpDcaMaxAdds         = 0;        // Retained for .set compatibility; DCA is disabled
input double  InpDcaStepAtr         = 0.5;      // ATR multiple between adds
input int     InpFallbackCooldownMin = 0;       // Minutes to wait after a losing close. 0 keeps trading.

input int     InpSwingLookback      = 20;       // M5 bars used to find liquidity pool
input int     InpEMAFast            = 50;       // EMA fast period
input int     InpEMASlow            = 200;      // EMA slow period
input int     InpATRPeriod          = 14;       // ATR period
input double  InpATRMultiplier      = 1.0;      // ATR multiplier for stop distance; 1.0 validated on 100 USD A/B
input int     InpBOSLookback        = 7;        // M1 bars for Break of Structure
input int     InpRetestLookback     = 6;        // M1 bars for retest window
input double  InpRetestTolerancePts = 15;       // Retest tolerance in points
input double  InpConfirmBodyMin     = 0.25;     // Confirmation body as a fraction of the candle range
input ENUM_FRAME_MODE InpFrameMode  = FRAME_SWING_M5; // Which timeframes must agree before an entry is planned
input bool    InpSweepRequired      = true;     // Require a real M5 liquidity sweep before the M1 setup
input bool    InpRetestRequired     = true;     // Require the M1 retest of the sweep level
input bool    InpAllowCounterTrend  = false;   // Off: never take the M5 sweep against aligned higher frames
input bool    InpFibEnabled         = true;    // DEMO toggle: allow Fibonacci retracement levels as setup levels
input int     InpFibLookback        = 50;       // Completed M5 bars for the Fibonacci swing
input bool    InpFastEntry          = false;   // Default off: require the M1 pullback after BOS/retest/confirmation
input bool    InpPullbackRequired   = true;    // Keep the extra M1 pullback bar wait after the confirmation candle
input bool    InpLivermoreMode      = true;    // DEMO toggle: M1 pivot breakout in the higher-frame direction

input double  InpMaxSpreadPoints    = 50;       // Max allowed spread in points
input int     InpMinTickVolume      = 30;       // Minimum M1 tick volume (liquidity)
input double  InpMinATRPoints       = 20;       // Minimum ATR in points (avoid dead market)
input double  InpMaxATRPoints       = 600;      // Maximum ATR in points (avoid chaos)

input bool    InpTradeWeekdaysOnly  = true;     // No weekend trading
input int     InpStartHour          = 0;        // Trading session start hour (broker time)
input int     InpEndHour            = 24;       // Trading session end hour (broker time)
input string  InpSkipHours          = "";  // Additional excluded hours (broker time, comma separated)
input bool    InpNewsGuardEnabled   = true;     // Enable news blackout from CSV
input int     InpNewsBlackoutMin    = 30;       // Minutes before/after news event
input string  InpNewsFile           = "news_blackout.csv";

input bool    InpBreakEvenEnabled   = true;     // Move SL to break-even
input double  InpBERtriggerR        = 1.0;      // Trigger BE at N x initial R
input double  InpBEBufferPoints     = 10;       // BE buffer in points
input bool    InpTrailingEnabled    = true;     // Conditional trailing stop
input double  InpTrailStartR        = 1.0;      // Start trailing at N x initial R
input double  InpTrailStepR         = 0.05;     // Tighter trail step in R multiples

input long    InpMagic              = 2026112702; // Magic number. New value starts a fresh demo day.
input string  InpComment            = "GSV2";    // Order comment
input string  InpLogFile            = "GOLD_SCALPER_V2.log";

//--- Self-monitoring inputs (no strategy or risk parameter is changed) ---
input bool    InpSelfMonitorEnabled = true;     // Enable health/trade monitoring and safe mode
input int     InpHealthCheckSec     = 15;       // Seconds between full health audits
input int     InpMaxDataLatencySec  = 30;       // Symbol time lag that becomes a stale-data warning
input int     InpMinTicksPerMin     = 2;        // Minimum ticks per minute before a stale-tick warning
input double  InpMinFreeMarginUSD   = 5.0;      // Stop new entries below this free margin
input double  InpMaxPriceJumpPct    = 2.0;      // One-tick price jump that triggers safe mode
input int     InpRetryMaxAttempts   = 3;        // Bounded retries per recoverable operation
input int     InpSafeModeRecoverSec = 60;       // Minimum verified clean time before auto-exit
input bool    InpAllowRealAccount   = false;    // DEMO-only default: explicit opt-in required for REAL accounts

input group "=== One basket: 5 orders ==="
input bool   InpBasketEnabled        = false;   // Opt-in basket; safe single-order mode by default
input int    InpBasketOrders         = 5;       // Orders in the basket. Hard maximum is 10
input double InpBasketLot            = 0.01;    // Lot of each order. Refused if the symbol minimum is larger
input double InpBasketLossPercent    = 15.0;    // Close the basket at this loss, percent of balance
input double InpBasketProfitOverCost = 0.20;    // Take profit at this fraction above the spread cost (0.10 to 0.20)

//--- Global helpers --------------------------------------------------
double NormalizePriceValue(double price)
{
   double ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(ts <= 0.0) ts = _Point;
   int d = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   return NormalizeDouble(MathRound(price / ts) * ts, d);
}

int StepDigits(double step)
{
   int d = 0;
   double v = step;
   while(d < 8 && MathAbs(v - MathRound(v)) > 1e-10)
   {
      v *= 10.0;
      d++;
   }
   return d;
}

string NowString()
{
   MqlDateTime t;
   TimeToStruct(TimeCurrent(), t);
   return StringFormat("%04d.%02d.%02d %02d:%02d:%02d",
                       t.year, t.mon, t.day, t.hour, t.min, t.sec);
}

string MakeGlobalKey(const string prefix, long login, const string symbol, long magic)
{
   string key = StringFormat("%s_%I64d_%I64d_%s", prefix, login, magic, symbol);
   if(StringLen(key) > 63)
      key = StringSubstr(key, 0, 63);
   return key;
}

// A USC balance of 10,000 is 100 US dollars. Absolute limits are written in
// dollars, so they are scaled into the account currency. Risk percent is
// already a fraction of equity and is not scaled. This does not raise risk.
double AccountUnitScale()
{
   string c = AccountInfoString(ACCOUNT_CURRENCY);
   if(c == "USC" || c == "EUC" || c == "GBC" || c == "CHC" ||
      c == "AUC" || c == "CAC" || c == "NZC")
      return 100.0;
   return 1.0;
}

double AccountMoney(double usd_amount)
{
   return usd_amount * AccountUnitScale();
}

//+------------------------------------------------------------------+
//| MODULE: TradeLogger                                               |
//+------------------------------------------------------------------+
class CTradeLogger
{
private:
   int    m_handle;
   bool   m_active;
public:
   CTradeLogger() : m_handle(INVALID_HANDLE), m_active(false) {}

   bool Init(string filename)
   {
      m_handle = FileOpen(filename, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
      if(m_handle == INVALID_HANDLE)
         m_handle = FileOpen(filename, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
      if(m_handle == INVALID_HANDLE)
      {
         PrintFormat("[TradeLogger] Cannot open log file %s, err=%d", filename, GetLastError());
         m_active = false;
         return false;
      }
      FileSeek(m_handle, 0, SEEK_END);
      m_active = true;
      Log("INFO", "=== GOLD SCALPER V6 started ===");
      return true;
   }

   void Log(string level, string message)
   {
      string line = StringFormat("[%s] [%s] %s", NowString(), level, message);
      Print(line);
      if(m_active)
      {
         FileWrite(m_handle, line);
         FileFlush(m_handle);
      }
   }

   void Deinit()
   {
      if(m_active)
      {
         Log("INFO", "=== GOLD SCALPER V6 stopped ===");
         FileClose(m_handle);
         m_active = false;
      }
   }
};

//+------------------------------------------------------------------+
//| MODULE: BrokerEngine                                              |
//+------------------------------------------------------------------+
class CBrokerEngine
{
private:
   string        m_symbol;
   SBrokerSpecs  m_specs;
   CTradeLogger *m_log;

public:
   CBrokerEngine() { ZeroMemory(m_specs); m_specs.valid = false; }

   bool Init(string symbol, CTradeLogger *logger, bool announce = true)
   {
      m_symbol = symbol;
      m_log = logger;
      return Refresh(announce);
   }

   bool Refresh(bool announce = true)
   {
      m_specs.contract_size   = SymbolInfoDouble(m_symbol, SYMBOL_TRADE_CONTRACT_SIZE);
      m_specs.tick_size       = SymbolInfoDouble(m_symbol, SYMBOL_TRADE_TICK_SIZE);
      m_specs.tick_value      = SymbolInfoDouble(m_symbol, SYMBOL_TRADE_TICK_VALUE);
      m_specs.tick_value_loss = SymbolInfoDouble(m_symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
      m_specs.volume_min      = SymbolInfoDouble(m_symbol, SYMBOL_VOLUME_MIN);
      m_specs.volume_max      = SymbolInfoDouble(m_symbol, SYMBOL_VOLUME_MAX);
      m_specs.volume_step     = SymbolInfoDouble(m_symbol, SYMBOL_VOLUME_STEP);
      m_specs.stops_level     = (int)SymbolInfoInteger(m_symbol, SYMBOL_TRADE_STOPS_LEVEL);
      m_specs.freeze_level    = (int)SymbolInfoInteger(m_symbol, SYMBOL_TRADE_FREEZE_LEVEL);
      m_specs.digits          = (int)SymbolInfoInteger(m_symbol, SYMBOL_DIGITS);
      m_specs.point           = SymbolInfoDouble(m_symbol, SYMBOL_POINT);

      m_specs.valid = (m_specs.contract_size > 0 && m_specs.tick_size > 0 &&
                       m_specs.tick_value > 0 && m_specs.volume_min > 0 &&
                       m_specs.volume_max >= m_specs.volume_min &&
                       m_specs.volume_step > 0 && m_specs.point > 0);

      if(!m_specs.valid)
      {
         if(announce && m_log != NULL)
            (*m_log).Log("ERROR", "Broker specs invalid - trading disabled");
         return false;
      }

      if(announce && m_log != NULL)
         (*m_log).Log("INFO", StringFormat(
            "Broker: contract=%.2f tickSize=%.8f tickValue=%.6f tickValueLoss=%.6f volMin=%.4f volMax=%.4f volStep=%.4f stops=%d freeze=%d digits=%d",
            m_specs.contract_size, m_specs.tick_size, m_specs.tick_value,
            m_specs.tick_value_loss, m_specs.volume_min, m_specs.volume_max,
            m_specs.volume_step, m_specs.stops_level, m_specs.freeze_level, m_specs.digits));
      return true;
   }

   double Point()       const { return m_specs.point; }
   double TickSize()     const { return m_specs.tick_size; }
   double ContractSize() const { return m_specs.contract_size; }
   double VolumeMin()    const { return m_specs.volume_min; }
   double VolumeStep()   const { return m_specs.volume_step; }
   int    Digits()      const { return m_specs.digits; }
   int    StopsLevel()  const { return m_specs.stops_level; }
   int    FreezeLevel() const { return m_specs.freeze_level; }

   double NormalizeVolume(double vol) const
   {
      if(!m_specs.valid || vol <= 0.0) return 0.0;
      double steps = MathFloor((vol + 1e-12) / m_specs.volume_step);
      double v = steps * m_specs.volume_step;
      double max_steps = MathFloor((m_specs.volume_max + 1e-12) / m_specs.volume_step);
      if(v > m_specs.volume_max || steps > max_steps)
         v = max_steps * m_specs.volume_step;
      if(v + 1e-12 < m_specs.volume_min) return 0.0;
      return NormalizeDouble(v, StepDigits(m_specs.volume_step));
   }

   // Expected absolute loss using broker's own calculation (MANDATORY before entry)
   double ExpectedLoss(ENUM_ORDER_TYPE type, double volume, double entry, double sl)
   {
      double profit = 0.0;
      if(!OrderCalcProfit(type, m_symbol, volume, entry, sl, profit))
         return -1.0;
      return MathAbs(profit);
   }

   bool CalculateVolume(ENUM_ORDER_TYPE type, double entry, double sl,
                        double risk_budget, double &out_volume, double &out_loss,
                        string &reason)
   {
      out_volume = 0.0;
      out_loss = 0.0;

      double loss_min = ExpectedLoss(type, m_specs.volume_min, entry, sl);
      if(loss_min <= 0.0)
      {
         reason = "OrderCalcProfit failed or returned zero at minimum volume";
         return false;
      }
      if(loss_min > risk_budget)
      {
         reason = StringFormat("Min volume loss %.4f USD exceeds budget %.4f USD - NO TRADE",
                               loss_min, risk_budget);
         return false;
      }

      double raw = m_specs.volume_min * (risk_budget / loss_min);
      double vol = NormalizeVolume(raw);
      if(vol < m_specs.volume_min)
      {
         reason = "Calculated volume is below broker minimum - NO TRADE";
         return false;
      }

      double loss = ExpectedLoss(type, vol, entry, sl);
      if(loss <= 0.0)
      {
         reason = "OrderCalcProfit failed or returned zero at calculated volume";
         return false;
      }

      // Reduce one step at a time until within budget (never increase to recover)
      while(loss > risk_budget && vol > m_specs.volume_min)
      {
         vol = NormalizeVolume(vol - m_specs.volume_step);
         if(vol < m_specs.volume_min)
         {
            reason = "Volume reduction fell below broker minimum - NO TRADE";
            return false;
         }
         loss = ExpectedLoss(type, vol, entry, sl);
         if(loss <= 0.0) { reason = "OrderCalcProfit failed or returned zero in reduction loop"; return false; }
      }

      if(loss > risk_budget)
      {
         reason = "Cannot fit volume into risk budget - NO TRADE";
         return false;
      }

      double margin = 0.0;
      if(!OrderCalcMargin(type, m_symbol, vol, entry, margin))
      {
         reason = "OrderCalcMargin failed";
         return false;
      }
      if(margin > AccountInfoDouble(ACCOUNT_MARGIN_FREE))
      {
         reason = "Insufficient free margin - NO TRADE";
         return false;
      }

      out_volume = vol;
      out_loss = loss;
      return true;
   }

   bool ValidateStops(double entry, double sl, double tp, bool is_buy, string &reason)
   {
      double min_dist = (double)m_specs.stops_level * m_specs.point * 1.2;
      double sl_dist = MathAbs(entry - sl);
      double tp_dist = MathAbs(entry - tp);

      if(sl_dist < min_dist)
      {
         reason = "SL distance below broker stops level";
         return false;
      }
      if(tp_dist < min_dist)
      {
         reason = "TP distance below broker stops level";
         return false;
      }
      if(is_buy && (sl >= entry || tp <= entry))
      {
         reason = "Invalid BUY SL/TP geometry";
         return false;
      }
      if(!is_buy && (sl <= entry || tp >= entry))
      {
         reason = "Invalid SELL SL/TP geometry";
         return false;
      }
      return true;
   }

   double TickValueLoss() const { return m_specs.tick_value_loss; }
};

//+------------------------------------------------------------------+
//| MODULE: SpreadGuard                                                |
//+------------------------------------------------------------------+
class CSpreadGuard
{
private:
   double m_max_spread_points;
   int    m_min_tick_volume;

public:
   void Init(double max_spread_points, int min_tick_volume)
   {
      m_max_spread_points = max_spread_points;
      m_min_tick_volume = min_tick_volume;
   }

   bool IsSpreadOK(string &reason)
   {
      long spread = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
      if(spread <= 0)
      {
         reason = "Spread data unavailable";
         return false;
      }
      if((double)spread > m_max_spread_points)
      {
         reason = StringFormat("Spread %d points exceeds max %.0f", (int)spread, m_max_spread_points);
         return false;
      }
      return true;
   }

   bool IsLiquidityOK(string &reason)
   {
      MqlRates r[];
      ArraySetAsSeries(r, true);
      if(CopyRates(_Symbol, PERIOD_M1, 1, 1, r) < 1)
      {
         reason = "Cannot read M1 rates for liquidity check";
         return false;
      }
      if(r[0].tick_volume < m_min_tick_volume)
      {
         reason = StringFormat("M1 tick volume %I64d below minimum %d",
                               r[0].tick_volume, m_min_tick_volume);
         return false;
      }
      return true;
   }
};

//+------------------------------------------------------------------+
//| MODULE: NewsGuard                                                  |
//+------------------------------------------------------------------+
class CNewsGuard
{
private:
   bool     m_enabled;
   int      m_blackout_min;
   string   m_filename;
   datetime m_events[200];
   int      m_count;
   int      m_future_count;
   datetime m_last_load;
   bool     m_usable;
   CTradeLogger *m_log;

   void Reload()
   {
      m_count = 0;
      m_future_count = 0;
      m_usable = false;
      // No calendar is needed when the guard is off. When it is on, an
      // unreadable or empty calendar must stop entries, not silently allow them.
      if(!m_enabled)
      {
         m_usable = true;
         return;
      }
      int h = FileOpen(m_filename, FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
      if(h == INVALID_HANDLE)
      {
         if(m_log != NULL)
            (*m_log).Log("WARN", StringFormat(
               "News calendar '%s' cannot be read, err=%d. Entries blocked until it loads.",
               m_filename, GetLastError()));
         m_last_load = TimeCurrent();
         return;
      }

      datetime now = TimeCurrent();
      while(!FileIsEnding(h))
      {
         string line = FileReadString(h);
         StringTrimLeft(line);
         StringTrimRight(line);
         if(line == "" || StringGetCharacter(line, 0) == '#') continue;
         datetime t = StringToTime(line);
         if(t > 0 && m_count < 200)
         {
            m_events[m_count++] = t;
            // A calendar made only of past events cannot prove "news clear".
            if(t > now) m_future_count++;
         }
      }
      FileClose(h);
      m_last_load = TimeCurrent();
      m_usable = (m_count > 0);
      if(m_count == 0 && m_log != NULL)
         (*m_log).Log("WARN", StringFormat(
            "News calendar '%s' has 0 active events. Entries blocked until a real calendar is loaded.",
            m_filename));
      if(m_future_count == 0 && m_log != NULL)
         (*m_log).Log("WARN", StringFormat(
            "News calendar '%s' has no future events. Entries blocked until the calendar is refreshed.",
            m_filename));
   }

public:
   void Init(bool enabled, int blackout_min, string filename, CTradeLogger *logger)
   {
      m_enabled = enabled;
      m_blackout_min = blackout_min;
      m_filename = filename;
      m_log = logger;
      m_count = 0;
      m_future_count = 0;
      m_last_load = 0;
      m_usable = false;
      Reload();
   }

   bool CanTrade(string &reason)
   {
      if(!m_enabled) return true;
      if(TimeCurrent() - m_last_load > 3600) Reload();
      if(!m_usable)
      {
         reason = "News calendar unavailable or empty - NO TRADE";
         return false;
      }
      if(m_future_count <= 0)
      {
         reason = "News calendar has no future events - refresh calendar - NO TRADE";
         return false;
      }

      datetime now = TimeCurrent();
      for(int i = 0; i < m_count; i++)
      {
         double diff = (double)(now - m_events[i]);
         if(diff < 0.0) diff = -diff;
         if(diff <= (double)m_blackout_min * 60.0)
         {
            reason = "News blackout window active";
            return false;
         }
      }
      return true;
   }

   bool HasLoadedEvents() const
   {
      return m_enabled && m_usable && m_future_count > 0;
   }
};

//+------------------------------------------------------------------+
//| MODULE: RiskEngine                                                 |
//+------------------------------------------------------------------+
class CRiskEngine
{
private:
   double m_risk_pct;
   double m_daily_loss_limit;
   double m_weekly_loss_limit;
   double m_max_dd_pct;
   bool   m_money_halt;
   int    m_max_trades;
   int    m_max_consec;
   long   m_magic;
   string m_symbol;

   int    m_day_key;
   double m_daily_pnl;
   double m_weekly_pnl;
   int    m_trades_today;
   int    m_consec_losses;
   bool   m_halted;
   bool   m_history_ok;
   string m_halt_reason;
   double m_peak_equity;
   string m_peak_key;
   string m_bal_time_key;
   datetime m_last_bal_time;
   CTradeLogger *m_log;

   double DealNet(ulong ticket)
   {
      return HistoryDealGetDouble(ticket, DEAL_PROFIT)
           + HistoryDealGetDouble(ticket, DEAL_SWAP)
           + HistoryDealGetDouble(ticket, DEAL_COMMISSION);
   }

   double PositionNetInSelection(ulong pos_id, ulong fallback_ticket)
   {
      if(pos_id == 0) return DealNet(fallback_ticket);
      double total = 0.0;
      bool found = false;
      for(int k = 0; k < HistoryDealsTotal(); k++)
      {
         ulong t = HistoryDealGetTicket(k);
         if(t == 0) continue;
         if((ulong)HistoryDealGetInteger(t, DEAL_POSITION_ID) != pos_id) continue;
         long tp = HistoryDealGetInteger(t, DEAL_TYPE);
         if(tp != DEAL_TYPE_BUY && tp != DEAL_TYPE_SELL) continue;
         total += DealNet(t);
         found = true;
      }
      return found ? total : DealNet(fallback_ticket);
   }

   double FloatingNet()
   {
      double total = 0.0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         total += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      }
      return total;
   }

public:
   void Init(double risk_pct, double daily_loss, double weekly_loss, double max_dd_pct,
             bool money_halt, int max_trades, int max_consec,
             long magic, string symbol, CTradeLogger *logger)
   {
      m_risk_pct = risk_pct;
      m_daily_loss_limit = daily_loss;
      m_weekly_loss_limit = weekly_loss;
      m_max_dd_pct = max_dd_pct;
      m_money_halt = money_halt;
      m_max_trades = max_trades;
      m_max_consec = max_consec;
      m_magic = magic;
      m_symbol = symbol;
      m_log = logger;
      m_day_key = 0;
      m_daily_pnl = 0.0;
      m_weekly_pnl = 0.0;
      m_trades_today = 0;
      m_consec_losses = 0;
      m_halted = false;
      m_history_ok = true;
      m_halt_reason = "";
      long login = AccountInfoInteger(ACCOUNT_LOGIN);
      m_peak_equity = AccountInfoDouble(ACCOUNT_EQUITY);
      m_peak_key = MakeGlobalKey("GSV2_PEAK", login, m_symbol, m_magic);
      if(GlobalVariableCheck(m_peak_key))
         m_peak_equity = MathMax(m_peak_equity, GlobalVariableGet(m_peak_key));
      else
         GlobalVariableSet(m_peak_key, m_peak_equity);

      m_bal_time_key = MakeGlobalKey("GSV2_BAL", login, m_symbol, m_magic);
      if(GlobalVariableCheck(m_bal_time_key))
         m_last_bal_time = (datetime)GlobalVariableGet(m_bal_time_key);
      else
      {
         m_last_bal_time = TimeCurrent();
         GlobalVariableSet(m_bal_time_key, (double)m_last_bal_time);
      }
   }

   void RefreshDailyState()
   {
      datetime now_time = TimeCurrent();
      MqlDateTime now;
      TimeToStruct(now_time, now);
      int key = now.year * 10000 + now.mon * 100 + now.day;
      if(m_day_key != key)
      {
         m_day_key = key;
         m_daily_pnl = 0.0;
         m_trades_today = 0;
         m_consec_losses = 0;
         m_halted = false;
         m_halt_reason = "";
         if(m_log != NULL) (*m_log).Log("INFO", "New trading day - daily counters reset; weekly/equity guards remain active");
      }

      MqlDateTime day_parts = now;
      day_parts.hour = 0; day_parts.min = 0; day_parts.sec = 0;
      datetime day_start = StructToTime(day_parts);
      int days_from_monday = (now.day_of_week + 6) % 7;
      datetime week_start = day_start - (datetime)(days_from_monday * 86400);

      if(!HistorySelect(week_start, now_time + 60))
      {
         m_history_ok = false;
         return;
      }
      m_history_ok = true;

      double week_realized = 0.0;
      double day_realized = 0.0;
      int entries = 0;
      for(int i = 0; i < HistoryDealsTotal(); i++)
      {
         ulong ticket = HistoryDealGetTicket(i);
         if(ticket == 0) continue;
         long type = HistoryDealGetInteger(ticket, DEAL_TYPE);
         datetime deal_time = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
         if(type == DEAL_TYPE_BALANCE || type == DEAL_TYPE_CREDIT)
         {
            if(deal_time > m_last_bal_time)
            {
               double bal_delta = HistoryDealGetDouble(ticket, DEAL_PROFIT);
               if(bal_delta != 0.0)
               {
                  m_peak_equity = MathMax(AccountInfoDouble(ACCOUNT_EQUITY), m_peak_equity + bal_delta);
                  GlobalVariableSet(m_peak_key, m_peak_equity);
               }
               m_last_bal_time = deal_time;
               GlobalVariableSet(m_bal_time_key, (double)m_last_bal_time);
            }
            continue;
         }
         if(HistoryDealGetInteger(ticket, DEAL_MAGIC) != m_magic) continue;
         if(HistoryDealGetString(ticket, DEAL_SYMBOL) != m_symbol) continue;
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;

         double net = DealNet(ticket);
         week_realized += net;
         if(deal_time >= day_start)
         {
            day_realized += net;
            if(HistoryDealGetInteger(ticket, DEAL_ENTRY) == DEAL_ENTRY_IN) entries++;
         }
      }

      int consec = 0;
      ulong last_pos_id = 0;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = HistoryDealGetTicket(i);
         if(ticket == 0) continue;
         if(HistoryDealGetInteger(ticket, DEAL_MAGIC) != m_magic) continue;
         if(HistoryDealGetString(ticket, DEAL_SYMBOL) != m_symbol) continue;
         long type = HistoryDealGetInteger(ticket, DEAL_TYPE);
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;
         long entry = HistoryDealGetInteger(ticket, DEAL_ENTRY);
         if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY) continue;
         datetime deal_time = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
         if(deal_time < day_start) continue;
         ulong pos_id = (ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID);
         if(pos_id != 0 && pos_id == last_pos_id) continue;
         last_pos_id = pos_id;
         double net = PositionNetInSelection(pos_id, ticket);
         if(net < 0.0) consec++;
         else break;
      }

      double floating = FloatingNet();
      m_daily_pnl = day_realized + floating;
      m_weekly_pnl = week_realized + floating;
      m_trades_today = entries;
      m_consec_losses = consec;

      double equity = AccountInfoDouble(ACCOUNT_EQUITY);
      if(equity > m_peak_equity)
      {
         m_peak_equity = equity;
         GlobalVariableSet(m_peak_key, m_peak_equity);
      }
      double dd_pct = (m_peak_equity > 0.0 ? (m_peak_equity - equity) / m_peak_equity * 100.0 : 0.0);

      if(m_money_halt && m_daily_pnl <= -m_daily_loss_limit && !m_halted)
      {
         m_halted = true;
         m_halt_reason = StringFormat("Daily loss limit hit: %.2f USD", m_daily_pnl);
      }
      if(m_weekly_loss_limit > 0.0 && m_weekly_pnl <= -m_weekly_loss_limit && !m_halted)
      {
         m_halted = true;
         m_halt_reason = StringFormat("Weekly loss limit hit: %.2f USD", m_weekly_pnl);
      }
      if(m_max_dd_pct > 0.0 && dd_pct >= m_max_dd_pct && !m_halted)
      {
         m_halted = true;
         m_halt_reason = StringFormat("Peak-equity drawdown limit hit: %.2f%%", dd_pct);
      }
      if(m_max_trades > 0 && m_trades_today >= m_max_trades && !m_halted)
      {
         m_halted = true;
         m_halt_reason = "Max trades per day reached";
      }
      if(m_max_consec > 0 && m_consec_losses >= m_max_consec && !m_halted)
      {
         m_halted = true;
         m_halt_reason = "Max consecutive losses reached";
      }
   }

   bool CanTrade(string &reason)
   {
      if(!m_history_ok) { reason = "Cannot select account history - risk state unavailable"; return false; }
      // InpContinuousDemo used to wipe these halts. A profit target must not
      // disable the daily loss, weekly loss, drawdown, trade-count or
      // consecutive-loss stops, so the flag is ignored.
      if(m_halted) { reason = m_halt_reason; return false; }
      return true;
   }

   double GetRiskBudget()
   {
      return AccountInfoDouble(ACCOUNT_EQUITY) * (m_risk_pct / 100.0);
   }

   double GetDailyLossLimit() const { return m_daily_loss_limit; }
   double DailyPnL() const { return m_daily_pnl; }
   double WeeklyPnL() const { return m_weekly_pnl; }

   void LogState()
   {
      if(m_log == NULL) return;
      (*m_log).Log("INFO", StringFormat(
         "Risk state: dailyPnL=%.2f weeklyPnL=%.2f trades=%d consecLosses=%d peakEquity=%.2f halted=%s",
         m_daily_pnl, m_weekly_pnl, m_trades_today, m_consec_losses,
         m_peak_equity, (m_halted ? "YES" : "NO")));
   }
};

//+------------------------------------------------------------------+
//| MODULE: TrendEngine                                                |
//+------------------------------------------------------------------+
class CTrendEngine
{
private:
   int m_ema_fast_h1, m_ema_slow_h1;
   int m_ema_fast_m30, m_ema_slow_m30;
   int m_ema_fast_m5, m_ema_slow_m5;
   int m_ema_fast_m1, m_ema_slow_m1;
   int m_ema_fast_d1, m_ema_slow_d1;
   int m_atr_m5, m_atr_m1;

   datetime   m_cache_bar;
   ENUM_TREND m_cache_d1;
   ENUM_TREND m_cache_h1;
   ENUM_TREND m_cache_m45;
   ENUM_TREND m_cache_m30;
   ENUM_TREND m_cache_m5;

   double BufferValue(int handle, int shift)
   {
      double b[1];
      if(CopyBuffer(handle, 0, shift, 1, b) != 1) return 0.0;
      return b[0];
   }

   ENUM_TREND TrendFromEma(double fast, double slow)
   {
      if(fast <= 0.0 || slow <= 0.0) return TREND_NEUTRAL;
      if(fast > slow) return TREND_UP;
      if(fast < slow) return TREND_DOWN;
      return TREND_NEUTRAL;
   }

   double EmaLast(double &values[], int period)
   {
      int n = ArraySize(values);
      if(n < period || period < 1) return 0.0;
      double k = 2.0 / (period + 1.0);
      double ema = values[0];
      for(int i = 1; i < n; i++)
         ema = values[i] * k + ema * (1.0 - k);
      return ema;
   }

public:
   CTrendEngine() : m_ema_fast_h1(INVALID_HANDLE), m_ema_slow_h1(INVALID_HANDLE),
                    m_ema_fast_m30(INVALID_HANDLE), m_ema_slow_m30(INVALID_HANDLE),
                    m_ema_fast_m5(INVALID_HANDLE), m_ema_slow_m5(INVALID_HANDLE),
                    m_ema_fast_m1(INVALID_HANDLE), m_ema_slow_m1(INVALID_HANDLE),
                    m_ema_fast_d1(INVALID_HANDLE), m_ema_slow_d1(INVALID_HANDLE),
                    m_atr_m5(INVALID_HANDLE), m_atr_m1(INVALID_HANDLE),
                    m_cache_bar(0), m_cache_d1(TREND_NEUTRAL), m_cache_h1(TREND_NEUTRAL),
                    m_cache_m45(TREND_NEUTRAL), m_cache_m30(TREND_NEUTRAL),
                    m_cache_m5(TREND_NEUTRAL) {}

   bool Init(int fast, int slow, int atr_period)
   {
      m_ema_fast_h1 = iMA(_Symbol, PERIOD_H1, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_h1 = iMA(_Symbol, PERIOD_H1, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_fast_m30 = iMA(_Symbol, PERIOD_M30, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_m30 = iMA(_Symbol, PERIOD_M30, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_fast_m5 = iMA(_Symbol, PERIOD_M5, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_m5 = iMA(_Symbol, PERIOD_M5, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_fast_m1 = iMA(_Symbol, PERIOD_M1, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_m1 = iMA(_Symbol, PERIOD_M1, slow, 0, MODE_EMA, PRICE_CLOSE);
      // Daily EMA 200 needs about a year of bars. This terminal has about four months,
      // so the day chart uses 20 and 50.
      m_ema_fast_d1 = iMA(_Symbol, PERIOD_D1, 20, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_d1 = iMA(_Symbol, PERIOD_D1, 50, 0, MODE_EMA, PRICE_CLOSE);
      m_atr_m5 = iATR(_Symbol, PERIOD_M5, atr_period);
      m_atr_m1 = iATR(_Symbol, PERIOD_M1, atr_period);

      if(m_ema_fast_h1 == INVALID_HANDLE || m_ema_slow_h1 == INVALID_HANDLE ||
         m_ema_fast_m30 == INVALID_HANDLE || m_ema_slow_m30 == INVALID_HANDLE ||
         m_ema_fast_m5 == INVALID_HANDLE || m_ema_slow_m5 == INVALID_HANDLE ||
         m_ema_fast_m1 == INVALID_HANDLE || m_ema_slow_m1 == INVALID_HANDLE ||
         m_ema_fast_d1 == INVALID_HANDLE || m_ema_slow_d1 == INVALID_HANDLE ||
         m_atr_m5 == INVALID_HANDLE || m_atr_m1 == INVALID_HANDLE)
         return false;
      return true;
   }

   void Deinit()
   {
      if(m_ema_fast_h1 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_h1);
      if(m_ema_slow_h1 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_h1);
      if(m_ema_fast_m30 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_m30);
      if(m_ema_slow_m30 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_m30);
      if(m_ema_fast_m5 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_m5);
      if(m_ema_slow_m5 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_m5);
      if(m_ema_fast_m1 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_m1);
      if(m_ema_slow_m1 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_m1);
      if(m_ema_fast_d1 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_d1);
      if(m_ema_slow_d1 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_d1);
      if(m_atr_m5 != INVALID_HANDLE) IndicatorRelease(m_atr_m5);
      if(m_atr_m1 != INVALID_HANDLE) IndicatorRelease(m_atr_m1);
      m_ema_fast_h1 = INVALID_HANDLE; m_ema_slow_h1 = INVALID_HANDLE;
      m_ema_fast_m30 = INVALID_HANDLE; m_ema_slow_m30 = INVALID_HANDLE;
      m_ema_fast_m5 = INVALID_HANDLE; m_ema_slow_m5 = INVALID_HANDLE;
      m_ema_fast_m1 = INVALID_HANDLE; m_ema_slow_m1 = INVALID_HANDLE;
      m_ema_fast_d1 = INVALID_HANDLE; m_ema_slow_d1 = INVALID_HANDLE;
      m_atr_m5 = INVALID_HANDLE; m_atr_m1 = INVALID_HANDLE;
   }

   void UpdateCache(datetime bar_time)
   {
      if(bar_time <= 0 || bar_time == m_cache_bar) return;
      m_cache_bar = 0;
      m_cache_d1  = TrendFromEma(BufferValue(m_ema_fast_d1, 1), BufferValue(m_ema_slow_d1, 1));
      m_cache_h1  = TrendFromEma(BufferValue(m_ema_fast_h1, 1), BufferValue(m_ema_slow_h1, 1));
      m_cache_m30 = TrendFromEma(BufferValue(m_ema_fast_m30, 1), BufferValue(m_ema_slow_m30, 1));
      m_cache_m5  = TrendFromEma(BufferValue(m_ema_fast_m5, 1), BufferValue(m_ema_slow_m5, 1));
      m_cache_m45 = ComputeTrendM45();
      m_cache_bar = bar_time;
   }

   ENUM_TREND TrendH1()
   {
      if(m_cache_bar > 0 && m_cache_bar == iTime(_Symbol, PERIOD_M1, 0)) return m_cache_h1;
      return TrendFromEma(BufferValue(m_ema_fast_h1, 1), BufferValue(m_ema_slow_h1, 1));
   }

   ENUM_TREND TrendM30()
   {
      if(m_cache_bar > 0 && m_cache_bar == iTime(_Symbol, PERIOD_M1, 0)) return m_cache_m30;
      return TrendFromEma(BufferValue(m_ema_fast_m30, 1), BufferValue(m_ema_slow_m30, 1));
   }

   ENUM_TREND TrendM5()
   {
      if(m_cache_bar > 0 && m_cache_bar == iTime(_Symbol, PERIOD_M1, 0)) return m_cache_m5;
      return TrendFromEma(BufferValue(m_ema_fast_m5, 1), BufferValue(m_ema_slow_m5, 1));
   }

   ENUM_TREND TrendM1()
   {
      return TrendFromEma(BufferValue(m_ema_fast_m1, 1), BufferValue(m_ema_slow_m1, 1));
   }

   ENUM_TREND TrendD1()
   {
      if(m_cache_bar > 0 && m_cache_bar == iTime(_Symbol, PERIOD_M1, 0)) return m_cache_d1;
      return TrendFromEma(BufferValue(m_ema_fast_d1, 1), BufferValue(m_ema_slow_d1, 1));
   }

   // MetaTrader has no 45-minute chart. Three completed 15-minute bars make one 45-minute bar.
   ENUM_TREND ComputeTrendM45()
   {
      MqlRates rates[];
      ArraySetAsSeries(rates, true);
      int copied = CopyRates(_Symbol, PERIOD_M15, 1, 450, rates);
      if(copied < 180) return TREND_NEUTRAL;

      double closes[];
      ArrayResize(closes, 160);
      int n = 0;
      long bucket = -1;
      int count = 0;
      double bucket_close = 0.0;
      for(int i = copied - 1; i >= 0; i--)
      {
         long next = (long)(rates[i].time / 60) / 45;
         if(bucket < 0)
         {
            bucket = next;
            count = 1;
            bucket_close = rates[i].close;
            continue;
         }
         if(next == bucket)
         {
            count++;
            bucket_close = rates[i].close;
            continue;
         }
         if(count >= 3 && n < 160)
            closes[n++] = bucket_close;
         bucket = next;
         count = 1;
         bucket_close = rates[i].close;
      }
      if(count >= 3 && n < 160)
         closes[n++] = bucket_close;
      ArrayResize(closes, n);
      if(n < 50) return TREND_NEUTRAL;
      return TrendFromEma(EmaLast(closes, 20), EmaLast(closes, 50));
   }

   ENUM_TREND TrendM45()
   {
      if(m_cache_bar > 0 && m_cache_bar == iTime(_Symbol, PERIOD_M1, 0)) return m_cache_m45;
      return ComputeTrendM45();
   }

   // Day with 60 minutes, and 45 with 30 minutes, are two directions the entry may use.
   ENUM_TREND HigherTrend()
   {
      ENUM_TREND day = TrendD1();
      ENUM_TREND hour = TrendH1();
      if(day == TREND_NEUTRAL || hour == TREND_NEUTRAL || day != hour)
         return TREND_NEUTRAL;
      return day;
   }

   double ATR_M5() { return BufferValue(m_atr_m5, 1); }
   double ATR_M1() { return BufferValue(m_atr_m1, 1); }
};

//+------------------------------------------------------------------+
//| MODULE: LiquidityEngine                                            |
//+------------------------------------------------------------------+
class CLiquidityEngine
{
private:
   int    m_lookback;
   double m_point;

public:
   void Init(int lookback, double point)
   {
      m_lookback = lookback;
      m_point = point;
   }

   // Detects a sweep of a prior M5 swing level on the last completed M5 bar.
   bool DetectSweep(bool &sweep_low, bool &sweep_high, double &level)
   {
      sweep_low = false;
      sweep_high = false;
      level = 0.0;

      MqlRates r[];
      ArraySetAsSeries(r, true);
      int need = m_lookback + 2;
      if(CopyRates(_Symbol, PERIOD_M5, 0, need, r) < need) return false;

      // Prior completed bars exclude r[1] (the sweeping bar)
      double lo = r[2].low, hi = r[2].high;
      for(int i = 3; i < need; i++)
      {
         if(r[i].low < lo) lo = r[i].low;
         if(r[i].high > hi) hi = r[i].high;
      }

      // Sweep must be meaningful: at least 3 points beyond the level
      double min_penetration = 3.0 * m_point;

      if(r[1].low < lo - min_penetration && r[1].close > lo)
      {
         sweep_low = true;
         level = lo;
      }
      if(r[1].high > hi + min_penetration && r[1].close < hi)
      {
         sweep_high = true;
         level = hi;
      }

      return (sweep_low || sweep_high);
   }

   // V6.06: when the sweep is advisory, the setup still needs a liquidity
   // Livermore-style pivot breakout: require a directional close beyond the
   // prior M1 bar extreme with sufficient body strength and tick volume.
   bool M1PivotBreakout(bool &is_buy, double &level)
   {
      is_buy = false;
      level = 0.0;
      MqlRates p[], s[];
      ArraySetAsSeries(p, true);
      ArraySetAsSeries(s, true);
      if(CopyRates(_Symbol, PERIOD_M1, 2, 1, p) < 1) return false;
      if(CopyRates(_Symbol, PERIOD_M1, 1, 1, s) < 1) return false;
      double range = s[0].high - s[0].low;
      if(range <= 0.0) return false;
      double body_ratio = MathAbs(s[0].close - s[0].open) / range;
      if(body_ratio < InpConfirmBodyMin) return false;
      if(s[0].tick_volume < InpMinTickVolume) return false;
      if(s[0].close > p[0].high && s[0].close > s[0].open) { is_buy = true; level = p[0].high; return true; }
      if(s[0].close < p[0].low  && s[0].close < s[0].open) { is_buy = false; level = p[0].low; return true; }
      return false;
   }

   bool FibLevel(bool want_buy, double &level, int lookback)
   {
      level = 0.0;
      if(lookback < 2) return false;
      MqlRates r[];
      ArraySetAsSeries(r, true);
      if(CopyRates(_Symbol, PERIOD_M5, 1, lookback, r) < lookback) return false;
      double hi = r[0].high, lo = r[0].low;
      for(int i = 1; i < lookback; i++)
      {
         if(r[i].high <= 0.0 || r[i].low <= 0.0) return false;
         if(r[i].high > hi) hi = r[i].high;
         if(r[i].low < lo) lo = r[i].low;
      }
      double range = hi - lo;
      if(range <= 0.0) return false;
      double f[3] = {0.382, 0.5, 0.618};
      double best = 0.0, best_d = 0.0;
      double price = SymbolInfoDouble(_Symbol, want_buy ? SYMBOL_BID : SYMBOL_ASK);
      for(int i = 0; i < 3; i++)
      {
         double candidate = want_buy ? lo + range * f[i] : hi - range * f[i];
         double d = MathAbs(price - candidate);
         if(best == 0.0 || d < best_d) { best = candidate; best_d = d; }
      }
      if(best <= 0.0) return false;
      level = best;
      return true;
   }

   bool LevelForDirection(bool want_buy, double &level)
   {
      level = 0.0;
      MqlRates r[];
      ArraySetAsSeries(r, true);
      int need = m_lookback + 2;
      if(CopyRates(_Symbol, PERIOD_M5, 0, need, r) < need) return false;
      double value = want_buy ? r[2].low : r[2].high;
      for(int i = 3; i < need; i++)
      {
         if(r[i].low <= 0.0 || r[i].high <= 0.0) return false;
         if(want_buy && r[i].low < value) value = r[i].low;
         if(!want_buy && r[i].high > value) value = r[i].high;
      }
      if(value <= 0.0) return false;
      level = value;
      return true;
   }
};

//+------------------------------------------------------------------+
//| MODULE: EntryEngine                                                |
//+------------------------------------------------------------------+
class CEntryEngine
{
private:
   int      m_bos_lookback;
   int      m_retest_lookback;
   double   m_retest_tol;
   double   m_body_min;
   int      m_stage;
   bool     m_buy;
   bool     m_require_retest;
   double   m_level;
   datetime m_mark_time;
   datetime m_expire;

   bool RetestOnLastBar(bool is_buy, double level)
   {
      MqlRates r[];
      ArraySetAsSeries(r, true);
      if(CopyRates(_Symbol, PERIOD_M1, 1, 1, r) < 1) return false;
      if(is_buy)
         return (r[0].low <= level + m_retest_tol && r[0].close > level);
      return (r[0].high >= level - m_retest_tol && r[0].close < level);
   }

public:
   void Init(int bos_lookback, int retest_lookback, double retest_tolerance_points,
             double point, double body_min)
   {
      m_bos_lookback = bos_lookback;
      m_retest_lookback = retest_lookback;
      m_retest_tol = retest_tolerance_points * point;
      m_body_min = body_min;
      m_require_retest = true;
      if(m_body_min < 0.0) m_body_min = 0.0;
      if(m_body_min > 1.0) m_body_min = 1.0;
      Reset();
   }

   // V6.06: a looser profile may skip the retest but never skips BOS,
   // confirmation, the pullback bar, or any risk guard.
   void RequireRetest(bool value) { m_require_retest = value; }

   void Reset()
   {
      m_stage = 0;
      m_buy = false;
      m_level = 0.0;
      m_mark_time = 0;
      m_expire = 0;
   }

   bool Active() const { return (m_stage > 0); }
   bool IsBuy() const { return m_buy; }

   bool Expired(datetime bar_time) const
   {
      return (m_stage > 0 && m_expire > 0 && bar_time > m_expire);
   }

   string WaitingFor() const
   {
      if(m_stage == 1) return "M1 BOS not confirmed";
      if(m_stage == 2) return "M1 retest not confirmed";
      if(m_stage == 3) return "M1 confirmation candle rejected";
      if(m_stage == 4) return "Waiting for a one-minute pullback";
      return "";
   }

   // Same sweep level keeps the current stage. A new level starts again at BOS.
   void BeginSweep(bool is_buy, double level, datetime bar_time)
   {
      if(m_stage > 0 && m_buy == is_buy && MathAbs(m_level - level) <= m_retest_tol)
         return;
      m_stage = 1;
      m_buy = is_buy;
      m_level = level;
      m_mark_time = bar_time;
      int life = m_bos_lookback + m_retest_lookback;
      if(life < 1) life = 1;
      m_expire = bar_time + (datetime)life * 60;
   }

   // One stage per closed bar: BOS, then a later retest, then a later confirmation.
   bool Advance(datetime bar_time, bool &ready)
   {
      ready = false;
      if(m_stage == 0 || bar_time <= 0) return false;
      if(bar_time <= m_mark_time && m_stage > 1) return false;

      if(m_stage == 1)
      {
         if(InpFastEntry)
         {
            ready = true;
            return true;
         }
         if(!CheckBOS(m_buy)) return false;
         m_stage = 2;
         m_mark_time = bar_time;
         return true;
      }
      if(m_stage == 2)
      {
         if(m_require_retest && !RetestOnLastBar(m_buy, m_level)) return false;
         m_stage = 3;
         m_mark_time = bar_time;
         // The original 16-minute clock starts at the sweep, so confirmation was often left with no bars.
         datetime confirm_until = bar_time + (datetime)m_retest_lookback * 60;
         if(confirm_until > m_expire) m_expire = confirm_until;
         return true;
      }
      if(m_stage == 3)
      {
         if(!CheckConfirmationCandle(m_buy)) return false;
         // V6.05: the confirmation candle and the pullback gate were both read
         // from the same closed M1 bar, and they demanded opposite colours for
         // it. The gate could therefore never pass. Confirmation now opens a
         // fourth stage so the pullback is measured on the bar that follows it.
         m_stage = 4;
         m_mark_time = bar_time;
         datetime pull_until = bar_time + (datetime)m_retest_lookback * 60;
         if(pull_until > m_expire) m_expire = pull_until;
         return true;
      }
      if(m_stage == 4)
      {
         // One stage per bar: the pullback is judged on a later bar than the
         // confirmation candle, so a red bar after a bullish confirmation is
         // now a legal observation.
         if(bar_time <= m_mark_time) return false;
         ready = true;
         return true;
      }
      return false;
   }

   bool CheckBOS(bool is_buy)
   {
      MqlRates r[];
      ArraySetAsSeries(r, true);
      // r[0] is the signal bar. Extremes come from the previous m_bos_lookback bars only.
      int need = m_bos_lookback + 1;
      if(m_bos_lookback < 1) return false;
      if(CopyRates(_Symbol, PERIOD_M1, 1, need, r) < need) return false;

      double hh = r[1].high, ll = r[1].low;
      for(int i = 2; i < need; i++)
      {
         if(r[i].high > hh) hh = r[i].high;
         if(r[i].low < ll) ll = r[i].low;
      }

      if(is_buy) return (r[0].close > hh);
      return (r[0].close < ll);
   }

   bool CheckConfirmationCandle(bool is_buy)
   {
      MqlRates r[];
      ArraySetAsSeries(r, true);
      if(CopyRates(_Symbol, PERIOD_M1, 1, 1, r) < 1) return false;

      double body = MathAbs(r[0].close - r[0].open);
      double range = r[0].high - r[0].low;
      if(range <= 0.0) return false;
      if(body / range < m_body_min) return false;

      if(is_buy) return (r[0].close > r[0].open);
      else       return (r[0].close < r[0].open);
   }
};

//+------------------------------------------------------------------+
//| MODULE: ExecutionEngine                                            |
//+------------------------------------------------------------------+
bool MoveHasStalled(bool is_buy, datetime opened);

class CExecutionEngine
{
private:
   CTrade       m_trade;
   string       m_symbol;
   long         m_magic;
   string       m_comment;
   CTradeLogger *m_log;
   CBrokerEngine *m_broker;

   ulong  m_active_ticket;
   double m_active_r;
   bool   m_has_active;
   bool   m_logged_missing_r;
   ulong  m_seen[48];
   ulong  m_seen_pos[48];
   int    m_seen_n;
   bool   m_seen_ready;
   double m_last_exit_price;
   bool   m_last_exit_buy;
   bool   m_has_last_exit;
   datetime m_last_modify_fail_time;
   double m_last_modify_fail_sl;
   ulong  m_pending_close_ids[16];
   int    m_pending_close_tries[16];
   int    m_pending_close_n;
   // Latest trade failure, consumed once by the self-monitor.
   ulong  m_last_fail_ticket;
   uint   m_last_fail_retcode;
   datetime m_last_fail_time;

   void NoteTradeFailure(ulong ticket, uint retcode)
   {
      m_last_fail_ticket = ticket;
      m_last_fail_retcode = retcode;
      m_last_fail_time = TimeCurrent();
   }

   string RiskKey(ulong pos_id) const
   {
      return StringFormat("GSV2_R_%I64d_%I64u", m_magic, pos_id);
   }

   void SaveRiskDistance(ulong ticket, double r)
   {
      if(ticket == 0 || r <= 0.0) return;
      GlobalVariableSet(RiskKey(ticket), r);
   }

   double LoadRiskDistance(ulong ticket) const
   {
      string key = RiskKey(ticket);
      if(!GlobalVariableCheck(key)) return 0.0;
      return GlobalVariableGet(key);
   }

   void DeleteRiskDistance(ulong ticket)
   {
      string key = RiskKey(ticket);
      if(GlobalVariableCheck(key)) GlobalVariableDel(key);
   }

   bool SelectOurPosition()
   {
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0) continue;
         if(!PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         return true;
      }
      return false;
   }

public:
   void Init(string symbol, long magic, string comment, CTradeLogger *logger, CBrokerEngine *broker)
   {
      m_symbol = symbol;
      m_magic = magic;
      m_comment = comment;
      m_log = logger;
      m_broker = broker;
      m_active_ticket = 0;
      m_active_r = 0.0;
      m_has_active = false;
      m_logged_missing_r = false;
      m_seen_n = 0;
      m_seen_ready = false;
      m_last_exit_price = 0.0;
      m_last_exit_buy = false;
      m_has_last_exit = false;
      m_last_modify_fail_time = 0;
      m_last_modify_fail_sl = 0.0;
      m_pending_close_n = 0;
      m_last_fail_ticket = 0;
      m_last_fail_retcode = 0;
      m_last_fail_time = 0;
      m_trade.SetExpertMagicNumber(magic);
      m_trade.SetDeviationInPoints(30);
      m_trade.SetTypeFillingBySymbol(m_symbol);
   }

   void RestoreLastExitToday()
   {
      MqlDateTime now;
      TimeToStruct(TimeCurrent(), now);
      now.hour = 0; now.min = 0; now.sec = 0;
      datetime day_start = StructToTime(now);
      if(!HistorySelect(day_start, TimeCurrent() + 60)) return;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong deal = HistoryDealGetTicket(i);
         if(deal == 0) continue;
         if(HistoryDealGetInteger(deal, DEAL_MAGIC) != m_magic) continue;
         if(HistoryDealGetString(deal, DEAL_SYMBOL) != m_symbol) continue;
         long entry = HistoryDealGetInteger(deal, DEAL_ENTRY);
         if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
            continue;
         long type = HistoryDealGetInteger(deal, DEAL_TYPE);
         double px = HistoryDealGetDouble(deal, DEAL_PRICE);
         if(px > 0.0 && (type == DEAL_TYPE_BUY || type == DEAL_TYPE_SELL))
         {
            m_last_exit_price = px;
            m_last_exit_buy = (type == DEAL_TYPE_SELL);
            m_has_last_exit = true;
            return;
         }
      }
   }

   // Reload the entry R saved for each open ticket. Drop keys left by closed tickets.
   void RestorePersistedRisk()
   {
      ulong live[];
      ArrayResize(live, 0);
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         ulong pos_id = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
         if(pos_id == 0) pos_id = ticket;
         int n = ArraySize(live);
         ArrayResize(live, n + 1);
         live[n] = pos_id;
      }

      string prefix = StringFormat("GSV2_R_%I64d_", m_magic);
      for(int i = GlobalVariablesTotal() - 1; i >= 0; i--)
      {
         string name = GlobalVariableName(i);
         if(StringFind(name, prefix) != 0) continue;
         bool keep = false;
         for(int k = 0; k < ArraySize(live); k++)
         {
            if(name == RiskKey(live[k])) { keep = true; break; }
         }
         if(!keep) GlobalVariableDel(name);
      }

      m_active_ticket = 0;
      m_active_r = 0.0;
      m_has_active = false;
      m_logged_missing_r = false;
      m_seen_n = 0;
      m_seen_ready = false;
      RestoreLastExitToday();
      if(ArraySize(live) == 0) return;

      double r = LoadRiskDistance(live[0]);
      if(r <= 0.0)
      {
         if(m_log != NULL)
            (*m_log).Log("WARN", StringFormat(
               "No stored initial R for position %I64u. Break-even uses current SL distance.", live[0]));
         return;
      }
      m_active_ticket = live[0];
      m_active_r = r;
      m_has_active = true;
      if(m_log != NULL)
         (*m_log).Log("INFO", StringFormat("Restored initial R=%.5f for position %I64u", r, live[0]));
   }

   bool SameSideIsChasing(bool want_buy, double price)
   {
      if(!m_has_last_exit || want_buy != m_last_exit_buy || price <= 0.0) return false;
      double room = LossCapDistance(want_buy, price) * 0.5;
      if(room <= 0.0) room = InpMaxLossPerTradeUSD * 0.5;
      if(want_buy) return price > m_last_exit_price - room;
      return price < m_last_exit_price + room;
   }

   bool HasOpenPosition()
   {
      return SelectOurPosition();
   }

   bool HasSide(bool is_buy)
   {
      int count = 0;
      double anchor = 0.0, sl = 0.0, tp = 0.0;
      return SideBasket(is_buy, count, anchor, sl, tp);
   }

   void UseComment(const string comment)
   {
      m_comment = comment;
   }

   bool SideIsScalp(bool is_buy)
   {
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         bool buy = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY);
         if(buy != is_buy) continue;
         if(StringFind(PositionGetString(POSITION_COMMENT), "GSV2S") >= 0)
            return true;
      }
      return false;
   }

   ulong LastOpenedPosId() const { return m_active_ticket; }
   uint  LastRetcode() const { return m_trade.ResultRetcode(); }

   // Consume the latest failed trade operation exactly once.
   bool TakeFailure(ulong &ticket, uint &retcode)
   {
      if(m_last_fail_time <= 0) return false;
      ticket = m_last_fail_ticket;
      retcode = m_last_fail_retcode;
      m_last_fail_time = 0;
      return true;
   }

   // Repair a missing/lost SL and verify the broker actually applied it.
   bool RepairStop(ulong ticket, double sl, double tp, bool &verified)
   {
      verified = false;
      if(ticket == 0 || sl <= 0.0) return false;
      if(!m_trade.PositionModify(ticket, m_symbol, sl, tp))
      {
         NoteTradeFailure(ticket, m_trade.ResultRetcode());
         return false;
      }
      if(!PositionSelectByTicket(ticket)) return false;
      double applied = PositionGetDouble(POSITION_SL);
      double tick_size = SymbolInfoDouble(m_symbol, SYMBOL_TRADE_TICK_SIZE);
      if(tick_size <= 0.0) tick_size = SymbolInfoDouble(m_symbol, SYMBOL_POINT);
      if(tick_size <= 0.0) tick_size = 0.01;
      verified = (MathAbs(applied - sl) < tick_size * 0.6);
      if(!verified) NoteTradeFailure(ticket, m_trade.ResultRetcode());
      return verified;
   }

   bool OpenPosition(bool is_buy, double volume, double sl, double tp, string &reason)
   {
      bool ok;
      if(is_buy)
         ok = m_trade.Buy(volume, m_symbol, 0.0, sl, tp, m_comment);
      else
         ok = m_trade.Sell(volume, m_symbol, 0.0, sl, tp, m_comment);

      if(!ok)
      {
         reason = StringFormat("OrderSend failed, retcode=%d, comment=%s",
                               m_trade.ResultRetcode(), m_trade.ResultRetcodeDescription());
         NoteTradeFailure(0, m_trade.ResultRetcode());
         if(m_log != NULL) (*m_log).Log("ERROR", reason);
         return false;
      }

      ulong deal = m_trade.ResultDeal();
      ulong position_id = 0;
      ulong pos_ticket = 0;
      if(deal != 0 && HistoryDealSelect(deal))
         position_id = (ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID);

      if(SelectOurPosition())
      {
         pos_ticket = (ulong)PositionGetInteger(POSITION_TICKET);
         ulong sel_id = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
         if(position_id == 0) position_id = (sel_id != 0 ? sel_id : pos_ticket);
      }
      else if(deal == 0)
      {
         reason = StringFormat("Order accepted (retcode=%u) but no deal or open position found",
                               m_trade.ResultRetcode());
         if(m_log != NULL) (*m_log).Log("ERROR", reason);
         return false;
      }

      double fill = m_trade.ResultPrice();
      double actual_sl = sl;
      double actual_tp = tp;
      double actual_vol = (m_trade.ResultVolume() > 0.0 ? m_trade.ResultVolume() : volume);
      if(pos_ticket != 0 && PositionSelectByTicket(pos_ticket))
      {
         double open_px = PositionGetDouble(POSITION_PRICE_OPEN);
         if(open_px > 0.0) fill = open_px;
         actual_sl = PositionGetDouble(POSITION_SL);
         actual_tp = PositionGetDouble(POSITION_TP);
         double pos_vol = PositionGetDouble(POSITION_VOLUME);
         if(pos_vol > 0.0) actual_vol = pos_vol;

         if(actual_sl <= 0.0 && sl > 0.0)
         {
            if(m_trade.PositionModify(pos_ticket, m_symbol, sl, tp) && PositionSelectByTicket(pos_ticket))
            {
               actual_sl = PositionGetDouble(POSITION_SL);
               actual_tp = PositionGetDouble(POSITION_TP);
            }
            if(actual_sl <= 0.0)
            {
               bool emergency_closed = m_trade.PositionClose(pos_ticket);
               reason = StringFormat("Position %I64u opened without SL and SL modify failed; emergencyClose=%s retcode=%u",
                                     pos_ticket, (emergency_closed ? "YES" : "NO"), m_trade.ResultRetcode());
               NoteTradeFailure(pos_ticket, m_trade.ResultRetcode());
               if(m_log != NULL) (*m_log).Log("ERROR", reason);
               return false;
            }
         }
      }
      if(fill <= 0.0)
         fill = is_buy ? SymbolInfoDouble(m_symbol, SYMBOL_ASK)
                       : SymbolInfoDouble(m_symbol, SYMBOL_BID);
      m_active_ticket = position_id;
      m_active_r = MathAbs(fill - actual_sl);
      m_has_active = (position_id != 0 && m_active_r > 0.0);
      SaveRiskDistance(position_id, m_active_r);

      reason = StringFormat("OPEN %s vol=%.4f sl=%s tp=%s deal=%I64u",
                            (is_buy ? "BUY" : "SELL"), actual_vol,
                            DoubleToString(actual_sl, (*m_broker).Digits()),
                            DoubleToString(actual_tp, (*m_broker).Digits()), deal);
      if(m_log != NULL) (*m_log).Log("TRADE", reason);
      return true;
   }

   int CountOurs()
   {
      int count = 0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         count++;
      }
      return count;
   }

   double FloatingOurs()
   {
      double total = 0.0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         total += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      }
      return total;
   }

   int CloseOurs(const string why)
   {
      int closed = 0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         if(m_trade.PositionClose(ticket))
         {
            closed++;
            if(m_log != NULL)
               (*m_log).Log("TRADE", StringFormat("CLOSE basket ticket=%I64u %s", ticket, why));
         }
         else if(m_log != NULL)
            (*m_log).Log("ERROR", StringFormat("Basket close failed ticket=%I64u retcode=%u",
                                               ticket, m_trade.ResultRetcode()));
      }
      return closed;
   }

   double LossCapDistance(bool is_buy, double open, double volume = 0.0)
   {
      if(InpMaxLossPerTradeUSD <= 0.0 || open <= 0.0) return 0.0;
      double vol = (volume > 0.0 ? volume : SymbolInfoDouble(m_symbol, SYMBOL_VOLUME_MIN));
      double probe = is_buy ? open - 1.0 : open + 1.0;
      ENUM_ORDER_TYPE type = is_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
      double loss = (*m_broker).ExpectedLoss(type, vol, open, probe);
      if(loss <= 0.0) return 0.0;
      return InpMaxLossPerTradeUSD / loss;
   }

   void ManagePositions(bool use_be, double be_trigger_r, double be_buffer_points,
                        bool use_trail, double trail_start_r, double trail_step_r,
                        double atr_m1 = 0.0)
   {
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;

         ulong pos_id = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
         if(pos_id == 0) pos_id = ticket;
         long type = PositionGetInteger(POSITION_TYPE);
         bool is_buy = (type == POSITION_TYPE_BUY);
         double open = PositionGetDouble(POSITION_PRICE_OPEN);
         double sl = PositionGetDouble(POSITION_SL);
         double tp = PositionGetDouble(POSITION_TP);
         double pos_vol = PositionGetDouble(POSITION_VOLUME);

         double cap = LossCapDistance(is_buy, open, pos_vol);
         double r = 0.0;
         if(m_has_active && m_active_ticket == pos_id && m_active_r > 0.0)
            r = m_active_r;
         if(r <= 0.0) r = LoadRiskDistance(pos_id);
         if(r <= 0.0)
         {
            r = MathAbs(open - sl);
            if(r <= 0.0)
               r = (cap > 0.0 ? cap : (atr_m1 > 0.0 ? atr_m1 * InpATRMultiplier : 0.0));
            if(!m_logged_missing_r && m_log != NULL)
            {
               (*m_log).Log("WARN", StringFormat(
                  "Initial R missing for position %I64u. Using fallback distance %.5f", ticket, r));
               m_logged_missing_r = true;
            }
         }
         else
         {
            m_active_ticket = pos_id;
            m_active_r = r;
            m_has_active = true;
         }
         if(r <= 0.0) continue;

         double bid = SymbolInfoDouble(m_symbol, SYMBOL_BID);
         double ask = SymbolInfoDouble(m_symbol, SYMBOL_ASK);
         double current = is_buy ? bid : ask;
         if(current <= 0.0) continue;
         double profit_dist = is_buy ? (current - open) : (open - current);
         double point = (*m_broker).Point();
         double tick_size = SymbolInfoDouble(m_symbol, SYMBOL_TRADE_TICK_SIZE);
         if(tick_size <= 0.0) tick_size = point;
         double new_sl = sl;
         bool modify = false;
         bool save_cap_r = false;
         double pending_cap_r = 0.0;
         bool stalled_hit = false;

         if(cap > 0.0)
         {
            double tight = is_buy ? NormalizePriceValue(open - cap)
                                  : NormalizePriceValue(open + cap);
            bool loss_side = is_buy ? (sl <= open) : (sl >= open || sl == 0.0);
            bool wider = is_buy ? (sl == 0.0 || sl < tight - point) : (sl == 0.0 || sl > tight + point);
            if(loss_side && wider)
            {
               bool valid = is_buy ? (tight < current) : (tight > current);
               if(!valid)
               {
                  bool closed = m_trade.PositionClose(ticket);
                  if(closed && m_log != NULL)
                     (*m_log).Log("TRADE", StringFormat(
                        "Closed ticket=%I64u because price is already past the %.2f USD stop",
                        ticket, InpMaxLossPerTradeUSD));
                  else if(!closed && m_log != NULL)
                     (*m_log).Log("ERROR", StringFormat(
                        "Emergency close failed ticket=%I64u retcode=%u",
                        ticket, m_trade.ResultRetcode()));
                  continue;
               }
               new_sl = tight;
               modify = true;
               save_cap_r = true;
               pending_cap_r = cap;
               r = cap;
            }
         }

         if(use_be && profit_dist >= r * be_trigger_r)
         {
            double lock = r * 0.5;
            double floor_lock = be_buffer_points * point;
            if(lock < floor_lock) lock = floor_lock;
            double be = is_buy ? NormalizePriceValue(open + lock)
                               : NormalizePriceValue(open - lock);
            if(is_buy && (new_sl == 0.0 || be > new_sl + point * 0.5)) { new_sl = be; modify = true; }
            if(!is_buy && (new_sl == 0.0 || be < new_sl - point * 0.5)) { new_sl = be; modify = true; }
         }

         if(use_trail && profit_dist >= r * trail_start_r)
         {
            double trail = is_buy ? NormalizePriceValue(current - r * trail_step_r)
                                  : NormalizePriceValue(current + r * trail_step_r);
            if(is_buy && trail > new_sl + point) { new_sl = trail; modify = true; }
            if(!is_buy && (new_sl == 0.0 || trail < new_sl - point)) { new_sl = trail; modify = true; }
         }

         double spread_price = (double)SymbolInfoInteger(m_symbol, SYMBOL_SPREAD) * point;
         double bank_need = spread_price * 2.0;
         if(bank_need < point * 20.0) bank_need = point * 20.0;
         datetime opened = (datetime)PositionGetInteger(POSITION_TIME);
         if(profit_dist >= bank_need && MoveHasStalled(is_buy, opened))
         {
            double lock = is_buy ? NormalizePriceValue(current - bank_need)
                                 : NormalizePriceValue(current + bank_need);
            if(is_buy && lock < open) lock = NormalizePriceValue(open);
            if(!is_buy && lock > open) lock = NormalizePriceValue(open);
            bool tighter = is_buy ? (lock > new_sl + point)
                                  : (new_sl == 0.0 || lock < new_sl - point);
            if(tighter)
            {
               new_sl = lock;
               modify = true;
               stalled_hit = true;
            }
         }

         if(!modify) continue;
         if(sl > 0.0 && MathAbs(new_sl - sl) < tick_size) continue;

         double stops_dist = (double)SymbolInfoInteger(m_symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
         double freeze_dist = (double)SymbolInfoInteger(m_symbol, SYMBOL_TRADE_FREEZE_LEVEL) * point;
         if(stops_dist > 0.0 && MathAbs(current - new_sl) < stops_dist)
            continue;
         if(freeze_dist > 0.0 && MathAbs(current - new_sl) < freeze_dist)
            continue;
         if(m_last_modify_fail_time > 0 && (TimeCurrent() - m_last_modify_fail_time) < 2 &&
            MathAbs(new_sl - m_last_modify_fail_sl) < tick_size)
            continue;

         if(m_trade.PositionModify(ticket, m_symbol, new_sl, tp))
         {
            m_last_modify_fail_time = 0;
            m_last_modify_fail_sl = 0.0;
            if(save_cap_r)
            {
               SaveRiskDistance(pos_id, pending_cap_r);
               m_active_ticket = pos_id;
               m_active_r = pending_cap_r;
               m_has_active = true;
            }
            if(stalled_hit && m_log != NULL)
               (*m_log).Log("INFO", StringFormat(
                  "Move stalled. Stop tightened ticket=%I64u", ticket));
            if(m_log != NULL && new_sl != sl)
               (*m_log).Log("INFO", StringFormat("SL modified ticket=%I64u newSL=%s",
                          ticket, DoubleToString(new_sl, (*m_broker).Digits())));
         }
         else
         {
            m_last_modify_fail_time = TimeCurrent();
            m_last_modify_fail_sl = new_sl;
            NoteTradeFailure(ticket, m_trade.ResultRetcode());
            if(m_log != NULL)
               (*m_log).Log("ERROR", StringFormat("SL modify failed ticket=%I64u retcode=%d",
                          ticket, m_trade.ResultRetcode()));
         }
      }
   }

   double ClosedNet(ulong position_id, bool &known)
   {
      known = false;
      if(position_id == 0 || !HistorySelectByPosition(position_id)) return 0.0;
      double total = 0.0;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong deal = HistoryDealGetTicket(i);
         if(deal == 0) continue;
         if((ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID) != position_id) continue;
         long type = HistoryDealGetInteger(deal, DEAL_TYPE);
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;
         long entry = HistoryDealGetInteger(deal, DEAL_ENTRY);
         if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_INOUT || entry == DEAL_ENTRY_OUT_BY)
            known = true;
         total += HistoryDealGetDouble(deal, DEAL_PROFIT)
                + HistoryDealGetDouble(deal, DEAL_SWAP)
                + HistoryDealGetDouble(deal, DEAL_COMMISSION);
      }
      return known ? total : 0.0;
   }

   bool SideBasket(bool want_buy, int &count, double &anchor, double &sl, double &tp)
   {
      count = 0;
      anchor = 0.0;
      sl = 0.0;
      tp = 0.0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         bool buy = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY);
         if(buy != want_buy) continue;
         double open = PositionGetDouble(POSITION_PRICE_OPEN);
         if(count == 0 || (want_buy && open < anchor) || (!want_buy && open > anchor))
         {
            anchor = open;
            sl = PositionGetDouble(POSITION_SL);
            tp = PositionGetDouble(POSITION_TP);
         }
         count++;
      }
      return count > 0;
   }

   void AddToSide(bool is_buy, double step, int max_adds, double max_stop_percent)
   {
      // Hard backstop: this preservation build never adds to a position.
      if(!InpDcaEnabled) return;
      int count = 0;
      double anchor = 0.0, sl = 0.0, tp = 0.0;
      if(!SideBasket(is_buy, count, anchor, sl, tp)) return;
      if(count - 1 >= max_adds) return;

      double bid = SymbolInfoDouble(m_symbol, SYMBOL_BID);
      double ask = SymbolInfoDouble(m_symbol, SYMBOL_ASK);
      double price = is_buy ? ask : bid;
      bool reached = is_buy ? (price <= anchor - step) : (price >= anchor + step);
      if(!reached) return;
      if(sl > 0.0)
      {
         double room = is_buy ? (price - sl) : (sl - price);
         if(room <= step) return;
      }
      if(sl > 0.0 && max_stop_percent > 0.0 && MathAbs(price - sl) > price * max_stop_percent / 100.0)
         return;

      double volume = SymbolInfoDouble(m_symbol, SYMBOL_VOLUME_MIN);
      bool ok = is_buy ? m_trade.Buy(volume, m_symbol, 0.0, sl, tp, m_comment)
                       : m_trade.Sell(volume, m_symbol, 0.0, sl, tp, m_comment);
      if(!ok)
      {
         if(m_log != NULL)
            (*m_log).Log("ERROR", StringFormat("DCA order failed retcode=%d", m_trade.ResultRetcode()));
         return;
      }
      if(m_log != NULL)
         (*m_log).Log("TRADE", StringFormat(
            "DCA %s add=%d/%d price=%s sl=%s vol=%.4f",
            (is_buy ? "BUY" : "SELL"), count, max_adds,
            DoubleToString(m_trade.ResultPrice(), (*m_broker).Digits()),
            DoubleToString(sl, (*m_broker).Digits()), volume));
   }

   void MaybeAddDca(double step, int max_adds, double max_stop_percent,
                    bool allow_buy, bool allow_sell)
   {
      if(!InpDcaEnabled) return;
      if(step <= 0.0 || max_adds <= 0) return;
      if(allow_buy && !SideIsScalp(true))
         AddToSide(true, step, max_adds, max_stop_percent);
      if(allow_sell && !SideIsScalp(false))
         AddToSide(false, step, max_adds, max_stop_percent);
   }

   void NoteOpenTickets()
   {
      m_seen_n = 0;
      for(int i = PositionsTotal() - 1; i >= 0 && m_seen_n < 48; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         ulong pos_id = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
         if(pos_id == 0) pos_id = ticket;
         m_seen[m_seen_n] = ticket;
         m_seen_pos[m_seen_n] = pos_id;
         m_seen_n++;
      }
   }

   void RememberExit(ulong pos_id)
   {
      if(!HistorySelectByPosition(pos_id)) return;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong deal = HistoryDealGetTicket(i);
         if(deal == 0) continue;
         if((ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID) != pos_id) continue;
         long entry = HistoryDealGetInteger(deal, DEAL_ENTRY);
         if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
            continue;
         long type = HistoryDealGetInteger(deal, DEAL_TYPE);
         m_last_exit_price = HistoryDealGetDouble(deal, DEAL_PRICE);
         m_last_exit_buy = (type == DEAL_TYPE_SELL);
         m_has_last_exit = (m_last_exit_price > 0.0);
         return;
      }
   }

   bool TicketStillOpen(ulong ticket)
   {
      if(!PositionSelectByTicket(ticket)) return false;
      if(PositionGetString(POSITION_SYMBOL) != m_symbol) return false;
      if(PositionGetInteger(POSITION_MAGIC) != m_magic) return false;
      return true;
   }

   void QueuePendingClose(ulong pos_id)
   {
      if(pos_id == 0 || m_pending_close_n >= 16) return;
      m_pending_close_ids[m_pending_close_n] = pos_id;
      m_pending_close_tries[m_pending_close_n] = 0;
      m_pending_close_n++;
   }

   bool PopResolvedClose(ulong &out_pos_id, double &out_net)
   {
      for(int i = 0; i < m_pending_close_n; i++)
      {
         ulong pid = m_pending_close_ids[i];
         bool known = false;
         double net = ClosedNet(pid, known);
         m_pending_close_tries[i]++;
         if(known)
         {
            out_pos_id = pid;
            out_net = net;
            RememberExit(pid);
            for(int j = i; j < m_pending_close_n - 1; j++)
            {
               m_pending_close_ids[j] = m_pending_close_ids[j + 1];
               m_pending_close_tries[j] = m_pending_close_tries[j + 1];
            }
            m_pending_close_n--;
            return true;
         }
         if(m_pending_close_tries[i] >= 20)
         {
            for(int j = i; j < m_pending_close_n - 1; j++)
            {
               m_pending_close_ids[j] = m_pending_close_ids[j + 1];
               m_pending_close_tries[j] = m_pending_close_tries[j + 1];
            }
            m_pending_close_n--;
            i--;
         }
      }
      return false;
   }

   bool OnPositionClosed(double &net, bool &known_out, ulong &closed_pos_id)
   {
      net = 0.0;
      known_out = false;
      closed_pos_id = 0;
      if(!m_seen_ready)
      {
         NoteOpenTickets();
         m_seen_ready = true;
         return false;
      }
      for(int i = 0; i < m_seen_n; i++)
      {
         if(TicketStillOpen(m_seen[i])) continue;
         ulong ticket = m_seen[i];
         ulong pos_id = m_seen_pos[i];
         for(int j = i; j < m_seen_n - 1; j++)
         {
            m_seen[j] = m_seen[j + 1];
            m_seen_pos[j] = m_seen_pos[j + 1];
         }
         m_seen_n--;
         bool known = false;
         net = ClosedNet(pos_id, known);
         known_out = known;
         closed_pos_id = pos_id;
         if(!known)
         {
            // Never invent a loss. An un-synced close stays neutral and is
            // re-checked by PopResolvedClose() on later ticks.
            net = 0.0;
            QueuePendingClose(pos_id);
         }
         if(m_log != NULL)
            (*m_log).Log("INFO", StringFormat("Position %I64u closed", ticket));
         if(known) RememberExit(pos_id);
         DeleteRiskDistance(pos_id);
         if(m_active_ticket == pos_id || m_active_ticket == ticket)
         {
            m_has_active = false;
            m_active_ticket = 0;
            m_active_r = 0.0;
         }
         return true;
      }
      NoteOpenTickets();
      return false;
   }
};

//+------------------------------------------------------------------+
//| MODULE: SelfMonitor                                                 |
//| Health/trade audits, bounded recovery, persistent safe mode.        |
//| It never changes strategy, lot size or risk limits.                  |
//+------------------------------------------------------------------+
class CSelfMonitor
{
private:
   CTradeLogger     *m_log;
   CBrokerEngine    *m_broker;
   CRiskEngine      *m_risk;
   CExecutionEngine *m_exec;
   string  m_symbol;
   long    m_magic;
   long    m_login;
   bool    m_enabled;
   bool    m_ready;
   int     m_check_sec;
   int     m_max_latency_sec;
   int     m_min_ticks;
   double  m_min_free_margin;
   double  m_max_jump_pct;
   int     m_retry_max;
   int     m_recover_sec;

   datetime m_last_audit;
   datetime m_last_summary;
   datetime m_last_tick_seen;
   double   m_last_bid;
   double   m_last_ask;
   int      m_ticks_in_window;
   datetime m_tick_window;

   bool     m_safe;
   int      m_safe_code;
   datetime m_safe_since;
   int      m_clean_checks;
   int      m_incidents;
   bool     m_issue_this_audit;

   string   m_dedupe_key[32];
   datetime m_dedupe_time[32];
   int      m_dedupe_count[32];
   int      m_dedupe_n;

   string   m_retry_key[16];
   int      m_retry_attempts[16];
   datetime m_retry_next[16];
   int      m_retry_n;

   string Prefix() const
   {
      return StringFormat("GSV2_MON_%I64d_%I64d_%s", m_login, m_magic, m_symbol);
   }

   // Master Brain hard gate: "data fresh". A warning alone is not a gate.
   // Two independent conditions are checked because they fail separately:
   //   1. tick time lag  - SYMBOL_TIME drifting away from server time;
   //   2. M1 bar freshness - the last closed bar must be recent, because a
   //                       feed that stops closing bars leaves ATR_M1() at a
   //                       stale or zero value while SYMBOL_TIME still advances.
   // Backtests advance simulated time faster than broker ticks, so they use
   // the same relaxed allowance as the existing health audit for BOTH checks.
   // Non-tester allowance for the bar check is one bar plus the tick allowance,
   // which never blocks a healthy broker and never loosens the tick gate.
   // V6.35: two independent faults, two independent measurements.
   // V6.33 measured both ages but reported them through one pair of
   // out-parameters, so a closed-market bar (age 2504 s) printed as
   // "Symbol time lag 2504 s exceeds 30 s" -- true condition, wrong cause.
   // `source` now says which clock failed. 0 = tick lag, 1 = M1 bar age.
   bool IsDataFresh(int &lag, int &allowed, int &source) const
   {
      source = 0;
      bool tester = (MQLInfoInteger(MQL_TESTER) != 0);
      datetime symbol_time = (datetime)SymbolInfoInteger(m_symbol, SYMBOL_TIME);
      allowed = (tester ? 300 : m_max_latency_sec);
      if(symbol_time <= 0) { lag = -1; return false; }
      if(tester)
      {
         lag = (int)(TimeCurrent() - symbol_time);
         if(lag < 0) lag = 0;
         return (lag <= allowed);
      }
      // Tick lag first: it is the measurement the operator can act on.
      lag = (int)(TimeCurrent() - symbol_time);
      if(lag < 0) lag = 0;
      if(lag > allowed) return false;
      // Newest CLOSED M1 bar. DataFresh() and the ATR gate read ATR on shift 1,
      // so a bar that no longer refreshes is the failure that matters.
      datetime last_bar = (datetime)iTime(m_symbol, PERIOD_M1, 1);
      int bar_allowed = 60 + m_max_latency_sec;
      if(last_bar <= 0)
      {
         source = 1; lag = -1; allowed = bar_allowed; return false;
      }
      datetime last_bar_close = last_bar + 60;
      int bar_age = (int)(symbol_time - last_bar_close);
      if(bar_age < 0) bar_age = 0;
      if(bar_age > bar_allowed)
      {
         source = 1; lag = bar_age; allowed = bar_allowed; return false;
      }
      return true;
   }
   bool IsDataFresh(int &lag, int &allowed) const
   {
      int source = 0;
      return IsDataFresh(lag, allowed, source);
   }
   string KeySafe()  const { return Prefix() + "_SAFE"; }
   string KeyCode()  const { return Prefix() + "_CODE"; }
   string KeySince() const { return Prefix() + "_SINCE"; }
   string KeyClean() const { return Prefix() + "_CLEAN"; }

   int FindDedupe(const string key)
   {
      for(int i = 0; i < m_dedupe_n; i++)
         if(m_dedupe_key[i] == key) return i;
      return -1;
   }

   int FindRetry(const string key)
   {
      for(int i = 0; i < m_retry_n; i++)
         if(m_retry_key[i] == key) return i;
      if(m_retry_n >= 16) return 0;
      int idx = m_retry_n++;
      m_retry_key[idx] = key;
      m_retry_attempts[idx] = 0;
      m_retry_next[idx] = 0;
      return idx;
   }

   bool IsTemporary(uint rc) const
   {
      return (rc == TRADE_RETCODE_REQUOTE ||
              rc == TRADE_RETCODE_PRICE_CHANGED ||
              rc == TRADE_RETCODE_CONNECTION ||
              rc == TRADE_RETCODE_TIMEOUT ||
              rc == TRADE_RETCODE_TOO_MANY_REQUESTS ||
              rc == TRADE_RETCODE_ORDER_CHANGED ||
              rc == TRADE_RETCODE_MARKET_CLOSED);
   }

   string CodeText(int code) const
   {
      switch(code)
      {
         case MON_CONNECTION:   return "broker connection lost";
         case MON_ALGO:         return "algo trading disabled";
         case MON_DATA:         return "stale or abnormal market data";
         case MON_PRICE:        return "abnormal price quote";
         case MON_MISSING_SL:   return "position has no verifiable SL";
         case MON_DUPLICATE:    return "duplicate position detected";
         case MON_MARGIN:       return "margin below safety floor";
         case MON_RISK:         return "actual risk above budget";
         case MON_ORDER:        return "order request failed";
         case MON_MODIFY:       return "SL/TP modification failed";
         case MON_RETRY:        return "bounded retries exhausted";
         default:               return "unspecified";
      }
   }

   void LogOnce(string level, const string key, const string message, bool force = false)
   {
      int idx = FindDedupe(key);
      datetime now = TimeCurrent();
      if(!force && idx >= 0 && now - m_dedupe_time[idx] < 60)
      {
         m_dedupe_count[idx]++;
         return;
      }
      if(idx < 0)
      {
         if(m_dedupe_n >= 32)
         {
            idx = 0;
            datetime oldest = m_dedupe_time[0];
            for(int i = 1; i < 32; i++)
               if(m_dedupe_time[i] < oldest) { oldest = m_dedupe_time[i]; idx = i; }
         }
         else
            idx = m_dedupe_n++;
      }
      m_dedupe_key[idx] = key;
      m_dedupe_time[idx] = now;
      m_dedupe_count[idx] = 1;
      m_incidents++;
      if(m_log != NULL) (*m_log).Log(level, message);
   }

   void ResetRetry(const string key)
   {
      int idx = FindRetry(key);
      m_retry_attempts[idx] = 0;
      m_retry_next[idx] = 0;
   }

   bool ShouldRetry(const string key, uint retcode)
   {
      if(!IsTemporary(retcode)) return false;
      int idx = FindRetry(key);
      if(TimeCurrent() < m_retry_next[idx]) return false;
      m_retry_attempts[idx]++;
      if(m_retry_attempts[idx] > m_retry_max)
      {
         SetSafe(MON_RETRY, StringFormat("%s failed %d times, retcode=%u", key, m_retry_attempts[idx], retcode), true);
         return false;
      }
      m_retry_next[idx] = TimeCurrent() + (datetime)(2 * m_retry_attempts[idx]);
      LogOnce("WARNING", "RETRY_" + key, StringFormat(
         "Recoverable retcode=%u on %s; attempt %d/%d, next in %d s",
         retcode, key, m_retry_attempts[idx], m_retry_max, 2 * m_retry_attempts[idx]));
      return true;
   }

   void SetSafe(int code, const string detail, bool critical)
   {
      m_issue_this_audit = true;
      if(m_safe && m_safe_code == code) return;
      m_safe = true;
      m_safe_code = code;
      m_safe_since = TimeCurrent();
      m_clean_checks = 0;
      Persist();
      LogOnce(critical ? "CRITICAL" : "ERROR", StringFormat("SAFE_%d", code),
              StringFormat("SAFE MODE ON: %s. %s (code=%d)", CodeText(code), detail, code));
   }

   bool ClearSafeIfVerified()
   {
      if(!m_safe) return false;
      if(TimeCurrent() - m_safe_since < m_recover_sec) return false;
      if(m_clean_checks < 3) return false;
      m_safe = false;
      m_safe_code = MON_OK;
      m_clean_checks = 0;
      Persist();
      LogOnce("INFO", "SAFE_CLEAR", "SAFE MODE cleared after three verified clean audits");
      return true;
   }

   double SafeStopDistance(bool is_buy, double open, double volume)
   {
      if(m_broker == NULL || open <= 0.0 || volume <= 0.0) return 0.0;
      ENUM_ORDER_TYPE type = is_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
      double probe = is_buy ? open - 1.0 : open + 1.0;
      double loss_per_unit = (*m_broker).ExpectedLoss(type, volume, open, probe);
      if(loss_per_unit <= 0.0) return 0.0;
      double cap = AccountMoney(InpMaxLossPerTradeUSD);
      if(m_risk != NULL)
      {
         double budget = (*m_risk).GetRiskBudget();
         if(budget > 0.0 && budget < cap) cap = budget;
      }
      double dist = cap / loss_per_unit;
      double tick_size = (*m_broker).TickSize();
      if(tick_size > 0.0) dist = MathFloor(dist / tick_size) * tick_size;
      double min_dist = (double)(*m_broker).StopsLevel() * (*m_broker).Point() * 1.5;
      if(min_dist <= 0.0) min_dist = (*m_broker).Point() * 20.0;
      if(dist < min_dist) return 0.0;
      return dist;
   }

   void AuditHealth()
   {
      bool tester = (MQLInfoInteger(MQL_TESTER) != 0);
      // TERMINAL_PING_LAST is reported in microseconds, not milliseconds.
      // V6.04 logged the raw value, so a healthy 210 ms link printed as
      // "210777 ms" and raised the warning every minute. Convert once so the
      // threshold and the message share the same unit.
      long ping_us = TerminalInfoInteger(TERMINAL_PING_LAST);
      long ping_ms = ping_us / 1000;
      if(!tester && ping_us < 0)
         SetSafe(MON_CONNECTION, "Terminal reports no broker connection", true);
      else if(!tester && ping_ms > 5000)
         LogOnce("WARNING", "PING", StringFormat("Broker ping high: %I64d ms", ping_ms));

      if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
         LogOnce("WARNING", "ALGO", "Algo trading disabled; new entries blocked", true);
      if(SymbolInfoInteger(m_symbol, SYMBOL_TRADE_MODE) != SYMBOL_TRADE_MODE_FULL)
         LogOnce("WARNING", "SYMBOL_MODE", "Symbol trading restricted; new entries blocked", true);

      long spread = SymbolInfoInteger(m_symbol, SYMBOL_SPREAD);
      if(spread > InpMaxSpreadPoints)
         LogOnce("WARNING", "SPREAD", StringFormat("Spread %I64d points exceeds limit %.0f", spread, InpMaxSpreadPoints), true);

      int lag = 0;
      int allowed = 0;
      int source = 0;
      if(!IsDataFresh(lag, allowed, source))
      {
         if(source == 1)
            LogOnce("WARNING", "STALE_BAR", StringFormat(
               "Last closed M1 bar is %d s old, limit %d s; new entries blocked", lag, allowed), true);
         else
            LogOnce("WARNING", "STALE_DATA", StringFormat(
               "Symbol time lag %d s exceeds %d s; new entries blocked", lag, allowed), true);
      }

      if(m_tick_window > 0 && TimeCurrent() - m_tick_window >= 60)
      {
         if(m_ticks_in_window < m_min_ticks)
            LogOnce("WARNING", "TICK_STARVE", StringFormat("Only %d ticks in the last minute", m_ticks_in_window), true);
         m_ticks_in_window = 0;
         m_tick_window = TimeCurrent();
      }

      double free_margin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
      double margin_level = AccountInfoDouble(ACCOUNT_MARGIN_LEVEL);
      if(free_margin < m_min_free_margin)
         SetSafe(MON_MARGIN, StringFormat("Free margin %.2f USD below %.2f USD", free_margin, m_min_free_margin), true);
      if(margin_level > 0.0 && margin_level < 200.0)
         SetSafe(MON_MARGIN, StringFormat("Margin level %.1f%% below 200%%", margin_level), true);
   }

public:
   void Init(CTradeLogger *logger, CBrokerEngine *broker, CRiskEngine *risk,
             CExecutionEngine *exec, const string symbol, long magic)
   {
      m_log = logger;
      m_broker = broker;
      m_risk = risk;
      m_exec = exec;
      m_symbol = symbol;
      m_magic = magic;
      m_login = AccountInfoInteger(ACCOUNT_LOGIN);
      m_enabled = InpSelfMonitorEnabled;
      m_check_sec = (InpHealthCheckSec < 5 ? 5 : InpHealthCheckSec);
      m_max_latency_sec = (InpMaxDataLatencySec < 5 ? 5 : InpMaxDataLatencySec);
      m_min_ticks = (InpMinTicksPerMin < 0 ? 0 : InpMinTicksPerMin);
      m_min_free_margin = (InpMinFreeMarginUSD < 0.0 ? 0.0 : AccountMoney(InpMinFreeMarginUSD));
      m_max_jump_pct = (InpMaxPriceJumpPct <= 0.0 ? 2.0 : InpMaxPriceJumpPct);
      m_retry_max = (InpRetryMaxAttempts < 0 ? 0 : InpRetryMaxAttempts);
      m_recover_sec = (InpSafeModeRecoverSec < 10 ? 10 : InpSafeModeRecoverSec);
      m_last_audit = 0;
      m_last_summary = 0;
      m_last_tick_seen = 0;
      m_last_bid = 0.0;
      m_last_ask = 0.0;
      m_ticks_in_window = 0;
      m_tick_window = 0;
      m_safe = false;
      m_safe_code = MON_OK;
      m_safe_since = 0;
      m_clean_checks = 0;
      m_incidents = 0;
      m_issue_this_audit = false;
      m_dedupe_n = 0;
      m_retry_n = 0;
      m_ready = true;
      if(m_log != NULL)
         (*m_log).Log("INFO", StringFormat(
            "Self-monitor ON: audit=%ds retries=%d safeRecovery=%ds freeMarginFloor=%.2f",
            m_check_sec, m_retry_max, m_recover_sec, m_min_free_margin));
   }

   void Persist()
   {
      if(!m_enabled || m_login == 0) return;
      GlobalVariableSet(KeySafe(),  m_safe ? 1.0 : 0.0);
      GlobalVariableSet(KeyCode(),  (double)m_safe_code);
      GlobalVariableSet(KeySince(), (double)m_safe_since);
      GlobalVariableSet(KeyClean(), (double)m_clean_checks);
   }

   void RestoreState()
   {
      if(!m_enabled || !GlobalVariableCheck(KeySafe())) return;
      m_safe = (GlobalVariableGet(KeySafe()) > 0.5);
      m_safe_code = (int)GlobalVariableGet(KeyCode());
      m_safe_since = (datetime)GlobalVariableGet(KeySince());
      m_clean_checks = (int)GlobalVariableGet(KeyClean());
      if(m_safe)
         LogOnce("CRITICAL", "MON_RESTORE", StringFormat(
            "SAFE MODE restored after restart: %s (code=%d)", CodeText(m_safe_code), m_safe_code));
   }

   void OnNewTick()
   {
      if(!m_enabled) return;
      double bid = SymbolInfoDouble(m_symbol, SYMBOL_BID);
      double ask = SymbolInfoDouble(m_symbol, SYMBOL_ASK);
      datetime now = TimeCurrent();
      if(bid > 0.0 && ask >= bid)
      {
         if(m_last_bid > 0.0 && m_last_ask > 0.0)
         {
            double jump = MathMax(MathAbs(bid - m_last_bid) / m_last_bid,
                                  MathAbs(ask - m_last_ask) / m_last_ask) * 100.0;
            if(jump > m_max_jump_pct)
               SetSafe(MON_PRICE, StringFormat("One-tick jump %.2f%% exceeds %.2f%%", jump, m_max_jump_pct), true);
         }
         m_last_bid = bid;
         m_last_ask = ask;
         m_last_tick_seen = now;
         m_ticks_in_window++;
         if(m_tick_window == 0) m_tick_window = now;
      }
      else
         SetSafe(MON_PRICE, "Invalid bid/ask quote", true);
   }

   bool DataFresh(string &reason) const
   {
      if(!m_enabled) return true;
      int lag = 0;
      int allowed = 0;
      int source = 0;
      if(IsDataFresh(lag, allowed, source)) return true;
      if(source == 1)
         reason = StringFormat("Market data stale: last closed M1 bar is %d s old, limit %d s", lag, allowed);
      else
         reason = StringFormat("Market data stale: symbol time lag %d s exceeds %d s", lag, allowed);
      return false;
   }

   bool BeforeTrade()
   {
      if(!m_enabled) return true;
      string reason = "";
      if(m_safe) reason = StringFormat("SAFE MODE: %s", CodeText(m_safe_code));
      else if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
         reason = "Algo trading disabled";
      else if(SymbolInfoInteger(m_symbol, SYMBOL_TRADE_MODE) != SYMBOL_TRADE_MODE_FULL)
         reason = "Symbol trading restricted";
      else if(SymbolInfoInteger(m_symbol, SYMBOL_SPREAD) > InpMaxSpreadPoints)
         reason = "Spread above limit";
      else if(!DataFresh(reason)) { }
      if(reason != "")
      {
         LogOnce("WARNING", "BEFORE_TRADE", StringFormat("Entry blocked: %s", reason), true);
         return false;
      }
      return true;
   }

   void AfterOrder(bool success, uint retcode, ulong ticket)
   {
      if(!m_enabled) return;
      if(success) { ResetRetry("ORDER"); return; }
      if(ShouldRetry("ORDER", retcode)) return;
      SetSafe(MON_ORDER, StringFormat("Order failed, retcode=%u ticket=%I64u", retcode, ticket), !IsTemporary(retcode));
   }

   void ReportTradeFailure(ulong ticket, uint retcode)
   {
      if(!m_enabled || retcode == 0) return;
      if(ShouldRetry("SLTP", retcode)) return;
      SetSafe(MON_MODIFY, StringFormat("Trade operation failed ticket=%I64u retcode=%u", ticket, retcode), !IsTemporary(retcode));
   }

   void AuditTrades()
   {
      if(!m_enabled) return;
      int count = 0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         count++;
         double open = PositionGetDouble(POSITION_PRICE_OPEN);
         double sl = PositionGetDouble(POSITION_SL);
         double volume = PositionGetDouble(POSITION_VOLUME);
         bool is_buy = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY);

         if(sl <= 0.0)
         {
            double dist = SafeStopDistance(is_buy, open, volume);
            double repair_sl = is_buy ? open - dist : open + dist;
            bool verified = false;
            if(dist > 0.0 && m_exec != NULL &&
               (*m_exec).RepairStop(ticket, repair_sl, PositionGetDouble(POSITION_TP), verified))
            {
               ResetRetry("SLTP");
               LogOnce("INFO", "SL_REPAIR", StringFormat(
                  "SL restored ticket=%I64u sl=%s", ticket,
                  DoubleToString(repair_sl, (m_broker != NULL ? (*m_broker).Digits() : 2))), true);
            }
            else
               SetSafe(MON_MISSING_SL, StringFormat("Position %I64u has no SL and repair failed", ticket), true);
            continue;
         }

         if(m_broker != NULL)
         {
            ENUM_ORDER_TYPE type = is_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
            double loss = (*m_broker).ExpectedLoss(type, volume, open, sl);
            double budget = 0.0;
            if(InpBasketEnabled)
               budget = AccountInfoDouble(ACCOUNT_BALANCE) * InpBasketLossPercent / 100.0
                        / (double)(InpBasketOrders > 0 ? InpBasketOrders : 1);
            else
               budget = (m_risk != NULL ? (*m_risk).GetRiskBudget()
                                        : AccountInfoDouble(ACCOUNT_EQUITY) * InpRiskPercent / 100.0);
            if(loss > 0.0 && budget > 0.0 && loss > budget * 1.05)
               SetSafe(MON_RISK, StringFormat(
                  "Position %I64u risk %.2f USD exceeds %s budget %.2f USD",
                  ticket, loss, (InpBasketEnabled ? "basket" : "single"), budget), true);
         }
      }
      ulong local_active = (m_exec != NULL ? (*m_exec).LastOpenedPosId() : 0);
      if((local_active > 0) != (count > 0))
         LogOnce("WARNING", "STATE_DESYNC", StringFormat(
            "Position state differs: localActive=%I64u realPositions=%d", local_active, count), true);
      int position_cap = (InpBasketEnabled ? InpBasketOrders : 1);
      if(position_cap < 1) position_cap = 1;
      if(count > position_cap)
         SetSafe(MON_DUPLICATE, StringFormat(
            "%d positions with magic %I64d on %s", count, m_magic, m_symbol), true);
   }

   void Check()
   {
      if(!m_enabled || !m_ready) return;
      datetime now = TimeCurrent();
      if(now - m_last_audit < m_check_sec) return;
      m_last_audit = now;
      m_issue_this_audit = false;
      AuditHealth();
      AuditTrades();
      if(m_issue_this_audit) m_clean_checks = 0;
      else m_clean_checks++;
      ClearSafeIfVerified();
      if(now - m_last_summary >= 3600)
      {
         m_last_summary = now;
         LogOnce("INFO", "MON_SUMMARY", StringFormat(
            "Monitor summary: incidents=%d safe=%s code=%d cleanChecks=%d",
            m_incidents, (m_safe ? "YES" : "NO"), m_safe_code, m_clean_checks), true);
      }
   }

   void FullCheck()
   {
      m_last_audit = 0;
      Check();
   }

   bool IsSafeMode() const { return m_safe; }
};

//--- Global module instances ----------------------------------------
CTradeLogger     g_logger;
CBrokerEngine    g_broker;
CSpreadGuard     g_spread;
CNewsGuard       g_news;
CRiskEngine      g_risk;
CTrendEngine     g_trend;
CLiquidityEngine g_liquidity;
CEntryEngine     g_entry;
CExecutionEngine g_exec;
CSelfMonitor     g_monitor;
datetime         g_last_bar_time = 0;
double           g_start_balance = 0.0;
bool             g_profit_pause_logged = false;
datetime         g_fallback_block_until = 0;
bool             g_fallback_restored = false;
bool             g_trading_ready = false;
string           g_last_stop_reason = "";
bool             g_wait_logged = false;
bool             g_score_ready = false;
int              g_score_count = 0;
double           g_score_mean[10];
double           g_score_scale[10];
double           g_score_weight[10];
double           g_score_bias = 0.0;

string TrendText(ENUM_TREND trend)
{
   if(trend == TREND_UP) return "UP";
   if(trend == TREND_DOWN) return "DOWN";
   return "FLAT";
}

// Audit trail for the Master Brain hard gates that this EA can verify locally.
// The 17 external skill outputs are NOT available inside MT5, so this log says
// EA-local-only and never claims a Risk/Portfolio Manager approval or a
// confidence derived from missing evidence.
void LogEntryAudit(bool want_buy, const string mode)
{
   ENUM_TREND side = (want_buy ? TREND_UP : TREND_DOWN);
   ENUM_TREND frames[6];
   frames[0] = g_trend.TrendD1();
   frames[1] = g_trend.TrendH1();
   frames[2] = g_trend.TrendM45();
   frames[3] = g_trend.TrendM30();
   frames[4] = g_trend.TrendM5();
   frames[5] = g_trend.TrendM1();
   int aligned = 0;
   int opposed = 0;
   int neutral = 0;
   for(int i = 0; i < 6; i++)
   {
      if(frames[i] == TREND_NEUTRAL) neutral++;
      else if(frames[i] == side) aligned++;
      else opposed++;
   }
   g_logger.Log("AUDIT", StringFormat(
      "decision=%s mode=%s gates=risk:local_ok,portfolio:local_ok,news:local_ok,data:local_ok,execution:local_ok,monitor:local_ok,spread:local_ok external_approvals=none alignment=%d/6 opposed=%d neutral=%d evidence=EA-local-only",
      (want_buy ? "BUY" : "SELL"), mode, aligned, opposed, neutral));
}

// Master Brain audit rule: a rejected signal is still a decision and must be
// recorded with its reason. Keep the original SKIP line for human readers and
// add a structured WAIT line for the audit trail. Same arity as CTradeLogger.Log
// so every existing call site can be switched without changing its arguments.
void LogDecision(const string level, const string reason)
{
   g_logger.Log(level, reason);
   if(level != "SKIP") return;
   g_logger.Log("AUDIT", StringFormat(
      "decision=WAIT mode=%s reason=%s external_approvals=none evidence=EA-local-only",
      (InpBasketEnabled ? "BASKET" : "SAFE"), reason));
}

bool TimeFilterOK(string &reason)
{
   MqlDateTime t;
   TimeToStruct(TimeCurrent(), t);
   if(InpTradeWeekdaysOnly && (t.day_of_week == 0 || t.day_of_week == 6))
   {
      reason = "Weekend - no trading";
      return false;
   }
   bool outside = (InpStartHour <= InpEndHour)
                  ? (t.hour < InpStartHour || t.hour >= InpEndHour)
                  : (t.hour < InpStartHour && t.hour >= InpEndHour);
   if(outside)
   {
      reason = "Outside trading session";
      return false;
   }
   // Additional hour exclusions only remove entries. They never widen the
   // session, change the stop, the cap or any other risk guard.
   string excluded[];
   int n = StringSplit(InpSkipHours, ',', excluded);
   for(int i = 0; i < n; i++)
   {
      string token = excluded[i];
      StringTrimLeft(token);
      StringTrimRight(token);
      if(token == "") continue;
      if(t.hour == (int)StringToInteger(token))
      {
         reason = "Inside an excluded hour";
         return false;
      }
   }
   return true;
}

// Master Brain hard gate: execution readiness. SAFE had this inline; BASKET did
// not. Both paths now use the same gate before any order request.
bool ExecutionReady(string &reason)
{
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
   {
      reason = "Automated trading disabled in terminal";
      return false;
   }
   if(SymbolInfoInteger(_Symbol, SYMBOL_TRADE_MODE) != SYMBOL_TRADE_MODE_FULL)
   {
      reason = "Symbol trading is restricted";
      return false;
   }
   return true;
}

// Master Brain hard gate: portfolio state. No new plan while another plan is
// live. The existing single-order/basket caps are not changed here.
bool PortfolioReady(string &reason)
{
   int open = g_exec.CountOurs();
   int cap = (InpBasketEnabled ? InpBasketOrders : 1);
   if(cap < 1) cap = 1;
   if(open > 0)
   {
      reason = StringFormat("Portfolio gate: %d of %d allowed positions already open", open, cap);
      return false;
   }
   if(AccountInfoDouble(ACCOUNT_EQUITY) <= 0.0)
   {
      reason = "Portfolio gate: account equity is not available";
      return false;
   }
   return true;
}

// The score learns from closed trades. Ten readings are known at entry. The result is only the label.
#define SETUP_FEATURES    10
#define SETUP_TRAIN_ROWS  80
#define SETUP_TEST_ROWS   20
#define SETUP_MIN_CLASS   8
#define SETUP_MIN_SKIPS   5
#define SETUP_EPOCHS      200
#define SETUP_LR          0.2
#define SETUP_L2          0.01
#define SETUP_THRESHOLD   0.55

double ScoreSigmoid(double value)
{
   if(value >= 0.0)
      return 1.0 / (1.0 + MathExp(-value));
   double exp_value = MathExp(value);
   return exp_value / (1.0 + exp_value);
}

int AlignFrame(ENUM_TREND trend, bool want_buy)
{
   if(trend == TREND_NEUTRAL) return 0;
   bool up = (trend == TREND_UP);
   return (up == want_buy) ? 1 : -1;
}

string SetupFile(const string prefix)
{
   return StringFormat("%s_%I64d_%s_%I64d.csv",
                       prefix, AccountInfoInteger(ACCOUNT_LOGIN), _Symbol, InpMagic);
}

int LoadSetupRows(double &rows[][11])
{
   int handle = FileOpen(SetupFile("setup_examples"), FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(handle == INVALID_HANDLE)
   {
      ArrayResize(rows, 0);
      return 0;
   }
   int count = 0;
   while(!FileIsEnding(handle))
   {
      string line = FileReadString(handle);
      string parts[];
      if(StringSplit(line, ',', parts) < 11) continue;
      ArrayResize(rows, count + 1, 64);
      for(int j = 0; j < 11; j++)
         rows[count][j] = StringToDouble(parts[j]);
      count++;
   }
   FileClose(handle);
   return count;
}

void TrainSetupScore(const double &rows[][11], int from, int to)
{
   int count = to - from;
   if(count <= 0) return;
   g_score_bias = 0.0;
   for(int j = 0; j < SETUP_FEATURES; j++)
   {
      double sum = 0.0;
      for(int i = from; i < to; i++) sum += rows[i][j];
      g_score_mean[j] = sum / count;
      double var = 0.0;
      for(int i = from; i < to; i++)
      {
         double delta = rows[i][j] - g_score_mean[j];
         var += delta * delta;
      }
      var /= count;
      g_score_scale[j] = (var > 1e-12 ? MathSqrt(var) : 1.0);
      g_score_weight[j] = 0.0;
   }

   for(int epoch = 0; epoch < SETUP_EPOCHS; epoch++)
   {
      double grad_bias = 0.0;
      double grad_weight[10];
      ArrayInitialize(grad_weight, 0.0);
      for(int i = from; i < to; i++)
      {
         double total = g_score_bias;
         double scaled[10];
         for(int j = 0; j < SETUP_FEATURES; j++)
         {
            scaled[j] = (rows[i][j] - g_score_mean[j]) / g_score_scale[j];
            total += g_score_weight[j] * scaled[j];
         }
         double error = ScoreSigmoid(total) - (rows[i][10] > 0.0 ? 1.0 : 0.0);
         grad_bias += error;
         for(int j = 0; j < SETUP_FEATURES; j++)
            grad_weight[j] += error * scaled[j];
      }
      g_score_bias -= SETUP_LR * grad_bias / count;
      for(int j = 0; j < SETUP_FEATURES; j++)
         g_score_weight[j] -= SETUP_LR * (grad_weight[j] / count + SETUP_L2 * g_score_weight[j]);
   }
}

double RowScoreAt(const double &rows[][11], int i)
{
   double total = g_score_bias;
   for(int j = 0; j < SETUP_FEATURES; j++)
      total += g_score_weight[j] * ((rows[i][j] - g_score_mean[j]) / g_score_scale[j]);
   return ScoreSigmoid(total);
}

void FitSetupScore()
{
   double rows[][11];
   int count = LoadSetupRows(rows);
   g_score_count = count;
   g_score_ready = false;
   g_score_bias = 0.0;
   if(count < SETUP_TRAIN_ROWS + SETUP_TEST_ROWS) return;

   int train_start = (count > 200 ? count - 200 : 0);
   int train_end = train_start + SETUP_TRAIN_ROWS;
   int wins = 0;
   for(int i = train_start; i < train_end; i++)
      if(rows[i][10] > 0.0) wins++;
   if(wins < SETUP_MIN_CLASS || (SETUP_TRAIN_ROWS - wins) < SETUP_MIN_CLASS) return;

   TrainSetupScore(rows, train_start, train_end);

   int skip_wins = 0, skip_losses = 0, keep_wins = 0, keep_losses = 0;
   for(int i = train_end; i < count; i++)
   {
      bool win = (rows[i][10] > 0.0);
      bool skip = (RowScoreAt(rows, i) < SETUP_THRESHOLD);
      if(skip && win) skip_wins++;
      else if(skip) skip_losses++;
      else if(win) keep_wins++;
      else keep_losses++;
   }
   int skip_n = skip_wins + skip_losses;
   int keep_n = keep_wins + keep_losses;
   if(skip_n < SETUP_MIN_SKIPS || keep_n < SETUP_MIN_SKIPS) return;
   if(skip_losses <= skip_wins) return;
   double skip_rate = (double)skip_losses / skip_n;
   double keep_rate = (double)keep_losses / keep_n;
   if(skip_rate <= keep_rate) return;
   g_score_ready = true;
}

bool SetupScoreAllows(const double &features[])
{
   if(!g_score_ready) return true;
   double total = g_score_bias;
   for(int j = 0; j < SETUP_FEATURES; j++)
      total += g_score_weight[j] * ((features[j] - g_score_mean[j]) / g_score_scale[j]);
   return ScoreSigmoid(total) >= SETUP_THRESHOLD;
}

string SetupFeatureLine(const double &features[], double net, bool with_net)
{
   string line = "";
   for(int j = 0; j < SETUP_FEATURES; j++)
   {
      if(j > 0) line += ",";
      line += DoubleToString(features[j], 6);
   }
   if(with_net)
      line += "," + DoubleToString(net, 6);
   return line;
}

void RememberOpenSetup(ulong pos_id, const double &features[])
{
   string fname = SetupFile("setup_pending");
   int handle = FileOpen(fname, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(handle == INVALID_HANDLE) return;
   FileWrite(handle, StringFormat("%I64u|%s", pos_id, SetupFeatureLine(features, 0.0, false)));
   FileClose(handle);
}

void RecordClosedSetup(ulong pos_id, double net)
{
   string pending_file = SetupFile("setup_pending");
   int pending = FileOpen(pending_file, FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(pending == INVALID_HANDLE) return;
   string raw = FileReadString(pending);
   FileClose(pending);

   string line = raw;
   int sep = StringFind(raw, "|");
   if(sep >= 0)
   {
      ulong saved_id = (ulong)StringToInteger(StringSubstr(raw, 0, sep));
      if(pos_id != 0 && saved_id != 0 && saved_id != pos_id)
         return;
      line = StringSubstr(raw, sep + 1);
   }
   string parts[];
   if(StringSplit(line, ',', parts) < SETUP_FEATURES) return;
   // Consume the pending record only after its id and shape are validated.
   FileDelete(pending_file);

   string examples_file = SetupFile("setup_examples");
   int handle = FileOpen(examples_file, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(handle == INVALID_HANDLE)
      handle = FileOpen(examples_file, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(handle == INVALID_HANDLE) return;
   FileSeek(handle, 0, SEEK_END);
   FileWrite(handle, line + "," + DoubleToString(net, 6));
   FileClose(handle);
   FitSetupScore();
   g_logger.Log("INFO", StringFormat(
      "Setup score examples=%d ready=%s", g_score_count, (g_score_ready ? "YES" : "NO")));
}

void RestoreFallbackBlock()
{
   if(InpFallbackCooldownMin <= 0) return;
   MqlDateTime start;
   TimeToStruct(TimeCurrent(), start);
   start.hour = 0; start.min = 0; start.sec = 0;
   if(!HistorySelect(StructToTime(start), TimeCurrent() + 60)) return;

   for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) continue;
      if(HistoryDealGetInteger(ticket, DEAL_MAGIC) != InpMagic) continue;
      long entry = HistoryDealGetInteger(ticket, DEAL_ENTRY);
      if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
         continue;
      double net = HistoryDealGetDouble(ticket, DEAL_PROFIT)
                 + HistoryDealGetDouble(ticket, DEAL_SWAP)
                 + HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      if(net < 0.0)
      {
         datetime until = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME)
                        + (datetime)InpFallbackCooldownMin * 60;
         if(until > TimeCurrent())
            g_fallback_block_until = until;
      }
      break;
   }
}

// Honest stop is the ATR distance (or the broker minimum if that is wider).
// The distance is never shortened so that the minimum lot fits the budget.
// Keep this rule in sync with tests/test_risk_gate.py.
bool PlanHonestStop(double atr_dist, double min_dist, double entry, double max_percent,
                    double loss_per_price_unit, double risk_budget_usd,
                    double &out_dist, string &reason)
{
   out_dist = 0.0;
   reason = "";
   if(entry <= 0.0 || max_percent <= 0.0 || atr_dist <= 0.0)
   {
      reason = "ATR stop is not ready - NO TRADE";
      return false;
   }
   double dist = (atr_dist > min_dist ? atr_dist : min_dist);
   double ceiling = entry * max_percent / 100.0;
   if(dist > ceiling)
   {
      reason = "ATR stop is farther than the maximum percent of the entry price - NO TRADE";
      return false;
   }
   if(loss_per_price_unit <= 0.0 || risk_budget_usd <= 0.0)
   {
      reason = "Risk budget is not available - NO TRADE";
      return false;
   }
   double loss_min = dist * loss_per_price_unit;
   if(loss_min > risk_budget_usd)
   {
      reason = StringFormat(
         "Min lot loss %.4f USD at stop %.5f exceeds budget %.4f USD - NO TRADE",
         loss_min, dist, risk_budget_usd);
      return false;
   }
   out_dist = dist;
   return true;
}

double EffectiveLossCapUSD()
{
   double budget = g_risk.GetRiskBudget();
   double cap = AccountMoney(InpMaxLossPerTradeUSD);
   if(budget > 0.0 && budget < cap)
      return budget;
   return cap;
}

void LogAccountFit()
{
   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   double budget = EffectiveLossCapUSD();
   double vol = g_broker.VolumeMin();
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double point = g_broker.Point();
   long spread_pts = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
   double spread_px = (double)spread_pts * point;
   double loss_per_unit = 0.0;
   if(ask > 0.0 && vol > 0.0)
      loss_per_unit = g_broker.ExpectedLoss(ORDER_TYPE_BUY, vol, ask, ask - 1.0);
   double atr = g_trend.ATR_M1();
   g_logger.Log("INFO", StringFormat(
      "Contract: currency=%s scale=%.0f size=%.2f minVol=%.4f step=%.4f lossPer1.0atMin=%.4f spread=%.5f equity=%.2f budget=%.4f",
      AccountInfoString(ACCOUNT_CURRENCY), AccountUnitScale(), g_broker.ContractSize(),
      vol, g_broker.VolumeStep(), loss_per_unit, spread_px, equity, budget));
   g_logger.Log("INFO", StringFormat(
      "Orders use the symbol minimum and step. A smaller lot is never sent. M1ATR=%.5f.",
      atr));
   if(atr > 0.0 && loss_per_unit > 0.0)
   {
      double dist = InpATRMultiplier * atr;
      double need = dist * loss_per_unit;
      if(need > budget)
      {
         double max_oz = (dist > 0.0 ? (budget / AccountUnitScale()) / dist : 0.0);
         g_logger.Log("INFO", StringFormat(
            "NO TRADE: min volume loses %.4f account units at this stop, budget %.4f. The stop allows at most %.4f oz.",
            need, budget, max_oz));
      }
      double atr_ceiling_px = (InpATRMultiplier > 0.0)
                              ? budget / (InpATRMultiplier * loss_per_unit) : 0.0;
      double atr_ceiling_pts = (point > 0.0 ? atr_ceiling_px / point : 0.0);
      double atr_pts = (point > 0.0 ? atr / point : 0.0);
      g_logger.Log("INFO", StringFormat(
         "Budget fit: budget %.2f at %.2f x ATR allows M1 ATR <= %.0f points; current %.0f points. %s",
         budget, InpATRMultiplier, atr_ceiling_pts, atr_pts,
         (atr_ceiling_pts > 0.0 && atr_pts <= atr_ceiling_pts)
            ? "Entry budget OK." : "Entry blocked until ATR drops or the multiplier changes."));
   }
}

bool TryOpenMarket(bool want_buy, string tag)
{
   double atr_m1 = g_trend.ATR_M1();
   if(atr_m1 <= 0.0)
   {
      LogDecision("SKIP", "M1 ATR is not ready");
      return false;
   }
   double atr_dist = InpATRMultiplier * atr_m1;
   double min_dist = (double)g_broker.StopsLevel() * g_broker.Point() * 1.5;
   if(min_dist <= 0.0) min_dist = g_broker.Point() * 20.0;

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double entry = want_buy ? ask : bid;
   ENUM_ORDER_TYPE type = want_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double vol_min = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   string reason;
   double probe = want_buy ? entry - 1.0 : entry + 1.0;
   double loss_per_unit = g_broker.ExpectedLoss(type, vol_min, entry, probe);
   double cap_usd = EffectiveLossCapUSD();
   double sl_dist = 0.0;
   if(!PlanHonestStop(atr_dist, min_dist, entry, InpMaxStopPercent,
                      loss_per_unit, cap_usd, sl_dist, reason))
   {
      LogDecision("SKIP", reason);
      return false;
   }

   double sl = NormalizePriceValue(want_buy ? entry - sl_dist : entry + sl_dist);
   double spread_price = (double)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) * g_broker.Point();
   if(spread_price > 0.0 && sl_dist <= spread_price)
   {
      LogDecision("SKIP", "SL distance does not exceed current spread");
      return false;
   }
   double reward_r = (InpFlexibleTP ? InpRunnerR : InpMinRR);
   double tp = NormalizePriceValue(want_buy ? entry + sl_dist * reward_r
                                            : entry - sl_dist * reward_r);
   if(!g_broker.ValidateStops(entry, sl, tp, want_buy, reason))
   {
      LogDecision("SKIP", reason);
      return false;
   }

   double volume = 0.0, loss = 0.0;
   if(!g_broker.CalculateVolume(type, entry, sl, cap_usd, volume, loss, reason))
   {
      LogDecision("SKIP", StringFormat("RiskEngine rejected order: %s", reason));
      return false;
   }
   if(loss > cap_usd + 0.000001)
   {
      LogDecision("SKIP", StringFormat(
         "Calculated loss %.4f exceeds risk budget %.4f - NO TRADE", loss, cap_usd));
      return false;
   }

   double point = g_broker.Point();
   MqlDateTime now;
   TimeToStruct(TimeCurrent(), now);
   double features[10];
   features[0] = AlignFrame(g_trend.TrendD1(), want_buy);
   features[1] = AlignFrame(g_trend.TrendH1(), want_buy);
   features[2] = AlignFrame(g_trend.TrendM45(), want_buy);
   features[3] = AlignFrame(g_trend.TrendM30(), want_buy);
   features[4] = AlignFrame(g_trend.TrendM5(), want_buy);
   features[5] = (point > 0.0 ? atr_m1 / point : 0.0);
   features[6] = (double)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
   features[7] = now.hour;
   features[8] = (StringFind(tag, "FALLBACK") == 0 ? 1.0 : 0.0);
   features[9] = loss;
   if(!SetupScoreAllows(features))
   {
      LogDecision("SKIP", "Setup score is too weak");
      return false;
   }

   g_logger.Log("INFO", StringFormat(
      "%s %s | entry=%.2f sl=%.2f tp=%.2f vol=%.4f plannedLoss=%.4f budget=%.4f",
      tag, (want_buy ? "BUY" : "SELL"), entry, sl, tp, volume, loss, cap_usd));
   string exec_reason;
   if(!g_exec.OpenPosition(want_buy, volume, sl, tp, exec_reason))
      return false;
   RememberOpenSetup(g_exec.LastOpenedPosId(), features);
   g_risk.LogState();
   return true;
}

//+------------------------------------------------------------------+
//| OnInit                                                             |
//+------------------------------------------------------------------+
string g_lock_key = "";

bool IsChartIdOpen(long cid)
{
   long cur = ChartFirst();
   while(cur >= 0)
   {
      if(cur == cid) return true;
      cur = ChartNext(cur);
   }
   return false;
}

bool AcquireInstanceLock()
{
   if(MQLInfoInteger(MQL_TESTER)) return true;
   g_lock_key = MakeGlobalKey("GSV2_LOCK", AccountInfoInteger(ACCOUNT_LOGIN), _Symbol, InpMagic);
   long me = ChartID();
   if(GlobalVariableCheck(g_lock_key))
   {
      long holder = (long)MathRound(GlobalVariableGet(g_lock_key));
      if(holder != me && holder > 0 && IsChartIdOpen(holder))
         return false;
   }
   GlobalVariableSet(g_lock_key, (double)me);
   return true;
}

void ReleaseInstanceLock()
{
   if(MQLInfoInteger(MQL_TESTER) || g_lock_key == "") return;
   if(!GlobalVariableCheck(g_lock_key)) return;
   long holder = (long)MathRound(GlobalVariableGet(g_lock_key));
   if(holder == ChartID())
      GlobalVariableDel(g_lock_key);
}

bool StartWhenServerReady()
{
   if(g_trading_ready) return true;
   if(!g_broker.Init(_Symbol, &g_logger, true))
   {
      if(!g_wait_logged)
      {
         g_logger.Log("WARN", "Waiting for the demo server");
         g_wait_logged = true;
      }
      return false;
   }

   g_spread.Init(InpMaxSpreadPoints, InpMinTickVolume);
   g_news.Init(InpNewsGuardEnabled, InpNewsBlackoutMin, InpNewsFile, &g_logger);
   g_risk.Init(InpRiskPercent, AccountMoney(InpDailyLossLimitUSD), AccountMoney(InpWeeklyLossLimitUSD),
               InpMaxDrawdownPercent, InpDailyMoneyHalt, InpMaxTradesPerDay,
               InpMaxConsecLosses, InpMagic, _Symbol, &g_logger);
   g_exec.Init(_Symbol, InpMagic, InpComment, &g_logger, &g_broker);

   if(!g_trend.Init(InpEMAFast, InpEMASlow, InpATRPeriod))
   {
      g_trend.Deinit();
      g_logger.Log("WARN", "Waiting for chart data");
      return false;
   }

   g_liquidity.Init(InpSwingLookback, g_broker.Point());
   g_entry.Init(InpBOSLookback, InpRetestLookback, InpRetestTolerancePts,
                g_broker.Point(), InpConfirmBodyMin);
   g_entry.RequireRetest(InpRetestRequired);

   g_exec.RestorePersistedRisk();
   FitSetupScore();
   RestoreFallbackBlock();
   g_start_balance = AccountInfoDouble(ACCOUNT_BALANCE);
   g_logger.Log("INFO", StringFormat(
      "Preservation profile: risk=%.2f%% dailyLoss=%.2f weeklyLoss=%.2f maxDD=%.2f%% dailyProfitPause=%.2f magic=%I64d",
      InpRiskPercent, InpDailyLossLimitUSD, InpWeeklyLossLimitUSD,
      InpMaxDrawdownPercent, InpDailyProfitTargetUSD, InpMagic));
   g_logger.Log("INFO", StringFormat("Daily trade cap=%d; consecutive-loss halt=%d; strict fallback OFF; DCA OFF",
                                     InpMaxTradesPerDay, InpMaxConsecLosses));
   g_logger.Log("INFO", StringFormat(
      "InpContinuousDemo=%s is ignored. Daily loss, weekly loss, drawdown, trade-count and consecutive-loss halts stay on.",
      InpContinuousDemo ? "true" : "false"));
   g_logger.Log("INFO", StringFormat(
      "Stop stays within %.0f percent of the entry price.", InpMaxStopPercent));
   if(InpBasketEnabled)
   {
      g_logger.Log("INFO", StringFormat(
         "Basket profile: %d x %.2f lot. Basket stop is %.0f%% of balance, NOT the %.2f USD single-order cap.",
         InpBasketOrders, InpBasketLot, InpBasketLossPercent, InpMaxLossPerTradeUSD));
      double balance_now = AccountInfoDouble(ACCOUNT_BALANCE);
      double basket_stop = balance_now * InpBasketLossPercent / 100.0;
      g_logger.Log("INFO", StringFormat(
         "Basket risk budget: stop %.2f USD (%.0f%% of balance %.2f) vs daily loss limit %.2f USD.",
         basket_stop, InpBasketLossPercent, balance_now, InpDailyLossLimitUSD));
      if(basket_stop > InpDailyLossLimitUSD)
         g_logger.Log("WARNING", StringFormat(
            "Basket stop %.2f USD exceeds the daily loss limit %.2f USD. One basket can spend the whole daily budget; do not change InpBasketLossPercent without a backtest.",
            basket_stop, InpDailyLossLimitUSD));
   }
   else
      g_logger.Log("INFO", StringFormat(
         "ATR stop is kept. If the minimum lot would lose more than %.2f USD, the EA stands aside.",
         InpMaxLossPerTradeUSD));
   // Clock diagnostic. news_blackout.csv is written in broker server time, so the
   // offset to local/GMT has to be readable from the log instead of guessed.
   {
      datetime srv = TimeCurrent();
      datetime loc = TimeLocal();
      datetime gmt = TimeGMT();
      datetime sym = (datetime)SymbolInfoInteger(_Symbol, SYMBOL_TIME);
      g_logger.Log("INFO", StringFormat(
         "Clock: server=%s local=%s gmt=%s lastTick=%s | server-local=%+.1f h server-gmt=%+.1f h",
         TimeToString(srv, TIME_DATE | TIME_MINUTES),
         TimeToString(loc, TIME_DATE | TIME_MINUTES),
         TimeToString(gmt, TIME_DATE | TIME_MINUTES),
         TimeToString(sym, TIME_DATE | TIME_MINUTES),
         (double)((long)srv - (long)loc) / 3600.0,
         (double)((long)srv - (long)gmt) / 3600.0));
   }
   LogAccountFit();
   if(InpDcaEnabled)
      g_logger.Log("INFO", StringFormat(
         "DCA on. Up to %d adds, each %.1f ATR against the last fill.",
         InpDcaMaxAdds, InpDcaStepAtr));
   else if(InpBasketEnabled)
      g_logger.Log("INFO", StringFormat("Basket mode: one basket of %d orders. No DCA, no adds.", InpBasketOrders));
   else
      g_logger.Log("INFO", "Single-order mode. One order only. No adds.");
   g_logger.Log("INFO", "V6.35 preservation rules: no DCA, no fallback, no minimum-lot risk override. Every active guard stays on.");
   if(InpBasketEnabled)
      g_logger.Log("INFO", "Basket entries require a closed M1 candle aligned with EMA 50/200, plus risk, spread, ATR, session and news guards.");
   else
   {
      g_logger.Log("INFO", StringFormat(
         "Entry alignment mode %d: %s. M5 sweep required=%s; M1 retest required=%s. Risk, lot sizing and every capital cap unchanged.",
         (int)InpFrameMode, FrameModeName(InpFrameMode),
         InpSweepRequired ? "yes" : "no", InpRetestRequired ? "yes" : "no"));
      g_logger.Log("INFO", StringFormat(
         "DEMO toggles: counter-trend scalp=%s; Fibonacci=%s; fast entry=%s; pullback wait=%s; Livermore=%s; flexible TP=%s (%0.1fR). Halt bypass retired. SL cap %.2f USD. A daily profit number is a pause, not a quota.",
         InpAllowCounterTrend ? "yes" : "no", InpFibEnabled ? "on" : "off",
         InpFastEntry ? "yes" : "no", InpPullbackRequired ? "yes" : "no",
         InpLivermoreMode ? "yes" : "no",
         InpFlexibleTP ? "yes" : "no", InpRunnerR, InpMaxLossPerTradeUSD));
   }
   if(g_score_ready)
      g_logger.Log("INFO", StringFormat(
         "Setup score ready. Later skips lose more often than they win. Closed trades=%d.",
         g_score_count));
   else if(g_score_count < SETUP_TRAIN_ROWS + SETUP_TEST_ROWS)
      g_logger.Log("INFO", StringFormat(
         "Setup score off until %d closed trades. Have %d.",
         SETUP_TRAIN_ROWS + SETUP_TEST_ROWS, g_score_count));
   else
      g_logger.Log("INFO", StringFormat(
         "Setup score is recording. Later trades have not proved the skips yet. Have %d.",
         g_score_count));
   g_trading_ready = true;
   EventKillTimer();
   return true;
}

int OnInit()
{
   if(!g_logger.Init(InpLogFile))
      Print("WARNING: logging to file unavailable, Expert log only");

   if(InpRiskPercent <= 0.0 || InpRiskPercent > 3.0 ||
      InpDailyLossLimitUSD <= 0.0 || InpWeeklyLossLimitUSD <= 0.0 ||
      InpMaxDrawdownPercent <= 0.0 || InpDailyProfitTargetUSD <= 0.0 ||
      InpMaxTradesPerDay <= 0 || InpMaxConsecLosses <= 0 ||
      InpMinRR < 1.0 || InpRunnerR < InpMinRR || InpMaxStopPercent <= 0.0 ||
      InpMaxLossPerTradeUSD <= 0.0 || InpDcaMaxAdds < 0 || InpDcaStepAtr <= 0.0 ||
      InpHealthCheckSec < 5 || InpMaxDataLatencySec < 5 || InpMinTicksPerMin < 0 ||
      InpMinFreeMarginUSD < 0.0 || InpMaxPriceJumpPct <= 0.0 ||
      InpRetryMaxAttempts < 0 || InpSafeModeRecoverSec < 10 ||
      (int)InpFrameMode < (int)FRAME_STRICT ||
      (int)InpFrameMode > (int)FRAME_M5_FALLBACK ||
      InpFallbackEntry || InpDcaEnabled || !InpDailyMoneyHalt ||
      (InpBasketEnabled && (InpBasketOrders < 1 || InpBasketOrders > 10 ||
       InpBasketLot <= 0.0 || InpBasketLossPercent <= 0.0 || InpBasketLossPercent > 50.0 ||
       InpBasketProfitOverCost < 0.10 || InpBasketProfitOverCost > 0.20)))
   {
      g_logger.Log("FATAL", "Unsafe inputs: active build requires risk<=3.0%, daily halt ON, fallback OFF, DCA OFF, and positive daily/weekly/equity limits");
      return INIT_PARAMETERS_INCORRECT;
   }

   if(AccountInfoInteger(ACCOUNT_MARGIN_MODE) == ACCOUNT_MARGIN_MODE_RETAIL_NETTING)
   {
      g_logger.Log("FATAL", "Netting accounts are not supported; retail hedging account required.");
      return INIT_FAILED;
   }

   if(!MQLInfoInteger(MQL_TESTER) &&
      AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL &&
      !InpAllowRealAccount)
   {
      g_logger.Log("FATAL", "REAL account blocked by DEMO-only default (set InpAllowRealAccount=true only after validation)");
      return INIT_FAILED;
   }

   if(!AcquireInstanceLock())
   {
      g_logger.Log("FATAL", StringFormat(
         "Duplicate EA instance blocked on %s magic=%I64d", _Symbol, InpMagic));
      return INIT_FAILED;
   }

   g_monitor.Init(&g_logger, &g_broker, &g_risk, &g_exec, _Symbol, InpMagic);
   g_monitor.RestoreState();
   g_trading_ready = false;
   g_wait_logged = false;
   g_last_bar_time = 0;
   EventSetTimer(5);
   StartWhenServerReady();
   g_monitor.FullCheck();
   return INIT_SUCCEEDED;
}

void OnTimer()
{
   StartWhenServerReady();
   g_monitor.Check();
}

//+------------------------------------------------------------------+
//| OnDeinit                                                           |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   g_monitor.Persist();
   ReleaseInstanceLock();
   double made = AccountInfoDouble(ACCOUNT_BALANCE) - g_start_balance;
   g_logger.Log("INFO", StringFormat(
      "EA stopped. Closed profit %.2f USD, target %.2f USD, reason=%d",
      made, InpDailyProfitTargetUSD, reason));
   g_trend.Deinit();
   g_trading_ready = false;
   g_wait_logged = false;
   g_last_bar_time = 0;
   g_logger.Deinit();
}

ENUM_TREND AgreePair(ENUM_TREND left, ENUM_TREND right)
{
   if(left == TREND_NEUTRAL || left != right) return TREND_NEUTRAL;
   return left;
}

double EntryStopDistance(bool want_buy)
{
   double atr_m1 = g_trend.ATR_M1();
   if(atr_m1 <= 0.0)
   {
      g_last_stop_reason = "M1 ATR or stop distance is not ready";
      return 0.0;
   }
   double atr_dist = InpATRMultiplier * atr_m1;
   double min_dist = (double)g_broker.StopsLevel() * g_broker.Point() * 1.5;
   if(min_dist <= 0.0) min_dist = g_broker.Point() * 20.0;
   double entry = want_buy ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                           : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(entry <= 0.0)
   {
      g_last_stop_reason = "M1 ATR or stop distance is not ready";
      return 0.0;
   }
   ENUM_ORDER_TYPE type = want_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double vol_min = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double probe = want_buy ? entry - 1.0 : entry + 1.0;
   double loss_per_unit = g_broker.ExpectedLoss(type, vol_min, entry, probe);
   double cap_usd = EffectiveLossCapUSD();
   double sl_dist = 0.0;
   string reason;
   if(!PlanHonestStop(atr_dist, min_dist, entry, InpMaxStopPercent,
                      loss_per_unit, cap_usd, sl_dist, reason))
   {
      g_last_stop_reason = reason;
      return 0.0;
   }
   g_last_stop_reason = "";
   return sl_dist;
}

int MeasuredPullback(bool want_buy, double stop_dist)
{
   double bar_open = iOpen(_Symbol, PERIOD_M1, 1);
   double bar_close = iClose(_Symbol, PERIOD_M1, 1);
   if(bar_open <= 0.0 || bar_close <= 0.0 || stop_dist <= 0.0) return 0;
   if(want_buy && !(bar_close < bar_open)) return 0;
   if(!want_buy && !(bar_close > bar_open)) return 0;
   double extreme = want_buy ? iHigh(_Symbol, PERIOD_M1, 1) : iLow(_Symbol, PERIOD_M1, 1);
   for(int shift = 2; shift <= 5; shift++)
   {
      double price = want_buy ? iHigh(_Symbol, PERIOD_M1, shift) : iLow(_Symbol, PERIOD_M1, shift);
      if(price <= 0.0) return 0;
      if(want_buy && price > extreme) extreme = price;
      if(!want_buy && price < extreme) extreme = price;
   }
   double depth = want_buy ? (extreme - bar_close) : (bar_close - extreme);
   if(depth < stop_dist * 0.5) return 1;
   if(depth >= stop_dist) return 2;
   return 3;
}

bool MoveHasStalled(bool is_buy, datetime opened)
{
   datetime first = iTime(_Symbol, PERIOD_M1, 1);
   datetime second = iTime(_Symbol, PERIOD_M1, 2);
   datetime third = iTime(_Symbol, PERIOD_M1, 3);
   if(first <= 0 || second <= 0 || third <= 0) return false;
   if(first < opened || second < opened || third < opened) return false;
   if(is_buy)
   {
      double newer = iHigh(_Symbol, PERIOD_M1, 1);
      double middle = iHigh(_Symbol, PERIOD_M1, 2);
      double older = iHigh(_Symbol, PERIOD_M1, 3);
      return (newer <= middle && middle <= older);
   }
   double newer = iLow(_Symbol, PERIOD_M1, 1);
   double middle = iLow(_Symbol, PERIOD_M1, 2);
   double older = iLow(_Symbol, PERIOD_M1, 3);
   return (newer >= middle && middle >= older);
}

string FrameModeName(ENUM_FRAME_MODE mode)
{
   switch(mode)
   {
      case FRAME_STRICT:      return "STRICT (D1/H1 + M45/M30 + M5)";
      case FRAME_SWING_M5:    return "SWING+M5 (D1/H1 + M5, M45/M30 advisory)";
      case FRAME_SWING_ONLY:  return "SWING (D1/H1 only)";
      case FRAME_M5_FALLBACK: return "LOOSE (first non-neutral frame)";
   }
   return "UNKNOWN";
}

bool ChooseEntry(bool &want_buy, bool &scalp, string &why)
{
   want_buy = false;
   scalp = false;

   ENUM_TREND swing = AgreePair(g_trend.TrendD1(), g_trend.TrendH1());
   ENUM_TREND pull  = AgreePair(g_trend.TrendM45(), g_trend.TrendM30());
   ENUM_TREND m5    = g_trend.TrendM5();

   // FRAME_STRICT is byte-for-byte the V6.04 rule. It stays first so the old
   // behaviour can still be reproduced and audited on demand.
   if(InpFrameMode == FRAME_STRICT)
   {
      if(swing == TREND_NEUTRAL || pull == TREND_NEUTRAL)
      {
         why = "Strict setup rejected: D1/H1 or M45/M30 pair is not aligned";
         return false;
      }
      if(swing != pull)
      {
         why = "Strict setup rejected: higher-timeframe trend and pullback direction conflict";
         return false;
      }
      if(m5 != swing)
      {
         why = "Strict setup rejected: M5 has not confirmed the aligned higher timeframes";
         return false;
      }

      want_buy = (swing == TREND_UP);
      why = want_buy
          ? "STRICT PLAN: D1/H1, M45/M30 and M5 all agree BUY"
          : "STRICT PLAN: D1/H1, M45/M30 and M5 all agree SELL";
      return true;
   }

   if(InpFrameMode == FRAME_M5_FALLBACK)
   {
      // Use the first frame that actually has a direction. Lower frames are
      // only consulted when the higher ones are neutral, never to override a
      // clear higher-timeframe direction.
      ENUM_TREND dir = swing;
      if(dir == TREND_NEUTRAL) dir = pull;
      if(dir == TREND_NEUTRAL) dir = m5;
      if(dir == TREND_NEUTRAL)
      {
         why = "Loose setup rejected: every timeframe is neutral";
         return false;
      }
      want_buy = (dir == TREND_UP);
      why = want_buy
          ? "LOOSE PLAN: first aligned direction is BUY"
          : "LOOSE PLAN: first aligned direction is SELL";
      return true;
   }

   if(InpLivermoreMode)
   {
      // Strict Livermore: require higher-timeframe D1/H1 trend (line of least
      // resistance); never fall back to M5/M1 when D1/H1 is neutral.
      ENUM_TREND dir = swing;
      if(dir == TREND_NEUTRAL)
      {
         why = "Livermore setup rejected: D1/H1 trend neutral";
         return false;
      }
      want_buy = (dir == TREND_UP);
      why = want_buy
         ? "LIVERMORE PLAN: D1/H1 trend up, wait for M1 pivot breakout BUY"
         : "LIVERMORE PLAN: D1/H1 trend down, wait for M1 pivot breakout SELL";
      return true;
   }

   if(InpAllowCounterTrend)
   {
      // The M5 sweep direction may override a higher-frame conflict.
      ENUM_TREND dir = (swing != TREND_NEUTRAL ? swing : (m5 != TREND_NEUTRAL ? m5 : pull));
      if(dir == TREND_NEUTRAL)
      {
         why = "Counter-trend scalp rejected: no timeframe has a direction";
         return false;
      }
      want_buy = (dir == TREND_UP);
      scalp = true;
      why = want_buy
         ? "COUNTER-TREND SCALP: direction taken from the M5 sweep, BUY"
         : "COUNTER-TREND SCALP: direction taken from the M5 sweep, SELL";
      return true;
   }

   // Every other mode needs the D1/H1 direction to be unambiguous. Without it
   // there is no trade to take, so the guard stays in all builds.
   if(swing == TREND_NEUTRAL)
   {
      why = "Setup rejected: D1/H1 pair is not aligned";
      return false;
   }

   if(InpFrameMode == FRAME_SWING_M5)
   {
      if(m5 != swing)
      {
         why = "Setup rejected: M5 has not confirmed D1/H1";
         return false;
      }
      if(pull != TREND_NEUTRAL && pull != swing)
      {
         why = "Setup rejected: M45/M30 pullback opposes D1/H1";
         return false;
      }
   }
   // FRAME_SWING_ONLY: D1/H1 alone decides. M45/M30 and M5 stay logged as
   // advisory context but cannot block the plan.

   want_buy = (swing == TREND_UP);
   why = want_buy
       ? "SWING PLAN: D1/H1 aligned BUY"
       : "SWING PLAN: D1/H1 aligned SELL";
   return true;
}

// Keep this arithmetic in sync with tests/test_basket.py.
bool BasketDistances(double balance, double loss_per_order_per_price, double spread_price,
                     double &sl_dist, double &tp_dist, double &loss_money, double &target_money,
                     string &reason)
{
   reason = "";
   sl_dist = 0.0;
   tp_dist = 0.0;
   loss_money = 0.0;
   target_money = 0.0;
   if(InpBasketOrders < 1 || InpBasketOrders > 10)
   {
      reason = "Basket order count must be from 1 to 10";
      return false;
   }
   if(InpBasketLot <= 0.0 || loss_per_order_per_price <= 0.0 || balance <= 0.0)
   {
      reason = "Basket size or price value is not ready";
      return false;
   }
   if(spread_price <= 0.0)
   {
      reason = "Spread is not available, so the profit target cannot be priced";
      return false;
   }
   double vol_min = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   if(vol_min > 0.0 && InpBasketLot + 1e-8 < vol_min)
   {
      reason = "Basket lot is below the symbol minimum. The lot is not raised and no smaller lot is invented.";
      return false;
   }
   double per_price = loss_per_order_per_price * InpBasketOrders;
   loss_money = balance * InpBasketLossPercent / 100.0;
   sl_dist = loss_money / per_price;
   double fee = spread_price * per_price;
   target_money = fee * (1.0 + InpBasketProfitOverCost);
   tp_dist = target_money / per_price;
   if(sl_dist <= 0.0 || tp_dist <= 0.0 || tp_dist >= sl_dist)
   {
      reason = "Basket stop and target distances are not usable";
      return false;
   }
   return true;
}

void RunBasket()
{
   int open_count = g_exec.CountOurs();
   if(open_count > 0)
   {
      string cap_key = MakeGlobalKey("GSV2_BCAP", AccountInfoInteger(ACCOUNT_LOGIN), _Symbol, InpMagic);
      double capital = AccountInfoDouble(ACCOUNT_BALANCE);
      if(GlobalVariableCheck(cap_key))
         capital = GlobalVariableGet(cap_key);
      double floating = g_exec.FloatingOurs();
      double loss_limit = capital * InpBasketLossPercent / 100.0;
      double spread_px = (double)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) * g_broker.Point();
      double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
      double one = 0.0;
      if(ask > 0.0)
         one = g_broker.ExpectedLoss(ORDER_TYPE_BUY, InpBasketLot, ask, ask - 1.0);
      double fee = spread_px * one * open_count;
      double target = fee * (1.0 + InpBasketProfitOverCost);
      if(loss_limit > 0.0 && floating <= -loss_limit)
      {
         g_exec.CloseOurs(StringFormat("floating %.2f reached -%.0f%% of %.2f",
                                       floating, InpBasketLossPercent, capital));
         g_last_bar_time = iTime(_Symbol, PERIOD_M1, 0);
         return;
      }
      if(target > 0.0 && floating >= target)
      {
         g_exec.CloseOurs(StringFormat("floating %.2f reached target %.2f", floating, target));
         g_last_bar_time = iTime(_Symbol, PERIOD_M1, 0);
         return;
      }
      return;
   }

   datetime bar = iTime(_Symbol, PERIOD_M1, 0);
   if(bar == 0 || bar == g_last_bar_time) return;
   g_last_bar_time = bar;

   g_broker.Refresh(false);

   string reason;
   if(!ExecutionReady(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   if(!PortfolioReady(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   if(!g_risk.CanTrade(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   if(InpDailyMoneyHalt && g_risk.DailyPnL() >= AccountMoney(InpDailyProfitTargetUSD))
   {
      if(!g_profit_pause_logged)
      {
         g_logger.Log("INFO", StringFormat(
            "Daily profit pause reached: %.2f USD. Waiting for the next day.",
            g_risk.DailyPnL()));
         g_profit_pause_logged = true;
      }
      return;
   }
   g_profit_pause_logged = false;
   if(!g_spread.IsSpreadOK(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   if(!g_spread.IsLiquidityOK(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   // Data freshness must be judged before ATR. A stale feed makes ATR read 0.0,
   // which otherwise looks like a volatility filter and hides the real cause.
   if(!g_monitor.DataFresh(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   double atr_pts = (g_broker.Point() > 0.0 ? g_trend.ATR_M1() / g_broker.Point() : 0.0);
   if(atr_pts <= 0.0 || atr_pts < InpMinATRPoints || atr_pts > InpMaxATRPoints)
   {
      LogDecision("SKIP", StringFormat(
         "M1 ATR %.1f points outside [%.0f, %.0f]", atr_pts, InpMinATRPoints, InpMaxATRPoints));
      return;
   }
   if(!TimeFilterOK(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   if(!g_news.CanTrade(reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   if(!g_monitor.BeforeTrade()) return;

   double m1_open = iOpen(_Symbol, PERIOD_M1, 1);
   double m1_close = iClose(_Symbol, PERIOD_M1, 1);
   if(m1_open <= 0.0 || m1_close <= 0.0 || m1_close == m1_open)
   {
      LogDecision("SKIP", "Basket waits: the last M1 candle has no direction");
      return;
   }
   bool candle_up = (m1_close > m1_open);
   ENUM_TREND average = g_trend.TrendM1();
   if(average == TREND_NEUTRAL || (average == TREND_UP) != candle_up)
   {
      LogDecision("SKIP", "Basket waits: the M1 candle does not agree with EMA 50/200");
      return;
   }
   bool want_buy = candle_up;
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double entry = want_buy ? ask : bid;
   double one = g_broker.ExpectedLoss(want_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL,
                                      InpBasketLot, entry, want_buy ? entry - 1.0 : entry + 1.0);
   double spread_px = (double)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) * g_broker.Point();
   double sl_dist = 0.0, tp_dist = 0.0, loss_money = 0.0, target_money = 0.0;
   if(!BasketDistances(AccountInfoDouble(ACCOUNT_BALANCE), one, spread_px,
                      sl_dist, tp_dist, loss_money, target_money, reason))
   {
      LogDecision("SKIP", reason);
      return;
   }
   double min_dist = (double)g_broker.StopsLevel() * g_broker.Point();
   if(min_dist > 0.0 && (sl_dist < min_dist || tp_dist < min_dist))
   {
      LogDecision("SKIP", "Basket stop or target is inside the broker stop level");
      return;
   }

   double margin = 0.0;
   ENUM_ORDER_TYPE margin_type = want_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   if(!OrderCalcMargin(margin_type, _Symbol, InpBasketLot, entry, margin) ||
      margin * InpBasketOrders > AccountInfoDouble(ACCOUNT_MARGIN_FREE))
   {
      LogDecision("SKIP", StringFormat(
         "Basket margin %.2f x %d does not fit free margin %.2f",
         margin, InpBasketOrders, AccountInfoDouble(ACCOUNT_MARGIN_FREE)));
      return;
   }

   double sl = NormalizePriceValue(want_buy ? entry - sl_dist : entry + sl_dist);
   double tp = NormalizePriceValue(want_buy ? entry + tp_dist : entry - tp_dist);
   g_logger.Log("INFO", StringFormat(
      "BASKET %s x%d lot %.2f. Loss limit %.2f (%.0f%% of balance) is %.5f price. Target %.2f is %.5f price, %.0f%% above the spread.",
      want_buy ? "BUY" : "SELL", InpBasketOrders, InpBasketLot, loss_money, InpBasketLossPercent,
      sl_dist, target_money, tp_dist, InpBasketProfitOverCost * 100.0));
   LogEntryAudit(want_buy, "BASKET");

   string cap_key = MakeGlobalKey("GSV2_BCAP", AccountInfoInteger(ACCOUNT_LOGIN), _Symbol, InpMagic);
   GlobalVariableSet(cap_key, AccountInfoDouble(ACCOUNT_BALANCE));
   g_exec.UseComment(InpComment);
   int opened = 0;
   for(int i = 0; i < InpBasketOrders; i++)
   {
      string exec_reason;
      if(!g_exec.OpenPosition(want_buy, InpBasketLot, sl, tp, exec_reason))
      {
         g_logger.Log("ERROR", StringFormat("Basket stopped after %d of %d orders", opened, InpBasketOrders));
         break;
      }
      opened++;
   }
   g_logger.Log("INFO", StringFormat("Basket opened %d of %d", opened, InpBasketOrders));
}

//+------------------------------------------------------------------+
//| OnTick                                                             |
//+------------------------------------------------------------------+
void OnTick()
{
   if(!g_trading_ready)
   {
      StartWhenServerReady();
      if(!g_trading_ready) return;
   }
   if(!g_fallback_restored)
   {
      RestoreFallbackBlock();
      g_fallback_restored = true;
   }
   g_monitor.OnNewTick();
   g_monitor.Check();
   g_risk.RefreshDailyState();
   double closed_net = 0.0;
   bool close_known = false;
   ulong closed_pos_id = 0;
   while(g_exec.OnPositionClosed(closed_net, close_known, closed_pos_id))
   {
      if(close_known)
         RecordClosedSetup(closed_pos_id, closed_net);
      g_risk.RefreshDailyState();
      g_risk.LogState();
      if(closed_net < 0.0 && InpFallbackCooldownMin > 0)
         g_fallback_block_until = TimeCurrent() + (datetime)InpFallbackCooldownMin * 60;
   }
   ulong pending_pid = 0;
   double pending_net = 0.0;
   while(g_exec.PopResolvedClose(pending_pid, pending_net))
   {
      RecordClosedSetup(pending_pid, pending_net);
   }
   if(InpBasketEnabled)
   {
      RunBasket();
      return;
   }
   g_exec.ManagePositions(InpBreakEvenEnabled, InpBERtriggerR, InpBEBufferPoints,
                          InpTrailingEnabled, InpTrailStartR, InpTrailStepR,
                          g_trend.ATR_M1());
   ulong failed_ticket = 0;
   uint  failed_retcode = 0;
   while(g_exec.TakeFailure(failed_ticket, failed_retcode))
      g_monitor.ReportTradeFailure(failed_ticket, failed_retcode);
   g_monitor.AuditTrades();

   g_exec.UseComment(InpComment);
   // DCA is intentionally disabled in this preservation build.

   if(InpDailyMoneyHalt && g_risk.DailyPnL() >= AccountMoney(InpDailyProfitTargetUSD))
   {
      if(!g_profit_pause_logged)
      {
         g_logger.Log("INFO", StringFormat(
            "Daily profit target reached: %.2f USD. Waiting for the next day.",
            g_risk.DailyPnL()));
         g_profit_pause_logged = true;
      }
      return;
   }
   g_profit_pause_logged = false;

   // One evaluation per new M1 bar to avoid duplicate entries
   datetime bar_time = iTime(_Symbol, PERIOD_M1, 0);
   if(bar_time == g_last_bar_time) return;
   g_last_bar_time = bar_time;

   g_broker.Refresh(false);
   g_trend.UpdateCache(bar_time);

   string reason;

   if(!ExecutionReady(reason)) { LogDecision("SKIP", reason); return; }
   if(!PortfolioReady(reason)) { LogDecision("SKIP", reason); return; }
   if(!g_risk.CanTrade(reason)) { LogDecision("SKIP", reason); return; }
   if(!g_spread.IsSpreadOK(reason)) { LogDecision("SKIP", reason); return; }
   if(!g_spread.IsLiquidityOK(reason)) { LogDecision("SKIP", reason); return; }
   // A stale feed makes ATR read 0.0; report the real cause before volatility.
   if(!g_monitor.DataFresh(reason)) { LogDecision("SKIP", reason); return; }
   double atr_pts = (g_broker.Point() > 0.0 ? g_trend.ATR_M1() / g_broker.Point() : 0.0);
   if(atr_pts <= 0.0 || atr_pts < InpMinATRPoints || atr_pts > InpMaxATRPoints)
   {
      LogDecision("SKIP", StringFormat(
         "M1 ATR %.1f points outside [%.0f, %.0f]", atr_pts, InpMinATRPoints, InpMaxATRPoints));
      return;
   }
   if(!TimeFilterOK(reason)) { LogDecision("SKIP", reason); return; }
   if(!g_news.CanTrade(reason)) { LogDecision("SKIP", reason); return; }

   g_logger.Log("INFO", StringFormat(
      "Higher frames: D1=%s H1=%s M45=%s M30=%s M5=%s",
      TrendText(g_trend.TrendD1()), TrendText(g_trend.TrendH1()),
      TrendText(g_trend.TrendM45()), TrendText(g_trend.TrendM30()),
      TrendText(g_trend.TrendM5())));
   if(g_exec.HasOpenPosition())
   {
      // A fresh setup must start after this position is closed.
      g_entry.Reset();
      return;
   }

   bool want_buy = false, scalp = false;
   string side_why;
   if(!ChooseEntry(want_buy, scalp, side_why))
   {
      if(g_entry.Active()) g_entry.Reset();
      LogDecision("SKIP", side_why);
      return;
   }
   g_logger.Log("INFO", side_why);

   // Setup: M5 liquidity sweep -> M1 BOS -> M1 retest -> M1 confirmation ->
   // M1 pullback bar -> entry. V6.02 initialized both engines but never called
   // them, so the documented sequence was dead code and a bare pullback check
   // could open an order.
   bool sweep_low = false, sweep_high = false;
   double sweep_level = 0.0;
   bool have_setup = false;
   if(InpLivermoreMode)
   {
      bool br_buy = false;
      double pivot = 0.0;
      if(g_liquidity.M1PivotBreakout(br_buy, pivot))
      {
         if(br_buy == want_buy)
         {
            g_entry.BeginSweep(br_buy, pivot, iTime(_Symbol, PERIOD_M1, 2));
            have_setup = true;
         }
      }
   }
   if(!have_setup && g_liquidity.DetectSweep(sweep_low, sweep_high, sweep_level))
   {
      // Opposing sweeps on the same bar are not a directional signal.
      if(sweep_low != sweep_high)
      {
         if(InpAllowCounterTrend || sweep_low == want_buy)
            g_entry.BeginSweep(sweep_low, sweep_level, iTime(_Symbol, PERIOD_M5, 1));
      }
   }
   else if(!have_setup && !InpSweepRequired)
   {
      // V6.06 loose profile: the prior M5 extreme is the level, the direction
      // comes from ChooseEntry. BOS, confirmation, pullback and every risk
      // guard still apply. The same level keeps an in-progress stage alive.
      double level = 0.0;
      bool have_level = false;
      if(InpFibEnabled)
         have_level = g_liquidity.FibLevel(want_buy, level, InpFibLookback);
      if(!have_level)
         have_level = g_liquidity.LevelForDirection(want_buy, level);
      if(have_level)
         g_entry.BeginSweep(want_buy, level, iTime(_Symbol, PERIOD_M5, 1));
   }
   if(g_entry.Expired(bar_time))
   {
      g_entry.Reset();
      LogDecision("SKIP", "Setup expired before M1 confirmation");
      return;
   }
   bool stage_ready = false;
   g_entry.Advance(bar_time, stage_ready);
   if(!g_entry.Active())
   {
      LogDecision("SKIP", InpSweepRequired
         ? "Waiting for an M5 liquidity sweep"
         : "Waiting for a usable M5 setup level");
      return;
   }
   if(g_entry.IsBuy() != want_buy)
   {
      g_entry.Reset();
      LogDecision("SKIP", "Sweep direction conflicts with aligned higher timeframes");
      return;
   }
   if(!stage_ready)
   {
      LogDecision("SKIP", g_entry.WaitingFor());
      return;
   }
   g_logger.Log("INFO", "M1 setup confirmed: BOS, retest and confirmation complete");

   double chase_price = want_buy ? SymbolInfoDouble(_Symbol, SYMBOL_BID)
                                 : SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   if(g_exec.SameSideIsChasing(want_buy, chase_price))
   {
      LogDecision("SKIP", "Price has not pulled back after the last exit");
      return;
   }
   double stop_dist = EntryStopDistance(want_buy);
   if(stop_dist <= 0.0)
   {
      LogDecision("SKIP", (g_last_stop_reason == ""
         ? "M1 ATR or stop distance is not ready"
         : g_last_stop_reason));
      return;
   }
   // V6.34: the M1 pullback wait is no longer welded to InpFastEntry. The A/B
   // logged 23,003 "Waiting for a one-minute pullback" skips against only
   // 42-49 entries, so the extra bar wait is now its own explicit switch.
   // The money guards and the sweep/BOS/retest chain are untouched.
   bool use_pullback = (!InpPullbackRequired || InpFastEntry);
   int pullback = (use_pullback ? 3 : MeasuredPullback(want_buy, stop_dist));
   if(pullback == 0)
   {
      LogDecision("SKIP", "Waiting for a one-minute pullback");
      return;
   }
   if(pullback == 1)
   {
      LogDecision("SKIP", "Pullback is too shallow");
      return;
   }
   if(pullback == 2)
   {
      LogDecision("SKIP", "Pullback is deeper than the stop");
      return;
   }
   g_exec.UseComment(scalp ? (InpComment + "S") : InpComment);
   if(!g_monitor.BeforeTrade()) return;
   LogEntryAudit(want_buy, scalp ? "SCALP" : "PLAN");
   bool order_sent = TryOpenMarket(want_buy, scalp ? "SCALP" : "PLAN");
   g_monitor.AfterOrder(order_sent, g_exec.LastRetcode(), g_exec.LastOpenedPosId());
   // The confirmed setup is consumed whether the order was sent or rejected;
   // a later bar must build a new sweep/BOS/retest/confirmation sequence.
   g_entry.Reset();
}
//+------------------------------------------------------------------+
