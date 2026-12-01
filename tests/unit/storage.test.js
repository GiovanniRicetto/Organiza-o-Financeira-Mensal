import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState, DEFAULT_TETOS, CATEGORIA_VA_VR, FORMA_PAGAMENTO_VA_VR } from '../../client/app/schema.js';
import { createSeed } from '../../client/app/seed.js';
import {
  DATA_KEY,
  DEFAULT_FILTERS,
  loadState,
  saveState,
  loadFilters,
  saveFilters,
  validateImport
} from '../../client/app/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

describe('storage.js', () => {
  it('seed inicial contém exatamente as quantidades esperadas', () => {
    const seed = createSeed();
    assert.equal(seed.receitas.length, 5);
    assert.equal(seed.despesas.length, 13);
    assert.equal(seed.cartoes.length, 3);
    assert.equal(seed.lancamentos.length, 9);
    assert.equal(seed.dividas.length, 4);
    assert.equal(seed.investimentos.length, 6);
    assert.equal(seed.provisoes.length, 5);
    assert.equal(seed.assinaturas.length, 5);
    assert.equal(seed.metas.length, 5);
    assert.equal(seed.patrimonio.length, 4);
  });

  it('createEmptyState inicia vazio com tetos padrão e loadState usa estado vazio por padrão ou createSeed quando informado', () => {
    const empty = createEmptyState();
    assert.deepEqual(empty.tetos, DEFAULT_TETOS);
    assert.equal(empty.receitas.length, 0);
    assert.equal(empty.despesas.length, 0);
    assert.equal(empty.cartoes.length, 0);
    assert.equal(empty.lancamentos.length, 0);
    assert.equal(empty.dividas.length, 0);
    assert.equal(empty.investimentos.length, 0);
    assert.equal(empty.provisoes.length, 0);
    assert.equal(empty.assinaturas.length, 0);
    assert.equal(empty.metas.length, 0);
    assert.equal(empty.patrimonio.length, 0);

    const storage = createMemoryStorage();
    const defaultEmpty = loadState(storage);
    assert.equal(defaultEmpty.receitas.length, 0);

    const seed = createSeed();
    seed.receitas[0].valor = 7000;
    saveState(seed, storage);
    const loaded = loadState(storage);
    assert.equal(loaded.receitas[0].valor, 7000);

    storage.setItem(DATA_KEY, '{json_corrompido');
    const fallbackProd = loadState(storage);
    assert.equal(fallbackProd.receitas.length, 0);

    const fallbackTest = loadState(storage, createSeed);
    assert.equal(fallbackTest.receitas[0].valor, 6500);
  });

  it('loadFilters e saveFilters persistem filtros em chaves separadas e tratam valores inválidos', () => {
    const storage = createMemoryStorage();
    assert.ok(DEFAULT_FILTERS.mes >= 1 && DEFAULT_FILTERS.mes <= 12);
    assert.equal(DEFAULT_FILTERS.mes, new Date().getMonth() + 1);
    assert.deepEqual(loadFilters(storage), DEFAULT_FILTERS);

    saveFilters({ mes: 5, ano: 2024, visao: 'Ana' }, storage, 'ofm:test:filters');
    assert.deepEqual(loadFilters(storage, 'ofm:test:filters'), { mes: 5, ano: 2024, visao: 'Ana' });
    assert.deepEqual(loadFilters(storage), DEFAULT_FILTERS);

    storage.setItem('ofm:filters', JSON.stringify({ mes: 99, ano: 'abc', visao: 'Invalido' }));
    assert.deepEqual(loadFilters(storage), DEFAULT_FILTERS);

    storage.setItem('ofm:filters', '{invalido');
    assert.deepEqual(loadFilters(storage), DEFAULT_FILTERS);
  });

  it('validateImport rejeita entradas inválidas em todas as tabelas, gera ids ausentes e bloqueia prototype pollution', () => {
    assert.equal(validateImport(null).ok, false);
    assert.equal(validateImport([]).ok, false);

    const badTetos = createEmptyState();
    badTetos.tetos.Moradia = -10;
    assert.equal(validateImport(badTetos).ok, false);

    const badCartao = createSeed();
    badCartao.cartoes[0].diaVencimento = 40;
    assert.equal(validateImport(badCartao).ok, false);

    const badLancamento = createSeed();
    badLancamento.lancamentos[0].parcelaAtual = 99;
    assert.equal(validateImport(badLancamento).ok, false);

    const orphanLancamento = createSeed();
    orphanLancamento.lancamentos[0].cartaoId = 'card-inexistente';
    assert.equal(validateImport(orphanLancamento).ok, false);

    const badDivida = createSeed();
    badDivida.dividas[0].parcelasPagas = 999;
    assert.equal(validateImport(badDivida).ok, false);

    const badInvest = createSeed();
    badInvest.investimentos[0].classe = 'Inexistente';
    assert.equal(validateImport(badInvest).ok, false);

    const badProv = createSeed();
    badProv.provisoes[0].mesPrevisto = 13;
    assert.equal(validateImport(badProv).ok, false);

    const badAssinatura = createSeed();
    badAssinatura.assinaturas[0].periodicidade = 'Semanal';
    assert.equal(validateImport(badAssinatura).ok, false);

    const badMeta = createSeed();
    badMeta.metas[0].prazo = '2025-99';
    assert.equal(validateImport(badMeta).ok, false);

    const badPat = createSeed();
    badPat.patrimonio[0].periodo = 'invalido';
    assert.equal(validateImport(badPat).ok, false);

    const dirty = JSON.parse(
      `{"tetos":{"Moradia":2800},"receitas":[{"responsavel":"Ana","data":"2024-05-05","descricao":"${'A'.repeat(250)}","categoria":"Salário","valor":100,"status":"Recebido","extra":"remover"}],"despesas":[],"cartoes":[],"lancamentos":[],"dividas":[],"investimentos":[],"provisoes":[],"assinaturas":[],"metas":[],"patrimonio":[],"__proto__":{"polluted":true}}`
    );

    const res = validateImport(dirty);
    assert.equal(res.ok, true);
    assert.equal(({}).polluted, undefined);
    assert.equal(res.state.receitas[0].extra, undefined);
    assert.equal(res.state.receitas[0].descricao.length, 200);
    assert.ok(res.state.receitas[0].id.startsWith('rec-'));

    // Categorias novas (CLT/PJ, 13º, Férias, VR/VA) + migração de legado + vigência e despesa fixa
    const novasCats = createEmptyState();
    novasCats.receitas.push(
      { responsavel: 'Ana', data: '2026-03-10', descricao: 'PLR', categoria: 'Salario - PLR', valor: 4000, status: 'Recebido', mesesRecebidos: ['2026-04'] },
      { responsavel: 'Ana', data: '2026-11-30', descricao: '13o Parcela 1', categoria: 'Salário - 13º 1', valor: 3000, status: 'Recebido' },
      { responsavel: 'Ana', data: '2026-12-20', descricao: '13o Parcela 2', categoria: 'Salário - 13º 2', valor: 3000, status: 'Pendente' },
      { responsavel: 'Giovanni', data: '2026-07-01', descricao: 'Férias', categoria: 'Salário - Férias', valor: 4500, status: 'Recebido' },
      { responsavel: 'Giovanni', data: '2026-05-01', descricao: 'Benefício', categoria: 'VA e VR', valor: 1100, status: 'Recebido', fimVigencia: '2026-11' },
      { responsavel: 'Ana', data: '2026-05-05', descricao: 'Salário antigo', categoria: 'Salário', valor: 5000, status: 'Recebido' },
      { responsavel: 'Giovanni', data: '2026-05-05', descricao: 'PJ', categoria: 'Salário - PJ - Líquido', valor: 8000, status: 'Recebido' }
    );
    novasCats.despesas.push(
      { responsavel: 'Ana', data: '2026-05-10', descricao: 'Tabacaria', categoria: 'Lazer & Estilo de Vida', formaPagamento: FORMA_PAGAMENTO_VA_VR, valor: 120, status: 'Pago' },
      { responsavel: 'Conjunto', data: '2026-05-02', descricao: 'Aluguel', categoria: 'Moradia', formaPagamento: 'Dinheiro', valor: 2000, status: 'Pago', recorrente: true, mesesPagos: ['2026-06'], fimVigencia: '2026-12' }
    );
    const resNovas = validateImport(novasCats);
    assert.equal(resNovas.ok, true);
    assert.equal(resNovas.state.receitas[0].categoria, 'Salário - PLR');
    assert.deepEqual(resNovas.state.receitas[0].mesesRecebidos, ['2026-04']);
    assert.equal(resNovas.state.receitas[1].categoria, '13º Salário - 1ª Parcela (Líquido)');
    assert.equal(resNovas.state.receitas[2].categoria, '13º Salário - 2ª Parcela (Líquido)');
    assert.equal(resNovas.state.receitas[3].categoria, 'Férias (Líquido)');
    assert.equal(resNovas.state.receitas[4].categoria, CATEGORIA_VA_VR);
    assert.equal(resNovas.state.receitas[4].fimVigencia, '2026-11');
    assert.equal(resNovas.state.receitas[5].categoria, 'Salário - CLT - Líquido');
    assert.equal(resNovas.state.receitas[6].categoria, 'Salário - PJ - Líquido');
    assert.equal(resNovas.state.despesas[0].formaPagamento, FORMA_PAGAMENTO_VA_VR);
    assert.equal(resNovas.state.despesas[1].recorrente, true);
    assert.deepEqual(resNovas.state.despesas[1].mesesPagos, ['2026-06']);
    assert.equal(resNovas.state.despesas[1].fimVigencia, '2026-12');

    const badVigencia = createEmptyState();
    badVigencia.receitas.push({
      responsavel: 'Ana', data: '2026-05-05', descricao: 'Sal', categoria: 'Salário - CLT - Líquido',
      valor: 1000, status: 'Recebido', fimVigencia: '2026-99'
    });
    assert.equal(validateImport(badVigencia).ok, false);
  });
});
