import { formatBRL, monthName, parseISODateParts, defaultDateForFilters } from '../format.js';
import {
  RESPONSAVEIS,
  CATEGORIAS,
  FORMAS_PAGAMENTO,
  STATUS_PROVISAO,
  PERIODICIDADES_ASSINATURA,
  STATUS_ASSINATURA
} from '../schema.js';
import {
  resumoProvisoes,
  resumoAssinaturas,
  planejamentoPorResponsavel,
  planejamentoOrcamento,
  diagnosticoAssinaturasPeriodo,
  matchVisao
} from '../calc.js';
import { generateId } from '../storage.js';
import { h, mdButton, dataTable, badge, progressBar, openForm, confirmDialog, toast, toastUndo, moneySpan } from '../ui.js';

export function render(container, { state, filters, setState, today }) {
  const prov = resumoProvisoes(state, filters.visao, filters, today);
  const assins = resumoAssinaturas(state, filters.visao);
  const assDiag = diagnosticoAssinaturasPeriodo(state, filters);
  const orc = planejamentoOrcamento(state, filters, today);
  const consResp = planejamentoPorResponsavel(state);
  const mesAnoLabel = `${monthName(filters.mes)}/${filters.ano}`;
  const previstoNoMes = prov.rows
    .filter((p) => p.mesPrevisto === filters.mes)
    .reduce((acc, p) => acc + p.valorAnual, 0);

  const abrirFormProvisao = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Provisão Anual' : 'Nova Provisão Anual',
      values: existing || {
        mesPrevisto: filters?.mes || 1,
        valorReservado: 0,
        status: 'Guardando',
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
      },
      fields: [
        { name: 'descricao', label: 'Descrição', type: 'text' },
        { name: 'mesPrevisto', label: 'Mês Previsto', type: 'monthSelect' },
        { name: 'valorAnual', label: 'Valor Anual Estimado (R$)', type: 'money', min: 0 },
        { name: 'valorReservado', label: 'Valor Já Reservado (R$)', type: 'money', min: 0 },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_PROVISAO },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        provisoes: prev.provisoes.map((p) => (p.id === existing.id ? { ...p, ...res } : p))
      }));
      toast('Provisão atualizada.');
    } else {
      setState((prev) => ({
        ...prev,
        provisoes: [...prev.provisoes, { id: generateId('prov'), ...res }]
      }));
      toast('Provisão adicionada.');
    }
  };

  const abrirFormAssinatura = async (existing = null) => {
    const res = await openForm({
      title: existing ? 'Editar Assinatura' : 'Nova Assinatura',
      values: existing || {
        categoria: CATEGORIAS[0],
        periodicidade: 'Mensal',
        formaPagamento: 'Cartão de Crédito',
        diaCobranca: 10,
        status: 'Ativa',
        responsavel: filters.visao !== 'Todos' ? filters.visao : 'Conjunto'
      },
      fields: [
        { name: 'servico', label: 'Serviço / Assinatura', type: 'text' },
        { name: 'categoria', label: 'Categoria', type: 'select', options: CATEGORIAS },
        { name: 'periodicidade', label: 'Periodicidade', type: 'select', options: PERIODICIDADES_ASSINATURA },
        { name: 'valor', label: 'Valor da Cobrança (R$)', type: 'money', min: 0 },
        { name: 'formaPagamento', label: 'Forma de Pagamento', type: 'select', options: FORMAS_PAGAMENTO },
        { name: 'diaCobranca', label: 'Dia Cobrança', type: 'int', min: 1, max: 31 },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_ASSINATURA },
        { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
      ]
    });
    if (!res) return;

    if (existing) {
      setState((prev) => ({
        ...prev,
        assinaturas: prev.assinaturas.map((a) => (a.id === existing.id ? { ...a, ...res } : a))
      }));
      toast('Assinatura atualizada.');
    } else {
      setState((prev) => ({
        ...prev,
        assinaturas: [...prev.assinaturas, { id: generateId('ass'), ...res }]
      }));
      toast('Assinatura adicionada.');
    }
  };

  // Seção 0 — ORÇAMENTO MENSAL PLANEJADO (Alocação da Renda)
  const secOrcamento = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, `ORÇAMENTO MENSAL PLANEJADO (${mesAnoLabel})`),
        h('p', { className: 'section-subtitle' }, 'Compara a receita prevista com os tetos de categoria e compromissos mensais (dívidas, assinaturas, provisões e metas).')
      )
    ),
    h(
      'div',
      { className: 'summary-pills' },
      h('div', { className: 'summary-pill' }, 'Renda Mês Todo: ', h('strong', null, formatBRL(orc.receitaPrevista))),
      h('div', { className: 'summary-pill' }, 'Em Conta: ', h('strong', null, formatBRL(orc.receitaContaPrevista))),
      orc.receitaValePrevista > 0
        ? h('div', { className: 'summary-pill' }, 'Vale (VR/VA): ', h('strong', null, formatBRL(orc.receitaValePrevista)))
        : null,
      h('div', { className: 'summary-pill' }, 'Soma dos Tetos: ', h('strong', null, formatBRL(orc.tetoTotal))),
      h('div', { className: 'summary-pill' }, 'Saldo Livre dos Tetos: ', moneySpan(orc.saldoLivreTetos, { colored: true })),
      h('div', { className: 'summary-pill' }, 'Compromissos (Dívidas + Assin. + Provisões + Metas): ', h('strong', null, formatBRL(orc.totalCompromissos))),
      h('div', { className: 'summary-pill' }, 'Margem após Compromissos: ', moneySpan(orc.saldoLivreCompromissos, { colored: true }))
    ),
    orc.saldoLivreTetos < 0
      ? h(
          'div',
          { className: 'budget-alert-banner' },
          `Alerta de Planejamento: os tetos atuais (${formatBRL(orc.tetoTotal)}) superam a receita prevista (${formatBRL(orc.receitaPrevista)}) em ${formatBRL(Math.abs(orc.saldoLivreTetos))}. Ajuste os tetos na aba Resumo.`
        )
      : null
  );

  // Tabela 1 — PROVISÃO PARA GASTOS ANUAIS
  const secProvisoes = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'PROVISÃO PARA GASTOS ANUAIS'),
        h('p', { className: 'section-subtitle' }, 'Planejamento Financeiro e Provisões (itens "Guardando" integram o Resumo)')
      ),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({ variant: 'filled', label: 'Nova Provisão', icon: 'add', onClick: () => abrirFormProvisao() })
      )
    ),
    h(
      'div',
      { className: 'summary-pills' },
      h('div', { className: 'summary-pill' }, 'Soma Anual: ', h('strong', null, formatBRL(prov.totais.anual))),
      h('div', { className: 'summary-pill' }, 'Provisão Mensal (1/12): ', h('strong', null, formatBRL(prov.totais.mensalAtiva))),
      h('div', { className: 'summary-pill' }, 'Aporte Sugerido/mês (até venc.): ', h('strong', null, formatBRL(prov.totais.aporteSugeridoAtiva))),
      h('div', { className: 'summary-pill' }, 'Total Já Reservado: ', h('strong', null, formatBRL(prov.totais.reservado))),
      h('div', { className: 'summary-pill' }, `Previsto para ${mesAnoLabel}: `, h('strong', null, formatBRL(previstoNoMes)))
    ),
    dataTable({
      columns: [
        { key: 'descricao', label: 'Descrição', renderTotal: () => 'TOTAL PROVISÕES ANUAIS' },
        {
          key: 'mesPrevisto',
          label: 'Mês Previsto',
          render: (r) =>
            r.mesPrevisto === filters.mes
              ? h('span', null, `${monthName(r.mesPrevisto)} `, badge('Em Andamento'))
              : monthName(r.mesPrevisto),
          renderTotal: () => ''
        },
        { key: 'valorAnual', label: 'Valor Anual (R$)', align: 'num', render: (r) => formatBRL(r.valorAnual) },
        {
          key: 'aporteSugerido',
          label: 'Aporte Sugerido/mês',
          align: 'num',
          render: (r) => formatBRL(r.aporteSugerido),
          renderTotal: () => formatBRL(prov.totais.aporteSugeridoAtiva)
        },
        { key: 'valorReservado', label: 'Reservado (R$)', align: 'num', render: (r) => formatBRL(r.valorReservado) },
        { key: 'progresso', label: 'Progresso', align: 'num', render: (r) => progressBar(r.progresso), renderTotal: () => '' },
        { key: 'status', label: 'Status', render: (r) => badge(r.status), renderTotal: () => '' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '' }
      ],
      rows: prov.rows,
      totalRow: {
        valorAnual: prov.totais.anual,
        valorReservado: prov.totais.reservado
      },
      extraActions: [
        {
          icon: 'savings',
          label: 'Guardar aporte sugerido do mês',
          isVisible: (p) => p.status === 'Guardando' && p.aporteSugerido > 0,
          onClick: (p) => {
            const novoReservado = Math.min(
              p.valorAnual,
              Math.round((p.valorReservado + p.aporteSugerido) * 100) / 100
            );
            const novoStatus = novoReservado >= p.valorAnual ? 'Completo' : p.status;
            setState((prev) => ({
              ...prev,
              provisoes: prev.provisoes.map((item) =>
                item.id === p.id ? { ...item, valorReservado: novoReservado, status: novoStatus } : item
              )
            }));
            toast(`Reserva de "${p.descricao}" atualizada para ${formatBRL(novoReservado)}.`);
          }
        },
        {
          icon: 'payments',
          label: 'Marcar como Pago e gerar Despesa',
          isVisible: (p) => p.status !== 'Pago',
          onClick: async (p) => {
            const defaultData = defaultDateForFilters(filters, today);
            const res = await openForm({
              title: 'Pagar Provisão e Gerar Despesa',
              initialHint: `Valor anual estimado: ${formatBRL(p.valorAnual)} · Reservado: ${formatBRL(p.valorReservado)}. Ajuste o valor real se houve desconto ou acréscimo.`,
              values: {
                valor: p.valorAnual,
                data: defaultData,
                formaPagamento: 'PIX',
                responsavel: p.responsavel
              },
              fields: [
                { name: 'valor', label: 'Valor Pago (R$)', type: 'money', min: 0 },
                { name: 'data', label: 'Data do Pagamento', type: 'date' },
                { name: 'formaPagamento', label: 'Forma de Pagamento', type: 'select', options: FORMAS_PAGAMENTO },
                { name: 'responsavel', label: 'Responsável', type: 'select', options: RESPONSAVEIS }
              ]
            });
            if (!res) return;
            const parts = parseISODateParts(res.data);
            const refMes = parts?.mes || Number(filters.mes) || (today.getMonth() + 1);
            const refAno = parts?.ano || Number(filters.ano) || today.getFullYear();
            setState((prev) => ({
              ...prev,
              provisoes: prev.provisoes.map((item) =>
                item.id === p.id ? { ...item, status: 'Pago', valorReservado: res.valor } : item
              ),
              despesas: [
                ...prev.despesas,
                {
                  id: generateId('desp'),
                  responsavel: res.responsavel,
                  data: res.data,
                  descricao: `${p.descricao} (Provisão Paga)`,
                  categoria: 'Provisões e Reservas',
                  formaPagamento: res.formaPagamento,
                  valor: res.valor,
                  status: 'Pago',
                  mesRef: refMes,
                  anoRef: refAno
                }
              ]
            }));
            toast(`Provisão "${p.descricao}" paga (${formatBRL(res.valor)}) e lançada nas Despesas.`);
          }
        }
      ],
      onEdit: (p) => abrirFormProvisao(p),
      onDelete: async (p) => {
        const ok = await confirmDialog('Excluir Provisão', `Deseja excluir "${p.descricao}"?`, 'Excluir');
        if (!ok) return;
        const snapshot = state.provisoes;
        setState((prev) => ({
          ...prev,
          provisoes: prev.provisoes.filter((item) => item.id !== p.id)
        }));
        toastUndo('Provisão excluída.', () => setState((prev) => ({ ...prev, provisoes: snapshot })), 'Exclusão desfeita.');
      }
    })
  );

  // Tabela 2 — GESTÃO DE ASSINATURAS RECORRENTES
  const secAssinaturas = h(
    'section',
    { className: 'section-card' },
    h(
      'div',
      { className: 'section-header' },
      h(
        'div',
        null,
        h('h2', { className: 'section-title' }, 'GESTÃO DE ASSINATURAS RECORRENTES'),
        h('p', { className: 'section-subtitle' }, `Assinaturas "Ativa" são projetadas automaticamente em ${mesAnoLabel}, exceto quando já detectadas na fatura ou despesas do mês.`)
      ),
      h(
        'div',
        { className: 'section-actions' },
        mdButton({ variant: 'filled', label: 'Nova Assinatura', icon: 'add', onClick: () => abrirFormAssinatura() })
      )
    ),
    h(
      'div',
      { className: 'summary-pills' },
      h('div', { className: 'summary-pill' }, 'Custo Mensal (Ativas): ', h('strong', null, formatBRL(assins.totais.mensalAtivas))),
      h('div', { className: 'summary-pill' }, 'Custo Anual (Ativas): ', h('strong', null, formatBRL(assins.totais.anualAtivas)))
    ),
    dataTable({
      columns: [
        { key: 'servico', label: 'Serviço / Assinatura', renderTotal: () => 'TOTAL ASSINATURAS ATIVAS' },
        { key: 'categoria', label: 'Categoria', renderTotal: () => '' },
        { key: 'periodicidade', label: 'Periodicidade', renderTotal: () => '' },
        { key: 'valorMensal', label: 'Valor Mensal Equivalente (R$)', align: 'num', render: (r) => formatBRL(r.valorMensal) },
        { key: 'custoAnual', label: 'Custo Anual (R$)', align: 'num', render: (r) => formatBRL(r.custoAnual) },
        { key: 'formaPagamento', label: 'Forma de Pagamento / Cartão', renderTotal: () => '' },
        { key: 'diaCobranca', label: 'Dia Cobrança', align: 'num', render: (r) => `Dia ${String(r.diaCobranca).padStart(2, '0')}`, renderTotal: () => '' },
        {
          key: 'projecaoMes',
          label: `No Mês (${monthName(filters.mes).slice(0, 3)})`,
          render: (r) => {
            const info = assDiag.get(r.id);
            if (!info || info.statusProjecao === 'inativa') return badge('Inativa');
            if (info.statusProjecao === 'ja_lancada') {
              return h('span', { title: `Já consta em ${info.conflito?.tipo === 'cartao' ? 'Cartão' : 'Despesas'}: ${info.conflito?.descricao}` }, badge('Já na fatura'));
            }
            return badge('Projetada');
          },
          renderTotal: () => ''
        },
        { key: 'status', label: 'Status', render: (r) => badge(r.status), renderTotal: () => '' },
        { key: 'responsavel', label: 'Responsável', render: (r) => badge(r.responsavel), renderTotal: () => '' }
      ],
      rows: assins.rows,
      totalRow: {
        valorMensal: assins.totais.mensalAtivas,
        custoAnual: assins.totais.anualAtivas
      },
      onEdit: (a) => abrirFormAssinatura(a),
      onDelete: async (a) => {
        const ok = await confirmDialog('Excluir Assinatura', `Deseja excluir "${a.servico}"?`, 'Excluir');
        if (!ok) return;
        const snapshot = state.assinaturas;
        setState((prev) => ({
          ...prev,
          assinaturas: prev.assinaturas.filter((item) => item.id !== a.id)
        }));
        toastUndo('Assinatura excluída.', () => setState((prev) => ({ ...prev, assinaturas: snapshot })), 'Exclusão desfeita.');
      }
    })
  );

  // Tabela 3 — CONSOLIDAÇÃO POR RESPONSÁVEL
  const consRespRows = consResp.rows.filter((r) => matchVisao(r.responsavel, filters.visao));
  const consRespTotal =
    filters.visao === 'Todos'
      ? consResp.total
      : {
          responsavel: `TOTAL (${filters.visao})`,
          provisaoMensal: consRespRows.reduce((acc, r) => acc + r.provisaoMensal, 0),
          assinaturasMensais: consRespRows.reduce((acc, r) => acc + r.assinaturasMensais, 0),
          compromissoTotal: consRespRows.reduce((acc, r) => acc + r.compromissoTotal, 0)
        };

  const secCons = h(
    'section',
    { className: 'section-card' },
    h('div', { className: 'section-header' }, h('h2', { className: 'section-title' }, 'CONSOLIDAÇÃO DE PROVISÕES E ASSINATURAS POR RESPONSÁVEL')),
    dataTable({
      columns: [
        { key: 'responsavel', label: 'Responsável' },
        { key: 'provisaoMensal', label: 'Provisão Mensal (R$)', align: 'num', render: (r) => formatBRL(r.provisaoMensal) },
        { key: 'assinaturasMensais', label: 'Assinaturas Mensais (R$)', align: 'num', render: (r) => formatBRL(r.assinaturasMensais) },
        { key: 'compromissoTotal', label: 'Compromisso Mensal Total (R$)', align: 'num', render: (r) => formatBRL(r.compromissoTotal) }
      ],
      rows: consRespRows,
      totalRow: consRespTotal
    })
  );

  container.append(secOrcamento, secProvisoes, secAssinaturas, secCons);
}
