import {
  RESPONSAVEIS,
  CATEGORIAS,
  CATEGORIAS_RECEITA,
  STATUS_RECEITA,
  STATUS_DESPESA,
  FORMAS_PAGAMENTO,
  CLASSES_ATIVO,
  PERIODICIDADES_ASSINATURA,
  isReceitaRecorrente
} from './schema.js';
import { generateId } from './storage.js';
import { parseISODateParts, todayISO, monthName } from './format.js';
import { openForm, toast } from './ui.js';

function resolveMesAno(isoDate) {
  const parts = parseISODateParts(isoDate);
  if (parts) {
    return { mesRef: parts.mes, anoRef: parts.ano };
  }
  const now = new Date();
  return { mesRef: now.getMonth() + 1, anoRef: now.getFullYear() };
}

/**
 * Constrói um registro de despesa simplificada derivando mês e ano da data.
 */
export function buildQuickDespesa({
  descricao,
  valor,
  categoria,
  formaPagamento,
  responsavel,
  data,
  status = 'Pago'
}) {
  const { mesRef, anoRef } = resolveMesAno(data);
  return {
    id: generateId('desp'),
    responsavel,
    data,
    descricao,
    categoria,
    formaPagamento,
    valor,
    status,
    mesRef,
    anoRef
  };
}

/**
 * Constrói um registro de receita simplificada derivando mês e ano da data.
 */
export function buildQuickReceita({
  descricao,
  valor,
  categoria,
  responsavel,
  data,
  status = 'Recebido'
}) {
  const { mesRef, anoRef } = resolveMesAno(data);
  return {
    id: generateId('rec'),
    responsavel,
    data,
    descricao,
    categoria,
    valor,
    status,
    mesRef,
    anoRef
  };
}

/**
 * Constrói um lançamento de cartão definindo parcelaAtual=1 e status automático.
 */
export function buildQuickLancamentoCartao({
  descricao,
  valorParcela,
  cartaoId,
  totalParcelas = 1,
  categoria,
  responsavel,
  data
}) {
  const total = Math.max(1, Number(totalParcelas) || 1);
  return {
    id: generateId('lanc'),
    data,
    descricao,
    cartaoId,
    categoria,
    parcelaAtual: 1,
    totalParcelas: total,
    valorParcela,
    status: total === 1 ? 'À Vista' : 'Ativa',
    responsavel
  };
}

/**
 * Abre um formulário rápido e enxuto para o tipo escolhido pelo FAB.
 */
export async function openQuickAdd(kind, { state, filters, setState, today = new Date() }) {
  const defaultResp = filters?.visao && filters.visao !== 'Todos' ? filters.visao : 'Conjunto';
  const defaultDate = todayISO(today);
  const defaultYm = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  if (kind === 'despesa') {
    const res = await openForm({
      title: 'Nova Despesa Rápida',
      values: {
        categoria: 'Alimentação',
        formaPagamento: 'PIX',
        responsavel: defaultResp,
        data: defaultDate,
        status: 'Pago'
      },
      onFieldChange: (fieldName, val, _inputs, setHint) => {
        if (fieldName === 'formaPagamento') {
          setHint(
            val === 'Cartão de Crédito'
              ? 'Aviso: despesas em "Cartão de Crédito" não somam no Resumo para evitar duplicidade. Para compor a fatura e o Resumo, use "Compra no Cartão".'
              : ''
          );
        }
      },
      fields: [
        { name: 'descricao', label: 'Descrição do Gasto', type: 'text' },
        { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'formaPagamento', label: 'Forma de Pagamento', type: 'select', options: FORMAS_PAGAMENTO },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_DESPESA },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data', type: 'date' }
      ]
    });
    if (!res) return;
    const item = buildQuickDespesa(res);
    setState((prev) => ({ ...prev, despesas: [...prev.despesas, item] }));
    toast(`Despesa adicionada em ${monthName(item.mesRef)}/${item.anoRef}.`);
    return;
  }

  if (kind === 'receita') {
    const res = await openForm({
      title: 'Nova Receita Rápida',
      initialHint: 'Receitas em "Salário" e "VA e VR" permanecem ativas nos meses seguintes até serem removidas.',
      values: {
        categoria: 'Salário',
        responsavel: filters?.visao && filters.visao !== 'Todos' ? filters.visao : 'Ana',
        data: defaultDate,
        status: 'Recebido'
      },
      onFieldChange: (fieldName, val, _inputs, setHint) => {
        if (fieldName === 'categoria' && setHint) {
          setHint(
            isReceitaRecorrente(val)
              ? 'Receitas em "Salário" e "VA e VR" permanecem ativas nos meses seguintes até serem removidas.'
              : ''
          );
        }
      },
      fields: [
        { name: 'descricao', label: 'Fonte / Descrição', type: 'text' },
        { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS_RECEITA },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data', type: 'date' },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_RECEITA }
      ]
    });
    if (!res) return;
    const item = buildQuickReceita(res);
    setState((prev) => ({ ...prev, receitas: [...prev.receitas, item] }));
    toast(`Receita adicionada em ${monthName(item.mesRef)}/${item.anoRef}.`);
    return;
  }

  if (kind === 'cartao_compra') {
    if (!state.cartoes || state.cartoes.length === 0) {
      toast('Cadastre um cartão de crédito primeiro.', 'info');
      await openQuickAdd('cartao', { state, filters, setState, today });
      return;
    }
    const res = await openForm({
      title: 'Compra no Cartão Rápida',
      values: {
        cartaoId: state.cartoes[0].id,
        totalParcelas: 1,
        categoria: 'Alimentação',
        responsavel: defaultResp,
        data: defaultDate
      },
      fields: [
        { name: 'descricao', label: 'Descrição da Despesa', type: 'text' },
        { name: 'valorParcela', label: 'Valor da Parcela (R$)', type: 'money', min: 0 },
        {
          name: 'cartaoId',
          label: 'Cartão Utilizado',
          type: 'select',
          options: state.cartoes.map((c) => ({ value: c.id, label: c.nome }))
        },
        { name: 'totalParcelas', label: 'Total de Parcelas', type: 'int', min: 1, max: 120 },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data Compra', type: 'date' }
      ]
    });
    if (!res) return;
    const item = buildQuickLancamentoCartao(res);
    setState((prev) => ({ ...prev, lancamentos: [...prev.lancamentos, item] }));
    toast('Compra no cartão adicionada.');
    return;
  }

  if (kind === 'cartao') {
    const res = await openForm({
      title: 'Novo Cartão',
      values: {
        diaFechamento: 25,
        diaVencimento: 5,
        responsavel: filters?.visao && filters.visao !== 'Todos' ? filters.visao : 'Ana'
      },
      fields: [
        { name: 'nome', label: 'Cartão / Emissor', type: 'text' },
        { name: 'limite', label: 'Limite Total (R$)', type: 'money', min: 0 },
        { name: 'diaFechamento', label: 'Dia Fechamento', type: 'int', min: 1, max: 31 },
        { name: 'diaVencimento', label: 'Dia Vencimento', type: 'int', min: 1, max: 31 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;
    setState((prev) => ({
      ...prev,
      cartoes: [...prev.cartoes, { id: generateId('card'), ...res }]
    }));
    toast('Cartão adicionado.');
    return;
  }

  if (kind === 'divida') {
    const res = await openForm({
      title: 'Nova Dívida Rápida',
      values: {
        dataInicio: defaultDate,
        taxaJuros: 0,
        parcelasTotais: 12,
        parcelasPagas: 0,
        responsavel: defaultResp
      },
      validate: (data) =>
        data.parcelasPagas > data.parcelasTotais
          ? 'Parcelas Pagas não pode ser maior que Parcelas Totais.'
          : null,
      fields: [
        { name: 'credor', label: 'Credor / Instituição', type: 'text' },
        { name: 'tipo', label: 'Tipo de Dívida', type: 'text' },
        { name: 'dataInicio', label: 'Data Início / 1ª Parcela', type: 'date' },
        { name: 'valorOriginal', label: 'Valor Original (R$)', type: 'money', min: 0 },
        { name: 'taxaJuros', label: 'Taxa Juros (% a.m.)', type: 'percent', min: 0, max: 100 },
        { name: 'valorParcela', label: 'Valor Parcela (R$)', type: 'money', min: 0 },
        { name: 'parcelasTotais', label: 'Parcelas Totais', type: 'int', min: 1, max: 600 },
        { name: 'parcelasPagas', label: 'Parcelas Pagas', type: 'int', min: 0, max: 600 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;
    setState((prev) => ({
      ...prev,
      dividas: [...prev.dividas, { id: generateId('div'), status: 'Em dia', ...res }]
    }));
    toast('Dívida adicionada.');
    return;
  }

  if (kind === 'investimento') {
    const res = await openForm({
      title: 'Novo Investimento Rápido',
      values: {
        classe: CLASSES_ATIVO[0],
        responsavel: defaultResp
      },
      fields: [
        { name: 'ativo', label: 'Ativo / Aplicação', type: 'text' },
        { name: 'classe', label: 'Classe de Ativo', type: 'select', options: CLASSES_ATIVO },
        { name: 'instituicao', label: 'Instituição / Corretora', type: 'text' },
        { name: 'totalAportado', label: 'Total Aportado (R$)', type: 'money', min: 0 },
        { name: 'saldoAtual', label: 'Saldo Atual (R$)', type: 'money', min: 0 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;
    setState((prev) => ({
      ...prev,
      investimentos: [...prev.investimentos, { id: generateId('inv'), objetivo: '', ...res }]
    }));
    toast('Investimento adicionado.');
    return;
  }

  if (kind === 'provisao') {
    const res = await openForm({
      title: 'Nova Provisão Rápida',
      values: {
        mesPrevisto: filters?.mes || 1,
        valorReservado: 0,
        responsavel: defaultResp
      },
      fields: [
        { name: 'descricao', label: 'Descrição', type: 'text' },
        { name: 'mesPrevisto', label: 'Mês Previsto', type: 'monthSelect' },
        { name: 'valorAnual', label: 'Valor Anual Estimado (R$)', type: 'money', min: 0 },
        { name: 'valorReservado', label: 'Valor Já Reservado (R$)', type: 'money', min: 0 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;
    setState((prev) => ({
      ...prev,
      provisoes: [...prev.provisoes, { id: generateId('prov'), status: 'Guardando', ...res }]
    }));
    toast('Provisão adicionada.');
    return;
  }

  if (kind === 'assinatura') {
    const res = await openForm({
      title: 'Nova Assinatura Rápida',
      values: {
        categoria: CATEGORIAS[0],
        periodicidade: 'Mensal',
        formaPagamento: 'Cartão de Crédito',
        diaCobranca: 10,
        responsavel: defaultResp
      },
      fields: [
        { name: 'servico', label: 'Serviço / Assinatura', type: 'text' },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'periodicidade', label: 'Periodicidade', type: 'select', options: PERIODICIDADES_ASSINATURA },
        { name: 'valor', label: 'Valor da Cobrança (R$)', type: 'money', min: 0 },
        { name: 'formaPagamento', label: 'Forma de Pagamento / Cartão', type: 'select', options: FORMAS_PAGAMENTO },
        { name: 'diaCobranca', label: 'Dia Cobrança', type: 'int', min: 1, max: 31 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;
    setState((prev) => ({
      ...prev,
      assinaturas: [...prev.assinaturas, { id: generateId('ass'), status: 'Ativa', ...res }]
    }));
    toast('Assinatura adicionada.');
    return;
  }

  if (kind === 'meta') {
    const res = await openForm({
      title: 'Nova Meta Rápida',
      values: {
        prazo: defaultYm,
        valorGuardado: 0,
        responsavel: defaultResp
      },
      fields: [
        { name: 'objetivo', label: 'Objetivo', type: 'text' },
        { name: 'prazo', label: 'Prazo (Mês/Ano)', type: 'month' },
        { name: 'valorAlvo', label: 'Valor Alvo (R$)', type: 'money', min: 0 },
        { name: 'valorGuardado', label: 'Valor Guardado (R$)', type: 'money', min: 0 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;
    setState((prev) => ({
      ...prev,
      metas: [...prev.metas, { id: generateId('meta'), ...res }]
    }));
    toast('Meta adicionada.');
  }
}
