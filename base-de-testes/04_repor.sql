-- Limpa o BOSS Saúde da base de testes, para repetir as provas do princípio. Não toca no restaurante.
-- (As fichas, as triagens, os atendimentos, os documentos, os acessos, as contas e os pacotes vão com as pessoas,
-- as marcações e os serviços.)
truncate saude.marcacoes, saude.senhas, saude.pessoas, saude.servico_profissionais, saude.servicos, saude.salas,
  saude.equipa, saude.definicoes, saude.sinais, saude.numeracao, saude.medicamentos, saude.seguradoras cascade;
delete from public.company_modules where module = 'saude';
delete from public.notifications where type = 'saude';
delete from public.invoices where company_id in (select id from public.companies where name = 'Clínica Boa Saúde (teste)');
delete from public.billing_clients where nif = '005512345LA041'
  and company_id in (select id from public.companies where name = 'Clínica Boa Saúde (teste)');
delete from public.employee_vacations;
delete from public.meetings;
delete from public.teste_turnos;
