"use client";
// As notas da consulta: queixa, observação, diagnóstico, plano e o retorno. Guardam-se sozinhas.
import { useLayoutEffect, useRef } from "react";
import type { Atendimento } from "@/lib/tipos";
import { BOTAO_PEQUENO } from "./comum";
import type { CampoTexto, Notas } from "./useNotas";

/** «A guardar…», «Guardado às 09:12» ou o erro, com «Tentar de novo». */
export function LinhaDaGuarda({ notas }: { notas: Notas }) {
  const e = notas.estado;
  if (e.fase === "erro") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-danger-soft px-4 py-3" role="alert">
        <p className="text-sm font-medium text-danger">Não ficou guardado. {e.erro}</p>
        <button type="button" className={BOTAO_PEQUENO} onClick={() => void notas.guardarAgora()}>Tentar de novo</button>
      </div>
    );
  }
  const texto = e.fase === "a_guardar" ? "A guardar…" : notas.haPendentes ? "Por guardar…" : e.fase === "guardado" ? `Guardado às ${e.as}` : e.fase === "no_aparelho" ? `Sem internet · guardado neste aparelho às ${e.as}, cifrado. Segue para o BOSS quando a ligação voltar.` : "Guarda sozinho enquanto escreve.";
  return <p className="text-xs text-muted" role="status" aria-live="polite">{texto}</p>;
}

/** Um campo de texto grande, com rótulo. */
export function CampoGrande({ id, rotulo, notas, campo, linhas, max, exemplo }: { id: string; rotulo: string; notas: Notas; campo: CampoTexto; linhas: number; max: number; exemplo?: string }) {
  const valor = notas.valores[campo];
  // A caixa cresce com o texto (o ditado do BOSS AI pode trazer várias linhas de uma vez).
  const caixa = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [valor]);
  return (
    <div>
      <label className="field-label" htmlFor={id}>{rotulo}</label>
      <textarea ref={caixa} id={id} className="field resize-none overflow-hidden" rows={linhas} maxLength={max} placeholder={exemplo} value={valor} onChange={(e) => notas.mudar(campo, e.target.value)} />
    </div>
  );
}

/** Notas que já não se mudam: só o que foi escrito. */
export function NotasLidas({ itens, vazio }: { itens: { rotulo: string; texto: string | null | undefined }[]; vazio: string }) {
  const escritos = itens.filter((i) => i.texto);
  if (escritos.length === 0) return <p className="text-sm text-muted">{vazio}</p>;
  return (
    <dl className="space-y-3">
      {escritos.map((i) => (
        <div key={i.rotulo}>
          <dt className="text-xs font-semibold text-muted">{i.rotulo}</dt>
          <dd className="mt-0.5 text-[15px] whitespace-pre-wrap">{i.texto}</dd>
        </div>
      ))}
    </dl>
  );
}

export function NotasConsulta({ notas, editavel, atendimento }: { notas: Notas; editavel: boolean; atendimento: Atendimento }) {
  if (!editavel) {
    return (
      <section className="card p-4" aria-labelledby="notas-titulo">
        <h2 id="notas-titulo" className="font-display text-base font-bold">Notas da consulta</h2>
        <div className="mt-3">
          <NotasLidas
            vazio="Esta consulta não tem notas."
            itens={[
              { rotulo: "Queixa", texto: atendimento.queixa },
              { rotulo: "Observação", texto: atendimento.observacao },
              { rotulo: "Diagnóstico", texto: atendimento.diagnostico },
              { rotulo: "Plano", texto: atendimento.plano },
              { rotulo: "Retorno", texto: atendimento.retorno_dias ? `Voltar daqui a ${atendimento.retorno_dias} ${atendimento.retorno_dias === 1 ? "dia" : "dias"}` : null },
            ]}
          />
        </div>
      </section>
    );
  }
  return (
    <section className="card space-y-4 p-4" aria-labelledby="notas-titulo">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="notas-titulo" className="font-display text-base font-bold">Notas da consulta</h2>
        <p className="text-xs text-muted">A recepção não lê estas notas.</p>
      </div>
      <CampoGrande id="n-queixa" rotulo="Queixa" notas={notas} campo="queixa" linhas={2} max={4000} />
      <CampoGrande id="n-observacao" rotulo="Observação" notas={notas} campo="observacao" linhas={4} max={8000} />
      <CampoGrande id="n-diagnostico" rotulo="Diagnóstico" notas={notas} campo="diagnostico" linhas={2} max={2000} />
      <CampoGrande id="n-plano" rotulo="Plano" notas={notas} campo="plano" linhas={3} max={4000} />
      <div>
        <label className="field-label" htmlFor="n-retorno">Voltar daqui a<span className="sr-only"> quantos dias</span></label>
        <div className="flex items-center gap-2">
          <input
            id="n-retorno"
            className="field w-28"
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={notas.valores.retorno}
            onChange={(e) => notas.mudar("retorno", e.target.value.replace(/\D/g, ""))}
            aria-describedby="n-retorno-ajuda"
            aria-invalid={notas.retornoInvalido}
          />
          <span className="text-[15px] text-muted">dias</span>
        </div>
        <p id="n-retorno-ajuda" className={`hint ${notas.retornoInvalido ? "font-medium text-danger" : ""}`}>
          {notas.retornoInvalido ? "O retorno vai de 1 a 730 dias." : "Opcional. A recepção vê só este pedido, para marcar o retorno."}
        </p>
      </div>
      <LinhaDaGuarda notas={notas} />
    </section>
  );
}
