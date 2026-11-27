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
#property version   "2.07"
#property description "H1 trend + M5 liquidity sweep + M1 confirmation. Capital-protection first."

//--- Enums -----------------------------------------------------------
enum ENUM_TREND  { TREND_UP, TREND_DOWN, TREND_NEUTRAL };
enum ENUM_SIGNAL { SIGNAL_NONE, SIGNAL_BUY, SIGNAL_SELL };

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
input double  InpRiskPercent        = 0.5;      // Risk percent of equity per trade
input double  InpDailyLossLimitUSD  = 10.0;     // Daily loss limit in USD
input double  InpDailyProfitTargetUSD = 10.0;   // Closed profit that pauses entries until the next day
input int     InpMaxTradesPerDay    = 20;       // Maximum trades per day
input int     InpMaxConsecLosses    = 4;        // Stop after N consecutive losses
input double  InpMinRR              = 2.0;      // Minimum Risk:Reward ratio
input bool    InpFallbackEntry      = true;     // If no strict setup, open one protected order

input int     InpSwingLookback      = 20;       // M5 bars used to find liquidity pool
input int     InpEMAFast            = 50;       // EMA fast period
input int     InpEMASlow            = 200;      // EMA slow period
input int     InpATRPeriod          = 14;       // ATR period
input double  InpATRMultiplier      = 1.5;      // ATR multiplier for stop distance
input int     InpBOSLookback        = 10;       // M1 bars for Break of Structure
input int     InpRetestLookback     = 6;        // M1 bars for retest window
input double  InpRetestTolerancePts = 15;       // Retest tolerance in points
input double  InpConfirmBodyMin     = 0.25;     // Confirmation body as a fraction of the candle range

input double  InpMaxSpreadPoints    = 50;       // Max allowed spread in points
input int     InpMinTickVolume      = 30;       // Minimum M1 tick volume (liquidity)
input double  InpMinATRPoints       = 20;       // Minimum ATR in points (avoid dead market)
input double  InpMaxATRPoints       = 600;      // Maximum ATR in points (avoid chaos)

input bool    InpTradeWeekdaysOnly  = true;     // No weekend trading
input int     InpStartHour          = 7;        // Trading session start hour (broker time)
input int     InpEndHour            = 20;       // Trading session end hour (broker time)
input bool    InpNewsGuardEnabled   = true;     // Enable news blackout from CSV
input int     InpNewsBlackoutMin    = 30;       // Minutes before/after news event
input string  InpNewsFile           = "news_blackout.csv";

input bool    InpBreakEvenEnabled   = true;     // Move SL to break-even
input double  InpBERtriggerR        = 1.0;      // Trigger BE at N x initial R
input double  InpBEBufferPoints     = 10;       // BE buffer in points
input bool    InpTrailingEnabled    = true;     // Conditional trailing stop
input double  InpTrailStartR        = 1.5;      // Start trailing at N x initial R
input double  InpTrailStepR         = 0.5;      // Trail step in R multiples

input long    InpMagic              = 20261127; // Magic number
input string  InpComment            = "GSV2";    // Order comment
input string  InpLogFile            = "GOLD_SCALPER_V2.log";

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
      m_handle = FileOpen(filename, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
      if(m_handle == INVALID_HANDLE)
      {
         PrintFormat("[TradeLogger] Cannot open log file %s, err=%d", filename, GetLastError());
         m_active = false;
         return false;
      }
      m_active = true;
      Log("INFO", "=== GOLD SCALPER V2 started ===");
      return true;
   }

   void Log(string level, string message)
   {
      string line = StringFormat("[%s] [%s] %s", NowString(), level, message);
      Print(line);
      if(m_active) FileWrite(m_handle, line);
   }

   void Deinit()
   {
      if(m_active)
      {
         Log("INFO", "=== GOLD SCALPER V2 stopped ===");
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

   bool Init(string symbol, CTradeLogger *logger)
   {
      m_symbol = symbol;
      m_log = logger;
      return Refresh();
   }

   bool Refresh()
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
                       m_specs.volume_step > 0 && m_specs.point > 0);

      if(!m_specs.valid)
      {
         if(m_log != NULL) (*m_log).Log("ERROR", "Broker specs invalid - trading disabled");
         return false;
      }

      if(m_log != NULL)
         (*m_log).Log("INFO", StringFormat(
            "Broker: contract=%.2f tickSize=%.8f tickValue=%.6f tickValueLoss=%.6f volMin=%.4f volMax=%.4f volStep=%.4f stops=%d freeze=%d digits=%d",
            m_specs.contract_size, m_specs.tick_size, m_specs.tick_value,
            m_specs.tick_value_loss, m_specs.volume_min, m_specs.volume_max,
            m_specs.volume_step, m_specs.stops_level, m_specs.freeze_level, m_specs.digits));
      return true;
   }

   double Point()       const { return m_specs.point; }
   int    Digits()      const { return m_specs.digits; }
   int    StopsLevel()  const { return m_specs.stops_level; }
   int    FreezeLevel() const { return m_specs.freeze_level; }

   double NormalizeVolume(double vol) const
   {
      double steps = MathRound(vol / m_specs.volume_step);
      double v = steps * m_specs.volume_step;
      v = MathMax(m_specs.volume_min, MathMin(m_specs.volume_max, v));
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
      if(loss_min < 0.0)
      {
         reason = "OrderCalcProfit failed at minimum volume";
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

      double loss = ExpectedLoss(type, vol, entry, sl);
      if(loss < 0.0)
      {
         reason = "OrderCalcProfit failed at calculated volume";
         return false;
      }

      // Reduce one step at a time until within budget (never increase to recover)
      while(loss > risk_budget && vol > m_specs.volume_min)
      {
         vol = NormalizeVolume(vol - m_specs.volume_step);
         loss = ExpectedLoss(type, vol, entry, sl);
         if(loss < 0.0) { reason = "OrderCalcProfit failed in reduction loop"; return false; }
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
   datetime m_last_load;
   CTradeLogger *m_log;

   void Reload()
   {
      m_count = 0;
      if(!m_enabled) return;
      int h = FileOpen(m_filename, FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
      if(h == INVALID_HANDLE)
      {
         if(m_log != NULL)
            (*m_log).Log("WARN", StringFormat(
               "News file '%s' cannot be read, err=%d. No blackout until the file loads.",
               m_filename, GetLastError()));
         m_last_load = TimeCurrent();
         return;
      }

      while(!FileIsEnding(h))
      {
         string line = FileReadString(h);
         StringTrimLeft(line);
         StringTrimRight(line);
         if(line == "" || StringGetCharacter(line, 0) == '#') continue;
         datetime t = StringToTime(line);
         if(t > 0 && m_count < 200) m_events[m_count++] = t;
      }
      FileClose(h);
      m_last_load = TimeCurrent();
   }

public:
   void Init(bool enabled, int blackout_min, string filename, CTradeLogger *logger)
   {
      m_enabled = enabled;
      m_blackout_min = blackout_min;
      m_filename = filename;
      m_log = logger;
      m_count = 0;
      m_last_load = 0;
      Reload();
   }

   bool CanTrade(string &reason)
   {
      if(!m_enabled) return true;
      if(TimeCurrent() - m_last_load > 3600) Reload();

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
};

//+------------------------------------------------------------------+
//| MODULE: RiskEngine                                                 |
//+------------------------------------------------------------------+
class CRiskEngine
{
private:
   double m_risk_pct;
   double m_daily_loss_limit;
   int    m_max_trades;
   int    m_max_consec;
   long   m_magic;

   int    m_day_key;
   double m_daily_pnl;
   int    m_trades_today;
   int    m_consec_losses;
   bool   m_halted;
   string m_halt_reason;
   CTradeLogger *m_log;

public:
   void Init(double risk_pct, double daily_loss, int max_trades, int max_consec,
             long magic, CTradeLogger *logger)
   {
      m_risk_pct = risk_pct;
      m_daily_loss_limit = daily_loss;
      m_max_trades = max_trades;
      m_max_consec = max_consec;
      m_magic = magic;
      m_log = logger;
      m_day_key = 0;
      m_daily_pnl = 0.0;
      m_trades_today = 0;
      m_consec_losses = 0;
      m_halted = false;
      m_halt_reason = "";
   }

   void RefreshDailyState()
   {
      MqlDateTime now;
      TimeToStruct(TimeCurrent(), now);
      int key = now.year * 10000 + now.mon * 100 + now.day;
      if(m_day_key != key)
      {
         m_day_key = key;
         m_daily_pnl = 0.0;
         m_trades_today = 0;
         m_consec_losses = 0;
         m_halted = false;
         m_halt_reason = "";
         if(m_log != NULL) (*m_log).Log("INFO", "New trading day - risk counters reset");
      }

      MqlDateTime start;
      TimeToStruct(TimeCurrent(), start);
      start.hour = 0; start.min = 0; start.sec = 0;
      datetime day_start = StructToTime(start);

      if(!HistorySelect(day_start, TimeCurrent() + 60)) return;

      double pnl = 0.0;
      int    entries = 0;
      for(int i = 0; i < HistoryDealsTotal(); i++)
      {
         ulong ticket = HistoryDealGetTicket(i);
         if(ticket == 0) continue;
         if(HistoryDealGetInteger(ticket, DEAL_MAGIC) != m_magic) continue;

         long type = HistoryDealGetInteger(ticket, DEAL_TYPE);
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;

         long entry = HistoryDealGetInteger(ticket, DEAL_ENTRY);
         double net = HistoryDealGetDouble(ticket, DEAL_PROFIT)
                    + HistoryDealGetDouble(ticket, DEAL_SWAP)
                    + HistoryDealGetDouble(ticket, DEAL_COMMISSION);
         pnl += net;

         if(entry == DEAL_ENTRY_IN) entries++;
      }

      int consec = 0;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = HistoryDealGetTicket(i);
         if(ticket == 0) continue;
         if(HistoryDealGetInteger(ticket, DEAL_MAGIC) != m_magic) continue;

         long type = HistoryDealGetInteger(ticket, DEAL_TYPE);
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;

         long entry = HistoryDealGetInteger(ticket, DEAL_ENTRY);
         if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
            continue;

         double net = HistoryDealGetDouble(ticket, DEAL_PROFIT)
                    + HistoryDealGetDouble(ticket, DEAL_SWAP)
                    + HistoryDealGetDouble(ticket, DEAL_COMMISSION);
         if(net < 0.0) consec++;
         else break;
      }

      m_daily_pnl = pnl;
      m_trades_today = entries;
      m_consec_losses = consec;

      if(m_daily_pnl <= -m_daily_loss_limit && !m_halted)
      {
         m_halted = true;
         m_halt_reason = StringFormat("Daily loss limit hit: %.2f USD", m_daily_pnl);
         if(m_log != NULL) (*m_log).Log("WARN", m_halt_reason);
      }
      if(m_trades_today >= m_max_trades && !m_halted)
      {
         m_halted = true;
         m_halt_reason = "Max trades per day reached";
      }
      if(m_consec_losses >= m_max_consec && !m_halted)
      {
         m_halted = true;
         m_halt_reason = "Max consecutive losses reached";
      }
   }

   bool CanTrade(string &reason)
   {
      if(m_halted) { reason = m_halt_reason; return false; }
      return true;
   }

   double GetRiskBudget()
   {
      return AccountInfoDouble(ACCOUNT_EQUITY) * (m_risk_pct / 100.0);
   }

   double GetDailyLossLimit() const { return m_daily_loss_limit; }
   double DailyPnL() const { return m_daily_pnl; }

   void LogState()
   {
      if(m_log == NULL) return;
      (*m_log).Log("INFO", StringFormat(
         "Risk state: dailyPnL=%.2f trades=%d consecLosses=%d halted=%s",
         m_daily_pnl, m_trades_today, m_consec_losses, (m_halted ? "YES" : "NO")));
   }
};

//+------------------------------------------------------------------+
//| MODULE: TrendEngine                                                |
//+------------------------------------------------------------------+
class CTrendEngine
{
private:
   int m_ema_fast_h1, m_ema_slow_h1;
   int m_ema_fast_m5, m_ema_slow_m5;
   int m_atr_m5, m_atr_m1;

   double BufferValue(int handle, int shift)
   {
      double b[1];
      if(CopyBuffer(handle, 0, shift, 1, b) != 1) return 0.0;
      return b[0];
   }

public:
   CTrendEngine() : m_ema_fast_h1(INVALID_HANDLE), m_ema_slow_h1(INVALID_HANDLE),
                    m_ema_fast_m5(INVALID_HANDLE), m_ema_slow_m5(INVALID_HANDLE),
                    m_atr_m5(INVALID_HANDLE), m_atr_m1(INVALID_HANDLE) {}

   bool Init(int fast, int slow, int atr_period)
   {
      m_ema_fast_h1 = iMA(_Symbol, PERIOD_H1, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_h1 = iMA(_Symbol, PERIOD_H1, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_fast_m5 = iMA(_Symbol, PERIOD_M5, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_m5 = iMA(_Symbol, PERIOD_M5, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_atr_m5 = iATR(_Symbol, PERIOD_M5, atr_period);
      m_atr_m1 = iATR(_Symbol, PERIOD_M1, atr_period);

      if(m_ema_fast_h1 == INVALID_HANDLE || m_ema_slow_h1 == INVALID_HANDLE ||
         m_ema_fast_m5 == INVALID_HANDLE || m_ema_slow_m5 == INVALID_HANDLE ||
         m_atr_m5 == INVALID_HANDLE || m_atr_m1 == INVALID_HANDLE)
         return false;
      return true;
   }

   void Deinit()
   {
      if(m_ema_fast_h1 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_h1);
      if(m_ema_slow_h1 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_h1);
      if(m_ema_fast_m5 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_m5);
      if(m_ema_slow_m5 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_m5);
      if(m_atr_m5 != INVALID_HANDLE) IndicatorRelease(m_atr_m5);
      if(m_atr_m1 != INVALID_HANDLE) IndicatorRelease(m_atr_m1);
   }

   ENUM_TREND TrendH1()
   {
      double f = BufferValue(m_ema_fast_h1, 1);
      double s = BufferValue(m_ema_slow_h1, 1);
      if(f <= 0.0 || s <= 0.0) return TREND_NEUTRAL;
      if(f > s) return TREND_UP;
      if(f < s) return TREND_DOWN;
      return TREND_NEUTRAL;
   }

   ENUM_TREND TrendM5()
   {
      double f = BufferValue(m_ema_fast_m5, 1);
      double s = BufferValue(m_ema_slow_m5, 1);
      if(f <= 0.0 || s <= 0.0) return TREND_NEUTRAL;
      if(f > s) return TREND_UP;
      if(f < s) return TREND_DOWN;
      return TREND_NEUTRAL;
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
      if(m_body_min < 0.0) m_body_min = 0.0;
      if(m_body_min > 1.0) m_body_min = 1.0;
      Reset();
   }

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
         if(!CheckBOS(m_buy)) return false;
         m_stage = 2;
         m_mark_time = bar_time;
         return true;
      }
      if(m_stage == 2)
      {
         if(!RetestOnLastBar(m_buy, m_level)) return false;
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

   string RiskKey(ulong ticket) const
   {
      return StringFormat("GSV2_R_%I64d_%I64u", m_magic, ticket);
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
      m_trade.SetExpertMagicNumber(magic);
      m_trade.SetDeviationInPoints(30);
      m_trade.SetTypeFillingBySymbol(m_symbol);
   }

   // Reload the entry R saved for the open position. Drop keys left by closed tickets.
   void RestorePersistedRisk()
   {
      ulong live = 0;
      if(SelectOurPosition())
         live = (ulong)PositionGetInteger(POSITION_TICKET);

      string prefix = StringFormat("GSV2_R_%I64d_", m_magic);
      for(int i = GlobalVariablesTotal() - 1; i >= 0; i--)
      {
         string name = GlobalVariableName(i);
         if(StringFind(name, prefix) != 0) continue;
         if(live == 0 || name != RiskKey(live))
            GlobalVariableDel(name);
      }

      m_active_ticket = 0;
      m_active_r = 0.0;
      m_has_active = false;
      m_logged_missing_r = false;
      if(live == 0) return;

      double r = LoadRiskDistance(live);
      if(r <= 0.0)
      {
         if(m_log != NULL)
            (*m_log).Log("WARN", StringFormat(
               "No stored initial R for position %I64u. Break-even uses current SL distance.", live));
         return;
      }
      m_active_ticket = live;
      m_active_r = r;
      m_has_active = true;
      if(m_log != NULL)
         (*m_log).Log("INFO", StringFormat("Restored initial R=%.5f for position %I64u", r, live));
   }

   bool HasOpenPosition()
   {
      return SelectOurPosition();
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
         if(m_log != NULL) (*m_log).Log("ERROR", reason);
         return false;
      }

      // Verify order state after sending
      ulong deal = m_trade.ResultDeal();
      if(deal == 0)
      {
         reason = "Order accepted but no deal ticket returned";
         if(m_log != NULL) (*m_log).Log("ERROR", reason);
         return false;
      }

      ulong position_id = 0;
      if(HistoryDealSelect(deal))
         position_id = (ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID);
      if(position_id == 0 && SelectOurPosition())
         position_id = (ulong)PositionGetInteger(POSITION_TICKET);

      double fill = m_trade.ResultPrice();
      if(fill <= 0.0)
         fill = is_buy ? SymbolInfoDouble(m_symbol, SYMBOL_ASK)
                       : SymbolInfoDouble(m_symbol, SYMBOL_BID);
      m_active_ticket = position_id;
      m_active_r = MathAbs(fill - sl);
      m_has_active = (position_id != 0 && m_active_r > 0.0);
      SaveRiskDistance(position_id, m_active_r);

      reason = StringFormat("OPEN %s vol=%.4f sl=%s tp=%s deal=%I64u",
                            (is_buy ? "BUY" : "SELL"), volume,
                            DoubleToString(sl, (*m_broker).Digits()),
                            DoubleToString(tp, (*m_broker).Digits()), deal);
      if(m_log != NULL) (*m_log).Log("TRADE", reason);
      return true;
   }

   void ManagePositions(bool use_be, double be_trigger_r, double be_buffer_points,
                        bool use_trail, double trail_start_r, double trail_step_r)
   {
      ulong ticket = 0;
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong t = PositionGetTicket(i);
         if(t == 0) continue;
         if(!PositionSelectByTicket(t)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;
         ticket = t;
         break;
      }
      if(ticket == 0) return;

      long type = PositionGetInteger(POSITION_TYPE);
      bool is_buy = (type == POSITION_TYPE_BUY);
      double open = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl = PositionGetDouble(POSITION_SL);
      double tp = PositionGetDouble(POSITION_TP);

      double r = 0.0;
      if(m_has_active && m_active_ticket == ticket && m_active_r > 0.0)
         r = m_active_r;
      if(r <= 0.0) r = LoadRiskDistance(ticket);
      if(r <= 0.0)
      {
         r = MathAbs(open - sl);
         if(!m_logged_missing_r && m_log != NULL)
         {
            (*m_log).Log("WARN", StringFormat(
               "Initial R missing for position %I64u. Using current SL distance %.5f", ticket, r));
            m_logged_missing_r = true;
         }
      }
      else
      {
         m_active_ticket = ticket;
         m_active_r = r;
         m_has_active = true;
      }
      if(r <= 0.0) return;

      double bid = SymbolInfoDouble(m_symbol, SYMBOL_BID);
      double ask = SymbolInfoDouble(m_symbol, SYMBOL_ASK);
      double current = is_buy ? bid : ask;
      double profit_dist = is_buy ? (current - open) : (open - current);
      double point = (*m_broker).Point();
      double new_sl = sl;
      bool modify = false;

      // Break-even (never move backwards)
      if(use_be && profit_dist >= r * be_trigger_r)
      {
         double be = is_buy ? NormalizePriceValue(open + be_buffer_points * point)
                            : NormalizePriceValue(open - be_buffer_points * point);
         if(is_buy && (sl == 0.0 || be > sl)) { new_sl = be; modify = true; }
         if(!is_buy && (sl == 0.0 || be < sl)) { new_sl = be; modify = true; }
      }

      // Conditional trailing (only forward, only after threshold)
      if(use_trail && profit_dist >= r * trail_start_r)
      {
         double trail = is_buy ? NormalizePriceValue(current - r * trail_step_r)
                               : NormalizePriceValue(current + r * trail_step_r);
         if(is_buy && trail > new_sl + point) { new_sl = trail; modify = true; }
         if(!is_buy && (new_sl == 0.0 || trail < new_sl - point)) { new_sl = trail; modify = true; }
      }

      if(!modify) return;

      // Freeze level check
      double freeze_dist = (double)(*m_broker).FreezeLevel() * point;
      if(freeze_dist > 0.0 && MathAbs(current - new_sl) < freeze_dist)
         return;

      if(m_trade.PositionModify(ticket, m_symbol, new_sl, tp))
      {
         if(m_log != NULL)
            (*m_log).Log("INFO", StringFormat("SL modified ticket=%I64u newSL=%s",
                       ticket, DoubleToString(new_sl, (*m_broker).Digits())));
      }
      else
      {
         if(m_log != NULL)
            (*m_log).Log("ERROR", StringFormat("SL modify failed ticket=%I64u retcode=%d",
                       ticket, m_trade.ResultRetcode()));
      }
   }

   void OnPositionClosed()
   {
      if(m_has_active && !SelectOurPosition())
      {
         if(m_log != NULL)
            (*m_log).Log("INFO", StringFormat("Position %I64u closed", m_active_ticket));
         DeleteRiskDistance(m_active_ticket);
         m_has_active = false;
         m_active_ticket = 0;
         m_active_r = 0.0;
         m_logged_missing_r = false;
      }
   }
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
datetime         g_last_bar_time = 0;
double           g_start_balance = 0.0;
bool             g_profit_pause_logged = false;

bool TimeFilterOK(string &reason)
{
   MqlDateTime t;
   TimeToStruct(TimeCurrent(), t);
   if(InpTradeWeekdaysOnly && (t.day_of_week == 0 || t.day_of_week == 6))
   {
      reason = "Weekend - no trading";
      return false;
   }
   if(t.hour < InpStartHour || t.hour >= InpEndHour)
   {
      reason = "Outside trading session";
      return false;
   }
   return true;
}

bool FallbackIsBuy()
{
   ENUM_TREND h1 = g_trend.TrendH1();
   if(h1 == TREND_UP) return true;
   if(h1 == TREND_DOWN) return false;
   ENUM_TREND m5 = g_trend.TrendM5();
   if(m5 == TREND_UP) return true;
   if(m5 == TREND_DOWN) return false;

   MqlRates r[];
   ArraySetAsSeries(r, true);
   if(CopyRates(_Symbol, PERIOD_M1, 1, 1, r) == 1 && r[0].close < r[0].open)
      return false;
   return true;
}

// Keep the 1.5x ATR stop. Cap it at the daily loss limit. Do not squeeze it down to the 0.5% budget.
bool PlanStopDistance(double atr_dist, double min_dist, double loss_per_price,
                      double daily_limit, double &out_dist)
{
   if(loss_per_price <= 0.0 || daily_limit <= 0.0) return false;
   double dist = (atr_dist > min_dist ? atr_dist : min_dist);
   if(dist * loss_per_price <= daily_limit)
   {
      out_dist = dist;
      return true;
   }
   double capped = daily_limit / loss_per_price;
   if(capped < min_dist) return false;
   if(atr_dist > 0.0 && capped + 0.00000001 < atr_dist * 0.5) return false;
   out_dist = capped;
   return true;
}

bool TryOpenMarket(bool want_buy, string tag)
{
   double atr_m1 = g_trend.ATR_M1();
   if(atr_m1 <= 0.0)
   {
      g_logger.Log("SKIP", "M1 ATR is not ready");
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
   double unit_sl = NormalizePriceValue(want_buy ? entry - 1.0 : entry + 1.0);
   double loss_per_price = g_broker.ExpectedLoss(type, vol_min, entry, unit_sl);
   string reason;
   double sl_dist = 0.0;
   if(!PlanStopDistance(atr_dist, min_dist, loss_per_price, g_risk.GetDailyLossLimit(), sl_dist))
   {
      g_logger.Log("SKIP", "ATR stop does not fit inside the daily loss limit");
      return false;
   }

   double sl = NormalizePriceValue(want_buy ? entry - sl_dist : entry + sl_dist);
   double tp = NormalizePriceValue(want_buy ? entry + sl_dist * InpMinRR
                                            : entry - sl_dist * InpMinRR);
   if(!g_broker.ValidateStops(entry, sl, tp, want_buy, reason))
   {
      g_logger.Log("SKIP", reason);
      return false;
   }

   double budget = g_risk.GetRiskBudget();
   double volume = 0.0, loss = 0.0;
   if(!g_broker.CalculateVolume(type, entry, sl, budget, volume, loss, reason))
   {
      loss = g_broker.ExpectedLoss(type, vol_min, entry, sl);
      if(loss < 0.0 || loss > g_risk.GetDailyLossLimit())
      {
         g_logger.Log("SKIP", reason);
         return false;
      }
      volume = vol_min;
      g_logger.Log("WARN", StringFormat(
         "%s keeps the ATR stop. Min lot loss %.4f exceeds risk budget %.4f.",
         tag, loss, budget));
   }

   g_logger.Log("INFO", StringFormat(
      "%s %s | entry=%.2f sl=%.2f tp=%.2f vol=%.4f plannedLoss=%.4f budget=%.4f",
      tag, (want_buy ? "BUY" : "SELL"), entry, sl, tp, volume, loss, budget));
   string exec_reason;
   if(!g_exec.OpenPosition(want_buy, volume, sl, tp, exec_reason))
      return false;
   g_risk.LogState();
   return true;
}

//+------------------------------------------------------------------+
//| OnInit                                                             |
//+------------------------------------------------------------------+
int OnInit()
{
   if(!g_logger.Init(InpLogFile))
      Print("WARNING: logging to file unavailable, Expert log only");

   if(!g_broker.Init(_Symbol, &g_logger))
   {
      g_logger.Log("FATAL", "BrokerEngine initialization failed");
      return INIT_FAILED;
   }

   if(InpRiskPercent <= 0.0 || InpDailyLossLimitUSD <= 0.0 ||
      InpDailyProfitTargetUSD <= 0.0 ||
      InpMaxTradesPerDay < 1 || InpMinRR < 1.0)
   {
      g_logger.Log("FATAL", "Invalid input parameters");
      return INIT_PARAMETERS_INCORRECT;
   }

   g_spread.Init(InpMaxSpreadPoints, InpMinTickVolume);
   g_news.Init(InpNewsGuardEnabled, InpNewsBlackoutMin, InpNewsFile, &g_logger);
   g_risk.Init(InpRiskPercent, InpDailyLossLimitUSD, InpMaxTradesPerDay,
               InpMaxConsecLosses, InpMagic, &g_logger);
   g_exec.Init(_Symbol, InpMagic, InpComment, &g_logger, &g_broker);

   if(!g_trend.Init(InpEMAFast, InpEMASlow, InpATRPeriod))
   {
      g_logger.Log("FATAL", "TrendEngine initialization failed");
      return INIT_FAILED;
   }

   g_liquidity.Init(InpSwingLookback, g_broker.Point());
   g_entry.Init(InpBOSLookback, InpRetestLookback, InpRetestTolerancePts,
                g_broker.Point(), InpConfirmBodyMin);

   g_exec.RestorePersistedRisk();
   g_start_balance = AccountInfoDouble(ACCOUNT_BALANCE);
   g_logger.Log("INFO", StringFormat(
      "EA initialized. Pause when today's closed profit reaches %.2f USD.", InpDailyProfitTargetUSD));
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
//| OnDeinit                                                           |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   double made = AccountInfoDouble(ACCOUNT_BALANCE) - g_start_balance;
   g_logger.Log("INFO", StringFormat(
      "EA stopped. Closed profit %.2f USD, target %.2f USD, reason=%d",
      made, InpDailyProfitTargetUSD, reason));
   g_trend.Deinit();
   g_logger.Deinit();
}

//+------------------------------------------------------------------+
//| OnTick                                                             |
//+------------------------------------------------------------------+
void OnTick()
{
   g_risk.RefreshDailyState();
   g_exec.OnPositionClosed();
   g_exec.ManagePositions(InpBreakEvenEnabled, InpBERtriggerR, InpBEBufferPoints,
                          InpTrailingEnabled, InpTrailStartR, InpTrailStepR);

   if(g_exec.HasOpenPosition()) return;

   if(g_risk.DailyPnL() >= InpDailyProfitTargetUSD)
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

   string reason;

   if(!g_risk.CanTrade(reason)) { g_logger.Log("SKIP", reason); return; }
   if(!g_spread.IsSpreadOK(reason)) { g_logger.Log("SKIP", reason); return; }
   if(!g_spread.IsLiquidityOK(reason)) { g_logger.Log("SKIP", reason); return; }
   if(!TimeFilterOK(reason)) { g_logger.Log("SKIP", reason); return; }
   if(!g_news.CanTrade(reason)) { g_logger.Log("SKIP", reason); return; }

   ENUM_TREND h1 = g_trend.TrendH1();
   ENUM_TREND m5 = g_trend.TrendM5();
   if(h1 == TREND_NEUTRAL || m5 == TREND_NEUTRAL ||
      (h1 == TREND_UP && m5 == TREND_DOWN) ||
      (h1 == TREND_DOWN && m5 == TREND_UP))
   {
      if(g_entry.Active()) g_entry.Reset();
      if(InpFallbackEntry)
      {
         bool want_buy = FallbackIsBuy();
         g_logger.Log("INFO", "Strict setup not ready. Fallback entry.");
         TryOpenMarket(want_buy, "FALLBACK");
         return;
      }
      g_logger.Log("SKIP", "Multi-timeframe trend conflict or neutral");
      return;
   }

   double atr_m5 = g_trend.ATR_M5();
   double atr_pts = atr_m5 / g_broker.Point();
   if(atr_pts < InpMinATRPoints || atr_pts > InpMaxATRPoints)
   {
      g_logger.Log("SKIP", StringFormat("ATR %.1f points outside allowed range", atr_pts));
      return;
   }

   bool sweep_low = false, sweep_high = false;
   double level = 0.0;
   bool have_sweep = g_liquidity.DetectSweep(sweep_low, sweep_high, level);
   bool sweep_buy = (h1 == TREND_UP && m5 == TREND_UP && sweep_low);
   bool sweep_sell = (h1 == TREND_DOWN && m5 == TREND_DOWN && sweep_high);
   bool trend_buy = (h1 == TREND_UP && m5 == TREND_UP);
   datetime closed = iTime(_Symbol, PERIOD_M1, 1);

   if(g_entry.Active() && g_entry.Expired(closed))
   {
      g_entry.Reset();
      g_logger.Log("SKIP", "Setup expired before confirmation");
   }
   if(g_entry.Active() && g_entry.IsBuy() != trend_buy)
   {
      g_entry.Reset();
      g_logger.Log("SKIP", "Setup cancelled, trend flipped");
   }
   if(sweep_buy || sweep_sell)
      g_entry.BeginSweep(sweep_buy, level, closed);
   else if(!g_entry.Active())
   {
      if(InpFallbackEntry)
      {
         bool want_buy = FallbackIsBuy();
         g_logger.Log("INFO", "No sweep in trend direction. Fallback entry.");
         TryOpenMarket(want_buy, "FALLBACK");
         return;
      }
      if(!have_sweep)
         g_logger.Log("SKIP", "No M5 liquidity sweep detected");
      else
         g_logger.Log("SKIP", "Sweep direction conflicts with trend");
      return;
   }

   bool ready = false;
   bool advanced = g_entry.Advance(closed, ready);
   if(!ready)
   {
      if(advanced)
         g_logger.Log("INFO", StringFormat("Setup advanced, now waiting: %s", g_entry.WaitingFor()));
      else
         g_logger.Log("SKIP", g_entry.WaitingFor());
      return;
   }

   bool want_buy = g_entry.IsBuy();
   g_entry.Reset();
   TryOpenMarket(want_buy, "Signal:");
}
//+------------------------------------------------------------------+
