# Escritório virtual: como ligar uma conta MT5

O escritório (`escritorio.html`) mostra cada conta MT5 como uma mesa com um trader em 3D.
Os números chegam por um robô **só de leitura** que roda no MetaTrader 5 do próprio trader.
Ninguém entrega senha do MT5 (nem a de investidor) ao site.

```
MT5 do trader --(robô TGN_Escritorio, a cada 1 min)--> Supabase grátis --(função escritorio())--> site
```

## 1. Banco grátis (uma vez só, feito pelo dono do site)

1. Crie uma conta em supabase.com (plano Free) e um projeto.
2. Abra **SQL Editor**, cole o arquivo `supabase/escritorio.sql` e clique em **Run**.
3. Em **Project Settings > API**, copie o **Project URL** e a chave **anon public**.
4. Cole os dois em `assets/escritorio.js` (objeto `CONFIG`) e em `mt5/TGN_Escritorio.mq5` (`URL_BANCO` e `CHAVE_ANON`).
   A chave anon é pública por natureza: ela só deixa chamar `enviar_resultado` (com um código válido) e `escritorio()`.
   **Nunca** coloque a chave `service_role` no site ou no robô.

## 2. Cadastrar um trader

No SQL Editor:

```sql
select * from criar_conta('Apelido que aparece na mesa', 'Nome do trader', '{"camisa":"#2f6fb0","pele":"#c68642","cabelo":"#2b1d14"}');
```

Entregue ao trader o `codigo_de_conexao` (64 letras e números). O banco guarda só o hash dele.
Se o código vazar: `select novo_codigo('id-da-conta');`. Para tirar uma conta do ar: `update contas set ativa = false where id = '...';`

## 3. No MetaTrader 5 do trader

1. Arquivo > Abrir pasta de dados > `MQL5/Experts`: coloque `TGN_Escritorio.mq5`.
2. No MetaEditor, abra o arquivo e clique em Compilar (ou reinicie o MT5).
3. Ferramentas > Opções > Expert Advisors: marque **Permitir WebRequest para as URLs listadas** e adicione o Project URL.
4. Arraste o robô para qualquer gráfico, cole o código no campo "Código de conexão" e confirme.
5. O MT5 precisa ficar aberto (no PC ou numa VPS) para a mesa continuar acesa. Sem envio por 10 minutos, a cadeira fica vazia.

O que o robô envia: corretora, tipo (demo/real), moeda, alavancagem, saldo, patrimônio, lucro em aberto, número de posições e pares,
resultados de hoje/semana/mês/total, depósitos, queda máxima do saldo, quantidade de trades e de trades com lucro, e o saldo do fim de cada dia (60 dias).
Não envia número da conta, nome do titular nem servidor.

## Atualizar o robô (versão 1.03)

1. No Supabase, abra o SQL Editor, cole o conteúdo de `supabase/escritorio-v3.sql` e clique em Run (só uma vez).
2. Troque o arquivo `TGN_Escritorio.mq5` na pasta `MQL5/Experts` pelo novo, abra no MetaEditor e compile (F7).
3. Tire o robô do gráfico e coloque de novo, com o mesmo código de conexão.

A versão 1.03 manda também o relatório detalhado (horários, sessões, aberturas de mercado, notícias fortes do calendário do MT5, ativos e tempo das operações). Ele é refeito a cada 15 minutos e aparece em Escritório, aba Relatórios.

## Atualizar o robô (versão 1.04, diário de trades)

1. No Supabase, abra o SQL Editor, cole o conteúdo de `supabase/escritorio-v4.sql` e clique em Run (só uma vez). Se ainda não rodou a `escritorio-v3.sql`, rode ela antes.
2. Troque o arquivo `TGN_Escritorio.mq5` na pasta `MQL5/Experts` pelo novo, abra no MetaEditor e compile (F7).
3. Tire o robô do gráfico e coloque de novo, com o mesmo código de conexão.

A versão 1.04 manda cada posição fechada (ativo, compra/venda, lotes, horário de entrada e saída, preços, stop, alvo, resultado líquido,
pontos, como fechou e notícia forte por perto). Na primeira vez manda os últimos 12 meses; depois, a cada 15 minutos, só os últimos 3 dias.
Mandar de novo não duplica nada. As operações aparecem em Escritório, aba Diário de trades.

As anotações do diário são privadas: para ler e escrever, a página pede o código de conexão da conta (o mesmo do robô).
Se aparecer no MT5 "o banco ainda não tem o diário", falta rodar o passo 1.
