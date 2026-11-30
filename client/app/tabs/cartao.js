import { formatBRL, formatDate, formatPct, todayISO } from '../format.js';
import { RESPONSAVEIS, CATEGORIAS, STATUS_LANCAMENTO } from '../schema.js';
import {
  resumoCartoes,
  lancamentoCalc,
  faturaPorResponsavel,
  matchVisao,
  avancarMesParcelas
} from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, openForm, confirmDialog, toast, moneySpan } from '../ui.js';

function formatDia(dia) {
  return `Dia ${String(dia).padStart(2, '0')}`;
}

export function render(container, { state, filters, setState }) {
  const resumo = resumoCartoes(state, filters.visao);
  const cartoesMap = new Map(state.cartoes.map((c) => [c.id, c.nome]));

  const lancamentosFiltrados = state.lancamentos
    .filter((l) => matchVisao(l.responsavel, filters.visao))
    .map(lancamentoCalc)
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

  const totalValorCompra = lancamentosFiltrados.reduce((acc, l) => acc + l.valorTotal, 0);
  const totalNaFatura = lancamentosFiltrados.reduce((acc, l) => acc + l.valorNaFatura, 0);
  const consResp = faturaPorResponsavel(state);

  const abrirFormCartao = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Cartão' : 'Novo Cartão',
      values: existing || {
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Ana',
        diaFechamento: 25,
        diaVencimento: 5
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

    if (existing) {
      setState((prev) => ({
        ...prev,
        cartoes: prev.cartoes.map((c) => (c.id === existing.id ? { ...c, ...res } : c))
      }));
      toast('Cartão atualizado.');
    } else {
      setState((prev) => ({
        ...prev,
        cartoes: [...prev.cartoes, { id: generateId('card'), ...res }]
      }));
      toast('Cartão adicionado.');
    }
  };

  const abrirFormLancamento = async (existing = null) => {
    if (state.cartoes.length === 0) {
      toast('Cadastre um cartão de crédito primeiro.', 'error');
      return;
    }

    const res = await openForm({
      title: existing ? 'Editar Lançamento no Cartão' : 'Novo Lançamento no Cartão',
      values: existing || {
        data: todayISO(),
        cartaoId: state.cartoes[0].id,
        categoria: 'Alimentação',
        parcelaAtual: 1,
        totalParcelas: 1,
        status: 'À Vista',
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
      },
      validate: (data) =>
        data.parcelaAtual > data.totalParcelas
          ? 'Parcela Atual não pode ser maior que Total Parcelas.'
          : null,
      fields: [
        { name: 'data', label: 'Data Compra', type: 'date' },
        { name: 'descricao', label: 'Descrição da Despesa', type: 'text' },
        {
          name: 'cartaoId',
          label: 'Cartão Utilizado',
          type: 'select',
          options: state.cartoes.map((c) => ({ value: c.id, label: c.nome }))
        },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'parcelaAtual', label: 'Parcela Atual', type: 'int', min: 1, max: 120 },
        { name: 'totalParcelas', label: 'Total Parcelas', type: 'int', min: 1, max: 120 },
        { name: 'valorParcela', label: 'Valor Parcela (R$)', type: 'money', min: 0 },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_LANCAMENTO },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        lancamentos: prev.lancamentos.map((l) => (l.id === existing.id ? { ...l, ...res } : l))
      }));
      toast('Lançamento atualizado.');
    } else {
      setState((prev) => ({
        ...prev,
        lancamentos: [...prev.lancamentos, { id: generateId('lanc'), ...res }]
      }));
      toast('Lançamento adicionado.');
    }
  };

  // Tabela 1 — RESUMO DE LIMITES E FATURAS
  const secCartoes = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'RESUMO DE LIMITES E FATURAS'),
        h('p', { className: 'section-subtitle' }, 'Controle e Gestão de Cartões de Crédito')
      ),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({ variant: 'filled', label: 'Novo Cartão', icon: 'add', onClick: () => abrirFormCartao() })
      )
    ),
    dataTable({
      columns: [
        { key: 'nome', label: 'Cartão / Emissor', renderTotal: () => 'TOTAL CONSOLIDADO' },
        { key: 'limite', label: 'Limite Total (R$)', align: 'num', render: (r) => formatBRL(r.limite) },
        { key: 'faturaAtual', label: 'Fatura Atual (R$)', align: 'num', render: (r) => formatBRL(r.faturaAtual) },
        {
          key: 'limiteDisponivel',
          label: 'Limite Disponível (R$)',
          align: 'num',
          render: (r) => moneySpan(r.limiteDisponivel, { colored: r.limiteDisponivel < 0 })
        },
        { key: 'pctComprometido', label: '% Comprometido', align: 'num', render: (r) => formatPct(r.pctComprometido, 1) },
        { key: 'diaFechamento', label: 'Dia Fechamento', render: (r) => formatDia(r.diaFechamento), renderTotal: () => '-' },
        { key: 'diaVencimento', label: 'Dia Vencimento', render: (r) => formatDia(r.diaVencimento), renderTotal: () => '-' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '-' }
      ],
      rows: resumo.rows,
      totalRow: resumo.total,
      onEdit: (c) => abrirFormCartao(c),
      onDelete: async (c) => {
        const emUso = state.lancamentos.some((l) => l.cartaoId === c.id);
        if (emUso) {
          toast('Não é possível excluir um cartão que possui lançamentos vinculados.', 'error');
          return;
        }
        const ok = await confirmDialog('Excluir Cartão', `Deseja excluir o cartão "${c.nome}"?`, 'Excluir');
        if (!ok) return;
        setState((prev) => ({
          ...prev,
          cartoes: prev.cartoes.filter((item) => item.id !== c.id)
        }));
        toast('Cartão excluído.');
      }
    })
  );

  // Tabela 2 — LANÇAMENTOS E COMPRAS PARCELADAS NO CARTÃO
  const secLancamentos = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h('h2', { className: 'section-title' }, 'LANÇAMENTOS E COMPRAS PARCELADAS NO CARTÃO'),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({
          variant: 'tonal',
          label: 'Avançar Mês das Parcelas',
          icon: 'skip_next',
          onClick: async () => {
            const ok = await confirmDialog(
              'Avançar Mês das Parcelas',
              'Compras com status "Ativa" terão a Parcela Atual incrementada em +1 (passando para "Quitada" ao ultrapassar o total). Compras "À Vista" serão marcadas como "Quitada". Deseja continuar?',
              'Avançar Mês'
            );
            if (!ok) return;
            const anterior = state.lancamentos;
            setState((prev) => ({
              ...prev,
              lancamentos: avancarMesParcelas(prev.lancamentos)
            }));
            toast('Parcelas avançadas em +1 mês.', {
              actionLabel: 'Desfazer',
              onAction: () => {
                setState((prev) => ({ ...prev, lancamentos: anterior }));
                toast('Avanço de parcelas desfeito.');
              }
            });
          }
        }),
        mdButton({ variant: 'filled', label: 'Novo Lançamento', icon: 'add', onClick: () => abrirFormLancamento() })
      )
    ),
    dataTable({
      columns: [
        { key: 'data', label: 'Data Compra', render: (r) => formatDate(r.data), renderTotal: () => 'TOTAL DA FATURA DO MÊS' },
        { key: 'descricao', label: 'Descrição da Despesa', renderTotal: () => '' },
        { key: 'cartaoId', label: 'Cartão Utilizado', render: (r) => cartoesMap.get(r.cartaoId) || r.cartaoId, renderTotal: () => '' },
        { key: 'categoria', label: 'Categoria', renderTotal: () => '' },
        { key: 'parcelaAtual', label: 'Parcela Atual', align: 'num', renderTotal: () => '' },
        { key: 'totalParcelas', label: 'Total Parcelas', align: 'num', renderTotal: () => '' },
        { key: 'valorParcela', label: 'Valor Parcela (R$)', align: 'num', render: (r) => formatBRL(r.valorParcela), renderTotal: () => '' },
        { key: 'valorTotal', label: 'Valor Total (R$)', align: 'num', render: (r) => formatBRL(r.valorTotal) },
        { key: 'valorNaFatura', label: 'Valor na Fatura (R$)', align: 'num', render: (r) => formatBRL(r.valorNaFatura) },
        { key: 'status', label: 'Status', render: (r) => badge(r.status), renderTotal: () => '' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '' }
      ],
      rows: lancamentosFiltrados,
      totalRow: {
        valorTotal: totalValorCompra,
        valorNaFatura: totalNaFatura
      },
      onEdit: (l) => abrirFormLancamento(l),
      onDelete: async (l) => {
        const ok = await confirmDialog('Excluir Lançamento', `Deseja excluir "${l.descricao}"?`, 'Excluir');
        if (!ok) return;
        setState((prev) => ({
          ...prev,
          lancamentos: prev.lancamentos.filter((item) => item.id !== l.id)
        }));
        toast('Lançamento excluído.');
      }
    })
  );

  // Tabela 3 — CONSOLIDAÇÃO DE FATURA POR RESPONSÁVEL
  const secConsolidacao = h(
    'section',
    { className: 'section-card' },
    h('div', { className: 'section-header' }, h('h2', { className: 'section-title' }, 'CONSOLIDAÇÃO DE FATURA POR RESPONSÁVEL')),
    dataTable({
      columns: [
        { key: 'responsavel', label: 'Responsável' },
        { key: 'faturaAtual', label: 'Fatura Atual (R$)', align: 'num', render: (r) => formatBRL(r.faturaAtual) },
        { key: 'valorTotalParcelado', label: 'Valor Total Parcelado (R$)', align: 'num', render: (r) => formatBRL(r.valorTotalParcelado) },
        { key: 'pctFatura', label: '% da Fatura', align: 'num', render: (r) => formatPct(r.pctFatura, 1) }
      ],
      rows: consResp.rows,
      totalRow: consResp.total
    })
  );

  container.append(secCartoes, secLancamentos, secConsolidacao);
}
