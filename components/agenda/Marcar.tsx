"use client";
import { useId, useState } from "react";
import { UserPlus } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { diaLongo, hoje, kz } from "@/lib/formato";
import type { Eu, Marcacao, PessoaResumo, Profissional, Servico } from "@/lib/tipos";
import { Erro, ErroDeCarga } from "@/components/Moldura";
import { CampoProcura, diaRelativo, EscolherDia, linhaDaPessoa, palavras, ProcurarPessoa } from "./comum";
import { FormPessoa } from "./FormPessoa";
import { EscolherHora, type HoraEscolhida } from "./Horas";

/** Uma escolha já feita, com «Mudar» para voltar a esse passo. */
function Escolha({ rotulo, valor, detalhe, desligado, onMudar }: { rotulo: string; valor: string; detalhe?: string; desligado: boolean; onMudar: () => void }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <p className="min-w-0">
        <span className="block text-xs font-bold tracking-wider text-muted uppercase">{rotulo}</span>
        <span className="block text-[15px] font-semibold break-words">{valor}</span>
        {detalhe && <span className="block text-xs text-muted">{detalhe}</span>}
      </p>
      <button type="button" className="btn btn-ghost btn-sm min-h-11 shrink-0" disabled={desligado} onClick={onMudar} aria-label={`Mudar: ${rotulo.toLowerCase()}`}>Mudar</button>
    </li>
  );
}

function EscolherServico({ eu, onEscolher }: { eu: Eu; onEscolher: (s: Servico) => void }) {
  const id = useId();
  const { dados, erro, recarregar } = useDados(() => api.servicos());
  const [filtro, setFiltro] = useState("");

  if (!dados) {
    if (erro) return <ErroDeCarga erro={erro} onTentar={recarregar} />;
    return <p className="py-6 text-center text-sm text-muted" role="status">A carregar os serviços…</p>;
  }
  // Um profissional só marca para si: ficam os serviços que ele faz.
  const meus = eu.papel === "profissional" ? dados.filter((s) => s.profissionais.length === 0 || s.profissionais.includes(eu.user_id)) : dados;
  if (meus.length === 0) {
    return (
      <p className="rounded-xl bg-divider px-4 py-3 text-sm text-muted">
        {eu.papel === "gerente" ? "Ainda não há serviços. Crie-os em Gestão, a partir dos produtos do BOSS." : "Ainda não há serviços para marcar. Peça a quem gere para os criar em Gestão."}
      </p>
    );
  }
  const f = filtro.trim().toLowerCase();
  const visiveis = f ? meus.filter((s) => s.nome.toLowerCase().includes(f) || (s.categoria ?? "").toLowerCase().includes(f)) : meus;
  return (
    <div className="space-y-2">
      {meus.length > 8 && (
        <div>
          <label className="sr-only" htmlFor={id}>Procurar o serviço</label>
          <CampoProcura id={id} valor={filtro} onMudar={setFiltro} placeholder="Procurar o serviço" />
        </div>
      )}
      {visiveis.length === 0 ? (
        <p className="py-2 text-sm text-muted">Nenhum serviço com «{filtro.trim()}».</p>
      ) : (
        <ul className="divide-y divide-divider rounded-xl border border-line px-3.5" aria-label="Serviços">
          {visiveis.map((s) => (
            <li key={s.id}>
              <button type="button" className="flex min-h-12 w-full items-start justify-between gap-3 py-2.5 text-left" onClick={() => onEscolher(s)}>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">{s.nome}</span>
                  <span className="block text-xs text-muted">{s.duracao_min} min{s.categoria ? ` · ${s.categoria}` : ""}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold">{kz(s.preco)}</span>
                  {s.isento && <span className="block text-xs text-muted">isento de IVA</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Marcar em quatro passos: a pessoa, o serviço, o dia e a hora, e a confirmação. A recepção e o gerente marcam
 * para qualquer profissional; um profissional só para si e para pessoas que já são suas (a base confere).
 */
export function Marcar({ eu, pessoaInicial, diaInicial, profissionais, onFeita }: {
  eu: Eu;
  /** Abre já com esta pessoa escolhida (o retorno, a partir do perfil). */
  pessoaInicial: string | null;
  diaInicial: string;
  profissionais: Profissional[];
  onFeita: (m: Marcacao) => void;
}) {
  const id = useId();
  const guiche = eu.papel === "gerente" || eu.papel === "recepcao";
  const soPara = eu.papel === "profissional" ? eu.user_id : null;
  const p = palavras(eu.casa?.tipo);
  const hj = hoje();

  const inicial = useDados(() => (pessoaInicial ? api.pessoa(pessoaInicial) : Promise.resolve(null)), pessoaInicial ?? "");
  // Indefinido = ainda vale a pessoa com que o fluxo abriu; nulo = está por escolher.
  const [escolhida, setEscolhida] = useState<PessoaResumo | null | undefined>(pessoaInicial ? undefined : null);
  const pessoa = escolhida === undefined ? inicial.dados : escolhida;
  const aAbrir = escolhida === undefined && !inicial.dados && !inicial.erro;

  const [procura, setProcura] = useState("");
  const [criar, setCriar] = useState(false);
  const [servico, setServico] = useState<Servico | null>(null);
  const [dia, setDia] = useState(diaInicial >= hj ? diaInicial : hj);
  const [prof, setProf] = useState("");
  const [hora, setHora] = useState<HoraEscolhida | null>(null);
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const passo = !pessoa ? 1 : !servico ? 2 : !hora ? 3 : 4;
  const quemFaz = servico ? profissionais.filter((x) => servico.profissionais.length === 0 || servico.profissionais.includes(x.user_id)) : [];
  const relativo = diaRelativo(dia);

  async function confirmar() {
    if (!pessoa || !servico || !hora) return;
    setOcupado(true);
    setErro(null);
    try {
      onFeita(await api.marcar({ pessoa: pessoa.id, servico: servico.id, profissional: hora.user_id, dia, inicio: hora.inicio, nota: nota.trim() || null }));
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      {(pessoa || servico) && (
        <ul className="divide-y divide-divider rounded-xl bg-divider/60 px-3.5" aria-label="O que já escolheu">
          {pessoa && (
            <Escolha
              rotulo={p.singular}
              valor={pessoa.nome}
              detalhe={linhaDaPessoa(pessoa)}
              desligado={ocupado}
              onMudar={() => {
                setEscolhida(null);
                setErro(null);
              }}
            />
          )}
          {servico && (
            <Escolha
              rotulo="Serviço"
              valor={servico.nome}
              detalhe={`${servico.duracao_min} min · ${kz(servico.preco)}${servico.isento ? " · isento de IVA" : ""}`}
              desligado={ocupado}
              onMudar={() => {
                setServico(null);
                setHora(null);
                setProf("");
                setErro(null);
              }}
            />
          )}
          {pessoa && servico && hora && (
            <Escolha
              rotulo="Dia e hora"
              valor={`${hora.inicio} · ${diaLongo(dia)}`}
              detalhe={`Com ${hora.nome}`}
              desligado={ocupado}
              onMudar={() => {
                setHora(null);
                setErro(null);
              }}
            />
          )}
        </ul>
      )}

      <p className="text-xs font-bold tracking-wider text-muted uppercase" aria-live="polite">Passo {passo} de 4</p>

      {passo === 1 && (
        <section className="space-y-3" aria-labelledby={`${id}-p1`}>
          <h3 id={`${id}-p1`} className="font-display text-base font-bold">Para quem é a marcação?</h3>
          {aAbrir ? (
            <p className="py-6 text-center text-sm text-muted" role="status">A carregar…</p>
          ) : criar ? (
            <FormPessoa
              curto
              nomeInicial={procura.trim()}
              textoGuardar="Criar e continuar"
              onCancelar={() => setCriar(false)}
              onGuardada={(nova) => {
                setEscolhida(nova);
                setCriar(false);
              }}
            />
          ) : (
            <>
              {escolhida === undefined && inicial.erro && <Erro>{inicial.erro}</Erro>}
              <ProcurarPessoa
                rotulo={`Procurar ${p.artigo}`}
                texto={procura}
                onTexto={setProcura}
                onEscolher={setEscolhida}
                vazio={soPara ? "Ainda não tem pessoas suas. A primeira marcação de cada pessoa é feita pela recepção." : `Ainda não há ${p.plural.toLowerCase()}. Crie a primeira ficha aqui em baixo.`}
              />
              {soPara && <p className="hint">Só aparecem as pessoas que já atendeu ou que têm marcação consigo.</p>}
              {guiche && (
                <button type="button" className="btn btn-ghost w-full" onClick={() => setCriar(true)}>
                  <UserPlus size={18} aria-hidden />
                  {p.novo}
                </button>
              )}
            </>
          )}
        </section>
      )}

      {passo === 2 && (
        <section className="space-y-3" aria-labelledby={`${id}-p2`}>
          <h3 id={`${id}-p2`} className="font-display text-base font-bold">Que serviço?</h3>
          <EscolherServico eu={eu} onEscolher={setServico} />
        </section>
      )}

      {passo === 3 && servico && (
        <section className="space-y-3" aria-labelledby={`${id}-p3`}>
          <h3 id={`${id}-p3`} className="font-display text-base font-bold">Em que dia e a que horas?</h3>
          <EscolherDia dia={dia} onDia={setDia} minimo={hj} />
          <p className="text-sm text-muted">{relativo ? `${relativo} · ` : ""}{diaLongo(dia)}</p>
          {!soPara && quemFaz.length > 1 && (
            <div>
              <label className="field-label" htmlFor={`${id}-prof`}>Profissional</label>
              <select id={`${id}-prof`} className="field" value={prof} onChange={(e) => setProf(e.target.value)}>
                <option value="">Qualquer profissional</option>
                {quemFaz.map((x) => <option key={x.user_id} value={x.user_id}>{x.nome}{x.especialidade ? ` · ${x.especialidade}` : ""}</option>)}
              </select>
            </div>
          )}
          <EscolherHora servico={servico.id} dia={dia} profissional={soPara ?? (prof || null)} onEscolher={setHora} />
        </section>
      )}

      {passo === 4 && pessoa && servico && hora && (
        <section className="space-y-4" aria-labelledby={`${id}-p4`}>
          <h3 id={`${id}-p4`} className="font-display text-base font-bold">Está tudo certo?</h3>
          <div>
            <label className="field-label" htmlFor={`${id}-nota`}>Nota, se for preciso</label>
            <textarea id={`${id}-nota`} className="field" rows={2} placeholder="Vem acompanhada, pediu para ligar antes…" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} />
            <p className="hint">A nota fica à vista de quem atende.</p>
          </div>
          <Erro>{erro}</Erro>
          <button type="button" className="btn btn-primary w-full" disabled={ocupado} onClick={confirmar}>{ocupado ? "A marcar…" : "Confirmar a marcação"}</button>
        </section>
      )}
    </div>
  );
}
