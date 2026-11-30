import './material.js';
import { MESES } from './schema.js';
import {
  DATA_KEY,
  FILTERS_KEY,
  loadState,
  saveState,
  loadFilters,
  saveFilters,
  validateImport
} from './storage.js';
import { destroyCharts } from './charts.js';
import { getAvailableYears } from './calc.js';
import { h, confirmDialog, confirmPhraseDialog, toast } from './ui.js';
import { openQuickAdd } from './quick-add.js';
import {
  shouldShowOnboarding,
  markOnboardingSeen,
  startOnboardingTour,
  openHelpDialog
} from './onboarding.js';
import { render as renderResumo } from './tabs/resumo.js';
import { render as renderEntradas } from './tabs/entradas.js';
import { render as renderCartao } from './tabs/cartao.js';
import { render as renderDividas } from './tabs/dividas.js';
import { render as renderInvestimentos } from './tabs/investimentos.js';
import { render as renderPlanejamento } from './tabs/planejamento.js';
import { render as renderMetas } from './tabs/metas.js';

const TAB_KEYS = [
  'resumo',
  'entradas',
  'cartao',
  'dividas',
  'investimentos',
  'planejamento',
  'metas'
];

const TABS = {
  resumo: renderResumo,
  entradas: renderEntradas,
  cartao: renderCartao,
  dividas: renderDividas,
  investimentos: renderInvestimentos,
  planejamento: renderPlanejamento,
  metas: renderMetas
};

export function startApp({
  mode = 'production',
  createDefaultState,
  dataKey = DATA_KEY,
  filtersKey = FILTERS_KEY
}) {
  const isTest = mode === 'test';
  let state = loadState(undefined, createDefaultState, dataKey);
  let filters = loadFilters(undefined, filtersKey);

  const mainEl = document.getElementById('app-main');
  const mesSelect = document.getElementById('filter-mes');
  const anoSelect = document.getElementById('filter-ano');
  const visaoSelect = document.getElementById('filter-visao');
  const tabsEl = document.getElementById('tabs');
  const brandGroup = document.querySelector('.brand-group');

  const btnSettings = document.getElementById('btn-settings');
  const settingsMenu = document.getElementById('settings-menu');
  const btnExport = document.getElementById('btn-export');
  const btnImport = document.getElementById('btn-import');
  const inputImport = document.getElementById('input-import');
  const btnReset = document.getElementById('btn-reset');
  const btnHelp = document.getElementById('btn-help');
  const btnLogout = document.getElementById('btn-logout');

  const fabBtn = document.getElementById('fab-quick-add');
  const fabMenu = document.getElementById('fab-menu');
  const fabFilterBtn = document.getElementById('fab-filter');
  const filterPanel = document.getElementById('filter-panel');
  const filterSummaryEl = document.getElementById('active-filter-summary');
  const storagePillEl = document.getElementById('storage-status-pill');
  const fabBackdrop = document.getElementById('fab-backdrop');

  let cloudEnabled = false;
  let cloudVersion = null;
  let syncTimer = null;
  let localDirty = false;
  let resolvingConflict = false;
  const pendingSyncKey = `${dataKey}:pendingSync`;

  function hasPendingSync() {
    try {
      return localStorage.getItem(pendingSyncKey) === '1';
    } catch {
      return false;
    }
  }

  function setPendingSync(flag) {
    try {
      if (flag) {
        localStorage.setItem(pendingSyncKey, '1');
      } else {
        localStorage.removeItem(pendingSyncKey);
      }
    } catch {
      // ignora indisponibilidade de storage
    }
  }

  function setStoragePill(text) {
    if (storagePillEl) {
      storagePillEl.textContent = text;
    }
  }

  function hasAnyUserData(s) {
    return (
      s.receitas.length > 0 ||
      s.despesas.length > 0 ||
      s.cartoes.length > 0 ||
      s.lancamentos.length > 0 ||
      s.dividas.length > 0 ||
      s.investimentos.length > 0 ||
      s.provisoes.length > 0 ||
      s.assinaturas.length > 0 ||
      s.metas.length > 0 ||
      s.patrimonio.length > 0
    );
  }

  async function pushCloudState(snapshot, { keepalive = false, expectedVersion = cloudVersion } = {}) {
    if (!cloudEnabled) return;
    setPendingSync(true);
    setStoragePill('Banco: Sincronizando...');
    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: snapshot, expectedVersion }),
        keepalive
      });
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (res.status === 409) {
        const conflictData = await res.json().catch(() => ({}));
        setStoragePill('Banco: Conflito de versão');
        if (!keepalive && !resolvingConflict && conflictData.current?.state) {
          resolvingConflict = true;
          try {
            const useCloud = await confirmDialog(
              'Atualização em Outro Dispositivo',
              'Os dados na nuvem foram modificados em outro dispositivo desde o último carregamento. Deseja carregar a versão mais recente da nuvem? (Cancelar manterá e sobrescreverá com os dados deste dispositivo.)',
              'Carregar da Nuvem'
            );
            if (useCloud) {
              const validated = validateImport(conflictData.current.state);
              if (validated.ok) {
                state = validated.state;
                cloudVersion = conflictData.current.version ?? null;
                localDirty = false;
                setPendingSync(false);
                saveState(state, undefined, dataKey);
                renderCurrentTab();
                setStoragePill('Banco: Atualizado da nuvem');
                toast('Dados atualizados com a versão mais recente da nuvem.');
                return;
              }
            } else {
              cloudVersion = conflictData.current.version ?? null;
              await pushCloudState(state, { expectedVersion: cloudVersion });
              return;
            }
          } finally {
            resolvingConflict = false;
          }
        }
        return;
      }
      if (!res.ok) {
        setStoragePill('Banco: Erro ao sincronizar');
        if (!keepalive) {
          toast('Erro ao salvar no banco na nuvem; cópia local mantida.', 'error');
        }
        return;
      }
      const savedData = await res.json().catch(() => ({}));
      if (Number.isInteger(savedData.version)) {
        cloudVersion = savedData.version;
      }
      localDirty = false;
      setPendingSync(false);
      const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      setStoragePill(`Banco: Postgres (${nowStr})`);
    } catch {
      setStoragePill('Armazenamento: Local (offline)');
      if (!keepalive) {
        toast('Sem conexão com o banco na nuvem; alteração salva localmente.', 'error');
      }
    }
  }

  function scheduleCloudSync(snapshot) {
    if (!cloudEnabled) return;
    setPendingSync(true);
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      pushCloudState(snapshot);
    }, 250);
  }

  async function initCloudSync() {
    try {
      const res = await fetch('/api/state');
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!data.configured) {
        setPendingSync(false);
        setStoragePill('Armazenamento: Local');
        return;
      }

      cloudEnabled = true;
      cloudVersion = Number.isInteger(data.version) ? data.version : 0;
      setStoragePill('Banco: Vercel Postgres');

      if (localDirty || hasPendingSync()) {
        await pushCloudState(state, { expectedVersion: cloudVersion });
        return;
      }

      if (data.state) {
        const validated = validateImport(data.state);
        if (validated.ok) {
          state = validated.state;
          saveState(state, undefined, dataKey);
          renderCurrentTab();
        }
      } else if (hasAnyUserData(state) || isTest) {
        await pushCloudState(state, { expectedVersion: 0 });
      }
    } catch {
      setStoragePill('Armazenamento: Local (offline)');
    }
  }

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !cloudEnabled || localDirty || hasPendingSync() || syncTimer) {
      return;
    }
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = await res.json();
      if (data.configured && data.state && Number.isInteger(data.version) && data.version !== cloudVersion) {
        const validated = validateImport(data.state);
        if (validated.ok) {
          state = validated.state;
          cloudVersion = data.version;
          saveState(state, undefined, dataKey);
          renderCurrentTab();
          setStoragePill('Banco: Sincronizado');
        }
      }
    } catch {
      // ignora falha momentânea de rede
    }
  });

  window.addEventListener('pagehide', () => {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
      pushCloudState(state, { keepalive: true });
    }
  });

  if (isTest && brandGroup && !brandGroup.querySelector('.mode-pill-test')) {
    brandGroup.appendChild(
      h('span', { className: 'mode-pill-test' }, 'MODO TESTE — Dados fictícios')
    );
  }

  if (btnReset) {
    const iconEl = btnReset.querySelector('md-icon');
    if (isTest) {
      if (iconEl) iconEl.textContent = 'restore';
      btnReset.replaceChildren(
        iconEl || h('md-icon', { slot: 'icon' }, 'restore'),
        'Restaurar Exemplo'
      );
    } else {
      if (iconEl) iconEl.textContent = 'delete_sweep';
      btnReset.replaceChildren(
        iconEl || h('md-icon', { slot: 'icon' }, 'delete_sweep'),
        'Limpar Dados'
      );
    }
  }

  function getActiveTab() {
    const hash = window.location.hash.replace(/^#/, '');
    return TABS[hash] ? hash : 'resumo';
  }

  async function syncSelectValue(sel, value) {
    if (sel.updateComplete) {
      await sel.updateComplete;
    }
    sel.value = String(value);
  }

  let mesOptionsReady = false;
  let lastYearsKey = '';

  async function populateMesSelect() {
    if (!mesOptionsReady) {
      mesSelect.replaceChildren(
        ...MESES.map((nome, idx) =>
          h(
            'md-select-option',
            { value: String(idx + 1), selected: filters.mes === idx + 1 },
            h('div', { slot: 'headline' }, nome)
          )
        )
      );
      mesOptionsReady = true;
    }
    await syncSelectValue(mesSelect, filters.mes);
  }

  async function populateAnoSelect() {
    const sorted = getAvailableYears(state);
    if (!Number.isInteger(filters.ano) || !sorted.includes(filters.ano)) {
      filters = { ...filters, ano: new Date().getFullYear() };
    }
    const yearsKey = sorted.join(',');

    if (yearsKey !== lastYearsKey) {
      anoSelect.replaceChildren(
        ...sorted.map((yr) =>
          h(
            'md-select-option',
            { value: String(yr), selected: Number(filters.ano) === yr },
            h('div', { slot: 'headline' }, String(yr))
          )
        )
      );
      lastYearsKey = yearsKey;
    }
    await syncSelectValue(anoSelect, filters.ano);
  }

  function syncTabSelection(activeTab) {
    const idx = TAB_KEYS.indexOf(activeTab);
    if (idx >= 0 && tabsEl.activeTabIndex !== idx) {
      tabsEl.activeTabIndex = idx;
    }
  }

  function updateFilterSummary() {
    if (!filterSummaryEl) return;
    const mesTexto = MESES[filters.mes - 1] || 'Dezembro';
    const anoTexto = filters.ano === 'todos' ? 'Todos os anos' : String(filters.ano);
    const visaoTexto = filters.visao === 'Todos' ? 'Todos (Geral)' : filters.visao;
    filterSummaryEl.textContent = `${mesTexto} · ${anoTexto} · ${visaoTexto}`;
  }

  function renderCurrentTab() {
    const activeTab = getActiveTab();
    syncTabSelection(activeTab);
    populateMesSelect();
    populateAnoSelect();
    syncSelectValue(visaoSelect, filters.visao);
    updateFilterSummary();

    destroyCharts();
    mainEl.replaceChildren();

    const renderer = TABS[activeTab] || renderResumo;
    renderer(mainEl, {
      state,
      filters,
      setState,
      rerender: renderCurrentTab,
      today: new Date()
    });
  }

  function setState(updater) {
    localDirty = true;
    setPendingSync(true);
    state = typeof updater === 'function' ? updater(state) : updater;
    saveState(state, undefined, dataKey);
    renderCurrentTab();
    scheduleCloudSync(state);
  }

  mesSelect.addEventListener('change', () => {
    const val = Number(mesSelect.value);
    if (!Number.isInteger(val) || val < 1 || val > 12) return;
    filters = { ...filters, mes: val };
    saveFilters(filters, undefined, filtersKey);
    renderCurrentTab();
  });

  anoSelect.addEventListener('change', () => {
    const num = Number(anoSelect.value);
    if (!Number.isInteger(num) || num < 1900 || num > 2100) return;
    filters = { ...filters, ano: num };
    saveFilters(filters, undefined, filtersKey);
    renderCurrentTab();
  });

  visaoSelect.addEventListener('change', () => {
    if (!visaoSelect.value) return;
    filters = { ...filters, visao: visaoSelect.value };
    saveFilters(filters, undefined, filtersKey);
    renderCurrentTab();
  });

  tabsEl.addEventListener('change', () => {
    const key = TAB_KEYS[tabsEl.activeTabIndex];
    if (!key) return;
    if (window.location.hash !== `#${key}`) {
      window.location.hash = `#${key}`;
    }
  });

  window.addEventListener('hashchange', renderCurrentTab);

  // Re-renderiza gráficos ao alternar o tema claro/escuro do dispositivo
  const darkMedia = window.matchMedia?.('(prefers-color-scheme: dark)');
  if (darkMedia && typeof darkMedia.addEventListener === 'function') {
    darkMedia.addEventListener('change', renderCurrentTab);
  }

  // Menu da engrenagem no cabeçalho
  const setSettingsOpen = (open) => {
    if (!settingsMenu || !btnSettings) return;
    settingsMenu.hidden = !open;
    btnSettings.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  if (btnSettings && settingsMenu) {
    btnSettings.addEventListener('click', (e) => {
      e.stopPropagation();
      setSettingsOpen(settingsMenu.hidden);
    });

    document.addEventListener('click', (e) => {
      if (!settingsMenu.hidden && !settingsMenu.contains(e.target) && e.target !== btnSettings) {
        setSettingsOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !settingsMenu.hidden) {
        setSettingsOpen(false);
        btnSettings.focus();
      }
    });

    settingsMenu.addEventListener('click', () => {
      setSettingsOpen(false);
    });
  }

  btnExport.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `organizacao-financeira-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('Backup JSON exportado.');
  });

  btnImport.addEventListener('click', () => {
    inputImport.value = '';
    inputImport.click();
  });

  inputImport.addEventListener('change', async () => {
    const file = inputImport.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = validateImport(parsed);
      if (!result.ok) {
        toast(`Arquivo inválido: ${result.errors[0]}`, 'error');
        return;
      }

      const ok = await confirmDialog(
        'Importar Dados JSON',
        'Os dados atuais deste navegador serão substituídos pelo arquivo importado. Deseja continuar?',
        'Importar'
      );
      if (!ok) return;

      setState(result.state);
      toast('Dados importados com sucesso.');
    } catch {
      toast('Não foi possível ler o arquivo JSON.', 'error');
    }
  });

  btnReset.addEventListener('click', async () => {
    if (isTest) {
      const ok = await confirmDialog(
        'Restaurar Dados de Exemplo',
        'Todos os dados salvos atualmente neste navegador serão substituídos pelos dados iniciais de exemplo. Deseja continuar?',
        'Restaurar'
      );
      if (!ok) return;
      setState(createDefaultState());
      toast('Dados de exemplo restaurados.');
    } else {
      const ok = await confirmPhraseDialog({
        title: 'Limpar Dados',
        message:
          'Todos os lançamentos salvos serão apagados, mantendo os tetos padrão das categorias. Para confirmar, digite exatamente: confirmo que desejo limpar',
        phrase: 'confirmo que desejo limpar',
        confirmLabel: 'Limpar Tudo'
      });
      if (!ok) return;
      setState(createDefaultState());
      toast('Dados limpos.');
    }
  });

  btnLogout.addEventListener('click', async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.assign('/login');
    }
  });

  // FABs flutuantes (Filtros Globais e Inserção Rápida)
  if (fabBtn && fabMenu && fabBackdrop) {
    const fabIcon = fabBtn.querySelector('md-icon');
    const filterIcon = fabFilterBtn?.querySelector('md-icon');

    const syncBackdrop = () => {
      const anyOpen = !fabMenu.hidden || (filterPanel && !filterPanel.hidden);
      fabBackdrop.hidden = !anyOpen;
    };

    const setFabOpen = (open) => {
      if (open && filterPanel) {
        setFilterOpen(false);
      }
      fabMenu.hidden = !open;
      fabBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (fabIcon) {
        fabIcon.textContent = open ? 'close' : 'add';
      }
      syncBackdrop();
    };

    const setFilterOpen = (open) => {
      if (!filterPanel || !fabFilterBtn) return;
      if (open && !fabMenu.hidden) {
        fabMenu.hidden = true;
        fabBtn.setAttribute('aria-expanded', 'false');
        if (fabIcon) fabIcon.textContent = 'add';
      }
      filterPanel.hidden = !open;
      fabFilterBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (filterIcon) {
        filterIcon.textContent = open ? 'close' : 'filter_list';
      }
      syncBackdrop();
    };

    fabBtn.addEventListener('click', () => {
      setFabOpen(fabMenu.hidden);
    });

    if (fabFilterBtn && filterPanel) {
      fabFilterBtn.addEventListener('click', () => {
        setFilterOpen(filterPanel.hidden);
      });
    }

    fabBackdrop.addEventListener('click', () => {
      setFabOpen(false);
      setFilterOpen(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!fabMenu.hidden) {
        setFabOpen(false);
        fabBtn.focus();
      } else if (filterPanel && !filterPanel.hidden) {
        setFilterOpen(false);
        fabFilterBtn?.focus();
      }
    });

    fabMenu.addEventListener('click', async (e) => {
      const target = e.target.closest('[data-quick-add]');
      if (!target) return;
      const kind = target.dataset.quickAdd;
      setFabOpen(false);
      await openQuickAdd(kind, {
        state,
        filters,
        setState,
        today: new Date()
      });
    });
  }

  const onboardingKey = `${dataKey}:onboarding`;
  const navigateToTab = (tab) => {
    if (TABS[tab] && window.location.hash !== `#${tab}`) {
      window.location.hash = `#${tab}`;
    }
  };
  const launchTour = () =>
    startOnboardingTour({
      onNavigateTab: navigateToTab,
      onComplete: () => markOnboardingSeen(undefined, onboardingKey)
    });

  if (btnHelp) {
    btnHelp.addEventListener('click', () => {
      openHelpDialog({
        onStartTour: launchTour,
        onNavigateTab: navigateToTab
      });
    });
  }

  setInterval(async () => {
    try {
      const res = await fetch('/api/auth/session');
      if (res.status === 401) {
        window.location.assign('/login');
      }
    } catch {
      // falha temporária de rede: ignora até a próxima checagem
    }
  }, 5 * 60 * 1000);

  renderCurrentTab();
  initCloudSync();

  if (shouldShowOnboarding(undefined, onboardingKey)) {
    requestAnimationFrame(() => launchTour());
  }
}
