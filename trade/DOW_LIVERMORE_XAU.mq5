//+------------------------------------------------------------------+
//|                                          DOW_LIVERMORE_XAU.mq5   |
//|                                                                  |
//|  Dow Theory structure + Jesse Livermore method, XAUUSD.          |
//|                                                                  |
//|  DOW  : three trend degrees from swing structure (HH/HL vs LH/LL)|
//|         primary trend is STICKY - it persists until confirmed    |
//|         reversal. Volume must confirm. Only act in the primary   |
//|         direction, after the secondary reaction has held.        |
//|                                                                  |
//|  LIVERMORE : act only at a PIVOTAL POINT (break of the N-bar     |
//|         extreme in the primary direction, with the last reaction |
//|         printing a higher low / lower high). Probe, pyramid only |
//|         while the trade proves itself, never average down,       |
//|         structural stop, trail on structure, SIT TIGHT, and      |
//|         stand aside when the line of least resistance is unclear.|
//|                                                                  |
//|  CAPITAL AWARENESS : with a 0.01 minimum lot, one XAUUSD point   |
//|         of stop distance costs 0.01*100 = 1 USD. The EA therefore |
//|         refuses any trade whose structural stop does not fit the |
//|         risk budget instead of silently over-risking.            |
//+------------------------------------------------------------------+
#include <Trade\Trade.mqh>

#property copyright "Autonomous Quant Developer"
#property version   "1.00"
#property description "Dow Theory + Livermore pivotal-point system for XAUUSD. Refuses unaffordable stops instead of over-risking."

//--- enums ---------------------------------------------------------
enum ENUM_SEC_MODE
{
   SEC_NOTOPPOSE = 0, // Secondary may be neutral, must not oppose
   SEC_ALIGN     = 1, // Secondary must agree with primary
   SEC_OFF       = 2  // Ignore secondary entirely
};

enum ENUM_RISK_MODE
{
   RISK_PERCENT = 0,  // Percent of equity per probe
   RISK_FIXED   = 1,  // Fixed USD per probe
   RISK_FIXED_LOT = 2 // Fixed lot size (ignores risk math)
};

// Where the protective stop goes. Livermore: "if the market comes back into
// the range, I am wrong" - the breakout bar low is the tightest honest stop.
enum ENUM_STOP_MODE
{
   STOP_BREAKOUT_BAR = 0, // Below/above the breakout bar (tightest, validated)
   STOP_REACTION     = 1, // Below/above the last reaction swing (widest)
   STOP_TIGHTER      = 2  // The tighter of the two
};

//--- swing point ---------------------------------------------------
struct SSwing
{
   int      shift;
   double   price;
};

//--- inputs --------------------------------------------------------
input group "=== Dow Theory: trend degrees ==="
input ENUM_TIMEFRAMES InpPrimaryTF    = PERIOD_D1;   // Primary trend timeframe
input ENUM_TIMEFRAMES InpSecondaryTF  = PERIOD_H4;   // Secondary (reaction) timeframe
input ENUM_TIMEFRAMES InpEntryTF      = PERIOD_H1;   // Entry / pivotal point timeframe
input int    InpSwingLeft             = 3;           // Swing pivot bars to the left
input int    InpSwingRight            = 3;           // Swing pivot bars to the right (confirmation)
input int    InpTrendConfirmBars      = 2;           // Confirmed reversals before the primary flips
input ENUM_SEC_MODE InpSecMode        = SEC_OFF;       // Secondary trend rule

input group "=== Livermore: pivotal point ==="
input int    InpPivotLookback         = 10;          // Bars in the pivotal range (N-bar extreme)
input double InpBreakBufferATR        = 0.00;        // Breakout buffer in ATR
input double InpVolMult               = 1.00;        // Breakout volume vs average (Livermore: tape confirms)
input int    InpVolMAPeriod           = 20;          // Volume average period
input bool   InpUseBoxFilter          = false;       // Extra: require a compressed box before the break
input int    InpBoxLookback           = 10;          // Box lookback when the box filter is on
input double InpBoxMaxATR             = 3.0;         // Max box height in ATR
input int    InpBoxMinTouches         = 2;           // Min touches of the box edge

input group "=== Livermore: stop and trail ==="
input ENUM_STOP_MODE InpStopMode      = STOP_BREAKOUT_BAR; // Where the protective stop sits
input double InpStopBufferATR         = 0.30;        // Buffer beyond the reaction extreme, in ATR
input double InpBarBufferATR          = 0.15;        // Buffer beyond the breakout bar, in ATR
input double InpMinStopATR            = 0.30;        // Minimum stop distance in ATR
input double InpTrailStartR           = 2.0;         // Start trailing after N x R
input double InpTrailBufferATR        = 0.30;        // Trail buffer beyond the secondary swing, in ATR
input bool   InpBreakEvenEnabled      = true;        // Move stop to break-even once probe proves itself
input double InpBreakEvenR            = 1.0;         // Trigger break-even at N x R
input int    InpBreakEvenBufferPts    = 10;          // Lock-in buffer beyond average entry, in points
input bool   InpExitOnTrendBreak      = true;        // Close all when the PRIMARY trend flips
input int    InpATRPeriod             = 14;          // ATR period

input group "=== Livermore: probing and pyramiding ==="
input bool   InpEnablePyramid         = true;        // Allow adding to a winning position
input int    InpMaxUnits              = 3;           // Maximum units (probe + adds)
input double InpAddStep1R             = 1.0;         // Add unit 2 at N x R
input double InpAddStep2R             = 2.0;         // Add unit 3 at N x R
input double InpEquityPerUnit         = 300.0;       // Equity required before each extra unit unlocks
input double InpMaxTotalRiskPercent   = 2.0;         // Cap on total open risk after any add

input group "=== Capital and risk ==="
input ENUM_RISK_MODE InpRiskMode      = RISK_PERCENT; // Sizing method
input double InpRiskPercent           = 3.0;         // Risk percent of equity per probe (capped at daily loss limit)
input double InpFixedRiskUSD          = 5.0;         // Fixed USD risk when RISK_FIXED
input double InpFixedLot              = 0.01;        // Lot when RISK_FIXED_LOT
input double InpMaxRiskUSD            = 90.0;        // Hard USD cap per probe
input bool   InpAllowUnaffordable     = false;       // DANGER: allow trades whose stop exceeds the budget
input double InpMaxSpreadPoints       = 60;          // Maximum spread in points

input group "=== Circuit breakers ==="
input double InpDailyLossPercent      = 3.0;         // Stop entries after this daily loss (0 = off)
input int    InpMaxTradesPerDay       = 3;           // Max entries per day (0 = off)
input int    InpMaxConsecLosses       = 3;           // Halt after N consecutive losses (0 = off)
input double InpMaxDrawdownPercent    = 20.0;        // Equity drawdown lock from peak (0 = off)
input int    InpSessionStartHour      = 0;           // Entry window start (server hour)
input int    InpSessionEndHour        = 24;          // Entry window end (server hour)
input bool   InpCloseBeforeWeekend    = true;        // Flatten before the Friday close
input int    InpFridayCloseHour       = 21;          // Friday flatten hour (server time)
input bool   InpNewsGuardEnabled      = true;        // News blackout from CSV
input string InpNewsFile              = "news_blackout.csv";
input int    InpNewsBlackoutMin       = 30;          // Minutes before/after an event
input int    InpMaxDataLatencySec     = 30;          // Max quote age in seconds (0 = off)
input double InpMinFreeMarginUSD      = 5.0;         // Minimum free margin required before opening a trade
input bool   InpAllowRealAccount      = false;       // DEMO-only default: explicit opt-in required for REAL accounts

input group "=== Housekeeping ==="
input long   InpMagic                 = 20261201;    // Magic number
input string InpComment               = "DOWLIV";    // Order comment
input string InpTradeLogFile          = "DOW_LIVERMORE_XAU.csv"; // Trade log (MQL5/Files)
input string InpStatusLogFile         = "DOW_LIVERMORE_XAU_status.log"; // Heartbeat & skip log (MQL5/Files)
input bool   InpShowPanel             = true;        // On-chart dashboard
input bool   InpVerbose               = false;       // Verbose journal logging

//--- globals -------------------------------------------------------
CTrade   trade;
double   g_point, g_tickSize, g_tickValue, g_volMin, g_volMax, g_volStep, g_contract;
double   g_lossPerPriceUnit;      // USD lost per 1.0 price unit at volMin
int      g_digits, g_stopsLevel;
bool     g_ready = false;
bool     g_netting = false;

int      g_hATRprim = INVALID_HANDLE, g_hATRsec = INVALID_HANDLE, g_hATRent = INVALID_HANDLE;

SSwing   g_primHi[], g_primLo[], g_secHi[], g_secLo[], g_entHi[], g_entLo[];
datetime g_primStamp = 0, g_secStamp = 0, g_entStamp = 0;

int      g_primary = 0;           // sticky primary trend: +1 / -1 / 0
int      g_primaryCnt = 0;
datetime g_lastPrimaryBar = 0;

// position bookkeeping
int      g_units = 0;
double   g_baseLot = 0.0;
double   g_initRisk = 0.0;        // initial stop distance in price
double   g_lastAdd = 0.0;
double   g_entryAvg = 0.0;
int      g_posDir = 0;

// guards
datetime g_dayStamp = 0;
double   g_dayStartEquity = 0.0;
int      g_dayTrades = 0;
int      g_consecLosses = 0;
double   g_peakEquity = 0.0;
bool     g_halted = false;
string   g_haltReason = "";

// news
datetime g_newsTime[];
int      g_newsCount = 0;

// diagnostics
string   g_lastSkip = "";
datetime g_lastSkipLog = 0;

//+------------------------------------------------------------------+
//| Helpers                                                          |
//+------------------------------------------------------------------+
double LossPerPriceUnit(double lot)
{
   if(g_tickSize <= 0) return 0.0;
   return lot * (g_tickValue / g_tickSize);
}

double StopToMoney(double stopDistance, double lot)
{
   return stopDistance * LossPerPriceUnit(lot);
}

double NormalizeLot(double lot)
{
   if(g_volStep <= 0) return lot;
   lot = MathFloor(lot / g_volStep + 0.0000001) * g_volStep;
   if(lot < g_volMin) lot = g_volMin;
   if(lot > g_volMax) lot = g_volMax;
   return NormalizeDouble(lot, 8);
}

double NormalizePrice(double p)
{
   return NormalizeDouble(p, g_digits);
}

int SpreadPoints()
{
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(g_point <= 0) return 0;
   return (int)MathRound((ask - bid) / g_point);
}

string TFName(ENUM_TIMEFRAMES tf)
{
   switch(tf)
   {
      case PERIOD_M1:  return "M1";
      case PERIOD_M5:  return "M5";
      case PERIOD_M15: return "M15";
      case PERIOD_M30: return "M30";
      case PERIOD_H1:  return "H1";
      case PERIOD_H4:  return "H4";
      case PERIOD_D1:  return "D1";
      case PERIOD_W1:  return "W1";
      case PERIOD_MN1: return "MN1";
   }
   return "TF";
}

//+------------------------------------------------------------------+
//| Swing collection - returns arrays sorted newest first (shift asc)|
//+------------------------------------------------------------------+
bool CollectSwings(ENUM_TIMEFRAMES tf, int left, int right, SSwing &hi[], SSwing &lo[])
{
   ArrayResize(hi, 0);
   ArrayResize(lo, 0);

   int need = 600;
   MqlRates r[];
   int copied = CopyRates(_Symbol, tf, 0, need, r);
   if(copied < left + right + 20) return false;
   ArraySetAsSeries(r, true);

   int last = copied - left - 1;
   for(int i = right + 1; i <= last; i++)
   {
      double h = r[i].high, l = r[i].low;
      bool isH = true, isL = true;

      for(int k = 1; k <= left; k++)
      {
         if(h < r[i + k].high) isH = false;
         if(l > r[i + k].low)  isL = false;
         if(!isH && !isL) break;
      }
      if(isH || isL)
      {
         for(int k = 1; k <= right; k++)
         {
            if(isH && h <= r[i - k].high) isH = false;
            if(isL && l >= r[i - k].low)  isL = false;
         }
      }
      if(isH)
      {
         int n = ArraySize(hi);
         ArrayResize(hi, n + 1);
         hi[n].shift = i;
         hi[n].price = h;
      }
      if(isL)
      {
         int n = ArraySize(lo);
         ArrayResize(lo, n + 1);
         lo[n].shift = i;
         lo[n].price = l;
      }
   }
   return (ArraySize(hi) > 0 || ArraySize(lo) > 0);
}

void RefreshSwingCache()
{
   datetime p = iTime(_Symbol, InpPrimaryTF, 0);
   datetime s = iTime(_Symbol, InpSecondaryTF, 0);
   datetime e = iTime(_Symbol, InpEntryTF, 0);

   if(p != g_primStamp)
   {
      CollectSwings(InpPrimaryTF, InpSwingLeft, InpSwingRight, g_primHi, g_primLo);
      g_primStamp = p;
   }
   if(s != g_secStamp)
   {
      CollectSwings(InpSecondaryTF, InpSwingLeft, InpSwingRight, g_secHi, g_secLo);
      g_secStamp = s;
   }
   if(e != g_entStamp)
   {
      CollectSwings(InpEntryTF, InpSwingLeft, InpSwingRight, g_entHi, g_entLo);
      g_entStamp = e;
   }
}

// First N swings at least `right` bars old relative to shift s (newest first).
int RecentSwings(SSwing &src[], int s, int right, double &outPrice[], int want)
{
   ArrayResize(outPrice, 0);
   for(int i = 0; i < ArraySize(src) && ArraySize(outPrice) < want; i++)
   {
      if(src[i].shift >= s + right)
      {
         int n = ArraySize(outPrice);
         ArrayResize(outPrice, n + 1);
         outPrice[n] = src[i].price;
      }
   }
   return ArraySize(outPrice);
}

// Dow swing structure as of shift s of the given timeframe.
int RawTrend(SSwing &hi[], SSwing &lo[], int s)
{
   double H[], L[];
   if(RecentSwings(hi, s, InpSwingRight, H, 2) < 2) return 0;
   if(RecentSwings(lo, s, InpSwingRight, L, 2) < 2) return 0;

   bool hh = (H[0] > H[1]);
   bool hl = (L[0] > L[1]);
   bool lh = (H[0] < H[1]);
   bool ll = (L[0] < L[1]);

   if(hh && hl) return 1;
   if(lh && ll) return -1;
   return 0;
}

//+------------------------------------------------------------------+
//| Sticky primary trend (Dow: a trend persists until it is proven   |
//| to have reversed). Updated once per completed primary bar.       |
//+------------------------------------------------------------------+
void UpdatePrimaryTrend()
{
   datetime bar = iTime(_Symbol, InpPrimaryTF, 0);
   if(bar == g_lastPrimaryBar) return;
   g_lastPrimaryBar = bar;

   int raw = RawTrend(g_primHi, g_primLo, 1);

   if(raw == g_primary)
   {
      g_primaryCnt = 0;
      return;
   }
   g_primaryCnt++;
   if(raw != 0 && g_primaryCnt >= InpTrendConfirmBars)
   {
      g_primary = raw;
      g_primaryCnt = 0;
      if(InpVerbose)
         PrintFormat("[DOW] primary trend confirmed -> %s", g_primary > 0 ? "UP" : "DOWN");
   }
}

int SecondaryTrend()
{
   return RawTrend(g_secHi, g_secLo, 1);
}

//+------------------------------------------------------------------+
//| Pivotal range on the entry timeframe.                            |
//| Returns the extreme of the `n` bars strictly before `fromShift`. |
//+------------------------------------------------------------------+
bool PivotRange(int fromShift, int n, double &pivHigh, double &pivLow)
{
   pivHigh = -DBL_MAX;
   pivLow  =  DBL_MAX;
   MqlRates r[];
   if(CopyRates(_Symbol, InpEntryTF, fromShift + 1, n, r) != n) return false;
   for(int i = 0; i < n; i++)
   {
      if(r[i].high > pivHigh) pivHigh = r[i].high;
      if(r[i].low  < pivLow)  pivLow  = r[i].low;
   }
   return (pivHigh > pivLow);
}

//+------------------------------------------------------------------+
//| Box filter (optional, Livermore's "tight line" before a break).  |
//+------------------------------------------------------------------+
bool BoxFilterOK(int fromShift, int n, double atr)
{
   if(!InpUseBoxFilter) return true;
   double hh, ll;
   if(!PivotRange(fromShift, n, hh, ll)) return false;
   double rng = hh - ll;
   if(rng <= 0 || rng > InpBoxMaxATR * atr) return false;

   double tol = 0.20 * rng;
   int th = 0, tl = 0;
   MqlRates r[];
   if(CopyRates(_Symbol, InpEntryTF, fromShift + 1, n, r) != n) return false;
   for(int i = 0; i < n; i++)
   {
      if(r[i].high >= hh - tol) th++;
      if(r[i].low  <= ll + tol) tl++;
   }
   return (th >= InpBoxMinTouches && tl >= InpBoxMinTouches);
}

double ATRof(int handle, ENUM_TIMEFRAMES tf, int shift)
{
   double buf[];
   if(CopyBuffer(handle, 0, shift, 1, buf) != 1) return 0.0;
   return buf[0];
}

//+------------------------------------------------------------------+
//| Position accessors (netting and hedging safe)                    |
//+------------------------------------------------------------------+
bool HasPosition(int &dir, double &vol, double &avg, double &sl, ulong &ticket)
{
   dir = 0; vol = 0; avg = 0; sl = 0; ticket = 0;
   double wsum = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if((long)PositionGetInteger(POSITION_MAGIC) != InpMagic) continue;

      long type = PositionGetInteger(POSITION_TYPE);
      dir = (type == POSITION_TYPE_BUY) ? 1 : -1;
      double v = PositionGetDouble(POSITION_VOLUME);
      vol  += v;
      wsum += PositionGetDouble(POSITION_PRICE_OPEN) * v;
      double psl = PositionGetDouble(POSITION_SL);
      if(psl > 0) sl = (sl == 0) ? psl : ((dir > 0) ? MathMax(sl, psl) : MathMin(sl, psl));
      ticket = t;
   }
   if(vol > 0) avg = wsum / vol;
   return (vol > 0);
}

void ModifyAllStops(double newSL)
{
   if(newSL <= 0) return;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if((long)PositionGetInteger(POSITION_MAGIC) != InpMagic) continue;

      long type = PositionGetInteger(POSITION_TYPE);
      double cur = PositionGetDouble(POSITION_SL);
      double tp  = PositionGetDouble(POSITION_TP);

      // Only move a stop when the improvement is worth an order. Without this
      // the trail would fire a modify request on almost every tick.
      double minStep = g_point * 20.0;

      bool better = false;
      if(type == POSITION_TYPE_BUY)
      {
         double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
         if(newSL < ask - g_stopsLevel * g_point) better = (newSL > cur + minStep);
      }
      else
      {
         double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
         if(newSL > bid + g_stopsLevel * g_point) better = (cur == 0 || newSL < cur - minStep);
      }
      if(better)
      {
         if(!trade.PositionModify(t, NormalizePrice(newSL), tp))
         {
            if(InpVerbose)
               PrintFormat("[MODIFY] ticket %I64u failed ret=%d", t, trade.ResultRetcode());
         }
      }
   }
}

void CloseAllPositions(string why)
{
   bool allClosed = true;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if((long)PositionGetInteger(POSITION_MAGIC) != InpMagic) continue;
      double vol = PositionGetDouble(POSITION_VOLUME);
      double profit = PositionGetDouble(POSITION_PROFIT);
      double px = PositionGetDouble(POSITION_PRICE_CURRENT);
      if(trade.PositionClose(t))
      {
         LogTrade("CLOSE", why, vol, px, profit);
      }
      else
      {
         allClosed = false;
         PrintFormat("[CLOSE] failed ticket=%I64u ret=%d (%s)", t,
                     trade.ResultRetcode(), trade.ResultRetcodeDescription());
      }
   }
   if(allClosed)
   {
      g_units = 0; g_baseLot = 0; g_initRisk = 0; g_lastAdd = 0; g_entryAvg = 0; g_posDir = 0;
   }
}

//+------------------------------------------------------------------+
//| Closed P/L and trade counting from deal history                  |
//+------------------------------------------------------------------+
double ClosedPL(datetime from, datetime to, int &count)
{
   count = 0;
   if(!HistorySelect(from, to)) return 0.0;
   double pl = 0;
   for(int i = 0; i < HistoryDealsTotal(); i++)
   {
      ulong t = HistoryDealGetTicket(i);
      if(t == 0) continue;
      if(HistoryDealGetString(t, DEAL_SYMBOL) != _Symbol) continue;
      if((long)HistoryDealGetInteger(t, DEAL_MAGIC) != InpMagic) continue;
      long entry = HistoryDealGetInteger(t, DEAL_ENTRY);
      if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY || entry == DEAL_ENTRY_INOUT)
      {
         pl += HistoryDealGetDouble(t, DEAL_PROFIT)
             + HistoryDealGetDouble(t, DEAL_SWAP)
             + HistoryDealGetDouble(t, DEAL_COMMISSION);
         count++;
      }
   }
   return pl;
}

//+------------------------------------------------------------------+
//| News guard                                                       |
//+------------------------------------------------------------------+
void LoadNews()
{
   g_newsCount = 0;
   ArrayResize(g_newsTime, 0);
   if(!InpNewsGuardEnabled) return;

   int h = FileOpen(InpNewsFile, FILE_READ | FILE_TXT | FILE_ANSI);
   if(h == INVALID_HANDLE)
   {
      PrintFormat("[NEWS] cannot open %s (err %d) - fail-closed: entries blocked", InpNewsFile, GetLastError());
      return;
   }
   while(!FileIsEnding(h))
   {
      string line = FileReadString(h);
      StringTrimLeft(line);
      StringTrimRight(line);
      if(StringLen(line) == 0) continue;
      if(StringGetCharacter(line, 0) == '#') continue;
      datetime t = StringToTime(line);
      if(t > 0)
      {
         ArrayResize(g_newsTime, g_newsCount + 1);
         g_newsTime[g_newsCount++] = t;
      }
   }
   FileClose(h);
   PrintFormat("[NEWS] %d blackout events loaded", g_newsCount);
}

bool InNewsBlackout()
{
   if(!InpNewsGuardEnabled) return false;
   if(g_newsCount == 0) return true; // fail-closed when news calendar is missing/empty
   datetime now = TimeCurrent();
   bool hasFuture = false;
   for(int i = 0; i < g_newsCount; i++)
   {
      if(g_newsTime[i] >= now) hasFuture = true;
      if(now >= g_newsTime[i] - InpNewsBlackoutMin * 60 &&
         now <= g_newsTime[i] + InpNewsBlackoutMin * 60)
         return true;
   }
   if(!hasFuture) return true; // fail-closed when calendar has expired
   return false;
}

//+------------------------------------------------------------------+
//| Trade log                                                        |
//+------------------------------------------------------------------+
void LogTrade(string action, string why, double vol, double price, double profit)
{
   int h = FileOpen(InpTradeLogFile, FILE_READ | FILE_WRITE | FILE_CSV | FILE_ANSI);
   if(h == INVALID_HANDLE) return;
   FileSeek(h, 0, SEEK_END);
   FileWrite(h, TimeToString(TimeCurrent(), TIME_DATE | TIME_MINUTES),
             action, why, DoubleToString(vol, 2), DoubleToString(price, g_digits),
             DoubleToString(profit, 2), IntegerToString(g_units),
             DoubleToString(g_primary, 0));
   FileClose(h);
}

//+------------------------------------------------------------------+
//| Guards                                                           |
//+------------------------------------------------------------------+
void UpdateDayContext()
{
   datetime dayStart = iTime(_Symbol, PERIOD_D1, 0);
   if(dayStart != g_dayStamp)
   {
      g_dayStamp = dayStart;
      int todayClosed = 0;
      double todayPL = ClosedPL(dayStart, TimeCurrent(), todayClosed);
      double curEq = AccountInfoDouble(ACCOUNT_EQUITY);
      // Reconstruct start-of-day equity from realized deals so a mid-day restart
      // cannot wipe out the daily loss limit or daily trade counter.
      g_dayStartEquity = MathMax(curEq, curEq - todayPL);
      g_dayTrades = todayClosed;
      g_consecLosses = 0;   // the consecutive-loss breaker is a daily breaker
   }
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   if(eq > g_peakEquity) g_peakEquity = eq;
}

bool GuardBlocked(string &reason)
{
   reason = "";

   if(g_halted)
   {
      reason = "halted: " + g_haltReason;
      return true;
   }

   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);

   if(InpSessionStartHour != InpSessionEndHour)
   {
      bool inWindow;
      if(InpSessionStartHour < InpSessionEndHour)
         inWindow = (dt.hour >= InpSessionStartHour && dt.hour < InpSessionEndHour);
      else
         inWindow = (dt.hour >= InpSessionStartHour || dt.hour < InpSessionEndHour);
      if(!inWindow) { reason = "outside session"; return true; }
   }

   if(dt.day_of_week == 0 || dt.day_of_week == 6) { reason = "weekend"; return true; }
   if(InpCloseBeforeWeekend && dt.day_of_week == 5 && dt.hour >= InpFridayCloseHour)
   {
      reason = "friday close"; return true;
   }

   if(SpreadPoints() > InpMaxSpreadPoints) { reason = "spread"; return true; }
   if(InNewsBlackout()) { reason = "news"; return true; }

   if(InpMaxTradesPerDay > 0 && g_dayTrades >= InpMaxTradesPerDay)
   {
      reason = "max trades/day"; return true;
   }
   if(InpMaxConsecLosses > 0 && g_consecLosses >= InpMaxConsecLosses)
   {
      reason = "consecutive losses"; return true;
   }
   if(InpDailyLossPercent > 0)
   {
      double eq = AccountInfoDouble(ACCOUNT_EQUITY);
      if(eq - g_dayStartEquity <= -g_dayStartEquity * InpDailyLossPercent / 100.0)
      {
         reason = "daily loss limit"; return true;
      }
   }
   if(InpMaxDrawdownPercent > 0 && g_peakEquity > 0)
   {
      double eq = AccountInfoDouble(ACCOUNT_EQUITY);
      if((g_peakEquity - eq) / g_peakEquity * 100.0 >= InpMaxDrawdownPercent)
      {
         reason = "max drawdown"; return true;
      }
   }
   if(InpMinFreeMarginUSD > 0 && AccountInfoDouble(ACCOUNT_MARGIN_FREE) < InpMinFreeMarginUSD)
   {
      reason = "low free margin"; return true;
   }
   if(!MQLInfoInteger(MQL_TESTER))
   {
      if(!TerminalInfoInteger(TERMINAL_CONNECTED)) { reason = "not connected"; return true; }
      if(!MQLInfoInteger(MQL_TRADE_ALLOWED)) { reason = "trading not allowed"; return true; }
      if(InpMaxDataLatencySec > 0)
      {
         MqlTick lastTick;
         if(!SymbolInfoTick(_Symbol, lastTick) || lastTick.time <= 0 ||
            (TimeCurrent() - lastTick.time) > InpMaxDataLatencySec)
         {
            reason = "stale market data"; return true;
         }
      }
   }
   return false;
}

void NoteSkip(string why)
{
   g_lastSkip = why;
   if(InpVerbose && TimeCurrent() - g_lastSkipLog > 600)
   {
      g_lastSkipLog = TimeCurrent();
      PrintFormat("[SKIP] %s", why);
   }
}

//+------------------------------------------------------------------+
//| Entry                                                            |
//+------------------------------------------------------------------+
bool TryEntry()
{
   double atr = ATRof(g_hATRent, InpEntryTF, 1);
   if(atr <= 0) { NoteSkip("no ATR"); return false; }

   if(g_primary == 0) { NoteSkip("primary trend undefined - stand aside"); return false; }

   int sec = SecondaryTrend();
   if(InpSecMode == SEC_ALIGN && sec != g_primary)
   { NoteSkip("secondary not aligned"); return false; }
   if(InpSecMode == SEC_NOTOPPOSE && sec != 0 && sec != g_primary)
   { NoteSkip("secondary opposes primary"); return false; }

   double pivHigh, pivLow;
   if(!PivotRange(1, InpPivotLookback, pivHigh, pivLow))
   { NoteSkip("no pivot range"); return false; }

   double close1 = iClose(_Symbol, InpEntryTF, 1);
   double vol1   = (double)iVolume(_Symbol, InpEntryTF, 1);

   long vols[];
   double volAvg = 0;
   if(CopyTickVolume(_Symbol, InpEntryTF, 1, InpVolMAPeriod, vols) == InpVolMAPeriod)
   {
      double s = 0;
      for(int i = 0; i < InpVolMAPeriod; i++) s += (double)vols[i];
      volAvg = s / InpVolMAPeriod;
   }
   if(volAvg <= 0) { NoteSkip("no volume baseline"); return false; }
   if(vol1 < InpVolMult * volAvg) { NoteSkip("volume does not confirm"); return false; }

   int sig = 0;
   double reactionExtreme = 0;

   if(g_primary > 0)
   {
      if(close1 <= pivHigh + InpBreakBufferATR * atr) { NoteSkip("no upside pivotal break"); return false; }
      double L[];
      if(RecentSwings(g_entLo, 1, InpSwingRight, L, 2) < 2) { NoteSkip("no swing low structure"); return false; }
      if(!(L[0] > L[1])) { NoteSkip("no higher low - reaction violated"); return false; }
      sig = 1;
      reactionExtreme = L[0];
   }
   else
   {
      if(close1 >= pivLow - InpBreakBufferATR * atr) { NoteSkip("no downside pivotal break"); return false; }
      double H[];
      if(RecentSwings(g_entHi, 1, InpSwingRight, H, 2) < 2) { NoteSkip("no swing high structure"); return false; }
      if(!(H[0] < H[1])) { NoteSkip("no lower high - reaction violated"); return false; }
      sig = -1;
      reactionExtreme = H[0];
   }

   if(!BoxFilterOK(1, InpBoxLookback, atr)) { NoteSkip("box filter"); return false; }

   double entry = (sig > 0) ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                            : SymbolInfoDouble(_Symbol, SYMBOL_BID);

   double slReaction = (sig > 0) ? reactionExtreme - InpStopBufferATR * atr
                                 : reactionExtreme + InpStopBufferATR * atr;
   double barHigh = iHigh(_Symbol, InpEntryTF, 1);
   double barLow  = iLow(_Symbol, InpEntryTF, 1);
   double slBar   = (sig > 0) ? barLow - InpBarBufferATR * atr
                              : barHigh + InpBarBufferATR * atr;

   double sl;
   if(InpStopMode == STOP_BREAKOUT_BAR)      sl = slBar;
   else if(InpStopMode == STOP_REACTION)     sl = slReaction;
   else                                      sl = (sig > 0) ? MathMax(slReaction, slBar)
                                                             : MathMin(slReaction, slBar);

   double stopDist = MathAbs(entry - sl);
   double minStop = InpMinStopATR * atr;
   if(stopDist < minStop)
   {
      stopDist = minStop;
      sl = entry - sig * stopDist;
   }
   if(stopDist <= 0) { NoteSkip("zero stop"); return false; }

   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   double budget;
   if(InpRiskMode == RISK_PERCENT)      budget = equity * InpRiskPercent / 100.0;
   else if(InpRiskMode == RISK_FIXED)   budget = InpFixedRiskUSD;
   else                                 budget = 0;

   if(InpRiskMode != RISK_FIXED_LOT)
   {
      if(budget > InpMaxRiskUSD) budget = InpMaxRiskUSD;
      if(budget <= 0) { NoteSkip("zero risk budget"); return false; }

      // Widest stop that the minimum lot can carry inside the budget.
      double maxStopAtMinLot = budget / LossPerPriceUnit(g_volMin);
      if(stopDist > maxStopAtMinLot + 0.0000001)
      {
         if(!InpAllowUnaffordable)
         {
            NoteSkip(StringFormat("stop %.2f > affordable %.2f at min lot (need ~%.0f USD equity for %s risk)",
                                  stopDist, maxStopAtMinLot,
                                  stopDist * LossPerPriceUnit(g_volMin) * 100.0 / MathMax(InpRiskPercent, 0.1),
                                  DoubleToString(InpRiskPercent, 2) + "%"));
            return false;
         }
      }
   }

   double lot;
   if(InpRiskMode == RISK_FIXED_LOT)
      lot = NormalizeLot(InpFixedLot);
   else
      lot = NormalizeLot(budget / StopToMoney(stopDist, 1.0));

   double actualRisk = StopToMoney(stopDist, lot);
   if(!InpAllowUnaffordable && actualRisk > budget * 1.02)
   {
      NoteSkip(StringFormat("min lot risks %.2f > budget %.2f", actualRisk, budget));
      return false;
   }

   double reqMargin = 0.0;
   ENUM_ORDER_TYPE otype = (sig > 0) ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   if(OrderCalcMargin(otype, _Symbol, lot, entry, reqMargin))
   {
      double freeMargin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
      if(freeMargin - reqMargin < InpMinFreeMarginUSD)
      {
         NoteSkip(StringFormat("insufficient margin: req=%.2f free=%.2f", reqMargin, freeMargin));
         return false;
      }
   }

   double tp = 0.0;
   string cmt = StringFormat("%s %s P%d", InpComment, TFName(InpEntryTF), g_primary);

   bool ok = (sig > 0)
             ? trade.Buy(lot, _Symbol, 0.0, NormalizePrice(sl), tp, cmt)
             : trade.Sell(lot, _Symbol, 0.0, NormalizePrice(sl), tp, cmt);

   if(!ok)
   {
      PrintFormat("[ENTRY] failed ret=%d (%s) lot=%.2f sl=%.2f", trade.ResultRetcode(),
                  trade.ResultRetcodeDescription(), lot, sl);
      return false;
   }

   g_units      = 1;
   g_baseLot    = lot;
   g_initRisk   = stopDist;
   g_lastAdd    = entry;
   g_entryAvg   = entry;
   g_posDir     = sig;
   g_dayTrades++;

   LogTrade(sig > 0 ? "BUY" : "SELL", "pivotal break", lot, entry, 0);
   PrintFormat("[ENTRY] %s lot=%.2f entry=%.2f sl=%.2f stop=%.2f risk=%.2f (%.2f%% eq) primary=%d",
               sig > 0 ? "BUY" : "SELL", lot, entry, sl, stopDist, actualRisk,
               actualRisk / equity * 100.0, g_primary);
   return true;
}

//+------------------------------------------------------------------+
//| Manage an open position: stop, trail, trend exit, pyramiding     |
//+------------------------------------------------------------------+
void ManagePosition()
{
   int dir; double vol, avg, sl; ulong ticket;
   if(!HasPosition(dir, vol, avg, sl, ticket)) return;

   if(InpCloseBeforeWeekend)
   {
      MqlDateTime dt;
      TimeToStruct(TimeCurrent(), dt);
      if(dt.day_of_week == 5 && dt.hour >= InpFridayCloseHour)
      {
         Print("[EXIT] Friday close flatten - closing all");
         CloseAllPositions("friday close");
         return;
      }
   }

   if(g_units == 0)
   {
      // reattached after restart
      g_units = 1;
      g_baseLot = vol;
      g_entryAvg = avg;
      g_posDir = dir;
      if(g_initRisk <= 0 && sl > 0) g_initRisk = MathAbs(avg - sl);
      if(g_lastAdd == 0) g_lastAdd = avg;
   }

   double price = (dir > 0) ? SymbolInfoDouble(_Symbol, SYMBOL_BID)
                            : SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   if(g_initRisk <= 0) return;

   double rMult = dir * (price - avg) / g_initRisk;

   // --- protect winning probe: move stop to break-even at +1R --------
   if(InpBreakEvenEnabled && rMult >= InpBreakEvenR)
   {
      double beSL = avg + dir * (InpBreakEvenBufferPts * g_point);
      if((dir > 0 && beSL < price) || (dir < 0 && beSL > price))
         ModifyAllStops(beSL);
   }

   // --- trail on secondary structure: Livermore sits tight -----------
   if(rMult >= InpTrailStartR)
   {
      double secATR = ATRof(g_hATRsec, InpSecondaryTF, 1);
      if(secATR > 0)
      {
         double newSL = 0;
         if(dir > 0)
         {
            for(int i = 0; i < ArraySize(g_secLo); i++)
            {
               if(g_secLo[i].shift >= 1 + InpSwingRight && g_secLo[i].price < price)
               {
                  newSL = g_secLo[i].price - InpTrailBufferATR * secATR;
                  break;
               }
            }
            if(newSL > 0 && newSL < price) ModifyAllStops(newSL);
         }
         else
         {
            for(int i = 0; i < ArraySize(g_secHi); i++)
            {
               if(g_secHi[i].shift >= 1 + InpSwingRight && g_secHi[i].price > price)
               {
                  newSL = g_secHi[i].price + InpTrailBufferATR * secATR;
                  break;
               }
            }
            if(newSL > 0 && newSL > price) ModifyAllStops(newSL);
         }
      }
   }

   // --- Dow: close when the primary trend is proven reversed ---------
   if(InpExitOnTrendBreak && g_primary != 0 && g_primary != dir)
   {
      PrintFormat("[EXIT] primary trend flipped against %s - closing all", dir > 0 ? "long" : "short");
      CloseAllPositions("primary trend flip");
      return;
   }

   // --- Livermore: pyramid while the trade proves itself -------------
   if(!InpEnablePyramid) return;
   if(g_units >= InpMaxUnits) return;

   string pyrBlock;
   if(GuardBlocked(pyrBlock)) return;

   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   if(equity < InpEquityPerUnit * g_units) return;

   double step = (g_units == 1) ? InpAddStep1R : InpAddStep2R;
   if(rMult < step) return;

   bool better = (dir > 0) ? (price > g_lastAdd) : (price < g_lastAdd);
   if(!better) return;   // never add at a worse price

   double atr = ATRof(g_hATRent, InpEntryTF, 1);
   if(atr <= 0) return;
   double pivHigh, pivLow;
   if(!PivotRange(1, InpPivotLookback, pivHigh, pivLow)) return;

   bool pivotOK = (dir > 0) ? (price > pivHigh + InpBreakBufferATR * atr)
                            : (price < pivLow - InpBreakBufferATR * atr);
   if(!pivotOK) return;

   double addLot = NormalizeLot(MathMax(g_volMin, g_baseLot));
   double newVol = vol + addLot;
   double newAvg = (avg * vol + price * addLot) / newVol;

   double budget = (InpRiskMode == RISK_PERCENT) ? equity * InpRiskPercent / 100.0 : InpFixedRiskUSD;
   if(budget > InpMaxRiskUSD) budget = InpMaxRiskUSD;
   double maxStopAtMinLot = budget / LossPerPriceUnit(g_volMin);

   double newSL = (dir > 0) ? MathMax(sl, newAvg - maxStopAtMinLot * 0.9)
                            : MathMin(sl, newAvg + maxStopAtMinLot * 0.9);
   double totalRisk = StopToMoney(MathAbs(newAvg - newSL), newVol);
   double cap = equity * InpMaxTotalRiskPercent / 100.0;
   if(totalRisk > cap)
   {
      if(InpVerbose)
         PrintFormat("[PYRAMID] blocked: total risk %.2f > cap %.2f", totalRisk, cap);
      return;
   }

   double addMargin = 0.0;
   ENUM_ORDER_TYPE addType = (dir > 0) ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   if(OrderCalcMargin(addType, _Symbol, addLot, price, addMargin))
   {
      if(AccountInfoDouble(ACCOUNT_MARGIN_FREE) - addMargin < InpMinFreeMarginUSD)
         return;
   }

   string cmt = StringFormat("%s ADD%d", InpComment, g_units + 1);
   bool ok = (dir > 0) ? trade.Buy(addLot, _Symbol, 0.0, NormalizePrice(newSL), 0.0, cmt)
                       : trade.Sell(addLot, _Symbol, 0.0, NormalizePrice(newSL), 0.0, cmt);
   if(ok)
   {
      g_units++;
      g_lastAdd = price;
      g_entryAvg = newAvg;
      ModifyAllStops(newSL);
      LogTrade(dir > 0 ? "ADD_BUY" : "ADD_SELL", "continuous pivotal point", addLot, price, 0);
      PrintFormat("[PYRAMID] unit %d added lot=%.2f @%.2f newSL=%.2f totalRisk=%.2f/%.2f",
                  g_units, addLot, price, newSL, totalRisk, cap);
   }
}

//+------------------------------------------------------------------+
//| Track consecutive losses and reset state when flat               |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD) return;
   if(trans.symbol != _Symbol) return;

   ulong deal = trans.deal;
   if(deal == 0) return;
   if(!HistoryDealSelect(deal)) return;
   if((long)HistoryDealGetInteger(deal, DEAL_MAGIC) != InpMagic) return;

   long entry = HistoryDealGetInteger(deal, DEAL_ENTRY);
   if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_OUT_BY && entry != DEAL_ENTRY_INOUT) return;

   double pl = HistoryDealGetDouble(deal, DEAL_PROFIT)
             + HistoryDealGetDouble(deal, DEAL_SWAP)
             + HistoryDealGetDouble(deal, DEAL_COMMISSION);
   if(pl < 0) g_consecLosses++;
   else       g_consecLosses = 0;

   // If nothing is left open the Livermore cycle is over. When a position
   // survives (e.g. a pyramid add) the R reference must NOT be recomputed:
   // doing so would shrink R every time the stop trails and inflate the
   // R-multiple, which would trigger runaway adds.
   int dir; double vol, avg, sl; ulong tk;
   if(!HasPosition(dir, vol, avg, sl, tk))
   {
      g_units = 0; g_baseLot = 0; g_initRisk = 0; g_lastAdd = 0; g_entryAvg = 0; g_posDir = 0;
   }
}

//+------------------------------------------------------------------+
//| Dashboard                                                        |
//+------------------------------------------------------------------+
void PanelLine(string name, string text, int row, color clr)
{
   if(!InpShowPanel) return;
   string obj = "DLX_" + name;
   if(ObjectFind(0, obj) < 0)
   {
      ObjectCreate(0, obj, OBJ_LABEL, 0, 0, 0);
      ObjectSetInteger(0, obj, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, obj, OBJPROP_XDISTANCE, 12);
      ObjectSetInteger(0, obj, OBJPROP_YDISTANCE, 18 + row * 16);
      ObjectSetInteger(0, obj, OBJPROP_FONTSIZE, 9);
      ObjectSetString(0, obj, OBJPROP_FONT, "Consolas");
      ObjectSetInteger(0, obj, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, obj, OBJPROP_BACK, false);
   }
   ObjectSetString(0, obj, OBJPROP_TEXT, text);
   ObjectSetInteger(0, obj, OBJPROP_COLOR, clr);
}

void UpdatePanel()
{
   if(!InpShowPanel) return;
   if(MQLInfoInteger(MQL_TESTER) && !MQLInfoInteger(MQL_VISUAL_MODE)) return;

   int dir; double vol, avg, sl; ulong tk;
   bool has = HasPosition(dir, vol, avg, sl, tk);
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);

   string pStr = (g_primary > 0) ? "UP" : ((g_primary < 0) ? "DOWN" : "UNDEFINED");
   int sec = SecondaryTrend();
   string sStr = (sec > 0) ? "UP" : ((sec < 0) ? "DOWN" : "FLAT");

   double rMult = 0;
   if(has && g_initRisk > 0)
      rMult = dir * ((dir > 0 ? SymbolInfoDouble(_Symbol, SYMBOL_BID)
                             : SymbolInfoDouble(_Symbol, SYMBOL_ASK)) - avg) / g_initRisk;

   PanelLine("t0", "DOW + LIVERMORE  " + _Symbol, 0, clrWhite);
   PanelLine("t1", StringFormat("Primary %-9s  (%s)", pStr, TFName(InpPrimaryTF)), 1, clrSilver);
   PanelLine("t2", StringFormat("Secondary %-7s  (%s)", sStr, TFName(InpSecondaryTF)), 2, clrSilver);
   PanelLine("t3", StringFormat("Equity %.2f   Units %d/%d", eq, g_units, InpMaxUnits), 3, clrSilver);
   if(has)
      PanelLine("t4", StringFormat("%s %.2f @ %.2f  %.2fR", dir > 0 ? "LONG" : "SHORT", vol, avg, rMult),
                4, rMult >= 0 ? clrLime : clrTomato);
   else
      PanelLine("t4", "Flat - waiting for a pivotal point", 4, clrGray);
   PanelLine("t5", StringFormat("Day P/L %.2f   ConsecL %d", eq - g_dayStartEquity, g_consecLosses), 5, clrSilver);
   PanelLine("t6", g_halted ? ("HALTED: " + g_haltReason) : ("Last skip: " + g_lastSkip),
             6, g_halted ? clrRed : clrDimGray);
   ChartRedraw(0);
}

//+------------------------------------------------------------------+
//| Init                                                             |
//+------------------------------------------------------------------+
string   g_lockKey = "";
datetime g_lastHeartbeat = 0;

void WriteStatusHeartbeat(bool force = false)
{
   if(MQLInfoInteger(MQL_TESTER) || InpStatusLogFile == "") return;
   datetime now = TimeCurrent();
   if(!force && g_lastHeartbeat > 0 && (now - g_lastHeartbeat) < 60) return;
   g_lastHeartbeat = now;

   int h = FileOpen(InpStatusLogFile, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(h == INVALID_HANDLE) return;
   FileSeek(h, 0, SEEK_END);

   double eq  = AccountInfoDouble(ACCOUNT_EQUITY);
   double bal = AccountInfoDouble(ACCOUNT_BALANCE);
   double cap = (InpRiskMode == RISK_PERCENT) ? MathMin(eq * InpRiskPercent / 100.0, InpMaxRiskUSD)
                                              : MathMin(InpFixedRiskUSD, InpMaxRiskUSD);
   string pStr = (g_primary > 0) ? "UP" : ((g_primary < 0) ? "DN" : "--");
   int dir; double vol, avg, sl; ulong tk;
   string posStr = HasPosition(dir, vol, avg, sl, tk) ? (dir > 0 ? "long" : "short") : "flat";
   string note = (g_lastSkip != "") ? g_lastSkip : "ready";

   string line = StringFormat("%s | eq=%.2f bal=%.2f | cap=%.2f | P=%s | %s | u=%d | %s\r\n",
                              TimeToString(now, TIME_DATE | TIME_SECONDS),
                              eq, bal, cap, pStr, posStr, g_units, note);
   FileWriteString(h, line);
   FileClose(h);
}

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
   g_lockKey = StringFormat("DLX_LOCK_%I64d_%I64d_%s", AccountInfoInteger(ACCOUNT_LOGIN), InpMagic, _Symbol);
   if(StringLen(g_lockKey) > 63)
      g_lockKey = StringSubstr(g_lockKey, 0, 63);
   long me = ChartID();
   if(GlobalVariableCheck(g_lockKey))
   {
      long holder = (long)MathRound(GlobalVariableGet(g_lockKey));
      if(holder != me && holder > 0 && IsChartIdOpen(holder))
         return false;
   }
   GlobalVariableSet(g_lockKey, (double)me);
   return true;
}

void ReleaseInstanceLock()
{
   if(MQLInfoInteger(MQL_TESTER) || g_lockKey == "") return;
   if(!GlobalVariableCheck(g_lockKey)) return;
   long holder = (long)MathRound(GlobalVariableGet(g_lockKey));
   if(holder == ChartID())
      GlobalVariableDel(g_lockKey);
}

int OnInit()
{
   g_ready = false;

   if(!SymbolSelect(_Symbol, true))
   {
      Print("[INIT] symbol unavailable");
      return INIT_FAILED;
   }

   g_point      = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   g_digits     = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   g_tickSize   = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   g_tickValue  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   g_contract   = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_CONTRACT_SIZE);
   g_volMin     = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   g_volMax     = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   g_volStep    = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   g_stopsLevel = (int)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   g_netting    = (AccountInfoInteger(ACCOUNT_MARGIN_MODE) == ACCOUNT_MARGIN_MODE_RETAIL_NETTING);

   if(g_tickSize <= 0 || g_tickValue <= 0 || g_volMin <= 0)
   {
      Print("[INIT] broker specification incomplete - aborting");
      return INIT_FAILED;
   }

   g_lossPerPriceUnit = g_volMin * (g_tickValue / g_tickSize);

   g_hATRprim = iATR(_Symbol, InpPrimaryTF, InpATRPeriod);
   g_hATRsec  = iATR(_Symbol, InpSecondaryTF, InpATRPeriod);
   g_hATRent  = iATR(_Symbol, InpEntryTF, InpATRPeriod);
   if(g_hATRprim == INVALID_HANDLE || g_hATRsec == INVALID_HANDLE || g_hATRent == INVALID_HANDLE)
   {
      Print("[INIT] cannot create ATR handles");
      return INIT_FAILED;
   }

   if(InpEntryTF >= InpSecondaryTF || InpSecondaryTF >= InpPrimaryTF)
   {
      Print("[INIT] timeframe order must be Entry < Secondary < Primary");
      return INIT_FAILED;
   }

   if(InpRiskPercent <= 0.0 || InpRiskPercent > 3.0)
   {
      PrintFormat("[INIT] InpRiskPercent=%.2f out of safe range (0, 3.0]", InpRiskPercent);
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpDailyLossPercent <= 0.0 || InpDailyLossPercent > 10.0)
   {
      PrintFormat("[INIT] InpDailyLossPercent=%.2f out of safe range (0, 10.0]", InpDailyLossPercent);
      return INIT_PARAMETERS_INCORRECT;
   }
   if(InpMaxDrawdownPercent <= 0.0 || InpMaxDrawdownPercent > 25.0)
   {
      PrintFormat("[INIT] InpMaxDrawdownPercent=%.2f out of safe range (0, 25.0]", InpMaxDrawdownPercent);
      return INIT_PARAMETERS_INCORRECT;
   }
   if(!MQLInfoInteger(MQL_TESTER) &&
      AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL &&
      !InpAllowRealAccount)
   {
      Print("[INIT] REAL account blocked by DEMO-only default (set InpAllowRealAccount=true only after validation)");
      return INIT_FAILED;
   }

   if(!AcquireInstanceLock())
   {
      PrintFormat("[INIT] Duplicate EA instance blocked on %s magic=%I64d", _Symbol, InpMagic);
      return INIT_FAILED;
   }

   trade.SetExpertMagicNumber((ulong)InpMagic);
   trade.SetDeviationInPoints(20);
   trade.SetTypeFillingBySymbol(_Symbol);

   g_peakEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   g_dayStamp = 0;
   UpdateDayContext();
   LoadNews();
   RefreshSwingCache();

   // Seed the sticky primary trend with the current structure so the EA does
   // not spend the first two primary bars in an undefined state.
   g_primary = RawTrend(g_primHi, g_primLo, 1);
   g_primaryCnt = 0;
   g_lastPrimaryBar = iTime(_Symbol, InpPrimaryTF, 0);
   PrintFormat("[DOW] primary trend seeded: %s",
               g_primary > 0 ? "UP" : (g_primary < 0 ? "DOWN" : "UNDEFINED"));

   // ---- capital reality check -------------------------------------
   // Estimate the stop the EA will actually use from recent bar ranges
   // rather than from a fixed assumption.
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double avgRange = 0;
   MqlRates rr[];
   int got = CopyRates(_Symbol, InpEntryTF, 1, 50, rr);
   if(got > 0)
   {
      double s = 0;
      for(int i = 0; i < got; i++) s += (rr[i].high - rr[i].low);
      avgRange = s / got;
   }
   double typicalStop = avgRange * 1.20;   // breakout-bar stop + buffer
   double lossAtMinLot = StopToMoney(typicalStop, g_volMin);
   double neededAtRisk = (InpRiskPercent > 0) ? lossAtMinLot * 100.0 / InpRiskPercent : 0.0;

   Print("========================================================");
   PrintFormat(" DOW + LIVERMORE  |  %s  |  %s / %s / %s",
               _Symbol, TFName(InpPrimaryTF), TFName(InpSecondaryTF), TFName(InpEntryTF));
   PrintFormat(" Account %.2f %s   min lot %.4f   loss per 1.00 price move = %.2f",
               eq, AccountInfoString(ACCOUNT_CURRENCY), g_volMin, LossPerPriceUnit(g_volMin));
   PrintFormat(" Average %s bar range = %.2f  ->  typical stop ~ %.2f",
               TFName(InpEntryTF), avgRange, typicalStop);
   PrintFormat(" At the %.4f minimum lot that stop risks %.2f = %.1f%% of equity.",
               g_volMin, lossAtMinLot, (eq > 0) ? lossAtMinLot / eq * 100.0 : 0.0);
   PrintFormat(" To risk %.2f%% per trade you need about %.0f %s.",
               InpRiskPercent, neededAtRisk, AccountInfoString(ACCOUNT_CURRENCY));
   if(eq < neededAtRisk * 0.95)
   {
      Print(" --------------------------------------------------------");
      PrintFormat(" UNDER-CAPITALISED: %.0f %s available, ~%.0f %s needed.",
                  eq, AccountInfoString(ACCOUNT_CURRENCY),
                  neededAtRisk, AccountInfoString(ACCOUNT_CURRENCY));
      Print(" The EA will REFUSE signals whose stop does not fit the risk budget.");
      Print(" This is intentional. Options:");
      Print("   1) use a broker whose XAUUSD minimum lot is 0.001, or");
      Print("   2) fund the account to the level above, or");
      Print("   3) run it on a demo account until it is funded.");
   }
   Print("========================================================");

   g_ready = true;
   WriteStatusHeartbeat(true);
   EventSetTimer(5);
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   ReleaseInstanceLock();
   EventKillTimer();
   ObjectsDeleteAll(0, "DLX_");
   ChartRedraw(0);
}

void OnTimer()
{
   UpdatePanel();
   WriteStatusHeartbeat(false);
}

//+------------------------------------------------------------------+
//| Main                                                             |
//+------------------------------------------------------------------+
void OnTick()
{
   if(!g_ready) return;

   UpdateDayContext();

   // refresh structural caches only when a new bar appears
   static datetime lastEntryBar = 0;
   datetime entryBar = iTime(_Symbol, InpEntryTF, 0);
   bool newEntryBar = (entryBar != lastEntryBar);
   if(newEntryBar)
   {
      lastEntryBar = entryBar;
      RefreshSwingCache();
      UpdatePrimaryTrend();
   }

   ManagePosition();

   int dir; double vol, avg, sl; ulong tk;
   if(HasPosition(dir, vol, avg, sl, tk))
      return;

   if(!newEntryBar) return;   // evaluate setups once per closed entry bar

   string reason;
   if(GuardBlocked(reason))
   {
      NoteSkip(reason);
      WriteStatusHeartbeat(true);
      return;
   }

   TryEntry();
   WriteStatusHeartbeat(true);
   UpdatePanel();
}
//+------------------------------------------------------------------+
