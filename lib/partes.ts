// As contas do pagamento, em cêntimos para não haver erros de arredondamento: a parte da pessoa e a do seguro,
// e a divisão do pagamento por várias formas. A base volta a conferir tudo (saude.pagar): o que vale é o que
// ela devolve.
import type { Forma } from "./tipos";

/** 18 000,5 Kz → 1800050 cêntimos. */
export function centimos(valor: number): number {
  return Math.round(valor * 100);
}

/** «80», «80,5» → 80, 80.5. Nulo se não for uma percentagem de 0 a 100 com até duas casas. */
export function lerCobertura(texto: string): number | null {
  const limpo = texto.replace(/[\s%]/g, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpo)) return null;
  const n = Number(limpo);
  return n >= 0 && n <= 100 ? n : null;
}

/** 80 → «80»; 80.5 → «80,5» (para a caixa de texto e para as frases). */
export function escreverCobertura(cobertura: number): string {
  return String(cobertura).replace(".", ",");
}

/**
 * O que a pessoa paga de um serviço quando o seguro cobre `cobertura` por cento: preço × (100 − cobertura) / 100,
 * arredondado ao cêntimo (a meio, para cima, como a base). O resto do preço fica para o seguro.
 */
export function parteDaPessoa(precoCentimos: number, cobertura: number): number {
  const fica = 10000 - Math.round(cobertura * 100);
  return Math.floor((precoCentimos * fica + 5000) / 10000);
}

/** Uma parte do pagamento. `valor` nulo ou vazio = parte automática (reparte o que sobra por igual). */
export interface Parte {
  valor: string | null;
  forma: Forma | null;
}

export const MIN_PARTES = 2;
export const MAX_PARTES = 20;

export const parteNova = (): Parte => ({ valor: null, forma: null });

/** «7 950,50» → 795050 cêntimos. Nulo se não for um valor em kwanzas com até dois decimais. */
export function lerValor(texto: string): number | null {
  const limpo = texto.replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 100);
}

/** 795050 → «7950,5»; 795000 → «7950» (para a caixa de texto). */
export function escreverValor(valorCentimos: number): string {
  return String(valorCentimos / 100).replace(".", ",");
}

export interface Reparticao {
  /** Valor de cada parte em cêntimos (nulo quando não se consegue calcular). */
  valores: (number | null)[];
  /** O que falta distribuir (positivo) ou o que passa do total (negativo), em cêntimos. */
  diferenca: number;
  problema: "invalido" | "passa" | "falta" | null;
}

export function repartir(totalCentimos: number, partes: Parte[]): Reparticao {
  const manuais = partes.map((p) => (p.valor === null || p.valor.trim() === "" ? undefined : lerValor(p.valor)));
  if (manuais.some((m) => m === null || m === 0)) {
    return { valores: manuais.map((m) => m ?? null), diferenca: 0, problema: "invalido" };
  }
  const automaticas = manuais.filter((m) => m === undefined).length;
  const resto = totalCentimos - manuais.reduce<number>((t, m) => t + (m ?? 0), 0);
  if (automaticas === 0) {
    return { valores: manuais as number[], diferenca: resto, problema: resto === 0 ? null : resto > 0 ? "falta" : "passa" };
  }
  if (resto < automaticas) {
    return { valores: manuais.map((m) => m ?? null), diferenca: resto, problema: "passa" };
  }
  const base = Math.floor(resto / automaticas);
  let sobra = resto - base * automaticas;
  // Os cêntimos que não se dividem por igual vão para as últimas partes automáticas.
  const valores = [...manuais];
  for (let i = valores.length - 1; i >= 0; i--) {
    if (valores[i] !== undefined) continue;
    valores[i] = base + (sobra > 0 ? 1 : 0);
    if (sobra > 0) sobra--;
  }
  return { valores: valores as number[], diferenca: 0, problema: null };
}
