# TraderGlobalNews (traderglobalnews.com.br)

Site de notícias e ferramentas para traders de forex. Custo: **R$ 0** (só o domínio, que você já tem).

## O que tem no site

| Página | Conteúdo |
|---|---|
| `index.html` | Faixa "Agora", manchete e destaques, assuntos do momento, editorias (Forex, Mercados, Geopolítica, Bancos centrais), tempo real, indicadores do Brasil, dólar e euro hoje, agenda do dia, posição dos grandes |
| `noticias.html` | Todas as notícias com busca, filtros por editoria e assunto, só em português, notícias salvas |
| `resumo.html` | Jornal do trader (assets/resumo.js): edições das 6 h e das 13h30 (fechamento de Londres) gravadas por `scripts/build_resumo.py`, com manchete e clima do mercado, texto corrido com os preços, gráficos de 5 min com o minuto da notícia (velas da Twelve Data, 2 consultas por edição), próximas 24 h de alto impacto, lembrete do dia, quadro "Desde a abertura" ao vivo, viés de cada par, notícias e agenda. Tudo por regras, sem IA |
| `cotacoes.html` | Moedas, emergentes, cruzadas, índices, commodities, juros e cripto; força das moedas; cruzamentos |
| `graficos.html` | Gráfico profissional e mini gráficos |
| `calendario.html` | Calendário econômico próprio (assets/calendario.js), com dados de `scripts/fetch_calendar.py`: agenda Forex Factory + IBGE/Copom, resultados via BCB, Myfxbook e FinancialJuice |
| `juros.html` | Juros dos bancos centrais (assets/juros.js): taxa atual, próxima reunião, expectativa e diferencial por par. Dados de `scripts/fetch_rates.py` (BIS + Focus do BCB, robô `atualizar-juros.yml` a cada 3 h) cruzados com o calendário |
| `impacto.html` | Monitor de impacto (assets/impacto.js): eventos de impacto alto/médio com análise automática, pips que cada notícia mexeu nos pares (15 min, 1 h, máx./mín.), candles da janela, eventos simultâneos, histórico e manchetes classificadas. Medições de `scripts/fetch_impact.py`, que reaproveita os candles de 5 min do `fetch_candles.py` (sem consultas extras à Twelve Data) |
| `analise.html` | Sinais técnicos por par, relatório COT (posição dos grandes), rastreador de forex |
| `ferramentas.html` | Lote, pip, lucro/prejuízo, margem, risco/retorno, crescimento da banca, recuperação de perdas, pivôs, Fibonacci, conversor |
| `glossario.html` | 48 termos explicados |
| Todas | Régua das sessões no horário de Brasília, faixa de cotações, tema claro/escuro, menu inferior no celular, salvar e compartilhar no WhatsApp |

Dados próprios gerados pelo robô (`scripts/fetch_data.py`): indicadores do Banco Central (Selic, IPCA 12 meses, CDI, dólar e euro PTAX) e o relatório COT da CFTC.

## Fontes gratuitas usadas e limites

| Fonte | Custo | Limites e regras |
|---|---|---|
| **Widgets TradingView** (cotações, calendário, gráficos, heatmap, manchetes) | Grátis | Não pode remover o link/logo "by TradingView". Uso comercial com anúncios é permitido nos widgets gratuitos. |
| **Frankfurter API** (câmbio do BCE) | Grátis, sem chave | Taxa de referência 1x por dia útil, não é tempo real. Sem BRL em tempo real. |
| **RSS de portais** (InfoMoney, Money Times, g1, BBC, Al Jazeera, Investing.com; FXStreet bloqueia robôs e foi retirado) | Grátis | Pode mostrar título + resumo curto + link para a matéria. **Não pode copiar o texto completo.** É o que o site faz. |
| **Google Notícias RSS** (buscas por "guerra", "dólar", "Copom"...) | Grátis | Os termos falam em uso pessoal. Funciona bem, mas se o site crescer e tiver anúncios, é a primeira fonte a trocar. |
| **Fed e BCE** (comunicados oficiais) | Grátis | Domínio público / livre uso com citação. |

**Testado em 28/11/2026:** 14 de 15 feeds funcionaram no GitHub; o FXStreet bloqueou (403) e foi trocado. O atualizador ignora um feed que falhar e continua com os outros.

### Opções pagas baratas para o futuro (se quiser)
- **Finnhub** ou **Alpha Vantage**: notícias e cotações por API, plano grátis com limite diário de chamadas.
- **NewsAPI**: grátis só para desenvolvimento; para site no ar é pago (caro). Não recomendo.
- **Tradução automática** das notícias em inglês: hoje o site só mostra um link "traduzir" (Google Tradutor, grátis).

## Como as notícias se atualizam

O script `scripts/fetch_news.py` (Python puro, sem instalar nada) lê os feeds e grava `data/news.js`.
O GitHub Actions roda esse script **a cada 30 minutos de graça** (`.github/workflows/atualizar-noticias.yml`) e publica o arquivo novo.

Para adicionar ou tirar uma fonte, edite `scripts/feeds.json` (nome, categoria `forex|mercados|geopolitica|bancos`, idioma, url).

## Alertas no Telegram

O robô `scripts/telegram_alerts.py` roda a cada 5 minutos (`.github/workflows/alertas-telegram.yml`) e manda para o seu Telegram:

- **Notícia forte**: manchete urgente (FinancialJuice, InvestingLive) que fale de banco central, guerra, ataque, tarifa etc.
- **Agenda**: aviso 15 min antes de cada notícia de impacto alto e o número quando sai (atual x previsão x anterior).
- **Scanner**: mesma leitura do `scanner.html`. Avisa "entrada a favor" (compra ou venda, com o gatilho do 15 min armado) e "exaustão".

Tudo se ajusta em `scripts/alertas.json` (ligar/desligar cada tipo, palavras, moedas, mercados do Scanner, horário de silêncio).
O que já foi avisado fica no cache do GitHub Actions, sem commit no site. Teste sem enviar nada: `python3 scripts/telegram_alerts.py --seco`.

### Como ligar (uma vez só)

1. No Telegram, procure **@BotFather**, mande `/newbot`, escolha um nome (ex.: *TGN Alertas*) e um usuário terminado em `bot` (ex.: `tgn_alertas_charles_bot`). Ele responde com o **token** (algo como `123456789:AAH...`).
2. Abra a conversa com o seu robô novo e toque em **Começar** (`/start`). Sem isso ele não pode falar com você.
3. Descubra o número da sua conversa: procure **@userinfobot** no Telegram e mande qualquer mensagem; ele responde com o seu **Id** (só números).
   Para receber num grupo ou canal: adicione o robô lá (no canal, como administrador) e use o id do grupo, que começa com `-100`.
4. No GitHub: repositório > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**. Crie dois:
   - `TELEGRAM_TOKEN` = o token do passo 1
   - `TELEGRAM_CHAT_ID` = o número do passo 3
5. Aba **Actions** > **Alertas no Telegram** > **Run workflow**. Em menos de um minuto chega "✅ Alertas do TraderGlobalNews ligados". Daí em diante é automático.

## Hospedagem grátis (sugestão)

1. **GitHub Pages** (recomendado): repositório público grátis, o robô de notícias roda no mesmo lugar, aceita domínio próprio com HTTPS grátis.
2. **Cloudflare Pages**: também grátis e muito rápido; dá para ligar no mesmo repositório do GitHub.

Para usar `traderglobalnews.com.br`, depois de publicar é preciso apontar o DNS (no registro.br ou onde estiver o domínio) para o GitHub Pages. Eu passo o passo a passo quando chegar lá.

## Ver no seu computador

Abra `index.html` no navegador (duplo clique). Funciona sem servidor.
