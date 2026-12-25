// Prova no navegador da Factura-Recibo emitida sem internet (lib/contingencia.ts), com a base simulada.
// Uso: npm run build && npx next start -p 3200; depois: node base-de-testes/contingencia/provas_navegador.mjs <pasta-capturas>
// Não toca em nenhuma base: o navegador recebe as respostas daqui.
import { chromium } from "playwright";
import { createHash } from "node:crypto";
const BASE = "http://localhost:3200", SB = "https://zryznrmlesjlgufqykye.supabase.co";
const PASTA = process.argv[2] ?? "/tmp/provas-saude-contingencia";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());
const ANO = Number(HOJE.slice(0, 4));
let passou = 0, falhou = 0;
const ok = (c, nome, extra = "") => { c ? passou++ : falhou++; console.log(`${c ? "✓" : "✗"} ${nome}${c ? "" : "  → " + extra}`); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const jwt = (sub) => { const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"); return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.x`; };

const CASA = { nome: "Clínica Vida", tipo: "ambas", largura_talao: 80, funcoes: { ia: true, pacotes: true, seguros: true, triagem: true, produtos: true, receitas: true, avaliacao: true, comissoes: true, fotografias: true } };
const EMP = "d1173615-3b68-4ef6-9836-b377d1f93712";
const EU = { casa: CASA, nome: "Rita Paulo", papel: "recepcao", activo: true, atende: false, modulo: "activo", empresa: "Clínica Vida (Demonstração de teste)", user_id: "7c09e0a8-344c-454b-9626-11bfb1377caa", bloqueio: null, company_id: EMP, demonstracao: true, gere_empresa: false, ja_configurado: true };
const ANA = { id: "10000000-0000-4000-8000-000000000002", nome: "Ana Domingos", processo: 2 };
const RUI = { id: "10000000-0000-4000-8000-000000000003", nome: "Rui Tomás", processo: 3 };
const SERIE = { id: "5e000000-0000-4000-8000-000000000001", ano: ANO, series_code: `BOSS-CT1-${String(ANO).slice(2)}`, agt_series_code: "AGT123", ultimo_numero: 4, ultimo_hash: "abc" };
const CONSUMIDOR = { id: "c0000000-0000-4000-8000-000000000001", name: "Consumidor final", nif: "999999999" };
const linha = (marcacao_id, pessoa_id, hora, servico, preco, taxa, estado = "concluida", isencao = null) =>
  ({ marcacao_id, pessoa_id, dia: HOJE, hora, estado, servico, profissional: "Dr. Mateus André", produto: `p-${marcacao_id}`, preco, taxa, isencao });
const PREPARAR = {
  ligada: true, motivo: null, limite_dias: 60, aviso_horas: 48, series: [SERIE], cliente: CONSUMIDOR,
  company: { name: "Clínica Vida, Lda", nif: "5417037921", address: "Rua Direita, Luanda" }, settings: {}, regime_sem_iva: null, dia: HOJE,
  linhas: [
    linha("00000000-0000-4000-8000-000000000002", ANA.id, "10:15", "Consulta de clínica geral", 10000, 14),
    linha("00000000-0000-4000-8000-000000000012", ANA.id, "10:40", "Electrocardiograma", 5000, 0, "concluida", "M00"),
    linha("00000000-0000-4000-8000-000000000003", RUI.id, "10:30", "Consulta de pediatria", 8000, 14, "espera"),
  ],
  pessoas: {
    [ANA.id]: { ...ANA, cliente: null, seguro: { seguradora_id: "s1", nome: "ENSA Seguros", numero: "ENSA-778", cobertura: 80 } },
    [RUI.id]: { ...RUI, cliente: null, seguro: null },
  },
  clientes: [{ id: "c0000000-0000-4000-8000-000000000009", nome: "Sonangol, E.P.", nif: "5000000141" }],
};

async function contexto(browser, { escuro = false, largura = 390 } = {}) {
  const estado = { semRede: false, desconhecidas: new Set(), pagas: [], periodos: 0, agt: 0 };
  const ctx = await browser.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, deviceScaleFactor: 2, colorScheme: escuro ? "dark" : "light", locale: "pt-AO", timezoneId: "Africa/Luanda" });
  const user = { id: EU.user_id, aud: "authenticated", role: "authenticated", email: "recepcao@saude.teste", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const sessao = { access_token: jwt(user.id), refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await ctx.addInitScript(([s, escuro]) => {
    if (!localStorage.getItem("boss-saude")) localStorage.setItem("boss-saude", s);
    if (escuro) localStorage.setItem("boss-tema", "escuro");
    window.print = () => {};
    navigator.share = undefined;
  }, [JSON.stringify(sessao), escuro]);
  await ctx.route(`${SB}/**`, async (route) => {
    if (estado.semRede) return route.abort("internetdisconnected");
    const url = new URL(route.request().url());
    const json = (d, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(d), headers: { "access-control-allow-origin": "*" } });
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (url.pathname === "/auth/v1/health") return json({ name: "GoTrue" });
    if (url.pathname === "/auth/v1/user") return json(user);
    if (url.pathname.startsWith("/auth/v1/")) return json(sessao);
    if (url.pathname.startsWith("/realtime/")) return route.abort();
    if (url.pathname === "/functions/v1/contingencia-serie") return json({ ok: true, ligada: true, preparar: PREPARAR });
    if (url.pathname.startsWith("/functions/v1/")) { estado.agt++; return json({ ok: true }); }
    const m = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (!m) return json(null);
    const corpo = JSON.parse(route.request().postData() ?? "{}");
    switch (m[1]) {
      case "eu": return json(EU);
      case "agenda": return json({ dia: HOJE, marcacoes: [] });
      case "fila": return json({ dia: HOJE, triagem: [], espera: [], em_atendimento: [], por_chegar: 0, concluidas: 0 });
      case "profissionais": return json([]);
      case "lembretes": return json({ dia: HOJE, casa_whatsapp: null, demonstracao: true, itens: [] });
      case "copia_sem_rede": return json({ message: "Sem permissão para esta operação." }, 400);
      case "por_receber": return json([]);
      case "contas_do_dia": return json([]);
      case "pagar_contingencia": {
        estado.pagas.push(corpo);
        return json({ estado: "feito", mensagem: null, conta_id: "c1", invoice_id: `inv-${corpo.p_numero}`, numero: corpo.p_numero, total: corpo.p_total, repetida: false });
      }
      case "contingencia_periodo": estado.periodos++; return json(null);
      default: estado.desconhecidas.add(m[1]); return json(null);
    }
  });
  const offline = async (sim) => { estado.semRede = sim; await ctx.setOffline(sim); };
  return { ctx, estado, offline };
}

async function swPronto(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  for (let i = 0; i < 60; i++) {
    const c = await page.evaluate(async () => { let t = 0; for (const k of await caches.keys()) t += (await (await caches.open(k)).keys()).length; return t; });
    if (c >= 8) return c;
    await espera(250);
  }
  return 0;
}
const loja = (page, nome) => page.evaluate((nome) => new Promise((ok) => {
  const r = indexedDB.open("boss-sem-rede");
  r.onsuccess = () => { const q = r.result.transaction(nome).objectStore(nome).getAll(); q.onsuccess = () => ok(q.result); };
  r.onerror = () => ok([]);
}), nome);
const chaves = (page) => page.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open("boss-sem-rede");
  r.onsuccess = () => { const q = r.result.transaction("copias").objectStore("copias").getAllKeys(); q.onsuccess = () => ok(q.result.map(String)); };
  r.onerror = () => ok([]);
}));
const foto = (page, nome, inteira = false) => page.screenshot({ path: `${PASTA}/${nome}.png`, fullPage: inteira });

const browser = await chromium.launch();
try {
  for (const [rotulo, largura, escuro] of [["tel", 390, false], ["pc", 1280, false], ["tel-escuro", 390, true]]) {
    const R = await contexto(browser, { largura, escuro });
    const p = await R.ctx.newPage();
    const erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(`${BASE}/caixa`);
    await p.getByText("Não há nada por receber").waitFor({ timeout: 20000 });
    await swPronto(p);
    // A série e a cópia das contas chegam em segundo plano.
    for (let i = 0; i < 40 && !(await loja(p, "fila")).some((x) => x?.series); i++) await espera(250);
    const fila0 = JSON.stringify(await loja(p, "fila"));
    const copias0 = JSON.stringify(await loja(p, "copias"));
    if (rotulo === "tel") {
      ok(fila0.includes(SERIE.series_code), "com internet, o aparelho guardou a série de contingência");
      ok(!copias0.includes("Ana Domingos") && !fila0.includes("Ana Domingos"), "as contas por receber ficam cifradas (sem nomes em claro)");
    }

    await R.offline(true);
    await p.reload();
    await p.getByText("Ana Domingos").first().waitFor({ timeout: 20000 });
    if (rotulo === "tel") ok((await p.getByText(/a mostrar a cópia das/).count()) > 0, "sem internet, a caixa mostra o que há por receber, da cópia");
    await foto(p, `caixa-sem-internet-${rotulo}`, true);

    await p.getByRole("link", { name: "Abrir a conta" }).first().click();
    await p.getByRole("heading", { name: /Conta de Ana Domingos/ }).waitFor({ timeout: 20000 });
    // Com seguro de 80%: 10 000 → a pessoa paga 2 000 + 14% = 2 280; ECG isento 5 000 → 1 000. Total 3 280.
    await p.getByText(/Receber 3\D?280/).first().waitFor({ timeout: 5000 }).catch(() => {});
    const txt = (await p.textContent("main")) ?? (await p.textContent("body"));
    if (rotulo === "tel") ok(/A pagar agora3\D?280/.test(txt ?? ""), "a conta sem internet faz a parte do seguro como a base", (txt ?? "").slice(0, 300));
    await p.getByRole("button", { name: "Mudar", exact: true }).click();
    await p.fill("#csc-nif", "123");
    await p.getByRole("button", { name: "Usar este cliente" }).click();
    if (rotulo === "tel") ok((await p.getByText(/O NIF não parece válido/).count()) > 0, "um NIF que a base recusaria não se aceita sem internet");
    await p.fill("#csc-nif", "004567890LA042");
    await foto(p, `cliente-sem-internet-${rotulo}`);
    await p.getByRole("button", { name: "Usar este cliente" }).click();
    await p.getByText(/NIF 004567890LA042/).waitFor({ timeout: 5000 });
    await p.getByText("Numerário", { exact: true }).click();
    await p.evaluate(() => document.activeElement?.blur());
    await p.getByRole("button", { name: /^Receber/ }).waitFor();
    if (rotulo === "tel") ok(await p.getByRole("button", { name: /^Receber/ }).isEnabled(), "com tudo escolhido, «Receber» fica ligado");
    await espera(300);
    await foto(p, `conta-sem-internet-${rotulo}`, true);
    await p.getByRole("button", { name: /^Receber/ }).click();
    await p.getByRole("heading", { name: "Recebido sem internet" }).waitFor({ timeout: 15000 });
    const num = `FR ${SERIE.series_code}/5`;
    if (rotulo === "tel") {
      ok((await p.getByText(num).count()) > 0, "a Factura-Recibo sai com o número seguinte da série do aparelho");
      ok((await p.getByText(/Emitido em contingência, pendente de autorização/).count()) > 0, "o ecrã mostra a menção de contingência");
    }
    await foto(p, `recebido-sem-internet-${rotulo}`, true);
    const registos = (await loja(p, "fila")).filter((x) => x?.full_number);
    const reg = registos[0];
    if (rotulo === "tel") ok((await chaves(p)).some((k) => k.includes("|cofre-envio:contingencia:")), "os dados da factura vão para o cofre do dia da pessoa");
    if (rotulo === "tel") {
      const esperado = createHash("sha256").update(`${HOJE};${num};3280.00;abc`).digest("hex");
      ok(reg?.hash === esperado, "o hash é o encadeado da base (data;número;total;anterior)", JSON.stringify(reg));
      const tudo = JSON.stringify(await loja(p, "fila")) + JSON.stringify(await loja(p, "copias"));
      ok(!tudo.includes("Ana Domingos") && !tudo.includes("004567890LA042"), "a factura fica cifrada no aparelho (sem nome nem NIF em claro)");
    }

    await p.goto(`${BASE}/caixa`);
    await p.getByText("Facturas emitidas sem internet neste aparelho").waitFor({ timeout: 20000 });
    if (rotulo === "tel") ok((await p.getByText("Ana Domingos").count()) === 0, "quem já pagou sai da lista por receber");
    await foto(p, `caixa-depois-${rotulo}`, true);

    await R.offline(false);
    for (let i = 0; i < 80 && R.estado.pagas.length === 0; i++) await espera(250);
    await espera(1000);
    if (rotulo === "tel") {
      const e = R.estado.pagas[0];
      ok(e?.p_numero === 5 && e.p_serie === SERIE.id && e.p_total === 3280 && e.p_pessoa === ANA.id, "com a ligação de volta, a factura segue para o BOSS", JSON.stringify(e));
      ok(e?.p_cobertura === 80 && e.p_cliente?.nif === "004567890LA042" && e.p_cliente?.pessoa === true && e.p_pagamentos?.[0]?.valor === 3280, "segue com o seguro, o cliente com NIF e o pagamento");
      ok(e?.p_linhas?.length === 2 && e.p_linhas.every((l) => l.marcacao), "segue com as duas linhas e as marcações");
      ok(R.estado.periodos === 1, "regista o período sem internet (o envio à AGT não corre contra a base de testes)", String(R.estado.periodos));
      const antes = await chaves(p);
      ok(!antes.some((k) => k.includes("cofre-envio:contingencia")), "depois de chegar, os dados da factura saem do aparelho");
      ok(R.estado.desconhecidas.size === 0, "nenhuma função desconhecida chamada", [...R.estado.desconhecidas].join(", "));
      ok(erros.length === 0, "sem erros na página", erros.join(" | "));
    }
    await R.ctx.close();
  }
} catch (e) {
  falhou++; console.log("✗ erro:", e.message);
} finally {
  await browser.close();
}
console.log(`\n${passou} passaram, ${falhou} falharam.`);
process.exit(falhou ? 1 : 0);
