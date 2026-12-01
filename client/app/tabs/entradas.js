import {
  formatBRL,
  formatDate,
  formatMesAno,
  monthName,
  parseISODateParts,
  defaultDateForFilters
} from '../format.js';
import {
  RESPONSAVEIS,
  CATEGORIAS,
  CATEGORIAS_RECEITA,
  CATEGORIA_VA_VR,
  TIPOS_RECEBIMENTO,
  STATUS_RECEITA,
  FORMAS_PAGAMENTO,
  STATUS_DESPESA,
  isReceitaRecorrente,
  isReceitaBeneficio,
  isDespesaBeneficio
} from '../schema.js';
import {
  receitasNoPeriodo,
  receitasNoAno,
  despesasNoPeriodo,
  despesasNoAno,
  totaisAba2,
  projetarDespesasCredito,
  projetarDespesasAssinaturas,
  projetarDespesasCreditoAno,
  encerrarRecorrenciaEm,
  sortByDateDesc,
  matchBuscaEStatus
} from '../calc.js';
import { generateId } from '../storage.js';
import {
  h,
  mdButton,
  dataTable,
  badge,
  openForm,
  confirmDialog,
  choiceDialog,
  toast,
  toastUndo
} from '../ui.js';
import {
  computeReceitaHint,
  syncReceitaFields,
  computeDespesaHint,
  syncDespesaFields,
  buildOutOfFilterSuffix
} from '../form-helpers.js';

let mostrarTodos = false;
let buscaTexto = '';
let statusFiltro = 'Todos';
let formaFiltro = 'Todos';

export function render(container, { state, filters, setState, today = new Date() }) {
  const mesLabel = monthName(filters.mes).toUpperCase();
  const totais = totaisAba2(state, filters);
  const defaultFilterDate = defaultDateForFilters(filters, today);

  const confirmarExclusaoRecorrente = async ({ title, row, listKey, entityLabel }) => {
    const action = await choiceDialog({
      title,
      message: `"${row.descricao}" (${formatBRL(row.valor)}) se repete todo mês. Deseja encerrar a partir de ${monthName(row.mesRef)}/${row.anoRef} mantendo os meses anteriores, ou excluir toda a série?`,
      choices: [
        {
          value: 'from_here',
          label: `Encerrar a partir de ${monthName(row.mesRef).slice(0, 3)}/${row.anoRef}`,
          variant: 'tonal',
          icon: 'event_busy'
        },
        {
          value: 'all',
          label: 'Excluir toda a série',
          variant: 'filled',
          icon: 'delete'
        }
      ]
    });
    if (!action) return;
    const snapshot = state[listKey];
    if (action === 'from_here') {
      setState((prev) => ({
        ...prev,
        [listKey]: encerrarRecorrenciaEm(prev[listKey], row.origemId, row.mesRef, row.anoRef)
      }));
      toastUndo(
        `${entityLabel} encerrada a partir de ${monthName(row.mesRef)}/${row.anoRef}.`,
        () => setState((prev) => ({ ...prev, [listKey]: snapshot })),
        'Encerramento desfeito.'
      );
    } else {
      setState((prev) => ({
        ...prev,
        [listKey]: prev[listKey].filter((item) => item.id !== row.origemId)
      }));
      toastUndo(
        `${entityLabel} excluída.`,
        () => setState((prev) => ({ ...prev, [listKey]: snapshot })),
        'Exclusão desfeita.'
      );
    }
  };

  const syncEscopoPeriodo = async (fieldName, val, inputs, contextRow, source) => {
    if (fieldName !== 'escopoEdicao' || !contextRow || !source) return;
    const ref = val === 'all_series' ? source : contextRow;
    const dataEl = inputs.get('data');
    const mesEl = inputs.get('mesRef');
    const anoEl = inputs.get('anoRef');
    const statusEl = inputs.get('status');
    if (dataEl) dataEl.value = ref.data;
    if (mesEl) {
      if (mesEl.updateComplete) await mesEl.updateComplete;
      mesEl.value = String(ref.mesRef);
    }
    if (anoEl) anoEl.value = String(ref.anoRef);
    if (statusEl) {
      if (statusEl.updateComplete) await statusEl.updateComplete;
      statusEl.value = ref.status;
    }
  };

  const abrirFormReceita = async (contextRow = null, { initialTipo = null } = {}) => {
    const isProjected = contextRow?.origem === 'salario_recorrente';
    const source = isProjected
      ? state.receitas.find((item) => item.id === contextRow.origemId)
      : contextRow;
    const defaultDate = contextRow?.data || defaultFilterDate;
    const parts = parseISODateParts(defaultDate) || { mes: filters.mes, ano: Number(filters.ano) || today.getFullYear() };
    const initialCat =
      contextRow?.categoria ||
      (initialTipo === 'beneficio' ? CATEGORIA_VA_VR : 'Salário - CLT - Líquido');
    const initialTipoVal = isReceitaBeneficio(initialCat) ? 'beneficio' : 'conta';

    const fields = [];
    if (isProjected && source) {
      fields.push({
        name: 'escopoEdicao',
        label: 'Aplicar alteração',
        type: 'select',
        options: [
          {
            value: 'from_here',
            label: `A partir de ${monthName(contextRow.mesRef)}/${contextRow.anoRef} (preservar histórico)`
          },
          { value: 'all_series', label: 'Em toda a série (alterar desde o início)' }
        ]
      });
    }

    fields.push(
      { name: 'tipoRecebimento', label: 'Tipo de Recebimento', type: 'select', options: TIPOS_RECEBIMENTO, transient: true },
      { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
      { name: 'data', label: 'Data', type: 'date' },
      { name: 'descricao', label: 'Fonte / Descrição', type: 'text' },
      { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS_RECEITA },
      { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_RECEITA },
      { name: 'mesRef', label: 'Mês Ref.', type: 'monthSelect' },
      { name: 'anoRef', label: 'Ano Ref.', type: 'int', min: 1900, max: 2100 },
      {
        name: 'fimVigencia',
        label: 'Fim da Vigência (Mês/Ano — opcional)',
        type: 'month',
        required: false,
        disabled: !isReceitaRecorrente(initialCat)
      }
    );

    const baseValues = contextRow
      ? {
          escopoEdicao: 'from_here',
          tipoRecebimento: initialTipoVal,
          responsavel: contextRow.responsavel,
          data: contextRow.data,
          descricao: contextRow.descricao,
          categoria: contextRow.categoria,
          valor: contextRow.valor,
          status: contextRow.status,
          mesRef: contextRow.mesRef,
          anoRef: contextRow.anoRef,
          fimVigencia: source?.fimVigencia || ''
        }
      : {
          tipoRecebimento: initialTipoVal,
          responsavel: filters.visao !== 'Todos' ? filters.visao : 'Ana',
          data: defaultDate,
          categoria: initialCat,
          status: 'Recebido',
          mesRef: parts.mes,
          anoRef: parts.ano,
          fimVigencia: ''
        };

    const res = await openForm({
      title: source ? 'Editar Receita' : (initialTipo === 'beneficio' ? 'Novo Vale (VR / VA)' : 'Nova Receita'),
      initialHint: computeReceitaHint(initialCat),
      values: baseValues,
      onFieldChange: async (fieldName, val, inputs, setHint) => {
        await syncEscopoPeriodo(fieldName, val, inputs, contextRow, source);
        await syncReceitaFields(fieldName, val, inputs, setHint);
      },
      fields
    });
    if (!res) return;

    const { escopoEdicao, ...rawPayload } = res;
    const isRec = isReceitaRecorrente(rawPayload.categoria);
    const cleanPayload = { ...rawPayload };
    if (!isRec || !cleanPayload.fimVigencia) {
      delete cleanPayload.fimVigencia;
    }

    if (source) {
      if (isProjected && escopoEdicao === 'from_here') {
        setState((prev) => ({
          ...prev,
          receitas: [
            ...encerrarRecorrenciaEm(prev.receitas, source.id, contextRow.mesRef, contextRow.anoRef),
            { id: generateId('rec'), ...cleanPayload }
          ]
        }));
        toast(`Nova vigência criada em ${monthName(cleanPayload.mesRef)}/${cleanPayload.anoRef} (histórico anterior preservado).`);
      } else {
        setState((prev) => ({
          ...prev,
          receitas: prev.receitas.map((r) => {
            if (r.id !== source.id) return r;
            const next = { ...r, ...cleanPayload };
            if (!cleanPayload.fimVigencia) delete next.fimVigencia;
            if (!isRec) delete next.mesesRecebidos;
            return next;
          })
        }));
        toast('Receita atualizada.');
      }
    } else {
      setState((prev) => ({
        ...prev,
        receitas: [...prev.receitas, { id: generateId('rec'), ...cleanPayload }]
      }));
      toast(`Receita adicionada em ${monthName(cleanPayload.mesRef)}/${cleanPayload.anoRef}${buildOutOfFilterSuffix(cleanPayload.mesRef, cleanPayload.anoRef, filters)}.`);
    }
  };

  const abrirFormDespesa = async (contextRow = null) => {
    const isProjected = contextRow?.origem === 'despesa_recorrente';
    const source = isProjected
      ? state.despesas.find((item) => item.id === contextRow.origemId)
      : contextRow;
    const defaultDate = contextRow?.data || defaultFilterDate;
    const parts = parseISODateParts(defaultDate) || { mes: filters.mes, ano: Number(filters.ano) || today.getFullYear() };
    const initialForma = contextRow?.formaPagamento || 'PIX';
    const initialRec = Boolean(source?.recorrente ?? contextRow?.recorrente);
    const initialResp = contextRow?.responsavel || (filters.visao !== 'Todos' ? filters.visao : 'Conjunto');

    const fields = [];
    if (isProjected && source) {
      fields.push({
        name: 'escopoEdicao',
        label: 'Aplicar alteração',
        type: 'select',
        options: [
          {
            value: 'from_here',
            label: `A partir de ${monthName(contextRow.mesRef)}/${contextRow.anoRef} (preservar histórico)`
          },
          { value: 'all_series', label: 'Em toda a série (alterar desde o início)' }
        ]
      });
    }

    fields.push(
      { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS },
      { name: 'data', label: 'Data', type: 'date' },
      { name: 'descricao', label: 'Descrição do Gasto', type: 'text' },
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
      { name: 'valor', label: 'Valor (R$)', type: 'money', min: 0 },
      { name: 'status', label: 'Status', type: 'select', options: STATUS_DESPESA },
      { name: 'mesRef', label: 'Mês Ref.', type: 'monthSelect' },
      { name: 'anoRef', label: 'Ano Ref.', type: 'int', min: 1900, max: 2100 },
      {
        name: 'fimVigencia',
        label: 'Fim da Vigência (Mês/Ano — opcional)',
        type: 'month',
        required: false,
        disabled: !initialRec
      }
    );

    const baseValues = contextRow
      ? {
          escopoEdicao: 'from_here',
          responsavel: contextRow.responsavel,
          data: contextRow.data,
          descricao: contextRow.descricao,
          categoria: contextRow.categoria,
          formaPagamento: contextRow.formaPagamento,
          recorrenteModo: initialRec ? 'mensal' : 'avulsa',
          valor: contextRow.valor,
          status: contextRow.status,
          mesRef: contextRow.mesRef,
          anoRef: contextRow.anoRef,
          fimVigencia: source?.fimVigencia || ''
        }
      : {
          responsavel: initialResp,
          data: defaultDate,
          categoria: 'Alimentação',
          formaPagamento: 'PIX',
          recorrenteModo: 'avulsa',
          status: 'Pago',
          mesRef: parts.mes,
          anoRef: parts.ano,
          fimVigencia: ''
        };

    const res = await openForm({
      title: source ? 'Editar Despesa' : 'Nova Despesa',
      initialHint: computeDespesaHint(state, {
        formaPagamento: initialForma,
        mesRef: parts.mes,
        anoRef: parts.ano,
        visao: initialResp,
        recorrente: initialRec
      }),
      values: baseValues,
      onFieldChange: async (fieldName, val, inputs, setHint) => {
        await syncEscopoPeriodo(fieldName, val, inputs, contextRow, source);
        await syncDespesaFields({ state, fieldName, val, inputs, setHint, filters });
      },
      fields
    });
    if (!res) return;

    const { escopoEdicao, recorrenteModo, ...rawPayload } = res;
    const isRec = recorrenteModo === 'mensal';
    const cleanPayload = { ...rawPayload };
    if (isRec) {
      cleanPayload.recorrente = true;
      if (!cleanPayload.fimVigencia) delete cleanPayload.fimVigencia;
    } else {
      delete cleanPayload.recorrente;
      delete cleanPayload.fimVigencia;
    }

    if (source) {
      if (isProjected && escopoEdicao === 'from_here') {
        setState((prev) => ({
          ...prev,
          despesas: [
            ...encerrarRecorrenciaEm(prev.despesas, source.id, contextRow.mesRef, contextRow.anoRef),
            { id: generateId('desp'), ...cleanPayload }
          ]
        }));
        toast(`Nova vigência salva em ${monthName(cleanPayload.mesRef)}/${cleanPayload.anoRef} (histórico anterior preservado).`);
      } else {
        setState((prev) => ({
          ...prev,
          despesas: prev.despesas.map((d) => {
            if (d.id !== source.id) return d;
            const next = { ...d, ...cleanPayload };
            if (!isRec) {
              delete next.recorrente;
              delete next.fimVigencia;
              delete next.mesesPagos;
            } else if (!cleanPayload.fimVigencia) {
              delete next.fimVigencia;
            }
            return next;
          })
        }));
        toast('Despesa atualizada.');
      }
    } else {
      setState((prev) => ({
        ...prev,
        despesas: [...prev.despesas, { id: generateId('desp'), ...cleanPayload }]
      }));
      toast(`Despesa adicionada em ${monthName(cleanPayload.mesRef)}/${cleanPayload.anoRef}${buildOutOfFilterSuffix(cleanPayload.mesRef, cleanPayload.anoRef, filters)}.`);
    }
  };

  const tablesWrap = h('div', { className: 'tab-tables-stack' });

  const renderTables = () => {
    const receitasBase = mostrarTodos
      ? receitasNoAno(state, filters)
      : receitasNoPeriodo(state, filters);
    const receitasFiltradas = receitasBase
      .filter((r) => matchBuscaEStatus(r, buscaTexto, statusFiltro))
      .sort(sortByDateDesc);

    const despesasManuais = mostrarTodos
      ? despesasNoAno(state, filters)
      : despesasNoPeriodo(state, filters);
    const despesasProjetadasLista = mostrarTodos
      ? projetarDespesasCreditoAno(state, filters)
      : [...projetarDespesasCredito(state, filters), ...projetarDespesasAssinaturas(state, filters)];
    const despesasFiltradas = [...despesasManuais, ...despesasProjetadasLista]
      .filter((d) => matchBuscaEStatus(d, buscaTexto, statusFiltro, formaFiltro))
      .sort(sortByDateDesc);

    const periodoHeaderLabel = mostrarTodos
      ? `TODOS OS LANÇAMENTOS (${filters.ano})`
      : `${mesLabel} DE ${filters.ano}`;

    const filtroReceitaAtivo = Boolean(buscaTexto.trim() || statusFiltro !== 'Todos' || mostrarTodos);
    const somaReceitasFiltradas = receitasFiltradas.reduce((acc, r) => acc + r.valor, 0);

    const filtroDespesaAtivo = Boolean(
      buscaTexto.trim() || statusFiltro !== 'Todos' || formaFiltro !== 'Todos' || mostrarTodos
    );
    const somaDespesasFiltradas = despesasFiltradas.reduce((acc, d) => acc + d.valor, 0);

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
          h('p', { className: 'section-subtitle' }, 'Separa recebimentos em Conta (Salário CLT/PJ e extras) e Cartão Benefício (Vale Refeição/Alimentação)')
        ),
        h(
          'div',
          { className: 'section-actions' },
          mdButton({
            variant: 'tonal',
            label: 'Novo Vale (VR/VA)',
            icon: 'restaurant',
            onClick: () => abrirFormReceita(null, { initialTipo: 'beneficio' })
          }),
          mdButton({
            variant: 'filled',
            label: 'Nova Receita',
            icon: 'add',
            onClick: () => abrirFormReceita(null, { initialTipo: 'conta' })
          })
        )
      ),
      h(
        'div',
        { className: 'summary-pills' },
        h('div', { className: 'summary-pill' }, 'Mês Todo (Salário + Vale): ', h('strong', null, formatBRL(totais.totalReceitas))),
        h('div', { className: 'summary-pill' }, 'Em Conta (Salários/Outros): ', h('strong', null, formatBRL(totais.receitasConta))),
        h(
          'div',
          { className: 'summary-pill' },
          'Vale (VR/VA): ',
          h('strong', null, formatBRL(totais.receitasVale)),
          ' · Saldo: ',
          h('strong', { className: totais.saldoVale < 0 ? 'neg' : 'pos' }, formatBRL(totais.saldoVale))
        ),
        filtroReceitaAtivo
          ? h('div', { className: 'summary-pill' }, `Filtrado (${receitasFiltradas.length}): `, h('strong', null, formatBRL(somaReceitasFiltradas)))
          : null
      ),
      dataTable({
        columns: [
          { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel) },
          { key: 'data', label: 'Data', render: (r) => formatDate(r.data) },
          {
            key: 'descricao',
            label: 'Fonte / Descrição',
            render: (r) => {
              const tags = [];
              if (r.origem === 'salario_recorrente' || isReceitaRecorrente(r.categoria)) {
                tags.push(' ', badge('Ativa'));
              }
              if (r.fimVigencia) {
                tags.push(` (até ${formatMesAno(r.fimVigencia)})`);
              }
              return tags.length > 0 ? h('span', null, r.descricao, ...tags) : r.descricao;
            }
          },
          {
            key: 'tipo',
            label: 'Tipo',
            render: (r) => badge(isReceitaBeneficio(r) ? 'Cartão VR/VA' : 'Em Conta')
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
        onEdit: (r) => abrirFormReceita(r),
        onDelete: async (r) => {
          if (r.origem === 'salario_recorrente') {
            await confirmarExclusaoRecorrente({
              title: 'Excluir Receita Recorrente',
              row: r,
              listKey: 'receitas',
              entityLabel: 'Receita recorrente'
            });
            return;
          }

          const msg = isReceitaRecorrente(r.categoria)
            ? `Deseja remover a receita recorrente "${r.descricao}" (${formatBRL(r.valor)})? Ela deixará de aparecer em todos os meses.`
            : `Deseja excluir "${r.descricao}" (${formatBRL(r.valor)})?`;
          const ok = await confirmDialog('Excluir Receita', msg, 'Excluir');
          if (!ok) return;
          const snapshot = state.receitas;
          setState((prev) => ({
            ...prev,
            receitas: prev.receitas.filter((item) => item.id !== r.id)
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
          mdButton({ variant: 'filled', label: 'Nova Despesa', icon: 'add', onClick: () => abrirFormDespesa() })
        )
      ),
      h(
        'div',
        { className: 'summary-pills' },
        h('div', { className: 'summary-pill' }, 'Total Efetivo (Mês): ', h('strong', null, formatBRL(totais.totalDespesas))),
        totais.gastosVale > 0
          ? h('div', { className: 'summary-pill' }, 'Descontado no VR/VA: ', h('strong', null, formatBRL(totais.gastosVale)))
          : null,
        totais.despesasCartaoIgnoradas > 0
          ? h('div', { className: 'summary-pill' }, 'Cartão ignorado (anti-duplicidade): ', h('strong', null, formatBRL(totais.despesasCartaoIgnoradas)))
          : null,
        filtroDespesaAtivo
          ? h('div', { className: 'summary-pill' }, `Filtrado (${despesasFiltradas.length}): `, h('strong', null, formatBRL(somaDespesasFiltradas)))
          : null
      ),
      dataTable({
        columns: [
          { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel) },
          { key: 'data', label: 'Data', render: (r) => formatDate(r.data) },
          {
            key: 'descricao',
            label: 'Descrição do Gasto',
            render: (d) => {
              const tags = [];
              if (d.recorrente || d.origem === 'despesa_recorrente') {
                tags.push(' ', badge('Fixa'));
              }
              if (d.fimVigencia) {
                tags.push(` (até ${formatMesAno(d.fimVigencia)})`);
              }
              return tags.length > 0 ? h('span', null, d.descricao, ...tags) : d.descricao;
            }
          },
          { key: 'categoria', label: 'Categoria' },
          {
            key: 'formaPagamento',
            label: 'Forma de Pagamento',
            render: (d) => {
              if (!d.origem && d.formaPagamento === 'Cartão de Crédito') {
                return h('span', null, `${d.formaPagamento} `, badge('Não soma (Cartão)'));
              }
              if (isDespesaBeneficio(d)) {
                return badge('VR ou VA');
              }
              return d.formaPagamento;
            }
          },
          { key: 'valor', label: 'Valor (R$)', align: 'num', render: (r) => formatBRL(r.valor) },
          { key: 'status', label: 'Status', render: (r) => badge(r.status) },
          { key: 'mesRef', label: 'Mês Ref.', render: (r) => `${monthName(r.mesRef)}/${r.anoRef}` }
        ],
        rows: despesasFiltradas,
        extraActions: [
          {
            icon: 'check_circle',
            label: 'Marcar como Pago',
            isVisible: (d) => (!d.origem || d.origem === 'despesa_recorrente') && d.status !== 'Pago',
            onClick: (d) => {
              if (d.origem === 'despesa_recorrente') {
                setState((prev) => ({
                  ...prev,
                  despesas: prev.despesas.map((item) => {
                    if (item.id !== d.origemId) return item;
                    const meses = Array.isArray(item.mesesPagos) ? item.mesesPagos : [];
                    if (meses.includes(d.periodoYM)) return item;
                    return { ...item, mesesPagos: [...meses, d.periodoYM] };
                  })
                }));
              } else {
                setState((prev) => ({
                  ...prev,
                  despesas: prev.despesas.map((item) => (item.id === d.id ? { ...item, status: 'Pago' } : item))
                }));
              }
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
          if (d.origem === 'despesa_recorrente') {
            await confirmarExclusaoRecorrente({
              title: 'Excluir Despesa Fixa',
              row: d,
              listKey: 'despesas',
              entityLabel: 'Despesa fixa'
            });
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

  const filterToggle = h('label', { className: 'checkbox-inline' }, checkboxEl, `Mostrar todos (${filters.ano})`);

  const searchInput = h('input', {
    type: 'search',
    className: 'toolbar-search-input',
    placeholder: 'Buscar por descrição, categoria ou pagamento...',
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

  const formaSelect = h(
    'select',
    {
      className: 'toolbar-select',
      'aria-label': 'Filtrar por forma de pagamento',
      onChange: (e) => {
        formaFiltro = e.target.value;
        renderTables();
      }
    },
    ['Todos', ...FORMAS_PAGAMENTO, 'Empréstimo / Financiamento'].map((fp) =>
      h('option', { value: fp, selected: formaFiltro === fp }, fp === 'Todos' ? 'Todas as formas' : fp)
    )
  );

  const toolbarSection = h(
    'section',
    { className: 'section-card tab-toolbar' },
    h('div', { className: 'tab-toolbar-row' }, searchInput, statusSelect, formaSelect, filterToggle)
  );

  renderTables();
  container.append(toolbarSection, tablesWrap);
}
