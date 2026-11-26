"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { api } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { enderecoPublico } from "@/lib/config";
import { diaCurto, idade } from "@/lib/formato";
import type { DocumentoImpressao } from "@/lib/tipos";
import { Aviso, Carregar, ErroDeCarga, Moldura } from "@/components/Moldura";
import { QR } from "@/components/QR";
import { LinhasReceita, ListaExames, dataPorExtenso, tituloDocumento } from "@/components/atendimento/comum";

/** O que o documento diz, conforme o tipo. */
function Corpo({ dados }: { dados: DocumentoImpressao }) {
  const d = dados.documento;
  const c = d.conteudo;
  if (d.tipo === "receita") {
    return (
      <>
        <LinhasReceita linhas={c.linhas ?? []} suave="text-neutral-600" />
        {c.notas && <p className="mt-5 text-[15px] whitespace-pre-wrap"><span className="font-semibold">Recomendações:</span> {c.notas}</p>}
      </>
    );
  }
  if (d.tipo === "atestado") {
    const dias = c.dias ?? 0;
    return (
      <>
        <p className="text-base leading-relaxed">
          Atesto que <strong>{dados.pessoa.nome}</strong> necessita de {dias === 1 ? "1 dia" : `${dias} dias`} de repouso,{" "}
          {c.desde && c.ate && c.desde !== c.ate ? <>de {dataPorExtenso(c.desde)} a {dataPorExtenso(c.ate)}</> : <>no dia {dataPorExtenso(c.desde ?? c.ate)}</>}.
        </p>
        {c.texto && <p className="mt-4 text-[15px] leading-relaxed whitespace-pre-wrap">{c.texto}</p>}
      </>
    );
  }
  return (
    <>
      <p className="mb-3 text-[15px]">Peço os seguintes exames:</p>
      <ListaExames exames={c.exames ?? []} />
      {c.notas && <p className="mt-5 text-[15px] whitespace-pre-wrap"><span className="font-semibold">Notas:</span> {c.notas}</p>}
    </>
  );
}

/**
 * A folha de papel: branca com texto escuro, no ecrã e na impressão, seja qual for o tema do aparelho.
 * Por isso as cores aqui são fixas, e não as do sistema.
 */
function Papel({ dados }: { dados: DocumentoImpressao }) {
  const d = dados.documento;
  const casa = dados.casa;
  const p = dados.pessoa;
  const contactos = [casa.nif && `NIF ${casa.nif}`, casa.morada, casa.cidade, casa.telefone && `Tel. ${casa.telefone}`].filter(Boolean);
  const anos = idade(p);
  const identificacao = [
    { rotulo: "Nome", texto: p.nome },
    { rotulo: p.nascimento ? "Data de nascimento" : "Idade", texto: p.nascimento ? `${diaCurto(p.nascimento)}${anos ? ` (${anos})` : ""}` : anos },
    { rotulo: "Processo n.º", texto: String(p.processo) },
    { rotulo: "Documento de identificação", texto: p.documento },
  ].filter((i) => i.texto);

  return (
    <article className="mx-auto w-full max-w-2xl rounded-2xl bg-white p-6 text-black shadow-sm sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
      {d.anulado_em && (
        <div className="mb-6 border-4 border-red-700 px-4 py-3 text-center text-red-700" role="alert">
          <p className="font-display text-3xl font-extrabold tracking-[0.3em]">ANULADO</p>
          <p className="mt-1 text-sm font-semibold">
            Anulado a {diaCurto(d.anulado_em)}{d.anulado_motivo ? `. Motivo: ${d.anulado_motivo}` : ""}
          </p>
        </div>
      )}

      <header className="border-b-2 border-black pb-4">
        <p className="font-display text-2xl leading-tight font-extrabold">{casa.nome}</p>
        {casa.empresa && casa.empresa !== casa.nome && <p className="text-sm font-medium">{casa.empresa}</p>}
        {contactos.length > 0 && <p className="mt-1 text-sm text-neutral-700">{contactos.join(" · ")}</p>}
      </header>

      <div className="mt-6">
        <h1 className="font-display text-2xl leading-tight font-extrabold">{tituloDocumento(d.tipo, d.numero)}</h1>
        <p className="mt-0.5 text-sm text-neutral-700">{dataPorExtenso(d.emitido_em)}</p>
      </div>

      <dl className="mt-5 grid gap-x-6 gap-y-2 rounded-lg border border-neutral-300 p-4 text-sm sm:grid-cols-2 print:grid-cols-2">
        {identificacao.map((i) => (
          <div key={i.rotulo}>
            <dt className="text-xs text-neutral-600">{i.rotulo}</dt>
            <dd className="font-semibold break-words">{i.texto}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-6 min-h-40" aria-label="Conteúdo do documento">
        <Corpo dados={dados} />
      </section>

      <footer className="mt-12 flex items-end justify-between gap-6 break-inside-avoid">
        <div className="min-w-0 flex-1">
          <div className="h-16 max-w-xs border-b border-black" aria-hidden />
          <p className="mt-2 text-[15px] font-bold">{dados.profissional.nome}</p>
          {dados.profissional.especialidade && <p className="text-sm">{dados.profissional.especialidade}</p>}
          <p className="mt-1 text-xs text-neutral-600">Para assinar e carimbar</p>
        </div>
        <div className="flex w-32 shrink-0 flex-col items-center text-center">
          <QR texto={enderecoPublico(`/d?c=${d.codigo}`)} tamanho={112} alt="Código QR para confirmar este documento" />
          <p className="mt-1.5 text-[11px] leading-tight text-neutral-600">Leia o código para confirmar que este documento é verdadeiro</p>
        </div>
      </footer>
    </article>
  );
}

function DocumentoDe({ id }: { id: string }) {
  const { dados, erro, recarregar } = useDados(() => api.documento(id), id);

  if (!dados && !erro) return <Carregar texto="A abrir o documento…" />;
  if (!dados) {
    return (
      <div className="mx-auto max-w-md">
        <ErroDeCarga erro={erro ?? "Não foi possível abrir o documento."} onTentar={recarregar} />
      </div>
    );
  }
  const d = dados.documento;
  return (
    <div className="space-y-4">
      {/* No papel o fundo é sempre branco, mesmo com o aparelho em modo escuro. */}
      <style>{"@media print { html, body { background: #fff !important; } }"}</style>
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <p className="font-display text-base font-bold">{tituloDocumento(d.tipo, d.numero)}</p>
          <p className="text-sm text-muted">{d.anulado_em ? "Este documento foi anulado. Não o entregue." : "Confira os dados e imprima. Depois é para assinar e carimbar."}</p>
        </div>
        <button type="button" className="btn btn-strong w-full sm:w-auto" onClick={() => window.print()}>
          <Printer size={18} aria-hidden />
          Imprimir
        </button>
      </div>
      <Papel dados={dados} />
      <p className="mx-auto w-full max-w-2xl text-center text-xs text-muted print:hidden">Na janela de impressão, escolha o papel A5 ou A4.</p>
    </div>
  );
}

/** Uma receita, um atestado ou um pedido de exames, numa folha pronta a imprimir. Abre com `?id=<documento>`. */
export function DocumentoImprimir() {
  const id = useSearchParams().get("id") ?? "";
  if (!id) {
    return (
      <Aviso titulo="Falta escolher o documento" texto="Os documentos abrem-se a partir do atendimento ou da pessoa.">
        <Link href="/" className="btn btn-primary">Ir para o início</Link>
      </Aviso>
    );
  }
  return <DocumentoDe key={id} id={id} />;
}

export function PaginaDocumento() {
  return <Moldura papeis={["recepcao", "profissional", "gerente"]}>{() => <DocumentoImprimir />}</Moldura>;
}
