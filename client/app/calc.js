import { RESPONSAVEIS, CATEGORIAS, CATEGORIAS_COMUNS, DEFAULT_TETOS } from './schema.js';

/**
 * Verifica se um responsável atende ao filtro de visualização atual.
 */
export function matchVisao(responsavel, visao) {
  if (!visao || visao === 'Todos') {
    return true;
  }
  return responsavel === visao;
}

/**
 * Verifica se um lançamento da Aba 2 atende ao filtro de mês e ano.
 */
export function matchPeriodo(rec, filters) {
  if (!rec || !filters) return false;
  if (rec.mesRef !== Number(filters.mes)) {
    return false;
  }
  if (filters.ano !== undefined && filters.ano !== null && filters.ano !== 'todos' && filters.ano !== '') {
    return rec.anoRef === Number(filters.ano);
  }
  return true;
}

/**
 * Retorna true se o lançamento no cartão compõe a fatura atual.
 */
export function isAtivoFatura(lancamento) {
  return lancamento.status === 'Ativa' || lancamento.status === 'À Vista';
}

/**
 * Calcula os valores derivados de um lançamento de cartão de crédito.
 */
export function lancamentoCalc(l) {
  const ativo = isAtivoFatura(l);
  const valorTotal = l.valorParcela * l.totalParcelas;
  const valorNaFatura = ativo ? l.valorParcela : 0;
  const comprometido = ativo ? Math.max(0, l.totalParcelas - l.parcelaAtual + 1) * l.valorParcela : 0;
  const restante = ativo ? Math.max(0, l.totalParcelas - l.parcelaAtual) * l.valorParcela : 0;
  return {
    ...l,
    valorTotal,
    valorNaFatura,
    comprometido,
    restante
  };
}

/**
 * Calcula o resumo de limites e faturas por cartão (filtrado pelo responsável do cartão).
 */
export function resumoCartoes(state, visao = 'Todos') {
  const lancs = state.lancamentos.map(lancamentoCalc);
  const cartoesFiltrados = state.cartoes.filter((c) => matchVisao(c.responsavel, visao));

  const rows = cartoesFiltrados.map((cartao) => {
    const doCartao = lancs.filter((l) => l.cartaoId === cartao.id);
    const faturaAtual = doCartao.reduce((acc, l) => acc + l.valorNaFatura, 0);
    const comprometido = doCartao.reduce((acc, l) => acc + l.comprometido, 0);
    const limiteDisponivel = cartao.limite - comprometido;
    const pctComprometido = cartao.limite > 0 ? comprometido / cartao.limite : null;
    return {
      ...cartao,
      faturaAtual,
      comprometido,
      limiteDisponivel,
      pctComprometido
    };
  });

  const limiteTotal = rows.reduce((acc, r) => acc + r.limite, 0);
  const faturaTotal = rows.reduce((acc, r) => acc + r.faturaAtual, 0);
  const comprometidoTotal = rows.reduce((acc, r) => acc + r.comprometido, 0);
  const disponivelTotal = limiteTotal - comprometidoTotal;
  const pctTotal = limiteTotal > 0 ? comprometidoTotal / limiteTotal : null;

  return {
    rows,
    total: {
      limite: limiteTotal,
      faturaAtual: faturaTotal,
      comprometido: comprometidoTotal,
      limiteDisponivel: disponivelTotal,
      pctComprometido: pctTotal
    }
  };
}

/**
 * Consolidação da fatura atual agrupada pelo responsável do lançamento.
 */
export function faturaPorResponsavel(state) {
  const lancs = state.lancamentos.map(lancamentoCalc);
  const totalFatura = lancs.reduce((acc, l) => acc + l.valorNaFatura, 0);

  const rows = RESPONSAVEIS.map((resp) => {
    const itens = lancs.filter((l) => l.responsavel === resp);
    const faturaAtual = itens.reduce((acc, l) => acc + l.valorNaFatura, 0);
    const valorTotalParcelado = itens.reduce((acc, l) => acc + l.restante, 0);
    const pctFatura = totalFatura > 0 ? faturaAtual / totalFatura : 0;
    return {
      responsavel: resp,
      faturaAtual,
      valorTotalParcelado,
      pctFatura
    };
  });

  return {
    rows,
    total: {
      responsavel: 'TOTAL CONSOLIDADO',
      faturaAtual: totalFatura,
      valorTotalParcelado: rows.reduce((acc, r) => acc + r.valorTotalParcelado, 0),
      pctFatura: totalFatura > 0 ? 1 : 0
    }
  };
}

/**
 * Calcula parcelas restantes, % quitado e saldo devedor (VP financeiro) de uma dívida.
 */
export function dividaCalc(d) {
  const parcelasRestantes = Math.max(0, d.parcelasTotais - d.parcelasPagas);
  const pctQuitado = d.parcelasTotais > 0 ? d.parcelasPagas / d.parcelasTotais : 0;

  let saldoDevedor = 0;
  if (d.status !== 'Quitada' && parcelasRestantes > 0) {
    const taxa = d.taxaJuros;
    if (!taxa || taxa === 0) {
      saldoDevedor = d.valorParcela * parcelasRestantes;
    } else {
      saldoDevedor = d.valorParcela * (1 - Math.pow(1 + taxa, -parcelasRestantes)) / taxa;
    }
  }

  return {
    ...d,
    parcelasRestantes,
    pctQuitado,
    saldoDevedor
  };
}

/**
 * Resumo de dívidas filtradas por visão.
 */
export function resumoDividas(state, visao = 'Todos') {
  const rows = state.dividas
    .filter((d) => matchVisao(d.responsavel, visao))
    .map(dividaCalc);

  const valorOriginal = rows.reduce((acc, d) => acc + d.valorOriginal, 0);
  const valorParcela = rows.reduce(
    (acc, d) => acc + (d.status !== 'Quitada' && d.parcelasRestantes > 0 ? d.valorParcela : 0),
    0
  );
  const parcelasTotais = rows.reduce((acc, d) => acc + d.parcelasTotais, 0);
  const parcelasPagas = rows.reduce((acc, d) => acc + d.parcelasPagas, 0);
  const parcelasRestantes = rows.reduce((acc, d) => acc + d.parcelasRestantes, 0);
  const saldoDevedor = rows.reduce((acc, d) => acc + d.saldoDevedor, 0);
  const pctQuitado = parcelasTotais > 0 ? parcelasPagas / parcelasTotais : 0;

  return {
    rows,
    total: {
      valorOriginal,
      valorParcela,
      parcelasTotais,
      parcelasPagas,
      parcelasRestantes,
      saldoDevedor,
      pctQuitado
    }
  };
}

/**
 * Consolidação de dívidas por responsável (ignora filtro de visão).
 */
export function dividasPorResponsavel(state) {
  const all = state.dividas.map(dividaCalc);
  const totalSaldo = all.reduce((acc, d) => acc + d.saldoDevedor, 0);

  const rows = RESPONSAVEIS.map((resp) => {
    const itens = all.filter((d) => d.responsavel === resp);
    const parcelaMensal = itens.reduce(
      (acc, d) => acc + (d.status !== 'Quitada' && d.parcelasRestantes > 0 ? d.valorParcela : 0),
      0
    );
    const saldoDevedor = itens.reduce((acc, d) => acc + d.saldoDevedor, 0);
    const pctSaldo = totalSaldo > 0 ? saldoDevedor / totalSaldo : 0;
    return {
      responsavel: resp,
      parcelaMensal,
      saldoDevedor,
      pctSaldo
    };
  });

  return {
    rows,
    total: {
      responsavel: 'TOTAL CONSOLIDADO',
      parcelaMensal: rows.reduce((acc, r) => acc + r.parcelaMensal, 0),
      saldoDevedor: totalSaldo,
      pctSaldo: totalSaldo > 0 ? 1 : 0
    }
  };
}

/**
 * Calcula carteira de investimentos filtrada e agregações.
 * % da Carteira é sempre calculado sobre o patrimônio total de TODOS os ativos.
 */
export function investimentosCalc(state, visao = 'Todos') {
  const totalCarteiraGlobal = state.investimentos.reduce((acc, inv) => acc + inv.saldoAtual, 0);
  const filtrados = state.investimentos.filter((inv) => matchVisao(inv.responsavel, visao));

  const rows = filtrados.map((inv) => {
    const rendimentoBruto = inv.saldoAtual - inv.totalAportado;
    const rentabilidade = inv.totalAportado > 0 ? rendimentoBruto / inv.totalAportado : null;
    const pctCarteira = totalCarteiraGlobal > 0 ? inv.saldoAtual / totalCarteiraGlobal : 0;
    return {
      ...inv,
      rendimentoBruto,
      rentabilidade,
      pctCarteira
    };
  });

  const totalAportado = rows.reduce((acc, r) => acc + r.totalAportado, 0);
  const saldoAtual = rows.reduce((acc, r) => acc + r.saldoAtual, 0);
  const rendimentoBruto = saldoAtual - totalAportado;
  const rentabilidade = totalAportado > 0 ? rendimentoBruto / totalAportado : null;
  const pctCarteira = totalCarteiraGlobal > 0 ? saldoAtual / totalCarteiraGlobal : 0;

  const porClasseMap = new Map();
  for (const r of rows) {
    porClasseMap.set(r.classe, (porClasseMap.get(r.classe) || 0) + r.saldoAtual);
  }
  const porClasse = Array.from(porClasseMap.entries()).map(([classe, saldo]) => ({ classe, saldo }));

  return {
    rows,
    total: {
      totalAportado,
      saldoAtual,
      rendimentoBruto,
      rentabilidade,
      pctCarteira
    },
    porClasse
  };
}

/**
 * Consolidação de investimentos por responsável (ignora filtro de visão).
 */
export function investimentosPorResponsavel(state) {
  const totalSaldo = state.investimentos.reduce((acc, i) => acc + i.saldoAtual, 0);
  const rows = RESPONSAVEIS.map((resp) => {
    const itens = state.investimentos.filter((i) => i.responsavel === resp);
    const totalAportado = itens.reduce((acc, i) => acc + i.totalAportado, 0);
    const saldoAtual = itens.reduce((acc, i) => acc + i.saldoAtual, 0);
    const rendimentoBruto = saldoAtual - totalAportado;
    const pctCarteira = totalSaldo > 0 ? saldoAtual / totalSaldo : 0;
    return {
      responsavel: resp,
      totalAportado,
      saldoAtual,
      rendimentoBruto,
      pctCarteira
    };
  });

  const totalAportado = rows.reduce((acc, r) => acc + r.totalAportado, 0);
  return {
    rows,
    total: {
      responsavel: 'TOTAL CONSOLIDADO',
      totalAportado,
      saldoAtual: totalSaldo,
      rendimentoBruto: totalSaldo - totalAportado,
      pctCarteira: totalSaldo > 0 ? 1 : 0
    }
  };
}

/**
 * Calcula provisões anuais e seus totalizadores.
 * Nota: total reservado exclui itens já marcados como "Pago", espelhando a planilha.
 */
export function resumoProvisoes(state, visao = 'Todos') {
  const rows = state.provisoes
    .filter((p) => matchVisao(p.responsavel, visao))
    .map((p) => ({
      ...p,
      provisaoMensal: p.valorAnual / 12
    }));

  const anual = rows.reduce((acc, p) => acc + p.valorAnual, 0);
  const mensalTotal = rows.reduce((acc, p) => acc + p.provisaoMensal, 0);
  const mensalAtiva = rows
    .filter((p) => p.status === 'Guardando')
    .reduce((acc, p) => acc + p.provisaoMensal, 0);
  const reservado = rows
    .filter((p) => p.status !== 'Pago')
    .reduce((acc, p) => acc + p.valorReservado, 0);

  return {
    rows,
    totais: {
      anual,
      mensalTotal,
      mensalAtiva,
      reservado
    }
  };
}

/**
 * Calcula assinaturas recorrentes (totais consideram somente status "Ativa").
 */
export function resumoAssinaturas(state, visao = 'Todos') {
  const rows = state.assinaturas
    .filter((a) => matchVisao(a.responsavel, visao))
    .map((a) => {
      const valorMensal = a.periodicidade === 'Anual' ? a.valor / 12 : a.valor;
      const custoAnual = valorMensal * 12;
      return {
        ...a,
        valorMensal,
        custoAnual
      };
    });

  const ativas = rows.filter((a) => a.status === 'Ativa');
  const mensalAtivas = ativas.reduce((acc, a) => acc + a.valorMensal, 0);
  const anualAtivas = ativas.reduce((acc, a) => acc + a.custoAnual, 0);

  return {
    rows,
    totais: {
      mensalAtivas,
      anualAtivas
    }
  };
}

/**
 * Consolidação de provisões ativas e assinaturas ativas por responsável.
 */
export function planejamentoPorResponsavel(state) {
  const provs = state.provisoes.map((p) => ({ ...p, provisaoMensal: p.valorAnual / 12 }));
  const assins = state.assinaturas.map((a) => ({
    ...a,
    valorMensal: a.periodicidade === 'Anual' ? a.valor / 12 : a.valor
  }));

  const rows = RESPONSAVEIS.map((resp) => {
    const provisaoMensal = provs
      .filter((p) => p.responsavel === resp && p.status === 'Guardando')
      .reduce((acc, p) => acc + p.provisaoMensal, 0);
    const assinaturasMensais = assins
      .filter((a) => a.responsavel === resp && a.status === 'Ativa')
      .reduce((acc, a) => acc + a.valorMensal, 0);
    return {
      responsavel: resp,
      provisaoMensal,
      assinaturasMensais,
      compromissoTotal: provisaoMensal + assinaturasMensais
    };
  });

  return {
    rows,
    total: {
      responsavel: 'TOTAL CONSOLIDADO',
      provisaoMensal: rows.reduce((acc, r) => acc + r.provisaoMensal, 0),
      assinaturasMensais: rows.reduce((acc, r) => acc + r.assinaturasMensais, 0),
      compromissoTotal: rows.reduce((acc, r) => acc + r.compromissoTotal, 0)
    }
  };
}

/**
 * Calcula falta guardar, progresso e status automático de uma meta financeira.
 */
export function metaCalc(m, today = new Date()) {
  const faltaGuardar = Math.max(0, m.valorAlvo - m.valorGuardado);
  const progresso = m.valorAlvo > 0 ? m.valorGuardado / m.valorAlvo : 0;

  let status = 'Em Andamento';
  if (m.valorGuardado >= m.valorAlvo) {
    status = 'Concluída';
  } else {
    const match = /^(\d{4})-(\d{2})$/.exec(m.prazo || '');
    if (match) {
      const prazoMeses = Number(match[1]) * 12 + Number(match[2]);
      const hojeMeses = today.getFullYear() * 12 + (today.getMonth() + 1);
      if (hojeMeses > prazoMeses) {
        status = 'Atrasada';
      }
    }
  }

  return {
    ...m,
    faltaGuardar,
    progresso,
    status
  };
}

/**
 * Calcula metas filtradas, totais (ativas e geral) e consolidação por responsável.
 */
export function resumoMetas(state, visao = 'Todos', today = new Date()) {
  const todas = state.metas.map((m) => metaCalc(m, today));
  const rows = todas.filter((m) => matchVisao(m.responsavel, visao));

  const sumGroup = (list) => {
    const valorAlvo = list.reduce((acc, m) => acc + m.valorAlvo, 0);
    const valorGuardado = list.reduce((acc, m) => acc + m.valorGuardado, 0);
    const faltaGuardar = list.reduce((acc, m) => acc + m.faltaGuardar, 0);
    const progresso = valorAlvo > 0 ? valorGuardado / valorAlvo : 0;
    return { valorAlvo, valorGuardado, faltaGuardar, progresso };
  };

  const ativas = sumGroup(rows.filter((m) => m.status !== 'Concluída'));
  const geral = sumGroup(rows);

  const porResponsavelRows = RESPONSAVEIS.map((resp) => {
    const s = sumGroup(todas.filter((m) => m.responsavel === resp));
    return { responsavel: resp, ...s };
  });

  const porResponsavelTotal = {
    responsavel: 'TOTAL CONSOLIDADO',
    ...sumGroup(todas)
  };

  return {
    rows,
    metasTotais: {
      ativas,
      geral
    },
    porResponsavel: {
      rows: porResponsavelRows,
      total: porResponsavelTotal
    }
  };
}

/**
 * Ordena a evolução patrimonial e calcula patrimônio líquido e variação mensal.
 */
export function evolucaoPatrimonial(rows) {
  const sorted = [...rows].sort((a, b) => a.periodo.localeCompare(b.periodo));
  const result = sorted.map((row, idx) => {
    const patrimonioLiquido = row.investido - row.dividas;
    if (idx === 0) {
      return {
        ...row,
        patrimonioLiquido,
        variacaoValor: null,
        variacaoPct: null
      };
    }
    const prevPL = sorted[idx - 1].investido - sorted[idx - 1].dividas;
    const variacaoValor = patrimonioLiquido - prevPL;
    const variacaoPct = prevPL !== 0 ? variacaoValor / Math.abs(prevPL) : null;
    return {
      ...row,
      patrimonioLiquido,
      variacaoValor,
      variacaoPct
    };
  });

  const variacaoAcumulada =
    result.length >= 2
      ? result[result.length - 1].patrimonioLiquido - result[0].patrimonioLiquido
      : 0;

  return {
    rows: result,
    variacaoAcumulada
  };
}

/**
 * Calcula a tabela "RESUMO DE GASTOS POR CATEGORIA" com regra anti-duplicidade.
 */
export function gastosPorCategoria(state, filters) {
  const visao = filters?.visao || 'Todos';
  const tetos = state.tetos || DEFAULT_TETOS;

  const despesasDinheiro = state.despesas.filter(
    (d) => matchPeriodo(d, filters) && matchVisao(d.responsavel, visao) && d.formaPagamento !== 'Cartão de Crédito'
  );
  const lancamentosAtivos = state.lancamentos
    .filter((l) => isAtivoFatura(l) && matchVisao(l.responsavel, visao))
    .map(lancamentoCalc);

  const dividasAtivas = state.dividas
    .filter((d) => matchVisao(d.responsavel, visao))
    .map(dividaCalc)
    .filter((d) => d.status !== 'Quitada' && d.parcelasRestantes > 0);

  const provisoesAtivas = state.provisoes.filter(
    (p) => matchVisao(p.responsavel, visao) && p.status === 'Guardando'
  );

  const rawTotals = new Map();
  for (const cat of CATEGORIAS_COMUNS) {
    const sumDesp = despesasDinheiro
      .filter((d) => d.categoria === cat)
      .reduce((acc, d) => acc + d.valor, 0);
    const sumCard = lancamentosAtivos
      .filter((l) => l.categoria === cat)
      .reduce((acc, l) => acc + l.valorNaFatura, 0);
    rawTotals.set(cat, sumDesp + sumCard);
  }

  rawTotals.set(
    'Dívidas / Financiamentos',
    dividasAtivas.reduce((acc, d) => acc + d.valorParcela, 0)
  );
  rawTotals.set(
    'Provisões e Reservas',
    provisoesAtivas.reduce((acc, p) => acc + p.valorAnual / 12, 0)
  );

  const totalGeral = CATEGORIAS.reduce((acc, cat) => acc + (rawTotals.get(cat) || 0), 0);

  const rows = CATEGORIAS.map((categoria) => {
    const totalGasto = rawTotals.get(categoria) || 0;
    const teto = Number(tetos[categoria] ?? DEFAULT_TETOS[categoria] ?? 0);
    const pctTotal = totalGeral > 0 ? totalGasto / totalGeral : 0;
    const diferenca = teto - totalGasto;
    const pctTeto = teto > 0 ? totalGasto / teto : null;
    return {
      categoria,
      totalGasto,
      pctTotal,
      teto,
      diferenca,
      pctTeto
    };
  });

  const tetoTotal = rows.reduce((acc, r) => acc + r.teto, 0);
  const diferencaTotal = tetoTotal - totalGeral;
  const pctTetoTotal = tetoTotal > 0 ? totalGeral / tetoTotal : null;

  return {
    rows,
    total: {
      categoria: 'TOTAL GASTOS CONSOLIDADOS',
      totalGasto: totalGeral,
      pctTotal: totalGeral > 0 ? 1 : 0,
      teto: tetoTotal,
      diferenca: diferencaTotal,
      pctTeto: pctTetoTotal
    }
  };
}

/**
 * Calcula os 6 KPIs principais da Aba 1 (Resumo).
 */
export function kpis(state, filters) {
  const visao = filters?.visao || 'Todos';
  const totalReceitas = state.receitas
    .filter((r) => matchPeriodo(r, filters) && matchVisao(r.responsavel, visao))
    .reduce((acc, r) => acc + r.valor, 0);

  const catResumo = gastosPorCategoria(state, filters);
  const totalGastos = catResumo.total.totalGasto;
  const saldoLiquido = totalReceitas - totalGastos;
  const faturaCartoes = resumoCartoes(state, visao).total.faturaAtual;
  const saldoDevedorDividas = resumoDividas(state, visao).total.saldoDevedor;
  const patrimonioInvestido = investimentosCalc(state, visao).total.saldoAtual;

  return {
    totalReceitas,
    totalGastos,
    saldoLiquido,
    faturaCartoes,
    saldoDevedorDividas,
    patrimonioInvestido
  };
}

/**
 * Totalizadores brutos da Aba 2 (Entradas e Gastos), incluindo todas as formas de pagamento.
 */
export function totaisAba2(state, filters) {
  const visao = filters?.visao || 'Todos';
  const totalReceitas = state.receitas
    .filter((r) => matchPeriodo(r, filters) && matchVisao(r.responsavel, visao))
    .reduce((acc, r) => acc + r.valor, 0);
  const totalDespesas = state.despesas
    .filter((d) => matchPeriodo(d, filters) && matchVisao(d.responsavel, visao))
    .reduce((acc, d) => acc + d.valor, 0);
  return { totalReceitas, totalDespesas };
}

/**
 * Comparativo mensal por pessoa (ignora filtro de Visão; responde ao Mês/Ano).
 */
export function comparativoPorPessoa(state, filters) {
  const rows = RESPONSAVEIS.map((resp) => {
    const f = { ...filters, visao: resp };
    const k = kpis(state, f);
    return {
      responsavel: resp,
      receitas: k.totalReceitas,
      despesas: k.totalGastos,
      saldoLiquido: k.saldoLiquido,
      investimentos: k.patrimonioInvestido,
      dividas: k.saldoDevedorDividas
    };
  });

  const receitas = rows.reduce((acc, r) => acc + r.receitas, 0);
  const despesas = rows.reduce((acc, r) => acc + r.despesas, 0);
  const investimentos = rows.reduce((acc, r) => acc + r.investimentos, 0);
  const dividas = rows.reduce((acc, r) => acc + r.dividas, 0);

  return {
    rows,
    total: {
      responsavel: 'Total Geral',
      receitas,
      despesas,
      saldoLiquido: receitas - despesas,
      investimentos,
      dividas
    }
  };
}

/**
 * Classifica o nível de consumo do teto para coloração da barra de progresso.
 */
export function progressLevel(pct) {
  if (pct === null || pct === undefined || !Number.isFinite(pct) || pct < 0.8) {
    return 'ok';
  }
  if (pct < 1.0) {
    return 'warn';
  }
  return 'danger';
}

/**
 * Avança 1 mês nos lançamentos do cartão (função pura, não altera a entrada).
 * - Ativa: incrementa parcelaAtual; se passar de totalParcelas, vira Quitada mantendo parcelaAtual = totalParcelas.
 * - À Vista: vira Quitada.
 * - Quitada: permanece inalterada.
 */
export function avancarMesParcelas(lancamentos) {
  return lancamentos.map((l) => {
    if (l.status === 'Ativa') {
      const proxima = l.parcelaAtual + 1;
      if (proxima > l.totalParcelas) {
        return { ...l, parcelaAtual: l.totalParcelas, status: 'Quitada' };
      }
      return { ...l, parcelaAtual: proxima };
    }
    if (l.status === 'À Vista') {
      return { ...l, status: 'Quitada' };
    }
    return { ...l };
  });
}

/**
 * Registra ou atualiza o snapshot patrimonial do mês corrente (YYYY-MM).
 */
export function registrarSnapshot(state, today = new Date()) {
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const investido = investimentosCalc(state, 'Todos').total.saldoAtual;
  const dividas = resumoDividas(state, 'Todos').total.saldoDevedor;

  const existingIdx = state.patrimonio.findIndex((p) => p.periodo === ym);
  if (existingIdx >= 0) {
    const updated = state.patrimonio.map((p, idx) =>
      idx === existingIdx
        ? { ...p, investido, dividas, observacao: 'Snapshot automático' }
        : p
    );
    return { ...state, patrimonio: updated };
  }

  return {
    ...state,
    patrimonio: [
      ...state.patrimonio,
      {
        id: `pat-${ym}`,
        periodo: ym,
        investido,
        dividas,
        observacao: 'Snapshot automático'
      }
    ]
  };
}
