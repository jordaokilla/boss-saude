"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Eu, Funcao } from "@/lib/tipos";
import { Carregar, Moldura } from "@/components/Moldura";
import { Acessos } from "@/components/gestao/Acessos";
import { Casa } from "@/components/gestao/Casa";
import { Equipa } from "@/components/gestao/Equipa";
import { Medicamentos } from "@/components/gestao/Medicamentos";
import { Pacotes } from "@/components/gestao/Pacotes";
import { Salas } from "@/components/gestao/Salas";
import { Seguros } from "@/components/gestao/Seguros";
import { Servicos } from "@/components/gestao/Servicos";

/** Os separadores da Gestão. Os que têm `funcao` só aparecem com essa função ligada na casa. */
const SEPARADORES: { id: string; nome: string; funcao?: Funcao }[] = [
  { id: "casa", nome: "Casa" },
  { id: "equipa", nome: "Equipa" },
  { id: "servicos", nome: "Serviços" },
  { id: "salas", nome: "Salas" },
  { id: "pacotes", nome: "Pacotes", funcao: "pacotes" },
  { id: "seguros", nome: "Seguros", funcao: "seguros" },
  { id: "medicamentos", nome: "Medicamentos", funcao: "receitas" },
  { id: "acessos", nome: "Acessos" },
];

/** Gestão da casa (só o gerente). O separador activo fica em `?s=` no endereço. */
export function Gestao({ eu }: { eu: Eu }) {
  const pedido = useSearchParams().get("s");
  const router = useRouter();
  const casa = eu.casa;
  const visiveis = SEPARADORES.filter((s) => !s.funcao || casa?.funcoes[s.funcao]);
  const activo = visiveis.find((s) => s.id === pedido)?.id ?? "casa";

  // No telemóvel os separadores rolam para o lado: o activo fica sempre à vista.
  const faixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = faixa.current;
    const botao = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && botao) el.scrollTo({ left: botao.offsetLeft - (el.clientWidth - botao.offsetWidth) / 2 });
  }, [activo]);

  if (!casa) return <Carregar />;

  return (
    <div className="space-y-5">
      <h1 className="h-title">Gestão</h1>
      <div ref={faixa} className="relative -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6" role="tablist" aria-label="Áreas da gestão">
        {visiveis.map((s) => (
          <button
            key={s.id}
            id={`separador-${s.id}`}
            type="button"
            role="tab"
            aria-selected={activo === s.id}
            aria-controls="painel-da-gestao"
            onClick={() => router.replace(`/gestao?s=${s.id}`, { scroll: false })}
            className={`tab min-h-11 ${activo === s.id ? "tab-on" : ""}`}
          >
            {s.nome}
          </button>
        ))}
      </div>
      <div id="painel-da-gestao" role="tabpanel" aria-labelledby={`separador-${activo}`}>
        {activo === "equipa" ? <Equipa eu={eu} />
          : activo === "servicos" ? <Servicos casa={casa} />
          : activo === "salas" ? <Salas />
          : activo === "pacotes" ? <Pacotes />
          : activo === "seguros" ? <Seguros />
          : activo === "medicamentos" ? <Medicamentos />
          : activo === "acessos" ? <Acessos />
          : <Casa eu={eu} casa={casa} />}
      </div>
    </div>
  );
}

export function PaginaGestao() {
  return <Moldura papeis={["gerente"]}>{(eu) => <Gestao eu={eu} />}</Moldura>;
}
