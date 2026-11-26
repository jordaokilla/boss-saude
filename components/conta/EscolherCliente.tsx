"use client";
import { useEffect, useState } from "react";
import { api, mensagem } from "@/lib/api";
import type { Cliente } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";

/** «Consumidor Final» não leva NIF no ecrã. */
export function nifDe(c: Cliente): string | null {
  return c.nif && c.nif !== "999999999" ? c.nif : null;
}

/**
 * A quem sai a factura: um cliente que já existe no BOSS, ou a própria pessoa com o NIF dela (cria o cliente no
 * BOSS, ou liga-a ao que já tem esse NIF, e fica guardado para as próximas facturas).
 */
export function EscolherCliente({ pessoa, nome, onEscolher, onCriado }: { pessoa: string; nome: string; onEscolher: (c: Cliente) => void; onCriado: (c: Cliente) => Promise<void> | void }) {
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Cliente[] | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [nif, setNif] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      if (texto.trim().length < 2) return setLista(null);
      api.clientes(texto.trim())
        .then((l) => {
          if (!vivo) return;
          setLista(l);
          setErroLista(null);
        })
        .catch((err) => vivo && setErroLista(mensagem(err)));
    }, 300);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [texto]);

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="cl-boss">
        <h3 id="cl-boss" className="text-[15px] font-bold">Um cliente do BOSS</h3>
        <div>
          <label className="field-label" htmlFor="cl-texto">Nome ou NIF do cliente</label>
          <input id="cl-texto" className="field" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" disabled={ocupado} />
          <p className="hint">Escreva pelo menos 2 letras. Os clientes são os do BOSS.</p>
        </div>
        <Erro>{erroLista}</Erro>
        {lista && lista.length === 0 && <p className="text-sm text-muted">Nenhum cliente com esse nome ou NIF.</p>}
        {lista && lista.length > 0 && (
          <ul className="divide-y divide-divider overflow-hidden rounded-xl border border-line">
            {lista.map((c) => (
              <li key={c.id}>
                <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-divider" disabled={ocupado} onClick={() => onEscolher(c)}>
                  <span className="min-w-0 text-[15px] font-medium break-words">{c.nome}</span>
                  {nifDe(c) && <span className="shrink-0 text-xs text-muted">NIF {nifDe(c)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form
        className="space-y-3 border-t border-divider pt-5"
        aria-labelledby="cl-pessoa"
        onSubmit={async (e) => {
          e.preventDefault();
          setOcupado(true);
          setErro(null);
          try {
            await onCriado(await api.clienteCriar(pessoa, nif));
          } catch (err) {
            setErro(mensagem(err));
            setOcupado(false);
          }
        }}
      >
        <h3 id="cl-pessoa" className="text-[15px] font-bold">Factura com o nome e o NIF desta pessoa</h3>
        <div>
          <label className="field-label" htmlFor="cl-nif">NIF de {nome}</label>
          <input id="cl-nif" className="field" value={nif} onChange={(e) => setNif(e.target.value)} autoComplete="off" autoCapitalize="characters" disabled={ocupado} />
          <p className="hint">O NIF ou o número do bilhete, sem espaços nem pontos. Fica guardado: as próximas facturas desta pessoa já saem com ele.</p>
        </div>
        <Erro>{erro}</Erro>
        <button type="submit" className="btn btn-strong w-full" disabled={ocupado || nif.trim().length < 9}>
          {ocupado ? "A guardar…" : "Usar o nome e o NIF desta pessoa"}
        </button>
      </form>
    </div>
  );
}
