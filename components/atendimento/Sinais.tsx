"use client";
// A triagem de uma visita e a evolução das medições (tensão e peso) nas últimas visitas.
import { diaCurto, hoje, hora } from "@/lib/formato";
import type { Triagem } from "@/lib/tipos";
import { diaDe, maiuscula, medidas, num, quando } from "./comum";

/** A triagem desta visita: a queixa, as medições, quem a fez e a que horas. */
export function TriagemDaVisita({ triagem }: { triagem: Triagem }) {
  const m = medidas(triagem);
  const deHoje = diaDe(triagem.feita_em) === hoje();
  return (
    <section className="card p-4" aria-labelledby="triagem-titulo">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="triagem-titulo" className="font-display text-base font-bold">{deHoje ? "Triagem de hoje" : `Triagem de ${diaCurto(triagem.feita_em)}`}</h2>
        <p className="text-xs text-muted">{triagem.feita_por ? `Por ${triagem.feita_por} às ${hora(triagem.feita_em)}` : `Às ${hora(triagem.feita_em)}`}</p>
      </div>
      {triagem.queixa && <p className="mt-2 text-[15px]"><span className="font-semibold">Queixa:</span> {triagem.queixa}</p>}
      {m.length > 0 ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {m.map((x) => (
            <div key={x.nome} className="rounded-xl bg-divider px-2.5 py-2">
              <dt className="text-xs text-muted">{x.nome}</dt>
              <dd className="font-display text-[15px] leading-tight font-bold">{x.valor}</dd>
            </div>
          ))}
        </dl>
      ) : (
        !triagem.queixa && <p className="mt-2 text-sm text-muted">A triagem não tem medições.</p>
      )}
      {triagem.notas && <p className="mt-3 text-sm text-muted"><span className="font-semibold text-ink">Notas da triagem:</span> {triagem.notas}</p>}
    </section>
  );
}

interface Ponto { chave: string; valor: number; texto: string; feita_em: string }

const COLUNAS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4", "grid-cols-5", "grid-cols-6"];
const diaMes = (iso: string) => new Intl.DateTimeFormat("pt-AO", { day: "2-digit", month: "2-digit", timeZone: "Africa/Luanda" }).format(new Date(iso));

/** Barras simples de uma medição, da visita mais antiga para a mais recente. Quem não vê ouve os valores. */
function Barras({ titulo, pontos }: { titulo: string; pontos: Ponto[] }) {
  const valores = pontos.map((p) => p.valor);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const hojeDia = hoje();
  const lido = pontos.map((p) => `${p.texto} ${diaDe(p.feita_em) === hojeDia ? "hoje" : `em ${diaCurto(p.feita_em)}`}`).join(", ");
  return (
    <div>
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <div role="img" aria-label={`${titulo}, da mais antiga para a mais recente: ${lido}.`} className={`mt-2 grid items-end gap-2 ${COLUNAS[pontos.length] ?? "grid-cols-6"}`}>
        {pontos.map((p, i) => {
          const ultimo = i === pontos.length - 1;
          const altura = max === min ? 30 : 16 + Math.round(((p.valor - min) / (max - min)) * 28);
          return (
            <div key={p.chave} className="flex min-w-0 flex-col items-center gap-1">
              <span className="text-xs font-bold">{p.texto}</span>
              <div className={`w-full rounded-md ${ultimo ? "bg-strong" : "bg-line"}`} style={{ height: altura }} />
              <span className={`text-xs ${ultimo ? "font-bold" : "text-muted"}`}>{diaDe(p.feita_em) === hojeDia ? "Hoje" : diaMes(p.feita_em)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A evolução da tensão e do peso nas últimas visitas. `sinais` vem da mais antiga para a mais recente.
 * `excepto`: a marcação cuja triagem já está à vista; se for a única medição, não se repete aqui.
 */
export function Evolucao({ sinais, excepto }: { sinais: Triagem[]; excepto?: string }) {
  const ultimas = sinais.slice(-6);
  const tensao: Ponto[] = ultimas
    .filter((t) => t.tensao_sis != null && t.tensao_dia != null)
    .map((t) => ({ chave: t.marcacao_id, valor: t.tensao_sis as number, texto: `${t.tensao_sis}/${t.tensao_dia}`, feita_em: t.feita_em }));
  const peso: Ponto[] = ultimas
    .filter((t) => t.peso != null)
    .map((t) => ({ chave: t.marcacao_id, valor: t.peso as number, texto: `${num(t.peso)} kg`, feita_em: t.feita_em }));
  const mostra = (p: Ponto[]) => p.length > 1 || (p.length === 1 && p[0].chave !== excepto);
  if (!mostra(tensao) && !mostra(peso)) return null;
  return (
    <section className="card space-y-4 p-4" aria-labelledby="evolucao-titulo">
      <h2 id="evolucao-titulo" className="font-display text-base font-bold">Evolução nas últimas visitas</h2>
      {mostra(tensao) && <Barras titulo="Tensão" pontos={tensao} />}
      {mostra(peso) && <Barras titulo="Peso" pontos={peso} />}
    </section>
  );
}

/** Todas as medições guardadas, a mais recente primeiro (para a ficha de saúde). */
export function Medicoes({ sinais }: { sinais: Triagem[] }) {
  if (sinais.length === 0) return <p className="text-sm text-muted">Ainda não há medições. Aparecem aqui depois da primeira triagem.</p>;
  return (
    <ul className="divide-y divide-divider">
      {[...sinais].reverse().map((t) => {
        const m = medidas(t);
        return (
          <li key={t.marcacao_id} className="py-2.5 first:pt-0 last:pb-0">
            <p className="text-xs font-semibold text-muted">{maiuscula(quando(t.feita_em))}{t.feita_por ? ` · ${t.feita_por}` : ""}</p>
            <p className="mt-0.5 text-[15px]">{m.length > 0 ? m.map((x) => `${x.nome} ${x.valor}`).join(" · ") : "Sem medições."}</p>
          </li>
        );
      })}
    </ul>
  );
}
