"use client";
// Gestão › Medicamentos: a lista que ajuda a escrever as receitas e a avisar de alergias.
import { useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { Medicamento } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BTN_PEQUENO, Feito, LinhaInterruptor, Topo, useAccao, useProcura, Vazio } from "./comum";

/** A base devolve no máximo 100 medicamentos de cada vez. */
const LIMITE = 100;

function Formulario({ medicamento, onGuardado, onFechar }: { medicamento?: Medicamento; onGuardado: (nome: string) => void; onFechar: () => void }) {
  const { ocupado, erro, correr } = useAccao();
  const [nome, setNome] = useState(medicamento?.nome ?? "");
  const [familia, setFamilia] = useState(medicamento?.familia ?? "");
  const [activo, setActivo] = useState(medicamento?.activo ?? true);
  const limpo = nome.trim();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!limpo) return;
        void correr(async () => {
          await api.medicamentoGuardar(medicamento?.id ?? null, limpo, familia.trim() || null, activo);
          onGuardado(limpo);
        });
      }}
    >
      <div>
        <label className="field-label" htmlFor="md-nome">Nome</label>
        <input id="md-nome" className="field" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Por exemplo: Amoxicilina" required maxLength={200} disabled={ocupado} />
      </div>
      <div>
        <label className="field-label" htmlFor="md-familia">Família</label>
        <input id="md-familia" className="field" value={familia} onChange={(e) => setFamilia(e.target.value)} placeholder="Por exemplo: Penicilinas" maxLength={200} disabled={ocupado} />
        <p className="hint">Opcional. Serve para o aviso de alergias ao receitar.</p>
      </div>
      {medicamento && (
        <LinhaInterruptor titulo="Ligado" texto="Desligado, deixa de ser sugerido ao escrever uma receita. A família continua a contar para o aviso de alergias." ligado={activo} desligado={ocupado} onMudar={setActivo} />
      )}
      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || !limpo}>{ocupado ? "A guardar…" : medicamento ? "Guardar" : "Acrescentar"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

export function Medicamentos() {
  const [texto, setTexto] = useState("");
  const procura = texto.trim();
  const { lista, erro, aProcurar, recarregar } = useProcura((t) => api.medicamentos(t || undefined), procura);
  const [aberta, setAberta] = useState<{ medicamento?: Medicamento } | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  if (!lista) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;

  const abrir = (medicamento?: Medicamento) => {
    setFeito(null);
    setAberta({ medicamento });
  };

  return (
    <div className="space-y-4">
      <Topo
        accao={
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => abrir()}>
            <Plus size={18} aria-hidden />
            Acrescentar um medicamento
          </button>
        }
      >
        A lista ajuda quem atende a escrever as receitas. A família serve para o aviso de alergias: quem tem alergia a penicilina é avisado ao
        receitar um medicamento da família Penicilinas.
      </Topo>

      <div className="max-w-md">
        <label className="field-label" htmlFor="md-procura">Procurar na lista</label>
        <div className="relative">
          <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input id="md-procura" type="text" inputMode="search" enterKeyHint="search" className="field pl-10" placeholder="Nome do medicamento" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
        </div>
      </div>

      {erro && (
        <div className="space-y-2">
          <Erro>{erro}</Erro>
          <button type="button" className={`${BTN_PEQUENO} btn-ghost`} onClick={recarregar}>Tentar de novo</button>
        </div>
      )}
      <Feito>{feito}</Feito>

      {lista.length === 0 ? (
        <Vazio>
          {procura
            ? "Nenhum medicamento com esse nome. Se faz falta, acrescente-o à lista."
            : "A lista está vazia. Acrescente os medicamentos que a casa mais receita, com a família de cada um."}
        </Vazio>
      ) : (
        <>
          <ul className={`card grid px-4 transition sm:grid-cols-2 sm:gap-x-8 ${aProcurar ? "opacity-60" : ""}`} aria-busy={aProcurar}>
            {lista.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 border-t border-divider py-2.5 first:border-t-0 sm:[&:nth-child(2)]:border-t-0">
                <div className="min-w-0">
                  <p className={`text-[15px] font-semibold ${m.activo ? "" : "text-muted"}`}>{m.nome}</p>
                  <p className="text-xs text-muted">{m.familia ?? "Sem família"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!m.activo && <span className="pill">Desligado</span>}
                  <button type="button" className={`${BTN_PEQUENO} btn-ghost`} onClick={() => abrir(m)} aria-label={`Mudar ${m.nome}`}>
                    <Pencil size={14} aria-hidden />
                    Mudar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {lista.length >= LIMITE && <p className="hint">A lista mostra os primeiros {LIMITE} medicamentos. Escreva o nome para encontrar os outros.</p>}
        </>
      )}

      <Folha aberta={!!aberta} titulo={aberta?.medicamento ? "Mudar o medicamento" : "Acrescentar um medicamento"} onFechar={() => setAberta(null)}>
        {aberta && (
          <Formulario
            key={aberta.medicamento?.id ?? "novo"}
            medicamento={aberta.medicamento}
            onFechar={() => setAberta(null)}
            onGuardado={(nome) => {
              // A base devolve a lista inteira; volta-se a procurar para respeitar o que está escrito na procura.
              recarregar();
              setAberta(null);
              setFeito(`${nome} foi guardado.`);
            }}
          />
        )}
      </Folha>
    </div>
  );
}
