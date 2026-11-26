"use client";
import { api } from "@/lib/api";
import { hoje } from "@/lib/formato";
import { ErroDeCarga } from "@/components/Moldura";
import { useDadosPorChave } from "./comum";

export interface HoraEscolhida { user_id: string; nome: string; inicio: string }

/**
 * As horas livres de um serviço num dia, por profissional, como botões. `profissional` nulo mostra todos os
 * que fazem o serviço. Quem escolhe a hora escolhe também o profissional.
 */
export function EscolherHora({ servico, dia, profissional, ignorar = null, escolhida, desligado = false, onEscolher }: {
  servico: string;
  dia: string;
  profissional: string | null;
  /** Ao mudar a hora de uma marcação: as horas que ela própria ocupa contam como livres. */
  ignorar?: string | null;
  escolhida?: HoraEscolhida | null;
  desligado?: boolean;
  onEscolher: (h: HoraEscolhida) => void;
}) {
  const { dados, erro, recarregar } = useDadosPorChave(`${servico}|${dia}|${profissional ?? ""}|${ignorar ?? ""}`, () => api.horasLivres(servico, dia, profissional, ignorar));

  if (!dados) {
    if (erro) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
    return <p className="py-6 text-center text-sm text-muted" role="status">A procurar as horas livres…</p>;
  }
  if (dados.length === 0) {
    return (
      <p className="rounded-xl bg-divider px-4 py-3 text-sm text-muted">
        {dia === hoje() ? "Hoje já não há horas livres para este serviço." : "Não há horas livres neste dia para este serviço."}{" "}
        {profissional ? "Escolha outro dia ou outro profissional." : "Escolha outro dia."}
      </p>
    );
  }
  return (
    <div className="space-y-4">
      {dados.map((p) => (
        <section key={p.user_id} aria-label={`Horas livres de ${p.nome}`}>
          {(!profissional || dados.length > 1) && <h4 className="mb-2 text-sm font-semibold">{p.nome}</h4>}
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {p.horas.map((h) => {
              const activa = escolhida?.user_id === p.user_id && escolhida.inicio === h;
              return (
                <li key={h}>
                  <button
                    type="button"
                    aria-pressed={activa}
                    disabled={desligado}
                    onClick={() => onEscolher({ user_id: p.user_id, nome: p.nome, inicio: h })}
                    className={`min-h-11 w-full rounded-xl border font-display text-sm font-bold transition disabled:opacity-50 ${activa ? "border-strong bg-strong text-on-strong" : "border-line bg-surface hover:border-muted"}`}
                  >
                    {h}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
