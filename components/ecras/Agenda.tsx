"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { MessageCircle, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useLigacao } from "@/lib/sem-rede/react";
import { agendaComCopia } from "@/lib/semRede";
import { useAgora, useAoVivo, useDados } from "@/lib/aoVivo";
import { diaLongo, ha, hoje, somarDias } from "@/lib/formato";
import type { Agenda as AgendaT, Eu, Marcacao, Profissional } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga, Moldura } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { AvisoCopia } from "@/components/FaixaSemRede";
import { EtiquetaEstado, EtiquetaPagamento, EtiquetaPrioridade, Senha } from "@/components/Etiquetas";
import { diaRelativo, diaValido, EscolherDia, useDadosPorChave } from "@/components/agenda/comum";
import { Detalhe } from "@/components/agenda/Detalhe";
import { Lembretes, porLembrar } from "@/components/agenda/Lembretes";
import { Marcar } from "@/components/agenda/Marcar";

const JA_CHEGOU: Marcacao["estado"][] = ["chegou", "em_triagem", "espera", "em_atendimento", "concluida"];
const NA_ESPERA: Marcacao["estado"][] = ["chegou", "em_triagem", "espera"];

/** O endereço da agenda de um dia (hoje não leva o dia). */
const enderecoDoDia = (dia: string) => (dia === hoje() ? "/agenda" : `/agenda?dia=${dia}`);

function Cartao({ m, agora, eHoje, mostrarProfissional, coluna, onAbrir }: {
  m: Marcacao;
  agora: number;
  eHoje: boolean;
  mostrarProfissional: boolean;
  /** No computador, com «Todos»: a coluna do profissional (a contar de 1). */
  coluna?: number;
  onAbrir: () => void;
}) {
  const onde = [m.sala, m.equipamento].filter(Boolean).join(" · ");
  const espera = NA_ESPERA.includes(m.estado) && m.chegou_em && eHoje ? ha(m.chegou_em, agora) : "";
  const origem = (m.estado === "marcada" || m.estado === "confirmada") && m.origem !== "recepcao" ? (m.origem === "online" ? "Marcou pela página de marcações" : "Marcou pelo WhatsApp") : "";
  const apagada = m.estado === "faltou";
  return (
    <li style={coluna ? { gridColumnStart: coluna } : undefined}>
      <button type="button" onClick={onAbrir} className={`card flex w-full items-start gap-3 p-3.5 text-left transition hover:border-muted active:scale-[0.99] ${apagada ? "opacity-70" : ""}`}>
        <span className="w-16 shrink-0 whitespace-nowrap">
          <span className="block font-display text-base leading-tight font-bold">{m.inicio}</span>
          <span className="block text-xs text-muted">até {m.fim}</span>
        </span>
        <span className={`min-w-0 flex-1 sm:flex sm:items-center sm:gap-4 ${coluna ? "lg:block" : ""}`}>
          <span className="block min-w-0 sm:flex-1">
            <span className="block truncate text-[15px] font-semibold">{m.pessoa.nome}</span>
            <span className="block text-sm text-muted">{m.servico.nome}</span>
            {(mostrarProfissional || onde) && (
              <span className="block text-xs text-muted">
                {/* Em colunas, o nome do profissional está no cimo da coluna. */}
                {mostrarProfissional && <span className={coluna ? "lg:hidden" : ""}>{m.profissional.nome}{onde ? " · " : ""}</span>}
                {onde}
              </span>
            )}
            {espera && <span className="block text-xs font-semibold text-accent-text">{espera === "agora" ? "Chegou agora mesmo" : `Chegou há ${espera}`}</span>}
            {origem && <span className="block text-xs text-muted">{origem}</span>}
          </span>
          <span className={`mt-2 flex flex-wrap gap-1.5 sm:mt-0 sm:max-w-64 sm:justify-end ${coluna ? "lg:mt-2 lg:max-w-none lg:justify-start" : ""}`}>
            <EtiquetaEstado estado={m.estado} />
            <EtiquetaPrioridade prioridade={m.prioridade} />
            <EtiquetaPagamento pagamento={m.pagamento} />
          </span>
        </span>
        <Senha numero={m.senha} />
      </button>
    </li>
  );
}

function Resumo({ marcacoes }: { marcacoes: Marcacao[] }) {
  const itens = [
    { rotulo: marcacoes.length === 1 ? "Marcação" : "Marcações", valor: marcacoes.length },
    { rotulo: "Já chegaram", valor: marcacoes.filter((m) => JA_CHEGOU.includes(m.estado)).length },
    { rotulo: "Por confirmar", valor: marcacoes.filter((m) => m.estado === "marcada").length },
  ];
  return (
    <dl className="grid grid-cols-3 gap-2 lg:max-w-xl" aria-label="Resumo do dia">
      {itens.map((i) => (
        <div key={i.rotulo} className="card flex flex-col-reverse px-3 py-2.5">
          <dt className="text-xs text-muted">{i.rotulo}</dt>
          <dd className="font-display text-xl leading-tight font-bold">{i.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Agenda({ eu }: { eu: Eu }) {
  const params = useSearchParams();
  const agora = useAgora();
  const hj = hoje();
  const diaPedido = params.get("dia");
  const dia = diaValido(diaPedido) ? diaPedido : hj;

  const guiche = eu.papel === "gerente" || eu.papel === "recepcao";
  const soAMinha = eu.papel === "profissional";
  const podeMarcar = guiche || soAMinha;
  const suspenso = eu.modulo === "suspenso";

  const [prof, setProf] = useState<string | null>(null);
  const [aberta, setAberta] = useState<Marcacao | null>(null);
  // O fluxo de marcar abre sozinho quando o endereço traz a pessoa (o retorno, a partir de outro ecrã).
  const [aMarcar, setAMarcar] = useState<{ pessoa: string | null; dia: string | null } | null>(() => {
    const pessoa = params.get("pessoa");
    return pessoa && /^[0-9a-f-]{36}$/i.test(pessoa) && podeMarcar && !suspenso ? { pessoa, dia: null } : null;
  });
  const [feita, setFeita] = useState<string | null>(null);

  const profissionais = useDados<Profissional[]>(() => (soAMinha ? Promise.resolve([]) : api.profissionais()));
  const chave = `${dia}|${prof ?? ""}`;
  // Sem internet, a agenda de hoje vem da cópia guardada neste aparelho (sem telefones nem notas).
  const carga = useDadosPorChave(chave, () => agendaComCopia(dia, prof));
  const { erro, recarregar } = carga;
  const dados = carga.dados?.dados ?? null;
  const copiaEm = carga.dados?.copiaEm ?? null;
  const anterior = carga.anterior ? { chave: carga.anterior.chave, dados: carga.anterior.dados.dados } : null;
  const ligado = useLigacao();
  // Os lembretes (só a recepção e quem gere): por omissão os de amanhã; o botão mostra quantos faltam.
  const [aLembrar, setALembrar] = useState(false);
  const [diaLembretes, setDiaLembretes] = useState(() => somarDias(hj, 1));
  const lembretes = useDados(() => (guiche ? api.lembretes(diaLembretes) : Promise.resolve(null)), `${guiche}|${diaLembretes}`);
  const recarregarLembretes = lembretes.recarregar;
  const actualizar = useCallback(async () => {
    await Promise.all([recarregar(), recarregarLembretes()]);
  }, [recarregar, recarregarLembretes]);
  useAoVivo(eu.company_id, actualizar);
  const faltaLembrar = porLembrar(lembretes.dados && lembretes.dados.dia === somarDias(hj, 1) ? lembretes.dados : null);

  // Ao escolher um profissional, o dia inteiro que já cá está serve enquanto a resposta não chega.
  const agenda: AgendaT | null = dados
    ?? (prof && anterior?.chave === `${dia}|` ? { dia, marcacoes: anterior.dados.marcacoes.filter((m) => m.profissional.user_id === prof) } : null);
  const marcacoes = agenda?.marcacoes ?? [];
  // A folha mostra sempre a versão mais recente da marcação aberta.
  const emFolha = aberta ? marcacoes.find((m) => m.id === aberta.id) ?? aberta : null;

  const lista = profissionais.dados ?? [];
  const filtrado = prof ? lista.find((p) => p.user_id === prof) : undefined;
  // No computador, com «Todos», cada profissional com marcações nesse dia tem a sua coluna (de duas a quatro).
  const colunas = !soAMinha && !prof ? lista.filter((p) => marcacoes.some((m) => m.profissional.user_id === p.user_id)) : [];
  const emColunas = colunas.length >= 2 && colunas.length <= 4 && marcacoes.every((m) => colunas.some((p) => p.user_id === m.profissional.user_id));
  const relativo = diaRelativo(dia);

  function irPara(d: string) {
    setFeita(null);
    window.history.replaceState(null, "", enderecoDoDia(d));
  }

  function fecharMarcar() {
    // O diálogo volta a avisar quando fecha: se já está fechado, não há nada a fazer (nem endereço a repor).
    if (!aMarcar) return;
    setAMarcar(null);
    if (params.get("pessoa")) window.history.replaceState(null, "", enderecoDoDia(dia));
  }

  function marcada(m: Marcacao) {
    setAMarcar(null);
    if (prof && prof !== m.profissional.user_id) setProf(null);
    setFeita(`Marcação feita: ${m.pessoa.nome}, ${diaLongo(m.dia)}, às ${m.inicio}, com ${m.profissional.nome}.`);
    window.history.replaceState(null, "", enderecoDoDia(m.dia));
    void recarregar();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">{soAMinha ? "A minha agenda" : "Agenda"}{relativo ? ` · ${relativo}` : ""}</p>
          <h1 className="h-title">{diaLongo(dia)}</h1>
        </div>
        {(podeMarcar || guiche) && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {guiche && (
              <button type="button" className="btn btn-ghost flex-1 whitespace-nowrap sm:flex-none" aria-haspopup="dialog" disabled={!ligado} onClick={() => setALembrar(true)}>
                <MessageCircle size={18} aria-hidden />
                Lembretes
                {faltaLembrar > 0 && <span className="pill bg-accent-soft text-accent-text"><span className="sr-only">Falta lembrar </span>{faltaLembrar}</span>}
              </button>
            )}
            {podeMarcar && (
              <button type="button" className="btn btn-primary flex-1 whitespace-nowrap sm:flex-none" disabled={suspenso || !ligado} onClick={() => setAMarcar({ pessoa: null, dia: null })}>
                <Plus size={18} aria-hidden />
                Marcar
              </button>
            )}
          </div>
        )}
      </div>

      <EscolherDia dia={dia} onDia={irPara} comHoje rotulo="Escolher o dia" />

      {!soAMinha && lista.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Filtrar por profissional">
          <button type="button" aria-pressed={!prof} onClick={() => setProf(null)} className={`tab min-h-11 ${!prof ? "tab-on" : ""}`}>Todos</button>
          {lista.map((p) => (
            <button key={p.user_id} type="button" aria-pressed={prof === p.user_id} onClick={() => setProf(p.user_id)} className={`tab min-h-11 ${prof === p.user_id ? "tab-on" : ""}`}>
              {p.nome}
            </button>
          ))}
        </div>
      )}

      {feita && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success" role="status">{feita}</p>}

      {!agenda ? (
        erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />
      ) : (
        <>
          {erro && <Erro>{erro}</Erro>}
          <AvisoCopia em={copiaEm} />
          {marcacoes.length > 0 && <Resumo marcacoes={marcacoes} />}
          {marcacoes.length === 0 ? (
            <div className="card p-6 text-center">
              <h2 className="font-display text-base font-bold">
                {soAMinha ? "Não tem marcações neste dia" : filtrado ? `Sem marcações para ${filtrado.nome} neste dia` : "Sem marcações neste dia"}
              </h2>
              <p className="mt-1.5 text-[15px] text-muted">
                {dia < hj ? "Neste dia não houve marcações."
                  : !podeMarcar ? "As marcações feitas pela recepção aparecem aqui."
                  : suspenso ? "Com o plano terminado não se fazem marcações novas."
                  : soAMinha ? "Pode marcar o retorno de uma pessoa que já é sua em «Marcar»."
                  : "Toque em «Marcar» para escolher a pessoa, o serviço e a hora."}
              </p>
            </div>
          ) : (
            <ul
              className={`space-y-2.5 ${emColunas ? "lg:grid lg:grid-flow-row-dense lg:items-start lg:gap-x-4 lg:gap-y-2.5 lg:space-y-0" : "lg:max-w-4xl"}`}
              style={emColunas ? { gridTemplateColumns: `repeat(${colunas.length}, minmax(0, 1fr))` } : undefined}
              aria-label={`Marcações de ${diaLongo(dia)}`}
            >
              {emColunas && colunas.map((p, i) => (
                <li key={p.user_id} aria-hidden className="hidden text-xs font-bold tracking-wider text-muted uppercase lg:block" style={{ gridColumnStart: i + 1, gridRowStart: 1 }}>
                  {p.nome} · {marcacoes.filter((m) => m.profissional.user_id === p.user_id).length}
                </li>
              ))}
              {marcacoes.map((m) => (
                <Cartao
                  key={m.id}
                  m={m}
                  agora={agora}
                  eHoje={dia === hj}
                  mostrarProfissional={!soAMinha}
                  coluna={emColunas ? colunas.findIndex((p) => p.user_id === m.profissional.user_id) + 1 : undefined}
                  onAbrir={() => setAberta(m)}
                />
              ))}
            </ul>
          )}
        </>
      )}

      <Folha aberta={!!emFolha} titulo={emFolha?.pessoa.nome ?? ""} onFechar={() => setAberta(null)}>
        {emFolha && (
          <Detalhe
            key={emFolha.id}
            eu={eu}
            m={emFolha}
            agora={agora}
            recarregar={recarregar}
            onMudou={setAberta}
            onFechar={() => setAberta(null)}
            onMarcarRetorno={(pessoa, d) => {
              setAberta(null);
              setAMarcar({ pessoa, dia: d });
            }}
          />
        )}
      </Folha>

      <Folha aberta={aLembrar} titulo="Lembretes" onFechar={() => setALembrar(false)}>
        {aLembrar && <Lembretes hoje={hj} dia={diaLembretes} onDia={setDiaLembretes} dados={lembretes.dados} erro={lembretes.erro} recarregar={actualizar} />}
      </Folha>

      <Folha aberta={!!aMarcar} titulo="Marcar" onFechar={fecharMarcar}>
        {aMarcar && <Marcar eu={eu} pessoaInicial={aMarcar.pessoa} diaInicial={aMarcar.dia ?? dia} profissionais={lista} onFeita={marcada} />}
      </Folha>
    </div>
  );
}

export function PaginaAgenda() {
  return <Moldura papeis={["gerente", "recepcao", "enfermagem", "profissional"]}>{(eu) => <Agenda eu={eu} />}</Moldura>;
}
