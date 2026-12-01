import { formatBRL, formatPct } from '../format.js';
import { RESPONSAVEIS, CLASSES_ATIVO } from '../schema.js';
import {
  investimentosCalc,
  investimentosPorResponsavel,
  aplicarAporteInvestimento,
  matchVisao
} from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, openForm, confirmDialog, toast, toastUndo, moneySpan } from '../ui.js';
import { renderDoughnutChart } from '../charts.js';

export function render(container, { state, filters, setState }) {
  const carteira = investimentosCalc(state, filters.visao);
  const consResp = investimentosPorResponsavel(state);

  const abrirFormAtivo = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Ativo' : 'Novo Ativo',
      values: existing || {
        classe: CLASSES_ATIVO[0],
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
      },
      fields: [
        { name: 'ativo', label: 'Ativo / Aplicação', type: 'text' },
        { name: 'classe', label: 'Classe de Ativo', type: 'select', options: CLASSES_ATIVO },
        { name: 'instituicao', label: 'Instituição / Corretora', type: 'text' },
        { name: 'totalAportado', label: 'Total Aportado (R$)', type: 'money', min: 0 },
        { name: 'saldoAtual', label: 'Saldo Atual (R$)', type: 'money', min: 0 },
        { name: 'objetivo', label: 'Objetivo / Prazo', type: 'text', required: false },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        investimentos: prev.investimentos.map((inv) => (inv.id === existing.id ? { ...inv, ...res } : inv))
      }));
      toast('Ativo atualizado.');
    } else {
      setState((prev) => ({
        ...prev,
        investimentos: [...prev.investimentos, { id: generateId('inv'), ...res }]
      }));
      toast('Ativo adicionado.');
    }
  };

  const secAtivos = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'ALOCAÇÃO DE ATIVOS E RENTABILIDADE'),
        h('p', { className: 'section-subtitle' }, 'Carteira de Investimentos e Patrimônio')
      ),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({ variant: 'filled', label: 'Novo Ativo', icon: 'add', onClick: () => abrirFormAtivo() })
      )
    ),
    dataTable({
      columns: [
        { key: 'ativo', label: 'Ativo / Aplicação', renderTotal: () => 'TOTAL CONSOLIDADO' },
        { key: 'classe', label: 'Classe de Ativo', renderTotal: () => '' },
        { key: 'instituicao', label: 'Instituição / Corretora', renderTotal: () => '' },
        { key: 'totalAportado', label: 'Total Aportado (R$)', align: 'num', render: (r) => formatBRL(r.totalAportado) },
        { key: 'saldoAtual', label: 'Saldo Atual (R$)', align: 'num', render: (r) => formatBRL(r.saldoAtual) },
        { key: 'rendimentoBruto', label: 'Rendimento Bruto (R$)', align: 'num', render: (r) => moneySpan(r.rendimentoBruto, { colored: true }) },
        { key: 'rentabilidade', label: 'Rentabilidade (%)', align: 'num', render: (r) => formatPct(r.rentabilidade, 1) },
        { key: 'pctCarteira', label: '% da Carteira', align: 'num', render: (r) => formatPct(r.pctCarteira, 1) },
        { key: 'objetivo', label: 'Objetivo / Prazo', renderTotal: () => '' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '' }
      ],
      rows: carteira.rows,
      totalRow: carteira.total,
      extraActions: [
        {
          icon: 'add_circle',
          label: 'Registrar + Aporte',
          onClick: async (inv) => {
            const raw = state.investimentos.find((item) => item.id === inv.id) || inv;
            const res = await openForm({
              title: `Novo Aporte — ${raw.ativo}`,
              initialHint: `Total Aportado atual: ${formatBRL(raw.totalAportado)} · Saldo Atual: ${formatBRL(raw.saldoAtual)}. O aporte será somado em ambos.`,
              values: { aporte: 0 },
              validate: (data) => (data.aporte <= 0 ? 'Informe um aporte maior que zero.' : null),
              fields: [{ name: 'aporte', label: 'Valor do Aporte (R$)', type: 'money', min: 0.01 }]
            });
            if (!res) return;
            setState((prev) => ({
              ...prev,
              investimentos: prev.investimentos.map((item) =>
                item.id === raw.id ? aplicarAporteInvestimento(item, res.aporte) : item
              )
            }));
            toast(`Aporte de ${formatBRL(res.aporte)} registrado em "${raw.ativo}".`);
          }
        }
      ],
      onEdit: (inv) => {
        const raw = state.investimentos.find((item) => item.id === inv.id) || inv;
        abrirFormAtivo(raw);
      },
      onDelete: async (inv) => {
        const ok = await confirmDialog('Excluir Ativo', `Deseja excluir "${inv.ativo}"?`, 'Excluir');
        if (!ok) return;
        const snapshot = state.investimentos;
        setState((prev) => ({
          ...prev,
          investimentos: prev.investimentos.filter((item) => item.id !== inv.id)
        }));
        toastUndo('Ativo excluído.', () => setState((prev) => ({ ...prev, investimentos: snapshot })), 'Exclusão desfeita.');
      }
    })
  );

  const consRespRows = consResp.rows.filter((r) => matchVisao(r.responsavel, filters.visao));
  const consRespTotal =
    filters.visao === 'Todos'
      ? consResp.total
      : {
          responsavel: `TOTAL (${filters.visao})`,
          totalAportado: consRespRows.reduce((acc, r) => acc + r.totalAportado, 0),
          saldoAtual: consRespRows.reduce((acc, r) => acc + r.saldoAtual, 0),
          rendimentoBruto: consRespRows.reduce((acc, r) => acc + r.rendimentoBruto, 0),
          pctCarteira: consRespRows.reduce((acc, r) => acc + r.pctCarteira, 0)
        };

  const secResp = h(
    'section',
    { className: 'section-card' },
    h('div', { className: 'section-header' }, h('h2', { className: 'section-title' }, 'CONSOLIDAÇÃO DE INVESTIMENTOS POR RESPONSÁVEL')),
    dataTable({
      columns: [
        { key: 'responsavel', label: 'Responsável' },
        { key: 'totalAportado', label: 'Total Aportado (R$)', align: 'num', render: (r) => formatBRL(r.totalAportado) },
        { key: 'saldoAtual', label: 'Saldo Atual (R$)', align: 'num', render: (r) => formatBRL(r.saldoAtual) },
        { key: 'rendimentoBruto', label: 'Rendimento Bruto (R$)', align: 'num', render: (r) => moneySpan(r.rendimentoBruto, { colored: true }) },
        { key: 'pctCarteira', label: '% da Carteira', align: 'num', render: (r) => formatPct(r.pctCarteira, 1) }
      ],
      rows: consRespRows,
      totalRow: consRespTotal
    })
  );

  const canvasClasse = h('canvas', { 'aria-label': 'Alocação por Classe de Ativo' });
  const canvasResp = h('canvas', { 'aria-label': 'Alocação por Responsável' });

  const secCharts = h(
    'section',
    { className: 'charts-grid' },
    h('div', { className: 'chart-card' }, h('h3', { className: 'chart-title' }, 'Alocação por Classe de Ativo'), h('div', { className: 'chart-box' }, canvasClasse)),
    h('div', { className: 'chart-card' }, h('h3', { className: 'chart-title' }, 'Alocação por Responsável'), h('div', { className: 'chart-box' }, canvasResp))
  );

  container.append(secAtivos, secResp, secCharts);

  renderDoughnutChart(canvasClasse, {
    labels: carteira.porClasse.length > 0 ? carteira.porClasse.map((c) => c.classe) : ['Sem ativos'],
    values: carteira.porClasse.length > 0 ? carteira.porClasse.map((c) => c.saldo) : [0]
  });

  renderDoughnutChart(canvasResp, {
    labels: consRespRows.map((r) => r.responsavel),
    values: consRespRows.map((r) => r.saldoAtual)
  });
}
