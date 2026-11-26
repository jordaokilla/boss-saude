"use client";
import { FORMA } from "@/lib/formato";
import type { Forma } from "@/lib/tipos";

export const FORMAS = Object.keys(FORMA) as Forma[];

/** As três formas de pagamento, para escolher uma. `nome` distingue os grupos quando há mais de um no ecrã. */
export function Formas({ nome, legenda, valor, onMudar, escondida = false, desligado = false }: { nome: string; legenda: string; valor: Forma | null; onMudar: (f: Forma) => void; escondida?: boolean; desligado?: boolean }) {
  return (
    <fieldset disabled={desligado} className="min-w-0">
      <legend className={escondida ? "sr-only" : "field-label"}>{legenda}</legend>
      <div className="grid grid-cols-3 gap-2">
        {FORMAS.map((f) => (
          <label
            key={f}
            className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border px-1 text-center text-[13px] font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${valor === f ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"} ${desligado ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <input type="radio" name={nome} className="sr-only" checked={valor === f} onChange={() => onMudar(f)} />
            {FORMA[f]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
