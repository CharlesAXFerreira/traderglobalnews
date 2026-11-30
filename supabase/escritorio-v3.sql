-- Escritório virtual: atualização 3 (relatório detalhado de cada conta, robô 1.03).
-- Já inclui a atualização 2 (saques e mês a mês): se você ainda não rodou a 2, basta rodar esta.
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.

alter table public.resultados add column if not exists saques numeric;
alter table public.resultados add column if not exists meses jsonb;     -- [["2026-11", inicio, fim, lucro, depositos, saques, trades, ganhos], ...]
alter table public.resultados add column if not exists relatorio jsonb; -- horários, sessões, aberturas, notícias, ativos (últimos 30 dias e 12 meses)

create or replace function public.enviar_resultado(p_token text, p_dados jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_ultimo timestamptz;
begin
  if p_token is null or char_length(p_token) <> 64 then raise exception 'codigo invalido'; end if;
  select id into v_id from contas
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and ativa;
  if v_id is null then raise exception 'codigo invalido'; end if;

  select atualizado_em into v_ultimo from resultados where conta_id = v_id;
  if v_ultimo is not null and v_ultimo > now() - interval '20 seconds' then return 'aguarde'; end if;

  if octet_length(p_dados::text) > 60000 then raise exception 'dados grandes demais'; end if;

  insert into resultados as r (conta_id, corretora, tipo, moeda, alavancagem, saldo, patrimonio, lucro_aberto, posicoes,
      lucro_hoje, lucro_semana, lucro_mes, lucro_total, depositos, saques, drawdown_max_pct, trades, trades_ganhos, simbolos, curva, meses, relatorio, atualizado_em)
  values (v_id,
      left(p_dados->>'corretora', 60), left(p_dados->>'tipo', 10), left(p_dados->>'moeda', 6),
      (p_dados->>'alavancagem')::int,
      (p_dados->>'saldo')::numeric, (p_dados->>'patrimonio')::numeric, (p_dados->>'lucro_aberto')::numeric,
      (p_dados->>'posicoes')::int,
      (p_dados->>'lucro_hoje')::numeric, (p_dados->>'lucro_semana')::numeric, (p_dados->>'lucro_mes')::numeric,
      (p_dados->>'lucro_total')::numeric, (p_dados->>'depositos')::numeric, (p_dados->>'saques')::numeric,
      (p_dados->>'drawdown_max_pct')::numeric,
      (p_dados->>'trades')::int, (p_dados->>'trades_ganhos')::int,
      left(p_dados->>'simbolos', 120),
      case when jsonb_typeof(p_dados->'curva') = 'array' then p_dados->'curva' else null end,
      case when jsonb_typeof(p_dados->'meses') = 'array' then p_dados->'meses' else null end,
      case when jsonb_typeof(p_dados->'relatorio') = 'object' then p_dados->'relatorio' else null end,
      now())
  on conflict (conta_id) do update set
      corretora = excluded.corretora, tipo = excluded.tipo, moeda = excluded.moeda, alavancagem = excluded.alavancagem,
      saldo = excluded.saldo, patrimonio = excluded.patrimonio, lucro_aberto = excluded.lucro_aberto, posicoes = excluded.posicoes,
      lucro_hoje = excluded.lucro_hoje, lucro_semana = excluded.lucro_semana, lucro_mes = excluded.lucro_mes,
      lucro_total = excluded.lucro_total, depositos = excluded.depositos,
      saques = coalesce(excluded.saques, r.saques),
      drawdown_max_pct = excluded.drawdown_max_pct,
      trades = excluded.trades, trades_ganhos = excluded.trades_ganhos, simbolos = excluded.simbolos,
      curva = coalesce(excluded.curva, r.curva), meses = coalesce(excluded.meses, r.meses),
      relatorio = coalesce(excluded.relatorio, r.relatorio), atualizado_em = now();
  return 'ok';
end $$;
revoke execute on function public.enviar_resultado(text, jsonb) from public;
grant execute on function public.enviar_resultado(text, jsonb) to anon;

create or replace function public.escritorio()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'apelido', c.apelido, 'trader', c.trader, 'aparencia', c.aparencia,
      'corretora', r.corretora, 'tipo', r.tipo, 'moeda', r.moeda, 'alavancagem', r.alavancagem,
      'saldo', r.saldo, 'patrimonio', r.patrimonio, 'lucro_aberto', r.lucro_aberto, 'posicoes', r.posicoes,
      'lucro_hoje', r.lucro_hoje, 'lucro_semana', r.lucro_semana, 'lucro_mes', r.lucro_mes, 'lucro_total', r.lucro_total,
      'depositos', r.depositos, 'saques', r.saques, 'drawdown_max_pct', r.drawdown_max_pct, 'trades', r.trades, 'trades_ganhos', r.trades_ganhos,
      'simbolos', r.simbolos, 'curva', r.curva, 'meses', r.meses, 'atualizado_em', r.atualizado_em
    ) order by c.criada_em), '[]'::jsonb)
  from contas c left join resultados r on r.conta_id = c.id
  where c.ativa;
$$;
revoke execute on function public.escritorio() from public;
grant execute on function public.escritorio() to anon;

-- relatório detalhado fica numa função separada, para a página do escritório continuar leve
create or replace function public.escritorio_relatorio()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'apelido', c.apelido, 'moeda', r.moeda, 'depositos', r.depositos,
      'relatorio', r.relatorio, 'atualizado_em', r.atualizado_em
    ) order by c.criada_em), '[]'::jsonb)
  from contas c left join resultados r on r.conta_id = c.id
  where c.ativa;
$$;
revoke execute on function public.escritorio_relatorio() from public;
grant execute on function public.escritorio_relatorio() to anon;
