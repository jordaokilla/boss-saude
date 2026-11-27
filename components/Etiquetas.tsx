"use client";
// Etiquetas pequenas que se repetem em vários ecrãs: o estado de uma marcação, a prioridade, o pagamento, a
// senha de chamada e os alertas de saúde. Usam só as cores do sistema (globals.css).
import { ESTADO, PAGAMENTO, PRIORIDADE } from "@/lib/formato";
import type { Alertas, EstadoMarcacao, EstadoPagamento, Prioridade } from "@/lib/tipos";

const COR_ESTADO: Record<EstadoMarcacao, string> = {
  marcada: "bg-divider text-muted",
  confirmada: "bg-success-soft text-success",
  chegou: "bg-accent-soft text-accent-text",
  em_triagem: "bg-accent-soft text-accent-text",
  espera: "bg-accent-soft text-accent-text",
  em_atendimento: "bg-strong text-on-strong",
  concluida: "bg-success-soft text-success",
  faltou: "bg-danger-soft text-danger",
  cancelada: "bg-divider text-muted line-through",
};

export function EtiquetaEstado({ estado }: { estado: EstadoMarcacao }) {
  return <span className={`pill ${COR_ESTADO[estado]}`}>{ESTADO[estado]}</span>;
}

/** Só aparece quando a prioridade não é a normal. */
export function EtiquetaPrioridade({ prioridade }: { prioridade: Prioridade }) {
  if (prioridade === "normal") return null;
  return <span className={`pill ${prioridade === "urgente" ? "bg-danger text-on-strong" : "bg-danger-soft text-danger"}`}>{PRIORIDADE[prioridade]}</span>;
}

export function EtiquetaPagamento({ pagamento }: { pagamento: EstadoPagamento }) {
  if (!pagamento) return null;
  const cor = pagamento === "por_pagar" ? "bg-danger-soft text-danger" : pagamento === "pago" ? "bg-success-soft text-success" : "bg-divider text-muted";
  return <span className={`pill ${cor}`}>{PAGAMENTO[pagamento]}</span>;
}

/** A senha de chamada do dia, em destaque. */
export function Senha({ numero, grande = false }: { numero: number | null; grande?: boolean }) {
  if (numero === null) return null;
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-strong font-display font-bold text-on-strong ${grande ? "h-14 min-w-14 px-2 text-2xl" : "h-10 min-w-10 px-1.5 text-base"}`} aria-label={`Senha ${numero}`}>
      {numero}
    </span>
  );
}

/** Os alertas que a enfermagem e quem atende têm de ter à vista: alergias a vermelho, o resto a neutro. */
export function AlertasDeSaude({ alertas, vazio = "Sem alergias nem doenças registadas." }: { alertas: Alertas; vazio?: string | null }) {
  const itens: { texto: string; perigo: boolean }[] = [
    ...alertas.alergias.map((a) => ({ texto: `Alergia: ${a}`, perigo: true })),
    ...(alertas.gravida ? [{ texto: "Grávida", perigo: true }] : []),
    ...alertas.condicoes.map((c) => ({ texto: c, perigo: false })),
    ...(alertas.grupo_sanguineo ? [{ texto: `Sangue ${alertas.grupo_sanguineo}`, perigo: false }] : []),
  ];
  if (itens.length === 0 && !alertas.medicacao) return vazio ? <p className="text-sm text-muted">{vazio}</p> : null;
  return (
    <div className="space-y-2">
      {itens.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Alertas de saúde">
          {itens.map((i) => (
            <li key={i.texto} className={`pill ${i.perigo ? "bg-danger-soft text-danger" : ""}`}>{i.texto}</li>
          ))}
        </ul>
      )}
      {alertas.medicacao && <p className="text-sm text-muted"><span className="font-semibold text-ink">Medicação habitual:</span> {alertas.medicacao}</p>}
    </div>
  );
}
