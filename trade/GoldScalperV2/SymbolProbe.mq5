//+------------------------------------------------------------------+
//| SymbolProbe.mq5 -- Export available symbols to file               |
//+------------------------------------------------------------------+
#property version "1.00"
#property strict

void OnStart()
{
   int h = FileOpen("symbol_probe.txt", FILE_WRITE | FILE_TXT | FILE_ANSI);
   if(h == INVALID_HANDLE)
   {
      Print("SymbolProbe: cannot open file");
      return;
   }

   int total = SymbolsTotal(true);
   FileWrite(h, "TOTAL_SYMBOLS=", total);
   FileWrite(h, "ACCOUNT=", AccountInfoInteger(ACCOUNT_LOGIN));
   FileWrite(h, "SERVER=", AccountInfoString(ACCOUNT_SERVER));
   FileWrite(h, "BALANCE=", DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2));

   for(int i = 0; i < total; i++)
   {
      string name = SymbolName(i, true);
      if(StringFind(name, "XAU") >= 0 || StringFind(name, "GOLD") >= 0 ||
         StringFind(name, "XAG") >= 0 || StringFind(name, "SILVER") >= 0)
      {
         FileWrite(h, "METAL:", name,
                   " digits=", (int)SymbolInfoInteger(name, SYMBOL_DIGITS),
                   " spread=", (long)SymbolInfoInteger(name, SYMBOL_SPREAD),
                   " volMin=", DoubleToString(SymbolInfoDouble(name, SYMBOL_VOLUME_MIN), 4));
      }
   }
   FileClose(h);
   Print("SymbolProbe: done, total=", total);
}
//+------------------------------------------------------------------+
