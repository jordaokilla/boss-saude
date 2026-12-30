"use client";
import { useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { FORMA, diaLongo, hoje, kz, somarDias } from "@/lib/formato";
import type { Eu, FechoDoDia, Forma, ParaConferir, SeguroPorCobrar } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";

/** «2026-11» → «Novembro de 2026». */
function mesLongo(mes: string): string {
  const t = new Intl.DateTimeFormat("pt-AO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-15T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return (
    <div className="card p-4">
      <dt className="text-xs font-bold tracking-wider text-muted uppercase">{rotulo}</dt>
      <dd className="mt-1 font-display text-2xl font-extrabold break-words">{valor}</dd>
      {nota && <dd className="text-xs text-muted">{nota}</dd>}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3 py-3 text-[15px]">
      <dt>{rotulo}</dt>
      <dd className="shrink-0 font-semibold whitespace-nowrap">{valor}</dd>
    </div>
  );
}

function Numeros({ f, comSeguros, comPacotes }: { f: FechoDoDia; comSeguros: boolean; comPacotes: boolean }) {
  // O que a casa não tem ligado só aparece se ainda houver números para mostrar.
  const seguros = comSeguros || f.seguro > 0;
  const pacotes = comPacotes || f.sessoes_por_fazer > 0 || f.pacotes_vendidos > 0 || f.sessoes_de_pacote > 0;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Recebido" valor={kz(f.recebido)} nota={f.facturas === 1 ? "1 factura" : `${f.facturas} facturas`} />
        {seguros && <Numero rotulo="Por cobrar ao seguro" valor={kz(f.seguro)} />}
        <Numero rotulo="Atendidos por pagar" valor={kz(f.por_pagar.valor)} nota={f.por_pagar.quantas === 0 ? "Tudo o que foi atendido está pago" : f.por_pagar.quantas === 1 ? "1 atendimento por receber" : `${f.por_pagar.quantas} atendimentos por receber`} />
        {pacotes && <Numero rotulo="Sessões pagas por fazer" valor={String(f.sessoes_por_fazer)} nota="Em pacotes já vendidos" />}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <section className="card px-4 pt-4 pb-1" aria-labelledby="fd-formas">
            <h3 id="fd-formas" className="text-[15px] font-bold">Por forma de pagamento</h3>
            <dl className="mt-1 divide-y divide-divider">
              {(Object.keys(FORMA) as Forma[]).map((forma) => <Linha key={forma} rotulo={FORMA[forma]} valor={kz(f.por_forma[forma] ?? 0)} />)}
            </dl>
          </section>

          <section className="card px-4 pt-4 pb-1" aria-labelledby="fd-prof">
            <h3 id="fd-prof" className="text-[15px] font-bold">Por profissional</h3>
            {f.por_profissional.length === 0 ? (
              <p className="py-3 text-sm text-muted">Ninguém atendeu neste dia.</p>
            ) : (
              <>
                <p className="mt-1 text-xs text-muted">Atendimentos concluídos e valor dos serviços já recebidos{seguros ? ", com a parte do seguro" : ""}.</p>
                <ul className="mt-1 divide-y divide-divider">
                  {f.por_profissional.map((p) => (
                    <li key={p.user_id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-[15px] font-medium break-words">{p.nome}</p>
                        <p className="text-sm text-muted">{p.atendidas === 1 ? "1 atendida" : `${p.atendidas} atendidas`}</p>
                      </div>
                      <span className="shrink-0 text-[15px] font-semibold whitespace-nowrap">{kz(p.valor)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="card px-4 pt-4 pb-1" aria-labelledby="fd-dia">
            <h3 id="fd-dia" className="text-[15px] font-bold">Atendimento</h3>
            <dl className="mt-1 divide-y divide-divider">
              <Linha rotulo="Marcações" valor={String(f.marcacoes)} />
              <Linha rotulo="Atendidas" valor={String(f.atendidas)} />
              <Linha rotulo="Faltas" valor={String(f.faltas)} />
              <Linha rotulo="Canceladas" valor={String(f.canceladas)} />
              <Linha rotulo="Tempo médio de espera" valor={f.espera_media_min === null ? "Sem dados" : `${f.espera_media_min} min`} />
            </dl>
          </section>

          <section className="card px-4 pt-4 pb-1" aria-labelledby="fd-pacotes">
            <h3 id="fd-pacotes" className="text-[15px] font-bold">{pacotes ? "Pacotes e dispensas" : "Dispensas"}</h3>
            <dl className="mt-1 divide-y divide-divider">
              {pacotes && <Linha rotulo="Pacotes vendidos" valor={String(f.pacotes_vendidos)} />}
              {pacotes && <Linha rotulo="Sessões de pacote feitas" valor={String(f.sessoes_de_pacote)} />}
              <Linha rotulo="Sem cobrança" valor={String(f.sem_cobranca)} />
            </dl>
            {(f.sem_cobranca_lista ?? []).length > 0 && (
              <ul className="divide-y divide-divider border-t border-divider">
                {(f.sem_cobranca_lista ?? []).map((s) => (
                  <li key={s.marcacao_id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium break-words">{s.pessoa} · {s.servico}</p>
                      <p className="text-sm text-muted break-words">{s.motivo}{s.por ? ` · ${s.por}` : ""}</p>
                    </div>
                    <span className="shrink-0 text-[15px] font-semibold whitespace-nowrap">{kz(s.valor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(f.por_pagar_lista ?? []).length > 0 && (
            <section className="card px-4 pt-4 pb-1" aria-labelledby="fd-por-pagar">
              <h3 id="fd-por-pagar" className="text-[15px] font-bold">Atendidos por pagar</h3>
              <p className="mt-1 text-xs text-muted">Concluídos neste dia e ainda sem factura. Confirme com a recepção.</p>
              <ul className="mt-1 divide-y divide-divider">
                {(f.por_pagar_lista ?? []).map((s) => (
                  <li key={s.marcacao_id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium break-words">{s.pessoa}</p>
                      <p className="text-sm text-muted break-words">{s.servico}{s.profissional ? ` · ${s.profissional}` : ""}</p>
                    </div>
                    <span className="shrink-0 text-[15px] font-semibold whitespace-nowrap">{kz(s.valor)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * O que o gerente tem de conferir neste dia: serviços sem cobrança, seguro acima do habitual, cancelados depois de a
 * pessoa chegar e avisos das facturas feitas sem internet. «Conferido» não apaga nada: fica quem conferiu.
 */
function ParaConferirCartao({ itens, onMudou }: { itens: ParaConferir[]; onMudou: () => Promise<void> | void }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const porVer = itens.filter((c) => !c.visto).length;
  return (
    <section className="card px-4 pt-4 pb-1" aria-labelledby="fd-conferir">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="fd-conferir" className="text-[15px] font-bold">Para conferir</h3>
        {itens.length > 0 && <span className="pill">{porVer > 0 ? (porVer === 1 ? "1 por ver" : `${porVer} por ver`) : "Tudo visto"}</span>}
      </div>
      {itens.length === 0 ? (
        <p className="py-3 text-sm text-muted">Nada para conferir neste dia.</p>
      ) : (
        <ul className="mt-1 divide-y divide-divider">
          {itens.map((c) => (
            <li key={c.id} className="py-3">
              <p className={`text-[15px] break-words ${c.visto ? "text-muted" : ""}`}>{c.mensagem}</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-sm text-muted">
                  {c.hora}{c.por ? ` · ${c.por}` : ""}{c.valor !== null ? ` · ${kz(c.valor)}` : ""}
                  {c.visto ? ` · Conferido${c.visto_por ? ` por ${c.visto_por}` : ""}` : ""}
                </p>
                {!c.visto && (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-11 px-3 text-sm"
                    disabled={ocupado !== null}
                    onClick={async () => {
                      setOcupado(c.id);
                      setErro(null);
                      try {
                        await api.conferido(c.id);
                        await onMudou();
                      } catch (err) {
                        setErro(mensagem(err));
                      } finally {
                        setOcupado(null);
                      }
                    }}
                  >
                    <Check size={16} aria-hidden /> {ocupado === c.id ? "A guardar…" : "Conferido"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Erro>{erro}</Erro>
    </section>
  );
}

function PorCobrarAsSeguradoras({ pulso }: { pulso: number }) {
  const { dados, erro, recarregar } = useDados<SeguroPorCobrar[]>(() => api.segurosPorCobrar(), String(pulso));
  return (
    <section className="card p-4" aria-labelledby="fd-seguros">
      <h3 id="fd-seguros" className="text-[15px] font-bold">Por cobrar às seguradoras</h3>
      <p className="mt-1 text-sm text-muted">A factura do mês para cada seguradora chega numa fase seguinte; por agora emite-se no BOSS.</p>
      {!dados && !erro && <p className="py-3 text-sm text-muted" role="status">A carregar…</p>}
      {!dados && erro && <div className="mt-3"><ErroDeCarga erro={erro} onTentar={() => void recarregar()} /></div>}
      {dados && dados.length === 0 && <p className="pt-3 text-[15px]">Não há nada por cobrar às seguradoras.</p>}
      {dados && dados.length > 0 && (
        <ul className="mt-2 divide-y divide-divider">
          {dados.map((s) => (
            <li key={`${s.seguradora_id}-${s.mes}`} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[15px] font-medium break-words">{s.nome}</p>
                <p className="text-sm text-muted">{mesLongo(s.mes)} · {s.contas === 1 ? "1 conta" : `${s.contas} contas`}</p>
              </div>
              <span className="shrink-0 text-[15px] font-semibold whitespace-nowrap">{kz(s.valor)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * O fecho do dia, só para quem gere: o que entrou, como entrou, o que ficou por cobrar e o que se atendeu.
 * `pulso` muda sempre que a casa mexe (tempo real): os números voltam a carregar sem apagar os que estão à vista.
 */
export function Fecho({ eu, pulso }: { eu: Eu; pulso: number }) {
  const [hojeDia] = useState(hoje);
  const [dia, setDia] = useState(hojeDia);
  const { dados, erro, recarregar } = useDados(() => api.fechoDoDia(dia), `${dia}|${pulso}`);
  // Ao mudar de dia, os números do dia anterior não se mostram como se fossem os do novo.
  const fecho = dados && dados.dia === dia ? dados : null;
  const comSeguros = eu.casa?.funcoes.seguros ?? false;

  return (
    <div className="space-y-4">
      <div>
        <label className="field-label" htmlFor="fd-escolher">Dia do fecho</label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost min-w-12 px-3" aria-label="Dia anterior" onClick={() => setDia(somarDias(dia, -1))}><ChevronLeft size={18} aria-hidden /></button>
          <input id="fd-escolher" className="field min-w-0 flex-1 sm:w-44 sm:flex-none" type="date" value={dia} max={hojeDia} onChange={(e) => setDia(e.target.value || hojeDia)} />
          <button type="button" className="btn btn-ghost min-w-12 px-3" aria-label="Dia seguinte" disabled={dia >= hojeDia} onClick={() => setDia(somarDias(dia, 1))}><ChevronRight size={18} aria-hidden /></button>
          {dia !== hojeDia && <button type="button" className="btn btn-ghost" onClick={() => setDia(hojeDia)}>Hoje</button>}
        </div>
      </div>
      <h2 className="font-display text-lg font-bold">{dia === hojeDia ? "Hoje · " : ""}{diaLongo(dia)}</h2>

      {fecho?.para_conferir && <ParaConferirCartao itens={fecho.para_conferir} onMudou={recarregar} />}
      {fecho ? <Numeros f={fecho} comSeguros={comSeguros} comPacotes={eu.casa?.funcoes.pacotes ?? false} /> : erro ? <ErroDeCarga erro={erro} onTentar={() => void recarregar()} /> : <Carregar />}
      {comSeguros && <PorCobrarAsSeguradoras pulso={pulso} />}
    </div>
  );
}
