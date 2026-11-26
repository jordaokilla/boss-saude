import type { EstadoMarcacao, EstadoPagamento, Forma, Funcao, Papel, Prioridade, TipoCasa, TipoDocumento, ChaveAvaliacao } from "./tipos";

export function kz(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return "—";
  return `${new Intl.NumberFormat("pt-AO", { maximumFractionDigits: 2 }).format(valor)} Kz`;
}

/** «12 min», «1 h 05», a partir de uma data. */
export function ha(iso: string | null | undefined, agora: number): string {
  if (!iso) return "";
  const min = Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

/** «12 min», «1 h 05», a partir de um número de minutos. */
export function tempo(min: number | null | undefined): string {
  if (min === null || min === undefined) return "";
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

/** Hora de um instante, em Luanda: «09:04». */
export function hora(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-AO", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Luanda" }).format(new Date(iso));
}

/** O dia de hoje em Luanda, «AAAA-MM-DD» (o formato dos dias na base). */
export function hoje(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());
}

/** Soma dias a um dia «AAAA-MM-DD». */
export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** «Quinta-feira, 26 de Novembro» a partir de «AAAA-MM-DD». */
export function diaLongo(dia: string): string {
  const t = new Intl.DateTimeFormat("pt-AO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${dia}T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1).replace(/ de ([a-zç])/, (_, l: string) => ` de ${l.toUpperCase()}`);
}

/** «26/11/2026» a partir de «AAAA-MM-DD» ou de um instante. */
export function diaCurto(dia: string | null | undefined): string {
  if (!dia) return "";
  const d = dia.length === 10 ? new Date(`${dia}T12:00:00Z`) : new Date(dia);
  return new Intl.DateTimeFormat("pt-AO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: dia.length === 10 ? "UTC" : "Africa/Luanda" }).format(d);
}

export const PAPEL: Record<Papel, string> = { gerente: "Gerente", recepcao: "Recepção", enfermagem: "Enfermagem", profissional: "Profissional" };

export const TIPO_CASA: Record<TipoCasa, string> = { clinica: "Clínica ou consultório", estetica: "Centro de estética", ambas: "Clínica e estética" };

export const FUNCAO: Record<Funcao, { nome: string; texto: string }> = {
  triagem: { nome: "Triagem", texto: "A enfermagem mede os sinais vitais e dá a prioridade antes da consulta." },
  avaliacao: { nome: "Avaliação antes do tratamento", texto: "Perguntas de saúde e de pele; as contra-indicações de cada serviço avisam ou impedem." },
  receitas: { nome: "Receita, atestado e exames", texto: "Documentos com número próprio e um QR que confirma que são verdadeiros." },
  seguros: { nome: "Seguros", texto: "A pessoa paga a sua parte e o resto fica por cobrar à seguradora." },
  pacotes: { nome: "Pacotes de sessões", texto: "Vendem-se de uma vez e cada sessão feita desconta-se sozinha." },
  fotografias: { nome: "Fotografias de antes e depois", texto: "Chegam numa fase seguinte." },
  comissoes: { nome: "Comissões por profissional", texto: "Chegam numa fase seguinte." },
  produtos: { nome: "Cuidados em casa e venda de produtos", texto: "Chegam numa fase seguinte." },
  ia: { nome: "BOSS AI", texto: "Resumo antes do atendimento e notas ditadas. Só entra na ficha o que quem atende aceita." },
};

export const ESTADO: Record<EstadoMarcacao, string> = {
  marcada: "Por confirmar",
  confirmada: "Confirmada",
  chegou: "Aguarda a triagem",
  em_triagem: "Na triagem",
  espera: "À espera",
  em_atendimento: "A ser atendida",
  concluida: "Atendida",
  faltou: "Faltou",
  cancelada: "Cancelada",
};

export const PRIORIDADE: Record<Prioridade, string> = { normal: "Normal", prioritario: "Prioritário", urgente: "Urgente" };

export const PAGAMENTO: Record<Exclude<EstadoPagamento, null>, string> = { pago: "Pago", pacote: "Do pacote", sem_cobranca: "Sem cobrança", por_pagar: "Por pagar" };

export const FORMA: Record<Forma, string> = { numerario: "Numerário", multicaixa: "Multicaixa", transferencia: "Transferência" };

export const DOCUMENTO: Record<TipoDocumento, string> = { receita: "Receita", atestado: "Atestado", exames: "Pedido de exames" };

/** As perguntas da avaliação antes do tratamento, pela ordem em que se fazem. */
export const PERGUNTAS: { chave: ChaveAvaliacao; pergunta: string; curto: string }[] = [
  { chave: "gravidez", pergunta: "Está grávida?", curto: "Gravidez" },
  { chave: "amamentacao", pergunta: "Está a amamentar?", curto: "Amamentação" },
  { chave: "medicacao", pergunta: "Toma alguma medicação?", curto: "Medicação em curso" },
  { chave: "doencas", pergunta: "Tem alguma doença crónica?", curto: "Doença crónica" },
  { chave: "alergias", pergunta: "Tem alergias?", curto: "Alergias" },
  { chave: "cirurgia_recente", pergunta: "Fez alguma cirurgia há pouco tempo?", curto: "Cirurgia recente" },
  { chave: "implantes", pergunta: "Tem implantes ou próteses na zona a tratar?", curto: "Implantes ou próteses" },
  { chave: "manchas", pergunta: "A pele mancha com facilidade?", curto: "Tendência para manchas" },
  { chave: "queloides", pergunta: "Costuma fazer quelóides?", curto: "Tendência para quelóides" },
  { chave: "sol_recente", pergunta: "Esteve ao sol nos últimos dias?", curto: "Sol recente" },
];

/** A palavra da casa para quem é atendido: paciente (clínica) ou cliente (estética). */
export function quemEAtendido(tipo: TipoCasa | undefined, area?: "saude" | "estetica"): "paciente" | "cliente" {
  if (area) return area === "saude" ? "paciente" : "cliente";
  return tipo === "estetica" ? "cliente" : "paciente";
}

/** «34 anos», «8 meses» ou vazio. */
export function idade(p: { idade: number | null; nascimento: string | null }): string {
  if (p.idade === null || p.idade === undefined) return "";
  if (p.idade >= 1) return p.idade === 1 ? "1 ano" : `${p.idade} anos`;
  if (!p.nascimento) return "";
  const n = new Date(`${p.nascimento}T12:00:00Z`);
  const a = new Date();
  const meses = Math.max(0, (a.getUTCFullYear() - n.getUTCFullYear()) * 12 + a.getUTCMonth() - n.getUTCMonth());
  return meses === 1 ? "1 mês" : `${meses} meses`;
}
