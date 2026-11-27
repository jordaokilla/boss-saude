// Provas dos lembretes pelo WhatsApp numa empresa normal: as regras contra o bloqueio dos números.
// Uso: URL=… CHAVE=… SENHA=… node provas_lembretes.mjs   (contra a base de testes; usa public.teste_whatsapp)
// Pode correr as vezes que for preciso: cria as suas pessoas e marcações e cancela-as no fim.
const URL = process.env.URL, CHAVE = process.env.CHAVE, SENHA = process.env.SENHA;
if (!URL || !CHAVE || !SENHA) { console.error("Faltam URL, CHAVE ou SENHA."); process.exit(2); }

let passou = 0, falhou = 0;
const ok = (cond, nome, extra = "") => { cond ? passou++ : falhou++; console.log(`${cond ? "✓" : "✗"} ${nome}${cond ? "" : "  → " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500)}`); };

async function entrar(email) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  const chamar = (perfil) => async (fn, args = {}) => {
    const x = await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json", Authorization: `Bearer ${j.access_token}`, "Content-Profile": perfil }, body: JSON.stringify(args) });
    const t = await x.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
    return x.ok ? { d } : { erro: d?.message ?? String(t) };
  };
  return { rpc: chamar("saude"), boss: chamar("public") };
}

const dono = await entrar("dono@saude.teste");
const recepcao = await entrar("recepcao@saude.teste");
const medico = await entrar("medico@saude.teste");
const diaMais = (n) => new Date(Date.now() + 3600e3 + n * 864e5).toISOString().slice(0, 10);
const zap = (accao, telefone = null, dias = 0) => dono.boss("teste_whatsapp", { p_accao: accao, p_telefone: telefone, p_dias: dias });
let r;

ok(!!(await recepcao.boss("teste_whatsapp", { p_accao: "ligar" })).erro, "a ajuda das provas é só de quem gere a empresa de teste");
await zap("limpar");

// Um serviço de saúde e um dia com horas livres.
const servicos = (await recepcao.rpc("servicos")).d ?? [];
let servico = null, dia = null, quem = null;
procura: for (const s of servicos.filter((x) => x.activo)) {
  for (let n = 3; n <= 12; n++) {
    const h = (await recepcao.rpc("horas_livres", { p_servico: s.id, p_dia: diaMais(n), p_profissional: null, p_ignorar: null })).d ?? [];
    const p = h.find((x) => x.horas.length >= 8);
    if (p) { servico = s; dia = diaMais(n); quem = p.user_id; break procura; }
  }
}
if (!servico) { console.error("Não há um dia com horas livres nos próximos dias: as provas não podem correr."); process.exit(2); }

const criadas = [];
const sufixo = String(Date.now()).slice(-6);
async function pessoa(n) {
  const telefone = `93${n}${sufixo}`;
  const p = await recepcao.rpc("pessoa_guardar", { p: { nome: `Prova Lembrete ${n} ${sufixo}`, telefone, sexo: "f", nascimento: "1990-01-01" } });
  if (p.erro) throw new Error(`pessoa: ${p.erro}`);
  return { id: p.d.id, telefone };
}
async function marcacao(p) {
  const h = (await recepcao.rpc("horas_livres", { p_servico: servico.id, p_dia: dia, p_profissional: quem, p_ignorar: null })).d?.[0]?.horas ?? [];
  const m = await recepcao.rpc("marcar", { p_pessoa: p.id, p_servico: servico.id, p_profissional: quem, p_dia: dia, p_inicio: h[0], p_nota: null });
  if (m.erro) throw new Error(`marcar: ${m.erro}`);
  criadas.push(m.d.id);
  return m.d.id;
}
const lembrete = async (m) => (await recepcao.rpc("lembretes", { p_dia: dia })).d?.itens?.find((i) => i.marcacao.id === m);
const peloWhatsApp = (m) => recepcao.rpc("lembrete_registar", { p_marcacao: m, p_via: "whatsapp" });

try {
  const p1 = await pessoa(1), p2 = await pessoa(2), p3 = await pessoa(3);
  const a = await marcacao(p1);

  // --- Sem número ligado ao BOSS, só por telefone.
  r = await recepcao.rpc("lembretes", { p_dia: dia });
  let l = r.d?.itens?.find((i) => i.marcacao.id === a);
  ok(r.d?.casa_whatsapp === null && r.d.demonstracao === false && l?.whatsapp_estado === "sem_numero" && l.whatsapp === null && l.telefone === p1.telefone, "sem um número da casa ligado ao BOSS, não se oferece o WhatsApp", l);
  ok((await peloWhatsApp(a)).erro?.includes("número de WhatsApp ligado ao BOSS"), "e a base recusa o registo pelo WhatsApp");

  // --- Com o número ligado: só a quem já escreveu, há menos de 90 dias, e não pediu para parar.
  await zap("ligar");
  r = await recepcao.rpc("lembretes", { p_dia: dia });
  l = r.d?.itens?.find((i) => i.marcacao.id === a);
  ok(r.d?.casa_whatsapp === "244923000000" && l?.whatsapp_estado === "nunca" && l.whatsapp === null && (await peloWhatsApp(a)).erro?.includes("ainda não escreveu"), "quem nunca escreveu à casa não recebe pelo WhatsApp", l);
  await zap("conversa", p1.telefone, 120);
  l = await lembrete(a);
  ok(l?.whatsapp_estado === "antiga" && l.whatsapp === null && (await peloWhatsApp(a)).erro?.includes("há mais de 90 dias"), "nem quem não escreve há mais de 90 dias", l);
  await zap("conversa", p1.telefone, 3);
  l = await lembrete(a);
  ok(l?.whatsapp_estado === "pode" && l.whatsapp === `244${p1.telefone}`, "quem escreveu há 3 dias pode receber o lembrete pelo WhatsApp", l);
  await zap("parar", p1.telefone);
  l = await lembrete(a);
  ok(l?.whatsapp_estado === "parou" && l.whatsapp === null && (await peloWhatsApp(a)).erro?.includes("pediu para não receber"), "quem pediu para parar nunca recebe", l);
  await zap("desligar");
  ok((await lembrete(a))?.whatsapp_estado === "sem_numero", "com o número desligado, volta a ser só por telefone");
  await zap("ligar");
  await zap("conversa", p1.telefone, 3);

  // --- Um lembrete por marcação, e nenhum a quem deixou dois sem resposta.
  r = await peloWhatsApp(a);
  if (r.erro?.includes("por minuto")) {
    // Uma corrida anterior destas provas enviou lembretes há menos de um minuto: o ritmo é da casa, espera-se.
    console.log("· à espera de um minuto, por causa do ritmo dos lembretes de uma corrida anterior…");
    await new Promise((f) => setTimeout(f, 62000));
    r = await peloWhatsApp(a);
  }
  ok(r.d?.lembrete_via === "whatsapp" && r.d.whatsapp_estado === "ja_enviado" && r.d.whatsapp === null, "o primeiro lembrete segue e fica registado", r);
  ok((await peloWhatsApp(a)).erro?.includes("já seguiu pelo WhatsApp"), "a mesma marcação não leva segundo lembrete pelo WhatsApp");
  const b = await marcacao(p1);
  ok(!(await peloWhatsApp(b)).erro, "outra marcação da mesma pessoa leva o seu");
  const c = await marcacao(p1);
  l = await lembrete(c);
  ok(l?.whatsapp_estado === "sem_resposta" && (await peloWhatsApp(c)).erro?.includes("dois últimos lembretes sem resposta"), "depois de dois lembretes sem resposta, o terceiro já não segue pelo WhatsApp", l);
  await zap("conversa", p1.telefone, 0);
  ok((await lembrete(c))?.whatsapp_estado === "pode", "quando a pessoa responde, volta a poder receber");

  // --- O ritmo: no máximo três por minuto em toda a casa.
  await zap("conversa", p2.telefone, 1);
  await zap("conversa", p3.telefone, 1);
  const d2 = await marcacao(p2), d3 = await marcacao(p3);
  ok(!(await peloWhatsApp(d2)).erro, "o terceiro lembrete do minuto ainda segue");
  r = await peloWhatsApp(d3);
  ok(r.erro?.includes("no máximo 3 lembretes por minuto") && (await lembrete(d3))?.lembrete_em === null, "o quarto é recusado e não fica registado", r);
  r = await recepcao.rpc("lembrete_registar", { p_marcacao: d3, p_via: "telefone" });
  ok(r.d?.lembrete_via === "telefone", "por telefone não há limite", r);
  ok(!!(await medico.rpc("lembrete_registar", { p_marcacao: c, p_via: "telefone" })).erro && !!(await recepcao.rpc("lembrete_registar", { p_marcacao: c, p_via: "sms" })).erro, "só a recepção e quem gere registam, e só por WhatsApp ou telefone");

  // --- Mudar a hora apaga o lembrete: a marcação nova volta a precisar dele.
  const livres = (await recepcao.rpc("horas_livres", { p_servico: servico.id, p_dia: dia, p_profissional: quem, p_ignorar: a })).d?.[0]?.horas ?? [];
  const antes = (await lembrete(a))?.marcacao.inicio;
  r = await recepcao.rpc("remarcar", { p_marcacao: a, p_dia: dia, p_inicio: livres.find((h) => h !== antes), p_profissional: quem });
  l = await lembrete(a);
  ok(!r.erro && l?.lembrete_em === null && l.lembrete_via === null && l.lembrete_por === null && l.whatsapp_estado === "pode", "uma marcação que muda de hora volta a precisar de lembrete", r.erro ?? l);
} finally {
  for (const id of criadas) await recepcao.rpc("cancelar", { p_marcacao: id, p_motivo: "Prova dos lembretes" });
  await zap("limpar");
}

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
