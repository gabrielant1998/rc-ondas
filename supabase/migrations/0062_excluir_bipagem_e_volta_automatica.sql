-- 1) Embalagem: gestor com permissão de registros pode excluir uma bipagem do seu galpão (admin: todos)
drop policy if exists prod_bipagens_excluir on public.prod_bipagens;
create policy prod_bipagens_excluir on public.prod_bipagens for delete to authenticated
 using ((select private.g_pode('registros')) and ((select private.g_admin()) or galpao_id = (select private.g_galpao())));

-- 2) Volta automática: quando a pessoa bipa, a ausência aberta dela no mesmo dia é encerrada no horário da bipagem
create or replace function private.volta_auto_coleta() returns trigger
 language plpgsql security definer set search_path = '' as $$
begin
 if new.operador_id is not null then
  update public.ausencias a set fim = new.registrada_em
   where a.operador_id = new.operador_id
     and a.inicio < new.registrada_em
     and (a.fim is null or a.fim > new.registrada_em)
     and (a.inicio at time zone 'America/Sao_Paulo')::date = (new.registrada_em at time zone 'America/Sao_Paulo')::date;
 end if;
 return null;
end $$;
drop trigger if exists ondas_volta_auto on public.ondas;
create trigger ondas_volta_auto after insert on public.ondas for each row execute function private.volta_auto_coleta();

create or replace function private.volta_auto_embalagem() returns trigger
 language plpgsql security definer set search_path = '' as $$
begin
 update public.prod_ausencias a set fim = new.bipada_em
  where a.pessoa_id = new.pessoa_id
    and a.inicio < new.bipada_em
    and (a.fim is null or a.fim > new.bipada_em)
    and (a.inicio at time zone 'America/Sao_Paulo')::date = (new.bipada_em at time zone 'America/Sao_Paulo')::date;
 return null;
end $$;
drop trigger if exists prod_bipagens_volta_auto on public.prod_bipagens;
create trigger prod_bipagens_volta_auto after insert on public.prod_bipagens for each row execute function private.volta_auto_embalagem();
revoke all on function private.volta_auto_coleta() from public, anon, authenticated;
revoke all on function private.volta_auto_embalagem() from public, anon, authenticated;

-- 3) Procurando: onda que não está na Coleta dava "Servidor com problema" (P0002 vira HTTP 500).
--    Agora responde como erro comum (HTTP 400) com a explicação.
do $$ declare d text; begin
 select pg_get_functiondef('public.marcar_procurando(text,text,text,text,jsonb,text[])'::regprocedure) into d;
 d := replace(d, $q$raise exception 'Onda % não está registrada', p_wn using errcode = 'P0002'$q$,
   $q$raise exception 'A onda % não está registrada na Coleta. Registre a onda na Coleta primeiro e depois marque como procurando.', p_wn using errcode = 'P0001'$q$);
 execute d;
end $$;
