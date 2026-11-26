-- Dados da base de testes do BOSS Saúde: uma casa («Clínica Boa Saúde (teste)», no plano que permite vários
-- módulos), uma segunda empresa para provar o isolamento («Outra Empresa (teste)», já criada pelos dados do
-- restaurante) e as pessoas da equipa, cada uma com login. Uma delas tem acesso à clínica mas está activa na outra
-- empresa, para provar a regra das várias empresas.
-- A senha dos utilizadores de teste não fica no repositório: defina-a antes de correr,
--   set teste.senha = '<senha>';
do $$
declare
  v_emp uuid := gen_random_uuid();
  v_senha text := current_setting('teste.senha');
  r record; v_id uuid;
begin
  if exists (select 1 from public.companies where name = 'Clínica Boa Saúde (teste)') then
    raise exception 'Os dados de teste do BOSS Saúde já existem.';
  end if;
  insert into public.companies (id, name, nif, address) values (v_emp, 'Clínica Boa Saúde (teste)', '5000000002', 'Rua da Saúde, 7, Maianga');
  insert into public.billing_settings (company_id, city, phone) values (v_emp, 'Luanda', '923 000 001');
  insert into public.company_subscriptions (company_id, plan_type, expires_at) values (v_emp, 'basic', now() + interval '1 year');
  for r in select * from (values
      ('dono@saude.teste', 'Helena Dona', 'owner', 'Directora'),
      ('recepcao@saude.teste', 'Rita Recepção', null, 'Recepcionista'),
      ('enfermagem@saude.teste', 'Rosa Enfermeira', null, 'Enfermeira'),
      ('medico@saude.teste', 'Mateus André', null, 'Médico'),
      ('medica@saude.teste', 'Paula Neto', null, 'Médica'),
      ('estetica@saude.teste', 'Carla Jorge', null, 'Esteticista'),
      ('semacesso@saude.teste', 'Sara Sem Acesso', null, 'Contabilista')) as t(email, nome, papel, cargo) loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email,
      extensions.crypt(v_senha, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', r.nome), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', r.email, 'email_verified', true), 'email', now(), now(), now());
    insert into public.profiles (id, company_id, full_name, email, position) values (v_id, v_emp, r.nome, r.email, r.cargo);
    if r.papel is not null then insert into public.user_roles (user_id, company_id, role) values (v_id, v_emp, r.papel::public.app_role); end if;
  end loop;

  -- Uma pessoa com acesso à clínica mas activa noutra empresa (a ficha dela aponta para a «Outra Empresa»).
  v_id := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', 'partilhada@saude.teste',
    extensions.crypt(v_senha, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('name', 'Marta Partilhada'), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', 'partilhada@saude.teste', 'email_verified', true), 'email', now(), now(), now());
  insert into public.profiles (id, company_id, full_name, email, position)
  values (v_id, (select id from public.companies where name = 'Outra Empresa (teste)'), 'Marta Partilhada', 'partilhada@saude.teste', 'Consultora');
  insert into public.company_access (user_id, company_id, "position") values (v_id, v_emp, 'Fisioterapeuta');

  insert into public.billing_clients (company_id, name, nif) values
    (v_emp, 'Consumidor Final', '999999999'), (v_emp, 'Seguradora Exemplo, S.A.', '5410000001');
  insert into public.warehouses (company_id, name, is_default) values (v_emp, 'Clínica', true);
  -- Serviços de saúde isentos de IVA; estética com 14% (preço sem IVA escolhido para o final dar um número redondo).
  insert into public.billing_products (company_id, name, description, price, vat_rate, tax_exemption_code, category, track_stock) values
    (v_emp, 'Consulta de clínica geral', 'Com o médico de serviço', 15000, 0, 'M12', 'Consultas', false),
    (v_emp, 'Consulta de pediatria', null, 18000, 0, 'M12', 'Consultas', false),
    (v_emp, 'Electrocardiograma', null, 12000, 0, 'M12', 'Exames', false),
    (v_emp, 'Limpeza de pele profunda', 'Rosto', 15789.47, 14, null, 'Rosto', false),
    (v_emp, 'Depilação a laser, pernas', 'Sessão avulsa', 21929.82, 14, null, 'Laser', false),
    (v_emp, 'Creme hidratante', 'Produto de venda', 4385.96, 14, null, 'Produtos', true);
end $$;
