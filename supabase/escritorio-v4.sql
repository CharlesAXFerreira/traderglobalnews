-- Escritório virtual: atualização 4 (diário de trades, robô 1.04).
-- Guarda cada operação fechada das contas e as suas anotações sobre elas.
-- Precisa das atualizações anteriores (escritorio.sql e escritorio-v3.sql).
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.
--
-- Quem vê o quê:
--  * As operações aparecem no site com o apelido da conta (como o resto do escritório).
--  * As ANOTAÇÕES são privadas: só são lidas e gravadas com o código de conexão da conta.

create table if not exists public.operacoes (
  conta_id    uuid not null references public.contas(id) on delete cascade,
  ticket      bigint not null,          -- número da posição no MT5
  simbolo     text not null,
  direcao     smallint not null,        -- 0 = compra, 1 = venda
  volume      numeric,                  -- lotes
  entrada     timestamptz not null,     -- horário UTC
  saida       timestamptz not null,
  preco_in    numeric,
  preco_out   numeric,
  sl          numeric,
  tp          numeric,
  resultado   numeric not null,         -- líquido: lucro + swap + comissão + taxas, na moeda da conta
  pontos      numeric,                  -- distância em pontos do ativo (positiva = a favor)
  noticia     text,                     -- notícia forte perto da entrada/saída, se houver
  comentario  text,
  motivo      smallint,                 -- como fechou: 0 manual, 1 celular, 2 web, 3 robô, 4 stop, 5 alvo, 6 stop out
  primary key (conta_id, ticket)
);
alter table public.operacoes add column if not exists motivo smallint;
create index if not exists operacoes_saida on public.operacoes (conta_id, saida desc);

create table if not exists public.anotacoes (
  conta_id    uuid not null references public.contas(id) on delete cascade,
  ticket      bigint not null,
  nota        text check (char_length(nota) <= 2000),
  tags        text[] not null default '{}',
  estrelas    smallint check (estrelas between 0 and 5),
  atualizado_em timestamptz not null default now(),
  primary key (conta_id, ticket)
);

alter table public.operacoes enable row level security;
alter table public.anotacoes enable row level security;
revoke all on public.operacoes, public.anotacoes from anon, authenticated;

-- conta dona de um código (ou erro)
create or replace function public._conta_do_codigo(p_token text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_token is null or char_length(p_token) <> 64 then raise exception 'codigo invalido'; end if;
  select id into v_id from contas where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and ativa;
  if v_id is null then raise exception 'codigo invalido'; end if;
  return v_id;
end $$;
revoke execute on function public._conta_do_codigo(text) from public, anon, authenticated;

-- 1) O robô manda as operações fechadas (até 500 por vez). Repetir a mesma operação só atualiza.
create or replace function public.enviar_operacoes(p_token text, p_ops jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_id uuid := _conta_do_codigo(p_token); v_n int;
begin
  if jsonb_typeof(p_ops) <> 'array' then raise exception 'lista invalida'; end if;
  if jsonb_array_length(p_ops) > 500 or octet_length(p_ops::text) > 250000 then raise exception 'dados grandes demais'; end if;

  insert into operacoes as o (conta_id, ticket, simbolo, direcao, volume, entrada, saida, preco_in, preco_out, sl, tp, resultado, pontos, noticia, comentario, motivo)
  select v_id, (x->>'ticket')::bigint, left(x->>'simbolo', 30), case when (x->>'direcao')::int = 1 then 1 else 0 end,
         (x->>'volume')::numeric, to_timestamp((x->>'entrada')::bigint), to_timestamp((x->>'saida')::bigint),
         (x->>'preco_in')::numeric, (x->>'preco_out')::numeric, nullif((x->>'sl')::numeric, 0), nullif((x->>'tp')::numeric, 0),
         (x->>'resultado')::numeric, (x->>'pontos')::numeric, left(nullif(x->>'noticia', ''), 120), left(nullif(x->>'comentario', ''), 60), (x->>'motivo')::smallint
    from jsonb_array_elements(p_ops) x
   where x->>'ticket' is not null and x->>'simbolo' is not null and x->>'resultado' is not null
  on conflict (conta_id, ticket) do update set
      simbolo = excluded.simbolo, direcao = excluded.direcao, volume = excluded.volume, entrada = excluded.entrada, saida = excluded.saida,
      preco_in = excluded.preco_in, preco_out = excluded.preco_out, sl = excluded.sl, tp = excluded.tp,
      resultado = excluded.resultado, pontos = excluded.pontos, noticia = coalesce(excluded.noticia, o.noticia), comentario = excluded.comentario, motivo = excluded.motivo;
  get diagnostics v_n = row_count;
  return 'ok ' || v_n;
end $$;
revoke execute on function public.enviar_operacoes(text, jsonb) from public;
grant execute on function public.enviar_operacoes(text, jsonb) to anon;

-- 2) O site lê as operações (sem anotações). Formato curto para a página carregar rápido:
--    [ticket, simbolo, direcao, volume, entrada(epoch), saida(epoch), preco_in, preco_out, sl, tp, resultado, pontos, noticia, comentario, motivo]
create or replace function public.diario(p_dias int default 400)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'apelido', c.apelido, 'moeda', r.moeda,
      'ops', (select coalesce(jsonb_agg(jsonb_build_array(o.ticket, o.simbolo, o.direcao, o.volume,
                 extract(epoch from o.entrada)::bigint, extract(epoch from o.saida)::bigint,
                 o.preco_in, o.preco_out, o.sl, o.tp, o.resultado, o.pontos, o.noticia, o.comentario, o.motivo) order by o.saida), '[]'::jsonb)
                from operacoes o
               where o.conta_id = c.id and o.saida >= now() - make_interval(days => least(greatest(coalesce(p_dias, 400), 1), 3650)))
    ) order by c.criada_em), '[]'::jsonb)
  from contas c left join resultados r on r.conta_id = c.id
  where c.ativa;
$$;
revoke execute on function public.diario(int) from public;
grant execute on function public.diario(int) to anon;

-- 3) Anotações: só com o código da conta.
--    Devolve {"id": conta, "apelido": ..., "notas": [[ticket, nota, tags, estrelas], ...]}
create or replace function public.diario_notas(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_id uuid := _conta_do_codigo(p_token);
begin
  return jsonb_build_object('id', v_id, 'apelido', (select apelido from contas where id = v_id),
    'notas', (select coalesce(jsonb_agg(jsonb_build_array(a.ticket, a.nota, to_jsonb(a.tags), a.estrelas)), '[]'::jsonb)
                from anotacoes a where a.conta_id = v_id));
end $$;
revoke execute on function public.diario_notas(text) from public;
grant execute on function public.diario_notas(text) to anon;

create or replace function public.anotar(p_token text, p_ticket bigint, p_nota text, p_tags text[], p_estrelas int)
returns text language plpgsql security definer set search_path = public as $$
declare v_id uuid := _conta_do_codigo(p_token); v_tags text[];
begin
  select coalesce(array_agg(left(t, 30)), '{}') into v_tags
    from (select distinct trim(t) t from unnest(coalesce(p_tags, '{}')) t where trim(t) <> '' limit 12) x;
  if coalesce(trim(p_nota), '') = '' and cardinality(v_tags) = 0 and coalesce(p_estrelas, 0) = 0 then
    delete from anotacoes where conta_id = v_id and ticket = p_ticket;
    return 'apagada';
  end if;
  insert into anotacoes (conta_id, ticket, nota, tags, estrelas, atualizado_em)
  values (v_id, p_ticket, left(nullif(trim(p_nota), ''), 2000), v_tags, nullif(least(greatest(coalesce(p_estrelas, 0), 0), 5), 0), now())
  on conflict (conta_id, ticket) do update set nota = excluded.nota, tags = excluded.tags, estrelas = excluded.estrelas, atualizado_em = now();
  return 'ok';
end $$;
revoke execute on function public.anotar(text, bigint, text, text[], int) from public;
grant execute on function public.anotar(text, bigint, text, text[], int) to anon;
