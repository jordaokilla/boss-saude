// As formas dos dados que as funções do esquema `saude` devolvem (migrações `*_saude*.sql` do appbossao).

export type Papel = "gerente" | "recepcao" | "enfermagem" | "profissional";
export type TipoCasa = "clinica" | "estetica" | "ambas";
export type Funcao = "triagem" | "avaliacao" | "receitas" | "seguros" | "pacotes" | "fotografias" | "comissoes" | "produtos" | "ia";
export type Forma = "numerario" | "multicaixa" | "transferencia";
export type Area = "saude" | "estetica";

export interface Casa {
  nome: string;
  tipo: TipoCasa;
  /** O que a casa tem ligado: o tipo dá o ponto de partida e a casa muda cada função em Gestão. */
  funcoes: Record<Funcao, boolean>;
  largura_talao: 58 | 80;
}

export interface Eu {
  user_id: string;
  nome: string | null;
  company_id: string | null;
  empresa: string | null;
  gere_empresa: boolean;
  /** O módulo está ligado e configurado nesta empresa. */
  activo: boolean;
  modulo: "activo" | "suspenso" | "desligado";
  ja_configurado: boolean;
  /** É a empresa de demonstração (dados de exemplo, repostos sozinhos). */
  demonstracao: boolean;
  /** Porque não se pode ligar ou usar em pleno (plano, subscrição); nulo = pode. */
  bloqueio: string | null;
  papel: Papel | null;
  /** Tem agenda de marcações: um profissional, ou um gerente que também atende. */
  atende: boolean;
  casa: Casa | null;
}

export interface PessoaResumo {
  id: string;
  processo: number;
  nome: string;
  telefone: string | null;
  nascimento: string | null;
  idade: number | null;
  sexo: "f" | "m" | null;
}

export type EstadoMarcacao = "marcada" | "confirmada" | "chegou" | "em_triagem" | "espera" | "em_atendimento" | "concluida" | "faltou" | "cancelada";
export type Prioridade = "normal" | "prioritario" | "urgente";
export type EstadoPagamento = "pago" | "pacote" | "sem_cobranca" | "por_pagar" | null;

export interface Marcacao {
  id: string;
  dia: string;
  inicio: string;
  fim: string;
  estado: EstadoMarcacao;
  origem: "recepcao" | "online" | "whatsapp";
  prioridade: Prioridade;
  senha: number | null;
  nota: string | null;
  chegou_em: string | null;
  chamado_em: string | null;
  iniciado_em: string | null;
  concluido_em: string | null;
  /** A chave de «a sua vez» (nasce com a chegada): vai no QR que a recepção mostra. */
  chave_vez: string | null;
  retorno_dias: number | null;
  pagamento: EstadoPagamento;
  pessoa: PessoaResumo;
  servico: { id: string; nome: string; area: Area; duracao_min: number };
  profissional: { user_id: string; nome: string };
  sala: string | null;
  equipamento: string | null;
  /** Só na fila: minutos desde a chegada. */
  espera_min?: number | null;
}

export interface Seguro { seguradora_id: string; nome: string; numero: string | null; cobertura: number }
export interface Cliente { id: string; nome: string; nif: string | null }

export interface PacotePessoa {
  id: string;
  nome: string;
  servico_id: string;
  sessoes: number;
  usadas: number;
  faltam: number;
  validade: string | null;
  comprado_em: string;
  estado: "activo" | "terminado" | "fora_da_validade";
}

/** A ficha de contactos de uma pessoa (o que a recepção vê). Sem dados de saúde. */
export interface Pessoa extends PessoaResumo {
  email: string | null;
  documento: string | null;
  morada: string | null;
  contacto_emergencia: string | null;
  observacoes: string | null;
  billing_client_id: string | null;
  responsavel: PessoaResumo | null;
  dependentes: PessoaResumo[];
  proximas: Marcacao[];
  anteriores: Marcacao[];
  faltas: number;
  pacotes: PacotePessoa[];
  /** Só para a recepção e para quem gere; nulo para os outros. */
  seguro: Seguro | null;
  cliente: Cliente | null;
  por_pagar: number | null;
}

export interface PessoaDados {
  id?: string;
  nome: string;
  telefone?: string | null;
  email?: string | null;
  nascimento?: string | null;
  sexo?: "f" | "m" | null;
  documento?: string | null;
  morada?: string | null;
  contacto_emergencia?: string | null;
  observacoes?: string | null;
  responsavel_id?: string | null;
  /** Ao editar, só muda o cliente da factura se este campo for enviado. */
  billing_client_id?: string | null;
}

export interface Profissional { user_id: string; nome: string; especialidade: string | null }
export interface Sala { id: string; nome: string; tipo: "sala" | "equipamento"; activa: boolean }

export interface MembroEquipa {
  user_id: string;
  nome: string | null;
  email: string | null;
  cargo: string | null;
  gere_empresa: boolean;
  papel: Papel | null;
  atende: boolean;
  titulo: string | null;
  especialidade: string | null;
  activo: boolean;
}

export type NivelRegra = "avisa" | "impede";
export type ChaveAvaliacao = "gravidez" | "amamentacao" | "medicacao" | "doencas" | "alergias" | "cirurgia_recente" | "implantes" | "manchas" | "queloides" | "sol_recente";
export type Regras = Partial<Record<ChaveAvaliacao, NivelRegra>> & { sol_dias?: number };

export interface Servico {
  id: string;
  product_id: string;
  nome: string;
  descricao: string | null;
  categoria: string | null;
  area: Area;
  duracao_min: number;
  /** Preço que a pessoa paga (com IVA). */
  preco: number;
  isento: boolean;
  foto: string | null;
  sala_id: string | null;
  equipamento_id: string | null;
  visivel_online: boolean;
  /** Pode marcar-se: está ligado na casa e o produto está activo no BOSS. */
  activo: boolean;
  /** Só o interruptor da casa (é este que a Gestão grava). */
  activo_proprio: boolean;
  /** Contra-indicações (estética). */
  regras: Regras;
  /** Quem faz o serviço; vazio = qualquer pessoa que atende. */
  profissionais: string[];
}

export interface ProdutoBoss { product_id: string; nome: string; categoria: string | null; tipo: string | null; preco: number; isento: boolean }
export interface HorasLivres { user_id: string; nome: string; horas: string[] }
export interface Agenda { dia: string; marcacoes: Marcacao[] }

export interface Fila {
  dia: string;
  /** Chegaram e esperam a triagem (ou estão nela). */
  triagem: Marcacao[];
  /** Esperam ser chamadas, por prioridade e hora de chegada. */
  espera: Marcacao[];
  em_atendimento: Marcacao[];
  por_chegar: number;
  concluidas: number;
}

// ----------------------------------------------------------------- saúde

export interface Alertas {
  alergias: string[];
  condicoes: string[];
  medicacao: string | null;
  grupo_sanguineo: string | null;
  gravida: boolean;
}

export interface FichaSaude extends Alertas {
  cirurgias: string | null;
  familia: string | null;
  fototipo: number | null;
  tipo_pele: string | null;
  notas: string | null;
  actualizado_em: string | null;
}

export interface Triagem {
  marcacao_id: string;
  feita_em: string;
  feita_por: string | null;
  queixa: string | null;
  tensao_sis: number | null;
  tensao_dia: number | null;
  temperatura: number | null;
  pulso: number | null;
  saturacao: number | null;
  peso: number | null;
  /** Em centímetros. */
  altura: number | null;
  glicemia: number | null;
  imc: number | null;
  notas: string | null;
}

export interface TriagemDados {
  queixa?: string;
  tensao_sis?: number | string | null;
  tensao_dia?: number | string | null;
  temperatura?: number | string | null;
  pulso?: number | string | null;
  saturacao?: number | string | null;
  peso?: number | string | null;
  altura?: number | string | null;
  glicemia?: number | string | null;
  notas?: string;
  prioridade?: Prioridade;
}

export interface Emenda { texto: string; criado_em: string; autor: string }

export interface Atendimento {
  id: string;
  marcacao_id: string;
  tipo: "consulta" | "sessao";
  iniciado_em: string;
  concluido_em: string | null;
  /** As notas fecharam (24 horas depois de concluído): só emendas. */
  fechado: boolean;
  profissional: { user_id: string; nome: string };
  servico: string | null;
  queixa: string | null;
  observacao: string | null;
  diagnostico: string | null;
  plano: string | null;
  zona: string | null;
  programa: string | null;
  energia: string | null;
  produto: string | null;
  reaccao: string | null;
  sem_alteracoes: boolean | null;
  assinada_por: string | null;
  assinada_em: string | null;
  retorno_dias: number | null;
  emendas: Emenda[];
}

export type NotasDados = Partial<Pick<Atendimento, "queixa" | "observacao" | "diagnostico" | "plano" | "zona" | "programa" | "energia" | "produto" | "reaccao" | "sem_alteracoes" | "retorno_dias">>;

/** Um atendimento na linha do tempo, com a triagem e os documentos desse dia. */
export interface AtendimentoHistorico extends Atendimento {
  triagem: Triagem | null;
  documentos: { id: string; tipo: TipoDocumento; numero: number; anulado: boolean }[];
}

export type TipoDocumento = "receita" | "atestado" | "exames";
export interface LinhaReceita { medicamento: string; dose?: string | null; frequencia?: string | null; duracao?: string | null; notas?: string | null }
export type ConteudoDocumento =
  | { linhas: LinhaReceita[]; notas?: string | null }
  | { dias: number; desde?: string; ate?: string; texto?: string | null }
  | { exames: string[]; notas?: string | null };

export interface Documento {
  id: string;
  tipo: TipoDocumento;
  numero: number;
  /** Vai no QR: confirma que o documento é verdadeiro. */
  codigo: string;
  conteudo: { linhas?: LinhaReceita[]; notas?: string | null; dias?: number; desde?: string; ate?: string; texto?: string | null; exames?: string[] };
  emitido_em: string;
  anulado_em: string | null;
  anulado_motivo: string | null;
  pessoa_id: string;
  atendimento_id: string | null;
  profissional: { user_id: string; nome: string };
}

export interface DocumentoResumo { id: string; tipo: TipoDocumento; numero: number; emitido_em: string; anulado: boolean; profissional: string }

/** Um documento com tudo o que a impressão precisa. */
export interface DocumentoImpressao {
  documento: Documento;
  casa: { nome: string; empresa: string; nif: string | null; morada: string | null; cidade: string | null; telefone: string | null };
  profissional: { nome: string; especialidade: string | null };
  pessoa: PessoaResumo & { documento: string | null };
}

export interface Avaliacao {
  id: string;
  feita_em: string;
  feita_por: string | null;
  respostas: Partial<Record<ChaveAvaliacao, boolean>>;
  sol_data: string | null;
  fototipo: number | null;
  tipo_pele: string | null;
  objectivo: string | null;
  notas: string | null;
  consentimento_nome: string | null;
  consentimento_em: string | null;
}

export interface AvaliacaoDados {
  respostas: Partial<Record<ChaveAvaliacao, boolean>>;
  sol_data?: string | null;
  fototipo?: number | null;
  tipo_pele?: string | null;
  objectivo?: string | null;
  notas?: string | null;
  consentimento_nome?: string | null;
}

/** O que a avaliação diz sobre um serviço num certo dia. */
export interface AvisosAvaliacao {
  apta: boolean;
  avisos: { chave: ChaveAvaliacao; nivel: NivelRegra; texto: string; ate: string | null }[];
  /** Quando o que impede tem fim (o sol recente): a primeira data em que já se pode fazer. */
  primeira_data: string | null;
}

/** Tudo o que quem atende tem à frente ao chamar a pessoa. */
export interface ContextoAtendimento {
  marcacao: Marcacao;
  pessoa: PessoaResumo & { observacoes: string | null };
  saude: FichaSaude;
  triagem: Triagem | null;
  /** As últimas medições, da mais antiga para a mais recente. */
  sinais: Triagem[];
  atendimento: Atendimento | null;
  pode_editar: boolean;
  historico: AtendimentoHistorico[];
  avaliacao: Avaliacao | null;
  avisos: AvisosAvaliacao | null;
  precisa_avaliacao: boolean;
  documentos: Documento[];
}

export interface Ficha {
  pessoa: PessoaResumo;
  /** Verdadeiro para quem atende a pessoa; a enfermagem só recebe os alertas e as medições. */
  completa: boolean;
  saude: FichaSaude | Alertas;
  sinais: Triagem[];
  historico: AtendimentoHistorico[] | null;
  avaliacoes: Avaliacao[] | null;
  documentos: Documento[] | null;
}

export interface Acesso {
  quando: string;
  o_que: "ficha" | "triagem" | "atendimento" | "documento" | "ia";
  urgente: boolean;
  motivo: string | null;
  quem: string | null;
  pessoa: { id: string; processo: number; nome: string } | null;
}

export interface Medicamento { id: string; nome: string; familia: string | null; activo: boolean }
export interface AvisoReceita { medicamento: string; alergia: string; texto: string }

// ----------------------------------------------------------------- conta

export interface Pacote {
  id: string;
  servico_id: string;
  servico: string;
  nome: string;
  sessoes: number;
  /** Com IVA. */
  preco: number;
  preco_sem_iva: number;
  /** O que custariam as mesmas sessões avulsas. */
  avulso: number;
  validade_dias: number | null;
  /** Pode vender-se: o pacote e o serviço estão ligados. */
  activo: boolean;
  /** Só o interruptor do pacote (é este que a Gestão grava). */
  activo_proprio: boolean;
}

export interface LinhaConta {
  marcacao_id: string;
  dia: string;
  hora: string;
  estado: EstadoMarcacao;
  servico: string;
  profissional: string;
  preco: number;
  isento: boolean;
  retorno_dias: number | null;
}

export interface Conta {
  pessoa: PessoaResumo;
  linhas: LinhaConta[];
  total: number;
  /** Sessões de hoje que saem de um pacote (feitas ou por fazer): não se cobram. */
  de_pacote: { marcacao_id: string; hora: string; servico: string; feita: boolean }[];
  seguro: Seguro | null;
  cliente: Cliente | null;
  pacotes: PacotePessoa[];
  a_venda: Pacote[];
}

export interface Pagamento { forma: Forma; valor: number }

export interface Recibo {
  conta_id: string;
  invoice_id: string | null;
  factura_numero: string | null;
  total: number;
  pago: number;
  seguro: number;
  public_token: string | null;
  pagamentos: Pagamento[];
  pacotes: PacotePessoa[];
}

export interface ContaDoDia {
  id: string;
  hora: string;
  pessoa: { id: string; nome: string; processo: number };
  factura_numero: string | null;
  cliente: string | null;
  total: number;
  pago: number;
  seguro: number;
  linhas: string[];
  pagamentos: Pagamento[];
}

export interface Seguradora { id: string; cliente_id: string; nome: string; nif: string | null; cobertura: number; activa: boolean }

export interface FechoDoDia {
  dia: string;
  marcacoes: number;
  atendidas: number;
  faltas: number;
  canceladas: number;
  espera_media_min: number | null;
  facturas: number;
  recebido: number;
  por_forma: Partial<Record<Forma, number>>;
  seguro: number;
  pacotes_vendidos: number;
  sessoes_de_pacote: number;
  sem_cobranca: number;
  por_pagar: { quantas: number; valor: number };
  sessoes_por_fazer: number;
  por_profissional: { user_id: string; nome: string; atendidas: number; valor: number }[];
  /** O que o gerente tem de conferir neste dia (sem cobrança, seguro acima do habitual, cancelados depois de chegar, avisos sem internet). */
  para_conferir?: ParaConferir[];
  sem_cobranca_lista?: { marcacao_id: string; pessoa: string; servico: string; valor: number; motivo: string; por: string | null }[];
  canceladas_depois_de_chegar?: { marcacao_id: string; pessoa: string; servico: string; motivo: string | null; hora: string | null }[];
  por_pagar_lista?: { marcacao_id: string; pessoa: string; servico: string; profissional: string | null; valor: number }[];
}

/** Um registo para o gerente conferir: fica guardado, com quem fez e quem conferiu. */
export interface ParaConferir {
  id: string;
  tipo: string;
  mensagem: string;
  valor: number | null;
  hora: string;
  por: string | null;
  visto: boolean;
  visto_por: string | null;
}

/** O que `pagar` vai cobrar, calculado pela base (a mesma conta, sem gravar nada). */
export interface ContaCalculada { linhas: number; total: number; pago: number; seguro: number }

/** O que uma pessoa tem por pagar, de qualquer dia. */
export interface PorReceber {
  pessoa: PessoaResumo;
  quantas: number;
  valor: number;
  /** O dia da marcação mais antiga por pagar. */
  desde: string;
  servicos: string[];
  /** Já foi atendida (senão, só chegou). */
  atendida: boolean;
}

export interface SeguroPorCobrar { seguradora_id: string; nome: string; mes: string; contas: number; valor: number }

// --------------------------------------------------------------- lembretes

/**
 * Se esta pessoa pode receber o lembrete pelo WhatsApp, pelas regras contra o bloqueio dos números (as do BOSS,
 * conferidas na base): «pode», ou porque não. A quem não pode, lembra-se por telefone.
 */
export type EstadoWhatsApp =
  | "pode"
  /** Esta marcação já teve o seu lembrete pelo WhatsApp (um só por marcação). */
  | "ja_enviado"
  /** A casa não tem um número de WhatsApp ligado ao BOSS. */
  | "sem_numero"
  /** Nunca escreveu para o número da casa. */
  | "nunca"
  /** Não escreve para o número da casa há mais de 90 dias. */
  | "antiga"
  /** Pediu para não receber mensagens. */
  | "parou"
  /** Deixou os dois últimos lembretes sem resposta. */
  | "sem_resposta"
  | "sem_telefone";

/** Uma marcação a lembrar: a mensagem já vem escrita pela base. */
export interface Lembrete {
  marcacao: Marcacao;
  /** O telefone de quem recebe (o da pessoa ou, numa criança, o do responsável). */
  telefone: string | null;
  whatsapp_estado: EstadoWhatsApp;
  /** O número com o indicativo, para o WhatsApp; só vem quando se pode enviar. */
  whatsapp: string | null;
  mensagem: string;
  lembrete_em: string | null;
  lembrete_via: "whatsapp" | "telefone" | null;
  lembrete_por: string | null;
}

export interface Lembretes {
  dia: string;
  /** O número da casa ligado ao BOSS, para quem ainda não escreveu poder escrever primeiro. */
  casa_whatsapp: string | null;
  /** Na demonstração os telefones são de exemplo: a mensagem não chega a ninguém. */
  demonstracao: boolean;
  itens: Lembrete[];
}

// --------------------------------------------------------------- BOSS AI

/** A autorização da pessoa para o BOSS AI ler a sua ficha, e se a casa tem o BOSS AI ligado. */
export interface Consentimento { ia: boolean; ia_em: string | null; ia_ligada: boolean }

/** O resumo antes do atendimento. Aparece como «para confirmar»; não se grava. */
export interface ResumoIA { resumo: string; pontos: string[] }

/** As notas ditadas, arrumadas nos campos. Só entram na ficha quando quem atende aceita. */
export interface NotasIA { tipo: "consulta" | "sessao"; transcricao: string; campos: Partial<Record<keyof NotasDados, string>> }

// --------------------------------------------------------------- público

export interface VezPublica {
  valida: boolean;
  casa?: string;
  senha?: number | null;
  hora?: string;
  estado?: "aguarda_triagem" | "triagem" | "espera" | "chamado" | "atendido";
  a_frente?: number;
  /** Há alguém lá dentro agora (na triagem, ou com quem a vai atender). */
  em_curso?: boolean;
  chamado_em?: string | null;
  profissional?: string;
  sala?: string | null;
}

export interface DocumentoPublico {
  valido: boolean;
  anulado?: boolean;
  casa?: string;
  tipo?: TipoDocumento;
  numero?: number;
  emitido_em?: string;
  profissional?: string;
  /** Só as iniciais. */
  pessoa?: string;
  conteudo?: Documento["conteudo"] | null;
}
