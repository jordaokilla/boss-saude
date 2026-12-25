// Contas da Factura-Recibo emitida sem internet (lib/contingencia.ts), sem dependências, para se provarem à parte
// (base-de-testes/contingencia/contas.test.mjs). Têm de dar exactamente o que saude.pagar dá, porque o hash impresso
// no talão leva o total e o servidor grava a factura com os mesmos valores (public._contingencia_factura confere-os).

/** Uma marcação por pagar, como a cópia do aparelho a guarda (saude.contingencia_preparar). */
export interface LinhaPorPagar {
  marcacao_id: string;
  pessoa_id: string;
  dia: string;
  hora: string;
  estado: string;
  servico: string;
  profissional: string;
  produto: string;
  /** Preço sem IVA (o de agora no BOSS, com a promoção). */
  preco: number;
  taxa: number;
  isencao: string | null;
}

export interface LinhaDaFactura {
  produto: string;
  /** O que sai na factura (com «· parte do paciente (20%)» quando o seguro paga o resto). */
  nome: string;
  /** O nome do serviço, para a conta. */
  servico: string;
  marcacao: string;
  quantidade: 1;
  /** Preço unitário sem IVA (a parte da pessoa). */
  preco: number;
  taxa: number;
  isencao: string | null;
  subtotal: number;
  iva: number;
  /** O preço do serviço com IVA, antes do seguro (para a parte do seguro na conta). */
  cheio: number;
}

const cent = (v: number) => Math.round(v * 100) / 100;

/** saude._iva: IVA por excesso ao cêntimo, sobre a base arredondada. */
export function ivaDe(base: number, taxa: number): number {
  return Math.ceil(Math.round(Math.round(base * 100) * taxa * 100) / 10000) / 100;
}

/** saude._preco_final: o preço com IVA que a conta mostra. */
export function precoFinal(preco: number, taxa: number): number {
  const p = cent(preco);
  return cent(p + ivaDe(p, taxa));
}

/** A parte da pessoa de um preço sem IVA: round(preço × (100 − cobertura) / 100, 2), a meio para cima, como a base. */
export function parteDaPessoaSemIva(preco: number, cobertura: number): number {
  if (!(cobertura > 0)) return cent(preco);
  const p = Math.round(preco * 100);
  const fica = 10000 - Math.round(cobertura * 100);
  return Math.floor((p * fica + 5000) / 10000) / 100;
}

/** 80 → «20»; 87,5 → «12.5» (o texto que saude.pagar escreve na linha: rtrim de numeric(5,2), com ponto). */
export function textoDaParte(cobertura: number): string {
  return String(Math.round((100 - cobertura) * 100) / 100);
}

/**
 * As linhas da factura, uma por serviço, pela ordem da conta (dia e hora), como saude.pagar as faz. `regimeSemIva`: o
 * código do regime simplificado ou de exclusão; as linhas com IVA passam a 0 % com o mesmo total
 * (public.invoices_regime_sem_iva_na_emissao).
 */
export function linhasDaFactura(linhas: LinhaPorPagar[], cobertura: number, regimeSemIva: string | null = null): LinhaDaFactura[] {
  const ordem = [...linhas].sort((a, b) => a.dia.localeCompare(b.dia) || a.hora.localeCompare(b.hora));
  return ordem.map((l) => {
    const pu = cent(l.preco);
    const cheio = precoFinal(pu, l.taxa);
    const unit = parteDaPessoaSemIva(pu, cobertura);
    const iva = ivaDe(unit, l.taxa);
    const nome = cobertura > 0 ? `${l.servico} · parte do paciente (${textoDaParte(cobertura)}%)` : l.servico;
    const base = { produto: l.produto, nome, servico: l.servico, marcacao: l.marcacao_id, quantidade: 1 as const, cheio };
    if (regimeSemIva && l.taxa > 0) {
      const total = cent(unit + iva);
      return { ...base, preco: total, taxa: 0, isencao: regimeSemIva, subtotal: total, iva: 0 };
    }
    return { ...base, preco: unit, taxa: l.taxa, isencao: l.taxa === 0 ? l.isencao ?? null : null, subtotal: unit, iva };
  });
}

export function totaisDe(linhas: { subtotal: number; iva: number; cheio?: number }[]): { subtotal: number; iva: number; total: number; cheio: number } {
  const subtotal = cent(linhas.reduce((s, l) => s + l.subtotal, 0));
  const iva = cent(linhas.reduce((s, l) => s + l.iva, 0));
  const total = cent(subtotal + iva);
  return { subtotal, iva, total, cheio: cent(linhas.reduce((s, l) => s + (l.cheio ?? l.subtotal + l.iva), 0)) };
}

/** O texto do hash como public.generate_invoice_hash o monta (total com duas casas, numeric(15,2)). */
export function textoDoHash(data: string, numero: string, total: number, anterior: string | null): string {
  return `${data};${numero};${total.toFixed(2)};${anterior || "0"}`;
}

/** O dia em Luanda (a data da factura). */
export function hojeLuanda(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** NIF só com letras e algarismos, em maiúsculas, como a base o compara. */
export const soNif = (v: string) => v.replace(/[^0-9A-Za-z]/g, "").toUpperCase();

/**
 * O NIF escrito sem internet: tem de servir no BOSS quando a factura seguir (já vai impresso). Nulo se serve. A regra é
 * a de saude.cliente_criar (9 a 14 letras e algarismos), sem o NIF do consumidor final.
 */
export function problemaDoNif(nif: string): string | null {
  const n = soNif(nif);
  if (!n) return "Escreva o NIF do cliente.";
  if (n === "999999999") return "Esse é o NIF do consumidor final. Para uma factura sem NIF, use o cliente da pessoa.";
  if (!/^[0-9A-Z]{9,14}$/.test(n) || !/[0-9]/.test(n) || /^0+$/.test(n)) {
    return "O NIF não parece válido. Confirme: tem 9 a 14 letras e algarismos (10 algarismos numa empresa).";
  }
  return null;
}

/** O nome do cliente escrito sem internet, como a base o grava (espaços seguidos juntos), ou a frase se não servir. */
export function problemaDoNome(nome: string): string | null {
  const n = nome.trim().replace(/\s+/g, " ");
  if (n.length < 2) return "Escreva o nome do cliente (pessoa ou empresa).";
  if (n.length > 200) return "O nome do cliente é demasiado comprido.";
  return null;
}
