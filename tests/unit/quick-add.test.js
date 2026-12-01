import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuickDespesa,
  buildQuickReceita,
  buildQuickLancamentoCartao
} from '../../client/app/quick-add.js';
import { createEmptyState, CATEGORIA_VA_VR, FORMA_PAGAMENTO_VA_VR } from '../../client/app/schema.js';
import { validateImport } from '../../client/app/storage.js';

describe('quick-add.js', () => {
  it('buildQuickDespesa deriva mesRef e anoRef da data, define status Pago padrão e fallback para data inválida', () => {
    const item = buildQuickDespesa({
      descricao: 'Café da tarde',
      valor: 25.5,
      categoria: 'Alimentação',
      formaPagamento: 'PIX',
      responsavel: 'Ana',
      data: '2026-12-03'
    });

    assert.ok(item.id.startsWith('desp-'));
    assert.equal(item.mesRef, 12);
    assert.equal(item.anoRef, 2026);
    assert.equal(item.status, 'Pago');
    assert.equal(item.valor, 25.5);

    const pendente = buildQuickDespesa({
      descricao: 'Boleto',
      valor: 120,
      categoria: 'Moradia',
      formaPagamento: 'Boleto',
      responsavel: 'Conjunto',
      data: '2026-12-10',
      status: 'Pendente'
    });
    assert.equal(pendente.status, 'Pendente');

    const fallback = buildQuickDespesa({
      descricao: 'Fallback',
      valor: 10,
      categoria: 'Outros',
      formaPagamento: 'Débito',
      responsavel: 'Conjunto',
      data: 'invalida'
    });
    assert.ok(fallback.mesRef >= 1 && fallback.mesRef <= 12);
    assert.ok(fallback.anoRef >= 2024);
  });

  it('buildQuickReceita deriva mesRef e anoRef da data e preserva status', () => {
    const item = buildQuickReceita({
      descricao: 'Freela',
      valor: 1500,
      categoria: 'Renda Extra',
      responsavel: 'Giovanni',
      data: '2026-05-10'
    });

    assert.ok(item.id.startsWith('rec-'));
    assert.equal(item.mesRef, 5);
    assert.equal(item.anoRef, 2026);
    assert.equal(item.status, 'Recebido');
  });

  it('buildQuickLancamentoCartao define À Vista para 1x/<=0 e Ativa para múltiplas parcelas, compatível com validateImport', () => {
    const aVista = buildQuickLancamentoCartao({
      descricao: 'Almoço',
      valorParcela: 60,
      cartaoId: 'card-nubank',
      totalParcelas: 1,
      categoria: 'Alimentação',
      responsavel: 'Conjunto',
      data: '2026-11-29'
    });
    assert.equal(aVista.parcelaAtual, 1);
    assert.equal(aVista.totalParcelas, 1);
    assert.equal(aVista.status, 'À Vista');

    const zeroParcelas = buildQuickLancamentoCartao({
      descricao: 'Lanche',
      valorParcela: 20,
      cartaoId: 'card-nubank',
      totalParcelas: 0,
      categoria: 'Alimentação',
      responsavel: 'Ana',
      data: '2026-11-29'
    });
    assert.equal(zeroParcelas.totalParcelas, 1);
    assert.equal(zeroParcelas.status, 'À Vista');

    const parcelado = buildQuickLancamentoCartao({
      descricao: 'Notebook',
      valorParcela: 450,
      cartaoId: 'card-xp',
      totalParcelas: 10,
      categoria: 'Eletrônicos',
      responsavel: 'Ana',
      data: '2026-11-29'
    });
    assert.equal(parcelado.parcelaAtual, 1);
    assert.equal(parcelado.totalParcelas, 10);
    assert.equal(parcelado.status, 'Ativa');

    // Garante que registros gerados pelo fluxo rápido passam na validação estrita de importação
    const state = createEmptyState();
    state.cartoes.push({
      id: 'card-xp',
      nome: 'XP Visa Infinite',
      limite: 10000,
      diaFechamento: 5,
      diaVencimento: 12,
      responsavel: 'Conjunto'
    });
    state.despesas.push(
      buildQuickDespesa({
        descricao: 'Mercado',
        valor: 100,
        categoria: 'Alimentação',
        formaPagamento: 'PIX',
        responsavel: 'Conjunto',
        data: '2026-11-29'
      }),
      buildQuickDespesa({
        descricao: 'Tabacaria',
        valor: 85,
        categoria: 'Lazer & Estilo de Vida',
        formaPagamento: FORMA_PAGAMENTO_VA_VR,
        responsavel: 'Giovanni',
        data: '2026-11-29'
      }),
      buildQuickDespesa({
        descricao: 'Internet',
        valor: 120,
        categoria: 'Moradia',
        formaPagamento: 'Dinheiro',
        responsavel: 'Conjunto',
        data: '2026-11-29',
        recorrente: true
      })
    );
    state.receitas.push(
      buildQuickReceita({
        descricao: 'Salário CLT',
        valor: 5000,
        categoria: 'Salário - CLT - Líquido',
        responsavel: 'Ana',
        data: '2026-11-05'
      }),
      buildQuickReceita({
        descricao: 'Salário PJ',
        valor: 4000,
        categoria: 'Salário - PJ - Líquido',
        responsavel: 'Giovanni',
        data: '2026-11-10'
      }),
      buildQuickReceita({
        descricao: 'Benefício VR/VA',
        valor: 1100,
        categoria: CATEGORIA_VA_VR,
        responsavel: 'Ana',
        data: '2026-11-01'
      })
    );
    state.lancamentos.push(parcelado);
    const validated = validateImport(state);
    assert.equal(validated.ok, true);
    assert.equal(validated.state.despesas[2].recorrente, true);
  });
});
