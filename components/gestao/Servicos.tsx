"use client";
// Gestão › Serviços: os produtos do BOSS que a casa marca, com a duração, a sala, o aparelho, quem os faz e,
// na estética, as contra-indicações.
import { useState } from "react";
import { ArrowLeft, Pencil, Plus, Search, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import { useDados } from "@/lib/aoVivo";
import { kz, PERGUNTAS } from "@/lib/formato";
import type { Area, Casa, ChaveAvaliacao, NivelRegra, ProdutoBoss, Profissional, Sala, Servico } from "@/lib/tipos";
import { Carregar, Erro, ErroDeCarga } from "@/components/Moldura";
import { Folha } from "@/components/Folha";
import { AProcurar, BTN_PEQUENO, duracao, Escolha, Feito, inteiro, LinhaInterruptor, Topo, useAccao, useProcura, Vazio } from "./comum";

interface Dados { servicos: Servico[]; salas: Sala[]; profissionais: Profissional[] }

const AREA: Record<Area, string> = { saude: "Saúde", estetica: "Estética" };
const AREAS: { valor: Area; nome: string }[] = [{ valor: "saude", nome: AREA.saude }, { valor: "estetica", nome: AREA.estetica }];

/** As regras que um serviço tem (a base guarda só as que contam). */
const regrasDe = (s: Servico) => s.regras ?? {};
const quantasRegras = (s: Servico) => PERGUNTAS.filter((p) => regrasDe(s)[p.chave]).length;

// --------------------------------------------------- escolher o produto

function EscolherProduto({ onEscolher }: { onEscolher: (p: ProdutoBoss) => void }) {
  const [texto, setTexto] = useState("");
  const procura = texto.trim();
  const { lista, erro, aProcurar, recarregar } = useProcura((t) => api.produtosBoss(t || undefined), procura);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Os serviços são os produtos e serviços que já tem no BOSS. Para criar um novo ou mudar o preço e o IVA, faça-o em app.boss.ao, em Produtos.
      </p>
      <div>
        <label className="field-label" htmlFor="s-procura">Procurar nos produtos do BOSS</label>
        <div className="relative">
          <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input id="s-procura" type="text" inputMode="search" enterKeyHint="search" className="field pl-10" placeholder="Nome do produto ou serviço" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
        </div>
      </div>
      {erro && !lista ? (
        <ErroDeCarga erro={erro} onTentar={recarregar} />
      ) : !lista ? (
        <AProcurar texto="A ler o catálogo do BOSS…" />
      ) : (
        <>
          {erro && <Erro>{erro}</Erro>}
          {lista.length === 0 ? (
            <p className="text-sm text-muted">
              {procura
                ? "Nenhum produto com esse nome por juntar. Se já o criou no BOSS, veja se não está já na lista de serviços."
                : "Todos os produtos do BOSS já estão na lista de serviços. Crie produtos novos em app.boss.ao, em Produtos."}
            </p>
          ) : (
            <ul className={`divide-y divide-divider rounded-xl border border-line transition ${aProcurar ? "opacity-60" : ""}`} aria-busy={aProcurar}>
              {lista.map((p) => (
                <li key={p.product_id}>
                  <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-divider" onClick={() => onEscolher(p)}>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium">{p.nome}</span>
                      {p.categoria && <span className="block text-xs text-muted">{p.categoria}</span>}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold">{kz(p.preco)}</span>
                      {p.isento && <span className="block text-xs text-success">isento de IVA</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {lista.length >= 200 && <p className="hint">A lista mostra os primeiros 200 produtos. Escreva o nome para encontrar os outros.</p>}
        </>
      )}
    </div>
  );
}

// ------------------------------------------------- criar e mudar o serviço

function Formulario({ casa, dados, servico, produto, onTrocar, onGuardado, onFechar }: {
  casa: Casa;
  dados: Dados;
  /** A mudar um serviço que já existe. */
  servico?: Servico;
  /** A juntar um produto do BOSS. */
  produto?: ProdutoBoss;
  onTrocar?: () => void;
  onGuardado: (s: Servico) => void;
  onFechar: () => void;
}) {
  const { ocupado, erro, correr } = useAccao();
  const areaDaCasa: Area | null = casa.tipo === "clinica" ? "saude" : casa.tipo === "estetica" ? "estetica" : null;
  const [minutos, setMinutos] = useState(String(servico?.duracao_min ?? 30));
  const [area, setArea] = useState<Area | null>(servico?.area ?? areaDaCasa);
  const [sala, setSala] = useState(servico?.sala_id ?? "");
  const [aparelho, setAparelho] = useState(servico?.equipamento_id ?? "");
  // Quem já não atende sai da escolha: a base recusa um serviço com alguém que não atende.
  const [quem, setQuem] = useState<string[]>(() => (servico?.profissionais ?? []).filter((id) => dados.profissionais.some((p) => p.user_id === id)));
  const [activo, setActivo] = useState(servico?.activo_proprio ?? true);

  const salas = dados.salas.filter((s) => s.tipo === "sala" && (s.activa || s.id === servico?.sala_id));
  const aparelhos = dados.salas.filter((s) => s.tipo === "equipamento" && (s.activa || s.id === servico?.equipamento_id));
  const mostrarArea = areaDaCasa === null || (servico !== undefined && servico.area !== areaDaCasa);
  const nome = servico?.nome ?? produto?.nome ?? "";
  const preco = servico?.preco ?? produto?.preco ?? 0;
  const isento = servico?.isento ?? produto?.isento ?? false;
  const n = inteiro(minutos);
  const duracaoValida = n !== null && n >= 5 && n <= 480;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!duracaoValida || !area) return;
        void correr(async () => {
          const guardado = await api.servicoGuardar({
            id: servico?.id ?? null,
            product: servico ? null : produto?.product_id ?? null,
            duracao_min: n,
            area,
            // A categoria é a do produto no BOSS: este ecrã não a muda.
            categoria: null,
            sala: sala || null,
            equipamento: aparelho || null,
            visivel_online: servico?.visivel_online ?? true,
            activo,
            profissionais: quem.length > 0 ? quem : null,
          });
          onGuardado(guardado);
        });
      }}
    >
      <div className="flex items-start justify-between gap-3 rounded-xl bg-divider px-4 py-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">{nome}</p>
          <p className="text-sm text-muted">
            {kz(preco)}
            {isento && " · isento de IVA"}
          </p>
        </div>
        {onTrocar && (
          <button type="button" className={`${BTN_PEQUENO} btn-ghost shrink-0`} disabled={ocupado} onClick={onTrocar}>
            <ArrowLeft size={14} aria-hidden />
            Trocar
          </button>
        )}
      </div>

      <div>
        <label className="field-label" htmlFor="s-duracao">Duração, em minutos</label>
        <input id="s-duracao" className="field" type="number" inputMode="numeric" min={5} max={480} step={1} required value={minutos} onChange={(e) => setMinutos(e.target.value)} disabled={ocupado} />
        <p className="hint">De 5 a 480 minutos. É o tempo que a marcação ocupa na agenda.</p>
      </div>

      {mostrarArea && (
        <div>
          <Escolha nome="s-area" legenda="Área" opcoes={AREAS} valor={area} onMudar={setArea} desligado={ocupado} obrigatoria />
          {!area && <p className="hint">Escolha se o serviço é de saúde ou de estética.</p>}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="s-sala">Sala</label>
          <select id="s-sala" className="field" value={sala} onChange={(e) => setSala(e.target.value)} disabled={ocupado}>
            <option value="">Sem sala fixa</option>
            {salas.map((s) => (
              <option key={s.id} value={s.id}>{s.nome}{!s.activa ? " (desligada)" : ""}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="s-aparelho">Aparelho</label>
          <select id="s-aparelho" className="field" value={aparelho} onChange={(e) => setAparelho(e.target.value)} disabled={ocupado}>
            <option value="">Sem aparelho</option>
            {aparelhos.map((s) => (
              <option key={s.id} value={s.id}>{s.nome}{!s.activa ? " (desligado)" : ""}</option>
            ))}
          </select>
        </div>
        {aparelhos.length === 0 && <p className="hint mt-0 sm:col-span-2">Se o serviço precisa de um aparelho (um laser, um ecógrafo), crie-o primeiro em Salas.</p>}
      </div>

      <fieldset className="min-w-0" disabled={ocupado}>
        <legend className="field-label">Quem o faz</legend>
        {dados.profissionais.length === 0 ? (
          <p className="text-sm text-muted">Ainda ninguém atende. Em Equipa, dê o papel de Profissional a quem atende.</p>
        ) : (
          <>
            <ul className="divide-y divide-divider rounded-xl border border-line">
              {dados.profissionais.map((p) => (
                <li key={p.user_id}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2.5">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-accent"
                      checked={quem.includes(p.user_id)}
                      onChange={(e) => setQuem((v) => (e.target.checked ? [...v, p.user_id] : v.filter((id) => id !== p.user_id)))}
                    />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium">{p.nome}</span>
                      {p.especialidade && <span className="block text-xs text-muted">{p.especialidade}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="hint">{quem.length === 0 ? "Sem ninguém escolhido, faz o serviço qualquer pessoa que atende." : "Só as pessoas escolhidas aparecem ao marcar este serviço."}</p>
          </>
        )}
      </fieldset>

      {servico && (
        <LinhaInterruptor titulo="Ligado" texto="Desligado, o serviço deixa de aparecer para marcar. O que já está marcado fica." ligado={activo} desligado={ocupado} onMudar={setActivo} />
      )}

      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || !duracaoValida || !area}>{ocupado ? "A guardar…" : servico ? "Guardar" : "Juntar o serviço"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

/** Juntar um serviço: primeiro escolhe-se o produto do BOSS, depois diz-se como ele se marca. */
function Juntar({ casa, dados, onGuardado, onFechar }: { casa: Casa; dados: Dados; onGuardado: (s: Servico) => void; onFechar: () => void }) {
  const [produto, setProduto] = useState<ProdutoBoss | null>(null);
  if (!produto) return <EscolherProduto onEscolher={setProduto} />;
  return <Formulario key={produto.product_id} casa={casa} dados={dados} produto={produto} onTrocar={() => setProduto(null)} onGuardado={onGuardado} onFechar={onFechar} />;
}

// ----------------------------------------------------- contra-indicações

type Nivel = "nao" | NivelRegra;
const NIVEIS: { valor: Nivel; nome: string; cor?: string }[] = [
  { valor: "nao", nome: "Não conta" },
  { valor: "avisa", nome: "Avisa", cor: "border-accent bg-accent-soft text-accent-text" },
  { valor: "impede", nome: "Impede", cor: "border-danger bg-danger-soft text-danger" },
];

function Regras({ servico, onGuardado, onFechar }: { servico: Servico; onGuardado: (s: Servico) => void; onFechar: () => void }) {
  const { ocupado, erro, correr } = useAccao();
  const [niveis, setNiveis] = useState<Partial<Record<ChaveAvaliacao, NivelRegra>>>(() => {
    const actuais: Partial<Record<ChaveAvaliacao, NivelRegra>> = {};
    for (const p of PERGUNTAS) {
      const nivel = regrasDe(servico)[p.chave];
      if (nivel) actuais[p.chave] = nivel;
    }
    return actuais;
  });
  const [dias, setDias] = useState(String(regrasDe(servico).sol_dias ?? 14));
  const contaOSol = !!niveis.sol_recente;
  const n = inteiro(dias);
  const diasValidos = !contaOSol || (n !== null && n >= 1 && n <= 180);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!diasValidos) return;
        void correr(async () => {
          const regras: Record<string, "avisa" | "impede" | number | null> = {};
          for (const p of PERGUNTAS) regras[p.chave] = niveis[p.chave] ?? null;
          if (contaOSol && n !== null) regras.sol_dias = n;
          onGuardado(await api.servicoRegras(servico.id, regras));
        });
      }}
    >
      <p className="text-sm text-muted">As regras são definidas pela casa, com o seu responsável técnico. O BOSS aplica-as; não as inventa.</p>
      <p className="text-sm text-muted">
        <strong className="text-ink">Avisa</strong> mostra um aviso a quem marca e a quem atende. <strong className="text-ink">Impede</strong> não deixa marcar nem fazer a sessão.
      </p>
      <ul className="space-y-3">
        {PERGUNTAS.map((p) => (
          <li key={p.chave} className="space-y-2">
            <Escolha
              nome={`r-${p.chave}`}
              legenda={p.curto}
              opcoes={NIVEIS}
              valor={niveis[p.chave] ?? "nao"}
              desligado={ocupado}
              onMudar={(v) =>
                setNiveis((actuais) => {
                  const novas = { ...actuais };
                  if (v === "nao") delete novas[p.chave];
                  else novas[p.chave] = v;
                  return novas;
                })
              }
            />
            {p.chave === "sol_recente" && contaOSol && (
              <div>
                <label className="field-label" htmlFor="r-sol-dias">Dias de espera depois do sol</label>
                <input id="r-sol-dias" className="field" type="number" inputMode="numeric" min={1} max={180} step={1} required value={dias} onChange={(e) => setDias(e.target.value)} disabled={ocupado} />
                <p className="hint">De 1 a 180 dias, a contar do último dia ao sol.</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Erro>{erro}</Erro>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" className="btn btn-primary sm:flex-1" disabled={ocupado || !diasValidos}>{ocupado ? "A guardar…" : "Guardar as regras"}</button>
        <button type="button" className="btn btn-ghost sm:flex-1" disabled={ocupado} onClick={onFechar}>Cancelar</button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------ a lista

function Cartao({ s, dados, mostrarArea, comRegras, onMudar, onRegras }: { s: Servico; dados: Dados; mostrarArea: boolean; comRegras: boolean; onMudar: () => void; onRegras: () => void }) {
  const sala = dados.salas.find((x) => x.id === s.sala_id);
  const aparelho = dados.salas.find((x) => x.id === s.equipamento_id);
  const nomes = s.profissionais.map((id) => dados.profissionais.find((p) => p.user_id === id)?.nome).filter((x): x is string => !!x);
  const quem = s.profissionais.length === 0 ? "Qualquer pessoa que atende" : nomes.length > 0 ? nomes.join(", ") : "Ninguém dos escolhidos atende agora";
  const regras = quantasRegras(s);
  return (
    <li className={`card flex flex-col gap-3 p-4 ${s.activo ? "" : "opacity-75"}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 font-display text-base leading-snug font-bold">{s.nome}</h3>
        {!s.activo && <span className="pill shrink-0">{s.activo_proprio ? "Produto desligado no BOSS" : "Desligado"}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {mostrarArea && <span className="pill bg-accent-soft text-accent-text">{AREA[s.area]}</span>}
        <span className="pill">{duracao(s.duracao_min)}</span>
        {s.isento && <span className="pill bg-success-soft text-success">isento de IVA</span>}
      </div>
      <p className="font-display text-lg font-bold">{kz(s.preco)}</p>
      <dl className="space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Sala</dt>
          <dd className="min-w-0">{sala ? `${sala.nome}${sala.activa ? "" : " (desligada)"}` : "Sem sala fixa"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Aparelho</dt>
          <dd className="min-w-0">{aparelho ? `${aparelho.nome}${aparelho.activa ? "" : " (desligado)"}` : "Sem aparelho"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Quem o faz</dt>
          <dd className="min-w-0">{quem}</dd>
        </div>
      </dl>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <button type="button" className={`${BTN_PEQUENO} btn-ghost`} onClick={onMudar} aria-label={`Mudar ${s.nome}`}>
          <Pencil size={14} aria-hidden />
          Mudar
        </button>
        {comRegras && (
          <button type="button" className={`${BTN_PEQUENO} btn-ghost`} onClick={onRegras} aria-label={`Contra-indicações de ${s.nome}`}>
            <ShieldAlert size={14} aria-hidden />
            Contra-indicações{regras > 0 ? ` (${regras})` : ""}
          </button>
        )}
      </div>
    </li>
  );
}

type Aberta = { modo: "juntar" } | { modo: "mudar"; servico: Servico } | { modo: "regras"; servico: Servico } | null;

export function Servicos({ casa }: { casa: Casa }) {
  const { dados, erro, recarregar, definir } = useDados<Dados>(async () => {
    const [servicos, salas, profissionais] = await Promise.all([api.servicos(true), api.salas(), api.profissionais()]);
    return { servicos, salas, profissionais };
  });
  const [aberta, setAberta] = useState<Aberta>(null);
  const [feito, setFeito] = useState<string | null>(null);

  if (!dados) return erro ? <ErroDeCarga erro={erro} onTentar={recarregar} /> : <Carregar />;

  const guardado = (s: Servico, texto: string) => {
    const existe = dados.servicos.some((x) => x.id === s.id);
    definir({ ...dados, servicos: existe ? dados.servicos.map((x) => (x.id === s.id ? s : x)) : [...dados.servicos, s] });
    setAberta(null);
    setFeito(texto);
  };
  const abrir = (a: Aberta) => {
    setFeito(null);
    setAberta(a);
  };

  const agrupar = casa.tipo === "ambas";
  const grupos: { area: Area | null; lista: Servico[] }[] = agrupar
    ? AREAS.map((a) => ({ area: a.valor, lista: dados.servicos.filter((s) => s.area === a.valor) })).filter((g) => g.lista.length > 0)
    : [{ area: null, lista: dados.servicos }];
  const titulo = aberta?.modo === "juntar" ? "Juntar um serviço" : aberta?.modo === "mudar" ? "Mudar o serviço" : aberta?.modo === "regras" ? `Contra-indicações: ${aberta.servico.nome}` : "";

  return (
    <div className="space-y-4">
      <Topo
        accao={
          <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => abrir({ modo: "juntar" })}>
            <Plus size={18} aria-hidden />
            Juntar um serviço
          </button>
        }
      >
        Os serviços são os produtos e serviços que já tem no BOSS. Para criar um novo ou mudar o preço e o IVA, faça-o em app.boss.ao, em Produtos.
      </Topo>
      {erro && <Erro>{erro}</Erro>}
      <Feito>{feito}</Feito>

      {dados.servicos.length === 0 ? (
        <Vazio>Ainda não há serviços. Junte o primeiro a partir dos produtos do BOSS e diga quanto tempo demora, para se poder marcar na agenda.</Vazio>
      ) : (
        grupos.map((g) => (
          <section key={g.area ?? "todos"} className="space-y-3" aria-label={g.area ? AREA[g.area] : "Serviços"}>
            {g.area ? (
              <h2 className="font-display text-base font-bold">
                {AREA[g.area]} <span className="text-sm font-normal text-muted">· {g.lista.length === 1 ? "1 serviço" : `${g.lista.length} serviços`}</span>
              </h2>
            ) : (
              <h2 className="sr-only">Lista de serviços</h2>
            )}
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.lista.map((s) => (
                <Cartao
                  key={s.id}
                  s={s}
                  dados={dados}
                  mostrarArea={!agrupar}
                  comRegras={s.area === "estetica" && !!casa.funcoes.avaliacao}
                  onMudar={() => abrir({ modo: "mudar", servico: s })}
                  onRegras={() => abrir({ modo: "regras", servico: s })}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      <Folha aberta={!!aberta} titulo={titulo} onFechar={() => setAberta(null)}>
        {aberta?.modo === "juntar" && <Juntar casa={casa} dados={dados} onFechar={() => setAberta(null)} onGuardado={(s) => guardado(s, `${s.nome} já está na lista de serviços.`)} />}
        {aberta?.modo === "mudar" && (
          <Formulario key={aberta.servico.id} casa={casa} dados={dados} servico={aberta.servico} onFechar={() => setAberta(null)} onGuardado={(s) => guardado(s, `${s.nome} foi guardado.`)} />
        )}
        {aberta?.modo === "regras" && (
          <Regras key={aberta.servico.id} servico={aberta.servico} onFechar={() => setAberta(null)} onGuardado={(s) => guardado(s, `As contra-indicações de ${s.nome} foram guardadas.`)} />
        )}
      </Folha>
    </div>
  );
}
