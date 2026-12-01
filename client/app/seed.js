import { DEFAULT_TETOS, CATEGORIA_VA_VR, FORMA_PAGAMENTO_VA_VR } from './schema.js';
export * from './schema.js';

/**
 * Cria o estado inicial completo (Seed Data) para a versão de testes.
 */
export function createSeed() {
  return {
    version: 1,
    tetos: { ...DEFAULT_TETOS },
    receitas: [
      { id: 'rec-1', responsavel: 'Ana', data: '2024-05-05', descricao: 'Salário Principal (Empresa)', categoria: 'Salário - CLT - Líquido', valor: 6500, status: 'Recebido', mesRef: 5, anoRef: 2024 },
      { id: 'rec-2', responsavel: 'Giovanni', data: '2024-05-10', descricao: 'Projeto Freelance Design', categoria: 'Renda Extra', valor: 1200, status: 'Recebido', mesRef: 5, anoRef: 2024 },
      { id: 'rec-3', responsavel: 'Conjunto', data: '2024-05-15', descricao: 'Rendimentos de Investimentos', categoria: 'Investimentos', valor: 250, status: 'Recebido', mesRef: 5, anoRef: 2024 },
      { id: 'rec-4', responsavel: 'Ana', data: '2024-05-20', descricao: 'Venda de Itens Usados', categoria: 'Outros', valor: 180, status: 'Recebido', mesRef: 5, anoRef: 2024 },
      { id: 'rec-5', responsavel: 'Ana', data: '2024-05-01', descricao: 'Cartão Benefício Flex (VA/VR)', categoria: CATEGORIA_VA_VR, valor: 1200, status: 'Recebido', mesRef: 5, anoRef: 2024 }
    ],
    despesas: [
      { id: 'desp-1', responsavel: 'Conjunto', data: '2024-05-02', descricao: 'Aluguel & Condomínio', categoria: 'Moradia', formaPagamento: 'Boleto', valor: 2100, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-2', responsavel: 'Conjunto', data: '2024-05-05', descricao: 'Supermercado Mensal', categoria: 'Alimentação', formaPagamento: 'Cartão de Crédito', valor: 950, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-3', responsavel: 'Giovanni', data: '2024-05-07', descricao: 'Combustível Posto Shell', categoria: 'Transporte', formaPagamento: 'Débito', valor: 280, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-4', responsavel: 'Conjunto', data: '2024-05-10', descricao: 'Energia Elétrica (Enel)', categoria: 'Moradia', formaPagamento: 'PIX', valor: 195, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-5', responsavel: 'Conjunto', data: '2024-05-12', descricao: 'Internet Fibra 500MB', categoria: 'Moradia', formaPagamento: 'Boleto', valor: 130, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-6', responsavel: 'Ana', data: '2024-05-14', descricao: 'Farmácia Drogasil', categoria: 'Saúde & Cuidados', formaPagamento: 'Cartão de Crédito', valor: 145, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-7', responsavel: 'Giovanni', data: '2024-05-16', descricao: 'Jantar Restaurante', categoria: 'Lazer & Estilo de Vida', formaPagamento: 'Cartão de Crédito', valor: 220, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-8', responsavel: 'Ana', data: '2024-05-18', descricao: 'Curso Especialização Online', categoria: 'Educação', formaPagamento: 'PIX', valor: 320, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-9', responsavel: 'Conjunto', data: '2024-05-20', descricao: 'Feira Semanal & Hortifruti', categoria: 'Alimentação', formaPagamento: 'PIX', valor: 160, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-10', responsavel: 'Giovanni', data: '2024-05-22', descricao: 'Revisão e Troca de Óleo', categoria: 'Transporte', formaPagamento: 'Cartão de Crédito', valor: 150, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-11', responsavel: 'Giovanni', data: '2024-05-25', descricao: 'Assinaturas de Streaming', categoria: 'Lazer & Estilo de Vida', formaPagamento: 'Cartão de Crédito', valor: 85, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-12', responsavel: 'Ana', data: '2024-05-28', descricao: 'Plano de Saúde Individual', categoria: 'Saúde & Cuidados', formaPagamento: 'Boleto', valor: 380, status: 'Pago', mesRef: 5, anoRef: 2024 },
      { id: 'desp-13', responsavel: 'Ana', data: '2024-05-24', descricao: 'Almoço & Café (Vale)', categoria: 'Lazer & Estilo de Vida', formaPagamento: FORMA_PAGAMENTO_VA_VR, valor: 180, status: 'Pago', mesRef: 5, anoRef: 2024 }
    ],
    cartoes: [
      { id: 'card-nubank', nome: 'Nubank Mastercard', limite: 8000, diaFechamento: 25, diaVencimento: 5, responsavel: 'Ana' },
      { id: 'card-itau', nome: 'Itaú Visa Click', limite: 6500, diaFechamento: 12, diaVencimento: 20, responsavel: 'Giovanni' },
      { id: 'card-xp', nome: 'XP Visa Infinite', limite: 12000, diaFechamento: 1, diaVencimento: 10, responsavel: 'Conjunto' }
    ],
    lancamentos: [
      { id: 'lanc-1', data: '2024-04-05', descricao: 'Smartphone Samsung S23', cartaoId: 'card-nubank', categoria: 'Eletrônicos', parcelaAtual: 2, totalParcelas: 10, valorParcela: 289.90, status: 'Ativa', responsavel: 'Ana' },
      { id: 'lanc-2', data: '2024-03-12', descricao: 'Geladeira Frost Free', cartaoId: 'card-itau', categoria: 'Moradia', parcelaAtual: 3, totalParcelas: 12, valorParcela: 245.50, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'lanc-3', data: '2024-04-20', descricao: 'Passagens Aéreas Férias', cartaoId: 'card-xp', categoria: 'Lazer & Estilo de Vida', parcelaAtual: 2, totalParcelas: 6, valorParcela: 385.00, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'lanc-4', data: '2024-05-02', descricao: 'Tênis de Corrida Nike', cartaoId: 'card-nubank', categoria: 'Lazer & Estilo de Vida', parcelaAtual: 1, totalParcelas: 4, valorParcela: 149.90, status: 'Ativa', responsavel: 'Giovanni' },
      { id: 'lanc-5', data: '2024-05-05', descricao: 'Supermercado Mensal', cartaoId: 'card-nubank', categoria: 'Alimentação', parcelaAtual: 1, totalParcelas: 1, valorParcela: 950.00, status: 'À Vista', responsavel: 'Conjunto' },
      { id: 'lanc-6', data: '2024-05-14', descricao: 'Farmácia Drogasil', cartaoId: 'card-nubank', categoria: 'Saúde & Cuidados', parcelaAtual: 1, totalParcelas: 1, valorParcela: 145.00, status: 'À Vista', responsavel: 'Ana' },
      { id: 'lanc-7', data: '2024-05-16', descricao: 'Jantar Restaurante', cartaoId: 'card-nubank', categoria: 'Lazer & Estilo de Vida', parcelaAtual: 1, totalParcelas: 1, valorParcela: 220.00, status: 'À Vista', responsavel: 'Giovanni' },
      { id: 'lanc-8', data: '2024-05-22', descricao: 'Revisão e Troca de Óleo', cartaoId: 'card-itau', categoria: 'Transporte', parcelaAtual: 1, totalParcelas: 1, valorParcela: 150.00, status: 'À Vista', responsavel: 'Giovanni' },
      { id: 'lanc-9', data: '2024-05-25', descricao: 'Assinaturas de Streaming', cartaoId: 'card-nubank', categoria: 'Lazer & Estilo de Vida', parcelaAtual: 1, totalParcelas: 1, valorParcela: 85.00, status: 'À Vista', responsavel: 'Giovanni' }
    ],
    dividas: [
      { id: 'div-1', credor: 'Caixa Econômica Federal', tipo: 'Financiamento Habitacional', valorOriginal: 180000, taxaJuros: 0.0085, valorParcela: 1450, parcelasTotais: 240, parcelasPagas: 48, status: 'Em dia', responsavel: 'Conjunto' },
      { id: 'div-2', credor: 'Banco Santander', tipo: 'Financiamento Veículo', valorOriginal: 38000, taxaJuros: 0.0139, valorParcela: 890, parcelasTotais: 48, parcelasPagas: 22, status: 'Em dia', responsavel: 'Giovanni' },
      { id: 'div-3', credor: 'Banco Itaú', tipo: 'Empréstimo Pessoal', valorOriginal: 12000, taxaJuros: 0.0215, valorParcela: 480, parcelasTotais: 36, parcelasPagas: 24, status: 'Em dia', responsavel: 'Ana' },
      { id: 'div-4', credor: 'Renegociação Nubank', tipo: 'Acordo de Cartão', valorOriginal: 3200, taxaJuros: 0, valorParcela: 320, parcelasTotais: 10, parcelasPagas: 8, status: 'Em dia', responsavel: 'Ana' }
    ],
    investimentos: [
      { id: 'inv-1', ativo: 'Tesouro Selic 2029', classe: 'Renda Fixa Pós-Fixada', instituicao: 'NuInvest / Nubank', totalAportado: 20000, saldoAtual: 21850, objetivo: 'Reserva de Emergência', responsavel: 'Conjunto' },
      { id: 'inv-2', ativo: 'CDB 110% CDI Liquidez Diária', classe: 'Renda Fixa Pós-Fixada', instituicao: 'Banco Inter', totalAportado: 15000, saldoAtual: 16420, objetivo: 'Reserva de Emergência', responsavel: 'Ana' },
      { id: 'inv-3', ativo: 'Tesouro IPCA+ 2035', classe: 'Renda Fixa Inflação', instituicao: 'XP Investimentos', totalAportado: 18000, saldoAtual: 19750, objetivo: 'Médio / Longo Prazo', responsavel: 'Conjunto' },
      { id: 'inv-4', ativo: 'FII HGLG11 (Logística)', classe: 'Fundos Imobiliários', instituicao: 'XP Investimentos', totalAportado: 12000, saldoAtual: 13100, objetivo: 'Renda Passiva Mensal', responsavel: 'Giovanni' },
      { id: 'inv-5', ativo: 'Ações Itaúsa (ITSA4)', classe: 'Renda Variável Brasil', instituicao: 'NuInvest / Nubank', totalAportado: 8500, saldoAtual: 9650, objetivo: 'Dividendos & Crescimento', responsavel: 'Ana' },
      { id: 'inv-6', ativo: 'Outros Ativos (Placeholder editável)', classe: 'Renda Variável Exterior', instituicao: 'XP Investimentos', totalAportado: 11000, saldoAtual: 11980, objetivo: 'Longo Prazo', responsavel: 'Giovanni' }
    ],
    provisoes: [
      { id: 'prov-1', descricao: 'IPVA e Licenciamento', mesPrevisto: 1, valorAnual: 2400, valorReservado: 1800, status: 'Guardando', responsavel: 'Conjunto' },
      { id: 'prov-2', descricao: 'IPTU Anual (Cota Única)', mesPrevisto: 2, valorAnual: 1800, valorReservado: 1800, status: 'Completo', responsavel: 'Conjunto' },
      { id: 'prov-3', descricao: 'Seguro Automotivo', mesPrevisto: 7, valorAnual: 3000, valorReservado: 1250, status: 'Guardando', responsavel: 'Giovanni' },
      { id: 'prov-4', descricao: 'Manutenção e Revisão do Carro', mesPrevisto: 9, valorAnual: 1200, valorReservado: 400, status: 'Guardando', responsavel: 'Giovanni' },
      { id: 'prov-5', descricao: 'Matrícula e Material Escolar', mesPrevisto: 1, valorAnual: 1500, valorReservado: 1500, status: 'Pago', responsavel: 'Ana' }
    ],
    assinaturas: [
      { id: 'ass-1', servico: 'Netflix Premium', categoria: 'Lazer & Estilo de Vida', periodicidade: 'Mensal', valor: 55.90, formaPagamento: 'Cartão de Crédito', diaCobranca: 15, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'ass-2', servico: 'Spotify Família', categoria: 'Lazer & Estilo de Vida', periodicidade: 'Mensal', valor: 34.90, formaPagamento: 'Cartão de Crédito', diaCobranca: 10, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'ass-3', servico: 'Academia Smart Fit', categoria: 'Saúde & Cuidados', periodicidade: 'Mensal', valor: 119.90, formaPagamento: 'Débito', diaCobranca: 1, status: 'Ativa', responsavel: 'Ana' },
      { id: 'ass-4', servico: 'Google One / Armazenamento', categoria: 'Outros', periodicidade: 'Mensal', valor: 38.90, formaPagamento: 'Cartão de Crédito', diaCobranca: 20, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'ass-5', servico: 'Clube do Livro / Assinatura', categoria: 'Lazer & Estilo de Vida', periodicidade: 'Mensal', valor: 69.90, formaPagamento: 'Cartão de Crédito', diaCobranca: 5, status: 'Cancelar', responsavel: 'Giovanni' }
    ],
    metas: [
      { id: 'meta-1', objetivo: 'Reserva de Emergência (Conjunto)', prazo: '2024-12', valorAlvo: 20000, valorGuardado: 21850, responsavel: 'Conjunto' },
      { id: 'meta-2', objetivo: 'Reserva de Emergência (Ana)', prazo: '2024-12', valorAlvo: 15000, valorGuardado: 16420, responsavel: 'Ana' },
      { id: 'meta-3', objetivo: 'Viagem de Férias (Europa)', prazo: '2025-07', valorAlvo: 18000, valorGuardado: 9000, responsavel: 'Conjunto' },
      { id: 'meta-4', objetivo: 'Troca de Veículo (Entrada)', prazo: '2025-11', valorAlvo: 40000, valorGuardado: 12000, responsavel: 'Giovanni' },
      { id: 'meta-5', objetivo: 'Reforma do Apartamento', prazo: '2024-03', valorAlvo: 15000, valorGuardado: 15000, responsavel: 'Conjunto' }
    ],
    patrimonio: [
      { id: 'pat-1', periodo: '2024-01', investido: 88000, dividas: 312000, observacao: 'Início do acompanhamento anual' },
      { id: 'pat-2', periodo: '2024-02', investido: 90200, dividas: 310000, observacao: 'Aporte mensal + amortização dívida' },
      { id: 'pat-3', periodo: '2024-03', investido: 92750, dividas: 307940, observacao: 'Mês atual consolidado' },
      { id: 'pat-4', periodo: '2024-05', investido: 92750, dividas: 161979.35, observacao: 'Mês atual consolidado' }
    ]
  };
}
