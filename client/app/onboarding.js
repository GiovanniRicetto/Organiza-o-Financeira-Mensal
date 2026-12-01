import { h, icon, mdButton } from './ui.js';

export const HELP_STEPS = [
  {
    id: 'filtros',
    tab: 'resumo',
    icon: 'filter_alt',
    title: '1. Botão Flutuante de Filtros',
    summary: 'Toque no botão flutuante de filtro no canto inferior direito para escolher Mês, Ano e Visualização.',
    detail:
      'Todos os cartões indicadores (KPIs), tabelas e gráficos respondem imediatamente aos filtros selecionados (Todos, Ana, Giovanni ou Conjunto). O resumo do filtro ativo aparece no topo e fica salvo neste dispositivo.'
  },
  {
    id: 'fab',
    tab: 'resumo',
    icon: 'add_circle',
    title: '2. Botão + Flutuante (Inserção Rápida)',
    summary: 'Use o botão + no canto inferior direito para lançar gastos e receitas em segundos.',
    detail:
      'De qualquer aba, toque no botão + para abrir o menu rápido e preencher formulários simplificados de Despesa, Receita, Compra no Cartão, Dívida, Investimento, Provisão, Assinatura ou Meta.'
  },
  {
    id: 'resumo',
    tab: 'resumo',
    icon: 'dashboard',
    title: '3. Resumo, Vale (VR/VA) e Tetos por Categoria',
    summary: 'Acompanhe a renda do mês todo, Salário em Conta, saldo exclusivo do Vale (VR/VA) e metas de gasto.',
    detail:
      'Na aba Resumo, veja a renda do mês todo (Salário + Vale) separada do saldo em conta e do saldo disponível do Vale (VR/VA). Edite Meta / Teto (R$) inline na tabela: despesas no VR/VA somam no teto da categoria escolhida. Gastos no Cartão não são duplicados.'
  },
  {
    id: 'entradas',
    tab: 'entradas',
    icon: 'swap_vert',
    title: '4. Entradas, Vale (VR/VA) e Despesas Fixas',
    summary: 'Registre Salário CLT/PJ Líquido, Vale (VR/VA), despesas fixas mensais e pagamentos em PIX, Dinheiro, Débito, Boleto ou VR/VA.',
    detail:
      'Use + Nova Receita, + Novo Vale (VR/VA) ou + Nova Despesa. Receitas de Salário CLT/PJ, Vale e Despesas Fixas repetem mensalmente e podem ser encerradas ou reajustadas a partir de qualquer mês sem perder o histórico.'
  },
  {
    id: 'cartao',
    tab: 'cartao',
    icon: 'credit_card',
    title: '5. Cartões de Crédito, Fechamento e Parcelas',
    summary: 'Controle limite disponível, fatura por dia de fechamento e compras parceladas.',
    detail:
      'Cadastre seus cartões informando o Dia de Fechamento: compras feitas no dia do fechamento ou após caem automaticamente na fatura do mês seguinte. Ao virar o mês, use "Avançar Mês das Parcelas" sem perder o histórico dos meses passados.'
  },
  {
    id: 'dividas-invest-plan',
    tab: 'planejamento',
    icon: 'event_note',
    title: '6. Planejamento 2.0, Assinaturas e Provisões',
    summary: 'Compare sua renda com os tetos, acompanhe assinaturas automáticas e provisões anuais.',
    detail:
      'Em Planejamento, veja se os tetos cabem na renda do mês, acompanhe o aporte mensal sugerido para cada provisão anual e cadastre assinaturas recorrentes (que entram automaticamente no orçamento, evitando duplicidade caso já constem na fatura).'
  },
  {
    id: 'metas-backup',
    tab: 'metas',
    icon: 'flag',
    title: '7. Metas, Patrimônio e Sincronização',
    summary: 'Acompanhe sua evolução patrimonial, aporte mensal nas metas e backup JSON.',
    detail:
      'Em Metas e Patrimônio, acompanhe quanto guardar por mês até o prazo e registre o snapshot mensal. Seus dados sincronizam automaticamente com o banco na nuvem (quando configurado) com proteção contra conflitos entre dispositivos, além de suportar Exportar/Importar JSON.'
  }
];

function getDefaultStorage() {
  return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
}

/**
 * Indica se o compass de primeiro uso ainda não foi concluído/dispensado.
 */
export function shouldShowOnboarding(storage = getDefaultStorage(), key = 'ofm:onboarding:v1') {
  if (!storage) return false;
  try {
    return storage.getItem(key) !== 'seen';
  } catch {
    return false;
  }
}

/**
 * Marca o compass de primeiro uso como visualizado no navegador atual.
 */
export function markOnboardingSeen(storage = getDefaultStorage(), key = 'ofm:onboarding:v1') {
  if (!storage) return false;
  try {
    storage.setItem(key, 'seen');
    return true;
  } catch {
    return false;
  }
}

/**
 * Abre o modal interativo do Compass de Primeiro Uso passo a passo.
 */
export function startOnboardingTour({ onNavigateTab = null, onComplete = null } = {}) {
  let stepIdx = 0;
  let completed = false;
  const total = HELP_STEPS.length;

  const dialog = h('md-dialog', { className: 'md-form-dialog tour-dialog' });
  const headlineEl = h('div', { slot: 'headline', className: 'tour-headline' });
  const counterEl = h('span', { className: 'tour-step-counter' });
  const progEl = h('md-linear-progress', { className: 'ok' });
  const iconWrap = h('div', { className: 'tour-step-icon' });
  const summaryEl = h('p', { className: 'tour-summary' });
  const detailEl = h('p', { className: 'tour-detail' });

  const prevBtn = mdButton({
    variant: 'text',
    label: 'Anterior',
    icon: 'arrow_back',
    onClick: () => {
      if (stepIdx > 0) {
        stepIdx -= 1;
        renderStep();
      }
    }
  });

  const skipBtn = mdButton({
    variant: 'text',
    label: 'Pular',
    onClick: () => {
      completed = true;
      onComplete?.();
      dialog.close();
    }
  });

  const nextBtn = mdButton({
    variant: 'filled',
    label: 'Próximo',
    icon: 'arrow_forward',
    onClick: () => {
      if (stepIdx < total - 1) {
        stepIdx += 1;
        renderStep();
      } else {
        completed = true;
        onComplete?.();
        dialog.close();
      }
    }
  });

  function renderStep() {
    const step = HELP_STEPS[stepIdx];
    headlineEl.textContent = step.title;
    counterEl.textContent = `Passo ${stepIdx + 1} de ${total}`;
    progEl.value = (stepIdx + 1) / total;
    iconWrap.replaceChildren(icon(step.icon));
    summaryEl.textContent = step.summary;
    detailEl.textContent = step.detail;

    prevBtn.disabled = stepIdx === 0;
    const nextIcon = nextBtn.querySelector('md-icon');
    const isLast = stepIdx === total - 1;
    if (nextIcon) nextIcon.textContent = isLast ? 'check' : 'arrow_forward';
    nextBtn.replaceChildren(
      nextIcon || h('md-icon', { slot: 'icon' }, isLast ? 'check' : 'arrow_forward'),
      isLast ? 'Concluir' : 'Próximo'
    );

    if (onNavigateTab && step.tab) {
      onNavigateTab(step.tab);
    }
  }

  dialog.append(
    headlineEl,
    h(
      'div',
      { slot: 'content', className: 'tour-body' },
      h('div', { className: 'tour-progress-row' }, counterEl, progEl),
      h(
        'div',
        { className: 'tour-hero' },
        iconWrap,
        summaryEl
      ),
      detailEl
    ),
    h(
      'div',
      { slot: 'actions', className: 'tour-actions' },
      skipBtn,
      h('div', { className: 'tour-nav-btns' }, prevBtn, nextBtn)
    )
  );

  dialog.addEventListener('closed', () => {
    if (!completed) {
      onComplete?.();
    }
    dialog.remove();
  });

  document.body.appendChild(dialog);
  renderStep();
  dialog.show();
}

/**
 * Abre a sessão completa de Ajuda passo a passo, com opção de reiniciar o Tour Guiado.
 */
export function openHelpDialog({ onStartTour = null, onNavigateTab = null } = {}) {
  const dialog = h('md-dialog', { className: 'md-form-dialog help-dialog' });

  const list = h(
    'div',
    { className: 'help-steps-list' },
    HELP_STEPS.map((step) =>
      h(
        'div',
        { className: 'help-step-item' },
        h('div', { className: 'help-step-badge' }, icon(step.icon)),
        h(
          'div',
          { className: 'help-step-content' },
          h('h3', { className: 'help-step-title' }, step.title),
          h('p', { className: 'help-step-summary' }, step.summary),
          h('p', { className: 'help-step-detail' }, step.detail),
          onNavigateTab
            ? mdButton({
                variant: 'text',
                label: 'Ir para esta aba',
                icon: 'open_in_new',
                onClick: () => {
                  onNavigateTab(step.tab);
                  dialog.close();
                }
              })
            : null
        )
      )
    )
  );

  dialog.append(
    h('div', { slot: 'headline' }, 'Ajuda — Passo a Passo de Utilização'),
    h('div', { slot: 'content', className: 'help-body' }, list),
    h(
      'div',
      { slot: 'actions' },
      onStartTour
        ? mdButton({
            variant: 'tonal',
            label: 'Iniciar Tour Guiado',
            icon: 'explore',
            onClick: () => {
              dialog.close();
              onStartTour();
            }
          })
        : null,
      mdButton({
        variant: 'filled',
        label: 'Fechar',
        onClick: () => dialog.close()
      })
    )
  );

  dialog.addEventListener('closed', () => {
    dialog.remove();
  });

  document.body.appendChild(dialog);
  dialog.show();
}
