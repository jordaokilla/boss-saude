-- Provas do corte das fraudes no BOSS Saúde. Cada prova escreve OK ou FALHA.
\set ON_ERROR_STOP 0
create function pg_temp.ok(p_nome text, p_cond boolean) returns void language plpgsql as $$
begin raise notice '%', case when coalesce(p_cond, false) then 'OK    ' else 'FALHA ' end || p_nome; end $$;
create function pg_temp.quem(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || p, false) $$;
create function pg_temp.erro(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null; exception when others then return sqlerrm; end $$;
create function pg_temp.m(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000010' || n)::uuid $$;

-- 1. Sem cobrança: a recepção já não consegue; o gerente consegue, fica para conferir e o dono é avisado.
do $$
declare e text;
begin
  perform pg_temp.quem('a2');
  e := pg_temp.erro($q$ select saude.sem_cobranca(pg_temp.m(1), 'Revisão grátis') $q$);
  perform pg_temp.ok('1 recepção recusada: ' || coalesce(e, '(passou)'), e like 'Só o gerente%');
  perform pg_temp.ok('1 a marcação continua por pagar', (select sem_cobranca_motivo is null from saude.marcacoes where id = pg_temp.m(1)));
  e := pg_temp.erro($q$ select saude._sem_cobranca_base(pg_temp.m(1), 'x') $q$);
  perform pg_temp.ok('1 a função antiga não está exposta (sem execute para authenticated)',
    not has_function_privilege('authenticated', 'saude._sem_cobranca_base(uuid, text)', 'execute'));
  perform pg_temp.quem('a3');
  perform saude.sem_cobranca(pg_temp.m(1), 'Revisão grátis');
  perform pg_temp.ok('1 gerente da equipa marcou sem cobrança', (select sem_cobranca_motivo = 'Revisão grátis' from saude.marcacoes where id = pg_temp.m(1)));
  perform pg_temp.ok('1 ficou para conferir com o valor', exists (select 1 from saude.para_conferir where tipo = 'sem_cobranca' and valor = 15000 and marcacao_id = pg_temp.m(1)
     and por = '00000000-0000-0000-0000-0000000000a3' and mensagem like 'Sem cobrança: Ana Paciente, Consulta%'));
  perform pg_temp.ok('1 o dono recebeu o aviso no sino (e o gerente não)', (select count(*) from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a1' and type = 'saude' and message like 'Gil Gerente: Sem cobrança%') = 1
     and not exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a3'));
  perform pg_temp.quem('a1');
  perform saude.sem_cobranca(pg_temp.m(6), 'Cortesia do dono');
  perform pg_temp.ok('1 o dono marca sem cobrança sem se avisar a si próprio', (select count(*) from public.notifications) = 1);
end $$;

-- 2. Cobertura do seguro acima da habitual.
do $$
declare e text; r jsonb;
begin
  perform pg_temp.quem('a2');
  e := pg_temp.erro($q$ select saude.pagar('00000000-0000-0000-0000-0000000000d1', 'numerario', array[pg_temp.m(2)], null, null, null, 100) $q$);
  perform pg_temp.ok('2 recepção a 100% recusada: ' || coalesce(e, '(passou)'), e = 'A seguradora cobre habitualmente 80%: acima disso só o gerente.');
  r := saude.pagar('00000000-0000-0000-0000-0000000000d1', 'numerario', array[pg_temp.m(2)], null, null, null, 80);
  perform pg_temp.ok('2 recepção a 80% recebe (paga 3 000, seguro 12 000), sem conferir', (r->>'pago')::numeric = 3000 and (r->>'seguro')::numeric = 12000
     and not exists (select 1 from saude.para_conferir where tipo = 'seguro_acima'));
  perform pg_temp.quem('a3');
  r := saude.pagar('00000000-0000-0000-0000-0000000000d1', 'numerario', array[pg_temp.m(3)], null, null, null, 90);
  perform pg_temp.ok('2 gerente a 90% passa e fica para conferir', (r->>'pago')::numeric = 1500
     and exists (select 1 from saude.para_conferir where tipo = 'seguro_acima' and conta_id = (r->>'conta_id')::uuid and valor = 13500 and mensagem like '%cobertura de 90% (habitual 80%)%'));
end $$;

-- 3. Cancelar depois de chegar pede motivo e fica para conferir; antes de chegar, como antes.
do $$
declare e text;
begin
  perform pg_temp.quem('a2');
  e := pg_temp.erro($q$ select saude.cancelar(pg_temp.m(7)) $q$);
  perform pg_temp.ok('3 sem motivo recusado: ' || coalesce(e, '(passou)'), e like 'A pessoa já chegou%');
  perform saude.cancelar(pg_temp.m(7), 'Desistiu de esperar');
  perform pg_temp.ok('3 cancelada e para conferir', (select estado = 'cancelada' from saude.marcacoes where id = pg_temp.m(7))
     and exists (select 1 from saude.para_conferir where tipo = 'cancelada_depois_de_chegar' and marcacao_id = pg_temp.m(7) and mensagem like '%Motivo: Desistiu de esperar'));
  perform saude.cancelar(pg_temp.m(8));
  perform pg_temp.ok('3 marcada (não chegou) cancela sem motivo e sem conferir', (select estado = 'cancelada' from saude.marcacoes where id = pg_temp.m(8))
     and not exists (select 1 from saude.para_conferir where marcacao_id = pg_temp.m(8)));
end $$;

-- 4. Pagar normal continua igual (Bruno, m4, sem seguro).
do $$
declare r jsonb;
begin
  perform pg_temp.quem('a2');
  r := saude.pagar('00000000-0000-0000-0000-0000000000d2', 'multicaixa', array[pg_temp.m(4)]);
  perform pg_temp.ok('4 pagar sem seguro: factura de 15 000', (r->>'pago')::numeric = 15000 and r->>'factura_numero' is not null);
end $$;

-- 5. Fecho do dia: só o gerente; listas novas.
do $$
declare e text; f jsonb;
begin
  perform pg_temp.quem('a2');
  e := pg_temp.erro($q$ select saude.fecho_do_dia() $q$);
  perform pg_temp.ok('5 recepção não vê o fecho', e like 'Sem permissão%');
  perform pg_temp.quem('a3');
  f := saude.fecho_do_dia();
  perform pg_temp.ok('5 fecho mantém os números antigos (recebido 19 500)', (f->>'recebido')::numeric = 19500 and (f->>'sem_cobranca')::int = 2);
  perform pg_temp.ok('5 para conferir: 4 registos (2 sem cobrança, seguro, cancelada)', jsonb_array_length(f->'para_conferir') = 4);
  perform pg_temp.ok('5 lista sem cobrança com motivo e quem', jsonb_array_length(f->'sem_cobranca_lista') = 2
     and f->'sem_cobranca_lista'->0->>'por' is not null and f->'sem_cobranca_lista'->0->>'motivo' = 'Revisão grátis');
  perform pg_temp.ok('5 cancelada depois de chegar', jsonb_array_length(f->'canceladas_depois_de_chegar') = 1);
  perform pg_temp.ok('5 por pagar: m5 (Bruno, 15 000)', jsonb_array_length(f->'por_pagar_lista') = 1 and (f->'por_pagar_lista'->0->>'valor')::numeric = 15000);
  e := f->'para_conferir'->0->>'id';
  f := saude.conferido(e::uuid);
  perform pg_temp.ok('5 conferido: fica visto e por quem', exists (select 1 from jsonb_array_elements(f) x where x->>'id' = e
     and (x->>'visto')::boolean and x->>'visto_por' = 'Gil Gerente') and (select count(*) from saude.para_conferir where visto_em is not null) = 1);
  perform pg_temp.quem('a2');
  e := pg_temp.erro($q$ select saude.conferido((select id from saude.para_conferir limit 1)) $q$);
  perform pg_temp.ok('5 recepção não marca conferido', e like 'Sem permissão%');
end $$;

-- 6. Sem internet: preço abaixo do BOSS e cobertura acima ficam para o gerente.
-- A réplica local não tem as séries do aparelho: a função de base é trocada por uma que só responde como a verdadeira
-- (a emissão em si está provada nas provas da contingência); prova-se o que a função nova faz à volta dela.
create or replace function saude._pagar_contingencia_base(p_aparelho uuid, p_serie uuid, p_numero int, p_feita_em timestamptz,
  p_data date, p_pessoa uuid, p_linhas jsonb, p_pagamentos jsonb, p_total numeric, p_hash text,
  p_cobertura numeric default null, p_cliente jsonb default null, p_emitida_por uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_numero = 9 then return jsonb_build_object('estado', 'feito', 'repetida', true, 'numero', 'FR BOSS-CT1-26/9', 'total', p_total); end if;
  return jsonb_build_object('estado', case when p_numero = 3 then 'aviso' else 'feito' end,
    'mensagem', case when p_numero = 3 then 'Os pagamentos registados (500 Kz) não somam o total da factura (1000 Kz).' end,
    'conta_id', gen_random_uuid(), 'invoice_id', gen_random_uuid(), 'numero', 'FR BOSS-CT1-26/' || p_numero, 'total', p_total, 'repetida', false);
end $$;

do $$
declare
  ap uuid := '11111111-1111-4111-8111-111111111111';
  s uuid := gen_random_uuid(); r jsonb; d date := (now() at time zone 'Africa/Luanda')::date;
  l jsonb := jsonb_build_array(jsonb_build_object('marcacao', pg_temp.m(5), 'produto', '00000000-0000-0000-0000-0000000000b1', 'nome', 'Consulta',
           'servico', 'Consulta', 'quantidade', 1, 'preco', 1000, 'taxa', 0, 'isencao', 'M12', 'subtotal', 1000, 'iva', 0, 'cheio', 1000));
begin
  perform pg_temp.quem('a2');
  r := saude.pagar_contingencia(ap, s, 1, now(), d, '00000000-0000-0000-0000-0000000000d2', l, '[{"forma":"numerario","valor":1000}]', 1000, 'h',
         null, null, '00000000-0000-0000-0000-0000000000a2');
  perform pg_temp.ok('6 preço abaixo do BOSS vira aviso: ' || coalesce(r->>'mensagem', ''), r->>'estado' = 'aviso'
     and r->>'mensagem' = '«Consulta» saiu por 1000 Kz e no BOSS custa 15000 Kz.');
  perform pg_temp.ok('6 ficou para conferir por quem emitiu, e o dono foi avisado', exists (select 1 from saude.para_conferir where tipo = 'sem_internet'
     and por = '00000000-0000-0000-0000-0000000000a2' and valor = 1000 and mensagem like 'Factura FR BOSS-CT1-26/1 sem internet (Bruno Paciente): «Consulta»%')
     and exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a1' and message like 'Rita Recepção: Factura FR BOSS-CT1-26/1%'));
  r := saude.pagar_contingencia(ap, s, 2, now(), d, '00000000-0000-0000-0000-0000000000d1', l || '[]', '[{"forma":"numerario","valor":1000}]', 1000, 'h', 95);
  perform pg_temp.ok('6 cobertura acima da habitual vira aviso: ' || coalesce(r->>'mensagem', ''), r->>'mensagem' like 'Saiu com o seguro a cobrir 95%, acima do habitual (80%).%');
  r := saude.pagar_contingencia(ap, s, 3, now(), d, '00000000-0000-0000-0000-0000000000d2',
         jsonb_build_array(l->0 || '{"cheio": 15000, "subtotal": 15000}'), '[{"forma":"numerario","valor":500}]', 1000, 'h');
  perform pg_temp.ok('6 aviso da função de base também fica para conferir, sem avisar o dono', exists (select 1 from saude.para_conferir where mensagem like 'Factura FR BOSS-CT1-26/3%não somam%')
     and not exists (select 1 from public.notifications where message like '%26/3%'));
  r := saude.pagar_contingencia(ap, s, 4, now(), d, '00000000-0000-0000-0000-0000000000d2',
         jsonb_build_array(l->0 || '{"cheio": 15000, "subtotal": 15000}'), '[{"forma":"numerario","valor":15000}]', 15000, 'h');
  perform pg_temp.ok('6 factura certa: sem avisos e nada para conferir', r->>'estado' = 'feito' and not exists (select 1 from saude.para_conferir where mensagem like '%26/4%'));
  r := saude.pagar_contingencia(ap, s, 9, now(), d, '00000000-0000-0000-0000-0000000000d2', l, '[]', 1000, 'h');
  perform pg_temp.ok('6 repetida não volta a conferir', (r->>'repetida')::boolean and not exists (select 1 from saude.para_conferir where mensagem like '%26/9%'));
end $$;
