import { diaCurto } from "@/lib/formato";
import type { Triagem } from "@/lib/tipos";

/** Um número como se escreve em Angola: «36,8». */
export function numero(n: number | null | undefined): string {
  return n === null || n === undefined ? "" : String(n).replace(".", ",");
}

/** Uma célula: o valor, ou a marca de «não se mediu». */
function Valor({ texto, className = "" }: { texto: string | null; className?: string }) {
  return (
    <td className={`py-2 font-semibold whitespace-nowrap ${className}`}>
      {texto ?? (
        <>
          <span className="text-muted" aria-hidden>—</span>
          <span className="sr-only">não se mediu</span>
        </>
      )}
    </td>
  );
}

/**
 * As medições das visitas anteriores (data, tensão, temperatura e peso), da mais recente para a mais antiga,
 * para se ver a evolução ao lado do que se mede hoje.
 */
export function MedicoesAnteriores({ sinais, className = "" }: { sinais: Triagem[]; className?: string }) {
  if (sinais.length === 0) return null;
  const linhas = [...sinais].reverse().slice(0, 5);
  return (
    <section className={`card p-4 ${className}`} aria-label="Medições anteriores">
      <h2 className="font-display text-base font-bold">Medições anteriores</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th scope="col" className="py-1.5 pr-3 font-semibold">Data</th>
              <th scope="col" className="py-1.5 pr-3 font-semibold">Tensão</th>
              <th scope="col" className="py-1.5 pr-3 font-semibold">Temperatura</th>
              <th scope="col" className="py-1.5 font-semibold">Peso</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider border-t border-divider">
            {linhas.map((s) => (
              <tr key={s.marcacao_id}>
                <th scope="row" className="py-2 pr-3 font-normal whitespace-nowrap text-muted">{diaCurto(s.feita_em)}</th>
                <Valor className="pr-3" texto={s.tensao_sis !== null && s.tensao_dia !== null ? `${numero(s.tensao_sis)}/${numero(s.tensao_dia)}` : null} />
                <Valor className="pr-3" texto={s.temperatura !== null ? `${numero(s.temperatura)} °C` : null} />
                <Valor texto={s.peso !== null ? `${numero(s.peso)} kg` : null} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
