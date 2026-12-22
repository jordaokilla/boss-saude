-- Provas de saude.triagem_sem_rede e saude.notas_sem_rede, na base de testes, com a Clínica Vida de demonstração
-- (que se repõe sozinha). Corre-se no editor de SQL da base de testes; nunca na base do BOSS.
-- Os identificadores são os da demonstração de teste (recepção, enfermagem, Dr. Mateus André e duas marcações de hoje):
-- troque-os se a demonstração tiver sido recriada. Resultado esperado: 9 linhas, como na lista de baixo.
--  1 feito · 2 repetido = true · 3 ultrapassado · 4 feito com aviso «já tinha sido chamada» · 5 «Este envio não é seu.»
--  6 feito · 7 ultrapassado (texto acrescentado) · 8 recepção sem permissão · 9 estado na base
create temp table r (n int, nome text, v jsonb); grant all on r to authenticated;
do $$
declare
  enf text := 'ffe85016-a5d4-4afe-83f6-410f90ce00e8'; med text := 'b8911b0c-f992-43c6-91e3-b70b38d4c0de'; rec text := '7c09e0a8-344c-454b-9626-11bfb1377caa';
  m_espera uuid := '4ab412a0-e7c7-4f8c-9b8c-4b3b7a5d53eb'; m_feita uuid := '5f875291-9b0a-417d-823b-c2e33c919350';
  e1 uuid := gen_random_uuid(); e2 uuid := gen_random_uuid(); e3 uuid := gen_random_uuid(); e4 uuid := gen_random_uuid(); e5 uuid := gen_random_uuid();
  x jsonb;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', enf, 'role', 'authenticated')::text, true);
  insert into r values (1, 'triagem feita', saude.triagem_sem_rede(e1, m_espera, '{"queixa":"Dor de cabeça","temperatura":37.5}', now() - interval '10 minutes'));
  insert into r values (2, 'repetido devolve o primeiro', saude.triagem_sem_rede(e1, m_espera, '{"queixa":"outra"}', now()));
  insert into r values (3, 'mais antiga fica ultrapassada', saude.triagem_sem_rede(e2, m_espera, '{"queixa":"mais antiga"}', now() - interval '30 minutes'));
  insert into r values (4, 'já atendida: a triagem entra', saude.triagem_sem_rede(e5, m_feita, '{"queixa":"já chamada","pulso":80}', now() - interval '5 minutes'));
  perform set_config('request.jwt.claims', json_build_object('sub', med, 'role', 'authenticated')::text, true);
  begin x := saude.triagem_sem_rede(e1, m_espera, '{}', now()); insert into r values (5, 'envio de outra pessoa', x);
  exception when others then insert into r values (5, 'envio de outra pessoa recusado', to_jsonb(sqlerrm)); end;
  insert into r values (6, 'notas feitas', saude.notas_sem_rede(e3, m_feita, '{"plano":"Repouso e hidratação"}', now() - interval '1 minute'));
  insert into r values (7, 'notas antigas acrescentadas', saude.notas_sem_rede(e4, m_feita, '{"plano":"Texto antigo do aparelho","retorno_dias":30}', now() - interval '20 minutes'));
  perform set_config('request.jwt.claims', json_build_object('sub', rec, 'role', 'authenticated')::text, true);
  begin x := saude.triagem_sem_rede(gen_random_uuid(), m_espera, '{}', now()); insert into r values (8, 'recepção', x);
  exception when others then insert into r values (8, 'recepção recusada', to_jsonb(sqlerrm)); end;
  perform set_config('role', 'postgres', true);
  insert into r select 9, 'base', jsonb_build_object(
    'triagem', (select queixa from saude.triagens where marcacao_id = m_espera),
    'estado_espera', (select estado from saude.marcacoes where id = m_espera),
    'estado_feita', (select estado from saude.marcacoes where id = m_feita),
    'plano', (select plano from saude.atendimentos where marcacao_id = m_feita));
end $$;
select n, nome, v from r order by n;
