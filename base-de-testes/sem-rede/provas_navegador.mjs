// Prova no navegador do modo sem internet do BOSS Saúde, com a base simulada (dados como os da Clínica Vida de teste).
// Uso: npm run build && npx next start -p 3200; depois: node base-de-testes/sem-rede/provas_navegador.mjs <pasta-capturas>
// Não toca em nenhuma base: o navegador recebe as respostas daqui.
import { chromium } from "playwright";
const BASE = "http://localhost:3200", SB = "https://zryznrmlesjlgufqykye.supabase.co";
const PASTA = process.argv[2] ?? "/tmp/provas-saude-sem-rede";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());
let passou = 0, falhou = 0;
const ok = (c, nome, extra = "") => { c ? passou++ : falhou++; console.log(`${c ? "✓" : "✗"} ${nome}${c ? "" : "  → " + extra}`); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const jwt = (sub) => { const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"); return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub, role: "authenticated", exp: 4102444800, aud: "authenticated" })}.x`; };

const CASA = { nome: "Clínica Vida", tipo: "ambas", largura_talao: 80, funcoes: { ia: true, pacotes: true, seguros: true, triagem: true, produtos: true, receitas: true, avaliacao: true, comissoes: true, fotografias: true } };
const PROF = { mateus: { nome: "Dr. Mateus André", user_id: "b8911b0c-f992-43c6-91e3-b70b38d4c0de" }, paula: { nome: "Dra. Paula Neto", user_id: "be684c79-2395-404c-823b-f0d7b93ae93b" }, carla: { nome: "Carla Jorge", user_id: "5d507046-a537-403a-9ec0-b92ae6f6a152" } };
const SERV = { geral: { id: "e4b0a99c-f4a4-4180-b01e-9ce7ab563d6b", area: "saude", nome: "Consulta de clínica geral", duracao_min: 30 }, pediatria: { id: "5e49cc67-a401-4e2a-b00e-5339ae52dfc0", area: "saude", nome: "Consulta de pediatria", duracao_min: 20 }, laser: { id: "92641a72-5e07-4631-b56f-ad8a71dde6e6", area: "estetica", nome: "Depilação a laser, pernas", duracao_min: 45 }, ecg: { id: "f2a5e802-6e0d-44ef-9f28-9f766abc6a59", area: "saude", nome: "Electrocardiograma", duracao_min: 15 } };
let n = 0;
function marc(inicio, fim, nome, serv, prof, estado, extra = {}) {
  n++;
  const chegou = ["chegou", "em_triagem", "espera", "em_atendimento", "concluida"].includes(estado);
  return { id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`, dia: HOJE, inicio, fim, estado, origem: "recepcao", prioridade: "normal", senha: chegou ? n : null,
    nota: "Trazer análises anteriores", chegou_em: chegou ? new Date(Date.now() - (20 + n) * 60000).toISOString() : null, chamado_em: null, iniciado_em: null, concluido_em: null,
    chave_vez: chegou ? `chave-secreta-${n}` : null, retorno_dias: null, pagamento: chegou ? "por_pagar" : null,
    pessoa: { id: `10000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`, processo: n, nome, telefone: `900 000 00${n % 10}`, nascimento: "1990-01-30", idade: 36, sexo: "f" },
    servico: serv, profissional: prof, sala: serv.area === "estetica" ? "Cabine 1" : "Gabinete 1", equipamento: null, ...extra };
}
const M = [
  marc("09:15", "09:45", "Helena Bento", SERV.geral, PROF.mateus, "concluida"),
  marc("10:15", "10:45", "Ana Domingos", SERV.geral, PROF.mateus, "espera", { espera_min: 38 }),
  marc("10:30", "10:50", "Rui Tomás", SERV.pediatria, PROF.paula, "espera", { prioridade: "urgente", espera_min: 25 }),
  marc("10:30", "11:15", "Joana Paixão", SERV.laser, PROF.carla, "espera", { espera_min: 22 }),
  marc("10:45", "11:15", "Carlos Neto", SERV.geral, PROF.mateus, "chegou", { espera_min: 4 }),
  marc("11:30", "12:15", "Sofia Mendes", SERV.laser, PROF.carla, "confirmada"),
  marc("12:00", "12:15", "Marta Cruz", SERV.ecg, PROF.paula, "marcada"),
];
const AGENDA = { dia: HOJE, marcacoes: M };
const FILA = { dia: HOJE, triagem: M.filter((m) => m.estado === "chegou"), espera: M.filter((m) => m.estado === "espera"), em_atendimento: [], por_chegar: 2, concluidas: 1 };
const PROFISSIONAIS = Object.values(PROF).map((p) => ({ ...p, especialidade: null }));
const EU = {
  recepcao: { casa: CASA, nome: "Rita Paulo", papel: "recepcao", activo: true, atende: false, modulo: "activo", empresa: "Clínica Vida (Demonstração de teste)", user_id: "7c09e0a8-344c-454b-9626-11bfb1377caa", bloqueio: null, company_id: "d1173615-3b68-4ef6-9836-b377d1f93712", demonstracao: true, gere_empresa: false, ja_configurado: true },
  enfermagem: { casa: CASA, nome: "Rosa Lima", papel: "enfermagem", activo: true, atende: false, modulo: "activo", empresa: "Clínica Vida (Demonstração de teste)", user_id: "ffe85016-a5d4-4afe-83f6-410f90ce00e8", bloqueio: null, company_id: "d1173615-3b68-4ef6-9836-b377d1f93712", demonstracao: true, gere_empresa: false, ja_configurado: true },
};

async function contexto(browser, papel, { escuro = false, largura = 390 } = {}) {
  const eu = EU[papel];
  const estado = { semRede: false, desconhecidas: new Set() };
  const ctx = await browser.newContext({ viewport: { width: largura, height: largura < 600 ? 844 : 900 }, deviceScaleFactor: 2, colorScheme: escuro ? "dark" : "light", locale: "pt-AO", timezoneId: "Africa/Luanda" });
  const user = { id: eu.user_id, aud: "authenticated", role: "authenticated", email: `${papel}@saude.teste`, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const sessao = { access_token: jwt(user.id), refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 365, expires_at: 4102444800, user };
  await ctx.addInitScript(([s, escuro]) => {
    if (!localStorage.getItem("boss-saude")) localStorage.setItem("boss-saude", s);
    if (escuro) localStorage.setItem("boss-tema", "escuro");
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
    const m = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/);
    if (!m) return json(null);
    switch (m[1]) {
      case "eu": return json(eu);
      case "agenda": return json(AGENDA);
      case "fila": return json(FILA);
      case "profissionais": return json(PROFISSIONAIS);
      case "lembretes": return json({ dia: HOJE, casa_whatsapp: null, demonstracao: true, itens: [] });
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
const copias = (page) => page.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open("boss-sem-rede");
  r.onsuccess = () => { const tx = r.result.transaction("copias"); const q = tx.objectStore("copias").getAll(); q.onsuccess = () => ok(JSON.stringify(q.result)); };
  r.onerror = () => ok("");
}));
const foto = (page, nome) => page.screenshot({ path: `${PASTA}/${nome}.png` });

const browser = await chromium.launch();
try {
  for (const [rotulo, largura, escuro] of [["tel", 390, false], ["pc", 1280, false], ["tel-escuro", 390, true]]) {
    // ── Recepção: a agenda de hoje ──
    const R = await contexto(browser, "recepcao", { largura, escuro });
    const p = await R.ctx.newPage();
    await p.goto(`${BASE}/agenda`);
    await p.getByText("Ana Domingos").first().waitFor({ timeout: 20000 });
    const nCache = await swPronto(p);
    if (rotulo === "tel") ok(nCache > 0, "o service worker guardou as páginas", String(nCache));
    await espera(500);
    const c = await copias(p);
    if (rotulo === "tel") {
      ok(c.includes("Ana Domingos"), "a agenda de hoje ficou copiada no aparelho");
      ok(!c.includes("900 000") && !c.includes("Trazer análises") && !c.includes("chave-secreta") && !c.includes("1990-01-30"), "a cópia não leva telefones, notas, chaves nem datas de nascimento");
    }
    await R.offline(true);
    await p.reload();
    await p.getByText("Ana Domingos").first().waitFor({ timeout: 20000 });
    await p.getByText("Sem internet", { exact: true }).waitFor({ timeout: 10000 });
    const aviso = await p.getByText(/a mostrar a cópia das/).count();
    const marcar = await p.getByRole("button", { name: "Marcar" }).isDisabled();
    if (rotulo === "tel") {
      ok(true, "sem internet, a agenda abre da cópia com a faixa «Sem internet»");
      ok(aviso > 0, "o aviso diz de quando é a cópia");
      ok(marcar, "sem internet, «Marcar» fica desligado");
    }
    await foto(p, `agenda-sem-internet-${rotulo}`);
    await R.offline(false);
    await p.reload();
    await p.getByText("Ana Domingos").first().waitFor({ timeout: 20000 });
    await espera(800);
    if (rotulo === "tel") ok((await p.getByText("Sem internet", { exact: true }).count()) === 0 && (await p.getByText(/a mostrar a cópia/).count()) === 0, "com a ligação de volta, a faixa e o aviso desaparecem");
    await R.ctx.close();

    // ── Enfermagem: a fila de hoje, a abrir já sem internet ──
    const E = await contexto(browser, "enfermagem", { largura, escuro });
    const q = await E.ctx.newPage();
    await q.goto(`${BASE}/fila`);
    await q.getByText("Carlos Neto").first().waitFor({ timeout: 20000 });
    await swPronto(q);
    await espera(500);
    await E.offline(true);
    const q2 = await E.ctx.newPage();
    await q.close();
    await q2.goto(`${BASE}/fila`);
    await q2.getByText("Carlos Neto").first().waitFor({ timeout: 20000 });
    if (rotulo === "tel") {
      ok((await q2.getByText(/a mostrar a cópia das/).count()) > 0, "a fila abre sem internet numa página nova, da cópia");
      await q2.goto(`${BASE}/agenda`);
      await q2.getByText("Ana Domingos").first().waitFor({ timeout: 20000 });
      ok(true, "sem internet, da fila para a agenda (cópia aquecida ao entrar)");
      await q2.goto(`${BASE}/fila`);
      await q2.getByText("Carlos Neto").first().waitFor({ timeout: 20000 });
    }
    await foto(q2, `fila-sem-internet-${rotulo}`);
    if (rotulo === "tel") {
      await q2.goto(`${BASE}/ficha?p=${M[1].pessoa.id}`);
      await espera(1500);
      const txt = await q2.textContent("body");
      ok(/precisa de internet|Sem ligação/i.test(txt ?? ""), "a ficha não abre sem internet (nada de saúde no aparelho)", (txt ?? "").slice(0, 200));
      await foto(q2, "ficha-sem-internet-tel");
      ok(E.estado.desconhecidas.size === 0 && R.estado.desconhecidas.size === 0, "nenhuma função desconhecida chamada", [...E.estado.desconhecidas, ...R.estado.desconhecidas].join(", "));
    }
    await E.ctx.close();
  }
} catch (e) {
  falhou++; console.log("✗ erro:", e.message);
} finally {
  await browser.close();
}
console.log(`\n${passou} passaram, ${falhou} falharam.`);
process.exit(falhou ? 1 : 0);
