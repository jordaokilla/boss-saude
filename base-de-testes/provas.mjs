// Provas da base do BOSS Saúde, feitas pela API como a aplicação as faz (login real, sem atalhos).
// Uso: URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas.mjs
// Corre contra a base de testes, acabada de preparar (04_repor.sql). Nunca contra a base do BOSS.
const URL = process.env.URL, CHAVE = process.env.CHAVE, SENHA = process.env.SENHA;
if (!URL || !CHAVE || !SENHA) { console.error("Faltam URL, CHAVE ou SENHA."); process.exit(2); }

let passou = 0, falhou = 0;
const ok = (cond, nome, extra = "") => { cond ? passou++ : falhou++; console.log(`${cond ? "✓" : "✗"} ${nome}${cond ? "" : "  → " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400)}`); };

async function entrar(email) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  return { token: j.access_token, id: j.user.id };
}
function cliente(sessao) {
  const h = { apikey: CHAVE, "Content-Type": "application/json", ...(sessao ? { Authorization: `Bearer ${sessao.token}` } : {}) };
  const ler = async (r) => { const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; } return r.ok ? { d } : { erro: d?.message ?? String(t), estado: r.status }; };
  return {
    id: sessao?.id ?? null,
    rpc: async (fn, args = {}) => ler(await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...h, "Content-Profile": "saude" }, body: JSON.stringify(args) })),
    // funções do BOSS (esquema public): os módulos e, só na base de testes, o plano e a agenda do BOSS
    pub: async (fn, args = {}) => ler(await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(args) })),
    ver: async (tabela, q = "select=*") => ler(await fetch(`${URL}/rest/v1/${tabela}?${q}`, { headers: { ...h, "Accept-Profile": "saude" } })),
  };
}

// Dias em Luanda (UTC+1, sem hora de verão).
const luanda = (d = new Date()) => new Date(d.getTime() + 3600e3);
const iso = (d) => d.toISOString().slice(0, 10);
const HOJE = iso(luanda());
function diaUtil(aPartirDe) { // o n-ésimo dia útil depois de hoje
  const d = luanda(); let n = 0;
  while (n < aPartirDe) { d.setUTCDate(d.getUTCDate() + 1); const s = d.getUTCDay(); if (s !== 0 && s !== 6) n++; }
  return iso(d);
}
function proximoSabado() { const d = luanda(); do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() !== 6); return iso(d); }
const D1 = diaUtil(1), D2 = diaUtil(2), SAB = proximoSabado();

const dono = cliente(await entrar("dono@saude.teste"));
const recepcao = cliente(await entrar("recepcao@saude.teste"));
const enf = cliente(await entrar("enfermagem@saude.teste"));
const medico = cliente(await entrar("medico@saude.teste"));
const medica = cliente(await entrar("medica@saude.teste"));
const estetica = cliente(await entrar("estetica@saude.teste"));
const sem = cliente(await entrar("semacesso@saude.teste"));
const outro = cliente(await entrar("dono@outra.teste"));
const partilhada = cliente(await entrar("partilhada@saude.teste"));
const publico = cliente(null);
let r;

// --- ligar o módulo e escolher a casa
r = await dono.rpc("eu");
if (r.d?.ja_configurado) { console.error("A base de testes não está limpa: corra primeiro o 04_repor.sql."); process.exit(2); }
ok(r.d?.activo === false && r.d.ja_configurado === false && r.d.casa === null, "antes de ligar, o BOSS Saúde não está activo", r);
ok(!!(await recepcao.rpc("activar", { p_tipo: "clinica" })).erro, "só o dono ou um gestor liga o BOSS Saúde");
ok(!!(await dono.rpc("activar", { p_tipo: "hospital" })).erro, "o tipo de casa tem de ser clínica, estética ou as duas");
r = await dono.rpc("activar", { p_nome: "Clínica Boa Saúde", p_tipo: "clinica" });
ok(r.d?.activo === true && r.d.modulo === "activo" && r.d.papel === "gerente" && r.d.casa?.tipo === "clinica", "o dono liga como clínica", r);
ok(r.d?.casa?.funcoes?.triagem === true && r.d.casa.funcoes.receitas === true && r.d.casa.funcoes.avaliacao === false && r.d.casa.funcoes.pacotes === false, "clínica: aparecem triagem e receitas; avaliação e pacotes ficam escondidos");
ok((await dono.pub("company_modules_status")).d?.modulos?.find((m) => m.modulo === "saude")?.estado === "activo", "o módulo «saude» fica activo na empresa, em Configurações › Módulos");
r = await dono.rpc("casa_guardar", { p_tipo: "estetica" });
ok(r.d?.casa?.tipo === "estetica" && r.d.casa.funcoes.avaliacao === true && r.d.casa.funcoes.pacotes === true && r.d.casa.funcoes.triagem === false && r.d.casa.funcoes.receitas === false, "mudar para estética: aparecem avaliação e pacotes; triagem e receitas somem", r);
r = await dono.rpc("casa_guardar", { p_funcoes: { receitas: true } });
ok(r.d?.casa?.funcoes?.receitas === true && r.d.casa.funcoes.triagem === false, "a casa liga uma função por cima do tipo (receitas num centro de estética)");
r = await dono.rpc("casa_guardar", { p_funcoes: { receitas: null } });
ok(r.d?.casa?.funcoes?.receitas === false, "e volta ao que o tipo dá");
ok(!!(await dono.rpc("casa_guardar", { p_funcoes: { voar: true } })).erro, "uma função inventada é recusada");
ok(!!(await dono.rpc("casa_guardar", { p_funcoes: { triagem: "sim" } })).erro, "uma função só se liga ou desliga");
ok(!!(await recepcao.rpc("casa_guardar", { p_tipo: "ambas" })).erro, "só o gerente muda a casa");
r = await dono.rpc("casa_guardar", { p_tipo: "ambas", p_nome: "Clínica Boa Saúde" });
ok(r.d?.casa?.tipo === "ambas" && Object.values(r.d.casa.funcoes).every((v) => v === true), "clínica e estética: fica com tudo");

// --- equipa e papéis
r = await dono.rpc("equipa_lista");
ok(r.d?.length === 8 && r.d.find((p) => p.user_id === dono.id)?.papel === "gerente", "o gerente vê as oito pessoas da empresa; o dono é gerente", r);
ok(r.d?.find((p) => p.user_id === partilhada.id)?.cargo === "Fisioterapeuta" && r.d.find((p) => p.user_id === medico.id)?.cargo === "Médico", "quem tem acesso à empresa mas está activa noutra também aparece, com o cargo que tem aqui");
ok(!!(await sem.rpc("agenda")).erro && (await sem.rpc("eu")).d?.papel === null, "quem não tem papel não entra");
await dono.rpc("equipa_definir", { p_user: recepcao.id, p_papel: "recepcao" });
await dono.rpc("equipa_definir", { p_user: enf.id, p_papel: "enfermagem" });
await dono.rpc("equipa_definir", { p_user: medico.id, p_papel: "profissional", p_titulo: "Dr.", p_especialidade: "Clínica geral" });
await dono.rpc("equipa_definir", { p_user: medica.id, p_papel: "profissional", p_titulo: "Dra.", p_especialidade: "Pediatria" });
r = await dono.rpc("equipa_definir", { p_user: estetica.id, p_papel: "profissional", p_especialidade: "Esteticista" });
ok(r.d?.find((p) => p.user_id === medico.id)?.atende === true && r.d.find((p) => p.user_id === recepcao.id)?.atende === false, "os profissionais atendem; a recepção não");
ok((await recepcao.rpc("eu")).d?.papel === "recepcao" && (await medico.rpc("eu")).d?.atende === true && (await enf.rpc("eu")).d?.papel === "enfermagem", "cada pessoa entra com o seu papel");
ok(!!(await recepcao.rpc("equipa_definir", { p_user: sem.id, p_papel: "recepcao" })).erro, "a recepção não mexe na equipa");
ok(!!(await dono.rpc("equipa_definir", { p_user: outro.id, p_papel: "recepcao" })).erro, "não se dá papel a quem é de outra empresa");
ok(!!(await dono.rpc("equipa_definir", { p_user: sem.id, p_papel: "cirurgiao" })).erro, "um papel inventado é recusado");
r = await recepcao.rpc("profissionais");
ok(r.d?.length === 3 && r.d.some((p) => p.nome === "Dr. Mateus André" && p.especialidade === "Clínica geral"), "três profissionais atendem; o nome leva o título", r);
await dono.rpc("equipa_definir", { p_user: dono.id, p_papel: null, p_atende: true });
ok((await recepcao.rpc("profissionais")).d?.length === 4 && (await dono.rpc("eu")).d?.atende === true, "uma gerente que também atende passa a ter agenda");
await dono.rpc("equipa_definir", { p_user: dono.id, p_papel: null, p_atende: false });
ok((await recepcao.rpc("profissionais")).d?.length === 3 && (await dono.rpc("eu")).d?.papel === "gerente", "e deixa de ter, continuando gerente");
await dono.rpc("equipa_definir", { p_user: partilhada.id, p_papel: "profissional", p_especialidade: "Fisioterapia" });
ok((await recepcao.rpc("profissionais")).d?.some((p) => p.user_id === partilhada.id), "a pessoa activa noutra empresa pode ser profissional desta");
r = await partilhada.rpc("eu");
ok(r.d?.activo === false && r.d.papel === null && !!(await partilhada.rpc("agenda")).erro, "mas só entra quando escolher esta empresa no selector do BOSS", r);
await dono.rpc("equipa_definir", { p_user: partilhada.id, p_papel: null });
ok((await recepcao.rpc("profissionais")).d?.length === 3, "sem papel, sai da lista de quem atende");

// --- salas e aparelhos
r = await recepcao.rpc("salas");
ok(r.d?.length === 1 && r.d[0].nome === "Gabinete 1", "ao ligar, a casa nasce com uma sala");
await dono.rpc("sala_guardar", { p_id: null, p_nome: "Cabine 2" });
r = await dono.rpc("sala_guardar", { p_id: null, p_nome: "Laser 1", p_tipo: "equipamento" });
const sala = Object.fromEntries((r.d ?? []).map((s) => [s.nome, s.id]));
ok(r.d?.length === 3 && r.d.find((s) => s.nome === "Laser 1")?.tipo === "equipamento", "o gerente cria uma cabine e um aparelho");
ok(!!(await dono.rpc("sala_guardar", { p_id: null, p_nome: "cabine 2" })).erro, "dois com o mesmo nome não");
ok(!!(await recepcao.rpc("sala_guardar", { p_id: null, p_nome: "Cabine 3" })).erro, "a recepção não cria salas");

// --- serviços (os produtos do BOSS, com duração)
r = await dono.rpc("produtos_boss");
const produto = Object.fromEntries((r.d ?? []).map((p) => [p.nome, p.product_id]));
ok(r.d?.length === 6 && r.d.find((p) => p.nome === "Consulta de clínica geral")?.isento === true && r.d.find((p) => p.nome === "Limpeza de pele profunda")?.preco === 18000, "o gerente vê os produtos do BOSS: consulta isenta, limpeza a 18 000 Kz com IVA", r);
ok(!!(await recepcao.rpc("produtos_boss")).erro, "a recepção não vê o catálogo do BOSS");
const novo = (nome, extra) => dono.rpc("servico_guardar", { p_id: null, p_product: produto[nome], p_duracao_min: 30, ...extra });
r = await novo("Consulta de clínica geral", { p_profissionais: [medico.id] });
ok(r.d?.preco === 15000 && r.d.isento === true && r.d.duracao_min === 30 && r.d.area === "saude" && r.d.profissionais.length === 1, "consulta de clínica geral: 30 minutos, 15 000 Kz, isenta, com o Dr. Mateus", r);
const sv = { consulta: r.d?.id };
sv.pediatria = (await novo("Consulta de pediatria", { p_duracao_min: 20, p_profissionais: [medica.id] })).d?.id;
sv.ecg = (await novo("Electrocardiograma", { p_duracao_min: 15, p_sala: sala["Cabine 2"] })).d?.id;
sv.limpeza = (await novo("Limpeza de pele profunda", { p_duracao_min: 60, p_area: "estetica", p_sala: sala["Cabine 2"], p_profissionais: [estetica.id] })).d?.id;
r = await novo("Depilação a laser, pernas", { p_duracao_min: 45, p_area: "estetica", p_equipamento: sala["Laser 1"], p_profissionais: [estetica.id] });
sv.laser = r.d?.id;
ok(r.d?.preco === 25000 && r.d.isento === false && r.d.area === "estetica" && r.d.equipamento_id === sala["Laser 1"], "depilação a laser: estética, 25 000 Kz com IVA, precisa do aparelho", r);
ok(!!(await novo("Consulta de clínica geral")).erro, "o mesmo serviço não entra duas vezes");
ok(!!(await novo("Creme hidratante", { p_duracao_min: 2 })).erro, "a duração tem limites");
ok(!!(await novo("Creme hidratante", { p_profissionais: [recepcao.id] })).erro, "só quem atende pode fazer um serviço");
ok(!!(await novo("Creme hidratante", { p_sala: sala["Laser 1"] })).erro, "um aparelho não serve de sala");
ok(!!(await dono.rpc("servico_guardar", { p_id: null, p_product: "00000000-0000-0000-0000-000000000000", p_duracao_min: 30 })).erro, "um produto que não é da empresa não entra");
ok(!!(await recepcao.rpc("servico_guardar", { p_id: null, p_product: produto["Creme hidratante"], p_duracao_min: 30 })).erro, "a recepção não cria serviços");
ok((await recepcao.rpc("servicos")).d?.length === 5, "a equipa vê os cinco serviços");
await dono.rpc("servico_guardar", { p_id: sv.ecg, p_product: null, p_duracao_min: 15, p_sala: sala["Cabine 2"], p_activo: false });
ok((await recepcao.rpc("servicos")).d?.length === 4 && (await dono.rpc("servicos", { p_todos: true })).d?.length === 5 && (await recepcao.rpc("servicos", { p_todos: true })).d?.length === 4, "um serviço desligado some para a equipa; o gerente ainda o vê");
await dono.rpc("servico_guardar", { p_id: sv.ecg, p_product: null, p_duracao_min: 15, p_sala: sala["Cabine 2"] });

// --- pessoas
r = await recepcao.rpc("pessoa_guardar", { p: { nome: "Ana Domingos", telefone: "923 111 222", nascimento: "1992-03-10", sexo: "f" } });
const ana = r.d?.id;
ok(r.d?.processo === 1 && r.d.idade >= 34 && r.d.proximas.length === 0, "a recepção regista a Ana: processo n.º 1, idade calculada", r);
r = await recepcao.rpc("pessoa_guardar", { p: { nome: "Paulo Vunge", nascimento: "2019-06-01", sexo: "m", responsavel_id: ana } });
const paulo = r.d?.id;
ok(r.d?.processo === 2 && r.d.responsavel?.nome === "Ana Domingos", "o Paulo fica ligado à mãe");
ok((await recepcao.rpc("pessoa", { p_pessoa: ana })).d?.dependentes?.[0]?.nome === "Paulo Vunge", "na ficha da Ana aparece o dependente");
r = await recepcao.rpc("pessoa_guardar", { p: { id: ana, nome: "Ana Domingos", telefone: "923 111 222", nascimento: "1992-03-10", sexo: "f", observacoes: "Prefere manhãs" } });
ok(r.d?.observacoes === "Prefere manhãs" && r.d.processo === 1, "a recepção actualiza a ficha sem mudar o número de processo");
ok(!!(await recepcao.rpc("pessoa_guardar", { p: { nome: "  " } })).erro, "sem nome não se regista");
ok(!!(await recepcao.rpc("pessoa_guardar", { p: { nome: "Do Futuro", nascimento: "2999-01-01" } })).erro, "uma data de nascimento no futuro é recusada");
ok(!!(await medico.rpc("pessoa_guardar", { p: { nome: "Novo" } })).erro && !!(await enf.rpc("pessoa_guardar", { p: { nome: "Novo" } })).erro, "só a recepção e o gerente registam pessoas");
ok((await recepcao.rpc("pessoas", { p_texto: "ana" })).d?.length === 1 && (await recepcao.rpc("pessoas", { p_texto: "923111" })).d?.[0]?.nome === "Ana Domingos" && (await recepcao.rpc("pessoas", { p_texto: "2" })).d?.[0]?.nome === "Paulo Vunge", "procura por nome, telefone ou número de processo");
ok((await medico.rpc("pessoas")).d?.length === 0 && !!(await medico.rpc("pessoa", { p_pessoa: ana })).erro, "um médico sem marcações ainda não vê ninguém");
ok(!!(await outro.rpc("pessoa", { p_pessoa: ana })).erro && !!(await publico.rpc("pessoas")).erro && !!(await sem.rpc("pessoas")).erro, "outra empresa, o público e quem não tem papel não vêem pessoas");

// --- agenda: as regras do BOSS (turno, férias, reuniões) e as da casa (marcações, salas, aparelhos)
for (const p of [medico, medica, estetica]) await dono.pub("teste_agenda", { p_user: p.id, p_accao: "limpar" });
r = await recepcao.rpc("horas_livres", { p_servico: sv.consulta, p_dia: D1 });
ok(r.d?.length === 1 && r.d[0].user_id === medico.id && r.d[0].horas[0] === "08:00" && r.d[0].horas.at(-1) === "16:30" && r.d[0].horas.length === 35, "horas livres da consulta: só o Dr. Mateus, das 08:00 às 16:30, de 15 em 15 minutos", r);
ok((await recepcao.rpc("horas_livres", { p_servico: sv.consulta, p_dia: SAB })).d?.length === 0, "ao sábado, fora do turno, não há horas");
const marcar = (quem, pessoa, servico, prof, dia, inicio, extra = {}) => quem.rpc("marcar", { p_pessoa: pessoa, p_servico: servico, p_profissional: prof.id, p_dia: dia, p_inicio: inicio, ...extra });
r = await marcar(recepcao, ana, sv.consulta, medico, D1, "09:00", { p_nota: "Dores de cabeça" });
const m1 = r.d?.id;
ok(r.d?.estado === "marcada" && r.d.inicio === "09:00" && r.d.fim === "09:30" && r.d.profissional.nome === "Dr. Mateus André" && r.d.pessoa.nome === "Ana Domingos" && r.d.servico.nome === "Consulta de clínica geral", "a recepção marca a consulta da Ana para as 09:00", r);
r = await marcar(recepcao, paulo, sv.consulta, medico, D1, "09:00");
ok(/já tem uma marcação/.test(r.erro ?? ""), "a mesma hora não se marca duas vezes", r);
ok(/já tem uma marcação/.test((await marcar(recepcao, paulo, sv.consulta, medico, D1, "09:15")).erro ?? ""), "nem uma hora que se sobrepõe");
ok(/não faz este serviço/.test((await marcar(recepcao, ana, sv.consulta, medica, D1, "10:00")).erro ?? ""), "a Dra. Paula não faz clínica geral");
ok(/Fora do horário/.test((await marcar(recepcao, ana, sv.consulta, medico, D1, "16:45")).erro ?? ""), "uma consulta que acaba depois do turno é recusada");
ok(/Fora do horário/.test((await marcar(recepcao, ana, sv.consulta, medico, SAB, "09:00")).erro ?? ""), "ao sábado, fora do turno, não se marca");
ok(!!(await marcar(recepcao, ana, sv.consulta, medico, "2020-01-06", "09:00")).erro, "não se marca no passado");
r = await recepcao.rpc("horas_livres", { p_servico: sv.consulta, p_dia: D1 });
ok(!r.d[0].horas.includes("08:45") && !r.d[0].horas.includes("09:00") && !r.d[0].horas.includes("09:15") && r.d[0].horas.includes("08:30") && r.d[0].horas.includes("09:30"), "as horas ocupadas saem da lista; as vizinhas continuam");
await dono.pub("teste_agenda", { p_user: medico.id, p_accao: "ferias", p_dia: D2 });
ok((await recepcao.rpc("horas_livres", { p_servico: sv.consulta, p_dia: D2 })).d?.length === 0 && /férias/.test((await marcar(recepcao, ana, sv.consulta, medico, D2, "09:00")).erro ?? ""), "férias aprovadas no BOSS fecham a agenda do médico nesse dia");
await dono.pub("teste_agenda", { p_user: medico.id, p_accao: "reuniao", p_dia: D1, p_inicio: "11:00", p_fim: "12:00" });
ok(/reunião/.test((await marcar(recepcao, ana, sv.consulta, medico, D1, "11:30")).erro ?? "") && !(await recepcao.rpc("horas_livres", { p_servico: sv.consulta, p_dia: D1 })).d[0].horas.includes("11:00"), "uma reunião do BOSS tira essa hora das consultas");
r = await marcar(recepcao, ana, sv.limpeza, estetica, D1, "10:00");
const m2 = r.d?.id;
ok(r.d?.sala === "Cabine 2" && r.d.fim === "11:00" && r.d.servico.area === "estetica", "limpeza de pele na Cabine 2, das 10:00 às 11:00", r);
ok(/sala já está ocupada/.test((await marcar(recepcao, paulo, sv.ecg, medica, D1, "10:30")).erro ?? ""), "a Cabine 2 não leva duas marcações à mesma hora, mesmo com outro profissional");
ok(!(await marcar(recepcao, paulo, sv.ecg, medica, D1, "11:00")).erro, "logo a seguir, a sala já está livre");
await marcar(recepcao, ana, sv.laser, estetica, D1, "14:00");
await dono.rpc("servico_guardar", { p_id: sv.ecg, p_product: null, p_duracao_min: 15, p_sala: sala["Cabine 2"], p_equipamento: sala["Laser 1"] });
ok(/aparelho já está ocupado/.test((await marcar(recepcao, paulo, sv.ecg, medica, D1, "14:15")).erro ?? ""), "o aparelho também não leva duas marcações à mesma hora");

// --- quem vê o quê na agenda
r = await recepcao.rpc("agenda", { p_dia: D1 });
ok(r.d?.marcacoes?.length === 4 && r.d.marcacoes[0].inicio === "09:00", "a recepção vê as quatro marcações do dia, por hora", r);
ok((await enf.rpc("agenda", { p_dia: D1 })).d?.marcacoes?.length === 4, "a enfermagem também vê o dia todo");
r = await medico.rpc("agenda", { p_dia: D1, p_profissional: medica.id });
ok(r.d?.marcacoes?.length === 1 && r.d.marcacoes[0].id === m1, "o Dr. Mateus só vê a sua agenda, mesmo que peça a de outro");
ok((await medico.rpc("pessoas")).d?.length === 1 && (await medico.rpc("pessoa", { p_pessoa: ana })).d?.nome === "Ana Domingos" && !!(await medico.rpc("pessoa", { p_pessoa: paulo })).erro, "a Ana passou a ser paciente dele; o Paulo não é");
ok((await medico.rpc("pessoa", { p_pessoa: ana })).d?.proximas?.every((m) => m.profissional.user_id === medico.id), "na ficha, o médico só vê as marcações que são com ele");
r = await marcar(medico, ana, sv.consulta, medico, D1, "15:00");
ok(r.d?.estado === "marcada", "o médico marca o retorno de uma paciente sua", r);
ok(!!(await marcar(medico, paulo, sv.consulta, medico, D1, "15:30")).erro && !!(await marcar(medico, ana, sv.pediatria, medica, D1, "15:30")).erro, "mas não marca para quem não é seu, nem para outro profissional");
ok(!!(await marcar(enf, ana, sv.consulta, medico, D1, "16:00")).erro && !!(await marcar(sem, ana, sv.consulta, medico, D1, "16:00")).erro, "a enfermagem e quem não tem papel não marcam");

// --- confirmar, mudar e cancelar
ok((await recepcao.rpc("confirmar", { p_marcacao: m1 })).d?.estado === "confirmada" && !!(await recepcao.rpc("confirmar", { p_marcacao: m1 })).erro, "a recepção confirma a marcação, uma só vez");
r = await recepcao.rpc("remarcar", { p_marcacao: m1, p_dia: D1, p_inicio: "09:30" });
ok(r.d?.inicio === "09:30" && r.d.fim === "10:00" && r.d.estado === "marcada", "mudar a hora: passa para as 09:30 e volta a ficar por confirmar", r);
ok(/já tem uma marcação/.test((await recepcao.rpc("remarcar", { p_marcacao: m1, p_dia: D1, p_inicio: "14:45" })).erro ?? ""), "não se muda para uma hora ocupada");
ok(!!(await medico.rpc("remarcar", { p_marcacao: m1, p_dia: D1, p_inicio: "13:00" })).erro, "o médico não muda marcações; pede à recepção");
ok(!(await recepcao.rpc("cancelar", { p_marcacao: m2, p_motivo: "Desistiu" })).erro && (await recepcao.rpc("agenda", { p_dia: D1 })).d?.marcacoes?.every((m) => m.id !== m2), "uma marcação cancelada sai da agenda");
ok(!(await marcar(recepcao, paulo, sv.ecg, medica, D1, "10:30")).erro, "e a sala fica livre para outra pessoa");
ok(/por atender/.test((await dono.rpc("equipa_definir", { p_user: medico.id, p_papel: null })).erro ?? ""), "não se tira da equipa um profissional com marcações por atender");
ok(/por atender/.test((await dono.rpc("equipa_definir", { p_user: medico.id, p_papel: "recepcao" })).erro ?? "") && (await medico.rpc("eu")).d?.papel === "profissional", "nem se lhe muda o papel para um que não atende");

// --- chegada, senha e falta (no próprio dia)
for (const p of [medica, estetica]) await dono.pub("teste_agenda", { p_user: p.id, p_accao: "turno", p_inicio: "00:00", p_fim: "23:59" });
r = await marcar(recepcao, paulo, sv.pediatria, medica, HOJE, "12:00");
const h1 = r.d?.id;
ok(r.d?.dia === HOJE, "a recepção marca para hoje, em cima da hora", r);
const h2 = (await marcar(recepcao, ana, sv.limpeza, estetica, HOJE, "12:00")).d?.id;
const h3 = (await marcar(recepcao, ana, sv.pediatria, medica, HOJE, "13:00")).d?.id;
r = await recepcao.rpc("chegada", { p_marcacao: h1 });
ok(r.d?.estado === "chegou" && r.d.senha === 1 && !!r.d.chegou_em, "chegada a uma consulta: senha 1 e fica à espera da triagem", r);
ok(!!(await recepcao.rpc("chegada", { p_marcacao: h1 })).erro, "a chegada só se regista uma vez");
r = await recepcao.rpc("chegada", { p_marcacao: h2 });
ok(r.d?.estado === "espera" && r.d.senha === 2, "chegada a um serviço de estética: senha 2 e vai directa para a fila, sem triagem", r);
ok(/próprio dia/.test((await recepcao.rpc("chegada", { p_marcacao: m1 })).erro ?? ""), "não se regista a chegada de uma marcação de outro dia");
ok(!!(await medica.rpc("chegada", { p_marcacao: h3 })).erro, "quem regista a chegada é a recepção");
ok(!(await recepcao.rpc("faltou", { p_marcacao: h3 })).erro && (await recepcao.rpc("pessoa", { p_pessoa: ana })).d?.faltas === 1, "a falta fica registada na ficha da pessoa");
ok(!!(await recepcao.rpc("faltou", { p_marcacao: m1 })).erro && !!(await recepcao.rpc("faltou", { p_marcacao: h1 })).erro, "não há falta antes do dia, nem para quem já chegou");
ok(!!(await recepcao.rpc("cancelar", { p_marcacao: h3 })).erro, "uma marcação com falta já não se cancela");

// --- tabelas fechadas e o aviso da agenda
ok(!!(await recepcao.ver("pessoas")).erro && !!(await recepcao.ver("marcacoes")).erro && !!(await dono.ver("equipa")).erro, "as tabelas não se lêem directamente, nem pelo gerente");
r = await recepcao.ver("sinais");
ok(r.d?.length === 1 && r.d[0].agenda > 0 && Object.keys(r.d[0]).every((k) => ["company_id", "agenda", "mudou_em"].includes(k)), "a equipa só lê o aviso de que a agenda mudou, sem dados de pessoas", r);
ok(((await sem.ver("sinais")).d ?? []).length === 0 && ((await outro.ver("sinais")).d ?? []).length === 0 && !((await publico.ver("sinais")).d ?? []).length, "o aviso não chega a quem não é da equipa");
ok(!!(await recepcao.rpc("_livre", { p_emp: (await recepcao.rpc("eu")).d.company_id, p_profissional: medico.id, p_dia: D1, p_inicio: "08:00", p_fim: "08:30", p_sala: null, p_equipamento: null })).erro && !!(await recepcao.rpc("_e_minha", { p_emp: null, p_pessoa: ana, p_user: medico.id })).erro, "as funções internas não se chamam de fora");

// --- isolamento entre empresas
ok(!!(await outro.rpc("agenda", { p_dia: D1 })).erro && !!(await outro.rpc("cancelar", { p_marcacao: m1 })).erro && !!(await outro.rpc("marcar", { p_pessoa: ana, p_servico: sv.consulta, p_profissional: medico.id, p_dia: D1, p_inicio: "08:00" })).erro, "outra empresa não vê nem mexe na agenda desta");

// --- desligar, voltar a ligar e plano
r = await dono.pub("company_module_deactivate", { p_module: "saude" });
ok(!r.erro && (await dono.rpc("eu")).d?.modulo === "desligado" && (await dono.rpc("eu")).d?.ja_configurado === true, "o dono desliga o módulo; os dados ficam", r);
ok(/desligado/.test((await recepcao.rpc("agenda", { p_dia: D1 })).erro ?? ""), "desligado: a equipa deixa de entrar");
r = await dono.rpc("activar", { p_tipo: "clinica" });
ok(r.d?.activo === true && r.d.casa.tipo === "ambas" && (await recepcao.rpc("agenda", { p_dia: D1 })).d?.marcacoes?.length >= 4, "voltar a ligar traz tudo de volta, com o tipo de casa que já tinha", r);
await dono.pub("teste_definir_plano", { p_plano: "solo" });
ok((await dono.rpc("eu")).d?.modulo === "suspenso" && !!(await dono.rpc("eu")).d?.bloqueio, "num plano sem módulos, o BOSS Saúde fica suspenso e diz porquê");
ok((await recepcao.rpc("agenda", { p_dia: D1 })).d?.marcacoes?.length >= 4 && /plano/.test((await marcar(recepcao, paulo, sv.pediatria, medica, D1, "16:00")).erro ?? ""), "suspenso: vê-se a agenda, mas não se marca de novo");
ok(!(await recepcao.rpc("cancelar", { p_marcacao: m1 })).erro, "suspenso: ainda se cancela o que estava marcado");
await dono.pub("teste_definir_plano", { p_plano: "basic" });
ok((await dono.rpc("eu")).d?.modulo === "activo" && !(await marcar(recepcao, paulo, sv.pediatria, medica, D1, "16:00")).erro, "de volta ao plano, marca-se outra vez");

// ============================================================================================================
// Fatia 2 · da chegada ao fim do atendimento: fila, «a sua vez», triagem, consulta ou sessão, documentos,
// ficha de saúde, acesso de urgência e avaliação antes do tratamento.
// Parte do que as provas de cima deixaram hoje: o Paulo chegou (senha 1, espera a triagem da Dra. Paula) e a
// Ana chegou para a limpeza de pele (senha 2, na fila da Carla).

// --- a fila de hoje e «a sua vez»
r = await recepcao.rpc("fila");
ok(r.d?.triagem?.length === 1 && r.d.triagem[0].id === h1 && r.d.triagem[0].pessoa.nome === "Paulo Vunge" && r.d.espera?.length === 1 && r.d.espera[0].id === h2, "a recepção vê a fila: o Paulo espera a triagem e a Ana espera a sessão", r);
ok(r.d?.triagem?.[0]?.chave_vez?.length === 24 && typeof r.d.triagem[0].espera_min === "number", "à chegada nasce a chave de «a sua vez» e conta-se o tempo de espera");
const vezPaulo = r.d?.triagem?.[0]?.chave_vez;
r = await medico.rpc("fila");
ok(r.d?.triagem?.length === 0 && r.d.espera.length === 0 && (await medica.rpc("fila")).d?.triagem?.length === 1 && (await enf.rpc("fila")).d?.espera?.length === 1, "um profissional só vê a sua fila; a enfermagem vê todas", r);
r = await publico.rpc("publico_vez", { p_chave: vezPaulo });
ok(r.d?.valida === true && r.d.senha === 1 && r.d.estado === "aguarda_triagem" && r.d.a_frente === 0 && r.d.profissional === "Dra. Paula Neto" && !JSON.stringify(r.d).includes("Paulo"), "o Paulo vê a sua vez no telemóvel, sem login e sem o nome dele", r);
ok((await publico.rpc("publico_vez", { p_chave: "0".repeat(24) })).d?.valida === false && (await publico.rpc("publico_vez", { p_chave: "x" })).d?.valida === false, "uma chave errada não mostra nada");

// --- triagem (enfermagem)
ok(!!(await recepcao.rpc("triagem_abrir", { p_marcacao: h1 })).erro && !!(await dono.rpc("triagem_abrir", { p_marcacao: h1 })).erro && !!(await medico.rpc("triagem_abrir", { p_marcacao: h1 })).erro, "a recepção, o gerente e um médico de outra pessoa não fazem a triagem");
r = await enf.rpc("triagem_abrir", { p_marcacao: h1 });
ok(r.d?.marcacao?.estado === "em_triagem" && r.d.alertas.alergias.length === 0 && r.d.triagem === null && r.d.sinais.length === 0, "a enfermagem abre a triagem: a pessoa passa a «em triagem»", r);
ok((await publico.rpc("publico_vez", { p_chave: vezPaulo })).d?.estado === "triagem", "e o telemóvel do Paulo mostra que está na triagem");
r = await enf.rpc("ficha_guardar", { p_pessoa: paulo, p: { alergias: ["Penicilina", " Penicilina ", ""], condicoes: ["Asma"], grupo_sanguineo: "O+", notas: "não devia gravar" } });
ok(r.d?.completa === false && r.d.saude.alergias.length === 1 && r.d.saude.alergias[0] === "Penicilina" && r.d.saude.condicoes[0] === "Asma" && r.d.saude.grupo_sanguineo === "O+" && r.d.saude.notas === undefined && r.d.historico === null, "a enfermagem regista os alertas; não vê nem escreve notas clínicas", r);
ok(!!(await enf.rpc("ficha_guardar", { p_pessoa: paulo, p: { grupo_sanguineo: "Z" } })).erro && !!(await enf.rpc("ficha_guardar", { p_pessoa: paulo, p: { alergias: "Penicilina" } })).erro, "um grupo sanguíneo inventado ou uma lista mal feita são recusados");
ok(!!(await recepcao.rpc("ficha", { p_pessoa: paulo })).erro && !!(await dono.rpc("ficha", { p_pessoa: paulo })).erro && !!(await medico.rpc("ficha", { p_pessoa: paulo })).erro && !!(await sem.rpc("ficha", { p_pessoa: paulo })).erro, "a recepção, o gerente e um médico que não é o dele não abrem a ficha de saúde");
ok(/entre 30 e 45/.test((await enf.rpc("triagem_guardar", { p_marcacao: h1, p: { temperatura: 60 } })).erro ?? ""), "uma temperatura impossível é recusada, com palavras");
ok(/dois valores/.test((await enf.rpc("triagem_guardar", { p_marcacao: h1, p: { tensao_sis: 120 } })).erro ?? "") && /não é um número/.test((await enf.rpc("triagem_guardar", { p_marcacao: h1, p: { pulso: "rápido" } })).erro ?? ""), "a tensão leva os dois valores e os números têm de ser números");
r = await enf.rpc("triagem_guardar", { p_marcacao: h1, p: { queixa: "Febre e tosse há dois dias", tensao_sis: 100, tensao_dia: 65, temperatura: "38,4", pulso: 110, saturacao: 97, peso: 20, altura: 115, prioridade: "prioritario" } });
ok(r.d?.marcacao?.estado === "espera" && r.d.marcacao.prioridade === "prioritario" && r.d.triagem.temperatura === 38.4 && r.d.triagem.imc === 15.1 && r.d.triagem.feita_por === "Rosa Enfermeira", "triagem guardada: sinais vitais, índice de massa corporal calculado e a pessoa segue para a fila", r);
ok(!!(await recepcao.rpc("triagem_guardar", { p_marcacao: h1, p: { queixa: "x" } })).erro, "a recepção não escreve triagens");

// --- a prioridade ordena a fila
const rui = (await recepcao.rpc("pessoa_guardar", { p: { nome: "Rui Tomás", nascimento: "2021-02-03", sexo: "m" } })).d?.id;
const hR = (await marcar(recepcao, rui, sv.pediatria, medica, HOJE, "14:00")).d?.id;
const vezRui = (await recepcao.rpc("chegada", { p_marcacao: hR })).d?.chave_vez;
r = await publico.rpc("publico_vez", { p_chave: vezRui });
ok(r.d?.senha === 3 && r.d.estado === "aguarda_triagem" && r.d.a_frente === 0, "o Rui chega (senha 3) e é o próximo na triagem", r);
r = await enf.rpc("triagem_guardar", { p_marcacao: hR, p: { queixa: "Dificuldade em respirar", pulso: 140, saturacao: 89, prioridade: "urgente" } });
ok(r.d?.marcacao?.estado === "espera" && r.d.marcacao.prioridade === "urgente", "a enfermagem tria o Rui como urgente");
r = await medica.rpc("fila");
ok(r.d?.espera?.length === 2 && r.d.espera[0].id === hR && r.d.espera[1].id === h1, "o urgente passa à frente de quem chegou primeiro", r);
ok((await publico.rpc("publico_vez", { p_chave: vezPaulo })).d?.a_frente === 1 && (await publico.rpc("publico_vez", { p_chave: vezRui })).d?.a_frente === 0, "o telemóvel do Paulo passa a dizer que tem uma pessoa à frente");
r = await medica.pub("teste_avisos");
ok(r.d?.some((a) => a.titulo === "Triagem urgente" && /senha 3/.test(a.mensagem) && !/Rui/.test(a.mensagem)), "a médica recebe o aviso do urgente no sino do BOSS, sem o nome do paciente", r);

// --- chamar e atender (consulta)
ok(!!(await recepcao.rpc("chamar", { p_marcacao: hR })).erro && !!(await medico.rpc("chamar", { p_marcacao: hR })).erro && !!(await dono.rpc("chamar", { p_marcacao: hR })).erro && !!(await enf.rpc("chamar", { p_marcacao: hR })).erro, "só o profissional da marcação chama a pessoa");
r = await medica.rpc("chamar", { p_marcacao: hR });
ok(r.d?.marcacao?.estado === "em_atendimento" && r.d.atendimento?.tipo === "consulta" && r.d.atendimento.queixa === "Dificuldade em respirar" && r.d.triagem?.saturacao === 89 && r.d.pode_editar === true && r.d.historico.length === 0, "a Dra. Paula chama o Rui: a consulta abre com a triagem e a queixa já escritas", r);
ok((await publico.rpc("publico_vez", { p_chave: vezRui })).d?.estado === "chamado" && (await publico.rpc("publico_vez", { p_chave: vezPaulo })).d?.a_frente === 0, "o telemóvel do Rui diz que foi chamado; o Paulo passa a ser o próximo");
ok(/em curso/.test((await medica.rpc("chamar", { p_marcacao: h1 })).erro ?? ""), "um atendimento de cada vez");
await medica.rpc("atendimento_guardar", { p_marcacao: hR, p: { queixa: "" } });
ok(/pelo menos uma nota/.test((await medica.rpc("atendimento_concluir", { p_marcacao: hR })).erro ?? ""), "uma consulta sem notas não se conclui");
r = await medica.rpc("atendimento_guardar", { p_marcacao: hR, p: { queixa: "Dificuldade em respirar", observacao: "Sibilos nos dois pulmões", diagnostico: "Crise de asma", plano: "Salbutamol e reavaliar", retorno_dias: 15 } });
ok(r.d?.diagnostico === "Crise de asma" && r.d.retorno_dias === 15 && r.d.fechado === false && r.d.profissional.nome === "Dra. Paula Neto", "as notas ficam guardadas, com o retorno em 15 dias", r);
ok((await medica.rpc("atendimento_guardar", { p_marcacao: hR, p: { plano: "Salbutamol" } })).d?.diagnostico === "Crise de asma", "guardar um campo não apaga os outros");
ok(!!(await medico.rpc("atendimento_guardar", { p_marcacao: hR, p: { plano: "x" } })).erro && !!(await medico.rpc("atendimento", { p_marcacao: hR })).erro && !!(await dono.rpc("atendimento", { p_marcacao: hR })).erro && !!(await recepcao.rpc("atendimento", { p_marcacao: hR })).erro, "outro médico, o gerente e a recepção não lêem nem escrevem as notas");

// --- atestado, com QR que se confirma
r = await medica.rpc("documento_emitir", { p_marcacao: hR, p_tipo: "atestado", p_conteudo: { dias: 2, texto: "Repouso em casa" } });
const atestado = r.d;
ok(r.d?.numero === 1 && r.d.codigo?.length === 24 && r.d.conteudo.dias === 2 && r.d.conteudo.desde === HOJE && r.d.conteudo.ate > HOJE, "a médica passa um atestado de 2 dias: n.º 1, com código para o QR", r);
ok(!!(await medica.rpc("documento_emitir", { p_marcacao: hR, p_tipo: "receita", p_conteudo: { linhas: [] } })).erro && !!(await medica.rpc("documento_emitir", { p_marcacao: hR, p_tipo: "carta", p_conteudo: {} })).erro && !!(await medica.rpc("documento_emitir", { p_marcacao: hR, p_tipo: "atestado", p_conteudo: { dias: 0 } })).erro, "uma receita vazia, um tipo inventado e um atestado de zero dias são recusados");
r = await publico.rpc("publico_documento", { p_codigo: atestado.codigo });
ok(r.d?.valido === true && r.d.anulado === false && r.d.tipo === "atestado" && r.d.numero === 1 && r.d.pessoa === "R. T." && r.d.conteudo.dias === 2 && r.d.conteudo.texto === undefined && r.d.profissional === "Dra. Paula Neto" && r.d.casa === "Clínica Boa Saúde", "quem lê o QR confirma o atestado: a casa, a médica, os dias e só as iniciais do paciente", r);
ok((await publico.rpc("publico_documento", { p_codigo: "a".repeat(24) })).d?.valido === false, "um código que não existe não confirma nada");
r = await recepcao.rpc("documentos", { p_pessoa: rui });
ok(r.d?.length === 1 && r.d[0].tipo === "atestado", "a recepção vê que há um atestado para entregar");
r = await recepcao.rpc("documento", { p_documento: atestado.id });
ok(r.d?.casa?.nome === "Clínica Boa Saúde" && r.d.casa.nif === "5000000002" && r.d.pessoa.nome === "Rui Tomás" && r.d.documento.conteudo.dias === 2 && r.d.profissional.especialidade === "Pediatria", "e abre-o para imprimir, com o cabeçalho da casa", r);
ok(!!(await dono.rpc("documento", { p_documento: atestado.id })).erro && !!(await enf.rpc("documento", { p_documento: atestado.id })).erro && !!(await medico.rpc("documento", { p_documento: atestado.id })).erro && !!(await outro.rpc("documento", { p_documento: atestado.id })).erro, "o gerente, a enfermagem, outro médico e outra empresa não abrem o documento");

// --- concluir, emendar e anular
r = await medica.rpc("atendimento_concluir", { p_marcacao: hR });
ok(r.d?.marcacao?.estado === "concluida" && !!r.d.atendimento.concluido_em && r.d.pode_editar === true && r.d.documentos.length === 1, "a consulta do Rui fica concluída", r);
ok((await recepcao.rpc("agenda", { p_dia: HOJE })).d?.marcacoes?.find((m) => m.id === hR)?.retorno_dias === 15 && (await publico.rpc("publico_vez", { p_chave: vezRui })).d?.estado === "atendido", "a recepção vê o retorno pedido, sem ver as notas; o telemóvel diz «atendido»");
r = await medica.rpc("emenda", { p_marcacao: hR, p_texto: "Peso confirmado: 21 kg." });
ok(r.d?.emendas?.length === 1 && r.d.emendas[0].autor === "Dra. Paula Neto" && r.d.diagnostico === "Crise de asma", "uma emenda acrescenta, com autor e data, sem mudar o que estava escrito", r);
ok(!!(await medico.rpc("documento_anular", { p_documento: atestado.id, p_motivo: "x" })).erro && !!(await medica.rpc("documento_anular", { p_documento: atestado.id, p_motivo: " " })).erro, "só quem passou o documento o anula, e com motivo");
r = await medica.rpc("documento_anular", { p_documento: atestado.id, p_motivo: "Dias errados" });
ok(!!r.d?.anulado_em && (await publico.rpc("publico_documento", { p_codigo: atestado.codigo })).d?.anulado === true && (await publico.rpc("publico_documento", { p_codigo: atestado.codigo })).d?.conteudo === null, "anulado: o QR passa a dizer que o atestado já não vale", r);
r = await medica.rpc("documento_emitir", { p_marcacao: hR, p_tipo: "atestado", p_conteudo: { dias: 3 } });
ok(r.d?.numero === 2, "o atestado novo leva o n.º 2: o número anulado não volta a ser usado");
await dono.pub("teste_saude", { p_accao: "fechar_notas", p_marcacao: hR });
ok(/emenda/i.test((await medica.rpc("atendimento_guardar", { p_marcacao: hR, p: { plano: "outro" } })).erro ?? "") && !!(await medica.rpc("documento_emitir", { p_marcacao: hR, p_tipo: "atestado", p_conteudo: { dias: 1 } })).erro, "24 horas depois, as notas fecham e já não se emitem documentos");
ok((await medica.rpc("emenda", { p_marcacao: hR, p_texto: "Reavaliado por telefone: melhor." })).d?.emendas?.length === 2 && (await medica.rpc("atendimento", { p_marcacao: hR })).d?.atendimento?.fechado === true, "mas ainda se acrescenta uma emenda");

// --- receita, com aviso de alergia
r = await medica.rpc("chamar", { p_marcacao: h1 });
ok(r.d?.saude?.alergias?.[0] === "Penicilina" && r.d.triagem?.temperatura === 38.4 && r.d.sinais.length === 1 && r.d.atendimento.queixa === "Febre e tosse há dois dias", "a médica chama o Paulo e vê a alergia e a triagem antes de ele entrar", r);
ok((await medica.rpc("medicamentos", { p_texto: "amox" })).d?.length === 2 && !!(await recepcao.rpc("medicamentos")).erro, "a casa nasce com uma lista de medicamentos comuns; a recepção não a usa");
r = await medica.rpc("receita_avisos", { p_pessoa: paulo, p_medicamentos: ["Amoxicilina", "Paracetamol"] });
ok(r.d?.length === 1 && r.d[0].medicamento === "Amoxicilina" && /Penicilina/.test(r.d[0].texto), "ao receitar amoxicilina, o sistema lembra a alergia à penicilina", r);
ok(!!(await medico.rpc("receita_avisos", { p_pessoa: paulo, p_medicamentos: ["Amoxicilina"] })).erro, "os avisos de alergias só chegam a quem atende a pessoa");
r = await medica.rpc("documento_emitir", { p_marcacao: h1, p_tipo: "receita", p_conteudo: { linhas: [{ medicamento: "Paracetamol", dose: "250 mg", frequencia: "de 8 em 8 horas", duracao: "3 dias" }], notas: "Beber muita água" } });
ok(r.d?.tipo === "receita" && r.d.numero === 1 && r.d.conteudo.linhas[0].frequencia === "de 8 em 8 horas", "a receita sai com o seu próprio n.º 1", r);
r = await medica.rpc("documento_emitir", { p_marcacao: h1, p_tipo: "exames", p_conteudo: { exames: ["Hemograma", "Gota espessa"] } });
ok(r.d?.conteudo?.exames?.length === 2, "e o pedido de exames também");
await dono.rpc("casa_guardar", { p_funcoes: { receitas: false } });
ok(/desligad/.test((await medica.rpc("documento_emitir", { p_marcacao: h1, p_tipo: "atestado", p_conteudo: { dias: 1 } })).erro ?? ""), "com as receitas desligadas na casa, não se emitem documentos");
await dono.rpc("casa_guardar", { p_funcoes: { receitas: null } });
r = await medica.rpc("atendimento_concluir", { p_marcacao: h1, p: { diagnostico: "Amigdalite", plano: "Paracetamol e repouso" } });
ok(r.d?.marcacao?.estado === "concluida" && r.d.atendimento.diagnostico === "Amigdalite" && r.d.documentos.length === 2, "concluir pode levar as últimas notas", r);

// --- o histórico acompanha a pessoa; cada médico só vê os seus
r = await medica.rpc("ficha", { p_pessoa: paulo });
ok(r.d?.completa === true && r.d.historico.length === 1 && r.d.historico[0].diagnostico === "Amigdalite" && r.d.historico[0].triagem.temperatura === 38.4 && r.d.historico[0].documentos.length === 2 && r.d.documentos.length === 2 && r.d.sinais.length === 1, "a ficha do Paulo guarda a consulta, a triagem e os documentos", r);
ok(!!(await medico.rpc("ficha", { p_pessoa: paulo })).erro, "o Dr. Mateus ainda não vê a ficha do Paulo");
ok(!(await marcar(recepcao, paulo, sv.consulta, medico, D1, "08:00")).erro, "a recepção marca o Paulo com o Dr. Mateus pela primeira vez");
r = await medico.rpc("ficha", { p_pessoa: paulo });
ok(r.d?.completa === true && r.d.historico.length === 1 && r.d.historico[0].profissional.nome === "Dra. Paula Neto" && r.d.saude.alergias[0] === "Penicilina", "a partir daí, o Dr. Mateus vê as consultas anteriores do Paulo, mesmo as de outra médica", r);
r = await medico.rpc("ficha_guardar", { p_pessoa: paulo, p: { familia: "Pai com asma", notas: "Vigiar a asma" } });
ok(r.d?.saude?.familia === "Pai com asma" && r.d.saude.notas === "Vigiar a asma" && r.d.saude.alergias[0] === "Penicilina", "quem atende a pessoa completa a ficha de saúde");

// --- acesso de urgência
ok(!!(await medico.rpc("ficha", { p_pessoa: rui })).erro && /motivo/.test((await medico.rpc("ficha_urgente", { p_pessoa: rui, p_motivo: "curto" })).erro ?? ""), "o Rui não é do Dr. Mateus; o acesso de urgência exige o motivo escrito");
ok(!!(await enf.rpc("ficha_urgente", { p_pessoa: rui, p_motivo: "Chegou inconsciente" })).erro && !!(await recepcao.rpc("ficha_urgente", { p_pessoa: rui, p_motivo: "Chegou inconsciente" })).erro && !!(await dono.rpc("ficha_urgente", { p_pessoa: rui, p_motivo: "Chegou inconsciente" })).erro, "só quem atende pede o acesso de urgência");
r = await medico.rpc("ficha_urgente", { p_pessoa: rui, p_motivo: "Chegou inconsciente à urgência" });
ok(r.d?.completa === true && r.d.historico.length === 1 && r.d.historico[0].emendas.length === 2, "com o motivo escrito, o Dr. Mateus abre a ficha do Rui", r);
ok((await medico.rpc("ficha", { p_pessoa: rui })).d?.completa === true, "o acesso vale durante uma hora");
r = await dono.pub("teste_avisos");
ok(r.d?.some((a) => a.titulo === "Acesso de urgência a uma ficha" && /processo n.º 3/.test(a.mensagem) && /Dr. Mateus André/.test(a.mensagem) && !/Rui|inconsciente/.test(a.mensagem)), "quem gere a empresa é avisado, sem o nome do paciente nem o motivo", r);
r = await dono.rpc("acessos", { p_urgentes: true });
ok(r.d?.length === 1 && r.d[0].motivo === "Chegou inconsciente à urgência" && r.d[0].quem === "Mateus André" && r.d[0].pessoa.processo === 3, "o gerente lê o motivo no registo de acessos", r);
r = await dono.rpc("acessos", { p_pessoa: paulo });
ok(r.d?.length >= 4 && r.d.some((a) => a.o_que === "triagem" && a.quem === "Rosa Enfermeira") && r.d.some((a) => a.o_que === "atendimento" && a.quem === "Paula Neto") && r.d.some((a) => a.o_que === "ficha" && a.quem === "Mateus André"), "cada abertura fica registada: quem abriu, o quê e quando", r);
ok(!!(await recepcao.rpc("acessos")).erro && !!(await medico.rpc("acessos")).erro, "só quem gere vê o registo de acessos");

// --- estética: contra-indicações, avaliação e sessão
ok(!!(await recepcao.rpc("servico_regras", { p_servico: sv.laser, p_regras: { gravidez: "impede" } })).erro && !!(await dono.rpc("servico_regras", { p_servico: sv.laser, p_regras: { voar: "impede" } })).erro && !!(await dono.rpc("servico_regras", { p_servico: sv.laser, p_regras: { gravidez: "talvez" } })).erro && !!(await dono.rpc("servico_regras", { p_servico: sv.laser, p_regras: { sol_recente: "impede", sol_dias: 0 } })).erro, "só o gerente define as contra-indicações, e só as que existem");
r = await dono.rpc("servico_regras", { p_servico: sv.laser, p_regras: { gravidez: "impede", sol_recente: "impede", sol_dias: 14, medicacao: "avisa" } });
ok(r.d?.regras?.gravidez === "impede" && r.d.regras.sol_dias === 14 && r.d.regras.medicacao === "avisa", "o laser não se faz com gravidez nem com sol há menos de 14 dias; a medicação só avisa", r);
r = await estetica.rpc("chamar", { p_marcacao: h2 });
ok(r.d?.atendimento?.tipo === "sessao" && r.d.precisa_avaliacao === false && r.d.avaliacao === null, "a Carla chama a Ana para a limpeza de pele: é uma sessão", r);
const haDias = (n) => { const d = luanda(); d.setUTCDate(d.getUTCDate() - n); return iso(d); };
const daquiA = (n) => { const d = luanda(); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
ok(!!(await recepcao.rpc("avaliacao_guardar", { p_pessoa: ana, p: { respostas: {} } })).erro && !!(await estetica.rpc("avaliacao_guardar", { p_pessoa: rui, p: { respostas: {} } })).erro && !!(await estetica.rpc("avaliacao_guardar", { p_pessoa: ana, p: { respostas: { voar: true } } })).erro && !!(await estetica.rpc("avaliacao_guardar", { p_pessoa: ana, p: { respostas: { gravidez: "sim" } } })).erro, "a avaliação é de quem atende a cliente, e só com as perguntas que existem");
r = await estetica.rpc("avaliacao_guardar", { p_pessoa: ana, p_marcacao: h2, p: { respostas: { sol_recente: true, medicacao: true }, sol_data: haDias(5), fototipo: 5, tipo_pele: "Mista", objectivo: "Pele mais uniforme", consentimento_nome: "Ana Domingos" } });
ok(r.d?.avaliacao?.fototipo === 5 && !!r.d.avaliacao.consentimento_em && r.d.avaliacao.feita_por === "Carla Jorge" && r.d.avisos?.apta === true && r.d.avisos.avisos.length === 0, "a Carla faz a avaliação da Ana, com o consentimento assinado; a limpeza de pele não tem contra-indicações", r);
ok((await estetica.rpc("ficha", { p_pessoa: ana })).d?.saude?.fototipo === 5, "o fototipo passa para a ficha da cliente");
r = await marcar(recepcao, ana, sv.laser, estetica, D1, "16:00");
ok(/Primeira data possível/.test(r.erro ?? "") && r.erro.includes(daquiA(9).split("-").reverse().join("/")), "a recepção tenta marcar laser para amanhã: o sol de há 5 dias impede e o sistema diz a primeira data possível", r);
r = await marcar(recepcao, ana, sv.laser, estetica, daquiA(9), "10:00");
const laserAna = r.d?.id;
ok(r.d?.estado === "marcada", "nessa data já se marca (a medicação só avisa)", r);
ok(/não permite/.test((await recepcao.rpc("remarcar", { p_marcacao: laserAna, p_dia: daquiA(3), p_inicio: "10:00" })).erro ?? ""), "e não se puxa a marcação para antes dessa data");
await estetica.rpc("avaliacao_guardar", { p_pessoa: ana, p: { respostas: { gravidez: true } } });
ok(/Fale com a profissional/.test((await marcar(recepcao, ana, sv.laser, estetica, daquiA(30), "10:00")).erro ?? "") && (await estetica.rpc("ficha", { p_pessoa: ana })).d?.saude?.gravida === true, "com gravidez, o laser fica impedido sem data; a recepção só fica a saber que tem de falar com a profissional");
ok(!(await marcar(recepcao, ana, sv.limpeza, estetica, daquiA(30), "10:00")).erro, "a limpeza de pele, que não tem essa regra, marca-se à vontade");
await estetica.rpc("avaliacao_guardar", { p_pessoa: ana, p: { respostas: { gravidez: false } } });
ok((await estetica.rpc("ficha", { p_pessoa: ana })).d?.avaliacoes?.length === 3 && (await estetica.rpc("ficha", { p_pessoa: ana })).d?.saude?.gravida === false, "cada avaliação fica no histórico; vale a mais recente");
r = await estetica.rpc("atendimento_guardar", { p_marcacao: h2, p: { zona: "Rosto", produto: "Máscara de argila, lote 22A", reaccao: "Sem reacção", sem_alteracoes: true } });
ok(r.d?.zona === "Rosto" && r.d.produto === "Máscara de argila, lote 22A" && r.d.sem_alteracoes === true, "o registo da sessão guarda a zona, o produto com o lote e a reacção", r);
ok(!!(await estetica.rpc("sessao_assinar", { p_marcacao: h2, p_nome: " " })).erro && !!(await medica.rpc("sessao_assinar", { p_marcacao: h1, p_nome: "Paulo" })).erro, "a assinatura leva o nome, e só as sessões se assinam");
r = await estetica.rpc("sessao_assinar", { p_marcacao: h2, p_nome: "Ana Domingos" });
ok(r.d?.assinada_por === "Ana Domingos" && !!r.d.assinada_em && !!(await estetica.rpc("sessao_assinar", { p_marcacao: h2, p_nome: "Ana Domingos" })).erro, "a cliente assina a sessão no ecrã, uma só vez");
ok((await estetica.rpc("atendimento_concluir", { p_marcacao: h2 })).d?.marcacao?.estado === "concluida", "a sessão fica concluída");

// --- uma sessão com contra-indicações pede a avaliação antes
const joana = (await recepcao.rpc("pessoa_guardar", { p: { nome: "Joana Paixão", telefone: "924 555 666", sexo: "f" } })).d?.id;
const hJ = (await marcar(recepcao, joana, sv.laser, estetica, HOJE, "15:00")).d?.id;
await recepcao.rpc("chegada", { p_marcacao: hJ });
r = await estetica.rpc("chamar", { p_marcacao: hJ });
ok(r.d?.precisa_avaliacao === true && r.d.atendimento.tipo === "sessao", "a Joana vem ao laser pela primeira vez: o ecrã pede a avaliação", r);
ok(/Faça a avaliação/.test((await estetica.rpc("atendimento_concluir", { p_marcacao: hJ })).erro ?? ""), "sem avaliação, a sessão de laser não se regista");
r = await estetica.rpc("avaliacao_guardar", { p_pessoa: joana, p_marcacao: hJ, p: { respostas: { sol_recente: true }, sol_data: HOJE } });
ok(r.d?.avisos?.apta === false && r.d.avisos.avisos[0].chave === "sol_recente" && r.d.avisos.primeira_data === daquiA(14), "a Joana esteve hoje ao sol: a avaliação impede o laser e diz a primeira data segura", r);
ok(/não permite/.test((await estetica.rpc("atendimento_concluir", { p_marcacao: hJ })).erro ?? ""), "e a sessão não se regista");
r = await estetica.rpc("avaliacao_guardar", { p_pessoa: joana, p_marcacao: hJ, p: { respostas: { sol_recente: false, medicacao: true }, fototipo: 4 } });
ok(r.d?.avisos?.apta === true && r.d.avisos.avisos.length === 1 && r.d.avisos.avisos[0].nivel === "avisa", "corrigida a resposta, fica só o aviso da medicação");
r = await estetica.rpc("atendimento_concluir", { p_marcacao: hJ, p: { zona: "Pernas", programa: "Fototipo IV", energia: "20 J/cm²", reaccao: "Vermelhidão ligeira" } });
ok(r.d?.marcacao?.estado === "concluida" && r.d.atendimento.energia === "20 J/cm²", "a sessão de laser fica registada com o programa e a energia usados", r);
await estetica.rpc("avaliacao_guardar", { p_pessoa: joana, p: { respostas: { gravidez: true } } });
ok(/Fale com a profissional/.test((await marcar(recepcao, joana, sv.laser, estetica, daquiA(2), "10:00")).erro ?? ""), "uma avaliação com gravidez trava a próxima marcação de laser da Joana");
await dono.rpc("casa_guardar", { p_funcoes: { avaliacao: false } });
ok(/desligada/.test((await estetica.rpc("avaliacao_guardar", { p_pessoa: joana, p: { respostas: {} } })).erro ?? "") && !(await marcar(recepcao, joana, sv.laser, estetica, daquiA(2), "10:00")).erro, "com a avaliação desligada na casa, ela deixa de se fazer e de travar marcações");
await dono.rpc("casa_guardar", { p_funcoes: { avaliacao: null } });

// --- o que continua fechado
ok(!!(await medica.ver("fichas")).erro && !!(await medica.ver("atendimentos")).erro && !!(await dono.ver("documentos")).erro && !!(await dono.ver("acessos")).erro, "as tabelas de saúde não se lêem directamente, nem por quem atende nem pelo gerente");
ok(!!(await medico.rpc("_historico", { p_pessoa: rui, p_excepto: null })).erro && !!(await recepcao.rpc("_ficha_saude", { p_pessoa: paulo })).erro && !!(await recepcao.rpc("_pode_ver_saude", { p_emp: (await recepcao.rpc("eu")).d.company_id, p_pessoa: paulo })).erro, "as funções internas da saúde não se chamam de fora");
ok(!!(await outro.rpc("ficha", { p_pessoa: paulo })).erro && !!(await outro.rpc("fila")).erro && !!(await publico.rpc("fila")).erro && !!(await publico.rpc("ficha", { p_pessoa: paulo })).erro, "outra empresa e o público não chegam à fila nem às fichas");

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
