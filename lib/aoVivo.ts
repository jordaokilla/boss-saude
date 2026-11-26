"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

/**
 * Chama `actualizar` sempre que a agenda da casa muda (o aviso `saude.sinais`, sem dados de pessoas), quando o
 * ecrã volta a ficar visível e, por segurança, de 20 em 20 segundos.
 */
export function useAoVivo(companyId: string | null | undefined, actualizar: () => void) {
  const ref = useRef(actualizar);
  useEffect(() => {
    ref.current = actualizar;
  }, [actualizar]);

  useEffect(() => {
    if (!companyId) return;
    let espera: ReturnType<typeof setTimeout> | null = null;
    const pedir = () => {
      if (espera) return;
      espera = setTimeout(() => {
        espera = null;
        ref.current();
      }, 250);
    };
    const canal = supabase()
      .channel(`saude-${companyId}`)
      .on("postgres_changes", { event: "*", schema: "saude", table: "sinais", filter: `company_id=eq.${companyId}` }, pedir)
      .subscribe();
    const relogio = setInterval(() => document.visibilityState === "visible" && ref.current(), 20000);
    const visivel = () => document.visibilityState === "visible" && ref.current();
    document.addEventListener("visibilitychange", visivel);
    return () => {
      if (espera) clearTimeout(espera);
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", visivel);
      supabase().removeChannel(canal);
    };
  }, [companyId]);
}

/** A hora actual, actualizada de 30 em 30 segundos, para os tempos de espera. */
export function useAgora(): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  return agora;
}

/**
 * Carrega dados ao abrir o ecrã e sempre que `chave` muda (o dia, o identificador), e devolve como voltar a
 * carregar. Enquanto carrega pela primeira vez, `dados` é nulo; uma falha fica em `erro`.
 */
export function useDados<T>(carregar: () => Promise<T>, chave: string = ""): { dados: T | null; erro: string | null; recarregar: () => Promise<void>; definir: (v: T) => void } {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const fn = useRef(carregar);
  useEffect(() => {
    fn.current = carregar;
  });
  const recarregar = useCallback(async () => {
    try {
      setDados(await fn.current());
      setErro(null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível carregar.");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(recarregar, 0);
    return () => clearTimeout(t);
  }, [recarregar, chave]);
  return { dados, erro, recarregar, definir: setDados };
}
