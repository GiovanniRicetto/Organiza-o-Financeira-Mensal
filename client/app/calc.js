import {
  RESPONSAVEIS,
  CATEGORIAS,
  DEFAULT_TETOS,
  isReceitaRecorrente,
  isReceitaBeneficio,
  isDespesaBeneficio
} from './schema.js';
import { parseISODateParts, formatYM, parseYMParts } from './format.js';

function round2(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

/**
 * Soma N meses a um par (ano, mes 1..12) sem risco de fuso horário.
 */
export function addMonthsYM(ano, mes, offset) {
  const total = ano * 12 + (mes - 1) + offset;
  return {
    ano: Math.floor(total / 12),
    mes: (total % 12) + 1
  };
}

function formatYMDate(ano, mes, dia = 1) {
  const safeDay = Math.min(28, Math.max(1, Number(dia) || 1));
  return `${ano}-${String(mes).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function resolveCartoesMap(cartoesOrMap) {
  if (!cartoesOrMap) return null;
  if (cartoesOrMap instanceof Map) return cartoesOrMap;
  if (Array.isArray(cartoesOrMap)) {
    return new Map(cartoesOrMap.map((c) => [c.id, c]));
  }
  return null;
}

function getLancamentoStartYM(l, parts, cartoesMap) {
  const cartao = cartoesMap?.get(l.cartaoId);
  if (cartao && Number.isInteger(cartao.diaFechamento) && parts.dia >= cartao.diaFechamento) {
    return addMonthsYM(parts.ano, parts.mes, 1);
  }
  return { ano: parts.ano, mes: parts.mes };
}

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Retorna a parcela de um lançamento de cartão presente no filtro (mes, ano), ou null.
 * Considera o dia de fechamento do cartão (diaCompra >= diaFechamento -> próximo mês)
 * e preserva o histórico de parcelas já pagas mesmo quando marcado como Quitada.
 */
export function lancamentoNoPeriodo(l, filters, cartoes = null) {
  if (!l || !filters) return null;
  const ativo = isAtivoFatura(l);
  const quitado = l.status === 'Quitada';
  if (!ativo && !quitado) return null;

  const parts = parseISODateParts(l.data);
  if (!parts) return null;

  const total = Math.max(1, Number(l.totalParcelas) || 1);
  const maxParcela = quitado ? Math.min(total, Math.max(1, Number(l.parcelaAtual) || total)) : total;
  const targetMes = Number(filters.mes);
  const hasSpecificAno =
    filters.ano !== undefined && filters.ano !== null && filters.ano !== 'todos' && filters.ano !== '';
  const targetAno = hasSpecificAno ? Number(filters.ano) : null;

  const cartoesMap = resolveCartoesMap(cartoes);
  const startYM = getLancamentoStartYM(l, parts, cartoesMap);

  for (let p = 1; p <= maxParcela; p += 1) {
    const ym = addMonthsYM(startYM.ano, startYM.mes, p - 1);
    if (ym.mes === targetMes && (targetAno === null || ym.ano === targetAno)) {
      return {
        parcela: p,
        totalParcelas: total,
        mesRef: ym.mes,
        anoRef: ym.ano,
        data: formatYMDate(ym.ano, ym.mes, parts.dia),
        quitada: quitado || p < l.parcelaAtual
      };
    }
  }
  return null;
}

/**
 * Retorna a parcela de uma dívida ativa no filtro (mes, ano), ou null.
 * Dívidas sem dataInicio permanecem ativas em qualquer período enquanto não quitadas.
 */
export function dividaNoPeriodo(d, filters) {
  const calc = dividaCalc(d);
  if (calc.status === 'Quitada' || calc.parcelasRestantes <= 0) return null;

  const targetMes = Number(filters?.mes) || 1;
  const hasSpecificAno =
    filters?.ano !== undefined && filters?.ano !== null && filters?.ano !== 'todos' && filters?.ano !== '';
  const targetAno = hasSpecificAno ? Number(filters.ano) : new Date().getFullYear();

  const parts = parseISODateParts(d.dataInicio);
  if (!parts) {
    return {
      parcela: Math.min(d.parcelasTotais, d.parcelasPagas + 1),
      totalParcelas: d.parcelasTotais,
      mesRef: targetMes,
      anoRef: targetAno,
      data: formatYMDate(targetAno, targetMes, 1),
      paga: false
    };
  }

  for (let p = 1; p <= d.parcelasTotais; p += 1) {
    const ym = addMonthsYM(parts.ano, parts.mes, p - 1);
    if (ym.mes === targetMes && (!hasSpecificAno || ym.ano === targetAno)) {
      return {
        parcela: p,
        totalParcelas: d.parcelasTotais,
        mesRef: ym.mes,
        anoRef: ym.ano,
        data: formatYMDate(ym.ano, ym.mes, parts.dia),
        paga: p <= d.parcelasPagas
      };
    }
  }
  return null;
}

/**
 * Projeta despesas mensais derivadas de operações de crédito (cartão e dívidas) para o período.
 */
export function projetarDespesasCredito(state, filters) {
  const visao = filters?.visao || 'Todos';
  const rows = [];
  const cartoesMap = resolveCartoesMap(state.cartoes);

  for (const l of state.lancamentos || []) {
    if (!matchVisao(l.responsavel, visao)) continue;
    const hit = lancamentoNoPeriodo(l, filters, cartoesMap);
    if (!hit) continue;
    const status = hit.quitada ? 'Pago' : 'Pendente';
    rows.push({
      id: `proj-lanc-${l.id}-${hit.anoRef}-${hit.mesRef}`,
      origem: 'cartao',
      origemId: l.id,
      responsavel: l.responsavel,
      data: hit.data,
      descricao: hit.totalParcelas > 1
        ? `${l.descricao} (${hit.parcela}/${hit.totalParcelas})`
        : `${l.descricao} (À Vista)`,
      categoria: l.categoria,
      formaPagamento: 'Cartão de Crédito',
      valor: l.valorParcela,
      status,
      mesRef: hit.mesRef,
      anoRef: hit.anoRef
    });
  }

  for (const d of state.dividas || []) {
    if (!matchVisao(d.responsavel, visao)) continue;
    const hit = dividaNoPeriodo(d, filters);
    if (!hit) continue;
    const status = hit.paga ? 'Pago' : (d.status === 'Atrasada' ? 'Atrasado' : 'Pendente');
    rows.push({
      id: `proj-div-${d.id}-${hit.anoRef}-${hit.mesRef}`,
      origem: 'divida',
      origemId: d.id,
      responsavel: d.responsavel,
      data: hit.data,
      descricao: `${d.credor} — ${d.tipo} (${hit.parcela}/${hit.totalParcelas})`,
      categoria: 'Dívidas / Financiamentos',
      formaPagamento: 'Empréstimo / Financiamento',
      valor: d.valorParcela,
      status,
      mesRef: hit.mesRef,
      anoRef: hit.anoRef
    });
  }

  return rows;
}

function matchAssinaturaComItem(assinatura, item) {
  if (item.assinaturaId && item.assinaturaId === assinatura.id) {
    return true;
  }
  const nServ = normalizeText(assinatura.servico);
  const nDesc = normalizeText(item.descricao);
  if (!nServ || !nDesc) return false;

  const textMatches =
    nDesc === nServ ||
    (nServ.length >= 4 && nDesc.includes(nServ)) ||
    (nDesc.length >= 4 && nServ.includes(nDesc));
  if (!textMatches) return false;

  return (
    item.responsavel === assinatura.responsavel ||
    item.responsavel === 'Conjunto' ||
    assinatura.responsavel === 'Conjunto'
  );
}

/**
 * Valida se uma assinatura já foi lançada manualmente na fatura do cartão ou nas despesas do período.
 */
export function assinaturaJaLancadaNoPeriodo(assinatura, state, filters) {
  if (!assinatura || !state || !filters) return null;
  const cartoesMap = resolveCartoesMap(state.cartoes);
  const despesasDoPeriodo = despesasNoPeriodo(state, { ...filters, visao: 'Todos' });

  for (const d of despesasDoPeriodo) {
    if (d.formaPagamento === 'Cartão de Crédito') continue;
    if (matchAssinaturaComItem(assinatura, d)) {
      return { tipo: 'despesa', id: d.id, descricao: d.descricao };
    }
  }

  for (const l of state.lancamentos || []) {
    const hit = lancamentoNoPeriodo(l, filters, cartoesMap);
    if (!hit) continue;
    if (matchAssinaturaComItem(assinatura, l)) {
      return { tipo: 'cartao', id: l.id, descricao: l.descricao };
    }
  }

  return null;
}

/**
 * Projeta assinaturas ativas para o período selecionado, ignorando as que já constam na fatura ou despesas.
 */
export function projetarDespesasAssinaturas(state, filters) {
  if (!state || !filters) return [];
  const visao = filters.visao || 'Todos';
  const mesRef = Number(filters.mes) || 1;
  const hasSpecificAno =
    filters.ano !== undefined && filters.ano !== null && filters.ano !== 'todos' && filters.ano !== '';
  const anoRef = hasSpecificAno ? Number(filters.ano) : new Date().getFullYear();

  const rows = [];
  for (const a of state.assinaturas || []) {
    if (a.status !== 'Ativa' || !matchVisao(a.responsavel, visao)) continue;
    if (assinaturaJaLancadaNoPeriodo(a, state, filters)) continue;

    const valorMensal = a.periodicidade === 'Anual' ? a.valor / 12 : a.valor;
    rows.push({
      id: `proj-ass-${a.id}-${anoRef}-${mesRef}`,
      origem: 'assinatura',
      origemId: a.id,
      responsavel: a.responsavel,
      data: formatYMDate(anoRef, mesRef, a.diaCobranca),
      descricao: a.periodicidade === 'Anual' ? `${a.servico} (Assinatura Anual ÷ 12)` : `${a.servico} (Assinatura)`,
      categoria: a.categoria,
      formaPagamento: a.formaPagamento,
      valor: valorMensal,
      status: 'Pendente',
      mesRef,
      anoRef
    });
  }
  return rows;
}

/**
 * Diagnostica todas as assinaturas no período (se estão projetadas ou já presentes na fatura/despesa).
 */
export function diagnosticoAssinaturasPeriodo(state, filters) {
  const map = new Map();
  for (const a of state?.assinaturas || []) {
    if (a.status !== 'Ativa') {
      map.set(a.id, { statusProjecao: 'inativa', conflito: null });
      continue;
    }
    const conflito = assinaturaJaLancadaNoPeriodo(a, state, filters);
    map.set(a.id, {
      statusProjecao: conflito ? 'ja_lancada' : 'projetada',
      conflito
    });
  }
  return map;
}

/**
 * Projeta despesas de operações de crédito e assinaturas para todos os 12 meses do ano selecionado.
 */
export function projetarDespesasCreditoAno(state, filters) {
  return collectYearRows(filters, (f) => [
    ...projetarDespesasCredito(state, f),
    ...projetarDespesasAssinaturas(state, f)
  ]);
}

/**
 * Retorna os anos disponíveis para filtro, incluindo overflow futuro de parcelas e dívidas.
 */
export function getAvailableYears(state, today = new Date()) {
  const baseYear = today.getFullYear();
  const years = new Set([baseYear]);
  const cartoesMap = resolveCartoesMap(state?.cartoes);

  for (const r of state?.receitas || []) {
    if (Number.isFinite(r.anoRef)) years.add(r.anoRef);
  }
  for (const d of state?.despesas || []) {
    if (Number.isFinite(d.anoRef)) years.add(d.anoRef);
  }
  for (const l of state?.lancamentos || []) {
    if (!isAtivoFatura(l) && l.status !== 'Quitada') continue;
    const parts = parseISODateParts(l.data);
    if (!parts) continue;
    const startYM = getLancamentoStartYM(l, parts, cartoesMap);
    const total = Math.max(1, Number(l.totalParcelas) || 1);
    const end = addMonthsYM(startYM.ano, startYM.mes, total - 1);
    for (let y = startYM.ano; y <= end.ano; y += 1) {
      years.add(y);
    }
  }
  for (const d of state?.dividas || []) {
    if (d.status === 'Quitada') continue;
    const total = Math.max(1, Number(d.parcelasTotais) || 1);
    const pagas = Math.max(0, Number(d.parcelasPagas) || 0);
    const restantes = Math.max(0, total - pagas);
    if (restantes <= 0) continue;

    const parts = parseISODateParts(d.dataInicio);
    if (parts) {
      const end = addMonthsYM(parts.ano, parts.mes, total - 1);
      for (let y = parts.ano; y <= end.ano; y += 1) {
        years.add(y);
      }
    } else {
      const end = addMonthsYM(baseYear, today.getMonth() + 1, restantes - 1);
      for (let y = baseYear; y <= end.ano; y += 1) {
        years.add(y);
      }
    }
  }

  return Array.from(years).filter(Number.isFinite).sort((a, b) => b - a);
}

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

function projectRecurringList(
  items,
  filters,
  { isRecorrente, origem, idPrefix, doneListField, doneStatus, pendingStatus }
) {
  const visao = filters?.visao || 'Todos';
  const targetMes = Number(filters?.mes) || 1;
  const hasSpecificAno =
    filters?.ano !== undefined && filters?.ano !== null && filters?.ano !== 'todos' && filters?.ano !== '';
  const targetAno = hasSpecificAno ? Number(filters.ano) : null;
  const rows = [];

  for (const item of items || []) {
    if (!matchVisao(item.responsavel, visao)) continue;
    const recorrente = isRecorrente(item);
    const endParts = recorrente && item.fimVigencia ? parseYMParts(item.fimVigencia) : null;
    const endTotal = endParts ? endParts.ano * 12 + (endParts.mes - 1) : null;

    if (matchPeriodo(item, filters)) {
      const baseTotal = item.anoRef * 12 + (item.mesRef - 1);
      if (endTotal !== null && baseTotal > endTotal) continue;
      rows.push(item);
      continue;
    }
    if (!recorrente) continue;

    const startTotal = item.anoRef * 12 + (item.mesRef - 1);
    const effectiveAno = targetAno !== null ? targetAno : Math.max(item.anoRef, new Date().getFullYear());
    const targetTotal = effectiveAno * 12 + (targetMes - 1);
    if (targetTotal <= startTotal) continue;
    if (endTotal !== null && targetTotal > endTotal) continue;

    const parts = parseISODateParts(item.data);
    const targetYM = formatYM(effectiveAno, targetMes);
    const isDone = Array.isArray(item[doneListField]) && item[doneListField].includes(targetYM);

    rows.push({
      ...item,
      id: `${idPrefix}-${item.id}-${effectiveAno}-${targetMes}`,
      origem,
      origemId: item.id,
      data: formatYMDate(effectiveAno, targetMes, parts?.dia || 1),
      status: isDone ? doneStatus : pendingStatus,
      mesRef: targetMes,
      anoRef: effectiveAno,
      periodoYM: targetYM
    });
  }

  return rows;
}

/**
 * Retorna todas as receitas efetivas no período, mantendo registros recorrentes
 * (Salário CLT/PJ e VA/VR) ativos nos meses seguintes até fimVigencia ou remoção.
 */
export function receitasNoPeriodo(state, filters) {
  return projectRecurringList(state?.receitas, filters, {
    isRecorrente: (r) => isReceitaRecorrente(r.categoria),
    origem: 'salario_recorrente',
    idPrefix: 'proj-sal',
    doneListField: 'mesesRecebidos',
    doneStatus: 'Recebido',
    pendingStatus: 'Pendente'
  });
}

/**
 * Retorna todas as despesas manuais e recorrentes (fixas mensais) efetivas no período.
 */
export function despesasNoPeriodo(state, filters) {
  return projectRecurringList(state?.despesas, filters, {
    isRecorrente: (d) => d.recorrente === true,
    origem: 'despesa_recorrente',
    idPrefix: 'proj-desp',
    doneListField: 'mesesPagos',
    doneStatus: 'Pago',
    pendingStatus: 'Pendente'
  });
}

function collectYearRows(filters, rowFn) {
  const ano =
    filters?.ano !== undefined && filters?.ano !== null && filters?.ano !== 'todos'
      ? Number(filters.ano)
      : new Date().getFullYear();
  const visao = filters?.visao || 'Todos';
  const rows = [];
  for (let mes = 1; mes <= 12; mes += 1) {
    rows.push(...rowFn({ mes, ano, visao }));
  }
  return rows;
}

/**
 * Retorna todas as receitas efetivas (avulsas e recorrentes) nos 12 meses do ano selecionado.
 */
export function receitasNoAno(state, filters) {
  return collectYearRows(filters, (f) => receitasNoPeriodo(state, f));
}

/**
 * Retorna todas as despesas efetivas (avulsas e fixas recorrentes) nos 12 meses do ano selecionado.
 */
export function despesasNoAno(state, filters) {
  return collectYearRows(filters, (f) => despesasNoPeriodo(state, f));
}

/**
 * Retorna true se o lançamento no cartão compõe a fatura atual.
 */
export function isAtivoFatura(lancamento) {
  return lancamento.status === 'Ativa' || lancamento.status === 'À Vista';
}

/**
 * Calcula os valores derivados de um lançamento de cartão de crédito (opcionalmente filtrados por período).
 */
export function lancamentoCalc(l, filters = null, cartoes = null) {
  const ativo = isAtivoFatura(l);
  const valorTotal = l.valorParcela * l.totalParcelas;

  if (!filters) {
    const valorNaFatura = ativo ? l.valorParcela : 0;
    const comprometido = ativo ? Math.max(0, l.totalParcelas - l.parcelaAtual + 1) * l.valorParcela : 0;
    const restante = ativo ? Math.max(0, l.totalParcelas - l.parcelaAtual) * l.valorParcela : 0;
    return {
      ...l,
      valorTotal,
      valorNaFatura,
      comprometido,
      restante,
      parcelaNoPeriodo: l.parcelaAtual,
      ativoNoPeriodo: ativo
    };
  }

  const hit = lancamentoNoPeriodo(l, filters, cartoes);
  if (!hit) {
    return {
      ...l,
      valorTotal,
      valorNaFatura: 0,
      comprometido: 0,
      restante: 0,
      parcelaNoPeriodo: null,
      ativoNoPeriodo: false
    };
  }

  return {
    ...l,
    valorTotal,
    valorNaFatura: l.valorParcela,
    comprometido: ativo ? Math.max(0, hit.totalParcelas - hit.parcela + 1) * l.valorParcela : 0,
    restante: ativo ? Math.max(0, hit.totalParcelas - hit.parcela) * l.valorParcela : 0,
    parcelaNoPeriodo: hit.parcela,
    ativoNoPeriodo: true
  };
}

/**
 * Calcula o resumo de limites e faturas por cartão (filtrado pelo responsável do cartão e opcionalmente por período).
 */
export function resumoCartoes(state, visao = 'Todos', filters = null) {
  const cartoesMap = resolveCartoesMap(state.cartoes);
  const lancs = state.lancamentos.map((l) => lancamentoCalc(l, filters, cartoesMap));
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
 * Consolidação da fatura atual agrupada pelo responsável do lançamento (opcionalmente filtrada por período).
 */
export function faturaPorResponsavel(state, filters = null) {
  const cartoesMap = resolveCartoesMap(state.cartoes);
  const lancs = state.lancamentos.map((l) => lancamentoCalc(l, filters, cartoesMap));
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

function calcVP(valorParcela, taxaJuros, restantes) {
  if (restantes <= 0) return 0;
  if (!taxaJuros || taxaJuros === 0) {
    return valorParcela * restantes;
  }
  return valorParcela * (1 - Math.pow(1 + taxaJuros, -restantes)) / taxaJuros;
}

/**
 * Calcula parcelas restantes, % quitado e saldo devedor (VP financeiro) de uma dívida
 * (opcionalmente projetado para o período selecionado em filters).
 */
export function dividaCalc(d, filters = null, today = new Date()) {
  const baseRestantes = Math.max(0, d.parcelasTotais - d.parcelasPagas);
  const basePct = d.parcelasTotais > 0 ? d.parcelasPagas / d.parcelasTotais : 0;

  if (!filters || d.status === 'Quitada' || !parseISODateParts(d.dataInicio)) {
    const ativo = d.status !== 'Quitada' && baseRestantes > 0;
    const saldoDevedor = ativo ? calcVP(d.valorParcela, d.taxaJuros, baseRestantes) : 0;
    return {
      ...d,
      parcelasRestantes: baseRestantes,
      pctQuitado: basePct,
      saldoDevedor,
      valorParcelaEfetiva: ativo ? d.valorParcela : 0,
      statusEfetivo: d.status
    };
  }

  const parts = parseISODateParts(d.dataInicio);
  const startTotal = parts.ano * 12 + (parts.mes - 1);
  const endTotal = startTotal + d.parcelasTotais - 1;
  const targetAno =
    filters.ano !== undefined && filters.ano !== null && filters.ano !== 'todos' && filters.ano !== ''
      ? Number(filters.ano)
      : today.getFullYear();
  const targetMes = Number(filters.mes) || (today.getMonth() + 1);
  const targetTotal = targetAno * 12 + (targetMes - 1);
  const todayTotal = today.getFullYear() * 12 + today.getMonth();

  if (targetTotal < startTotal) {
    return {
      ...d,
      parcelasPagas: 0,
      parcelasRestantes: d.parcelasTotais,
      pctQuitado: 0,
      saldoDevedor: 0,
      valorParcelaEfetiva: 0,
      statusEfetivo: 'Futura'
    };
  }

  if (targetTotal > endTotal) {
    return {
      ...d,
      parcelasPagas: d.parcelasTotais,
      parcelasRestantes: 0,
      pctQuitado: 1,
      saldoDevedor: 0,
      valorParcelaEfetiva: 0,
      statusEfetivo: 'Quitada'
    };
  }

  let pagasPeriodo;
  if (targetTotal >= todayTotal) {
    const forward = Math.min(targetTotal - todayTotal, targetTotal - startTotal);
    pagasPeriodo = Math.min(d.parcelasTotais, d.parcelasPagas + forward);
  } else {
    pagasPeriodo = Math.min(d.parcelasPagas, Math.max(0, targetTotal - startTotal));
  }

  const restantesPeriodo = Math.max(0, d.parcelasTotais - pagasPeriodo);
  const ativo = restantesPeriodo > 0;
  const statusEfetivo = !ativo
    ? 'Quitada'
    : (targetTotal === todayTotal ? d.status : 'Em dia');

  return {
    ...d,
    parcelasPagas: pagasPeriodo,
    parcelasRestantes: restantesPeriodo,
    pctQuitado: d.parcelasTotais > 0 ? pagasPeriodo / d.parcelasTotais : 0,
    saldoDevedor: ativo ? calcVP(d.valorParcela, d.taxaJuros, restantesPeriodo) : 0,
    valorParcelaEfetiva: ativo ? d.valorParcela : 0,
    statusEfetivo
  };
}

/**
 * Resumo de dívidas filtradas por visão (e opcionalmente projetadas para filters).
 */
export function resumoDividas(state, visao = 'Todos', filters = null, today = new Date()) {
  const rows = state.dividas
    .filter((d) => matchVisao(d.responsavel, visao))
    .map((d) => dividaCalc(d, filters, today));

  const valorOriginal = rows.reduce((acc, d) => acc + d.valorOriginal, 0);
  const valorParcela = rows.reduce((acc, d) => acc + d.valorParcelaEfetiva, 0);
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
 * Consolidação de dívidas por responsável (opcionalmente filtrada por período).
 */
export function dividasPorResponsavel(state, filters = null, today = new Date()) {
  const all = state.dividas.map((d) => dividaCalc(d, filters, today));
  const totalSaldo = all.reduce((acc, d) => acc + d.saldoDevedor, 0);

  const rows = RESPONSAVEIS.map((resp) => {
    const itens = all.filter((d) => d.responsavel === resp);
    const parcelaMensal = itens.reduce((acc, d) => acc + d.valorParcelaEfetiva, 0);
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
 * Calcula os campos derivados de uma provisão anual (inclui aporte mensal sugerido até o vencimento).
 */
export function provisaoCalc(p, filters = null, today = new Date()) {
  const provisaoMensal = p.valorAnual / 12;
  const faltaReservar = Math.max(0, p.valorAnual - p.valorReservado);
  const progresso = p.valorAnual > 0 ? p.valorReservado / p.valorAnual : 0;
  const refMes = Number(filters?.mes) || (today.getMonth() + 1);
  const mesesAteVencimento =
    p.mesPrevisto >= refMes
      ? (p.mesPrevisto - refMes + 1)
      : (12 - refMes + p.mesPrevisto + 1);
  const aporteSugerido =
    p.status === 'Guardando' && faltaReservar > 0
      ? faltaReservar / mesesAteVencimento
      : 0;

  return {
    ...p,
    provisaoMensal,
    faltaReservar,
    progresso,
    mesesAteVencimento,
    aporteSugerido
  };
}

/**
 * Calcula provisões anuais e seus totalizadores.
 * Nota: total reservado exclui itens já marcados como "Pago".
 */
export function resumoProvisoes(state, visao = 'Todos', filters = null, today = new Date()) {
  const rows = state.provisoes
    .filter((p) => matchVisao(p.responsavel, visao))
    .map((p) => provisaoCalc(p, filters, today));

  const anual = rows.reduce((acc, p) => acc + p.valorAnual, 0);
  const mensalTotal = rows.reduce((acc, p) => acc + p.provisaoMensal, 0);
  const mensalAtiva = rows
    .filter((p) => p.status === 'Guardando')
    .reduce((acc, p) => acc + p.provisaoMensal, 0);
  const aporteSugeridoAtiva = rows
    .filter((p) => p.status === 'Guardando')
    .reduce((acc, p) => acc + p.aporteSugerido, 0);
  const reservado = rows
    .filter((p) => p.status !== 'Pago')
    .reduce((acc, p) => acc + p.valorReservado, 0);

  return {
    rows,
    totais: {
      anual,
      mensalTotal,
      mensalAtiva,
      aporteSugeridoAtiva,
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
 * Calcula falta guardar, progresso, aporte mensal sugerido e status automático de uma meta financeira.
 */
export function metaCalc(m, today = new Date()) {
  const faltaGuardar = Math.max(0, m.valorAlvo - m.valorGuardado);
  const progresso = m.valorAlvo > 0 ? m.valorGuardado / m.valorAlvo : 0;

  let status = 'Em Andamento';
  let mesesRestantes = 1;
  const hojeMeses = today.getFullYear() * 12 + (today.getMonth() + 1);
  const match = /^(\d{4})-(\d{2})$/.exec(m.prazo || '');

  if (m.valorGuardado >= m.valorAlvo) {
    status = 'Concluída';
    mesesRestantes = 0;
  } else if (match) {
    const prazoMeses = Number(match[1]) * 12 + Number(match[2]);
    if (hojeMeses > prazoMeses) {
      status = 'Atrasada';
      mesesRestantes = 1;
    } else {
      mesesRestantes = Math.max(1, prazoMeses - hojeMeses + 1);
    }
  }

  const aporteMensalSugerido = faltaGuardar > 0 ? faltaGuardar / Math.max(1, mesesRestantes) : 0;

  return {
    ...m,
    faltaGuardar,
    progresso,
    mesesRestantes,
    aporteMensalSugerido,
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
    const aporteMensalSugerido = list.reduce((acc, m) => acc + (m.aporteMensalSugerido || 0), 0);
    const progresso = valorAlvo > 0 ? valorGuardado / valorAlvo : 0;
    return { valorAlvo, valorGuardado, faltaGuardar, aporteMensalSugerido, progresso };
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
 * Inclui despesas não-cartão (incluindo VR ou VA na categoria escolhida),
 * parcelas de cartão no período, assinaturas ativas não duplicadas,
 * parcelas de dívidas e provisões anuais "Guardando".
 */
export function gastosPorCategoria(state, filters, today = new Date()) {
  const visao = filters?.visao || 'Todos';
  const tetos = state.tetos || DEFAULT_TETOS;
  const cartoesMap = resolveCartoesMap(state.cartoes);

  const despesasDinheiro = despesasNoPeriodo(state, filters).filter(
    (d) => d.formaPagamento !== 'Cartão de Crédito'
  );
  const lancamentosAtivos = state.lancamentos
    .filter((l) => matchVisao(l.responsavel, visao) && Boolean(lancamentoNoPeriodo(l, filters, cartoesMap)))
    .map((l) => ({ ...l, valorNaFatura: l.valorParcela }));
  const assinaturasProjetadas = projetarDespesasAssinaturas(state, filters);

  const dividasAtivas = state.dividas
    .filter((d) => matchVisao(d.responsavel, visao) && Boolean(dividaNoPeriodo(d, filters, today)));

  const provisoesAtivas = state.provisoes.filter(
    (p) => matchVisao(p.responsavel, visao) && p.status === 'Guardando'
  );

  const rawTotals = new Map();
  const rawValeTotals = new Map();
  for (const cat of CATEGORIAS) {
    const despCat = despesasDinheiro.filter((d) => d.categoria === cat);
    const sumDesp = despCat.reduce((acc, d) => acc + d.valor, 0);
    const sumDespVale = despCat
      .filter((d) => isDespesaBeneficio(d))
      .reduce((acc, d) => acc + d.valor, 0);
    const sumCard = lancamentosAtivos
      .filter((l) => l.categoria === cat)
      .reduce((acc, l) => acc + l.valorNaFatura, 0);
    const assCat = assinaturasProjetadas.filter((a) => a.categoria === cat);
    const sumAss = assCat.reduce((acc, a) => acc + a.valor, 0);
    const sumAssVale = assCat
      .filter((a) => isDespesaBeneficio(a))
      .reduce((acc, a) => acc + a.valor, 0);
    rawTotals.set(cat, sumDesp + sumCard + sumAss);
    rawValeTotals.set(cat, sumDespVale + sumAssVale);
  }

  rawTotals.set(
    'Dívidas / Financiamentos',
    (rawTotals.get('Dívidas / Financiamentos') || 0) +
      dividasAtivas.reduce((acc, d) => acc + d.valorParcela, 0)
  );
  rawTotals.set(
    'Provisões e Reservas',
    (rawTotals.get('Provisões e Reservas') || 0) +
      provisoesAtivas.reduce((acc, p) => acc + p.valorAnual / 12, 0)
  );

  const totalGeral = CATEGORIAS.reduce((acc, cat) => acc + (rawTotals.get(cat) || 0), 0);
  const totalValeGeral = CATEGORIAS.reduce((acc, cat) => acc + (rawValeTotals.get(cat) || 0), 0);

  const rows = CATEGORIAS.map((categoria) => {
    const totalGasto = rawTotals.get(categoria) || 0;
    const gastoVale = rawValeTotals.get(categoria) || 0;
    const gastoConta = totalGasto - gastoVale;
    const teto = Number(tetos[categoria] ?? DEFAULT_TETOS[categoria] ?? 0);
    const pctTotal = totalGeral > 0 ? totalGasto / totalGeral : 0;
    const diferenca = teto - totalGasto;
    const pctTeto = teto > 0 ? totalGasto / teto : null;
    return {
      categoria,
      totalGasto,
      gastoConta,
      gastoVale,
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
      gastoConta: totalGeral - totalValeGeral,
      gastoVale: totalValeGeral,
      pctTotal: totalGeral > 0 ? 1 : 0,
      teto: tetoTotal,
      diferenca: diferencaTotal,
      pctTeto: pctTetoTotal
    }
  };
}

/**
 * Calcula os KPIs principais da Aba 1 (Resumo) separando Em Conta vs. Vale (VR/VA) vs. Mês Todo.
 */
export function kpis(state, filters, today = new Date()) {
  const visao = filters?.visao || 'Todos';
  const receitasPeriodo = receitasNoPeriodo(state, filters);
  const receitasContaItens = receitasPeriodo.filter((r) => !isReceitaBeneficio(r));
  const receitasValeItens = receitasPeriodo.filter((r) => isReceitaBeneficio(r));

  const receitasConta = receitasContaItens.reduce((acc, r) => acc + r.valor, 0);
  const receitasVale = receitasValeItens.reduce((acc, r) => acc + r.valor, 0);
  const totalReceitas = receitasConta + receitasVale;

  const receitasRecebidas = receitasPeriodo
    .filter((r) => r.status === 'Recebido')
    .reduce((acc, r) => acc + r.valor, 0);
  const receitasPendentes = totalReceitas - receitasRecebidas;

  const receitasContaRecebidas = receitasContaItens
    .filter((r) => r.status === 'Recebido')
    .reduce((acc, r) => acc + r.valor, 0);
  const receitasContaPendentes = receitasConta - receitasContaRecebidas;

  const receitasValeRecebidas = receitasValeItens
    .filter((r) => r.status === 'Recebido')
    .reduce((acc, r) => acc + r.valor, 0);
  const receitasValePendentes = receitasVale - receitasValeRecebidas;

  const catResumo = gastosPorCategoria(state, filters, today);
  const totalGastos = catResumo.total.totalGasto;
  const gastosVale = catResumo.total.gastoVale;
  const gastosContaCartao = catResumo.total.gastoConta;

  const saldoConta = receitasConta - gastosContaCartao;
  const saldoVale = receitasVale - gastosVale;
  const saldoLiquido = totalReceitas - totalGastos;

  const faturaCartoes = resumoCartoes(state, visao, filters).total.faturaAtual;
  const saldoDevedorDividas = resumoDividas(state, visao, filters, today).total.saldoDevedor;
  const patrimonioInvestido = investimentosCalc(state, visao).total.saldoAtual;

  const despesasDinheiro = despesasNoPeriodo(state, filters).filter(
    (d) => d.formaPagamento !== 'Cartão de Crédito'
  );
  const creditosPeriodo = projetarDespesasCredito(state, filters);
  const assinaturasPeriodo = projetarDespesasAssinaturas(state, filters);
  const provisoesMensal = state.provisoes
    .filter((p) => matchVisao(p.responsavel, visao) && p.status === 'Guardando')
    .reduce((acc, p) => acc + p.valorAnual / 12, 0);
  const itensGasto = [...despesasDinheiro, ...creditosPeriodo, ...assinaturasPeriodo];

  const gastosPagos = itensGasto
    .filter((g) => g.status === 'Pago')
    .reduce((acc, g) => acc + g.valor, 0);
  const gastosAtrasados = itensGasto
    .filter((g) => g.status === 'Atrasado')
    .reduce((acc, g) => acc + g.valor, 0);
  const gastosPendentes = itensGasto
    .filter((g) => g.status === 'Pendente')
    .reduce((acc, g) => acc + g.valor, 0);
  const gastosContaPagos = itensGasto
    .filter((g) => g.status === 'Pago' && !isDespesaBeneficio(g))
    .reduce((acc, g) => acc + g.valor, 0);
  const gastosValePagos = itensGasto
    .filter((g) => g.status === 'Pago' && isDespesaBeneficio(g))
    .reduce((acc, g) => acc + g.valor, 0);

  return {
    totalReceitas,
    receitasConta,
    receitasVale,
    totalGastos,
    gastosContaCartao,
    gastosVale,
    saldoLiquido,
    saldoConta,
    saldoVale,
    faturaCartoes,
    saldoDevedorDividas,
    patrimonioInvestido,
    detalhesCaixa: {
      receitasRecebidas,
      receitasPendentes,
      receitasContaRecebidas,
      receitasContaPendentes,
      receitasValeRecebidas,
      receitasValePendentes,
      gastosPagos,
      gastosPendentes,
      gastosAtrasados,
      provisoesMensal,
      gastosContaPagos,
      gastosValePagos,
      saldoRealizado: receitasRecebidas - gastosPagos,
      saldoRealizadoConta: receitasContaRecebidas - gastosContaPagos,
      saldoRealizadoVale: receitasValeRecebidas - gastosValePagos
    }
  };
}

/**
 * Totalizadores da Aba 2 (Entradas e Gastos), aplicando anti-duplicidade para "Cartão de Crédito"
 * e separando receitas/despesas Em Conta vs. Vale (VR/VA).
 */
export function totaisAba2(state, filters) {
  const receitasPeriodo = receitasNoPeriodo(state, filters);
  const receitasConta = receitasPeriodo
    .filter((r) => !isReceitaBeneficio(r))
    .reduce((acc, r) => acc + r.valor, 0);
  const receitasVale = receitasPeriodo
    .filter((r) => isReceitaBeneficio(r))
    .reduce((acc, r) => acc + r.valor, 0);
  const totalReceitas = receitasConta + receitasVale;

  const despesasPeriodo = despesasNoPeriodo(state, filters);
  const despesasValidas = despesasPeriodo.filter((d) => d.formaPagamento !== 'Cartão de Crédito');
  const despesasCartaoIgnoradas = despesasPeriodo
    .filter((d) => d.formaPagamento === 'Cartão de Crédito')
    .reduce((acc, d) => acc + d.valor, 0);
  const despesasManuaisValidas = despesasValidas.reduce((acc, d) => acc + d.valor, 0);
  const despesasCredito = projetarDespesasCredito(state, filters)
    .reduce((acc, d) => acc + d.valor, 0);
  const assinaturasPeriodo = projetarDespesasAssinaturas(state, filters);
  const despesasAssinaturas = assinaturasPeriodo.reduce((acc, d) => acc + d.valor, 0);

  const totalDespesas = despesasManuaisValidas + despesasCredito + despesasAssinaturas;
  const gastosVale =
    despesasValidas.filter((d) => isDespesaBeneficio(d)).reduce((acc, d) => acc + d.valor, 0) +
    assinaturasPeriodo.filter((a) => isDespesaBeneficio(a)).reduce((acc, a) => acc + a.valor, 0);
  const gastosContaCartao = totalDespesas - gastosVale;

  return {
    totalReceitas,
    receitasConta,
    receitasVale,
    totalDespesas,
    totalDespesasBruto: totalDespesas + despesasCartaoIgnoradas,
    despesasCartaoIgnoradas,
    gastosVale,
    gastosContaCartao,
    saldoVale: receitasVale - gastosVale,
    saldoConta: receitasConta - gastosContaCartao
  };
}

/**
 * Comparativo mensal por pessoa (ignora filtro de Visão; responde ao Mês/Ano).
 */
export function comparativoPorPessoa(state, filters, today = new Date()) {
  const rows = RESPONSAVEIS.map((resp) => {
    const f = { ...filters, visao: resp };
    const k = kpis(state, f, today);
    return {
      responsavel: resp,
      receitas: k.totalReceitas,
      receitasConta: k.receitasConta,
      receitasVale: k.receitasVale,
      despesas: k.totalGastos,
      despesasConta: k.gastosContaCartao,
      despesasVale: k.gastosVale,
      saldoLiquido: k.saldoLiquido,
      saldoConta: k.saldoConta,
      saldoVale: k.saldoVale,
      investimentos: k.patrimonioInvestido,
      dividas: k.saldoDevedorDividas
    };
  });

  const receitas = rows.reduce((acc, r) => acc + r.receitas, 0);
  const receitasConta = rows.reduce((acc, r) => acc + r.receitasConta, 0);
  const receitasVale = rows.reduce((acc, r) => acc + r.receitasVale, 0);
  const despesas = rows.reduce((acc, r) => acc + r.despesas, 0);
  const despesasConta = rows.reduce((acc, r) => acc + r.despesasConta, 0);
  const despesasVale = rows.reduce((acc, r) => acc + r.despesasVale, 0);
  const investimentos = rows.reduce((acc, r) => acc + r.investimentos, 0);
  const dividas = rows.reduce((acc, r) => acc + r.dividas, 0);

  return {
    rows,
    total: {
      responsavel: 'Total Geral',
      receitas,
      receitasConta,
      receitasVale,
      despesas,
      despesasConta,
      despesasVale,
      saldoLiquido: receitas - despesas,
      saldoConta: receitasConta - despesasConta,
      saldoVale: receitasVale - despesasVale,
      investimentos,
      dividas
    }
  };
}

/**
 * Calcula o rateio das despesas conjuntas líquidas entre Ana e Giovanni (50/50 e proporcional à renda em conta).
 */
export function rateioCasal(state, filters, today = new Date()) {
  const comp = comparativoPorPessoa(state, filters, today);
  const ana = comp.rows.find((r) => r.responsavel === 'Ana') || { receitas: 0, receitasConta: 0, despesas: 0 };
  const giovanni = comp.rows.find((r) => r.responsavel === 'Giovanni') || { receitas: 0, receitasConta: 0, despesas: 0 };
  const conjunto = comp.rows.find((r) => r.responsavel === 'Conjunto') || { receitas: 0, receitasConta: 0, despesas: 0 };

  const despesaConjuntaLiquida = Math.max(0, conjunto.despesas - conjunto.receitas);
  const rendaContaCasal = ana.receitasConta + giovanni.receitasConta;
  const rendaTotalCasal = ana.receitas + giovanni.receitas;
  const usaConta = rendaContaCasal > 0;
  const rendaCasal = usaConta ? rendaContaCasal : rendaTotalCasal;
  const rendaAna = usaConta ? ana.receitasConta : ana.receitas;
  const rendaGiovanni = usaConta ? giovanni.receitasConta : giovanni.receitas;
  const pctAna = rendaCasal > 0 ? rendaAna / rendaCasal : 0.5;
  const pctGiovanni = rendaCasal > 0 ? rendaGiovanni / rendaCasal : 0.5;

  return {
    despesaConjuntaLiquida,
    rendaCasal,
    igualitario: {
      ana: despesaConjuntaLiquida / 2,
      giovanni: despesaConjuntaLiquida / 2
    },
    proporcional: {
      pctAna,
      pctGiovanni,
      ana: despesaConjuntaLiquida * pctAna,
      giovanni: despesaConjuntaLiquida * pctGiovanni
    }
  };
}

/**
 * Calcula a alocação completa do orçamento mensal (Renda vs. Tetos vs. Compromissos Planejados).
 */
export function planejamentoOrcamento(state, filters, today = new Date()) {
  const visao = filters?.visao || 'Todos';
  const k = kpis(state, filters, today);
  const cat = gastosPorCategoria(state, filters, today);
  const div = resumoDividas(state, visao, filters, today);
  const prov = resumoProvisoes(state, visao, filters, today);
  const ass = resumoAssinaturas(state, visao);
  const metas = resumoMetas(state, visao, today);

  const receitaPrevista = k.totalReceitas;
  const receitaContaPrevista = k.receitasConta;
  const receitaValePrevista = k.receitasVale;
  const tetoTotal = cat.total.teto;
  const gastoAtual = k.totalGastos;
  const saldoLivreTetos = receitaPrevista - tetoTotal;

  const dividasMensal = div.total.valorParcela;
  const assinaturasMensal = ass.totais.mensalAtivas;
  const provisoesAporteSugerido = prov.totais.aporteSugeridoAtiva;
  const metasAporteSugerido = metas.metasTotais.ativas.aporteMensalSugerido;
  const totalCompromissos =
    dividasMensal + assinaturasMensal + provisoesAporteSugerido + metasAporteSugerido;
  const saldoLivreCompromissos = receitaPrevista - totalCompromissos;

  return {
    receitaPrevista,
    receitaContaPrevista,
    receitaValePrevista,
    tetoTotal,
    gastoAtual,
    saldoLivreTetos,
    dividasMensal,
    assinaturasMensal,
    provisoesAporteSugerido,
    metasAporteSugerido,
    totalCompromissos,
    saldoLivreCompromissos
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
 * Calcula o valor unitário da parcela dado o valor total e a quantidade de parcelas.
 */
export function calcValorParcela(valorTotal, totalParcelas) {
  const total = Number(valorTotal);
  const n = Math.max(1, Number(totalParcelas) || 1);
  if (!Number.isFinite(total) || total < 0) return 0;
  return round2(total / n);
}

/**
 * Encerra uma receita ou despesa recorrente antes de (ano, mes), preservando o histórico anterior.
 */
export function encerrarRecorrenciaEm(lista, origemId, mes, ano) {
  const prev = addMonthsYM(Number(ano), Number(mes), -1);
  const prevYM = formatYM(prev.ano, prev.mes);
  return (lista || []).map((item) =>
    item.id === origemId ? { ...item, fimVigencia: prevYM } : item
  );
}

/**
 * Aplica um aporte positivo a um ativo de investimento, atualizando totalAportado e saldoAtual.
 */
export function aplicarAporteInvestimento(inv, valorAporte) {
  const v = Math.max(0, Number(valorAporte) || 0);
  return {
    ...inv,
    totalAportado: round2(inv.totalAportado + v),
    saldoAtual: round2(inv.saldoAtual + v)
  };
}

/**
 * Aplica um aporte positivo a uma meta financeira, atualizando valorGuardado.
 */
export function aplicarAporteMeta(meta, valorAporte) {
  const v = Math.max(0, Number(valorAporte) || 0);
  return {
    ...meta,
    valorGuardado: round2(meta.valorGuardado + v)
  };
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

/**
 * Ordena registros por data ISO decrescente (mais recentes primeiro).
 */
export function sortByDateDesc(a, b) {
  return String(b?.data || '').localeCompare(String(a?.data || ''));
}

/**
 * Filtra lançamento por texto (descrição ou categoria), status e forma de pagamento opcional.
 */
export function matchBuscaEStatus(item, texto, status, formaPagamento = 'Todos') {
  if (status && status !== 'Todos' && item.status !== status) {
    return false;
  }
  if (formaPagamento && formaPagamento !== 'Todos' && item.formaPagamento !== formaPagamento) {
    return false;
  }
  if (texto) {
    const q = String(texto).toLowerCase();
    const desc = String(item.descricao || '').toLowerCase();
    const cat = String(item.categoria || '').toLowerCase();
    const forma = String(item.formaPagamento || '').toLowerCase();
    return desc.includes(q) || cat.includes(q) || forma.includes(q);
  }
  return true;
}
