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
 * carregar. Enquanto carrega pela primeira vez, `dados` é nulo; uma falha fica em `erro`. Uma resposta que chega
 * depois de outra pedida mais tarde é ignorada (procuras, mudanças rápidas de dia). `definir` aceita o valor novo
 * ou uma função do valor anterior.
 */
export function useDados<T>(carregar: () => Promise<T>, chave: string = ""): {
  dados: T | null;
  erro: string | null;
  aCarregar: boolean;
  recarregar: () => Promise<void>;
  definir: (v: T | ((anterior: T | null) => T | null)) => void;
} {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCarregar, setACarregar] = useState(true);
  const fn = useRef(carregar);
  const pedido = useRef(0);
  useEffect(() => {
    fn.current = carregar;
  });
  const recarregar = useCallback(async () => {
    const n = ++pedido.current;
    setACarregar(true);
    try {
      const v = await fn.current();
      if (n !== pedido.current) return;
      setDados(v);
      setErro(null);
    } catch (err) {
      if (n !== pedido.current) return;
      setErro(err instanceof Error ? err.message : "Não foi possível carregar.");
    } finally {
      if (n === pedido.current) setACarregar(false);
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(recarregar, 0);
    return () => clearTimeout(t);
  }, [recarregar, chave]);
  const definir = useCallback((v: T | ((anterior: T | null) => T | null)) => {
    setDados((anterior) => (typeof v === "function" ? (v as (a: T | null) => T | null)(anterior) : v));
  }, []);
  return { dados, erro, aCarregar, recarregar, definir };
}
