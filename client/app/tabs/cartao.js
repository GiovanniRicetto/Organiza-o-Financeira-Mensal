import { formatBRL, formatDate, formatPct, monthName, parseISODateParts, todayISO } from '../format.js';
import { RESPONSAVEIS, CATEGORIAS, STATUS_LANCAMENTO } from '../schema.js';
import {
  resumoCartoes,
  lancamentoCalc,
  faturaPorResponsavel,
  matchVisao,
  avancarMesParcelas,
  sortByDateDesc,
  matchBuscaEStatus
} from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, openForm, confirmDialog, toast, toastUndo, moneySpan } from '../ui.js';

function formatDia(dia) {
  return `Dia ${String(dia).padStart(2, '0')}`;
}

let mostrarTodosCartao = false;
let buscaCartao = '';

export function render(container, { state, filters, setState }) {
  const resumo = resumoCartoes(state, filters.visao, filters);
  const cartoesMap = new Map(state.cartoes.map((c) => [c.id, c.nome]));
  const mesAnoLabel = `${monthName(filters.mes)}/${filters.ano}`;
  const consResp = faturaPorResponsavel(state, filters);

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

    const computeLancHint = (dataStr, cartaoId, total) => {
      const msgs = [];
      const parts = parseISODateParts(dataStr);
      const cartao = state.cartoes.find((c) => c.id === cartaoId);
      if (parts && cartao && parts.dia >= cartao.diaFechamento) {
        msgs.push(`Compra no dia ou após o fechamento (dia ${cartao.diaFechamento}): 1ª parcela será projetada na fatura do mês seguinte.`);
      }
      if (total > 1) {
        msgs.push('Parcelas projetadas automaticamente nos meses seguintes.');
      }
      return msgs.join(' ');
    };

    const initialVals = existing || {
      data: todayISO(),
      cartaoId: state.cartoes[0].id,
      categoria: 'Alimentação',
      parcelaAtual: 1,
      totalParcelas: 1,
      status: 'À Vista',
      responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
    };

    const res = await openForm({
      title: existing ? 'Editar Lançamento no Cartão' : 'Novo Lançamento no Cartão',
      initialHint: computeLancHint(initialVals.data, initialVals.cartaoId, initialVals.totalParcelas),
      values: initialVals,
      onFieldChange: async (fieldName, _val, inputs, setHint) => {
        const totalEl = inputs.get('totalParcelas');
        const statusEl = inputs.get('status');
        const dataEl = inputs.get('data');
        const cartaoEl = inputs.get('cartaoId');
        const total = Number(totalEl?.value);
        if (fieldName === 'totalParcelas' && statusEl && Number.isInteger(total) && total >= 1) {
          if (statusEl.updateComplete) await statusEl.updateComplete;
          if (total > 1 && statusEl.value === 'À Vista') {
            statusEl.value = 'Ativa';
          } else if (total === 1 && statusEl.value === 'Ativa') {
            statusEl.value = 'À Vista';
          }
        }
        if (setHint) {
          setHint(computeLancHint(dataEl?.value, cartaoEl?.value, total));
        }
      },
      validate: (data) => {
        if (data.parcelaAtual > data.totalParcelas) {
          return 'Parcela Atual não pode ser maior que Total Parcelas.';
        }
        if (data.status === 'À Vista' && data.totalParcelas > 1) {
          return 'Compras com mais de 1 parcela devem ter status "Ativa" (ou "Quitada").';
        }
        return null;
      },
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
        const snapshot = state.cartoes;
        setState((prev) => ({
          ...prev,
          cartoes: prev.cartoes.filter((item) => item.id !== c.id)
        }));
        toastUndo('Cartão excluído.', () => setState((prev) => ({ ...prev, cartoes: snapshot })), 'Exclusão desfeita.');
      }
    })
  );

  // Tabela 2 — LANÇAMENTOS E COMPRAS PARCELADAS NO CARTÃO
  const lancTableWrap = h('div');
  const subtitleEl = h('p', { className: 'section-subtitle' });

  const renderLancamentosTable = () => {
    subtitleEl.textContent = mostrarTodosCartao
      ? `Exibindo todos os lançamentos (fatura calculada para ${mesAnoLabel})`
      : `Fatura projetada para ${mesAnoLabel} (considera fechamento do cartão)`;

    const lancamentosFiltrados = state.lancamentos
      .filter((l) => matchVisao(l.responsavel, filters.visao))
      .map((l) => lancamentoCalc(l, filters, state.cartoes))
      .filter((l) => (mostrarTodosCartao || l.ativoNoPeriodo) && matchBuscaEStatus(l, buscaCartao, 'Todos'))
      .sort(sortByDateDesc);

    const totalValorCompra = lancamentosFiltrados.reduce((acc, l) => acc + l.valorTotal, 0);
    const totalNaFatura = lancamentosFiltrados.reduce((acc, l) => acc + l.valorNaFatura, 0);

    lancTableWrap.replaceChildren(
      dataTable({
        columns: [
          { key: 'data', label: 'Data Compra', render: (r) => formatDate(r.data), renderTotal: () => 'TOTAL DA FATURA DO MÊS' },
          { key: 'descricao', label: 'Descrição da Despesa', renderTotal: () => '' },
          { key: 'cartaoId', label: 'Cartão Utilizado', render: (r) => cartoesMap.get(r.cartaoId) || r.cartaoId, renderTotal: () => '' },
          { key: 'categoria', label: 'Categoria', renderTotal: () => '' },
          {
            key: 'parcelaAtual',
            label: 'Parcela no Mês',
            align: 'num',
            render: (r) => (r.parcelaNoPeriodo !== null ? String(r.parcelaNoPeriodo) : `${r.parcelaAtual} (fora)`),
            renderTotal: () => ''
          },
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
          const snapshot = state.lancamentos;
          setState((prev) => ({
            ...prev,
            lancamentos: prev.lancamentos.filter((item) => item.id !== l.id)
          }));
          toastUndo('Lançamento excluído.', () => setState((prev) => ({ ...prev, lancamentos: snapshot })), 'Exclusão desfeita.');
        }
      })
    );
  };

  const checkboxTodos = h('md-checkbox', { 'touch-target': 'wrapper' });
  checkboxTodos.checked = mostrarTodosCartao;
  checkboxTodos.addEventListener('change', (e) => {
    mostrarTodosCartao = Boolean(e.target.checked);
    renderLancamentosTable();
  });
  const toggleTodosLabel = h(
    'label',
    { className: 'checkbox-inline' },
    checkboxTodos,
    'Mostrar todos os lançamentos'
  );

  const buscaInput = h('input', {
    type: 'search',
    className: 'toolbar-search-input',
    placeholder: 'Buscar compra no cartão...',
    'aria-label': 'Buscar compra no cartão',
    value: buscaCartao,
    onInput: (e) => {
      buscaCartao = e.target.value;
      renderLancamentosTable();
    }
  });

  renderLancamentosTable();

  const secLancamentos = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'LANÇAMENTOS E COMPRAS PARCELADAS NO CARTÃO'),
        subtitleEl
      ),
      h(
        'div',
        { className: 'section-actions' },
        toggleTodosLabel,
        mdButton({
          variant: 'tonal',
          label: 'Avançar Mês das Parcelas',
          icon: 'skip_next',
          onClick: async () => {
            const ok = await confirmDialog(
              'Avançar Mês das Parcelas',
              'Compras com status "Ativa" terão a Parcela Atual incrementada em +1 (passando para "Quitada" ao ultrapassar o total). Compras "À Vista" serão marcadas como "Quitada" mantendo o histórico nos meses anteriores. Deseja continuar?',
              'Avançar Mês'
            );
            if (!ok) return;
            const anterior = state.lancamentos;
            setState((prev) => ({
              ...prev,
              lancamentos: avancarMesParcelas(prev.lancamentos)
            }));
            toastUndo('Parcelas avançadas em +1 mês.', () => setState((prev) => ({ ...prev, lancamentos: anterior })), 'Avanço de parcelas desfeito.');
          }
        }),
        mdButton({ variant: 'filled', label: 'Novo Lançamento', icon: 'add', onClick: () => abrirFormLancamento() })
      )
    ),
    h('div', { className: 'tab-toolbar-row' }, buscaInput),
    lancTableWrap
  );

  // Tabela 3 — CONSOLIDAÇÃO DE FATURA POR RESPONSÁVEL
  const consRespRows = consResp.rows.filter((r) => matchVisao(r.responsavel, filters.visao));
  const consRespTotal =
    filters.visao === 'Todos'
      ? consResp.total
      : {
          responsavel: `TOTAL (${filters.visao})`,
          faturaAtual: consRespRows.reduce((acc, r) => acc + r.faturaAtual, 0),
          valorTotalParcelado: consRespRows.reduce((acc, r) => acc + r.valorTotalParcelado, 0),
          pctFatura: consRespRows.reduce((acc, r) => acc + r.pctFatura, 0)
        };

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
      rows: consRespRows,
      totalRow: consRespTotal
    })
  );

  container.append(secCartoes, secLancamentos, secConsolidacao);
}
