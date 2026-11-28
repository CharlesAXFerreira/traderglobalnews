//+------------------------------------------------------------------+
//| TGN_Escritorio.mq5                                               |
//| TraderGlobalNews - Escritório virtual                            |
//|                                                                  |
//| O que este robô faz:                                             |
//|  - SÓ LÊ os números da sua conta (saldo, resultado, posições).   |
//|  - Envia esses números a cada minuto para o escritório virtual.  |
//|  - NÃO abre, fecha nem altera operações.                         |
//|  - NÃO precisa e NUNCA pede a sua senha do MT5.                  |
//|                                                                  |
//| Instalação: veja mt5/LEIA-ME.md                                  |
//+------------------------------------------------------------------+
#property copyright "TraderGlobalNews"
#property link      "https://www.traderglobalnews.com.br/escritorio.html"
#property version   "1.01"
#property description "Envia os resultados da conta para o Escritório virtual do TraderGlobalNews. Só leitura: não opera e não usa senha."

input string InpCodigo    = "";   // Código de conexão (você recebe do TraderGlobalNews)
input int    InpIntervalo = 60;   // Enviar a cada quantos segundos (mínimo 30)

// Endereço do banco do escritório. Preenchido pelo TraderGlobalNews; a chave "anon" é pública por natureza.
string URL_BANCO  = "https://twioekostttbmgxiwcdd.supabase.co";
string CHAVE_ANON = "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY";

int    g_falhas = 0;

//+------------------------------------------------------------------+
int OnInit()
  {
   if(StringLen(InpCodigo) != 64)
     {
      Alert("TGN Escritório: cole o código de conexão (64 letras e números) nas configurações do robô.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(MQLInfoInteger(MQL_TESTER))
     {
      Print("TGN Escritório: no testador de estratégia o robô não envia nada.");
      return(INIT_SUCCEEDED);
     }
   EventSetTimer(MathMax(30, InpIntervalo));
   Enviar();
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason) { EventKillTimer(); }
void OnTimer() { Enviar(); }
void OnTick() { }

//+------------------------------------------------------------------+
string Esc(string s)
  {
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\n", " ");
   StringReplace(s, "\r", " ");
   return s;
  }

string Num(double v, int d = 2) { return DoubleToString(v, d); }

string DataISO(datetime t)
  {
   string s = TimeToString(t, TIME_DATE);   // 2026.11.28
   StringReplace(s, ".", "-");              // 2026-11-28
   return s;
  }

datetime InicioDoDia(datetime t)
  {
   MqlDateTime m; TimeToStruct(t, m);
   m.hour = 0; m.min = 0; m.sec = 0;
   return StructToTime(m);
  }

//+------------------------------------------------------------------+
void Enviar()
  {
   datetime agora   = TimeCurrent();
   datetime hoje    = InicioDoDia(agora);
   MqlDateTime md; TimeToStruct(agora, md);
   int dias_semana  = (md.day_of_week + 6) % 7;            // segunda = 0
   datetime semana  = hoje - dias_semana * 86400;
   MqlDateTime mm = md; mm.day = 1; mm.hour = 0; mm.min = 0; mm.sec = 0;
   datetime mes     = StructToTime(mm);
   datetime corte_curva = hoje - 59 * 86400;

   double lucro_hoje = 0, lucro_semana = 0, lucro_mes = 0, lucro_total = 0, depositos = 0;
   int trades = 0, ganhos = 0;

   // curva de saldo diária e drawdown máximo do saldo
   double saldo_corrido = 0, pico = 0, dd_max = 0;
   string curva = "";
   datetime dia_atual = 0;
   double saldo_dia = 0;
   bool tem_dia = false;

   if(HistorySelect(0, agora + 86400))
     {
      int total = HistoryDealsTotal();
      for(int i = 0; i < total; i++)
        {
         ulong tk = HistoryDealGetTicket(i);
         if(tk == 0) continue;
         long     tipo  = HistoryDealGetInteger(tk, DEAL_TYPE);
         long     entry = HistoryDealGetInteger(tk, DEAL_ENTRY);
         datetime t     = (datetime)HistoryDealGetInteger(tk, DEAL_TIME);
         double   v     = HistoryDealGetDouble(tk, DEAL_PROFIT)
                          + HistoryDealGetDouble(tk, DEAL_SWAP)
                          + HistoryDealGetDouble(tk, DEAL_COMMISSION)
                          + HistoryDealGetDouble(tk, DEAL_FEE);

         datetime d = InicioDoDia(t);
         if(tem_dia && d != dia_atual && dia_atual >= corte_curva)
            curva += (StringLen(curva) ? "," : "") + "[\"" + DataISO(dia_atual) + "\"," + Num(saldo_dia) + "]";

         if(tipo == DEAL_TYPE_CREDIT || tipo == DEAL_TYPE_BONUS)
           {
            // crédito e bônus da corretora não são dinheiro do trader: ficam fora do saldo e dos depósitos
           }
         else if(tipo == DEAL_TYPE_BALANCE)
           {
            depositos     += HistoryDealGetDouble(tk, DEAL_PROFIT);
            saldo_corrido += HistoryDealGetDouble(tk, DEAL_PROFIT);
            pico = MathMax(pico, saldo_corrido);
           }
         else if(tipo == DEAL_TYPE_BUY || tipo == DEAL_TYPE_SELL)
           {
            saldo_corrido += v;
            if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_INOUT || entry == DEAL_ENTRY_OUT_BY)
              {
               trades++;
               if(v > 0) ganhos++;
              }
            lucro_total += v;
            if(t >= hoje)   lucro_hoje   += v;
            if(t >= semana) lucro_semana += v;
            if(t >= mes)    lucro_mes    += v;
            if(pico > 0) dd_max = MathMax(dd_max, (pico - saldo_corrido) / pico * 100.0);
            pico = MathMax(pico, saldo_corrido);
           }
         else
           {
            saldo_corrido += v;   // taxas, juros, correções
           }
         dia_atual = d; saldo_dia = saldo_corrido; tem_dia = true;
        }
      if(tem_dia && dia_atual >= corte_curva)
         curva += (StringLen(curva) ? "," : "") + "[\"" + DataISO(dia_atual) + "\"," + Num(saldo_dia) + "]";
     }

   // posições abertas
   string simbolos = "";
   int pos = PositionsTotal();
   for(int i = 0; i < pos && i < 20; i++)
     {
      string s = PositionGetSymbol(i);
      if(s != "" && StringFind(simbolos, s) < 0)
         simbolos += (StringLen(simbolos) ? ", " : "") + s;
     }

   long modo = AccountInfoInteger(ACCOUNT_TRADE_MODE);
   string tipo_conta = modo == ACCOUNT_TRADE_MODE_DEMO ? "demo" : (modo == ACCOUNT_TRADE_MODE_CONTEST ? "concurso" : "real");

   string dados = "{"
      + "\"corretora\":\""  + Esc(AccountInfoString(ACCOUNT_COMPANY)) + "\","
      + "\"tipo\":\""       + tipo_conta + "\","
      + "\"moeda\":\""      + Esc(AccountInfoString(ACCOUNT_CURRENCY)) + "\","
      + "\"alavancagem\":"  + IntegerToString(AccountInfoInteger(ACCOUNT_LEVERAGE)) + ","
      + "\"saldo\":"        + Num(AccountInfoDouble(ACCOUNT_BALANCE)) + ","
      + "\"patrimonio\":"   + Num(AccountInfoDouble(ACCOUNT_EQUITY)) + ","
      + "\"lucro_aberto\":" + Num(AccountInfoDouble(ACCOUNT_PROFIT)) + ","
      + "\"posicoes\":"     + IntegerToString(pos) + ","
      + "\"lucro_hoje\":"   + Num(lucro_hoje) + ","
      + "\"lucro_semana\":" + Num(lucro_semana) + ","
      + "\"lucro_mes\":"    + Num(lucro_mes) + ","
      + "\"lucro_total\":"  + Num(lucro_total) + ","
      + "\"depositos\":"    + Num(depositos) + ","
      + "\"drawdown_max_pct\":" + Num(dd_max) + ","
      + "\"trades\":"       + IntegerToString(trades) + ","
      + "\"trades_ganhos\":" + IntegerToString(ganhos) + ","
      + "\"simbolos\":\""   + Esc(simbolos) + "\","
      + "\"curva\":["       + curva + "]"
      + "}";
   string corpo = "{\"p_token\":\"" + InpCodigo + "\",\"p_dados\":" + dados + "}";

   char envio[], resposta[];
   StringToCharArray(corpo, envio, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(envio, ArraySize(envio) - 1);   // tira o zero do final
   string cab = "Content-Type: application/json\r\n"
                + "apikey: " + CHAVE_ANON + "\r\n";
   if(StringFind(CHAVE_ANON, "eyJ") == 0)      // chave antiga (JWT) também vai no Authorization
      cab += "Authorization: Bearer " + CHAVE_ANON + "\r\n";
   string cab_resp;
   ResetLastError();
   int st = WebRequest("POST", URL_BANCO + "/rest/v1/rpc/enviar_resultado", cab, 10000, envio, resposta, cab_resp);

   if(st == -1)
     {
      int e = GetLastError();
      if(g_falhas++ % 10 == 0)
         Print("TGN Escritório: não consegui enviar (erro ", e, "). Em Ferramentas > Opções > Expert Advisors, marque ",
               "'Permitir WebRequest' e adicione ", URL_BANCO);
      return;
     }
   if(st != 200)
     {
      if(g_falhas++ % 10 == 0)
         Print("TGN Escritório: o servidor respondeu ", st, ": ", CharArrayToString(resposta, 0, WHOLE_ARRAY, CP_UTF8));
      return;
     }
   if(g_falhas > 0) Print("TGN Escritório: conexão voltou.");
   g_falhas = 0;
   Comment("TGN Escritório: enviado às ", TimeToString(TimeLocal(), TIME_MINUTES));
  }

//+------------------------------------------------------------------+
