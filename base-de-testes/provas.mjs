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
ok(!!(await enf.rpc("documento", { p_documento: atestado.id })).erro && !!(await medico.rpc("documento", { p_documento: atestado.id })).erro && !!(await outro.rpc("documento", { p_documento: atestado.id })).erro, "a enfermagem, outro médico e outra empresa não abrem o documento");
r = await dono.rpc("documento", { p_documento: atestado.id });
ok(r.d?.documento?.id === atestado.id && !!(await dono.rpc("ficha", { p_pessoa: r.d.pessoa.id })).erro, "quem gere abre o documento das últimas 48 horas, para o entregar ao balcão, mas continua sem ver a ficha", r);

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
// A hora tem de estar livre nesse dia (conforme o dia da semana, outras provas ocupam o aparelho às 10:00):
// só assim a recusa é a da avaliação, e não a da agenda.
const horaLivre = (await recepcao.rpc("horas_livres", { p_servico: sv.laser, p_dia: daquiA(3), p_profissional: null, p_ignorar: laserAna })).d?.[0]?.horas?.[0] ?? "10:00";
r = await recepcao.rpc("remarcar", { p_marcacao: laserAna, p_dia: daquiA(3), p_inicio: horaLivre });
ok(/não permite/.test(r.erro ?? ""), "e não se puxa a marcação para antes dessa data", r);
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

// ============================================================================================================
// Fatia 3 · o pagamento: a conta, a Factura-Recibo, a parte do seguro, os pacotes de sessões e o fecho do dia.
// Parte do que ficou de cima: quatro atendimentos concluídos hoje e por pagar (Rui, Paulo, Ana e Joana).

// --- a conta e a Factura-Recibo
r = await recepcao.rpc("conta", { p_pessoa: rui });
ok(r.d?.linhas?.length === 1 && r.d.linhas[0].servico === "Consulta de pediatria" && r.d.total === 18000 && r.d.linhas[0].isento === true && r.d.linhas[0].retorno_dias === 15 && r.d.cliente?.nome === "Consumidor Final" && r.d.seguro === null, "a conta do Rui: a consulta de pediatria, 18 000 Kz, isenta; a recepção vê o retorno pedido", r);
ok(!!(await medica.rpc("conta", { p_pessoa: rui })).erro && !!(await enf.rpc("conta", { p_pessoa: rui })).erro && !!(await outro.rpc("conta", { p_pessoa: rui })).erro, "quem atende, a enfermagem e outra empresa não abrem contas");
ok((await recepcao.rpc("agenda", { p_dia: HOJE })).d?.marcacoes?.find((m) => m.id === hR)?.pagamento === "por_pagar", "na agenda, a consulta aparece por pagar");
ok(/como foi pago/.test((await recepcao.rpc("pagar", { p_pessoa: rui })).erro ?? "") && !!(await recepcao.rpc("pagar", { p_pessoa: rui, p_forma: "cheque" })).erro && !!(await medica.rpc("pagar", { p_pessoa: rui, p_forma: "numerario" })).erro, "para receber, diz-se como foi pago; quem atende não recebe");
ok(/não está por pagar/.test((await recepcao.rpc("pagar", { p_pessoa: rui, p_forma: "numerario", p_marcacoes: [h1] })).erro ?? ""), "não se paga na conta de uma pessoa a marcação de outra");
r = await recepcao.rpc("pagar", { p_pessoa: rui, p_forma: "multicaixa" });
const contaRui = r.d?.conta_id;
ok(r.d?.factura_numero?.startsWith("FR ") && r.d.pago === 18000 && r.d.total === 18000 && r.d.seguro === 0 && r.d.pagamentos.length === 1 && r.d.pagamentos[0].forma === "multicaixa" && !!r.d.public_token, "a recepção recebe: sai uma Factura-Recibo de 18 000 Kz, paga por Multicaixa", r);
ok((await recepcao.rpc("agenda", { p_dia: HOJE })).d?.marcacoes?.find((m) => m.id === hR)?.pagamento === "pago" && (await recepcao.rpc("conta", { p_pessoa: rui })).d?.linhas?.length === 0 && /nada por pagar/.test((await recepcao.rpc("pagar", { p_pessoa: rui, p_forma: "numerario" })).erro ?? ""), "a consulta fica paga e não se cobra duas vezes");
r = await recepcao.rpc("talao", { p_conta: contaRui });
ok(r.d?.invoice?.document_type === "FR" && r.d.invoice.status === "issued" && r.d.invoice.total === 18000 && r.d.items.length === 1 && r.d.items[0].tax_exemption_code === "M12" && r.d.items[0].vat_rate === 0 && r.d.client.name === "Consumidor Final" && r.d.company.nif === "5000000002" && r.d.pagamentos[0].valor === 18000, "o talão leva a factura do BOSS: serviço de saúde isento, com o código de isenção", r);
ok(!!(await medica.rpc("talao", { p_conta: contaRui })).erro && !!(await outro.rpc("talao", { p_conta: contaRui })).erro && !!(await publico.rpc("talao", { p_conta: contaRui })).erro, "o talão é da recepção e de quem gere");

// --- com seguro: a pessoa paga a sua parte e o resto fica para a factura do mês
r = await recepcao.rpc("clientes", { p_texto: "segur" });
const cliSeg = r.d?.[0]?.id;
ok(r.d?.length === 1 && r.d[0].nome === "Seguradora Exemplo, S.A." && (await recepcao.rpc("clientes", { p_texto: "s" })).d?.length === 0, "o guiché de clientes do BOSS procura pelo nome ou pelo NIF");
ok(!!(await recepcao.rpc("seguradora_guardar", { p_id: null, p_cliente: cliSeg })).erro && !!(await dono.rpc("seguradora_guardar", { p_id: null, p_cliente: cliSeg, p_cobertura: 120 })).erro, "só o gerente regista seguradoras, e a cobertura vai até 100%");
r = await dono.rpc("seguradora_guardar", { p_id: null, p_cliente: cliSeg, p_cobertura: 80 });
const seg = r.d?.[0]?.id;
ok(r.d?.length === 1 && r.d[0].nome === "Seguradora Exemplo, S.A." && r.d[0].cobertura === 80 && !!(await dono.rpc("seguradora_guardar", { p_id: null, p_cliente: cliSeg })).erro, "a seguradora é um cliente do BOSS, com 80% de cobertura; não entra duas vezes", r);
ok(/não tem seguro/.test((await recepcao.rpc("pagar", { p_pessoa: paulo, p_forma: "numerario", p_cobertura: 80 })).erro ?? ""), "sem seguro registado, não se divide com a seguradora");
r = await recepcao.rpc("pessoa_seguro", { p_pessoa: paulo, p_seguradora: seg, p_numero: "SE-00123" });
ok(r.d?.nome === "Seguradora Exemplo, S.A." && r.d.numero === "SE-00123" && r.d.cobertura === 80 && (await recepcao.rpc("pessoa", { p_pessoa: paulo })).d?.seguro?.numero === "SE-00123" && (await medico.rpc("pessoa", { p_pessoa: paulo })).d?.seguro === null, "a recepção regista o seguro do Paulo; quem atende não o vê", r);
r = await recepcao.rpc("conta", { p_pessoa: paulo });
ok(r.d?.seguro?.cobertura === 80 && r.d.total === 18000, "a conta do Paulo propõe os 80% do seguro");
r = await recepcao.rpc("pagar", { p_pessoa: paulo, p_forma: "numerario", p_cobertura: 80 });
ok(r.d?.pago === 3600 && r.d.seguro === 14400 && r.d.total === 18000, "o Paulo paga 20% (3 600 Kz); 14 400 Kz ficam por cobrar ao seguro", r);
r = await recepcao.rpc("talao", { p_conta: r.d?.conta_id });
ok(r.d?.invoice?.total === 3600 && /parte do paciente \(20%\)/.test(r.d.items[0].description) && r.d.items[0].unit_price === 3600, "a Factura-Recibo dele leva só a parte do paciente", r);
r = await dono.rpc("seguros_por_cobrar");
ok(r.d?.length === 1 && r.d[0].valor === 14400 && r.d[0].contas === 1 && r.d[0].nome === "Seguradora Exemplo, S.A." && !!(await recepcao.rpc("seguros_por_cobrar")).erro, "o gerente vê o que há a cobrar a cada seguradora no mês", r);
const hP2 = (await marcar(recepcao, paulo, sv.pediatria, medica, HOJE, "16:00")).d?.id;
await recepcao.rpc("chegada", { p_marcacao: hP2 });
r = await recepcao.rpc("pagar", { p_pessoa: paulo, p_cobertura: 100 });
ok(r.d?.pago === 0 && r.d.seguro === 18000 && r.d.factura_numero === null && r.d.pagamentos.length === 0 && /não tem factura/.test((await recepcao.rpc("talao", { p_conta: r.d.conta_id })).erro ?? ""), "com o seguro a cobrir tudo, não sai factura à pessoa: fica tudo para a seguradora", r);
ok(/já foi paga/.test((await recepcao.rpc("cancelar", { p_marcacao: hP2 })).erro ?? ""), "uma marcação já paga não se cancela aqui: a devolução faz-se no BOSS");
await dono.rpc("casa_guardar", { p_funcoes: { seguros: false } });
ok((await recepcao.rpc("conta", { p_pessoa: paulo })).d?.seguro === null && /desligados/.test((await dono.rpc("seguradora_guardar", { p_id: seg, p_cliente: null, p_cobertura: 70 })).erro ?? ""), "com os seguros desligados na casa, a conta deixa de os propor");
await dono.rpc("casa_guardar", { p_funcoes: { seguros: null } });

// --- factura com nome e NIF, paga em duas partes (estética, com IVA)
ok(!!(await recepcao.rpc("cliente_criar", { p_pessoa: ana, p_nif: "12" })).erro && !!(await medico.rpc("cliente_criar", { p_pessoa: ana, p_nif: "005512345LA041" })).erro, "o NIF tem de ter jeito de NIF; quem atende não cria clientes");
r = await recepcao.rpc("cliente_criar", { p_pessoa: ana, p_nif: "005512345 la041" });
ok(r.d?.nome === "Ana Domingos" && r.d.nif === "005512345LA041", "a recepção cria no BOSS o cliente da Ana, com o NIF dela", r);
ok((await recepcao.rpc("cliente_criar", { p_pessoa: paulo, p_nif: "005512345LA041" })).d?.nome === "Ana Domingos" && (await recepcao.rpc("clientes", { p_texto: "0055" })).d?.length === 1, "o Paulo usa o NIF da mãe: liga-se ao cliente que já existe, sem o duplicar");
ok(/soma das partes/.test((await recepcao.rpc("pagar", { p_pessoa: ana, p_partes: [{ forma: "numerario", valor: 8000 }, { forma: "multicaixa", valor: 9000 }] })).erro ?? "") && !!(await recepcao.rpc("pagar", { p_pessoa: ana, p_partes: [{ forma: "numerario", valor: 18000 }] })).erro, "as partes têm de somar o total, e são pelo menos duas");
r = await recepcao.rpc("pagar", { p_pessoa: ana, p_partes: [{ forma: "numerario", valor: 8000 }, { forma: "multicaixa", valor: 10000 }] });
ok(r.d?.pago === 18000 && r.d.pagamentos.length === 2 && r.d.pagamentos[1].valor === 10000, "a Ana paga a limpeza de pele em duas partes", r);
r = await recepcao.rpc("talao", { p_conta: r.d?.conta_id });
ok(r.d?.client?.name === "Ana Domingos" && r.d.client.nif === "005512345LA041" && r.d.items[0].vat_rate === 14 && r.d.invoice.subtotal === 15789.47 && r.d.invoice.total_vat === 2210.53 && r.d.invoice.total === 18000, "a factura sai em nome dela, com o IVA de 14% da estética", r);

// --- pacotes de sessões
ok(!!(await recepcao.rpc("pacote_guardar", { p_id: null, p_servico: sv.laser, p_nome: "Laser pernas", p_sessoes: 3, p_preco: 50000 })).erro && !!(await dono.rpc("pacote_guardar", { p_id: null, p_servico: sv.laser, p_nome: "Laser pernas", p_sessoes: 1, p_preco: 50000 })).erro && !!(await dono.rpc("pacote_guardar", { p_id: null, p_servico: sv.laser, p_nome: "Laser pernas", p_sessoes: 3, p_preco: 0 })).erro, "só o gerente cria pacotes, com pelo menos duas sessões e um preço");
r = await dono.rpc("pacote_guardar", { p_id: null, p_servico: sv.laser, p_nome: "Laser pernas", p_sessoes: 3, p_preco: 50000, p_validade_dias: 365 });
const pac = r.d?.id;
ok(r.d?.preco === 57000 && r.d.avulso === 75000 && r.d.sessoes === 3 && r.d.servico === "Depilação a laser, pernas", "pacote de 3 sessões de laser por 57 000 Kz com IVA, em vez de 75 000 Kz avulso", r);
r = await recepcao.rpc("conta", { p_pessoa: joana });
ok(r.d?.linhas?.length === 1 && r.d.total === 25000 && r.d.a_venda?.length === 1 && r.d.pacotes.length === 0, "a conta da Joana: a sessão de hoje, e o pacote à venda", r);
r = await recepcao.rpc("pagar", { p_pessoa: joana, p_forma: "transferencia", p_pacotes: [pac] });
ok(r.d?.pago === 82000 && r.d.total === 82000 && r.d.pacotes?.length === 1 && r.d.pacotes[0].faltam === 3 && r.d.pacotes[0].estado === "activo" && r.d.pacotes[0].validade === daquiA(365), "a Joana paga a sessão de hoje e compra o pacote: uma só factura, 82 000 Kz", r);
r = await recepcao.rpc("talao", { p_conta: r.d?.conta_id });
ok(r.d?.items?.length === 2 && r.d.items[1].description === "Laser pernas (3 sessões)" && r.d.items[1].total === 57000 && r.d.items[1].vat_rate === 14, "o pacote factura-se na venda, numa linha própria", r);
await estetica.rpc("avaliacao_guardar", { p_pessoa: joana, p: { respostas: { gravidez: false } } });
const hJ2 = (await marcar(recepcao, joana, sv.laser, estetica, HOJE, "17:00")).d?.id;
await recepcao.rpc("chegada", { p_marcacao: hJ2 });
r = await recepcao.rpc("conta", { p_pessoa: joana });
ok(r.d?.linhas?.length === 0 && r.d.de_pacote?.length === 1 && r.d.de_pacote[0].feita === false && /nada por pagar/.test((await recepcao.rpc("pagar", { p_pessoa: joana, p_forma: "numerario" })).erro ?? ""), "a sessão seguinte sai do pacote: não há nada a cobrar à chegada", r);
await estetica.rpc("chamar", { p_marcacao: hJ2 });
r = await estetica.rpc("atendimento_concluir", { p_marcacao: hJ2, p: { zona: "Pernas", energia: "22 J/cm²" } });
ok(r.d?.marcacao?.estado === "concluida" && r.d.marcacao.pagamento === "pacote", "ao concluir a sessão, ela é descontada do pacote sozinha", r);
r = await recepcao.rpc("pessoa", { p_pessoa: joana });
ok(r.d?.pacotes?.[0]?.usadas === 1 && r.d.pacotes[0].faltam === 2 && r.d.por_pagar === 0 && (await estetica.rpc("pessoa", { p_pessoa: joana })).d?.pacotes?.[0]?.faltam === 2, "a ficha mostra o saldo: 1 de 3 feitas, faltam 2", r);
await dono.pub("teste_definir_plano", { p_plano: "solo" });
ok(/plano/.test((await recepcao.rpc("pagar", { p_pessoa: joana, p_forma: "numerario", p_marcacoes: [], p_pacotes: [pac] })).erro ?? ""), "com o plano sem módulos não se vendem pacotes novos");
await dono.pub("teste_definir_plano", { p_plano: "basic" });
await dono.rpc("casa_guardar", { p_funcoes: { pacotes: false } });
ok(/desligados/.test((await recepcao.rpc("pagar", { p_pessoa: joana, p_forma: "numerario", p_marcacoes: [], p_pacotes: [pac] })).erro ?? "") && (await recepcao.rpc("conta", { p_pessoa: joana })).d?.a_venda?.length === 0, "com os pacotes desligados na casa, deixam de se vender");
await dono.rpc("casa_guardar", { p_funcoes: { pacotes: null } });

// --- sem cobrança, e desligar o módulo só com tudo acabado
const hR2 = (await marcar(recepcao, rui, sv.pediatria, medica, HOJE, "17:00")).d?.id;
await recepcao.rpc("chegada", { p_marcacao: hR2 });
await medica.rpc("chamar", { p_marcacao: hR2 });
ok(/a ser atendidas/.test((await dono.pub("company_module_deactivate", { p_module: "saude" })).erro ?? ""), "com alguém a ser atendido, o módulo não se desliga");
await medica.rpc("atendimento_concluir", { p_marcacao: hR2, p: { queixa: "Retorno: sem queixas" } });
ok(/por pagar/.test((await dono.pub("company_module_deactivate", { p_module: "saude" })).erro ?? ""), "nem com um atendimento por pagar");
ok(!!(await recepcao.rpc("sem_cobranca", { p_marcacao: hR2, p_motivo: " " })).erro && !!(await medica.rpc("sem_cobranca", { p_marcacao: hR2, p_motivo: "Retorno gratuito" })).erro, "dispensar a cobrança leva motivo, e é da recepção ou de quem gere");
r = await recepcao.rpc("sem_cobranca", { p_marcacao: hR2, p_motivo: "Retorno gratuito" });
ok(r.d?.pagamento === "sem_cobranca" && (await recepcao.rpc("conta", { p_pessoa: rui })).d?.linhas?.length === 0 && !!(await recepcao.rpc("sem_cobranca", { p_marcacao: hR2, p_motivo: "Outra vez" })).erro, "o retorno gratuito do Rui fica sem cobrança", r);

// --- o fecho do dia
r = await dono.rpc("fecho_do_dia");
ok(r.d?.recebido === 121600 && r.d.facturas === 4 && r.d.por_forma.multicaixa === 28000 && r.d.por_forma.numerario === 11600 && r.d.por_forma.transferencia === 82000 && r.d.seguro === 32400, "fecho do dia: 121 600 Kz recebidos em 4 facturas, por forma de pagamento, e 32 400 Kz por cobrar ao seguro", r);
ok(r.d?.atendidas === 6 && r.d.faltas === 1 && r.d.pacotes_vendidos === 1 && r.d.sessoes_de_pacote === 1 && r.d.sem_cobranca === 1 && r.d.por_pagar.quantas === 0 && r.d.sessoes_por_fazer === 2 && typeof r.d.espera_media_min === "number", "e os números do dia: 6 atendidas, 1 falta, 1 pacote vendido, 1 sessão de pacote, 1 sem cobrança e 2 sessões pagas por fazer", r);
ok(r.d?.por_profissional?.length === 2 && r.d.por_profissional.find((p) => p.nome === "Dra. Paula Neto")?.atendidas === 3 && r.d.por_profissional.find((p) => p.nome === "Carla Jorge")?.valor === 43000, "por profissional: a Dra. Paula atendeu 3; os serviços da Carla valeram 43 000 Kz", r);
ok(!!(await recepcao.rpc("fecho_do_dia")).erro && !!(await medica.rpc("fecho_do_dia")).erro, "o fecho do dia é de quem gere");
r = await recepcao.rpc("contas_do_dia");
ok(r.d?.length === 5 && r.d.every((c) => c.pessoa?.nome) && r.d.filter((c) => c.factura_numero).length === 4 && !!(await medica.rpc("contas_do_dia")).erro, "a recepção vê as cinco contas do dia, para voltar a imprimir um talão", r);
ok(!!(await recepcao.ver("contas")).erro && !!(await dono.ver("conta_pagamentos")).erro && !!(await recepcao.ver("pacotes_pessoa")).erro && !!(await recepcao.rpc("_seguro", { p_pessoa: paulo })).erro && !!(await recepcao.rpc("_cliente_de", { p_emp: (await recepcao.rpc("eu")).d.company_id, p_pessoa: ana })).erro, "as tabelas das contas e as funções internas continuam fechadas");

// ============================================================================================================
// Afinações: desfazer um toque por engano, «do pacote» desde a chegada, a conta calculada na base, o que está
// por receber de todos os dias, mudar a hora sem tropeçar na própria marcação.

// --- desfazer
r = await enf.rpc("triagem_abrir", { p_marcacao: hP2 });
ok(r.d?.marcacao?.estado === "em_triagem" && !!(await recepcao.rpc("triagem_largar", { p_marcacao: hP2 })).erro, "a enfermagem abriu a triagem por engano; a recepção não a larga por ela");
ok((await enf.rpc("triagem_largar", { p_marcacao: hP2 })).d?.estado === "chegou" && !!(await enf.rpc("triagem_largar", { p_marcacao: hP2 })).erro, "a enfermagem larga a triagem: a pessoa volta a aguardar");
r = await medica.rpc("chamar", { p_marcacao: hP2 });
ok(r.d?.marcacao?.estado === "em_atendimento" && !!(await medico.rpc("devolver_a_fila", { p_marcacao: hP2 })).erro && !!(await recepcao.rpc("devolver_a_fila", { p_marcacao: hP2 })).erro, "a médica chamou por engano; só ela desfaz");
r = await medica.rpc("devolver_a_fila", { p_marcacao: hP2 });
ok(r.d?.estado === "espera" && r.d.chamado_em === null && (await medica.rpc("atendimento", { p_marcacao: hP2 })).d?.atendimento === null && (await medica.rpc("fila")).d?.em_atendimento?.length === 0, "devolvida à fila: o atendimento desfaz-se e a médica fica livre", r);
await medica.rpc("chamar", { p_marcacao: hP2 });
await medica.rpc("atendimento_guardar", { p_marcacao: hP2, p: { observacao: "Garganta melhor" } });
ok(/notas/.test((await medica.rpc("devolver_a_fila", { p_marcacao: hP2 })).erro ?? ""), "com notas já escritas, o atendimento conclui-se em vez de se devolver");
await medica.rpc("atendimento_concluir", { p_marcacao: hP2 });
ok(!!(await recepcao.rpc("sem_cobranca_desfazer", { p_marcacao: hR2 })).erro && (await dono.rpc("sem_cobranca_desfazer", { p_marcacao: hR2 })).d?.pagamento === "por_pagar", "quem gere volta a cobrar o que tinha ficado sem cobrança");
r = await recepcao.rpc("por_receber");
ok(r.d?.length === 1 && r.d[0].pessoa.nome === "Rui Tomás" && r.d[0].valor === 18000 && r.d[0].quantas === 1 && r.d[0].atendida === true && r.d[0].desde === HOJE && !!(await medica.rpc("por_receber")).erro, "a lista do que está por receber junta tudo, por pessoa", r);
await recepcao.rpc("sem_cobranca", { p_marcacao: hR2, p_motivo: "Retorno gratuito" });

// --- do pacote desde a chegada
const hJ3 = (await marcar(recepcao, joana, sv.laser, estetica, HOJE, "19:00")).d?.id;
r = await recepcao.rpc("chegada", { p_marcacao: hJ3 });
ok(r.d?.pagamento === "pacote" && (await recepcao.rpc("por_receber")).d?.length === 0, "quem tem pacote com saldo aparece como «do pacote» logo à chegada, e não por receber", r);
await recepcao.rpc("cancelar", { p_marcacao: hJ3, p_motivo: "Teve de sair" });

// --- a conta calculada na base, com seguro, IVA e um pacote
const hA2 = (await marcar(recepcao, ana, sv.limpeza, estetica, HOJE, "18:00")).d?.id;
await recepcao.rpc("chegada", { p_marcacao: hA2 });
await recepcao.rpc("pessoa_seguro", { p_pessoa: ana, p_seguradora: seg, p_numero: "SE-00777" });
r = await recepcao.rpc("conta_calcular", { p_pessoa: ana });
ok(r.d?.total === 18000 && r.d.pago === 18000 && r.d.seguro === 0 && r.d.linhas === 1, "a base calcula a conta: sem seguro, a Ana paga os 18 000 Kz", r);
r = await recepcao.rpc("conta_calcular", { p_pessoa: ana, p_pacotes: [pac], p_cobertura: 37.5 });
const calc = r.d;
ok(calc?.total === 75000 && calc.pago === 68250 && calc.seguro === 6750 && calc.linhas === 2, "com 37,5% de seguro na limpeza e um pacote: 68 250 Kz a pagar e 6 750 Kz para o seguro (o seguro não cobre o pacote)", r);
ok(!!(await medica.rpc("conta_calcular", { p_pessoa: ana })).erro, "quem atende não calcula contas");
r = await recepcao.rpc("pagar", { p_pessoa: ana, p_pacotes: [pac], p_cobertura: 37.5, p_partes: [{ forma: "numerario", valor: 60000 }, { forma: "multicaixa", valor: calc.pago - 60000 }] });
ok(r.d?.pago === calc.pago && r.d.seguro === calc.seguro && r.d.total === calc.total, "o que se recebe é exactamente o que a base tinha calculado, mesmo dividido em partes", r);

// --- pequenos acertos
r = await recepcao.rpc("pessoa_guardar", { p: { id: ana, nome: "Ana Domingos", telefone: "923 111 333", nascimento: "1992-03-10", sexo: "f" } });
ok(r.d?.telefone === "923 111 333" && r.d.cliente?.nif === "005512345LA041", "mudar o telefone da Ana não lhe tira o cliente da factura", r);
r = await recepcao.rpc("horas_livres", { p_servico: sv.laser, p_dia: daquiA(9), p_profissional: estetica.id });
const semIgnorar = r.d?.[0]?.horas ?? [];
r = await recepcao.rpc("horas_livres", { p_servico: sv.laser, p_dia: daquiA(9), p_profissional: estetica.id, p_ignorar: laserAna });
ok(!semIgnorar.includes("10:00") && !semIgnorar.includes("10:15") && r.d?.[0]?.horas?.includes("10:00") && r.d[0].horas.includes("10:15"), "ao mudar a hora de uma marcação, as horas dela contam como livres", r);
ok((await dono.rpc("servicos", { p_todos: true })).d?.every((s) => typeof s.activo_proprio === "boolean") && (await dono.rpc("pacotes", { p_todos: true })).d?.every((k) => k.activo_proprio === true), "o serviço e o pacote dizem o seu próprio «ligado»");
r = await publico.rpc("publico_vez", { p_chave: vezPaulo });
ok(r.d?.estado === "atendido" && r.d.em_curso === false, "«a sua vez» diz se há alguém lá dentro");

// ============================================================================================================
// BOSS AI: a autorização da pessoa e o contexto sem identificação que segue para o modelo.
r = await recepcao.rpc("consentimento", { p_pessoa: rui });
ok(r.d?.ia === false && r.d.ia_ligada === true, "o Rui ainda não autorizou o BOSS AI", r);
ok(/não autorizou/.test((await medica.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" })).erro ?? ""), "sem autorização da pessoa, nada segue para o BOSS AI");
r = await recepcao.rpc("consentimento_ia", { p_pessoa: rui, p_autoriza: true });
ok(r.d?.ia === true && !!r.d.ia_em && !!(await sem.rpc("consentimento_ia", { p_pessoa: rui, p_autoriza: true })).erro && !!(await medico.rpc("consentimento_ia", { p_pessoa: joana, p_autoriza: true })).erro, "a recepção regista a autorização; quem não tem papel, ou não atende a pessoa, não", r);
r = await medica.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" });
const texto = JSON.stringify(r.d ?? {});
ok(r.d?.tipo === "consulta" && !!r.d.company_id && r.d.contexto?.idade === 5 && r.d.contexto.sexo === "m" && r.d.contexto.visitas_anteriores?.length === 1 && r.d.contexto.visitas_anteriores[0].diagnostico === "Crise de asma" && r.d.contexto.visitas_anteriores[0].ha_dias === 0 && r.d.contexto.visitas_anteriores[0].medicoes?.saturacao === 89, "com autorização, a médica recebe o contexto: idade, sexo e a visita anterior com as medições", r);
ok(!/Rui|Tomás|processo|telefone|documento|"nome"/.test(texto), "o contexto não leva o nome, o telefone nem o número de processo", texto);
ok(!!(await medico.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" })).erro && !!(await recepcao.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" })).erro && !!(await dono.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" })).erro && !!(await medica.rpc("ia_contexto", { p_marcacao: hR2, p_para: "tudo" })).erro, "só quem atende a marcação pede o resumo");
ok((await medica.rpc("ia_contexto", { p_marcacao: hR2, p_para: "ditado" })).d?.tipo === "consulta" && /notas estão abertas/.test((await medica.rpc("ia_contexto", { p_marcacao: hR, p_para: "ditado" })).erro ?? ""), "o ditado só se arruma enquanto as notas estão abertas");
ok((await dono.rpc("acessos", { p_pessoa: rui })).d?.some((a) => a.o_que === "ia" && a.quem === "Paula Neto"), "cada pedido ao BOSS AI fica no registo de acessos");
await dono.rpc("casa_guardar", { p_funcoes: { ia: false } });
ok(/desligado/.test((await medica.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" })).erro ?? "") && (await recepcao.rpc("consentimento", { p_pessoa: rui })).d?.ia_ligada === false, "com o BOSS AI desligado na casa, nada segue");
await dono.rpc("casa_guardar", { p_funcoes: { ia: null } });
ok((await recepcao.rpc("consentimento_ia", { p_pessoa: rui, p_autoriza: false })).d?.ia === false && !!(await medica.rpc("ia_contexto", { p_marcacao: hR2, p_para: "resumo" })).erro, "a pessoa pode retirar a autorização");

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
