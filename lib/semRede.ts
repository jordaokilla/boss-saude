"use client";
/**
 * A Saúde sem internet: liga a peça comum (lib/sem-rede) às funções do esquema `saude`.
 *
 *  - Âmbito: as cópias e a fila são da pessoa e da empresa. Outra conta no mesmo aparelho nunca as vê, e saem todas
 *    ao sair da conta.
 *  - Leituras com cópia: a agenda de hoje e a fila de hoje, só com o necessário para as ler (hora, nome, serviço,
 *    profissional, sala, estado, senha). Sem telefone, data de nascimento, nota da marcação nem chave de «a sua vez».
 *  - Dados de saúde (decisão do Jordão, 22/12/2026: «Sim, cifradas e só do dia»): as triagens e os atendimentos de
 *    hoje que a pessoa pode ver (`saude.copia_sem_rede`) e a triagem e as notas escritas sem internet ficam no cofre
 *    (`lib/cofre.ts`): cifrados, só do dia, apagados ao enviar, ao sair da conta e no fim do dia. A fila leva só o
 *    número da marcação e o nome da pessoa; o que foi escrito segue do cofre.
 *  - Marcar consultas, receber, chamar, concluir, documentos e emendas pedem ligação. Nenhuma factura entra na fila.
 */
import { api, eFalhaDeRede, type AbrirTriagem, type RespostaSemRede } from "./api";
import { apagarEnvio, arrumarCofre, cofreDisponivel, guardarCifrado, guardarEnvio, lerCifrado, lerEnvio } from "./cofre";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { hoje } from "./formato";
import { ambitoActual, apagarCopias, definirAmbito } from "./sem-rede/copias";
import { apagarFila, definirFalhaDeRede, definirSessaoTerminada, fazer, filaActual, mudouAmbito, porEnviar, registarEnviador, type Accao, type RespostaEnvio } from "./sem-rede/fila";
import { definirSonda, estaLigado } from "./sem-rede/ligacao";
import { lerComCopia } from "./sem-rede/react";
import type { Agenda, Atendimento, ContextoAtendimento, Eu, Fila, Marcacao, NotasDados, TriagemDados } from "./tipos";

// ------------------------------------------------------------------ a ficha da pessoa e o âmbito

const CHAVE_EU = "boss-saude-eu";
const TRES_DIAS = 3 * 24 * 60 * 60 * 1000;

/** A última ficha da pessoa (para abrir a aplicação sem internet). Só a de quem está com a sessão aberta. */
function guardarEu(eu: Eu) {
  try { localStorage.setItem(CHAVE_EU, JSON.stringify({ eu, em: Date.now() })); } catch { /* sem armazenamento */ }
}

export function euGuardado(userId: string): Eu | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_EU) ?? "null") as { eu: Eu; em: number } | null;
    if (!v || v.eu.user_id !== userId || Date.now() - v.em > TRES_DIAS) return null;
    return v.eu;
  } catch {
    return null;
  }
}

const ambitoDe = (eu: Eu) => `saude:${eu.user_id}:${eu.company_id ?? "-"}`;

let preparado: string | null = null;

/** Chamado quando a sessão fica pronta: âmbito, sonda e as cópias de que os ecrãs vão precisar. */
export function prepararSemRede(eu: Eu) {
  guardarEu(eu);
  const ambito = ambitoDe(eu);
  definirFalhaDeRede(eFalhaDeRede);
  definirSessaoTerminada((e) => /sessão terminou|JWT|token/i.test(String((e as Error)?.message ?? e)));
  definirSonda(async () => {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 5000);
    try {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_KEY }, cache: "no-store", signal: c.signal });
      return r.status < 500;
    } finally {
      clearTimeout(t);
    }
  });
  registarEnviadores();
  if (preparado !== ambito) {
    preparado = ambito;
    definirAmbito(ambito);
    void arrumarCofre();
    void mudouAmbito();
  }
  void aquecer(eu);
}

/** Ao sair da conta: as cópias e a fila desta pessoa saem do aparelho. */
export async function limparSemRede() {
  // Primeiro sem âmbito: uma leitura ainda a caminho já não volta a guardar nada no aparelho.
  const ambito = ambitoActual();
  definirAmbito(null);
  preparado = null;
  await apagarCopias(ambito);
  await apagarFila(ambito);
  try { localStorage.removeItem(CHAVE_EU); } catch { /* nada */ }
}

/** Quantas acções estão por enviar (para avisar antes de sair da conta). */
export function quantasPorEnviar(): number {
  return porEnviar().length;
}

// ------------------------------------------------------------------ o mínimo de dados pessoais

/** A marcação como fica no aparelho: o que a agenda e a fila mostram, e nada mais. */
export function marcacaoMinima(m: Marcacao): Marcacao {
  return {
    ...m,
    nota: null,
    chave_vez: null,
    pessoa: { id: m.pessoa.id, processo: m.pessoa.processo, nome: m.pessoa.nome, telefone: null, nascimento: null, idade: null, sexo: null },
  };
}

const agendaMinima = (a: Agenda): Agenda => ({ ...a, marcacoes: a.marcacoes.map(marcacaoMinima) });
const filaMinima = (f: Fila): Fila => ({
  ...f,
  triagem: f.triagem.map(marcacaoMinima),
  espera: f.espera.map(marcacaoMinima),
  em_atendimento: f.em_atendimento.map(marcacaoMinima),
});

// ------------------------------------------------------------------ leituras com cópia

export const CHAVES = {
  agenda: (dia: string, prof: string | null) => `agenda:${dia}:${prof ?? "todos"}`,
  fila: "fila",
};

/**
 * Lê do servidor; sem internet, devolve a última cópia (com `copiaEm`). A cópia guarda só o mínimo
 * (`marcacaoMinima`); o ecrã, com ligação, continua a receber a resposta inteira.
 */
async function comCopiaMinima<T>(chave: string, ler: () => Promise<T>, minimo: (v: T) => T): Promise<{ dados: T; copiaEm: number | null }> {
  const caixa: { inteira?: T } = {};
  const r = await lerComCopia(chave, async () => {
    const v = await ler();
    caixa.inteira = v;
    return minimo(v);
  }, eFalhaDeRede);
  return r.copiaEm === null && caixa.inteira !== undefined ? { dados: caixa.inteira, copiaEm: null } : r;
}

/** A agenda: só a de hoje fica no aparelho (os outros dias pedem ligação). */
export function agendaComCopia(dia: string, prof: string | null) {
  if (dia !== hoje()) return api.agenda(dia, prof).then((dados) => ({ dados, copiaEm: null as number | null }));
  return comCopiaMinima(CHAVES.agenda(dia, prof), () => api.agenda(dia, prof), agendaMinima);
}

export function filaComCopia() {
  return comCopiaMinima(CHAVES.fila, () => api.fila(), filaMinima);
}

let ultimoAquecer = 0;

/** Quem trabalha com dados de saúde: a enfermagem e quem atende. */
const clinico = (eu: Eu) => eu.papel === "enfermagem" || eu.papel === "profissional" || eu.atende === true;

/** Com ligação, actualiza as cópias da agenda, da fila e do cofre de hoje (no máximo de 5 em 5 minutos). */
async function aquecer(eu: Eu) {
  if (!estaLigado() || Date.now() - ultimoAquecer < 5 * 60 * 1000 || !eu.activo || !eu.papel) return;
  ultimoAquecer = Date.now();
  void arrumarCofre();
  const leituras: (() => Promise<unknown>)[] = [() => agendaComCopia(hoje(), null)];
  if (clinico(eu)) leituras.push(() => filaComCopia(), () => copiarDoDia());
  for (const ler of leituras) {
    try { await ler(); } catch { /* fica a cópia anterior */ }
  }
}

// ------------------------------------------------------------------ dados de saúde do dia (cifrados)

const COFRE = {
  triagem: (marcacao: string) => `triagem:${marcacao}`,
  atendimento: (marcacao: string) => `atendimento:${marcacao}`,
};

/** Pede ao servidor as triagens e os atendimentos de hoje que a pessoa pode ver e guarda-os cifrados. */
async function copiarDoDia() {
  if (!cofreDisponivel()) return;
  const c = await api.copiaSemRede();
  if (c.dia !== hoje()) return;
  for (const t of c.triagens) await guardarCifrado(COFRE.triagem(t.marcacao.id), t);
  for (const a of c.atendimentos) await guardarCifrado(COFRE.atendimento(a.marcacao.id), a);
}

type ArgsEnvio = { ref: string; marcacao: string };
type Escrito<D> = { dados: D };

/** O que ainda não seguiu para uma marcação (pela ordem em que foi feito). */
function pendentes(tipo: "triagem" | "notas", marcacao: string): Accao<ArgsEnvio>[] {
  return porEnviar(filaActual()).filter((a) => a.tipo === tipo && (a.args as ArgsEnvio).marcacao === marcacao) as Accao<ArgsEnvio>[];
}

/** Há notas desta marcação por enviar: as novas vão atrás delas, pela fila, para não chegarem antes. */
export function notasPorEnviar(marcacao: string): boolean {
  return pendentes("notas", marcacao).length > 0;
}

/**
 * Abre a triagem: com ligação, do servidor (e guarda a cópia cifrada); sem ligação, da cópia de hoje, com a triagem
 * escrita sem internet por cima.
 */
export async function triagemComCopia(marcacao: string): Promise<{ dados: AbrirTriagem; copiaEm: number | null }> {
  try {
    const dados = await api.triagemAbrir(marcacao);
    void guardarCifrado(COFRE.triagem(marcacao), dados);
    return { dados, copiaEm: null };
  } catch (erro) {
    if (!eFalhaDeRede(erro)) throw erro;
    const c = await lerCifrado<AbrirTriagem>(COFRE.triagem(marcacao));
    if (!c) throw new Error(SEM_COPIA);
    const ultima = pendentes("triagem", marcacao).at(-1);
    const escrita = ultima ? await lerEnvio<Escrito<TriagemDados>>(ultima.args.ref) : null;
    if (!escrita || !ultima) return { dados: c.dados, copiaEm: c.em };
    const d = escrita.dados;
    const num = (v: string | number | null | undefined) => (v === undefined || v === null || v === "" ? null : Number(String(v).replace(",", ".")));
    const triagem = {
      ...(c.dados.triagem ?? ({ marcacao_id: marcacao } as AbrirTriagem["triagem"] & object)),
      tensao_sis: num(d.tensao_sis), tensao_dia: num(d.tensao_dia), temperatura: num(d.temperatura), pulso: num(d.pulso),
      saturacao: num(d.saturacao), peso: num(d.peso), altura: num(d.altura), glicemia: num(d.glicemia),
      queixa: d.queixa ?? null, notas: d.notas ?? null, feita_em: ultima.feita_em, feita_por: null,
    } as AbrirTriagem["triagem"];
    return { dados: { ...c.dados, marcacao: { ...c.dados.marcacao, prioridade: d.prioridade ?? c.dados.marcacao.prioridade }, triagem }, copiaEm: c.em };
  }
}

/** Abre o atendimento: com ligação, do servidor (e guarda a cópia cifrada); sem ligação, da cópia de hoje. */
export async function atendimentoComCopia(marcacao: string): Promise<{ dados: ContextoAtendimento; copiaEm: number | null }> {
  try {
    const dados = await api.atendimento(marcacao);
    if (dados.marcacao.dia === hoje()) void guardarCifrado(COFRE.atendimento(marcacao), dados);
    return { dados, copiaEm: null };
  } catch (erro) {
    if (!eFalhaDeRede(erro)) throw erro;
    const c = await lerCifrado<ContextoAtendimento>(COFRE.atendimento(marcacao));
    if (!c) throw new Error(SEM_COPIA);
    let atendimento = c.dados.atendimento;
    // As notas escritas sem internet, por cima do que o servidor tinha.
    for (const p of pendentes("notas", marcacao)) {
      const e = await lerEnvio<Escrito<NotasDados>>(p.args.ref);
      if (e && atendimento) atendimento = { ...atendimento, ...(e.dados as Partial<Atendimento>) };
    }
    return { dados: { ...c.dados, atendimento }, copiaEm: c.em };
  }
}

/** Depois de guardar com ligação, a cópia cifrada acompanha (para a abrir igual se a internet cair a seguir). */
export function actualizarCopiaAtendimento(ctx: ContextoAtendimento) {
  if (ctx.marcacao.dia === hoje()) void guardarCifrado(COFRE.atendimento(ctx.marcacao.id), ctx);
}

export const SEM_COPIA = "Sem internet, e esta pessoa não tem cópia guardada neste aparelho para hoje. Abra-a quando a ligação voltar.";

/** A triagem escrita sem internet: fica cifrada no aparelho e segue quando houver ligação. */
export async function triagemSemRede(marcacao: Marcacao, dados: TriagemDados) {
  return guardarParaEnviar("triagem", marcacao.id, dados, `Triagem de ${marcacao.pessoa.nome}`);
}

/** Notas escritas sem internet (só os campos que mudaram). */
export async function notasSemRede(marcacao: Marcacao, dados: NotasDados) {
  return guardarParaEnviar("notas", marcacao.id, dados, `Notas de ${marcacao.pessoa.nome}`);
}

async function guardarParaEnviar(tipo: "triagem" | "notas", marcacao: string, dados: unknown, descricao: string) {
  const ref = uuid();
  if (!(await guardarEnvio(ref, { dados }))) {
    throw new Error("Este navegador não consegue guardar dados de saúde cifrados. Espere pela ligação para guardar.");
  }
  return fazer<ArgsEnvio>(tipo, { ref, marcacao }, descricao);
}

const ESTADO_FILA: Record<RespostaSemRede["estado"], RespostaEnvio["estado"]> = { feito: "feito", ultrapassado: "aviso", recusado: "recusado" };

function enviador(enviar: (accao: Accao<ArgsEnvio>, dados: never) => Promise<RespostaSemRede>) {
  return async (accao: Accao): Promise<RespostaEnvio> => {
    const a = accao as Accao<ArgsEnvio>;
    const escrito = await lerEnvio<Escrito<never>>(a.args.ref);
    if (!escrito) return { estado: "recusado", mensagem: "O que foi escrito já não está neste aparelho. Escreva de novo, por favor." };
    try {
      const r = await enviar(a, escrito.dados);
      await apagarEnvio(a.args.ref);
      return { estado: ESTADO_FILA[r.estado], mensagem: r.mensagem };
    } catch (erro) {
      // Sem rede ou sessão terminada: fica para a próxima. Outra recusa do servidor: não fica nada no aparelho.
      if (!eFalhaDeRede(erro) && !/sessão terminou|JWT|token/i.test(String((erro as Error)?.message))) await apagarEnvio(a.args.ref);
      throw erro;
    }
  };
}

let enviadoresProntos = false;
function registarEnviadores() {
  if (enviadoresProntos) return;
  enviadoresProntos = true;
  registarEnviador("triagem", enviador((a, d: TriagemDados) => api.triagemSemRede(a.id, a.args.marcacao, d, a.feita_em, aparelho())));
  registarEnviador("notas", enviador((a, d: NotasDados) => api.notasSemRede(a.id, a.args.marcacao, d, a.feita_em, aparelho())));
}

const CHAVE_APARELHO = "boss-saude-aparelho";

/** Um número deste aparelho, para o servidor saber de onde veio cada envio. É também o dono da série das facturas sem internet. */
export function aparelho(): string | null {
  try {
    let id = localStorage.getItem(CHAVE_APARELHO);
    if (!id) {
      id = uuid();
      localStorage.setItem(CHAVE_APARELHO, id);
    }
    return id;
  } catch {
    return null;
  }
}

function uuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
