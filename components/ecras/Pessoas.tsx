"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import type { Eu } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { CampoProcura, linhaDaPessoa, palavras, useProcuraPessoas } from "@/components/agenda/comum";
import { FormPessoa } from "@/components/agenda/FormPessoa";

/** A função da base devolve no máximo este número de pessoas. */
const LIMITE = 50;

export function Pessoas({ eu }: { eu: Eu }) {
  const router = useRouter();
  const id = useId();
  const p = palavras(eu.casa?.tipo);
  const guiche = eu.papel === "gerente" || eu.papel === "recepcao";
  const soAsMinhas = eu.papel === "profissional";
  const suspenso = eu.modulo === "suspenso";
  const [texto, setTexto] = useState("");
  const [nova, setNova] = useState(false);
  const { lista, textoDaLista, aProcurar, erro, tentar } = useProcuraPessoas(texto);
  // Um nome escrito na procura passa para a ficha nova; um telefone ou um número de processo, não.
  const nomeProcurado = /\d/.test(texto) ? "" : texto.trim();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="h-title">{p.plural}</h1>
          <p className="text-sm text-muted">
            {soAsMinhas ? "Só aparecem as pessoas que já atendeu ou que têm marcação consigo." : "Procure por nome, telefone ou número de processo."}
          </p>
        </div>
        {guiche && (
          <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={suspenso} onClick={() => setNova(true)}>
            <UserPlus size={18} aria-hidden />
            {p.novo}
          </button>
        )}
      </div>

      <div>
        <label className="sr-only" htmlFor={id}>Procurar {p.artigo}</label>
        <CampoProcura id={id} valor={texto} onMudar={setTexto} placeholder="Nome, telefone ou n.º de processo" />
      </div>

      {!lista ? (
        erro ? <ErroDeCarga erro={erro} onTentar={tentar} /> : <Carregar />
      ) : (
        <>
          {erro && <Erro>{erro}</Erro>}
          {lista.length === 0 ? (
            <div className="card p-6 text-center">
              {textoDaLista ? (
                <>
                  <h2 className="font-display text-base font-bold">Ninguém encontrado com «{textoDaLista}»</h2>
                  <p className="mt-1.5 text-[15px] text-muted">
                    {soAsMinhas ? "Só pode ver as pessoas que já são suas." : guiche ? "Confira o nome ou o telefone. Se a pessoa é nova, crie a ficha dela." : "Confira o nome, o telefone ou o número de processo."}
                  </p>
                  {guiche && <button type="button" className="btn btn-primary mt-4" disabled={suspenso} onClick={() => setNova(true)}>{p.novo}</button>}
                </>
              ) : (
                <>
                  <h2 className="font-display text-base font-bold">{soAsMinhas ? `Ainda não tem ${p.plural.toLowerCase()}` : `Ainda não há ${p.plural.toLowerCase()}`}</h2>
                  <p className="mt-1.5 text-[15px] text-muted">
                    {soAsMinhas ? "Aparecem aqui depois da primeira marcação consigo."
                      : guiche ? `Crie a primeira ficha em «${p.novo}», ou ao fazer a primeira marcação na Agenda.`
                      : "As fichas são criadas pela recepção."}
                  </p>
                </>
              )}
            </div>
          ) : (
            <section aria-labelledby={`${id}-titulo`} className={aProcurar ? "opacity-60" : ""}>
              <h2 id={`${id}-titulo`} className="mb-2 text-xs font-bold tracking-wider text-muted uppercase">
                {textoDaLista ? (lista.length === 1 ? "1 resultado" : `${lista.length} resultados`) : "Mais recentes"}
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {lista.map((x) => (
                  <li key={x.id}>
                    <Link href={`/pessoa?id=${x.id}`} className="card flex min-h-16 items-center justify-between gap-3 px-4 py-3 transition hover:border-muted">
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">{x.nome}</span>
                        <span className="block truncate text-sm text-muted">{linhaDaPessoa(x)}</span>
                      </span>
                      <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
              {lista.length >= LIMITE && <p className="hint">Estão à vista {LIMITE}. Escreva mais letras para afinar a procura.</p>}
            </section>
          )}
        </>
      )}
      {aProcurar && lista && <p className="sr-only" role="status">A procurar…</p>}

      <Folha aberta={nova} titulo={p.novo} onFechar={() => setNova(false)}>
        <FormPessoa nomeInicial={nomeProcurado} textoGuardar="Criar a ficha" onGuardada={(criada) => router.push(`/pessoa?id=${criada.id}`)} />
      </Folha>
    </div>
  );
}

export function PaginaPessoas() {
  return <Moldura papeis={["gerente", "recepcao", "enfermagem", "profissional"]}>{(eu) => <Pessoas eu={eu} />}</Moldura>;
}
