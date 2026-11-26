"use client";
// Gestão › Seguros: as seguradoras com que a casa trabalha (cada uma é um cliente do BOSS).
import { useState } from "react";
import { ArrowLeft, Pencil, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import type { Cliente, Seguradora } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { AProcurar, BTN_PEQUENO, Feito, LinhaInterruptor, percentagem, Topo, useAccao, useProcura, Vazio } from "./comum";

/** Cobertura escrita num campo: de 0 a 100, com duas casas no máximo; nula se não for uma percentagem. */
function coberturaDe(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  const n = Number(t);
  if (!t || !Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

function CampoCobertura({ valor, onMudar, desligado }: { valor: string; onMudar: (v: string) => void; desligado: boolean }) {
  return (
    <div>
      <label className="field-label" htmlFor="sg-cobertura">Cobertura habitual (%)</label>
      <input id="sg-cobertura" className="field" type="number" inputMode="decimal" min={0} max={100} step={0.01} required value={valor} onChange={(e) => onMudar(e.target.value)} disabled={desligado} />
      <p className="hint">De 0 a 100. É a parte da conta que a seguradora costuma pagar. A pessoa paga o resto.</p>
    </div>
  );
}

function EscolherCliente({ jaNaLista, onEscolher }: { jaNaLista: Set<string>; onEscolher: (c: Cliente) => void }) {
  const [texto, setTexto] = useState("");
  const procura = texto.trim();
  const { lista, erro, aProcurar, recarregar } = useProcura((t) => (t.length >= 2 ? api.clientes(t) : Promise.resolve<Cliente[]>([])), procura);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Cada seguradora é um cliente do BOSS. Se ainda não existe, crie-o em app.boss.ao, em Clientes, e depois junte-o aqui.</p>
      <div>
        <label className="field-label" htmlFor="sg-procura">Procurar um cliente do BOSS</label>
        <div className="relative">
          <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input id="sg-procura" type="text" inputMode="search" enterKeyHint="search" className="field pl-10" placeholder="Nome ou NIF da seguradora" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
        </div>
      </div>
      {procura.length < 2 ? (
        <p className="text-sm text-muted">Escreva pelo menos 2 letras do nome ou os primeiros algarismos do NIF.</p>
      ) : erro ? (
        <ErroDeCarga erro={erro} onTentar={recarregar} />
      ) : !lista || (aProcurar && lista.length === 0) ? (
        <AProcurar />
      ) : lista.length === 0 ? (
        <p className="text-sm text-muted">Nenhum cliente com esse nome ou NIF. Crie a seguradora como cliente em app.boss.ao, em Clientes.</p>
      ) : (
        <ul className={`divide-y divide-divider rounded-xl border border-line transition ${aProcurar ? "opacity-60" : ""}`} aria-busy={aProcurar}>
          {lista.map((c) => {
            const ja = jaNaLista.has(c.id);
            return (
              <li key={c.id}>
                <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-divider disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent" disabled={ja} onClick={() => onEscolher(c)}>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium">{c.nome}</span>
                    <span className="block text-xs text-muted">{c.nif ? `NIF ${c.nif}` : "Sem NIF"}</span>
                  </span>
                  {ja && <span className="pill shrink-0">Já está na lista</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Juntar uma seguradora: escolhe-se o cliente do BOSS e diz-se a cobertura habitual. */
function Juntar({ jaNaLista, onGuardado, onFechar }: { jaNaLista: Set<string>; onGuardado: (lista: Seguradora[], nome: string) => void; onFechar: () => void }) {
  const { ocupado, erro, correr, limpar } = useAccao();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [cobertura, setCobertura] = useState("80");
  const valor = coberturaDe(cobertura);
  if (!cliente) return <EscolherCliente jaNaLista={jaNaLista} onEscolher={setCliente} />;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valor === null) return;
        void correr(async () => onGuardado(await api.seguradoraGuardar(null, cliente.id, valor), cliente.nome));
      }}
    >
      <div className="flex items-start justify-between gap-3 rounded-xl bg-divider px-4 py-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">{cliente.nome}</p>
          <p className="text-sm text-muted">{cliente.nif ? `NIF ${cliente.nif}` : "Sem NIF"}</p>
        </div>
        <button
          type="button"
          className={`${BTN_PEQUENO} btn-ghost shrink-0`}
          disabled={ocupado}
          onClick={() => {
            limpar();
            setCliente(null);
          }}
        >
          <ArrowLeft size={14} aria-hidden />
          Trocar
        </button>
      </div>
      <CampoCobertura valor={cobertura} onMudar={setCobertura} desligado={ocupado} />
      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || valor === null}>{ocupado ? "A guardar…" : "Juntar a seguradora"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

function Mudar({ seguradora, onGuardado, onFechar }: { seguradora: Seguradora; onGuardado: (lista: Seguradora[], nome: string) => void; onFechar: () => void }) {
  const { ocupado, erro, correr } = useAccao();
  const [cobertura, setCobertura] = useState(String(seguradora.cobertura));
  const [activa, setActiva] = useState(seguradora.activa);
  const valor = coberturaDe(cobertura);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valor === null) return;
        void correr(async () => onGuardado(await api.seguradoraGuardar(seguradora.id, null, valor, activa), seguradora.nome));
      }}
    >
      <CampoCobertura valor={cobertura} onMudar={setCobertura} desligado={ocupado} />
      <LinhaInterruptor titulo="Ligada" texto="Desligada, deixa de aparecer para escolher no seguro das pessoas e as contas deixam de a propor." ligado={activa} desligado={ocupado} onMudar={setActiva} />
      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || valor === null}>{ocupado ? "A guardar…" : "Guardar"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

type Aberta = { modo: "juntar" } | { modo: "mudar"; seguradora: Seguradora } | null;

export function Seguros() {
  const { dados: lista, erro, recarregar, definir } = useDados(() => api.seguradoras());
  const [aberta, setAberta] = useState<Aberta>(null);
  const [feito, setFeito] = useState<string | null>(null);

  if (!lista) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;

  const abrir = (a: Aberta) => {
    setFeito(null);
    setAberta(a);
  };
  const guardado = (nova: Seguradora[], texto: string) => {
    definir(nova);
    setAberta(null);
    setFeito(texto);
  };
  const jaNaLista = new Set(lista.map((s) => s.cliente_id));

  return (
    <div className="space-y-4">
      <Topo
        accao={
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => abrir({ modo: "juntar" })}>
            <Plus size={18} aria-hidden />
            Juntar uma seguradora
          </button>
        }
      >
        Cada seguradora é um cliente do BOSS, porque é a ela que sai a factura do mês. Crie o cliente em app.boss.ao, em Clientes, e depois junte-o aqui.
      </Topo>
      {erro && <Erro>{erro}</Erro>}
      <Feito>{feito}</Feito>

      {lista.length === 0 ? (
        <Vazio>Ainda não há seguradoras. Junte a primeira para a recepção poder registar o seguro de cada pessoa e dividir a conta com a seguradora.</Vazio>
      ) : (
        <ul className="card divide-y divide-divider px-4">
          {lista.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
              <div className="min-w-0 flex-1 basis-56">
                <p className={`truncate text-[15px] font-semibold ${s.activa ? "" : "text-muted"}`}>{s.nome}</p>
                <p className="truncate text-xs text-muted">{s.nif ? `NIF ${s.nif}` : "Sem NIF"}</p>
              </div>
              <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="pill bg-accent-soft text-accent-text">Cobre {percentagem(s.cobertura)}</span>
                  {!s.activa && <span className="pill">Desligada</span>}
                </span>
                <button type="button" className={`${BTN_PEQUENO} btn-ghost`} onClick={() => abrir({ modo: "mudar", seguradora: s })} aria-label={`Mudar ${s.nome}`}>
                  <Pencil size={14} aria-hidden />
                  Mudar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Folha aberta={!!aberta} titulo={aberta?.modo === "mudar" ? aberta.seguradora.nome : "Juntar uma seguradora"} onFechar={() => setAberta(null)}>
        {aberta?.modo === "juntar" && <Juntar jaNaLista={jaNaLista} onFechar={() => setAberta(null)} onGuardado={(nova, nome) => guardado(nova, `${nome} já está na lista de seguradoras.`)} />}
        {aberta?.modo === "mudar" && (
          <Mudar key={aberta.seguradora.id} seguradora={aberta.seguradora} onFechar={() => setAberta(null)} onGuardado={(nova, nome) => guardado(nova, `${nome} foi guardada.`)} />
        )}
      </Folha>
    </div>
  );
}
