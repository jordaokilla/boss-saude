// Provas da empresa de demonstração do BOSS Saúde: depois de reposta, cada personagem encontra o seu ecrã composto.
// Uso: URL=… CHAVE=… SENHA=… node provas_demonstracao.mjs   (contra a base de testes, com 05_demonstracao_de_teste.sql)
// Pode correr as vezes que for preciso: a própria demonstração repõe-se.
const URL = process.env.URL, CHAVE = process.env.CHAVE, SENHA = process.env.SENHA;
if (!URL || !CHAVE || !SENHA) { console.error("Faltam URL, CHAVE ou SENHA."); process.exit(2); }

let passou = 0, falhou = 0;
const ok = (cond, nome, extra = "") => { cond ? passou++ : falhou++; console.log(`${cond ? "✓" : "✗"} ${nome}${cond ? "" : "  → " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500)}`); };

async function entrar(email) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  const h = { apikey: CHAVE, "Content-Type": "application/json", Authorization: `Bearer ${j.access_token}`, "Content-Profile": "saude" };
  return {
    id: j.user.id,
    rpc: async (fn, args = {}) => {
      const x = await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(args) });
      const t = await x.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
      return x.ok ? { d } : { erro: d?.message ?? String(t) };
    },
  };
}

const dono = await entrar("demo.dono@saude.teste");
const recepcao = await entrar("demo.recepcao@saude.teste");
const enf = await entrar("demo.enfermagem@saude.teste");
const medico = await entrar("demo.medico@saude.teste");
const medica = await entrar("demo.medica@saude.teste");
const estetica = await entrar("demo.estetica@saude.teste");
const outra = await entrar("dono@saude.teste");
let r;

ok(!!(await recepcao.rpc("demo_repor")).erro && !!(await outra.rpc("demo_repor")).erro, "só quem gere a demonstração a repõe; uma empresa normal não se repõe");
r = await dono.rpc("demo_repor");
ok(r.d?.demonstracao === true && r.d.activo === true && r.d.casa?.tipo === "ambas" && r.d.casa.nome === "Clínica Vida", "o dono repõe a demonstração: clínica e estética, com tudo ligado", r);
ok((await outra.rpc("eu")).d?.demonstracao === false, "uma empresa normal não é demonstração");
ok((await recepcao.rpc("eu")).d?.papel === "recepcao" && (await enf.rpc("eu")).d?.papel === "enfermagem" && (await medico.rpc("eu")).d?.atende === true && (await estetica.rpc("eu")).d?.papel === "profissional", "cada conta entra com o seu papel");

r = await recepcao.rpc("fila");
ok(r.d?.triagem?.length === 1 && r.d.triagem[0].pessoa.nome === "Carlos Neto" && r.d.espera?.length === 3 && r.d.espera[0].prioridade === "urgente" && r.d.espera[0].pessoa.nome === "Rui Tomás" && r.d.por_chegar === 2, "a fila está composta: um à espera da triagem, três à espera (o urgente primeiro) e dois por chegar", r);
r = await medico.rpc("fila");
const mAna = r.d?.espera?.find((m) => m.pessoa.nome === "Ana Domingos")?.id;
ok(r.d?.espera?.length === 1 && !!mAna && r.d.triagem.length === 1, "o médico vê a sua fila: a Ana, já com a triagem feita", r);
r = await medico.rpc("chamar", { p_marcacao: mAna });
ok(r.d?.saude?.alergias?.[0] === "Penicilina" && r.d.triagem?.tensao_sis === 120 && r.d.historico?.length === 3 && r.d.sinais?.length === 4 && r.d.historico[0].diagnostico === "Enxaqueca", "ao chamar a Ana, vê a alergia, a triagem de hoje e três consultas anteriores", r);
r = await medica.rpc("fila");
ok(r.d?.espera?.[0]?.pessoa?.nome === "Rui Tomás" && r.d.espera[0].prioridade === "urgente", "a pediatra tem um urgente à espera");
r = await estetica.rpc("fila");
const mJoana = r.d?.espera?.find((m) => m.pessoa.nome === "Joana Paixão")?.id;
r = await estetica.rpc("chamar", { p_marcacao: mJoana });
ok(r.d?.atendimento?.tipo === "sessao" && r.d.precisa_avaliacao === true, "a esteticista chama a Joana para o laser: falta a avaliação", r);
r = await estetica.rpc("pessoas", { p_texto: "Sofia" });
r = await estetica.rpc("pessoa", { p_pessoa: r.d?.[0]?.id });
ok(r.d?.pacotes?.[0]?.sessoes === 6 && r.d.pacotes[0].usadas === 2 && r.d.anteriores?.length === 2, "a Sofia tem um pacote de 6 sessões com 2 feitas", r);
r = await enf.rpc("fila");
ok(r.d?.triagem?.[0]?.estado === "chegou" && !!(await enf.rpc("triagem_abrir", { p_marcacao: r.d.triagem[0].id })).d?.alertas?.alergias?.includes("Sulfamidas"), "a enfermagem abre a triagem do Carlos e vê a alergia dele");

r = await recepcao.rpc("pessoas", { p_texto: "Helena" });
const helena = r.d?.[0]?.id;
r = await recepcao.rpc("conta", { p_pessoa: helena });
ok(r.d?.linhas?.length === 2 && r.d.total === 27000 && r.d.seguro?.cobertura === 80 && r.d.linhas[0].retorno_dias === 15, "na caixa, a conta da Helena: consulta e electrocardiograma, 27 000 Kz, com seguro a 80%", r);
r = await dono.rpc("fecho_do_dia");
const facturas = r.d?.facturas;
ok(r.d?.recebido > 0 && facturas >= 3 && r.d.atendidas >= 5 && r.d.por_pagar.quantas === 2 && r.d.sessoes_por_fazer === 4, "o fecho do dia nunca está vazio: recebido, facturas e o que falta receber", r);
ok((await recepcao.rpc("contas_do_dia")).d?.length === facturas, "as contas do dia têm as suas Facturas-Recibo");
ok((await dono.rpc("acessos", { p_urgentes: true })).d?.[0]?.motivo?.includes("Crise de asma"), "o registo de acessos tem um acesso de urgência para mostrar");

// Repor outra vez: o que estava em curso volta ao princípio e as facturas do dia não se repetem.
r = await dono.rpc("demo_repor");
ok(!r.erro && (await medico.rpc("fila")).d?.espera?.length === 1 && (await medico.rpc("fila")).d?.em_atendimento?.length === 0 && (await dono.rpc("fecho_do_dia")).d?.facturas === facturas, "repor de novo desfaz o que se mexeu e não repete as facturas do dia", r);
r = await recepcao.rpc("fila");
ok(r.d?.espera?.every((m) => m.senha > 0) && new Set([...r.d.triagem, ...r.d.espera].map((m) => m.senha)).size === 4, "as senhas não crescem a cada reposição");

// --- BOSS AI: as autorizações de exemplo, que cada reposição volta a pôr como estavam.
const diaMais = (n) => new Date(Date.now() + 3600e3 + n * 864e5).toISOString().slice(0, 10);
r = await recepcao.rpc("pessoas", { p_texto: "Ana Domingos" });
const ana = r.d?.[0]?.id;
ok((await recepcao.rpc("consentimento", { p_pessoa: ana })).d?.ia === false && (await recepcao.rpc("consentimento", { p_pessoa: helena })).d?.ia === true, "a Ana ainda não autorizou o BOSS AI; a Helena já");
r = await medico.rpc("fila");
const mAna2 = r.d?.espera?.find((m) => m.pessoa.nome === "Ana Domingos")?.id;
ok((await medico.rpc("ia_contexto", { p_marcacao: mAna2, p_para: "resumo" })).erro?.includes("ainda não autorizou"), "sem a autorização da Ana, nada segue para o BOSS AI");
await recepcao.rpc("consentimento_ia", { p_pessoa: ana, p_autoriza: true });
r = await medico.rpc("ia_contexto", { p_marcacao: mAna2, p_para: "resumo" });
ok(r.d?.contexto?.visitas_anteriores?.length === 3 && r.d.contexto.alertas?.alergias?.[0] === "Penicilina" && !JSON.stringify(r.d).includes("Domingos") && !JSON.stringify(r.d).includes("923 111"), "com a autorização, o contexto segue sem o nome nem o telefone", r);
await dono.rpc("demo_repor");
ok((await recepcao.rpc("consentimento", { p_pessoa: ana })).d?.ia === false, "repor a demonstração desfaz a autorização que o visitante registou");

// --- Lembretes da véspera. Na demonstração faz-se de conta que todos já escreveram à casa, menos o Rui.
r = await recepcao.rpc("lembretes");
const marta = r.d?.itens?.find((i) => i.marcacao.pessoa.nome === "Marta Cruz");
const ruiL = r.d?.itens?.find((i) => i.marcacao.pessoa.nome === "Rui Tomás");
ok(r.d?.dia === diaMais(1) && r.d.demonstracao === true && r.d.casa_whatsapp === null && r.d.itens.map((i) => i.marcacao.pessoa.nome).join() === "Carlos Neto,Marta Cruz,Rui Tomás"
  && marta?.whatsapp_estado === "pode" && /^244900000\d{3}$/.test(marta.whatsapp) && marta.telefone.startsWith("900 000 ") && marta.lembrete_em === null
  && marta.mensagem.startsWith("Olá, Marta. Lembramos a sua marcação: Consulta de clínica geral, amanhã (") && marta.mensagem.includes("), às 10:00, com Dr. Mateus André. Pode confirmar respondendo SIM?") && marta.mensagem.endsWith("Obrigado. Clínica Vida") && !/https?:/.test(marta.mensagem),
  "a recepção vê quem vem amanhã, com a mensagem escrita (sem ligações) e telefones de exemplo que não existem", r);
ok(ruiL?.whatsapp_estado === "nunca" && ruiL.whatsapp === null && (await recepcao.rpc("lembrete_registar", { p_marcacao: ruiL?.marcacao.id, p_via: "whatsapp" })).erro?.includes("ainda não escreveu"), "a quem nunca escreveu à casa não se oferece o WhatsApp, e a base recusa-o", ruiL);
r = await recepcao.rpc("lembretes", { p_dia: diaMais(7) });
ok(r.d?.itens?.[0]?.mensagem?.startsWith("Olá. Lembramos a marcação de Paulo Vunge: Consulta de pediatria, ") && !r.d.itens[0].mensagem.includes("amanhã"), "a uma criança, a mensagem fala ao responsável", r);
ok(!!(await medico.rpc("lembretes")).erro && !!(await enf.rpc("lembretes")).erro && !!(await recepcao.rpc("lembretes", { p_dia: diaMais(-1) })).erro, "os lembretes são da recepção e de quem gere, e só de hoje em diante");
r = await recepcao.rpc("lembrete_registar", { p_marcacao: ruiL?.marcacao.id, p_via: "telefone" });
ok(!!r.d?.lembrete_em && r.d.lembrete_via === "telefone" && r.d.lembrete_por === "Rita Paulo", "um telefonema regista-se sempre, com a hora e com quem lembrou", r);
r = await recepcao.rpc("lembrete_registar", { p_marcacao: marta?.marcacao.id, p_via: "whatsapp" });
ok(!!r.d?.lembrete_em && r.d.lembrete_via === "whatsapp" && r.d.whatsapp_estado === "ja_enviado" && r.d.whatsapp === null && !!(await medico.rpc("lembrete_registar", { p_marcacao: marta?.marcacao.id, p_via: "telefone" })).erro, "o lembrete pelo WhatsApp fica registado e deixa de se oferecer para essa marcação", r);
ok((await recepcao.rpc("lembrete_registar", { p_marcacao: marta?.marcacao.id, p_via: "whatsapp" })).erro?.includes("já seguiu pelo WhatsApp"), "um só lembrete pelo WhatsApp por marcação");
r = await recepcao.rpc("lembrete_registar", { p_marcacao: marta?.marcacao.id, p_via: "telefone" });
ok(r.d?.lembrete_via === "whatsapp", "um telefonema depois não apaga o registo do WhatsApp", r);
r = await recepcao.rpc("remarcar", { p_marcacao: marta?.marcacao.id, p_dia: diaMais(1), p_inicio: "11:30", p_profissional: marta?.marcacao.profissional.user_id });
if (r.erro) console.log(`· mudar a hora não foi possível (${r.erro}): a prova do lembrete que volta a faltar fica por fazer`);
else {
  r = await recepcao.rpc("lembretes");
  const outra2 = r.d?.itens?.find((i) => i.marcacao.id === marta.marcacao.id);
  ok(outra2?.lembrete_em === null && outra2.lembrete_via === null && outra2.whatsapp_estado === "pode", "uma marcação que muda de hora volta a precisar de lembrete", r);
}
const hojeCal = (await recepcao.rpc("fila")).d?.triagem?.[0];
ok(!!(await recepcao.rpc("lembrete_registar", { p_marcacao: hojeCal?.id, p_via: "telefone" })).erro, "quem já chegou não precisa de lembrete");

// --- As marcações no calendário do BOSS.
r = await medico.rpc("calendario", { p_de: diaMais(0), p_ate: diaMais(40), p_equipa: true });
ok(Array.isArray(r.d) && r.d.length >= 4 && r.d.every((i) => i.profissional === "Dr. Mateus André" && !!i.servico && !!i.pessoa && /^\d\d:\d\d$/.test(i.inicio)) && Object.keys(r.d[0]).sort().join() === "dia,estado,fim,id,inicio,pessoa,profissional,servico",
  "quem atende vê no calendário do BOSS só as suas marcações, sem dados de saúde", r);
r = await recepcao.rpc("calendario", { p_de: diaMais(0), p_ate: diaMais(40), p_equipa: true });
ok(new Set(r.d?.map((i) => i.profissional)).size === 3 && (await recepcao.rpc("calendario", { p_de: diaMais(0), p_ate: diaMais(40) })).d?.length === 0, "a recepção vê as da casa na vista da equipa, e nenhuma na sua");
ok(!!(await medico.rpc("calendario", { p_de: diaMais(0), p_ate: diaMais(90) })).erro && (await medico.rpc("calendario", { p_de: diaMais(5), p_ate: diaMais(0) })).d?.length === 0, "o calendário pede no máximo dois meses");
const semPapel = await entrar("semacesso@saude.teste");
ok((await semPapel.rpc("calendario", { p_de: diaMais(0), p_ate: diaMais(40), p_equipa: true })).d?.length === 0, "quem não tem papel no BOSS Saúde recebe um calendário vazio, sem erro");

// --- Um visitante recebe antes de a pessoa ser atendida: a reposição seguinte não deixa essa marcação na fila.
r = await recepcao.rpc("fila");
const porTriar = r.d?.triagem?.[0];
r = await recepcao.rpc("pagar", { p_pessoa: porTriar?.pessoa.id, p_forma: "numerario", p_marcacoes: [porTriar?.id] });
const pagoAntes = !r.erro;
await dono.rpc("demo_repor");
r = await recepcao.rpc("fila");
ok(pagoAntes && r.d?.triagem?.length === 1 && r.d.espera?.length === 3 && ![...r.d.triagem, ...r.d.espera, ...r.d.em_atendimento].some((m) => m.id === porTriar.id), "o que se pagou antes do atendimento não fica na fila depois de repor", r);

// --- Quem gere também entrega documentos ao balcão.
r = await dono.rpc("pessoas", { p_texto: "Paulo Vunge" });
r = await dono.rpc("documentos", { p_pessoa: r.d?.[0]?.id });
ok(r.d?.length >= 1 && r.d[0].tipo === "receita", "quem gere vê os documentos das últimas 48 horas, para os entregar", r);
await dono.rpc("demo_repor");

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
