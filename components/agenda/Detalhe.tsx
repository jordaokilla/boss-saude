"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { api, mensagem } from "@/lib/api";
import { enderecoPublico } from "@/lib/config";
import { diaLongo, ha, hoje, hora, somarDias } from "@/lib/formato";
import type { Eu, Marcacao } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { EtiquetaEstado, EtiquetaPagamento, EtiquetaPrioridade, Senha } from "@/components/Etiquetas";
import { QR } from "@/components/QR";
import { EscolherDia, linhaDaPessoa } from "./comum";
import { EscolherHora, type HoraEscolhida } from "./Horas";

const ORIGEM: Record<Marcacao["origem"], string | null> = { recepcao: null, online: "Marcada pela página de marcações", whatsapp: "Marcada pelo WhatsApp" };

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted">{rotulo}</dt>
      <dd className="min-w-0 text-right text-[15px] font-medium">{children}</dd>
    </div>
  );
}

/** Mudar o dia, a hora ou o profissional de uma marcação que ainda não começou. */
function MudarHora({ m, ocupado, onVoltar, onMudar }: { m: Marcacao; ocupado: boolean; onVoltar: () => void; onMudar: (dia: string, h: HoraEscolhida) => void }) {
  const id = useId();
  const hj = hoje();
  const [dia, setDia] = useState(m.dia >= hj ? m.dia : hj);
  const [quem, setQuem] = useState<"mesmo" | "qualquer">("mesmo");
  const [escolhida, setEscolhida] = useState<HoraEscolhida | null>(null);
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display text-base font-bold">Mudar a hora</h3>
        <p className="mt-1 text-sm text-muted">{m.servico.nome} · agora em {diaLongo(m.dia)}, às {m.inicio}.</p>
      </div>
      <EscolherDia
        dia={dia}
        minimo={hj}
        onDia={(d) => {
          setDia(d);
          setEscolhida(null);
        }}
      />
      <p className="text-sm text-muted">{diaLongo(dia)}</p>
      <div>
        <label className="field-label" htmlFor={`${id}-quem`}>Profissional</label>
        <select
          id={`${id}-quem`}
          className="field"
          value={quem}
          onChange={(e) => {
            setQuem(e.target.value === "qualquer" ? "qualquer" : "mesmo");
            setEscolhida(null);
          }}
        >
          <option value="mesmo">{m.profissional.nome}</option>
          <option value="qualquer">Qualquer profissional que faça este serviço</option>
        </select>
      </div>
      <EscolherHora servico={m.servico.id} dia={dia} profissional={quem === "mesmo" ? m.profissional.user_id : null} ignorar={m.id} escolhida={escolhida} desligado={ocupado} onEscolher={setEscolhida} />
      <p className="hint">Depois de mudar, a marcação volta a ficar por confirmar.</p>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onVoltar}>Voltar</button>
        <button type="button" className="btn btn-primary" disabled={ocupado || !escolhida} onClick={() => escolhida && onMudar(dia, escolhida)}>
          {ocupado ? "A mudar…" : escolhida ? `Mudar para as ${escolhida.inicio}` : "Escolha a hora"}
        </button>
      </div>
    </div>
  );
}

/**
 * Os detalhes de uma marcação e o que cada papel pode fazer com ela. A recepção e o gerente confirmam, registam
 * a chegada, a falta, mudam a hora e cancelam; os outros só vêem.
 */
export function Detalhe({ eu, m, agora, recarregar, onMudou, onFechar, onMarcarRetorno }: {
  eu: Eu;
  m: Marcacao;
  agora: number;
  recarregar: () => Promise<void>;
  /** A marcação mudou (confirmada, chegou, mudou de hora): a folha continua aberta com ela. */
  onMudou: (m: Marcacao) => void;
  onFechar: () => void;
  onMarcarRetorno: (pessoa: string, dia: string) => void;
}) {
  const id = useId();
  const hj = hoje();
  const guiche = eu.papel === "gerente" || eu.papel === "recepcao";
  const suspenso = eu.modulo === "suspenso";
  const [vista, setVista] = useState<"ver" | "mudar" | "cancelar" | "faltou">("ver");
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  const porComecar = m.estado === "marcada" || m.estado === "confirmada";
  const naEspera = m.estado === "chegou" || m.estado === "em_triagem" || m.estado === "espera";
  const podeChegar = guiche && porComecar && m.dia === hj;
  const podeConfirmar = guiche && m.estado === "marcada" && m.dia >= hj;
  const podeFaltar = guiche && porComecar && m.dia <= hj;
  const podeMudar = guiche && porComecar;
  const podeCancelar = guiche && (porComecar || m.estado === "chegou" || m.estado === "espera");
  const origem = ORIGEM[m.origem];
  const lugar = [m.sala, m.equipamento].filter(Boolean).join(" · ");

  /** Corre uma acção. Se devolver a marcação, a folha fica aberta com ela; se não, fecha. */
  async function correr(fn: () => Promise<Marcacao | void>, depois?: (nova: Marcacao) => string) {
    setOcupado(true);
    setErro(null);
    setFeito(null);
    try {
      const nova = await fn();
      if (!nova) {
        onFechar();
        void recarregar();
        return;
      }
      onMudou(nova);
      await recarregar();
      setVista("ver");
      setFeito(depois ? depois(nova) : null);
    } catch (err) {
      setErro(mensagem(err));
    }
    setOcupado(false);
  }

  if (vista === "mudar") {
    return (
      <div className="space-y-4">
        <MudarHora
          m={m}
          ocupado={ocupado}
          onVoltar={() => {
            setErro(null);
            setVista("ver");
          }}
          onMudar={(dia, h) => correr(() => api.remarcar(m.id, dia, h.inicio, h.user_id), (nova) => `Marcação mudada para ${diaLongo(nova.dia)}, às ${nova.inicio}, com ${nova.profissional.nome}.`)}
        />
        <Erro>{erro}</Erro>
      </div>
    );
  }

  if (vista === "cancelar") {
    const jaChegou = m.estado === "chegou" || m.estado === "espera";
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          correr(() => api.cancelar(m.id, motivo.trim() || undefined));
        }}
      >
        <div>
          <h3 className="font-display text-base font-bold">Cancelar a marcação</h3>
          <p className="mt-1 text-sm text-muted">{m.servico.nome} · {diaLongo(m.dia)}, às {m.inicio}. A hora fica livre para outra pessoa.</p>
        </div>
        <div>
          <label className="field-label" htmlFor={`${id}-motivo`}>Motivo do cancelamento</label>
          <input id={`${id}-motivo`} className="field" placeholder="A pessoa desistiu, vai viajar, engano…" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} autoComplete="off" />
          <p className="hint">{jaChegou ? "A pessoa já chegou: o motivo é obrigatório e o cancelamento fica para o gerente conferir no fecho do dia." : "Fica registado na marcação."}</p>
        </div>
        <Erro>{erro}</Erro>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={ocupado}
            onClick={() => {
              setErro(null);
              setVista("ver");
            }}
          >
            Voltar
          </button>
          <button type="submit" className="btn btn-danger" disabled={ocupado || (jaChegou && motivo.trim().length < 3)}>{ocupado ? "A cancelar…" : "Cancelar a marcação"}</button>
        </div>
      </form>
    );
  }

  if (vista === "faltou") {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="font-display text-base font-bold">Registar a falta</h3>
          <p className="mt-1 text-sm text-muted">A falta fica registada no perfil e não se pode desfazer. Se a pessoa ainda vier, é preciso marcar de novo.</p>
        </div>
        <Erro>{erro}</Erro>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={ocupado}
            onClick={() => {
              setErro(null);
              setVista("ver");
            }}
          >
            Voltar
          </button>
          <button type="button" className="btn btn-danger" disabled={ocupado} onClick={() => correr(() => api.faltou(m.id))}>{ocupado ? "A registar…" : "Sim, faltou"}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <EtiquetaEstado estado={m.estado} />
        <EtiquetaPrioridade prioridade={m.prioridade} />
        <EtiquetaPagamento pagamento={m.pagamento} />
      </div>

      {feito && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success" role="status">{feito}</p>}

      {m.senha !== null && naEspera && guiche && (
        <div className="rounded-2xl bg-divider p-4 text-center">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">Senha</p>
          <p className="font-display text-6xl leading-tight font-bold">{m.senha}</p>
          {m.chave_vez && (
            <>
              <div className="mt-2 flex justify-center">
                <QR texto={enderecoPublico(`/vez?c=${m.chave_vez}`)} alt={`Código QR para ${m.pessoa.nome} acompanhar a sua vez`} />
              </div>
              <p className="mt-3 text-sm text-muted">Mostre este código à pessoa. Ao lê-lo com a câmara do telemóvel, acompanha a sua vez sem ter de perguntar.</p>
            </>
          )}
        </div>
      )}

      <dl className="divide-y divide-divider rounded-xl border border-line px-3.5">
        <Linha rotulo="Dia">{diaLongo(m.dia)}</Linha>
        <Linha rotulo="Hora">{m.inicio} às {m.fim}</Linha>
        <Linha rotulo="Serviço">{m.servico.nome}<span className="block text-xs font-normal text-muted">{m.servico.duracao_min} min</span></Linha>
        <Linha rotulo="Profissional">{m.profissional.nome}</Linha>
        {lugar && <Linha rotulo={m.sala && m.equipamento ? "Sala e aparelho" : m.sala ? "Sala" : "Aparelho"}>{lugar}</Linha>}
        {m.senha !== null && !(naEspera && guiche) && <Linha rotulo="Senha"><Senha numero={m.senha} /></Linha>}
        {m.chegou_em && <Linha rotulo="Chegou">{hora(m.chegou_em)}{naEspera && m.dia === hj && <span className="block text-xs font-normal text-muted">{ha(m.chegou_em, agora) === "agora" ? "agora mesmo" : `há ${ha(m.chegou_em, agora)}`}</span>}</Linha>}
        {m.concluido_em && <Linha rotulo="Terminou">{hora(m.concluido_em)}</Linha>}
        {m.estado === "concluida" && m.retorno_dias !== null && <Linha rotulo="Retorno">{m.retorno_dias === 1 ? "Daqui a 1 dia" : `Daqui a ${m.retorno_dias} dias`}</Linha>}
      </dl>

      {(m.nota || origem) && (
        <div className="space-y-1 text-sm">
          {m.nota && <p><span className="font-semibold">Nota:</span> {m.nota}</p>}
          {origem && <p className="text-muted">{origem}.</p>}
        </div>
      )}

      <div className="rounded-xl bg-divider/60 px-3.5 py-3">
        <p className="text-[15px] font-semibold">{m.pessoa.nome}</p>
        <p className="text-sm text-muted">{linhaDaPessoa(m.pessoa)}</p>
        {m.pessoa.telefone && <a className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline" href={`tel:${m.pessoa.telefone.replace(/\s/g, "")}`}>Ligar para {m.pessoa.telefone}</a>}
      </div>

      <Erro>{erro}</Erro>

      <div className="flex flex-col gap-2">
        {podeChegar && <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => correr(() => api.chegada(m.id))}>{ocupado ? "Um momento…" : "Registar a chegada"}</button>}
        {guiche && m.pagamento === "por_pagar" && <Link href={`/conta?p=${m.pessoa.id}`} className="btn btn-strong">Abrir a conta</Link>}
        {eu.papel === "gerente" && m.pagamento === "sem_cobranca" && (
          <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => correr(() => api.semCobrancaDesfazer(m.id), () => "Esta marcação voltou a ficar por pagar.")}>
            Voltar a cobrar
          </button>
        )}
        {podeConfirmar && <button type="button" className={`btn ${podeChegar ? "btn-ghost" : "btn-primary"}`} disabled={ocupado} onClick={() => correr(() => api.confirmar(m.id))}>Confirmar</button>}
        {guiche && m.estado === "concluida" && m.retorno_dias !== null && !suspenso && (
          <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => onMarcarRetorno(m.pessoa.id, somarDias(m.dia, m.retorno_dias ?? 0))}>Marcar o retorno</button>
        )}
        {(podeMudar || podeFaltar) && (
          <div className={podeMudar && podeFaltar ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
            {podeMudar && <button type="button" className="btn btn-ghost" disabled={ocupado || suspenso} onClick={() => setVista("mudar")}>Mudar a hora</button>}
            {podeFaltar && <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => setVista("faltou")}>Faltou</button>}
          </div>
        )}
        {podeCancelar && <button type="button" className="btn btn-danger" disabled={ocupado} onClick={() => setVista("cancelar")}>Cancelar a marcação</button>}
        <Link href={`/pessoa?id=${m.pessoa.id}`} className="btn btn-ghost">Ver a pessoa</Link>
      </div>
      {guiche && porComecar && m.dia > hj && <p className="hint">A chegada regista-se no próprio dia da marcação.</p>}
      {podeMudar && suspenso && <p className="hint">Com o plano terminado não se muda a hora de uma marcação.</p>}
    </div>
  );
}
