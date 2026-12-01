const MESES_NOMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const MESES_CURTOS = [
  'jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.',
  'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'
];

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

/**
 * Formata um número em Real brasileiro: "R$ 1.234,56" ou "-R$ 6.310,30".
 */
export function formatBRL(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const normalized = Object.is(value, -0) || Math.abs(value) < 0.0000001 ? 0 : value;
  return brlFormatter.format(normalized).replace(/[\u00A0\u202F]/g, ' ');
}

/**
 * Formata uma fração decimal como percentual em PT-BR (ex.: 0.576 -> "57,6%").
 */
export function formatPct(fraction, decimals = 1) {
  if (fraction === null || fraction === undefined || typeof fraction !== 'number' || !Number.isFinite(fraction)) {
    return '—';
  }
  const pct = fraction * 100;
  const normalized = Math.abs(pct) < 1e-9 ? 0 : pct;
  return `${normalized.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}%`;
}

/**
 * Formata uma data ISO YYYY-MM-DD para DD/MM/AAAA sem conversão de fuso horário.
 */
export function formatDate(isoDate) {
  if (typeof isoDate !== 'string') {
    return '—';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return '—';
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Retorna o nome completo do mês (1..12).
 */
export function monthName(mes) {
  const idx = Number(mes) - 1;
  return MESES_NOMES[idx] || '—';
}

/**
 * Formata YYYY-MM como "dez./2024".
 */
export function formatMesAno(ym) {
  if (typeof ym !== 'string') {
    return '—';
  }
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) {
    return '—';
  }
  const monthIdx = Number(match[2]) - 1;
  const abbr = MESES_CURTOS[monthIdx];
  if (!abbr) {
    return '—';
  }
  return `${abbr}/${match[1]}`;
}

/**
 * Retorna a data atual local no formato YYYY-MM-DD.
 */
export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formata ano e mês (1..12) para YYYY-MM.
 */
export function formatYM(ano, mes) {
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

/**
 * Extrai ano e mês de uma string YYYY-MM.
 */
export function parseYMParts(ym) {
  if (typeof ym !== 'string') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) {
    return null;
  }
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  if (mes < 1 || mes > 12) {
    return null;
  }
  return { ano, mes };
}

/**
 * Retorna a data padrão ISO para novos lançamentos respeitando o mês/ano filtrados.
 * Se o filtro coincidir com o mês/ano atual, retorna todayISO(today).
 */
export function defaultDateForFilters(filters, today = new Date()) {
  const curMes = today.getMonth() + 1;
  const curAno = today.getFullYear();
  const targetMes = Number(filters?.mes);
  const targetAno = Number(filters?.ano);
  if (
    !Number.isInteger(targetMes) ||
    targetMes < 1 ||
    targetMes > 12 ||
    !Number.isInteger(targetAno) ||
    targetAno < 1900 ||
    targetAno > 2100 ||
    (targetMes === curMes && targetAno === curAno)
  ) {
    return todayISO(today);
  }
  const maxDay = new Date(Date.UTC(targetAno, targetMes, 0)).getUTCDate();
  const safeDay = Math.min(today.getDate(), maxDay);
  return `${targetAno}-${String(targetMes).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

/**
 * Extrai ano e mês de uma data ISO YYYY-MM-DD.
 */
export function parseISODateParts(isoDate) {
  if (typeof isoDate !== 'string') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return null;
  }
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return null;
  }
  const check = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    check.getUTCFullYear() !== ano ||
    check.getUTCMonth() !== mes - 1 ||
    check.getUTCDate() !== dia
  ) {
    return null;
  }
  return { ano, mes, dia };
}
