"use client";
import { useSearchParams } from "next/navigation";
import { Ban, CheckCircle2, SearchX } from "lucide-react";
import { publico } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { diaCurto } from "@/lib/formato";
import type { DocumentoPublico as DocumentoPublicoT } from "@/lib/tipos";
import { LinhasReceita, ListaExames, dataPorExtenso, tituloDocumento } from "@/components/atendimento/comum";

function Pagina({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-8">
      {children}
      <p className="mt-4 text-center text-xs text-muted">Confirmação de documentos · BOSS Saúde</p>
    </main>
  );
}

function NaoEncontrado() {
  return (
    <Pagina>
      <div className="card p-6 text-center">
        <SearchX size={44} className="mx-auto text-muted" aria-hidden />
        <h1 className="h-title mt-3">Não encontrámos este documento</h1>
        <p className="mt-2 text-[15px] text-muted">Este código não é de nenhum documento emitido no BOSS Saúde. Leia outra vez o código que está no papel. Se continuar sem aparecer, confirme com a casa que passou o documento.</p>
      </div>
    </Pagina>
  );
}

/** O que o documento diz: as linhas da receita, os dias do atestado ou a lista de exames. */
function Conteudo({ d }: { d: DocumentoPublicoT }) {
  const c = d.conteudo;
  if (!c) return null;
  if (d.tipo === "receita" && c.linhas?.length) {
    return (
      <section aria-labelledby="p-conteudo">
        <h2 id="p-conteudo" className="mb-2 font-display text-base font-bold">Medicamentos</h2>
        <LinhasReceita linhas={c.linhas} />
        {c.notas && <p className="mt-3 text-sm whitespace-pre-wrap text-muted"><span className="font-semibold text-ink">Recomendações:</span> {c.notas}</p>}
      </section>
    );
  }
  if (d.tipo === "atestado" && c.dias) {
    return (
      <section aria-labelledby="p-conteudo">
        <h2 id="p-conteudo" className="mb-2 font-display text-base font-bold">Repouso</h2>
        <p className="text-[15px]">
          <strong>{c.dias === 1 ? "1 dia" : `${c.dias} dias`}</strong>
          {c.desde && c.ate ? (c.desde === c.ate ? `, no dia ${dataPorExtenso(c.desde)}` : `, de ${dataPorExtenso(c.desde)} a ${dataPorExtenso(c.ate)}`) : ""}.
        </p>
      </section>
    );
  }
  if (d.tipo === "exames" && c.exames?.length) {
    return (
      <section aria-labelledby="p-conteudo">
        <h2 id="p-conteudo" className="mb-2 font-display text-base font-bold">Exames pedidos</h2>
        <ListaExames exames={c.exames} />
        {c.notas && <p className="mt-3 text-sm whitespace-pre-wrap text-muted"><span className="font-semibold text-ink">Notas:</span> {c.notas}</p>}
      </section>
    );
  }
  return null;
}

function Confirmar({ codigo }: { codigo: string }) {
  const { dados: d, erro, recarregar } = useDados(() => publico.documento(codigo), codigo);

  if (!d && !erro) {
    return <main className="flex min-h-screen items-center justify-center px-5 text-sm text-muted" role="status">A confirmar o documento…</main>;
  }
  if (!d) {
    return (
      <Pagina>
        <div className="card p-6 text-center" role="alert">
          <h1 className="h-title">Não foi possível confirmar</h1>
          <p className="mt-2 text-[15px] text-muted">{erro}</p>
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={recarregar}>Tentar de novo</button>
        </div>
      </Pagina>
    );
  }
  if (!d.valido) return <NaoEncontrado />;

  const dados = [
    { rotulo: "Casa", texto: d.casa },
    { rotulo: "Documento", texto: d.tipo && d.numero != null ? tituloDocumento(d.tipo, d.numero) : null },
    { rotulo: "Data", texto: d.emitido_em ? diaCurto(d.emitido_em) : null },
    { rotulo: "Passado por", texto: d.profissional },
    { rotulo: "Iniciais da pessoa", texto: d.pessoa },
  ].filter((i) => i.texto);

  return (
    <Pagina>
      <div className="card space-y-5 p-6">
        {d.anulado ? (
          <div className="text-center">
            <Ban size={44} className="mx-auto text-danger" aria-hidden />
            <h1 className="h-title mt-3 text-danger">Este documento foi anulado</h1>
            <p className="mt-2 text-[15px] text-muted">Quem o passou anulou-o. Já não vale: não o aceite.</p>
          </div>
        ) : (
          <div className="text-center">
            <CheckCircle2 size={44} className="mx-auto text-success" aria-hidden />
            <h1 className="h-title mt-3 text-success">Documento verdadeiro</h1>
            <p className="mt-2 text-[15px] text-muted">Foi emitido no BOSS Saúde{d.casa ? ` por ${d.casa}` : ""}.</p>
          </div>
        )}

        <dl className="divide-y divide-divider rounded-xl border border-line px-4">
          {dados.map((i) => (
            <div key={i.rotulo} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-sm text-muted">{i.rotulo}</dt>
              <dd className="min-w-0 text-right text-[15px] font-semibold break-words">{i.texto}</dd>
            </div>
          ))}
        </dl>

        {!d.anulado && <Conteudo d={d} />}

        {!d.anulado && <p className="text-center text-xs text-muted">Compare com o papel que tem na mão.</p>}
      </div>
    </Pagina>
  );
}

/** A página que abre ao ler o QR de uma receita, de um atestado ou de um pedido de exames. Sem login. */
export function DocumentoPublico() {
  const codigo = (useSearchParams().get("c") ?? "").trim();
  if (!codigo) return <NaoEncontrado />;
  return <Confirmar key={codigo} codigo={codigo} />;
}
