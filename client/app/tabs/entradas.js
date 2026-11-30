import { formatBRL, formatDate, monthName, parseISODateParts, todayISO } from '../format.js';
import {
  RESPONSAVEIS,
  CATEGORIAS,
  CATEGORIAS_RECEITA,
  STATUS_RECEITA,
  FORMAS_PAGAMENTO,
  STATUS_DESPESA,
  isReceitaRecorrente
} from '../schema.js';
import {
  matchPeriodo,
  matchVisao,
  receitasNoPeriodo,
  totaisAba2,
  projetarDespesasCredito,
  projetarDespesasAssinaturas,
  projetarDespesasCreditoAno,
  sortByDateDesc,
  matchBuscaEStatus
} from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, openForm, confirmDialog, toast, toastUndo } from '../ui.js';

let mostrarTodos = false;
let buscaTexto = '';
let statusFiltro = 'Todos';

export function render(container, { state, filters, setState }) {
  const mesLabel = monthName(filters.mes).toUpperCase();
  const totais = totaisAba2(state, filters);

  const syncMesAnoFromDate = async (fieldName, val, inputs) => {
    if (fieldName !== 'data') return;
    const parts = parseISODateParts(val);
    if (!parts) return;
    const mesInput = inputs.get('mesRef');
    const anoInput = inputs.get('anoRef');
    if (mesInput) {
      if (mesInput.updateComplete) await mesInput.updateComplete;
      mesInput.value = String(parts.mes);
    }
    if (anoInput) {
      anoInput.value = String(parts.ano);
    }
  };

  const abrirFormReceita = async (existing = null) => {
    const defaultDate = existing?.data || todayISO();
    const parts = parseISODateParts(defaultDate) || { mes: filters.mes, ano: new Date().getFullYear() };
    const initialCat = existing?.categoria || 'Salário';

    const res = await openForm({
      title: existing ? 'Editar Receita' : 'Nova Receita',
      initialHint:
        isReceitaRecorrente(initialCat)
          ? 'Receitas em "Salário" e "VA e VR" permanecem ativas automaticamente todos os meses seguintes até serem removidas.'
          : '',
      values: existing || {
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Ana',
        data: defaultDate,
        categoria: 'Salário',
        status: 'Recebido',
        mesRef: parts.mes,
        anoRef: parts.ano
      },
      onFieldChange: async (fieldName, val, inputs, setHint) => {
        await syncMesAnoFromDate(fieldName, val, inputs);
        if (fieldName === 'categoria' && setHint) {
          setHint(
            isReceitaRecorrente(val)
              ? 'Receitas em "Salário" e "VA e VR" permanecem ativas automaticamente todos os meses seguintes até serem removidas.'
              : ''
          );
        }
      },
      fields: [
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data', type: 'date' },
        { name: 'descricao', label: 'Fonte / Descrição', type: 'text' },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS_RECEITA },
        { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_RECEITA },
        { name: 'mesRef', label: 'Mês Ref.', type: 'monthSelect' },
        { name: 'anoRef', label: 'Ano Ref.', type: 'int', min: 1900, max: 2100 }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        receitas: prev.receitas.map((r) => (r.id === existing.id ? { ...r, ...res } : r))
      }));
      toast('Receita atualizada.');
    } else {
      setState((prev) => ({
        ...prev,
        receitas: [...prev.receitas, { id: generateId('rec'), ...res }]
      }));
      toast('Receita adicionada.');
    }
  };

  const handleDespesaFieldChange = async (fieldName, val, inputs, setHint) => {
    await syncMesAnoFromDate(fieldName, val, inputs);
    if (fieldName === 'formaPagamento' && setHint) {
      setHint(
        val === 'Cartão de Crédito'
          ? 'Aviso: despesas marcadas como "Cartão de Crédito" não somam no Resumo para evitar duplicidade. Para compor a fatura e o Resumo, lance na aba Cartão de Crédito.'
          : ''
      );
    }
  };

  const abrirFormDespesa = async (existing = null) => {
    const defaultDate = existing?.data || todayISO();
    const parts = parseISODateParts(defaultDate) || { mes: filters.mes, ano: new Date().getFullYear() };
    const initialForma = existing?.formaPagamento || 'PIX';

    const res = await openForm({
      title: existing ? 'Editar Despesa' : 'Nova Despesa',
      initialHint:
        initialForma === 'Cartão de Crédito'
          ? 'Aviso: despesas marcadas como "Cartão de Crédito" não somam no Resumo para evitar duplicidade. Para compor a fatura e o Resumo, lance na aba Cartão de Crédito.'
          : '',
      values: existing || {
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto',
        data: defaultDate,
        categoria: 'Alimentação',
        formaPagamento: 'PIX',
        status: 'Pago',
        mesRef: parts.mes,
        anoRef: parts.ano
      },
      onFieldChange: handleDespesaFieldChange,
      fields: [
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
        { name: 'data', label: 'Data', type: 'date' },
        { name: 'descricao', label: 'Descrição do Gasto', type: 'text' },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'formaPagamento', label: 'Forma de Pagamento', type: 'select', options: FORMAS_PAGAMENTO },
        { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_DESPESA },
        { name: 'mesRef', label: 'Mês Ref.', type: 'monthSelect' },
        { name: 'anoRef', label: 'Ano Ref.', type: 'int', min: 1900, max: 2100 }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        despesas: prev.despesas.map((d) => (d.id === existing.id ? { ...d, ...res } : d))
      }));
      toast('Despesa atualizada.');
    } else {
      setState((prev) => ({
        ...prev,
        despesas: [...prev.despesas, { id: generateId('desp'), ...res }]
      }));
      toast('Despesa adicionada.');
    }
  };

  const tablesWrap = h('div', { className: 'tab-tables-stack' });

  const renderTables = () => {
    const receitasBase = mostrarTodos
      ? state.receitas.filter((r) => matchVisao(r.responsavel, filters.visao))
      : receitasNoPeriodo(state, filters);
    const receitasFiltradas = receitasBase
      .filter((r) => matchBuscaEStatus(r, buscaTexto, statusFiltro))
      .sort(sortByDateDesc);

    const despesasManuais = state.despesas.filter(
      (d) =>
        matchVisao(d.responsavel, filters.visao) &&
        (mostrarTodos || matchPeriodo(d, filters)) &&
        matchBuscaEStatus(d, buscaTexto, statusFiltro)
    );
    const despesasProjetadasLista = mostrarTodos
      ? projetarDespesasCreditoAno(state, filters)
      : [...projetarDespesasCredito(state, filters), ...projetarDespesasAssinaturas(state, filters)];
    const despesasProjetadas = despesasProjetadasLista.filter((d) =>
      matchBuscaEStatus(d, buscaTexto, statusFiltro)
    );
    const despesasFiltradas = [...despesasManuais, ...despesasProjetadas].sort(sortByDateDesc);

    const periodoHeaderLabel = mostrarTodos
      ? `TODOS OS LANÇAMENTOS (${filters.ano})`
      : `${mesLabel} DE ${filters.ano}`;

    const receitasSection = h(
      'section',
      { className: 'section-card' },
      h(
        'div',
        { className: 'section-header' },
        h(
          'div',
          null,
          h('h2', { className: 'section-title' }, `RECEITAS E ENTRADAS - ${periodoHeaderLabel}`),
          h('p', { className: 'section-subtitle' }, 'Controle Mensal de Entradas e Gastos')
        ),
        h(
          'div',
          { className: 'section-actions' },
          h('span', { className: 'header-kpi-pill' }, `TOTAL RECEITAS (MÊS): ${formatBRL(totais.totalReceitas)}`),
          mdButton({ variant: 'filled', label: 'Nova Receita', icon: 'add', onClick: () => abrirFormReceita() })
        )
      ),
      dataTable({
        columns: [
          { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel) },
          { key: 'data', label: 'Data', render: (r) => formatDate(r.data) },
          {
            key: 'descricao',
            label: 'Fonte / Descrição',
            render: (r) =>
              r.origem === 'salario_recorrente'
                ? h('span', null, `${r.descricao} `, badge('Ativa'))
                : r.descricao
          },
          { key: 'categoria', label: 'Categoria' },
          { key: 'valor', label: 'Valor (R$)', align: 'num', render: (r) => formatBRL(r.valor) },
          { key: 'status', label: 'Status', render: (r) => badge(r.status) },
          { key: 'mesRef', label: 'Mês Ref.', render: (r) => `${monthName(r.mesRef)}/${r.anoRef}` }
        ],
        rows: receitasFiltradas,
        extraActions: [
          {
            icon: 'check_circle',
            label: 'Marcar como Recebido',
            isVisible: (r) => r.status !== 'Recebido',
            onClick: (r) => {
              if (r.origem === 'salario_recorrente') {
                setState((prev) => ({
                  ...prev,
                  receitas: prev.receitas.map((item) => {
                    if (item.id !== r.origemId) return item;
                    const meses = Array.isArray(item.mesesRecebidos) ? item.mesesRecebidos : [];
                    if (meses.includes(r.periodoYM)) return item;
                    return { ...item, mesesRecebidos: [...meses, r.periodoYM] };
                  })
                }));
              } else {
                setState((prev) => ({
                  ...prev,
                  receitas: prev.receitas.map((item) => (item.id === r.id ? { ...item, status: 'Recebido' } : item))
                }));
              }
              toast(`"${r.descricao}" marcada como Recebido.`);
            }
          }
        ],
        onEdit: (r) => {
          const target = r.origem === 'salario_recorrente'
            ? state.receitas.find((item) => item.id === r.origemId)
            : r;
          if (target) abrirFormReceita(target);
        },
        onDelete: async (r) => {
          const targetId = r.origem === 'salario_recorrente' ? r.origemId : r.id;
          const msg = r.origem === 'salario_recorrente' || isReceitaRecorrente(r.categoria)
            ? `Deseja remover a receita recorrente "${r.descricao}" (${formatBRL(r.valor)})? Ela deixará de aparecer em todos os meses.`
            : `Deseja excluir "${r.descricao}" (${formatBRL(r.valor)})?`;
          const ok = await confirmDialog('Excluir Receita', msg, 'Excluir');
          if (!ok) return;
          const snapshot = state.receitas;
          setState((prev) => ({
            ...prev,
            receitas: prev.receitas.filter((item) => item.id !== targetId)
          }));
          toastUndo('Receita excluída.', () => setState((prev) => ({ ...prev, receitas: snapshot })), 'Exclusão desfeita.');
        }
      })
    );

    const despesasSection = h(
      'section',
      { className: 'section-card' },
      h(
        'div',
        { className: 'section-header' },
        h('h2', { className: 'section-title' }, `DESPESAS E GASTOS - ${periodoHeaderLabel}`),
        h(
          'div',
          { className: 'section-actions' },
          h('span', { className: 'header-kpi-pill' }, `TOTAL GASTOS (MÊS): ${formatBRL(totais.totalDespesas)}`),
          mdButton({ variant: 'filled', label: 'Nova Despesa', icon: 'add', onClick: () => abrirFormDespesa() })
        )
      ),
      dataTable({
        columns: [
          { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel) },
          { key: 'data', label: 'Data', render: (r) => formatDate(r.data) },
          { key: 'descricao', label: 'Descrição do Gasto' },
          { key: 'categoria', label: 'Categoria' },
          { key: 'formaPagamento', label: 'Forma de Pagamento' },
          { key: 'valor', label: 'Valor (R$)', align: 'num', render: (r) => formatBRL(r.valor) },
          { key: 'status', label: 'Status', render: (r) => badge(r.status) },
          { key: 'mesRef', label: 'Mês Ref.', render: (r) => `${monthName(r.mesRef)}/${r.anoRef}` }
        ],
        rows: despesasFiltradas,
        extraActions: [
          {
            icon: 'check_circle',
            label: 'Marcar como Pago',
            isVisible: (d) => !d.origem && d.status !== 'Pago',
            onClick: (d) => {
              setState((prev) => ({
                ...prev,
                despesas: prev.despesas.map((item) => (item.id === d.id ? { ...item, status: 'Pago' } : item))
              }));
              toast(`"${d.descricao}" marcada como Pago.`);
            }
          }
        ],
        onEdit: (d) => {
          if (d.origem === 'cartao') {
            window.location.hash = '#cartao';
            toast('Parcela vinculada ao Cartão de Crédito. Edite na aba Cartão.');
            return;
          }
          if (d.origem === 'divida') {
            window.location.hash = '#dividas';
            toast('Parcela vinculada a Dívidas Ativas. Edite na aba Dívidas.');
            return;
          }
          if (d.origem === 'assinatura') {
            window.location.hash = '#planejamento';
            toast('Assinatura recorrente projetada. Edite na aba Planejamento.');
            return;
          }
          abrirFormDespesa(d);
        },
        onDelete: async (d) => {
          if (d.origem === 'cartao') {
            toast('Parcela gerada pelo Cartão de Crédito. Exclua o lançamento na aba Cartão.', 'error');
            return;
          }
          if (d.origem === 'divida') {
            toast('Parcela gerada por Dívidas Ativas. Exclua ou quite na aba Dívidas.', 'error');
            return;
          }
          if (d.origem === 'assinatura') {
            toast('Assinatura recorrente automática. Pause ou cancele na aba Planejamento.', 'error');
            return;
          }
          const ok = await confirmDialog('Excluir Despesa', `Deseja excluir "${d.descricao}" (${formatBRL(d.valor)})?`, 'Excluir');
          if (!ok) return;
          const snapshot = state.despesas;
          setState((prev) => ({
            ...prev,
            despesas: prev.despesas.filter((item) => item.id !== d.id)
          }));
          toastUndo('Despesa excluída.', () => setState((prev) => ({ ...prev, despesas: snapshot })), 'Exclusão desfeita.');
        }
      })
    );

    tablesWrap.replaceChildren(receitasSection, despesasSection);
  };

  const checkboxEl = h('md-checkbox', { 'touch-target': 'wrapper' });
  checkboxEl.checked = mostrarTodos;
  checkboxEl.addEventListener('change', (e) => {
    mostrarTodos = Boolean(e.target.checked);
    renderTables();
  });

  const filterToggle = h('label', { className: 'checkbox-inline' }, checkboxEl, 'Mostrar todos os lançamentos');

  const searchInput = h('input', {
    type: 'search',
    className: 'toolbar-search-input',
    placeholder: 'Buscar por descrição ou categoria...',
    'aria-label': 'Buscar lançamentos',
    value: buscaTexto,
    onInput: (e) => {
      buscaTexto = e.target.value;
      renderTables();
    }
  });

  const statusSelect = h(
    'select',
    {
      className: 'toolbar-select',
      'aria-label': 'Filtrar por status',
      onChange: (e) => {
        statusFiltro = e.target.value;
        renderTables();
      }
    },
    ['Todos', 'Pago', 'Recebido', 'Pendente', 'Atrasado'].map((st) =>
      h('option', { value: st, selected: statusFiltro === st }, st === 'Todos' ? 'Todos os status' : st)
    )
  );

  const toolbarSection = h(
    'section',
    { className: 'section-card tab-toolbar' },
    h('div', { className: 'tab-toolbar-row' }, searchInput, statusSelect, filterToggle)
  );

  renderTables();
  container.append(toolbarSection, tablesWrap);
}
