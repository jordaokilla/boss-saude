"use client";
// As notas de um atendimento (consulta ou sessão) que se guardam sozinhas: quem atende escreve e, pouco depois
// de parar, só os campos que mudaram seguem para a base.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, eFalhaDeRede, mensagem } from "@/lib/api";
import { hora } from "@/lib/formato";
import { notasPorEnviar, notasSemRede } from "@/lib/semRede";
import { estaLigado } from "@/lib/sem-rede/ligacao";
import type { Atendimento, Marcacao, NotasDados } from "@/lib/tipos";

export type CampoTexto = "queixa" | "observacao" | "diagnostico" | "plano" | "zona" | "programa" | "energia" | "produto" | "reaccao";

/** O que está escrito no ecrã. O retorno fica em texto enquanto se escreve. */
export type Valores = Record<CampoTexto, string> & { sem_alteracoes: boolean; retorno: string };

export type EstadoDaGuarda =
  | { fase: "parado" }
  | { fase: "a_guardar" }
  | { fase: "guardado"; as: string }
  /** Sem internet: cifrado neste aparelho, segue quando a ligação voltar. */
  | { fase: "no_aparelho"; as: string }
  | { fase: "erro"; erro: string };

const TEXTOS: CampoTexto[] = ["queixa", "observacao", "diagnostico", "plano", "zona", "programa", "energia", "produto", "reaccao"];

/** Quanto tempo se espera, depois de a pessoa parar de escrever, antes de guardar. */
const ESPERA = 1200;

function valoresDe(a: Atendimento): Valores {
  return {
    queixa: a.queixa ?? "", observacao: a.observacao ?? "", diagnostico: a.diagnostico ?? "", plano: a.plano ?? "",
    zona: a.zona ?? "", programa: a.programa ?? "", energia: a.energia ?? "", produto: a.produto ?? "", reaccao: a.reaccao ?? "",
    sem_alteracoes: a.sem_alteracoes === true,
    retorno: a.retorno_dias ? String(a.retorno_dias) : "",
  };
}

/** Os dias do retorno: nulo se vazio, indefinido se não for um número inteiro de 1 a 730 (o que a base aceita). */
function retornoDe(texto: string): number | null | undefined {
  const t = texto.trim();
  if (t === "") return null;
  if (!/^\d{1,3}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 730 ? n : undefined;
}

/** O que mudou em relação ao que está guardado, na forma que a base espera. Um retorno inválido não segue. */
function diferenca(v: Valores, g: Valores): NotasDados {
  const d: NotasDados = {};
  for (const c of TEXTOS) if (v[c].trim() !== g[c].trim()) d[c] = v[c].trim();
  if (v.sem_alteracoes !== g.sem_alteracoes) d.sem_alteracoes = v.sem_alteracoes;
  const r = retornoDe(v.retorno);
  if (r !== undefined && r !== retornoDe(g.retorno)) d.retorno_dias = r;
  return d;
}

/** O guardado depois de a base aceitar `d`. */
function assentar(g: Valores, d: NotasDados): Valores {
  const novo = { ...g };
  for (const c of TEXTOS) if (c in d) novo[c] = d[c] ?? "";
  if ("sem_alteracoes" in d) novo.sem_alteracoes = d.sem_alteracoes === true;
  if ("retorno_dias" in d) novo.retorno = d.retorno_dias ? String(d.retorno_dias) : "";
  return novo;
}

/**
 * `activo`: as notas ainda se podem mudar e não há outra acção a levá-las (concluir).
 * `onGuardado` recebe o atendimento como a base o deixou.
 * `m`: a marcação, para as notas escritas sem internet (ficam cifradas no aparelho e seguem pela fila).
 */
export function useNotas(marcacao: string, inicial: Atendimento, activo: boolean, onGuardado: (a: Atendimento) => void, m?: Marcacao) {
  const [valores, setValores] = useState<Valores>(() => valoresDe(inicial));
  const [guardados, setGuardados] = useState<Valores>(() => valoresDe(inicial));
  const [estado, setEstado] = useState<EstadoDaGuarda>({ fase: "parado" });

  const pendentes = useMemo(() => diferenca(valores, guardados), [valores, guardados]);
  const chave = JSON.stringify(pendentes);
  const haPendentes = chave !== "{}";

  // O mais recente, para o temporizador e para a saída do ecrã.
  const actual = useRef({ valores, guardados, activo, onGuardado, m });
  useEffect(() => {
    actual.current = { valores, guardados, activo, onGuardado, m };
  });
  // Um pedido de cada vez, para o mais recente nunca chegar à base antes do anterior.
  const fila = useRef<Promise<void>>(Promise.resolve());

  const guardar = useCallback((): Promise<void> => {
    const passo = fila.current.then(async () => {
      const agora = actual.current;
      const d = diferenca(agora.valores, agora.guardados);
      if (!agora.activo || Object.keys(d).length === 0) return;
      setEstado({ fase: "a_guardar" });
      const assente = () => {
        actual.current = { ...actual.current, guardados: assentar(actual.current.guardados, d) };
        setGuardados((g) => assentar(g, d));
      };
      // Sem internet, ou com notas desta marcação ainda por enviar (as novas vão atrás delas): pela fila, cifradas.
      const pelaFila = async () => {
        const mm = actual.current.m;
        if (!mm) throw new Error(mensagem(new Error("fetch")));
        const { resposta } = await notasSemRede(mm, d);
        if (resposta?.estado === "recusado") throw new Error(resposta.mensagem ?? "O BOSS recusou estas notas.");
        assente();
        setEstado({ fase: resposta ? "guardado" : "no_aparelho", as: hora(new Date().toISOString()) });
      };
      try {
        if (!estaLigado() || notasPorEnviar(marcacao)) return await pelaFila();
        let novo: Atendimento;
        try {
          novo = await api.atendimentoGuardar(marcacao, d);
        } catch (err) {
          if (!eFalhaDeRede(err)) throw err;
          return await pelaFila();
        }
        assente();
        setEstado({ fase: "guardado", as: hora(new Date().toISOString()) });
        actual.current.onGuardado(novo);
      } catch (err) {
        setEstado({ fase: "erro", erro: mensagem(err) });
      }
    });
    fila.current = passo;
    return passo;
  }, [marcacao]);

  // Guarda sozinho, pouco depois de a pessoa parar de escrever.
  useEffect(() => {
    if (!activo || !haPendentes) return;
    const t = setTimeout(() => void guardar(), ESPERA);
    return () => clearTimeout(t);
  }, [activo, haPendentes, chave, guardar]);

  // Ao sair do ecrã, ou ao esconder o separador, o que faltava guardar segue logo.
  useEffect(() => {
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") void guardar();
    };
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      document.removeEventListener("visibilitychange", aoEsconder);
      void guardar();
    };
  }, [guardar]);

  const mudar = useCallback(<K extends keyof Valores>(campo: K, valor: Valores[K]) => {
    setValores((v) => ({ ...v, [campo]: valor }));
  }, []);

  /** Depois de outra acção (concluir) ter levado `d` para a base: fica assente, sem novo pedido. */
  const assentes = useCallback((d: NotasDados) => {
    setGuardados((g) => assentar(g, d));
    if (Object.keys(d).length > 0) setEstado({ fase: "guardado", as: hora(new Date().toISOString()) });
  }, []);

  /** Espera pelos pedidos que já seguiram (antes de concluir). */
  const esperar = useCallback(() => fila.current, []);

  return { valores, mudar, pendentes, haPendentes, estado, guardarAgora: guardar, assentes, esperar, retornoInvalido: retornoDe(valores.retorno) === undefined };
}

export type Notas = ReturnType<typeof useNotas>;
