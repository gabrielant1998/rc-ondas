-- Procurando: os itens que foram para o Procurando ficam fora da meta até alguém concluir a onda.
-- Concluída, essa quantidade conta para quem concluiu (nome dado em "Encontrada por" ou "Baixa por"),
-- no dia em que concluiu. O resto da onda conta para quem a registrou, como sempre.
-- Quem concluiu sem estar cadastrado na Coleta: entra só no total do dia (sem pessoa).
create index if not exists ondas_procura_em_idx on public.ondas (procura_em) where procura_em is not null;

create or replace function private.nome_norm(t text)
returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(translate(btrim(coalesce(t, '')),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç', 'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'), '\s+', ' ', 'g'))
$$;

-- quantidade que foi para o Procurando (soma dos itens; sem itens, a onda inteira), nunca mais que a onda
create or replace function private.procura_pq(q integer, itens jsonb)
returns integer language sql immutable set search_path = '' as $$
  select least(q, coalesce(nullif((select sum(coalesce((i->>'qtd')::numeric, 0))::integer
    from jsonb_array_elements(case when jsonb_typeof(itens) = 'array' then itens else '[]'::jsonb end) i), 0), q))
$$;

-- pessoa da Coleta pelo nome: primeiro no mesmo galpão, depois em qualquer galpão; só se for uma só
create or replace function private.op_por_nome(p_nome text, p_galpao uuid)
returns uuid language sql stable set search_path = '' as $$
  select case when count(*) filter (where x.galpao_id = p_galpao) = 1 then (array_agg(x.id) filter (where x.galpao_id = p_galpao))[1]
              when count(*) = 1 then (array_agg(x.id))[1] end
    from public.operadores x
   where x.excluido_em is null and p_nome is not null and private.nome_norm(x.nome) = private.nome_norm(p_nome)
$$;

-- quem concluiu e quando (Encontrada por; se não tiver nome, Baixa por)
create or replace function private.procura_conclusao(h jsonb, fallback timestamptz)
returns table (quem text, t timestamptz) language sql immutable set search_path = '' as $$
  select coalesce(nullif((select e->>'q' from jsonb_array_elements(h) e where e->>'e' = 'a' limit 1), ''),
                  (select e->>'q' from jsonb_array_elements(h) e where e->>'e' = 'b' limit 1)),
         coalesce((select (e->>'t')::timestamptz from jsonb_array_elements(h) e where e->>'e' = 'a' limit 1), fallback)
$$;

grant execute on function private.nome_norm(text), private.procura_pq(integer, jsonb), private.op_por_nome(text, uuid),
  private.procura_conclusao(jsonb, timestamptz) to anon, authenticated;

create or replace function public.relatorio_agregado(p_ini timestamptz, p_fim timestamptz)
returns table (dia date, galpao_id uuid, operador_id uuid, tipo text, ondas integer, unidades integer)
language sql stable set search_path = '' as $function$
  with base as (
    select o.operador_id, o.galpao_id, o.tipo, o.quantidade, o.registrada_em, o.concluida_em, o.procura_hist,
           (o.procura_em is not null and o.procura_hist @> '[{"e":"m"}]'::jsonb) pr,
           case when o.procura_em is not null and o.procura_hist @> '[{"e":"m"}]'::jsonb then private.procura_pq(o.quantidade, o.procura_itens) else 0 end pq
      from public.ondas o
     where o.status = 0 and p_fim - p_ini <= interval '400 days'
       and o.registrada_em < p_fim
       and (o.registrada_em >= p_ini or (o.procura_em is not null and o.registrada_em >= p_ini - interval '60 days'))
  ), linhas as (
    select (coalesce(b.concluida_em, b.registrada_em) at time zone 'America/Sao_Paulo')::date d, b.galpao_id g, b.operador_id op, b.tipo ty, b.quantidade - b.pq un
      from base b where b.registrada_em >= p_ini and (not b.pr or b.quantidade - b.pq > 0)
    union all
    select (c.t at time zone 'America/Sao_Paulo')::date, b.galpao_id, private.op_por_nome(c.quem, b.galpao_id), b.tipo, b.pq
      from base b cross join lateral private.procura_conclusao(b.procura_hist, coalesce(b.concluida_em, b.registrada_em)) c
     where b.pr and b.pq > 0 and c.t >= p_ini and c.t < p_fim
  )
  select d, g, op, ty, count(*)::int, coalesce(sum(un), 0)::int from linhas group by 1, 2, 3, 4
$function$;

do $do$ declare d text; n text; begin
  d := pg_get_functiondef('private.painel_publico_agregado(date,uuid,smallint)'::regprocedure);
  n := replace(d, '   from public.ondas w
   join public.operadores o on o.id=w.operador_id', '   from (
     select x.operador_id, x.operador_id as op_reg, x.galpao_id, x.tipo, x.quantidade - x.pq as quantidade, x.status, x.registrada_em, x.concluida_em, x.tempo_zerado, x.procura_hist
       from (select w0.*, case when w0.procura_em is not null and w0.procura_hist @> ''[{"e":"m"}]''::jsonb then private.procura_pq(w0.quantidade, w0.procura_itens) else 0 end pq
               from public.ondas w0 where w0.status=0) x
      where not (x.pq > 0 and x.quantidade - x.pq <= 0)
     union all
     select private.op_por_nome(c.quem, w1.galpao_id), w1.operador_id, w1.galpao_id, w1.tipo, private.procura_pq(w1.quantidade, w1.procura_itens), 0, c.t, c.t, true, ''[]''::jsonb
       from public.ondas w1 cross join lateral private.procura_conclusao(w1.procura_hist, coalesce(w1.concluida_em, w1.registrada_em)) c
      where w1.status=0 and w1.procura_em is not null and w1.procura_hist @> ''[{"e":"m"}]''::jsonb
   ) w
   join public.operadores o on o.id=w.op_reg');
  if n = d then raise exception 'painel_publico_agregado: trecho não encontrado'; end if; execute n;
end $do$;
