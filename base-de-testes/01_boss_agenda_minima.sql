-- Base de testes · o mínimo da agenda do BOSS de que o BOSS Saúde depende.
-- Corre depois da réplica do restaurante (boss-restaurante/base-de-testes/01_nucleo_boss_minimo.sql), na mesma base.
-- Imita `employee_work_schedule` e `agenda_slot_problem` do BOSS: turno (por omissão 08:00–17:00 de segunda a
-- sexta), férias aprovadas e reuniões. Os eventos de projecto e os participantes de reuniões ficam de fora.
-- Imita também `company_access` e `is_company_member` (uma pessoa pode ter acesso a várias empresas).

alter table public.profiles add column if not exists position text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists account_type text not null default 'internal';
alter table public.profiles add column if not exists status text not null default 'active';

-- Pessoas de várias empresas: o acesso a cada empresa (a ficha guarda só a empresa activa).
create table if not exists public.company_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  "position" text,
  access_level text,
  unique (user_id, company_id)
);
alter table public.company_access enable row level security;

create or replace function public.is_company_member(_user uuid, _company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select _user is not null and _company is not null and (
    exists (select 1 from public.company_access ca join public.profiles p on p.id = ca.user_id
             where ca.user_id = _user and ca.company_id = _company
               and coalesce(p.account_type::text, 'internal') = 'internal')
    or exists (select 1 from public.profiles p where p.id = _user and p.company_id = _company))
$$;
revoke all on function public.is_company_member(uuid, uuid) from public, anon;
grant execute on function public.is_company_member(uuid, uuid) to authenticated, service_role;

create table if not exists public.employee_vacations (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references auth.users (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  status text not null default 'approved'
);
alter table public.employee_vacations enable row level security;

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies (id) on delete cascade,
  meeting_date date not null,
  start_time time not null,
  end_time time,
  status text not null default 'scheduled',
  created_by uuid
);
alter table public.meetings enable row level security;

-- Só na base de testes: o turno de uma pessoa, quando não é o da empresa.
create table if not exists public.teste_turnos (
  employee_id uuid primary key references auth.users (id) on delete cascade,
  work_start time not null,
  work_end time not null,
  work_days smallint[] not null default '{1,2,3,4,5}'
);
alter table public.teste_turnos enable row level security;

create or replace function public.employee_work_schedule(_employee_id uuid)
returns table (work_start time, work_end time, work_days smallint[], overnight boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(t.work_start, time '08:00'), coalesce(t.work_end, time '17:00'),
         coalesce(t.work_days, '{1,2,3,4,5}'::smallint[]),
         coalesce(t.work_end, time '17:00') <= coalesce(t.work_start, time '08:00')
    from public.profiles p
    left join public.teste_turnos t on t.employee_id = p.id
   where p.id = _employee_id;
$$;

create or replace function public.agenda_slot_problem(p_user uuid, p_date date, p_start time, p_end time,
                                                      p_ignore_meeting uuid default null)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_ws time; v_we time; v_days smallint[]; v_overnight boolean;
begin
  if p_end <= p_start then return 'outside_hours'; end if;
  select s.work_start, s.work_end, s.work_days, s.overnight into v_ws, v_we, v_days, v_overnight
    from public.employee_work_schedule(p_user) s;
  if v_ws is null or not (extract(isodow from p_date)::smallint = any (v_days)) then return 'outside_hours'; end if;
  if (not v_overnight and (p_start < v_ws or p_end > v_we))
     or (v_overnight and p_start < v_ws and p_end > v_we) then
    return 'outside_hours';
  end if;
  if exists (select 1 from public.employee_vacations v
              where v.employee_id = p_user and v.status = 'approved' and p_date between v.start_date and v.end_date) then
    return 'away';
  end if;
  if exists (select 1 from public.meetings m
              where m.meeting_date = p_date and m.status in ('scheduled', 'in_progress')
                and m.id is distinct from p_ignore_meeting and m.created_by = p_user
                and m.start_time < p_end
                and (case when m.end_time is null then m.start_time + interval '1 hour'
                          when m.end_time <= m.start_time then time '23:59:59' else m.end_time end) > p_start) then
    return 'busy';
  end if;
  return null;
end $$;

revoke all on function public.employee_work_schedule(uuid) from public, anon, authenticated;
revoke all on function public.agenda_slot_problem(uuid, date, time, time, uuid) from public, anon, authenticated;
grant execute on function public.employee_work_schedule(uuid), public.agenda_slot_problem(uuid, date, time, time, uuid) to service_role;

-- Só na base de testes: as provas mudam o turno, as férias e as reuniões de uma pessoa da própria empresa.
create or replace function public.teste_agenda(p_user uuid, p_accao text, p_dia date default null,
  p_inicio time default null, p_fim time default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_emp uuid := public.get_user_company_id((select auth.uid()));
begin
  if v_emp is null or not exists (select 1 from public.profiles p where p.id = p_user and p.company_id = v_emp) then
    raise exception 'Pessoa de outra empresa.';
  end if;
  if p_accao = 'limpar' then
    delete from public.employee_vacations where employee_id = p_user;
    delete from public.meetings where created_by = p_user;
    delete from public.teste_turnos where employee_id = p_user;
  elsif p_accao = 'ferias' then
    insert into public.employee_vacations (employee_id, start_date, end_date) values (p_user, p_dia, p_dia);
  elsif p_accao = 'reuniao' then
    insert into public.meetings (company_id, meeting_date, start_time, end_time, created_by) values (v_emp, p_dia, p_inicio, p_fim, p_user);
  elsif p_accao = 'turno' then
    insert into public.teste_turnos (employee_id, work_start, work_end, work_days) values (p_user, p_inicio, p_fim, '{1,2,3,4,5,6,7}')
    on conflict (employee_id) do update set work_start = excluded.work_start, work_end = excluded.work_end, work_days = excluded.work_days;
  else
    raise exception 'Acção desconhecida.';
  end if;
end $$;
revoke all on function public.teste_agenda(uuid, text, date, time, time) from public, anon;
grant execute on function public.teste_agenda(uuid, text, date, time, time) to authenticated;

-- O sino do BOSS: os avisos que o BOSS Saúde deixa a quem atende e a quem gere.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  message text,
  link text,
  reference_id uuid,
  is_read boolean default false,
  created_at timestamptz default now()
);
alter table public.notifications enable row level security;

-- Só na base de testes: as provas lêem os avisos de quem chama.
create or replace function public.teste_avisos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('tipo', n.type, 'titulo', n.title, 'mensagem', n.message, 'link', n.link)
                            order by n.created_at), '[]'::jsonb)
    from public.notifications n where n.user_id = (select auth.uid());
$$;
revoke all on function public.teste_avisos() from public, anon;
grant execute on function public.teste_avisos() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- WhatsApp do BOSS, só o que os lembretes do BOSS Saúde consultam: os números ligados, as conversas (quem já
-- escreveu, quando, e quem pediu para parar) e os limites de ritmo. No BOSS vêm de 20261107090000_whatsapp_agentes.sql
-- e de 20270105090000_whatsapp_anti_bloqueio.sql.
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.whatsapp_channels (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  status text not null default 'pending',
  phone text,
  connected_at timestamptz
);
create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  channel_id uuid not null references public.whatsapp_channels (id) on delete cascade,
  wa_jid text not null,
  phone text,
  opted_out boolean not null default false,
  last_inbound_at timestamptz,
  unique (channel_id, wa_jid)
);
alter table public.whatsapp_channels enable row level security;
alter table public.whatsapp_conversations enable row level security;
revoke all on table public.whatsapp_channels, public.whatsapp_conversations from anon, authenticated;

create or replace function public._whatsapp_pacing_limits() returns jsonb
language sql immutable set search_path = '' as $$
  select '{
    "notice": {"per_minute": 3, "per_hour": 40, "gap_seconds": 15, "jitter_seconds": 20},
    "reply": {"per_minute": 20, "per_hour": 500},
    "contact": {"unanswered_notice": 4, "unanswered_reply": 8, "agent_per_hour": 30},
    "recent_days": 90
  }'::jsonb
$$;
revoke all on function public._whatsapp_pacing_limits() from public, anon, authenticated;
