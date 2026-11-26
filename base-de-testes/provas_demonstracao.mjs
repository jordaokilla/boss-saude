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

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
