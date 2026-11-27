-- A empresa de demonstração do BOSS Saúde na base do BOSS («Clínica Vida (Demonstração)»), para os comerciais.
-- Corre uma só vez, depois das migrações `*_saude*.sql`. É uma empresa normal (nunca `companies.is_demo`),
-- registada em `saude.demo`; a tarefa «saude-demo» repõe-a sozinha. As contas entram pelo nome de utilizador
-- (saude.dono, saude.recepcao, saude.enfermagem, saude.medico, saude.medica, saude.estetica) e usam a senha da
-- demonstração do restaurante: copia-se o hash, a senha não fica escrita em lado nenhum.
do $$
declare
  v_emp uuid := gen_random_uuid();
  v_hash text := (select d.senha_hash from restaurante.demo d limit 1);
  r record; v_id uuid; v_turno uuid;
begin
  if v_hash is null then raise exception 'Falta a demonstração do restaurante, de onde vem a senha.'; end if;
  if exists (select 1 from public.companies where name = 'Clínica Vida (Demonstração)') then
    raise exception 'A demonstração do BOSS Saúde já existe.';
  end if;

  -- A empresa (os gatilhos do BOSS criam o teste grátis, o cliente «Consumidor Final» e o armazém).
  insert into public.companies (id, name, nif, address, plan, max_members, subscription_expires_at)
  values (v_emp, 'Clínica Vida (Demonstração)', '5000000002', 'Avenida da Demonstração, 20, Maianga, Luanda',
          'professional', 50, timestamptz '2099-12-31 23:59:59+00');
  update public.company_subscriptions
     set plan_type = 'professional', status = 'active', expires_at = timestamptz '2099-12-31 23:59:59+00',
         billing_cycle = 'annual', is_first_subscription = false
   where company_id = v_emp;
  if not found then
    insert into public.company_subscriptions (company_id, plan_type, status, expires_at, is_trial, billing_cycle, is_first_subscription)
    values (v_emp, 'professional', 'active', timestamptz '2099-12-31 23:59:59+00', true, 'annual', false);
  end if;
  if not exists (select 1 from public.billing_settings s where s.company_id = v_emp) then
    insert into public.billing_settings (company_id, city, phone, country, postal_code, is_configured)
    values (v_emp, 'Luanda', '+244 900 000 000', 'Angola', '0000', true);
  end if;
  insert into saude.demo (company_id, nome, senha_hash) values (v_emp, 'Clínica Vida', v_hash);

  -- As contas: uma por personagem. O gatilho do BOSS cria a ficha; aqui acerta-se como nas contas criadas por quem gere.
  for r in select * from (values
      ('saude.dono', 'Helena Flor', 'owner', 'Directora', 'dono'),
      ('saude.recepcao', 'Rita Paulo', 'member', 'Recepcionista', 'recepcao'),
      ('saude.enfermagem', 'Rosa Lima', 'member', 'Enfermeira', 'enfermagem'),
      ('saude.medico', 'Mateus André', 'member', 'Médico', 'medico'),
      ('saude.medica', 'Paula Neto', 'member', 'Médica', 'medica'),
      ('saude.estetica', 'Carla Jorge', 'member', 'Esteticista', 'estetica')) as t(utilizador, nome, papel, cargo, personagem) loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.utilizador || '@interno.local', v_hash, now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('username', r.utilizador, 'full_name', r.nome, 'login_type', 'username', 'email_verified', true, 'invitation_token', 'admin-created'),
      now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
      jsonb_build_object('sub', v_id::text, 'email', r.utilizador || '@interno.local', 'email_verified', false, 'phone_verified', false),
      'email', now(), now(), now());
    update public.profiles p
       set company_id = v_emp, full_name = r.nome, username = r.utilizador, position = r.cargo, login_type = 'username',
           access_level = case when r.papel = 'owner' then 'admin' else 'colaborador' end,
           account_type = 'internal', email_verified = true, status = 'active', onboarding_completed = true, must_change_password = false
     where p.id = v_id;
    if not found then raise exception 'A ficha de % não foi criada pelo gatilho do BOSS.', r.utilizador; end if;
    insert into public.user_roles (user_id, company_id, role) values (v_id, v_emp, r.papel::public.app_role);
    insert into saude.demo_contas (company_id, user_id, personagem) values (v_emp, v_id, r.personagem);
  end loop;

  -- Quem atende trabalha todos os dias, do princípio da manhã à noite, para a demonstração dar para marcar a qualquer hora.
  insert into public.work_shifts (company_id, name, work_start, work_end, work_days)
  values (v_emp, 'Demonstração (todos os dias)', time '06:00', time '23:30', array[1, 2, 3, 4, 5, 6, 7])
  returning id into v_turno;
  insert into public.employee_shifts (employee_id, company_id, shift_id)
  select c.user_id, v_emp, v_turno from saude.demo_contas c
   where c.company_id = v_emp and c.personagem in ('medico', 'medica', 'estetica');

  -- A seguradora de exemplo e os serviços (os de saúde isentos de IVA; os de estética a 14%).
  insert into public.billing_clients (company_id, name, nif, client_type, city, country)
  values (v_emp, 'Seguradora Exemplo, S.A.', '5410000001', 'empresa', 'Luanda', 'Angola');
  insert into public.billing_products (company_id, name, description, price, vat_rate, tax_exemption_code, category, track_stock, product_type, unit) values
    (v_emp, 'Consulta de clínica geral', 'Com o médico de serviço', 15000, 0, 'M12', 'Consultas', false, 'service', 'un'),
    (v_emp, 'Consulta de pediatria', null, 18000, 0, 'M12', 'Consultas', false, 'service', 'un'),
    (v_emp, 'Electrocardiograma', null, 12000, 0, 'M12', 'Exames', false, 'service', 'un'),
    (v_emp, 'Limpeza de pele profunda', 'Rosto', 15789.47, 14, null, 'Rosto', false, 'service', 'un'),
    (v_emp, 'Depilação a laser, pernas', 'Sessão avulsa', 21929.82, 14, null, 'Laser', false, 'service', 'un');
end $$;

-- Compõe a demonstração pela primeira vez (depois, a tarefa «saude-demo» trata disso de 30 em 30 minutos).
select saude._demo_manter() as demonstracoes_repostas;
