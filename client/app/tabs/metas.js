import { formatBRL, formatMesAno, formatPct, monthName } from '../format.js';
import { RESPONSAVEIS } from '../schema.js';
import {
  resumoMetas,
  evolucaoPatrimonial,
  registrarSnapshot,
  aplicarAporteMeta,
  matchVisao
} from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, progressBar, openForm, confirmDialog, toast, toastUndo, moneySpan } from '../ui.js';
import { renderLineChart } from '../charts.js';

export function render(container, { state, filters, setState, today }) {
  const refAno = Number(filters.ano) || today.getFullYear();
  const refMes = Number(filters.mes) || (today.getMonth() + 1);
  const refDate = new Date(refAno, refMes - 1, 1);
  const targetYM = `${refAno}-${String(refMes).padStart(2, '0')}`;
  const mesAnoLabel = `${monthName(refMes)}/${refAno}`;

  const metasData = resumoMetas(state, filters.visao, refDate);
  const patrimonioFiltrado = (state.patrimonio || []).filter((p) => p.periodo <= targetYM);
  const evolucao = evolucaoPatrimonial(patrimonioFiltrado);

  const abrirFormMeta = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Meta Financeira' : 'Nova Meta Financeira',
      values: existing || {
        prazo: targetYM,
        valorGuardado: 0,
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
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

    if (existing) {
      setState((prev) => ({
        ...prev,
        metas: prev.metas.map((m) => (m.id === existing.id ? { ...m, ...res } : m))
      }));
      toast('Meta atualizada.');
    } else {
      setState((prev) => ({
        ...prev,
        metas: [...prev.metas, { id: generateId('meta'), ...res }]
      }));
      toast('Meta adicionada.');
    }
  };

  const abrirFormPatrimonio = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Registro Patrimonial' : 'Novo Registro Patrimonial',
      values: existing || { periodo: targetYM, investido: 0, dividas: 0, observacao: '' },
      fields: [
        { name: 'periodo', label: 'Mês/Ano', type: 'month' },
        { name: 'investido', label: 'Patrimônio Investido (R$)', type: 'money', min: 0 },
        { name: 'dividas', label: 'Saldo Devedor Dívidas (R$)', type: 'money', min: 0 },
        { name: 'observacao', label: 'Observações', type: 'text', required: false }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        patrimonio: prev.patrimonio.map((p) => (p.id === existing.id ? { ...p, ...res } : p))
      }));
      toast('Registro patrimonial atualizado.');
    } else {
      setState((prev) => ({
        ...prev,
        patrimonio: [...prev.patrimonio, { id: generateId('pat'), ...res }]
      }));
      toast('Registro patrimonial adicionado.');
    }
  };

  // Tabela 1 — METAS FINANCEIRAS COM PRAZO
  const secMetas = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'METAS FINANCEIRAS COM PRAZO'),
        h('p', { className: 'section-subtitle' }, `Prazo avaliado em referência a ${mesAnoLabel}`)
      ),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({ variant: 'filled', label: 'Nova Meta', icon: 'add', onClick: () => abrirFormMeta() })
      )
    ),
    dataTable({
      columns: [
        { key: 'objetivo', label: 'Objetivo' },
        { key: 'prazo', label: 'Prazo (Mês/Ano)', render: (r) => formatMesAno(r.prazo), renderTotal: () => '' },
        { key: 'valorAlvo', label: 'Valor Alvo (R$)', align: 'num', render: (r) => formatBRL(r.valorAlvo) },
        { key: 'valorGuardado', label: 'Valor Guardado (R$)', align: 'num', render: (r) => formatBRL(r.valorGuardado) },
        { key: 'faltaGuardar', label: 'Falta Guardar (R$)', align: 'num', render: (r) => formatBRL(r.faltaGuardar) },
        { key: 'aporteMensalSugerido', label: 'Aporte Sugerido (R$/mês)', align: 'num', render: (r) => formatBRL(r.aporteMensalSugerido) },
        { key: 'progresso', label: 'Progresso (%)', align: 'num', render: (r) => progressBar(r.progresso), renderTotal: (t) => formatPct(t.progresso, 1) },
        { key: 'status', label: 'Status', render: (r) => badge(r.status), renderTotal: () => '-' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '-' }
      ],
      rows: metasData.rows,
      extraFooterRows: [
        {
          objetivo: 'TOTAL METAS ATIVAS (EM ANDAMENTO)',
          ...metasData.metasTotais.ativas
        }
      ],
      totalRow: {
        objetivo: 'TOTAL GERAL CONSOLIDADO',
        ...metasData.metasTotais.geral
      },
      extraActions: [
        {
          icon: 'savings',
          label: 'Registrar aporte na meta',
          isVisible: (m) => m.status !== 'Concluída',
          onClick: async (m) => {
            const raw = state.metas.find((item) => item.id === m.id) || m;
            const sugestao = Math.round((m.aporteMensalSugerido || 0) * 100) / 100;
            const res = await openForm({
              title: `Aportar na Meta — ${raw.objetivo}`,
              initialHint: `Guardado atual: ${formatBRL(raw.valorGuardado)} de ${formatBRL(raw.valorAlvo)} (Faltam ${formatBRL(m.faltaGuardar)}).`,
              values: { aporte: sugestao > 0 ? sugestao : 0 },
              validate: (data) => (data.aporte <= 0 ? 'Informe um aporte maior que zero.' : null),
              fields: [{ name: 'aporte', label: 'Valor do Aporte (R$)', type: 'money', min: 0.01 }]
            });
            if (!res) return;
            setState((prev) => ({
              ...prev,
              metas: prev.metas.map((item) =>
                item.id === raw.id ? aplicarAporteMeta(item, res.aporte) : item
              )
            }));
            toast(`Aporte de ${formatBRL(res.aporte)} guardado para "${raw.objetivo}".`);
          }
        }
      ],
      onEdit: (m) => {
        const raw = state.metas.find((item) => item.id === m.id) || m;
        abrirFormMeta(raw);
      },
      onDelete: async (m) => {
        const ok = await confirmDialog('Excluir Meta', `Deseja excluir a meta "${m.objetivo}"?`, 'Excluir');
        if (!ok) return;
        const snapshot = state.metas;
        setState((prev) => ({
          ...prev,
          metas: prev.metas.filter((item) => item.id !== m.id)
        }));
        toastUndo('Meta excluída.', () => setState((prev) => ({ ...prev, metas: snapshot })), 'Exclusão desfeita.');
      }
    })
  );

  // Tabela 2 — METAS POR RESPONSÁVEL
  const respMetasRows = metasData.porResponsavel.rows.filter((r) => matchVisao(r.responsavel, filters.visao));
  const respAlvo = respMetasRows.reduce((acc, r) => acc + r.valorAlvo, 0);
  const respGuardado = respMetasRows.reduce((acc, r) => acc + r.valorGuardado, 0);
  const respMetasTotal =
    filters.visao === 'Todos'
      ? metasData.porResponsavel.total
      : {
          responsavel: `TOTAL (${filters.visao})`,
          valorAlvo: respAlvo,
          valorGuardado: respGuardado,
          progresso: respAlvo > 0 ? respGuardado / respAlvo : 0
        };

  const secMetasResp = h(
    'section',
    { className: 'section-card' },
    h('div', { className: 'section-header' }, h('h2', { className: 'section-title' }, 'METAS POR RESPONSÁVEL')),
    dataTable({
      columns: [
        { key: 'responsavel', label: 'Responsável' },
        { key: 'valorAlvo', label: 'Valor Alvo (R$)', align: 'num', render: (r) => formatBRL(r.valorAlvo) },
        { key: 'valorGuardado', label: 'Valor Guardado (R$)', align: 'num', render: (r) => formatBRL(r.valorGuardado) },
        { key: 'progresso', label: 'Progresso (%)', align: 'num', render: (r) => formatPct(r.progresso, 1) }
      ],
      rows: respMetasRows,
      totalRow: respMetasTotal
    })
  );

  const topGrid = h('div', { className: 'two-col-grid' }, secMetas, secMetasResp);

  // Tabela 3 + Gráfico — EVOLUÇÃO PATRIMONIAL HISTÓRICA
  const lineCanvas = h('canvas', { 'aria-label': 'Evolução do Patrimônio Líquido' });

  const secEvolucao = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'EVOLUÇÃO PATRIMONIAL HISTÓRICA'),
        h('p', { className: 'section-subtitle' }, `Histórico consolidado familiar (investimentos - dívidas) até ${mesAnoLabel}`)
      ),
      h(
        'div',
        { className: 'section-actions' },
        h('span', { className: 'header-kpi-pill' }, `Variação Acumulada: ${formatBRL(evolucao.variacaoAcumulada)}`),
        mdButton({
          variant: 'tonal',
          label: 'Registrar Snapshot do Mês Atual',
          icon: 'photo_camera',
          onClick: () => {
            setState((prev) => registrarSnapshot(prev, today));
            toast('Snapshot do mês atual registrado.');
          }
        }),
        mdButton({ variant: 'filled', label: 'Novo Registro', icon: 'add', onClick: () => abrirFormPatrimonio() })
      )
    ),
    dataTable({
      columns: [
        { key: 'periodo', label: 'Mês/Ano', render: (r) => formatMesAno(r.periodo) },
        { key: 'investido', label: 'Patrimônio Investido (R$)', align: 'num', render: (r) => formatBRL(r.investido) },
        { key: 'dividas', label: 'Saldo Devedor Dívidas (R$)', align: 'num', render: (r) => formatBRL(r.dividas) },
        { key: 'patrimonioLiquido', label: 'Patrimônio Líquido (R$)', align: 'num', render: (r) => moneySpan(r.patrimonioLiquido, { colored: true }) },
        { key: 'variacaoPct', label: 'Variação Mensal (%)', align: 'num', render: (r) => formatPct(r.variacaoPct, 1) },
        {
          key: 'variacaoValor',
          label: 'Variação (R$)',
          align: 'num',
          render: (r) => (r.variacaoValor === null ? '—' : moneySpan(r.variacaoValor, { colored: true }))
        },
        { key: 'observacao', label: 'Observações' }
      ],
      rows: evolucao.rows,
      onEdit: (p) => abrirFormPatrimonio(p),
      onDelete: async (p) => {
        const ok = await confirmDialog('Excluir Registro', `Deseja excluir o snapshot de "${formatMesAno(p.periodo)}"?`, 'Excluir');
        if (!ok) return;
        const snapshot = state.patrimonio;
        setState((prev) => ({
          ...prev,
          patrimonio: prev.patrimonio.filter((item) => item.id !== p.id)
        }));
        toastUndo('Registro excluído.', () => setState((prev) => ({ ...prev, patrimonio: snapshot })), 'Exclusão desfeita.');
      }
    }),
    h(
      'div',
      { className: 'chart-card' },
      h('h3', { className: 'chart-title' }, 'Evolução do Patrimônio Líquido'),
      h('div', { className: 'chart-box' }, lineCanvas)
    )
  );

  container.append(topGrid, secEvolucao);

  renderLineChart(lineCanvas, {
    labels: evolucao.rows.map((r) => formatMesAno(r.periodo)),
    label: 'Patrimônio Líquido (R$)',
    data: evolucao.rows.map((r) => r.patrimonioLiquido)
  });
}
