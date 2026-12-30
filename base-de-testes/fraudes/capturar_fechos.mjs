import { chromium } from "playwright";
const SB = "https://zryznrmlesjlgufqykye.supabase.co";
const PASTA = process.argv[2] ?? "/tmp/ecras/out";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());
const jwt = (sub) => { const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"); return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.x`; };
const conferidos = new Set();
const pc = (lista) => lista.map((c) => ({ ...c, visto: c.visto || conferidos.has(c.id), visto_por: c.visto || conferidos.has(c.id) ? (c.visto_por ?? "Jordão Neto") : null }));

// ---------- Saúde ----------
const CASA = { nome: "Clínica Vida", tipo: "ambas", largura_talao: 80, funcoes: { ia: true, pacotes: true, seguros: true, triagem: true, produtos: true, receitas: true, avaliacao: true, comissoes: true, fotografias: true } };
const EU_SAUDE = { casa: CASA, nome: "Marta Gerente", papel: "gerente", activo: true, atende: false, modulo: "activo", empresa: "Clínica Vida", user_id: "7c09e0a8-344c-454b-9626-11bfb1377cab", bloqueio: null, company_id: "d1173615-3b68-4ef6-9836-b377d1f93712", demonstracao: false, gere_empresa: true, ja_configurado: true };
const PC_SAUDE = [
  { id: "p1", tipo: "sem_cobranca", mensagem: "Consulta de clínica geral de Helena Bento dada sem cobrança (15 000 Kz). Motivo: familiar da enfermeira.", valor: 15000, hora: "09:52", por: "Rita Paulo", visto: false, visto_por: null },
  { id: "p2", tipo: "seguro_acima", mensagem: "Seguro de Ana Domingos a 90% (a ENSA cobre habitualmente 80%).", valor: 2500, hora: "10:40", por: "Marta Gerente", visto: true, visto_por: "Marta Gerente" },
  { id: "p3", tipo: "cancelada_depois_de_chegar", mensagem: "Carlos Neto cancelado depois de chegar (Consulta de clínica geral). Motivo: desistiu, tinha pressa.", valor: null, hora: "11:05", por: "Rita Paulo", visto: false, visto_por: null },
  { id: "p4", tipo: "sem_internet", mensagem: "Factura BOSS-CT1-26/4 sem internet: «Consulta de pediatria» saiu por 8 000 Kz e no BOSS custa 12 000 Kz.", valor: 8000, hora: "11:30", por: "Rita Paulo", visto: false, visto_por: null },
];
const FECHO_SAUDE = () => ({ dia: HOJE, marcacoes: 14, atendidas: 9, faltas: 1, canceladas: 2, espera_media_min: 18, facturas: 8, recebido: 186000, por_forma: { numerario: 96000, multicaixa: 90000 }, seguro: 42000, pacotes_vendidos: 1, sessoes_de_pacote: 2, sem_cobranca: 1,
  por_pagar: { quantas: 1, valor: 12000 }, sessoes_por_fazer: 3, por_profissional: [{ user_id: "a", nome: "Dr. Mateus André", atendidas: 6, valor: 120000 }, { user_id: "b", nome: "Dra. Paula Neto", atendidas: 3, valor: 66000 }],
  para_conferir: pc(PC_SAUDE),
  sem_cobranca_lista: [{ marcacao_id: "m1", pessoa: "Helena Bento", servico: "Consulta de clínica geral", valor: 15000, motivo: "Familiar da enfermeira", por: "Rita Paulo" }],
  canceladas_depois_de_chegar: [{ marcacao_id: "m3", pessoa: "Carlos Neto", servico: "Consulta de clínica geral", motivo: "Desistiu, tinha pressa", hora: "11:05" }],
  por_pagar_lista: [{ marcacao_id: "m4", pessoa: "Rui Tomás", servico: "Consulta de pediatria", profissional: "Dra. Paula Neto", valor: 12000 }] });

// ---------- Educação ----------
const ESCOLA = { id: "e5c01a00-0000-4000-8000-000000000001", nome: "Colégio Pequenos Génios", tipo: "colegio", largura_talao: 80, peso_continua: 40 };
const dia = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const EU_EDU = (papel) => ({ user_id: "d0000000-0000-4000-8000-000000000004", nome: papel === "direccao" ? "Diogo Director" : "Sara Secretária", company_id: "0c0c0c0c-0000-4000-8000-000000000001", empresa: "Colégio Pequenos Génios", gere_empresa: papel === "direccao", activo: true, modulo: "activo", ja_configurado: true, demonstracao: false, bloqueio: null, papel, escola: ESCOLA, ano: { id: "a1", nome: "2026/2027", inicio: dia(-60), fim: dia(200) }, casa: null, casas: [], sem_casa: false, escola_da_empresa: true });
const PC_EDU = [
  { id: "e1", tipo: "multa_perdoada", mensagem: "Multa de 2 500 Kz perdoada a João Manuel (propina de Dezembro).", valor: 2500, hora: "08:47", por: "Diogo Director", visto: false, visto_por: null },
  { id: "e2", tipo: "matricula_desconto", mensagem: "Desconto da matrícula de Teresa Lopes passou de 0% para 50%. Motivo: irmã no colégio.", valor: null, hora: "09:30", por: "Diogo Director", visto: true, visto_por: "Dora Dona" },
  { id: "e3", tipo: "sem_internet", mensagem: "Factura BOSS-CT1-26/7 sem internet: propina de Dezembro saiu por 20 000 Kz e devia ser 25 000 Kz; multa em falta (2 500 Kz).", valor: 20000, hora: "10:15", por: "Sara Secretária", visto: false, visto_por: null },
];
const FECHO_EDU = () => ({ dia: HOJE, ja_fechado: false, dinheiro: { numerario: 75000, multicaixa: 50000, transferencia: 0, recebido: 125000, pagamentos: 5, multas: 2500, bolsas_facturadas: 0 }, propinas_pagas: 4, matriculas_pagas: 1, novas_matriculas: 1,
  pagamentos: [{ id: "f1", tipo: "FR", numero: "FR 2026/112", cliente: null, total: 25000, multa: 0, bolsa: false, data: HOJE, hora: "08:45", aluno: { id: "a1", nome: "João Manuel", processo: 12 }, linhas: [], formas: [{ forma: "numerario", valor: 25000 }], public_token: null, por: "Sara Secretária" }],
  para_conferir: pc(PC_EDU) });

// ---------- Condomínio ----------
const EU_CONDO = { user_id: "a4000000-0000-4000-8000-000000000004", nome: "Gaspar Gestor", company_id: "c0000000-0000-4000-8000-000000000001", empresa: "Mutamba Gestão Predial", gere_empresa: true, activo: true, modulo: "activo", ja_configurado: true, demonstracao: false, bloqueio: null, papel: "gestor", administracao: { nome: "Mutamba Gestão Predial", tipo: "administracao", largura_talao: 80, dia_limite: 10, multa_percent: null } };
const PC_CONDO = [
  { id: "c1", tipo: "recibo_anulado", mensagem: "Recibo RQ 2026/41 (Fracção 3B, 30 000 Kz) anulado. Motivo: valor errado.", valor: 30000, hora: "09:10", por: "Ana Administrativa", visto: false, visto_por: null },
  { id: "c2", tipo: "multa_perdoada", mensagem: "Multa de 3 000 Kz dispensada na quota de Dezembro da Fracção 2A.", valor: 3000, hora: "10:02", por: "Ana Administrativa", visto: false, visto_por: null },
  { id: "c3", tipo: "fundo_saida", mensagem: "Saída de 150 000 Kz do fundo de reserva do Edifício Mutamba: reparação do elevador.", valor: 150000, hora: "11:20", por: "Gaspar Gestor", visto: true, visto_por: "Gaspar Gestor" },
];
const FECHO_CONDO = () => ({ dia: HOJE, ja_fechado: false, dinheiro: { recebido: 90000, quotas: 60000, rendas: 30000, multas: 0, recibos: 3, anulados: 1, numerario: 60000, multicaixa: 30000, transferencia: 0 }, quotas_pagas: 2, rendas_pagas: 1,
  recebimentos: [{ id: "r1", tipo: "RQ", numero: "RQ 2026/42", data: new Date().toISOString(), hora: "09:20", nome: "Paulo Sebastião", por: "Ana Administrativa", total: 30000, multa: 0, estado: "valido", formas: [{ forma: "numerario", valor: 30000 }], linhas: [], edificio: { id: "e1", nome: "Edifício Mutamba" }, public_token: null },
    { id: "r0", tipo: "RQ", numero: "RQ 2026/41", data: new Date().toISOString(), hora: "09:05", nome: "Paulo Sebastião", por: "Ana Administrativa", total: 30000, multa: 0, estado: "anulado", formas: [{ forma: "numerario", valor: 30000 }], linhas: [], edificio: { id: "e1", nome: "Edifício Mutamba" }, public_token: null }],
  para_conferir: pc(PC_CONDO),
  despesas_pagas: [{ id: "d1", fornecedor: "Elevadores Kianda", descricao: "Reparação do elevador", valor: 150000, forma: "transferencia", edificio: "Edifício Mutamba", lancou: "Ana Administrativa", pagou: "Gaspar Gestor", comprovativo: true },
    { id: "d2", fornecedor: "Limpezas Sol", descricao: "Limpeza de Dezembro", valor: 45000, forma: "numerario", edificio: "Edifício Mutamba", lancou: "Gaspar Gestor", pagou: "Ana Administrativa", comprovativo: false }] });

const APPS = {
  saude: { porta: 3200, chave: "boss-saude", rota: "/caixa?t=fecho", eu: () => EU_SAUDE, rpc: { fecho_do_dia: FECHO_SAUDE, seguros_por_cobrar: () => [], por_receber: () => [], contas_do_dia: () => [] } },
  educacao: { porta: 3201, chave: "boss-educacao", rota: "/fecho", eu: (p) => EU_EDU(p), rpc: { fecho: FECHO_EDU, fechos: () => [], conferido: () => pc(PC_EDU) } },
  condominio: { porta: 3202, chave: "boss-condominio", rota: "/fecho", eu: () => EU_CONDO, rpc: { fecho: FECHO_CONDO, fechos: () => [{ dia: dia(-1), recebido: 120000, nota: "Numerário entregue.", por: "Ana Administrativa", fechado_em: new Date(Date.now() - 86400000).toISOString() }], conferido: () => pc(PC_CONDO) } },
};

async function captura(browser, nome, { largura = 390, escuro = false, papel = "direccao", clicar = false } = {}) {
  const app = APPS[nome];
  const eu = app.eu(papel);
  conferidos.clear();
  const ctx = await browser.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, deviceScaleFactor: 2, colorScheme: escuro ? "dark" : "light", locale: "pt-AO", timezoneId: "Africa/Luanda" });
  const user = { id: eu.user_id, aud: "authenticated", role: "authenticated", email: `t@${nome}.teste`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const sessao = { access_token: jwt(user.id), refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await ctx.addInitScript(([k, s, escuro]) => { localStorage.setItem(k, s); if (escuro) localStorage.setItem("boss-tema", "escuro"); }, [app.chave, JSON.stringify(sessao), escuro]);
  const desconhecidas = new Set();
  await ctx.route(`${SB}/**`, async (route) => {
    const url = new URL(route.request().url());
    const json = (d) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(d), headers: { "access-control-allow-origin": "*" } });
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/auth/v1/")) return json(sessao);
    if (url.pathname.startsWith("/realtime/")) return route.abort();
    const m = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (!m) return json([]);
    if (m[1] === "eu") return json(eu);
    if (m[1] === "conferido") { const id = JSON.parse(route.request().postData() || "{}").p_id; conferidos.add(id); }
    const f = app.rpc[m[1]];
    if (m[1] === "conferido" && nome === "saude") return json([]);
    if (!f) { desconhecidas.add(m[1]); return json(null); }
    return json(f());
  });
  const page = await ctx.newPage();
  const erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(`http://localhost:${app.porta}${app.rota}`, { waitUntil: "networkidle", timeout: 120000 });
  await page.getByText("Para conferir").first().waitFor({ timeout: 60000 });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(800);
  const tag = `${nome}-${papel}-${largura < 600 ? "telemovel" : "computador"}${escuro ? "-escuro" : ""}`;
  if (clicar) {
    await page.getByRole("button", { name: /Conferido/ }).first().click();
    await page.waitForTimeout(1200);
  }
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
  await page.screenshot({ path: `${PASTA}/${tag}${clicar ? "-depois-de-conferir" : ""}.png`, fullPage: true });
  const botoes = await page.getByRole("button", { name: /Conferido/ }).count();
  console.log(tag, clicar ? "(depois de conferir)" : "", "botões Conferido:", botoes, "desconhecidas:", [...desconhecidas].join(","), erros.length ? "ERROS: " + erros.join(" | ") : "");
  await ctx.close();
}

const browser = await chromium.launch();
for (const [nome, opts] of [
  ["saude", { papel: "gerente" }], ["saude", { papel: "gerente", largura: 1280 }], ["saude", { papel: "gerente", escuro: true }], ["saude", { papel: "gerente", clicar: true }],
  ["educacao", { papel: "direccao" }], ["educacao", { papel: "direccao", largura: 1280 }], ["educacao", { papel: "secretaria" }], ["educacao", { papel: "direccao", clicar: true }], ["educacao", { papel: "direccao", escuro: true }],
  ["condominio", { papel: "gestor" }], ["condominio", { papel: "gestor", largura: 1280 }], ["condominio", { papel: "gestor", clicar: true }], ["condominio", { papel: "gestor", escuro: true }],
]) {
  try { await captura(browser, nome, opts); } catch (e) { console.log("FALHA", nome, JSON.stringify(opts), e.message.split("\n")[0]); }
}
await browser.close();
