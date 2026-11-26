-- Limpa o BOSS Saúde da base de testes, para repetir as provas do princípio. Não toca no restaurante.
truncate saude.marcacoes, saude.senhas, saude.pessoas, saude.servico_profissionais, saude.servicos, saude.salas,
  saude.equipa, saude.definicoes, saude.sinais cascade;
delete from public.company_modules where module = 'saude';
delete from public.employee_vacations;
delete from public.meetings;
delete from public.teste_turnos;
