/* ==========================================================
   Renderizado de vistas: Dólar + Inversiones (4 pasos)
   ========================================================== */

import {
  $,
  KINDS,
  OPEN247,
  REF_DOLLARS,
  arNow,
  ars,
  esc,
  formatDateShort,
  isStaleRef,
  median,
  parseDigits,
  pct,
  pct2,
  usd,
} from './config.js';
import { renderInvestmentSimChart } from './charts.js';
import { savePrefs } from './storage.js';

const USD_ANNUAL_INFLATION_EST = 0.028; // ~2.8% anual estimado en EE.UU. (referencia educativa)

const RISK_META = {
  ARS: {
    bajo: {
      title: 'Muy Bajo',
      subtitle: 'Liquidez inmediata',
      badge: 'Rescate en el día (T+0)',
      horizonLabel: 'Día a día',
      expected: 'Tasa diaria estable',
      what: 'Ideal para la plata que usás todos los días (sueldo, expensas, gastos del mes). No suele bajar nunca de valor y podés retirarla cuando la necesites.',
      invests: 'Plazos fijos bancarios, cuentas remuneradas y cauciones bursátiles de muy corto plazo.',
      tip: 'Es lo que usan Mercado Pago, Ualá y Personal Pay cuando ves que tu saldo rinde todos los días.',
    },
    moderado: {
      title: 'Moderado',
      subtitle: '30 a 90 días',
      badge: 'Rescate en 24 hs (T+1)',
      horizonLabel: '1 a 3 meses',
      expected: 'Busca ganarle a la inflación',
      what: 'Pensado para plata que no vas a tocar en el próximo mes. Puede tener pequeñas bajas algún día puntual, pero históricamente rinde más que una billetera virtual.',
      invests: 'Bonos del Estado ajustados por inflación (CER), letras del Tesoro (Lecaps) y deuda de empresas (Obligaciones Negociables).',
      tip: 'Conviene evaluarlo en ventanas de 30 días o más para suavizar las pequeñas variaciones diarias.',
    },
    alto: {
      title: 'Alto',
      subtitle: '+6 meses',
      badge: 'Rescate en 48 hs (T+2)',
      horizonLabel: '6 meses a años',
      expected: 'Mayor potencial, más subas y bajas',
      what: 'Para plata que podés dejar invertida a largo plazo sin necesitarla ante una urgencia. Tiene subas y bajas fuertes en el corto plazo.',
      invests: 'Acciones de empresas argentinas (Merval), fondos mixtos y activos de crecimiento.',
      tip: 'Si una baja del 10% en una semana te quita el sueño, te conviene empezar por Riesgo Bajo o Moderado.',
    },
  },
  USD: {
    bajo: {
      title: 'Muy Bajo',
      subtitle: 'Liquidez en dólares',
      badge: 'Rescate T+0 / T+1',
      horizonLabel: 'Corto plazo',
      expected: 'Tasa conservadora en US$',
      what: 'Fondos Money Market en dólares o de liquidez inmediata. Rinden poco (similar a una caja de ahorro remunerada en USD), pero podés entrar y salir rápido con riesgo mínimo de precio.',
      invests: 'Depósitos a la vista y colocaciones bancarias de muy corto plazo en dólares.',
      tip: 'Ideal para esperar el momento de comprar algo o hacer un viaje sin dejar los dólares sin rendir.',
    },
    moderado: {
      title: 'Moderado',
      subtitle: 'Renta Fija en dólares',
      badge: 'Rescate T+1 / T+2',
      horizonLabel: '6 a 18 meses',
      expected: 'Históricamente ~4% a ~8% anual en US$',
      what: 'Buscan generar una renta estable en dólares más alta que la caja de ahorro, con variaciones moderadas en el precio de la cuotaparte.',
      invests: 'Obligaciones Negociables (deuda de empresas privadas sólidas como YPF, Pampa Energía o Telecom) y bonos soberanos cortos.',
      tip: 'Rinden más que un fondo de liquidez porque le prestás dólares a empresas por plazos un poco más largos.',
    },
    alto: {
      title: 'Alto',
      subtitle: 'Renta Mixta / Variable US$',
      badge: 'Rescate en 48 hs (T+2)',
      horizonLabel: '+1 a 2 años',
      expected: 'Mayor retorno potencial en US$',
      what: 'Combinan bonos latinoamericanos y acciones para buscar un crecimiento mayor en dólares, aceptando mayor volatilidad en el camino.',
      invests: 'Bonos corporativos y soberanos de la región más acciones y activos internacionales.',
      tip: 'Pensado para horizontes largos donde el tiempo ayuda a amortiguar las caídas del mercado.',
    },
  },
};

/* ==========================================================
   SECCIÓN 1: DÓLAR
   ========================================================== */
export function getMarketStatus(holidays) {
  const n = arNow();
  const hol = (holidays || []).find((h) => h.fecha === n.date);
  if (n.wd === 'Sat' || n.wd === 'Sun') {
    return { open: false, why: `hoy es ${n.wd === 'Sat' ? 'sábado' : 'domingo'}` };
  }
  if (hol) {
    return { open: false, why: `hoy es feriado (${esc(hol.nombre || '')})` };
  }
  if (n.min < 600) {
    return { open: false, why: 'todavía no abrió (abre a las 10 hs)' };
  }
  if (n.min >= 900) {
    return { open: false, why: 'ya cerró por hoy (cierra a las 15 hs)' };
  }
  return { open: true, why: '' };
}

export const is247 = (x) =>
  typeof x.is24x7 === 'boolean'
    ? x.is24x7
    : x.kind === 'bank' && OPEN247.some((a) => (x.key || '').includes(a));

export const isItemOpen = (x, holidays) => {
  if (is247(x)) return true;
  if (x.hours && x.hours.open && x.hours.close) {
    const n = arNow();
    const hol = (holidays || []).find((h) => h.fecha === n.date);
    if (n.wd === 'Sat' || n.wd === 'Sun' || hol) return false;
    const [oh, om] = x.hours.open.split(':').map(Number);
    const [ch, cm] = x.hours.close.split(':').map(Number);
    if (Number.isFinite(oh) && Number.isFinite(ch)) {
      return n.min >= oh * 60 + (om || 0) && n.min < ch * 60 + (cm || 0);
    }
  }
  return x.kind !== 'bank' || getMarketStatus(holidays).open;
};

export function renderMarketBadge(holidays) {
  const el = $('mkt-badge');
  if (!el) return;
  const m = getMarketStatus(holidays);
  el.className = m.open
    ? 'inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full badge-em'
    : 'inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full badge-muted';
  el.innerHTML = `<span class="w-2 h-2 rounded-full ${
    m.open ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
  }"></span>${m.open ? 'Mercado oficial abierto' : 'Mercado oficial cerrado'}`;
}

export function renderDollarRefs(state) {
  const refsEl = $('refs');
  const { refs } = state.dollar;
  if (!refs.length) {
    refsEl.innerHTML = '';
    return;
  }

  const oficial = refs.find((y) => y.casa === 'oficial' && !isStaleRef(y));
  refsEl.innerHTML = REF_DOLLARS.map(([k, label]) => {
    const x = refs.find((y) => y.casa === k);
    if (!x) return '';
    const stale = isStaleRef(x);
    const spread =
      k !== 'oficial' && oficial && oficial.venta > 0
        ? x.venta / oficial.venta - 1
        : null;
    const spreadTag =
      spread != null
        ? `<span class="text-[11px] font-semibold num ${
            spread > 0.01 ? 'text-mute' : 'text-em'
          }">${spread >= 0 ? '+' : ''}${pct(spread)}</span>`
        : `<span class="text-[11px] text-mute">Base</span>`;
    return `<article class="card px-4 py-3 shrink-0 min-w-[138px] sm:min-w-0 sm:flex-1 ${
      stale ? '!border-amber-400' : ''
    }">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-mute">${label}${stale ? ' · viejo' : ''}</span>
        ${spreadTag}
      </div>
      <div class="text-lg font-extrabold num mt-0.5 text-ink">${ars(x.venta)}</div>
      <div class="text-[11px] text-mute mt-0.5">Compra ${ars(x.compra)} · ${formatDateShort(x.fechaActualizacion)}</div>
    </article>`;
  }).join('');
}

export function renderDollarWarnings(state) {
  const { refs, freshRefs, items } = state.dollar;
  const warnings = [];
  const old = refs.filter(isStaleRef);
  if (old.length) {
    warnings.push(
      'Estas cotizaciones de referencia tienen más de 4 días o no traen fecha, por eso no las usamos para el análisis: ' +
        old.map((x) => esc(x.nombre || x.casa)).join(', ') +
        '.'
    );
  }
  const of = freshRefs.find((x) => x.casa === 'oficial');
  const bk = items.filter((x) => x.kind === 'bank');
  if (of && bk.length && Math.abs(median(bk.map((x) => x.buy)) / of.venta - 1) > 0.1) {
    warnings.push(
      'Los precios de los bancos difieren más de 10% del dólar oficial de referencia. Puede haber datos desactualizados: verificá en la app antes de operar.'
    );
  }
  const el = $('warn');
  el.classList.toggle('hidden', !warnings.length);
  el.innerHTML = warnings.length
    ? `<b class="font-bold">Ojo con los datos</b><ul class="list-disc pl-5 mt-1 space-y-1">${warnings
        .map((t) => `<li>${t}</li>`)
        .join('')}</ul>`
    : '';
}

export function renderDollarBrief(state) {
  const { freshRefs, items, holidays } = state.dollar;
  const getVenta = (k) => (freshRefs.find((y) => y.casa === k) || {}).venta;
  const of = getVenta('oficial');
  const mep = getVenta('bolsa');
  const openBuys = items.filter((x) => isItemOpen(x, holidays)).map((x) => x.buy);
  if (!openBuys.length) {
    $('brief').innerHTML = '';
    return;
  }
  const mn = Math.min(...openBuys);
  const mx = Math.max(...openBuys);
  const diffPct = mx / mn - 1;
  const savedUsd = 1e6 / mn - 1e6 / mx;

  let brechaHtml = '';
  if (of && mep) {
    const br = mep / of - 1;
    const [lbl, desc] =
      br < 0.05
        ? ['baja', 'Casi no hay diferencia entre el dólar oficial y el MEP.']
        : br < 0.15
        ? ['moderada', 'Comprar por fuera del banco sale algo más caro: conviene comparar.']
        : ['alta', 'Comprar por fuera del banco sale bastante más caro que el oficial.'];
    brechaHtml = `
      <div>
        <div class="text-xs font-semibold uppercase tracking-wide text-mute">Brecha Oficial / MEP</div>
        <div class="flex items-baseline gap-2 mt-1">
          <span class="text-3xl font-extrabold num text-ink">${pct(br)}</span>
          <span class="text-xs font-bold px-2 py-0.5 rounded-full badge-em">${lbl}</span>
        </div>
        <p class="text-sm text-mute mt-1">${desc}</p>
      </div>`;
  }

  $('brief').innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
      ${brechaHtml}
      <div class="${brechaHtml ? 'sm:border-l sm:pl-5 border-t sm:border-t-0 pt-4 sm:pt-0 border-line' : ''}">
        <div class="text-xs font-semibold uppercase tracking-wide text-mute">Diferencia entre apps hoy</div>
        <div class="text-2xl font-extrabold num mt-1 text-em">${usd(savedUsd)} <span class="text-sm font-semibold text-mute">cada ${ars(1e6)}</span></div>
        <p class="text-sm text-mute mt-1">La opción más cara cobra <b class="text-ink">${pct(diffPct)}</b> más que la más barata.</p>
      </div>
    </div>`;
}

export function renderMarketBanner(state) {
  const { items, holidays } = state.dollar;
  const m = getMarketStatus(holidays);
  const apps = items.filter(is247).map((x) => esc(x.name));
  const el = $('mkt');
  el.classList.remove('hidden');
  el.className = `mb-4 rounded-2xl p-4 text-sm ${m.open ? 'card-em' : 'card-subtle'}`;
  el.innerHTML = m.open
    ? '<b>El mercado de cambios está abierto.</b> Los bancos operan en su horario habitual. Billeteras y exchanges operan las 24 hs.'
    : `<b>Mercado oficial cerrado: ${m.why}.</b> Los precios de oficial, MEP y CCL son los del último cierre. Podés operar dólar digital (USDT) 24/7${
        apps.length ? ` y apps 24/7 como ${apps.slice(0, 4).join(', ')}` : ''
      }.`;
}

function getFilteredDollars(state) {
  return state.dollar.items.filter(
    (x) => state.dollar.kind === 'all' || x.kind === state.dollar.kind
  );
}

export function renderCalcSourceOptions(state) {
  const sel = $('c-source');
  if (!sel) return;
  const current = state.dollar.calcSource;
  const opts = [
    `<option value="best">Mejor opción abierta (ComparaDólar)</option>`,
    ...REF_DOLLARS.map(([k, label]) => {
      const ref = state.dollar.freshRefs.find((r) => r.casa === k);
      return ref ? `<option value="${k}">Dólar ${label} (${ars(ref.venta)})</option>` : '';
    }),
  ].join('');
  sel.innerHTML = opts;
  if ([...sel.options].some((o) => o.value === current)) {
    sel.value = current;
  } else {
    sel.value = 'best';
    state.dollar.calcSource = 'best';
  }
}

export function renderDollarCalc(state) {
  const { dir, calcSource, freshRefs, holidays } = state.dollar;
  const p2u = dir === 'p2u';
  $('c-title').textContent = p2u
    ? 'Tengo pesos, ¿cuántos dólares me dan?'
    : 'Tengo dólares, ¿cuántos pesos me dan?';
  $('c-pre').textContent = p2u ? '$' : 'US$';
  $('c-swap').textContent = p2u ? '⇄ Cambiar a: tengo dólares' : '⇄ Cambiar a: tengo pesos';

  const amount = parseDigits($('c-in'));
  savePrefs({ dCalcAmount: amount, dDir: dir, dCalcSource: calcSource });

  let buyRate = null;
  let sellRate = null;
  let sourceName = '';

  if (calcSource !== 'best') {
    const ref = freshRefs.find((r) => r.casa === calcSource);
    if (ref) {
      buyRate = ref.venta;
      sellRate = ref.compra || ref.venta;
      sourceName = `Dólar ${ref.nombre || calcSource}`;
    }
  }

  if (buyRate == null) {
    const list = getFilteredDollars(state).filter((x) => isItemOpen(x, holidays));
    if (!list.length) {
      $('c-out').innerHTML =
        '<p class="text-sm text-mute">Sin cotizaciones disponibles ahora.</p>';
      return;
    }
    const best = p2u
      ? list.reduce((a, x) => (x.buy < a.buy ? x : a))
      : list.reduce((a, x) => (x.sell > a.sell ? x : a));
    buyRate = best.buy;
    sellRate = best.sell;
    sourceName = best.name;
  }

  if (p2u) {
    $('c-out').innerHTML = `
      <div class="text-sm text-mute">Con <b class="text-ink">${esc(sourceName)}</b> (${ars(buyRate, 2)} por dólar) te dan</div>
      <div class="text-3xl font-extrabold num text-em mt-1">${usd(buyRate > 0 ? amount / buyRate : 0)}</div>`;
  } else {
    $('c-out').innerHTML = `
      <div class="text-sm text-mute">Con <b class="text-ink">${esc(sourceName)}</b> (${ars(sellRate, 2)} por dólar) te dan</div>
      <div class="text-3xl font-extrabold num text-em mt-1">${ars(amount * sellRate, 2)}</div>`;
  }
}

export function renderDollarView(state) {
  if (!state.dollar.items.length) return;
  renderMarketBadge(state.dollar.holidays);
  renderMarketBanner(state);

  const buy = state.dollar.mode === 'buy';
  $('m-buy').classList.toggle('is-active', buy);
  $('m-sell').classList.toggle('is-active', !buy);

  $('kinds').innerHTML = Object.entries(KINDS)
    .map(
      ([k, label]) =>
        `<button data-k="${k}" class="chip px-4 py-2 rounded-full text-sm font-semibold ${
          state.dollar.kind === k ? 'is-active' : ''
        }">${label}</button>`
    )
    .join('');

  $('kinds')
    .querySelectorAll('button')
    .forEach((b) => {
      b.onclick = () => {
        state.dollar.kind = b.dataset.k;
        state.dollar.showAll = false;
        savePrefs({ dKind: state.dollar.kind });
        renderDollarView(state);
      };
    });

  $('d-help').textContent = buy
    ? 'Ordenadas de la que menos pesos cobra por cada dólar a la que más. El precio incluye comisiones.'
    : 'Ordenadas de la que más pesos paga por cada dólar a la que menos. El precio ya descuenta comisiones.';

  const list = getFilteredDollars(state).sort(
    (a, b) =>
      isItemOpen(b, state.dollar.holidays) - isItemOpen(a, state.dollar.holidays) ||
      (buy ? a.buy - b.buy : b.sell - a.sell)
  );

  if (!list.length) {
    $('dlist').innerHTML =
      '<div class="card p-5 text-mute text-sm">No hay datos para este grupo ahora.</div>';
    $('d-more').classList.add('hidden');
    return;
  }

  const ref = list.find((x) => isItemOpen(x, state.dollar.holidays)) || list[0];
  const best = buy ? ref.buy : ref.sell;
  const shown = state.dollar.showAll ? list : list.slice(0, 8);

  $('dlist').innerHTML = shown
    .map((x, i) => {
      const p = buy ? x.buy : x.sell;
      const diff = buy ? p - best : best - p;
      const closed = !isItemOpen(x, state.dollar.holidays);
      const bestNow = i === 0 && !closed;
      const subLabel =
        x.subType ||
        (x.kind === 'bank' ? 'Banco · dólar oficial' : 'Dólar digital (USDT)');
      const logoHtml = x.logo
        ? `<img src="${esc(x.logo)}" alt="" loading="lazy" class="w-9 h-9 rounded-full object-contain bg-white border border-line p-1 shrink-0" onerror="this.style.display='none'">`
        : '';
      return `<div class="card px-4 py-3.5 flex items-center gap-3 ${
        closed ? 'opacity-60' : ''
      } ${bestNow ? 'rank-best' : ''}">
        ${logoHtml}
        <div class="grow min-w-0">
          <div class="font-bold truncate text-ink">${esc(x.name)}</div>
          <div class="text-xs text-mute">${esc(subLabel)}${
        x.hours && x.hours.open && x.hours.close
          ? ` · ${x.hours.open} a ${x.hours.close} hs`
          : is247(x)
          ? ' · 24/7'
          : ''
      }</div>
          <div class="flex flex-wrap gap-1 mt-1">
            ${
              closed
                ? '<span class="text-[11px] font-semibold badge-muted rounded-full px-2 py-0.5">Cerrado · último cierre</span>'
                : ''
            }
            ${
              !closed && is247(x) && !getMarketStatus(state.dollar.holidays).open
                ? '<span class="text-[11px] font-semibold badge-sky rounded-full px-2 py-0.5">Opera 24/7</span>'
                : ''
            }
            ${
              bestNow
                ? `<span class="text-[11px] font-bold badge-em rounded-full px-2 py-0.5">${
                    buy ? 'Mejor opción hoy' : 'Te pagan más acá'
                  }</span>`
                : ''
            }
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-xl font-extrabold num text-ink">${ars(p, 2)}</div>
          <div class="text-xs num ${
            diff ? 'text-mute' : 'text-em font-semibold'
          }">${
        diff
          ? `${buy ? '+' : '−'}${ars(diff, 2)}${buy ? ' más cara' : ' menos'}`
          : 'la mejor'
      }</div>
        </div>
      </div>`;
    })
    .join('');

  const more = $('d-more');
  more.classList.toggle('hidden', state.dollar.showAll || list.length <= 8);
  more.textContent = `Ver las ${list.length} opciones`;

  renderCalcSourceOptions(state);
  renderDollarCalc(state);
}

/* ==========================================================
   SECCIÓN 2: INVERSIONES (FLUJO EDUCATIVO 4 PASOS)
   ========================================================== */
function fmtMoney(amount, currency, decimals = 0) {
  return currency === 'USD'
    ? usd(amount)
    : ars(amount, decimals);
}

export function renderInvestmentStep1And2(state) {
  const { currency, amountArs, amountUsd } = state.inv;
  const isUsd = currency === 'USD';
  const amount = isUsd ? amountUsd : amountArs;

  $('inv-cur-ars').classList.toggle('is-active', !isUsd);
  $('inv-cur-usd').classList.toggle('is-active', isUsd);
  $('inv-amount-pre').textContent = isUsd ? 'US$' : '$';
  $('inv-amount-label').textContent = isUsd
    ? '¿Cuántos dólares querés invertir?'
    : '¿Cuántos pesos querés invertir?';

  const card = $('inv-idle-card');
  if (!isUsd) {
    const inf = state.inv.inflation;
    if (!inf) {
      card.innerHTML = `<div class="card p-5 alert-amber">
        <div class="flex items-center gap-2 mb-1">
          <span class="w-7 h-7 rounded-full bg-amber-500 text-white text-xs font-extrabold flex items-center justify-center shrink-0">2</span>
          <h2 class="text-base sm:text-lg font-extrabold">El costo de no hacer nada</h2>
        </div>
        <p class="text-sm mt-1">Cargando el último dato oficial de inflación para calcular cuánto pierde tu plata si la dejás quieta...</p>
      </div>`;
      return;
    }
    const mRate = inf.monthlyRate;
    const lost30 = amount - amount / (1 + mRate);
    const lost365 = amount - amount / Math.pow(1 + mRate, 12);
    const annualInf = Math.pow(1 + mRate, 12) - 1;
    card.innerHTML = `<div class="rounded-2xl p-5 sm:p-6 alert-amber">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div class="flex items-center gap-2">
          <span class="w-7 h-7 rounded-full bg-amber-500 text-white text-xs font-extrabold flex items-center justify-center shrink-0">2</span>
          <h2 class="text-base sm:text-lg font-extrabold">¿Por qué no dejar la plata quieta?</h2>
        </div>
        <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-white/70 dark:bg-black/25 num">Inflación ${esc(inf.label)}: ${pct(mRate)} mensual</span>
      </div>
      <p class="text-sm leading-relaxed">Si dejás <b>${ars(amount)}</b> quietos en una cuenta bancaria sin rendir, la inflación te come poder de compra todos los días aunque el número en tu pantalla no cambie.</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        <div class="rounded-xl p-3.5 bg-white/70 dark:bg-black/25">
          <div class="text-xs opacity-80">Poder de compra perdido en 30 días</div>
          <div class="text-2xl font-extrabold num mt-0.5">− ${ars(lost30)}</div>
          <div class="text-xs opacity-75 mt-0.5">A ritmo del ${pct(mRate)} mensual</div>
        </div>
        <div class="rounded-xl p-3.5 bg-white/70 dark:bg-black/25">
          <div class="text-xs opacity-80">Si se mantiene igual por 1 año</div>
          <div class="text-2xl font-extrabold num mt-0.5">− ${ars(lost365)}</div>
          <div class="text-xs opacity-75 mt-0.5">Equivale a ${pct(annualInf)} anualizado</div>
        </div>
      </div>
    </div>`;
  } else {
    const mRate = Math.pow(1 + USD_ANNUAL_INFLATION_EST, 1 / 12) - 1;
    const lost365 = amount - amount / (1 + USD_ANNUAL_INFLATION_EST);
    card.innerHTML = `<div class="rounded-2xl p-5 sm:p-6 alert-amber">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div class="flex items-center gap-2">
          <span class="w-7 h-7 rounded-full bg-amber-500 text-white text-xs font-extrabold flex items-center justify-center shrink-0">2</span>
          <h2 class="text-base sm:text-lg font-extrabold">Los dólares "bajo el colchón" también pierden valor</h2>
        </div>
        <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-white/70 dark:bg-black/25">Inflación EE.UU. est.: ~${pct(USD_ANNUAL_INFLATION_EST)} anual</span>
      </div>
      <p class="text-sm leading-relaxed">Aunque el dólar es mucho más estable que el peso, dejar <b>${usd(amount)}</b> guardados sin invertir pierde poder de compra por la inflación de Estados Unidos y te hace resignar ingresos pasivos.</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        <div class="rounded-xl p-3.5 bg-white/70 dark:bg-black/25">
          <div class="text-xs opacity-80">Pérdida estimada en 1 año sin invertir</div>
          <div class="text-2xl font-extrabold num mt-0.5">− ${usd(lost365)}</div>
          <div class="text-xs opacity-75 mt-0.5">Solo por inflación en dólares</div>
        </div>
        <div class="rounded-xl p-3.5 bg-white/70 dark:bg-black/25">
          <div class="text-xs opacity-80">Costo de oportunidad</div>
          <div class="text-lg font-extrabold mt-0.5">Sin renta pasiva</div>
          <div class="text-xs opacity-75 mt-0.5">Un fondo conservador puede ayudarte a compensarla</div>
        </div>
      </div>
    </div>`;
  }
}

export function renderRiskSelector(state, onSelectRisk) {
  const { currency, risk } = state.inv;
  const metaSet = RISK_META[currency];

  $('inv-risk-tabs').innerHTML = ['bajo', 'moderado', 'alto']
    .map((level) => {
      const m = metaSet[level];
      const active = risk === level;
      return `<button type="button" data-risk="${level}" class="choice-btn rounded-2xl p-4 text-left ${
        active ? 'is-active' : ''
      }">
        <b class="block text-base">${m.title}</b>
        <span class="text-xs opacity-85">${m.subtitle}</span>
      </button>`;
    })
    .join('');

  $('inv-risk-tabs')
    .querySelectorAll('button')
    .forEach((btn) => {
      btn.onclick = () => onSelectRisk(btn.dataset.risk);
    });

  const cur = metaSet[risk];
  $('inv-risk-explain').innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
      <h3 class="font-extrabold text-ink text-base sm:text-lg">Riesgo ${cur.title} · ${cur.subtitle}</h3>
      <span class="text-xs font-bold badge-em rounded-full px-2.5 py-0.5">${cur.badge}</span>
    </div>
    <p class="text-sm text-ink-2 leading-relaxed">${cur.what}</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-sm">
      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-line">
        <div class="text-[11px] font-bold uppercase tracking-wide text-mute">¿En qué invierten?</div>
        <p class="text-ink-2 mt-1">${cur.invests}</p>
      </div>
      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-line">
        <div class="text-[11px] font-bold uppercase tracking-wide text-mute">Tasa / comportamiento esperado</div>
        <p class="text-ink-2 mt-1"><b>${cur.expected}</b> · Plazo sugerido: ${cur.horizonLabel}.</p>
      </div>
    </div>
    <p class="text-xs text-mute mt-3">💡 ${cur.tip}</p>`;
}

export function renderInvestmentFunds(state, onSelectFund) {
  const { funds, selectedKey, currency } = state.inv;
  const listEl = $('inv-funds-list');
  const metaEl = $('inv-funds-meta');

  if (!funds || !funds.length) {
    metaEl.textContent = '';
    listEl.innerHTML =
      '<div class="card p-5 text-sm text-mute md:col-span-2">No encontramos fondos activos con datos recientes para esta combinación ahora. Probá con otro perfil de riesgo o refrescá.</div>';
    renderInvestmentSimulator(state, onSelectFund);
    return;
  }

  const latestDate = funds[0]?.fecha;
  metaEl.textContent = latestDate
    ? `Mostrando ${funds.length} fondos · Datos al ${latestDate}`
    : `${funds.length} fondos`;

  const isUsd = currency === 'USD';
  // Destacados: los 3 de mayor patrimonio entre administradoras conocidas
  const KNOWN = /adcap|balanz|galicia|fima|santander|superfondo|bbva|fba|macro|pionero|icbc|alpha|mercado fondo|cocos/i;
  const starred = new Set(
    funds
      .filter((f) => KNOWN.test(`${f.manager} ${f.base}`))
      .sort((a, b) => b.pat - a.pat)
      .slice(0, 3)
      .map((f) => f.key)
  );

  listEl.innerHTML = funds
    .map((f) => {
      const isStar = starred.has(f.key);
      const isSelected = f.key === selectedKey;
      const annualVal = f.estAnnual;
      const monthlyVal = f.estMonthly;
      const isNeg = annualVal < 0;
      const rateLabel = isUsd
        ? 'Rend. anual est.'
        : f.category === 'mercadoDinero'
        ? 'TNA hoy'
        : 'Rindió en 12 meses';
      return `<article class="card p-4 sm:p-5 flex flex-col justify-between ${
        isSelected ? 'rank-best' : ''
      }"${isStar ? ' style="border:2px solid #f59e0b"' : ''}>
        <div>
          ${isStar ? '<p class="text-xs font-bold text-amber-600 dark:text-amber-400 mb-2">⭐ Grande y conocido <span class="font-normal text-mute">(por patrimonio y administradora; no asegura más rendimiento ni menos riesgo)</span></p>' : ''}
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <span class="inline-block text-[11px] font-bold badge-muted rounded-full px-2 py-0.5 mb-1.5">${esc(f.manager)}</span>
              <h3 class="font-bold text-base text-ink leading-snug">${esc(f.base)}</h3>
            </div>
            <span class="text-[11px] font-semibold badge-sky rounded-full px-2 py-0.5 shrink-0">${esc(f.rescue)}</span>
          </div>

          <div class="grid grid-cols-2 gap-2.5 mt-4">
            <div class="card-subtle p-2.5">
              <div class="text-[11px] text-mute">${rateLabel}</div>
              <div class="text-lg font-extrabold num ${isNeg ? 'text-amber-600 dark:text-amber-400' : 'text-em'}">${isUsd ? pct2(annualVal) : pct(annualVal)}</div>
            </div>
            <div class="card-subtle p-2.5">
              <div class="text-[11px] text-mute">${isUsd && f.r365 != null ? 'Último año real' : 'Mensual est.'}</div>
              <div class="text-lg font-extrabold num text-ink">${
                isUsd && f.r365 != null ? pct2(f.r365) : isUsd ? pct2(monthlyVal) : pct(monthlyVal)
              }</div>
            </div>
          </div>
          ${
            f.r30 != null && f.category !== 'mercadoDinero'
              ? `<p class="text-[11px] text-mute mt-2 num">Últimos 30 días reales: <b class="text-ink-2">${pct2(f.r30)}</b>${
                  f.r365 != null ? ` · Último año: <b class="text-ink-2">${pct2(f.r365)}</b>` : ''
                }</p>`
              : ''
          }
        </div>

        <button type="button" data-sim-fund="${esc(f.key)}" class="mt-4 w-full py-2.5 px-4 rounded-xl text-sm font-bold transition ${
          isSelected
            ? 'btn-primary'
            : 'card-em-soft text-em hover:opacity-90'
        }">${isSelected ? '✓ Simulando este fondo' : 'Simular este fondo'}</button>
      </article>`;
    })
    .join('');

  listEl.querySelectorAll('[data-sim-fund]').forEach((btn) => {
    btn.onclick = () => {
      onSelectFund(btn.dataset.simFund, true);
    };
  });

  renderInvestmentSimulator(state, onSelectFund);
}

export function renderInvestmentSimulator(state, onSelectFund) {
  const { funds, selectedKey, currency, amountArs, amountUsd, horizon, inflation } =
    state.inv;
  const isUsd = currency === 'USD';
  const amount = isUsd ? amountUsd : amountArs;
  const sel = $('inv-sim-select');
  const out = $('inv-sim-out');
  const horEl = $('inv-sim-horizons');

  // Plazos
  const horizons = [30, 90, 180, 365];
  horEl.innerHTML = horizons
    .map(
      (h) =>
        `<button type="button" data-inv-h="${h}" class="chip px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold ${
          horizon === h ? 'is-active' : ''
        }">${h === 365 ? '1 año' : `${h} días`}</button>`
    )
    .join('');

  horEl.querySelectorAll('button').forEach((btn) => {
    btn.onclick = () => {
      state.inv.horizon = +btn.dataset.invH;
      savePrefs({ invHorizon: state.inv.horizon });
      renderInvestmentSimulator(state, onSelectFund);
    };
  });

  if (!funds || !funds.length) {
    sel.innerHTML = '<option>Sin fondos disponibles</option>';
    out.innerHTML =
      '<p class="text-sm text-mute">Elegí un perfil de riesgo con fondos disponibles para simular.</p>';
    return;
  }

  sel.innerHTML = funds
    .map(
      (f) =>
        `<option value="${esc(f.key)}">${esc(f.manager)} — ${esc(f.base)} (${
          isUsd ? pct2(f.estAnnual) : pct(f.estAnnual)
        })</option>`
    )
    .join('');

  const fund = funds.find((f) => f.key === selectedKey) || funds[0];
  sel.value = fund.key;
  sel.onchange = () => onSelectFund(sel.value, false);

  const years = horizon / 365;
  const months = horizon / 30;
  const finalAmount = amount * Math.pow(1 + Math.max(fund.estAnnual, -0.95), years);
  const gain = finalAmount - amount;
  const gainPct = amount > 0 ? gain / amount : 0;

  const monthlyInf = isUsd
    ? Math.pow(1 + USD_ANNUAL_INFLATION_EST, 1 / 12) - 1
    : inflation
    ? inflation.monthlyRate
    : 0;
  const idleReal =
    monthlyInf > 0 ? amount / Math.pow(1 + monthlyInf, months) : amount;
  const idleLoss = amount - idleReal;
  // lo invertido, también descontando inflación
  const realAmount = finalAmount / Math.pow(1 + Math.max(monthlyInf, 0), months);
  const isMM = fund.category === 'mercadoDinero';
  const extra =
    monthlyInf > 0
      ? `<p>En plata de hoy, tu total equivale a <b>${fmtMoney(realAmount, currency)}</b>: ${
          realAmount >= amount ? 'le ganás a la inflación' : 'perdés poder de compra, aunque menos que dejándola quieta'
        }.</p>`
      : '';
  const perDay = amount * (Math.pow(1 + fund.estAnnual, 1 / 365) - 1);
  const risk = isMM
    ? `<p>Ganancia aproximada: <b>${fmtMoney(perDay, currency)}</b> por día y <b>${fmtMoney(amount * fund.estMonthly, currency)}</b> por mes, si la tasa no cambia.</p>`
    : `<p>Puede bajar. Por ejemplo, con una caída del 10% tendrías <b>${fmtMoney(amount * 0.9, currency)}</b>.</p>`;

  out.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
      <div class="card-subtle p-4">
        <div class="text-xs text-mute">Monto inicial</div>
        <div class="text-xl font-extrabold num text-ink mt-1">${fmtMoney(amount, currency)}</div>
        <div class="text-[11px] text-mute mt-0.5">${esc(fund.rescue)}</div>
      </div>
      <div class="card-em p-4">
        <div class="text-xs text-mute">Total estimado en ${horizon === 365 ? '1 año' : `${horizon} días`}</div>
        <div class="text-2xl font-extrabold num text-em mt-0.5">${fmtMoney(finalAmount, currency)}</div>
        <div class="text-xs num text-ink-2 mt-0.5">Ganancia: <b>${gain >= 0 ? '+' : ''}${fmtMoney(gain, currency)}</b> (${gain >= 0 ? '+' : ''}${pct(gainPct)})</div>
      </div>
      <div class="rounded-2xl p-4 alert-amber">
        <div class="text-xs opacity-80">Si la dejás quieta</div>
        <div class="text-xl font-extrabold num mt-1">${fmtMoney(idleReal, currency)}</div>
        <div class="text-xs opacity-80 mt-0.5">${
          monthlyInf > 0
            ? `Perdés ${fmtMoney(idleLoss, currency)} de poder de compra`
            : 'Sin dato de inflación'
        }</div>
      </div>
    </div>

    <div class="card-subtle p-4 mb-4 text-sm text-ink space-y-1">${extra}${risk}</div>

    <div class="chart-box">
      <canvas id="chart-inv-sim"></canvas>
    </div>

    <p class="text-xs text-mute mt-3 leading-relaxed">
      Proyección calculada con el rendimiento ${
        fund.category === 'mercadoDinero' ? 'diario anualizado actual' : 'real de los últimos 12 meses'
      } de <b>${esc(fund.base)}</b> (${isUsd ? pct2(fund.estAnnual) : pct(fund.estAnnual)} anual est.). Los rendimientos pasados no garantizan resultados futuros.
    </p>`;

  if (amount > 0) {
    renderInvestmentSimChart('chart-inv-sim', {
      amount,
      horizon,
      currency,
      fundName: fund.base,
      fundAnnualRate: fund.estAnnual,
      monthlyInflation: monthlyInf,
    });
  }
}
