"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSessao } from "@/lib/sessao";
import { Carregar, inicioDe } from "@/components/Moldura";

/** A raiz leva cada pessoa ao seu ecrã: agenda, fila, configuração ou login. */
export function Inicio() {
  const { estado } = useSessao();
  const router = useRouter();
  const destino =
    estado.fase === "sem_sessao" ? "/entrar"
    : estado.fase === "pronto" ? (estado.eu.activo && estado.eu.papel ? inicioDe(estado.eu) : estado.eu.gere_empresa ? "/configurar" : "/agenda")
    : estado.fase === "erro" ? "/agenda"
    : null;
  useEffect(() => {
    if (destino) router.replace(destino);
  }, [destino, router]);
  return <Carregar />;
}
