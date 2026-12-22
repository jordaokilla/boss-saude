"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { LayoutGrid, LogOut } from "lucide-react";
import { BotaoTema } from "@/components/Tema";
import { BASE_DE_TESTES, PLANOS_DO_BOSS, PAINEL_DO_BOSS } from "@/lib/config";
import { PAPEL } from "@/lib/formato";
import { FaixaSemRede } from "./FaixaSemRede";
import { useSessao } from "@/lib/sessao";
import type { Eu, Papel } from "@/lib/tipos";

export function Carregar({ texto = "A carregar…" }: { texto?: string }) {
  return <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted" role="status">{texto}</div>;
}

export function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6 text-center">
        <h1 className="h-title">{titulo}</h1>
        <p className="mt-2 text-[15px] text-muted">{texto}</p>
        {children && <div className="mt-5 flex flex-col gap-2">{children}</div>}
      </div>
    </div>
  );
}

/** Erro ao carregar um ecrã, com «Tentar de novo». */
export function ErroDeCarga({ erro, onTentar }: { erro: string; onTentar: () => void }) {
  return (
    <div className="card p-5" role="alert">
      <p className="text-[15px]">{erro}</p>
      <button type="button" className="btn btn-ghost btn-sm mt-3 min-h-11" onClick={onTentar}>Tentar de novo</button>
    </div>
  );
}

/** Faixa de erro de uma acção (marcar, guardar, receber). */
export function Erro({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger" role="alert">{children}</p>;
}

/** Como a pessoa aparece no cabeçalho: o papel, e «também atende» para um gerente com agenda. */
export function papelDe(eu: Eu): string {
  if (!eu.papel) return "";
  return eu.papel === "gerente" && eu.atende ? "Gerente · também atende" : PAPEL[eu.papel];
}

/** Primeiro ecrã de cada pessoa, conforme o papel. */
export function inicioDe(eu: Eu): string {
  if (eu.papel === "enfermagem" || eu.papel === "profissional") return "/fila";
  return "/agenda";
}

/** Os ecrãs de cada papel, pela ordem em que aparecem na navegação. */
function itensDe(eu: Eu): { href: string; nome: string; caminhos: string[] }[] {
  const itens: { href: string; nome: string; caminhos: string[] }[] = [];
  const recepcao = eu.papel === "gerente" || eu.papel === "recepcao";
  if (eu.papel === "enfermagem" || eu.papel === "profissional") {
    itens.push({ href: "/fila", nome: eu.papel === "profissional" ? "A minha fila" : "Fila", caminhos: ["/fila", "/triagem", "/atendimento"] });
    itens.push({ href: "/agenda", nome: eu.papel === "profissional" ? "A minha agenda" : "Agenda", caminhos: ["/agenda"] });
  } else {
    itens.push({ href: "/agenda", nome: "Agenda", caminhos: ["/agenda"] });
    itens.push({ href: "/fila", nome: "Fila", caminhos: ["/fila", "/triagem", "/atendimento"] });
  }
  itens.push({ href: "/pessoas", nome: eu.casa?.tipo === "estetica" ? "Clientes" : eu.casa?.tipo === "ambas" ? "Pessoas" : "Pacientes", caminhos: ["/pessoas", "/pessoa", "/ficha", "/documento"] });
  if (recepcao) itens.push({ href: "/caixa", nome: "Caixa", caminhos: ["/caixa", "/conta"] });
  if (eu.papel === "gerente") itens.push({ href: "/gestao", nome: "Gestão", caminhos: ["/gestao"] });
  return itens;
}

function Navegacao({ eu }: { eu: Eu }) {
  const caminho = usePathname();
  const itens = itensDe(eu);
  // No telemóvel, quem gere tem cinco separadores e nem todos cabem: o activo rola para dentro do ecrã.
  const faixa = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = faixa.current;
    const activo = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && activo) el.scrollTo({ left: activo.offsetLeft - (el.clientWidth - activo.offsetWidth) / 2 });
  }, [caminho]);
  return (
    <nav ref={faixa} aria-label="Principal" className="container-x flex gap-1.5 overflow-x-auto pb-2.5">
      {itens.map((i) => {
        const activo = i.caminhos.some((c) => caminho === c || caminho.startsWith(`${c}/`));
        return (
          <Link key={i.href} href={i.href} aria-current={activo ? "page" : undefined} className={`tab min-h-11 ${activo ? "tab-on" : ""}`}>
            {i.nome}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Moldura dos ecrãs da equipa: confere a sessão e o papel, mostra o cabeçalho e a navegação.
 * `papeis` são os papéis que podem abrir o ecrã; `soQuemAtende` restringe-o a quem tem agenda (um
 * profissional, ou um gerente que também atende).
 */
export function Moldura({ papeis, soQuemAtende = false, children }: { papeis: Papel[]; soQuemAtende?: boolean; children: (eu: Eu) => React.ReactNode }) {
  const { estado, sair, recarregar } = useSessao();
  const router = useRouter();

  // Sem sessão, ou com o segundo factor por confirmar: o ecrã de entrada trata disso.
  const semSessao = estado.fase === "sem_sessao" || estado.fase === "codigo" || estado.fase === "activar_factor";
  const porConfigurar = estado.fase === "pronto" && !estado.eu.activo && estado.eu.gere_empresa;
  useEffect(() => {
    if (semSessao) router.replace("/entrar");
    else if (porConfigurar) router.replace("/configurar");
  }, [semSessao, porConfigurar, router]);

  if (estado.fase === "erro") {
    return (
      <Aviso titulo="Não foi possível carregar" texto={estado.erro}>
        <button type="button" className="btn btn-primary" onClick={recarregar}>Tentar de novo</button>
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  if (estado.fase !== "pronto" || porConfigurar) return <Carregar />;
  const eu = estado.eu;
  if (!eu.company_id) {
    return (
      <Aviso titulo="Conta sem empresa" texto="Esta conta do BOSS ainda não está ligada a uma empresa.">
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  if (!eu.activo) {
    return (
      <Aviso
        titulo={eu.ja_configurado ? "BOSS Saúde desligado" : "BOSS Saúde por ligar"}
        texto={eu.ja_configurado
          ? `O BOSS Saúde está desligado em ${eu.empresa}. O dono ou um gestor da empresa pode voltar a ligá-lo.`
          : `O BOSS Saúde ainda não está ligado em ${eu.empresa}. Peça ao dono ou a um gestor da empresa para o ligar.`}
      >
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  if (!eu.papel) {
    return (
      <Aviso titulo="Sem acesso ao BOSS Saúde" texto="A sua conta ainda não tem um papel nesta casa. Peça a quem gere para lho atribuir em Gestão › Equipa.">
        <button type="button" className="btn btn-ghost" onClick={sair}>Sair</button>
      </Aviso>
    );
  }
  if (!papeis.includes(eu.papel) || (soQuemAtende && !eu.atende)) {
    return (
      <Aviso
        titulo="Este ecrã não é para o seu papel"
        texto={soQuemAtende && papeis.includes(eu.papel) ? "Este ecrã é de quem atende. Em Gestão › Equipa, marque que também atende." : `A sua conta entra como ${PAPEL[eu.papel].toLowerCase()}.`}
      >
        <Link href={inicioDe(eu)} className="btn btn-primary">Ir para o meu ecrã</Link>
      </Aviso>
    );
  }

  return (
    <>
      {BASE_DE_TESTES && (
        <p className="bg-strong px-4 py-1 text-center text-xs font-semibold text-on-strong print:hidden">Base de testes · as facturas aqui não são reais</p>
      )}
      {eu.demonstracao && (
        <p className="bg-strong px-4 py-1 text-center text-xs font-semibold text-on-strong print:hidden">Demonstração · casa e dados de exemplo</p>
      )}
      <header className="sticky top-0 z-30 border-b border-line bg-surface print:hidden">
        <div className="container-x flex h-14 items-center justify-between gap-3">
          <Link href={inicioDe(eu)} className="flex min-h-11 min-w-0 items-center gap-2.5">
            <Image src="/boss.png" alt="BOSS" width={96} height={96} className="h-8 w-8 rounded-lg" unoptimized />
            <span className="min-w-0">
              <span className="block truncate font-display text-[15px] leading-tight font-bold">{eu.casa?.nome ?? "BOSS Saúde"}</span>
              <span className="block truncate text-xs leading-tight text-muted">{eu.nome} · {papelDe(eu)}</span>
            </span>
          </Link>
          <span className="flex shrink-0 items-center gap-1">
            <a href={PAINEL_DO_BOSS} className="btn btn-ghost btn-sm min-h-11 min-w-11 shrink-0" aria-label="Ir para o BOSS">
              <LayoutGrid size={15} aria-hidden />
              <span className="hidden sm:inline">BOSS</span>
            </a>
            <BotaoTema classe="min-h-11 min-w-11" />
            <button type="button" onClick={sair} className="btn btn-ghost btn-sm min-h-11 min-w-11 shrink-0" aria-label="Sair da conta">
              <LogOut size={15} aria-hidden />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </span>
        </div>
        <Navegacao eu={eu} />
      </header>
      <FaixaSemRede />
      {eu.modulo === "suspenso" && (
        <div className="border-b border-line bg-danger-soft print:hidden" role="status">
          <p className="container-x py-2.5 text-sm font-medium text-danger">
            O plano da empresa já não inclui o BOSS Saúde. Pode atender e receber o que já estava marcado, mas não marcar de novo.{" "}
            {eu.gere_empresa ? <a className="font-bold underline" href={PLANOS_DO_BOSS}>Renovar ou subir de plano</a> : "Fale com o dono ou um gestor da empresa."}
          </p>
        </div>
      )}
      <main className="container-x flex-1 py-5">{children(eu)}</main>
    </>
  );
}
