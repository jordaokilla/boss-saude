"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { actualizarCopiaAtendimento, atendimentoComCopia } from "@/lib/semRede";
import { useLigacao } from "@/lib/sem-rede/react";
import { AvisoCopia } from "@/components/FaixaSemRede";
import { useAoVivo, useDados } from "@/lib/aoVivo";
import { ESTADO, diaCurto, hoje, hora, idade, quemEAtendido } from "@/lib/formato";
import type { Atendimento as AtendimentoT, ContextoAtendimento, Eu } from "@/lib/tipos";
import { AlertasDeSaude, EtiquetaEstado, EtiquetaPrioridade, Senha } from "@/components/Etiquetas";
import { Aviso, Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { BlocoAvaliacao } from "@/components/atendimento/AvaliacaoForm";
import { DitadoBossAI, ResumoBossAI, useConsentimento } from "@/components/atendimento/BossAI";
import { BOTAO_PEQUENO, aPessoa, diaDe, fototipo } from "@/components/atendimento/comum";
import { BlocoDocumentos } from "@/components/atendimento/Documentos";
import { Historico, ListaEmendas } from "@/components/atendimento/Historico";
import { NotasConsulta } from "@/components/atendimento/Notas";
import { Assinatura, RegistoSessao } from "@/components/atendimento/Sessao";
import { Evolucao, TriagemDaVisita } from "@/components/atendimento/Sinais";
import { useNotas } from "@/components/atendimento/useNotas";

type Quem = "paciente" | "cliente";

const sessaoOuConsulta = (area: "saude" | "estetica") => (area === "estetica" ? "a sessão" : "a consulta");

function VoltarAFila() {
  return (
    <Link href="/fila" className="-my-1.5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
      <ArrowLeft size={16} aria-hidden />
      Voltar à fila
    </Link>
  );
}

/** Quem é, a que vem e o que a recepção deixou escrito. */
function Cabecalho({ ctx }: { ctx: ContextoAtendimento }) {
  const m = ctx.marcacao;
  const a = ctx.atendimento;
  const sessao = a ? a.tipo === "sessao" : m.servico.area === "estetica";
  const quando = !a ? `marcação às ${m.inicio}` : diaDe(a.iniciado_em) === hoje() ? `começou às ${hora(a.iniciado_em)}` : `${diaCurto(a.iniciado_em)} às ${hora(a.iniciado_em)}`;
  const onde = [m.sala, m.equipamento, quando].filter(Boolean).join(" · ");
  return (
    <>
      <header className="flex items-start gap-3">
        <Senha numero={m.senha} grande />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">{sessao ? "Sessão" : "Consulta"}</p>
          <h1 className="h-title break-words">{ctx.pessoa.nome}</h1>
          <p className="text-sm text-muted">{[idade(ctx.pessoa), `Processo n.º ${ctx.pessoa.processo}`].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-muted">{m.servico.nome}</p>
          <p className="text-sm text-muted">{onde}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <EtiquetaEstado estado={m.estado} />
            <EtiquetaPrioridade prioridade={m.prioridade} />
          </div>
        </div>
        <Link href={`/ficha?id=${ctx.pessoa.id}`} className={`${BOTAO_PEQUENO} shrink-0`}>Ficha</Link>
      </header>
      {ctx.pessoa.observacoes && (
        <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm whitespace-pre-wrap"><span className="font-semibold">Observações da recepção:</span> {ctx.pessoa.observacoes}</p>
      )}
      {m.nota && <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm whitespace-pre-wrap"><span className="font-semibold">Nota da marcação:</span> {m.nota}</p>}
    </>
  );
}

/** O que se consulta antes e durante o atendimento: os alertas, a triagem e a evolução das medições. */
function Consultar({ ctx }: { ctx: ContextoAtendimento }) {
  const s = ctx.saude;
  const temAlergias = s.alergias.length > 0;
  const daFicha = [
    { rotulo: "Cirurgias", texto: s.cirurgias },
    { rotulo: "Antecedentes da família", texto: s.familia },
    { rotulo: "Fototipo", texto: fototipo(s.fototipo) },
    { rotulo: "Tipo de pele", texto: s.tipo_pele },
    { rotulo: "Notas da ficha", texto: s.notas },
  ].filter((d) => d.texto);
  return (
    <>
      <section className={`card space-y-3 p-4 ${temAlergias ? "border-danger" : ""}`} aria-labelledby="alertas-titulo">
        <h2 id="alertas-titulo" className={`flex items-center gap-2 font-display text-base font-bold ${temAlergias ? "text-danger" : ""}`}>
          {temAlergias && <TriangleAlert size={18} aria-hidden />}
          Alertas de saúde
        </h2>
        <AlertasDeSaude alertas={s} />
        {daFicha.length > 0 && (
          <dl className="space-y-1.5 border-t border-divider pt-3 text-sm">
            {daFicha.map((d) => (
              <div key={d.rotulo}>
                <dt className="inline font-semibold">{d.rotulo}: </dt>
                <dd className="inline text-muted whitespace-pre-wrap">{d.texto}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      {ctx.triagem && <TriagemDaVisita triagem={ctx.triagem} />}
      <Evolucao sinais={ctx.sinais} excepto={ctx.triagem ? ctx.marcacao.id : undefined} />
    </>
  );
}

function BlocoHistorico({ ctx }: { ctx: ContextoAtendimento }) {
  return (
    <section className="space-y-2" aria-labelledby="historico-titulo">
      <h2 id="historico-titulo" className="font-display text-base font-bold">Histórico</h2>
      <Historico historico={ctx.historico} />
    </section>
  );
}

/** A pessoa ainda não foi chamada: mostra-se a marcação, o que há para consultar e o botão «Chamar». */
function PorChamar({ eu, ctx, quem, onChamada }: { eu: Eu; ctx: ContextoAtendimento; quem: Quem; onChamada: (c: ContextoAtendimento) => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [dia] = useState(hoje);
  const m = ctx.marcacao;
  const pessoa = aPessoa(quem, ctx.pessoa.sexo);
  const ligado = useLigacao();
  // O resumo do BOSS AI é só de quem vai atender esta marcação (a base recusa aos outros).
  const consentimento = useConsentimento(ctx.pessoa.id, eu.casa?.funcoes.ia === true && m.profissional.user_id === eu.user_id);
  const podeChamar = m.dia === dia && (m.estado === "espera" || m.estado === "chegou");
  const texto =
    m.dia !== dia ? "Só se chama no dia da marcação."
    : podeChamar ? `Ao chamar, ${sessaoOuConsulta(m.servico.area)} começa e ${pessoa} vê no telemóvel que chegou a sua vez.`
    : m.estado === "em_triagem" ? "Está na triagem. Pode chamar assim que a triagem ficar guardada."
    : m.estado === "marcada" || m.estado === "confirmada" ? "Ainda não chegou. A recepção regista a chegada e a pessoa entra na fila."
    : `Esta marcação está como «${ESTADO[m.estado]}». Já não se chama.`;

  return (
    <div className="space-y-4">
      <VoltarAFila />
      <Cabecalho ctx={ctx} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="lg:col-start-1 lg:row-start-1">
          <section className="card space-y-3 p-5" aria-labelledby="chamar-titulo">
            <h2 id="chamar-titulo" className="h-title">{podeChamar ? `Ainda não chamou ${pessoa}` : "Este atendimento ainda não começou"}</h2>
            <p className="text-[15px] text-muted">{texto}</p>
            {!ligado && podeChamar && <p className="text-sm font-medium">Sem internet: chamar espera pela ligação.</p>}
            {podeChamar && m.estado === "chegou" && eu.casa?.funcoes.triagem && !ctx.triagem && (
              <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent-text">Ainda não passou pela triagem.</p>
            )}
            <Erro>{erro}</Erro>
            <button
              type="button"
              className="btn btn-primary w-full sm:w-auto sm:min-w-48"
              disabled={ocupado || !podeChamar || !ligado}
              onClick={async () => {
                setOcupado(true);
                setErro(null);
                try {
                  onChamada(await api.chamar(m.id));
                } catch (err) {
                  setErro(mensagem(err));
                  setOcupado(false);
                }
              }}
            >
              {ocupado ? "A chamar…" : "Chamar"}
            </button>
          </section>
        </div>
        <div className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <ResumoBossAI marcacao={m.id} c={consentimento} quem={pessoa} />
          <Consultar ctx={ctx} />
        </div>
        <div className="lg:col-start-1 lg:row-start-2">
          <BlocoHistorico ctx={ctx} />
        </div>
      </div>
    </div>
  );
}

/** Depois de as notas fecharem, só se acrescenta: a emenda leva o nome de quem a escreve e a data. */
function NovaEmenda({ marcacao, onFeita }: { marcacao: string; onFeita: (a: AtendimentoT) => void }) {
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <form
      className="card space-y-3 p-4"
      aria-labelledby="emenda-titulo"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try {
          onFeita(await api.emenda(marcacao, texto));
          setTexto("");
        } catch (err) {
          setErro(mensagem(err));
        } finally {
          setOcupado(false);
        }
      }}
    >
      <h2 id="emenda-titulo" className="font-display text-base font-bold">Acrescentar uma emenda</h2>
      <div>
        <label className="field-label" htmlFor="em-texto">Emenda</label>
        <textarea id="em-texto" className="field" rows={3} maxLength={4000} value={texto} onChange={(e) => setTexto(e.target.value)} aria-describedby="em-ajuda" />
        <p id="em-ajuda" className="hint">As notas fecharam 24 horas depois do atendimento. A emenda fica com o seu nome e a data, e o que estava escrito não muda.</p>
      </div>
      <Erro>{erro}</Erro>
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={ocupado || texto.trim().length < 3}>{ocupado ? "A guardar…" : "Acrescentar a emenda"}</button>
    </form>
  );
}

/** O atendimento aberto: escreve-se à esquerda, consulta-se à direita, e conclui-se no rodapé. */
function Aberto({ eu, ctx, atendimento, quem, definir, recarregar }: {
  eu: Eu;
  ctx: ContextoAtendimento;
  atendimento: AtendimentoT;
  quem: Quem;
  definir: (c: ContextoAtendimento) => void;
  recarregar: () => Promise<void>;
}) {
  const m = ctx.marcacao;
  const a = atendimento;
  const sessao = a.tipo === "sessao";
  const editavel = ctx.pode_editar && !a.fechado;
  const [aConcluir, setAConcluir] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const comAtendimento = (novo: AtendimentoT) => definir({ ...ctx, atendimento: novo });
  // A resposta de uma nota guardada pode ter saído da base antes de uma assinatura, de uma emenda ou do fim do
  // atendimento que este ecrã já conhece: o que só cresce nunca volta atrás.
  const comNotas = (novo: AtendimentoT) =>
    comAtendimento({
      ...novo,
      assinada_por: novo.assinada_por ?? a.assinada_por,
      assinada_em: novo.assinada_em ?? a.assinada_em,
      concluido_em: novo.concluido_em ?? a.concluido_em,
      emendas: novo.emendas.length >= a.emendas.length ? novo.emendas : a.emendas,
    });
  const notas = useNotas(m.id, a, editavel && !aConcluir, comNotas, m);
  const ligado = useLigacao();
  const pessoa = aPessoa(quem, ctx.pessoa.sexo);
  const consentimento = useConsentimento(ctx.pessoa.id, eu.casa?.funcoes.ia === true && m.profissional.user_id === eu.user_id);

  // A sessão mais recente do mesmo serviço, para lembrar o programa e a energia usados.
  const anterior = sessao ? ctx.historico.find((h) => h.tipo === "sessao" && h.servico === m.servico.nome) ?? null : null;
  const funcoes = eu.casa?.funcoes;
  // Receitas, atestados e exames são da consulta; numa sessão de estética só aparecem se já existirem.
  const mostraDocumentos = (!sessao && !!funcoes?.receitas) || ctx.documentos.length > 0;

  async function concluir() {
    if (notas.retornoInvalido) return setErro("Corrija o retorno antes de concluir: vai de 1 a 730 dias.");
    setAConcluir(true);
    setErro(null);
    try {
      await notas.esperar();
      const porGuardar = notas.pendentes;
      const novo = await api.atendimentoConcluir(m.id, Object.keys(porGuardar).length > 0 ? porGuardar : null);
      notas.assentes(porGuardar);
      definir(novo);
    } catch (err) {
      setErro(mensagem(err));
    } finally {
      setAConcluir(false);
    }
  }

  return (
    <div className="space-y-4">
      <VoltarAFila />
      <Cabecalho ctx={ctx} />
      {/* O que trava a sessão vê-se logo ao abrir, antes de descer até à avaliação. */}
      {sessao && funcoes?.avaliacao && editavel && (ctx.precisa_avaliacao || ctx.avisos?.apta === false) && (
        <a
          href="#avaliacao"
          className={`flex min-h-12 items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-bold lg:hidden ${ctx.precisa_avaliacao ? "bg-accent-soft text-accent-text" : "bg-danger-soft text-danger"}`}
        >
          <TriangleAlert size={18} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{ctx.precisa_avaliacao ? "Este serviço pede a avaliação antes da primeira sessão" : "A avaliação não permite este tratamento hoje"}</span>
          <span className="shrink-0 underline">Ver</span>
        </a>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="space-y-4 lg:col-start-2 lg:row-start-1">
          {!a.concluido_em && <ResumoBossAI marcacao={m.id} c={consentimento} quem={pessoa} />}
          <Consultar ctx={ctx} />
        </div>

        <div className="space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {a.fechado && (
            <p className="rounded-xl bg-divider px-4 py-3 text-sm font-medium" role="status">As notas fecharam 24 horas depois do atendimento. Já só se acrescentam emendas.</p>
          )}
          {sessao ? (
            <>
              {funcoes?.avaliacao && (
                <BlocoAvaliacao
                  pessoa={ctx.pessoa.id}
                  marcacao={m.id}
                  quem={pessoa}
                  avaliacao={ctx.avaliacao}
                  avisos={ctx.avisos}
                  precisa={ctx.precisa_avaliacao}
                  podeFazer={editavel}
                  inicio={{ fototipo: ctx.saude.fototipo, tipo_pele: ctx.saude.tipo_pele }}
                  onGuardada={recarregar}
                />
              )}
              {editavel && <DitadoBossAI marcacao={m.id} c={consentimento} notas={notas} quem={pessoa} pedirAqui={!!a.concluido_em} />}
              <RegistoSessao notas={notas} editavel={editavel} atendimento={a} anterior={anterior} />
              <Assinatura marcacao={m.id} atendimento={a} editavel={editavel} quem={pessoa} onAssinada={comAtendimento} />
            </>
          ) : (
            <>
              {editavel && <DitadoBossAI marcacao={m.id} c={consentimento} notas={notas} quem={pessoa} pedirAqui={!!a.concluido_em} />}
              <NotasConsulta notas={notas} editavel={editavel} atendimento={a} />
            </>
          )}
          <ListaEmendas emendas={a.emendas} />
          {a.fechado && <NovaEmenda marcacao={m.id} onFeita={comAtendimento} />}
          {mostraDocumentos && (
            <BlocoDocumentos
              marcacao={m.id}
              pessoa={ctx.pessoa.id}
              alergias={ctx.saude.alergias}
              documentos={ctx.documentos}
              podeEmitir={!sessao && !!funcoes?.receitas && editavel}
              onMudar={(documentos) => definir({ ...ctx, documentos })}
            />
          )}
        </div>

        <div className="lg:col-start-2 lg:row-start-2">
          <BlocoHistorico ctx={ctx} />
        </div>
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 space-y-2 border-t border-line bg-surface px-4 py-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-2xl lg:border">
        <Erro>{erro}</Erro>
        {a.concluido_em ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p className="font-display text-[15px] font-bold">{diaDe(a.concluido_em) === hoje() ? `Concluído às ${hora(a.concluido_em)}` : `Concluído a ${diaCurto(a.concluido_em)} às ${hora(a.concluido_em)}`}</p>
              <p className="text-xs text-muted">{a.fechado ? "As notas estão fechadas." : "Ainda pode mudar as notas e emitir documentos durante 24 horas."}</p>
            </div>
            <Link href="/fila" className="btn btn-strong w-full sm:w-auto">Voltar à fila</Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Link href="/fila" className="btn btn-ghost">Voltar à fila</Link>
            <button type="button" className="btn btn-strong sm:min-w-52" disabled={aConcluir || !ligado} onClick={concluir}>
              {aConcluir ? "A concluir…" : "Concluir"}
            </button>
            {!ligado && <p className="col-span-2 text-xs text-muted sm:hidden">Concluir espera pela ligação. As notas continuam a guardar-se neste aparelho.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function AtendimentoDe({ id, eu }: { id: string; eu: Eu }) {
  const lido = useDados(() => atendimentoComCopia(id), id);
  const { erro, recarregar } = lido;
  const dados = lido.dados?.dados ?? null;
  const copiaEm = lido.dados?.copiaEm ?? null;
  const definir = (c: ContextoAtendimento) => lido.definir({ dados: c, copiaEm });
  // Com ligação, a cópia cifrada do dia acompanha o que se guarda (para abrir igual se a internet cair).
  useEffect(() => {
    if (dados && copiaEm === null) actualizarCopiaAtendimento(dados);
  }, [dados, copiaEm]);
  // Enquanto a pessoa não é chamada, a triagem pode chegar entretanto: o ecrã acompanha a fila.
  useAoVivo(dados && !dados.atendimento ? eu.company_id : null, recarregar);

  if (!dados && !erro) return <Carregar texto="A abrir o atendimento…" />;
  if (!dados) {
    return (
      <div className="mx-auto max-w-md space-y-3">
        <ErroDeCarga erro={erro ?? "Não foi possível abrir o atendimento."} onTentar={recarregar} />
        <Link href="/fila" className="btn btn-ghost w-full">Voltar à fila</Link>
      </div>
    );
  }
  const quem = quemEAtendido(eu.casa?.tipo, dados.marcacao.servico.area);
  const aviso = copiaEm ? <div className="mb-4"><AvisoCopia em={copiaEm} saude /></div> : null;
  if (!dados.atendimento) return <>{aviso}<PorChamar eu={eu} ctx={dados} quem={quem} onChamada={definir} /></>;
  return <>{aviso}<Aberto key={dados.atendimento.id} eu={eu} ctx={dados} atendimento={dados.atendimento} quem={quem} definir={definir} recarregar={recarregar} /></>;
}

/** A consulta (saúde) ou a sessão (estética) de quem atende. Abre com `?m=<marcação>`. */
export function Atendimento({ eu }: { eu: Eu }) {
  const id = useSearchParams().get("m") ?? "";
  if (!id) {
    return (
      <Aviso titulo="Falta escolher a pessoa" texto="O atendimento abre-se a partir da fila, no cartão de quem vai atender.">
        <Link href="/fila" className="btn btn-primary">Ir para a fila</Link>
      </Aviso>
    );
  }
  return <AtendimentoDe key={id} id={id} eu={eu} />;
}

export function PaginaAtendimento() {
  return <Moldura papeis={["profissional", "gerente"]} soQuemAtende>{(eu) => <Atendimento eu={eu} />}</Moldura>;
}
