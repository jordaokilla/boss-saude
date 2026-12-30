-- Dados das provas: a clínica, o dono, a recepção, um gerente da equipa, um médico, um serviço de 15 000 Kz (isento),
-- uma seguradora (cobertura habitual 80 %), uma pessoa com seguro e o «Consumidor final».
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dono@t'), ('00000000-0000-0000-0000-0000000000a2', 'recepcao@t'),
  ('00000000-0000-0000-0000-0000000000a3', 'gerente@t'), ('00000000-0000-0000-0000-0000000000a4', 'medico@t');
insert into public.companies (id, name, nif) values ('00000000-0000-0000-0000-00000000c0c0', 'Clínica Teste', '5000000002');
insert into public.company_subscriptions (company_id, plan_type, expires_at) values ('00000000-0000-0000-0000-00000000c0c0', 'scale', now() + interval '1 year');
insert into public.profiles (id, company_id, full_name, email) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000c0c0', 'Helena Dona', 'dono@t'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000c0c0', 'Rita Recepção', 'recepcao@t'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000c0c0', 'Gil Gerente', 'gerente@t'),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000c0c0', 'Mateus Médico', 'medico@t');
insert into public.user_roles (user_id, company_id, role) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000c0c0', 'owner');
insert into public.billing_clients (id, company_id, name, nif) values
  ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-00000000c0c0', 'Consumidor final', '999999999'),
  ('00000000-0000-0000-0000-0000000000f8', '00000000-0000-0000-0000-00000000c0c0', 'Seguradora, S.A.', '5410000001');
insert into public.warehouses (company_id, name, is_default) values ('00000000-0000-0000-0000-00000000c0c0', 'Clínica', true);
insert into public.billing_products (id, company_id, name, price, vat_rate, tax_exemption_code, track_stock) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000c0c0', 'Consulta', 15000, 0, 'M12', false);
insert into saude.definicoes (company_id, nome, tipo) values ('00000000-0000-0000-0000-00000000c0c0', 'Clínica Teste', 'clinica');
insert into public.company_modules (company_id, module) values ('00000000-0000-0000-0000-00000000c0c0', 'saude') on conflict do nothing;
insert into saude.equipa (company_id, user_id, papel, atende) values
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000a2', 'recepcao', false),
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000a3', 'gerente', false),
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000a4', 'profissional', true);
insert into saude.servicos (id, company_id, product_id, duracao_min) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000b1', 30);
insert into saude.seguradoras (id, company_id, billing_client_id, cobertura) values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000f8', 80);
insert into saude.pessoas (id, company_id, processo, nome, seguradora_id, seguro_numero) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000c0c0', 1, 'Ana Paciente', '00000000-0000-0000-0000-0000000000e2', 'AP-1'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000c0c0', 2, 'Bruno Paciente', null, null);
-- Marcações de hoje, directamente nas tabelas (sem os gatilhos da agenda): m1..m6 concluídas, m7 chegou, m8 marcada.
alter table saude.marcacoes disable trigger user;
insert into saude.marcacoes (id, company_id, pessoa_id, servico_id, profissional_id, dia, inicio, fim, estado, chegou_em, concluido_em)
select ('00000000-0000-0000-0000-00000000010' || n)::uuid, '00000000-0000-0000-0000-00000000c0c0',
       case when n in (1, 2, 3) then '00000000-0000-0000-0000-0000000000d1' else '00000000-0000-0000-0000-0000000000d2' end::uuid,
       '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a4', (now() at time zone 'Africa/Luanda')::date,
       make_time(8 + n, 0, 0), make_time(8 + n, 30, 0),
       case when n <= 6 then 'concluida' when n = 7 then 'chegou' else 'marcada' end,
       case when n <= 7 then now() end, case when n <= 6 then now() end
  from generate_series(1, 8) n;
alter table saude.marcacoes enable trigger user;
