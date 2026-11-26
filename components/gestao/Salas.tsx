"use client";
// Gestão › Salas: os gabinetes e cabines e os aparelhos da casa.
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import type { Sala } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BTN_PEQUENO, Explica, useAccao } from "./comum";

type Tipo = Sala["tipo"];

const TEXTOS: Record<Tipo, { titulo: string; nova: string; exemplo: string; vazio: string; desligada: string }> = {
  sala: {
    titulo: "Gabinetes e cabines",
    nova: "Novo gabinete ou cabine",
    exemplo: "Gabinete 2, Cabine 1",
    vazio: "Ainda sem salas. Acrescente abaixo o primeiro gabinete ou a primeira cabine.",
    desligada: "Desligada",
  },
  equipamento: {
    titulo: "Aparelhos",
    nova: "Novo aparelho",
    exemplo: "Laser, Ecógrafo",
    vazio: "Ainda sem aparelhos. Acrescente abaixo os que só servem uma pessoa de cada vez, como um laser ou um ecógrafo.",
    desligada: "Desligado",
  },
};

function MudarNome({ sala, onGuardado, onFechar }: { sala: Sala; onGuardado: (lista: Sala[]) => void; onFechar: () => void }) {
  const { ocupado, erro, correr } = useAccao();
  const [nome, setNome] = useState(sala.nome);
  const limpo = nome.trim();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!limpo) return;
        void correr(async () => onGuardado(await api.salaGuardar(sala.id, limpo, sala.tipo, sala.activa)));
      }}
    >
      <div>
        <label className="field-label" htmlFor="sl-nome">Nome</label>
        <input id="sl-nome" className="field" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={60} disabled={ocupado} />
      </div>
      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || !limpo || limpo === sala.nome}>{ocupado ? "A guardar…" : "Guardar"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

function Lista({ tipo, salas, onMudou }: { tipo: Tipo; salas: Sala[]; onMudou: (lista: Sala[]) => void }) {
  const t = TEXTOS[tipo];
  const { ocupado, erro, correr } = useAccao();
  const [novo, setNovo] = useState("");
  const [aMudar, setAMudar] = useState<Sala | null>(null);
  const lista = salas.filter((s) => s.tipo === tipo);
  const campo = `sl-novo-${tipo}`;

  return (
    <section className="card space-y-3 p-4" aria-labelledby={`sl-titulo-${tipo}`}>
      <h2 id={`sl-titulo-${tipo}`} className="font-display text-base font-bold">{t.titulo}</h2>
      {lista.length === 0 ? (
        <p className="text-sm text-muted">{t.vazio}</p>
      ) : (
        <ul className="divide-y divide-divider">
          {lista.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span className={`text-[15px] font-semibold ${s.activa ? "" : "text-muted"}`}>{s.nome}</span>
                {!s.activa && <span className="pill">{t.desligada}</span>}
              </span>
              <span className="flex gap-1.5">
                <button type="button" className={`${BTN_PEQUENO} btn-ghost`} disabled={ocupado} onClick={() => setAMudar(s)} aria-label={`Mudar o nome de ${s.nome}`}>
                  <Pencil size={14} aria-hidden />
                  Nome
                </button>
                <button
                  type="button"
                  className={`${BTN_PEQUENO} btn-ghost`}
                  disabled={ocupado}
                  aria-label={`${s.activa ? "Desligar" : "Ligar"} ${s.nome}`}
                  onClick={() => correr(async () => onMudou(await api.salaGuardar(s.id, s.nome, s.tipo, !s.activa)))}
                >
                  {s.activa ? "Desligar" : "Ligar"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Erro>{erro}</Erro>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const nome = novo.trim();
          if (!nome) return;
          void correr(async () => {
            onMudou(await api.salaGuardar(null, nome, tipo, true));
            setNovo("");
          });
        }}
      >
        <div className="min-w-0 flex-1 basis-48">
          <label className="field-label" htmlFor={campo}>{t.nova}</label>
          <input id={campo} className="field" placeholder={t.exemplo} value={novo} onChange={(e) => setNovo(e.target.value)} maxLength={60} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={ocupado || !novo.trim()}>
          <Plus size={18} aria-hidden />
          Acrescentar
        </button>
      </form>

      <Folha aberta={!!aMudar} titulo="Mudar o nome" onFechar={() => setAMudar(null)}>
        {aMudar && (
          <MudarNome
            key={aMudar.id}
            sala={aMudar}
            onFechar={() => setAMudar(null)}
            onGuardado={(nova) => {
              onMudou(nova);
              setAMudar(null);
            }}
          />
        )}
      </Folha>
    </section>
  );
}

export function Salas() {
  const { dados: salas, erro, recarregar, definir } = useDados(() => api.salas());
  if (!salas) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;
  return (
    <div className="space-y-4">
      <Explica>
        Uma sala ou um aparelho nunca leva duas marcações à mesma hora. Diga em cada serviço, em Serviços, a sala e o aparelho de que ele precisa.
        Depois de desligado, deixa de aparecer para escolher; os serviços que já o usam continuam com ele até os mudar.
      </Explica>
      {erro && <Erro>{erro}</Erro>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Lista tipo="sala" salas={salas} onMudou={definir} />
        <Lista tipo="equipamento" salas={salas} onMudou={definir} />
      </div>
    </div>
  );
}
