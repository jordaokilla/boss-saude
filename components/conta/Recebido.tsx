"use client";
import Link from "next/link";
import { CalendarPlus, CheckCircle2 } from "lucide-react";
import { FORMA, kz } from "@/lib/formato";
import type { PacotePessoa, PessoaResumo, Recibo } from "@/lib/tipos";
import { BotaoTalao } from "@/components/BotaoTalao";
import { ImprimirOuEnviar } from "@/components/ImprimirOuEnviar";
import { saldoDe } from "./Pacotes";

/** «daqui a 15 dias», «daqui a 1 dia». */
export function daquiA(dias: number): string {
  return dias === 1 ? "daqui a 1 dia" : `daqui a ${dias} dias`;
}

/**
 * Depois de receber: o que a base registou (os valores são os dela, não os do ecrã), o talão e o passo seguinte.
 * `comprados` são os pacotes que nasceram neste pagamento; `ficam` os serviços que continuam por pagar.
 */
export function Recebido({ pessoa, recibo, comprados, retorno, ficam, largura, onContinuar }: { pessoa: PessoaResumo; recibo: Recibo; comprados: PacotePessoa[]; retorno: number | null; ficam: number; largura: 58 | 80; onContinuar: () => void }) {
  const comFactura = recibo.invoice_id !== null;
  return (
    <div className="mx-auto max-w-md">
      <div className="card p-6">
        <div className="text-center" role="status">
          <CheckCircle2 size={40} className="mx-auto text-success" aria-hidden />
          <h1 className="h-title mt-3">{recibo.pago > 0 ? "Recebido" : "Registado"}</h1>
          <p className="mt-1 text-[15px] text-muted">{pessoa.nome} · Processo n.º {pessoa.processo}</p>
        </div>

        {recibo.factura_numero && (
          <p className="mt-4 rounded-xl bg-divider px-4 py-3 text-center">
            <span className="block text-xs font-semibold text-muted">Factura-Recibo</span>
            <span className="block font-mono text-sm">{recibo.factura_numero}</span>
          </p>
        )}

        <dl className="mt-4 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[15px] font-semibold">A pessoa pagou</dt>
            <dd className="font-display text-2xl font-extrabold whitespace-nowrap">{kz(recibo.pago)}</dd>
          </div>
          {recibo.seguro > 0 && (
            <>
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <dt>Ficou para o seguro</dt>
                <dd className="font-semibold whitespace-nowrap">{kz(recibo.seguro)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 text-sm text-muted">
                <dt>Total da conta</dt>
                <dd className="whitespace-nowrap">{kz(recibo.total)}</dd>
              </div>
            </>
          )}
        </dl>

        {recibo.pagamentos.length > 0 && (
          <section className="mt-4" aria-labelledby="rc-formas">
            <h2 id="rc-formas" className="text-sm font-semibold">{recibo.pagamentos.length === 1 ? "Como foi pago" : `Pago em ${recibo.pagamentos.length} partes`}</h2>
            <ul className="mt-1.5 divide-y divide-divider rounded-xl border border-line px-4">
              {recibo.pagamentos.map((g, i) => (
                <li key={i} className="flex justify-between gap-3 py-2.5 text-[15px]">
                  <span>{FORMA[g.forma]}</span>
                  <span className="shrink-0 font-semibold">{kz(g.valor)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {comprados.length > 0 && (
          <section className="mt-4" aria-labelledby="rc-pacotes">
            <h2 id="rc-pacotes" className="text-sm font-semibold">{comprados.length === 1 ? "Pacote comprado" : "Pacotes comprados"}</h2>
            <ul className="mt-1.5 space-y-2">
              {comprados.map((p) => (
                <li key={p.id} className="rounded-xl bg-accent-soft px-3.5 py-3">
                  <p className="text-[15px] font-semibold">{p.nome}</p>
                  <p className="text-sm font-semibold text-accent-text">{saldoDe(p)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {comFactura ? (
          <>
            <p className="mt-4 text-sm text-muted">A Factura-Recibo já está no BOSS, em Facturas.</p>
            <div className="mt-4">
              <ImprimirOuEnviar
                key={recibo.conta_id}
                esquema="saude"
                chave={recibo.conta_id}
                imprimir={(classe) => <BotaoTalao conta={recibo.conta_id} largura={largura} className={classe} />}
              />
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-[15px] font-semibold text-accent-text">
            {recibo.seguro > 0 ? "Não sai factura à pessoa: fica tudo por cobrar à seguradora." : "Não sai factura: não havia valor a receber."}
          </p>
        )}

        {ficam > 0 && (
          <div className="mt-4 rounded-xl bg-danger-soft px-4 py-3">
            <p className="text-[15px] font-semibold text-danger">{ficam === 1 ? "Fica 1 serviço por pagar nesta conta." : `Ficam ${ficam} serviços por pagar nesta conta.`}</p>
            <button type="button" className="btn btn-strong mt-3 w-full" onClick={onContinuar}>Receber o que falta</button>
          </div>
        )}

        {retorno !== null && <p className="mt-4 text-sm font-semibold text-success">Retorno pedido: {daquiA(retorno)}.</p>}
        <div className={`${retorno !== null ? "mt-2" : "mt-4"} flex flex-col gap-2`}>
          <Link href={`/agenda?pessoa=${pessoa.id}`} className="btn btn-ghost w-full">
            <CalendarPlus size={18} aria-hidden />
            Marcar o retorno
          </Link>
          <Link href="/caixa" className="btn btn-ghost w-full">Voltar à caixa</Link>
        </div>
      </div>
    </div>
  );
}
