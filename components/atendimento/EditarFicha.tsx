"use client";
// A folha para mudar a ficha de saúde. A enfermagem muda os alertas; quem atende a pessoa muda tudo.
import { useState } from "react";
import { X } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import type { Alertas, Ficha, FichaSaude } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { ROMANOS } from "./comum";

const GRUPOS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** Junta um texto novo à lista, sem vazios nem repetidos. */
function juntar(lista: string[], novo: string): string[] {
  const t = novo.trim();
  if (!t || lista.some((i) => i.trim().toLowerCase() === t.toLowerCase())) return lista;
  return [...lista, t];
}

/** Uma lista de textos (alergias, doenças): um campo com «Acrescentar» e cada linha com o seu «Remover». */
function ListaDeTextos({ id, titulo, exemplo, perigo = false, itens, novo, onNovo, onMudar }: {
  id: string;
  titulo: string;
  exemplo: string;
  perigo?: boolean;
  itens: string[];
  novo: string;
  onNovo: (v: string) => void;
  onMudar: (v: string[]) => void;
}) {
  const acrescentar = () => {
    onMudar(juntar(itens, novo));
    onNovo("");
  };
  return (
    <div>
      <label className="field-label" htmlFor={id}>{titulo}</label>
      {itens.length > 0 && (
        <ul className="mb-2 space-y-1.5" aria-label={`${titulo} registadas`}>
          {itens.map((i) => (
            <li key={i} className={`flex min-h-11 items-center justify-between gap-2 rounded-xl pl-3.5 text-sm font-semibold ${perigo ? "bg-danger-soft text-danger" : "bg-divider text-ink"}`}>
              <span className="min-w-0 py-2 break-words">{i}</span>
              <button type="button" aria-label={`Remover ${i}`} onClick={() => onMudar(itens.filter((x) => x !== i))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                <X size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          className="field min-w-0 flex-1"
          value={novo}
          maxLength={120}
          autoComplete="off"
          placeholder={exemplo}
          onChange={(e) => onNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            acrescentar();
          }}
        />
        <button type="button" className="btn btn-ghost shrink-0" disabled={!novo.trim()} onClick={acrescentar}>Acrescentar</button>
      </div>
    </div>
  );
}

/**
 * `completa`: quem chama atende a pessoa e muda a ficha toda; senão (enfermagem) só os alertas.
 * `comPele`: a casa tem estética (fototipo e tipo de pele). `podeEstarGravida`: esconde-se a pergunta nos homens.
 */
export function EditarFicha({ pessoa, saude, completa, comPele, podeEstarGravida, onGuardada, onFechar }: {
  pessoa: string;
  saude: FichaSaude | Alertas;
  completa: boolean;
  comPele: boolean;
  podeEstarGravida: boolean;
  onGuardada: (f: Ficha) => void;
  onFechar: () => void;
}) {
  const toda = saude as Partial<FichaSaude>;
  const [alergias, setAlergias] = useState(saude.alergias);
  const [novaAlergia, setNovaAlergia] = useState("");
  const [condicoes, setCondicoes] = useState(saude.condicoes);
  const [novaCondicao, setNovaCondicao] = useState("");
  const [medicacao, setMedicacao] = useState(saude.medicacao ?? "");
  const [grupo, setGrupo] = useState(saude.grupo_sanguineo ?? "");
  const [gravida, setGravida] = useState(saude.gravida);
  const [cirurgias, setCirurgias] = useState(toda.cirurgias ?? "");
  const [familia, setFamilia] = useState(toda.familia ?? "");
  const [foto, setFoto] = useState<number | null>(toda.fototipo ?? null);
  const [pele, setPele] = useState(toda.tipo_pele ?? "");
  const [notas, setNotas] = useState(toda.notas ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try {
          onGuardada(await api.fichaGuardar(pessoa, {
            // O que ficou escrito no campo, sem «Acrescentar», também segue.
            alergias: juntar(alergias, novaAlergia),
            condicoes: juntar(condicoes, novaCondicao),
            medicacao: medicacao.trim() || null,
            grupo_sanguineo: grupo || null,
            gravida,
            ...(completa ? { cirurgias: cirurgias.trim() || null, familia: familia.trim() || null, notas: notas.trim() || null } : {}),
            ...(completa && comPele ? { fototipo: foto, tipo_pele: pele.trim() || null } : {}),
          }));
          onFechar();
        } catch (err) {
          setErro(mensagem(err));
          setOcupado(false);
        }
      }}
    >
      <fieldset disabled={ocupado} className="min-w-0 space-y-5">
        <legend className="sr-only">Alertas de saúde</legend>
        <ListaDeTextos id="f-alergias" titulo="Alergias" exemplo="Penicilina" perigo itens={alergias} novo={novaAlergia} onNovo={setNovaAlergia} onMudar={setAlergias} />
        <ListaDeTextos id="f-condicoes" titulo="Doenças" exemplo="Asma, diabetes…" itens={condicoes} novo={novaCondicao} onNovo={setNovaCondicao} onMudar={setCondicoes} />
        <div>
          <label className="field-label" htmlFor="f-medicacao">Medicação habitual</label>
          <textarea id="f-medicacao" className="field" rows={2} maxLength={2000} value={medicacao} onChange={(e) => setMedicacao(e.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor="f-grupo">Grupo sanguíneo</label>
          <select id="f-grupo" className="field" value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            <option value="">Sem registo</option>
            {GRUPOS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        {(podeEstarGravida || gravida) && (
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[15px] font-medium has-[:checked]:border-danger has-[:checked]:bg-danger-soft has-[:checked]:text-danger">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-danger" checked={gravida} onChange={(e) => setGravida(e.target.checked)} />
            Grávida
          </label>
        )}
      </fieldset>

      {completa && (
        <fieldset disabled={ocupado} className="min-w-0 space-y-5 border-t border-divider pt-5">
          <legend className="sr-only">Ficha clínica</legend>
          <div>
            <label className="field-label" htmlFor="f-cirurgias">Cirurgias</label>
            <textarea id="f-cirurgias" className="field" rows={2} maxLength={2000} value={cirurgias} onChange={(e) => setCirurgias(e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="f-familia">Antecedentes da família</label>
            <textarea id="f-familia" className="field" rows={2} maxLength={2000} value={familia} onChange={(e) => setFamilia(e.target.value)} />
          </div>
          {comPele && (
            <>
              <div>
                <span className="field-label" id="f-foto">Fototipo da pele</span>
                <div className="grid grid-cols-6 gap-1.5" role="group" aria-labelledby="f-foto">
                  {ROMANOS.map((r, i) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={foto === i + 1}
                      aria-label={`Fototipo ${r}`}
                      onClick={() => setFoto(foto === i + 1 ? null : i + 1)}
                      className={`flex min-h-11 items-center justify-center rounded-xl border text-sm font-bold disabled:opacity-50 ${foto === i + 1 ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <p className="hint">Do mais claro (I) ao mais escuro (VI). Toque outra vez para tirar.</p>
              </div>
              <div>
                <label className="field-label" htmlFor="f-pele">Tipo de pele</label>
                <input id="f-pele" className="field" maxLength={120} autoComplete="off" value={pele} onChange={(e) => setPele(e.target.value)} />
              </div>
            </>
          )}
          <div>
            <label className="field-label" htmlFor="f-notas">Notas</label>
            <textarea id="f-notas" className="field" rows={3} maxLength={4000} value={notas} onChange={(e) => setNotas(e.target.value)} aria-describedby="f-notas-ajuda" />
            <p id="f-notas-ajuda" className="hint">Só quem atende esta pessoa lê estas notas.</p>
          </div>
        </fieldset>
      )}

      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? "A guardar…" : "Guardar"}</button>
      </div>
    </form>
  );
}
