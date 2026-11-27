"use client";
// Gestão › Casa: o nome, o tipo de casa, as funções ligadas, a largura do talão e desligar o módulo.
import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { api, desligarModulo } from "@/lib/api";
import { FUNCAO, TIPO_CASA } from "@/lib/formato";
import { useSessao } from "@/lib/sessao";
import type { Casa as DadosDaCasa, Eu, Funcao, TipoCasa } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { Feito, Interruptor, Opcao, useAccao } from "./comum";

/** O que cada tipo de casa mostra (os mesmos textos da primeira ligação). */
const TEXTO_DO_TIPO: Record<TipoCasa, string> = {
  clinica: "Aparecem a triagem, a consulta, a receita, o atestado e os seguros.",
  estetica: "Aparecem a avaliação antes do tratamento, o registo de cada sessão e os pacotes de sessões.",
  ambas: "Fica com tudo. Cada serviço diz se é de saúde ou de estética.",
};

/** Funções que ainda não têm ecrãs: mostram-se, mas não se mudam. */
const EM_BREVE: Funcao[] = ["fotografias", "comissoes", "produtos"];

const TITULO = "font-display text-base font-bold";

/** Guarda uma mudança da casa e actualiza a sessão, para o cabeçalho e os separadores mudarem. */
function useGuardarCasa() {
  const { recarregar } = useSessao();
  const { ocupado, erro, correr } = useAccao();
  const guardar = (d: Parameters<typeof api.casaGuardar>[0]) =>
    correr(async () => {
      await api.casaGuardar(d);
      await recarregar();
    });
  return { ocupado, erro, guardar };
}

function Nome({ casa }: { casa: DadosDaCasa }) {
  const { ocupado, erro, guardar } = useGuardarCasa();
  const [nome, setNome] = useState(casa.nome);
  const [feito, setFeito] = useState(false);
  const limpo = nome.trim();
  return (
    <form
      className="card space-y-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!limpo) return;
        setFeito(false);
        if (await guardar({ nome: limpo })) setFeito(true);
      }}
    >
      <div className="flex max-w-xl flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <label className="field-label" htmlFor="g-nome">Nome da casa</label>
          <input
            id="g-nome"
            className="field"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setFeito(false);
            }}
            required
            maxLength={80}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={ocupado || !limpo || limpo === casa.nome}>{ocupado ? "A guardar…" : "Guardar"}</button>
      </div>
      <p className="hint">É o nome que aparece nas receitas, nos atestados e na página «a sua vez».</p>
      <Erro>{erro}</Erro>
      {feito && <Feito>Nome guardado.</Feito>}
    </form>
  );
}

function Tipo({ casa }: { casa: DadosDaCasa }) {
  const { ocupado, erro, guardar } = useGuardarCasa();
  const [tipo, setTipo] = useState<TipoCasa>(casa.tipo);
  return (
    <section className="card space-y-3 p-4" aria-labelledby="g-tipo-titulo">
      <div>
        <h2 id="g-tipo-titulo" className={TITULO}>Que casa é a sua?</h2>
        <p className="mt-0.5 text-sm text-muted">A escolha mostra o que precisa e esconde o resto. Cada função pode ser ligada ou desligada abaixo.</p>
      </div>
      <fieldset className="grid min-w-0 gap-2 sm:grid-cols-3" disabled={ocupado}>
        <legend className="sr-only">Tipo de casa</legend>
        {(Object.keys(TIPO_CASA) as TipoCasa[]).map((t) => (
          <Opcao key={t} grupo="g-tipo" nome={t} escolhida={tipo === t} onEscolher={() => setTipo(t)} titulo={TIPO_CASA[t]} texto={TEXTO_DO_TIPO[t]} etiqueta="Escolhida" />
        ))}
      </fieldset>
      {tipo !== casa.tipo && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => guardar({ tipo })}>
            {ocupado ? "A guardar…" : `Mudar para ${TIPO_CASA[tipo]}`}
          </button>
          <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => setTipo(casa.tipo)}>Cancelar</button>
          <p className="basis-full text-xs text-muted">As funções que ligou ou desligou à mão ficam como estão. Os dados não se perdem.</p>
        </div>
      )}
      <Erro>{erro}</Erro>
    </section>
  );
}

function Funcoes({ casa }: { casa: DadosDaCasa }) {
  const { ocupado, erro, guardar } = useGuardarCasa();
  const [reposto, setReposto] = useState(false);
  // Onde se mexeu por último: o erro aparece aí, e não no fundo de uma lista comprida.
  const [onde, setOnde] = useState<Funcao | "repor" | null>(null);
  const chaves = Object.keys(FUNCAO) as Funcao[];

  const mudar = (chave: Funcao, ligada: boolean) => {
    const funcoes: Partial<Record<Funcao, boolean | null>> = {};
    funcoes[chave] = ligada;
    setReposto(false);
    setOnde(chave);
    void guardar({ funcoes });
  };
  const repor = async () => {
    const funcoes: Partial<Record<Funcao, boolean | null>> = {};
    for (const k of chaves) funcoes[k] = null;
    setReposto(false);
    setOnde("repor");
    if (await guardar({ funcoes })) setReposto(true);
  };

  return (
    <section className="card p-4" aria-labelledby="g-funcoes-titulo">
      <h2 id="g-funcoes-titulo" className={TITULO}>Funções</h2>
      <p className="mt-0.5 text-sm text-muted">Ligue só o que a casa usa. O que desligar deixa de aparecer para a equipa; os dados ficam guardados.</p>
      <ul className="mt-2 grid lg:grid-cols-2 lg:gap-x-8">
        {chaves.map((chave) => {
          const emBreve = EM_BREVE.includes(chave);
          return (
            <li key={chave} className="space-y-2 border-t border-divider py-3 first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
              <div className="flex items-center justify-between gap-4">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                    {FUNCAO[chave].nome}
                    {emBreve && <span className="pill">Em breve</span>}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">{FUNCAO[chave].texto}</span>
                </span>
                <Interruptor ligado={!emBreve && !!casa.funcoes[chave]} rotulo={FUNCAO[chave].nome} desligado={ocupado || emBreve} onMudar={(v) => mudar(chave, v)} />
              </div>
              {onde === chave && <Erro>{erro}</Erro>}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 space-y-3">
        {onde === "repor" && <Erro>{erro}</Erro>}
        {reposto && <Feito>As funções voltaram ao que o tipo de casa dá.</Feito>}
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={repor}>Repor as funções do tipo de casa</button>
      </div>
    </section>
  );
}

function Talao({ casa }: { casa: DadosDaCasa }) {
  const { ocupado, erro, guardar } = useGuardarCasa();
  return (
    <section className="card space-y-3 p-4" aria-labelledby="g-talao-titulo">
      <div>
        <h2 id="g-talao-titulo" className={TITULO}>Largura do talão</h2>
        <p className="mt-0.5 text-sm text-muted">A largura do papel da impressora de talões da recepção.</p>
      </div>
      <fieldset className="grid min-w-0 grid-cols-2 gap-2" disabled={ocupado}>
        <legend className="sr-only">Largura do talão</legend>
        {([80, 58] as const).map((largura) => (
          <label
            key={largura}
            className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${casa.largura_talao === largura ? "border-strong bg-strong text-on-strong" : "border-line hover:border-muted"}`}
          >
            <input type="radio" name="g-largura" className="sr-only" checked={casa.largura_talao === largura} onChange={() => guardar({ largura_talao: largura })} />
            {largura} mm
          </label>
        ))}
      </fieldset>
      <Erro>{erro}</Erro>
    </section>
  );
}

/** Desliga o módulo na empresa (dono ou gestor). A base recusa com atendimentos em curso ou por pagar. */
function Perigo({ eu }: { eu: Eu }) {
  const { recarregar } = useSessao();
  const { ocupado, erro, correr, limpar } = useAccao();
  const [aberta, setAberta] = useState(false);
  return (
    <section className="card space-y-3 border-danger/40 p-4" aria-labelledby="g-perigo-titulo">
      <h2 id="g-perigo-titulo" className={`${TITULO} flex items-center gap-2 text-danger`}>
        <TriangleAlert size={18} aria-hidden />
        Zona de perigo
      </h2>
      <div>
        <p className="text-[15px] font-semibold">Desligar o BOSS Saúde</p>
        <p className="mt-0.5 text-sm text-muted">A equipa deixa de entrar. Os dados ficam guardados e voltam se o ligar outra vez.</p>
      </div>
      {eu.gere_empresa ? (
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            limpar();
            setAberta(true);
          }}
        >
          Desligar o BOSS Saúde
        </button>
      ) : (
        <p className="text-sm text-muted">Só o dono ou um gestor da empresa pode desligar o BOSS Saúde.</p>
      )}
      <Folha aberta={aberta} titulo="Desligar o BOSS Saúde?" onFechar={() => setAberta(false)}>
        <div className="space-y-4">
          <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
            <li>Os dados ficam guardados: a equipa, os serviços, as pessoas, as marcações e as fichas.</li>
            <li>A equipa deixa de entrar no BOSS Saúde.</li>
            <li>Pode voltar a ligar quando quiser, e volta tudo como estava.</li>
          </ul>
          <p className="text-sm text-muted">
            Só se desliga sem ninguém a ser atendido e sem atendimentos por pagar. As facturas já emitidas continuam no BOSS.
          </p>
          <Erro>{erro}</Erro>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              className="btn btn-danger sm:flex-1"
              disabled={ocupado}
              onClick={() =>
                correr(async () => {
                  await desligarModulo();
                  await recarregar();
                })
              }
            >
              {ocupado ? "A desligar…" : "Sim, desligar"}
            </button>
            <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={() => setAberta(false)}>Cancelar</button>
          </div>
        </div>
      </Folha>
    </section>
  );
}

/** Só na conta de demonstração: põe a casa como estava no princípio do dia, para quem quer experimentar de novo. */
function Demonstracao() {
  const { recarregar } = useSessao();
  const { ocupado, erro, correr } = useAccao();
  const [feito, setFeito] = useState(false);
  return (
    <section className="card space-y-3 border-accent p-4" aria-labelledby="g-demo">
      <h2 id="g-demo" className={TITULO}>Conta de demonstração</h2>
      <p className="text-[15px] text-muted">
        Esta casa é só para experimentar. Volta sozinha ao exemplo quando fica algum tempo sem ninguém a usar. Se quiser começar já de novo, reponha-a: voltam as marcações, a fila e as contas do exemplo.
      </p>
      <Erro>{erro}</Erro>
      <Feito>{feito && "A demonstração foi reposta. A agenda e a fila voltaram ao exemplo do dia."}</Feito>
      <button
        type="button"
        className="btn btn-ghost w-full sm:w-auto"
        disabled={ocupado}
        onClick={async () => {
          setFeito(false);
          const ok = await correr(async () => {
            await api.demoRepor();
            await recarregar();
          });
          if (ok) setFeito(true);
        }}
      >
        {ocupado ? "A repor…" : "Repor a demonstração"}
      </button>
    </section>
  );
}

export function Casa({ eu, casa }: { eu: Eu; casa: DadosDaCasa }) {
  return (
    <div className="space-y-4">
      {eu.demonstracao && <Demonstracao />}
      <Nome casa={casa} />
      <Tipo casa={casa} />
      <Funcoes casa={casa} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Talao casa={casa} />
        <Perigo eu={eu} />
      </div>
    </div>
  );
}
