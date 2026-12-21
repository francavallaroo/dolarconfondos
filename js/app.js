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
  fetchInflationData,
  fetchInvestmentFunds,
} from './api.js';
import { resizeAllCharts } from './charts.js';
import { clearCache, loadPrefs, savePrefs } from './storage.js';
import {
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
  },
  inv: {
    currency: prefs.invCurrency === 'USD' ? 'USD' : 'ARS',
    amountArs: prefs.invAmountArs || 500000,
    amountUsd: prefs.invAmountUsd || 1000,
    risk: ['bajo', 'moderado', 'alto'].includes(prefs.invRisk)
      ? prefs.invRisk
      : 'bajo',
    horizon: [30, 90, 180, 365].includes(prefs.invHorizon)
      ? prefs.invHorizon
      : 90,
    inflation: null,
    funds: [],
    selectedKey: prefs.invSelectedFundKey || null,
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

/* ---------- Carga Sección Inversiones ---------- */
async function loadInflation({ force = false } = {}) {
  try {
    const data = await fetchInflationData({ force });
    state.inv.inflation = data;
    renderInvestmentStep1And2(state);
    if (state.inv.funds.length) {
      renderInvestmentSimulator(state, handleSelectFund);
    }
  } catch {
    state.inv.inflation = null;
    renderInvestmentStep1And2(state);
  }
}

async function loadInvestments({ force = false } = {}) {
  renderInvestmentStep1And2(state);
  renderRiskSelector(state, handleSelectRisk);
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
    if (!state.inv.funds.length) loadInvestments();
    else {
      renderInvestmentStep1And2(state);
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
    renderInvestmentSimulator(state, handleSelectFund);
  };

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
