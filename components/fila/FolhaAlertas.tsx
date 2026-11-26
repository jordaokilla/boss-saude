"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import type { Alertas, PessoaResumo } from "@/lib/tipos";
import { Folha } from "@/components/Folha";
import { Erro } from "@/components/Moldura";

const GRUPOS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Junta um texto novo à lista, sem vazios nem repetidos. */
function juntar(lista: string[], novo: string): string[] {
  const t = novo.trim();
  if (!t || lista.some((i) => igual(i, t))) return lista;
  return [...lista, t];
}

/** Uma lista de textos (alergias, doenças): um campo com «Acrescentar» e cada linha com «Remover». */
function ListaDeTextos({ id, titulo, exemplo, perigo = false, itens, novo, desligado, onNovo, onMudar }: {
  id: string;
  titulo: string;
  exemplo: string;
  perigo?: boolean;
  itens: string[];
  novo: string;
  desligado: boolean;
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
              <button
                type="button"
                aria-label={`Remover ${i}`}
                disabled={desligado}
                onClick={() => onMudar(itens.filter((x) => x !== i))}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-50"
              >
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
          disabled={desligado}
          onChange={(e) => onNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            acrescentar();
          }}
        />
        <button type="button" className="btn btn-ghost shrink-0" disabled={desligado || !novo.trim()} onClick={acrescentar}>Acrescentar</button>
      </div>
    </div>
  );
}

function Formulario({ pessoa, alertas, onFechar, onGuardado }: { pessoa: PessoaResumo; alertas: Alertas; onFechar: () => void; onGuardado: () => Promise<void> }) {
  const [alergias, setAlergias] = useState(alertas.alergias);
  const [novaAlergia, setNovaAlergia] = useState("");
  const [condicoes, setCondicoes] = useState(alertas.condicoes);
  const [novaCondicao, setNovaCondicao] = useState("");
  const [medicacao, setMedicacao] = useState(alertas.medicacao ?? "");
  const [grupo, setGrupo] = useState(alertas.grupo_sanguineo ?? "");
  const [gravida, setGravida] = useState(alertas.gravida);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // A pergunta da gravidez não se faz a um homem (mas mostra-se se já estiver marcada, para se poder tirar).
  const perguntaGravidez = pessoa.sexo !== "m" || alertas.gravida;

  async function guardar() {
    setOcupado(true);
    setErro(null);
    try {
      // O que ficou escrito no campo sem tocar em «Acrescentar» também conta.
      await api.fichaGuardar(pessoa.id, {
        alergias: juntar(alergias, novaAlergia),
        condicoes: juntar(condicoes, novaCondicao),
        medicacao: medicacao.trim() || null,
        grupo_sanguineo: grupo || null,
        gravida,
      });
      await onGuardado();
      onFechar();
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Ficam na ficha de {pessoa.nome} e aparecem a quem faz a triagem e a quem atende.</p>
      <ListaDeTextos
        id="al-alergias"
        titulo="Alergias"
        exemplo="Escreva uma alergia"
        perigo
        itens={alergias}
        novo={novaAlergia}
        desligado={ocupado}
        onNovo={setNovaAlergia}
        onMudar={setAlergias}
      />
      <ListaDeTextos
        id="al-condicoes"
        titulo="Doenças crónicas"
        exemplo="Escreva uma doença"
        itens={condicoes}
        novo={novaCondicao}
        desligado={ocupado}
        onNovo={setNovaCondicao}
        onMudar={setCondicoes}
      />
      <div>
        <label className="field-label" htmlFor="al-medicacao">Medicação habitual</label>
        <textarea
          id="al-medicacao"
          className="field"
          rows={2}
          maxLength={2000}
          value={medicacao}
          disabled={ocupado}
          onChange={(e) => setMedicacao(e.target.value)}
        />
        <p className="hint">O que toma todos os dias, com a dose se a souber.</p>
      </div>
      <div>
        <label className="field-label" htmlFor="al-grupo">Grupo sanguíneo</label>
        <select id="al-grupo" className="field" value={grupo} disabled={ocupado} onChange={(e) => setGrupo(e.target.value)}>
          <option value="">Não se sabe</option>
          {GRUPOS.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </div>
      {perguntaGravidez && (
        <button
          type="button"
          role="switch"
          aria-checked={gravida}
          disabled={ocupado}
          onClick={() => setGravida(!gravida)}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left disabled:opacity-50"
        >
          <span className="text-sm font-semibold">Está grávida</span>
          <span className="flex shrink-0 items-center gap-2.5">
            <span className="text-sm text-muted">{gravida ? "Sim" : "Não"}</span>
            <span className={`relative inline-flex h-7 w-12 items-center rounded-full border transition ${gravida ? "border-accent bg-accent" : "border-line bg-divider"}`} aria-hidden>
              <span className={`inline-block h-5 w-5 rounded-full bg-surface shadow transition ${gravida ? "translate-x-6" : "translate-x-1"}`} />
            </span>
          </span>
        </button>
      )}
      <Erro>{erro}</Erro>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onFechar}>Cancelar</button>
        <button type="button" className="btn btn-primary" disabled={ocupado} onClick={guardar}>{ocupado ? "A guardar…" : "Guardar"}</button>
      </div>
    </div>
  );
}

/**
 * Diálogo onde a enfermagem (ou quem atende) regista os alertas de saúde de uma pessoa: alergias, doenças
 * crónicas, medicação habitual, grupo sanguíneo e gravidez. `onGuardado` volta a carregar o ecrã que o abriu.
 */
export function FolhaAlertas({ aberta, pessoa, alertas, onFechar, onGuardado }: {
  aberta: boolean;
  pessoa: PessoaResumo;
  alertas: Alertas;
  onFechar: () => void;
  onGuardado: () => Promise<void>;
}) {
  return (
    <Folha aberta={aberta} titulo="Alertas de saúde" onFechar={onFechar}>
      <Formulario pessoa={pessoa} alertas={alertas} onFechar={onFechar} onGuardado={onGuardado} />
    </Folha>
  );
}
