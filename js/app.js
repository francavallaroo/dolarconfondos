/* ==========================================================
   Inicialización, estado global, eventos y tema oscuro/claro
   ========================================================== */

import {
  $,
  errBox,
  formatInputValue,
  isStaleRef,
  parseDigits,
  skel,
} from './config.js';
import {
  fetchDollarData,
  fetchFixedIncomeAlternatives,
  fetchInflationData,
  fetchInvestmentFunds,
} from './api.js';
import { resizeAllCharts } from './charts.js';
import { clearCache, loadPrefs, savePrefs } from './storage.js';
import {
  renderAlternativesComparator,
  renderDollarBrief,
  renderDollarCalc,
  renderDollarRefs,
  renderDollarView,
  renderDollarWarnings,
  renderInvestmentFunds,
  renderInvestmentSimulator,
  renderInvestmentStep1And2,
  renderMarketBadge,
  renderRiskSelector,
} from './ui.js';
import { renderDollarWizard, renderInvWizard } from './wizard.js';

const prefs = loadPrefs();

const state = {
  tab: ['dolar', 'inversiones'].includes(prefs.tab) ? prefs.tab : 'dolar',
  dollar: {
    mode: prefs.dMode || 'buy',
    kind: prefs.dKind || 'all',
    dir: prefs.dDir || 'p2u',
    calcSource: prefs.dCalcSource || 'best',
    showAll: false,
    refs: [],
    freshRefs: [],
    items: [],
    holidays: [],
    wizard: {
      amount: prefs.dCalcAmount || 1500000,
      hasAccount: null,
      pickedKey: null,
    },
  },
  inv: {
    currency: prefs.invCurrency === 'USD' ? 'USD' : 'ARS',
    amountArs: prefs.invAmountArs || 1500000,
    amountUsd: prefs.invAmountUsd || 1000,
    liquidMode: ['none', 'partial', 'all'].includes(prefs.invLiquidMode)
      ? prefs.invLiquidMode
      : 'none',
    liquidAmountArs: Number.isFinite(prefs.invLiquidAmountArs)
      ? prefs.invLiquidAmountArs
      : 500000,
    liquidAmountUsd: Number.isFinite(prefs.invLiquidAmountUsd)
      ? prefs.invLiquidAmountUsd
      : 200,
    risk: ['bajo', 'moderado', 'alto'].includes(prefs.invRisk)
      ? prefs.invRisk
      : 'bajo',
    horizonMode: prefs.invHorizonMode === 'date' ? 'date' : 'days',
    horizon: [30, 90, 180, 365].includes(prefs.invHorizon)
      ? prefs.invHorizon
      : 90,
    targetDate: prefs.invTargetDate || '',
    alycFee: [0, 0.0025, 0.005].includes(prefs.invAlycFee)
      ? prefs.invAlycFee
      : 0.0025,
    inflation: null,
    inflationFailed: false,
    alternatives: null,
    funds: [],
    selectedKey: prefs.invSelectedFundKey || null,
    wizard: {
      hasAccount: null,
      pickedId: null,
    },
  },
};

/* ---------- Tema Claro / Oscuro ---------- */
function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  const icon = $('theme-icon');
  const btn = $('theme-toggle');
  if (icon) {
    icon.innerHTML = dark
      ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
      : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }
  if (btn) {
    btn.setAttribute(
      'aria-label',
      dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
    );
    btn.title = dark ? 'Modo claro' : 'Modo oscuro';
  }
  if (state.tab === 'inversiones' && state.inv.funds.length) {
    renderInvestmentSimulator(state, handleSelectFund);
  }
}

function initTheme() {
  const dark =
    prefs.theme === 'dark' ||
    (prefs.theme == null &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  applyTheme(dark);
}

/* ---------- Timestamp de actualización ---------- */
function stampUpdated(ts = Date.now(), fromCache = false) {
  const time = new Date(ts).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const suffix = fromCache ? ' (caché)' : '';
  if ($('upd')) $('upd').textContent = `Actualizado ${time} hs${suffix}`;
  if ($('footer-upd')) {
    $('footer-upd').textContent = `Última actualización: ${time} hs${suffix}`;
  }
}

/* ---------- Asistentes interactivos ("un paso a la vez") ---------- */
function renderDWiz(restoreFocus = false) {
  renderDollarWizard(state, {
    onSetMode: (mode) => {
      state.dollar.mode = mode;
      state.dollar.dir = mode === 'buy' ? 'p2u' : 'u2p';
      state.dollar.wizard.amount = mode === 'buy' ? 1500000 : 1000;
      state.dollar.wizard.hasAccount = null;
      state.dollar.wizard.pickedKey = null;
      savePrefs({ dMode: mode, dDir: state.dollar.dir });
      renderDollarView(state);
      renderDWiz();
    },
    onSetAmount: (n) => {
      state.dollar.wizard.amount = n;
      savePrefs({ dCalcAmount: n });
      renderDWiz(true);
    },
    onSetChoice: ({ hasAccount, pickedKey }) => {
      state.dollar.wizard.hasAccount = hasAccount;
      state.dollar.wizard.pickedKey = pickedKey;
      renderDWiz();
    },
  });
  if (restoreFocus) {
    const inp = $('wiz-d-amount');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      inp.setSelectionRange(len, len);
    }
  }
}

function renderIWiz(restoreFocusId = null) {
  renderInvWizard(state, {
    onSetCurrency: (currency) => {
      state.inv.wizard.hasAccount = null;
      state.inv.wizard.pickedId = null;
      handleSelectCurrency(currency);
      renderIWiz();
    },
    onSetAmount: (n) => {
      if (state.inv.currency === 'USD') {
        state.inv.amountUsd = n;
        savePrefs({ invAmountUsd: n });
      } else {
        state.inv.amountArs = n;
        savePrefs({ invAmountArs: n });
      }
      if ($('inv-amount')) $('inv-amount').value = formatInputValue(n);
      renderInvestmentStep1And2(state);
      renderComparator();
      renderInvestmentSimulator(state, handleSelectFund);
      renderIWiz('wiz-inv-amount');
    },
    onSetLiquidMode: (liquidMode) => {
      state.inv.liquidMode = liquidMode;
      state.inv.wizard.hasAccount = null;
      savePrefs({ invLiquidMode: liquidMode });
      renderComparator();
      renderIWiz();
    },
    onSetLiquidAmount: (n) => {
      if (state.inv.currency === 'USD') {
        state.inv.liquidAmountUsd = n;
        savePrefs({ invLiquidAmountUsd: n });
      } else {
        state.inv.liquidAmountArs = n;
        savePrefs({ invLiquidAmountArs: n });
      }
      renderComparator();
      renderIWiz('wiz-liq-amount');
    },
    onSetHorizon: ({ mode, days, targetDate }) => {
      state.inv.horizonMode = mode === 'date' ? 'date' : 'days';
      state.inv.horizon = days || state.inv.horizon;
      state.inv.targetDate = targetDate || '';
      state.inv.wizard.hasAccount = null;
      savePrefs({
        invHorizonMode: state.inv.horizonMode,
        invHorizon: state.inv.horizon,
        invTargetDate: state.inv.targetDate,
      });
      renderComparator();
      renderInvestmentSimulator(state, handleSelectFund);
      renderIWiz();
    },
    onSetChoice: ({ hasAccount, pickedId }) => {
      state.inv.wizard.hasAccount = hasAccount;
      state.inv.wizard.pickedId = pickedId;
      renderIWiz();
    },
  });
  if (restoreFocusId) {
    const inp = $(restoreFocusId);
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      inp.setSelectionRange(len, len);
    }
  }
}

/* ---------- Carga Sección Dólar ---------- */
async function loadDollar({ force = false } = {}) {
  $('dlist').innerHTML = skel(5, 'h-20');
  $('refs').innerHTML = skel(5, 'h-[82px] min-w-[138px] shrink-0 sm:flex-1');
  $('brief').innerHTML = skel(1, 'h-24');
  try {
    const { refs, items, holidays, fromCache, cachedAt } =
      await fetchDollarData({ force });
    state.dollar.refs = refs;
    state.dollar.freshRefs = refs.filter((x) => !isStaleRef(x));
    state.dollar.holidays = holidays;
    state.dollar.items = items;

    renderMarketBadge(holidays);
    renderDollarRefs(state);

    if (!items.length) {
      $('brief').innerHTML = '';
      $('dlist').innerHTML = errBox(
        'dollar',
        'No pudimos traer las cotizaciones.'
      );
      bindRetries();
      return;
    }

    renderDollarWarnings(state);
    renderDollarBrief(state);
    renderDollarView(state);
    renderDWiz();
    stampUpdated(cachedAt, fromCache);
  } catch {
    $('brief').innerHTML = '';
    $('dlist').innerHTML = errBox(
      'dollar',
      'No pudimos traer las cotizaciones.'
    );
    bindRetries();
  }
}

/* ---------- Comparador en vivo ---------- */
function renderComparator() {
  renderAlternativesComparator(state, {
    onChangeHorizon: (days) => {
      state.inv.horizonMode = 'days';
      state.inv.horizon = days;
      state.inv.targetDate = '';
      savePrefs({ invHorizonMode: 'days', invHorizon: days, invTargetDate: '' });
      renderComparator();
      renderIWiz();
      renderInvestmentSimulator(state, handleSelectFund);
    },
    onChangeFee: (fee) => {
      state.inv.alycFee = fee;
      savePrefs({ invAlycFee: fee });
      renderComparator();
      renderIWiz();
    },
  });
}

async function loadAlternatives({ force = false } = {}) {
  try {
    const data = await fetchFixedIncomeAlternatives({ force });
    state.inv.alternatives = data;
  } catch {
    state.inv.alternatives = {
      letras: [],
      bonosCer: [],
      caucionesArs: [],
      caucionesUsd: [],
      bestPf: null,
      topBanks: [],
      bestMmArs: null,
      updatedAt: null,
    };
  }
  renderComparator();
  renderIWiz();
}

/* ---------- Carga Sección Inversiones ---------- */
async function loadInflation({ force = false } = {}) {
  try {
    const data = await fetchInflationData({ force });
    state.inv.inflation = data;
    state.inv.inflationFailed = false;
    renderInvestmentStep1And2(state);
    renderComparator();
    renderIWiz();
    if (state.inv.funds.length) {
      renderInvestmentSimulator(state, handleSelectFund);
    }
  } catch {
    state.inv.inflation = null;
    state.inv.inflationFailed = true;
    renderInvestmentStep1And2(state);
    renderComparator();
    renderIWiz();
  }
}

async function loadInvestments({ force = false } = {}) {
  renderInvestmentStep1And2(state);
  renderRiskSelector(state, handleSelectRisk);
  renderComparator();
  $('inv-funds-list').innerHTML = skel(4, 'h-44');
  $('inv-funds-meta').textContent = 'Buscando fondos...';

  try {
    const { funds, fromCache, cachedAt } = await fetchInvestmentFunds({
      currency: state.inv.currency,
      risk: state.inv.risk,
      force,
    });
    state.inv.funds = funds;
    if (
      funds.length &&
      (!state.inv.selectedKey ||
        !funds.some((f) => f.key === state.inv.selectedKey))
    ) {
      state.inv.selectedKey = funds[0].key;
    }
    renderInvestmentFunds(state, handleSelectFund);
    renderComparator();
    renderIWiz();
    stampUpdated(cachedAt, fromCache);
  } catch {
    state.inv.funds = [];
    $('inv-funds-meta').textContent = '';
    $('inv-funds-list').innerHTML = `<div class="md:col-span-2">${errBox(
      'inv',
      'No pudimos traer los fondos de inversión.'
    )}</div>`;
    renderInvestmentSimulator(state, handleSelectFund);
    bindRetries();
  }
}

function handleSelectRisk(risk) {
  if (state.inv.risk === risk && state.inv.funds.length) {
    renderRiskSelector(state, handleSelectRisk);
    return;
  }
  state.inv.risk = risk;
  state.inv.selectedKey = null;
  savePrefs({ invRisk: risk, invSelectedFundKey: null });
  loadInvestments();
}

function handleSelectFund(key, scrollToSim = false) {
  state.inv.selectedKey = key;
  savePrefs({ invSelectedFundKey: key });
  renderInvestmentFunds(state, handleSelectFund);
  if (scrollToSim) {
    const sim = $('inv-sim-section');
    if (sim) sim.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function handleSelectCurrency(currency) {
  if (state.inv.currency === currency) return;
  state.inv.currency = currency;
  state.inv.selectedKey = null;
  savePrefs({ invCurrency: currency, invSelectedFundKey: null });
  $('inv-amount').value = formatInputValue(
    currency === 'USD' ? state.inv.amountUsd : state.inv.amountArs
  );
  loadInvestments();
}

function bindRetries() {
  document.querySelectorAll('[data-retry]').forEach((btn) => {
    btn.onclick = () => {
      const target = btn.dataset.retry;
      if (target === 'dollar') loadDollar({ force: true });
      if (target === 'inv') loadInvestments({ force: true });
    };
  });
}

/* ---------- Navegación de 2 secciones ---------- */
function switchTab(w) {
  state.tab = w;
  savePrefs({ tab: w });
  ['dolar', 'inversiones'].forEach((k) => {
    const on = k === w;
    $('sec-' + k).classList.toggle('hidden', !on);
    if (on) $('sec-' + k).classList.add('fade-in');
    $('tab-' + k).setAttribute('aria-selected', String(on));
  });
  if (w === 'inversiones') {
    if (!state.inv.inflation) loadInflation();
    if (!state.inv.alternatives) {
      renderIWiz();
      loadAlternatives();
    }
    if (!state.inv.funds.length) loadInvestments();
    else {
      renderInvestmentStep1And2(state);
      renderComparator();
      renderIWiz();
      renderInvestmentSimulator(state, handleSelectFund);
    }
  }
}

/* ---------- Refresco general ---------- */
async function refreshAll() {
  const icon = $('refresh-icon');
  if (icon) icon.classList.add('is-spinning');
  clearCache();
  await Promise.allSettled([
    loadDollar({ force: true }),
    loadInflation({ force: true }),
    state.tab === 'inversiones' ? loadAlternatives({ force: true }) : Promise.resolve(),
    state.tab === 'inversiones'
      ? loadInvestments({ force: true })
      : Promise.resolve(),
  ]);
  if (icon) icon.classList.remove('is-spinning');
}

/* ---------- Enlace de eventos ---------- */
function initEvents() {
  // Restaurar montos
  $('c-in').value = formatInputValue(prefs.dCalcAmount || 100000);
  $('inv-amount').value = formatInputValue(
    state.inv.currency === 'USD' ? state.inv.amountUsd : state.inv.amountArs
  );

  // Pestañas
  $('tab-dolar').onclick = () => switchTab('dolar');
  $('tab-inversiones').onclick = () => switchTab('inversiones');

  // Toggle tema
  $('theme-toggle').onclick = () => {
    const nextDark = !document.documentElement.classList.contains('dark');
    savePrefs({ theme: nextDark ? 'dark' : 'light' });
    applyTheme(nextDark);
  };

  // Refresco manual
  $('refresh-btn').onclick = refreshAll;

  // Dólar: modo compra/venta
  $('m-buy').onclick = () => {
    state.dollar.mode = 'buy';
    state.dollar.dir = 'p2u';
    savePrefs({ dMode: 'buy', dDir: 'p2u' });
    renderDollarView(state);
  };
  $('m-sell').onclick = () => {
    state.dollar.mode = 'sell';
    state.dollar.dir = 'u2p';
    savePrefs({ dMode: 'sell', dDir: 'u2p' });
    renderDollarView(state);
  };
  $('d-more').onclick = () => {
    state.dollar.showAll = true;
    renderDollarView(state);
  };

  // Conversor rápido
  $('c-in').oninput = () => renderDollarCalc(state);
  $('c-swap').onclick = () => {
    state.dollar.dir = state.dollar.dir === 'p2u' ? 'u2p' : 'p2u';
    renderDollarCalc(state);
  };
  $('c-source').onchange = () => {
    state.dollar.calcSource = $('c-source').value;
    renderDollarCalc(state);
  };

  // Inversiones: Paso 1 (moneda y monto)
  $('inv-cur-ars').onclick = () => handleSelectCurrency('ARS');
  $('inv-cur-usd').onclick = () => handleSelectCurrency('USD');
  $('inv-amount').oninput = () => {
    const val = parseDigits($('inv-amount'));
    if (state.inv.currency === 'USD') {
      state.inv.amountUsd = val;
      savePrefs({ invAmountUsd: val });
    } else {
      state.inv.amountArs = val;
      savePrefs({ invAmountArs: val });
    }
    renderInvestmentStep1And2(state);
    renderComparator();
    renderIWiz();
    renderInvestmentSimulator(state, handleSelectFund);
  };

  // Chips de "¿Cuándo vas a necesitar esta plata?" (mismo estado que asistente y comparador)
  const PLAZOS = {
    corto: ['bajo', 30, 'all', 'Te conviene liquidez inmediata: no hay tiempo para recuperarte de una caída.'],
    medio: ['bajo', 180, 'none', 'Compará entre Money Market, Plazo Fijo y LECAP al mismo plazo.'],
    largo: ['moderado', 365, 'none', 'Podés mirar los tres niveles y considerar alternativas con riesgo si tolerás variaciones.'],
  };
  const plazoBtns = document.querySelectorAll('[data-plazo]');
  plazoBtns.forEach((btn) => {
    btn.onclick = () => {
      const [risk, days, liqMode, msg] = PLAZOS[btn.dataset.plazo] || PLAZOS.corto;
      plazoBtns.forEach((x) => x.classList.toggle('is-active', x === btn));
      if ($('plazo-msg')) $('plazo-msg').textContent = msg;
      state.inv.horizonMode = 'days';
      state.inv.horizon = days;
      state.inv.targetDate = '';
      state.inv.liquidMode = liqMode;
      savePrefs({ invHorizonMode: 'days', invHorizon: days, invTargetDate: '', invLiquidMode: liqMode });
      handleSelectRisk(risk);
      renderComparator();
      renderIWiz();
      renderInvestmentSimulator(state, handleSelectFund);
    };
  });

  // Redimensionar gráficos al cambiar tamaño de ventana
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeAllCharts, 150);
  });
}

/* ---------- Arranque ---------- */
initTheme();
initEvents();
switchTab(state.tab);
loadDollar();
loadInflation();
