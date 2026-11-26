"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { useAoVivo, useDados } from "@/lib/aoVivo";
import { FORMA, diaLongo, hoje, kz } from "@/lib/formato";
import { centimos } from "@/lib/partes";
import type { ContaDoDia, Eu, Marcacao, Pagamento, PessoaResumo } from "@/lib/tipos";
import { Carregar, ErroDeCarga, Moldura } from "@/components/Moldura";
import { EtiquetaEstado } from "@/components/Etiquetas";
import { BotaoTalao } from "@/components/BotaoTalao";
import { Fecho } from "@/components/conta/Fecho";

type Separador = "receber" | "recebido" | "fecho";

interface PorReceber {
  pessoa: PessoaResumo;
  marcacoes: Marcacao[];
  /** Já foi atendida em pelo menos um serviço: é quem está pronto para pagar. */
  atendida: boolean;
}

/** O que há por pagar hoje, por pessoa: primeiro quem já foi atendido, depois por hora. */
function porPessoa(marcacoes: Marcacao[]): PorReceber[] {
  const grupos = new Map<string, PorReceber>();
  for (const m of marcacoes) {
    if (m.pagamento !== "por_pagar") continue;
    const g = grupos.get(m.pessoa.id) ?? { pessoa: m.pessoa, marcacoes: [], atendida: false };
    g.marcacoes.push(m);
    if (m.estado === "concluida") g.atendida = true;
    grupos.set(m.pessoa.id, g);
  }
  const lista = [...grupos.values()];
  for (const g of lista) g.marcacoes.sort((a, b) => a.inicio.localeCompare(b.inicio));
  return lista.sort((a, b) => Number(b.atendida) - Number(a.atendida) || a.marcacoes[0].inicio.localeCompare(b.marcacoes[0].inicio));
}

/** «Multicaixa», ou «Numerário 8 000 Kz + Multicaixa 10 000 Kz» quando foi pago em partes. */
function formasDe(pagamentos: Pagamento[]): string {
  if (pagamentos.length === 0) return "";
  if (pagamentos.length === 1) return FORMA[pagamentos[0].forma];
  return pagamentos.map((g) => `${FORMA[g.forma]} ${kz(g.valor)}`).join(" + ");
}

function PorReceberLista({ grupos }: { grupos: PorReceber[] }) {
  if (grupos.length === 0) {
    return (
      <div className="card p-5">
        <p className="text-[15px] font-semibold">Não há nada por receber.</p>
        <p className="mt-1 text-sm text-muted">Quem chega à recepção aparece aqui, com os serviços que tem por pagar.</p>
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-muted">{grupos.length === 1 ? "1 pessoa com serviços por pagar hoje." : `${grupos.length} pessoas com serviços por pagar hoje.`}</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {grupos.map((g) => (
          <li key={g.pessoa.id} className="card flex flex-col gap-3 p-4">
            <div className="min-w-0">
              <p className="text-[15px] font-bold break-words">{g.pessoa.nome}</p>
              <p className="text-xs text-muted">Processo n.º {g.pessoa.processo}</p>
            </div>
            <ul className="space-y-2">
              {g.marcacoes.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0 text-sm break-words"><span className="text-muted">{m.inicio} ·</span> {m.servico.nome}</span>
                  <EtiquetaEstado estado={m.estado} />
                </li>
              ))}
            </ul>
            <Link href={`/conta?p=${g.pessoa.id}`} className={`btn mt-auto w-full ${g.atendida ? "btn-primary" : "btn-ghost"}`}>Abrir a conta</Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function RecebidoLista({ contas, largura }: { contas: ContaDoDia[]; largura: 58 | 80 }) {
  const recebido = contas.reduce((t, c) => t + centimos(c.pago), 0) / 100;
  const seguro = contas.reduce((t, c) => t + centimos(c.seguro), 0) / 100;
  return (
    <>
      <div className="card flex flex-wrap items-end justify-between gap-x-4 gap-y-1 p-4">
        <div>
          <p className="text-xs font-bold tracking-wider text-muted uppercase">Recebido hoje</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{kz(recebido)}</p>
        </div>
        <p className="text-sm text-muted">
          {contas.length === 1 ? "1 conta" : `${contas.length} contas`}
          {seguro > 0 ? ` · ${kz(seguro)} para o seguro` : ""}
        </p>
      </div>
      {contas.length === 0 ? (
        <p className="card p-5 text-[15px] text-muted">Ainda não se recebeu nada hoje.</p>
      ) : (
        <ul className="card divide-y divide-divider px-4">
          {contas.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold break-words"><span className="font-normal text-muted">{c.hora} ·</span> {c.pessoa.nome}</p>
                {(c.linhas ?? []).length > 0 && <p className="text-sm break-words text-muted">{c.linhas.join(", ")}</p>}
                <p className="text-sm break-words text-muted">
                  {c.factura_numero ? <span className="font-mono text-ink">{c.factura_numero}</span> : "Sem factura à pessoa"}
                  {c.pagamentos.length > 0 ? ` · ${formasDe(c.pagamentos)}` : ""}
                </p>
                {c.seguro > 0 && <p className="text-sm font-medium">Ficou para o seguro: {kz(c.seguro)}</p>}
              </div>
              <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                <span className="font-display text-lg font-bold whitespace-nowrap">{kz(c.pago)}</span>
                {c.factura_numero && <div className="shrink-0"><BotaoTalao conta={c.id} largura={largura} className="btn btn-ghost btn-sm min-h-11" /></div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** A caixa da recepção: o que há por receber hoje, o que já se recebeu e, para quem gere, o fecho do dia. */
export function Caixa({ eu }: { eu: Eu }) {
  const gerente = eu.papel === "gerente";
  const router = useRouter();
  const pedido = useSearchParams().get("t");
  const t: Separador = pedido === "recebido" ? "recebido" : pedido === "fecho" && gerente ? "fecho" : "receber";

  const { dados: agenda, erro: erroAgenda, recarregar: recarregarAgenda } = useDados(() => api.agenda(hoje()));
  const { dados: contas, erro: erroContas, recarregar: recarregarContas } = useDados(() => api.contasDoDia());
  /** Muda a cada aviso da casa: o fecho do dia volta a carregar com ele. */
  const [pulso, setPulso] = useState(0);
  const actualizar = useCallback(() => {
    void recarregarAgenda();
    void recarregarContas();
    setPulso((p) => p + 1);
  }, [recarregarAgenda, recarregarContas]);
  useAoVivo(eu.company_id, actualizar);

  const grupos = agenda ? porPessoa(agenda.marcacoes) : null;
  const separadores: { id: Separador; nome: string }[] = [
    { id: "receber", nome: grupos && grupos.length > 0 ? `Por receber (${grupos.length})` : "Por receber" },
    { id: "recebido", nome: "Recebido hoje" },
    ...(gerente ? [{ id: "fecho" as const, nome: "Fecho do dia" }] : []),
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="h-title">Caixa</h1>
        {agenda && <p className="text-sm text-muted">{diaLongo(agenda.dia)}</p>}
      </div>
      <div className="flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Áreas da caixa">
        {separadores.map((s) => (
          <button key={s.id} type="button" role="tab" id={`cx-${s.id}`} aria-selected={t === s.id} aria-controls="cx-painel" onClick={() => router.replace(`/caixa?t=${s.id}`)} className={`tab min-h-11 px-3 text-[13px] sm:px-3.5 sm:text-sm ${t === s.id ? "tab-on" : ""}`}>
            {s.nome}
          </button>
        ))}
      </div>

      <div className="space-y-4" role="tabpanel" id="cx-painel" aria-labelledby={`cx-${t}`}>
        {t === "receber" && (
          grupos ? <PorReceberLista grupos={grupos} />
          : erroAgenda ? <ErroDeCarga erro={erroAgenda} onTentar={() => void recarregarAgenda()} />
          : <Carregar />
        )}
        {t === "recebido" && (
          contas ? <RecebidoLista contas={contas} largura={eu.casa?.largura_talao ?? 80} />
          : erroContas ? <ErroDeCarga erro={erroContas} onTentar={() => void recarregarContas()} />
          : <Carregar />
        )}
        {t === "fecho" && <Fecho eu={eu} pulso={pulso} />}
      </div>
    </div>
  );
}

export function PaginaCaixa() {
  return <Moldura papeis={["recepcao", "gerente"]}>{(eu) => <Caixa eu={eu} />}</Moldura>;
}
