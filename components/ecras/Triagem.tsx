"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { api, eFalhaDeRede, mensagem } from "@/lib/api";
import { triagemComCopia, triagemSemRede } from "@/lib/semRede";
import { estaLigado } from "@/lib/sem-rede/ligacao";
import { useLigacao } from "@/lib/sem-rede/react";
import { AvisoCopia } from "@/components/FaixaSemRede";
import { useDados } from "@/lib/aoVivo";
import { PRIORIDADE, hora, idade, quemEAtendido } from "@/lib/formato";
import type { Eu, Marcacao, Prioridade, Triagem as TriagemT, TriagemDados } from "@/lib/tipos";
import { AlertasDeSaude, Senha } from "@/components/Etiquetas";
import { Aviso, Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { FolhaAlertas } from "@/components/fila/FolhaAlertas";
import { MedicoesAnteriores, numero } from "@/components/fila/MedicoesAnteriores";

type Sinal = "tensao_sis" | "tensao_dia" | "temperatura" | "pulso" | "saturacao" | "peso" | "altura" | "glicemia";

const SINAIS: { chave: Sinal; nome: string; unidade: string; opcional?: boolean }[] = [
  { chave: "tensao_sis", nome: "Tensão máxima", unidade: "mmHg" },
  { chave: "tensao_dia", nome: "Tensão mínima", unidade: "mmHg" },
  { chave: "temperatura", nome: "Temperatura", unidade: "°C" },
  { chave: "pulso", nome: "Pulso", unidade: "bpm" },
  { chave: "saturacao", nome: "Saturação", unidade: "%" },
  { chave: "peso", nome: "Peso", unidade: "kg" },
  { chave: "altura", nome: "Altura", unidade: "cm" },
  { chave: "glicemia", nome: "Glicemia", unidade: "mg/dL", opcional: true },
];

const PRIORIDADES: { valor: Prioridade; ligado: string; desligado: string }[] = [
  { valor: "normal", ligado: "border-strong bg-strong text-on-strong", desligado: "border-line bg-surface text-ink" },
  { valor: "prioritario", ligado: "border-accent bg-accent text-on-accent", desligado: "border-line bg-accent-soft text-accent-text" },
  { valor: "urgente", ligado: "border-danger bg-danger text-on-strong", desligado: "border-danger/40 bg-danger-soft text-danger" },
];

/** O número que está escrito num campo (com vírgula ou ponto), ou nulo. */
function ler(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Peso (kg) a dividir pelo quadrado da altura (em metros), com uma casa decimal: a mesma conta da base. */
function massaCorporal(peso: number | null, altura: number | null): string | null {
  if (peso === null || altura === null || peso <= 0 || altura < 30) return null;
  const m = altura / 100;
  return (peso / (m * m)).toFixed(1).replace(".", ",");
}

function Formulario({ marcacao, inicial, anteriores, quem }: { marcacao: Marcacao; inicial: TriagemT | null; anteriores: TriagemT[]; quem: "paciente" | "cliente" }) {
  const router = useRouter();
  const ligado = useLigacao();
  const [sinais, setSinais] = useState<Record<Sinal, string>>(() => ({
    tensao_sis: numero(inicial?.tensao_sis),
    tensao_dia: numero(inicial?.tensao_dia),
    temperatura: numero(inicial?.temperatura),
    pulso: numero(inicial?.pulso),
    saturacao: numero(inicial?.saturacao),
    peso: numero(inicial?.peso),
    altura: numero(inicial?.altura),
    glicemia: numero(inicial?.glicemia),
  }));
  const [queixa, setQueixa] = useState(inicial?.queixa ?? "");
  const [notas, setNotas] = useState(inicial?.notas ?? "");
  const [prioridade, setPrioridade] = useState<Prioridade>(marcacao.prioridade);
  const [ocupado, setOcupado] = useState(false);
  // A aplicação guarda este ecrã em memória quando se navega para outro, e este efeito volta a correr no regresso:
  // larga o que ficou «a decorrer» antes de sair, senão os botões ficavam desligados e o clique não fazia nada.
  useEffect(() => {
    const t = setTimeout(() => setOcupado(false), 0);
    return () => clearTimeout(t);
  }, []);
  const [erro, setErro] = useState<string | null>(null);

  const altura = ler(sinais.altura);
  const imc = massaCorporal(ler(sinais.peso), altura);
  const alturaEmMetros = altura !== null && altura > 0 && altura < 3;
  const jaNaFila = marcacao.estado === "espera";
  // Abriu a triagem de outra pessoa por engano: enquanto nada foi guardado, pode largá-la.
  const podeLargar = marcacao.estado === "em_triagem" && inicial === null;

  async function largar() {
    setOcupado(true);
    setErro(null);
    try {
      await api.triagemLargar(marcacao.id);
      router.push("/fila");
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }

  async function guardar() {
    setOcupado(true);
    setErro(null);
    // Só segue o que foi preenchido; os números vão como se escreveram (a base aceita vírgula ou ponto).
    const dados: TriagemDados = { prioridade };
    for (const s of SINAIS) {
      const v = sinais[s.chave].trim();
      if (v) dados[s.chave] = v;
    }
    if (queixa.trim()) dados.queixa = queixa.trim();
    if (notas.trim()) dados.notas = notas.trim();
    try {
      if (!estaLigado()) await triagemSemRede(marcacao, dados);
      else {
        try {
          await api.triagemGuardar(marcacao.id, dados);
        } catch (err) {
          // A ligação caiu a meio: a triagem fica cifrada no aparelho e segue quando voltar.
          if (!eFalhaDeRede(err)) throw err;
          await triagemSemRede(marcacao, dados);
        }
      }
      router.push("/fila");
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }

  return (
    // Sem envio com a tecla Enter: a triagem só se guarda no botão, para não seguir a meio.
    <form className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1" onSubmit={(e) => e.preventDefault()} noValidate>
      <section className="card p-4" aria-labelledby="t-sinais">
        <h2 id="t-sinais" className="font-display text-base font-bold">Sinais vitais</h2>
        <p className="mt-0.5 text-sm text-muted">Preencha só o que mediu.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SINAIS.map((s) => (
            <div key={s.chave}>
              <label className="field-label" htmlFor={`t-${s.chave}`}>
                {s.nome}
                {s.opcional && <span className="font-normal text-muted"> (opcional)</span>}
              </label>
              <div className="relative">
                <input
                  id={`t-${s.chave}`}
                  className="field pr-16 font-semibold"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={7}
                  value={sinais[s.chave]}
                  disabled={ocupado}
                  aria-describedby={`t-${s.chave}-u`}
                  onChange={(e) => setSinais((v) => ({ ...v, [s.chave]: e.target.value.replace(/[^\d.,]/g, "") }))}
                />
                <span id={`t-${s.chave}-u`} className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-muted">{s.unidade}</span>
              </div>
            </div>
          ))}
        </div>
        {alturaEmMetros && <p className="mt-3 text-sm font-medium text-danger" role="alert">Escreva a altura em centímetros: 165, e não 1,65.</p>}
        <p className="mt-3 text-sm text-muted" role="status">
          {imc
            ? <>Índice de massa corporal: <strong className="text-ink">{imc}</strong> · calculado sozinho</>
            : "O índice de massa corporal calcula-se sozinho com o peso e a altura."}
        </p>
      </section>

      <MedicoesAnteriores sinais={anteriores} className="lg:hidden" />

      <section className="card space-y-4 p-4" aria-label="Queixa e notas">
        <div>
          <label className="field-label" htmlFor="t-queixa">Queixa</label>
          <textarea id="t-queixa" className="field" rows={3} maxLength={2000} value={queixa} disabled={ocupado} onChange={(e) => setQueixa(e.target.value)} />
          <p className="hint">O motivo da visita, nas palavras do {quem}.</p>
        </div>
        <div>
          <label className="field-label" htmlFor="t-notas">Notas <span className="font-normal text-muted">(opcional)</span></label>
          <textarea id="t-notas" className="field" rows={2} maxLength={2000} value={notas} disabled={ocupado} onChange={(e) => setNotas(e.target.value)} />
          <p className="hint">O que quem atende deve saber antes de chamar.</p>
        </div>
      </section>

      <fieldset className="card p-4" disabled={ocupado}>
        <legend className="sr-only">Prioridade</legend>
        <p className="font-display text-base font-bold" aria-hidden>Prioridade</p>
        <p className="mt-0.5 text-sm text-muted">Quem é urgente ou prioritário passa à frente na fila.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {PRIORIDADES.map((p) => {
            const ligado = prioridade === p.valor;
            return (
              <label
                key={p.valor}
                className={`flex min-h-14 cursor-pointer items-center justify-center rounded-xl border px-2 text-center font-display text-[15px] font-bold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${ligado ? p.ligado : p.desligado}`}
              >
                <input type="radio" name="prioridade" value={p.valor} checked={ligado} onChange={() => setPrioridade(p.valor)} className="sr-only" />
                {PRIORIDADE[p.valor]}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-3">
        <Erro>{erro}</Erro>
        <button type="button" className="btn btn-strong w-full" disabled={ocupado} onClick={guardar}>
          {ocupado ? "A guardar…" : !ligado ? "Guardar no aparelho" : jaNaFila ? "Guardar a triagem" : "Guardar e pôr na fila"}
        </button>
        {!ligado ? (
          <p className="text-center text-xs text-muted">Sem internet: a triagem fica cifrada neste aparelho e segue para o BOSS quando a ligação voltar. A pessoa passa para a fila nessa altura.</p>
        ) : !jaNaFila && <p className="text-center text-xs text-muted">A pessoa passa para a fila de {marcacao.profissional.nome}.</p>}
        {podeLargar && ligado && (
          <button type="button" className="btn btn-ghost w-full" disabled={ocupado} onClick={largar}>
            Abri por engano: devolver à lista
          </button>
        )}
      </div>
    </form>
  );
}

function TriagemDe({ id, eu }: { id: string; eu: Eu }) {
  const { dados: lido, erro, recarregar } = useDados(() => triagemComCopia(id), id);
  const dados = lido?.dados ?? null;
  const ligado = useLigacao();
  const [aMudar, setAMudar] = useState(false);

  if (!dados && !erro) return <Carregar texto="A abrir a triagem…" />;
  if (!dados) {
    return (
      <div className="mx-auto max-w-md space-y-3">
        <ErroDeCarga erro={erro ?? "Não foi possível abrir a triagem."} onTentar={recarregar} />
        <Link href="/fila" className="btn btn-ghost w-full">Voltar à fila</Link>
      </div>
    );
  }

  const m = dados.marcacao;
  const feita = dados.triagem;
  // As visitas anteriores: a medição desta marcação (se já foi guardada) está no formulário, não na lista.
  const anteriores = dados.sinais.filter((s) => s.marcacao_id !== m.id);
  const resumo = [idade(m.pessoa), m.chegou_em ? `chegou às ${hora(m.chegou_em)}` : "", `marcação às ${m.inicio}`].filter(Boolean).join(" · ");

  return (
    <div className="space-y-4">
      <Link href="/fila" className="-my-1.5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        Voltar à fila
      </Link>

      <header className="flex items-start gap-3">
        <Senha numero={m.senha} grande />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">Triagem</p>
          <h1 className="h-title break-words">{m.pessoa.nome}</h1>
          <p className="text-sm text-muted">{resumo}</p>
          <p className="text-sm text-muted">{m.servico.nome} · {m.profissional.nome}</p>
        </div>
      </header>

      {erro && <Erro>{erro}</Erro>}
      <AvisoCopia em={lido?.copiaEm} saude />
      {m.nota && <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm"><span className="font-semibold">Nota da marcação:</span> {m.nota}</p>}
      {feita && (
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent-text" role="status">
          {feita.feita_por ? `Esta triagem já foi guardada às ${hora(feita.feita_em)}, por ${feita.feita_por}.` : `Esta triagem foi escrita às ${hora(feita.feita_em)}${lido?.copiaEm ? " e ainda está neste aparelho, por enviar" : ""}.`} O que guardar agora fica no lugar dela.
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-32 lg:col-start-2 lg:row-start-1">
          <section className="card space-y-3 p-4" aria-labelledby="t-alertas">
            <h2 id="t-alertas" className="font-display text-base font-bold">Alertas de saúde</h2>
            <AlertasDeSaude alertas={dados.alertas} />
            <button type="button" className="btn btn-ghost w-full" disabled={!ligado} onClick={() => setAMudar(true)}>Mudar os alertas</button>
          </section>
          <MedicoesAnteriores sinais={anteriores} className="hidden lg:block" />
        </aside>
        <Formulario marcacao={m} inicial={feita} anteriores={anteriores} quem={quemEAtendido(eu.casa?.tipo, m.servico.area)} />
      </div>

      <FolhaAlertas aberta={aMudar} pessoa={m.pessoa} alertas={dados.alertas} onFechar={() => setAMudar(false)} onGuardado={recarregar} />
    </div>
  );
}

/** A triagem de uma pessoa que chegou: alertas, sinais vitais, queixa e prioridade. Abre com `?m=<marcação>`. */
export function Triagem({ eu }: { eu: Eu }) {
  const id = useSearchParams().get("m") ?? "";
  if (!id) {
    return (
      <Aviso titulo="Falta escolher a pessoa" texto="A triagem abre-se a partir da fila, no cartão de quem chegou.">
        <Link href="/fila" className="btn btn-primary">Ir para a fila</Link>
      </Aviso>
    );
  }
  return <TriagemDe key={id} id={id} eu={eu} />;
}

export function PaginaTriagem() {
  return <Moldura papeis={["enfermagem", "profissional", "gerente"]}>{(eu) => <Triagem eu={eu} />}</Moldura>;
}
