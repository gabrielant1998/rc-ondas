-- Anormal na Coleta: onda (ou só a quantidade) com problema. Segue a mesma regra do Procurando:
-- fica fora da meta até alguém concluir; concluída, conta para quem concluiu, no dia em que concluiu.
-- Por baixo é uma onda em Procurando marcada com procura_sku = '#ANORMAL' (procura_local = observação),
-- por isso todas as contas do Procurando (painel, relatórios, equipe) já valem para ela.

alter table public.gestores add column if not exists pode_anormal boolean not null default false;
update public.gestores set pode_anormal = true where perfil is distinct from 'bipador';
alter table public.gestores drop constraint gestores_bipador_ck;
alter table public.gestores add constraint gestores_bipador_ck check (perfil <> 'bipador' or (
  not admin and not pode_config and not pode_individual and not pode_registros and not pode_pessoas and not pode_metas and not pode_semana and not pode_teste
  and not pode_anormal
  and galpao_id is not null and abas is not null
  and abas <@ array['painel','op','op.ctl','op.ace','op.aus','prod','prod.aus','prs']::text[]));

create or replace function private.g_pode(perm text)
 returns boolean language sql stable security definer set search_path = '' as $function$
  select coalesce((select case perm when 'config' then g.pode_config when 'individual' then g.pode_individual
                                    when 'registros' then g.pode_registros when 'pessoas' then g.pode_pessoas
                                    when 'metas' then g.pode_metas when 'semana' then g.pode_semana
                                    when 'teste' then g.pode_teste when 'anormal' then g.pode_anormal else false end
                   from public.gestores g where g.email = private.gestor_email()), false)
$function$;

create or replace function private.anormal_pode() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if private.gestor_email() is null then
    raise exception 'Entre como gestor para usar o Anormal.' using errcode = '42501'; end if;
  if not (private.g_admin() or private.g_pode('anormal')) then
    raise exception 'Seu acesso não inclui o Anormal. Peça ao administrador para liberar "Pode usar o Anormal" em Config › Gestores e bipadores.' using errcode = '42501'; end if;
end $$;

-- registrar: p_wn existente marca a onda (toda, ou só p_qtd se for menor); p_wn novo ou vazio cria a onda já em Anormal
create or replace function public.anormal_registrar(p_id uuid, p_operador uuid, p_tipo text, p_qtd integer, p_wn text default null, p_obs text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.ondas; op public.operadores; wn text := nullif(btrim(coalesce(p_wn, '')), ''); obs text := nullif(btrim(coalesce(p_obs, '')), '');
        quem text; itens jsonb := '[]'::jsonb;
begin
  perform private.anormal_pode();
  if obs is not null and length(obs) > 60 then raise exception 'Observação grande demais (até 60 caracteres).' using errcode = '22023'; end if;
  if wn is not null and length(wn) > 40 then raise exception 'Número da onda muito longo (até 40 caracteres).' using errcode = '22023'; end if;
  if p_qtd is null or p_qtd < 1 or p_qtd > 100000 then raise exception 'Informe a quantidade (de 1 a 100000).' using errcode = '22023'; end if;
  select * into o from public.ondas where id = p_id;
  if found then return jsonb_build_object('id', o.id, 'wn', o.wn, 'ja_existia', true); end if;
  if p_operador is not null then
    select * into op from public.operadores where id = p_operador and excluido_em is null;
    if not found then raise exception 'Pessoa da Coleta não encontrada ou excluída.' using errcode = '23503'; end if;
  end if;
  if wn is not null then select * into o from public.ondas where wn_norm = public.normaliza_wn(wn) for update; end if;
  if wn is not null and o.id is not null then
    if private.g_outro_galpao(o.galpao_id) then raise exception 'A onda % é de outro galpão.', o.wn using errcode = '42501'; end if;
    if o.status = 1 then raise exception 'A onda % já está pendente (no Procurando ou no Anormal).', o.wn using errcode = '22023'; end if;
    if o.status = 2 then raise exception 'A onda % está em difícil acesso e não pode ir para o Anormal.', o.wn using errcode = '22023'; end if;
    if p_qtd > o.quantidade then raise exception 'A onda % tem % unidades. A quantidade anormal não pode ser maior.', o.wn, o.quantidade using errcode = '22023'; end if;
    if p_qtd < o.quantidade then itens := jsonb_build_array(jsonb_build_object('sku', 'ANORMAL', 'qtd', p_qtd)); end if;
    quem := coalesce(op.nome, (select x.nome from public.operadores x where x.id = o.operador_id));
    update public.ondas set status = 1, concluida_em = null, encerrada_auto = false,
           procura_sku = '#ANORMAL', procura_local = obs, procura_itens = itens, procura_marcas = '{}',
           procura_nome = quem, procura_em = now(), procura_achou_por = null,
           procura_hist = (case when jsonb_array_length(procura_hist) >= 45 then '[]'::jsonb else procura_hist end)
                          || jsonb_build_array(jsonb_build_object('e', 'm', 'q', quem, 't', now()))
     where id = o.id returning * into o;
    return jsonb_build_object('id', o.id, 'wn', o.wn, 'marcada', true, 'quantidade', o.quantidade, 'tipo', o.tipo, 'operador_id', o.operador_id, 'registrada_em', o.registrada_em, 'procura_em', o.procura_em, 'procura_hist', o.procura_hist, 'procura_itens', o.procura_itens);
  end if;
  if p_operador is null then raise exception 'Escolha a pessoa da Coleta.' using errcode = '22023'; end if;
  insert into public.ondas (id, wn, operador_id, tipo, quantidade, status, registrada_em, concluida_em,
         procura_sku, procura_local, procura_nome, procura_em, procura_hist)
  values (p_id, coalesce(wn, 'ANO' || upper(substr(replace(p_id::text, '-', ''), 1, 12))), p_operador, p_tipo, p_qtd, 1, now(), null,
         '#ANORMAL', obs, op.nome, now(), jsonb_build_array(jsonb_build_object('e', 'm', 'q', op.nome, 't', now())))
  returning * into o;
  return jsonb_build_object('id', o.id, 'wn', o.wn, 'marcada', false, 'quantidade', o.quantidade, 'tipo', o.tipo, 'operador_id', o.operador_id, 'registrada_em', o.registrada_em, 'procura_em', o.procura_em, 'procura_hist', o.procura_hist, 'procura_itens', o.procura_itens);
end $$;

-- concluir: conta para quem concluiu (pelo nome), no dia de hoje
create or replace function public.anormal_concluir(p_id uuid, p_nome text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.ondas; quem text := nullif(btrim(coalesce(p_nome, '')), '');
begin
  perform private.anormal_pode();
  if quem is null then raise exception 'Informe quem concluiu.' using errcode = '22023'; end if;
  if length(quem) > 80 then raise exception 'Nome grande demais (até 80 caracteres).' using errcode = '22023'; end if;
  select * into o from public.ondas where id = p_id for update;
  if not found or o.procura_sku is distinct from '#ANORMAL' then raise exception 'Registro anormal não encontrado. Atualize a página.' using errcode = 'P0001'; end if;
  if private.g_outro_galpao(o.galpao_id) then raise exception 'Este registro é de outro galpão.' using errcode = '42501'; end if;
  if o.status <> 1 then raise exception 'Este registro já foi concluído.' using errcode = 'P0001'; end if;
  update public.ondas set status = 0, concluida_em = greatest(now(), registrada_em), procura_achou_por = quem,
         procura_hist = procura_hist || jsonb_build_array(jsonb_build_object('e', 'a', 'q', quem, 't', now()))
   where id = o.id returning * into o;
  return jsonb_build_object('id', o.id, 'concluida_em', o.concluida_em, 'procura_hist', o.procura_hist);
end $$;

revoke all on function public.anormal_registrar(uuid, uuid, text, integer, text, text), public.anormal_concluir(uuid, text), private.anormal_pode() from public, anon;
grant execute on function public.anormal_registrar(uuid, uuid, text, integer, text, text), public.anormal_concluir(uuid, text) to authenticated;
grant execute on function private.anormal_pode() to authenticated;

-- o Procurando não mexe em registro anormal
do $$ declare d text; n text; begin
 d := pg_get_functiondef('public.marcar_procurando(text,text,text,text,jsonb,text[])'::regprocedure);
 n := replace(d, $q$if o.status = 2 then raise exception$q$, $q$if o.status = 1 and o.procura_sku = '#ANORMAL' then raise exception 'A onda % está no Anormal. Conclua pela Coleta › Anormal.', o.wn using errcode = 'P0001'; end if;
  if o.status = 2 then raise exception$q$);
 if n = d then raise exception 'marcar_procurando: trecho não encontrado'; end if; execute n;
 d := pg_get_functiondef('public.encontrar_procurando(text,text)'::regprocedure);
 n := replace(d, $q$where wn_norm = public.normaliza_wn(p_wn) and status = 1;$q$, $q$where wn_norm = public.normaliza_wn(p_wn) and status = 1 and procura_sku is distinct from '#ANORMAL';$q$);
 if n = d then raise exception 'encontrar_procurando: trecho não encontrado'; end if; execute n;
end $$;
