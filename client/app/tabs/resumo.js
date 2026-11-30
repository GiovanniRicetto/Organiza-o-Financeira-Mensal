import { formatBRL, formatPct, monthName } from '../format.js';
import { gastosPorCategoria, kpis, comparativoPorPessoa, rateioCasal } from '../calc.js';
import { h, icon, dataTable, progressBar, moneySpan } from '../ui.js';
import { renderDoughnutChart, renderGroupedBarChart, getThemeColors } from '../charts.js';

export function render(container, { state, filters, setState, today }) {
  const k = kpis(state, filters, today);
  const catResumo = gastosPorCategoria(state, filters, today);
  const comp = comparativoPorPessoa(state, filters, today);
  const rateio = rateioCasal(state, filters, today);
  const mesLabel = monthName(filters.mes).toUpperCase();
  const cx = k.detalhesCaixa;

  // 1. 6 Cards KPI (grade 3x2) com ícones MD3 e detalhe Realizado vs Pendente
  const kpiCards = [
    {
      label: `TOTAL RECEITAS (${mesLabel})`,
      value: k.totalReceitas,
      colored: false,
      iconName: 'payments',
      sub: `Recebido: ${formatBRL(cx.receitasRecebidas)} · Pendente: ${formatBRL(cx.receitasPendentes)}`
    },
    {
      label: `TOTAL GASTOS (${mesLabel})`,
      value: k.totalGastos,
      colored: false,
      iconName: 'shopping_cart',
      sub: `Pago: ${formatBRL(cx.gastosPagos)} · A pagar: ${formatBRL(cx.gastosPendentes + cx.gastosAtrasados)}`
    },
    {
      label: `SALDO LÍQUIDO (${mesLabel})`,
      value: k.saldoLiquido,
      colored: true,
      iconName: 'account_balance_wallet',
      sub: `Realizado em caixa: ${formatBRL(cx.saldoRealizado)}`
    },
    { label: 'FATURA TOTAL CARTÕES', value: k.faturaCartoes, colored: false, iconName: 'credit_card' },
    { label: 'SALDO DEVEDOR DÍVIDAS', value: k.saldoDevedorDividas, colored: false, iconName: 'money_off' },
    { label: 'PATRIMÔNIO INVESTIDO', value: k.patrimonioInvestido, colored: true, iconName: 'savings' }
  ];

  const kpiGrid = h(
    'section',
    { className: 'kpi-grid', 'aria-label': 'Indicadores principais' },
    kpiCards.map((card) =>
      h(
        'div',
        { className: 'kpi-card' },
        h('div', { className: 'kpi-icon-badge' }, icon(card.iconName)),
        h(
          'div',
          { className: 'kpi-content' },
          h('div', { className: 'kpi-label' }, card.label),
          h('div', { className: 'kpi-value' }, moneySpan(card.value, { colored: card.colored })),
          card.sub ? h('div', { className: 'kpi-sub' }, card.sub) : null
        )
      )
    )
  );

  // 2. Tabela RESUMO DE GASTOS POR CATEGORIA
  const catTable = dataTable({
    columns: [
      { key: 'categoria', label: 'Categoria' },
      { key: 'totalGasto', label: 'Total Gasto (R$)', align: 'num', render: (r) => formatBRL(r.totalGasto) },
      { key: 'pctTotal', label: '% do Total', align: 'num', render: (r) => formatPct(r.pctTotal, 1) },
      {
        key: 'teto',
        label: 'Meta / Teto (R$)',
        align: 'num',
        render: (r) =>
          h('input', {
            type: 'number',
            className: 'md3-inline-input',
            step: '0.01',
            min: '0',
            'aria-label': `Meta para ${r.categoria}`,
            'data-teto-cat': r.categoria,
            value: r.teto.toFixed(2),
            onChange: (e) => {
              const num = Number(e.target.value);
              if (!Number.isFinite(num) || num < 0) {
                e.target.value = r.teto.toFixed(2);
                return;
              }
              const activeCatBefore = document.activeElement?.dataset?.tetoCat || r.categoria;
              const rounded = Math.round(num * 100) / 100;
              setState((prev) => ({
                ...prev,
                tetos: { ...prev.tetos, [r.categoria]: rounded }
              }));
              requestAnimationFrame(() => {
                const nextInput = document.querySelector(`[data-teto-cat="${CSS.escape(activeCatBefore)}"]`);
                if (nextInput && document.activeElement === document.body) {
                  nextInput.focus();
                }
              });
            }
          }),
        renderTotal: (t) => formatBRL(t.teto)
      },
      {
        key: 'diferenca',
        label: 'Diferença (R$)',
        align: 'num',
        render: (r) => moneySpan(r.diferenca, { colored: true })
      },
      {
        key: 'pctTeto',
        label: '% do Teto Usado',
        align: 'num',
        render: (r) => progressBar(r.pctTeto)
      }
    ],
    rows: catResumo.rows,
    totalRow: catResumo.total
  });

  const budgetWarning =
    k.totalReceitas > 0 && catResumo.total.teto > k.totalReceitas
      ? h(
          'div',
          { className: 'budget-alert-banner' },
          `Atenção: a soma dos tetos (${formatBRL(catResumo.total.teto)}) excede a receita do mês (${formatBRL(k.totalReceitas)}) em ${formatBRL(catResumo.total.teto - k.totalReceitas)}.`
        )
      : null;

  const catSection = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'RESUMO DE GASTOS POR CATEGORIA'),
        h('p', { className: 'section-subtitle' }, 'Consolida gastos do mês/ano filtrado, parcelas de Cartão e Dívidas do período, Assinaturas Ativas (sem duplicar) e Provisões "Guardando".')
      )
    ),
    budgetWarning,
    catTable
  );

  // 3. Tabela COMPARATIVO MENSAL POR PESSOA
  const compTable = dataTable({
    columns: [
      { key: 'responsavel', label: 'Responsável' },
      { key: 'receitas', label: 'Receitas (R$)', align: 'num', render: (r) => formatBRL(r.receitas) },
      { key: 'despesas', label: 'Despesas (R$)', align: 'num', render: (r) => formatBRL(r.despesas) },
      {
        key: 'saldoLiquido',
        label: 'Saldo Líquido (R$)',
        align: 'num',
        render: (r) => moneySpan(r.saldoLiquido, { colored: true })
      },
      { key: 'investimentos', label: 'Investimentos (R$)', align: 'num', render: (r) => formatBRL(r.investimentos) },
      { key: 'dividas', label: 'Dívidas (R$)', align: 'num', render: (r) => formatBRL(r.dividas) }
    ],
    rows: comp.rows,
    totalRow: comp.total
  });

  const compSection = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, `COMPARATIVO MENSAL POR PESSOA (${mesLabel}/${filters.ano})`),
        h('p', { className: 'section-subtitle' }, 'Compara Ana, Giovanni e Conjunto no mês e ano selecionados.')
      )
    ),
    compTable,
    rateio.despesaConjuntaLiquida > 0
      ? h(
          'div',
          { className: 'rateio-grid' },
          h(
            'div',
            { className: 'rateio-box' },
            h('p', { className: 'rateio-box-title' }, `Rateio 50% / 50% (Conjunto líquido: ${formatBRL(rateio.despesaConjuntaLiquida)})`),
            h('p', { className: 'rateio-box-line' }, h('span', null, 'Ana (50,0%)'), h('strong', null, formatBRL(rateio.igualitario.ana))),
            h('p', { className: 'rateio-box-line' }, h('span', null, 'Giovanni (50,0%)'), h('strong', null, formatBRL(rateio.igualitario.giovanni)))
          ),
          h(
            'div',
            { className: 'rateio-box' },
            h('p', { className: 'rateio-box-title' }, 'Rateio Proporcional à Renda do Mês'),
            h(
              'p',
              { className: 'rateio-box-line' },
              h('span', null, `Ana (${formatPct(rateio.proporcional.pctAna, 1)})`),
              h('strong', null, formatBRL(rateio.proporcional.ana))
            ),
            h(
              'p',
              { className: 'rateio-box-line' },
              h('span', null, `Giovanni (${formatPct(rateio.proporcional.pctGiovanni, 1)})`),
              h('strong', null, formatBRL(rateio.proporcional.giovanni))
            )
          )
        )
      : null
  );

  // 4. Gráficos
  const doughnutCanvas = h('canvas', { 'aria-label': 'Distribuição de Gastos por Categoria' });
  const barTetoCanvas = h('canvas', { 'aria-label': 'Gasto Real vs. Teto por Categoria' });
  const barPessoaCanvas = h('canvas', { 'aria-label': 'Receitas vs. Despesas por Pessoa' });

  const chartsSection = h(
    'section',
    { className: 'charts-grid three-col' },
    h('div', { className: 'chart-card' }, h('h3', { className: 'chart-title' }, 'Distribuição de Gastos por Categoria'), h('div', { className: 'chart-box' }, doughnutCanvas)),
    h('div', { className: 'chart-card' }, h('h3', { className: 'chart-title' }, 'Gasto Real vs. Teto'), h('div', { className: 'chart-box' }, barTetoCanvas)),
    h('div', { className: 'chart-card' }, h('h3', { className: 'chart-title' }, 'Receitas vs. Despesas por Pessoa'), h('div', { className: 'chart-box' }, barPessoaCanvas))
  );

  container.append(kpiGrid, catSection, compSection, chartsSection);

  const comGasto = catResumo.rows.filter((r) => r.totalGasto > 0);
  renderDoughnutChart(doughnutCanvas, {
    labels: comGasto.length > 0 ? comGasto.map((r) => r.categoria) : ['Sem gastos no período'],
    values: comGasto.length > 0 ? comGasto.map((r) => r.totalGasto) : [0]
  });

  const theme = getThemeColors();

  renderGroupedBarChart(barTetoCanvas, {
    labels: catResumo.rows.map((r) => r.categoria),
    horizontal: true,
    datasets: [
      { label: 'Gasto Real (R$)', data: catResumo.rows.map((r) => r.totalGasto), color: theme.primary },
      { label: 'Meta / Teto (R$)', data: catResumo.rows.map((r) => r.teto), color: theme.muted }
    ]
  });

  renderGroupedBarChart(barPessoaCanvas, {
    labels: comp.rows.map((r) => r.responsavel),
    datasets: [
      { label: 'Receitas (R$)', data: comp.rows.map((r) => r.receitas), color: theme.pos },
      { label: 'Despesas (R$)', data: comp.rows.map((r) => r.despesas), color: theme.neg }
    ]
  });
}
