"use client";
/**
 * A Saúde sem internet: liga a peça comum (lib/sem-rede) às funções do esquema `saude`.
 *
 *  - Âmbito: as cópias e a fila são da pessoa e da empresa. Outra conta no mesmo aparelho nunca as vê, e saem todas
 *    ao sair da conta.
 *  - Leituras com cópia: a agenda de hoje e a fila de hoje, só com o necessário para as ler (hora, nome, serviço,
 *    profissional, sala, estado, senha). Sem telefone, data de nascimento, nota da marcação nem chave de «a sua vez».
 *  - Nenhum dado de saúde fica no aparelho (fichas, triagem, notas): é a regra até o Jordão decidir como e se podem
 *    ficar. Nenhuma factura entra na fila.
 */
import { api, eFalhaDeRede } from "./api";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { hoje } from "./formato";
import { ambitoActual, apagarCopias, definirAmbito } from "./sem-rede/copias";
import { apagarFila, definirFalhaDeRede, definirSessaoTerminada, mudouAmbito, porEnviar } from "./sem-rede/fila";
import { definirSonda, estaLigado } from "./sem-rede/ligacao";
import { lerComCopia } from "./sem-rede/react";
import type { Agenda, Eu, Fila, Marcacao } from "./tipos";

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
  if (preparado !== ambito) {
    preparado = ambito;
    definirAmbito(ambito);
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

/** Com ligação, actualiza as cópias da agenda e da fila de hoje (no máximo de 5 em 5 minutos). */
async function aquecer(eu: Eu) {
  if (!estaLigado() || Date.now() - ultimoAquecer < 5 * 60 * 1000 || !eu.activo || !eu.papel) return;
  ultimoAquecer = Date.now();
  const leituras: (() => Promise<unknown>)[] = [() => agendaComCopia(hoje(), null)];
  if (eu.papel === "enfermagem" || eu.papel === "profissional" || eu.atende) leituras.push(() => filaComCopia());
  for (const ler of leituras) {
    try { await ler(); } catch { /* fica a cópia anterior */ }
  }
}
