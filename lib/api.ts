"use client";
import { BASE_DE_TESTES } from "./config";
import { supabase, supabasePublico } from "./supabase";
import { marcarLigado, marcarSemRede } from "./sem-rede/ligacao";
import type {
  Acesso, Agenda, AvaliacaoDados, Avaliacao, AvisoReceita, AvisosAvaliacao, Atendimento, Cliente, Consentimento, Conta, ContaCalculada, ContaDoDia, ContextoAtendimento,
  Documento, DocumentoImpressao, DocumentoPublico, DocumentoResumo, Eu, FechoDoDia, ParaConferir, Ficha, Fila, Forma, Funcao, HorasLivres, Marcacao,
  Lembrete, Lembretes, Medicamento, MembroEquipa, NotasDados, NotasIA, Pacote, Pagamento, Papel, Pessoa, PessoaDados, PessoaResumo, PorReceber, ProdutoBoss, Profissional,
  Recibo, ResumoIA, Sala, Seguradora, Seguro, SeguroPorCobrar, Servico, TipoCasa, TipoDocumento, Triagem, TriagemDados, VezPublica,
} from "./tipos";

export type AbrirTriagem = { marcacao: Marcacao; alertas: import("./tipos").Alertas; triagem: Triagem | null; sinais: Triagem[] };
export type CopiaSemRede = { dia: string; triagens: AbrirTriagem[]; atendimentos: ContextoAtendimento[] };
export type RespostaSemRede = { envio: string; estado: "feito" | "ultrapassado" | "recusado"; mensagem: string | null; repetido: boolean };

export const SEM_LIGACAO = "Sem ligação ao servidor. Verifique a internet e tente de novo.";

/** Mensagem para a pessoa: a da base (já em português) ou uma genérica quando a falha é de rede. */
export function mensagem(err: unknown): string {
  const m = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  if (!m || /fetch|network|Failed to|Load failed/i.test(m)) return SEM_LIGACAO;
  if (/JWT|token/i.test(m)) return "A sessão terminou. Entre de novo.";
  return m;
}

/** A falha é de rede (sem internet, servidor fora de alcance), e não uma resposta da base. */
export function eFalhaDeRede(err: unknown): boolean {
  const m = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : String(err ?? "");
  return !m || m === SEM_LIGACAO || /fetch|network|Failed to|Load failed/i.test(m);
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  let resposta;
  try {
    resposta = await supabase().schema("saude").rpc(fn, args);
  } catch (err) {
    marcarSemRede();
    throw new Error(mensagem(err));
  }
  const { data, error } = resposta;
  if (error) {
    const m = mensagem(error);
    if (m === SEM_LIGACAO) marcarSemRede();
    else marcarLigado();
    throw new Error(m);
  }
  marcarLigado();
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
  /** `ignorar`: a marcação que se está a mudar de hora (as horas dela contam como livres). */
  horasLivres: (servico: string, dia: string, profissional?: string | null, ignorar?: string | null) =>
    rpc<HorasLivres[]>("horas_livres", { p_servico: servico, p_dia: dia, p_profissional: profissional ?? null, p_ignorar: ignorar ?? null }),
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
  triagemAbrir: (marcacao: string) => rpc<AbrirTriagem>("triagem_abrir", { p_marcacao: marcacao }),
  /** Guarda a triagem inteira (o que não for enviado fica vazio) e põe a pessoa na fila. */
  triagemGuardar: (marcacao: string, d: TriagemDados) => rpc<{ marcacao: Marcacao; triagem: Triagem }>("triagem_guardar", { p_marcacao: marcacao, p: d }),
  /** A triagem foi aberta por engano: a pessoa volta a aguardar a triagem. */
  triagemLargar: (marcacao: string) => rpc<Marcacao>("triagem_largar", { p_marcacao: marcacao }),

  // --- sem internet (lib/semRede.ts): a cópia do dia e o que se fez sem ligação
  /** Triagens e atendimentos de hoje que quem pede pode ver, para guardar cifrados no aparelho. Não muda nada. */
  copiaSemRede: () => rpc<CopiaSemRede>("copia_sem_rede"),
  triagemSemRede: (envio: string, marcacao: string, d: TriagemDados, feitaEm: string, aparelho: string | null) =>
    rpc<RespostaSemRede>("triagem_sem_rede", { p_envio: envio, p_marcacao: marcacao, p: d, p_feita_em: feitaEm, p_aparelho: aparelho }),
  notasSemRede: (envio: string, marcacao: string, d: NotasDados, feitaEm: string, aparelho: string | null) =>
    rpc<RespostaSemRede>("notas_sem_rede", { p_envio: envio, p_marcacao: marcacao, p: d, p_feita_em: feitaEm, p_aparelho: aparelho }),

  // --- atendimento (consulta ou sessão)
  chamar: (marcacao: string) => rpc<ContextoAtendimento>("chamar", { p_marcacao: marcacao }),
  /** Chamou por engano: enquanto não escreveu notas nem emitiu documentos, a pessoa volta à fila. */
  devolverAFila: (marcacao: string) => rpc<Marcacao>("devolver_a_fila", { p_marcacao: marcacao }),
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

  // --- lembretes da véspera (envia sempre uma pessoa; a base guarda quem lembrou, quando e por onde)
  /** Quem vem num dia e ainda não começou. Sem dia, é amanhã. */
  lembretes: (dia?: string | null) => rpc<Lembretes>("lembretes", { p_dia: dia ?? null }),
  /**
   * Regista o lembrete. Pelo WhatsApp, a base confere primeiro as regras contra o bloqueio do número (quem já
   * escreveu à casa, um por marcação, o ritmo) e recusa com a razão: só se abre o WhatsApp depois de ela aceitar.
   */
  lembreteRegistar: (marcacao: string, via: "whatsapp" | "telefone") => rpc<Lembrete>("lembrete_registar", { p_marcacao: marcacao, p_via: via }),

  // --- BOSS AI: a autorização da pessoa
  consentimento: (pessoa: string) => rpc<Consentimento>("consentimento", { p_pessoa: pessoa }),
  consentimentoIA: (pessoa: string, autoriza: boolean) => rpc<Consentimento>("consentimento_ia", { p_pessoa: pessoa, p_autoriza: autoriza }),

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
  /** Só quem gere: volta a cobrar o que tinha ficado sem cobrança. */
  semCobrancaDesfazer: (marcacao: string) => rpc<Marcacao>("sem_cobranca_desfazer", { p_marcacao: marcacao }),
  /** O que `pagar` vai cobrar com estas escolhas (a mesma conta da base, ao cêntimo), sem gravar nada. */
  contaCalcular: (pessoa: string, d: { marcacoes?: string[] | null; pacotes?: string[] | null; cobertura?: number | null }) =>
    rpc<ContaCalculada>("conta_calcular", { p_pessoa: pessoa, p_marcacoes: d.marcacoes ?? null, p_pacotes: d.pacotes ?? null, p_cobertura: d.cobertura ?? null }),
  /** Tudo o que está por receber, de qualquer dia, por pessoa. */
  porReceber: () => rpc<PorReceber[]>("por_receber"),
  contasDoDia: (dia?: string) => rpc<ContaDoDia[]>("contas_do_dia", { p_dia: dia ?? null }),
  fechoDoDia: (dia?: string) => rpc<FechoDoDia>("fecho_do_dia", { p_dia: dia ?? null }),
  /** O gerente marca um registo de «Para conferir» como visto (devolve a lista desse dia). */
  conferido: (id: string) => rpc<ParaConferir[]>("conferido", { p_id: id }),
  segurosPorCobrar: () => rpc<SeguroPorCobrar[]>("seguros_por_cobrar"),
};

/**
 * Envio da Factura-Recibo à AGT em segundo plano, como na Venda rápida do BOSS e no restaurante: receber não
 * espera por ele. Se não chegar, a tarefa de reenvio do BOSS volta a tentar e o estado vê-se em Facturas.
 */
export function enviarParaAgt(invoiceId: string | null | undefined): void {
  if (!invoiceId || BASE_DE_TESTES) return;
  supabase().functions.invoke("agt-submit-document", { body: { invoiceId } }).catch((e) => console.error("Envio à AGT", e));
}

async function pedirIA<T>(corpo: Record<string, unknown> | FormData): Promise<T> {
  const { data, error } = await supabase().functions.invoke("saude-ia", { body: corpo });
  if (error) {
    // A função responde com { error } em português; o cliente embrulha-o num erro genérico.
    let texto = "";
    try {
      const resposta = (error as { context?: Response }).context;
      texto = resposta ? String((await resposta.clone().json())?.error ?? "") : "";
    } catch {
      texto = "";
    }
    throw new Error(texto || (BASE_DE_TESTES ? "O BOSS AI não está ligado na base de testes." : "O BOSS AI está indisponível de momento."));
  }
  return data as T;
}

/**
 * BOSS AI (função de servidor `saude-ia`). Nada do que devolve se grava: o ecrã mostra «para confirmar» e só
 * entra na ficha o que quem atende aceitar. A base recusa sem a autorização da pessoa (`api.consentimento`).
 */
export const ia = {
  /** Resumo do que mudou desde a última visita, para quem vai atender agora. */
  resumo: (marcacao: string) => pedirIA<ResumoIA>({ action: "resumo", marcacao }),
  /** Arruma um texto ditado nos campos das notas. */
  notasDeTexto: (marcacao: string, texto: string) => pedirIA<NotasIA>({ action: "notas", marcacao, texto }),
  /** O mesmo, a partir de uma gravação de voz. */
  notasDeAudio: (marcacao: string, audio: Blob) => {
    const form = new FormData();
    form.append("action", "notas");
    form.append("marcacao", marcacao);
    form.append("audio", audio, "ditado");
    return pedirIA<NotasIA>(form);
  },
};

/** As duas páginas sem login: «a sua vez» e a confirmação de um documento pelo QR. */
export const publico = {
  vez: (chave: string) => rpcPublico<VezPublica>("publico_vez", { p_chave: chave }),
  documento: (codigo: string) => rpcPublico<DocumentoPublico>("publico_documento", { p_codigo: codigo }),
};
