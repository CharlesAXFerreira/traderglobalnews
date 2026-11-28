-- Escritório virtual (TraderGlobalNews): banco grátis no Supabase.
-- Cole tudo no SQL Editor do projeto Supabase e clique em Run. Pode rodar de novo sem problema.
--
-- Como funciona:
--  * Cada conta MT5 ganha um CÓDIGO DE CONEXÃO (token). O banco guarda só o "hash" do código, nunca o código.
--  * O robô (EA) no MT5 do trader envia os números com o código. Ninguém digita senha do MT5 em lugar nenhum.
--  * O site lê só a função pública escritorio(), que nunca devolve o código nem o número da conta.

create table if not exists public.contas (
  id          uuid primary key default gen_random_uuid(),
  apelido     text not null check (char_length(apelido) between 2 and 30),
  trader      text check (char_length(trader) <= 40),
  aparencia   jsonb not null default '{}'::jsonb,      -- {"pele":"#c68642","cabelo":"#2b1d14","camisa":"#2f6fb0"}
  token_hash  text not null unique,
  ativa       boolean not null default true,
  criada_em   timestamptz not null default now()
);

create table if not exists public.resultados (
  conta_id          uuid primary key references public.contas(id) on delete cascade,
  corretora         text,
  tipo              text,           -- demo, real, concurso
  moeda             text,
  alavancagem       int,
  saldo             numeric,
  patrimonio        numeric,
  lucro_aberto      numeric,
  posicoes          int,
  lucro_hoje        numeric,
  lucro_semana      numeric,
  lucro_mes         numeric,
  lucro_total       numeric,
  depositos         numeric,
  drawdown_max_pct  numeric,
  trades            int,
  trades_ganhos     int,
  simbolos          text,           -- pares com posição aberta, ex.: "EURUSD, XAUUSD"
  curva             jsonb,          -- [["2026-11-01", 1000.0], ...] saldo no fim de cada dia (até 60 dias)
  atualizado_em     timestamptz not null default now()
);

-- Ninguém de fora lê ou grava as tabelas direto. Tudo passa pelas funções abaixo.
alter table public.contas enable row level security;
alter table public.resultados enable row level security;
revoke all on public.contas, public.resultados from anon, authenticated;

-- 1) Criar uma conta nova (só você, no SQL Editor). Devolve o código para entregar ao trader.
--    Exemplo: select * from criar_conta('Lobo do EURUSD', 'Carlos', '{"camisa":"#2f6fb0"}');
create or replace function public.criar_conta(p_apelido text, p_trader text default null, p_aparencia jsonb default '{}'::jsonb)
returns table (conta_id uuid, codigo_de_conexao text)
language plpgsql security definer set search_path = public as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_id uuid;
begin
  insert into contas (apelido, trader, aparencia, token_hash)
  values (p_apelido, p_trader, coalesce(p_aparencia, '{}'::jsonb), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  returning id into v_id;
  return query select v_id, v_token;
end $$;
revoke execute on function public.criar_conta(text, text, jsonb) from public, anon, authenticated;

-- 1b) Trocar o código de uma conta (se vazou). Exemplo: select novo_codigo('uuid-da-conta');
create or replace function public.novo_codigo(p_conta uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update contas set token_hash = encode(sha256(convert_to(v_token, 'UTF8')), 'hex') where id = p_conta;
  if not found then raise exception 'conta não encontrada'; end if;
  return v_token;
end $$;
revoke execute on function public.novo_codigo(uuid) from public, anon, authenticated;

-- 2) O robô do MT5 chama esta função a cada minuto.
create or replace function public.enviar_resultado(p_token text, p_dados jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_ultimo timestamptz;
  n numeric;
begin
  if p_token is null or char_length(p_token) <> 64 then raise exception 'codigo invalido'; end if;
  select id into v_id from contas
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and ativa;
  if v_id is null then raise exception 'codigo invalido'; end if;

  -- no máximo 1 envio a cada 20 segundos por conta
  select atualizado_em into v_ultimo from resultados where conta_id = v_id;
  if v_ultimo is not null and v_ultimo > now() - interval '20 seconds' then return 'aguarde'; end if;

  if octet_length(p_dados::text) > 20000 then raise exception 'dados grandes demais'; end if;

  insert into resultados as r (conta_id, corretora, tipo, moeda, alavancagem, saldo, patrimonio, lucro_aberto, posicoes,
      lucro_hoje, lucro_semana, lucro_mes, lucro_total, depositos, drawdown_max_pct, trades, trades_ganhos, simbolos, curva, atualizado_em)
  values (v_id,
      left(p_dados->>'corretora', 60), left(p_dados->>'tipo', 10), left(p_dados->>'moeda', 6),
      (p_dados->>'alavancagem')::int,
      (p_dados->>'saldo')::numeric, (p_dados->>'patrimonio')::numeric, (p_dados->>'lucro_aberto')::numeric,
      (p_dados->>'posicoes')::int,
      (p_dados->>'lucro_hoje')::numeric, (p_dados->>'lucro_semana')::numeric, (p_dados->>'lucro_mes')::numeric,
      (p_dados->>'lucro_total')::numeric, (p_dados->>'depositos')::numeric, (p_dados->>'drawdown_max_pct')::numeric,
      (p_dados->>'trades')::int, (p_dados->>'trades_ganhos')::int,
      left(p_dados->>'simbolos', 120),
      case when jsonb_typeof(p_dados->'curva') = 'array' then p_dados->'curva' else null end,
      now())
  on conflict (conta_id) do update set
      corretora = excluded.corretora, tipo = excluded.tipo, moeda = excluded.moeda, alavancagem = excluded.alavancagem,
      saldo = excluded.saldo, patrimonio = excluded.patrimonio, lucro_aberto = excluded.lucro_aberto, posicoes = excluded.posicoes,
      lucro_hoje = excluded.lucro_hoje, lucro_semana = excluded.lucro_semana, lucro_mes = excluded.lucro_mes,
      lucro_total = excluded.lucro_total, depositos = excluded.depositos, drawdown_max_pct = excluded.drawdown_max_pct,
      trades = excluded.trades, trades_ganhos = excluded.trades_ganhos, simbolos = excluded.simbolos,
      curva = coalesce(excluded.curva, r.curva), atualizado_em = now();
  return 'ok';
end $$;
revoke execute on function public.enviar_resultado(text, jsonb) from public;
grant execute on function public.enviar_resultado(text, jsonb) to anon;

-- 3) O site lê o escritório por esta função (sem códigos, sem número de conta).
create or replace function public.escritorio()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'apelido', c.apelido, 'trader', c.trader, 'aparencia', c.aparencia,
      'corretora', r.corretora, 'tipo', r.tipo, 'moeda', r.moeda, 'alavancagem', r.alavancagem,
      'saldo', r.saldo, 'patrimonio', r.patrimonio, 'lucro_aberto', r.lucro_aberto, 'posicoes', r.posicoes,
      'lucro_hoje', r.lucro_hoje, 'lucro_semana', r.lucro_semana, 'lucro_mes', r.lucro_mes, 'lucro_total', r.lucro_total,
      'depositos', r.depositos, 'drawdown_max_pct', r.drawdown_max_pct, 'trades', r.trades, 'trades_ganhos', r.trades_ganhos,
      'simbolos', r.simbolos, 'curva', r.curva, 'atualizado_em', r.atualizado_em
    ) order by c.criada_em), '[]'::jsonb)
  from contas c left join resultados r on r.conta_id = c.id
  where c.ativa;
$$;
revoke execute on function public.escritorio() from public;
grant execute on function public.escritorio() to anon;
