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
#property version   "1.04"
#property description "Envia os resultados da conta para o Escritório virtual do TraderGlobalNews. Só leitura: não opera e não usa senha."

input string InpCodigo    = "";   // Código de conexão (você recebe do TraderGlobalNews)
input int    InpIntervalo = 60;   // Enviar a cada quantos segundos (mínimo 30)

// Endereço do banco do escritório. Preenchido pelo TraderGlobalNews; a chave "anon" é pública por natureza.
string URL_BANCO  = "https://twioekostttbmgxiwcdd.supabase.co";
string CHAVE_ANON = "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY";

int    g_falhas = 0;

// resumo por mês (o histórico vem em ordem de data, então o mês novo sempre entra no fim)
string m_chave[];
double m_ini[], m_fim[], m_luc[], m_dep[], m_saq[];
int    m_tr[], m_gan[];

int MesIdx(datetime t, double saldo_antes)
  {
   string k = StringSubstr(DataISO(t), 0, 7);
   int n = ArraySize(m_chave);
   if(n > 0 && m_chave[n - 1] == k) return n - 1;
   ArrayResize(m_chave, n + 1); ArrayResize(m_ini, n + 1); ArrayResize(m_fim, n + 1); ArrayResize(m_luc, n + 1);
   ArrayResize(m_dep, n + 1); ArrayResize(m_saq, n + 1); ArrayResize(m_tr, n + 1); ArrayResize(m_gan, n + 1);
   m_chave[n] = k; m_ini[n] = saldo_antes; m_fim[n] = saldo_antes; m_luc[n] = 0; m_dep[n] = 0; m_saq[n] = 0; m_tr[n] = 0; m_gan[n] = 0;
   return n;
  }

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
   datetime corte_curva = hoje - 365 * 86400;
   ArrayResize(m_chave, 0);

   double lucro_hoje = 0, lucro_semana = 0, lucro_mes = 0, lucro_total = 0, depositos = 0, saques = 0;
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

         if(tipo == DEAL_TYPE_CREDIT || tipo == DEAL_TYPE_BONUS)
           {
            // crédito e bônus da corretora não são dinheiro do trader: ficam fora do saldo e dos depósitos
            continue;
           }
         datetime d = InicioDoDia(t);
         if(tem_dia && d != dia_atual && dia_atual >= corte_curva)
            curva += (StringLen(curva) ? "," : "") + "[\"" + DataISO(dia_atual) + "\"," + Num(saldo_dia) + "]";

         int mi = MesIdx(t, saldo_corrido);
         if(tipo == DEAL_TYPE_BALANCE)
           {
            double b = HistoryDealGetDouble(tk, DEAL_PROFIT);
            if(b >= 0) { depositos += b; m_dep[mi] += b; }
            else       { saques -= b;    m_saq[mi] -= b; }
            saldo_corrido += b;
            pico = MathMax(pico, saldo_corrido);
           }
         else if(tipo == DEAL_TYPE_BUY || tipo == DEAL_TYPE_SELL)
           {
            saldo_corrido += v;
            if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_INOUT || entry == DEAL_ENTRY_OUT_BY)
              {
               trades++; m_tr[mi]++;
               if(v > 0) { ganhos++; m_gan[mi]++; }
              }
            lucro_total += v;
            m_luc[mi]   += v;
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
         m_fim[mi] = saldo_corrido;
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
      + "\"saques\":"       + Num(saques) + ","
      + "\"meses\":["       + Meses() + "],"
      + "\"drawdown_max_pct\":" + Num(dd_max) + ","
      + "\"trades\":"       + IntegerToString(trades) + ","
      + "\"trades_ganhos\":" + IntegerToString(ganhos) + ","
      + "\"simbolos\":\""   + Esc(simbolos) + "\","
      + "\"curva\":["       + curva + "],"
      + "\"relatorio\":"    + Relatorio()
      + "}";
   string corpo = "{\"p_token\":\"" + InpCodigo + "\",\"p_dados\":" + dados + "}";

   char resposta[];
   int st = Post("enviar_resultado", corpo, resposta);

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
   EnviarOperacoes();
  }

// POST para uma função do banco; devolve o código HTTP (-1 = sem conexão)
int Post(string funcao, string corpo, char &resposta[])
  {
   char envio[];
   StringToCharArray(corpo, envio, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(envio, ArraySize(envio) - 1);   // tira o zero do final
   string cab = "Content-Type: application/json\r\n"
                + "apikey: " + CHAVE_ANON + "\r\n";
   if(StringFind(CHAVE_ANON, "eyJ") == 0)      // chave antiga (JWT) também vai no Authorization
      cab += "Authorization: Bearer " + CHAVE_ANON + "\r\n";
   string cab_resp;
   ResetLastError();
   return WebRequest("POST", URL_BANCO + "/rest/v1/rpc/" + funcao, cab, 15000, envio, resposta, cab_resp);
  }

//+------------------------------------------------------------------+

//+------------------------------------------------------------------+
//| [["2026-11", saldo_inicio, saldo_fim, lucro, depositos, saques, trades, ganhos], ...]
//+------------------------------------------------------------------+
string Meses()
  {
   string out = "";
   int n = ArraySize(m_chave);
   for(int i = MathMax(0, n - 36); i < n; i++)
      out += (StringLen(out) ? "," : "") + "[\"" + m_chave[i] + "\"," + Num(m_ini[i]) + "," + Num(m_fim[i]) + "," + Num(m_luc[i]) + ","
             + Num(m_dep[i]) + "," + Num(m_saq[i]) + "," + IntegerToString(m_tr[i]) + "," + IntegerToString(m_gan[i]) + "]";
   return out;
  }
//+------------------------------------------------------------------+

//+------------------------------------------------------------------+
//| RELATÓRIO DETALHADO (versão 1.03)                                |
//| Por operação fechada: horário de entrada (hora de Brasília),     |
//| dia da semana, sessão do mercado, abertura de Tóquio, Londres e  |
//| Nova York, notícias de alto impacto do calendário do próprio MT5,|
//| ativo, compra/venda e tempo da operação. Últimos 30 dias e       |
//| últimos 12 meses. Recalculado a cada 15 minutos.                 |
//+------------------------------------------------------------------+
#define R_HORA   0     // 24 posições, hora de Brasília
#define R_DIA    24    // 7 posições, segunda = 0
#define R_SESS   31    // 5: Ásia, Londres, Londres+NY, Nova York, fora das sessões
#define R_ABER   36    // 4: abertura de Tóquio, de Londres, de NY, fora de abertura
#define R_NOT    40    // 2: perto de notícia forte, sem notícia
#define R_DIR    42    // 2: compra, venda
#define R_DUR    44    // 6: <5 min, 5-30 min, 30 min-2 h, 2-8 h, 8-24 h, mais de 1 dia
#define R_N      50

class Bloco
  {
public:
   double l[R_N]; int t[R_N]; int g[R_N];
   double luc, somaGan, somaPer, maiorGan, maiorPer, durSoma; int tr, gan;
   string sNome[]; double sL[]; int sT[], sG[];
   string eNome[]; string eMoeda[]; double eL[]; int eT[], eG[];
   void Zerar()
     {
      ArrayInitialize(l, 0); ArrayInitialize(t, 0); ArrayInitialize(g, 0);
      luc = somaGan = somaPer = maiorGan = maiorPer = durSoma = 0; tr = gan = 0;
      ArrayResize(sNome, 0); ArrayResize(sL, 0); ArrayResize(sT, 0); ArrayResize(sG, 0);
      ArrayResize(eNome, 0); ArrayResize(eMoeda, 0); ArrayResize(eL, 0); ArrayResize(eT, 0); ArrayResize(eG, 0);
     }
   void Slot(int i, double v) { l[i] += v; t[i]++; if(v > 0) g[i]++; }
   void Simbolo(string s, double v)
     {
      int n = ArraySize(sNome), i = 0;
      for(; i < n; i++) if(sNome[i] == s) break;
      if(i == n) { ArrayResize(sNome, n + 1); ArrayResize(sL, n + 1); ArrayResize(sT, n + 1); ArrayResize(sG, n + 1); sNome[n] = s; sL[n] = 0; sT[n] = 0; sG[n] = 0; }
      sL[i] += v; sT[i]++; if(v > 0) sG[i]++;
     }
   void Evento(string nome, string moeda, double v)
     {
      int n = ArraySize(eNome), i = 0;
      for(; i < n; i++) if(eNome[i] == nome && eMoeda[i] == moeda) break;
      if(i == n) { ArrayResize(eNome, n + 1); ArrayResize(eMoeda, n + 1); ArrayResize(eL, n + 1); ArrayResize(eT, n + 1); ArrayResize(eG, n + 1); eNome[n] = nome; eMoeda[n] = moeda; eL[n] = 0; eT[n] = 0; eG[n] = 0; }
      eL[i] += v; eT[i]++; if(v > 0) eG[i]++;
     }
   string Faixa(int a, int n)
     {
      string o = "";
      for(int i = a; i < a + n; i++) o += (i > a ? "," : "") + "[" + Num(l[i]) + "," + IntegerToString(t[i]) + "," + IntegerToString(g[i]) + "]";
      return "[" + o + "]";
     }
   string Json()
     {
      // ativos: os 12 com mais operações; eventos: os 15 de maior resultado (em módulo)
      string ss = "", ee = "";
      int n = ArraySize(sNome); bool usado[]; ArrayResize(usado, n); ArrayInitialize(usado, false);
      for(int k = 0; k < 12 && k < n; k++)
        {
         int b = -1; for(int i = 0; i < n; i++) if(!usado[i] && (b < 0 || sT[i] > sT[b])) b = i;
         usado[b] = true;
         ss += (k ? "," : "") + "[\"" + Esc(sNome[b]) + "\"," + Num(sL[b]) + "," + IntegerToString(sT[b]) + "," + IntegerToString(sG[b]) + "]";
        }
      n = ArraySize(eNome); ArrayResize(usado, n); ArrayInitialize(usado, false);
      for(int k = 0; k < 15 && k < n; k++)
        {
         int b = -1; for(int i = 0; i < n; i++) if(!usado[i] && (b < 0 || MathAbs(eL[i]) > MathAbs(eL[b]))) b = i;
         usado[b] = true;
         ee += (k ? "," : "") + "[\"" + Esc(eNome[b]) + "\",\"" + Esc(eMoeda[b]) + "\"," + Num(eL[b]) + "," + IntegerToString(eT[b]) + "," + IntegerToString(eG[b]) + "]";
        }
      return "{\"res\":[" + Num(luc) + "," + IntegerToString(tr) + "," + IntegerToString(gan) + "," + Num(somaGan) + "," + Num(somaPer) + ","
             + Num(maiorGan) + "," + Num(maiorPer) + "," + Num(tr ? durSoma / tr / 60.0 : 0, 1) + "]"
             + ",\"horas\":" + Faixa(R_HORA, 24) + ",\"dias\":" + Faixa(R_DIA, 7) + ",\"sessoes\":" + Faixa(R_SESS, 5)
             + ",\"aberturas\":" + Faixa(R_ABER, 4) + ",\"noticias\":" + Faixa(R_NOT, 2) + ",\"direcao\":" + Faixa(R_DIR, 2)
             + ",\"duracao\":" + Faixa(R_DUR, 6) + ",\"simbolos\":[" + ss + "],\"eventos\":[" + ee + "]}";
     }
  };

Bloco    g_b30, g_b365;
string   g_rel = "null";
datetime g_rel_t = 0;

// calendário: notícias de alto impacto (horário do servidor), ordenadas por hora
datetime c_t[]; string c_moeda[], c_nome[];
bool     c_ok = false;
datetime c_carregado = 0;

// horário de verão: EUA (2º domingo de março a 1º domingo de novembro) e Europa (último domingo de março a último de outubro)
datetime Domingo(int ano, int mes, int n)   // n>0: n-ésimo domingo; n=-1: último
  {
   MqlDateTime d; d.year = ano; d.mon = mes; d.day = 1; d.hour = 0; d.min = 0; d.sec = 0;
   datetime t = StructToTime(d); TimeToStruct(t, d);
   if(n > 0) return t + ((7 - d.day_of_week) % 7 + (n - 1) * 7) * 86400;
   MqlDateTime p = d; p.mon = mes + 1; if(p.mon > 12) { p.mon = 1; p.year++; }
   datetime fim = StructToTime(p) - 86400; TimeToStruct(fim, d);
   return fim - d.day_of_week * 86400;
  }
bool VeraoEUA(datetime utc) { MqlDateTime d; TimeToStruct(utc, d); return utc >= Domingo(d.year, 3, 2) + 7 * 3600 && utc < Domingo(d.year, 11, 1) + 6 * 3600; }
bool VeraoEU(datetime utc)  { MqlDateTime d; TimeToStruct(utc, d); return utc >= Domingo(d.year, 3, -1) + 3600 && utc < Domingo(d.year, 10, -1) + 3600; }

// fuso do servidor da corretora. A maioria usa GMT+2 no inverno e GMT+3 no verão dos EUA.
int g_fuso = 0;
int FusoServidor(datetime srv)
  {
   if(g_fuso == 2 * 3600 || g_fuso == 3 * 3600) return VeraoEUA(srv - 2 * 3600) ? 3 * 3600 : 2 * 3600;
   return g_fuso;
  }

void CarregarCalendario(datetime de)
  {
   ArrayResize(c_t, 0); ArrayResize(c_moeda, 0); ArrayResize(c_nome, 0);
   string moedas[] = {"USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD", "CNY"};
   datetime tt[]; string mm[], nn[]; int n = 0;
   for(int m = 0; m < ArraySize(moedas); m++)
     {
      MqlCalendarEvent evs[];
      if(CalendarEventByCurrency(moedas[m], evs) <= 0) continue;
      for(int e = 0; e < ArraySize(evs); e++)
        {
         if(evs[e].importance != CALENDAR_IMPORTANCE_HIGH) continue;
         MqlCalendarValue vals[];
         if(CalendarValueHistoryByEvent(evs[e].id, vals, de, 0) <= 0) continue;
         for(int v = 0; v < ArraySize(vals); v++)
           {
            ArrayResize(tt, n + 1); ArrayResize(mm, n + 1); ArrayResize(nn, n + 1);
            tt[n] = vals[v].time; mm[n] = moedas[m]; nn[n] = evs[e].name; n++;
           }
        }
     }
   long chave[]; ArrayResize(chave, n);
   for(int i = 0; i < n; i++) chave[i] = (long)tt[i] * 100000 + i;
   ArraySort(chave);
   ArrayResize(c_t, n); ArrayResize(c_moeda, n); ArrayResize(c_nome, n);
   for(int i = 0; i < n; i++) { int k = (int)(chave[i] % 100000); c_t[i] = tt[k]; c_moeda[i] = mm[k]; c_nome[i] = nn[k]; }
   c_ok = n > 0; c_carregado = TimeCurrent();
  }

// notícia forte da moeda do ativo até 30 min antes ou depois de t (horário do servidor); devolve o índice ou -1
int NoticiaPerto(datetime t, string base, string lucro)
  {
   int n = ArraySize(c_t); if(n == 0) return -1;
   int a = 0, b = n;
   while(a < b) { int m = (a + b) / 2; if(c_t[m] < t - 1800) a = m + 1; else b = m; }
   int melhor = -1;
   for(int i = a; i < n && c_t[i] <= t + 1800; i++)
      if(c_moeda[i] == base || c_moeda[i] == lucro)
         if(melhor < 0 || MathAbs((long)(c_t[i] - t)) < MathAbs((long)(c_t[melhor] - t))) melhor = i;
   return melhor;
  }

void Classificar(Bloco &b, double v, datetime srvIn, datetime srvOut, int dir, string sym, int ev)
  {
   datetime utc = srvIn - FusoServidor(srvIn);
   datetime brt = utc - 3 * 3600;
   MqlDateTime d; TimeToStruct(brt, d);
   b.Slot(R_HORA + d.hour, v);
   b.Slot(R_DIA + (d.day_of_week + 6) % 7, v);

   MqlDateTime u; TimeToStruct(utc, u);
   int minUtc = u.hour * 60 + u.min;
   int lon = (minUtc + (VeraoEU(utc) ? 60 : 0)) % 1440;               // minutos do dia em Londres
   int ny  = (minUtc - (VeraoEUA(utc) ? 240 : 300) + 1440) % 1440;    // minutos do dia em Nova York
   bool emLon = lon >= 480 && lon < 1020, emNy = ny >= 480 && ny < 1020;
   int sess = emLon && emNy ? 2 : emLon ? 1 : emNy ? 3 : (minUtc < 540 ? 0 : 4);
   b.Slot(R_SESS + sess, v);
   int ab = minUtc < 60 ? 0 : (lon >= 480 && lon < 540) ? 1 : (ny >= 570 && ny < 630) ? 2 : 3;
   b.Slot(R_ABER + ab, v);

   b.Slot(R_NOT + (ev >= 0 ? 0 : 1), v);
   if(ev >= 0) b.Evento(c_nome[ev], c_moeda[ev], v);
   b.Slot(R_DIR + dir, v);
   long dur = (long)(srvOut - srvIn);
   b.Slot(R_DUR + (dur < 300 ? 0 : dur < 1800 ? 1 : dur < 7200 ? 2 : dur < 28800 ? 3 : dur < 86400 ? 4 : 5), v);
   b.Simbolo(sym, v);

   b.luc += v; b.tr++; b.durSoma += (double)dur;
   if(v > 0) { b.gan++; b.somaGan += v; b.maiorGan = MathMax(b.maiorGan, v); }
   else      { b.somaPer += v; b.maiorPer = MathMin(b.maiorPer, v); }
  }

string Relatorio()
  {
   datetime agora = TimeCurrent();
   if(g_rel_t > 0 && agora - g_rel_t < 900) return g_rel;
   g_rel_t = agora;
   g_fuso = (int)MathRound((double)(TimeTradeServer() - TimeGMT()) / 900.0) * 900;

   datetime de = agora - 365 * 86400;
   if(agora - c_carregado > 3600) CarregarCalendario(de - 86400);

   g_b30.Zerar(); g_b365.Zerar();
   if(!HistorySelect(de - 30 * 86400, agora + 86400)) return g_rel;

   // entradas por posição (para saber hora de entrada e direção de cada fechamento)
   ulong pId[]; datetime pT[]; int pDir[]; int np = 0;
   int total = HistoryDealsTotal();
   for(int i = 0; i < total; i++)
     {
      ulong tk = HistoryDealGetTicket(i); if(tk == 0) continue;
      long tipo = HistoryDealGetInteger(tk, DEAL_TYPE);
      if(tipo != DEAL_TYPE_BUY && tipo != DEAL_TYPE_SELL) continue;
      long entry = HistoryDealGetInteger(tk, DEAL_ENTRY);
      datetime t = (datetime)HistoryDealGetInteger(tk, DEAL_TIME);
      ulong pid = (ulong)HistoryDealGetInteger(tk, DEAL_POSITION_ID);
      if(entry == DEAL_ENTRY_IN)
        {
         ArrayResize(pId, np + 1, 4096); ArrayResize(pT, np + 1, 4096); ArrayResize(pDir, np + 1, 4096);
         pId[np] = pid; pT[np] = t; pDir[np] = tipo == DEAL_TYPE_BUY ? 0 : 1; np++;
         continue;
        }
      if(t < de) continue;
      double v = HistoryDealGetDouble(tk, DEAL_PROFIT) + HistoryDealGetDouble(tk, DEAL_SWAP)
                 + HistoryDealGetDouble(tk, DEAL_COMMISSION) + HistoryDealGetDouble(tk, DEAL_FEE);
      // a saída de uma compra é um deal de venda: a direção vem da entrada
      datetime tin = t; int dir = tipo == DEAL_TYPE_SELL ? 0 : 1;
      for(int k = np - 1; k >= 0; k--) if(pId[k] == pid) { tin = pT[k]; dir = pDir[k]; break; }
      string sym = HistoryDealGetString(tk, DEAL_SYMBOL);
      string base = SymbolInfoString(sym, SYMBOL_CURRENCY_BASE), lucro = SymbolInfoString(sym, SYMBOL_CURRENCY_PROFIT);
      int ev = NoticiaPerto(tin, base, lucro);
      if(ev < 0) ev = NoticiaPerto(t, base, lucro);
      Classificar(g_b365, v, tin, t, dir, sym, ev);
      if(t >= agora - 30 * 86400) Classificar(g_b30, v, tin, t, dir, sym, ev);
     }

   g_rel = "{\"v\":1,\"fuso\":\"America/Sao_Paulo\",\"fuso_servidor\":" + Num(g_fuso / 3600.0, 2) + ",\"calendario\":" + (c_ok ? "true" : "false")
           + ",\"d30\":" + g_b30.Json() + ",\"d365\":" + g_b365.Json() + "}";
   return g_rel;
  }
//+------------------------------------------------------------------+

//+------------------------------------------------------------------+
//| DIÁRIO DE TRADES (versão 1.04)                                   |
//| Manda cada posição fechada: ativo, compra/venda, lotes, horário  |
//| de entrada e saída (UTC), preços, stop, alvo, resultado líquido, |
//| pontos, motivo do fechamento e notícia forte por perto.          |
//| Na primeira vez manda os últimos 12 meses; depois, a cada 15 min,|
//| só os últimos 3 dias. Repetir não duplica nada no banco.         |
//+------------------------------------------------------------------+
datetime g_ops_t = 0;
bool     g_ops_completo = false;
bool     g_ops_aviso = false;

string Preco(double p, string sym)
  {
   long d = SymbolInfoInteger(sym, SYMBOL_DIGITS);
   return DoubleToString(p, (int)(d > 0 && d < 9 ? d : 5));
  }

void EnviarOperacoes()
  {
   datetime agora = TimeCurrent();
   if(g_ops_t > 0 && agora - g_ops_t < 900) return;
   g_ops_t = agora;
   datetime de = g_ops_completo ? agora - 3 * 86400 : agora - 365 * 86400;
   if(!HistorySelect(de - 60 * 86400, agora + 86400)) return;

   ulong    pId[]; string pSym[], pCom[]; int pDir[], pMot[];
   double   pVin[], pVout[], pPin[], pPout[], pRes[], pSl[], pTp[];
   datetime pTin[], pTout[];
   int np = 0;
   int total = HistoryDealsTotal();
   for(int i = 0; i < total; i++)
     {
      ulong tk = HistoryDealGetTicket(i); if(tk == 0) continue;
      long tipo = HistoryDealGetInteger(tk, DEAL_TYPE);
      if(tipo != DEAL_TYPE_BUY && tipo != DEAL_TYPE_SELL) continue;
      long entry  = HistoryDealGetInteger(tk, DEAL_ENTRY);
      ulong pid   = (ulong)HistoryDealGetInteger(tk, DEAL_POSITION_ID);
      datetime t  = (datetime)HistoryDealGetInteger(tk, DEAL_TIME);
      double vol  = HistoryDealGetDouble(tk, DEAL_VOLUME);
      double pr   = HistoryDealGetDouble(tk, DEAL_PRICE);
      double v    = HistoryDealGetDouble(tk, DEAL_PROFIT) + HistoryDealGetDouble(tk, DEAL_SWAP)
                    + HistoryDealGetDouble(tk, DEAL_COMMISSION) + HistoryDealGetDouble(tk, DEAL_FEE);
      double sl   = HistoryDealGetDouble(tk, DEAL_SL), tp = HistoryDealGetDouble(tk, DEAL_TP);

      int k = -1;
      for(int j = np - 1; j >= 0 && j >= np - 400; j--) if(pId[j] == pid) { k = j; break; }
      if(k < 0) for(int j = np - 401; j >= 0; j--) if(pId[j] == pid) { k = j; break; }
      if(k < 0)
        {
         if(entry != DEAL_ENTRY_IN) continue;     // entrada antes do período lido
         k = np++;
         ArrayResize(pId, np, 4096); ArrayResize(pSym, np, 4096); ArrayResize(pCom, np, 4096); ArrayResize(pDir, np, 4096); ArrayResize(pMot, np, 4096);
         ArrayResize(pVin, np, 4096); ArrayResize(pVout, np, 4096); ArrayResize(pPin, np, 4096); ArrayResize(pPout, np, 4096);
         ArrayResize(pRes, np, 4096); ArrayResize(pSl, np, 4096); ArrayResize(pTp, np, 4096); ArrayResize(pTin, np, 4096); ArrayResize(pTout, np, 4096);
         pId[k] = pid; pSym[k] = HistoryDealGetString(tk, DEAL_SYMBOL); pCom[k] = HistoryDealGetString(tk, DEAL_COMMENT);
         pDir[k] = tipo == DEAL_TYPE_BUY ? 0 : 1; pMot[k] = -1;
         pVin[k] = 0; pVout[k] = 0; pPin[k] = 0; pPout[k] = 0; pRes[k] = 0; pSl[k] = 0; pTp[k] = 0; pTin[k] = t; pTout[k] = 0;
        }
      pRes[k] += v;
      if(sl > 0) pSl[k] = sl;
      if(tp > 0) pTp[k] = tp;
      if(entry == DEAL_ENTRY_IN) { pVin[k] += vol; pPin[k] += pr * vol; }
      else { pVout[k] += vol; pPout[k] += pr * vol; pTout[k] = t; pMot[k] = (int)HistoryDealGetInteger(tk, DEAL_REASON); }
     }

   // monta e manda em lotes de 300
   string lote = ""; int n = 0, enviadas = 0; bool ok = true;
   for(int k = 0; k < np && ok; k++)
     {
      if(pVin[k] <= 0 || pVout[k] < pVin[k] - 1e-8 || pTout[k] < de) continue;   // ainda aberta ou fora do período
      string sym = pSym[k];
      double pin = pPin[k] / pVin[k], pout = pPout[k] / pVout[k];
      double pt = SymbolInfoDouble(sym, SYMBOL_POINT);
      string pontos = pt > 0 ? Num((pout - pin) / pt * (pDir[k] == 0 ? 1 : -1), 0) : "null";
      string base = SymbolInfoString(sym, SYMBOL_CURRENCY_BASE), lucro = SymbolInfoString(sym, SYMBOL_CURRENCY_PROFIT);
      int ev = NoticiaPerto(pTin[k], base, lucro);
      if(ev < 0) ev = NoticiaPerto(pTout[k], base, lucro);
      string noticia = ev >= 0 ? c_nome[ev] + " (" + c_moeda[ev] + ")" : "";
      lote += (n ? "," : "") + "{\"ticket\":" + IntegerToString((long)pId[k])
              + ",\"simbolo\":\"" + Esc(sym) + "\",\"direcao\":" + IntegerToString(pDir[k])
              + ",\"volume\":" + Num(pVin[k], 2)
              + ",\"entrada\":" + IntegerToString((long)(pTin[k] - FusoServidor(pTin[k])))
              + ",\"saida\":" + IntegerToString((long)(pTout[k] - FusoServidor(pTout[k])))
              + ",\"preco_in\":" + Preco(pin, sym) + ",\"preco_out\":" + Preco(pout, sym)
              + ",\"sl\":" + Preco(pSl[k], sym) + ",\"tp\":" + Preco(pTp[k], sym)
              + ",\"resultado\":" + Num(pRes[k]) + ",\"pontos\":" + pontos
              + ",\"motivo\":" + IntegerToString(pMot[k])
              + ",\"noticia\":\"" + Esc(noticia) + "\",\"comentario\":\"" + Esc(pCom[k]) + "\"}";
      n++;
      if(n == 300) { ok = MandarLote(lote); enviadas += ok ? n : 0; lote = ""; n = 0; }
     }
   if(ok && n > 0) { ok = MandarLote(lote); enviadas += ok ? n : 0; }
   if(ok)
     {
      if(!g_ops_completo) Print("TGN Escritório: diário de trades sincronizado (", enviadas, " operações).");
      g_ops_completo = true;
     }
   else g_ops_t = agora - 600;   // tenta de novo em ~5 minutos
  }

bool MandarLote(string lote)
  {
   char resposta[];
   int st = Post("enviar_operacoes", "{\"p_token\":\"" + InpCodigo + "\",\"p_ops\":[" + lote + "]}", resposta);
   if(st == 200) return true;
   if(!g_ops_aviso)
     {
      g_ops_aviso = true;
      if(st == 404) Print("TGN Escritório: o banco ainda não tem o diário. Rode supabase/escritorio-v4.sql no Supabase.");
      else Print("TGN Escritório: diário não enviado (", st, "): ", CharArrayToString(resposta, 0, WHOLE_ARRAY, CP_UTF8));
     }
   return false;
  }
//+------------------------------------------------------------------+
