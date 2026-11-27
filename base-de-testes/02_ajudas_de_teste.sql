-- Só na base de testes, depois das migrações do BOSS Saúde: ajudas para as provas mexerem no relógio.
-- «fechar_notas» faz de conta que o atendimento terminou há 25 horas (as notas fecham ao fim de 24).
create or replace function public.teste_saude(p_accao text, p_marcacao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_emp uuid := public.get_user_company_id((select auth.uid()));
begin
  if p_accao = 'fechar_notas' then
    update saude.atendimentos a set concluido_em = now() - interval '25 hours'
     where a.marcacao_id = p_marcacao and a.company_id = v_emp and a.concluido_em is not null;
    if not found then raise exception 'Atendimento por concluir ou de outra empresa.'; end if;
  else
    raise exception 'Acção desconhecida.';
  end if;
end $$;
revoke all on function public.teste_saude(text, uuid) from public, anon;
grant execute on function public.teste_saude(text, uuid) to authenticated;

-- O WhatsApp do BOSS de faz de conta, para as provas dos lembretes (só quem gere a empresa de teste):
-- «ligar» põe um número ligado na empresa; «conversa» regista que um telefone escreveu há p_dias dias;
-- «parar» marca que esse telefone pediu para não receber; «limpar» tira tudo.
create or replace function public.teste_whatsapp(p_accao text, p_telefone text default null, p_dias int default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_emp uuid := public.get_user_company_id((select auth.uid()));
  v_canal uuid;
  v_num text := regexp_replace(coalesce(p_telefone, ''), '[^0-9]', '', 'g');
begin
  if v_emp is null or not public.is_owner_or_manager((select auth.uid())) then raise exception 'Só quem gere a empresa de teste.'; end if;
  if p_accao = 'limpar' then
    delete from public.whatsapp_channels ch where ch.company_id = v_emp;
    return;
  end if;
  select ch.id into v_canal from public.whatsapp_channels ch where ch.company_id = v_emp order by ch.connected_at limit 1;
  if p_accao = 'ligar' then
    if v_canal is null then
      insert into public.whatsapp_channels (company_id, status, phone, connected_at) values (v_emp, 'connected', '244923000000', now());
    else
      update public.whatsapp_channels ch set status = 'connected' where ch.id = v_canal;
    end if;
  elsif p_accao = 'desligar' then
    update public.whatsapp_channels ch set status = 'disconnected' where ch.company_id = v_emp;
  elsif p_accao in ('conversa', 'parar') then
    if v_canal is null or v_num = '' then raise exception 'Ligue primeiro o número e diga o telefone.'; end if;
    if length(v_num) = 9 then v_num := '244' || v_num; end if;
    insert into public.whatsapp_conversations (company_id, channel_id, wa_jid, phone, opted_out, last_inbound_at)
    values (v_emp, v_canal, v_num || '@s.whatsapp.net', v_num, p_accao = 'parar', now() - make_interval(days => p_dias))
    on conflict (channel_id, wa_jid) do update
      set opted_out = excluded.opted_out or (p_accao = 'parar'),
          last_inbound_at = case when p_accao = 'parar' then public.whatsapp_conversations.last_inbound_at else excluded.last_inbound_at end;
  else
    raise exception 'Acção desconhecida.';
  end if;
end $$;
revoke all on function public.teste_whatsapp(text, text, int) from public, anon;
grant execute on function public.teste_whatsapp(text, text, int) to authenticated;
