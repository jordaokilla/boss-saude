"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, CloudOff, Printer, ShieldCheck } from "lucide-react";
import {
  MENCAO, dadosDaFactura, dadosDoTalaoSemInternet, emitirSemInternet, ouvirContingencia, ouvirProntidao,
  porReceberSemInternet, procurarClientesGuardados, prontidao, contaSemInternet, percebi,
  type ClienteDaFactura, type DadosFactura, type PessoaDaCopia, type PorReceberSemInternet, type Prontidao, type RegistoFactura,
} from "@/lib/contingencia";
import { linhasDaFactura, problemaDoNif, problemaDoNome, soNif, totaisDe, type LinhaPorPagar } from "@/lib/contingenciaContas";
import { imprimirDadosDoTalao } from "@/lib/imprimirTalao";
import { mensagem } from "@/lib/api";
import { FORMA, diaCurto, hora, hoje, kz } from "@/lib/formato";
import { escreverCobertura, lerCobertura, parteNova, repartir, type Parte } from "@/lib/partes";
import type { Cliente, Eu, Forma } from "@/lib/tipos";
import { Carregar, Erro } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { AvisoCopia } from "@/components/FaixaSemRede";
import { Dividir } from "./Dividir";
import { Formas } from "./Formas";
import { nifDe } from "./EscolherCliente";

const opcao = (escolhida: boolean) =>
  `flex min-h-12 items-center justify-center rounded-xl border px-2 text-center text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${escolhida ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"}`;

const cent = (v: number) => Math.round(v * 100);

/** Este aparelho pode emitir sem internet? Volta a perguntar quando a série ou a lista mudam. */
export function useProntidao(eu: Eu): Prontidao | null {
  const [p, setP] = useState<Prontidao | null>(null);
  useEffect(() => {
    let vivo = true;
    const ver = () => void prontidao(eu).then((x) => vivo && setP(x));
    ver();
    const tirar = ouvirProntidao(ver);
    const tirarLista = ouvirContingencia(eu, ver);
    return () => { vivo = false; tirar(); tirarLista(); };
  }, [eu]);
  return p;
}

/** As facturas emitidas sem internet neste aparelho (por enviar, recusadas e as que chegaram há pouco). */
export function useFacturasDoAparelho(eu: Eu): RegistoFactura[] {
  const [lista, setLista] = useState<RegistoFactura[]>([]);
  useEffect(() => ouvirContingencia(eu, setLista), [eu]);
  return lista;
}

async function imprimir(eu: Eu, f: RegistoFactura, d: DadosFactura | null, largura: 58 | 80) {
  const dados = d ?? (await dadosDaFactura(eu, f));
  if (!dados) throw new Error("Os dados desta factura já saíram do aparelho. Imprima-a a partir de «Recebido hoje», com internet.");
  await imprimirDadosDoTalao(await dadosDoTalaoSemInternet(eu, f, dados), largura);
}

function BotaoImprimir({ eu, f, d, largura, className = "btn btn-primary w-full", texto = "Imprimir talão" }: { eu: Eu; f: RegistoFactura; d?: DadosFactura | null; largura: 58 | 80; className?: string; texto?: string }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={ocupado}
        onClick={async () => {
          setOcupado(true);
          setErro(null);
          try {
            await imprimir(eu, f, d ?? null, largura);
          } catch (err) {
            setErro(mensagem(err));
          } finally {
            setOcupado(false);
          }
        }}
      >
        <Printer size={18} aria-hidden />
        {ocupado ? "A preparar o talão…" : texto}
      </button>
      {erro && <p className="mt-2 text-sm font-medium text-danger" role="alert">{erro}</p>}
    </>
  );
}

/** Porque não se pode receber sem internet neste aparelho (ou o aviso dos dias sem ligação). */
function AvisoProntidao({ p }: { p: Prontidao }) {
  if (p.pode && !p.avisar) return null;
  return (
    <p className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${p.pode ? "bg-accent-soft text-accent-text" : "bg-danger-soft text-danger"}`} role="status">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{p.pode ? p.avisar : p.motivo}</span>
    </p>
  );
}

// ------------------------------------------------------------------ a caixa sem internet

/** «Por receber» da cópia deste aparelho, quando não há ligação. */
export function PorReceberSemInternetLista({ eu }: { eu: Eu }) {
  const p = useProntidao(eu);
  const lista = useFacturasDoAparelho(eu);
  const [r, setR] = useState<{ grupos: PorReceberSemInternet[]; em: number } | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    void porReceberSemInternet(eu).then((x) => vivo && setR(x));
    return () => { vivo = false; };
  }, [eu, lista]);

  if (r === undefined || p === null) return <Carregar />;
  if (r === null) {
    return (
      <div className="card p-5" role="status">
        <p className="flex items-center gap-2 text-[15px] font-semibold"><CloudOff size={18} aria-hidden /> Sem internet</p>
        <p className="mt-1 text-sm text-muted">Este aparelho não tem a lista de hoje das contas por receber. Ela fica guardada quando a caixa se abre com internet.</p>
      </div>
    );
  }
  const dia = hoje();
  const ordenados = [...r.grupos].sort((a, b) => Number(b.atendida) - Number(a.atendida) || a.desde.localeCompare(b.desde));
  return (
    <>
      <AvisoCopia em={r.em} saude />
      <AvisoProntidao p={p} />
      {p.pode && <p className="text-sm text-muted">Sem internet, a Factura-Recibo sai neste aparelho com a menção de contingência e segue para a AGT quando a ligação voltar.</p>}
      {ordenados.length === 0 ? (
        <p className="card p-5 text-[15px] text-muted">Não há nada por receber na cópia deste aparelho.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ordenados.map((g) => (
            <li key={g.pessoa.id} className="card flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold break-words">{g.pessoa.nome}</p>
                  <p className="text-xs text-muted">Processo n.º {g.pessoa.processo}</p>
                </div>
                <p className="shrink-0 font-display text-lg font-bold whitespace-nowrap">{kz(g.valor)}</p>
              </div>
              <ul className="space-y-1">
                {g.linhas.map((l) => <li key={l.marcacao_id} className="text-sm break-words">{l.servico}</li>)}
              </ul>
              <p className="flex flex-wrap items-center gap-1.5">
                <span className={`pill ${g.atendida ? "bg-success-soft text-success" : ""}`}>{g.atendida ? "Já foi atendida" : "Ainda por atender"}</span>
                {g.desde < dia && <span className="pill bg-accent-soft text-accent-text">Desde {diaCurto(g.desde)}</span>}
              </p>
              <Link href={`/conta?p=${g.pessoa.id}`} className={`btn mt-auto w-full ${g.atendida ? "btn-primary" : "btn-ghost"}`}>Abrir a conta</Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const ESTADO_FACTURA: Record<RegistoFactura["estado"], string> = { por_enviar: "Por enviar", feito: "Chegou ao BOSS", aviso: "Chegou, com aviso", recusado: "Recusada" };

/** As facturas emitidas sem internet neste aparelho: o que falta enviar, as recusas e os avisos. */
export function FacturasDoAparelho({ eu, largura }: { eu: Eu; largura: 58 | 80 }) {
  const lista = useFacturasDoAparelho(eu);
  if (lista.length === 0) return null;
  const porEnviar = lista.filter((f) => f.estado === "por_enviar");
  return (
    <section className="card p-4" aria-labelledby="cx-contingencia">
      <h2 id="cx-contingencia" className="text-[15px] font-bold">Facturas emitidas sem internet neste aparelho</h2>
      {porEnviar.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {porEnviar.length === 1 ? "1 ainda não chegou" : `${porEnviar.length} ainda não chegaram`} ao BOSS. Seguem sozinhas quando a ligação voltar. Não saia da conta antes disso: os dados apagam-se ao sair.
        </p>
      )}
      <ul className="mt-2 divide-y divide-divider">
        {[...lista].reverse().map((f) => (
          <li key={f.chave} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold break-words"><span className="font-normal text-muted">{hora(f.feita_em)} ·</span> <span className="font-mono">{f.full_number}</span></p>
              <p className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className={`pill ${f.estado === "recusado" ? "bg-danger-soft text-danger" : f.estado === "aviso" ? "bg-accent-soft text-accent-text" : f.estado === "feito" ? "bg-success-soft text-success" : ""}`}>{ESTADO_FACTURA[f.estado]}</span>
              </p>
              {f.mensagem && <p className={`mt-1 text-sm break-words ${f.estado === "recusado" ? "font-semibold text-danger" : ""}`}>{f.mensagem}</p>}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
              <span className="font-display text-lg font-bold whitespace-nowrap">{kz(f.total)}</span>
              {f.cifrado && <div className="shrink-0"><BotaoImprimir eu={eu} f={f} largura={largura} className="btn btn-ghost btn-sm min-h-11" texto="Talão" /></div>}
              {(f.estado === "feito" || f.estado === "aviso") && <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => void percebi(f)}>Percebi</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ a conta sem internet

interface Emitida { registo: RegistoFactura; dados: DadosFactura }

/** A conta de uma pessoa sem internet: da cópia do dia, só serviços, a Factura-Recibo sai neste aparelho. */
export function ContaSemInternet({ eu, pessoa }: { eu: Eu; pessoa: string }) {
  const largura = eu.casa?.largura_talao ?? 80;
  const p = useProntidao(eu);
  const [conta, setConta] = useState<Awaited<ReturnType<typeof contaSemInternet>> | undefined>(undefined);
  const [fora, setFora] = useState<string[]>([]);
  const [quem, setQuem] = useState<"pessoa" | "seguro" | null>(null);
  const [coberturaTexto, setCoberturaTexto] = useState<string | null>(null);
  const [cliente, setCliente] = useState<ClienteDaFactura | null | undefined>(undefined);
  const [aMudarCliente, setAMudarCliente] = useState(false);
  const [forma, setForma] = useState<Forma | null>(null);
  const [dividir, setDividir] = useState(false);
  const [partes, setPartes] = useState<Parte[]>([parteNova(), parteNova()]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feita, setFeita] = useState<Emitida | null>(null);
  const trinco = useRef(false);

  useEffect(() => {
    let vivo = true;
    void contaSemInternet(eu, pessoa).then((x) => vivo && setConta(x));
    return () => { vivo = false; };
  }, [eu, pessoa, feita]);

  if (conta === undefined || p === null) return <Carregar />;

  if (feita) return <EmitidaSemInternet eu={eu} feita={feita} largura={largura} />;

  if (conta === null || conta.linhas.length === 0) {
    return (
      <div className="mx-auto max-w-md space-y-3">
        <div className="card p-5" role="status">
          <p className="flex items-center gap-2 text-[15px] font-semibold"><CloudOff size={18} aria-hidden /> Sem internet</p>
          <p className="mt-1 text-sm text-muted">{conta === null ? "Esta conta não está na cópia de hoje deste aparelho. Espere pela ligação para receber." : "Esta pessoa não tem serviços por pagar na cópia deste aparelho."}</p>
        </div>
        <Link href="/caixa" className="btn btn-ghost w-full">Voltar à caixa</Link>
      </div>
    );
  }

  const linhas: LinhaPorPagar[] = conta.linhas;
  const escolhidas = linhas.filter((l) => !fora.includes(l.marcacao_id));
  const seguro = conta.pessoa.seguro;
  const comSeguro = seguro !== null && (quem === null ? seguro.cobertura > 0 : quem === "seguro");
  const coberturaEscrita = coberturaTexto ?? (seguro ? escreverCobertura(seguro.cobertura) : "");
  const cobertura = comSeguro ? lerCobertura(coberturaEscrita) : 0;
  const cob = cobertura ?? 0;
  const daFactura = linhasDaFactura(escolhidas, cob, conta.regimeSemIva);
  const totais = totaisDe(daFactura);
  const servicos = totaisDe(linhasDaFactura(escolhidas, 0, conta.regimeSemIva)).total;
  const aPagar = cent(totais.total);
  const doSeguro = cent(servicos) - aPagar;
  const semValor = escolhidas.length > 0 && aPagar === 0;

  const padrao: ClienteDaFactura | null = conta.pessoa.cliente ? { id: conta.pessoa.cliente.id, nome: conta.pessoa.cliente.nome, nif: conta.pessoa.cliente.nif } : conta.consumidor ? { ...conta.consumidor } : null;
  const escolhido = cliente === undefined ? padrao : cliente;
  const contas = repartir(aPagar, partes);
  const pagamentoPronto = dividir ? contas.problema === null && partes.every((x) => x.forma) : forma !== null;
  const pronto = p.pode && escolhidas.length > 0 && cobertura !== null && !semValor && pagamentoPronto && escolhido !== null;
  const falta =
    escolhidas.length === 0 ? "Escolha pelo menos um serviço."
    : cobertura === null ? "Diga quanto cobre o seguro, de 0 a 100%."
    : semValor ? "Sem internet só se recebe com valor a pagar. O que fica todo para o seguro regista-se quando a ligação voltar."
    : !pagamentoPronto && !dividir ? "Indique como foi pago."
    : null;

  async function emitir() {
    if (trinco.current || !pronto || !conta) return;
    trinco.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const r = await emitirSemInternet({
        eu, pessoa: conta.pessoa as PessoaDaCopia, linhas: escolhidas, cobertura: cob, cliente: escolhido,
        pagamentos: dividir ? partes.map((x, i) => ({ forma: x.forma!, valor: contas.valores[i]! / 100 })) : [{ forma: forma!, valor: aPagar / 100 }],
      });
      setFeita(r);
      window.scrollTo(0, 0);
      // O talão sai logo: a factura já está guardada neste aparelho.
      void imprimir(eu, r.registo, r.dados, largura).catch(() => undefined);
    } catch (err) {
      setErro(mensagem(err));
    } finally {
      trinco.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex items-start gap-2">
        <Link href="/caixa" className="btn btn-ghost btn-sm mt-0.5 min-h-11 min-w-11 px-2" aria-label="Voltar à caixa"><ArrowLeft size={18} aria-hidden /></Link>
        <div className="min-w-0">
          <h1 className="h-title break-words">Conta de {conta.pessoa.nome}</h1>
          <p className="text-sm text-muted">Processo n.º {conta.pessoa.processo}</p>
        </div>
      </header>
      <AvisoCopia em={conta.em} saude />
      <AvisoProntidao p={p} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
        <div className="min-w-0 space-y-4">
          <section className="card p-4" aria-labelledby="cs-linhas">
            <h2 id="cs-linhas" className="text-[15px] font-bold">Por pagar</h2>
            <ul className="mt-1 divide-y divide-divider">
              {linhas.map((l) => (
                <li key={l.marcacao_id} className="py-2">
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-6 w-6 shrink-0 accent-accent"
                      checked={!fora.includes(l.marcacao_id)}
                      disabled={ocupado}
                      onChange={(e) => setFora(e.target.checked ? fora.filter((id) => id !== l.marcacao_id) : [...fora, l.marcacao_id])}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium break-words">{l.servico}</span>
                      <span className="block text-sm text-muted">{l.dia !== hoje() ? `${diaCurto(l.dia)}, ` : ""}{l.hora} · {l.profissional}</span>
                    </span>
                    <span className="shrink-0 text-[15px] font-semibold whitespace-nowrap">{kz(totaisDe(linhasDaFactura([l], 0, conta.regimeSemIva)).total)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex items-baseline justify-between gap-3 border-t border-divider pt-3">
              <span className="text-sm font-semibold">{escolhidas.length === linhas.length ? "Total" : `Escolhido: ${escolhidas.length} de ${linhas.length}`}</span>
              <span className="font-display text-2xl font-extrabold whitespace-nowrap">{kz(servicos)}</span>
            </div>
          </section>
          <p className="text-sm text-muted">Sem internet não se vendem pacotes nem se marca «sem cobrança»: isso faz-se quando a ligação voltar.</p>
        </div>

        <div className="min-w-0 space-y-4">
          {seguro && (
            <section className="card space-y-3 p-4" aria-labelledby="cs-quem">
              <h2 id="cs-quem" className="text-[15px] font-bold">Quem paga</h2>
              <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="cs-quem">
                <button type="button" className={opcao(!comSeguro)} aria-pressed={!comSeguro} disabled={ocupado} onClick={() => setQuem("pessoa")}>Só a pessoa</button>
                <button type="button" className={opcao(comSeguro)} aria-pressed={comSeguro} disabled={ocupado} onClick={() => setQuem("seguro")}>A pessoa e o seguro</button>
              </div>
              {comSeguro && (
                <>
                  <p className="flex items-start gap-2 text-sm text-muted">
                    <ShieldCheck size={18} className="mt-0.5 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words"><strong className="text-ink">{seguro.nome}</strong>{seguro.numero ? <> · cartão n.º <span className="whitespace-nowrap">{seguro.numero}</span></> : ""}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-semibold" htmlFor="cs-cobertura">O seguro cobre</label>
                    <input id="cs-cobertura" className="field min-h-11 w-20 py-1.5 text-right" inputMode="decimal" autoComplete="off" disabled={ocupado} value={coberturaEscrita} onChange={(e) => setCoberturaTexto(e.target.value)} aria-invalid={cobertura === null} />
                    <span className="text-sm font-semibold" aria-hidden>%</span>
                  </div>
                  {cobertura === null && <Erro>Escreva uma percentagem de 0 a 100.</Erro>}
                </>
              )}
            </section>
          )}

          <section className="card p-4" aria-labelledby="cs-cliente">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="cs-cliente" className="text-[15px] font-bold">Cliente da factura</h2>
                <p className="text-sm break-words text-muted">{escolhido ? `${escolhido.nome}${escolhido.nif && escolhido.nif !== "999999999" ? ` · NIF ${escolhido.nif}` : ""}` : "Sem cliente"}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm min-h-11 shrink-0" disabled={ocupado} onClick={() => setAMudarCliente(true)}>Mudar</button>
            </div>
            {!escolhido && <div className="mt-3"><Erro>Falta o cliente «Consumidor final» neste aparelho. Escolha um cliente para facturar.</Erro></div>}
          </section>

          <section className="card space-y-3 p-4" aria-labelledby="cs-como">
            <h2 id="cs-como" className="text-[15px] font-bold">Como paga</h2>
            {dividir
              ? <Dividir partes={partes} contas={contas} onMudar={setPartes} desligado={ocupado} />
              : <Formas nome="forma-sem-internet" legenda="Forma de pagamento" escondida valor={forma} onMudar={setForma} desligado={ocupado} />}
            <button type="button" className="btn btn-ghost btn-sm min-h-11" aria-pressed={dividir} disabled={ocupado} onClick={() => setDividir(!dividir)}>
              {dividir ? "Pagar de uma só forma" : "Dividir o pagamento"}
            </button>
          </section>

          <section className="card space-y-3 p-4" aria-label="Total a pagar">
            <dl className="space-y-1.5">
              <div className="flex justify-between gap-3 text-sm text-muted">
                <dt>{escolhidas.length === 1 ? "1 serviço" : `${escolhidas.length} serviços`}</dt>
                <dd className="whitespace-nowrap">{kz(servicos)}</dd>
              </div>
              {doSeguro > 0 && (
                <div className="flex justify-between gap-3 text-sm text-muted">
                  <dt>Menos a parte do seguro</dt>
                  <dd className="whitespace-nowrap">{kz(doSeguro / 100)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3 pt-1">
                <dt className="text-sm font-semibold">A pagar agora</dt>
                <dd className="font-display text-3xl font-extrabold whitespace-nowrap">{kz(aPagar / 100)}</dd>
              </div>
            </dl>
            <Erro>{erro}</Erro>
            {falta && <p className="text-sm font-medium text-muted">{falta}</p>}
            <button type="button" className="btn btn-primary min-h-14 w-full text-base" disabled={ocupado || !pronto} onClick={emitir}>
              {ocupado ? "A emitir…" : `Receber ${kz(aPagar / 100)}`}
            </button>
            <p className="text-center text-xs text-muted">Sem internet, a Factura-Recibo sai neste aparelho com a menção «{MENCAO.replace(/\.$/, "")}» e segue para o BOSS e para a AGT quando a ligação voltar.</p>
          </section>
        </div>
      </div>

      <Folha aberta={aMudarCliente} titulo="Cliente da factura" onFechar={() => setAMudarCliente(false)}>
        <ClienteSemInternet
          nomePessoa={conta.pessoa.nome}
          consumidor={conta.consumidor}
          onEscolher={(c) => {
            setCliente(c);
            setAMudarCliente(false);
          }}
        />
      </Folha>
    </div>
  );
}

/** O cliente sem internet: um dos guardados neste aparelho, Consumidor final, ou nome e NIF escritos aqui. */
function ClienteSemInternet({ nomePessoa, consumidor, onEscolher }: { nomePessoa: string; consumidor: Cliente | null; onEscolher: (c: ClienteDaFactura | null) => void }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Cliente[]>([]);
  const [nome, setNome] = useState(nomePessoa);
  const [nif, setNif] = useState("");
  const [daPessoa, setDaPessoa] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => void procurarClientesGuardados(texto).then((l) => vivo && setLista(l)), 200);
    return () => { vivo = false; clearTimeout(t); };
  }, [texto]);

  return (
    <div className="space-y-5">
      <section className="space-y-2" aria-labelledby="csc-procurar">
        <label id="csc-procurar" className="field-label" htmlFor="csc-texto">Procurar nos clientes guardados neste aparelho</label>
        <input id="csc-texto" className="field" autoComplete="off" placeholder="Nome ou NIF" value={texto} onChange={(e) => setTexto(e.target.value)} />
        {texto.trim().length >= 2 && lista.length === 0 && <p className="text-sm text-muted">Nenhum cliente guardado com esse nome ou NIF. Pode escrevê-lo em baixo.</p>}
        {lista.length > 0 && (
          <ul className="divide-y divide-divider rounded-xl border border-line">
            {lista.map((c) => (
              <li key={c.id}>
                <button type="button" className="flex min-h-12 w-full flex-col items-start px-3.5 py-2 text-left" onClick={() => onEscolher({ id: c.id, nome: c.nome, nif: c.nif })}>
                  <span className="text-[15px] font-semibold break-words">{c.nome}</span>
                  {nifDe(c) && <span className="text-sm text-muted">NIF {nifDe(c)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 border-t border-divider pt-4" aria-labelledby="csc-novo">
        <h3 id="csc-novo" className="text-[15px] font-bold">Nome e NIF</h3>
        <div>
          <label className="field-label" htmlFor="csc-nome">Nome</label>
          <input id="csc-nome" className="field" autoComplete="off" value={nome} onChange={(e) => { setNome(e.target.value); setErro(null); }} />
        </div>
        <div>
          <label className="field-label" htmlFor="csc-nif">NIF</label>
          <input id="csc-nif" className="field" autoComplete="off" inputMode="text" value={nif} onChange={(e) => { setNif(e.target.value); setErro(null); }} />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-accent" checked={daPessoa} onChange={(e) => setDaPessoa(e.target.checked)} />
          É o NIF de {nomePessoa} (fica guardado para as próximas facturas)
        </label>
        <Erro>{erro}</Erro>
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => {
            const n = nome.trim().replace(/\s+/g, " ");
            const x = soNif(nif);
            const problema = problemaDoNome(n) ?? problemaDoNif(x);
            if (problema) return setErro(problema);
            onEscolher({ id: null, nome: n, nif: x, pessoa: daPessoa });
          }}
        >
          Usar este cliente
        </button>
        <p className="text-xs text-muted">Ao voltar a ligação, o BOSS procura o cliente por este NIF ou cria-o.</p>
      </section>

      {consumidor && (
        <button type="button" className="btn btn-ghost w-full" onClick={() => onEscolher({ ...consumidor })}>Consumidor final</button>
      )}
    </div>
  );
}

/** Depois de emitir sem internet: o número, a menção de contingência e o talão. */
function EmitidaSemInternet({ eu, feita, largura }: { eu: Eu; feita: Emitida; largura: 58 | 80 }) {
  const { registo, dados } = feita;
  return (
    <div className="mx-auto max-w-md">
      <div className="card p-6">
        <div className="text-center" role="status">
          <CheckCircle2 size={40} className="mx-auto text-success" aria-hidden />
          <h1 className="h-title mt-3">Recebido sem internet</h1>
          <p className="mt-1 text-[15px] text-muted">{dados.pessoa.nome} · Processo n.º {dados.pessoa.processo}</p>
        </div>
        <p className="mt-4 rounded-xl bg-divider px-4 py-3 text-center">
          <span className="block text-xs font-semibold text-muted">Factura-Recibo</span>
          <span className="block font-mono text-sm">{registo.full_number}</span>
          <span className="mt-1 block text-xs text-muted">{MENCAO}</span>
        </p>
        <dl className="mt-4 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[15px] font-semibold">A pessoa pagou</dt>
            <dd className="font-display text-2xl font-extrabold whitespace-nowrap">{kz(registo.total)}</dd>
          </div>
          {dados.cheio - registo.total > 0.004 && (
            <div className="flex items-baseline justify-between gap-3 text-[15px]">
              <dt>Fica para o seguro</dt>
              <dd className="font-semibold whitespace-nowrap">{kz(Math.round((dados.cheio - registo.total) * 100) / 100)}</dd>
            </div>
          )}
        </dl>
        {dados.pagamentos.length > 1 && (
          <ul className="mt-3 divide-y divide-divider rounded-xl border border-line px-4">
            {dados.pagamentos.map((g, i) => (
              <li key={i} className="flex justify-between gap-3 py-2.5 text-[15px]"><span>{FORMA[g.forma]}</span><span className="shrink-0 font-semibold">{kz(g.valor)}</span></li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-muted">A factura está guardada neste aparelho e segue para o BOSS e para a AGT quando a ligação voltar. Não saia da conta antes disso.</p>
        <div className="mt-5 space-y-2">
          <BotaoImprimir eu={eu} f={registo} d={dados} largura={largura} />
          <Link href="/caixa" className="btn btn-ghost w-full">Voltar à caixa</Link>
        </div>
      </div>
    </div>
  );
}
