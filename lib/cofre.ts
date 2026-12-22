"use client";
/**
 * O cofre da Saúde no aparelho: os dados de saúde que podem ficar para trabalhar sem internet (decisão do Jordão,
 * 22/12/2026: «Sim, cifradas e só do dia»).
 *
 *  - Tudo o que aqui entra vai cifrado (AES-GCM, 256 bits) com uma chave do dia, desta pessoa e desta empresa (o
 *    âmbito). A chave é criada pelo próprio navegador e marcada como não exportável: o código da página usa-a, mas
 *    nem ele a consegue ler nem copiar.
 *  - As cópias (fichas, triagens e atendimentos de hoje) só se lêem no próprio dia; no dia seguinte apagam-se, com a
 *    chave desse dia.
 *  - O que foi escrito sem internet e ainda não seguiu (triagem, notas) fica cifrado à parte e sai do aparelho logo
 *    que o servidor responde. Se o dia muda antes disso, a chave desse dia fica até o envio sair, para o trabalho da
 *    pessoa não se perder.
 *  - Ao sair da conta, sai tudo (as cópias, os envios e as chaves), com as outras cópias do âmbito (`apagarCopias`).
 *
 * Limite honesto: a chave vive no mesmo aparelho, guardada pelo navegador no perfil (não em hardware). «Não
 * exportável» só impede o código da página de a ler. Protege contra outra conta BOSS no mesmo aparelho, contra
 * ler os dados guardados a olho e limita-os ao dia; NÃO protege contra quem copie o perfil inteiro do navegador
 * (a chave vai junto) nem contra quem use o aparelho com a sessão aberta. O que reduz esse risco: disco do aparelho
 * cifrado (vem ligado nos telemóveis com código; no Windows, BitLocker), ecrã bloqueado com código e sair da conta
 * no fim do turno. Sem WebCrypto (página sem https ou navegador muito antigo), nada de saúde se guarda.
 */
import { hoje } from "./formato";
import { apagar, escrever, ler, todos } from "./sem-rede/armazem";
import { ambitoActual } from "./sem-rede/copias";

interface Cifrado {
  dia: string;
  /** Quando foi lido do servidor ou escrito (ms). */
  em: number;
  iv: Uint8Array<ArrayBuffer>;
  cifra: ArrayBuffer;
}

const temCripto = () => typeof crypto !== "undefined" && !!crypto.subtle;
const chaveDaChave = (a: string, dia: string) => `${a}|cofre-chave:${dia}`;
const chaveCopia = (a: string, chave: string) => `${a}|cofre:${chave}`;
const chaveEnvio = (a: string, ref: string) => `${a}|cofre-envio:${ref}`;

async function chaveDoDia(a: string, dia: string, criar: boolean): Promise<CryptoKey | null> {
  const guardada = await ler<CryptoKey>("copias", chaveDaChave(a, dia));
  if (guardada || !criar) return guardada;
  const nova = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await escrever("copias", chaveDaChave(a, dia), nova);
  return nova;
}

async function cifrar(a: string, dados: unknown): Promise<Cifrado | null> {
  if (!temCripto()) return null;
  const dia = hoje();
  const chave = await chaveDoDia(a, dia, true);
  if (!chave) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifra = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, new TextEncoder().encode(JSON.stringify(dados)));
  return { dia, em: Date.now(), iv, cifra };
}

async function decifrar<T>(a: string, c: Cifrado): Promise<T | null> {
  if (!temCripto()) return null;
  const chave = await chaveDoDia(a, c.dia, false);
  if (!chave) return null;
  try {
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: c.iv }, chave, c.cifra);
    return JSON.parse(new TextDecoder().decode(claro)) as T;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ cópias do dia

/** Guarda uma cópia cifrada (só se lê hoje). Sem âmbito ou sem WebCrypto, não guarda nada. */
export async function guardarCifrado(chave: string, dados: unknown): Promise<void> {
  const a = ambitoActual();
  if (!a) return;
  const c = await cifrar(a, dados);
  // A sessão pode ter terminado enquanto se cifrava: nada volta a entrar depois de sair da conta.
  if (c && ambitoActual() === a) await escrever("copias", chaveCopia(a, chave), c);
}

/** A cópia de hoje, ou nulo (outro dia, outra pessoa, sem cópia). */
export async function lerCifrado<T>(chave: string): Promise<{ dados: T; em: number } | null> {
  const a = ambitoActual();
  if (!a) return null;
  const c = await ler<Cifrado>("copias", chaveCopia(a, chave));
  if (!c || c.dia !== hoje()) return null;
  const dados = await decifrar<T>(a, c);
  return dados === null ? null : { dados, em: c.em };
}

export async function apagarCifrado(chave: string): Promise<void> {
  const a = ambitoActual();
  if (a) await apagar("copias", chaveCopia(a, chave));
}

// ------------------------------------------------------------------ o que segue para o servidor

/** Guarda o que foi escrito sem internet (triagem, notas) até seguir. `ref` liga-o à acção da fila. */
export async function guardarEnvio(ref: string, dados: unknown): Promise<boolean> {
  const a = ambitoActual();
  if (!a) return false;
  const c = await cifrar(a, dados);
  if (!c) return false;
  await escrever("copias", chaveEnvio(a, ref), c);
  return true;
}

export async function lerEnvio<T>(ref: string): Promise<T | null> {
  const a = ambitoActual();
  if (!a) return null;
  const c = await ler<Cifrado>("copias", chaveEnvio(a, ref));
  return c ? decifrar<T>(a, c) : null;
}

export async function apagarEnvio(ref: string): Promise<void> {
  const a = ambitoActual();
  if (a) await apagar("copias", chaveEnvio(a, ref));
}

/** Há WebCrypto: dá para guardar dados de saúde cifrados neste aparelho. */
export const cofreDisponivel = temCripto;

// ------------------------------------------------------------------ fim do dia

/**
 * Apaga as cópias de outros dias e as chaves que já não servem (de outro dia e sem nenhum envio por seguir).
 * Chamado ao preparar a sessão e de tempos a tempos.
 */
export async function arrumarCofre(): Promise<void> {
  const a = ambitoActual();
  if (!a) return;
  const dia = hoje();
  const copias = await todos<Cifrado>("copias", `${a}|cofre:`);
  for (const c of copias) if (c.valor?.dia !== dia) await apagar("copias", c.chave);
  const envios = await todos<Cifrado>("copias", `${a}|cofre-envio:`);
  const diasPorEnviar = new Set(envios.map((e) => e.valor?.dia));
  const chaves = await todos<CryptoKey>("copias", `${a}|cofre-chave:`);
  for (const k of chaves) {
    const d = k.chave.slice(`${a}|cofre-chave:`.length);
    if (d !== dia && !diasPorEnviar.has(d)) await apagar("copias", k.chave);
  }
}
