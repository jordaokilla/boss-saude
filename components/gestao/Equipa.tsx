"use client";
// Gestão › Equipa: as pessoas da empresa no BOSS e o papel de cada uma no BOSS Saúde.
import { useState } from "react";
import { Pencil } from "lucide-react";
import { api, mensagem } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { PAPEL } from "@/lib/formato";
import { useSessao } from "@/lib/sessao";
import type { Eu, MembroEquipa, Papel } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { BTN_PEQUENO, Explica, Interruptor, LinhaInterruptor, Opcao, Vazio, useAccao } from "./comum";

const PAPEIS: { papel: Papel | null; nome: string; texto: string }[] = [
  { papel: null, nome: "Sem acesso", texto: "Não entra no BOSS Saúde." },
  { papel: "recepcao", nome: PAPEL.recepcao, texto: "Marca, regista a chegada e recebe; não vê dados de saúde." },
  { papel: "enfermagem", nome: PAPEL.enfermagem, texto: "Faz a triagem; vê os alertas e as medições." },
  { papel: "profissional", nome: PAPEL.profissional, texto: "Atende; vê a ficha das suas pessoas." },
  { papel: "gerente", nome: PAPEL.gerente, texto: "Gere a casa; não vê dados de saúde, a não ser que também atenda." },
];

const nomeDe = (m: MembroEquipa) => m.nome?.trim() || m.email || "Sem nome";

/** O papel que a pessoa tem de facto: quem gere a empresa é sempre gerente; sem linha activa, não entra. */
const papelDe = (m: MembroEquipa): Papel | null => (m.gere_empresa ? "gerente" : m.activo ? m.papel : null);

/** «Dr. · Clínica geral», para quem atende. */
const comoAtende = (m: MembroEquipa) => (m.atende ? [m.titulo, m.especialidade].filter(Boolean).join(" · ") : "");

function EtiquetaPapel({ m }: { m: MembroEquipa }) {
  const papel = papelDe(m);
  if (m.gere_empresa) return <span className="pill bg-strong text-on-strong">Gerente (gere a empresa)</span>;
  if (!papel) return <span className="pill">Sem acesso</span>;
  return <span className="pill bg-accent-soft text-accent-text">{papel === "gerente" && m.atende ? "Gerente · também atende" : PAPEL[papel]}</span>;
}

/** Diálogo para mudar o papel de uma pessoa e, para quem atende, o título e a especialidade. */
function Mudar({ membro, eu, onGuardado, onFechar }: { membro: MembroEquipa; eu: Eu; onGuardado: (lista: MembroEquipa[]) => Promise<void>; onFechar: () => void }) {
  const { ocupado, erro, correr } = useAccao();
  const [papel, setPapel] = useState<Papel | null>(papelDe(membro));
  const [atende, setAtende] = useState(membro.atende);
  const [titulo, setTitulo] = useState(membro.titulo ?? "");
  const [especialidade, setEspecialidade] = useState(membro.especialidade ?? "");
  const quemAtende = papel === "profissional" || (papel === "gerente" && atende);
  const aPropriaConta = membro.user_id === eu.user_id;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void correr(async () => {
          const lista = await api.equipaDefinir(membro.user_id, papel, {
            atende: papel === "gerente" && atende,
            titulo: quemAtende ? titulo.trim() || null : null,
            especialidade: quemAtende ? especialidade.trim() || null : null,
          });
          await onGuardado(lista);
        });
      }}
    >
      {membro.gere_empresa ? (
        <p className="rounded-xl bg-divider px-4 py-3 text-sm text-muted">
          {nomeDe(membro)} gere a empresa no BOSS e por isso é sempre gerente no BOSS Saúde.
        </p>
      ) : (
        <fieldset className="min-w-0 space-y-2" disabled={ocupado}>
          <legend className="field-label">Papel no BOSS Saúde</legend>
          {PAPEIS.map((p) => (
            <Opcao key={p.papel ?? "sem"} grupo="e-papel" nome={p.papel ?? "sem"} escolhida={papel === p.papel} onEscolher={() => setPapel(p.papel)} titulo={p.nome} texto={p.texto} compacta />
          ))}
        </fieldset>
      )}

      {papel === "gerente" && (
        <LinhaInterruptor
          titulo="Também atende"
          texto="Para quem gere e é médico ou esteticista: passa a ter agenda e a ver a ficha das pessoas que atende."
          ligado={atende}
          desligado={ocupado}
          onMudar={setAtende}
        />
      )}

      {quemAtende && (
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <div>
            <label className="field-label" htmlFor="e-titulo">Título</label>
            <input id="e-titulo" className="field" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Dr., Dra., Enf." maxLength={20} disabled={ocupado} />
          </div>
          <div>
            <label className="field-label" htmlFor="e-especialidade">Especialidade</label>
            <input id="e-especialidade" className="field" value={especialidade} onChange={(e) => setEspecialidade(e.target.value)} placeholder="Clínica geral, Pediatria, Esteticista" maxLength={80} disabled={ocupado} />
          </div>
          <p className="hint mt-0 sm:col-span-2">O título aparece antes do nome na agenda, nas receitas e nos atestados. Pode deixar os dois em branco.</p>
        </div>
      )}

      {aPropriaConta && !membro.gere_empresa && papel !== "gerente" && (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">É a sua conta. Com outro papel, deixa de poder abrir a Gestão.</p>
      )}

      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado}>{ocupado ? "A guardar…" : "Guardar"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

export function Equipa({ eu }: { eu: Eu }) {
  const { recarregar: recarregarSessao } = useSessao();
  const { dados: lista, erro, recarregar, definir } = useDados(() => api.equipa());
  const [aMudar, setAMudar] = useState<MembroEquipa | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState<{ user: string; texto: string } | null>(null);

  if (!lista) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;

  /** Quem gere a empresa liga ou desliga a sua agenda sem abrir o diálogo. */
  async function tambemAtende(m: MembroEquipa, atende: boolean) {
    setOcupado(true);
    setFalha(null);
    try {
      definir(await api.equipaDefinir(m.user_id, "gerente", { atende, titulo: m.titulo, especialidade: m.especialidade }));
      if (m.user_id === eu.user_id) await recarregarSessao();
    } catch (err) {
      setFalha({ user: m.user_id, texto: mensagem(err) });
    } finally {
      setOcupado(false);
    }
  }

  const ninguemAtende = !lista.some((m) => m.atende);

  return (
    <div className="space-y-4">
      <Explica>As pessoas são as da empresa no BOSS. Para juntar alguém novo, convide-o em app.boss.ao.</Explica>
      {erro && <Erro>{erro}</Erro>}
      {lista.length === 0 ? (
        <Vazio>Ainda não há pessoas na empresa. Convide-as em app.boss.ao e depois dê-lhes aqui um papel.</Vazio>
      ) : (
        <>
          {ninguemAtende && (
            <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent-text" role="status">
              Ainda ninguém atende. Dê o papel de Profissional a quem atende, para a agenda ter com quem marcar.
            </p>
          )}
          <ul className="card divide-y divide-divider px-4">
            {lista.map((m) => {
              const nome = nomeDe(m);
              const detalhe = [m.cargo, m.nome?.trim() ? m.email : null].filter(Boolean).join(" · ");
              const atendeComo = comoAtende(m);
              return (
                <li key={m.user_id} className="space-y-2 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="truncate text-[15px] font-semibold">
                        {nome}
                        {m.user_id === eu.user_id && <span className="font-normal text-muted"> (a sua conta)</span>}
                      </p>
                      <p className="truncate text-xs text-muted">{detalhe || "Sem cargo no BOSS"}</p>
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:w-auto sm:justify-end">
                      <span className={`flex flex-col items-start gap-1 sm:items-end ${m.gere_empresa ? "basis-full sm:basis-auto" : ""}`}>
                        <EtiquetaPapel m={m} />
                        {atendeComo && <span className="text-xs text-muted">{atendeComo}</span>}
                      </span>
                      {m.gere_empresa && (
                        <span className="inline-flex items-center gap-1 text-sm text-muted">
                          Também atende
                          <Interruptor ligado={m.atende} rotulo={`${nome} também atende`} desligado={ocupado} onMudar={(v) => tambemAtende(m, v)} />
                        </span>
                      )}
                      <button type="button" className={`${BTN_PEQUENO} btn-ghost`} disabled={ocupado} onClick={() => setAMudar(m)} aria-label={`Mudar o papel de ${nome}`}>
                        <Pencil size={14} aria-hidden />
                        Mudar
                      </button>
                    </div>
                  </div>
                  {falha?.user === m.user_id && <Erro>{falha.texto}</Erro>}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Folha aberta={!!aMudar} titulo={aMudar ? nomeDe(aMudar) : ""} onFechar={() => setAMudar(null)}>
        {aMudar && (
          <Mudar
            key={aMudar.user_id}
            membro={aMudar}
            eu={eu}
            onFechar={() => setAMudar(null)}
            onGuardado={async (nova) => {
              definir(nova);
              setFalha(null);
              const eraEu = aMudar.user_id === eu.user_id;
              setAMudar(null);
              if (eraEu) await recarregarSessao();
            }}
          />
        )}
      </Folha>
    </div>
  );
}
