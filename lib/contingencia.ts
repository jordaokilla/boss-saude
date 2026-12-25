"use client";
/**
 * Receber sem internet: a Factura-Recibo sai neste aparelho (contingência) e segue para o BOSS e para a AGT quando a
 * ligação voltar. Pedido do Jordão (25/12/2026), a mesma regra do BOSS Loja e do Restaurante: DP 71/25, art. 18.º
 * (emissão offline no software validado, com a menção «Emitido em contingência, pendente de autorização», e submissão
 * posterior) e art. 17.º, n.º 5 (60 dias sem contacto = a emissão pára).
 *
 *  - A série é do APARELHO (`aparelho()` de lib/semRede.ts), não da pessoa: dois aparelhos nunca repetem números.
 *    Com internet, `prepararContingencia` pede ao BOSS (função contingencia-serie → saude.contingencia_preparar) a
 *    série já registada na AGT, o último número e hash, e as contas por receber.
 *  - As contas por receber (nomes e serviços: dados de saúde) ficam no cofre da pessoa, cifradas e só do dia, como as
 *    outras cópias (decisão do Jordão de 22/12/2026, lib/cofre.ts).
 *  - Sem internet, `emitirSemInternet` dá o número seguinte, faz as contas como saude.pagar (lib/contingenciaContas.ts),
 *    calcula o hash encadeado (data;número;total;anterior, SHA-256, como public.generate_invoice_hash) e guarda a
 *    factura ANTES de o contador avançar e de imprimir. Os dados da factura (pessoa, serviços, cliente) vão para o
 *    cofre como os outros envios (Jordão, 25/12/2026: «Só do dia, como o resto»): cifrados com a chave do dia e da
 *    pessoa, ficam depois da meia-noite até seguirem, mas apagam-se ao sair da conta. Em claro fica só o número, o
 *    total e o hash (para a série não se repetir). Uma factura cujos dados se apagaram antes de seguir fica
 *    «recusada» e a série do aparelho pára: por isso sair da conta com facturas por enviar pede confirmação.
 *  - Quando a ligação volta, `enviarContingencia` envia-as por ordem (saude.pagar_contingencia), pede o envio à AGT e
 *    regista o período sem internet (saude.contingencia_periodo). Uma recusa pára a série; essa factura volta a ir em
 *    cada envio (já está impressa e tem de entrar com o mesmo número).
 */
import { supabase } from "./supabase";
import { eFalhaDeRede, enviarParaAgt, mensagem } from "./api";
import { apagarEnvio, cofreDisponivel, guardarCifrado, guardarEnvio, lerCifrado, lerEnvio } from "./cofre";
import { ambitoActual } from "./sem-rede/copias";
import { apagar, escrever, ler, todos } from "./sem-rede/armazem";
import { estaLigado, marcarLigado, marcarSemRede, ouvirLigacao } from "./sem-rede/ligacao";
import { hojeLuanda, linhasDaFactura, textoDoHash, totaisDe, type LinhaDaFactura, type LinhaPorPagar } from "./contingenciaContas";
import { comQr } from "./imprimirTalao";
import { aparelho } from "./semRede";
import type { ReceiptData } from "./boss/invoiceReceipt";
import type { Cliente, Eu, Pagamento, Seguro } from "./tipos";

export const MENCAO = "Emitido em contingência, pendente de autorização.";
const DIA = 24 * 60 * 60 * 1000;

/** sem_agt: série de uma empresa sem a AGT configurada (sem NIF ou sem chave activa): não se regista na AGT e o talão não
 *  leva a menção de contingência; no BOSS a factura fica como as outras dessa empresa (appbossao 20270640). */
interface Serie { id: string; ano: number; series_code: string; agt_series_code: string | null; sem_agt?: boolean; proximo: number; ultimoHash: string }

interface Estado {
  ligada: boolean;
  motivo: string | null;
  ultimoContacto: number;
  limiteDias: number;
  avisoHoras: number;
  series: Serie[];
  cliente: { id: string; name: string; nif: string | null } | null;
  company: ReceiptData["company"];
  settings: ReceiptData["settings"];
  regimeSemIva: string | null;
  /** O período sem internet em curso (art. 18.º, n.º 4): desde a primeira factura emitida sem ligação. */
  periodo: { inicio: string; primeira: string; facturas: number } | null;
}

/** Uma pessoa como a cópia a guarda: nome, processo, o cliente da factura e o seguro. */
export interface PessoaDaCopia { id: string; nome: string; processo: number; cliente: Cliente | null; seguro: Seguro | null }

interface CopiaContas {
  dia: string;
  linhas: LinhaPorPagar[];
  pessoas: Record<string, PessoaDaCopia>;
  clientes: Cliente[];
}

/**
 * O cliente da factura emitida sem internet: um cliente do BOSS (`id`), ou um nome e NIF escritos aqui (criado no BOSS
 * ao enviar, ou encontrado pelo NIF). `pessoa`: é o NIF da própria pessoa (fica ligado a ela, como «Usar o NIF desta
 * pessoa» com internet).
 */
export interface ClienteDaFactura { id: string | null; nome: string; nif: string | null; pessoa?: boolean }

export type EstadoFactura = "por_enviar" | "feito" | "aviso" | "recusado";

/** O que fica em claro de cada factura (para numerar e mostrar o estado): nada de pessoas nem de saúde. */
export interface RegistoFactura {
  chave: string;
  serie: string;
  numero: number;
  full_number: string;
  agt_series_code: string | null;
  /** Série sem AGT: o talão saiu sem a menção de contingência. */
  sem_agt?: boolean;
  data: string;
  feita_em: string;
  total: number;
  hash: string;
  estado: EstadoFactura;
  mensagem?: string | null;
  conta_id?: string | null;
  invoice_id?: string | null;
  enviada_em?: string | null;
  periodo: { inicio: string; primeira: string; facturas: number };
  /** A referência dos dados da factura no cofre da pessoa (cifrados, do dia). Nula depois de o BOSS a receber. */
  cifrado: string | null;
}

/** O que vai cifrado: a pessoa, as linhas, o cliente e os pagamentos. */
export interface DadosFactura {
  pessoa: { id: string; nome: string; processo: number };
  linhas: LinhaDaFactura[];
  subtotal: number;
  iva: number;
  cheio: number;
  cobertura: number;
  seguro: string | null;
  cliente: ClienteDaFactura | null;
  /** O cliente impresso no talão (o escolhido, o da pessoa ou «Consumidor final»). */
  impresso: { name: string; nif: string | null } | null;
  pagamentos: Pagamento[];
  emitida_por: string;
}

// ------------------------------------------------------------------ onde fica cada coisa

const base = (empresa: string, ap: string) => `contingencia:saude:${empresa}:${ap}`;
const chaveEstado = (empresa: string, ap: string) => `${base(empresa, ap)}#estado`;
const prefixoFacturas = (empresa: string, ap: string) => `${base(empresa, ap)}|`;
const COPIA = "contingencia:contas";

/** Quem recebe: a recepção e quem gere, numa empresa com o módulo, num aparelho com número. */
function contexto(eu: Eu): { empresa: string; ap: string } | null {
  const ap = aparelho();
  if (!eu.company_id || !ap || !/^[0-9a-f-]{36}$/.test(ap) || (eu.papel !== "recepcao" && eu.papel !== "gerente")) return null;
  return { empresa: eu.company_id, ap };
}

async function lerEstado(empresa: string, ap: string): Promise<Estado | null> {
  return ler<Estado>("fila", chaveEstado(empresa, ap));
}

/** As facturas sem internet deste aparelho e desta empresa, por série e número. */
export async function facturasDoAparelho(eu: Eu): Promise<RegistoFactura[]> {
  const c = contexto(eu);
  if (!c) return [];
  return (await todos<RegistoFactura>("fila", prefixoFacturas(c.empresa, c.ap))).map((x) => x.valor)
    .sort((a, b) => a.serie.localeCompare(b.serie) || a.numero - b.numero);
}

// Os ecrãs (a caixa, a faixa) ouvem a lista para mostrar o que falta enviar.
type Ouvinte = (lista: RegistoFactura[]) => void;
const ouvintes = new Set<Ouvinte>();
let euActual: Eu | null = null;
async function avisar() {
  if (!euActual) return;
  const lista = await facturasDoAparelho(euActual);
  for (const o of ouvintes) o(lista);
}
export function ouvirContingencia(eu: Eu, o: Ouvinte): () => void {
  euActual = eu;
  ouvintes.add(o);
  void avisar();
  instalar();
  return () => { ouvintes.delete(o); };
}

// ------------------------------------------------------------------ preparar (com internet)

interface RespostaPreparar {
  ligada: boolean;
  motivo?: string | null;
  limite_dias?: number;
  aviso_horas?: number;
  series?: { id: string; ano: number; series_code: string; agt_series_code: string | null; sem_agt?: boolean; ultimo_numero: number; ultimo_hash: string | null }[];
  cliente?: Estado["cliente"];
  company?: Estado["company"];
  settings?: Estado["settings"];
  regime_sem_iva?: string | null;
  dia?: string;
  linhas?: LinhaPorPagar[];
  pessoas?: Record<string, PessoaDaCopia>;
  clientes?: Cliente[];
}

let aPreparar: Promise<void> | null = null;
let ultimaPreparacao = 0;

/**
 * Com internet (de 5 em 5 minutos, no máximo, ou já com `forcar`): primeiro envia o que está por enviar, depois pede a
 * série deste aparelho, o último número e hash e as contas por receber.
 */
export function prepararContingencia(eu: Eu, forcar = false): Promise<void> {
  const c = contexto(eu);
  euActual = eu;
  instalar();
  if (!c || !estaLigado() || !cofreDisponivel()) return Promise.resolve();
  if (aPreparar) return aPreparar;
  if (!forcar && Date.now() - ultimaPreparacao < 5 * 60 * 1000) return Promise.resolve();
  aPreparar = (async () => {
    try {
      await enviarContingencia(eu);
      const { data, error } = await supabase().functions.invoke("contingencia-serie", { body: { aplicacao: "saude", aparelho: c.ap } });
      if (error) throw error;
      const resposta = data as { preparar?: RespostaPreparar | null; error?: string | null } | null;
      ultimaPreparacao = Date.now();
      const r: RespostaPreparar = resposta?.preparar ?? { ligada: false, motivo: resposta?.error ?? null };
      await emFila(async () => {
        const antes = await lerEstado(c.empresa, c.ap);
        const locais = await facturasDoAparelho(eu);
        const series: Serie[] = (r.series ?? []).map((s) => {
          const local = antes?.series.find((x) => x.id === s.id);
          // Com facturas desta série por enviar, o aparelho sabe mais do que o BOSS: fica o número e o hash dele.
          const pendente = locais.some((f) => f.serie === s.id && (f.estado === "por_enviar" || f.estado === "recusado"));
          if (local && pendente) return { ...local, agt_series_code: s.agt_series_code, sem_agt: !!s.sem_agt };
          return { id: s.id, ano: s.ano, series_code: s.series_code, agt_series_code: s.agt_series_code, sem_agt: !!s.sem_agt, proximo: s.ultimo_numero + 1, ultimoHash: s.ultimo_hash ?? "0" };
        });
        const pendentes = locais.some((f) => f.estado === "por_enviar" || f.estado === "recusado");
        const estado: Estado = {
          ligada: !!r.ligada, motivo: r.motivo ?? resposta?.error ?? null, ultimoContacto: Date.now(),
          limiteDias: r.limite_dias ?? 60, avisoHoras: r.aviso_horas ?? 48, series, cliente: r.cliente ?? null,
          company: r.company ?? null, settings: r.settings ?? null, regimeSemIva: r.regime_sem_iva ?? null,
          periodo: pendentes ? antes?.periodo ?? null : null,
        };
        await escrever("fila", chaveEstado(c.empresa, c.ap), estado);
      });
      if (r.ligada && r.dia) {
        await guardarCifrado(COPIA, { dia: r.dia, linhas: r.linhas ?? [], pessoas: r.pessoas ?? {}, clientes: r.clientes ?? [] } satisfies CopiaContas);
      }
      avisarProntidao();
      try { await navigator.storage?.persist?.(); } catch { /* o navegador decide */ }
    } catch (err) {
      if (eFalhaDeRede(err)) marcarSemRede();
    } finally {
      aPreparar = null;
    }
  })();
  return aPreparar;
}

// ------------------------------------------------------------------ pode emitir?

/** Porque é que a série ainda não está registada na AGT, e o que fazer (sem NIF e sem chave resolvem-se no BOSS). */
function motivoDaAgt(motivo: string | null): string {
  const m = motivo ?? "";
  if (/NIF/i.test(m)) return "A empresa ainda não tem NIF no BOSS. O dono ou o gestor põe-no em Configurações › Empresa (app.boss.ao); depois, abra esta aplicação outra vez com internet.";
  if (/factura[çc][aã]o electr[oó]nica|chave/i.test(m)) return "A empresa ainda não está ligada à AGT: falta importar a chave do emissor em Configurações › Empresa (app.boss.ao). Depois, abra esta aplicação outra vez com internet.";
  return `A AGT ainda não registou a série deste aparelho${m ? ` (${m.replace(/\.$/, "")})` : ""}. O BOSS tenta outra vez sozinho enquanto houver internet; se o aviso não sair em meia hora, avise o apoio do BOSS.`;
}

export interface Prontidao { pode: boolean; motivo: string | null; avisar: string | null }

const ouvintesProntidao = new Set<() => void>();
function avisarProntidao() { ouvintesProntidao.forEach((f) => f()); }
export function ouvirProntidao(f: () => void): () => void { ouvintesProntidao.add(f); return () => { ouvintesProntidao.delete(f); }; }

/** Este aparelho pode emitir a Factura-Recibo sem internet agora? Se não, porquê (para o ecrã mostrar). */
export async function prontidao(eu: Eu): Promise<Prontidao> {
  const c = contexto(eu);
  if (!c) return { pode: false, motivo: "Só a recepção e quem gere recebem.", avisar: null };
  if (!cofreDisponivel()) return { pode: false, motivo: "Este navegador não consegue guardar facturas cifradas. Espere pela ligação para receber.", avisar: null };
  const e = await lerEstado(c.empresa, c.ap);
  if (!e) return { pode: false, motivo: "Este aparelho ainda não está preparado para receber sem internet. Abra a caixa com internet uma vez.", avisar: null };
  if (!e.ligada) return { pode: false, motivo: e.motivo ?? "As facturas sem internet estão desligadas nesta casa.", avisar: null };
  const ano = Number(hojeLuanda().slice(0, 4));
  const s = e.series.find((x) => x.ano === ano);
  if (!s) return { pode: false, motivo: "Este aparelho ainda não tem série para este ano. Abra a caixa com internet.", avisar: null };
  if (!s.agt_series_code && !s.sem_agt) return { pode: false, motivo: motivoDaAgt(e.motivo), avisar: null };
  if (!e.cliente) return { pode: false, motivo: "Falta o cliente «Consumidor final» no BOSS.", avisar: null };
  const sem = Date.now() - e.ultimoContacto;
  if (sem > e.limiteDias * DIA) return { pode: false, motivo: `Há mais de ${e.limiteDias} dias sem ligação ao BOSS. A lei obriga a parar a emissão até a ligação voltar.`, avisar: null };
  const recusada = (await facturasDoAparelho(eu)).find((f) => f.estado === "recusado");
  if (recusada) return { pode: false, motivo: `O BOSS recusou a factura ${recusada.full_number} emitida sem internet neste aparelho. Chame quem gere antes de emitir outra.`, avisar: null };
  const avisar = sem > e.avisoHoras * 60 * 60 * 1000 ? `Este aparelho está há ${Math.floor(sem / DIA) || 1} dia(s) sem ligação ao BOSS. Ao fim de ${e.limiteDias} dias deixa de emitir.` : null;
  return { pode: true, motivo: null, avisar };
}

// ------------------------------------------------------------------ as contas por receber (cópia do dia)

/** As marcações já recebidas neste aparelho sem internet (ainda por enviar, ou enviadas há pouco). */
async function marcacoesRecebidasAqui(eu: Eu): Promise<Set<string>> {
  const c = contexto(eu);
  const feitas = new Set<string>();
  if (!c) return feitas;
  for (const f of await facturasDoAparelho(eu)) {
    if (!f.cifrado) continue;
    const d = await lerEnvio<DadosFactura>(f.cifrado);
    for (const l of d?.linhas ?? []) feitas.add(l.marcacao);
  }
  return feitas;
}

async function lerCopia(eu: Eu): Promise<{ copia: CopiaContas; em: number } | null> {
  const r = await lerCifrado<CopiaContas>(COPIA);
  if (!r || r.dados.dia !== hojeLuanda()) return null;
  // Do que veio do BOSS, tira o que já se recebeu aqui sem internet.
  const feitas = await marcacoesRecebidasAqui(eu);
  return { copia: { ...r.dados, linhas: r.dados.linhas.filter((l) => !feitas.has(l.marcacao_id)) }, em: r.em };
}

export interface PorReceberSemInternet { pessoa: PessoaDaCopia; linhas: LinhaPorPagar[]; valor: number; desde: string; atendida: boolean }

/** O que há por receber, da cópia deste aparelho, por pessoa. Nulo = sem cópia de hoje. */
export async function porReceberSemInternet(eu: Eu): Promise<{ grupos: PorReceberSemInternet[]; em: number } | null> {
  const r = await lerCopia(eu);
  if (!r) return null;
  const grupos = new Map<string, PorReceberSemInternet>();
  for (const l of r.copia.linhas) {
    const pessoa = r.copia.pessoas[l.pessoa_id];
    if (!pessoa) continue;
    const g = grupos.get(l.pessoa_id) ?? { pessoa, linhas: [], valor: 0, desde: l.dia, atendida: false };
    g.linhas.push(l);
    g.valor = Math.round((g.valor + totaisDe(linhasDaFactura([l], 0)).total) * 100) / 100;
    if (l.dia < g.desde) g.desde = l.dia;
    if (l.estado === "concluida") g.atendida = true;
    grupos.set(l.pessoa_id, g);
  }
  return { grupos: [...grupos.values()], em: r.em };
}

/** A conta de uma pessoa, da cópia deste aparelho. Nulo = sem cópia de hoje ou pessoa sem nada na cópia. */
export async function contaSemInternet(eu: Eu, pessoa: string): Promise<{ pessoa: PessoaDaCopia; linhas: LinhaPorPagar[]; em: number; regimeSemIva: string | null; consumidor: Cliente | null } | null> {
  const r = await lerCopia(eu);
  const p = r?.copia.pessoas[pessoa];
  if (!r || !p) return null;
  const c = contexto(eu);
  const e = c ? await lerEstado(c.empresa, c.ap) : null;
  return {
    pessoa: p, linhas: r.copia.linhas.filter((l) => l.pessoa_id === pessoa), em: r.em, regimeSemIva: e?.regimeSemIva ?? null,
    consumidor: e?.cliente ? { id: e.cliente.id, nome: e.cliente.name, nif: e.cliente.nif } : null,
  };
}

/** Os clientes com NIF guardados neste aparelho (sem internet não se procura no BOSS). */
export async function procurarClientesGuardados(texto: string): Promise<Cliente[]> {
  const t = texto.trim().toLowerCase();
  if (t.length < 2) return [];
  const nif = t.replace(/[^0-9a-z]/g, "");
  const r = await lerCifrado<CopiaContas>(COPIA);
  return (r?.dados.clientes ?? [])
    .filter((c) => c.nome.toLowerCase().includes(t) || (!!nif && !!c.nif && c.nif.toLowerCase().replace(/[^0-9a-z]/g, "").startsWith(nif)))
    .slice(0, 20);
}

// ------------------------------------------------------------------ emitir (sem internet)

async function sha256(texto: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

let trinco: Promise<unknown> = Promise.resolve();
/** Uma emissão de cada vez (com várias abas abertas, o Web Locks do navegador, quando existe). */
function emFila<T>(f: () => Promise<T>): Promise<T> {
  const locks = (typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: { request: (n: string, cb: () => Promise<unknown>) => Promise<unknown> } }).locks : undefined);
  const correr = (): Promise<T> => (locks ? (locks.request("boss-saude-contingencia", f) as Promise<T>) : f());
  const p = trinco.then(correr, correr);
  trinco = p.catch(() => undefined);
  return p;
}

/**
 * Emite a Factura-Recibo neste aparelho, sem internet, e guarda-a cifrada antes de o contador avançar (uma factura
 * impressa nunca fica sem envio). Devolve o registo, para o ecrã e o talão.
 */
export function emitirSemInternet(args: {
  eu: Eu; pessoa: PessoaDaCopia; linhas: LinhaPorPagar[]; cobertura: number; cliente: ClienteDaFactura | null; pagamentos: Pagamento[];
}): Promise<{ registo: RegistoFactura; dados: DadosFactura }> {
  return emFila(async () => {
    const c = contexto(args.eu);
    if (!c) throw new Error("Só a recepção e quem gere recebem.");
    const p = await prontidao(args.eu);
    if (!p.pode) throw new Error(p.motivo ?? "Este aparelho não pode emitir facturas sem internet.");
    const e = (await lerEstado(c.empresa, c.ap))!;
    const agora = new Date();
    const data = hojeLuanda(agora);
    const serie = e.series.find((x) => x.ano === Number(data.slice(0, 4)))!;
    // Se o aparelho desligou depois de guardar a factura e antes do contador, a última guardada manda.
    const ultima = (await facturasDoAparelho(args.eu)).filter((x) => x.serie === serie.id).at(-1);
    if (ultima && ultima.numero >= serie.proximo) {
      serie.proximo = ultima.numero + 1;
      serie.ultimoHash = ultima.hash;
    }
    if (args.linhas.length === 0) throw new Error("Escolha pelo menos um serviço.");
    const seguro = args.cobertura > 0 ? args.pessoa.seguro : null;
    if (args.cobertura > 0 && !seguro) throw new Error("Esta pessoa não tem seguro registado.");
    const linhas = linhasDaFactura(args.linhas, args.cobertura, e.regimeSemIva);
    const { subtotal, iva, total, cheio } = totaisDe(linhas);
    if (!(total > 0)) throw new Error("Sem internet só se recebe com valor a pagar. O que fica todo para o seguro regista-se quando a ligação voltar.");
    const pagamentos = args.pagamentos.filter((x) => x.valor > 0);
    const pago = Math.round(pagamentos.reduce((s, x) => s + x.valor, 0) * 100);
    if (pagamentos.length === 0 || pago !== Math.round(total * 100)) throw new Error("Os pagamentos não somam o total a pagar.");
    const impresso = args.cliente
      ? { name: args.cliente.nome, nif: args.cliente.nif }
      : args.pessoa.cliente ? { name: args.pessoa.cliente.nome, nif: args.pessoa.cliente.nif } : e.cliente ? { name: e.cliente.name, nif: e.cliente.nif } : null;
    const numero = serie.proximo;
    const fullNumber = `FR ${serie.series_code}/${numero}`;
    const hash = await sha256(textoDoHash(data, fullNumber, total, serie.ultimoHash));
    const periodo = e.periodo ?? { inicio: agora.toISOString(), primeira: fullNumber, facturas: 0 };
    periodo.facturas += 1;
    const dados: DadosFactura = {
      pessoa: { id: args.pessoa.id, nome: args.pessoa.nome, processo: args.pessoa.processo },
      linhas, subtotal, iva, cheio, cobertura: args.cobertura, seguro: seguro?.nome ?? null,
      cliente: args.cliente, impresso, pagamentos, emitida_por: args.eu.user_id,
    };
    const cifrado = `contingencia:${serie.id}:${numero}`;
    if (!(await guardarEnvio(cifrado, dados))) throw new Error("Este navegador não consegue guardar facturas cifradas. Espere pela ligação para receber.");
    const registo: RegistoFactura = {
      chave: `${prefixoFacturas(c.empresa, c.ap)}${serie.id}:${String(numero).padStart(8, "0")}`,
      serie: serie.id, numero, full_number: fullNumber, agt_series_code: serie.agt_series_code, sem_agt: !!serie.sem_agt, data, feita_em: agora.toISOString(),
      total, hash, estado: "por_enviar", periodo: { ...periodo }, cifrado,
    };
    // A factura primeiro, o contador depois: se o aparelho desligar a meio, o número não fica perdido nem repetido.
    await escrever("fila", registo.chave, registo);
    serie.proximo = numero + 1;
    serie.ultimoHash = hash;
    e.periodo = periodo;
    await escrever("fila", chaveEstado(c.empresa, c.ap), e);
    void avisar();
    return { registo, dados };
  });
}

/** Quantas facturas emitidas sem internet neste aparelho ainda não chegaram ao BOSS (para avisar antes de sair). */
export async function facturasPorEnviar(eu: Eu): Promise<number> {
  return (await facturasDoAparelho(eu)).filter((f) => f.estado === "por_enviar").length;
}

/** Os dados da factura (decifrados), ou nulo se já saíram do aparelho (enviada) ou não se conseguem ler. */
export async function dadosDaFactura(eu: Eu, f: RegistoFactura): Promise<DadosFactura | null> {
  const c = contexto(eu);
  if (!c || !f.cifrado) return null;
  return lerEnvio<DadosFactura>(f.cifrado);
}

/** O talão de uma factura emitida neste aparelho (a forma de saude.talao), com o QR da AGT. */
export async function dadosDoTalaoSemInternet(eu: Eu, f: RegistoFactura, d: DadosFactura): Promise<ReceiptData> {
  const c = contexto(eu);
  const e = c ? await lerEstado(c.empresa, c.ap) : null;
  return comQr({
    invoice: {
      document_type: "FR", status: "issued", invoice_number: f.numero, full_number: f.full_number,
      invoice_series: { agt_series_code: f.agt_series_code }, issue_date: f.data, currency: "AOA",
      subtotal: d.subtotal, total_vat: d.iva, total: f.total, retention_rate: 0, hash: f.hash, notes: f.sem_agt ? null : MENCAO,
    },
    items: d.linhas.map((l) => ({
      description: l.nome, quantity: 1, unit_price: l.preco, vat_rate: l.taxa, discount_percent: 0,
      tax_exemption_code: l.isencao, subtotal: l.subtotal, vat_amount: l.iva, total: Math.round((l.subtotal + l.iva) * 100) / 100,
    })),
    company: e?.company ?? null,
    settings: e?.settings ?? null,
    client: d.impresso,
  });
}

// ------------------------------------------------------------------ enviar (quando a ligação volta)

let aEnviar: Promise<void> | null = null;

/** Envia por ordem as facturas por enviar deste aparelho. Pára na primeira falha de rede ou recusa da série. */
export function enviarContingencia(eu: Eu): Promise<void> {
  const c = contexto(eu);
  if (!c || !estaLigado()) return Promise.resolve();
  if (aEnviar) return aEnviar;
  aEnviar = (async () => {
    try {
      const porEnviar = (await facturasDoAparelho(eu)).filter((f) => f.estado === "por_enviar" || f.estado === "recusado");
      const paradas = new Set<string>();
      for (const f of porEnviar) {
        if (paradas.has(f.serie)) continue;
        // O cofre só abre com a sessão preparada; até lá não se conclui nada.
        if (!ambitoActual()) break;
        const d = f.cifrado ? await lerEnvio<DadosFactura>(f.cifrado) : null;
        if (!d) {
          await escrever("fila", f.chave, {
            ...f, estado: "recusado",
            mensagem: "Os dados desta factura apagaram-se neste aparelho antes de seguir (saiu-se da conta). A série de facturas sem internet deste aparelho fica parada: contacte o suporte do BOSS.",
          });
          paradas.add(f.serie);
          continue;
        }
        let resposta;
        try {
          resposta = await supabase().schema("saude").rpc("pagar_contingencia", {
            p_aparelho: c.ap, p_serie: f.serie, p_numero: f.numero, p_feita_em: f.feita_em, p_data: f.data, p_pessoa: d.pessoa.id,
            p_linhas: d.linhas, p_pagamentos: d.pagamentos, p_total: f.total, p_hash: f.hash,
            p_cobertura: d.cobertura > 0 ? d.cobertura : null,
            p_cliente: d.cliente ? (d.cliente.id ? { id: d.cliente.id } : { nome: d.cliente.nome, nif: d.cliente.nif, pessoa: !!d.cliente.pessoa }) : null,
            p_emitida_por: d.emitida_por,
          });
        } catch {
          marcarSemRede();
          break;
        }
        const { data, error } = resposta;
        if (error) {
          const m = mensagem(error);
          if (eFalhaDeRede(error)) { marcarSemRede(); break; }
          if (/sessão terminou/i.test(m)) break;
          // A anterior ainda não chegou (enviada por outra sessão, por exemplo): tenta-se outra vez depois.
          if (/seguem por ordem/i.test(error.message ?? "")) break;
          await escrever("fila", f.chave, { ...f, estado: "recusado", mensagem: m, enviada_em: new Date().toISOString() });
          paradas.add(f.serie);
          continue;
        }
        marcarLigado();
        const r = data as { estado: "feito" | "aviso"; mensagem?: string | null; invoice_id: string; conta_id: string | null };
        // Recebida: os dados saem do aparelho (o talão reimprime-se do BOSS); fica só o número e o estado.
        await escrever("fila", f.chave, { ...f, estado: r.estado, mensagem: r.mensagem ?? null, invoice_id: r.invoice_id, conta_id: r.conta_id, enviada_em: new Date().toISOString(), cifrado: null });
        if (f.cifrado) await apagarEnvio(f.cifrado);
        enviarParaAgt(r.invoice_id);
        // O período sem internet (art. 18.º, n.º 4), da primeira à última factura que chegou.
        await supabase().schema("saude").rpc("contingencia_periodo", {
          p_aparelho: c.ap, p_inicio: f.periodo.inicio, p_fim: f.feita_em, p_primeira: f.periodo.primeira, p_ultima: f.full_number,
          p_facturas: f.periodo.facturas,
        }).then(() => undefined, () => undefined);
      }
      await arrumarAntigas(eu);
    } finally {
      aEnviar = null;
      void avisar();
      avisarProntidao();
    }
  })();
  return aEnviar;
}

/** Quem gere viu a recusa e resolveu no BOSS: a factura volta a ir no próximo envio (com o mesmo número). */
export async function tentarDeNovo(eu: Eu) {
  await enviarContingencia(eu);
}

/** As facturas já recebidas pelo BOSS saem da lista 2 dias depois (o registo já não tem dados de pessoas). */
async function arrumarAntigas(eu: Eu) {
  for (const f of await facturasDoAparelho(eu)) {
    if ((f.estado === "feito" || f.estado === "aviso") && f.enviada_em && Date.now() - Date.parse(f.enviada_em) > 2 * DIA) {
      await apagar("fila", f.chave);
    }
  }
}

/** Quem gere leu o aviso de uma factura que chegou: sai da lista. */
export async function percebi(f: RegistoFactura) {
  if (f.estado === "feito" || f.estado === "aviso") await apagar("fila", f.chave);
  void avisar();
}

let instalado = false;
function instalar() {
  if (instalado || typeof window === "undefined") return;
  instalado = true;
  ouvirLigacao((ligado) => { if (ligado && euActual) void prepararContingencia(euActual, true); });
  setInterval(() => { if (estaLigado() && euActual) void enviarContingencia(euActual); }, 30_000);
}
