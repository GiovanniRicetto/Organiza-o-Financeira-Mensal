import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../../client/app/schema.js';
import { createSeed } from '../../client/app/seed.js';
import {
  resumoDividas,
  dividaCalc,
  dividasPorResponsavel,
  resumoCartoes,
  lancamentoCalc,
  faturaPorResponsavel,
  gastosPorCategoria,
  kpis,
  totaisAba2,
  comparativoPorPessoa,
  investimentosCalc,
  investimentosPorResponsavel,
  resumoProvisoes,
  resumoAssinaturas,
  planejamentoPorResponsavel,
  resumoMetas,
  metaCalc,
  evolucaoPatrimonial,
  progressLevel,
  avancarMesParcelas,
  registrarSnapshot,
  projetarDespesasCredito,
  projetarDespesasCreditoAno,
  getAvailableYears,
  sortByDateDesc,
  matchBuscaEStatus
} from '../../client/app/calc.js';

function assertMoney(actual, expected, msg = '') {
  assert.ok(
    Math.abs(actual - expected) <= 0.01,
    `${msg} esperado ${expected}, obtido ${actual}`
  );
}

const TODAY = new Date(2026, 10, 29);

describe('calc.js', () => {
  it('calcula dívidas ativas (saldo devedor VP, restantes, % quitado e totais)', () => {
    const seed = createSeed();
    const res = resumoDividas(seed, 'Todos');

    assertMoney(res.rows[0].saldoDevedor, 137000.88, 'Caixa');
    assertMoney(res.rows[1].saldoDevedor, 19308.76, 'Santander');
    assertMoney(res.rows[2].saldoDevedor, 5029.71, 'Itaú');
    assertMoney(res.rows[3].saldoDevedor, 640.00, 'Nubank');
    assertMoney(res.total.saldoDevedor, 161979.35, 'Total dívidas');

    assert.deepEqual(
      res.rows.map((r) => r.parcelasRestantes),
      [192, 26, 12, 2]
    );
    assert.ok(Math.abs(res.rows[0].pctQuitado - 0.2) < 0.001);
    assert.ok(Math.abs(res.rows[1].pctQuitado - 22 / 48) < 0.001);
    assert.ok(Math.abs(res.rows[2].pctQuitado - 24 / 36) < 0.001);
    assert.ok(Math.abs(res.rows[3].pctQuitado - 0.8) < 0.001);

    assertMoney(res.total.valorParcela, 3140.00, 'Total parcelas');
    assert.ok(Math.abs(res.total.pctQuitado - 102 / 334) < 0.001);
  });

  it('trata taxa zero vs taxa > 0 e exclui dívida Quitada da categoria', () => {
    const zeroRate = dividaCalc({
      valorParcela: 320,
      taxaJuros: 0,
      parcelasTotais: 10,
      parcelasPagas: 8,
      status: 'Em dia'
    });
    assertMoney(zeroRate.saldoDevedor, 640);

    const positiveRate = dividaCalc({
      valorParcela: 320,
      taxaJuros: 0.02,
      parcelasTotais: 10,
      parcelasPagas: 8,
      status: 'Em dia'
    });
    assert.ok(positiveRate.saldoDevedor < 640);

    const seed = createSeed();
    seed.dividas[3].status = 'Quitada';
    const cat = gastosPorCategoria(seed, { mes: 12, ano: 'todos', visao: 'Todos' });
    const rowDiv = cat.rows.find((r) => r.categoria === 'Dívidas / Financiamentos');
    assertMoney(rowDiv.totalGasto, 2820);
  });

  it('calcula cartões de crédito e fatura por responsável', () => {
    const seed = createSeed();
    const res = resumoCartoes(seed, 'Todos');

    const nubank = res.rows.find((c) => c.id === 'card-nubank');
    const itau = res.rows.find((c) => c.id === 'card-itau');
    const xp = res.rows.find((c) => c.id === 'card-xp');

    assertMoney(nubank.faturaAtual, 1839.80);
    assertMoney(nubank.comprometido, 4608.70);
    assertMoney(nubank.limiteDisponivel, 3391.30);
    assert.ok(Math.abs(nubank.pctComprometido - 0.576) < 0.001);

    assertMoney(itau.faturaAtual, 395.50);
    assertMoney(itau.comprometido, 2605.00);
    assertMoney(itau.limiteDisponivel, 3895.00);
    assert.ok(Math.abs(itau.pctComprometido - 0.401) < 0.001);

    assertMoney(xp.faturaAtual, 385.00);
    assertMoney(xp.limiteDisponivel, 10075.00);
    assert.ok(Math.abs(xp.pctComprometido - 0.1604) < 0.001);

    assertMoney(res.total.limite, 26500);
    assertMoney(res.total.faturaAtual, 2620.30);
    assertMoney(res.total.limiteDisponivel, 17361.30);
    assert.ok(Math.abs(res.total.pctComprometido - 0.345) < 0.001);

    const porResp = faturaPorResponsavel(seed);
    assertMoney(porResp.rows.find((r) => r.responsavel === 'Ana').faturaAtual, 434.90);
    assertMoney(porResp.rows.find((r) => r.responsavel === 'Giovanni').faturaAtual, 604.90);
    assertMoney(porResp.rows.find((r) => r.responsavel === 'Conjunto').faturaAtual, 1580.50);
  });

  it('calcula Resumo em Dezembro (Todos)', () => {
    const seed = createSeed();
    const filters = { mes: 12, ano: 'todos', visao: 'Todos' };
    const k = kpis(seed, filters);

    assertMoney(k.totalReceitas, 0);
    assertMoney(k.totalGastos, 4225.40);
    assertMoney(k.saldoLiquido, -4225.40);
    assertMoney(k.faturaCartoes, 535.40);
    assertMoney(k.saldoDevedorDividas, 161979.35);
    assertMoney(k.patrimonioInvestido, 92750.00);

    const cat = gastosPorCategoria(seed, filters);
    const byCat = Object.fromEntries(cat.rows.map((r) => [r.categoria, r]));
    assertMoney(byCat['Moradia'].totalGasto, 245.50);
    assertMoney(byCat['Alimentação'].totalGasto, 0);
    assertMoney(byCat['Transporte'].totalGasto, 0);
    assertMoney(byCat['Saúde & Cuidados'].totalGasto, 0);
    assertMoney(byCat['Lazer & Estilo de Vida'].totalGasto, 0);
    assertMoney(byCat['Educação'].totalGasto, 0);
    assertMoney(byCat['Eletrônicos'].totalGasto, 289.90);
    assertMoney(byCat['Dívidas / Financiamentos'].totalGasto, 3140.00);
    assertMoney(byCat['Provisões e Reservas'].totalGasto, 550.00);
    assertMoney(byCat['Outros'].totalGasto, 0);
    assertMoney(cat.total.teto, 10900.00);
  });

  it('calcula Resumo e totais da Aba 2 em Maio (todos e 2024) e ano vazio 2023', () => {
    const seed = createSeed();

    for (const ano of ['todos', 2024]) {
      const filters = { mes: 5, ano, visao: 'Todos' };
      const k = kpis(seed, filters);
      assertMoney(k.totalReceitas, 8130.00);
      assertMoney(k.totalGastos, 9875.30);
      assertMoney(k.saldoLiquido, -1745.30);

      const byCat = Object.fromEntries(
        gastosPorCategoria(seed, filters).rows.map((r) => [r.categoria, r.totalGasto])
      );
      assertMoney(byCat['Moradia'], 2670.50);
      assertMoney(byCat['Alimentação'], 1110.00);
      assertMoney(byCat['Transporte'], 430.00);
      assertMoney(byCat['Saúde & Cuidados'], 525.00);
      assertMoney(byCat['Educação'], 320.00);

      const aba2 = totaisAba2(seed, filters);
      assertMoney(aba2.totalReceitas, 8130.00);
      assertMoney(aba2.totalDespesas, 10875.30);
    }

    const k2023 = kpis(seed, { mes: 5, ano: 2023, visao: 'Todos' });
    assertMoney(k2023.totalReceitas, 0);
  });

  it('calcula comparativo por pessoa em Dezembro e filtro por visão Ana', () => {
    const seed = createSeed();
    const comp = comparativoPorPessoa(seed, { mes: 12, ano: 'todos', visao: 'Todos' });
    const byResp = Object.fromEntries(comp.rows.map((r) => [r.responsavel, r]));

    assertMoney(byResp.Ana.despesas, 1089.90);
    assertMoney(byResp.Giovanni.despesas, 1240.00);
    assertMoney(byResp.Conjunto.despesas, 1895.50);

    assertMoney(byResp.Ana.investimentos, 26070.00);
    assertMoney(byResp.Giovanni.investimentos, 25080.00);
    assertMoney(byResp.Conjunto.investimentos, 41600.00);

    assertMoney(byResp.Ana.dividas, 5669.71);
    assertMoney(byResp.Giovanni.dividas, 19308.76);
    assertMoney(byResp.Conjunto.dividas, 137000.88);

    const catAna = gastosPorCategoria(seed, { mes: 12, ano: 'todos', visao: 'Ana' });
    const anaByCat = Object.fromEntries(catAna.rows.map((r) => [r.categoria, r.totalGasto]));
    assertMoney(anaByCat['Dívidas / Financiamentos'], 800.00);
    assertMoney(anaByCat['Provisões e Reservas'], 0);
  });

  it('calcula investimentos, provisões e assinaturas', () => {
    const seed = createSeed();

    const inv = investimentosCalc(seed, 'Todos');
    assertMoney(inv.total.totalAportado, 84500.00);
    assertMoney(inv.total.saldoAtual, 92750.00);
    assertMoney(inv.total.rendimentoBruto, 8250.00);
    assert.ok(Math.abs(inv.total.rentabilidade - 8250 / 84500) < 0.001);

    const selic = inv.rows.find((r) => r.id === 'inv-1');
    assert.ok(Math.abs(selic.pctCarteira - 0.2356) < 0.001);
    assert.ok(Math.abs(selic.rentabilidade - 0.0925) < 0.001);

    const prov = resumoProvisoes(seed, 'Todos');
    assertMoney(prov.totais.anual, 9900.00);
    assertMoney(prov.totais.mensalTotal, 825.00);
    assertMoney(prov.totais.mensalAtiva, 550.00);
    assertMoney(prov.totais.reservado, 5250.00);

    const ass = resumoAssinaturas(seed, 'Todos');
    assertMoney(ass.totais.mensalAtivas, 249.60);
    assertMoney(ass.totais.anualAtivas, 2995.20);
  });

  it('calcula metas financeiras, evolução patrimonial e progressLevel', () => {
    const seed = createSeed();
    const metas = resumoMetas(seed, 'Todos', TODAY);

    assert.deepEqual(
      metas.rows.map((m) => m.status),
      ['Concluída', 'Concluída', 'Atrasada', 'Atrasada', 'Concluída']
    );

    assertMoney(metas.metasTotais.geral.valorAlvo, 108000);
    assertMoney(metas.metasTotais.geral.valorGuardado, 74270);
    assertMoney(metas.metasTotais.geral.faltaGuardar, 37000);
    assert.ok(Math.abs(metas.metasTotais.geral.progresso - 74270 / 108000) < 0.001);

    assertMoney(metas.metasTotais.ativas.valorAlvo, 58000);
    assertMoney(metas.metasTotais.ativas.valorGuardado, 21000);
    assertMoney(metas.metasTotais.ativas.faltaGuardar, 37000);
    assert.ok(Math.abs(metas.metasTotais.ativas.progresso - 21000 / 58000) < 0.001);

    const respMap = Object.fromEntries(metas.porResponsavel.rows.map((r) => [r.responsavel, r]));
    assertMoney(respMap.Ana.valorAlvo, 15000);
    assertMoney(respMap.Ana.valorGuardado, 16420);
    assert.ok(Math.abs(respMap.Ana.progresso - 16420 / 15000) < 0.001);
    assertMoney(respMap.Giovanni.valorAlvo, 40000);
    assertMoney(respMap.Giovanni.valorGuardado, 12000);
    assert.ok(Math.abs(respMap.Giovanni.progresso - 0.3) < 0.001);
    assertMoney(respMap.Conjunto.valorAlvo, 53000);
    assertMoney(respMap.Conjunto.valorGuardado, 45850);
    assert.ok(Math.abs(respMap.Conjunto.progresso - 45850 / 53000) < 0.001);

    const futura = metaCalc({ prazo: '2026-12', valorAlvo: 1000, valorGuardado: 200 }, TODAY);
    assert.equal(futura.status, 'Em Andamento');

    const evo = evolucaoPatrimonial(seed.patrimonio);
    assertMoney(evo.rows[0].patrimonioLiquido, -224000);
    assert.equal(evo.rows[0].variacaoValor, null);
    assertMoney(evo.rows[1].patrimonioLiquido, -219800);
    assertMoney(evo.rows[1].variacaoValor, 4200);
    assert.ok(Math.abs(evo.rows[1].variacaoPct - 4200 / 224000) < 0.001);
    assertMoney(evo.rows[2].patrimonioLiquido, -215190);
    assertMoney(evo.rows[2].variacaoValor, 4610);
    assert.ok(Math.abs(evo.rows[2].variacaoPct - 4610 / 219800) < 0.001);
    assertMoney(evo.rows[3].patrimonioLiquido, -69229.35);
    assertMoney(evo.variacaoAcumulada, 154770.65);

    assert.equal(progressLevel(0.79), 'ok');
    assert.equal(progressLevel(0.8), 'warn');
    assert.equal(progressLevel(0.99), 'warn');
    assert.equal(progressLevel(1.0), 'danger');
  });

  it('avança mês das parcelas sem mutar a entrada e registra snapshots', () => {
    const seed = createSeed();
    const originalCopy = structuredClone(seed.lancamentos);
    const lancs = [
      ...seed.lancamentos,
      {
        id: 'lanc-ultima',
        data: '2024-02-01',
        descricao: 'Parcela final',
        cartaoId: 'card-nubank',
        categoria: 'Outros',
        parcelaAtual: 4,
        totalParcelas: 4,
        valorParcela: 100,
        status: 'Ativa',
        responsavel: 'Ana'
      }
    ];

    const avancado = avancarMesParcelas(lancs);
    assert.deepEqual(seed.lancamentos, originalCopy);

    assert.equal(avancado.find((l) => l.id === 'lanc-1').parcelaAtual, 3);
    assert.equal(avancado.find((l) => l.id === 'lanc-4').parcelaAtual, 2);
    assert.equal(avancado.find((l) => l.id === 'lanc-5').status, 'Quitada');

    const ultima = avancado.find((l) => l.id === 'lanc-ultima');
    assert.equal(ultima.parcelaAtual, 4);
    assert.equal(ultima.status, 'Quitada');

    const s1 = registrarSnapshot(seed, TODAY);
    assert.equal(s1.patrimonio.length, 5);
    const nov = s1.patrimonio.find((p) => p.periodo === '2026-11');
    assertMoney(nov.investido, 92750.00);
    assertMoney(nov.dividas, 161979.35);

    s1.investimentos[0].saldoAtual += 1000;
    const s2 = registrarSnapshot(s1, TODAY);
    assert.equal(s2.patrimonio.length, 5);
    assertMoney(s2.patrimonio.find((p) => p.periodo === '2026-11').investido, 93750.00);
  });

  it('calcula consolidações por responsável (dívidas, investimentos e planejamento), assinatura anual e estado vazio', () => {
    const seed = createSeed();

    const divResp = dividasPorResponsavel(seed);
    const dMap = Object.fromEntries(divResp.rows.map((r) => [r.responsavel, r]));
    assertMoney(dMap.Ana.parcelaMensal, 800.00);
    assertMoney(dMap.Ana.saldoDevedor, 5669.71);
    assert.ok(Math.abs(dMap.Ana.pctSaldo - 0.035) < 0.001);
    assertMoney(dMap.Giovanni.parcelaMensal, 890.00);
    assertMoney(dMap.Giovanni.saldoDevedor, 19308.76);
    assertMoney(dMap.Conjunto.parcelaMensal, 1450.00);
    assertMoney(dMap.Conjunto.saldoDevedor, 137000.88);
    assertMoney(divResp.total.saldoDevedor, 161979.35);

    const inv = investimentosCalc(seed, 'Todos');
    assertMoney(inv.porClasse.reduce((acc, c) => acc + c.saldo, 0), 92750.00);

    const invResp = investimentosPorResponsavel(seed);
    const iMap = Object.fromEntries(invResp.rows.map((r) => [r.responsavel, r]));
    assertMoney(iMap.Ana.totalAportado, 23500.00);
    assertMoney(iMap.Ana.saldoAtual, 26070.00);
    assertMoney(iMap.Ana.rendimentoBruto, 2570.00);
    assert.ok(Math.abs(iMap.Ana.pctCarteira - 0.2811) < 0.001);
    assertMoney(iMap.Giovanni.totalAportado, 23000.00);
    assertMoney(iMap.Giovanni.saldoAtual, 25080.00);
    assertMoney(iMap.Conjunto.totalAportado, 38000.00);
    assertMoney(iMap.Conjunto.saldoAtual, 41600.00);

    const planResp = planejamentoPorResponsavel(seed);
    const pMap = Object.fromEntries(planResp.rows.map((r) => [r.responsavel, r]));
    assertMoney(pMap.Ana.provisaoMensal, 0);
    assertMoney(pMap.Ana.assinaturasMensais, 119.90);
    assertMoney(pMap.Ana.compromissoTotal, 119.90);
    assertMoney(pMap.Giovanni.provisaoMensal, 350.00);
    assertMoney(pMap.Giovanni.assinaturasMensais, 0);
    assertMoney(pMap.Conjunto.provisaoMensal, 200.00);
    assertMoney(pMap.Conjunto.assinaturasMensais, 129.70);
    assertMoney(planResp.total.compromissoTotal, 799.60);

    // Assinatura anual e pausada
    const assTest = createEmptyState();
    assTest.assinaturas.push(
      { id: 'a1', servico: 'Prime', categoria: 'Lazer', periodicidade: 'Anual', valor: 1200, formaPagamento: 'Cartão', diaCobranca: 1, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'a2', servico: 'Pausada', categoria: 'Lazer', periodicidade: 'Mensal', valor: 50, formaPagamento: 'PIX', diaCobranca: 5, status: 'Pausada', responsavel: 'Ana' }
    );
    const assResumo = resumoAssinaturas(assTest, 'Todos');
    assertMoney(assResumo.totais.mensalAtivas, 100.00);
    assertMoney(assResumo.totais.anualAtivas, 1200.00);

    // avancarMesParcelas mantém Quitada inalterado
    const quitadas = avancarMesParcelas([{ id: 'q1', parcelaAtual: 3, totalParcelas: 3, status: 'Quitada' }]);
    assert.deepEqual(quitadas[0], { id: 'q1', parcelaAtual: 3, totalParcelas: 3, status: 'Quitada' });

    // Estado vazio sem NaN
    const empty = createEmptyState();
    const kEmpty = kpis(empty, { mes: 12, ano: 'todos', visao: 'Todos' });
    assert.equal(kEmpty.totalReceitas, 0);
    assert.equal(kEmpty.totalGastos, 0);
    assert.equal(kEmpty.saldoLiquido, 0);
    assert.equal(kEmpty.faturaCartoes, 0);
    assert.equal(kEmpty.saldoDevedorDividas, 0);
    assert.equal(kEmpty.patrimonioInvestido, 0);
    assert.equal(evolucaoPatrimonial(empty.patrimonio).variacaoAcumulada, 0);
  });

  it('projeta parcelas de cartão e empréstimos nos meses seguintes e gera overflow de anos', () => {
    const state = createEmptyState();
    state.cartoes.push({
      id: 'c1', nome: 'Nubank', limite: 5000, diaFechamento: 5, diaVencimento: 12, responsavel: 'Conjunto'
    });
    // Compra parcelada em 4x a partir de Nov/2026 -> Nov/2026, Dez/2026, Jan/2027, Fev/2027
    state.lancamentos.push({
      id: 'l1', data: '2026-11-15', descricao: 'TV 4K', cartaoId: 'c1',
      categoria: 'Eletrônicos', parcelaAtual: 1, totalParcelas: 4, valorParcela: 500,
      status: 'Ativa', responsavel: 'Conjunto'
    });
    // Empréstimo em 15x a partir de Nov/2026 -> vai até Jan/2028
    state.dividas.push({
      id: 'd1', credor: 'Banco X', tipo: 'Empréstimo Pessoal', dataInicio: '2026-11-10',
      valorOriginal: 4500, taxaJuros: 0.01, valorParcela: 300,
      parcelasTotais: 15, parcelasPagas: 0, status: 'Em dia', responsavel: 'Giovanni'
    });

    // Antes da compra (Out/2026): zero
    assert.equal(projetarDespesasCredito(state, { mes: 10, ano: 2026, visao: 'Todos' }).length, 0);
    assertMoney(kpis(state, { mes: 10, ano: 2026, visao: 'Todos' }).totalGastos, 0);

    // Mês da compra (Nov/2026): parcela 1/4 (500) + parcela 1/15 (300) = 800
    const nov = projetarDespesasCredito(state, { mes: 11, ano: 2026, visao: 'Todos' });
    assert.equal(nov.length, 2);
    assert.ok(nov.some((r) => r.descricao.includes('1/4') && r.valor === 500));
    assert.ok(nov.some((r) => r.descricao.includes('1/15') && r.valor === 300));
    assertMoney(kpis(state, { mes: 11, ano: 2026, visao: 'Todos' }).totalGastos, 800);
    assertMoney(totaisAba2(state, { mes: 11, ano: 2026, visao: 'Todos' }).totalDespesas, 800);

    // Virada de ano (Jan/2027): parcela 3/4 (500) + parcela 3/15 (300) = 800
    const jan27 = projetarDespesasCredito(state, { mes: 1, ano: 2027, visao: 'Todos' });
    assert.ok(jan27.some((r) => r.descricao.includes('3/4')));
    assert.ok(jan27.some((r) => r.descricao.includes('3/15')));
    assertMoney(kpis(state, { mes: 1, ano: 2027, visao: 'Todos' }).totalGastos, 800);

    // Após quitação do cartão (Mar/2027): apenas empréstimo (parcela 5/15 = 300)
    assertMoney(kpis(state, { mes: 3, ano: 2027, visao: 'Todos' }).totalGastos, 300);

    // Overflow de anos inclui 2026, 2027 e 2028
    const anos = getAvailableYears(state, new Date(2026, 10, 30));
    assert.deepEqual(anos, [2028, 2027, 2026]);

    // Aba Cartão filtrada por período atualiza fatura, comprometimento e parcelaNoPeriodo
    const fNov26 = { mes: 11, ano: 2026, visao: 'Todos' };
    const fJan27 = { mes: 1, ano: 2027, visao: 'Todos' };
    const fMar27 = { mes: 3, ano: 2027, visao: 'Todos' };

    const cardNov26 = resumoCartoes(state, 'Todos', fNov26);
    assertMoney(cardNov26.total.faturaAtual, 500);
    assertMoney(cardNov26.total.comprometido, 2000);
    assertMoney(cardNov26.total.limiteDisponivel, 3000);
    assert.equal(lancamentoCalc(state.lancamentos[0], fNov26).parcelaNoPeriodo, 1);

    const cardJan27 = resumoCartoes(state, 'Todos', fJan27);
    assertMoney(cardJan27.total.faturaAtual, 500);
    assertMoney(cardJan27.total.comprometido, 1000);
    assertMoney(cardJan27.total.limiteDisponivel, 4000);
    assert.equal(lancamentoCalc(state.lancamentos[0], fJan27).parcelaNoPeriodo, 3);
    assertMoney(faturaPorResponsavel(state, fJan27).total.faturaAtual, 500);

    const cardMar27 = resumoCartoes(state, 'Todos', fMar27);
    assertMoney(cardMar27.total.faturaAtual, 0);
    assertMoney(cardMar27.total.limiteDisponivel, 5000);
    assert.equal(lancamentoCalc(state.lancamentos[0], fMar27).ativoNoPeriodo, false);

    // Projeção anual de 2027 traz Fev/2027 do cartão (2 parcelas: Jan e Fev) + 12 meses do empréstimo
    const proj2027 = projetarDespesasCreditoAno(state, { mes: 1, ano: 2027, visao: 'Todos' });
    assert.equal(proj2027.filter((r) => r.origem === 'cartao').length, 2);
    assert.equal(proj2027.filter((r) => r.origem === 'divida').length, 12);

    // Resumo de dívidas projetado por mês/ano (antes do início, durante e após quitação em Fev/2028)
    const todayRef = new Date(2026, 10, 30);
    const divAntes = resumoDividas(state, 'Todos', { mes: 10, ano: 2026, visao: 'Todos' }, todayRef);
    assert.equal(divAntes.rows[0].statusEfetivo, 'Futura');
    assertMoney(divAntes.total.saldoDevedor, 0);
    assertMoney(divAntes.total.valorParcela, 0);

    const divNov26 = resumoDividas(state, 'Todos', fNov26, todayRef);
    assert.equal(divNov26.rows[0].parcelasPagas, 0);
    assert.equal(divNov26.rows[0].parcelasRestantes, 15);
    assertMoney(divNov26.total.valorParcela, 300);

    const divJan27 = resumoDividas(state, 'Todos', fJan27, todayRef);
    assert.equal(divJan27.rows[0].parcelasPagas, 2);
    assert.equal(divJan27.rows[0].parcelasRestantes, 13);
    assert.ok(divJan27.total.saldoDevedor < divNov26.total.saldoDevedor);

    const divFev28 = resumoDividas(state, 'Todos', { mes: 2, ano: 2028, visao: 'Todos' }, todayRef);
    assert.equal(divFev28.rows[0].statusEfetivo, 'Quitada');
    assertMoney(divFev28.total.saldoDevedor, 0);
    assertMoney(divFev28.total.valorParcela, 0);
  });

  it('ordena por data decrescente e filtra por busca textual e status', () => {
    const items = [
      { id: '1', data: '2026-10-01', descricao: 'Mercado Central', categoria: 'Alimentação', status: 'Pago' },
      { id: '2', data: '2026-11-15', descricao: 'Conta de Luz', categoria: 'Moradia', status: 'Pendente' },
      { id: '3', data: '2026-11-02', descricao: 'Internet Fibra', categoria: 'Moradia', status: 'Pago' }
    ];

    const sorted = [...items].sort(sortByDateDesc);
    assert.deepEqual(sorted.map((i) => i.id), ['2', '3', '1']);

    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, 'moradia', 'Todos')).length,
      2
    );
    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, 'luz', 'Pendente')).length,
      1
    );
    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, 'luz', 'Pago')).length,
      0
    );
  });
});
