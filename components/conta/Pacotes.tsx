"use client";
import { Minus, Plus } from "lucide-react";
import { diaCurto, kz } from "@/lib/formato";
import type { Pacote, PacotePessoa } from "@/lib/tipos";

/** No máximo 10 pacotes de cada vez (a base recusa mais). */
export const MAX_PACOTES = 10;

/** «1 de 3 feitas, faltam 2»; num pacote já todo feito, só «4 de 4 feitas». */
export function saldoDe(p: PacotePessoa): string {
  if (p.faltam <= 0) return `${p.usadas} de ${p.sessoes} feitas`;
  return `${p.usadas} de ${p.sessoes} feitas, ${p.faltam === 1 ? "falta 1" : `faltam ${p.faltam}`}`;
}

const ESTADO_PACOTE: Record<Exclude<PacotePessoa["estado"], "activo">, string> = { terminado: "Terminado", fora_da_validade: "Fora da validade" };

/** Os pacotes que a pessoa já comprou: os activos em destaque, com o saldo; os outros recolhidos. */
export function PacotesDaPessoa({ pacotes, titulo = "Pacotes desta pessoa" }: { pacotes: PacotePessoa[]; titulo?: string }) {
  const activos = pacotes.filter((p) => p.estado === "activo");
  const outros = pacotes.filter((p) => p.estado !== "activo");
  if (pacotes.length === 0) return null;
  return (
    <section className="card p-4" aria-labelledby="pacotes-pessoa">
      <h2 id="pacotes-pessoa" className="text-[15px] font-bold">{titulo}</h2>
      {activos.length === 0 && <p className="mt-2 text-sm text-muted">Não tem nenhum pacote com sessões por fazer.</p>}
      {activos.length > 0 && (
        <ul className="mt-3 space-y-2">
          {activos.map((p) => (
            <li key={p.id} className="rounded-xl bg-accent-soft px-3.5 py-3">
              <p className="text-[15px] font-semibold">{p.nome}</p>
              <p className="text-sm font-semibold text-accent-text">{saldoDe(p)}</p>
              {p.validade && <p className="text-xs text-muted">Válido até {diaCurto(p.validade)}</p>}
            </li>
          ))}
        </ul>
      )}
      {outros.length > 0 && (
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-muted">{outros.length === 1 ? "1 pacote antigo" : `${outros.length} pacotes antigos`}</summary>
          <ul className="divide-y divide-divider">
            {outros.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{p.nome}</p>
                  <p className="text-xs text-muted">{saldoDe(p)}{p.validade ? ` · validade ${diaCurto(p.validade)}` : ""}</p>
                </div>
                {p.estado !== "activo" && <span className="pill">{ESTADO_PACOTE[p.estado]}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Os pacotes que a casa vende: juntar à conta (o mesmo mais de uma vez), ver a quantidade e tirar. */
export function PacotesAVenda({ pacotes, juntos, onMudar, bloqueio, desligado = false }: { pacotes: Pacote[]; juntos: Record<string, number>; onMudar: (j: Record<string, number>) => void; bloqueio: string | null; desligado?: boolean }) {
  if (pacotes.length === 0) return null;
  const total = pacotes.reduce((t, p) => t + (juntos[p.id] ?? 0), 0);
  const cheio = total >= MAX_PACOTES;
  const por = (id: string, q: number) => onMudar({ ...juntos, [id]: Math.max(0, q) });
  const parado = desligado || bloqueio !== null;
  return (
    <section className="card p-4" aria-labelledby="pacotes-venda">
      <h2 id="pacotes-venda" className="text-[15px] font-bold">Pacotes à venda</h2>
      {bloqueio
        ? <p className="mt-2 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger" role="status">{bloqueio}</p>
        : <p className="mt-1 text-sm text-muted">Facturam-se já, com a conta. Cada sessão feita desconta-se sozinha.</p>}
      <ul className="mt-2 divide-y divide-divider">
        {pacotes.map((p) => {
          const q = juntos[p.id] ?? 0;
          const poupa = p.avulso - p.preco;
          return (
            <li key={p.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{p.nome}</p>
                  <p className="text-sm text-muted">{p.sessoes} sessões de {p.servico}{p.validade_dias ? ` · ${p.validade_dias === 1 ? "válido 1 dia" : `válido ${p.validade_dias} dias`}` : ""}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[15px] font-semibold whitespace-nowrap">{kz(p.preco)}</p>
                  <p className="text-xs text-muted">{p.preco === p.preco_sem_iva ? "isento de IVA" : "com IVA"}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                {poupa > 0
                  ? <span className="pill bg-success-soft text-success">Poupa {kz(poupa)} face ao avulso</span>
                  : <span className="text-xs text-muted">Avulso: {kz(p.avulso)}</span>}
                {q === 0 ? (
                  <button type="button" className="btn btn-ghost btn-sm ml-auto min-h-11 shrink-0" disabled={parado || cheio} onClick={() => por(p.id, 1)}>
                    <Plus size={16} aria-hidden />
                    Juntar à conta
                  </button>
                ) : (
                  <div className="ml-auto flex shrink-0 items-center gap-1.5" role="group" aria-label={`Quantidade de ${p.nome}`}>
                    <button type="button" className="btn btn-ghost btn-sm min-h-11 min-w-11 px-2.5" aria-label={`Tirar um ${p.nome}`} disabled={desligado} onClick={() => por(p.id, q - 1)}><Minus size={16} aria-hidden /></button>
                    <span className="w-8 text-center font-display text-lg font-bold" aria-live="polite">{q}</span>
                    <button type="button" className="btn btn-ghost btn-sm min-h-11 min-w-11 px-2.5" aria-label={`Juntar mais um ${p.nome}`} disabled={parado || cheio} onClick={() => por(p.id, q + 1)}><Plus size={16} aria-hidden /></button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {cheio && !bloqueio && <p className="hint">No máximo {MAX_PACOTES} pacotes de cada vez.</p>}
    </section>
  );
}
