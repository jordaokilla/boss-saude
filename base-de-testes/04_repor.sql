-- Limpa o BOSS Saúde da base de testes, para repetir as provas do princípio. Não toca no restaurante.
-- (As fichas, as triagens, os atendimentos, os documentos e os acessos vão com as pessoas e as marcações.)
truncate saude.marcacoes, saude.senhas, saude.pessoas, saude.servico_profissionais, saude.servicos, saude.salas,
  saude.equipa, saude.definicoes, saude.sinais, saude.numeracao, saude.medicamentos cascade;
delete from public.company_modules where module = 'saude';
delete from public.notifications where type = 'saude';
delete from public.employee_vacations;
delete from public.meetings;
delete from public.teste_turnos;
