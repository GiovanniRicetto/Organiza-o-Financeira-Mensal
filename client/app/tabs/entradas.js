import { formatBRL, formatDate, monthName, parseISODateParts, todayISO } from '../format.js';
import {
  RESPONSAVEIS,
  CATEGORIAS,
  CATEGORIAS_RECEITA,
  STATUS_RECEITA,
  FORMAS_PAGAMENTO,
  STATUS_DESPESA
} from '../schema.js';
import { matchPeriodo, matchVisao, totaisAba2 } from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, openForm, confirmDialog, toast } from '../ui.js';

let mostrarTodos = false;

export function render(container, { state, filters, setState }) {
  const mesLabel = monthName(filters.mes).toUpperCase();
  const totais = totaisAba2(state, filters);

  const receitasFiltradas = state.receitas.filter(
    (r) => matchVisao(r.responsavel, filters.visao) && (mostrarTodos || matchPeriodo(r, filters))
  );
  const despesasFiltradas = state.despesas.filter(
    (d) => matchVisao(d.responsavel, filters.visao) && (mostrarTodos || matchPeriodo(d, filters))
  );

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

    const res = await openForm({
      title: existing ? 'Editar Receita' : 'Nova Receita',
      values: existing || {
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Ana',
        data: defaultDate,
        categoria: 'Salário',
        status: 'Recebido',
        mesRef: parts.mes,
        anoRef: parts.ano
      },
      onFieldChange: syncMesAnoFromDate,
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

  const abrirFormDespesa = async (existing = null) => {
    const defaultDate = existing?.data || todayISO();
    const parts = parseISODateParts(defaultDate) || { mes: filters.mes, ano: new Date().getFullYear() };

    const res = await openForm({
      title: existing ? 'Editar Despesa' : 'Nova Despesa',
      values: existing || {
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto',
        data: defaultDate,
        categoria: 'Alimentação',
        formaPagamento: 'PIX',
        status: 'Pago',
        mesRef: parts.mes,
        anoRef: parts.ano
      },
      onFieldChange: syncMesAnoFromDate,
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

  const checkboxEl = h('md-checkbox', { 'touch-target': 'wrapper' });
  checkboxEl.checked = mostrarTodos;
  checkboxEl.addEventListener('change', (e) => {
    mostrarTodos = Boolean(e.target.checked);
    setState((prev) => prev);
  });

  const filterToggle = h('label', { className: 'checkbox-inline' }, checkboxEl, 'Mostrar todos os lançamentos');

  // Tabela 1 — RECEITAS E ENTRADAS
  const receitasSection = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, `RECEITAS E ENTRADAS - ${mesLabel}`),
        h('p', { className: 'section-subtitle' }, 'Controle Mensal de Entradas e Gastos')
      ),
      h(
        'div',
        { className: 'section-actions' },
        filterToggle,
        h('span', { className: 'header-kpi-pill' }, `TOTAL RECEITAS (MÊS): ${formatBRL(totais.totalReceitas)}`),
        mdButton({ variant: 'filled', label: 'Nova Receita', icon: 'add', onClick: () => abrirFormReceita() })
      )
    ),
    dataTable({
      columns: [
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel) },
        { key: 'data', label: 'Data', render: (r) => formatDate(r.data) },
        { key: 'descricao', label: 'Fonte / Descrição' },
        { key: 'categoria', label: 'Categoria' },
        { key: 'valor', label: 'Valor (R$)', align: 'num', render: (r) => formatBRL(r.valor) },
        { key: 'status', label: 'Status', render: (r) => badge(r.status) },
        { key: 'mesRef', label: 'Mês Ref.', render: (r) => `${monthName(r.mesRef)}/${r.anoRef}` }
      ],
      rows: receitasFiltradas,
      onEdit: (r) => abrirFormReceita(r),
      onDelete: async (r) => {
        const ok = await confirmDialog('Excluir Receita', `Deseja excluir "${r.descricao}" (${formatBRL(r.valor)})?`, 'Excluir');
        if (!ok) return;
        setState((prev) => ({
          ...prev,
          receitas: prev.receitas.filter((item) => item.id !== r.id)
        }));
        toast('Receita excluída.');
      }
    })
  );

  // Tabela 2 — DESPESAS E GASTOS
  const despesasSection = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h('h2', { className: 'section-title' }, `DESPESAS E GASTOS - ${mesLabel}`),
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
      onEdit: (d) => abrirFormDespesa(d),
      onDelete: async (d) => {
        const ok = await confirmDialog('Excluir Despesa', `Deseja excluir "${d.descricao}" (${formatBRL(d.valor)})?`, 'Excluir');
        if (!ok) return;
        setState((prev) => ({
          ...prev,
          despesas: prev.despesas.filter((item) => item.id !== d.id)
        }));
        toast('Despesa excluída.');
      }
    })
  );

  container.append(receitasSection, despesasSection);
}
