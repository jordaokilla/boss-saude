"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw } from "lucide-react";
import { hora, hoje } from "@/lib/formato";
import { arrumar, enviarFila, porEnviar } from "@/lib/sem-rede/fila";
import { instalarNavegacaoSemRede } from "@/lib/sem-rede/navegacao";
import { useFila, useLigacao } from "@/lib/sem-rede/react";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * A faixa «sem internet» por baixo do cabeçalho: diz que não há ligação e o que se pode fazer, quantos registos
 * faltam enviar e, depois de enviados, os que não ficaram exactamente como se fizeram.
 */
export function FaixaSemRede() {
  const ligado = useLigacao();
  const fila = useFila();
  const [aberta, setAberta] = useState(false);
  useEffect(() => instalarNavegacaoSemRede(), []);

  const pendentes = porEnviar(fila);
  const problemas = fila.filter((a) => a.estado === "aviso" || a.estado === "recusado");
  const feitas = fila.filter((a) => a.estado === "feito");

  if (ligado && pendentes.length === 0 && problemas.length === 0 && feitas.length === 0) return null;

  return (
    <div className="print:hidden" role="status" aria-live="polite">
      {!ligado && (
        <div className="border-b border-line bg-strong text-on-strong">
          <div className="container-x py-2.5 text-sm">
            <p className="flex items-center gap-2">
              <CloudOff size={16} aria-hidden className="shrink-0" />
              <span className="font-semibold">Sem internet</span>
              {pendentes.length > 0 && <span className="pill ml-auto bg-surface text-ink">{pendentes.length} por enviar</span>}
            </p>
            <p className="mt-0.5 opacity-90">Pode consultar a agenda e a fila de hoje, fazer a triagem e as notas de quem já estava na fila e, na caixa, receber com a Factura-Recibo emitida neste aparelho. Fica tudo cifrado e segue quando a ligação voltar: não saia da conta antes disso. Marcar, chamar e concluir esperam pela ligação.</p>
          </div>
        </div>
      )}
      {ligado && pendentes.length > 0 && (
        <div className="border-b border-line bg-accent-soft text-accent-text">
          <div className="container-x flex items-center gap-2 py-2.5 text-sm font-medium">
            <RefreshCw size={15} aria-hidden className="shrink-0 animate-spin" />
            A enviar ao BOSS {plural(pendentes.length, "registo feito sem internet", "registos feitos sem internet")}…
          </div>
        </div>
      )}
      {(problemas.length > 0 || (ligado && feitas.length > 0)) && (
        <div className={`border-b border-line ${problemas.length > 0 ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}`}>
          <div className="container-x py-2.5 text-sm">
            <button type="button" className="flex min-h-11 w-full items-center gap-2 text-left font-medium" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
              {problemas.length > 0 ? <AlertTriangle size={15} aria-hidden className="shrink-0" /> : <CheckCircle2 size={15} aria-hidden className="shrink-0" />}
              <span className="flex-1">
                {problemas.length > 0
                  ? `${plural(problemas.length, "registo feito sem internet precisa", "registos feitos sem internet precisam")} da sua atenção.`
                  : `${plural(feitas.length, "registo feito sem internet chegou", "registos feitos sem internet chegaram")} ao BOSS.`}
              </span>
              <span className="font-bold underline">{aberta ? "Fechar" : "Ver"}</span>
            </button>
            {aberta && (
              <ul className="mt-2 space-y-2 text-ink">
                {[...problemas, ...feitas].map((a) => (
                  <li key={a.id} className="card flex items-start justify-between gap-3 p-3">
                    <span className="min-w-0">
                      <span className="block font-semibold">{a.descricao}</span>
                      <span className="block text-xs text-muted">
                        Feito às {hora(a.feita_em)}
                        {a.enviado_em ? ` · chegou às ${hora(a.enviado_em)}` : ""}
                      </span>
                      {a.mensagem && <span className={`mt-1 block text-sm ${a.estado === "recusado" ? "font-semibold text-danger" : ""}`}>{a.mensagem}</span>}
                    </span>
                    <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => void arrumar(a.id)}>Percebi</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {ligado && pendentes.length > 0 && <TentarAgora />}
    </div>
  );
}

/** Ao montar com ligação e coisas por enviar, tenta já (por exemplo, ao abrir a aplicação). */
function TentarAgora() {
  useEffect(() => { void enviarFila(); }, []);
  return null;
}

/** «Sem internet · a mostrar a cópia das 10:42»: por cima dos dados que vieram do aparelho. */
export function AvisoCopia({ em, saude = false }: { em: number | null | undefined; saude?: boolean }) {
  if (!em) return null;
  const iso = new Date(em).toISOString();
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date(em));
  const quando = dia === hoje() ? `das ${hora(iso)}` : `de ${dia.slice(8, 10)}/${dia.slice(5, 7)}, às ${hora(iso)}`;
  return (
    <p className="rounded-xl border border-line bg-divider px-3.5 py-2 text-sm text-muted" role="status">
      Sem internet · a mostrar a cópia {quando}, guardada neste aparelho.{" "}
      {saude ? "Os dados de saúde ficam cifrados e apagam-se ao fim do dia e ao sair da conta." : "Telefones e notas não ficam guardados."}
    </p>
  );
}
