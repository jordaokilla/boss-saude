"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { ArrowLeft, CalendarPlus, ChevronRight, HeartPulse, Pencil } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { useAoVivo, useDados } from "@/lib/aoVivo";
import { diaCurto, diaLongo, DOCUMENTO, hora, idade } from "@/lib/formato";
import type { Cliente, DocumentoResumo, Eu, Marcacao, PacotePessoa, PessoaResumo, Seguro } from "@/lib/tipos";
import { useConsentimento } from "@/components/atendimento/BossAI";
import { Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { EtiquetaEstado, EtiquetaPagamento } from "@/components/Etiquetas";
import { linhaDaPessoa, palavras, SEXO } from "@/components/agenda/comum";
import { FormPessoa } from "@/components/agenda/FormPessoa";

function Seccao({ titulo, accao, children }: { titulo: string; accao?: React.ReactNode; children: React.ReactNode }) {
  const id = useId();
  return (
    <section className="card p-4" aria-labelledby={id}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={id} className="font-display text-base font-bold">{titulo}</h2>
        {accao}
      </div>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted">{rotulo}</dt>
      <dd className="min-w-0 text-right text-[15px] font-medium break-words">{children}</dd>
    </div>
  );
}

/** Uma pessoa da família (o responsável ou um dependente), com ligação ao perfil dela. */
function Familiar({ p }: { p: PessoaResumo }) {
  return (
    <Link href={`/pessoa?id=${p.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2.5">
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold">{p.nome}</span>
        <span className="block truncate text-xs text-muted">{linhaDaPessoa(p)}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
    </Link>
  );
}

function LinhaMarcacao({ m, futura }: { m: Marcacao; futura: boolean }) {
  return (
    <li>
      <Link href={`/agenda?dia=${m.dia}`} className="flex items-start justify-between gap-3 py-3">
        <span className="min-w-0">
          <span className="block text-[15px] font-medium">{m.inicio} · {futura ? diaLongo(m.dia) : diaCurto(m.dia)}</span>
          <span className="block text-sm text-muted">{m.servico.nome}</span>
          <span className="block text-xs text-muted">{m.profissional.nome}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <EtiquetaEstado estado={m.estado} />
          <EtiquetaPagamento pagamento={m.pagamento} />
        </span>
      </Link>
    </li>
  );
}

function Pacote({ k }: { k: PacotePessoa }) {
  const saldo = `${k.usadas} de ${k.sessoes} feitas${k.faltam > 0 ? (k.faltam === 1 ? ", falta 1" : `, faltam ${k.faltam}`) : ""}.`;
  const validade = !k.validade ? "Sem prazo de validade." : k.estado === "fora_da_validade" ? `A validade terminou a ${diaCurto(k.validade)}.` : `Válido até ${diaCurto(k.validade)}.`;
  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[15px] font-semibold">{k.nome}</p>
        {k.estado !== "activo" && (
          <span className={`pill ${k.estado === "fora_da_validade" ? "bg-danger-soft text-danger" : ""}`}>{k.estado === "terminado" ? "Terminado" : "Fora da validade"}</span>
        )}
      </div>
      <div className="mt-2 flex gap-1" role="img" aria-label={`${k.usadas} de ${k.sessoes} sessões feitas`}>
        {k.sessoes <= 20 ? (
          Array.from({ length: k.sessoes }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < k.usadas ? "bg-strong" : "bg-line"}`} />)
        ) : (
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-strong" style={{ width: `${Math.min(100, Math.round((k.usadas / k.sessoes) * 100))}%` }} />
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">{saldo} {validade}</p>
    </li>
  );
}

/** A recepção regista, muda ou tira o seguro da pessoa. */
function MudarSeguro({ eu, pessoa, seguro, onGuardado }: { eu: Eu; pessoa: string; seguro: Seguro | null; onGuardado: () => Promise<void> }) {
  const id = useId();
  const { dados, erro: erroDeCarga, recarregar } = useDados(() => api.seguradoras());
  const [seguradora, setSeguradora] = useState(seguro?.seguradora_id ?? "");
  const [numero, setNumero] = useState(seguro?.numero ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function guardar(qual: string | null) {
    setOcupado(true);
    setErro(null);
    try {
      await api.pessoaSeguro(pessoa, qual, qual ? numero.trim() || null : null);
      await onGuardado();
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }

  if (!dados) {
    if (erroDeCarga) return <ErroDeCarga erro={erroDeCarga} onTentar={recarregar} />;
    return <p className="py-6 text-center text-sm text-muted" role="status">A carregar as seguradoras…</p>;
  }
  const activas = dados.filter((s) => s.activa);
  if (activas.length === 0) {
    return (
      <p className="text-[15px] text-muted">
        A casa ainda não tem seguradoras. {eu.papel === "gerente" ? "Junte-as em Gestão, a partir dos clientes do BOSS." : "Peça a quem gere para as juntar em Gestão."}
      </p>
    );
  }
  const escolhida = activas.find((s) => s.id === seguradora);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (seguradora) guardar(seguradora);
      }}
    >
      <div>
        <label className="field-label" htmlFor={`${id}-seg`}>Seguradora</label>
        <select id={`${id}-seg`} className="field" value={seguradora} onChange={(e) => setSeguradora(e.target.value)} required>
          <option value="">Escolha a seguradora</option>
          {activas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        {escolhida && <p className="hint">Costuma cobrir {escolhida.cobertura}% da conta. A percentagem confirma-se ao receber.</p>}
      </div>
      <div>
        <label className="field-label" htmlFor={`${id}-num`}>Número do cartão ou da apólice</label>
        <input id={`${id}-num`} className="field" value={numero} onChange={(e) => setNumero(e.target.value)} maxLength={60} autoComplete="off" />
      </div>
      <Erro>{erro}</Erro>
      <button type="submit" className="btn btn-primary w-full" disabled={ocupado || !seguradora}>{ocupado ? "A guardar…" : "Guardar o seguro"}</button>
      {seguro && <button type="button" className="btn btn-danger w-full" disabled={ocupado} onClick={() => guardar(null)}>Tirar o seguro</button>}
    </form>
  );
}

/** Pede o NIF e liga a pessoa a um cliente do BOSS, para a factura sair no nome dela. */
function FacturaComNif({ pessoa, cliente, onGuardado }: { pessoa: string; cliente: Cliente | null; onGuardado: () => Promise<void> }) {
  const id = useId();
  const [nif, setNif] = useState(cliente?.nif ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // A base quer só letras e algarismos: os espaços, os pontos e os traços que a pessoa escrever saem aqui.
  const limpo = nif.replace(/[\s.\-]/g, "").toUpperCase();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try {
          await api.clienteCriar(pessoa, limpo);
          await onGuardado();
        } catch (err) {
          setErro(mensagem(err));
          setOcupado(false);
        }
      }}
    >
      <div>
        <label className="field-label" htmlFor={`${id}-nif`}>NIF ou número do bilhete</label>
        <input id={`${id}-nif`} className="field" value={nif} onChange={(e) => setNif(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="characters" required />
        <p className="hint">Se já houver no BOSS um cliente com este NIF, a pessoa fica ligada a ele.</p>
      </div>
      <Erro>{erro}</Erro>
      <button type="submit" className="btn btn-primary w-full" disabled={ocupado || limpo.length < 9}>{ocupado ? "A guardar…" : "Guardar o NIF"}</button>
    </form>
  );
}

/** A autorização da pessoa para o BOSS AI ler a sua ficha (o resumo antes do atendimento e as notas ditadas). */
function AutorizacaoIA({ pessoa }: { pessoa: string }) {
  const c = useConsentimento(pessoa, true);
  if (!c.dados || !c.ligada) return c.erro ? <Erro>{c.erro}</Erro> : null;
  const sim = c.dados.ia;
  return (
    <Seccao
      titulo="BOSS AI"
      accao={
        <button type="button" className="btn btn-ghost btn-sm min-h-11" disabled={c.ocupado} onClick={() => void c.mudar(!sim)}>
          {c.ocupado ? "Um momento…" : sim ? "Retirar" : "Registar que autoriza"}
        </button>
      }
    >
      <p className="py-1 text-[15px] font-medium">
        {sim ? `Autorizou${c.dados.ia_em ? ` a ${diaCurto(c.dados.ia_em.slice(0, 10))}` : ""}.` : "Ainda não autorizou."}
      </p>
      <p className="hint">
        Com a autorização, quem a atende pode pedir ao BOSS AI um resumo das visitas anteriores e ditar as notas. Sem ela, nada da ficha segue para o BOSS AI.
      </p>
      <Erro>{c.erro}</Erro>
    </Seccao>
  );
}

function Voltar({ para }: { para: string }) {
  return (
    <Link href="/pessoas" className="btn btn-ghost shrink-0 px-3.5" aria-label={`Voltar a ${para}`}>
      <ArrowLeft size={18} aria-hidden />
    </Link>
  );
}

export function Pessoa({ eu, id }: { eu: Eu; id: string }) {
  const p = palavras(eu.casa?.tipo);
  const guiche = eu.papel === "gerente" || eu.papel === "recepcao";
  const podeMarcar = guiche || eu.papel === "profissional";
  const veSaude = eu.papel === "enfermagem" || eu.atende;
  const suspenso = eu.modulo === "suspenso";
  const funcoes = eu.casa?.funcoes;

  const { dados: pessoa, erro, recarregar, definir } = useDados(() => api.pessoa(id), id);
  // Os documentos para entregar só chegam à recepção e a quem gere.
  const docs = useDados<DocumentoResumo[]>(() => (guiche ? api.documentos(id) : Promise.resolve([])), id);
  useAoVivo(eu.company_id, recarregar);
  const [folha, setFolha] = useState<"editar" | "seguro" | "nif" | null>(null);

  if (!pessoa) {
    if (!erro) return <Carregar />;
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Voltar para={p.plural} />
          <h1 className="h-title">Perfil</h1>
        </div>
        <ErroDeCarga erro={erro} onTentar={recarregar} />
        {eu.papel === "profissional" && <p className="text-sm text-muted">Só pode abrir as pessoas que já atendeu ou que têm marcação consigo.</p>}
      </div>
    );
  }

  const anos = idade(pessoa);
  const porPagar = pessoa.por_pagar ?? 0;
  const clienteProprio = pessoa.cliente && pessoa.billing_client_id === pessoa.cliente.id ? pessoa.cliente : null;
  const temFamilia = !!pessoa.responsavel || pessoa.dependentes.length > 0;
  const mostraSeguro = guiche && (!!funcoes?.seguros || !!pessoa.seguro);
  const mostraPacotes = pessoa.pacotes.length > 0 || !!funcoes?.pacotes;
  const mostraDocs = guiche && (!!funcoes?.receitas || (docs.dados?.length ?? 0) > 0);
  const fechar = async () => {
    await recarregar();
    setFolha(null);
  };

  // No computador, a recepção e quem gere têm ao lado o seguro, a factura e os documentos: as marcações ficam
  // por baixo da identificação. Os outros papéis não têm essas secções, e as marcações ocupam a coluna do lado.
  const marcacoesEPacotes = (
    <>
      <Seccao
        titulo="Marcações"
        accao={pessoa.faltas > 0 && <span className="pill bg-danger-soft text-danger">{pessoa.faltas === 1 ? "1 falta" : `${pessoa.faltas} faltas`}</span>}
      >
        <h3 className="mt-1 text-xs font-bold tracking-wider text-muted uppercase">Próximas</h3>
        {pessoa.proximas.length === 0 ? (
          <p className="py-2 text-sm text-muted">Sem marcações futuras.{podeMarcar && !suspenso ? " Toque em «Marcar» para marcar a próxima." : ""}</p>
        ) : (
          <ul className="divide-y divide-divider">
            {pessoa.proximas.map((m) => <LinhaMarcacao key={m.id} m={m} futura />)}
          </ul>
        )}
        <h3 className="mt-3 text-xs font-bold tracking-wider text-muted uppercase">Anteriores</h3>
        {pessoa.anteriores.length === 0 ? (
          <p className="py-2 text-sm text-muted">Ainda não há marcações anteriores.</p>
        ) : (
          <ul className="divide-y divide-divider">
            {pessoa.anteriores.map((m) => <LinhaMarcacao key={m.id} m={m} futura={false} />)}
          </ul>
        )}
        {pessoa.anteriores.length >= 20 && <p className="hint">Estão à vista as 20 mais recentes.</p>}
        {eu.papel === "profissional" && <p className="hint">Só aparecem as marcações consigo.</p>}
      </Seccao>

      {mostraPacotes && (
        <Seccao titulo="Pacotes de sessões">
          {pessoa.pacotes.length === 0 ? (
            <p className="py-1 text-sm text-muted">Sem pacotes.{guiche ? " Os pacotes vendem-se na conta da pessoa." : ""}</p>
          ) : (
            <ul className="divide-y divide-divider">
              {pessoa.pacotes.map((k) => <Pacote key={k.id} k={k} />)}
            </ul>
          )}
        </Seccao>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <Voltar para={p.plural} />
        <div className="min-w-0">
          <h1 className="h-title break-words">{pessoa.nome}</h1>
          <p className="text-sm text-muted">
            N.º de processo {pessoa.processo}{anos ? ` · ${anos}` : ""}{pessoa.sexo ? ` · ${SEXO[pessoa.sexo]}` : ""}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {podeMarcar && (suspenso ? (
          <button type="button" className="btn btn-primary" disabled>
            <CalendarPlus size={18} aria-hidden />
            Marcar
          </button>
        ) : (
          <Link href={`/agenda?pessoa=${encodeURIComponent(pessoa.id)}`} className="btn btn-primary">
            <CalendarPlus size={18} aria-hidden />
            Marcar
          </Link>
        ))}
        {veSaude && (
          <Link href={`/ficha?id=${encodeURIComponent(pessoa.id)}`} className="btn btn-ghost">
            <HeartPulse size={18} aria-hidden />
            Ficha de saúde
          </Link>
        )}
        {guiche && (
          <button type="button" className="btn btn-ghost" onClick={() => setFolha("editar")}>
            <Pencil size={16} aria-hidden />
            Editar
          </button>
        )}
      </div>

      {erro && <Erro>{erro}</Erro>}

      {guiche && porPagar > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-strong px-4 py-3.5 text-on-strong">
          <p className="font-display text-[15px] font-bold">{porPagar === 1 ? "Tem 1 marcação por pagar" : `Tem ${porPagar} marcações por pagar`}</p>
          <Link href={`/conta?p=${encodeURIComponent(pessoa.id)}`} className="btn btn-primary btn-sm min-h-11">Abrir a conta</Link>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <Seccao titulo="Identificação e contactos">
            <dl className="divide-y divide-divider">
              <Dado rotulo="Telefone">
                {pessoa.telefone ? <a className="-my-2.5 inline-flex min-h-11 items-center underline" href={`tel:${pessoa.telefone.replace(/\s/g, "")}`}>{pessoa.telefone}</a> : <span className="font-normal text-muted">Por indicar</span>}
              </Dado>
              {pessoa.email && <Dado rotulo="Email"><a className="-my-2.5 inline-flex min-h-11 items-center underline" href={`mailto:${pessoa.email}`}>{pessoa.email}</a></Dado>}
              <Dado rotulo="Data de nascimento">
                {pessoa.nascimento ? <>{diaCurto(pessoa.nascimento)}{anos && <span className="block text-xs font-normal text-muted">{anos}</span>}</> : <span className="font-normal text-muted">Por indicar</span>}
              </Dado>
              {pessoa.sexo && <Dado rotulo="Sexo">{SEXO[pessoa.sexo]}</Dado>}
              {pessoa.documento && <Dado rotulo="Documento">{pessoa.documento}</Dado>}
              {pessoa.morada && <Dado rotulo="Morada">{pessoa.morada}</Dado>}
              {pessoa.contacto_emergencia && <Dado rotulo="Contacto de emergência">{pessoa.contacto_emergencia}</Dado>}
            </dl>
            {pessoa.observacoes && (
              <div className="mt-2 rounded-xl bg-divider/60 px-3.5 py-3">
                <h3 className="text-xs font-bold tracking-wider text-muted uppercase">Observações</h3>
                <p className="mt-1 text-sm whitespace-pre-line">{pessoa.observacoes}</p>
              </div>
            )}
          </Seccao>

          {funcoes?.ia && <AutorizacaoIA pessoa={pessoa.id} />}

          {guiche && marcacoesEPacotes}
        </div>

        <div className="space-y-4">
          {!guiche && marcacoesEPacotes}

          {temFamilia && (
            <Seccao titulo="Responsável e dependentes">
              {pessoa.responsavel && (
                <div>
                  <h3 className="mt-1 text-xs font-bold tracking-wider text-muted uppercase">Responsável</h3>
                  <Familiar p={pessoa.responsavel} />
                </div>
              )}
              {pessoa.dependentes.length > 0 && (
                <div>
                  <h3 className="mt-1 text-xs font-bold tracking-wider text-muted uppercase">{pessoa.dependentes.length === 1 ? "Dependente" : "Dependentes"}</h3>
                  <ul className="divide-y divide-divider">
                    {pessoa.dependentes.map((d) => <li key={d.id}><Familiar p={d} /></li>)}
                  </ul>
                </div>
              )}
            </Seccao>
          )}

          {mostraSeguro && (
            <Seccao
              titulo="Seguro"
              accao={funcoes?.seguros && <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => setFolha("seguro")}>{pessoa.seguro ? "Mudar" : "Registar"}</button>}
            >
              {pessoa.seguro ? (
                <dl className="divide-y divide-divider">
                  <Dado rotulo="Seguradora">{pessoa.seguro.nome}</Dado>
                  {pessoa.seguro.numero && <Dado rotulo="Cartão ou apólice">{pessoa.seguro.numero}</Dado>}
                  <Dado rotulo="Costuma cobrir">{pessoa.seguro.cobertura}%</Dado>
                </dl>
              ) : (
                <p className="py-1 text-sm text-muted">Sem seguro registado.</p>
              )}
            </Seccao>
          )}

          {guiche && (
            <Seccao titulo="Factura" accao={<button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => setFolha("nif")}>{clienteProprio ? "Mudar o NIF" : "Factura com NIF"}</button>}>
              {clienteProprio ? (
                <dl className="divide-y divide-divider">
                  <Dado rotulo="Em nome de">{clienteProprio.nome}</Dado>
                  <Dado rotulo="NIF">{clienteProprio.nif ?? <span className="font-normal text-muted">Por indicar</span>}</Dado>
                </dl>
              ) : (
                <p className="py-1 text-sm text-muted">A factura sai como consumidor final. Para sair com o nome e o NIF da pessoa, registe o NIF.</p>
              )}
            </Seccao>
          )}

          {mostraDocs && (
            <Seccao titulo="Documentos para entregar">
              {!docs.dados ? (
                docs.erro ? <ErroDeCarga erro={docs.erro} onTentar={docs.recarregar} /> : <p className="py-1 text-sm text-muted" role="status">A carregar…</p>
              ) : docs.dados.length === 0 ? (
                <p className="py-1 text-sm text-muted">Sem documentos para entregar.</p>
              ) : (
                <ul className="divide-y divide-divider">
                  {docs.dados.map((d) => (
                    <li key={d.id}>
                      <Link href={`/documento?id=${d.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold">{DOCUMENTO[d.tipo]} n.º {d.numero}</span>
                          <span className="block text-xs text-muted">{diaCurto(d.emitido_em)}, às {hora(d.emitido_em)} · {d.profissional}</span>
                        </span>
                        {d.anulado ? <span className="pill bg-danger-soft text-danger">Anulado</span> : <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {eu.papel === "recepcao" && <p className="hint">Só aparecem os documentos emitidos nas últimas 48 horas.</p>}
            </Seccao>
          )}
        </div>
      </div>

      <Folha
        aberta={folha !== null}
        titulo={folha === "editar" ? "Editar os dados" : folha === "seguro" ? "Seguro" : folha === "nif" ? "Factura com NIF" : ""}
        onFechar={() => setFolha(null)}
      >
        {folha === "editar" && (
          <FormPessoa
            pessoa={pessoa}
            onGuardada={(nova) => {
              definir(nova);
              setFolha(null);
            }}
          />
        )}
        {folha === "seguro" && <MudarSeguro eu={eu} pessoa={pessoa.id} seguro={pessoa.seguro} onGuardado={fechar} />}
        {folha === "nif" && <FacturaComNif pessoa={pessoa.id} cliente={clienteProprio} onGuardado={fechar} />}
      </Folha>
    </div>
  );
}

/** Lê a pessoa do endereço. A chave obriga a começar de novo ao passar de uma pessoa para outra (um dependente). */
function PessoaDoEndereco({ eu }: { eu: Eu }) {
  const id = useSearchParams().get("id") ?? "";
  const p = palavras(eu.casa?.tipo);
  if (!id) {
    return (
      <div className="card p-6 text-center">
        <h1 className="h-title">Falta escolher {p.artigo}</h1>
        <p className="mt-2 text-[15px] text-muted">Abra o perfil a partir da lista ou de uma marcação da agenda.</p>
        <Link href="/pessoas" className="btn btn-primary mt-4">Ir para {p.plural}</Link>
      </div>
    );
  }
  return <Pessoa key={id} eu={eu} id={id} />;
}

export function PaginaPessoa() {
  return <Moldura papeis={["gerente", "recepcao", "enfermagem", "profissional"]}>{(eu) => <PessoaDoEndereco eu={eu} />}</Moldura>;
}
