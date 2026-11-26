// Provas da base do BOSS Saúde, feitas pela API como a aplicação as faz (login real, sem atalhos).
// Uso: URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas.mjs
// Corre contra a base de testes, acabada de preparar (03_repor.sql). Nunca contra a base do BOSS.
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

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
