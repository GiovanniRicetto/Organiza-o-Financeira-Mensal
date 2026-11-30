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
    title: '3. Resumo e Tetos por Categoria',
    summary: 'Acompanhe o saldo mensal, barras de progresso e edite suas metas de gasto.',
    detail:
      'Na aba Resumo, edite o campo Meta / Teto (R$) diretamente na tabela. As barras mudam de cor automaticamente: verde (< 80%), amarelo (80%–99%) e vermelho (≥ 100%). Gastos no Cartão não são duplicados.'
  },
  {
    id: 'entradas',
    tab: 'entradas',
    icon: 'swap_vert',
    title: '4. Entradas e Gastos',
    summary: 'Registre salários, rendas extras e pagamentos em PIX, Boleto, Débito ou Cartão.',
    detail:
      'Use o botão + Nova Receita ou + Nova Despesa, ou edite/exclua linhas pelas ações da tabela. Marque "Mostrar todos os lançamentos" para visualizar movimentações de outros meses.'
  },
  {
    id: 'cartao',
    tab: 'cartao',
    icon: 'credit_card',
    title: '5. Cartões de Crédito e Parcelas',
    summary: 'Controle limite disponível, fatura atual e compras parceladas.',
    detail:
      'Cadastre primeiro seus cartões em + Novo Cartão. Ao virar o mês, clique em "Avançar Mês das Parcelas" para somar +1 nas compras ativas e quitar automaticamente as compras À Vista ou finalizadas.'
  },
  {
    id: 'dividas-invest-plan',
    tab: 'dividas',
    icon: 'account_balance',
    title: '6. Dívidas, Investimentos e Planejamento',
    summary: 'Monitore saldo devedor, rentabilidade e provisões para gastos anuais.',
    detail:
      'Em Dívidas Ativas, o saldo devedor é calculado por Valor Presente conforme juros e parcelas restantes. Em Investimentos, acompanhe rendimento e alocação. Em Planejamento, provisões "Guardando" integram o Resumo automaticamente.'
  },
  {
    id: 'metas-backup',
    tab: 'metas',
    icon: 'flag',
    title: '7. Metas, Patrimônio e Backup JSON',
    summary: 'Acompanhe sua evolução patrimonial e exporte backups entre dispositivos.',
    detail:
      'Em Metas e Patrimônio, clique em "Registrar Snapshot do Mês Atual" para salvar a foto mensal de investimentos e dívidas. Como os dados ficam no navegador deste dispositivo, use "Exportar JSON" e "Importar JSON" no topo para fazer backup ou sincronizar entre celular e PC.'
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
