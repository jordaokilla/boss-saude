-- Uma empresa de demonstração na base de testes, para provar a rotina que a repõe (`saude._demo_repor`).
-- Corre depois da migração `*_saude_demonstracao.sql`. A senha é a dos utilizadores de teste:
--   set teste.senha = '<senha>';
do $$
declare
  v_emp uuid := gen_random_uuid();
  v_senha text := current_setting('teste.senha');
  v_hash text := extensions.crypt(v_senha, extensions.gen_salt('bf'));
  r record; v_id uuid;
begin
  if exists (select 1 from public.companies where name = 'Clínica Vida (Demonstração de teste)') then
    raise exception 'A demonstração de teste já existe.';
  end if;
  insert into public.companies (id, name, nif, address) values (v_emp, 'Clínica Vida (Demonstração de teste)', '5000000003', 'Avenida da Saúde, 10, Luanda');
  insert into public.billing_settings (company_id, city, phone) values (v_emp, 'Luanda', '923 000 002');
  insert into public.company_subscriptions (company_id, plan_type, expires_at) values (v_emp, 'basic', now() + interval '50 years');
  insert into saude.demo (company_id, nome, senha_hash) values (v_emp, 'Clínica Vida', v_hash);
  for r in select * from (values
      ('demo.dono@saude.teste', 'Helena Flor', 'owner', 'Directora', 'dono'),
      ('demo.recepcao@saude.teste', 'Rita Paulo', null, 'Recepcionista', 'recepcao'),
      ('demo.enfermagem@saude.teste', 'Rosa Lima', null, 'Enfermeira', 'enfermagem'),
      ('demo.medico@saude.teste', 'Mateus André', null, 'Médico', 'medico'),
      ('demo.medica@saude.teste', 'Paula Neto', null, 'Médica', 'medica'),
      ('demo.estetica@saude.teste', 'Carla Jorge', null, 'Esteticista', 'estetica')) as t(email, nome, papel, cargo, personagem) loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email, v_hash, now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', r.nome), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', r.email, 'email_verified', true), 'email', now(), now(), now());
    insert into public.profiles (id, company_id, full_name, email, position) values (v_id, v_emp, r.nome, r.email, r.cargo);
    if r.papel is not null then insert into public.user_roles (user_id, company_id, role) values (v_id, v_emp, r.papel::public.app_role); end if;
    insert into saude.demo_contas (company_id, user_id, personagem) values (v_emp, v_id, r.personagem);
  end loop;
  insert into public.billing_clients (company_id, name, nif) values
    (v_emp, 'Consumidor Final', '999999999'), (v_emp, 'Seguradora Exemplo, S.A.', '5410000001');
  insert into public.warehouses (company_id, name, is_default) values (v_emp, 'Clínica', true);
  insert into public.billing_products (company_id, name, description, price, vat_rate, tax_exemption_code, category, track_stock) values
    (v_emp, 'Consulta de clínica geral', 'Com o médico de serviço', 15000, 0, 'M12', 'Consultas', false),
    (v_emp, 'Consulta de pediatria', null, 18000, 0, 'M12', 'Consultas', false),
    (v_emp, 'Electrocardiograma', null, 12000, 0, 'M12', 'Exames', false),
    (v_emp, 'Limpeza de pele profunda', 'Rosto', 15789.47, 14, null, 'Rosto', false),
    (v_emp, 'Depilação a laser, pernas', 'Sessão avulsa', 21929.82, 14, null, 'Laser', false);
end $$;
