"use client";
// Gestão › Acessos: o registo de quem abriu fichas, triagens, atendimentos e documentos. Sem dados de saúde.
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { diaCurto, hora } from "@/lib/formato";
import type { Acesso } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { AProcurar, BTN_PEQUENO, Explica, Interruptor, Vazio } from "./comum";

const O_QUE: Record<Acesso["o_que"], string> = { ficha: "Ficha", triagem: "Triagem", atendimento: "Atendimento", documento: "Documento", ia: "BOSS AI" };

/** A base devolve os 200 acessos mais recentes. */
const LIMITE = 200;

/** As colunas no computador; no telemóvel cada acesso é um bloco. */
const COLUNAS = "sm:grid sm:grid-cols-[9.5rem_minmax(0,1fr)_7rem_minmax(0,1.3fr)] sm:gap-x-4";

function Linha({ a }: { a: Acesso }) {
  return (
    <li className={`space-y-1 py-3 sm:items-start sm:space-y-0 ${COLUNAS}`}>
      <p className="text-sm text-muted">
        <span className="sr-only">Quando: </span>
        <time dateTime={a.quando}>{diaCurto(a.quando)}, {hora(a.quando)}</time>
      </p>
      <p className="text-[15px] font-semibold">
        <span className="sr-only">Quem: </span>
        {a.quem ?? "Conta que já não existe"}
      </p>
      <p className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="sr-only">O quê: </span>
        <span className="text-muted sm:hidden">abriu</span>
        <span className="pill">{O_QUE[a.o_que] ?? a.o_que}</span>
        {a.urgente && <span className="pill bg-danger-soft text-danger">Urgência</span>}
      </p>
      <div className="min-w-0 text-sm">
        <p>
          <span className="sr-only">De quem: </span>
          <span className="text-muted sm:hidden">de </span>
          {a.pessoa ? (
            <>
              <span className="font-medium">{a.pessoa.nome}</span> <span className="text-muted">· n.º {a.pessoa.processo}</span>
            </>
          ) : (
            <span className="text-muted">Pessoa que já não existe</span>
          )}
        </p>
        {a.urgente && (
          <p className="mt-1.5 rounded-lg bg-danger-soft px-3 py-2 text-danger">
            <span className="font-semibold">Motivo da urgência:</span> {a.motivo ?? "sem motivo escrito"}
          </p>
        )}
      </div>
    </li>
  );
}

export function Acessos() {
  const [soUrgentes, setSoUrgentes] = useState(false);
  const { dados, erro, recarregar } = useDados(async () => ({ soUrgentes, lista: await api.acessos(null, soUrgentes) }), soUrgentes ? "urgentes" : "todos");
  const [aActualizar, setAActualizar] = useState(false);

  if (!dados) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;

  // Enquanto a lista pedida não chega, a que está à vista ainda é a do filtro anterior.
  const aTrocar = dados.soUrgentes !== soUrgentes;
  const { lista } = dados;

  return (
    <div className="space-y-4">
      <Explica>Cada abertura de uma ficha fica registada. Quem gere vê este registo, mas não vê os dados de saúde.</Explica>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[15px] font-semibold">
          <Interruptor ligado={soUrgentes} rotulo="Só os de urgência" onMudar={setSoUrgentes} />
          Só os de urgência
        </label>
        <button
          type="button"
          className={`${BTN_PEQUENO} btn-ghost`}
          disabled={aActualizar || aTrocar}
          onClick={async () => {
            setAActualizar(true);
            await recarregar();
            setAActualizar(false);
          }}
        >
          <RefreshCw size={14} aria-hidden className={aActualizar ? "animate-spin" : ""} />
          {aActualizar ? "A actualizar…" : "Actualizar"}
        </button>
      </div>
      {erro && !aTrocar && <Erro>{erro}</Erro>}

      {aTrocar ? (
        erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <AProcurar texto="A carregar…" />
      ) : lista.length === 0 ? (
        <Vazio>
          {dados.soUrgentes
            ? "Sem acessos de urgência. Quando alguém abrir por urgência a ficha de uma pessoa que não é sua, fica aqui com o motivo."
            : "Ainda não há aberturas registadas. Quando alguém da equipa abrir uma ficha, uma triagem, um atendimento ou um documento, fica aqui."}
        </Vazio>
      ) : (
        <div className="card px-4">
          <div className={`hidden border-b border-line py-2.5 text-xs font-bold tracking-wide text-muted uppercase ${COLUNAS}`} aria-hidden>
            <span>Quando</span>
            <span>Quem</span>
            <span>O quê</span>
            <span>De quem</span>
          </div>
          <ul className="divide-y divide-divider">
            {lista.map((a, i) => (
              <Linha key={`${a.quando}-${i}`} a={a} />
            ))}
          </ul>
        </div>
      )}
      {!aTrocar && lista.length >= LIMITE && <p className="hint">O registo mostra os {LIMITE} acessos mais recentes.</p>}
    </div>
  );
}
