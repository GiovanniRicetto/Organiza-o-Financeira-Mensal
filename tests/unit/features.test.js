import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState, CATEGORIA_VA_VR, FORMA_PAGAMENTO_VA_VR } from '../../client/app/schema.js';
import { createSeed } from '../../client/app/seed.js';
import {
  kpis,
  totaisAba2,
  gastosPorCategoria,
  resumoCartoes,
  resumoDividas,
  investimentosCalc,
  resumoProvisoes,
  resumoAssinaturas,
  resumoMetas,
  evolucaoPatrimonial,
  avancarMesParcelas,
  registrarSnapshot,
  progressLevel
} from '../../client/app/calc.js';
import {
  loadState,
  saveState,
  validateImport
} from '../../client/app/storage.js';

function assertMoney(actual, expected, msg = '') {
  assert.ok(Math.abs(actual - expected) <= 0.01, `${msg} esperado ${expected}, obtido ${actual}`);
}

describe('Fluxos completos de todas as funcionalidades (7 abas + backup)', () => {
  it('Aba 1 (Resumo): edição de tetos, anti-duplicidade de cartão e filtros combinados', () => {
    const state = createEmptyState();
    state.tetos['Alimentação'] = 500;

    // Despesa em Cartão de Crédito NÃO deve somar na categoria Alimentação no Resumo (anti-duplicidade)
    state.despesas.push({
      id: 'd1', responsavel: 'Ana', data: '2026-11-10', descricao: 'Mercado Cartão',
      categoria: 'Alimentação', formaPagamento: 'Cartão de Crédito', valor: 400,
      status: 'Pago', mesRef: 11, anoRef: 2026
    });
    // Despesa em PIX deve somar normalmente
    state.despesas.push({
      id: 'd2', responsavel: 'Ana', data: '2026-11-12', descricao: 'Padaria PIX',
      categoria: 'Alimentação', formaPagamento: 'PIX', valor: 420,
      status: 'Pago', mesRef: 11, anoRef: 2026
    });

    const catAna = gastosPorCategoria(state, { mes: 11, ano: 2026, visao: 'Ana' });
    const alim = catAna.rows.find((r) => r.categoria === 'Alimentação');
    assertMoney(alim.totalGasto, 420);
    assertMoney(alim.diferenca, 80);
    assert.equal(progressLevel(alim.pctTeto), 'warn'); // 420/500 = 84%

    // Visão Giovanni não vê despesas da Ana
    const catGio = gastosPorCategoria(state, { mes: 11, ano: 2026, visao: 'Giovanni' });
    assertMoney(catGio.total.totalGasto, 0);
  });

  it('Aba 2 (Entradas e Gastos): CRUD completo de receitas e despesas reflete em totais e KPIs', () => {
    const state = createEmptyState();
    const filters = { mes: 11, ano: 2026, visao: 'Todos' };

    // Create
    state.receitas.push({
      id: 'r1', responsavel: 'Ana', data: '2026-11-05', descricao: 'Salário',
      categoria: 'Salário - CLT - Líquido', valor: 5000, status: 'Recebido', mesRef: 11, anoRef: 2026
    });
    state.despesas.push({
      id: 'd1', responsavel: 'Conjunto', data: '2026-11-06', descricao: 'Aluguel',
      categoria: 'Moradia', formaPagamento: 'Boleto', valor: 2000, status: 'Pago', mesRef: 11, anoRef: 2026
    });

    assertMoney(totaisAba2(state, filters).totalReceitas, 5000);
    assertMoney(totaisAba2(state, filters).totalDespesas, 2000);
    assertMoney(kpis(state, filters).saldoLiquido, 3000);

    // Update
    state.despesas[0].valor = 2500;
    assertMoney(kpis(state, filters).saldoLiquido, 2500);

    // Delete
    state.receitas = state.receitas.filter((r) => r.id !== 'r1');
    assertMoney(totaisAba2(state, filters).totalReceitas, 0);
    assertMoney(kpis(state, filters).saldoLiquido, -2500);
  });

  it('Aba 3 (Cartão): criação de cartão, lançamentos e avanço de parcelas até quitação total', () => {
    const state = createEmptyState();
    state.cartoes.push({
      id: 'c1', nome: 'Cartão Teste', limite: 3000, diaFechamento: 10, diaVencimento: 20, responsavel: 'Ana'
    });
    state.lancamentos.push({
      id: 'l1', data: '2026-10-05', descricao: 'Fone', cartaoId: 'c1',
      categoria: 'Eletrônicos', parcelaAtual: 1, totalParcelas: 2, valorParcela: 300,
      status: 'Ativa', responsavel: 'Ana'
    });

    let r = resumoCartoes(state, 'Ana');
    assertMoney(r.total.faturaAtual, 300);
    assertMoney(r.total.limiteDisponivel, 2400); // 3000 - (2 * 300)

    // Avança 1º mês -> parcela 2/2
    state.lancamentos = avancarMesParcelas(state.lancamentos);
    assert.equal(state.lancamentos[0].parcelaAtual, 2);
    assert.equal(state.lancamentos[0].status, 'Ativa');
    r = resumoCartoes(state, 'Ana');
    assertMoney(r.total.limiteDisponivel, 2700); // 3000 - (1 * 300)

    // Avança 2º mês -> Quitada, libera limite integral
    state.lancamentos = avancarMesParcelas(state.lancamentos);
    assert.equal(state.lancamentos[0].status, 'Quitada');
    r = resumoCartoes(state, 'Ana');
    assertMoney(r.total.faturaAtual, 0);
    assertMoney(r.total.limiteDisponivel, 3000);
  });

  it('Aba 4 (Dívidas): amortização reduz saldo devedor e quitação zera parcela no Resumo', () => {
    const state = createEmptyState();
    state.dividas.push({
      id: 'dv1', credor: 'Banco X', tipo: 'Empréstimo', valorOriginal: 2000,
      taxaJuros: 0.01, valorParcela: 200, parcelasTotais: 10, parcelasPagas: 5,
      status: 'Em dia', responsavel: 'Giovanni'
    });

    const before = resumoDividas(state, 'Giovanni').total.saldoDevedor;
    state.dividas[0].parcelasPagas = 8;
    const after = resumoDividas(state, 'Giovanni').total.saldoDevedor;
    assert.ok(after < before);

    state.dividas[0].parcelasPagas = 10;
    state.dividas[0].status = 'Quitada';
    assertMoney(resumoDividas(state, 'Giovanni').total.saldoDevedor, 0);
    assertMoney(kpis(state, { mes: 11, ano: 2026, visao: 'Giovanni' }).totalGastos, 0);
  });

  it('Aba 5 (Investimentos): rentabilidade negativa e % da carteira global preservado ao filtrar', () => {
    const state = createEmptyState();
    state.investimentos.push(
      { id: 'i1', ativo: 'Ação Y', classe: 'Renda Variável Brasil', instituicao: 'XP', totalAportado: 1000, saldoAtual: 800, objetivo: '', responsavel: 'Ana' },
      { id: 'i2', ativo: 'CDB Z', classe: 'Renda Fixa Pós-Fixada', instituicao: 'Inter', totalAportado: 1200, saldoAtual: 1200, objetivo: '', responsavel: 'Giovanni' }
    );

    const ana = investimentosCalc(state, 'Ana');
    assertMoney(ana.rows[0].rendimentoBruto, -200);
    assert.ok(Math.abs(ana.rows[0].rentabilidade - (-0.2)) < 0.001);
    assert.ok(Math.abs(ana.rows[0].pctCarteira - 0.4) < 0.001); // 800 / (800 + 1200)
  });

  it('Aba 6 (Planejamento): transição de status em Provisões e Assinaturas reflete nos totais', () => {
    const state = createEmptyState();
    state.provisoes.push({
      id: 'p1', descricao: 'IPTU', mesPrevisto: 1, valorAnual: 1200, valorReservado: 600,
      status: 'Guardando', responsavel: 'Conjunto'
    });
    state.assinaturas.push({
      id: 'a1', servico: 'Streaming', categoria: 'Lazer', periodicidade: 'Mensal',
      valor: 40, formaPagamento: 'Cartão', diaCobranca: 10, status: 'Ativa', responsavel: 'Conjunto'
    });

    assertMoney(resumoProvisoes(state, 'Todos').totais.mensalAtiva, 100);
    assertMoney(resumoAssinaturas(state, 'Todos').totais.mensalAtivas, 40);

    state.provisoes[0].status = 'Pago';
    state.assinaturas[0].status = 'Cancelar';

    assertMoney(resumoProvisoes(state, 'Todos').totais.mensalAtiva, 0);
    assertMoney(resumoProvisoes(state, 'Todos').totais.reservado, 0);
    assertMoney(resumoAssinaturas(state, 'Todos').totais.mensalAtivas, 0);
  });

  it('Aba 7 (Metas e Patrimônio): status automático, ordenação cronológica e snapshot', () => {
    const today = new Date(2026, 10, 29);
    const state = createEmptyState();
    state.investimentos.push({
      id: 'i1', ativo: 'Tesouro', classe: 'Renda Fixa Pós-Fixada', instituicao: 'BB',
      totalAportado: 5000, saldoAtual: 5500, objetivo: '', responsavel: 'Conjunto'
    });
    state.metas.push({
      id: 'm1', objetivo: 'Viagem', prazo: '2026-12', valorAlvo: 10000, valorGuardado: 4000, responsavel: 'Conjunto'
    });
    state.patrimonio.push(
      { id: 'pt2', periodo: '2026-09', investido: 4000, dividas: 1000, observacao: '' },
      { id: 'pt1', periodo: '2026-08', investido: 3000, dividas: 1200, observacao: '' }
    );

    assert.equal(resumoMetas(state, 'Todos', today).rows[0].status, 'Em Andamento');
    state.metas[0].valorGuardado = 10000;
    assert.equal(resumoMetas(state, 'Todos', today).rows[0].status, 'Concluída');

    const withSnap = registrarSnapshot(state, today);
    const evo = evolucaoPatrimonial(withSnap.patrimonio);
    assert.deepEqual(evo.rows.map((r) => r.periodo), ['2026-08', '2026-09', '2026-11']);
    assertMoney(evo.rows[0].patrimonioLiquido, 1800);
    assertMoney(evo.rows[2].patrimonioLiquido, 5500);
    assertMoney(evo.variacaoAcumulada, 3700);
  });

  it('Backup JSON (Exportar / Importar) e Reset entre modos produção e teste', () => {
    const map = new Map();
    const storage = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v))
    };

    const original = createSeed();
    const exportedJson = JSON.stringify(original);
    const imported = validateImport(JSON.parse(exportedJson));
    assert.equal(imported.ok, true);

    saveState(imported.state, storage, 'ofm:data:v1');
    const reloaded = loadState(storage, createEmptyState, 'ofm:data:v1');
    assert.equal(reloaded.receitas.length, 5);

    // Simula "Limpar Dados" da versão de produção
    saveState(createEmptyState(), storage, 'ofm:data:v1');
    const cleared = loadState(storage, createEmptyState, 'ofm:data:v1');
    assert.equal(cleared.receitas.length, 0);
    assert.equal(cleared.tetos.Moradia, 2800);
  });

  it('separa Salário CLT/PJ de Vale (VR/VA), desconta VR/VA por categoria escolhida e projeta despesa fixa', () => {
    const state = createEmptyState();
    state.receitas.push(
      {
        id: 'r-clt', responsavel: 'Ana', data: '2026-12-05', descricao: 'Empresa A',
        categoria: 'Salário - CLT - Líquido', valor: 6000, status: 'Recebido', mesRef: 12, anoRef: 2026
      },
      {
        id: 'r-pj', responsavel: 'Giovanni', data: '2026-12-10', descricao: 'Consultoria',
        categoria: 'Salário - PJ - Líquido', valor: 4000, status: 'Recebido', mesRef: 12, anoRef: 2026
      },
      {
        id: 'r-va', responsavel: 'Ana', data: '2026-12-01', descricao: 'Cartão Flash',
        categoria: CATEGORIA_VA_VR, valor: 1200, status: 'Recebido', mesRef: 12, anoRef: 2026
      }
    );
    state.despesas.push(
      {
        id: 'd-merc', responsavel: 'Conjunto', data: '2026-12-03', descricao: 'Mercado',
        categoria: 'Alimentação', formaPagamento: FORMA_PAGAMENTO_VA_VR, valor: 750,
        status: 'Pago', mesRef: 12, anoRef: 2026
      },
      {
        id: 'd-tab', responsavel: 'Giovanni', data: '2026-12-04', descricao: 'Tabacaria',
        categoria: 'Lazer & Estilo de Vida', formaPagamento: FORMA_PAGAMENTO_VA_VR, valor: 150,
        status: 'Pago', mesRef: 12, anoRef: 2026
      },
      {
        id: 'd-alug', responsavel: 'Conjunto', data: '2026-12-02', descricao: 'Aluguel',
        categoria: 'Moradia', formaPagamento: 'Boleto', valor: 2500,
        status: 'Pago', mesRef: 12, anoRef: 2026, recorrente: true
      }
    );

    const kDez = kpis(state, { mes: 12, ano: 2026, visao: 'Todos' });
    assertMoney(kDez.totalReceitas, 11200);
    assertMoney(kDez.receitasConta, 10000);
    assertMoney(kDez.receitasVale, 1200);
    assertMoney(kDez.gastosVale, 900);
    assertMoney(kDez.saldoVale, 300);
    assertMoney(kDez.saldoConta, 7500);
    assertMoney(kDez.saldoLiquido, 7800);

    const catsDez = gastosPorCategoria(state, { mes: 12, ano: 2026, visao: 'Todos' }).rows;
    const lazer = catsDez.find((c) => c.categoria === 'Lazer & Estilo de Vida');
    const alim = catsDez.find((c) => c.categoria === 'Alimentação');
    assertMoney(lazer.totalGasto, 150);
    assertMoney(lazer.gastoVale, 150);
    assertMoney(alim.totalGasto, 750);
    assertMoney(alim.gastoVale, 750);

    // Em Jan/2027: CLT, PJ, VA/VR e Aluguel Fixo repetem automaticamente
    const kJan = kpis(state, { mes: 1, ano: 2027, visao: 'Todos' });
    assertMoney(kJan.receitasConta, 10000);
    assertMoney(kJan.receitasVale, 1200);
    assertMoney(kJan.totalGastos, 2500);
  });
});
