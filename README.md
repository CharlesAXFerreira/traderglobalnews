# TraderGlobalNews (traderglobalnews.com.br)

Site de notícias e ferramentas para traders de forex. Custo: **R$ 0** (só o domínio, que você já tem).

## O que tem no site

| Página | Conteúdo | De onde vem |
|---|---|---|
| `index.html` | Notícias de forex, mercados, geopolítica/guerras e bancos centrais, com filtros e busca. Lateral: calendário do dia, cotações e manchetes | Feeds RSS (lista em `scripts/feeds.json`) + widgets TradingView |
| `calendario.html` | Calendário econômico completo + sessões do mercado no horário de Brasília | Widget TradingView |
| `graficos.html` | Gráfico profissional, mapa de calor e cruzamentos de moedas | Widgets TradingView |
| `ferramentas.html` | Calculadoras: tamanho do lote, valor do pip, margem, risco/retorno, pivôs, Fibonacci, conversor | Código próprio + API Frankfurter |
| Todas | Faixa de cotações ao vivo, sessões abertas/fechadas, aviso de risco | TradingView + código próprio |

## Fontes gratuitas usadas e limites

| Fonte | Custo | Limites e regras |
|---|---|---|
| **Widgets TradingView** (cotações, calendário, gráficos, heatmap, manchetes) | Grátis | Não pode remover o link/logo "by TradingView". Uso comercial com anúncios é permitido nos widgets gratuitos. |
| **Frankfurter API** (câmbio do BCE) | Grátis, sem chave | Taxa de referência 1x por dia útil, não é tempo real. Sem BRL em tempo real. |
| **RSS de portais** (InfoMoney, Money Times, g1, BBC, Al Jazeera, FXStreet, Investing.com) | Grátis | Pode mostrar título + resumo curto + link para a matéria. **Não pode copiar o texto completo.** É o que o site faz. |
| **Google Notícias RSS** (buscas por "guerra", "dólar", "Copom"...) | Grátis | Os termos falam em uso pessoal. Funciona bem, mas se o site crescer e tiver anúncios, é a primeira fonte a trocar. |
| **Fed e BCE** (comunicados oficiais) | Grátis | Domínio público / livre uso com citação. |

**Ainda não testado:** não consegui acessar os feeds daqui (a rede do meu ambiente bloqueia esses sites). O atualizador ignora um feed que falhar e continua com os outros, e mostra no log qual falhou. Na primeira execução no GitHub a gente vê quais funcionam.

### Opções pagas baratas para o futuro (se quiser)
- **Finnhub** ou **Alpha Vantage**: notícias e cotações por API, plano grátis com limite diário de chamadas.
- **NewsAPI**: grátis só para desenvolvimento; para site no ar é pago (caro). Não recomendo.
- **Tradução automática** das notícias em inglês: hoje o site só mostra um link "traduzir" (Google Tradutor, grátis).

## Como as notícias se atualizam

O script `scripts/fetch_news.py` (Python puro, sem instalar nada) lê os feeds e grava `data/news.js`.
O GitHub Actions roda esse script **a cada 30 minutos de graça** (`.github/workflows/atualizar-noticias.yml`) e publica o arquivo novo.
Hoje `data/news.js` tem só notícias **[EXEMPLO]** para ver o layout.

Para adicionar ou tirar uma fonte, edite `scripts/feeds.json` (nome, categoria `forex|mercados|geopolitica|bancos`, idioma, url).

## Hospedagem grátis (sugestão)

1. **GitHub Pages** (recomendado): repositório público grátis, o robô de notícias roda no mesmo lugar, aceita domínio próprio com HTTPS grátis.
2. **Cloudflare Pages**: também grátis e muito rápido; dá para ligar no mesmo repositório do GitHub.

Para usar `traderglobalnews.com.br`, depois de publicar é preciso apontar o DNS (no registro.br ou onde estiver o domínio) para o GitHub Pages. Eu passo o passo a passo quando chegar lá.

## Ver no seu computador

Abra `index.html` no navegador (duplo clique). Funciona sem servidor.
