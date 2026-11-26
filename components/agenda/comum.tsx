"use client";
// Peças que a agenda, a lista de pessoas e o perfil partilham: as palavras da casa, a procura de pessoas,
// a escolha do dia e um carregador que nunca mostra os dados de um dia (ou de uma pessoa) no lugar de outro.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { hoje, idade, somarDias } from "@/lib/formato";
import type { PessoaResumo, TipoCasa } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";

/** Como a casa chama a quem atende: pacientes (clínica), clientes (estética) ou pessoas (as duas). */
export interface Palavras {
  /** «Pacientes» */
  plural: string;
  /** «paciente» */
  singular: string;
  /** «Novo paciente» */
  novo: string;
  /** «o paciente» */
  artigo: string;
}

export function palavras(tipo: TipoCasa | undefined): Palavras {
  if (tipo === "estetica") return { plural: "Clientes", singular: "cliente", novo: "Novo cliente", artigo: "o cliente" };
  if (tipo === "ambas") return { plural: "Pessoas", singular: "pessoa", novo: "Nova pessoa", artigo: "a pessoa" };
  return { plural: "Pacientes", singular: "paciente", novo: "Novo paciente", artigo: "o paciente" };
}

export const SEXO: Record<"f" | "m", string> = { f: "Feminino", m: "Masculino" };

/** «N.º 12 · 34 anos · 923 000 000», só com o que existe. */
export function linhaDaPessoa(p: PessoaResumo): string {
  return [`N.º ${p.processo}`, idade(p), p.telefone].filter(Boolean).join(" · ");
}

/** Um dia «AAAA-MM-DD» que existe mesmo. */
export function diaValido(d: string | null | undefined): d is string {
  return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(`${d}T12:00:00Z`).getTime());
}

/** «Hoje», «Amanhã» ou «Ontem», quando o dia é um destes. */
export function diaRelativo(dia: string): string | null {
  const hj = hoje();
  if (dia === hj) return "Hoje";
  if (dia === somarDias(hj, 1)) return "Amanhã";
  if (dia === somarDias(hj, -1)) return "Ontem";
  return null;
}

/**
 * Como `useDados`, mas cada resposta fica presa à sua `chave` (o dia e o filtro, o serviço e o dia): ao mudar a
 * chave, `dados` volta a nulo até chegar a resposta certa, e uma resposta atrasada de uma chave antiga é ignorada.
 * `anterior` é a última resposta que chegou, seja de que chave for.
 */
export function useDadosPorChave<T>(chave: string, carregar: () => Promise<T>) {
  const [estado, setEstado] = useState<{ chave: string; dados: T } | null>(null);
  const [falha, setFalha] = useState<{ chave: string; erro: string } | null>(null);
  const fn = useRef(carregar);
  const actual = useRef(chave);
  useEffect(() => {
    fn.current = carregar;
    actual.current = chave;
  });
  const recarregar = useCallback(async () => {
    const pedida = actual.current;
    try {
      const dados = await fn.current();
      if (actual.current !== pedida) return;
      setEstado({ chave: pedida, dados });
      setFalha(null);
    } catch (err) {
      if (actual.current !== pedida) return;
      setFalha({ chave: pedida, erro: mensagem(err) });
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(recarregar, 0);
    return () => clearTimeout(t);
  }, [recarregar, chave]);
  return {
    dados: estado?.chave === chave ? estado.dados : null,
    anterior: estado,
    erro: falha?.chave === chave ? falha.erro : null,
    recarregar,
  };
}

/**
 * Procura pessoas enquanto se escreve, com uma pequena espera. Abaixo de `minimo` letras não procura
 * (`lista` nula). Enquanto a resposta nova não chega, a lista anterior continua à vista.
 */
export function useProcuraPessoas(texto: string, minimo = 0) {
  const t = texto.trim();
  const [res, setRes] = useState<{ texto: string; lista: PessoaResumo[] } | null>(null);
  const [falha, setFalha] = useState<{ texto: string; erro: string } | null>(null);
  const [vez, setVez] = useState(0);
  const procura = t.length >= minimo;
  useEffect(() => {
    if (!procura) return;
    let vivo = true;
    const espera = setTimeout(() => {
      api.pessoas(t || undefined)
        .then((lista) => {
          if (!vivo) return;
          setRes({ texto: t, lista });
          setFalha(null);
        })
        .catch((err) => {
          if (vivo) setFalha({ texto: t, erro: mensagem(err) });
        });
    }, t ? 300 : 0);
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [t, procura, vez]);
  const erro = procura && falha?.texto === t ? falha.erro : null;
  return {
    lista: procura ? res?.lista ?? null : null,
    /** O texto a que a lista responde (pode ainda ser o anterior). */
    textoDaLista: res?.texto ?? "",
    aProcurar: procura && res?.texto !== t && !erro,
    erro,
    tentar: () => setVez((v) => v + 1),
  };
}

/** Campo de procura com a lupa. A procura faz-se ao escrever: o Enter não envia o formulário onde estiver. */
export function CampoProcura({ id, valor, onMudar, placeholder }: { id: string; valor: string; onMudar: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input
        id={id}
        type="search"
        className="field pl-11"
        placeholder={placeholder}
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        autoComplete="off"
        enterKeyHint="search"
      />
    </div>
  );
}

/** Procurar e escolher uma pessoa (para marcar, ou para o responsável de uma criança). */
export function ProcurarPessoa({ rotulo, texto, onTexto, onEscolher, minimo = 0, excluir, limite = 8, vazio }: {
  rotulo: string;
  texto: string;
  onTexto: (v: string) => void;
  onEscolher: (p: PessoaResumo) => void;
  minimo?: number;
  /** Uma pessoa que não pode ser escolhida (ela própria, ao escolher o responsável). */
  excluir?: string;
  limite?: number;
  /** O que dizer quando ainda não há ninguém e nada se escreveu. */
  vazio?: string;
}) {
  const id = useId();
  const { lista, aProcurar, erro, tentar } = useProcuraPessoas(texto, minimo);
  const visiveis = lista?.filter((p) => p.id !== excluir).slice(0, limite) ?? null;
  return (
    <div className="space-y-2">
      <div>
        <label className="field-label" htmlFor={id}>{rotulo}</label>
        <CampoProcura id={id} valor={texto} onMudar={onTexto} placeholder="Nome, telefone ou n.º de processo" />
      </div>
      {erro && (
        <div className="space-y-2">
          <Erro>{erro}</Erro>
          <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={tentar}>Tentar de novo</button>
        </div>
      )}
      {!erro && aProcurar && !visiveis && <p className="py-2 text-sm text-muted" role="status">A procurar…</p>}
      {!erro && visiveis && visiveis.length === 0 && !aProcurar && (
        <p className="py-2 text-sm text-muted">{texto.trim() ? `Ninguém encontrado com «${texto.trim()}».` : vazio ?? "Ainda não há ninguém."}</p>
      )}
      {!erro && visiveis && visiveis.length > 0 && (
        <ul className={`divide-y divide-divider rounded-xl border border-line px-3.5 ${aProcurar ? "opacity-60" : ""}`} aria-label="Resultados da procura">
          {visiveis.map((p) => (
            <li key={p.id}>
              <button type="button" className="block min-h-12 w-full py-2.5 text-left" onClick={() => onEscolher(p)}>
                <span className="block text-[15px] font-semibold">{p.nome}</span>
                <span className="block text-xs text-muted">{linhaDaPessoa(p)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Dia anterior, dia seguinte e a escolha da data. `minimo` impede andar para trás desse dia. */
export function EscolherDia({ dia, onDia, minimo, comHoje = false, rotulo = "Dia" }: { dia: string; onDia: (d: string) => void; minimo?: string; comHoje?: boolean; rotulo?: string }) {
  const id = useId();
  const hj = hoje();
  return (
    <div className="flex items-center gap-2">
      <button type="button" className="btn btn-ghost shrink-0 px-3.5" aria-label="Dia anterior" disabled={!!minimo && dia <= minimo} onClick={() => onDia(somarDias(dia, -1))}>
        <ChevronLeft size={18} aria-hidden />
      </button>
      {comHoje && <button type="button" className="btn btn-ghost shrink-0" disabled={dia === hj} onClick={() => onDia(hj)}>Hoje</button>}
      <button type="button" className="btn btn-ghost shrink-0 px-3.5" aria-label="Dia seguinte" onClick={() => onDia(somarDias(dia, 1))}>
        <ChevronRight size={18} aria-hidden />
      </button>
      <div className="min-w-0 flex-1 sm:max-w-52">
        <label className="sr-only" htmlFor={id}>{rotulo}</label>
        <input
          id={id}
          type="date"
          className="field"
          value={dia}
          min={minimo}
          onChange={(e) => {
            const d = e.target.value;
            if (diaValido(d) && (!minimo || d >= minimo)) onDia(d);
          }}
        />
      </div>
    </div>
  );
}
