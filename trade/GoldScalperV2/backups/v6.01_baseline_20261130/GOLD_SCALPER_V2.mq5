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
#property version   "6.01"
#property description "V6.01 preservation patch: strict entries, hard risk budget, daily/weekly/equity protection."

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
input double  InpRiskPercent        = 0.25;      // Risk percent of equity per trade
input bool    InpDailyMoneyHalt     = true;     // Required: pause entries at daily profit/loss threshold
input double  InpDailyLossLimitUSD  = 1.0;      // Daily realized + floating loss limit in account currency
input double  InpDailyProfitTargetUSD = 2.0;    // Daily realized + floating profit pause
input double  InpWeeklyLossLimitUSD = 3.0;      // Weekly realized + floating loss limit
input double  InpMaxDrawdownPercent = 8.0;      // Peak-equity drawdown lock; persisted per account/magic
input int     InpMaxTradesPerDay    = 5;        // Required positive daily entry cap
input int     InpMaxConsecLosses    = 3;        // Required positive consecutive-loss halt
input double  InpMinRR              = 2.0;      // Minimum Risk:Reward ratio
input bool    InpFallbackEntry      = false;    // Must remain false; unsafe fallback is rejected at init
input double  InpMaxLossPerTradeUSD = 0.25;     // Maximum loss of one minimum-lot order
input double  InpMaxStopPercent     = 10.0;     // Maximum stop distance as a percent of the entry price
input bool    InpDcaEnabled         = false;    // Must remain false; DCA is disabled in this build
input int     InpDcaMaxAdds         = 0;        // Retained for .set compatibility; DCA is disabled
input double  InpDcaStepAtr         = 0.5;      // ATR multiple between adds
input int     InpFallbackCooldownMin = 0;       // Minutes to wait after a losing close. 0 keeps trading.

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
input double  InpTrailStartR        = 1.0;      // Start trailing at N x initial R
input double  InpTrailStepR         = 0.5;      // Trail step in R multiples

input long    InpMagic              = 2026112702; // Magic number. New value starts a fresh demo day.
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
      Log("INFO", "=== GOLD SCALPER V6 started ===");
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
                       m_specs.volume_step > 0 && m_specs.point > 0);

      if(!m_specs.valid)
      {
         if(announce && m_log != NULL)
            (*m_log).Log("ERROR", "Broker specs invalid - trading disabled");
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
   string m_halt_reason;
   double m_peak_equity;
   string m_peak_key;
   CTradeLogger *m_log;

   double DealNet(ulong ticket)
   {
      return HistoryDealGetDouble(ticket, DEAL_PROFIT)
           + HistoryDealGetDouble(ticket, DEAL_SWAP)
           + HistoryDealGetDouble(ticket, DEAL_COMMISSION);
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
      m_halt_reason = "";
      m_peak_equity = AccountInfoDouble(ACCOUNT_EQUITY);
      m_peak_key = StringFormat("GSV2_PEAK_%I64d_%I64d",
                                 AccountInfoInteger(ACCOUNT_LOGIN), m_magic);
      if(GlobalVariableCheck(m_peak_key))
         m_peak_equity = MathMax(m_peak_equity, GlobalVariableGet(m_peak_key));
      else
         GlobalVariableSet(m_peak_key, m_peak_equity);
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
         m_halted = true;
         m_halt_reason = "Cannot select account history - risk state unavailable";
         return;
      }

      double week_realized = 0.0;
      double day_realized = 0.0;
      int entries = 0;
      for(int i = 0; i < HistoryDealsTotal(); i++)
      {
         ulong ticket = HistoryDealGetTicket(i);
         if(ticket == 0) continue;
         if(HistoryDealGetInteger(ticket, DEAL_MAGIC) != m_magic) continue;
         if(HistoryDealGetString(ticket, DEAL_SYMBOL) != m_symbol) continue;
         long type = HistoryDealGetInteger(ticket, DEAL_TYPE);
         if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL) continue;

         double net = DealNet(ticket);
         week_realized += net;
         datetime deal_time = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
         if(deal_time >= day_start)
         {
            day_realized += net;
            if(HistoryDealGetInteger(ticket, DEAL_ENTRY) == DEAL_ENTRY_IN) entries++;
         }
      }

      int consec = 0;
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
         double net = DealNet(ticket);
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
   int m_ema_fast_d1, m_ema_slow_d1;
   int m_atr_m5, m_atr_m1;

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
                    m_ema_fast_d1(INVALID_HANDLE), m_ema_slow_d1(INVALID_HANDLE),
                    m_atr_m5(INVALID_HANDLE), m_atr_m1(INVALID_HANDLE) {}

   bool Init(int fast, int slow, int atr_period)
   {
      m_ema_fast_h1 = iMA(_Symbol, PERIOD_H1, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_h1 = iMA(_Symbol, PERIOD_H1, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_fast_m30 = iMA(_Symbol, PERIOD_M30, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_m30 = iMA(_Symbol, PERIOD_M30, slow, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_fast_m5 = iMA(_Symbol, PERIOD_M5, fast, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_m5 = iMA(_Symbol, PERIOD_M5, slow, 0, MODE_EMA, PRICE_CLOSE);
      // Daily EMA 200 needs about a year of bars. This terminal has about four months,
      // so the day chart uses 20 and 50.
      m_ema_fast_d1 = iMA(_Symbol, PERIOD_D1, 20, 0, MODE_EMA, PRICE_CLOSE);
      m_ema_slow_d1 = iMA(_Symbol, PERIOD_D1, 50, 0, MODE_EMA, PRICE_CLOSE);
      m_atr_m5 = iATR(_Symbol, PERIOD_M5, atr_period);
      m_atr_m1 = iATR(_Symbol, PERIOD_M1, atr_period);

      if(m_ema_fast_h1 == INVALID_HANDLE || m_ema_slow_h1 == INVALID_HANDLE ||
         m_ema_fast_m30 == INVALID_HANDLE || m_ema_slow_m30 == INVALID_HANDLE ||
         m_ema_fast_m5 == INVALID_HANDLE || m_ema_slow_m5 == INVALID_HANDLE ||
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
      if(m_ema_fast_d1 != INVALID_HANDLE) IndicatorRelease(m_ema_fast_d1);
      if(m_ema_slow_d1 != INVALID_HANDLE) IndicatorRelease(m_ema_slow_d1);
      if(m_atr_m5 != INVALID_HANDLE) IndicatorRelease(m_atr_m5);
      if(m_atr_m1 != INVALID_HANDLE) IndicatorRelease(m_atr_m1);
      m_ema_fast_h1 = INVALID_HANDLE; m_ema_slow_h1 = INVALID_HANDLE;
      m_ema_fast_m30 = INVALID_HANDLE; m_ema_slow_m30 = INVALID_HANDLE;
      m_ema_fast_m5 = INVALID_HANDLE; m_ema_slow_m5 = INVALID_HANDLE;
      m_ema_fast_d1 = INVALID_HANDLE; m_ema_slow_d1 = INVALID_HANDLE;
      m_atr_m5 = INVALID_HANDLE; m_atr_m1 = INVALID_HANDLE;
   }

   ENUM_TREND TrendH1()
   {
      return TrendFromEma(BufferValue(m_ema_fast_h1, 1), BufferValue(m_ema_slow_h1, 1));
   }

   ENUM_TREND TrendM30()
   {
      return TrendFromEma(BufferValue(m_ema_fast_m30, 1), BufferValue(m_ema_slow_m30, 1));
   }

   ENUM_TREND TrendM5()
   {
      return TrendFromEma(BufferValue(m_ema_fast_m5, 1), BufferValue(m_ema_slow_m5, 1));
   }

   ENUM_TREND TrendD1()
   {
      return TrendFromEma(BufferValue(m_ema_fast_d1, 1), BufferValue(m_ema_slow_d1, 1));
   }

   // MetaTrader has no 45-minute chart. Three completed 15-minute bars make one 45-minute bar.
   ENUM_TREND TrendM45()
   {
      MqlRates rates[];
      ArraySetAsSeries(rates, true);
      int copied = CopyRates(_Symbol, PERIOD_M15, 1, 240, rates);
      if(copied < 180) return TREND_NEUTRAL;

      double closes[];
      ArrayResize(closes, 80);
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
         if(count >= 3 && n < 80)
            closes[n++] = bucket_close;
         bucket = next;
         count = 1;
         bucket_close = rates[i].close;
      }
      if(count >= 3 && n < 80)
         closes[n++] = bucket_close;
      ArrayResize(closes, n);
      if(n < 50) return TREND_NEUTRAL;
      return TrendFromEma(EmaLast(closes, 20), EmaLast(closes, 50));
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
   int    m_seen_n;
   bool   m_seen_ready;
   double m_last_exit_price;
   bool   m_last_exit_buy;
   bool   m_has_last_exit;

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
      m_seen_n = 0;
      m_seen_ready = false;
      m_last_exit_price = 0.0;
      m_last_exit_buy = false;
      m_has_last_exit = false;
      m_trade.SetExpertMagicNumber(magic);
      m_trade.SetDeviationInPoints(30);
      m_trade.SetTypeFillingBySymbol(m_symbol);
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
         int n = ArraySize(live);
         ArrayResize(live, n + 1);
         live[n] = ticket;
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

   double LossCapDistance(bool is_buy, double open)
   {
      if(InpMaxLossPerTradeUSD <= 0.0 || open <= 0.0) return 0.0;
      double vol = SymbolInfoDouble(m_symbol, SYMBOL_VOLUME_MIN);
      double probe = is_buy ? open - 1.0 : open + 1.0;
      ENUM_ORDER_TYPE type = is_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
      double loss = (*m_broker).ExpectedLoss(type, vol, open, probe);
      if(loss <= 0.0) return 0.0;
      return InpMaxLossPerTradeUSD / loss;
   }

   void ManagePositions(bool use_be, double be_trigger_r, double be_buffer_points,
                        bool use_trail, double trail_start_r, double trail_step_r)
   {
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
         if(PositionGetString(POSITION_SYMBOL) != m_symbol) continue;
         if(PositionGetInteger(POSITION_MAGIC) != m_magic) continue;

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
         if(r <= 0.0) continue;

         double bid = SymbolInfoDouble(m_symbol, SYMBOL_BID);
         double ask = SymbolInfoDouble(m_symbol, SYMBOL_ASK);
         double current = is_buy ? bid : ask;
         double profit_dist = is_buy ? (current - open) : (open - current);
         double point = (*m_broker).Point();
         double new_sl = sl;
         bool modify = false;

         double cap = LossCapDistance(is_buy, open);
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
                  continue;
               }
               new_sl = tight;
               modify = true;
               SaveRiskDistance(ticket, cap);
               m_active_ticket = ticket;
               m_active_r = cap;
               m_has_active = true;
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
            if(is_buy && (sl == 0.0 || be > sl)) { new_sl = be; modify = true; }
            if(!is_buy && (sl == 0.0 || be < sl)) { new_sl = be; modify = true; }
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
               if(m_log != NULL)
                  (*m_log).Log("INFO", StringFormat(
                     "Move stalled. Stop tightened ticket=%I64u", ticket));
            }
         }

         if(!modify) continue;

         double freeze_dist = (double)(*m_broker).FreezeLevel() * point;
         if(freeze_dist > 0.0 && MathAbs(current - new_sl) < freeze_dist)
            continue;

         if(m_trade.PositionModify(ticket, m_symbol, new_sl, tp))
         {
            if(m_log != NULL && new_sl != sl)
               (*m_log).Log("INFO", StringFormat("SL modified ticket=%I64u newSL=%s",
                          ticket, DoubleToString(new_sl, (*m_broker).Digits())));
         }
         else if(m_log != NULL)
            (*m_log).Log("ERROR", StringFormat("SL modify failed ticket=%I64u retcode=%d",
                       ticket, m_trade.ResultRetcode()));
      }
   }

   double ClosedNet(ulong position_id, bool &known)
   {
      known = false;
      if(position_id == 0 || !HistorySelectByPosition(position_id)) return 0.0;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong deal = HistoryDealGetTicket(i);
         if(deal == 0) continue;
         if((ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID) != position_id) continue;
         long entry = HistoryDealGetInteger(deal, DEAL_ENTRY);
         if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
            continue;
         known = true;
         return HistoryDealGetDouble(deal, DEAL_PROFIT)
              + HistoryDealGetDouble(deal, DEAL_SWAP)
              + HistoryDealGetDouble(deal, DEAL_COMMISSION);
      }
      return 0.0;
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
         m_seen[m_seen_n++] = ticket;
      }
   }

   void RememberExit(ulong ticket)
   {
      if(!HistorySelectByPosition(ticket)) return;
      for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
      {
         ulong deal = HistoryDealGetTicket(i);
         if(deal == 0) continue;
         if((ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID) != ticket) continue;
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

   bool OnPositionClosed(double &net)
   {
      net = 0.0;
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
         for(int j = i; j < m_seen_n - 1; j++)
            m_seen[j] = m_seen[j + 1];
         m_seen_n--;
         bool known = false;
         net = ClosedNet(ticket, known);
         if(!known) net = -1.0;
         if(m_log != NULL)
            (*m_log).Log("INFO", StringFormat("Position %I64u closed", ticket));
         RememberExit(ticket);
         DeleteRiskDistance(ticket);
         if(m_active_ticket == ticket)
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
datetime         g_fallback_block_until = 0;
bool             g_fallback_restored = false;
bool             g_trading_ready = false;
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

int LoadSetupRows(double &rows[][11])
{
   int handle = FileOpen("setup_examples.csv", FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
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
      ArrayResize(rows, count + 1);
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

   int wins = 0;
   for(int i = 0; i < SETUP_TRAIN_ROWS; i++)
      if(rows[i][10] > 0.0) wins++;
   if(wins < SETUP_MIN_CLASS || (SETUP_TRAIN_ROWS - wins) < SETUP_MIN_CLASS) return;

   TrainSetupScore(rows, 0, SETUP_TRAIN_ROWS);

   int skip_wins = 0, skip_losses = 0, keep_wins = 0, keep_losses = 0;
   for(int i = SETUP_TRAIN_ROWS; i < count; i++)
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

void RememberOpenSetup(const double &features[])
{
   int handle = FileOpen("setup_pending.csv", FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(handle == INVALID_HANDLE) return;
   FileWrite(handle, SetupFeatureLine(features, 0.0, false));
   FileClose(handle);
}

void RecordClosedSetup(double net)
{
   int pending = FileOpen("setup_pending.csv", FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(pending == INVALID_HANDLE) return;
   string line = FileReadString(pending);
   FileClose(pending);
   FileDelete("setup_pending.csv");
   string parts[];
   if(StringSplit(line, ',', parts) < SETUP_FEATURES) return;

   int handle = FileOpen("setup_examples.csv", FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(handle == INVALID_HANDLE)
      handle = FileOpen("setup_examples.csv", FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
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

// Use the ATR stop, then cut it so one minimum lot loses at most the dollar cap.
// Refuse only when even that distance is more than the allowed percent of the entry price.
bool PlanStopDistance(double atr_dist, double min_dist, double entry, double max_percent,
                      double loss_cap_dist, double &out_dist)
{
   if(entry <= 0.0 || max_percent <= 0.0) return false;
   double dist = (atr_dist > min_dist ? atr_dist : min_dist);
   if(loss_cap_dist > 0.0 && dist > loss_cap_dist)
      dist = (loss_cap_dist > min_dist ? loss_cap_dist : min_dist);
   double ceiling = entry * max_percent / 100.0;
   if(dist > ceiling) return false;
   out_dist = dist;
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
   string reason;
   double probe = want_buy ? entry - 1.0 : entry + 1.0;
   double loss_per_unit = g_broker.ExpectedLoss(type, vol_min, entry, probe);
   double loss_cap_dist = (loss_per_unit > 0.0 ? InpMaxLossPerTradeUSD / loss_per_unit : 0.0);
   double sl_dist = 0.0;
   if(!PlanStopDistance(atr_dist, min_dist, entry, InpMaxStopPercent, loss_cap_dist, sl_dist))
   {
      g_logger.Log("SKIP", "Stop is farther than 10 percent of the entry price");
      return false;
   }
   if(atr_dist > sl_dist)
      g_logger.Log("INFO", StringFormat(
         "Stop cut from %.2f to %.2f so one minimum lot loses at most %.2f USD.",
         atr_dist, sl_dist, InpMaxLossPerTradeUSD));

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
      g_logger.Log("SKIP", StringFormat("RiskEngine rejected order: %s", reason));
      return false;
   }
   if(loss > budget + 0.000001)
   {
      g_logger.Log("SKIP", StringFormat(
         "Calculated loss %.4f exceeds risk budget %.4f - NO TRADE", loss, budget));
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
      g_logger.Log("SKIP", "Setup score is too weak");
      return false;
   }

   g_logger.Log("INFO", StringFormat(
      "%s %s | entry=%.2f sl=%.2f tp=%.2f vol=%.4f plannedLoss=%.4f budget=%.4f",
      tag, (want_buy ? "BUY" : "SELL"), entry, sl, tp, volume, loss, budget));
   string exec_reason;
   if(!g_exec.OpenPosition(want_buy, volume, sl, tp, exec_reason))
      return false;
   RememberOpenSetup(features);
   g_risk.LogState();
   return true;
}

//+------------------------------------------------------------------+
//| OnInit                                                             |
//+------------------------------------------------------------------+
bool StartWhenServerReady()
{
   if(g_trading_ready) return true;
   if(!g_broker.Init(_Symbol, &g_logger, false))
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
   g_risk.Init(InpRiskPercent, InpDailyLossLimitUSD, InpWeeklyLossLimitUSD,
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
      "Stop stays within %.0f percent of the entry price.", InpMaxStopPercent));
   g_logger.Log("INFO", StringFormat(
      "Stop on the minimum lot is cut to %.2f USD.", InpMaxLossPerTradeUSD));
   if(InpDcaEnabled)
      g_logger.Log("INFO", StringFormat(
         "DCA on. Up to %d adds, each %.1f ATR against the last fill.",
         InpDcaMaxAdds, InpDcaStepAtr));
   else
      g_logger.Log("INFO", "One order only. No adds.");
   g_logger.Log("INFO", "V6.01 preservation patch. Original EMA/ATR/pullback logic retained; conflicting/neutral timeframe fallback and scalp branch disabled.");
   g_logger.Log("INFO", "One position at a time. Strict aligned setup only. No DCA, no fallback, no minimum-lot risk override.");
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

   if(InpRiskPercent <= 0.0 || InpRiskPercent > 0.5 ||
      InpDailyLossLimitUSD <= 0.0 || InpWeeklyLossLimitUSD <= 0.0 ||
      InpMaxDrawdownPercent <= 0.0 || InpDailyProfitTargetUSD <= 0.0 ||
      InpMaxTradesPerDay <= 0 || InpMaxConsecLosses <= 0 ||
      InpMinRR < 1.0 || InpMaxStopPercent <= 0.0 ||
      InpMaxLossPerTradeUSD <= 0.0 || InpDcaMaxAdds < 0 || InpDcaStepAtr <= 0.0 ||
      InpFallbackEntry || InpDcaEnabled || !InpDailyMoneyHalt)
   {
      g_logger.Log("FATAL", "Unsafe inputs: preservation build requires risk<=0.5%, daily halt ON, fallback OFF, DCA OFF, and positive daily/weekly/equity limits");
      return INIT_PARAMETERS_INCORRECT;
   }

   EventSetTimer(5);
   StartWhenServerReady();
   return INIT_SUCCEEDED;
}

void OnTimer()
{
   StartWhenServerReady();
}

//+------------------------------------------------------------------+
//| OnDeinit                                                           |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   double made = AccountInfoDouble(ACCOUNT_BALANCE) - g_start_balance;
   g_logger.Log("INFO", StringFormat(
      "EA stopped. Closed profit %.2f USD, target %.2f USD, reason=%d",
      made, InpDailyProfitTargetUSD, reason));
   g_trend.Deinit();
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
   if(atr_m1 <= 0.0) return 0.0;
   double atr_dist = InpATRMultiplier * atr_m1;
   double min_dist = (double)g_broker.StopsLevel() * g_broker.Point() * 1.5;
   if(min_dist <= 0.0) min_dist = g_broker.Point() * 20.0;
   double entry = want_buy ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                           : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(entry <= 0.0) return 0.0;
   ENUM_ORDER_TYPE type = want_buy ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double vol_min = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double probe = want_buy ? entry - 1.0 : entry + 1.0;
   double loss_per_unit = g_broker.ExpectedLoss(type, vol_min, entry, probe);
   double loss_cap_dist = (loss_per_unit > 0.0 ? InpMaxLossPerTradeUSD / loss_per_unit : 0.0);
   double sl_dist = 0.0;
   if(!PlanStopDistance(atr_dist, min_dist, entry, InpMaxStopPercent, loss_cap_dist, sl_dist))
      return 0.0;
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

bool ChooseEntry(bool &want_buy, bool &scalp, string &why)
{
   want_buy = false;
   scalp = false;

   ENUM_TREND swing = AgreePair(g_trend.TrendD1(), g_trend.TrendH1());
   ENUM_TREND pull  = AgreePair(g_trend.TrendM45(), g_trend.TrendM30());
   ENUM_TREND m5    = g_trend.TrendM5();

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
   g_risk.RefreshDailyState();
   double closed_net = 0.0;
   while(g_exec.OnPositionClosed(closed_net))
   {
      RecordClosedSetup(closed_net);
      g_risk.RefreshDailyState();
      g_risk.LogState();
      if(closed_net < 0.0 && InpFallbackCooldownMin > 0)
         g_fallback_block_until = TimeCurrent() + (datetime)InpFallbackCooldownMin * 60;
   }
   g_exec.ManagePositions(InpBreakEvenEnabled, InpBERtriggerR, InpBEBufferPoints,
                          InpTrailingEnabled, InpTrailStartR, InpTrailStepR);

   g_exec.UseComment(InpComment);
   // DCA is intentionally disabled in this preservation build.

   if(InpDailyMoneyHalt && g_risk.DailyPnL() >= InpDailyProfitTargetUSD)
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

   g_logger.Log("INFO", StringFormat(
      "Higher frames: D1=%s H1=%s M45=%s M30=%s M5=%s",
      TrendText(g_trend.TrendD1()), TrendText(g_trend.TrendH1()),
      TrendText(g_trend.TrendM45()), TrendText(g_trend.TrendM30()),
      TrendText(g_trend.TrendM5())));
   if(g_exec.HasOpenPosition())
      return;

   bool want_buy = false, scalp = false;
   string side_why;
   if(!ChooseEntry(want_buy, scalp, side_why))
   {
      if(g_entry.Active()) g_entry.Reset();
      g_logger.Log("SKIP", side_why);
      return;
   }
   g_logger.Log("INFO", side_why);
   double chase_price = want_buy ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                                 : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(g_exec.SameSideIsChasing(want_buy, chase_price))
   {
      g_logger.Log("SKIP", "Price has not pulled back after the last exit");
      return;
   }
   double stop_dist = EntryStopDistance(want_buy);
   int pullback = MeasuredPullback(want_buy, stop_dist);
   if(pullback == 0)
   {
      g_logger.Log("SKIP", "Waiting for a one-minute pullback");
      return;
   }
   if(pullback == 1)
   {
      g_logger.Log("SKIP", "Pullback is too shallow");
      return;
   }
   if(pullback == 2)
   {
      g_logger.Log("SKIP", "Pullback is deeper than the stop");
      return;
   }
   g_exec.UseComment(scalp ? (InpComment + "S") : InpComment);
   TryOpenMarket(want_buy, scalp ? "SCALP" : "PLAN");
}
//+------------------------------------------------------------------+
