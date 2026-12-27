"use client";
import { useState } from "react";
import { api, mensagem } from "@/lib/api";
import { kz } from "@/lib/formato";
import type { LinhaConta } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";

/** Dispensar a cobrança de um serviço (um retorno gratuito, uma cortesia): pede o motivo, que fica registado. */
export function SemCobranca({ linha, onFeito, onCancelar }: { linha: LinhaConta; onFeito: () => Promise<void> | void; onCancelar: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setErro(null);
        try {
          await api.semCobranca(linha.marcacao_id, motivo.trim());
          await onFeito();
        } catch (err) {
          setErro(mensagem(err));
          setOcupado(false);
        }
      }}
    >
      <p className="text-[15px] text-muted">
        <strong className="text-ink">{linha.servico}</strong> das {linha.hora}, {kz(linha.preco)}, sai da conta sem se cobrar. Fica registado quem dispensou e porquê, aparece no fecho do dia para conferir e não se desfaz neste ecrã.
      </p>
      <div>
        <label className="field-label" htmlFor="sc-motivo">Motivo</label>
        <input id="sc-motivo" className="field" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} autoComplete="off" placeholder="Por exemplo: Retorno gratuito" disabled={ocupado} />
      </div>
      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-strong w-full sm:flex-1" disabled={ocupado || motivo.trim().length < 3}>{ocupado ? "A guardar…" : "Não cobrar este serviço"}</button>
        <button type="button" className="btn btn-ghost w-full sm:flex-1" disabled={ocupado} onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
