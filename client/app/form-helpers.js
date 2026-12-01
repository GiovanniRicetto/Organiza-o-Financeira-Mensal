import {
  CATEGORIA_VA_VR,
  FORMA_PAGAMENTO_VA_VR,
  isReceitaRecorrente,
  isReceitaBeneficio
} from './schema.js';
import { formatBRL, monthName, parseISODateParts } from './format.js';
import { calcValorParcela, totaisAba2 } from './calc.js';

/**
 * Sincroniza mesRef e anoRef quando o campo `data` é alterado em formulários.
 */
export async function syncMesAnoFromDate(fieldName, val, inputs) {
  if (fieldName !== 'data') return;
  const parts = parseISODateParts(val);
  if (!parts) return;
  const mesInput = inputs.get('mesRef');
  const anoInput = inputs.get('anoRef');
  if (mesInput) {
    if (mesInput.updateComplete) await mesInput.updateComplete;
    mesInput.value = String(parts.mes);
  }
  if (anoInput) {
    anoInput.value = String(parts.ano);
  }
}

/**
 * Retorna texto de orientação contextual para formulários de Receita.
 */
export function computeReceitaHint(categoria) {
  if (isReceitaBeneficio(categoria)) {
    return 'Cartão Benefício (VR/VA): entra no saldo exclusivo de Vale (não soma no dinheiro em conta) e permanece ativo nos meses seguintes até encerramento/exclusão.';
  }
  if (isReceitaRecorrente(categoria)) {
    return 'Salário Líquido recorrente: permanece ativo automaticamente todos os meses seguintes até encerramento/exclusão.';
  }
  return '';
}

/**
 * Sincroniza Tipo de Recebimento <-> Categoria e habilitação de fimVigencia em formulários de Receita.
 */
export async function syncReceitaFields(fieldName, val, inputs, setHint) {
  await syncMesAnoFromDate(fieldName, val, inputs);

  const tipoEl = inputs.get('tipoRecebimento');
  const catEl = inputs.get('categoria');
  const fimEl = inputs.get('fimVigencia');

  if (fieldName === 'tipoRecebimento' && catEl) {
    if (catEl.updateComplete) await catEl.updateComplete;
    if (val === 'beneficio') {
      catEl.value = CATEGORIA_VA_VR;
    } else if (val === 'conta' && isReceitaBeneficio(catEl.value)) {
      catEl.value = 'Salário - CLT - Líquido';
    }
  } else if (fieldName === 'categoria' && tipoEl) {
    if (tipoEl.updateComplete) await tipoEl.updateComplete;
    tipoEl.value = isReceitaBeneficio(val) ? 'beneficio' : 'conta';
  }

  const currentCat = catEl?.value || val;
  if (fimEl) {
    const rec = isReceitaRecorrente(currentCat);
    fimEl.disabled = !rec;
    if (!rec) fimEl.value = '';
  }

  if (setHint) {
    setHint(computeReceitaHint(currentCat));
  }
}

/**
 * Retorna texto de orientação contextual para formulários de Despesa (Cartão, VR/VA e Fixa Mensal).
 */
export function computeDespesaHint(state, { formaPagamento, mesRef, anoRef, visao, recorrente }) {
  if (formaPagamento === 'Cartão de Crédito') {
    return 'Aviso: despesas marcadas como "Cartão de Crédito" NÃO somam no Resumo nem no total efetivo de gastos para evitar duplicidade. Para compor a fatura e os tetos, lance na aba Cartão de Crédito.';
  }
  if (formaPagamento === FORMA_PAGAMENTO_VA_VR) {
    const mes = Number(mesRef) || new Date().getMonth() + 1;
    const ano = Number(anoRef) || new Date().getFullYear();
    const t = totaisAba2(state, { mes, ano, visao: visao || 'Todos' });
    return `Cartão Benefício (VR/VA): será descontado do saldo de Vale em ${monthName(mes)}/${ano} (Saldo atual: ${formatBRL(t.saldoVale)} · Recebido: ${formatBRL(t.receitasVale)} · Gasto: ${formatBRL(t.gastosVale)}).`;
  }
  if (recorrente) {
    return 'Despesa Fixa Mensal: repetirá automaticamente todos os meses seguintes até o fim da vigência ou encerramento.';
  }
  return '';
}

/**
 * Sincroniza campos dinâmicos e hints em formulários de Despesa.
 */
export async function syncDespesaFields({ state, fieldName, val, inputs, setHint, filters }) {
  await syncMesAnoFromDate(fieldName, val, inputs);

  const forma = inputs.get('formaPagamento')?.value;
  const mesRef = Number(inputs.get('mesRef')?.value) || Number(filters?.mes) || (new Date().getMonth() + 1);
  const anoRef = Number(inputs.get('anoRef')?.value) || Number(filters?.ano) || new Date().getFullYear();
  const visao = inputs.get('responsavel')?.value || filters?.visao || 'Todos';
  const recModo = inputs.get('recorrenteModo')?.value;
  const recorrente = recModo === 'mensal';

  const fimEl = inputs.get('fimVigencia');
  if (fimEl) {
    fimEl.disabled = !recorrente;
    if (!recorrente) fimEl.value = '';
  }

  if (setHint) {
    setHint(
      computeDespesaHint(state, {
        formaPagamento: forma,
        mesRef,
        anoRef,
        visao,
        recorrente
      })
    );
  }
}

/**
 * Calcula mensagem de fechamento e resumo do parcelamento para formulários de Cartão.
 */
export function computeCartaoHint(cartoes, dataStr, cartaoId, totalParcelas, valorParcela = 0) {
  const msgs = [];
  const parts = parseISODateParts(dataStr);
  const cartao = (cartoes || []).find((c) => c.id === cartaoId);
  if (parts && cartao && parts.dia >= cartao.diaFechamento) {
    msgs.push(`Compra no dia ou após o fechamento (dia ${cartao.diaFechamento}): 1ª parcela será projetada na fatura do mês seguinte.`);
  }
  const total = Math.max(1, Number(totalParcelas) || 1);
  const vp = Number(valorParcela);
  if (total > 1) {
    if (Number.isFinite(vp) && vp > 0) {
      msgs.push(`${total}x de ${formatBRL(vp)} (Total: ${formatBRL(total * vp)}). Parcelas projetadas nos meses seguintes.`);
    } else {
      msgs.push('Parcelas projetadas automaticamente nos meses seguintes.');
    }
  }
  return msgs.join(' ');
}

/**
 * Sincroniza Valor Total <-> Valor da Parcela <-> Total Parcelas e Status em compras no cartão.
 */
export async function syncCartaoFields(cartoes, fieldName, inputs, setHint) {
  const totalParcelasEl = inputs.get('totalParcelas');
  const valorTotalEl = inputs.get('valorTotal');
  const valorParcelaEl = inputs.get('valorParcela');
  const statusEl = inputs.get('status');
  const dataEl = inputs.get('data');
  const cartaoEl = inputs.get('cartaoId');

  const n = Math.max(1, Number(totalParcelasEl?.value) || 1);

  if (fieldName === 'valorTotal' && valorTotalEl && valorParcelaEl) {
    const raw = String(valorTotalEl.value ?? '').trim();
    const vt = Number(raw);
    if (raw !== '' && Number.isFinite(vt) && vt >= 0) {
      valorParcelaEl.value = calcValorParcela(vt, n).toFixed(2);
    }
  } else if (fieldName === 'valorParcela' && valorTotalEl && valorParcelaEl) {
    const raw = String(valorParcelaEl.value ?? '').trim();
    const vp = Number(raw);
    if (raw !== '' && Number.isFinite(vp) && vp >= 0) {
      valorTotalEl.value = (Math.round(vp * n * 100) / 100).toFixed(2);
    }
  } else if (fieldName === 'totalParcelas') {
    const rawTotal = String(valorTotalEl?.value ?? '').trim();
    const vt = Number(rawTotal);
    const rawParc = String(valorParcelaEl?.value ?? '').trim();
    const vp = Number(rawParc);
    if (valorTotalEl && valorParcelaEl) {
      if (rawTotal !== '' && Number.isFinite(vt) && vt > 0) {
        valorParcelaEl.value = calcValorParcela(vt, n).toFixed(2);
      } else if (rawParc !== '' && Number.isFinite(vp) && vp >= 0) {
        valorTotalEl.value = (Math.round(vp * n * 100) / 100).toFixed(2);
      }
    }
    if (statusEl && Number.isInteger(Number(totalParcelasEl?.value)) && n >= 1) {
      if (statusEl.updateComplete) await statusEl.updateComplete;
      if (n > 1 && statusEl.value === 'À Vista') {
        statusEl.value = 'Ativa';
      } else if (n === 1 && statusEl.value === 'Ativa') {
        statusEl.value = 'À Vista';
      }
    }
  }

  if (setHint) {
    setHint(
      computeCartaoHint(
        cartoes,
        dataEl?.value,
        cartaoEl?.value,
        totalParcelasEl?.value,
        valorParcelaEl?.value
      )
    );
  }
}

/**
 * Retorna aviso complementar quando um lançamento foi salvo fora do mês/ano filtrado.
 */
export function buildOutOfFilterSuffix(mesRef, anoRef, filters) {
  const fMes = Number(filters?.mes);
  const fAno = Number(filters?.ano);
  if (Number.isInteger(fMes) && Number(mesRef) !== fMes) {
    return ' (altere o filtro de mês/ano para visualizar)';
  }
  if (Number.isInteger(fAno) && Number(anoRef) !== fAno) {
    return ' (altere o filtro de mês/ano para visualizar)';
  }
  return '';
}
