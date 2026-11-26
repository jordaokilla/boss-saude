"use client";
// Os documentos de um atendimento: a lista (imprimir, anular) e as folhas para emitir uma receita, um atestado
// ou um pedido de exames.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Plus, Printer, Trash2, X } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { diaCurto, hoje, somarDias } from "@/lib/formato";
import type { AvisoReceita, Documento, Medicamento, TipoDocumento } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BOTAO_PEQUENO, maiuscula, quando, tituloDocumento } from "./comum";

const MAX_LINHAS = 20;
const MAX_EXAMES = 30;

interface Linha { chave: number; medicamento: string; dose: string; frequencia: string; duracao: string; notas: string }
const linhaNova = (chave: number): Linha => ({ chave, medicamento: "", dose: "", frequencia: "", duracao: "", notas: "" });

/** Emite e entrega o documento novo a quem abriu a folha. */
function useEmitir(marcacao: string, tipo: TipoDocumento, onEmitido: (d: Documento) => void) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function emitir(conteudo: Record<string, unknown>) {
    setOcupado(true);
    setErro(null);
    try {
      onEmitido(await api.documentoEmitir(marcacao, tipo, conteudo));
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }
  return { ocupado, erro, emitir };
}

function Receita({ marcacao, pessoa, alergias, onEmitido, onFechar }: { marcacao: string; pessoa: string; alergias: string[]; onEmitido: (d: Documento) => void; onFechar: () => void }) {
  const [linhas, setLinhas] = useState<Linha[]>([linhaNova(0)]);
  const proxima = useRef(1);
  const [notas, setNotas] = useState("");
  const { ocupado, erro, emitir } = useEmitir(marcacao, "receita", onEmitido);

  // Os medicamentos da casa, para sugerir enquanto se escreve.
  const [procura, setProcura] = useState("");
  const [sugestoes, setSugestoes] = useState<Medicamento[]>([]);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      api.medicamentos(procura.trim() || undefined)
        .then((l) => vivo && setSugestoes(l.filter((m) => m.activo)))
        .catch(() => undefined);
    }, procura ? 250 : 0);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [procura]);

  // Sempre que a lista de medicamentos muda, pergunta-se à base se algum choca com uma alergia registada.
  const chaveNomes = JSON.stringify(linhas.map((l) => l.medicamento.trim()).filter(Boolean));
  const [conferido, setConferido] = useState<{ chave: string; avisos: AvisoReceita[]; falhou: boolean } | null>(null);
  useEffect(() => {
    const nomes = JSON.parse(chaveNomes) as string[];
    if (nomes.length === 0) return;
    let vivo = true;
    const t = setTimeout(() => {
      api.receitaAvisos(pessoa, nomes)
        .then((a) => vivo && setConferido({ chave: chaveNomes, avisos: a, falhou: false }))
        .catch(() => vivo && setConferido({ chave: chaveNomes, avisos: [], falhou: true }));
    }, 400);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [chaveNomes, pessoa]);

  const comNome = linhas.filter((l) => l.medicamento.trim());
  const semNome = linhas.some((l) => !l.medicamento.trim() && (l.dose + l.frequencia + l.duracao + l.notas).trim());
  // Nulo enquanto a base não respondeu para a lista que está escrita.
  const resposta = comNome.length === 0 ? { avisos: [] as AvisoReceita[], falhou: false } : conferido?.chave === chaveNomes ? conferido : null;
  const precisaLer = !!resposta && (resposta.avisos.length > 0 || resposta.falhou);
  const chaveAvisos = resposta ? JSON.stringify([resposta.falhou, resposta.avisos]) : "";
  const [lido, setLido] = useState<string | null>(null);
  const leu = lido === chaveAvisos;

  const mudar = (chave: number, parte: Partial<Linha>) => setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...parte } : l)));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void emitir({
          linhas: comNome.map((l) => ({ medicamento: l.medicamento.trim(), dose: l.dose.trim() || null, frequencia: l.frequencia.trim() || null, duracao: l.duracao.trim() || null, notas: l.notas.trim() || null })),
          notas: notas.trim() || null,
        });
      }}
    >
      {alergias.length > 0 && (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {alergias.length === 1 ? "Alergia registada" : "Alergias registadas"}: {alergias.join(", ")}.
        </p>
      )}

      <ul className="space-y-3">
        {linhas.map((l, i) => {
          const alergias = (resposta?.avisos ?? []).filter((a) => a.medicamento === l.medicamento.trim()).map((a) => a.alergia);
          return (
            <li key={l.chave} className={`space-y-3 rounded-2xl border p-3.5 ${alergias.length > 0 ? "border-danger" : "border-line"}`}>
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <label className="field-label" htmlFor={`r-med-${l.chave}`}>Medicamento {linhas.length > 1 ? i + 1 : ""}</label>
                  <input
                    id={`r-med-${l.chave}`}
                    className="field"
                    list="r-medicamentos"
                    maxLength={200}
                    autoComplete="off"
                    value={l.medicamento}
                    onChange={(e) => {
                      mudar(l.chave, { medicamento: e.target.value });
                      setProcura(e.target.value);
                    }}
                  />
                </div>
                {linhas.length > 1 && (
                  <button type="button" className="btn btn-ghost px-3" aria-label={`Tirar o medicamento ${i + 1}`} onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                )}
              </div>
              {alergias.length > 0 && <p className="text-sm font-bold text-danger">Atenção: alergia registada a {alergias.join(", ")}.</p>}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="field-label" htmlFor={`r-dose-${l.chave}`}>Dose</label>
                  <input id={`r-dose-${l.chave}`} className="field" maxLength={100} autoComplete="off" placeholder="1 comprimido de 500 mg" value={l.dose} onChange={(e) => mudar(l.chave, { dose: e.target.value })} />
                </div>
                <div>
                  <label className="field-label" htmlFor={`r-freq-${l.chave}`}>De quantas em quantas horas</label>
                  <input id={`r-freq-${l.chave}`} className="field" maxLength={100} autoComplete="off" placeholder="de 8 em 8 horas" value={l.frequencia} onChange={(e) => mudar(l.chave, { frequencia: e.target.value })} />
                </div>
                <div>
                  <label className="field-label" htmlFor={`r-dur-${l.chave}`}>Durante quantos dias</label>
                  <input id={`r-dur-${l.chave}`} className="field" maxLength={100} autoComplete="off" placeholder="5 dias" value={l.duracao} onChange={(e) => mudar(l.chave, { duracao: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="field-label" htmlFor={`r-nota-${l.chave}`}>Notas deste medicamento</label>
                <input id={`r-nota-${l.chave}`} className="field" maxLength={300} autoComplete="off" placeholder="Depois das refeições" value={l.notas} onChange={(e) => mudar(l.chave, { notas: e.target.value })} />
              </div>
            </li>
          );
        })}
      </ul>
      <datalist id="r-medicamentos">{sugestoes.map((m) => <option key={m.id} value={m.nome} />)}</datalist>

      <button
        type="button"
        className="btn btn-ghost w-full"
        disabled={linhas.length >= MAX_LINHAS}
        onClick={() => {
          const chave = proxima.current++;
          setLinhas((ls) => [...ls, linhaNova(chave)]);
        }}
      >
        <Plus size={18} aria-hidden />
        Acrescentar medicamento
      </button>

      <div>
        <label className="field-label" htmlFor="r-notas">Notas gerais</label>
        <textarea id="r-notas" className="field" rows={2} maxLength={1000} placeholder="Beber muita água e descansar." value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>

      {precisaLer && resposta && (
        <div className="space-y-2.5 rounded-xl bg-danger-soft px-4 py-3 text-danger" role="alert">
          {resposta.falhou ? (
            <p className="text-sm font-semibold">Não foi possível conferir as alergias desta pessoa. Confira-as na ficha antes de emitir.</p>
          ) : (
            <ul className="space-y-1.5">
              {resposta.avisos.map((a) => (
                <li key={`${a.medicamento}|${a.alergia}`} className="text-sm font-semibold">
                  <span className="font-bold">{a.medicamento}.</span> {a.texto}
                </li>
              ))}
            </ul>
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-danger" checked={leu} onChange={(e) => setLido(e.target.checked ? chaveAvisos : null)} />
            Li o aviso
          </label>
        </div>
      )}
      {semNome && <p className="text-sm font-medium text-danger" role="alert">Escreva o nome do medicamento em cada linha.</p>}
      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={ocupado || comNome.length === 0 || semNome || !resposta || (precisaLer && !leu)}>
          {ocupado ? "A emitir…" : comNome.length > 0 && !resposta ? "A conferir as alergias…" : "Emitir a receita"}
        </button>
      </div>
      <p className="hint text-center">O aviso de alergias ajuda, não substitui quem receita.</p>
    </form>
  );
}

function Atestado({ marcacao, onEmitido, onFechar }: { marcacao: string; onEmitido: (d: Documento) => void; onFechar: () => void }) {
  const [dias, setDias] = useState("1");
  const [desde, setDesde] = useState(hoje);
  const [texto, setTexto] = useState("");
  const { ocupado, erro, emitir } = useEmitir(marcacao, "atestado", onEmitido);
  const n = /^\d{1,3}$/.test(dias) ? Number(dias) : 0;
  const valido = n >= 1 && n <= 365 && /^\d{4}-\d{2}-\d{2}$/.test(desde);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void emitir({ dias: n, desde, texto: texto.trim() || null });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="a-dias">Número de dias</label>
          <input id="a-dias" className="field" inputMode="numeric" autoComplete="off" maxLength={3} value={dias} onChange={(e) => setDias(e.target.value.replace(/\D/g, ""))} aria-describedby="a-ajuda" />
        </div>
        <div>
          <label className="field-label" htmlFor="a-desde">A partir de</label>
          <input id="a-desde" className="field" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
      </div>
      <p id="a-ajuda" className={`text-sm ${valido ? "text-muted" : "font-medium text-danger"}`} role="status">
        {valido
          ? n === 1 ? `Repouso no dia ${diaCurto(desde)}.` : `Repouso de ${diaCurto(desde)} a ${diaCurto(somarDias(desde, n - 1))}.`
          : "O atestado vai de 1 a 365 dias, a partir de um dia."}
      </p>
      <div>
        <label className="field-label" htmlFor="a-texto">Texto (opcional)</label>
        <textarea id="a-texto" className="field" rows={3} maxLength={2000} placeholder="Repouso em casa." value={texto} onChange={(e) => setTexto(e.target.value)} aria-describedby="a-texto-ajuda" />
        <p id="a-texto-ajuda" className="hint">Sai impresso no atestado. Quem lê o QR não vê este texto.</p>
      </div>
      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={ocupado || !valido}>{ocupado ? "A emitir…" : "Emitir o atestado"}</button>
      </div>
    </form>
  );
}

function Exames({ marcacao, onEmitido, onFechar }: { marcacao: string; onEmitido: (d: Documento) => void; onFechar: () => void }) {
  const [exames, setExames] = useState<string[]>([]);
  const [novo, setNovo] = useState("");
  const [notas, setNotas] = useState("");
  const { ocupado, erro, emitir } = useEmitir(marcacao, "exames", onEmitido);

  const junta = (lista: string[], texto: string) => {
    const t = texto.trim();
    return !t || lista.some((e) => e.toLowerCase() === t.toLowerCase()) ? lista : [...lista, t];
  };
  const acrescentar = () => {
    setExames((l) => junta(l, novo));
    setNovo("");
  };
  // O que ficou escrito no campo, sem «Acrescentar», também segue.
  const todos = junta(exames, novo);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void emitir({ exames: todos, notas: notas.trim() || null });
      }}
    >
      <div>
        <label className="field-label" htmlFor="e-novo">Exame</label>
        <div className="flex gap-2">
          <input
            id="e-novo"
            className="field min-w-0 flex-1"
            maxLength={120}
            autoComplete="off"
            placeholder="Hemograma"
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              acrescentar();
            }}
          />
          <button type="button" className="btn btn-ghost shrink-0" disabled={!novo.trim() || exames.length >= MAX_EXAMES} onClick={acrescentar}>Acrescentar</button>
        </div>
      </div>
      {exames.length === 0 ? (
        <p className="text-sm text-muted">Escreva o exame e toque em «Acrescentar». O pedido leva entre 1 e {MAX_EXAMES} exames.</p>
      ) : (
        <ul className="divide-y divide-divider rounded-xl border border-line px-3.5" aria-label="Exames pedidos">
          {exames.map((ex) => (
            <li key={ex} className="flex items-center justify-between gap-3 py-1.5">
              <span className="min-w-0 text-[15px]">{ex}</span>
              <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink" aria-label={`Tirar ${ex}`} onClick={() => setExames((l) => l.filter((x) => x !== ex))}>
                <X size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <label className="field-label" htmlFor="e-notas">Notas</label>
        <textarea id="e-notas" className="field" rows={2} maxLength={1000} placeholder="Em jejum." value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>
      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={ocupado || todos.length === 0 || todos.length > MAX_EXAMES}>{ocupado ? "A emitir…" : "Emitir o pedido"}</button>
      </div>
    </form>
  );
}

function Anular({ documento, onAnulado, onFechar }: { documento: Documento; onAnulado: (d: Documento) => void; onFechar: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try {
          onAnulado(await api.documentoAnular(documento.id, motivo));
        } catch (err) {
          setErro(mensagem(err));
          setOcupado(false);
        }
      }}
    >
      <p className="text-[15px] text-muted">O número não volta a ser usado e quem ler o QR passa a ver que o documento foi anulado.</p>
      <div>
        <label className="field-label" htmlFor="d-motivo">Motivo da anulação</label>
        <input id="d-motivo" className="field" maxLength={500} autoComplete="off" placeholder="Dias errados, medicamento trocado…" value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-describedby="d-motivo-ajuda" />
        <p id="d-motivo-ajuda" className="hint">Fica registado com o seu nome.</p>
      </div>
      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Voltar</button>
        <button type="submit" className="btn btn-danger" disabled={ocupado || !motivo.trim()}>{ocupado ? "A anular…" : "Anular"}</button>
      </div>
    </form>
  );
}

const TITULO_DA_FOLHA: Record<TipoDocumento, string> = { receita: "Receita", atestado: "Atestado", exames: "Pedido de exames" };

/**
 * `documentos`: os deste atendimento, pela ordem em que saíram. `podeEmitir`: o atendimento ainda está aberto
 * ou concluiu-se há menos de 24 horas. `onMudar` recebe a lista com o documento novo ou anulado.
 */
export function BlocoDocumentos({ marcacao, pessoa, alergias, documentos, podeEmitir, onMudar }: {
  marcacao: string;
  pessoa: string;
  alergias: string[];
  documentos: Documento[];
  podeEmitir: boolean;
  onMudar: (d: Documento[]) => void;
}) {
  const [aberta, setAberta] = useState<TipoDocumento | null>(null);
  const [aAnular, setAAnular] = useState<Documento | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  const emitido = (d: Documento) => {
    onMudar([...documentos, d]);
    setFeito(`${tituloDocumento(d.tipo, d.numero)}: já se pode imprimir.`);
    setAberta(null);
  };
  const anulado = (d: Documento) => {
    onMudar(documentos.map((x) => (x.id === d.id ? d : x)));
    setFeito(`${tituloDocumento(d.tipo, d.numero)}: documento anulado.`);
    setAAnular(null);
  };

  return (
    <section className="card space-y-3 p-4" aria-labelledby="documentos-titulo">
      <h2 id="documentos-titulo" className="font-display text-base font-bold">Receita, atestado e exames</h2>
      {feito && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-semibold text-success" role="status">{feito}</p>}
      {documentos.length === 0 ? (
        <p className="text-sm text-muted">{podeEmitir ? "Ainda não há documentos neste atendimento." : "Este atendimento não tem documentos."}</p>
      ) : (
        <ul className="divide-y divide-divider">
          {documentos.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className={`text-[15px] font-semibold ${d.anulado_em ? "text-muted line-through" : ""}`}>{tituloDocumento(d.tipo, d.numero)}</p>
                <p className="text-xs text-muted">
                  {d.anulado_em
                    ? <span className="font-semibold text-danger">Anulado{d.anulado_motivo ? `: ${d.anulado_motivo}` : ""}</span>
                    : maiuscula(quando(d.emitido_em))}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Link href={`/documento?id=${d.id}`} target="_blank" rel="noopener" className={BOTAO_PEQUENO} aria-label={`Imprimir ${tituloDocumento(d.tipo, d.numero)}`}>
                  <Printer size={15} aria-hidden />
                  Imprimir
                </Link>
                {!d.anulado_em && (
                  <button type="button" className="btn btn-danger btn-sm min-h-11" aria-label={`Anular ${tituloDocumento(d.tipo, d.numero)}`} onClick={() => setAAnular(d)}>Anular</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {podeEmitir ? (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className="btn btn-strong px-2 text-sm" onClick={() => setAberta("receita")}>Receita</button>
          <button type="button" className="btn btn-ghost px-2 text-sm" onClick={() => setAberta("atestado")}>Atestado</button>
          <button type="button" className="btn btn-ghost px-2 text-sm" onClick={() => setAberta("exames")}>Pedido de exames</button>
        </div>
      ) : (
        <p className="text-sm text-muted">Os documentos emitem-se durante o atendimento ou nas 24 horas seguintes.</p>
      )}

      <Folha aberta={!!aberta} titulo={aberta ? TITULO_DA_FOLHA[aberta] : ""} onFechar={() => setAberta(null)}>
        {aberta === "receita" && <Receita marcacao={marcacao} pessoa={pessoa} alergias={alergias} onEmitido={emitido} onFechar={() => setAberta(null)} />}
        {aberta === "atestado" && <Atestado marcacao={marcacao} onEmitido={emitido} onFechar={() => setAberta(null)} />}
        {aberta === "exames" && <Exames marcacao={marcacao} onEmitido={emitido} onFechar={() => setAberta(null)} />}
      </Folha>
      <Folha aberta={!!aAnular} titulo={aAnular ? `Anular ${tituloDocumento(aAnular.tipo, aAnular.numero)}` : ""} onFechar={() => setAAnular(null)}>
        {aAnular && <Anular key={aAnular.id} documento={aAnular} onAnulado={anulado} onFechar={() => setAAnular(null)} />}
      </Folha>
    </section>
  );
}
