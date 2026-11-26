// Pequenas ajudas partilhadas pelos ecrãs de atendimento, ficha de saúde e documentos.
import { DOCUMENTO, diaCurto, hoje, hora } from "@/lib/formato";
import type { LinhaReceita, TipoDocumento, Triagem } from "@/lib/tipos";

/** Botão pequeno de uma linha (imprimir, anular, tentar de novo), com a altura de toque do telemóvel. */
export const BOTAO_PEQUENO = "btn btn-ghost btn-sm min-h-11";

/** O fototipo escreve-se em numeração romana, de I a VI. */
export const ROMANOS = ["I", "II", "III", "IV", "V", "VI"] as const;

export function fototipo(n: number | null | undefined): string {
  return n ? ROMANOS[n - 1] ?? String(n) : "";
}

/** Número com vírgula, como se escreve em Angola: «36,8». */
export function num(v: number | null | undefined, casas = 1): string {
  if (v === null || v === undefined) return "";
  return new Intl.NumberFormat("pt-AO", { maximumFractionDigits: casas }).format(v);
}

/** O dia de um instante em Luanda, «AAAA-MM-DD». */
export function diaDe(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date(iso));
}

/** «hoje às 09:04» ou «26/11/2026 às 09:04». */
export function quando(iso: string | null | undefined): string {
  if (!iso) return "";
  return diaDe(iso) === hoje() ? `hoje às ${hora(iso)}` : `${diaCurto(iso)} às ${hora(iso)}`;
}

/** A primeira letra em maiúscula, para começar uma linha: «Hoje às 09:04». */
export function maiuscula(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** «26 de Novembro de 2026», a partir de «AAAA-MM-DD» ou de um instante. */
export function dataPorExtenso(d: string | null | undefined): string {
  if (!d) return "";
  const soDia = d.length === 10;
  const t = new Intl.DateTimeFormat("pt-AO", { day: "numeric", month: "long", year: "numeric", timeZone: soDia ? "UTC" : "Africa/Luanda" }).format(new Date(soDia ? `${d}T12:00:00Z` : d));
  return t.replace(/ de ([a-zç])/, (_, l: string) => ` de ${l.toUpperCase()}`);
}

/** «Receita n.º 12». */
export function tituloDocumento(tipo: TipoDocumento, numero: number): string {
  return `${DOCUMENTO[tipo]} n.º ${numero}`;
}

/** «o paciente», «a paciente», «a cliente»: a palavra da casa com o artigo. */
export function aPessoa(palavra: "paciente" | "cliente", sexo: "f" | "m" | null | undefined): string {
  const feminino = sexo === "f" || (sexo !== "m" && palavra === "cliente");
  return `${feminino ? "a" : "o"} ${palavra}`;
}

/** As medições de uma triagem que têm valor, já com a unidade. */
export function medidas(t: Triagem): { nome: string; valor: string }[] {
  const m: { nome: string; valor: string }[] = [];
  if (t.tensao_sis != null && t.tensao_dia != null) m.push({ nome: "Tensão", valor: `${t.tensao_sis}/${t.tensao_dia}` });
  if (t.temperatura != null) m.push({ nome: "Temperatura", valor: `${num(t.temperatura)} °C` });
  if (t.pulso != null) m.push({ nome: "Pulso", valor: `${t.pulso} bpm` });
  if (t.saturacao != null) m.push({ nome: "Saturação", valor: `${t.saturacao}%` });
  if (t.peso != null) m.push({ nome: "Peso", valor: `${num(t.peso)} kg` });
  if (t.altura != null) m.push({ nome: "Altura", valor: `${t.altura} cm` });
  if (t.imc != null) m.push({ nome: "IMC", valor: num(t.imc) });
  if (t.glicemia != null) m.push({ nome: "Glicemia", valor: `${t.glicemia} mg/dL` });
  return m;
}

/** Um cartão com título, para os blocos dos ecrãs. `id` liga o título à secção. `perigo`: borda e título a vermelho. */
export function Bloco({ id, titulo, accao, perigo = false, children }: { id: string; titulo: React.ReactNode; accao?: React.ReactNode; perigo?: boolean; children: React.ReactNode }) {
  return (
    <section className={`card p-4 ${perigo ? "border-danger" : ""}`} aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={id} className={`flex items-center gap-2 font-display text-base font-bold ${perigo ? "text-danger" : ""}`}>{titulo}</h2>
        {accao}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** As linhas de uma receita: medicamento, dose, de quantas em quantas horas, durante quanto tempo. */
export function LinhasReceita({ linhas, suave = "text-muted" }: { linhas: LinhaReceita[]; suave?: string }) {
  return (
    <ol className="list-decimal space-y-3 pl-5">
      {linhas.map((l, i) => {
        const como = [l.dose, l.frequencia, l.duracao].filter(Boolean).join(" · ");
        return (
          <li key={i} className="pl-1">
            <span className="block text-[15px] font-semibold">{l.medicamento}</span>
            {como && <span className="block text-sm">{como}</span>}
            {l.notas && <span className={`block text-sm ${suave}`}>{l.notas}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function ListaExames({ exames }: { exames: string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
      {exames.map((e) => <li key={e} className="pl-1">{e}</li>)}
    </ul>
  );
}
