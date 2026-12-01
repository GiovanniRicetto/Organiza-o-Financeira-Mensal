import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState, CATEGORIA_VA_VR, FORMA_PAGAMENTO_VA_VR } from '../../client/app/schema.js';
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
  projetarDespesasAssinaturas,
  assinaturaJaLancadaNoPeriodo,
  diagnosticoAssinaturasPeriodo,
  provisaoCalc,
  planejamentoOrcamento,
  rateioCasal,
  receitasNoPeriodo,
  receitasNoAno,
  despesasNoPeriodo,
  despesasNoAno,
  calcValorParcela,
  encerrarRecorrenciaEm,
  aplicarAporteInvestimento,
  aplicarAporteMeta,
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

    // Lançamento manual em categoria especial não deve sumir do Resumo
    seed.despesas.push({
      id: 'desp-extra-div',
      responsavel: 'Ana',
      data: '2024-12-05',
      descricao: 'Amortização avulsa',
      categoria: 'Dívidas / Financiamentos',
      formaPagamento: 'PIX',
      valor: 500,
      status: 'Pago',
      mesRef: 12,
      anoRef: 2024
    });
    const catComManual = gastosPorCategoria(seed, { mes: 12, ano: 2024, visao: 'Todos' });
    assertMoney(catComManual.rows.find((r) => r.categoria === 'Dívidas / Financiamentos').totalGasto, 3320);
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

  it('calcula Resumo em Dezembro (Todos) incluindo assinaturas ativas e salário/VA recorrentes', () => {
    const seed = createSeed();
    const filters = { mes: 12, ano: 'todos', visao: 'Todos' };
    const k = kpis(seed, filters);

    // Salário da Ana (6500) + VA/VR (1200) cadastrados em mai/2024 permanecem ativos até remoção/encerramento
    assertMoney(k.totalReceitas, 7700);
    assertMoney(k.receitasConta, 6500);
    assertMoney(k.receitasVale, 1200);
    // 4225.40 + 249.60 (assinaturas ativas projetadas) = 4475.00
    assertMoney(k.totalGastos, 4475.00);
    assertMoney(k.saldoConta, 2025.00);
    assertMoney(k.saldoVale, 1200.00);
    assertMoney(k.saldoLiquido, 3225.00);
    assertMoney(k.faturaCartoes, 535.40);
    assertMoney(k.saldoDevedorDividas, 161979.35);
    assertMoney(k.patrimonioInvestido, 92750.00);

    const cat = gastosPorCategoria(seed, filters);
    const byCat = Object.fromEntries(cat.rows.map((r) => [r.categoria, r]));
    assertMoney(byCat['Moradia'].totalGasto, 245.50);
    assertMoney(byCat['Alimentação'].totalGasto, 0);
    assertMoney(byCat['Transporte'].totalGasto, 0);
    assertMoney(byCat['Saúde & Cuidados'].totalGasto, 119.90);
    assertMoney(byCat['Lazer & Estilo de Vida'].totalGasto, 90.80);
    assertMoney(byCat['Educação'].totalGasto, 0);
    assertMoney(byCat['Eletrônicos'].totalGasto, 289.90);
    assertMoney(byCat['Dívidas / Financiamentos'].totalGasto, 3140.00);
    assertMoney(byCat['Provisões e Reservas'].totalGasto, 550.00);
    assertMoney(byCat['Outros'].totalGasto, 38.90);
    assertMoney(cat.total.teto, 10900.00);
  });

  it('calcula Resumo e totais da Aba 2 em Maio (todos e 2024) considerando fechamento, anti-duplicidade e VR/VA', () => {
    const seed = createSeed();

    for (const ano of ['todos', 2024]) {
      const filters = { mes: 5, ano, visao: 'Todos' };
      const k = kpis(seed, filters);
      assertMoney(k.totalReceitas, 9330.00);
      assertMoney(k.receitasConta, 8130.00);
      assertMoney(k.receitasVale, 1200.00);
      // lanc-8 (dia 22 >= fech 12) e lanc-9 (dia 25 >= fech 25) vão para Junho; assinaturas ativas (+249.60) + desp-13 VR/VA (+180.00)
      assertMoney(k.totalGastos, 10069.90);
      assertMoney(k.gastosVale, 180.00);
      assertMoney(k.gastosContaCartao, 9889.90);
      assertMoney(k.saldoConta, -1759.90);
      assertMoney(k.saldoVale, 1020.00);
      assertMoney(k.saldoLiquido, -739.90);

      const byCat = Object.fromEntries(
        gastosPorCategoria(seed, filters).rows.map((r) => [r.categoria, r.totalGasto])
      );
      assertMoney(byCat['Moradia'], 2670.50);
      assertMoney(byCat['Alimentação'], 1110.00);
      assertMoney(byCat['Transporte'], 280.00);
      assertMoney(byCat['Saúde & Cuidados'], 644.90);
      assertMoney(byCat['Lazer & Estilo de Vida'], 1025.70);
      assertMoney(byCat['Educação'], 320.00);

      const aba2 = totaisAba2(seed, filters);
      assertMoney(aba2.totalReceitas, 9330.00);
      assertMoney(aba2.receitasConta, 8130.00);
      assertMoney(aba2.receitasVale, 1200.00);
      assertMoney(aba2.despesasCartaoIgnoradas, 1550.00);
      assertMoney(aba2.totalDespesas, 9519.90);
      assertMoney(aba2.gastosVale, 180.00);
      assertMoney(aba2.saldoVale, 1020.00);
    }

    const k2023 = kpis(seed, { mes: 5, ano: 2023, visao: 'Todos' });
    assertMoney(k2023.totalReceitas, 0);
  });

  it('calcula comparativo por pessoa em Dezembro e filtro por visão Ana', () => {
    const seed = createSeed();
    const comp = comparativoPorPessoa(seed, { mes: 12, ano: 'todos', visao: 'Todos' });
    const byResp = Object.fromEntries(comp.rows.map((r) => [r.responsavel, r]));

    assertMoney(byResp.Ana.receitas, 7700.00);
    assertMoney(byResp.Ana.receitasConta, 6500.00);
    assertMoney(byResp.Ana.receitasVale, 1200.00);
    assertMoney(byResp.Ana.despesas, 1209.80);
    assertMoney(byResp.Giovanni.despesas, 1240.00);
    assertMoney(byResp.Conjunto.despesas, 2025.20);

    assertMoney(byResp.Ana.investimentos, 26070.00);
    assertMoney(byResp.Giovanni.investimentos, 25080.00);
    assertMoney(byResp.Conjunto.investimentos, 41600.00);

    assertMoney(byResp.Ana.dividas, 5669.71);
    assertMoney(byResp.Giovanni.dividas, 19308.76);
    assertMoney(byResp.Conjunto.dividas, 137000.88);

    const catAna = gastosPorCategoria(seed, { mes: 12, ano: 'todos', visao: 'Ana' });
    const anaByCat = Object.fromEntries(catAna.rows.map((r) => [r.categoria, r.totalGasto]));
    assertMoney(anaByCat['Dívidas / Financiamentos'], 800.00);
    assertMoney(anaByCat['Saúde & Cuidados'], 119.90);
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

  it('projeta parcelas de cartão considerando dia de fechamento e preserva histórico após quitação', () => {
    const state = createEmptyState();
    state.cartoes.push({
      id: 'c1', nome: 'Nubank', limite: 5000, diaFechamento: 5, diaVencimento: 12, responsavel: 'Conjunto'
    });
    // Compra dia 15/11 (após fechamento dia 5) em 4x -> Dez/2026, Jan/2027, Fev/2027, Mar/2027
    state.lancamentos.push({
      id: 'l1', data: '2026-11-15', descricao: 'TV 4K', cartaoId: 'c1',
      categoria: 'Eletrônicos', parcelaAtual: 1, totalParcelas: 4, valorParcela: 500,
      status: 'Ativa', responsavel: 'Conjunto'
    });
    // Compra dia 04/11 (antes do fechamento dia 5) à vista -> Nov/2026
    state.lancamentos.push({
      id: 'l2', data: '2026-11-04', descricao: 'Farmácia', cartaoId: 'c1',
      categoria: 'Saúde & Cuidados', parcelaAtual: 1, totalParcelas: 1, valorParcela: 100,
      status: 'À Vista', responsavel: 'Ana'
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

    // Mês Nov/2026: Farmácia (dia 4 < 5 -> Nov/2026) + Empréstimo 1/15 = 400 (TV 4K vai para Dez/2026)
    const nov = projetarDespesasCredito(state, { mes: 11, ano: 2026, visao: 'Todos' });
    assert.equal(nov.length, 2);
    assert.ok(nov.some((r) => r.descricao.includes('Farmácia') && r.valor === 100));
    assert.ok(nov.some((r) => r.descricao.includes('1/15') && r.valor === 300));
    assertMoney(kpis(state, { mes: 11, ano: 2026, visao: 'Todos' }).totalGastos, 400);

    // Dez/2026: TV 4K (parcela 1/4 = 500) + Empréstimo (2/15 = 300) = 800
    const dez26 = projetarDespesasCredito(state, { mes: 12, ano: 2026, visao: 'Todos' });
    assert.ok(dez26.some((r) => r.descricao.includes('1/4') && r.valor === 500));
    assertMoney(kpis(state, { mes: 12, ano: 2026, visao: 'Todos' }).totalGastos, 800);

    // Virada de ano (Jan/2027): TV 4K (parcela 2/4 = 500) + Empréstimo (3/15 = 300) = 800
    const jan27 = projetarDespesasCredito(state, { mes: 1, ano: 2027, visao: 'Todos' });
    assert.ok(jan27.some((r) => r.descricao.includes('2/4')));
    assert.ok(jan27.some((r) => r.descricao.includes('3/15')));
    assertMoney(kpis(state, { mes: 1, ano: 2027, visao: 'Todos' }).totalGastos, 800);

    // Após quitação do cartão (Abr/2027): apenas empréstimo (parcela 6/15 = 300)
    assertMoney(kpis(state, { mes: 4, ano: 2027, visao: 'Todos' }).totalGastos, 300);

    // Overflow de anos inclui 2026, 2027 e 2028
    const anos = getAvailableYears(state, new Date(2026, 10, 30));
    assert.deepEqual(anos, [2028, 2027, 2026]);

    // Aba Cartão filtrada por período atualiza fatura, comprometimento e parcelaNoPeriodo
    const fDez26 = { mes: 12, ano: 2026, visao: 'Todos' };
    const fJan27 = { mes: 1, ano: 2027, visao: 'Todos' };
    const fAbr27 = { mes: 4, ano: 2027, visao: 'Todos' };

    const cardDez26 = resumoCartoes(state, 'Todos', fDez26);
    assertMoney(cardDez26.total.faturaAtual, 500);
    assertMoney(cardDez26.total.comprometido, 2000);
    assertMoney(cardDez26.total.limiteDisponivel, 3000);
    assert.equal(lancamentoCalc(state.lancamentos[0], fDez26, state.cartoes).parcelaNoPeriodo, 1);

    const cardJan27 = resumoCartoes(state, 'Todos', fJan27);
    assertMoney(cardJan27.total.faturaAtual, 500);
    assertMoney(cardJan27.total.comprometido, 1500);
    assertMoney(cardJan27.total.limiteDisponivel, 3500);
    assert.equal(lancamentoCalc(state.lancamentos[0], fJan27, state.cartoes).parcelaNoPeriodo, 2);
    assertMoney(faturaPorResponsavel(state, fJan27).total.faturaAtual, 500);

    const cardAbr27 = resumoCartoes(state, 'Todos', fAbr27);
    assertMoney(cardAbr27.total.faturaAtual, 0);
    assertMoney(cardAbr27.total.limiteDisponivel, 5000);
    assert.equal(lancamentoCalc(state.lancamentos[0], fAbr27, state.cartoes).ativoNoPeriodo, false);

    // Projeção anual de 2027 traz Jan..Mar/2027 do cartão (3 parcelas) + 12 meses do empréstimo
    const proj2027 = projetarDespesasCreditoAno(state, { mes: 1, ano: 2027, visao: 'Todos' });
    assert.equal(proj2027.filter((r) => r.origem === 'cartao').length, 3);
    assert.equal(proj2027.filter((r) => r.origem === 'divida').length, 12);

    // Avançar Mês das Parcelas quita Farmácia (À Vista), mas preserva histórico de Nov/2026 como Pago sem travar limite
    state.lancamentos = avancarMesParcelas(state.lancamentos);
    assert.equal(state.lancamentos[1].status, 'Quitada');
    const novAposQuitacao = projetarDespesasCredito(state, { mes: 11, ano: 2026, visao: 'Todos' });
    const farmaciaHist = novAposQuitacao.find((r) => r.origemId === 'l2');
    assert.ok(farmaciaHist);
    assert.equal(farmaciaHist.status, 'Pago');
    assertMoney(lancamentoCalc(state.lancamentos[1], { mes: 11, ano: 2026, visao: 'Todos' }, state.cartoes).comprometido, 0);

    // Resumo de dívidas projetado por mês/ano (antes do início, durante e após quitação em Fev/2028)
    const todayRef = new Date(2026, 10, 30);
    const fNov26 = { mes: 11, ano: 2026, visao: 'Todos' };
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

  it('projeta assinaturas ativas com validador anti-duplicidade na fatura e despesas', () => {
    const state = createEmptyState();
    state.cartoes.push({
      id: 'c1', nome: 'Nubank', limite: 5000, diaFechamento: 25, diaVencimento: 5, responsavel: 'Conjunto'
    });
    state.assinaturas.push(
      { id: 'a1', servico: 'Netflix Premium', categoria: 'Lazer & Estilo de Vida', periodicidade: 'Mensal', valor: 55.90, formaPagamento: 'Cartão de Crédito', diaCobranca: 15, status: 'Ativa', responsavel: 'Conjunto' },
      { id: 'a2', servico: 'Academia Smart Fit', categoria: 'Saúde & Cuidados', periodicidade: 'Mensal', valor: 120.00, formaPagamento: 'Débito', diaCobranca: 5, status: 'Ativa', responsavel: 'Ana' },
      { id: 'a3', servico: 'Clube Pausado', categoria: 'Outros', periodicidade: 'Mensal', valor: 50.00, formaPagamento: 'PIX', diaCobranca: 10, status: 'Pausada', responsavel: 'Giovanni' }
    );

    const filters = { mes: 11, ano: 2026, visao: 'Todos' };
    // Sem lançamentos manuais: projeta Netflix e Academia (2 itens = 175.90)
    let proj = projetarDespesasAssinaturas(state, filters);
    assert.equal(proj.length, 2);
    assertMoney(kpis(state, filters).totalGastos, 175.90);

    // Ao lançar Netflix na fatura do cartão no mesmo mês, o validador detecta e não duplica!
    state.lancamentos.push({
      id: 'l1', data: '2026-11-15', descricao: 'Netflix Premium', cartaoId: 'c1',
      categoria: 'Lazer & Estilo de Vida', parcelaAtual: 1, totalParcelas: 1, valorParcela: 55.90,
      status: 'À Vista', responsavel: 'Conjunto'
    });

    const conflito = assinaturaJaLancadaNoPeriodo(state.assinaturas[0], state, filters);
    assert.ok(conflito);
    assert.equal(conflito.tipo, 'cartao');

    const diag = diagnosticoAssinaturasPeriodo(state, filters);
    assert.equal(diag.get('a1').statusProjecao, 'ja_lancada');
    assert.equal(diag.get('a2').statusProjecao, 'projetada');
    assert.equal(diag.get('a3').statusProjecao, 'inativa');

    proj = projetarDespesasAssinaturas(state, filters);
    assert.equal(proj.length, 1);
    assert.equal(proj[0].origemId, 'a2');
    // Total no Resumo continua 55.90 (cartão) + 120.00 (academia) = 175.90 (sem duplicidade!)
    assertMoney(kpis(state, filters).totalGastos, 175.90);
  });

  it('calcula Planejamento 2.0 (provisões sugeridas, metas, orçamento, caixa e rateio casal)', () => {
    const todayRef = new Date(2026, 4, 10); // Maio/2026
    const filters = { mes: 5, ano: 2026, visao: 'Todos' };
    const state = createEmptyState();

    state.receitas.push(
      { id: 'r1', responsavel: 'Ana', data: '2026-05-05', descricao: 'Salário Ana', categoria: 'Salário - CLT - Líquido', valor: 6000, status: 'Recebido', mesRef: 5, anoRef: 2026 },
      { id: 'r2', responsavel: 'Giovanni', data: '2026-05-10', descricao: 'Salário Gio', categoria: 'Salário - PJ - Líquido', valor: 4000, status: 'Pendente', mesRef: 5, anoRef: 2026 },
      { id: 'r3', responsavel: 'Ana', data: '2026-05-01', descricao: 'VR/VA Ana', categoria: CATEGORIA_VA_VR, valor: 1000, status: 'Recebido', mesRef: 5, anoRef: 2026 }
    );
    state.despesas.push(
      { id: 'd1', responsavel: 'Conjunto', data: '2026-05-02', descricao: 'Aluguel', categoria: 'Moradia', formaPagamento: 'Boleto', valor: 2000, status: 'Pago', mesRef: 5, anoRef: 2026 },
      { id: 'd2', responsavel: 'Ana', data: '2026-05-12', descricao: 'Luz Pendente', categoria: 'Moradia', formaPagamento: 'PIX', valor: 200, status: 'Pendente', mesRef: 5, anoRef: 2026 }
    );
    state.provisoes.push({
      id: 'p1', descricao: 'Seguro Carro', mesPrevisto: 7, valorAnual: 3000, valorReservado: 1200, status: 'Guardando', responsavel: 'Conjunto'
    });
    state.metas.push({
      id: 'm1', objetivo: 'Viagem', prazo: '2026-08', valorAlvo: 4000, valorGuardado: 1600, responsavel: 'Conjunto'
    });

    // Provisão: faltam 1800 em 3 meses (Mai, Jun, Jul) -> 600/mês
    const prov = provisaoCalc(state.provisoes[0], filters, todayRef);
    assert.equal(prov.mesesAteVencimento, 3);
    assertMoney(prov.aporteSugerido, 600);

    // Orçamento Planejamento 2.0 (receitaPrevista = 11000 com VA/VR, receitaContaPrevista = 10000)
    const orc = planejamentoOrcamento(state, filters, todayRef);
    assertMoney(orc.receitaPrevista, 11000);
    assertMoney(orc.receitaContaPrevista, 10000);
    assertMoney(orc.receitaValePrevista, 1000);
    assertMoney(orc.tetoTotal, 10900);
    assertMoney(orc.saldoLivreTetos, 100);
    assertMoney(orc.provisoesAporteSugerido, 600);
    // Meta: faltam 2400 em 4 meses (Mai, Jun, Jul, Ago) -> 600/mês
    assertMoney(orc.metasAporteSugerido, 600);
    assertMoney(orc.totalCompromissos, 1200);
    assertMoney(orc.saldoLivreCompromissos, 9800);

    // Realizado vs Pendente (caixa + provisões fecha exatamente com totalGastos)
    const k = kpis(state, filters, todayRef);
    assertMoney(k.detalhesCaixa.receitasRecebidas, 7000);
    assertMoney(k.detalhesCaixa.receitasContaRecebidas, 6000);
    assertMoney(k.detalhesCaixa.receitasValeRecebidas, 1000);
    assertMoney(k.detalhesCaixa.receitasPendentes, 4000);
    assertMoney(k.detalhesCaixa.gastosPagos, 2000);
    assertMoney(k.detalhesCaixa.gastosPendentes, 200);
    assertMoney(k.detalhesCaixa.provisoesMensal, 250);
    assertMoney(
      k.detalhesCaixa.gastosPagos + k.detalhesCaixa.gastosPendentes + k.detalhesCaixa.gastosAtrasados + k.detalhesCaixa.provisoesMensal,
      k.totalGastos
    );
    assertMoney(k.detalhesCaixa.saldoRealizado, 5000);
    assertMoney(k.detalhesCaixa.saldoRealizadoConta, 4000);

    // Rateio Casal usa Renda em Conta (6000 vs 4000 -> 60% / 40%), sem ser distorcido pelo VR/VA da Ana
    const rateio = rateioCasal(state, filters, todayRef);
    assertMoney(rateio.despesaConjuntaLiquida, 2250);
    assertMoney(rateio.igualitario.ana, 1125);
    assertMoney(rateio.igualitario.giovanni, 1125);
    assertMoney(rateio.proporcional.ana, 1350); // 60% de 2250
    assertMoney(rateio.proporcional.giovanni, 900); // 40% de 2250
  });

  it('mantém Salário CLT/PJ e VA/VR ativos nos meses seguintes com vigência e despesa fixa mensal', () => {
    const state = createEmptyState();
    state.receitas.push(
      {
        id: 'sal-1', responsavel: 'Ana', data: '2026-05-05', descricao: 'Salário Ana',
        categoria: 'Salário - CLT - Líquido', valor: 7000, status: 'Recebido', mesRef: 5, anoRef: 2026,
        mesesRecebidos: ['2026-06']
      },
      {
        id: 'pj-1', responsavel: 'Giovanni', data: '2026-05-10', descricao: 'PJ Gio',
        categoria: 'Salário - PJ - Líquido', valor: 3500, status: 'Recebido', mesRef: 5, anoRef: 2026
      },
      {
        id: 'plr-1', responsavel: 'Ana', data: '2026-05-15', descricao: 'PLR Anual',
        categoria: 'Salário - PLR', valor: 5000, status: 'Recebido', mesRef: 5, anoRef: 2026
      },
      {
        id: 'va-1', responsavel: 'Ana', data: '2026-05-01', descricao: 'Vale Alimentação',
        categoria: CATEGORIA_VA_VR, valor: 900, status: 'Recebido', mesRef: 5, anoRef: 2026
      }
    );
    state.despesas.push({
      id: 'fixa-1', responsavel: 'Conjunto', data: '2026-05-08', descricao: 'Internet Fibra',
      categoria: 'Moradia', formaPagamento: 'PIX', valor: 150, status: 'Pago',
      mesRef: 5, anoRef: 2026, recorrente: true, mesesPagos: ['2026-06']
    });

    // Antes do início (Abr/2026): zero
    assert.equal(receitasNoPeriodo(state, { mes: 4, ano: 2026, visao: 'Todos' }).length, 0);
    assert.equal(despesasNoPeriodo(state, { mes: 4, ano: 2026, visao: 'Todos' }).length, 0);

    // No mês de origem (Mai/2026): CLT + PJ + PLR + VA/VR = 16400
    assertMoney(kpis(state, { mes: 5, ano: 2026, visao: 'Todos' }).totalReceitas, 16400);

    // Em Jun/2026: CLT e Fixa marcados como realizados via mesesRecebidos/mesesPagos; PLR (avulso) não repete
    const junRec = receitasNoPeriodo(state, { mes: 6, ano: 2026, visao: 'Todos' });
    assert.equal(junRec.length, 3);
    assert.equal(junRec.find((r) => r.origemId === 'sal-1').status, 'Recebido');
    assert.equal(junRec.find((r) => r.origemId === 'pj-1').status, 'Pendente');
    assert.equal(junRec.find((r) => r.origemId === 'va-1').status, 'Pendente');
    assertMoney(kpis(state, { mes: 6, ano: 2026, visao: 'Todos' }).totalReceitas, 11400);

    const junDesp = despesasNoPeriodo(state, { mes: 6, ano: 2026, visao: 'Todos' });
    assert.equal(junDesp.length, 1);
    assert.equal(junDesp[0].status, 'Pago');

    // Encerrando salário antigo antes de Jan/2027 (fimVigencia = 2026-12): mantém em 2026 e encerra em 2027
    state.receitas = encerrarRecorrenciaEm(state.receitas, 'sal-1', 1, 2027);
    assert.equal(state.receitas.find((r) => r.id === 'sal-1').fimVigencia, '2026-12');
    assert.equal(receitasNoPeriodo(state, { mes: 12, ano: 2026, visao: 'Todos' }).some((r) => r.origemId === 'sal-1'), true);

    const jan27 = receitasNoPeriodo(state, { mes: 1, ano: 2027, visao: 'Todos' });
    assert.equal(jan27.some((r) => r.origemId === 'sal-1'), false);
    assert.equal(jan27.length, 2); // pj-1 e va-1 seguem ativos
    assert.ok(jan27.every((r) => r.status === 'Pendente'));
    assertMoney(totaisAba2(state, { mes: 1, ano: 2027, visao: 'Todos' }).totalReceitas, 4400);

    // Projeção anual de receitas e despesas em 2026 (Mai..Dez = 8 meses)
    assert.equal(receitasNoAno(state, { ano: 2026, visao: 'Todos' }).length, 8 * 3 + 1);
    assert.equal(despesasNoAno(state, { ano: 2026, visao: 'Todos' }).length, 8);

    // Assinatura matching despesa fixa projetada evita duplicidade
    state.assinaturas.push({
      id: 'ass-net', servico: 'Internet Fibra', categoria: 'Moradia', periodicidade: 'Mensal',
      valor: 150, formaPagamento: 'PIX', diaCobranca: 8, status: 'Ativa', responsavel: 'Conjunto'
    });
    assert.ok(assinaturaJaLancadaNoPeriodo(state.assinaturas[0], state, { mes: 7, ano: 2026, visao: 'Todos' }));
    assertMoney(kpis(state, { mes: 7, ano: 2026, visao: 'Todos' }).totalGastos, 150);

    // Ao remover PJ e VA/VR, somem de todos os meses seguintes
    state.receitas = state.receitas.filter((r) => r.id !== 'pj-1' && r.id !== 'va-1');
    assert.equal(receitasNoPeriodo(state, { mes: 1, ano: 2027, visao: 'Todos' }).length, 0);
  });

  it('ordena por data decrescente, filtra por busca/status/pagamento e calcula helpers puros', () => {
    const items = [
      { id: '1', data: '2026-10-01', descricao: 'Mercado Central', categoria: 'Alimentação', formaPagamento: FORMA_PAGAMENTO_VA_VR, status: 'Pago' },
      { id: '2', data: '2026-11-15', descricao: 'Conta de Luz', categoria: 'Moradia', formaPagamento: 'PIX', status: 'Pendente' },
      { id: '3', data: '2026-11-02', descricao: 'Tabacaria', categoria: 'Lazer & Estilo de Vida', formaPagamento: FORMA_PAGAMENTO_VA_VR, status: 'Pago' }
    ];

    const sorted = [...items].sort(sortByDateDesc);
    assert.deepEqual(sorted.map((i) => i.id), ['2', '3', '1']);

    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, 'moradia', 'Todos')).length,
      1
    );
    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, 'luz', 'Pendente')).length,
      1
    );
    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, 'luz', 'Pago')).length,
      0
    );
    assert.equal(
      items.filter((i) => matchBuscaEStatus(i, '', 'Todos', FORMA_PAGAMENTO_VA_VR)).length,
      2
    );

    assertMoney(calcValorParcela(1299.90, 10), 129.99);
    assertMoney(calcValorParcela(100, 3), 33.33);
    assert.equal(calcValorParcela(-10, 2), 0);

    const inv = aplicarAporteInvestimento({ ativo: 'Tesouro', totalAportado: 1000, saldoAtual: 1120 }, 500.25);
    assertMoney(inv.totalAportado, 1500.25);
    assertMoney(inv.saldoAtual, 1620.25);

    const meta = aplicarAporteMeta({ objetivo: 'Viagem', valorAlvo: 5000, valorGuardado: 1200 }, 350.50);
    assertMoney(meta.valorGuardado, 1550.50);
  });
});
