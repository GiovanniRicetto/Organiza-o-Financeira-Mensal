import {
  RESPONSAVEIS,
  CATEGORIAS,
  CATEGORIAS_RECEITA,
  TIPOS_RECEBIMENTO,
  STATUS_RECEITA,
  STATUS_DESPESA,
  FORMAS_PAGAMENTO,
  CLASSES_ATIVO,
  PERIODICIDADES_ASSINATURA
} from './schema.js';
import { generateId } from './storage.js';
import { parseISODateParts, defaultDateForFilters, monthName } from './format.js';
import { openForm, toast } from './ui.js';
import {
  computeReceitaHint,
  syncReceitaFields,
  computeDespesaHint,
  syncDespesaFields,
  computeCartaoHint,
  syncCartaoFields,
  buildOutOfFilterSuffix
} from './form-helpers.js';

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
  status = 'Pago',
  recorrente = false
}) {
  const { mesRef, anoRef } = resolveMesAno(data);
  const item = {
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
  if (recorrente) {
    item.recorrente = true;
  }
  return item;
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
  const defaultDate = defaultDateForFilters(filters, today);
  const defaultParts = parseISODateParts(defaultDate) || { mes: today.getMonth() + 1, ano: today.getFullYear() };
  const defaultYm = `${defaultParts.ano}-${String(defaultParts.mes).padStart(2, '0')}`;

  if (kind === 'despesa') {
    const res = await openForm({
      title: 'Nova Despesa Rápida',
      initialHint: computeDespesaHint(state, {
        formaPagamento: 'PIX',
        mesRef: defaultParts.mes,
        anoRef: defaultParts.ano,
        visao: defaultResp,
        recorrente: false
      }),
      values: {
        categoria: 'Alimentação',
        formaPagamento: 'PIX',
        recorrenteModo: 'avulsa',
        responsavel: defaultResp,
        data: defaultDate,
        status: 'Pago'
      },
      onFieldChange: async (fieldName, val, inputs, setHint) => {
        await syncDespesaFields({ state, fieldName, val, inputs, setHint, filters });
      },
      fields: [
        { name: 'descricao', label: 'Descrição do Gasto', type: 'text' },
        { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'formaPagamento', label: 'Forma de Pagamento', type: 'select', options: FORMAS_PAGAMENTO },
        {
          name: 'recorrenteModo',
          label: 'Frequência',
          type: 'select',
          options: [
            { value: 'avulsa', label: 'Avulsa (somente este mês)' },
            { value: 'mensal', label: 'Fixa Mensal (repete todos os meses)' }
          ]
        },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_DESPESA },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data', type: 'date' }
      ]
    });
    if (!res) return;
    const { recorrenteModo, ...rest } = res;
    const item = buildQuickDespesa({ ...rest, recorrente: recorrenteModo === 'mensal' });
    setState((prev) => ({ ...prev, despesas: [...prev.despesas, item] }));
    toast(`Despesa adicionada em ${monthName(item.mesRef)}/${item.anoRef}${buildOutOfFilterSuffix(item.mesRef, item.anoRef, filters)}.`);
    return;
  }

  if (kind === 'receita') {
    const initialCat = 'Salário - CLT - Líquido';
    const res = await openForm({
      title: 'Nova Receita Rápida',
      initialHint: computeReceitaHint(initialCat),
      values: {
        tipoRecebimento: 'conta',
        categoria: initialCat,
        responsavel: filters?.visao && filters.visao !== 'Todos' ? filters.visao : 'Ana',
        data: defaultDate,
        status: 'Recebido'
      },
      onFieldChange: syncReceitaFields,
      fields: [
        { name: 'tipoRecebimento', label: 'Tipo de Recebimento', type: 'select', options: TIPOS_RECEBIMENTO, transient: true },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS_RECEITA },
        { name: 'descricao', label: 'Fonte / Descrição', type: 'text' },
        { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data', type: 'date' },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_RECEITA }
      ]
    });
    if (!res) return;
    const item = buildQuickReceita(res);
    setState((prev) => ({ ...prev, receitas: [...prev.receitas, item] }));
    toast(`Receita adicionada em ${monthName(item.mesRef)}/${item.anoRef}${buildOutOfFilterSuffix(item.mesRef, item.anoRef, filters)}.`);
    return;
  }

  if (kind === 'cartao_compra') {
    if (!state.cartoes || state.cartoes.length === 0) {
      toast('Cadastre um cartão de crédito primeiro.', 'info');
      await openQuickAdd('cartao', { state, filters, setState, today });
      return;
    }
    const defaultCardId = state.cartoes[0].id;
    const res = await openForm({
      title: 'Compra no Cartão Rápida',
      initialHint: computeCartaoHint(state.cartoes, defaultDate, defaultCardId, 1, 0),
      values: {
        cartaoId: defaultCardId,
        totalParcelas: 1,
        categoria: 'Alimentação',
        responsavel: defaultResp,
        data: defaultDate
      },
      onFieldChange: async (fieldName, _val, inputs, setHint) => {
        await syncCartaoFields(state.cartoes, fieldName, inputs, setHint);
      },
      fields: [
        { name: 'descricao', label: 'Descrição da Despesa', type: 'text' },
        { name: 'totalParcelas', label: 'Total de Parcelas', type: 'int', min: 1, max: 120 },
        { name: 'valorTotal', label: 'Valor Total (R$ — opcional)', type: 'money', min: 0, required: false, transient: true },
        { name: 'valorParcela', label: 'Valor da Parcela (R$)', type: 'money', min: 0 },
        {
          name: 'cartaoId',
          label: 'Cartão Utilizado',
          type: 'select',
          options: state.cartoes.map((c) => ({ value: c.id, label: c.nome }))
        },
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
