"use client";
// Peças pequenas que os separadores da Gestão partilham: o interruptor, a escolha entre opções, os textos de
// ajuda e de lista vazia, e os ganchos das acções e das procuras.
import { useCallback, useEffect, useRef, useState } from "react";
import { mensagem } from "@/lib/api";

/** Botão pequeno com a altura mínima de toque (44 px). */
export const BTN_PEQUENO = "btn btn-sm min-h-11";

/** Contorno de foco para um rótulo que embrulha um campo escondido (rádio ou caixa). */
const FOCO = "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent";

/** Interruptor (ligado ou desligado). A zona de toque tem 44 px de altura. */
export function Interruptor({ ligado, onMudar, rotulo, desligado = false }: { ligado: boolean; onMudar: (v: boolean) => void; rotulo: string; desligado?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      disabled={desligado}
      onClick={() => onMudar(!ligado)}
      className="inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden className={`inline-flex h-7 w-12 items-center rounded-full border transition ${ligado ? "border-accent bg-accent" : "border-muted bg-divider"}`}>
        <span className={`inline-block h-5 w-5 rounded-full shadow transition ${ligado ? "translate-x-6 bg-surface" : "translate-x-1 bg-muted"}`} />
      </span>
    </button>
  );
}

/** Uma linha com título, explicação e um interruptor à direita. */
export function LinhaInterruptor({ titulo, texto, ligado, onMudar, desligado }: { titulo: string; texto?: string; ligado: boolean; onMudar: (v: boolean) => void; desligado?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">{titulo}</span>
        {texto && <span className="mt-0.5 block text-sm text-muted">{texto}</span>}
      </span>
      <Interruptor ligado={ligado} rotulo={titulo} desligado={desligado} onMudar={onMudar} />
    </div>
  );
}

/** Escolha de uma entre duas ou três opções, lado a lado. `cor` muda as cores da opção escolhida. */
export function Escolha<T extends string>({ nome, legenda, opcoes, valor, onMudar, desligado, legendaVisivel = true, obrigatoria = false }: {
  nome: string;
  legenda: string;
  opcoes: { valor: T; nome: string; cor?: string }[];
  valor: T | null;
  onMudar: (v: T) => void;
  desligado?: boolean;
  legendaVisivel?: boolean;
  obrigatoria?: boolean;
}) {
  return (
    <fieldset disabled={desligado} className="min-w-0">
      <legend className={legendaVisivel ? "field-label" : "sr-only"}>{legenda}</legend>
      <div className={`grid gap-1.5 ${opcoes.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {opcoes.map((o) => (
          <label
            key={o.valor}
            className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-center text-sm font-semibold transition ${FOCO} ${valor === o.valor ? (o.cor ?? "border-strong bg-strong text-on-strong") : "border-line text-muted hover:border-muted"}`}
          >
            <input type="radio" name={nome} className="sr-only" checked={valor === o.valor} required={obrigatoria} onChange={() => onMudar(o.valor)} />
            {o.nome}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Cartão de opção com título e explicação (o tipo de casa, o papel de uma pessoa). */
export function Opcao({ nome, grupo, escolhida, onEscolher, titulo, texto, etiqueta, compacta = false }: {
  nome: string;
  grupo: string;
  escolhida: boolean;
  onEscolher: () => void;
  titulo: string;
  texto: string;
  etiqueta?: string;
  compacta?: boolean;
}) {
  return (
    <label className={`block cursor-pointer border transition ${FOCO} ${compacta ? "rounded-xl p-3" : "rounded-2xl p-4"} ${escolhida ? "border-strong bg-surface ring-1 ring-strong" : "border-line bg-surface hover:border-muted"}`}>
      <input type="radio" name={grupo} value={nome} checked={escolhida} onChange={onEscolher} className="sr-only" />
      <span className="flex items-center justify-between gap-2">
        <span className={`font-display font-bold ${compacta ? "text-[15px]" : "text-base"}`}>{titulo}</span>
        {escolhida && etiqueta && <span className="pill bg-strong text-on-strong">{etiqueta}</span>}
      </span>
      <span className="mt-1 block text-sm text-muted">{texto}</span>
    </label>
  );
}

/** Texto de ajuda no topo de um separador. */
export function Explica({ children }: { children: React.ReactNode }) {
  return <p className="max-w-2xl text-sm text-muted">{children}</p>;
}

/** O topo de um separador: a explicação e, à direita no computador, o botão principal. */
export function Topo({ children, accao }: { children: React.ReactNode; accao?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <Explica>{children}</Explica>
      {accao && <div className="shrink-0">{accao}</div>}
    </div>
  );
}

/** Lista vazia: diz o que fazer a seguir. */
export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="card p-5 text-[15px] text-muted">{children}</p>;
}

/** Faixa de confirmação de uma acção que correu bem. */
export function Feito({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success" role="status">{children}</p>;
}

/** Estado de espera pequeno, para dentro de um diálogo ou de uma lista. */
export function AProcurar({ texto = "A procurar…" }: { texto?: string }) {
  return <p className="py-6 text-center text-sm text-muted" role="status">{texto}</p>;
}

/** «45 min», «1 h», «1 h 30». */
export function duracao(min: number): string {
  if (min < 60) return `${min} min`;
  const resto = min % 60;
  return resto === 0 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 60)} h ${String(resto).padStart(2, "0")}`;
}

/** «80%», «72,5%». */
export function percentagem(valor: number): string {
  return `${new Intl.NumberFormat("pt-AO", { maximumFractionDigits: 2 }).format(valor)}%`;
}

/** Número inteiro escrito num campo, ou nulo se não for um inteiro. */
export function inteiro(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d+$/.test(t)) return null;
  return Number.parseInt(t, 10);
}

/** Corre uma acção de cada vez: `ocupado` enquanto corre, `erro` com a mensagem da base se falhar. */
export function useAccao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const correr = useCallback(async (fn: () => Promise<unknown>): Promise<boolean> => {
    setOcupado(true);
    setErro(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setErro(mensagem(err));
      return false;
    } finally {
      setOcupado(false);
    }
  }, []);
  const limpar = useCallback(() => setErro(null), []);
  return { ocupado, erro, correr, limpar };
}

/**
 * Procura à medida que se escreve: espera um instante depois da última letra e ignora as respostas que
 * chegam fora de ordem. `lista` é nula até à primeira resposta; uma falha fica em `erro`.
 */
export function useProcura<T>(procurar: (texto: string) => Promise<T[]>, texto: string, espera = 300) {
  const [estado, setEstado] = useState<{ texto: string | null; lista: T[] | null; erro: string | null }>({ texto: null, lista: null, erro: null });
  const [volta, setVolta] = useState(0);
  const fn = useRef(procurar);
  const primeira = useRef(true);
  useEffect(() => {
    fn.current = procurar;
  });
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      fn.current(texto).then(
        (lista) => {
          if (vivo) setEstado({ texto, lista, erro: null });
        },
        (err) => {
          if (vivo) setEstado((e) => ({ texto, lista: e.lista, erro: mensagem(err) }));
        },
      );
    }, primeira.current ? 0 : espera);
    primeira.current = false;
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [texto, espera, volta]);
  const recarregar = useCallback(() => setVolta((v) => v + 1), []);
  const definir = useCallback((lista: T[]) => setEstado((e) => ({ ...e, lista, erro: null })), []);
  return { lista: estado.lista, erro: estado.erro, aProcurar: estado.texto !== texto, recarregar, definir };
}
