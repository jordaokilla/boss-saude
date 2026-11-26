"use client";
import { supabase, supabasePublico } from "./supabase";
import type {
  Acesso, Agenda, AvaliacaoDados, Avaliacao, AvisoReceita, AvisosAvaliacao, Atendimento, Cliente, Conta, ContaDoDia, ContextoAtendimento,
  Documento, DocumentoImpressao, DocumentoPublico, DocumentoResumo, Eu, FechoDoDia, Ficha, Fila, Forma, Funcao, HorasLivres, Marcacao,
  Medicamento, MembroEquipa, NotasDados, Pacote, Pagamento, Papel, Pessoa, PessoaDados, PessoaResumo, ProdutoBoss, Profissional,
  Recibo, Sala, Seguradora, Seguro, SeguroPorCobrar, Servico, TipoCasa, TipoDocumento, Triagem, TriagemDados, VezPublica,
} from "./tipos";

/** Mensagem para a pessoa: a da base (já em português) ou uma genérica quando a falha é de rede. */
export function mensagem(err: unknown): string {
  const m = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  if (!m || /fetch|network|Failed to|Load failed/i.test(m)) return "Sem ligação ao servidor. Verifique a internet e tente de novo.";
  if (/JWT|token/i.test(m)) return "A sessão terminou. Entre de novo.";
  return m;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().schema("saude").rpc(fn, args);
  if (error) throw new Error(mensagem(error));
  return data as T;
}

async function rpcPublico<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabasePublico().schema("saude").rpc(fn, args);
  if (error) throw new Error(mensagem(error));
  return data as T;
}

/** Módulos da empresa no BOSS (esquema public): desligar o BOSS Saúde. Ligar faz-se por `api.activar`. */
export async function desligarModulo(): Promise<void> {
  const { error } = await supabase().rpc("company_module_deactivate", { p_module: "saude" });
  if (error) throw new Error(mensagem(error));
}

/**
 * Todas as leituras e escritas passam por funções do esquema `saude`, que conferem o papel de quem chama.
 * Nenhuma tabela se lê directamente (só o aviso `saude.sinais`, em `lib/aoVivo.ts`).
 */
export const api = {
  // --- a casa
  eu: () => rpc<Eu | null>("eu"),
  activar: (nome: string, tipo: TipoCasa) => rpc<Eu>("activar", { p_nome: nome, p_tipo: tipo }),
  /** `funcoes`: só as que mudam; `null` numa função volta ao que o tipo de casa dá. */
  casaGuardar: (d: { nome?: string; tipo?: TipoCasa; funcoes?: Partial<Record<Funcao, boolean | null>>; largura_talao?: 58 | 80 }) =>
    rpc<Eu>("casa_guardar", { p_nome: d.nome ?? null, p_tipo: d.tipo ?? null, p_funcoes: d.funcoes ?? null, p_largura_talao: d.largura_talao ?? null }),

  /** Só na empresa de demonstração: volta a pôr as pessoas, a fila e as marcações de exemplo. */
  demoRepor: () => rpc<Eu>("demo_repor"),

  // --- equipa, salas e serviços
  equipa: () => rpc<MembroEquipa[]>("equipa_lista"),
  /** Papel nulo tira a pessoa do BOSS Saúde. `atende`: um gerente que também tem agenda. */
  equipaDefinir: (user: string, papel: Papel | null, d?: { atende?: boolean; titulo?: string | null; especialidade?: string | null }) =>
    rpc<MembroEquipa[]>("equipa_definir", { p_user: user, p_papel: papel, p_atende: d?.atende ?? false, p_titulo: d?.titulo ?? null, p_especialidade: d?.especialidade ?? null }),
  profissionais: () => rpc<Profissional[]>("profissionais"),
  salas: () => rpc<Sala[]>("salas"),
  salaGuardar: (id: string | null, nome: string, tipo: "sala" | "equipamento" = "sala", activa = true) =>
    rpc<Sala[]>("sala_guardar", { p_id: id, p_nome: nome, p_tipo: tipo, p_activa: activa }),
  produtosBoss: (texto?: string) => rpc<ProdutoBoss[]>("produtos_boss", { p_texto: texto ?? null }),
  servicos: (todos = false) => rpc<Servico[]>("servicos", { p_todos: todos }),
  /** Criar: `id` nulo e `product` o produto do BOSS. Mudar: `id` e `product` nulo. */
  servicoGuardar: (d: { id: string | null; product: string | null; duracao_min: number; area: "saude" | "estetica"; categoria?: string | null; sala?: string | null; equipamento?: string | null; visivel_online?: boolean; activo?: boolean; profissionais?: string[] | null }) =>
    rpc<Servico>("servico_guardar", {
      p_id: d.id, p_product: d.product, p_duracao_min: d.duracao_min, p_area: d.area, p_categoria: d.categoria ?? null, p_sala: d.sala ?? null,
      p_equipamento: d.equipamento ?? null, p_visivel_online: d.visivel_online ?? true, p_activo: d.activo ?? true, p_profissionais: d.profissionais ?? null,
    }),
  /** Contra-indicações do serviço; `null` numa chave tira a regra. */
  servicoRegras: (servico: string, regras: Record<string, "avisa" | "impede" | number | null>) => rpc<Servico>("servico_regras", { p_servico: servico, p_regras: regras }),

  // --- pessoas
  pessoas: (texto?: string) => rpc<PessoaResumo[]>("pessoas", { p_texto: texto ?? null }),
  pessoa: (id: string) => rpc<Pessoa>("pessoa", { p_pessoa: id }),
  pessoaGuardar: (d: PessoaDados) => rpc<Pessoa>("pessoa_guardar", { p: d }),
  pessoaSeguro: (pessoa: string, seguradora: string | null, numero?: string | null) => rpc<Seguro | null>("pessoa_seguro", { p_pessoa: pessoa, p_seguradora: seguradora, p_numero: numero ?? null }),

  // --- agenda
  agenda: (dia?: string, profissional?: string | null) => rpc<Agenda>("agenda", { p_dia: dia ?? null, p_profissional: profissional ?? null }),
  horasLivres: (servico: string, dia: string, profissional?: string | null) => rpc<HorasLivres[]>("horas_livres", { p_servico: servico, p_dia: dia, p_profissional: profissional ?? null }),
  marcar: (d: { pessoa: string; servico: string; profissional: string; dia: string; inicio: string; nota?: string | null }) =>
    rpc<Marcacao>("marcar", { p_pessoa: d.pessoa, p_servico: d.servico, p_profissional: d.profissional, p_dia: d.dia, p_inicio: d.inicio, p_nota: d.nota ?? null }),
  remarcar: (marcacao: string, dia: string, inicio: string, profissional?: string | null) => rpc<Marcacao>("remarcar", { p_marcacao: marcacao, p_dia: dia, p_inicio: inicio, p_profissional: profissional ?? null }),
  confirmar: (marcacao: string) => rpc<Marcacao>("confirmar", { p_marcacao: marcacao }),
  cancelar: (marcacao: string, motivo?: string) => rpc<void>("cancelar", { p_marcacao: marcacao, p_motivo: motivo ?? null }),
  /** A pessoa chegou: recebe a senha e a chave de «a sua vez». */
  chegada: (marcacao: string) => rpc<Marcacao>("chegada", { p_marcacao: marcacao }),
  faltou: (marcacao: string) => rpc<void>("faltou", { p_marcacao: marcacao }),

  // --- fila e triagem
  fila: () => rpc<Fila>("fila"),
  triagemAbrir: (marcacao: string) => rpc<{ marcacao: Marcacao; alertas: import("./tipos").Alertas; triagem: Triagem | null; sinais: Triagem[] }>("triagem_abrir", { p_marcacao: marcacao }),
  triagemGuardar: (marcacao: string, d: TriagemDados) => rpc<{ marcacao: Marcacao; triagem: Triagem }>("triagem_guardar", { p_marcacao: marcacao, p: d }),

  // --- atendimento (consulta ou sessão)
  chamar: (marcacao: string) => rpc<ContextoAtendimento>("chamar", { p_marcacao: marcacao }),
  atendimento: (marcacao: string) => rpc<ContextoAtendimento>("atendimento", { p_marcacao: marcacao }),
  /** Só as chaves enviadas mudam. */
  atendimentoGuardar: (marcacao: string, d: NotasDados) => rpc<Atendimento>("atendimento_guardar", { p_marcacao: marcacao, p: d }),
  atendimentoConcluir: (marcacao: string, d?: NotasDados | null) => rpc<ContextoAtendimento>("atendimento_concluir", { p_marcacao: marcacao, p: d ?? null }),
  emenda: (marcacao: string, texto: string) => rpc<Atendimento>("emenda", { p_marcacao: marcacao, p_texto: texto }),
  sessaoAssinar: (marcacao: string, nome: string) => rpc<Atendimento>("sessao_assinar", { p_marcacao: marcacao, p_nome: nome }),

  // --- ficha de saúde
  ficha: (pessoa: string) => rpc<Ficha>("ficha", { p_pessoa: pessoa }),
  fichaGuardar: (pessoa: string, d: Partial<{ alergias: string[]; condicoes: string[]; medicacao: string | null; grupo_sanguineo: string | null; gravida: boolean; cirurgias: string | null; familia: string | null; fototipo: number | null; tipo_pele: string | null; notas: string | null }>) =>
    rpc<Ficha>("ficha_guardar", { p_pessoa: pessoa, p: d }),
  /** Acesso de urgência a uma pessoa que não é de quem chama: exige o motivo, vale uma hora e fica registado. */
  fichaUrgente: (pessoa: string, motivo: string) => rpc<Ficha>("ficha_urgente", { p_pessoa: pessoa, p_motivo: motivo }),
  acessos: (pessoa?: string | null, urgentes = false) => rpc<Acesso[]>("acessos", { p_pessoa: pessoa ?? null, p_urgentes: urgentes }),

  // --- avaliação (estética)
  avaliacaoGuardar: (pessoa: string, d: AvaliacaoDados, marcacao?: string | null) =>
    rpc<{ avaliacao: Avaliacao; avisos: AvisosAvaliacao | null }>("avaliacao_guardar", { p_pessoa: pessoa, p: d, p_marcacao: marcacao ?? null }),

  // --- receita, atestado e exames
  documentoEmitir: (marcacao: string, tipo: TipoDocumento, conteudo: Record<string, unknown>) => rpc<Documento>("documento_emitir", { p_marcacao: marcacao, p_tipo: tipo, p_conteudo: conteudo }),
  documentoAnular: (documento: string, motivo: string) => rpc<Documento>("documento_anular", { p_documento: documento, p_motivo: motivo }),
  documentos: (pessoa: string) => rpc<DocumentoResumo[]>("documentos", { p_pessoa: pessoa }),
  documento: (id: string) => rpc<DocumentoImpressao>("documento", { p_documento: id }),
  medicamentos: (texto?: string) => rpc<Medicamento[]>("medicamentos", { p_texto: texto ?? null }),
  medicamentoGuardar: (id: string | null, nome: string, familia?: string | null, activo = true) => rpc<Medicamento[]>("medicamento_guardar", { p_id: id, p_nome: nome, p_familia: familia ?? null, p_activo: activo }),
  receitaAvisos: (pessoa: string, medicamentos: string[]) => rpc<AvisoReceita[]>("receita_avisos", { p_pessoa: pessoa, p_medicamentos: medicamentos }),

  // --- conta e pagamento
  clientes: (texto: string) => rpc<Cliente[]>("clientes", { p_texto: texto }),
  clienteCriar: (pessoa: string, nif: string) => rpc<Cliente>("cliente_criar", { p_pessoa: pessoa, p_nif: nif }),
  seguradoras: () => rpc<Seguradora[]>("seguradoras"),
  seguradoraGuardar: (id: string | null, cliente: string | null, cobertura: number, activa = true) => rpc<Seguradora[]>("seguradora_guardar", { p_id: id, p_cliente: cliente, p_cobertura: cobertura, p_activa: activa }),
  pacotes: (todos = false) => rpc<Pacote[]>("pacotes", { p_todos: todos }),
  /** `preco`: o do pacote inteiro, sem IVA. */
  pacoteGuardar: (d: { id: string | null; servico: string | null; nome: string; sessoes: number; preco: number; validade_dias?: number | null; activo?: boolean }) =>
    rpc<Pacote>("pacote_guardar", { p_id: d.id, p_servico: d.servico, p_nome: d.nome, p_sessoes: d.sessoes, p_preco: d.preco, p_validade_dias: d.validade_dias ?? null, p_activo: d.activo ?? true }),
  conta: (pessoa: string) => rpc<Conta>("conta", { p_pessoa: pessoa }),
  /**
   * Recebe e emite a Factura-Recibo. `marcacoes` nulo = tudo o que está por pagar; `[]` = só os pacotes.
   * Paga de uma forma: `forma`. De várias: `partes` (somam o total). `cobertura`: a percentagem do seguro.
   */
  pagar: (pessoa: string, d: { forma?: Forma | null; marcacoes?: string[] | null; pacotes?: string[] | null; cliente?: string | null; partes?: Pagamento[] | null; cobertura?: number | null }) =>
    rpc<Recibo>("pagar", { p_pessoa: pessoa, p_forma: d.forma ?? null, p_marcacoes: d.marcacoes ?? null, p_pacotes: d.pacotes ?? null, p_cliente: d.cliente ?? null, p_partes: d.partes ?? null, p_cobertura: d.cobertura ?? null }),
  semCobranca: (marcacao: string, motivo: string) => rpc<Marcacao>("sem_cobranca", { p_marcacao: marcacao, p_motivo: motivo }),
  contasDoDia: (dia?: string) => rpc<ContaDoDia[]>("contas_do_dia", { p_dia: dia ?? null }),
  fechoDoDia: (dia?: string) => rpc<FechoDoDia>("fecho_do_dia", { p_dia: dia ?? null }),
  segurosPorCobrar: () => rpc<SeguroPorCobrar[]>("seguros_por_cobrar"),
};

/** As duas páginas sem login: «a sua vez» e a confirmação de um documento pelo QR. */
export const publico = {
  vez: (chave: string) => rpcPublico<VezPublica>("publico_vez", { p_chave: chave }),
  documento: (codigo: string) => rpcPublico<DocumentoPublico>("publico_documento", { p_codigo: codigo }),
};
