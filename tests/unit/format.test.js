import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBRL,
  formatPct,
  formatDate,
  formatMesAno,
  monthName,
  todayISO,
  parseISODateParts,
  formatYM,
  parseYMParts,
  defaultDateForFilters
} from '../../client/app/format.js';

describe('format.js', () => {
  it('formata valores em Real brasileiro (BRL) e trata inválidos', () => {
    assert.equal(formatBRL(1234.56), 'R$ 1.234,56');
    assert.equal(formatBRL(-6310.3), '-R$ 6.310,30');
    assert.equal(formatBRL(0), 'R$ 0,00');
    assert.equal(formatBRL(-0), 'R$ 0,00');
    assert.equal(formatBRL(Number.NaN), '—');
    assert.equal(formatBRL(undefined), '—');
  });

  it('formata percentuais com casas decimais configuráveis e trata inválidos', () => {
    assert.equal(formatPct(0.576, 1), '57,6%');
    assert.equal(formatPct(0.0085, 2), '0,85%');
    assert.equal(formatPct(null), '—');
    assert.equal(formatPct(undefined), '—');
    assert.equal(formatPct(Number.NaN), '—');
  });

  it('formata datas ISO sem erro de fuso horário e trata inválidas', () => {
    assert.equal(formatDate('2024-05-05'), '05/05/2024');
    assert.equal(formatDate('2024-12-01'), '01/12/2024');
    assert.equal(formatDate('invalido'), '—');
    assert.equal(formatDate(null), '—');
  });

  it('formata mês/ano, nome do mês, todayISO e parseISODateParts', () => {
    assert.equal(formatMesAno('2024-12'), 'dez./2024');
    assert.equal(formatMesAno('2025-07'), 'jul./2025');
    assert.equal(formatMesAno('2024-13'), '—');
    assert.equal(formatMesAno('invalido'), '—');
    assert.equal(formatMesAno(null), '—');

    assert.equal(monthName(5), 'Maio');
    assert.equal(monthName(12), 'Dezembro');
    assert.equal(monthName(0), '—');
    assert.equal(monthName(13), '—');

    assert.equal(todayISO(new Date(2026, 10, 29)), '2026-11-29');

    assert.deepEqual(parseISODateParts('2026-11-29'), { ano: 2026, mes: 11, dia: 29 });
    assert.deepEqual(parseISODateParts('2024-02-29'), { ano: 2024, mes: 2, dia: 29 });
    assert.equal(parseISODateParts('2025-02-29'), null);
    assert.equal(parseISODateParts('2026-02-31'), null);
    assert.equal(parseISODateParts('2026-04-31'), null);
    assert.equal(parseISODateParts('2026-13-01'), null);
    assert.equal(parseISODateParts('2026-00-10'), null);
    assert.equal(parseISODateParts('2026-05-32'), null);
    assert.equal(parseISODateParts('invalido'), null);
    assert.equal(parseISODateParts(123), null);

    assert.equal(formatYM(2026, 2), '2026-02');
    assert.deepEqual(parseYMParts('2026-12'), { ano: 2026, mes: 12 });
    assert.equal(parseYMParts('2026-13'), null);
    assert.equal(parseYMParts(null), null);

    const refDay31 = new Date(2026, 11, 31);
    assert.equal(defaultDateForFilters({ mes: 12, ano: 2026 }, refDay31), '2026-12-31');
    assert.equal(defaultDateForFilters({ mes: 2, ano: 2027 }, refDay31), '2027-02-28');
    assert.equal(defaultDateForFilters({ mes: 2, ano: 2024 }, refDay31), '2024-02-29');
    assert.equal(defaultDateForFilters(null, refDay31), '2026-12-31');
  });
});
