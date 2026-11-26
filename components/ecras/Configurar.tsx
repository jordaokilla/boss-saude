"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, mensagem } from "@/lib/api";
import { PLANOS_DO_BOSS } from "@/lib/config";
import { useSessao } from "@/lib/sessao";
import type { TipoCasa } from "@/lib/tipos";
import { Aviso, Carregar } from "@/components/Moldura";

const CASAS: { tipo: TipoCasa; nome: string; texto: string }[] = [
  { tipo: "clinica", nome: "Clínica ou consultório", texto: "Aparecem a triagem, a consulta, a receita, o atestado e os seguros." },
  { tipo: "estetica", nome: "Centro de estética", texto: "Aparecem a avaliação antes do tratamento, o registo de cada sessão e os pacotes de sessões." },
  { tipo: "ambas", nome: "Clínica e estética", texto: "Fica com tudo. Cada serviço diz se é de saúde ou de estética." },
];

/** Primeira ligação: o dono ou um gestor diz que casa é a sua e liga o BOSS Saúde na empresa. */
export function Configurar() {
  const { estado, recarregar, sair } = useSessao();
  const router = useRouter();
  const [nome, setNome] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoCasa>("clinica");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const semSessao = estado.fase === "sem_sessao";
  const jaLigado = estado.fase === "pronto" && estado.eu.activo;
  useEffect(() => {
    if (semSessao) router.replace("/entrar");
    else if (jaLigado) router.replace("/gestao");
  }, [semSessao, jaLigado, router]);

  if (estado.fase !== "pronto" || jaLigado) return <Carregar />;
  const eu = estado.eu;
  if (!eu.gere_empresa) {
    return (
      <Aviso titulo={eu.ja_configurado ? "BOSS Saúde desligado" : "BOSS Saúde por ligar"} texto={`Só o dono ou um gestor de ${eu.empresa ?? "a empresa"} pode ligar o BOSS Saúde.`}>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  // O plano da empresa não deixa ligar o módulo (BOSS Factura ou Solo, subscrição terminada, limite de módulos).
  if (eu.bloqueio) {
    return (
      <Aviso titulo="O plano não inclui o BOSS Saúde" texto={eu.bloqueio}>
        <a className="btn btn-primary" href={PLANOS_DO_BOSS}>Ver os planos</a>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  const valor = nome ?? eu.empresa ?? "";
  const voltar = eu.ja_configurado;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form
        className="card w-full max-w-md space-y-5 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          setOcupado(true);
          try {
            await api.activar(valor, tipo);
            await recarregar();
            router.replace("/gestao");
          } catch (err) {
            setErro(mensagem(err));
            setOcupado(false);
          }
        }}
      >
        <div className="flex items-center gap-3">
          <Image src="/boss.png" alt="BOSS" width={96} height={96} className="h-11 w-11 rounded-xl" priority />
          <h1 className="h-title">{voltar ? "Voltar a ligar o BOSS Saúde" : "Que casa é a sua?"}</h1>
        </div>
        {voltar ? (
          <p className="text-[15px] text-muted">
            O BOSS Saúde de <strong className="text-ink">{eu.empresa}</strong> está desligado. Ao ligar, volta tudo como estava:
            a equipa, os serviços, as pessoas e as marcações.
          </p>
        ) : (
          <>
            <p className="text-[15px] text-muted">
              A escolha mostra o que precisa e esconde o resto. Pode mudá-la depois, em Gestão.
            </p>
            <fieldset className="space-y-2">
              <legend className="sr-only">Tipo de casa</legend>
              {CASAS.map((c) => (
                <label key={c.tipo} className={`block cursor-pointer rounded-2xl border p-4 transition ${tipo === c.tipo ? "border-strong bg-surface ring-1 ring-strong" : "border-line bg-surface hover:border-muted"}`}>
                  <input type="radio" name="tipo" value={c.tipo} checked={tipo === c.tipo} onChange={() => setTipo(c.tipo)} className="sr-only" />
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold">{c.nome}</span>
                    {tipo === c.tipo && <span className="pill bg-strong text-on-strong">Escolhida</span>}
                  </span>
                  <span className="mt-1 block text-sm text-muted">{c.texto}</span>
                </label>
              ))}
            </fieldset>
            <div className="rounded-xl bg-success-soft p-3.5">
              <p className="text-sm font-bold text-success">Vem sempre incluído</p>
              <p className="mt-0.5 text-sm text-success">A agenda e a equipa do BOSS, o perfil de cada pessoa e o pagamento com Factura-Recibo.</p>
            </div>
            <div>
              <label className="field-label" htmlFor="c-nome">Nome da casa</label>
              <input id="c-nome" className="field" value={valor} onChange={(e) => setNome(e.target.value)} required maxLength={80} />
              <p className="hint">É o nome que aparece nas receitas, nos atestados e na página «a sua vez».</p>
            </div>
          </>
        )}
        {erro && <p className="text-sm font-medium text-danger" role="alert">{erro}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={ocupado || !valor.trim()}>{ocupado ? "A ligar…" : voltar ? "Voltar a ligar" : "Ligar o BOSS Saúde"}</button>
        <button type="button" className="btn btn-ghost w-full" onClick={sair}>Sair</button>
      </form>
    </div>
  );
}
