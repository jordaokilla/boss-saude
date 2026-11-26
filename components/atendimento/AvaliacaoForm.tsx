"use client";
// A avaliação antes do tratamento (estética): o que a cliente respondeu, o que isso diz sobre o serviço de hoje
// e a folha para fazer uma avaliação nova.
import { useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { PERGUNTAS, diaCurto, hoje } from "@/lib/formato";
import type { Avaliacao, AvaliacaoDados, AvisosAvaliacao, ChaveAvaliacao } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BOTAO_PEQUENO, ROMANOS, fototipo, maiuscula, quando } from "./comum";

/** Uma avaliação já feita: as respostas com «sim», a pele, o objectivo e o consentimento. */
export function ResumoAvaliacao({ avaliacao }: { avaliacao: Avaliacao }) {
  const sim = PERGUNTAS.filter((p) => avaliacao.respostas[p.chave] === true);
  const dados = [
    { rotulo: "Fototipo", texto: fototipo(avaliacao.fototipo) },
    { rotulo: "Tipo de pele", texto: avaliacao.tipo_pele },
    { rotulo: "Objectivo", texto: avaliacao.objectivo },
    { rotulo: "Notas", texto: avaliacao.notas },
  ].filter((d) => d.texto);
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-muted">{maiuscula(quando(avaliacao.feita_em))}{avaliacao.feita_por ? ` · ${avaliacao.feita_por}` : ""}</p>
      {sim.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Respostas com sim">
          {sim.map((p) => (
            <li key={p.chave} className="pill bg-accent-soft text-accent-text">
              {p.curto}{p.chave === "sol_recente" && avaliacao.sol_data ? ` · ${diaCurto(avaliacao.sol_data)}` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Respondeu «não» a todas as perguntas.</p>
      )}
      {dados.length > 0 && (
        <dl className="space-y-1.5 text-[15px]">
          {dados.map((d) => (
            <div key={d.rotulo}>
              <dt className="inline text-muted">{d.rotulo}: </dt>
              <dd className="inline font-medium whitespace-pre-wrap">{d.texto}</dd>
            </div>
          ))}
        </dl>
      )}
      {avaliacao.consentimento_nome ? (
        <p className="flex items-start gap-2 text-sm font-medium text-success">
          <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden />
          <span>Consentimento assinado por {avaliacao.consentimento_nome}{avaliacao.consentimento_em ? `, ${quando(avaliacao.consentimento_em)}` : ""}.</span>
        </p>
      ) : (
        <p className="text-sm text-muted">Sem consentimento assinado.</p>
      )}
    </div>
  );
}

/** O que a avaliação diz sobre este serviço neste dia: o que avisa (neutro) e o que impede (vermelho). */
function AvisosDoServico({ avisos }: { avisos: AvisosAvaliacao }) {
  return (
    <div className="space-y-2">
      {!avisos.apta && (
        <div className="flex items-start gap-2.5 rounded-xl bg-danger-soft px-4 py-3 text-danger" role="alert">
          <TriangleAlert size={19} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-display text-[15px] font-bold">A avaliação não permite este tratamento hoje</p>
            {avisos.primeira_data && <p className="text-sm font-medium">Primeira data possível: {diaCurto(avisos.primeira_data)}.</p>}
          </div>
        </div>
      )}
      {avisos.avisos.length > 0 ? (
        <ul className="space-y-1.5" aria-label="O que a avaliação diz sobre este serviço">
          {avisos.avisos.map((a) => (
            <li key={a.chave} className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${a.nivel === "impede" ? "bg-danger-soft text-danger" : "bg-divider text-ink"}`}>
              <span className="font-bold">{a.nivel === "impede" ? "Impede" : "Atenção"}:</span> {a.texto}
              {a.ate ? `. Pode a partir de ${diaCurto(a.ate)}.` : ""}
            </li>
          ))}
        </ul>
      ) : (
        avisos.apta && <p className="text-sm font-medium text-success">Nada na avaliação impede este tratamento hoje.</p>
      )}
    </div>
  );
}

const TIPOS_DE_PELE = ["Normal", "Seca", "Oleosa", "Mista", "Sensível"];
const SEM_RESPOSTAS = Object.fromEntries(PERGUNTAS.map((p) => [p.chave, false])) as Record<ChaveAvaliacao, boolean>;

/** As perguntas, uma a uma, com «não» por omissão. */
function FormularioAvaliacao({ pessoa, marcacao, quem, inicio, onGuardada, onFechar }: {
  pessoa: string;
  marcacao: string;
  quem: string;
  inicio: { fototipo: number | null; tipo_pele: string | null };
  onGuardada: () => Promise<void> | void;
  onFechar: () => void;
}) {
  const [respostas, setRespostas] = useState<Record<ChaveAvaliacao, boolean>>(SEM_RESPOSTAS);
  const [solData, setSolData] = useState("");
  const [foto, setFoto] = useState<number | null>(inicio.fototipo);
  const [pele, setPele] = useState(inicio.tipo_pele ?? "");
  const [objectivo, setObjectivo] = useState("");
  const [notas, setNotas] = useState("");
  const [consentimento, setConsentimento] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [dia] = useState(hoje);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        const dados: AvaliacaoDados = {
          respostas,
          sol_data: respostas.sol_recente && solData ? solData : null,
          fototipo: foto,
          tipo_pele: pele.trim() || null,
          objectivo: objectivo.trim() || null,
          notas: notas.trim() || null,
          consentimento_nome: consentimento.trim() || null,
        };
        try {
          await api.avaliacaoGuardar(pessoa, dados, marcacao);
          await onGuardada();
          onFechar();
        } catch (err) {
          setErro(mensagem(err));
          setOcupado(false);
        }
      }}
    >
      <ul className="divide-y divide-divider">
        {PERGUNTAS.map((p) => (
          <li key={p.chave} className="py-2.5 first:pt-0">
            <div className="flex items-center justify-between gap-3">
              <span id={`av-p-${p.chave}`} className="min-w-0 text-[15px] font-medium">{p.pergunta}</span>
              <div className="flex shrink-0 gap-1.5" role="radiogroup" aria-labelledby={`av-p-${p.chave}`}>
                {[false, true].map((v) => (
                  <label
                    key={String(v)}
                    className={`flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-xl border px-2 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${respostas[p.chave] === v ? (v ? "border-accent bg-accent text-on-accent" : "border-strong bg-strong text-on-strong") : "border-line bg-surface"}`}
                  >
                    <input type="radio" name={`av-${p.chave}`} className="sr-only" checked={respostas[p.chave] === v} onChange={() => setRespostas((r) => ({ ...r, [p.chave]: v }))} />
                    {v ? "Sim" : "Não"}
                  </label>
                ))}
              </div>
            </div>
            {p.chave === "sol_recente" && respostas.sol_recente && (
              <div className="mt-3">
                <label className="field-label" htmlFor="av-sol">Em que dia esteve ao sol pela última vez</label>
                <input id="av-sol" className="field" type="date" max={dia} value={solData} onChange={(e) => setSolData(e.target.value)} aria-describedby="av-sol-ajuda" />
                <p id="av-sol-ajuda" className="hint">Se não souber o dia, conta-se a partir de hoje.</p>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div>
        <span className="field-label" id="av-foto">Fototipo da pele</span>
        <div className="grid grid-cols-6 gap-1.5" role="group" aria-labelledby="av-foto">
          {ROMANOS.map((r, i) => (
            <button
              key={r}
              type="button"
              aria-pressed={foto === i + 1}
              aria-label={`Fototipo ${r}`}
              onClick={() => setFoto(foto === i + 1 ? null : i + 1)}
              className={`flex min-h-11 items-center justify-center rounded-xl border text-sm font-bold ${foto === i + 1 ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"}`}
            >
              {r}
            </button>
          ))}
        </div>
        <p className="hint">Do mais claro (I) ao mais escuro (VI). Toque outra vez para tirar.</p>
      </div>

      <div>
        <label className="field-label" htmlFor="av-pele">Tipo de pele</label>
        <input id="av-pele" className="field" list="av-peles" maxLength={120} autoComplete="off" value={pele} onChange={(e) => setPele(e.target.value)} />
        <datalist id="av-peles">{TIPOS_DE_PELE.map((t) => <option key={t} value={t} />)}</datalist>
      </div>
      <div>
        <label className="field-label" htmlFor="av-objectivo">Objectivo</label>
        <textarea id="av-objectivo" className="field" rows={2} maxLength={2000} value={objectivo} onChange={(e) => setObjectivo(e.target.value)} />
      </div>
      <div>
        <label className="field-label" htmlFor="av-notas">Notas</label>
        <textarea id="av-notas" className="field" rows={2} maxLength={2000} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>
      <div>
        <label className="field-label" htmlFor="av-consentimento">Consentimento: {quem} escreve o seu nome</label>
        <input id="av-consentimento" className="field" maxLength={120} autoComplete="off" value={consentimento} onChange={(e) => setConsentimento(e.target.value)} aria-describedby="av-consentimento-ajuda" />
        <p id="av-consentimento-ajuda" className="hint">Fica guardado com o dia e a hora. Sem nome, a avaliação fica sem consentimento assinado.</p>
      </div>

      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? "A guardar…" : "Guardar"}</button>
      </div>
    </form>
  );
}

/**
 * O bloco da avaliação no ecrã da sessão. `podeFazer`: a sessão ainda se pode mudar.
 * `onGuardada` volta a carregar o contexto (a avaliação nova muda os avisos e a ficha).
 */
export function BlocoAvaliacao({ pessoa, marcacao, quem, avaliacao, avisos, precisa, podeFazer, inicio, onGuardada }: {
  pessoa: string;
  marcacao: string;
  quem: string;
  avaliacao: Avaliacao | null;
  avisos: AvisosAvaliacao | null;
  precisa: boolean;
  podeFazer: boolean;
  inicio: { fototipo: number | null; tipo_pele: string | null };
  onGuardada: () => Promise<void> | void;
}) {
  const [aberta, setAberta] = useState(false);
  return (
    <section id="avaliacao" className="card scroll-mt-36 space-y-3 p-4" aria-labelledby="avaliacao-titulo">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="avaliacao-titulo" className="font-display text-base font-bold">Avaliação antes do tratamento</h2>
        {podeFazer && (
          <button type="button" className={avaliacao ? BOTAO_PEQUENO : "btn btn-primary btn-sm min-h-11"} onClick={() => setAberta(true)}>
            {avaliacao ? "Nova avaliação" : "Fazer a avaliação"}
          </button>
        )}
      </div>
      {precisa && (
        <p className="flex items-start gap-2.5 rounded-xl bg-accent-soft px-4 py-3 text-sm font-semibold text-accent-text" role="status">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          Este serviço pede a avaliação antes da primeira sessão
        </p>
      )}
      {avisos && <AvisosDoServico avisos={avisos} />}
      {avaliacao ? <ResumoAvaliacao avaliacao={avaliacao} /> : !precisa && <p className="text-sm text-muted">Ainda não há avaliação. Este serviço não a exige, mas pode fazê-la.</p>}
      <Folha aberta={aberta} titulo={avaliacao ? "Nova avaliação" : "Avaliação antes do tratamento"} onFechar={() => setAberta(false)}>
        {aberta && <FormularioAvaliacao pessoa={pessoa} marcacao={marcacao} quem={quem} inicio={inicio} onGuardada={onGuardada} onFechar={() => setAberta(false)} />}
      </Folha>
    </section>
  );
}
