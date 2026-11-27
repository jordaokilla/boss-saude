"use client";
// Os lembretes da véspera: quem vem amanhã (ou hoje) e ainda não foi lembrado. Envia sempre uma pessoa da casa.
//
// O WhatsApp segue as regras contra o bloqueio dos números do BOSS, conferidas na base: só a quem já escreveu
// para o número da casa nos últimos 90 dias e não pediu para parar, um só lembrete por marcação, e devagar.
// Por isso o WhatsApp só se abre depois de a base aceitar o registo; a quem não cumpre, lembra-se por telefone.
import { useState } from "react";
import { Check, MessageCircle, Phone } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { diaLongo, hora, somarDias } from "@/lib/formato";
import type { EstadoWhatsApp, Lembrete, Lembretes as LembretesT } from "@/lib/tipos";
import { EtiquetaEstado } from "@/components/Etiquetas";
import { Erro, ErroDeCarga } from "@/components/Moldura";
import { QR } from "@/components/QR";

/** O endereço que abre o WhatsApp com a mensagem já escrita. */
const paraWhatsApp = (l: Lembrete) => `https://wa.me/${l.whatsapp}?text=${encodeURIComponent(l.mensagem)}`;

/** O que a pessoa envia para a casa, para passar a poder receber os lembretes. */
const PRIMEIRA_MENSAGEM = "Olá. Quero receber os lembretes das minhas marcações.";

/** Porque não se pode lembrar pelo WhatsApp (as regras que protegem o número da casa). */
const PORQUE: Record<Exclude<EstadoWhatsApp, "pode">, string> = {
  ja_enviado: "O lembrete desta marcação já seguiu pelo WhatsApp. Se a pessoa não respondeu, ligue-lhe.",
  sem_numero: "",
  nunca: "Ainda não escreveu para o WhatsApp da casa: lembre por telefone. Para receber os próximos pelo WhatsApp, peça-lhe que envie primeiro uma mensagem para o número da casa.",
  antiga: "Não escreve para o WhatsApp da casa há mais de 90 dias: lembre por telefone.",
  parou: "Pediu para não receber mensagens no WhatsApp: lembre por telefone.",
  sem_resposta: "Deixou os dois últimos lembretes sem resposta: lembre por telefone.",
  sem_telefone: "",
};

/** Quantos ainda faltam lembrar (as marcações já confirmadas não contam). */
export function porLembrar(l: LembretesT | null): number {
  return l ? l.itens.filter((i) => !i.lembrete_em && i.marcacao.estado === "marcada").length : 0;
}

function Linha({ l, ocupado, erro, onWhatsApp, onTelefone, onConfirmar }: {
  l: Lembrete;
  ocupado: boolean;
  erro: string | null;
  onWhatsApp: () => void;
  onTelefone: () => void;
  onConfirmar: () => void;
}) {
  const [aVer, setAVer] = useState(false);
  const m = l.marcacao;
  const porOnde = l.lembrete_via === "whatsapp" ? " pelo WhatsApp" : l.lembrete_via === "telefone" ? " por telefone" : "";
  const lembrada = l.lembrete_em ? `Lembrada às ${hora(l.lembrete_em)}${porOnde}${l.lembrete_por ? `, por ${l.lembrete_por}` : ""}` : null;
  const pode = l.whatsapp_estado === "pode" && !!l.whatsapp;
  const principal = !l.lembrete_em && m.estado === "marcada";
  const porque = l.whatsapp_estado === "pode" ? "" : PORQUE[l.whatsapp_estado];
  return (
    <li className="space-y-2.5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold break-words"><span className="font-display font-bold">{m.inicio}</span> · {m.pessoa.nome}</p>
          <p className="text-sm text-muted">{m.servico.nome} · {m.profissional.nome}</p>
          {lembrada && <p className="mt-0.5 flex items-start gap-1 text-xs font-semibold text-success"><Check size={14} className="mt-px shrink-0" aria-hidden />{lembrada}</p>}
        </div>
        <EtiquetaEstado estado={m.estado} />
      </div>
      <div className="flex flex-wrap gap-2">
        {pode && (
          <button type="button" className={`btn btn-sm min-h-11 flex-1 whitespace-nowrap ${principal ? "btn-primary" : "btn-ghost"}`} disabled={ocupado} onClick={onWhatsApp}>
            <MessageCircle size={16} aria-hidden />
            Lembrar pelo WhatsApp
          </button>
        )}
        {l.telefone && (
          <a href={`tel:${l.telefone.replace(/\s/g, "")}`} className={`btn btn-sm min-h-11 flex-1 whitespace-nowrap ${!pode && principal ? "btn-primary" : "btn-ghost"}`}>
            <Phone size={16} aria-hidden />
            Ligar para {l.telefone}
          </a>
        )}
        {m.estado === "marcada" && (
          <button type="button" className="btn btn-ghost btn-sm min-h-11 whitespace-nowrap" disabled={ocupado} onClick={onConfirmar}>Confirmar</button>
        )}
      </div>
      {!l.telefone && <p className="hint">Esta pessoa não tem telefone registado. Acrescente-o no perfil dela.</p>}
      {l.telefone && l.whatsapp_estado === "sem_telefone" && <p className="hint">Este número não serve para o WhatsApp. Ligue, ou corrija o telefone no perfil.</p>}
      {porque && <p className="hint">{porque}</p>}
      <Erro>{erro}</Erro>
      <div className="flex flex-wrap gap-x-5">
        {l.telefone && l.lembrete_via !== "telefone" && (
          <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50" disabled={ocupado} onClick={onTelefone}>
            Já liguei: registar
          </button>
        )}
        {pode && (
          <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink" aria-expanded={aVer} onClick={() => setAVer(!aVer)}>
            {aVer ? "Esconder a mensagem" : "Ver a mensagem"}
          </button>
        )}
      </div>
      {aVer && pode && <p className="rounded-xl bg-divider px-3.5 py-3 text-sm whitespace-pre-wrap">{l.mensagem}</p>}
    </li>
  );
}

/**
 * A folha dos lembretes. `dados` e `recarregar` vêm da Agenda (que mostra no botão quantos faltam);
 * `dia` é o que está escolhido aqui: amanhã (a véspera) ou hoje (quem ainda vem hoje).
 */
export function Lembretes({ hoje, dia, onDia, dados, erro, recarregar }: {
  hoje: string;
  dia: string;
  onDia: (dia: string) => void;
  dados: LembretesT | null;
  erro: string | null;
  recarregar: () => Promise<void>;
}) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [falha, setFalha] = useState<{ id: string; texto: string } | null>(null);
  const [comQR, setComQR] = useState(false);
  const amanha = somarDias(hoje, 1);

  async function correr(id: string, fn: () => Promise<unknown>): Promise<boolean> {
    setOcupado(id);
    setFalha(null);
    let ok = true;
    try {
      await fn();
    } catch (err) {
      ok = false;
      setFalha({ id, texto: mensagem(err) });
    }
    await recarregar();
    setOcupado(null);
    return ok;
  }

  /**
   * Pelo WhatsApp: primeiro a base confere as regras e regista; só depois se abre a conversa. O separador
   * abre-se já, em branco, para o navegador não o barrar como janela inesperada, e fecha-se se a base recusar.
   */
  async function peloWhatsApp(l: Lembrete) {
    const janela = window.open("", "_blank");
    const ok = await correr(l.marcacao.id, () => api.lembreteRegistar(l.marcacao.id, "whatsapp"));
    if (!ok) janela?.close();
    else (janela ?? window).location.assign(paraWhatsApp(l));
  }

  const doDia = dados && dados.dia === dia ? dados : null;
  const faltam = porLembrar(doDia);
  const semNumero = !!doDia && doDia.itens.some((i) => i.whatsapp_estado === "sem_numero");
  const haQuemNuncaEscreveu = !!doDia && doDia.itens.some((i) => i.whatsapp_estado === "nunca" || i.whatsapp_estado === "antiga");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="De que dia">
        {[{ d: amanha, nome: "Amanhã" }, { d: hoje, nome: "Hoje" }].map((o) => (
          <button key={o.d} type="button" aria-pressed={dia === o.d} onClick={() => onDia(o.d)} className={`tab min-h-11 justify-center ${dia === o.d ? "tab-on" : ""}`}>{o.nome}</button>
        ))}
      </div>
      <p className="text-sm text-muted">
        {diaLongo(dia)}. Lembre cada pessoa por telefone ou pelo WhatsApp. Quando ela responder, toque em «Confirmar».
      </p>
      <div className="rounded-xl bg-divider px-3.5 py-3 text-sm">
        <p className="font-semibold">Para o número da casa não ser bloqueado pelo WhatsApp</p>
        <p className="mt-0.5 text-muted">
          {semNumero
            ? "A casa ainda não tem um número de WhatsApp ligado ao BOSS, por isso os lembretes fazem-se por telefone. Depois de ligar o número no BOSS, o WhatsApp fica disponível para quem já vos escreveu."
            : "Só se lembra pelo WhatsApp quem já escreveu para o número da casa nos últimos 90 dias e não pediu para parar. Segue um lembrete por marcação, no máximo três por minuto. Aos outros, lembre por telefone."}
        </p>
        {doDia?.demonstracao && <p className="mt-1.5 text-muted">Nesta demonstração os telefones são de exemplo: a mensagem não chega a ninguém.</p>}
        {doDia?.casa_whatsapp && haQuemNuncaEscreveu && (
          <div className="mt-2">
            <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4" aria-expanded={comQR} onClick={() => setComQR(!comQR)}>
              {comQR ? "Esconder o código" : "Mostrar o código para a pessoa escrever primeiro"}
            </button>
            {comQR && (
              <div className="mt-1 flex flex-col items-center gap-2 rounded-xl bg-surface p-4 text-center">
                <QR texto={`https://wa.me/${doDia.casa_whatsapp}?text=${encodeURIComponent(PRIMEIRA_MENSAGEM)}`} tamanho={180} alt="Código QR para escrever ao WhatsApp da casa" />
                <p className="text-sm text-muted">A pessoa lê este código com a câmara do telemóvel e envia a mensagem que aparece. A partir daí pode receber os lembretes pelo WhatsApp.</p>
              </div>
            )}
          </div>
        )}
      </div>
      {!doDia ? (
        erro ? <ErroDeCarga erro={erro} onTentar={() => void recarregar()} /> : <p className="py-6 text-center text-sm text-muted" role="status">A procurar as marcações…</p>
      ) : doDia.itens.length === 0 ? (
        <p className="rounded-xl bg-divider px-4 py-3 text-[15px] text-muted">{dia === hoje ? "Hoje já não há marcações por começar." : "Ainda não há marcações para amanhã."}</p>
      ) : (
        <>
          <p className="text-[15px] font-semibold" role="status">
            {faltam === 0 ? "Está tudo lembrado ou confirmado." : faltam === 1 ? "Falta lembrar 1 pessoa." : `Falta lembrar ${faltam} pessoas.`}
          </p>
          <ul className="divide-y divide-divider border-t border-divider">
            {doDia.itens.map((l) => (
              <Linha
                key={l.marcacao.id}
                l={l}
                ocupado={ocupado !== null}
                erro={falha?.id === l.marcacao.id ? falha.texto : null}
                onWhatsApp={() => void peloWhatsApp(l)}
                onTelefone={() => void correr(l.marcacao.id, () => api.lembreteRegistar(l.marcacao.id, "telefone"))}
                onConfirmar={() => void correr(l.marcacao.id, () => api.confirmar(l.marcacao.id))}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
