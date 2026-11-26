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
