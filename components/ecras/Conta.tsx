"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, CalendarPlus, ShieldCheck } from "lucide-react";
import { api, enviarParaAgt, mensagem } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { ESTADO, diaCurto, hoje, kz } from "@/lib/formato";
import { centimos, escreverCobertura, lerCobertura, parteDaPessoa, parteNova, repartir, type Parte } from "@/lib/partes";
import type { Cliente, Eu, Forma, LinhaConta, PacotePessoa, Recibo } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { Dividir } from "@/components/conta/Dividir";
import { EscolherCliente, nifDe } from "@/components/conta/EscolherCliente";
import { Formas } from "@/components/conta/Formas";
import { PacotesAVenda, PacotesDaPessoa } from "@/components/conta/Pacotes";
import { Recebido, daquiA } from "@/components/conta/Recebido";
import { SemCobranca } from "@/components/conta/SemCobranca";
import { ContaSemInternet } from "@/components/conta/SemInternet";

/** A mensagem de `mensagem()` quando a falha é de rede: aí não se sabe se a base chegou a registar. */
const SEM_LIGACAO = mensagem(null);

const opcao = (escolhida: boolean) =>
  `flex min-h-12 items-center justify-center rounded-xl border px-2 text-center text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${escolhida ? "border-strong bg-strong text-on-strong" : "border-line bg-surface"}`;

interface Feito {
  recibo: Recibo;
  /** Os pacotes que nasceram neste pagamento. */
  comprados: PacotePessoa[];
  retorno: number | null;
  /** Serviços que ficaram por pagar (a pessoa pagou só alguns). */
  ficam: number;
}

function ContaDaPessoa({ eu, pessoa }: { eu: Eu; pessoa: string }) {
  const largura = eu.casa?.largura_talao ?? 80;
  const { dados: conta, erro: erroDeCarga, recarregar } = useDados(() => api.conta(pessoa), pessoa);
  const [dia] = useState(hoje);
  /** As linhas que NÃO se pagam agora (por omissão pagam-se todas). */
  const [fora, setFora] = useState<string[]>([]);
  /** Os pacotes juntos à conta: quantos de cada. */
  const [juntos, setJuntos] = useState<Record<string, number>>({});
  const [quem, setQuem] = useState<"pessoa" | "seguro" | null>(null);
  const [coberturaTexto, setCoberturaTexto] = useState<string | null>(null);
  const [outroCliente, setOutroCliente] = useState<Cliente | null>(null);
  const [aMudarCliente, setAMudarCliente] = useState(false);
  const [forma, setForma] = useState<Forma | null>(null);
  const [dividir, setDividir] = useState(false);
  const [partes, setPartes] = useState<Parte[]>([parteNova(), parteNova()]);
  const [aDispensar, setADispensar] = useState<LinhaConta | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<Feito | null>(null);
  // Receber duas vezes seria grave: o trinco fecha logo ao primeiro toque, antes de o ecrã se redesenhar.
  const trinco = useRef(false);

  // --- o que se paga
  const linhas = conta?.linhas ?? [];
  const escolhidas = linhas.filter((l) => !fora.includes(l.marcacao_id));
  const bloqueioPacotes = eu.modulo === "suspenso" ? "O plano da empresa já não inclui o BOSS Saúde: não se vendem pacotes novos. Pode receber o que já foi atendido." : null;
  const aVenda = conta?.a_venda ?? [];
  const totalJuntos = bloqueioPacotes ? 0 : aVenda.reduce((t, p) => t + (juntos[p.id] ?? 0), 0);
  const semNada = linhas.length === 0 && (aVenda.length === 0 || bloqueioPacotes !== null);
  const nada = escolhidas.length === 0 && totalJuntos === 0;

  // --- quem paga (o seguro só cobre os serviços, nunca os pacotes)
  const seguro = linhas.length > 0 ? (conta?.seguro ?? null) : null;
  const comSeguro = seguro !== null && (quem === null ? seguro.cobertura > 0 : quem === "seguro");
  const coberturaEscrita = coberturaTexto ?? (seguro ? escreverCobertura(seguro.cobertura) : "");
  const cobertura = comSeguro ? lerCobertura(coberturaEscrita) : 0;
  const cob = cobertura ?? 0;

  // --- as contas, em cêntimos. O ecrã faz a conta logo, para não haver espera; o que vale é o total da base
  // (`conta_calcular`, a mesma conta de `pagar`, ao cêntimo), que chega a seguir e fica no lugar dela.
  const servicos = escolhidas.reduce((t, l) => t + centimos(l.preco), 0);
  const pacotes = bloqueioPacotes ? 0 : aVenda.reduce((t, p) => t + (juntos[p.id] ?? 0) * centimos(p.preco), 0);
  const idsPacotes = bloqueioPacotes ? [] : aVenda.flatMap((p) => Array<string>(juntos[p.id] ?? 0).fill(p.id));
  const coberturaPedida = comSeguro && escolhidas.length > 0 && cob > 0 ? cob : null;
  const pedido = nada || cobertura === null || !conta || feito ? "" : JSON.stringify([escolhidas.map((l) => l.marcacao_id), idsPacotes, coberturaPedida]);
  const { dados: calculo, erro: erroDoCalculo } = useDados(
    async () => (pedido ? { pedido, ...(await api.contaCalcular(pessoa, { marcacoes: escolhidas.map((l) => l.marcacao_id), pacotes: idsPacotes, cobertura: coberturaPedida })) } : null),
    pedido,
  );
  const daBase = calculo && calculo.pedido === pedido ? calculo : null;
  // Sem resposta da base (falha de rede), vale a conta do ecrã: `pagar` volta a conferir tudo.
  const aConferir = pedido !== "" && daBase === null && !erroDoCalculo;
  const daPessoaAqui = escolhidas.reduce((t, l) => t + parteDaPessoa(centimos(l.preco), cob), 0);
  const aPagar = daBase ? centimos(daBase.pago) : daPessoaAqui + pacotes;
  const doSeguro = daBase ? centimos(daBase.seguro) : servicos - daPessoaAqui;
  const semValor = !nada && aPagar === 0;


  if (!conta) {
    if (!erroDeCarga) return <Carregar />;
    // Sem internet, a recepção recebe da cópia do dia e a Factura-Recibo sai neste aparelho (lib/contingencia.ts).
    if (erroDeCarga === SEM_LIGACAO && (eu.papel === "recepcao" || eu.papel === "gerente")) return <ContaSemInternet eu={eu} pessoa={pessoa} />;
    return (
      <div className="mx-auto max-w-md space-y-3">
        <ErroDeCarga erro={erroDeCarga} onTentar={() => void recarregar()} />
        <Link href="/caixa" className="btn btn-ghost w-full">Voltar à caixa</Link>
      </div>
    );
  }

  if (feito) {
    return (
      <Recebido
        pessoa={conta.pessoa}
        recibo={feito.recibo}
        comprados={feito.comprados}
        retorno={feito.retorno}
        ficam={feito.ficam}
        largura={largura}
        onContinuar={() => {
          setFeito(null);
          setFora([]);
          setJuntos({});
          setForma(null);
          setDividir(false);
          setPartes([parteNova(), parteNova()]);
          setErro(null);
          window.scrollTo(0, 0);
          void recarregar();
        }}
      />
    );
  }

  // --- cliente e forma de pagamento
  const cliente = outroCliente ?? conta.cliente;
  const contas = repartir(aPagar, partes);
  const pagamentoPronto = semValor || (dividir ? contas.problema === null && partes.every((p) => p.forma) : forma !== null);
  const pronto = !nada && cobertura !== null && !aConferir && pagamentoPronto && (semValor || cliente !== null);
  const falta =
    nada ? "Escolha pelo menos um serviço ou um pacote."
    : cobertura === null ? "Diga quanto cobre o seguro, de 0 a 100%."
    : !pagamentoPronto && !dividir ? "Indique como foi pago."
    : null;

  const retornos = conta.linhas.filter((l) => l.retorno_dias !== null);

  async function receber() {
    if (trinco.current || !conta || !pronto) return;
    trinco.current = true;
    setOcupado(true);
    setErro(null);
    const antes = new Set(conta.pacotes.map((p) => p.id));
    try {
      const recibo = await api.pagar(pessoa, {
        forma: semValor || dividir ? null : forma,
        partes: !semValor && dividir ? partes.map((p, i) => ({ forma: p.forma!, valor: contas.valores[i]! / 100 })) : null,
        marcacoes: escolhidas.map((l) => l.marcacao_id),
        pacotes: idsPacotes.length > 0 ? idsPacotes : null,
        cliente: outroCliente?.id ?? null,
        cobertura: coberturaPedida,
      });
      // A Factura-Recibo segue para a AGT em segundo plano; receber não espera por ela.
      enviarParaAgt(recibo.invoice_id);
      setFeito({
        recibo,
        comprados: recibo.pacotes.filter((p) => !antes.has(p.id)),
        retorno: retornos.length > 0 ? Math.min(...retornos.map((l) => l.retorno_dias!)) : null,
        ficam: conta.linhas.length - escolhidas.length,
      });
      // O botão está no fim de um ecrã comprido: o resultado vê-se a partir do cimo.
      window.scrollTo(0, 0);
      void recarregar();
    } catch (err) {
      const m = mensagem(err);
      setErro(m === SEM_LIGACAO ? `${m} Antes de receber de novo, confirme em «Recebido hoje», na caixa, se este pagamento já ficou registado.` : m);
      // A conta pode ter mudado noutro aparelho: volta a lê-la.
      void recarregar();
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

      {semNada && (
        <div className="card p-5">
          <p className="text-[15px]">Esta pessoa não tem nada por pagar.</p>
          <Link href="/caixa" className="btn btn-ghost btn-sm mt-3 min-h-11">Ir para a caixa</Link>
        </div>
      )}
      {erroDeCarga && <Erro>{erroDeCarga}</Erro>}

      <div className={semNada ? "space-y-4 lg:max-w-2xl" : "grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start"}>
        <div className="min-w-0 space-y-4">
          {conta.linhas.length > 0 && (
            <section className="card p-4" aria-labelledby="ct-linhas">
              <h2 id="ct-linhas" className="text-[15px] font-bold">Por pagar</h2>
              <ul className="mt-1 divide-y divide-divider">
                {conta.linhas.map((l) => (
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
                        <span className="block text-sm text-muted">
                          {l.dia !== dia ? `${diaCurto(l.dia)}, ` : ""}{l.hora} · {l.profissional}{l.isento ? " · isento de IVA" : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-[15px] font-semibold whitespace-nowrap">{kz(l.preco)}</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-x-3 pl-9">
                      {l.estado !== "concluida" && <span className="pill">{ESTADO[l.estado]}</span>}
                      {eu.papel === "gerente" && (
                        <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50" disabled={ocupado} onClick={() => setADispensar(l)}>
                          Sem cobrança
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex items-baseline justify-between gap-3 border-t border-divider pt-3">
                <span className="text-sm font-semibold">{escolhidas.length === conta.linhas.length ? "Total" : `Escolhido: ${escolhidas.length} de ${conta.linhas.length}`}</span>
                <span className="font-display text-2xl font-extrabold whitespace-nowrap">{kz(servicos / 100)}</span>
              </div>
            </section>
          )}
          {conta.linhas.length === 0 && !semNada && <p className="card p-4 text-[15px] text-muted">Não há serviços por pagar. Pode vender um pacote.</p>}

          {retornos.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-success-soft px-4 py-1.5">
              <ul className="py-1.5 text-sm font-semibold text-success">
                {retornos.map((l) => (
                  <li key={l.marcacao_id}>Retorno pedido: {daquiA(l.retorno_dias!)}{retornos.length > 1 ? ` (${l.servico})` : ""}</li>
                ))}
              </ul>
              <Link href={`/agenda?pessoa=${pessoa}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-success underline underline-offset-4">
                <CalendarPlus size={16} aria-hidden />
                Marcar o retorno
              </Link>
            </div>
          )}

          {conta.de_pacote.length > 0 && (
            <section className="card p-4" aria-labelledby="ct-pacote">
              <h2 id="ct-pacote" className="text-[15px] font-bold">Sai do pacote</h2>
              <p className="mt-1 text-sm text-muted">Sessões de hoje que não se cobram: descontam-se do pacote quando ficam feitas.</p>
              <ul className="mt-1 divide-y divide-divider">
                {conta.de_pacote.map((s) => (
                  <li key={s.marcacao_id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 text-[15px] break-words"><span className="text-muted">{s.hora} ·</span> {s.servico}</span>
                    <span className={`pill ${s.feita ? "bg-success-soft text-success" : ""}`}>{s.feita ? "feita" : "por fazer"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <PacotesDaPessoa pacotes={conta.pacotes} />
          <PacotesAVenda pacotes={aVenda} juntos={juntos} onMudar={setJuntos} bloqueio={bloqueioPacotes} desligado={ocupado} />
        </div>

        {!semNada && (
          <div className="min-w-0 space-y-4">
            {seguro && (
              <section className="card space-y-3 p-4" aria-labelledby="ct-quem">
                <h2 id="ct-quem" className="text-[15px] font-bold">Quem paga</h2>
                <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="ct-quem">
                  <button type="button" className={opcao(!comSeguro)} aria-pressed={!comSeguro} disabled={ocupado} onClick={() => setQuem("pessoa")}>Só a pessoa</button>
                  <button type="button" className={opcao(comSeguro)} aria-pressed={comSeguro} disabled={ocupado} onClick={() => setQuem("seguro")}>A pessoa e o seguro</button>
                </div>
                {comSeguro && (
                  <>
                    <p className="flex items-start gap-2 text-sm text-muted">
                      <ShieldCheck size={18} className="mt-0.5 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words"><strong className="text-ink">{seguro.nome}</strong> · {seguro.numero ? <>cartão n.º <span className="whitespace-nowrap">{seguro.numero}</span></> : "sem número de cartão registado"}</span>
                    </p>
                    <div className="flex items-center gap-2">
                      <label className="text-sm font-semibold" htmlFor="ct-cobertura">O seguro cobre</label>
                      <input
                        id="ct-cobertura"
                        className="field min-h-11 w-20 py-1.5 text-right"
                        inputMode="decimal"
                        autoComplete="off"
                        disabled={ocupado}
                        value={coberturaEscrita}
                        onChange={(e) => setCoberturaTexto(e.target.value)}
                        aria-invalid={cobertura === null}
                      />
                      <span className="text-sm font-semibold" aria-hidden>%</span>
                    </div>
                    <div>
                      {cobertura === null ? (
                        <Erro>Escreva uma percentagem de 0 a 100.</Erro>
                      ) : escolhidas.length === 0 ? (
                        <p className="text-sm text-muted">Escolha pelo menos um serviço: o seguro não cobre os pacotes.</p>
                      ) : (
                        <dl className="space-y-2.5 rounded-xl bg-divider p-3">
                          <div className="flex items-start justify-between gap-3">
                            <dt className="min-w-0">
                              <span className="block text-sm font-semibold">Seguro · cobre {escreverCobertura(cob)}%</span>
                              <span className="block text-xs text-muted">Fica por cobrar, segue na factura do mês</span>
                            </dt>
                            <dd className="shrink-0 text-[15px] font-bold whitespace-nowrap">{kz(doSeguro / 100)}</dd>
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <dt className="min-w-0">
                              <span className="block text-sm font-semibold">A pessoa paga agora</span>
                              <span className="block text-xs text-muted">{escreverCobertura(Math.round((100 - cob) * 100) / 100)}% dos serviços{pacotes > 0 ? ", e os pacotes por inteiro" : ""}</span>
                            </dt>
                            <dd className="shrink-0 text-[15px] font-bold whitespace-nowrap">{kz(aPagar / 100)}</dd>
                          </div>
                        </dl>
                      )}
                    </div>
                    {aVenda.length > 0 && <p className="text-xs text-muted">O seguro só cobre os serviços, nunca os pacotes.</p>}
                  </>
                )}
              </section>
            )}

            {semValor ? (
              <p className="rounded-xl bg-accent-soft px-4 py-3 text-[15px] font-semibold text-accent-text">
                {doSeguro > 0 ? "Não sai factura à pessoa: fica tudo por cobrar à seguradora." : "Não sai factura: não há valor a receber."}
              </p>
            ) : (
              <>
                <section className="card p-4" aria-labelledby="ct-cliente">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2 id="ct-cliente" className="text-[15px] font-bold">Cliente da factura</h2>
                      <p className="text-sm break-words text-muted">{cliente ? `${cliente.nome}${nifDe(cliente) ? ` · NIF ${nifDe(cliente)}` : ""}` : "Sem cliente"}</p>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm min-h-11 shrink-0" disabled={ocupado} onClick={() => setAMudarCliente(true)}>Mudar</button>
                  </div>
                  {!cliente && <div className="mt-3"><Erro>A empresa não tem o cliente «Consumidor Final» no BOSS. Escolha um cliente para facturar.</Erro></div>}
                </section>

                <section className="card space-y-3 p-4" aria-labelledby="ct-como">
                  <h2 id="ct-como" className="text-[15px] font-bold">Como paga</h2>
                  {dividir
                    ? <Dividir partes={partes} contas={contas} onMudar={setPartes} desligado={ocupado} />
                    : <Formas nome="forma" legenda="Forma de pagamento" escondida valor={forma} onMudar={setForma} desligado={ocupado} />}
                  <button type="button" className="btn btn-ghost btn-sm min-h-11" aria-pressed={dividir} disabled={ocupado} onClick={() => setDividir(!dividir)}>
                    {dividir ? "Pagar de uma só forma" : "Dividir o pagamento"}
                  </button>
                </section>
              </>
            )}

            <section className="card space-y-3 p-4" aria-label="Total a pagar">
              <dl className="space-y-1.5">
                {escolhidas.length > 0 && (
                  <div className="flex justify-between gap-3 text-sm text-muted">
                    <dt>{escolhidas.length === 1 ? "1 serviço" : `${escolhidas.length} serviços`}</dt>
                    <dd className="whitespace-nowrap">{kz(servicos / 100)}</dd>
                  </div>
                )}
                {doSeguro > 0 && (
                  <div className="flex justify-between gap-3 text-sm text-muted">
                    <dt>Menos a parte do seguro</dt>
                    <dd className="whitespace-nowrap">{kz(doSeguro / 100)}</dd>
                  </div>
                )}
                {totalJuntos > 0 && (
                  <div className="flex justify-between gap-3 text-sm text-muted">
                    <dt>{totalJuntos === 1 ? "1 pacote" : `${totalJuntos} pacotes`}</dt>
                    <dd className="whitespace-nowrap">{kz(pacotes / 100)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-3 pt-1">
                  <dt className="text-sm font-semibold">A pagar agora</dt>
                  <dd className="font-display text-3xl font-extrabold whitespace-nowrap">{kz(aPagar / 100)}</dd>
                </div>
              </dl>
              <Erro>{erro}</Erro>
              {falta && <p className="text-sm font-medium text-muted">{falta}</p>}
              <button type="button" className="btn btn-primary min-h-14 w-full text-base" disabled={ocupado || !pronto} onClick={receber}>
                {ocupado ? "A receber…"
                  : nada ? "Receber"
                  : aConferir ? "A conferir o total…"
                  : semValor ? (doSeguro > 0 ? "Registar (fica tudo para o seguro)" : "Registar sem valor a receber")
                  : `Receber ${kz(aPagar / 100)}`}
              </button>
              {!semValor && <p className="text-center text-xs text-muted">Ao receber, sai a Factura-Recibo certificada do BOSS. O talão imprime-se a seguir.</p>}
            </section>
          </div>
        )}
      </div>

      <Folha aberta={aMudarCliente} titulo="Cliente da factura" onFechar={() => setAMudarCliente(false)}>
        <EscolherCliente
          pessoa={pessoa}
          nome={conta.pessoa.nome}
          onEscolher={(c) => {
            setOutroCliente(c);
            setAMudarCliente(false);
          }}
          onCriado={async () => {
            // A pessoa ficou ligada ao cliente dela: a conta volta a propô-lo por omissão.
            setOutroCliente(null);
            await recarregar();
            setAMudarCliente(false);
          }}
        />
        {outroCliente && conta.cliente && outroCliente.id !== conta.cliente.id && (
          <button
            type="button"
            className="btn btn-ghost mt-5 w-full"
            onClick={() => {
              setOutroCliente(null);
              setAMudarCliente(false);
            }}
          >
            Voltar a {conta.cliente.nome}
          </button>
        )}
      </Folha>

      <Folha aberta={aDispensar !== null} titulo="Sem cobrança" onFechar={() => setADispensar(null)}>
        {aDispensar && (
          <SemCobranca
            linha={aDispensar}
            onCancelar={() => setADispensar(null)}
            onFeito={async () => {
              await recarregar();
              setADispensar(null);
            }}
          />
        )}
      </Folha>
    </div>
  );
}

/** A conta de uma pessoa: o que está por pagar, o seguro, os pacotes e o recebimento (`/conta?p=<pessoa>`). */
export function Conta({ eu }: { eu: Eu }) {
  const pessoa = useSearchParams().get("p") ?? "";
  if (!pessoa) {
    return (
      <div className="card mx-auto max-w-md p-5">
        <p className="text-[15px]">Falta dizer de quem é a conta. Abra-a a partir da caixa.</p>
        <Link href="/caixa" className="btn btn-ghost btn-sm mt-3 min-h-11">Ir para a caixa</Link>
      </div>
    );
  }
  return <ContaDaPessoa key={pessoa} eu={eu} pessoa={pessoa} />;
}

export function PaginaConta() {
  return <Moldura papeis={["recepcao", "gerente"]}>{(eu) => <Conta eu={eu} />}</Moldura>;
}
