-- Pessoas em teste (Coleta e Embalagem): trabalham normal com código provisório (T001…), a produção delas fica fora
-- dos totais da equipe enquanto estão em teste. Aprovada: ganha o código definitivo (CL… ou PR…) e a produção passa a contar.
-- Reprovada: sai da operação e fica na lista de reprovados (o nome avisa quando alguém cadastrar de novo).
-- Permissão própria: "Pode gerenciar pessoas em teste" (começa igual a "Pode cadastrar e editar pessoas").
alter table public.operadores add column teste_desde timestamptz, add column reprovado_em timestamptz;
alter table public.prod_pessoas add column teste_desde timestamptz, add column reprovado_em timestamptz;

alter table public.gestores add column pode_teste boolean not null default true;
update public.gestores set pode_teste = pode_pessoas where perfil = 'gestor';
update public.gestores set pode_teste = false where perfil = 'bipador';
alter table public.gestores drop constraint gestores_bipador_ck;
alter table public.gestores add constraint gestores_bipador_ck check (perfil <> 'bipador' or (
  not admin and not pode_config and not pode_individual and not pode_registros and not pode_pessoas and not pode_metas and not pode_semana and not pode_teste
  and galpao_id is not null and abas is not null
  and abas <@ array['painel','op','op.ctl','op.ace','op.aus','prod','prod.aus','prs']::text[]));

create or replace function private.g_pode(perm text)
returns boolean language sql stable security definer set search_path = '' as $function$
  select coalesce((select case perm when 'config' then g.pode_config when 'individual' then g.pode_individual
                                    when 'registros' then g.pode_registros when 'pessoas' then g.pode_pessoas
                                    when 'metas' then g.pode_metas when 'semana' then g.pode_semana
                                    when 'teste' then g.pode_teste else false end
                   from public.gestores g where g.email = private.gestor_email()), false)
$function$;

create function private.teste_pode(p_galpao uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.gestor_email() is not null and ((select private.g_admin()) or ((select private.g_pode('teste')) and p_galpao = (select private.g_galpao())))
$$;

-- código provisório livre nas duas listas (Coleta e Embalagem)
create function private.prox_codigo_teste()
returns text language sql stable security definer set search_path = '' as $$
  select 'T' || lpad(n::text, 3, '0') from generate_series(1, 9999) n
  where not exists (select 1 from public.operadores o where o.excluido_em is null and o.codigo = 'T' || lpad(n::text, 3, '0'))
    and not exists (select 1 from public.prod_pessoas p where p.excluido_em is null and p.codigo = 'T' || lpad(n::text, 3, '0'))
  order by n limit 1
$$;

create function public.teste_criar_coleta(p_nome text, p_galpao uuid, p_turno smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare nm text := regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g'); r public.operadores;
begin
  if not private.teste_pode(p_galpao) then
    raise exception 'Sem permissão para cadastrar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
  if length(nm) < 2 or length(nm) > 80 then raise exception 'Nome inválido: informe o nome da pessoa (2 a 80 letras)' using errcode = '22023'; end if;
  if p_turno not in (1, 2) then raise exception 'Turno inválido: escolha o 1º ou o 2º turno' using errcode = '22023'; end if;
  if not exists (select 1 from public.galpoes where id = p_galpao) then raise exception 'Galpão não encontrado' using errcode = '23503'; end if;
  if exists (select 1 from public.operadores where excluido_em is null and lower(btrim(nome)) = lower(nm)) then
    raise exception 'Já existe uma pessoa ativa na Coleta chamada %. Use o nome com sobrenome para diferenciar.', nm using errcode = '23505'; end if;
  insert into public.operadores (codigo, nome, turno, galpao_id, teste_desde)
  values (private.prox_codigo_teste(), nm, p_turno, p_galpao, now()) returning * into r;
  return jsonb_build_object('id', r.id, 'codigo', r.codigo);
end $$;

create function public.teste_criar_embalagem(p_nome text, p_galpao uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare nm text := regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g'); r public.prod_pessoas;
begin
  if not private.teste_pode(p_galpao) then
    raise exception 'Sem permissão para cadastrar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
  if length(nm) < 2 or length(nm) > 80 then raise exception 'Nome inválido: informe o nome da pessoa (2 a 80 letras)' using errcode = '22023'; end if;
  if not exists (select 1 from public.galpoes where id = p_galpao) then raise exception 'Galpão não encontrado' using errcode = '23503'; end if;
  insert into public.prod_pessoas (codigo, nome, galpao_id, criado_por, teste_desde)
  values (private.prox_codigo_teste(), nm, p_galpao, private.gestor_email(), now()) returning * into r;
  insert into public.prod_auditoria (tabela, registro, acao, depois, email) values ('prod_pessoas', r.id::text, 'criar', to_jsonb(r), private.gestor_email());
  return jsonb_build_object('id', r.id, 'codigo', r.codigo);
end $$;

create function public.teste_aprovar(p_setor text, p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare c text; o public.operadores; p public.prod_pessoas;
begin
  if p_setor = 'coleta' then
    select * into o from public.operadores where id = p_id and excluido_em is null and teste_desde is not null for update;
    if not found then raise exception 'Pessoa em teste não encontrada (já aprovada, reprovada ou excluída)' using errcode = '23503'; end if;
    if not private.teste_pode(o.galpao_id) then
      raise exception 'Sem permissão para aprovar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
    c := private.prox_codigo_operador();
    update public.operadores set codigo = c, teste_desde = null where id = p_id;
  elsif p_setor = 'embalagem' then
    select * into p from public.prod_pessoas where id = p_id and excluido_em is null and teste_desde is not null for update;
    if not found then raise exception 'Pessoa em teste não encontrada (já aprovada, reprovada ou excluída)' using errcode = '23503'; end if;
    if not private.teste_pode(p.galpao_id) then
      raise exception 'Sem permissão para aprovar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
    select 'PR' || lpad((coalesce(max((substring(x.codigo from 3))::int), 0) + 1)::text, 3, '0') into c from public.prod_pessoas x where x.codigo ~ '^PR[0-9]+$';
    update public.prod_pessoas set codigo = c, teste_desde = null where id = p_id;
    insert into public.prod_auditoria (tabela, registro, acao, antes, depois, email)
    select 'prod_pessoas', p_id::text, 'aprovar', to_jsonb(p), to_jsonb(x), private.gestor_email() from public.prod_pessoas x where x.id = p_id;
  else raise exception 'Setor inválido: use Coleta ou Embalagem' using errcode = '22023'; end if;
  return c;
end $$;

create function public.teste_reprovar(p_setor text, p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare o public.operadores; p public.prod_pessoas;
begin
  if p_setor = 'coleta' then
    select * into o from public.operadores where id = p_id and excluido_em is null and teste_desde is not null for update;
    if not found then raise exception 'Pessoa em teste não encontrada (já aprovada, reprovada ou excluída)' using errcode = '23503'; end if;
    if not private.teste_pode(o.galpao_id) then
      raise exception 'Sem permissão para reprovar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
    update public.operadores set reprovado_em = now(), excluido_em = now() where id = p_id;
  elsif p_setor = 'embalagem' then
    select * into p from public.prod_pessoas where id = p_id and excluido_em is null and teste_desde is not null for update;
    if not found then raise exception 'Pessoa em teste não encontrada (já aprovada, reprovada ou excluída)' using errcode = '23503'; end if;
    if not private.teste_pode(p.galpao_id) then
      raise exception 'Sem permissão para reprovar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
    update public.prod_atribuicoes set fim = now() where pessoa_id = p_id and fim is null and inicio < now();
    delete from public.prod_atribuicoes a where a.pessoa_id = p_id and a.fim is null
      and not exists (select 1 from public.prod_bipagens b where b.atribuicao_id = a.id);
    update public.prod_pessoas set reprovado_em = now(), excluido_em = now() where id = p_id;
    insert into public.prod_auditoria (tabela, registro, acao, antes, email) values ('prod_pessoas', p_id::text, 'reprovar', to_jsonb(p), private.gestor_email());
  else raise exception 'Setor inválido: use Coleta ou Embalagem' using errcode = '22023'; end if;
  return 'ok';
end $$;

-- reprovados de todos os galpões (para o aviso de nome no cadastro); a lista da tela mostra só o galpão do gestor
create function public.teste_reprovados()
returns table (setor text, id uuid, codigo text, nome text, galpao_id uuid, teste_desde timestamptz, reprovado_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select 'coleta', o.id, o.codigo, o.nome, o.galpao_id, o.teste_desde, o.reprovado_em from public.operadores o
   where o.reprovado_em is not null and private.gestor_email() is not null
  union all
  select 'embalagem', p.id, p.codigo, p.nome, p.galpao_id, p.teste_desde, p.reprovado_em from public.prod_pessoas p
   where p.reprovado_em is not null and private.gestor_email() is not null
$$;

-- produção por dia de quem está em teste (desde o início do teste)
create function public.teste_estatisticas()
returns table (setor text, pessoa_id uuid, dia date, ondas integer, unidades integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.gestor_email() is null or not ((select private.g_admin()) or (select private.g_pode('teste'))) then
    raise exception 'Sem permissão para ver pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
  return query
  select 'coleta'::text, w.operador_id, (coalesce(w.concluida_em, w.registrada_em) at time zone 'America/Sao_Paulo')::date, count(*)::integer, coalesce(sum(w.quantidade), 0)::integer
    from public.ondas w join public.operadores o on o.id = w.operador_id
   where o.teste_desde is not null and o.excluido_em is null and w.status = 0 and w.registrada_em >= o.teste_desde - interval '1 day'
     and ((select private.g_admin()) or o.galpao_id = (select private.g_galpao()))
   group by 2, 3
  union all
  select 'embalagem'::text, b.pessoa_id, b.dia, count(*)::integer, coalesce(sum(case when b.origem = 'quantidade' then b.quantidade else 1 end), 0)::integer
    from public.prod_bipagens b join public.prod_pessoas p on p.id = b.pessoa_id
   where p.teste_desde is not null and p.excluido_em is null
     and ((select private.g_admin()) or p.galpao_id = (select private.g_galpao()))
   group by 2, 3;
end $$;

revoke all on function public.teste_criar_coleta(text, uuid, smallint), public.teste_criar_embalagem(text, uuid), public.teste_aprovar(text, uuid),
  public.teste_reprovar(text, uuid), public.teste_reprovados(), public.teste_estatisticas() from public, anon;
grant execute on function public.teste_criar_coleta(text, uuid, smallint), public.teste_criar_embalagem(text, uuid), public.teste_aprovar(text, uuid),
  public.teste_reprovar(text, uuid), public.teste_reprovados(), public.teste_estatisticas() to authenticated;

-- posto de quem está em teste: também quem pode gerenciar pessoas em teste
do $do$ declare d text; n text; begin
  d := pg_get_functiondef('public.prod_atribuir'::regproc);
  n := replace(d, '((select private.g_pode(''config'')) and ps.galpao_id = (select private.g_galpao()))',
                  '(((select private.g_pode(''config'')) or (ps.teste_desde is not null and (select private.g_pode(''teste'')))) and ps.galpao_id = (select private.g_galpao()))');
  if n = d then raise exception 'prod_atribuir: trecho de permissão não encontrado'; end if; execute n;
  -- painel sem login: quem está em teste ou foi reprovado fica fora dos números
  d := pg_get_functiondef('private.painel_publico_agregado(date,uuid,smallint)'::regprocedure);
  n := replace(d, 'and (p_turno is null or o.turno=p_turno)', 'and (p_turno is null or o.turno=p_turno)
     and o.teste_desde is null and o.reprovado_em is null');
  if n = d then raise exception 'painel_publico_agregado: trecho não encontrado'; end if; execute n;
  -- relatórios: idem
  d := pg_get_functiondef('public.relatorio_agregado(timestamptz,timestamptz)'::regprocedure);
  n := replace(d, 'where o.status = 0', 'where o.status = 0
     and not exists (select 1 from public.operadores t where t.id = o.operador_id and (t.teste_desde is not null or t.reprovado_em is not null))');
  if n = d then raise exception 'relatorio_agregado: trecho não encontrado'; end if; execute n;
end $do$;

-- reprovar (que também tira a pessoa da operação) vale com "Pode gerenciar pessoas em teste"
create or replace function private.operadores_confere_permissao()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.gestor_email() is null then return new; end if;
  if old.teste_desde is not null and new.reprovado_em is not null and old.reprovado_em is null and private.g_pode('teste') then return new; end if;
  if (new.meta_ind_ondas is distinct from old.meta_ind_ondas or new.meta_ind_qtd is distinct from old.meta_ind_qtd)
     and not private.g_pode('metas') then
    raise exception 'Sem permissão para alterar metas. Peça ao administrador para liberar "Pode alterar metas".' using errcode = '42501'; end if;
  if (new.nome, new.galpao_id, new.excluido_em) is distinct from (old.nome, old.galpao_id, old.excluido_em)
     and not private.g_pode('pessoas') then
    raise exception 'Sem permissão para editar pessoas. Peça ao administrador para liberar "Pode cadastrar e editar pessoas".' using errcode = '42501'; end if;
  if (new.turno, new.inicio, new.fim, new.almoco_ini, new.almoco_fim) is distinct from (old.turno, old.inicio, old.fim, old.almoco_ini, old.almoco_fim)
     and not (private.g_pode('pessoas') or private.g_pode('individual') or private.g_pode('config')) then
    raise exception 'Sem permissão para mudar turno ou horário. Peça ao administrador para liberar "Pode cadastrar e editar pessoas".' using errcode = '42501'; end if;
  -- teste: só pelas funções de aprovar e reprovar
  if (new.teste_desde is distinct from old.teste_desde or new.reprovado_em is distinct from old.reprovado_em) and not (private.g_admin() or private.g_pode('teste')) then
    raise exception 'Sem permissão para aprovar ou reprovar pessoas em teste. Peça ao administrador para liberar "Pode gerenciar pessoas em teste".' using errcode = '42501'; end if;
  return new;
end $$;
