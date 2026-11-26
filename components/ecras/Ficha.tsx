"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Pencil, Printer, ShieldAlert, TriangleAlert } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { diaCurto, idade } from "@/lib/formato";
import type { Eu, Ficha as FichaT, FichaSaude } from "@/lib/tipos";
import { AlertasDeSaude } from "@/components/Etiquetas";
import { Folha } from "@/components/Folha";
import { Aviso, Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { ResumoAvaliacao } from "@/components/atendimento/AvaliacaoForm";
import { BOTAO_PEQUENO, Bloco, fototipo, quando, tituloDocumento } from "@/components/atendimento/comum";
import { EditarFicha } from "@/components/atendimento/EditarFicha";
import { Historico } from "@/components/atendimento/Historico";
import { Evolucao, Medicoes } from "@/components/atendimento/Sinais";

const MOTIVO_MINIMO = 10;

/**
 * Um profissional a abrir a ficha de uma pessoa que não é sua: só entra por urgência, com o motivo escrito.
 * A base regista o acesso, avisa quem gere a empresa e deixa a ficha aberta durante uma hora.
 */
function Urgencia({ id, onAberta }: { id: string; onAberta: (f: FichaT) => void }) {
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const falta = MOTIVO_MINIMO - motivo.trim().length;
  return (
    <div className="mx-auto max-w-md">
      <form
        className="card space-y-4 p-5"
        aria-labelledby="urgencia-titulo"
        onSubmit={async (e) => {
          e.preventDefault();
          setOcupado(true);
          setErro(null);
          try {
            onAberta(await api.fichaUrgente(id, motivo));
          } catch (err) {
            setErro(mensagem(err));
            setOcupado(false);
          }
        }}
      >
        <div className="flex items-start gap-3">
          <ShieldAlert size={28} className="mt-0.5 shrink-0 text-danger" aria-hidden />
          <div>
            <h1 id="urgencia-titulo" className="h-title">Acesso de urgência</h1>
            <p className="mt-1 text-[15px] text-muted">Esta pessoa não é sua: ainda não a atendeu nem tem marcação consigo. Numa urgência, pode abrir a ficha de saúde se escrever o motivo.</p>
          </div>
        </div>
        <ul className="list-disc space-y-1.5 rounded-xl bg-danger-soft py-3 pr-4 pl-8 text-sm font-medium text-danger">
          <li>O acesso fica registado com o seu nome, a hora e o motivo.</li>
          <li>Quem gere a empresa é avisado.</li>
          <li>O acesso vale durante uma hora.</li>
        </ul>
        <div>
          <label className="field-label" htmlFor="u-motivo">Motivo</label>
          <textarea id="u-motivo" className="field" rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-describedby="u-motivo-ajuda" />
          <p id="u-motivo-ajuda" className="hint">{falta > 0 ? `Escreva pelo menos ${MOTIVO_MINIMO} letras. ${falta === 1 ? "Falta 1." : `Faltam ${falta}.`}` : "Quem gere a empresa lê este motivo no registo de acessos."}</p>
        </div>
        <Erro>{erro}</Erro>
        <button type="submit" className="btn btn-danger w-full" disabled={ocupado || falta > 0}>{ocupado ? "A abrir…" : "Abrir por urgência"}</button>
        <Link href={`/pessoa?id=${id}`} className="btn btn-ghost w-full">Voltar aos contactos</Link>
      </form>
    </div>
  );
}

function FichaDe({ id, eu }: { id: string; eu: Eu }) {
  const { dados, erro, recarregar, definir } = useDados(() => api.ficha(id), id);
  const [aEditar, setAEditar] = useState(false);
  const [porUrgencia, setPorUrgencia] = useState(false);

  if (!dados && !erro) return <Carregar texto="A abrir a ficha…" />;
  if (!dados) {
    if (erro?.includes("não é sua")) {
      return (
        <Urgencia
          id={id}
          onAberta={(f) => {
            definir(f);
            setPorUrgencia(true);
          }}
        />
      );
    }
    return (
      <div className="mx-auto max-w-md space-y-3">
        <ErroDeCarga erro={erro ?? "Não foi possível abrir a ficha."} onTentar={recarregar} />
        <Link href={`/pessoa?id=${id}`} className="btn btn-ghost w-full">Ver contactos e marcações</Link>
      </div>
    );
  }

  const p = dados.pessoa;
  const s = dados.saude;
  const toda = dados.completa ? (s as FichaSaude) : null;
  const comPele = eu.casa?.tipo === "estetica" || eu.casa?.tipo === "ambas";
  const clinica = toda
    ? [
        { rotulo: "Cirurgias", texto: toda.cirurgias },
        { rotulo: "Antecedentes da família", texto: toda.familia },
        ...(comPele ? [{ rotulo: "Fototipo", texto: fototipo(toda.fototipo) }, { rotulo: "Tipo de pele", texto: toda.tipo_pele }] : []),
        { rotulo: "Notas", texto: toda.notas },
      ]
    : [];
  const medicoes = (
    <>
      <Evolucao sinais={dados.sinais} />
      <Bloco id="f-medicoes-titulo" titulo="Medições">
        <Medicoes sinais={dados.sinais} />
      </Bloco>
    </>
  );
  const historico = dados.historico ?? [];
  const avaliacoes = dados.avaliacoes ?? [];
  const documentos = dados.documentos ?? [];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">Ficha de saúde</p>
          <h1 className="h-title break-words">{p.nome}</h1>
          <p className="text-sm text-muted">{[idade(p), `Processo n.º ${p.processo}`].filter(Boolean).join(" · ")}</p>
        </div>
        <Link href={`/pessoa?id=${p.id}`} className={BOTAO_PEQUENO}>Ver contactos e marcações</Link>
      </header>

      {porUrgencia && (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="status">Ficha aberta por urgência. O acesso ficou registado e vale durante uma hora.</p>
      )}
      {!dados.completa && (
        <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">A enfermagem vê e muda os alertas e vê as medições. As notas clínicas são só de quem atende.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <Bloco
            id="f-alertas-titulo"
            perigo={s.alergias.length > 0}
            titulo={<>{s.alergias.length > 0 && <TriangleAlert size={18} aria-hidden />}Alertas de saúde</>}
            accao={
              <button type="button" className={BOTAO_PEQUENO} onClick={() => setAEditar(true)}>
                <Pencil size={15} aria-hidden />
                {dados.completa ? "Editar a ficha" : "Mudar os alertas"}
              </button>
            }
          >
            <AlertasDeSaude alertas={s} />
          </Bloco>

          {toda && (
            <Bloco id="f-clinica-titulo" titulo="Ficha clínica">
              {clinica.some((c) => c.texto) ? (
                <dl className="space-y-3">
                  {clinica.filter((c) => c.texto).map((c) => (
                    <div key={c.rotulo}>
                      <dt className="text-xs font-semibold text-muted">{c.rotulo}</dt>
                      <dd className="mt-0.5 text-[15px] whitespace-pre-wrap">{c.texto}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted">Ainda não há cirurgias, antecedentes nem notas. Toque em «Editar a ficha» para as escrever.</p>
              )}
              {toda.actualizado_em && <p className="mt-3 text-xs text-muted">Última alteração: {quando(toda.actualizado_em)}.</p>}
            </Bloco>
          )}

          {dados.completa && medicoes}
        </div>

        {!dados.completa && <div className="space-y-4">{medicoes}</div>}
        {dados.completa && (
          <div className="space-y-4">
            <section className="space-y-2" aria-labelledby="f-historico-titulo">
              <h2 id="f-historico-titulo" className="font-display text-base font-bold">Linha do tempo</h2>
              <Historico historico={historico} vazio="Ainda não há consultas nem sessões." />
            </section>

            {(avaliacoes.length > 0 || eu.casa?.funcoes.avaliacao) && (
              <Bloco id="f-avaliacoes-titulo" titulo="Avaliações antes do tratamento">
                {avaliacoes.length === 0 ? (
                  <p className="text-sm text-muted">Ainda não há avaliações. Fazem-se no ecrã da sessão.</p>
                ) : (
                  <ul className="divide-y divide-divider">
                    {avaliacoes.map((a, i) => (
                      <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                        {i === 0 && avaliacoes.length > 1 && <p className="mb-1.5"><span className="pill bg-strong text-on-strong">A que vale</span></p>}
                        <ResumoAvaliacao avaliacao={a} />
                      </li>
                    ))}
                  </ul>
                )}
              </Bloco>
            )}

            {(documentos.length > 0 || eu.casa?.funcoes.receitas) && (
              <Bloco id="f-documentos-titulo" titulo="Receitas, atestados e exames">
                {documentos.length === 0 ? (
                  <p className="text-sm text-muted">Ainda não há documentos. Emitem-se durante a consulta.</p>
                ) : (
                  <ul className="divide-y divide-divider">
                    {documentos.map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className={`text-[15px] font-semibold ${d.anulado_em ? "text-muted line-through" : ""}`}>{tituloDocumento(d.tipo, d.numero)}</p>
                          <p className="text-xs text-muted">
                            {diaCurto(d.emitido_em)} · {d.profissional.nome}
                            {d.anulado_em && <span className="font-semibold text-danger"> · Anulado</span>}
                          </p>
                        </div>
                        <Link href={`/documento?id=${d.id}`} target="_blank" rel="noopener" className={BOTAO_PEQUENO} aria-label={`Imprimir ${tituloDocumento(d.tipo, d.numero)}`}>
                          <Printer size={15} aria-hidden />
                          Imprimir
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Bloco>
            )}
          </div>
        )}
      </div>

      <Folha aberta={aEditar} titulo={dados.completa ? "Editar a ficha" : "Mudar os alertas"} onFechar={() => setAEditar(false)}>
        {aEditar && (
          <EditarFicha
            pessoa={p.id}
            saude={s}
            completa={dados.completa}
            comPele={comPele}
            podeEstarGravida={p.sexo !== "m"}
            onGuardada={definir}
            onFechar={() => setAEditar(false)}
          />
        )}
      </Folha>
    </div>
  );
}

/** A ficha de saúde de uma pessoa. Abre com `?id=<pessoa>`. A base regista quem a abriu. */
export function Ficha({ eu }: { eu: Eu }) {
  const id = useSearchParams().get("id") ?? "";
  if (!id) {
    return (
      <Aviso titulo="Falta escolher a pessoa" texto="A ficha de saúde abre-se a partir da pessoa ou do atendimento.">
        <Link href="/pessoas" className="btn btn-primary">Ir para as pessoas</Link>
      </Aviso>
    );
  }
  return <FichaDe key={id} id={id} eu={eu} />;
}

export function PaginaFicha() {
  return <Moldura papeis={["enfermagem", "profissional", "gerente"]}>{(eu) => <Ficha eu={eu} />}</Moldura>;
}
