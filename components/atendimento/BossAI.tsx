"use client";
// BOSS AI no atendimento: o resumo antes de começar e as notas ditadas.
// Nada do que o BOSS AI escreve entra na ficha sozinho: o resumo é só para ler («para confirmar») e as notas
// ditadas só passam para os campos quando quem atende carrega em «Aceitar». A base recusa tudo sem a
// autorização da pessoa, que se regista aqui ou no perfil dela.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Mic, Sparkles, Square } from "lucide-react";
import { api, ia, mensagem } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { diaCurto } from "@/lib/formato";
import type { Consentimento, NotasIA, ResumoIA } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { BOTAO_PEQUENO, maiuscula } from "./comum";
import type { CampoTexto, Notas } from "./useNotas";

/** O limite de uma gravação (a função de servidor recusa mais do que isto). */
const MAX_SEGUNDOS = 300;

const ROTULO: Record<CampoTexto, string> = {
  queixa: "Queixa", observacao: "Observação", diagnostico: "Diagnóstico", plano: "Plano",
  zona: "Zona tratada", programa: "Programa", energia: "Energia", produto: "Produto e lote", reaccao: "Reacção da pele",
};
const ORDEM: CampoTexto[] = ["queixa", "observacao", "diagnostico", "plano", "zona", "programa", "energia", "produto", "reaccao"];

function Titulo({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2 font-display text-base font-bold">
      <Sparkles size={18} className="shrink-0 text-accent-text" aria-hidden />
      {children}
    </h2>
  );
}

/**
 * A autorização da pessoa para o BOSS AI ler a sua ficha. `ligada` é a função «BOSS AI» da casa: desligada,
 * nada se pede à base e os blocos não aparecem.
 */
export function useConsentimento(pessoa: string, ligada: boolean) {
  const { dados, erro, recarregar, definir } = useDados<Consentimento | null>(() => (ligada ? api.consentimento(pessoa) : Promise.resolve(null)), `${pessoa}|${ligada}`);
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const mudar = useCallback(async (autoriza: boolean) => {
    setOcupado(true);
    setFalha(null);
    try {
      definir(await api.consentimentoIA(pessoa, autoriza));
    } catch (err) {
      setFalha(mensagem(err));
    }
    setOcupado(false);
  }, [pessoa, definir]);
  return { ligada: ligada && dados?.ia_ligada !== false, dados, erro: falha ?? erro, ocupado, mudar, recarregar };
}

export type ConsentimentoIA = ReturnType<typeof useConsentimento>;

/** Pede-se a autorização à pessoa e regista-se: fica com a data e com o nome de quem registou. */
function PedirAutorizacao({ c, quem }: { c: ConsentimentoIA; quem: string }) {
  return (
    <div className="space-y-3">
      <p className="text-[15px] text-muted">
        {maiuscula(quem)} ainda não autorizou o BOSS AI a ler a sua ficha. Pergunte-lhe: sem a autorização, nada da ficha segue para o BOSS AI.
      </p>
      <Erro>{c.erro}</Erro>
      <button type="button" className="btn btn-ghost w-full sm:w-auto" disabled={c.ocupado} onClick={() => void c.mudar(true)}>
        {c.ocupado ? "A registar…" : "Registar que autoriza"}
      </button>
      <p className="hint">Fica registado com a data de hoje e o seu nome. Pode retirar-se a qualquer momento.</p>
    </div>
  );
}

/** O resumo do que mudou desde a última visita, pedido por quem vai atender. Só se lê; não se grava. */
export function ResumoBossAI({ marcacao, c, quem }: { marcacao: string; c: ConsentimentoIA; quem: string }) {
  const [resumo, setResumo] = useState<ResumoIA | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  if (!c.ligada || !c.dados) return null;

  async function pedir() {
    setOcupado(true);
    setErro(null);
    try {
      setResumo(await ia.resumo(marcacao));
    } catch (err) {
      setErro(mensagem(err));
    }
    setOcupado(false);
  }

  return (
    <section className="card space-y-3 p-4" aria-labelledby="ia-resumo-titulo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Titulo id="ia-resumo-titulo">Resumo do BOSS AI</Titulo>
        {resumo && <span className="pill bg-accent-soft text-accent-text">Para confirmar</span>}
      </div>
      {!c.dados.ia ? (
        <PedirAutorizacao c={c} quem={quem} />
      ) : resumo ? (
        <>
          <p className="text-[15px] whitespace-pre-wrap">{resumo.resumo}</p>
          {resumo.pontos.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {resumo.pontos.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          )}
          <p className="hint">Escrito pelo BOSS AI a partir da ficha. Confira com a ficha e com {quem}: o BOSS AI pode enganar-se. Este resumo não fica guardado.</p>
          <Erro>{erro}</Erro>
          <button type="button" className={BOTAO_PEQUENO} disabled={ocupado} onClick={pedir}>{ocupado ? "A resumir…" : "Pedir de novo"}</button>
        </>
      ) : (
        <>
          <p className="text-[15px] text-muted">O BOSS AI lê as visitas anteriores e diz, em poucas linhas, o que mudou desde a última vez. Não diagnostica nem decide.</p>
          <Erro>{erro}</Erro>
          <button type="button" className="btn btn-ghost w-full sm:w-auto" disabled={ocupado} onClick={pedir}>{ocupado ? "A resumir…" : "Pedir o resumo"}</button>
          {c.dados.ia_em && (
            <p className="hint">
              Autorizado a {diaCurto(c.dados.ia_em.slice(0, 10))}.{" "}
              <button type="button" className="font-semibold underline underline-offset-2" disabled={c.ocupado} onClick={() => void c.mudar(false)}>Retirar a autorização</button>
            </p>
          )}
        </>
      )}
    </section>
  );
}

const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Grava a voz no próprio aparelho. Devolve a gravação quando se pára. */
function useGravador(onPronta: (audio: Blob) => void) {
  const [aGravar, setAGravar] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const gravador = useRef<MediaRecorder | null>(null);
  const pronta = useRef(onPronta);
  useEffect(() => {
    pronta.current = onPronta;
  });

  const parar = useCallback(() => {
    if (gravador.current && gravador.current.state !== "inactive") gravador.current.stop();
  }, []);

  // O relógio da gravação; ao chegar ao limite, pára sozinha.
  useEffect(() => {
    if (!aGravar) return;
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [aGravar]);
  useEffect(() => {
    if (aGravar && segundos >= MAX_SEGUNDOS) parar();
  }, [aGravar, segundos, parar]);
  // Ao sair do ecrã, o microfone fecha-se e a gravação a meio deita-se fora.
  useEffect(() => () => {
    const g = gravador.current;
    if (g) {
      g.ondataavailable = null;
      g.onstop = null;
      if (g.state !== "inactive") g.stop();
      g.stream.getTracks().forEach((f) => f.stop());
    }
  }, []);

  const comecar = useCallback(async () => {
    setErro(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErro("Este aparelho não grava voz no navegador. Escreva as notas em vez de as ditar.");
      return;
    }
    let som: MediaStream;
    try {
      som = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setErro("O microfone não está autorizado. Autorize-o nas definições do navegador, ou escreva em vez de ditar.");
      return;
    }
    const partes: Blob[] = [];
    const g = new MediaRecorder(som);
    g.ondataavailable = (e) => {
      if (e.data.size > 0) partes.push(e.data);
    };
    g.onstop = () => {
      som.getTracks().forEach((f) => f.stop());
      setAGravar(false);
      const audio = new Blob(partes, { type: g.mimeType || "audio/webm" });
      if (audio.size > 0) pronta.current(audio);
      else setErro("A gravação veio vazia. Grave de novo.");
    };
    gravador.current = g;
    setSegundos(0);
    setAGravar(true);
    g.start();
  }, []);

  return { aGravar, segundos, erro, comecar, parar };
}

/**
 * Ditar as notas: quem atende fala (ou escreve de seguida) e o BOSS AI arruma nos campos. O que ele propõe
 * fica à vista, campo a campo, e só passa para as notas com «Aceitar».
 */
export function DitadoBossAI({ marcacao, c, notas, quem, pedirAqui = true }: {
  marcacao: string;
  c: ConsentimentoIA;
  notas: Notas;
  quem: string;
  /** Falso quando o cartão do resumo já está no ecrã a pedir a autorização: não se pede duas vezes. */
  pedirAqui?: boolean;
}) {
  const [modo, setModo] = useState<"voz" | "texto">("voz");
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [proposta, setProposta] = useState<NotasIA | null>(null);
  /** Os campos da proposta que ainda não foram aceites nem postos de parte. */
  const [porVer, setPorVer] = useState<CampoTexto[]>([]);

  const arrumar = useCallback(async (pedir: () => Promise<NotasIA>) => {
    setOcupado(true);
    setErro(null);
    try {
      const r = await pedir();
      setProposta(r);
      setPorVer(ORDEM.filter((k) => !!r.campos[k]));
      setTexto("");
    } catch (err) {
      setErro(mensagem(err));
    }
    setOcupado(false);
  }, []);
  const gravador = useGravador((audio) => void arrumar(() => ia.notasDeAudio(marcacao, audio)));

  if (!c.ligada || !c.dados) return null;
  if (!c.dados.ia && !pedirAqui) return null;

  /** Junta o texto ao que já está escrito no campo (nunca apaga o que quem atende escreveu). */
  function aceitar(campos: CampoTexto[]) {
    if (!proposta) return;
    for (const k of campos) {
      const novo = proposta.campos[k];
      if (!novo) continue;
      const antes = notas.valores[k].trim();
      notas.mudar(k, antes ? `${antes}\n${novo}` : novo);
    }
    setPorVer((v) => v.filter((k) => !campos.includes(k)));
  }
  function fechar() {
    setProposta(null);
    setPorVer([]);
  }

  return (
    <section className="card space-y-3 p-4" aria-labelledby="ia-ditado-titulo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Titulo id="ia-ditado-titulo">Ditar as notas</Titulo>
        {proposta && porVer.length > 0 && <span className="pill bg-accent-soft text-accent-text">Para confirmar</span>}
      </div>

      {!c.dados.ia ? (
        <PedirAutorizacao c={c} quem={quem} />
      ) : proposta ? (
        <>
          {porVer.length === 0 ? (
            <p className="text-[15px] text-muted" role="status">
              {Object.keys(proposta.campos).length === 0 ? "O BOSS AI não encontrou nada para pôr nas notas. Veja abaixo o que se percebeu." : "Está tudo visto. O que aceitou já está nas notas, onde ainda o pode corrigir."}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted">O BOSS AI arrumou assim o que ditou. Leia e aceite só o que estiver certo; depois ainda pode corrigir nas notas.</p>
              <ul className="space-y-3">
                {porVer.map((k) => (
                  <li key={k} className="rounded-xl border border-line p-3">
                    <p className="text-xs font-semibold text-muted">{ROTULO[k]}</p>
                    <p className="mt-0.5 text-[15px] whitespace-pre-wrap">{proposta.campos[k]}</p>
                    {notas.valores[k].trim() && <p className="hint">Junta-se ao que já está escrito neste campo.</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" className="btn btn-primary btn-sm min-h-11" onClick={() => aceitar([k])}>Aceitar</button>
                      <button type="button" className={BOTAO_PEQUENO} onClick={() => setPorVer((v) => v.filter((x) => x !== k))}>Não usar</button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <details className="group text-sm">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-semibold text-muted [&::-webkit-details-marker]:hidden">
              <ChevronDown size={16} aria-hidden className="shrink-0 transition group-open:rotate-180" />
              O que o BOSS AI percebeu
            </summary>
            <p className="mt-1 whitespace-pre-wrap text-muted">{proposta.transcricao}</p>
          </details>
          <div className="flex flex-wrap gap-2">
            {porVer.length > 1 && <button type="button" className="btn btn-strong flex-1 sm:flex-none" onClick={() => aceitar(porVer)}>Aceitar tudo</button>}
            <button type="button" className="btn btn-ghost flex-1 sm:flex-none" onClick={fechar}>{porVer.length === 0 ? "Ditar mais" : "Deitar fora"}</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[15px] text-muted">Fale como se ditasse a um colega. O BOSS AI passa a escrito e arruma nos campos; nada entra nas notas sem o seu «Aceitar».</p>
          {modo === "voz" ? (
            <div className="space-y-3">
              {gravador.aGravar ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="btn btn-danger flex-1 sm:flex-none" onClick={gravador.parar}>
                    <Square size={16} aria-hidden />
                    Parar e arrumar
                  </button>
                  <p className="font-display text-lg font-bold tabular-nums" role="timer" aria-label="Tempo de gravação">
                    {relogio(gravador.segundos)} <span className="text-sm font-normal text-muted">de {relogio(MAX_SEGUNDOS)}</span>
                  </p>
                </div>
              ) : (
                <button type="button" className="btn btn-strong w-full sm:w-auto" disabled={ocupado} onClick={() => void gravador.comecar()}>
                  <Mic size={18} aria-hidden />
                  {ocupado ? "A arrumar as notas…" : "Começar a ditar"}
                </button>
              )}
              <Erro>{gravador.erro ?? erro}</Erro>
              {!gravador.aGravar && !ocupado && (
                <button type="button" className="flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink" onClick={() => setModo("texto")}>
                  Escrever em vez de ditar
                </button>
              )}
            </div>
          ) : (
            <>
              <div>
                <label className="field-label" htmlFor="ia-texto">O que quer pôr nas notas</label>
                <textarea id="ia-texto" className="field" rows={4} maxLength={12000} value={texto} disabled={ocupado} onChange={(e) => setTexto(e.target.value)} />
                <p className="hint">Escreva de seguida, sem separar por campos. Não escreva o nome nem o telefone da pessoa.</p>
              </div>
              <Erro>{erro}</Erro>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="button" className="btn btn-strong w-full sm:w-auto" disabled={ocupado || texto.trim().length < 3} onClick={() => void arrumar(() => ia.notasDeTexto(marcacao, texto.trim()))}>
                  {ocupado ? "A arrumar as notas…" : "Arrumar nas notas"}
                </button>
                {!ocupado && (
                  <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink" onClick={() => setModo("voz")}>
                    Ditar em vez de escrever
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
