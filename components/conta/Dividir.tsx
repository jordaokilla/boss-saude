"use client";
import { Minus, Plus } from "lucide-react";
import { kz } from "@/lib/formato";
import { MAX_PARTES, MIN_PARTES, escreverValor, parteNova, type Parte, type Reparticao } from "@/lib/partes";
import { Erro } from "@/components/Moldura";
import { Formas } from "./Formas";

/** Pagamento dividido: em quantas partes, quanto leva cada uma e como é paga. Têm de somar o total a pagar. */
export function Dividir({ partes, contas, onMudar, desligado = false }: { partes: Parte[]; contas: Reparticao; onMudar: (p: Parte[]) => void; desligado?: boolean }) {
  const mudar = (i: number, parte: Partial<Parte>) => onMudar(partes.map((p, j) => (j === i ? { ...p, ...parte } : p)));
  const aMao = partes.some((p) => p.valor !== null && p.valor.trim() !== "");
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold" id="quantas-partes">Em quantas partes</span>
        <div className="flex items-center gap-2" role="group" aria-labelledby="quantas-partes">
          <button type="button" className="btn btn-ghost btn-sm min-h-11 min-w-11 px-2.5" aria-label="Menos uma parte" disabled={desligado || partes.length <= MIN_PARTES} onClick={() => onMudar(partes.slice(0, -1))}><Minus size={16} aria-hidden /></button>
          <span className="w-8 text-center font-display text-lg font-bold" aria-live="polite">{partes.length}</span>
          <button type="button" className="btn btn-ghost btn-sm min-h-11 min-w-11 px-2.5" aria-label="Mais uma parte" disabled={desligado || partes.length >= MAX_PARTES} onClick={() => onMudar([...partes, parteNova()])}><Plus size={16} aria-hidden /></button>
        </div>
      </div>
      <ul className="space-y-2">
        {partes.map((parte, i) => {
          const valor = contas.valores[i];
          return (
            <li key={i} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm font-semibold" htmlFor={`parte-${i}`}>Parte {i + 1}</label>
                <div className="flex items-center gap-2">
                  <input
                    id={`parte-${i}`}
                    className="field min-h-11 w-32 py-1.5 text-right"
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={desligado}
                    value={parte.valor !== null ? parte.valor : valor != null ? escreverValor(valor) : ""}
                    onChange={(e) => mudar(i, { valor: e.target.value })}
                    onBlur={() => parte.valor !== null && parte.valor.trim() === "" && mudar(i, { valor: null })}
                  />
                  <span className="text-sm text-muted">Kz</span>
                </div>
              </div>
              <div className="mt-2.5">
                <Formas nome={`forma-${i}`} legenda={`Como é paga a parte ${i + 1}`} escondida valor={parte.forma} onMudar={(f) => mudar(i, { forma: f })} desligado={desligado} />
              </div>
            </li>
          );
        })}
      </ul>
      {contas.problema === "invalido" && <Erro>Há um valor que não é válido. Escreva só números, acima de zero.</Erro>}
      {contas.problema === "passa" && <Erro>As partes passam o total a pagar{contas.diferenca < 0 ? ` em ${kz(-contas.diferenca / 100)}` : ""}.</Erro>}
      {contas.problema === "falta" && <Erro>Faltam {kz(contas.diferenca / 100)} por distribuir.</Erro>}
      {contas.problema === null && partes.some((p) => !p.forma) && <p className="text-sm font-medium text-muted">Indique como é paga cada parte.</p>}
      {aMao && <button type="button" className="btn btn-ghost btn-sm min-h-11" disabled={desligado} onClick={() => onMudar(partes.map((p) => ({ ...p, valor: null })))}>Repartir por igual</button>}
    </div>
  );
}
