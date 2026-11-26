"use client";
// O registo de uma sessão de estética: o que foi feito, com que programa e energia, e a assinatura da cliente.
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import type { Atendimento, AtendimentoHistorico } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { maiuscula, quando } from "./comum";
import { CampoGrande, LinhaDaGuarda, NotasLidas } from "./Notas";
import type { CampoTexto, Notas } from "./useNotas";

function CampoCurto({ id, rotulo, notas, campo, max, exemplo }: { id: string; rotulo: string; notas: Notas; campo: CampoTexto; max: number; exemplo?: string }) {
  return (
    <div>
      <label className="field-label" htmlFor={id}>{rotulo}</label>
      <input id={id} className="field" maxLength={max} placeholder={exemplo} autoComplete="off" value={notas.valores[campo]} onChange={(e) => notas.mudar(campo, e.target.value)} />
    </div>
  );
}

/** «Na sessão anterior: programa X, energia Y, reacção Z», só com o que ficou escrito. */
function resumoAnterior(a: AtendimentoHistorico): string | null {
  const partes = [a.programa && `programa ${a.programa}`, a.energia && `energia ${a.energia}`, a.reaccao && `reacção ${a.reaccao}`].filter(Boolean);
  return partes.length > 0 ? partes.join(", ") : null;
}

/**
 * `anterior`: a sessão mais recente do mesmo serviço, se houver (do histórico).
 */
export function RegistoSessao({ notas, editavel, atendimento, anterior }: { notas: Notas; editavel: boolean; atendimento: Atendimento; anterior: AtendimentoHistorico | null }) {
  if (!editavel) {
    return (
      <section className="card p-4" aria-labelledby="registo-titulo">
        <h2 id="registo-titulo" className="font-display text-base font-bold">Registo da sessão</h2>
        <div className="mt-3">
          <NotasLidas
            vazio="Esta sessão não tem registo."
            itens={[
              { rotulo: "Antes de começar", texto: atendimento.sem_alteracoes ? "Nada mudou desde a última sessão." : null },
              { rotulo: "Zona tratada", texto: atendimento.zona },
              { rotulo: "Programa", texto: atendimento.programa },
              { rotulo: "Energia", texto: atendimento.energia },
              { rotulo: "Produto e lote", texto: atendimento.produto },
              { rotulo: "Reacção da pele", texto: atendimento.reaccao },
            ]}
          />
        </div>
      </section>
    );
  }
  const antes = anterior ? resumoAnterior(anterior) : null;
  return (
    <section className="card space-y-4 p-4" aria-labelledby="registo-titulo">
      <h2 id="registo-titulo" className="font-display text-base font-bold">Registo da sessão</h2>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[15px] font-medium has-[:checked]:border-success has-[:checked]:bg-success-soft">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-success" checked={notas.valores.sem_alteracoes} onChange={(e) => notas.mudar("sem_alteracoes", e.target.checked)} />
        Nada mudou desde a última sessão
      </label>
      {antes && <p className="rounded-xl bg-divider px-3.5 py-2.5 text-sm text-muted"><span className="font-semibold text-ink">Na sessão anterior:</span> {antes}.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><CampoCurto id="s-zona" rotulo="Zona tratada" notas={notas} campo="zona" max={300} /></div>
        <CampoCurto id="s-programa" rotulo="Programa" notas={notas} campo="programa" max={300} />
        <CampoCurto id="s-energia" rotulo="Energia" notas={notas} campo="energia" max={100} exemplo="20 J/cm²" />
        <div className="sm:col-span-2"><CampoCurto id="s-produto" rotulo="Produto e lote" notas={notas} campo="produto" max={300} /></div>
      </div>
      <CampoGrande id="s-reaccao" rotulo="Reacção da pele" notas={notas} campo="reaccao" linhas={2} max={2000} />
      <LinhaDaGuarda notas={notas} />
    </section>
  );
}

/** A cliente escreve o nome no ecrã para confirmar que a sessão foi feita. Assina-se uma só vez. */
export function Assinatura({ marcacao, atendimento, editavel, quem, onAssinada }: { marcacao: string; atendimento: Atendimento; editavel: boolean; quem: string; onAssinada: (a: Atendimento) => void }) {
  const [nome, setNome] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (atendimento.assinada_em) {
    return (
      <section className="card flex items-start gap-3 p-4" aria-label="Assinatura da sessão">
        <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-success" aria-hidden />
        <div>
          <p className="font-display text-[15px] font-bold">Assinada por {atendimento.assinada_por}</p>
          <p className="text-sm text-muted">{maiuscula(quando(atendimento.assinada_em))}</p>
        </div>
      </section>
    );
  }
  if (!editavel) return <p className="card p-4 text-sm text-muted">Esta sessão ficou sem assinatura.</p>;

  return (
    <form
      className="card space-y-3 p-4"
      aria-labelledby="assinatura-titulo"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try {
          onAssinada(await api.sessaoAssinar(marcacao, nome));
        } catch (err) {
          setErro(mensagem(err));
        } finally {
          setOcupado(false);
        }
      }}
    >
      <h2 id="assinatura-titulo" className="font-display text-base font-bold">{maiuscula(quem)} confirma que a sessão foi feita</h2>
      <div>
        <label className="field-label" htmlFor="s-assina">Nome de quem assina</label>
        <input id="s-assina" className="field" maxLength={120} autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} aria-describedby="s-assina-ajuda" />
        <p id="s-assina-ajuda" className="hint">Passe o ecrã a quem assina: {quem} escreve o seu nome. A sessão assina-se uma só vez.</p>
      </div>
      <Erro>{erro}</Erro>
      <button type="submit" className="btn btn-strong w-full sm:w-auto" disabled={ocupado || nome.trim().length < 2}>{ocupado ? "A assinar…" : "Assinar"}</button>
    </form>
  );
}
