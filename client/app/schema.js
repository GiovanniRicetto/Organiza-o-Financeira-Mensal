export const RESPONSAVEIS = ['Ana', 'Giovanni', 'Conjunto'];

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const CATEGORIAS = [
  'Moradia',
  'Alimentação',
  'Transporte',
  'Saúde & Cuidados',
  'Lazer & Estilo de Vida',
  'Educação',
  'Eletrônicos',
  'Dívidas / Financiamentos',
  'Provisões e Reservas',
  'Outros'
];

export const CATEGORIAS_COMUNS = CATEGORIAS.filter(
  (c) => c !== 'Dívidas / Financiamentos' && c !== 'Provisões e Reservas'
);

export const DEFAULT_TETOS = {
  'Moradia': 2800,
  'Alimentação': 1200,
  'Transporte': 800,
  'Saúde & Cuidados': 600,
  'Lazer & Estilo de Vida': 900,
  'Educação': 350,
  'Eletrônicos': 300,
  'Dívidas / Financiamentos': 3150,
  'Provisões e Reservas': 600,
  'Outros': 200
};

export const CATEGORIAS_RECEITA = [
  'Salário',
  'Salário - PLR',
  'Salário - 13º 1',
  'Salário - 13º 2',
  'Salário - Férias',
  'VA e VR',
  'Renda Extra',
  'Investimentos',
  'Outros'
];
export const CATEGORIAS_RECEITA_RECORRENTES = ['Salário', 'VA e VR'];
export function isReceitaRecorrente(categoria) {
  return CATEGORIAS_RECEITA_RECORRENTES.includes(categoria);
}
export const STATUS_RECEITA = ['Recebido', 'Pendente'];
export const FORMAS_PAGAMENTO = ['Boleto', 'Cartão de Crédito', 'Débito', 'PIX'];
export const STATUS_DESPESA = ['Pago', 'Pendente', 'Atrasado'];
export const STATUS_LANCAMENTO = ['Ativa', 'À Vista', 'Quitada'];
export const STATUS_DIVIDA = ['Em dia', 'Atrasada', 'Quitada'];
export const CLASSES_ATIVO = [
  'Renda Fixa Pós-Fixada',
  'Renda Fixa Inflação',
  'Fundos Imobiliários',
  'Renda Variável Brasil',
  'Renda Variável Exterior',
  'Cripto / Outros'
];
export const STATUS_PROVISAO = ['Guardando', 'Completo', 'Pago'];
export const PERIODICIDADES_ASSINATURA = ['Mensal', 'Anual'];
export const STATUS_ASSINATURA = ['Ativa', 'Pausada', 'Cancelar'];

/**
 * Cria o estado inicial vazio para a versão de produção.
 */
export function createEmptyState() {
  return {
    version: 1,
    tetos: { ...DEFAULT_TETOS },
    receitas: [],
    despesas: [],
    cartoes: [],
    lancamentos: [],
    dividas: [],
    investimentos: [],
    provisoes: [],
    assinaturas: [],
    metas: [],
    patrimonio: []
  };
}
