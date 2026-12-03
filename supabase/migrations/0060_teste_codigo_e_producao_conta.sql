-- Pessoas em teste: o código provisório T001… passa a ser aceito na Coleta (antes a regra só aceitava CL…),
-- e a produção de quem está em teste volta a somar normalmente no painel e nos relatórios (conta para a meta do dia).
alter table public.operadores drop constraint operadores_codigo_check;
alter table public.operadores add constraint operadores_codigo_check check (codigo ~ '^(CL[0-9]{3,4}|T[0-9]{3,4})$');
do $do$ declare d text; n text; begin
  d := pg_get_functiondef('private.painel_publico_agregado(date,uuid,smallint)'::regprocedure);
  n := replace(d, '
     and o.teste_desde is null and o.reprovado_em is null', '');
  if n = d then raise exception 'painel_publico_agregado: trecho não encontrado'; end if; execute n;
  d := pg_get_functiondef('public.relatorio_agregado(timestamptz,timestamptz)'::regprocedure);
  n := replace(d, '
     and not exists (select 1 from public.operadores t where t.id = o.operador_id and (t.teste_desde is not null or t.reprovado_em is not null))', '');
  if n = d then raise exception 'relatorio_agregado: trecho não encontrado'; end if; execute n;
end $do$;
