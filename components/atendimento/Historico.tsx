"use client";
// A linha do tempo de uma pessoa: cada atendimento anterior num cartão que abre e fecha, com as notas (ou o
// registo da sessão), a triagem desse dia, os documentos e as emendas.
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { diaCurto } from "@/lib/formato";
import type { AtendimentoHistorico, Emenda } from "@/lib/tipos";
import { medidas, quando, tituloDocumento } from "./comum";
import { NotasLidas } from "./Notas";

/** As emendas de um atendimento, com quem as escreveu e quando. O texto das notas nunca muda. */
export function ListaEmendas({ emendas }: { emendas: Emenda[] }) {
  if (emendas.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label="Emendas">
      {emendas.map((e, i) => (
        <li key={`${e.criado_em}-${i}`} className="rounded-xl bg-divider px-3.5 py-2.5">
          <p className="text-xs font-semibold text-muted">Emenda de {e.autor} · {quando(e.criado_em)}</p>
          <p className="mt-0.5 text-[15px] whitespace-pre-wrap">{e.texto}</p>
        </li>
      ))}
    </ul>
  );
}

/** Uma linha para o cartão fechado: o diagnóstico ou a queixa (consulta), a zona e o programa (sessão). */
function resumo(a: AtendimentoHistorico): string {
  if (a.tipo === "sessao") return [a.zona, a.programa].filter(Boolean).join(" · ") || "Sessão sem registo";
  return a.diagnostico ?? a.queixa ?? a.plano ?? a.observacao ?? "Consulta sem notas";
}

function Visita({ a, aberta }: { a: AtendimentoHistorico; aberta: boolean }) {
  const sinais = a.triagem ? medidas(a.triagem) : [];
  const queixaDaTriagem = a.triagem?.queixa && a.triagem.queixa !== a.queixa ? a.triagem.queixa : null;
  return (
    <details className="card group" open={aberta}>
      <summary className="flex min-h-14 cursor-pointer list-none items-start justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-xs font-bold tracking-wide text-muted uppercase">
            {diaCurto(a.iniciado_em)} · {a.profissional.nome}{a.servico ? ` · ${a.servico}` : ""}
          </span>
          <span className="mt-0.5 block text-[15px] font-medium group-open:hidden">{resumo(a)}</span>
        </span>
        <ChevronDown size={18} className="mt-0.5 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 border-t border-divider px-4 pt-3 pb-4">
        {a.tipo === "sessao" ? (
          <NotasLidas
            vazio="Esta sessão ficou sem registo."
            itens={[
              { rotulo: "Antes de começar", texto: a.sem_alteracoes ? "Nada mudou desde a sessão anterior." : null },
              { rotulo: "Zona tratada", texto: a.zona },
              { rotulo: "Programa", texto: a.programa },
              { rotulo: "Energia", texto: a.energia },
              { rotulo: "Produto e lote", texto: a.produto },
              { rotulo: "Reacção da pele", texto: a.reaccao },
              { rotulo: "Assinatura", texto: a.assinada_por ? `Assinada por ${a.assinada_por}${a.assinada_em ? `, ${quando(a.assinada_em)}` : ""}` : null },
            ]}
          />
        ) : (
          <NotasLidas
            vazio="Esta consulta ficou sem notas."
            itens={[
              { rotulo: "Queixa", texto: a.queixa },
              { rotulo: "Observação", texto: a.observacao },
              { rotulo: "Diagnóstico", texto: a.diagnostico },
              { rotulo: "Plano", texto: a.plano },
            ]}
          />
        )}
        {a.retorno_dias ? <p className="text-sm text-muted">Pediu retorno daqui a {a.retorno_dias} {a.retorno_dias === 1 ? "dia" : "dias"}.</p> : null}
        {a.triagem && (
          <div className="rounded-xl bg-divider px-3.5 py-2.5">
            <p className="text-xs font-semibold text-muted">Triagem{a.triagem.feita_por ? ` · ${a.triagem.feita_por}` : ""}</p>
            <p className="mt-0.5 text-sm font-semibold">{sinais.length > 0 ? sinais.map((s) => `${s.nome} ${s.valor}`).join(" · ") : "Sem medições"}</p>
            {queixaDaTriagem && <p className="mt-0.5 text-sm text-muted">Queixa na triagem: {queixaDaTriagem}</p>}
          </div>
        )}
        {a.documentos.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Documentos deste atendimento">
            {a.documentos.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/documento?id=${d.id}`}
                  target="_blank"
                  rel="noopener"
                  className={`pill min-h-11 px-3.5 ${d.anulado ? "line-through hover:text-ink" : "bg-strong text-on-strong hover:opacity-90"}`}
                  aria-label={`${tituloDocumento(d.tipo, d.numero)}${d.anulado ? ", anulado" : ""}. Abrir para imprimir`}
                >
                  {tituloDocumento(d.tipo, d.numero)}{d.anulado ? " · anulado" : ""}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ListaEmendas emendas={a.emendas} />
        {a.concluido_em === null && <p className="text-sm font-medium text-accent-text">Este atendimento ainda está em curso.</p>}
      </div>
    </details>
  );
}

/** `historico` vem com o mais recente primeiro. O primeiro cartão abre-se sozinho. */
export function Historico({ historico, vazio = "É a primeira visita." }: { historico: AtendimentoHistorico[]; vazio?: string }) {
  if (historico.length === 0) return <p className="card p-4 text-[15px] text-muted">{vazio}</p>;
  return (
    <ul className="space-y-2">
      {historico.map((a, i) => (
        <li key={a.id}><Visita a={a} aberta={i === 0} /></li>
      ))}
    </ul>
  );
}
