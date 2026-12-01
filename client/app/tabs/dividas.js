import { formatBRL, formatDate, formatPct, monthName, defaultDateForFilters } from '../format.js';
import { RESPONSAVEIS, STATUS_DIVIDA } from '../schema.js';
import { resumoDividas, dividasPorResponsavel, dividaNoPeriodo, matchVisao } from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, openForm, confirmDialog, toast, toastUndo } from '../ui.js';

export function render(container, { state, filters, setState, today }) {
  const resumo = resumoDividas(state, filters.visao, filters, today);
  const consResp = dividasPorResponsavel(state, filters, today);
  const mesAnoLabel = `${monthName(filters.mes)}/${filters.ano}`;

  const abrirFormDivida = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Dívida' : 'Nova Dívida',
      values: existing || {
        dataInicio: defaultDateForFilters(filters, today),
        taxaJuros: 0,
        parcelasPagas: 0,
        parcelasTotais: 12,
        status: 'Em dia',
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
      },
      onFieldChange: async (fieldName, _val, inputs) => {
        if (fieldName !== 'parcelasPagas' && fieldName !== 'parcelasTotais') return;
        const pagas = Number(inputs.get('parcelasPagas')?.value);
        const totais = Number(inputs.get('parcelasTotais')?.value);
        const statusEl = inputs.get('status');
        if (!statusEl || !Number.isInteger(pagas) || !Number.isInteger(totais)) return;
        if (statusEl.updateComplete) await statusEl.updateComplete;
        if (totais > 0 && pagas >= totais && statusEl.value !== 'Quitada') {
          statusEl.value = 'Quitada';
        } else if (pagas < totais && statusEl.value === 'Quitada') {
          statusEl.value = 'Em dia';
        }
      },
      validate: (data) =>
        data.parcelasPagas > data.parcelasTotais
          ? 'Parcelas Pagas não pode ser maior que Parcelas Totais.'
          : null,
      fields: [
        { name: 'credor', label: 'Credor / Instituição', type: 'text' },
        { name: 'tipo', label: 'Tipo de Dívida', type: 'text' },
        { name: 'dataInicio', label: 'Data Início / 1ª Parcela', type: 'date', required: false },
        { name: 'valorOriginal', label: 'Valor Original (R$)', type: 'money', min: 0 },
        { name: 'taxaJuros', label: 'Taxa Juros (% a.m.)', type: 'percent', min: 0, max: 100 },
        { name: 'valorParcela', label: 'Valor Parcela (R$)', type: 'money', min: 0 },
        { name: 'parcelasTotais', label: 'Parcelas Totais', type: 'int', min: 1, max: 600 },
        { name: 'parcelasPagas', label: 'Parcelas Pagas', type: 'int', min: 0, max: 600 },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_DIVIDA },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        dividas: prev.dividas.map((d) => (d.id === existing.id ? { ...d, ...res } : d))
      }));
      toast('Dívida atualizada.');
    } else {
      setState((prev) => ({
        ...prev,
        dividas: [...prev.dividas, { id: generateId('div'), ...res }]
      }));
      toast('Dívida adicionada.');
    }
  };

  const secMapa = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'MAPA DE DÍVIDAS E FINANCIAMENTOS'),
        h('p', { className: 'section-subtitle' }, `Controle e Amortização — Posição projetada para ${mesAnoLabel} (Saldo Devedor por Valor Presente)`)
      ),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({ variant: 'filled', label: 'Nova Dívida', icon: 'add', onClick: () => abrirFormDivida() })
      )
    ),
    dataTable({
      columns: [
        { key: 'credor', label: 'Credor / Instituição', renderTotal: () => 'TOTAL CONSOLIDADO' },
        { key: 'tipo', label: 'Tipo de Dívida', renderTotal: () => '' },
        { key: 'dataInicio', label: 'Início', render: (r) => (r.dataInicio ? formatDate(r.dataInicio) : '—'), renderTotal: () => '' },
        { key: 'valorOriginal', label: 'Valor Original (R$)', align: 'num', render: (r) => formatBRL(r.valorOriginal) },
        { key: 'taxaJuros', label: 'Taxa Juros (a.m.)', align: 'num', render: (r) => formatPct(r.taxaJuros, 2), renderTotal: () => '-' },
        { key: 'valorParcela', label: 'Valor Parcela (R$)', align: 'num', render: (r) => formatBRL(r.valorParcelaEfetiva ?? r.valorParcela) },
        { key: 'parcelasTotais', label: 'Parcelas Totais', align: 'num' },
        { key: 'parcelasPagas', label: 'Parcelas Pagas', align: 'num' },
        { key: 'parcelasRestantes', label: 'Parcelas Restantes', align: 'num' },
        {
          key: 'parcelaMes',
          label: `Em ${monthName(filters.mes).slice(0, 3)}/${filters.ano}`,
          align: 'num',
          render: (r) => {
            const raw = state.dividas.find((item) => item.id === r.id) || r;
            const hit = dividaNoPeriodo(raw, filters);
            return hit ? `${hit.parcela}/${hit.totalParcelas}` : '—';
          },
          renderTotal: () => ''
        },
        { key: 'saldoDevedor', label: 'Saldo Devedor (R$)', align: 'num', render: (r) => formatBRL(r.saldoDevedor) },
        { key: 'pctQuitado', label: '% Quitado', align: 'num', render: (r) => formatPct(r.pctQuitado, 1) },
        { key: 'status', label: 'Status', render: (r) => badge(r.statusEfetivo || r.status), renderTotal: () => '' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '' }
      ],
      rows: resumo.rows,
      totalRow: resumo.total,
      extraActions: [
        {
          icon: 'exposure_plus_1',
          label: 'Registrar +1 parcela paga',
          isVisible: (d) => {
            const raw = state.dividas.find((item) => item.id === d.id) || d;
            return raw.status !== 'Quitada' && raw.parcelasPagas < raw.parcelasTotais;
          },
          onClick: (d) => {
            const raw = state.dividas.find((item) => item.id === d.id) || d;
            const pagas = raw.parcelasPagas + 1;
            const quitada = pagas >= raw.parcelasTotais;
            setState((prev) => ({
              ...prev,
              dividas: prev.dividas.map((item) =>
                item.id === d.id
                  ? { ...item, parcelasPagas: pagas, status: quitada ? 'Quitada' : item.status }
                  : item
              )
            }));
            toast(quitada ? `Dívida "${d.credor}" quitada!` : `Parcela ${pagas}/${raw.parcelasTotais} registrada.`);
          }
        }
      ],
      onEdit: (d) => {
        const raw = state.dividas.find((item) => item.id === d.id) || d;
        abrirFormDivida(raw);
      },
      onDelete: async (d) => {
        const ok = await confirmDialog('Excluir Dívida', `Deseja excluir "${d.credor} — ${d.tipo}"?`, 'Excluir');
        if (!ok) return;
        const snapshot = state.dividas;
        setState((prev) => ({
          ...prev,
          dividas: prev.dividas.filter((item) => item.id !== d.id)
        }));
        toastUndo('Dívida excluída.', () => setState((prev) => ({ ...prev, dividas: snapshot })), 'Exclusão desfeita.');
      }
    })
  );

  const consRespRows = consResp.rows.filter((r) => matchVisao(r.responsavel, filters.visao));
  const consRespTotal =
    filters.visao === 'Todos'
      ? consResp.total
      : {
          responsavel: `TOTAL (${filters.visao})`,
          parcelaMensal: consRespRows.reduce((acc, r) => acc + r.parcelaMensal, 0),
          saldoDevedor: consRespRows.reduce((acc, r) => acc + r.saldoDevedor, 0),
          pctSaldo: consRespRows.reduce((acc, r) => acc + r.pctSaldo, 0)
        };

  const secCons = h(
    'section',
    { className: 'section-card' },
    h('div', { className: 'section-header' }, h('h2', { className: 'section-title' }, 'CONSOLIDAÇÃO DE DÍVIDAS POR RESPONSÁVEL')),
    dataTable({
      columns: [
        { key: 'responsavel', label: 'Responsável' },
        { key: 'parcelaMensal', label: 'Parcela Mensal (R$)', align: 'num', render: (r) => formatBRL(r.parcelaMensal) },
        { key: 'saldoDevedor', label: 'Saldo Devedor (R$)', align: 'num', render: (r) => formatBRL(r.saldoDevedor) },
        { key: 'pctSaldo', label: '% do Saldo Devedor', align: 'num', render: (r) => formatPct(r.pctSaldo, 1) }
      ],
      rows: consRespRows,
      totalRow: consRespTotal
    })
  );

  container.append(secMapa, secCons);
}
