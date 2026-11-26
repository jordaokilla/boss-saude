"use client";
// Gestão › Pacotes: os pacotes de sessões que a casa vende.
import Link from "next/link";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { kz } from "@/lib/formato";
import type { Pacote, Servico } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BTN_PEQUENO, Feito, inteiro, LinhaInterruptor, Topo, useAccao, Vazio } from "./comum";

interface Dados { pacotes: Pacote[]; servicos: Servico[] }

/** Taxa de IVA dos serviços que não são isentos. */
const IVA = 0.14;

/** Preço escrito num campo: positivo, com duas casas no máximo; nulo se não for um preço. */
function precoDe(texto: string): number | null {
  const n = Number(texto.trim().replace(",", "."));
  if (!texto.trim() || !Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

function Formulario({ dados, pacote, onGuardado, onFechar }: { dados: Dados; pacote?: Pacote; onGuardado: (p: Pacote) => void; onFechar: () => void }) {
  const { ocupado, erro, correr } = useAccao();
  // Um pacote novo só se cria para um serviço ligado; o serviço de um pacote que já existe não muda.
  const escolhas = dados.servicos.filter((s) => s.activo);
  const [servicoId, setServicoId] = useState(pacote?.servico_id ?? "");
  const [nome, setNome] = useState(pacote?.nome ?? "");
  const [sessoes, setSessoes] = useState(pacote ? String(pacote.sessoes) : "");
  const [preco, setPreco] = useState(pacote ? String(pacote.preco_sem_iva) : "");
  const [validade, setValidade] = useState(pacote?.validade_dias ? String(pacote.validade_dias) : "");
  const [activo, setActivo] = useState(pacote?.activo_proprio ?? true);

  const servico = dados.servicos.find((s) => s.id === servicoId);
  const n = inteiro(sessoes);
  const valor = precoDe(preco);
  const dias = validade.trim() === "" ? null : inteiro(validade);
  const sessoesValidas = n !== null && n >= 2 && n <= 100;
  const validadeValida = validade.trim() === "" || (dias !== null && dias >= 1 && dias <= 1825);
  const pronto = !!servicoId && !!nome.trim() && sessoesValidas && valor !== null && validadeValida;
  const comIva = valor === null || !servico ? null : servico.isento ? valor : Math.round(valor * (1 + IVA) * 100) / 100;
  const avulso = servico && sessoesValidas ? n * servico.preco : null;
  const servicoDesligado = !!pacote && !!servico && !servico.activo;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pronto || !sessoesValidas || valor === null) return;
        void correr(async () => {
          onGuardado(await api.pacoteGuardar({ id: pacote?.id ?? null, servico: pacote ? null : servicoId, nome: nome.trim(), sessoes: n, preco: valor, validade_dias: dias, activo }));
        });
      }}
    >
      {pacote ? (
        <div className="rounded-xl bg-divider px-4 py-3">
          <p className="text-xs font-semibold text-muted">Serviço</p>
          <p className="text-[15px] font-semibold">{pacote.servico}</p>
        </div>
      ) : (
        <div>
          <label className="field-label" htmlFor="p-servico">Serviço</label>
          <select id="p-servico" className="field" value={servicoId} onChange={(e) => setServicoId(e.target.value)} required disabled={ocupado}>
            <option value="">Escolha o serviço</option>
            {escolhas.map((s) => (
              <option key={s.id} value={s.id}>{s.nome} · {kz(s.preco)}</option>
            ))}
          </select>
        </div>
      )}
      {servicoDesligado && (
        <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent-text">
          O serviço deste pacote está desligado, por isso o pacote não se vende. Ligue primeiro o serviço, em Serviços, e depois o pacote aqui.
        </p>
      )}

      <div>
        <label className="field-label" htmlFor="p-nome">Nome do pacote</label>
        <input id="p-nome" className="field" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Por exemplo: Laser pernas, 6 sessões" required maxLength={120} disabled={ocupado} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="p-sessoes">Número de sessões</label>
          <input id="p-sessoes" className="field" type="number" inputMode="numeric" min={2} max={100} step={1} required value={sessoes} onChange={(e) => setSessoes(e.target.value)} disabled={ocupado} />
          <p className="hint">De 2 a 100.</p>
        </div>
        <div>
          <label className="field-label" htmlFor="p-validade">Validade, em dias</label>
          <input id="p-validade" className="field" type="number" inputMode="numeric" min={1} max={1825} step={1} value={validade} onChange={(e) => setValidade(e.target.value)} placeholder="Sem prazo" disabled={ocupado} />
          <p className="hint">Opcional. Conta a partir da compra.</p>
        </div>
      </div>

      <div>
        <label className="field-label" htmlFor="p-preco">Preço do pacote, sem IVA (Kz)</label>
        <input id="p-preco" className="field" type="number" inputMode="decimal" min={0.01} step={0.01} required value={preco} onChange={(e) => setPreco(e.target.value)} disabled={ocupado} aria-describedby="p-preco-ajuda" />
        <div id="p-preco-ajuda" className="mt-2 space-y-1 text-sm" aria-live="polite">
          {comIva === null ? (
            <p className="text-muted">É o preço do pacote inteiro. Escolha o serviço e escreva o preço para ver quanto o cliente paga.</p>
          ) : servico?.isento ? (
            <p className="font-semibold">O cliente paga {kz(comIva)} (serviço isento de IVA).</p>
          ) : (
            <p className="font-semibold">O cliente paga cerca de {kz(comIva)} com IVA.</p>
          )}
          {avulso !== null && n !== null && (
            <p className={comIva !== null && comIva >= avulso ? "text-danger" : "text-muted"}>
              Avulso, {n} sessões custam {kz(avulso)}.
              {comIva !== null && comIva < avulso && ` O cliente poupa cerca de ${kz(Math.round((avulso - comIva) * 100) / 100)}.`}
              {comIva !== null && comIva >= avulso && " O pacote não fica mais barato."}
            </p>
          )}
        </div>
      </div>

      <LinhaInterruptor titulo="Ligado" texto="Desligado, o pacote deixa de se vender. Quem já o comprou continua a usar as sessões." ligado={activo} desligado={ocupado} onMudar={setActivo} />

      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || !pronto}>{ocupado ? "A guardar…" : pacote ? "Guardar" : "Criar o pacote"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

function Cartao({ p, isento, onMudar }: { p: Pacote; isento: boolean; onMudar: () => void }) {
  const poupa = Math.round((p.avulso - p.preco) * 100) / 100;
  return (
    <li className={`card flex flex-col gap-3 p-4 ${p.activo ? "" : "opacity-75"}`}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 font-display text-base leading-snug font-bold">{p.nome}</h2>
        {!p.activo && <span className="pill shrink-0">{p.activo_proprio ? "Serviço desligado" : "Desligado"}</span>}
      </div>
      <p className="text-sm text-muted">{p.sessoes} sessões de {p.servico}</p>
      <p>
        <span className="font-display text-lg font-bold">{kz(p.preco)}</span> <span className="text-sm text-muted">{isento ? "isento de IVA" : "com IVA"}</span>
      </p>
      <dl className="space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Avulso</dt>
          <dd className="min-w-0">{kz(p.avulso)}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Poupança</dt>
          <dd className={`min-w-0 ${poupa > 0 ? "font-semibold text-success" : "text-danger"}`}>{poupa > 0 ? kz(poupa) : "Não fica mais barato do que avulso"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Validade</dt>
          <dd className="min-w-0">{p.validade_dias ? (p.validade_dias === 1 ? "1 dia depois da compra" : `${p.validade_dias} dias depois da compra`) : "Sem prazo"}</dd>
        </div>
      </dl>
      <div className="mt-auto pt-1">
        <button type="button" className={`${BTN_PEQUENO} btn-ghost`} onClick={onMudar} aria-label={`Mudar ${p.nome}`}>
          <Pencil size={14} aria-hidden />
          Mudar
        </button>
      </div>
    </li>
  );
}

export function Pacotes() {
  const { dados, erro, recarregar, definir } = useDados<Dados>(async () => {
    const [pacotes, servicos] = await Promise.all([api.pacotes(true), api.servicos(true)]);
    return { pacotes, servicos };
  });
  const [aberta, setAberta] = useState<{ pacote?: Pacote } | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  if (!dados) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;

  const semServicos = !dados.servicos.some((s) => s.activo);
  const isento = (p: Pacote) => !!dados.servicos.find((s) => s.id === p.servico_id)?.isento;
  const abrir = (pacote?: Pacote) => {
    setFeito(null);
    setAberta({ pacote });
  };

  return (
    <div className="space-y-4">
      <Topo
        accao={
          <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={semServicos} onClick={() => abrir()}>
            <Plus size={18} aria-hidden />
            Criar um pacote
          </button>
        }
      >
        Um pacote é um número de sessões de um serviço, vendido de uma vez. Cada sessão feita desconta-se sozinha. O preço que escreve é o do
        pacote inteiro, sem IVA; o IVA é o do serviço.
      </Topo>
      {erro && <Erro>{erro}</Erro>}
      <Feito>{feito}</Feito>
      {semServicos && dados.pacotes.length > 0 && <p className="text-sm text-muted">Para criar outro pacote, ligue primeiro um serviço, em Serviços.</p>}

      {dados.pacotes.length === 0 ? (
        semServicos ? (
          <div className="card space-y-3 p-5">
            <p className="text-[15px] text-muted">Primeiro junte um serviço: um pacote é sempre de um serviço da casa.</p>
            <Link href="/gestao?s=servicos" className={`${BTN_PEQUENO} btn-ghost`}>Abrir os Serviços</Link>
          </div>
        ) : (
          <Vazio>Ainda não há pacotes. Crie o primeiro: escolha o serviço, o número de sessões e o preço.</Vazio>
        )
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dados.pacotes.map((p) => (
            <Cartao key={p.id} p={p} isento={isento(p)} onMudar={() => abrir(p)} />
          ))}
        </ul>
      )}

      <Folha aberta={!!aberta} titulo={aberta?.pacote ? "Mudar o pacote" : "Criar um pacote"} onFechar={() => setAberta(null)}>
        {aberta && (
          <Formulario
            key={aberta.pacote?.id ?? "novo"}
            dados={dados}
            pacote={aberta.pacote}
            onFechar={() => setAberta(null)}
            onGuardado={(p) => {
              const existe = dados.pacotes.some((x) => x.id === p.id);
              definir({ ...dados, pacotes: existe ? dados.pacotes.map((x) => (x.id === p.id ? p : x)) : [...dados.pacotes, p] });
              setAberta(null);
              setFeito(`${p.nome} foi guardado. O cliente paga ${kz(p.preco)}${isento(p) ? " (serviço isento de IVA)" : " com IVA"}.`);
            }}
          />
        )}
      </Folha>
    </div>
  );
}
