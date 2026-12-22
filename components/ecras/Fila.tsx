"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Clock, DoorOpen, QrCode } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { filaComCopia } from "@/lib/semRede";
import { useAgora, useAoVivo, useDados } from "@/lib/aoVivo";
import { enderecoPublico } from "@/lib/config";
import { diaLongo, ha, hora, tempo } from "@/lib/formato";
import type { Eu, Marcacao } from "@/lib/tipos";
import { EtiquetaEstado, EtiquetaPrioridade, Senha } from "@/components/Etiquetas";
import { Folha } from "@/components/Folha";
import { Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { QR } from "@/components/QR";
import { AvisoCopia } from "@/components/FaixaSemRede";

type Seccao = "triagem" | "espera" | "em_atendimento";

function Cartao({ m, seccao, eu, agora, ocupado, aChamar, aDevolver, erro, onChamar, onDevolver, onVer }: {
  m: Marcacao;
  seccao: Seccao;
  eu: Eu;
  agora: number;
  /** Há uma chamada a correr (neste cartão ou noutro). */
  ocupado: boolean;
  aChamar: boolean;
  aDevolver: boolean;
  erro: string | null;
  onChamar: () => void;
  /** Chamou por engano: a pessoa volta à fila (a base recusa se já há notas ou documentos). */
  onDevolver: () => void;
  /** Recepção e gerente: abrir a senha e o QR de «a sua vez». */
  onVer: (() => void) | null;
}) {
  // A marcação é de quem está a ver: um profissional, ou um gerente que também atende.
  const minha = eu.atende && m.profissional.user_id === eu.user_id;
  const podeTriar = eu.papel === "enfermagem" || minha;
  // Só os serviços de saúde passam pela triagem, e só quando a casa a tem ligada.
  const levaTriagem = eu.casa?.funcoes.triagem === true && m.servico.area === "saude";
  const urgente = m.prioridade === "urgente";

  const espera = typeof m.espera_min === "number" ? tempo(m.espera_min) : ha(m.chegou_em, agora);
  // Em atendimento já não se conta a espera: mostra-se a hora a que a pessoa foi chamada.
  const desde = seccao === "em_atendimento" ? hora(m.iniciado_em ?? m.chamado_em) : "";
  const comEtiquetas = m.prioridade !== "normal" || m.estado === "em_triagem" || !!m.sala || !!desde || !!onVer;

  const topo = (
    <>
      <span className="flex items-start gap-3">
        <Senha numero={m.senha} />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base leading-tight font-bold break-words">{m.pessoa.nome}</span>
          <span className="mt-0.5 block text-sm text-muted">{m.servico.nome}</span>
          {eu.papel !== "profissional" && <span className="block text-sm text-muted">{m.profissional.nome}</span>}
        </span>
        {seccao !== "em_atendimento" && espera && (
          <span className={`flex shrink-0 items-center gap-1 pt-0.5 text-sm font-bold whitespace-nowrap ${urgente ? "text-danger" : ""}`}>
            <Clock size={13} aria-hidden className={urgente ? "" : "text-muted"} />
            <span className="sr-only">{espera === "agora" ? "Chegou " : "Espera há "}</span>
            {espera}
          </span>
        )}
      </span>
      {comEtiquetas && (
        <span className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <EtiquetaPrioridade prioridade={m.prioridade} />
          {m.estado === "em_triagem" && <EtiquetaEstado estado={m.estado} />}
          {desde && (
            <span className="pill">
              <Clock size={13} aria-hidden />
              Desde as {desde}
            </span>
          )}
          {m.sala && (
            <span className="pill">
              <DoorOpen size={13} aria-hidden />
              <span className="sr-only">Sala: </span>
              {m.sala}
            </span>
          )}
          {onVer && (
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-muted">
              <QrCode size={14} aria-hidden />
              Senha e QR
            </span>
          )}
        </span>
      )}
    </>
  );

  const triagem = (texto: string, cor: string) => (
    <Link
      href={`/triagem?m=${m.id}`}
      aria-disabled={ocupado || undefined}
      tabIndex={ocupado ? -1 : undefined}
      className={`btn flex-1 whitespace-nowrap ${cor} ${ocupado ? "pointer-events-none opacity-50" : ""}`}
    >
      {texto}
    </Link>
  );
  const chamar = (texto: string, cor: string) => (
    <button type="button" className={`btn flex-1 whitespace-nowrap ${cor}`} disabled={ocupado} onClick={onChamar}>
      {aChamar ? "A chamar…" : texto}
    </button>
  );

  return (
    <li>
      <article className={`rounded-2xl border bg-surface p-3.5 ${urgente ? "border-danger" : "border-line"}`}>
        {onVer ? (
          <button type="button" onClick={onVer} aria-haspopup="dialog" className="block w-full rounded-lg text-left">{topo}</button>
        ) : (
          <div>{topo}</div>
        )}

        {seccao === "triagem" && podeTriar && (
          <div className="mt-3 flex flex-wrap gap-2">
            {triagem(m.estado === "em_triagem" ? "Continuar a triagem" : "Fazer a triagem", minha ? "btn-ghost" : "btn-primary")}
            {minha && m.estado === "chegou" && chamar("Chamar sem triagem", "btn-ghost")}
          </div>
        )}
        {seccao === "espera" && (minha || (podeTriar && levaTriagem)) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {podeTriar && levaTriagem && triagem("Rever a triagem", "btn-ghost")}
            {minha && chamar("Chamar", "btn-primary")}
          </div>
        )}
        {seccao === "em_atendimento" && minha && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/atendimento?m=${m.id}`}
              aria-disabled={ocupado || undefined}
              tabIndex={ocupado ? -1 : undefined}
              className={`btn btn-strong flex-1 whitespace-nowrap ${ocupado ? "pointer-events-none opacity-50" : ""}`}
            >
              Continuar
            </Link>
            <button type="button" className="btn btn-ghost flex-1 whitespace-nowrap" disabled={ocupado} onClick={onDevolver}>
              {aDevolver ? "A devolver…" : "Devolver à fila"}
            </button>
          </div>
        )}

        {erro && <div className="mt-3"><Erro>{erro}</Erro></div>}
      </article>
    </li>
  );
}

/** A fila de hoje: quem aguarda a triagem, quem espera ser chamado e quem está a ser atendido. */
export function Fila({ eu }: { eu: Eu }) {
  const router = useRouter();
  const agora = useAgora();
  // Sem internet, a fila de hoje vem da cópia guardada neste aparelho (sem dados de saúde).
  const carga = useDados(() => filaComCopia());
  const { erro, recarregar } = carga;
  const fila = carga.dados?.dados ?? null;
  const copiaEm = carga.dados?.copiaEm ?? null;
  useAoVivo(eu.company_id, recarregar);
  const [aChamar, setAChamar] = useState<string | null>(null);
  const [aDevolver, setADevolver] = useState<string | null>(null);
  const [falha, setFalha] = useState<{ id: string; texto: string } | null>(null);
  const [aVer, setAVer] = useState<string | null>(null);
  // A aplicação guarda este ecrã em memória quando se navega para outro, e este efeito volta a correr no regresso:
  // larga o que ficou «a decorrer» antes de sair, senão os botões ficavam desligados e o clique não fazia nada.
  useEffect(() => {
    const t = setTimeout(() => {
      setAChamar(null);
      setADevolver(null);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  if (!fila && !erro) return <Carregar />;
  if (!fila) return <ErroDeCarga erro={erro ?? "Não foi possível carregar a fila."} onTentar={recarregar} />;

  async function chamar(m: Marcacao) {
    setAChamar(m.id);
    setFalha(null);
    try {
      await api.chamar(m.id);
      router.push(`/atendimento?m=${m.id}`);
    } catch (err) {
      // Por exemplo: «Conclua primeiro o atendimento que tem em curso.»
      setFalha({ id: m.id, texto: mensagem(err) });
      await recarregar();
      setAChamar(null);
    }
  }

  async function devolver(m: Marcacao) {
    setADevolver(m.id);
    setFalha(null);
    try {
      await api.devolverAFila(m.id);
    } catch (err) {
      // Por exemplo: «Já escreveu notas neste atendimento. Conclua-o.»
      setFalha({ id: m.id, texto: mensagem(err) });
    }
    await recarregar();
    setADevolver(null);
  }

  const recepcao = eu.papel === "recepcao" || eu.papel === "gerente";
  const todas = [...fila.triagem, ...fila.espera, ...fila.em_atendimento];
  const visto = todas.find((m) => m.id === aVer) ?? null;
  const falhaSolta = falha && !todas.some((m) => m.id === falha.id) ? falha.texto : null;

  // Sem triagem na casa, a secção só aparece se ainda lá estiver alguém (a função foi desligada a meio do dia).
  // Quem só atende (a sua fila) não precisa de uma coluna de triagem vazia.
  const comTriagem = (eu.casa?.funcoes.triagem === true && eu.papel !== "profissional") || fila.triagem.length > 0;
  const seccoes: { chave: Seccao; titulo: string; vazio: string; lista: Marcacao[] }[] = [
    { chave: "triagem", titulo: "Aguardam a triagem", vazio: "Ninguém aguarda a triagem.", lista: fila.triagem },
    { chave: "espera", titulo: "À espera", vazio: "Ninguém à espera.", lista: fila.espera },
    { chave: "em_atendimento", titulo: "A ser atendidas", vazio: "Ninguém em atendimento.", lista: fila.em_atendimento },
  ];
  const visiveis = seccoes.filter((s) => s.chave !== "triagem" || comTriagem);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-title">{eu.papel === "profissional" ? "A minha fila" : "Fila"}</h1>
          <p className="text-sm text-muted">{diaLongo(fila.dia)}</p>
        </div>
        <dl className="grid w-full grid-cols-2 gap-2.5 sm:w-auto">
          <div className="card px-4 py-2.5 sm:min-w-36">
            <dt className="text-xs font-semibold text-muted">Por chegar</dt>
            <dd className="font-display text-2xl leading-tight font-bold">{fila.por_chegar}</dd>
          </div>
          <div className="card px-4 py-2.5 sm:min-w-36">
            <dt className="text-xs font-semibold text-muted">Já atendidas hoje</dt>
            <dd className="font-display text-2xl leading-tight font-bold">{fila.concluidas}</dd>
          </div>
        </dl>
      </div>

      {erro && <Erro>{erro}</Erro>}
      <AvisoCopia em={copiaEm} />
      {falhaSolta && <Erro>{falhaSolta}</Erro>}

      {todas.length === 0 ? (
        <div className="card p-6 text-center">
          <h2 className="h-title">{fila.concluidas > 0 ? "Ninguém à espera neste momento." : "Ainda ninguém chegou hoje."}</h2>
          <p className="mx-auto mt-2 max-w-md text-[15px] text-muted">
            A recepção regista a chegada na Agenda. Quem chega aparece aqui sozinho, com a senha do dia.
          </p>
          {recepcao && <Link href="/agenda" className="btn btn-primary mt-4">Abrir a Agenda</Link>}
        </div>
      ) : (
        <div className={`grid items-start gap-5 ${visiveis.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          {visiveis.map((s) => (
            <section key={s.chave} aria-labelledby={`fila-${s.chave}`}>
              <h2 id={`fila-${s.chave}`} className="mb-2 text-xs font-bold tracking-wider text-muted uppercase">
                {s.titulo} · {s.lista.length}
              </h2>
              {s.lista.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">{s.vazio}</p>
              ) : (
                <ul className="space-y-3">
                  {s.lista.map((m) => (
                    <Cartao
                      key={m.id}
                      m={m}
                      seccao={s.chave}
                      eu={eu}
                      agora={agora}
                      ocupado={aChamar !== null || aDevolver !== null}
                      aChamar={aChamar === m.id}
                      aDevolver={aDevolver === m.id}
                      erro={falha?.id === m.id ? falha.texto : null}
                      onChamar={() => chamar(m)}
                      onDevolver={() => devolver(m)}
                      onVer={recepcao ? () => setAVer(m.id) : null}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      <Folha aberta={visto !== null} titulo={visto?.pessoa.nome ?? "A sua vez"} onFechar={() => setAVer(null)}>
        {visto && (
          <div className="space-y-5 text-center">
            <div>
              {visto.senha !== null && (
                <>
                  <p className="text-xs font-bold tracking-wider text-muted uppercase">Senha</p>
                  <p className="font-display text-7xl leading-none font-extrabold">{visto.senha}</p>
                </>
              )}
              <p className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                <EtiquetaEstado estado={visto.estado} />
                <EtiquetaPrioridade prioridade={visto.prioridade} />
              </p>
              <p className="mt-2 text-sm text-muted">{visto.servico.nome} · {visto.profissional.nome}</p>
            </div>
            {visto.chave_vez ? (
              <div className="flex flex-col items-center gap-3">
                <QR texto={enderecoPublico(`/vez?c=${visto.chave_vez}`)} tamanho={200} alt={`Código QR de «a sua vez» da senha ${visto.senha ?? ""}`} />
                <p className="text-sm text-muted">
                  Mostre este código à pessoa. Ao lê-lo com a câmara do telemóvel, fica a ver a sua vez, sem instalar nada.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted">Esta marcação ainda não tem o código de «a sua vez».</p>
            )}
            <Link href={`/pessoa?id=${visto.pessoa.id}`} className="btn btn-ghost w-full">Ver a pessoa</Link>
          </div>
        )}
      </Folha>
    </div>
  );
}

export function PaginaFila() {
  return <Moldura papeis={["gerente", "recepcao", "enfermagem", "profissional"]}>{(eu) => <Fila eu={eu} />}</Moldura>;
}
