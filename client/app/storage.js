import {
  createEmptyState,
  RESPONSAVEIS,
  CATEGORIAS,
  DEFAULT_TETOS,
  CATEGORIA_VA_VR,
  CATEGORIAS_RECEITA,
  STATUS_RECEITA,
  FORMAS_PAGAMENTO,
  STATUS_DESPESA,
  STATUS_LANCAMENTO,
  STATUS_DIVIDA,
  CLASSES_ATIVO,
  STATUS_PROVISAO,
  PERIODICIDADES_ASSINATURA,
  STATUS_ASSINATURA
} from './schema.js';
import { parseISODateParts, parseYMParts } from './format.js';

export const DATA_KEY = 'ofm:data:v1';
export const FILTERS_KEY = 'ofm:filters';
const MAX_ROWS = 5000;
const MAX_STR = 200;

export const DEFAULT_FILTERS = {
  mes: new Date().getMonth() + 1,
  ano: new Date().getFullYear(),
  visao: 'Todos'
};

function getDefaultStorage() {
  return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
}

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanStr(val, fallback = '', maxLen = MAX_STR) {
  if (typeof val !== 'string') {
    return fallback;
  }
  return val.trim().slice(0, maxLen);
}

function isNonNegNumber(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function isIntInRange(val, min, max) {
  return typeof val === 'number' && Number.isInteger(val) && val >= min && val <= max;
}

function isValidISODate(val) {
  return parseISODateParts(val) !== null;
}

function isValidYM(val) {
  return parseYMParts(val) !== null;
}

function sanitizeYMList(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(
    new Set(list.filter((ym) => isValidYM(ym)).map((ym) => ym.trim()))
  ).slice(0, 600);
}

function inEnum(val, allowed) {
  return typeof val === 'string' && allowed.includes(val);
}

function validateArray(arr, name, errors, mapItem) {
  if (!Array.isArray(arr)) {
    errors.push(`Campo "${name}" deve ser uma lista.`);
    return [];
  }
  if (arr.length > MAX_ROWS) {
    errors.push(`Campo "${name}" excede o limite de ${MAX_ROWS} registros.`);
    return [];
  }
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${name}[${i}] inválido.`);
      continue;
    }
    const mapped = mapItem(item, `${name}[${i}]`, errors);
    if (mapped) {
      out.push(mapped);
    }
  }
  return out;
}

/**
 * Valida e reconstrói um objeto de estado importado usando whitelist estrita de campos.
 */
export function validateImport(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Arquivo JSON deve ser um objeto.'], state: null };
  }

  // Tetos
  const tetos = { ...DEFAULT_TETOS };
  if (obj.tetos !== undefined) {
    if (!obj.tetos || typeof obj.tetos !== 'object' || Array.isArray(obj.tetos)) {
      errors.push('Campo "tetos" inválido.');
    } else {
      for (const cat of CATEGORIAS) {
        if (Object.prototype.hasOwnProperty.call(obj.tetos, cat)) {
          const v = obj.tetos[cat];
          if (!isNonNegNumber(v)) {
            errors.push(`Teto inválido para "${cat}".`);
          } else {
            tetos[cat] = v;
          }
        }
      }
    }
  }

  const LEGACY_RECEITA_CAT = {
    'Salário': 'Salário - CLT - Líquido',
    'Salario': 'Salário - CLT - Líquido',
    'Salario - PLR': 'Salário - PLR',
    'Salário - 13º 1': '13º Salário - 1ª Parcela (Líquido)',
    'Salário - 13º 2': '13º Salário - 2ª Parcela (Líquido)',
    'Salário - Férias': 'Férias (Líquido)',
    'VA e VR': CATEGORIA_VA_VR,
    'VA/VR': CATEGORIA_VA_VR,
    'VR ou VA': CATEGORIA_VA_VR
  };

  const receitas = validateArray(obj.receitas, 'receitas', errors, (r, ctx, errs) => {
    if (!inEnum(r.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    if (!isValidISODate(r.data)) { errs.push(`${ctx}.data inválida`); return null; }
    const desc = cleanStr(r.descricao);
    if (!desc) { errs.push(`${ctx}.descricao obrigatória`); return null; }
    const rawCat = cleanStr(r.categoria);
    const categoria = LEGACY_RECEITA_CAT[rawCat] || rawCat;
    if (!inEnum(categoria, CATEGORIAS_RECEITA)) { errs.push(`${ctx}.categoria inválida`); return null; }
    if (!isNonNegNumber(r.valor)) { errs.push(`${ctx}.valor inválido`); return null; }
    if (!inEnum(r.status, STATUS_RECEITA)) { errs.push(`${ctx}.status inválido`); return null; }
    const parts = parseISODateParts(r.data);
    const mesRef = r.mesRef !== undefined ? r.mesRef : parts.mes;
    const anoRef = r.anoRef !== undefined ? r.anoRef : parts.ano;
    if (!isIntInRange(mesRef, 1, 12)) { errs.push(`${ctx}.mesRef inválido`); return null; }
    if (!isIntInRange(anoRef, 1900, 2100)) { errs.push(`${ctx}.anoRef inválido`); return null; }
    if (r.fimVigencia !== undefined && r.fimVigencia !== '' && !isValidYM(r.fimVigencia)) {
      errs.push(`${ctx}.fimVigencia inválido`);
      return null;
    }
    const item = {
      id: cleanStr(r.id) || generateId('rec'),
      responsavel: r.responsavel,
      data: r.data.trim(),
      descricao: desc,
      categoria,
      valor: r.valor,
      status: r.status,
      mesRef,
      anoRef
    };
    if (isValidYM(r.fimVigencia)) {
      item.fimVigencia = r.fimVigencia.trim();
    }
    const validMonths = sanitizeYMList(r.mesesRecebidos);
    if (validMonths.length > 0) {
      item.mesesRecebidos = validMonths;
    }
    return item;
  });

  const despesas = validateArray(obj.despesas, 'despesas', errors, (d, ctx, errs) => {
    if (!inEnum(d.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    if (!isValidISODate(d.data)) { errs.push(`${ctx}.data inválida`); return null; }
    const desc = cleanStr(d.descricao);
    if (!desc) { errs.push(`${ctx}.descricao obrigatória`); return null; }
    if (!inEnum(d.categoria, CATEGORIAS)) { errs.push(`${ctx}.categoria inválida`); return null; }
    if (!inEnum(d.formaPagamento, FORMAS_PAGAMENTO)) { errs.push(`${ctx}.formaPagamento inválida`); return null; }
    if (!isNonNegNumber(d.valor)) { errs.push(`${ctx}.valor inválido`); return null; }
    if (!inEnum(d.status, STATUS_DESPESA)) { errs.push(`${ctx}.status inválido`); return null; }
    const parts = parseISODateParts(d.data);
    const mesRef = d.mesRef !== undefined ? d.mesRef : parts.mes;
    const anoRef = d.anoRef !== undefined ? d.anoRef : parts.ano;
    if (!isIntInRange(mesRef, 1, 12)) { errs.push(`${ctx}.mesRef inválido`); return null; }
    if (!isIntInRange(anoRef, 1900, 2100)) { errs.push(`${ctx}.anoRef inválido`); return null; }
    if (d.recorrente !== undefined && typeof d.recorrente !== 'boolean') {
      errs.push(`${ctx}.recorrente inválido`);
      return null;
    }
    if (d.fimVigencia !== undefined && d.fimVigencia !== '' && !isValidYM(d.fimVigencia)) {
      errs.push(`${ctx}.fimVigencia inválido`);
      return null;
    }
    const item = {
      id: cleanStr(d.id) || generateId('desp'),
      responsavel: d.responsavel,
      data: d.data.trim(),
      descricao: desc,
      categoria: d.categoria,
      formaPagamento: d.formaPagamento,
      valor: d.valor,
      status: d.status,
      mesRef,
      anoRef
    };
    const assId = cleanStr(d.assinaturaId);
    if (assId) item.assinaturaId = assId;
    if (d.recorrente === true) {
      item.recorrente = true;
      if (isValidYM(d.fimVigencia)) {
        item.fimVigencia = d.fimVigencia.trim();
      }
      const validPagos = sanitizeYMList(d.mesesPagos);
      if (validPagos.length > 0) {
        item.mesesPagos = validPagos;
      }
    }
    return item;
  });

  const cartoes = validateArray(obj.cartoes, 'cartoes', errors, (c, ctx, errs) => {
    const nome = cleanStr(c.nome);
    if (!nome) { errs.push(`${ctx}.nome obrigatório`); return null; }
    if (!isNonNegNumber(c.limite)) { errs.push(`${ctx}.limite inválido`); return null; }
    if (!isIntInRange(c.diaFechamento, 1, 31)) { errs.push(`${ctx}.diaFechamento inválido`); return null; }
    if (!isIntInRange(c.diaVencimento, 1, 31)) { errs.push(`${ctx}.diaVencimento inválido`); return null; }
    if (!inEnum(c.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    return {
      id: cleanStr(c.id) || generateId('card'),
      nome,
      limite: c.limite,
      diaFechamento: c.diaFechamento,
      diaVencimento: c.diaVencimento,
      responsavel: c.responsavel
    };
  });

  const cartaoIds = new Set(cartoes.map((c) => c.id));

  const lancamentos = validateArray(obj.lancamentos, 'lancamentos', errors, (l, ctx, errs) => {
    if (!isValidISODate(l.data)) { errs.push(`${ctx}.data inválida`); return null; }
    const desc = cleanStr(l.descricao);
    if (!desc) { errs.push(`${ctx}.descricao obrigatória`); return null; }
    const cartaoId = cleanStr(l.cartaoId);
    if (!cartaoId || !cartaoIds.has(cartaoId)) { errs.push(`${ctx}.cartaoId inválido ou inexistente`); return null; }
    if (!inEnum(l.categoria, CATEGORIAS)) { errs.push(`${ctx}.categoria inválida`); return null; }
    if (!isIntInRange(l.totalParcelas, 1, 120)) { errs.push(`${ctx}.totalParcelas inválido`); return null; }
    if (!isIntInRange(l.parcelaAtual, 1, l.totalParcelas)) { errs.push(`${ctx}.parcelaAtual inválido`); return null; }
    if (!isNonNegNumber(l.valorParcela)) { errs.push(`${ctx}.valorParcela inválido`); return null; }
    if (!inEnum(l.status, STATUS_LANCAMENTO)) { errs.push(`${ctx}.status inválido`); return null; }
    if (!inEnum(l.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    const item = {
      id: cleanStr(l.id) || generateId('lanc'),
      data: l.data.trim(),
      descricao: desc,
      cartaoId,
      categoria: l.categoria,
      parcelaAtual: l.parcelaAtual,
      totalParcelas: l.totalParcelas,
      valorParcela: l.valorParcela,
      status: l.status,
      responsavel: l.responsavel
    };
    const assId = cleanStr(l.assinaturaId);
    if (assId) item.assinaturaId = assId;
    return item;
  });

  const dividas = validateArray(obj.dividas, 'dividas', errors, (d, ctx, errs) => {
    const credor = cleanStr(d.credor);
    const tipo = cleanStr(d.tipo);
    if (!credor) { errs.push(`${ctx}.credor obrigatório`); return null; }
    if (!tipo) { errs.push(`${ctx}.tipo obrigatório`); return null; }
    if (!isNonNegNumber(d.valorOriginal)) { errs.push(`${ctx}.valorOriginal inválido`); return null; }
    if (!isNonNegNumber(d.taxaJuros)) { errs.push(`${ctx}.taxaJuros inválida`); return null; }
    if (!isNonNegNumber(d.valorParcela)) { errs.push(`${ctx}.valorParcela inválido`); return null; }
    if (!isIntInRange(d.parcelasTotais, 1, 600)) { errs.push(`${ctx}.parcelasTotais inválido`); return null; }
    if (!isIntInRange(d.parcelasPagas, 0, d.parcelasTotais)) { errs.push(`${ctx}.parcelasPagas inválido`); return null; }
    if (!inEnum(d.status, STATUS_DIVIDA)) { errs.push(`${ctx}.status inválido`); return null; }
    if (!inEnum(d.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    if (d.dataInicio !== undefined && d.dataInicio !== '' && !isValidISODate(d.dataInicio)) {
      errs.push(`${ctx}.dataInicio inválida`);
      return null;
    }
    const item = {
      id: cleanStr(d.id) || generateId('div'),
      credor,
      tipo,
      valorOriginal: d.valorOriginal,
      taxaJuros: d.taxaJuros,
      valorParcela: d.valorParcela,
      parcelasTotais: d.parcelasTotais,
      parcelasPagas: d.parcelasPagas,
      status: d.status,
      responsavel: d.responsavel
    };
    if (isValidISODate(d.dataInicio)) {
      item.dataInicio = d.dataInicio.trim();
    }
    return item;
  });

  const investimentos = validateArray(obj.investimentos, 'investimentos', errors, (inv, ctx, errs) => {
    const ativo = cleanStr(inv.ativo);
    const instituicao = cleanStr(inv.instituicao);
    const objetivo = cleanStr(inv.objetivo);
    if (!ativo) { errs.push(`${ctx}.ativo obrigatório`); return null; }
    if (!inEnum(inv.classe, CLASSES_ATIVO)) { errs.push(`${ctx}.classe inválida`); return null; }
    if (!instituicao) { errs.push(`${ctx}.instituicao obrigatória`); return null; }
    if (!isNonNegNumber(inv.totalAportado)) { errs.push(`${ctx}.totalAportado inválido`); return null; }
    if (!isNonNegNumber(inv.saldoAtual)) { errs.push(`${ctx}.saldoAtual inválido`); return null; }
    if (!inEnum(inv.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    return {
      id: cleanStr(inv.id) || generateId('inv'),
      ativo,
      classe: inv.classe,
      instituicao,
      totalAportado: inv.totalAportado,
      saldoAtual: inv.saldoAtual,
      objetivo,
      responsavel: inv.responsavel
    };
  });

  const provisoes = validateArray(obj.provisoes, 'provisoes', errors, (p, ctx, errs) => {
    const descricao = cleanStr(p.descricao);
    if (!descricao) { errs.push(`${ctx}.descricao obrigatória`); return null; }
    if (!isIntInRange(p.mesPrevisto, 1, 12)) { errs.push(`${ctx}.mesPrevisto inválido`); return null; }
    if (!isNonNegNumber(p.valorAnual)) { errs.push(`${ctx}.valorAnual inválido`); return null; }
    if (!isNonNegNumber(p.valorReservado)) { errs.push(`${ctx}.valorReservado inválido`); return null; }
    if (!inEnum(p.status, STATUS_PROVISAO)) { errs.push(`${ctx}.status inválido`); return null; }
    if (!inEnum(p.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    return {
      id: cleanStr(p.id) || generateId('prov'),
      descricao,
      mesPrevisto: p.mesPrevisto,
      valorAnual: p.valorAnual,
      valorReservado: p.valorReservado,
      status: p.status,
      responsavel: p.responsavel
    };
  });

  const LEGACY_ASSINATURA_CAT = {
    'Lazer & Streaming': 'Lazer & Estilo de Vida',
    'Produtividade': 'Outros'
  };
  const LEGACY_ASSINATURA_PAG = {
    'Débito Automático': 'Débito',
    'Cartão': 'Cartão de Crédito'
  };

  const assinaturas = validateArray(obj.assinaturas, 'assinaturas', errors, (a, ctx, errs) => {
    const servico = cleanStr(a.servico);
    const rawCat = cleanStr(a.categoria);
    const rawPag = cleanStr(a.formaPagamento);
    const categoria = LEGACY_ASSINATURA_CAT[rawCat] || rawCat;
    const formaPagamento = LEGACY_ASSINATURA_PAG[rawPag] || rawPag;
    if (!servico) { errs.push(`${ctx}.servico obrigatório`); return null; }
    if (!inEnum(categoria, CATEGORIAS)) { errs.push(`${ctx}.categoria inválida`); return null; }
    if (!inEnum(a.periodicidade, PERIODICIDADES_ASSINATURA)) { errs.push(`${ctx}.periodicidade inválida`); return null; }
    if (!isNonNegNumber(a.valor)) { errs.push(`${ctx}.valor inválido`); return null; }
    if (!inEnum(formaPagamento, FORMAS_PAGAMENTO)) { errs.push(`${ctx}.formaPagamento inválida`); return null; }
    if (!isIntInRange(a.diaCobranca, 1, 31)) { errs.push(`${ctx}.diaCobranca inválido`); return null; }
    if (!inEnum(a.status, STATUS_ASSINATURA)) { errs.push(`${ctx}.status inválido`); return null; }
    if (!inEnum(a.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    return {
      id: cleanStr(a.id) || generateId('ass'),
      servico,
      categoria,
      periodicidade: a.periodicidade,
      valor: a.valor,
      formaPagamento,
      diaCobranca: a.diaCobranca,
      status: a.status,
      responsavel: a.responsavel
    };
  });

  const metas = validateArray(obj.metas, 'metas', errors, (m, ctx, errs) => {
    const objetivo = cleanStr(m.objetivo);
    if (!objetivo) { errs.push(`${ctx}.objetivo obrigatório`); return null; }
    if (!isValidYM(m.prazo)) { errs.push(`${ctx}.prazo inválido`); return null; }
    if (!isNonNegNumber(m.valorAlvo)) { errs.push(`${ctx}.valorAlvo inválido`); return null; }
    if (!isNonNegNumber(m.valorGuardado)) { errs.push(`${ctx}.valorGuardado inválido`); return null; }
    if (!inEnum(m.responsavel, RESPONSAVEIS)) { errs.push(`${ctx}.responsavel inválido`); return null; }
    return {
      id: cleanStr(m.id) || generateId('meta'),
      objetivo,
      prazo: m.prazo.trim(),
      valorAlvo: m.valorAlvo,
      valorGuardado: m.valorGuardado,
      responsavel: m.responsavel
    };
  });

  const patrimonio = validateArray(obj.patrimonio, 'patrimonio', errors, (p, ctx, errs) => {
    if (!isValidYM(p.periodo)) { errs.push(`${ctx}.periodo inválido`); return null; }
    if (!isNonNegNumber(p.investido)) { errs.push(`${ctx}.investido inválido`); return null; }
    if (!isNonNegNumber(p.dividas)) { errs.push(`${ctx}.dividas inválido`); return null; }
    return {
      id: cleanStr(p.id) || generateId('pat'),
      periodo: p.periodo.trim(),
      investido: p.investido,
      dividas: p.dividas,
      observacao: cleanStr(p.observacao, '')
    };
  });

  if (errors.length > 0) {
    return { ok: false, errors, state: null };
  }

  return {
    ok: true,
    errors: [],
    state: {
      version: 1,
      tetos,
      receitas,
      despesas,
      cartoes,
      lancamentos,
      dividas,
      investimentos,
      provisoes,
      assinaturas,
      metas,
      patrimonio
    }
  };
}

/**
 * Carrega o estado salvo no storage ou retorna o estado padrão caso ausente/corrompido.
 */
export function loadState(
  storage = getDefaultStorage(),
  fallbackFactory = createEmptyState,
  dataKey = DATA_KEY
) {
  if (!storage) {
    return fallbackFactory();
  }
  try {
    const raw = storage.getItem(dataKey);
    if (!raw) {
      return fallbackFactory();
    }
    const parsed = JSON.parse(raw);
    const result = validateImport(parsed);
    if (!result.ok) {
      return fallbackFactory();
    }
    return result.state;
  } catch {
    return fallbackFactory();
  }
}

/**
 * Persiste o estado no storage.
 */
export function saveState(state, storage = getDefaultStorage(), dataKey = DATA_KEY) {
  if (!storage) return false;
  try {
    storage.setItem(dataKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Carrega os filtros globais persistidos.
 */
export function loadFilters(storage = getDefaultStorage(), filtersKey = FILTERS_KEY) {
  if (!storage) {
    return { ...DEFAULT_FILTERS };
  }
  try {
    const raw = storage.getItem(filtersKey);
    if (!raw) return { ...DEFAULT_FILTERS };
    const parsed = JSON.parse(raw);
    const mes = isIntInRange(parsed?.mes, 1, 12) ? parsed.mes : DEFAULT_FILTERS.mes;
    const ano = isIntInRange(Number(parsed?.ano), 1900, 2100)
      ? Number(parsed.ano)
      : DEFAULT_FILTERS.ano;
    const visao =
      parsed?.visao === 'Todos' || RESPONSAVEIS.includes(parsed?.visao)
        ? parsed.visao
        : DEFAULT_FILTERS.visao;
    return { mes, ano, visao };
  } catch {
    return { ...DEFAULT_FILTERS };
  }
}

/**
 * Salva os filtros globais no storage.
 */
export function saveFilters(filters, storage = getDefaultStorage(), filtersKey = FILTERS_KEY) {
  if (!storage) return false;
  try {
    storage.setItem(filtersKey, JSON.stringify(filters));
    return true;
  } catch {
    return false;
  }
}
