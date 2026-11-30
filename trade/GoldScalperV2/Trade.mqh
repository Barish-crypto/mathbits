//+------------------------------------------------------------------+
//| Trade.mqh -- Minimal CTrade-compatible implementation             |
//| Provides the subset of CTrade API used by GOLD SCALPER V2         |
//| Implemented with native MQL5 OrderSend / PositionModify           |
//+------------------------------------------------------------------+
#ifndef GSV2_TRADE_MQH
#define GSV2_TRADE_MQH

class CTrade
{
private:
   ulong  m_magic;
   ulong  m_deviation;
   ENUM_ORDER_TYPE_FILLING m_filling;
   MqlTradeRequest m_last_request;
   MqlTradeResult  m_last_result;

public:
   CTrade() : m_magic(0), m_deviation(0), m_filling(ORDER_FILLING_RETURN)
   {
      ZeroMemory(m_last_request);
      ZeroMemory(m_last_result);
   }

   void SetExpertMagicNumber(ulong magic) { m_magic = magic; }
   void SetDeviationInPoints(ulong dev)   { m_deviation = dev; }

   // SYMBOL_FILLING_MODE is a bitmask. Prefer FOK, then IOC, otherwise RETURN.
   // One mode only: do not retry a second filling mode after a live send.
   void SetTypeFillingBySymbol(const string symbol)
   {
      int filling = (int)SymbolInfoInteger(symbol, SYMBOL_FILLING_MODE);
      if((filling & SYMBOL_FILLING_FOK) == SYMBOL_FILLING_FOK)
         m_filling = ORDER_FILLING_FOK;
      else if((filling & SYMBOL_FILLING_IOC) == SYMBOL_FILLING_IOC)
         m_filling = ORDER_FILLING_IOC;
      else
         m_filling = ORDER_FILLING_RETURN;
   }

   ulong ResultDeal()   const { return m_last_result.deal; }
   uint  ResultRetcode() const { return m_last_result.retcode; }

   string ResultRetcodeDescription() const
   {
      return StringFormat("retcode=%u", (uint)m_last_result.retcode);
   }

   double ResultPrice()  const { return m_last_result.price; }
   double ResultVolume() const { return m_last_result.volume; }

private:
   bool Send(MqlTradeRequest &req)
   {
      ZeroMemory(m_last_result);
      bool ok = OrderSend(req, m_last_result);
      if(!ok)
         PrintFormat("CTrade::OrderSend failed, lastError=%d", GetLastError());
      return ok;
   }

   bool IsRetcodeSuccess(uint rc) const
   {
      return (rc == TRADE_RETCODE_DONE || rc == TRADE_RETCODE_PLACED ||
              rc == TRADE_RETCODE_DONE_PARTIAL);
   }

public:
   bool Buy(double volume, const string symbol, double price = 0.0,
            double sl = 0.0, double tp = 0.0, const string comment = "")
   {
      MqlTradeRequest req;
      ZeroMemory(req);
      req.action   = TRADE_ACTION_DEAL;
      req.symbol   = symbol;
      req.volume   = volume;
      req.type     = ORDER_TYPE_BUY;
      req.price    = (price > 0.0) ? price : SymbolInfoDouble(symbol, SYMBOL_ASK);
      req.sl       = sl;
      req.tp       = tp;
      req.deviation = m_deviation;
      req.magic    = m_magic;
      req.comment  = comment;
      req.type_time = ORDER_TIME_GTC;
      SetTypeFillingBySymbol(symbol);
      req.type_filling = m_filling;
      return (Send(req) && IsRetcodeSuccess((uint)m_last_result.retcode));
   }

   bool Sell(double volume, const string symbol, double price = 0.0,
             double sl = 0.0, double tp = 0.0, const string comment = "")
   {
      MqlTradeRequest req;
      ZeroMemory(req);
      req.action   = TRADE_ACTION_DEAL;
      req.symbol   = symbol;
      req.volume   = volume;
      req.type     = ORDER_TYPE_SELL;
      req.price    = (price > 0.0) ? price : SymbolInfoDouble(symbol, SYMBOL_BID);
      req.sl       = sl;
      req.tp       = tp;
      req.deviation = m_deviation;
      req.magic    = m_magic;
      req.comment  = comment;
      req.type_time = ORDER_TIME_GTC;
      SetTypeFillingBySymbol(symbol);
      req.type_filling = m_filling;
      return (Send(req) && IsRetcodeSuccess((uint)m_last_result.retcode));
   }

   bool PositionClose(ulong position)
   {
      if(!PositionSelectByTicket(position)) return false;
      string symbol = PositionGetString(POSITION_SYMBOL);
      long type = PositionGetInteger(POSITION_TYPE);
      MqlTradeRequest req;
      ZeroMemory(req);
      req.action   = TRADE_ACTION_DEAL;
      req.position = position;
      req.symbol   = symbol;
      req.volume   = PositionGetDouble(POSITION_VOLUME);
      req.type     = (type == POSITION_TYPE_BUY) ? ORDER_TYPE_SELL : ORDER_TYPE_BUY;
      req.price    = (type == POSITION_TYPE_BUY)
                     ? SymbolInfoDouble(symbol, SYMBOL_BID)
                     : SymbolInfoDouble(symbol, SYMBOL_ASK);
      req.deviation = m_deviation;
      req.magic    = m_magic;
      req.type_time = ORDER_TIME_GTC;
      SetTypeFillingBySymbol(symbol);
      req.type_filling = m_filling;
      return (Send(req) && IsRetcodeSuccess((uint)m_last_result.retcode));
   }

   bool PositionModify(ulong position, const string symbol, double sl, double tp)
   {
      MqlTradeRequest req;
      ZeroMemory(req);
      req.action   = TRADE_ACTION_SLTP;
      req.position = position;
      req.symbol   = symbol;
      req.sl       = sl;
      req.tp       = tp;
      req.magic    = m_magic;
      return (Send(req) && IsRetcodeSuccess((uint)m_last_result.retcode));
   }
};

#endif
//+------------------------------------------------------------------+
