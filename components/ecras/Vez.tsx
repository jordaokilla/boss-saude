"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { mensagem, publico } from "@/lib/api";
import type { VezPublica } from "@/lib/tipos";

const DE_QUANTO_EM_QUANTO = 10000;

function Centro({ titulo, texto, children }: { titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="max-w-sm text-center">
        <h1 className="h-title">{titulo}</h1>
        <p className="mt-2 text-[15px] text-muted">{texto}</p>
        {children && <div className="mt-5 flex flex-col">{children}</div>}
      </div>
    </main>
  );
}

/** O estado em palavras simples e sem género: serve a qualquer pessoa. */
function emPalavras(v: VezPublica): { titulo: string; detalhe: string } {
  const n = v.a_frente ?? 0;
  const frente = n === 0 ? "É a próxima pessoa." : n === 1 ? "Tem 1 pessoa à sua frente." : `Tem ${n} pessoas à sua frente.`;
  switch (v.estado) {
    case "aguarda_triagem":
      return { titulo: "Aguarde a triagem", detalhe: frente };
    case "triagem":
      return { titulo: "Está na triagem", detalhe: "A seguir, aguarde a sua vez." };
    case "chamado":
      return { titulo: "É a sua vez", detalhe: "Pode entrar." };
    case "atendido":
      return { titulo: "O seu atendimento terminou", detalhe: "Obrigado pela visita." };
    default:
      return { titulo: "Aguarde a sua vez", detalhe: frente };
  }
}

/** Um toque curto quando chega a vez (só nos telemóveis que o permitem). */
function vibrar() {
  try {
    // O navegador só deixa vibrar depois de a pessoa ter tocado na página.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate?.([250, 120, 250]);
  } catch {
    /* sem vibração neste aparelho */
  }
}

/** «A sua vez»: o que a pessoa vê no seu telemóvel depois de ler o QR à chegada. Sem aplicação e sem login. */
export function Vez() {
  const chave = useSearchParams().get("c") ?? "";
  const [vez, setVez] = useState<VezPublica | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const aLer = useRef(false);
  const acabou = useRef(false);
  const anterior = useRef<VezPublica["estado"]>(undefined);

  const ler = useCallback(async () => {
    if (!chave || aLer.current) return;
    aLer.current = true;
    try {
      const v = await publico.vez(chave);
      if (v.valida && v.estado === "chamado" && anterior.current && anterior.current !== "chamado") vibrar();
      anterior.current = v.valida ? v.estado : undefined;
      // Uma ligação sem validade ou um atendimento terminado já não mudam: deixa de perguntar.
      acabou.current = !v.valida || v.estado === "atendido";
      setVez(v);
      setErro(null);
    } catch (err) {
      setErro(mensagem(err));
    } finally {
      aLer.current = false;
    }
  }, [chave]);

  useEffect(() => {
    if (!chave) return;
    const denovo = () => document.visibilityState === "visible" && !acabou.current && ler();
    const primeiro = setTimeout(ler, 0);
    const relogio = setInterval(denovo, DE_QUANTO_EM_QUANTO);
    document.addEventListener("visibilitychange", denovo);
    return () => {
      clearTimeout(primeiro);
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", denovo);
    };
  }, [chave, ler]);

  if (!chave) return <Centro titulo="Esta ligação já não é válida" texto="Fale com a recepção." />;
  if (!vez && !erro) return <main className="flex min-h-screen items-center justify-center text-sm text-muted" role="status">A abrir a sua vez…</main>;
  if (!vez) {
    return (
      <Centro titulo="Não foi possível abrir a sua vez" texto={erro ?? "Tente de novo."}>
        <button type="button" className="btn btn-primary" onClick={ler}>Tentar de novo</button>
      </Centro>
    );
  }
  if (!vez.valida) return <Centro titulo="Esta ligação já não é válida" texto="Fale com a recepção." />;

  const chamado = vez.estado === "chamado";
  const { titulo, detalhe } = emPalavras(vez);
  const aEspera = vez.estado === "aguarda_triagem" || vez.estado === "triagem" || vez.estado === "espera";
  // Quem atende e onde: só quando a pessoa já espera ser chamada, ou quando chegou a vez.
  const linhas: { nome: string; valor: string }[] = [];
  if ((vez.estado === "espera" || chamado) && vez.profissional) linhas.push({ nome: "Quem atende", valor: vez.profissional });
  if ((vez.estado === "espera" || chamado) && vez.sala) linhas.push({ nome: "Sala", valor: vez.sala });
  const suave = chamado ? "opacity-80" : "text-muted";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-3 px-4 py-4">
      <header className="rounded-2xl bg-strong px-5 py-5 text-on-strong">
        <p className="font-display text-xl leading-tight font-extrabold">{vez.casa ?? "A sua vez"}</p>
        {aEspera && (
          <p className="mt-0.5 text-sm opacity-80">
            A sua chegada ficou registada.{vez.hora ? ` Marcação às ${vez.hora}.` : ""}
          </p>
        )}
      </header>

      <section className={`rounded-2xl border px-5 py-7 text-center ${chamado ? "border-accent bg-accent text-on-accent" : "border-line bg-surface"}`} aria-label="A sua vez">
        {vez.senha !== null && vez.senha !== undefined && (
          <>
            <p className={`text-xs font-bold tracking-wider uppercase ${suave}`}>A sua senha</p>
            <p className="mt-1 font-display text-8xl leading-none font-extrabold">{vez.senha}</p>
          </>
        )}
        <div className="mt-6" role="status">
          <h1 className="font-display text-3xl leading-tight font-extrabold">{titulo}</h1>
          <p className={`mt-1.5 text-lg font-semibold ${chamado ? "" : "text-muted"}`}>{detalhe}</p>
        </div>
        {linhas.length > 0 && (
          <dl className={`mt-6 space-y-2.5 border-t pt-5 text-left ${chamado ? "border-on-accent/25" : "border-divider"}`}>
            {linhas.map((l) => (
              <div key={l.nome} className="flex items-baseline justify-between gap-4">
                <dt className={`shrink-0 text-sm ${suave}`}>{l.nome}</dt>
                <dd className="text-right text-base font-bold break-words">{l.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {erro && (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="alert">
          Sem ligação neste momento. A página volta a tentar sozinha.
        </p>
      )}

      <p className="mt-auto pt-4 text-center text-xs text-muted">Esta página actualiza-se sozinha. Não precisa de instalar nada.</p>
    </main>
  );
}
