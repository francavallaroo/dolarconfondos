/* ==========================================================
   Capa de red y normalización de APIs en tiempo real
   ========================================================== */

import {
  API,
  FUND_BRANDS,
  INVESTMENT_PARAMS,
  arNow,
  asRate,
  isUsdFund,
  median,
  num,
  pretty,
  ymd,
} from './config.js';
import { isCerTooShortForAnnualizedTir } from './recommend.js';
import { getCached, setCached } from './storage.js';

export async function getJSON(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCryptoYa(obj, kind) {
  if (!obj || typeof obj !== 'object') return [];
  const part = [];
  const nowSec = Date.now() / 1e3;
  const maxAgeH = kind === 'bank' ? 96 : 12;

  for (const [k, v] of Object.entries(obj)) {
    if (!v || typeof v !== 'object') continue;
    const buy = +(v.totalAsk || v.ask);
    const sell = +(v.totalBid || v.bid);
    let t = +v.time;
    if (t > 1e12) t /= 1e3;
    if (t > 0 && (nowSec - t) / 3600 > maxAgeH) continue;
    if (buy > 0 && sell > 0) {
      part.push({ name: pretty(k), key: k.toLowerCase(), kind, buy, sell });
    }
  }
  if (!part.length) return [];
  const mb = median(part.map((x) => x.buy));
  const ms = median(part.map((x) => x.sell));
  return part.filter(
    (x) =>
      x.buy > mb * 0.85 &&
      x.buy < mb * 1.15 &&
      x.sell > ms * 0.85 &&
      x.sell < ms * 1.15
  );
}

function normalizeComparaUsd(list) {
  if (!Array.isArray(list)) return [];
  const part = [];
  for (const v of list) {
    if (!v || v.stale) continue;
    const buy = +v.ask;
    const sell = +v.bid;
    if (!(buy > 0 && sell > 0)) continue;
    const isBank = Boolean(v.isBank);
    const usdType = v.usdType || (isBank ? 'Oficial' : 'Dólar');
    part.push({
      name: v.prettyName || pretty(v.slug || v.name || ''),
      key: String(v.slug || v.name || '').toLowerCase(),
      kind: isBank ? 'bank' : 'digital',
      subType: isBank ? `Banco · dólar ${usdType}` : `Dólar ${usdType}`,
      usdType,
      buy,
      sell,
      is24x7: Boolean(v.is24x7),
      hours: v.hours || null,
      logo: v.logoUrl || null,
      source: 'comparadolar',
    });
  }
  if (!part.length) return [];
  const mb = median(part.map((x) => x.buy));
  const ms = median(part.map((x) => x.sell));
  return part.filter(
    (x) =>
      x.buy > mb * 0.85 &&
      x.buy < mb * 1.15 &&
      x.sell > ms * 0.85 &&
      x.sell < ms * 1.15
  );
}

function normalizeComparaUsdt(list) {
  if (!Array.isArray(list)) return [];
  const part = [];
  for (const v of list) {
    if (!v || v.stale) continue;
    const buy = +(v.totalAsk || v.ask);
    const sell = +(v.totalBid || v.bid);
    if (!(buy > 0 && sell > 0)) continue;
    part.push({
      name: v.prettyName || pretty(v.slug || v.id || ''),
      key: String(v.slug || v.id || '').toLowerCase(),
      kind: 'digital',
      subType: 'Dólar digital (USDT)',
      usdType: 'USDT',
      buy,
      sell,
      is24x7: true,
      hours: null,
      logo: v.logo || null,
      source: 'comparadolar',
    });
  }
  if (!part.length) return [];
  const mb = median(part.map((x) => x.buy));
  const ms = median(part.map((x) => x.sell));
  return part.filter(
    (x) =>
      x.buy > mb * 0.85 &&
      x.buy < mb * 1.15 &&
      x.sell > ms * 0.85 &&
      x.sell < ms * 1.15
  );
}

export async function fetchDollarData({ force = false } = {}) {
  if (!force) {
    const hit = getCached('dollar');
    if (hit && hit.data && Array.isArray(hit.data.items) && hit.data.items.length) {
      return { ...hit.data, fromCache: true, cachedAt: hit.ts };
    }
  }

  const year = arNow().date.slice(0, 4);
  const [refsRes, cdUsdRes, cdUsdtRes, holRes] = await Promise.allSettled([
    getJSON(API.dolares),
    getJSON(API.comparaUsd),
    getJSON(API.comparaUsdt),
    getJSON(API.feriados(year)),
  ]);

  const refs =
    refsRes.status === 'fulfilled' && Array.isArray(refsRes.value)
      ? refsRes.value
      : [];
  const holidays =
    holRes.status === 'fulfilled' && Array.isArray(holRes.value)
      ? holRes.value
      : [];

  let items = [];
  if (cdUsdRes.status === 'fulfilled') {
    items.push(...normalizeComparaUsd(cdUsdRes.value));
  }
  if (cdUsdtRes.status === 'fulfilled') {
    items.push(...normalizeComparaUsdt(cdUsdtRes.value));
  }

  // Fallback automático a CriptoYa si ComparaDólar no respondió
  if (!items.length) {
    const [usdtRes, banksRes] = await Promise.allSettled([
      getJSON(API.usdt),
      getJSON(API.bancos),
    ]);
    if (usdtRes.status === 'fulfilled') {
      items.push(...normalizeCryptoYa(usdtRes.value, 'digital'));
    }
    if (banksRes.status === 'fulfilled') {
      items.push(...normalizeCryptoYa(banksRes.value, 'bank'));
    }
  }

  const payload = { refs, items, holidays };
  if (items.length) setCached('dollar', payload);
  return { ...payload, fromCache: false, cachedAt: Date.now() };
}

function buildFunds(latest, prev) {
  const prevMap = new Map((prev || []).map((x) => [x.fondo, x]));
  const latestDate = getLatestDate(latest);
  const out = [];

  for (const x of latest) {
    if (!isFreshEntry(x, latestDate, 14)) continue;
    let tna = asRate(x.tna);
    if (tna == null) {
      const q = prevMap.get(x.fondo);
      const a = num(x.vcp);
      const b = q && num(q.vcp);
      const days = q && (new Date(x.fecha) - new Date(q.fecha)) / 864e5;
      if (a && b && days > 0 && days <= 10) {
        tna = (Math.pow(a / b, 1 / days) - 1) * 365;
      }
    }
    if (tna == null || tna <= 0 || tna > 2) continue;

    const raw = String(x.fondo);
    const base = raw.replace(/\s*-?\s*clase\s+\w+.*$/i, '').trim();
    const brand = (FUND_BRANDS.find(([r]) => r.test(raw)) || [])[1] || null;
    const isA = /clase\s+a\b/i.test(raw) || !/clase/i.test(raw);

    out.push({
      raw,
      base,
      brand,
      isA,
      tna,
      tea: Math.pow(1 + tna / 365, 365) - 1,
      pat: num(x.patrimonio),
      fecha: x.fecha || null,
    });
  }

  const grouped = new Map();
  for (const f of out) {
    const c = grouped.get(f.base);
    if (
      !c ||
      (f.isA && !c.isA) ||
      (f.isA === c.isA && (f.pat || 0) > (c.pat || 0))
    ) {
      grouped.set(f.base, f);
    }
  }

  const list = [...grouped.values()];
  const topPat = new Set(
    [...list]
      .filter((f) => f.pat)
      .sort((a, b) => b.pat - a.pat)
      .slice(0, 8)
  );
  list.forEach((f) => {
    f.massive = Boolean(f.brand) || topPat.has(f);
  });
  return list;
}

export async function fetchPesosData({ force = false } = {}) {
  if (!force) {
    const hit = getCached('pesos');
    if (hit && hit.data && Array.isArray(hit.data.funds) && hit.data.funds.length) {
      return { ...hit.data, fromCache: true, cachedAt: hit.ts };
    }
  }

  const [u, pf] = await Promise.all([getJSON(API.fciU), getJSON(API.pf)]);
  let pen = [];
  try {
    pen = await getJSON(API.fciP);
  } catch {
    pen = [];
  }

  const funds = buildFunds(Array.isArray(u) ? u : [], pen)
    .filter((f) => f.massive)
    .sort((a, b) => b.tna - a.tna);

  const banks = (Array.isArray(pf) ? pf : [])
    .map((x) => ({ name: x.entidad, tna: asRate(x.tnaClientes) }))
    .filter((x) => x.tna > 0 && x.tna < 2)
    .sort((a, b) => b.tna - a.tna);

  if (!funds.length || !banks.length) {
    throw new Error('Sin datos de rendimientos');
  }

  const payload = { funds, banks, bestPf: banks[0] };
  setCached('pesos', payload);
  return { ...payload, fromCache: false, cachedAt: Date.now() };
}

async function fetchPastDay(cat, ago) {
  for (let i = 0; i < 7; i++) {
    try {
      const r = await getJSON(
        `${API.fciBase}${cat}/${ymd(new Date(Date.now() - (ago + i) * 864e5))}`,
        9000
      );
      if (Array.isArray(r) && r.length) return r;
    } catch {
      // probar día anterior
    }
  }
  return null;
}

function bestUsdFund(list, test) {
  const g = new Map();
  for (const f of list) {
    if (
      !isUsdFund(String(f.fondo)) ||
      !(num(f.vcp) > 0) ||
      !(num(f.patrimonio) > 0) ||
      !test(f)
    ) {
      continue;
    }
    const base = String(f.fondo).replace(/\s*-?\s*clase\s+\w+.*$/i, '').trim();
    const c = g.get(base) || { base, tot: 0, top: f };
    c.tot += num(f.patrimonio);
    if (num(f.patrimonio) > num(c.top.patrimonio)) c.top = f;
    g.set(base, c);
  }
  return [...g.values()].sort((a, b) => b.tot - a.tot)[0] || null;
}

const retOf = (f, past) => {
  if (!f || !past) return null;
  const q = past.find((x) => x.fondo === f.top.fondo);
  const a = num(f.top.vcp);
  const b = q && num(q.vcp);
  return a && b ? a / b - 1 : null;
};

/* ---------- Inflación mensual (ArgentinaDatos) ---------- */
function formatMonthLabel(isoDate) {
  const parts = String(isoDate || '').split('-');
  if (parts.length < 2) return isoDate || 'último mes';
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, 15);
  return d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
}

export async function fetchInflationData({ force = false } = {}) {
  if (!force) {
    const hit = getCached('inflacion');
    if (hit && hit.data && Number.isFinite(hit.data.monthlyRate)) {
      return { ...hit.data, fromCache: true, cachedAt: hit.ts };
    }
  }

  const raw = await getJSON(API.inflacion);
  if (!Array.isArray(raw) || !raw.length) {
    throw new Error('Sin datos de inflación');
  }
  const latest = raw[raw.length - 1];
  const val = num(latest.valor);
  if (val == null) throw new Error('Inflación inválida');

  const payload = {
    monthlyRate: val / 100,
    monthlyPct: val,
    fecha: latest.fecha,
    label: formatMonthLabel(latest.fecha),
    isMonthly: true,
    source: 'ArgentinaDatos (IPC mensual)',
    url: API.inflacion,
  };
  setCached('inflacion', payload);
  return { ...payload, fromCache: false, cachedAt: Date.now() };
}

/* ---------- FCIs por categoría y perfil de riesgo ---------- */
const FCI_MANAGERS = [
  [/mercado fondo/i, 'Mercado Pago'],
  [/ualintec|ual[áa]/i, 'Ualá'],
  [/personal pay/i, 'Personal Pay'],
  [/naranja/i, 'Naranja X'],
  [/prex/i, 'Prex'],
  [/cocos/i, 'Cocos'],
  [/balanz/i, 'Balanz'],
  [/fima/i, 'Galicia (Fima)'],
  [/galicia/i, 'Banco Galicia'],
  [/super ahorro|superfondo|supergesti[óo]n|santander/i, 'Santander'],
  [/iol|invertironline/i, 'IOL'],
  [/bbva|fba/i, 'BBVA'],
  [/macro|pionero/i, 'Banco Macro'],
  [/pellegrini|naci[óo]n/i, 'Banco Nación'],
  [/1810|provincia/i, 'Banco Provincia'],
  [/1822|raices/i, 'Banco Ciudad'],
  [/icbc|alpha/i, 'ICBC'],
  [/consultatio/i, 'Consultatio'],
  [/delta/i, 'Delta'],
  [/adcap/i, 'Adcap'],
  [/compass/i, 'Compass'],
  [/cohen/i, 'Cohen'],
  [/schroder/i, 'Schroders'],
  [/brubank/i, 'Brubank'],
  [/lemon/i, 'Lemon'],
  [/ripio/i, 'Ripio'],
  [/ita[úu]/i, 'Itaú'],
  [/toronto|galileo/i, 'Galileo'],
];

function extractManager(rawName) {
  const hit = FCI_MANAGERS.find(([r]) => r.test(rawName));
  if (hit) return hit[1];
  const first = String(rawName).trim().split(/\s+/)[0] || 'FCI';
  return first.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ0-9]/g, '') || 'FCI';
}

function getLatestDate(list) {
  let max = '';
  for (const x of list) {
    if (x && x.fecha && x.fecha > max) max = x.fecha;
  }
  return max;
}

function isFreshEntry(entry, latestDate, maxDays = 14) {
  if (!entry || !entry.fecha || !latestDate) return false;
  const diff = (new Date(latestDate) - new Date(entry.fecha)) / 864e5;
  return Number.isFinite(diff) && diff >= 0 && diff <= maxDays;
}

function buildCategoryFunds({
  latest,
  prev,
  past30,
  past365,
  currency,
  category,
  rescue,
  minTna = -0.95,
  maxTna = 3.5,
}) {
  const wantUsd = currency === 'USD';
  const latestDate = getLatestDate(latest);
  const prevMap = new Map((prev || []).map((x) => [x.fondo, x]));
  const p30Map = new Map((past30 || []).map((x) => [x.fondo, x]));
  const p365Map = new Map((past365 || []).map((x) => [x.fondo, x]));

  const out = [];
  for (const x of latest) {
    const raw = String(x.fondo || '').trim();
    if (!raw) continue;
    // los bonos largos se mueven demasiado para un perfil moderado
    if (category === 'rentaFija' && /larg/i.test(x.horizonte || '')) continue;
    const isUsd = isUsdFund(raw);
    if (wantUsd !== isUsd) continue;
    if (!isFreshEntry(x, latestDate, 14)) continue;
    const pat = num(x.patrimonio);
    const vcp = num(x.vcp);
    if (!(pat > 0) || !(vcp > 0)) continue;

    // Rendimiento 1 día (útil para Money Market)
    let tna = asRate(x.tna);
    const pq = prevMap.get(raw);
    if (tna == null && pq && num(pq.vcp) > 0) {
      const days = (new Date(x.fecha) - new Date(pq.fecha)) / 864e5;
      if (days > 0 && days <= 10) {
        tna = (Math.pow(vcp / num(pq.vcp), 1 / days) - 1) * 365;
      }
    }

    // Rendimiento real 30 días y 365 días desde VCP
    const q30 = p30Map.get(raw);
    const r30 =
      q30 && num(q30.vcp) > 0 ? vcp / num(q30.vcp) - 1 : null;
    const q365 = p365Map.get(raw);
    const r365 =
      q365 && num(q365.vcp) > 0 ? vcp / num(q365.vcp) - 1 : null;

    // Tasa anualizada representativa para ordenar y simular
    let estAnnual = null;
    if (category === 'mercadoDinero' && tna != null && tna > 0 && tna < 2) {
      estAnnual = tna;
    } else if (category !== 'mercadoDinero' && r365 != null && r365 > -0.8 && r365 < 4) {
      estAnnual = r365; // solo 12 meses reales: nunca anualizar un mes suelto
    }

    if (estAnnual == null || estAnnual < minTna || estAnnual > maxTna) continue;

    const base = raw.replace(/\s*-?\s*clase\s+\w+.*$/i, '').trim();
    const isA = /clase\s+a\b/i.test(raw) || !/clase/i.test(raw);
    const estMonthly =
      category === 'mercadoDinero' && tna != null && tna > 0
        ? Math.pow(1 + tna / 365, 30) - 1
        : Math.pow(1 + Math.max(estAnnual, -0.95), 1 / 12) - 1;
    const tea =
      category === 'mercadoDinero' && tna != null && tna > 0
        ? Math.pow(1 + tna / 365, 365) - 1
        : estAnnual;

    out.push({
      key: `${category}:${base}`,
      raw,
      base,
      manager: extractManager(raw),
      category,
      currency,
      rescue,
      horizonte: x.horizonte || '',
      isA,
      pat,
      tna: category === 'mercadoDinero' && tna != null ? tna : estAnnual,
      tea,
      estAnnual,
      estMonthly,
      r30,
      r365,
      fecha: x.fecha,
    });
  }

  // Agrupar por fondo base, priorizando Clase A y mayor patrimonio
  const grouped = new Map();
  for (const f of out) {
    const c = grouped.get(f.base);
    if (!c || (f.isA && !c.isA) || (f.isA === c.isA && f.pat > c.pat)) {
      grouped.set(f.base, f);
    }
  }

  const list = [...grouped.values()];
  // Para evitar fondos muy chicos o ruidosos, priorizar patrimonio sólido
  const sortedByPat = [...list].sort((a, b) => b.pat - a.pat);
  const pool = sortedByPat.slice(0, Math.min(35, sortedByPat.length));

  // Ordenar por rendimiento anual estimado descendente
  return pool.sort((a, b) => b.estAnnual - a.estAnnual).slice(0, 12);
}

const RISK_CATEGORIES = {
  ARS: {
    bajo: [{ cat: 'mercadoDinero', rescue: 'T+0 (en el día)' }],
    moderado: [{ cat: 'rentaFija', rescue: 'T+1 (24 hs)' }],
    alto: [
      { cat: 'rentaVariable', rescue: 'T+2 (48 hs)' },
      { cat: 'rentaMixta', rescue: 'T+2 (48 hs)' },
    ],
  },
  USD: {
    bajo: [{ cat: 'mercadoDinero', rescue: 'T+0 / T+1' }],
    moderado: [{ cat: 'rentaFija', rescue: 'T+1 / T+2' }],
    alto: [
      { cat: 'rentaMixta', rescue: 'T+2 (48 hs)' },
      { cat: 'rentaVariable', rescue: 'T+2 (48 hs)' },
    ],
  },
};

export async function fetchInvestmentFunds({ currency, risk, force = false }) {
  const cacheKey = `inv2_${currency}_${risk}`;
  if (!force) {
    const hit = getCached(cacheKey);
    if (hit && Array.isArray(hit.data)) {
      return { funds: hit.data, fromCache: true, cachedAt: hit.ts };
    }
  }

  const specs = RISK_CATEGORIES[currency]?.[risk] || RISK_CATEGORIES.ARS.bajo;
  const groups = await Promise.all(
    specs.map(async ({ cat, rescue }) => {
      const latest = await getJSON(`${API.fciBase}${cat}/ultimo`);
      let prev = [];
      let past30 = null;
      let past365 = null;
      if (cat === 'mercadoDinero') {
        const [p, m30, m365] = await Promise.allSettled([
          getJSON(`${API.fciBase}${cat}/penultimo`),
          fetchPastDay(cat, 30),
          fetchPastDay(cat, 365),
        ]);
        prev = p.status === 'fulfilled' && Array.isArray(p.value) ? p.value : [];
        past30 = m30.status === 'fulfilled' ? m30.value : null;
        past365 = m365.status === 'fulfilled' ? m365.value : null;
      } else {
        const [m30, m365] = await Promise.allSettled([
          fetchPastDay(cat, 30),
          fetchPastDay(cat, 365),
        ]);
        past30 = m30.status === 'fulfilled' ? m30.value : null;
        past365 = m365.status === 'fulfilled' ? m365.value : null;
      }

      return buildCategoryFunds({
        latest: Array.isArray(latest) ? latest : [],
        prev,
        past30,
        past365,
        currency,
        category: cat,
        rescue,
      });
    })
  );

  // Combinar y deduplicar si hay varias categorías (riesgo alto)
  const merged = new Map();
  for (const list of groups) {
    for (const f of list) {
      if (!merged.has(f.base) || f.pat > merged.get(f.base).pat) {
        merged.set(f.base, f);
      }
    }
  }

  const funds = [...merged.values()]
    .sort((a, b) => b.estAnnual - a.estAnnual)
    .slice(0, 12);

  setCached(cacheKey, funds);
  return { funds, fromCache: false, cachedAt: Date.now() };
}

export async function fetchUsdFunds({ force = false } = {}) {
  if (!force) {
    const hit = getCached('usd');
    if (hit && Array.isArray(hit.data) && hit.data.length) {
      return hit.data;
    }
  }

  const [mm, rf] = await Promise.all([
    getJSON(API.fciU),
    getJSON(`${API.fciRfBase}ultimo`),
  ]);

  const A = bestUsdFund(Array.isArray(mm) ? mm : [], () => true);
  let B = bestUsdFund(Array.isArray(rf) ? rf : [], (f) =>
    /corto|medi/i.test(f.horizonte || '')
  );
  let wide = false;
  if (!B) {
    B = bestUsdFund(Array.isArray(rf) ? rf : [], () => true);
    wide = Boolean(B);
  }
  if (!A && !B) throw new Error('Sin fondos en dólares');

  const [m30, m365, r30, r365] = await Promise.all([
    fetchPastDay('mercadoDinero', 30),
    fetchPastDay('mercadoDinero', 365),
    fetchPastDay('rentaFija', 30),
    fetchPastDay('rentaFija', 365),
  ]);

  const result = [
    A && {
      tag: 'Para tenerlos disponibles ya',
      f: A,
      r30: retOf(A, m30),
      r365: retOf(A, m365),
      liq: 'Suele poder rescatarse en el día o a las 24 hs.',
      why: 'Fondo de mercado de dinero: invierte a muy corto plazo y es el de menor riesgo entre los fondos en dólares.',
    },
    B && {
      tag: 'Para dejarlos más tiempo',
      f: B,
      r30: retOf(B, r30),
      r365: retOf(B, r365),
      liq: 'Suele tardar 24 a 72 hs en rescatarse.',
      why: wide
        ? 'Es el fondo de renta fija en dólares más grande, pero no pudimos confirmar su horizonte: revisá su nivel de riesgo antes de invertir.'
        : 'Fondo de renta fija en dólares de horizonte corto a mediano: busca rendir algo más que el de mercado de dinero, a cambio de más variación y rescate menos inmediato.',
    },
  ].filter(Boolean);

  setCached('usd', result);
  return result;
}

/* ---------- Comparador: LECAPs, Bonos CER, Cauciones, Plazo Fijo y MM ---------- */
// ArgentinaDatos devuelve letras, bonos-cer y cauciones SIEMPRE en puntos porcentuales (ej. 1.5 = 1,5%)
const asPct = (v) => {
  const n = num(v);
  return n == null ? null : n / 100;
};

function normalizeLetras(raw) {
  const list = raw && Array.isArray(raw.letras) ? raw.letras : [];
  const updatedAt = (raw && raw.fechaActualizacion) || null;
  let excludedCount = 0;
  const items = list
    .map((x) => {
      const hasFields = x && x.ticker && x.fechaVencimiento && x.tnaPorcentaje != null;
      if (!hasFields) {
        excludedCount++;
        return null;
      }
      const tna = asPct(x.tnaPorcentaje);
      const tea = asPct(x.teaPorcentaje);
      const tem = asPct(x.temPorcentaje);
      const days = num(x.diasAlVencimiento);
      const price = num(x.precioArs);
      if (tna == null || tna <= 0 || tna > 3 || !/^\d{4}-\d{2}-\d{2}/.test(String(x.fechaVencimiento))) {
        excludedCount++;
        return null;
      }
      return {
        ticker: String(x.ticker).trim(),
        price,
        tna,
        tea: tea != null && tea > 0 ? tea : Math.pow(1 + tna / 365, 365) - 1,
        tem: tem != null ? tem : Math.pow(1 + (tea || tna), 1 / 12) - 1,
        days: days != null && days > 0 ? Math.round(days) : null,
        maturity: String(x.fechaVencimiento).slice(0, 10),
        fecha: updatedAt,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.maturity.localeCompare(b.maturity));
  return { items, updatedAt, excludedCount };
}

function normalizeBonosCer(raw) {
  const list = raw && Array.isArray(raw.bonos) ? raw.bonos : [];
  const updatedAt = (raw && raw.fechaActualizacion) || null;
  const asOfMs = Date.parse(arNow().date);
  const minDays = INVESTMENT_PARAMS.minCerDaysToMaturity || 60;
  let excludedCount = 0;
  const excludedOutliers = [];
  const items = list
    .map((x) => {
      const ticker = String((x && x.ticker) || '').trim();
      const tir = asPct(x && x.tirPorcentaje);
      const vol = num(x && x.volumen) || 0;
      const mat = String((x && x.fechaVencimiento) || '').slice(0, 10);
      const matMs = Date.parse(mat);
      const days = Number.isFinite(matMs) && Number.isFinite(asOfMs)
        ? Math.round((matMs - asOfMs) / 864e5)
        : null;
      if (!ticker || /D$|C$/i.test(ticker) || !(vol > 0) || !(days > 0) || tir == null || tir < -0.1) {
        excludedCount++;
        return null;
      }
      // Corte por días al vencimiento: por el rezago del índice CER (~10 días hábiles + rezago IPC INDEC ≈ 45-60d),
      // anualizar la TIR real de títulos muy cortos (ej. X29E7) distorsiona la tasa.
      if (isCerTooShortForAnnualizedTir(days, minDays)) {
        excludedCount++;
        excludedOutliers.push(`${ticker} (${days}d al venc., mín. ${minDays}d)`);
        return null;
      }
      return {
        ticker,
        price: num(x.precioArs),
        tirReal: tir,
        volume: vol,
        days,
        maturity: mat,
        fecha: updatedAt,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.maturity.localeCompare(b.maturity));
  return { items, updatedAt, excludedCount, excludedOutliers };
}

function normalizeCauciones(list, maxRate = 3) {
  if (!Array.isArray(list)) return { items: [], updatedAt: null, excludedCount: 0 };
  let excludedCount = 0;
  let updatedAt = null;
  const items = list
    .map((x) => {
      if (!x) {
        excludedCount++;
        return null;
      }
      const plazo = num(x.plazo);
      const tasa = asPct(x.tasaActual);
      const monto = num(x.montoContado) || 0;
      const fAct = x.fechaActualizacion || null;
      if (fAct && (!updatedAt || fAct > updatedAt)) updatedAt = fAct;
      if (!(plazo > 0) || tasa == null || tasa <= 0 || tasa > maxRate) {
        excludedCount++;
        return null;
      }
      return {
        plazo: Math.round(plazo),
        tna: tasa,
        monto,
        fechaOperacion: x.fechaOperacion ? String(x.fechaOperacion).slice(0, 10) : '',
        fechaVencimiento: x.fechaVencimiento ? String(x.fechaVencimiento).slice(0, 10) : '',
        fecha: fAct,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.plazo - b.plazo);
  return { items, updatedAt, excludedCount };
}

export async function fetchFixedIncomeAlternatives({ force = false } = {}) {
  if (!force) {
    const hit = getCached('alternatives');
    if (hit && hit.data && hit.data.sources) {
      return { ...hit.data, fromCache: true, cachedAt: hit.ts };
    }
  }

  const curYear = Number(arNow().date.slice(0, 4));
  const [letrasRes, cerRes, caucArsRes, caucUsdRes, pfRes, mmRes, mmPrevRes, holCurRes, holNextRes] =
    await Promise.allSettled([
      getJSON(API.letras),
      getJSON(API.bonosCer),
      getJSON(API.caucionesArs),
      getJSON(API.caucionesUsd),
      getJSON(API.pf),
      getJSON(API.fciU),
      getJSON(API.fciP),
      getJSON(API.feriados(curYear)),
      getJSON(API.feriados(curYear + 1)),
    ]);

  const letrasRaw = letrasRes.status === 'fulfilled' ? letrasRes.value : null;
  const cerRaw = cerRes.status === 'fulfilled' ? cerRes.value : null;
  const caucArsRaw = caucArsRes.status === 'fulfilled' ? caucArsRes.value : null;
  const caucUsdRaw = caucUsdRes.status === 'fulfilled' ? caucUsdRes.value : null;
  const pfRaw = pfRes.status === 'fulfilled' ? pfRes.value : null;
  const mmRaw = mmRes.status === 'fulfilled' && Array.isArray(mmRes.value) ? mmRes.value : [];
  const mmPrevRaw =
    mmPrevRes.status === 'fulfilled' && Array.isArray(mmPrevRes.value)
      ? mmPrevRes.value
      : [];

  const holidays = [
    ...(holCurRes.status === 'fulfilled' && Array.isArray(holCurRes.value) ? holCurRes.value : []),
    ...(holNextRes.status === 'fulfilled' && Array.isArray(holNextRes.value) ? holNextRes.value : []),
  ];

  const letrasNorm = normalizeLetras(letrasRaw);
  const cerNorm = normalizeBonosCer(cerRaw);
  const caucArsNorm = normalizeCauciones(caucArsRaw, 3);
  const caucUsdNorm = normalizeCauciones(caucUsdRaw, 0.5);

  // La API de Plazo Fijo NO devuelve campo de fecha: se preserva fecha: null ("fecha no informada")
  let pfExcluded = 0;
  const banks = (Array.isArray(pfRaw) ? pfRaw : [])
    .map((x) => {
      if (!x || !x.entidad) {
        pfExcluded++;
        return null;
      }
      const tna = asRate(x.tnaClientes);
      if (tna == null || tna <= 0 || tna >= 2) {
        pfExcluded++;
        return null;
      }
      const rawTnaNo = asRate(x.tnaNoClientes);
      return {
        name: String(x.entidad).trim(),
        tna,
        tnaNoClientes: rawTnaNo != null && rawTnaNo > 0 && rawTnaNo < 2 ? rawTnaNo : null,
        fecha: null, // API no informa fecha
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.tna - a.tna);

  const allMmFunds = buildFunds(mmRaw, mmPrevRaw);
  const mmFunds = allMmFunds
    .filter((f) => f.massive && !isUsdFund(f.raw))
    .sort((a, b) => (b.pat || 0) - (a.pat || 0));

  const mmUsdFunds = allMmFunds
    .filter((f) => isUsdFund(f.raw) && (f.pat || 0) > 0 && f.tna > 0 && f.tna < 0.25)
    .sort((a, b) => (b.pat || 0) - (a.pat || 0));
  const bestMmUsd = mmUsdFunds[0] || null;
  const mmDate = getLatestDate(mmRaw) || null;

  // Usar la mediana de los Money Market más grandes para evitar picos puntuales de 1 día
  const topMm = mmFunds.slice(0, 10);
  const mmMedianTna = topMm.length ? median(topMm.map((f) => f.tna)) : null;
  const bestMmArs =
    topMm.length && mmMedianTna != null
      ? {
          ...topMm[0],
          base: 'Mediana Money Market (grandes fondos)',
          brand: `Mediana de ${topMm.length} fondos grandes`,
          tna: mmMedianTna,
          tea: Math.pow(1 + mmMedianTna / 365, 365) - 1,
          fecha: mmDate,
        }
      : null;
  const bestPf = banks[0] || null;

  const updatedAt =
    letrasNorm.updatedAt ||
    caucArsNorm.updatedAt ||
    cerNorm.updatedAt ||
    mmDate ||
    null;

  const sources = {
    mm: {
      name: 'ArgentinaDatos · FCI Money Market',
      url: API.fciU,
      date: mmDate,
      validCount: topMm.length,
      excludedCount: Math.max(0, mmRaw.length - allMmFunds.length),
      reason: mmRes.status === 'rejected' ? 'API sin respuesta' : !mmRaw.length ? 'Sin datos' : null,
    },
    pf: {
      name: 'ArgentinaDatos · Tasas Plazo Fijo (BCRA)',
      url: API.pf,
      date: null, // Verificado: la API no incluye fecha
      dateMissing: true,
      validCount: banks.length,
      excludedCount: pfExcluded,
      reason: pfRes.status === 'rejected' ? 'API sin respuesta' : !banks.length ? 'Sin datos válidos' : null,
    },
    letras: {
      name: 'ArgentinaDatos · LECAPs y BONCAPs',
      url: API.letras,
      date: letrasNorm.updatedAt,
      validCount: letrasNorm.items.length,
      excludedCount: letrasNorm.excludedCount,
      reason: letrasRes.status === 'rejected' ? 'API sin respuesta' : !letrasNorm.items.length ? 'Sin letras válidas' : null,
    },
    bonosCer: {
      name: 'ArgentinaDatos · Bonos CER',
      url: API.bonosCer,
      date: cerNorm.updatedAt,
      validCount: cerNorm.items.length,
      excludedCount: cerNorm.excludedCount,
      excludedOutliers: cerNorm.excludedOutliers,
      reason: cerRes.status === 'rejected' ? 'API sin respuesta' : !cerNorm.items.length ? 'Sin bonos válidos' : null,
    },
    caucionesArs: {
      name: 'ArgentinaDatos · Cauciones ARS',
      url: API.caucionesArs,
      date: caucArsNorm.updatedAt,
      validCount: caucArsNorm.items.length,
      excludedCount: caucArsNorm.excludedCount,
      reason: caucArsRes.status === 'rejected' ? 'API sin respuesta' : !caucArsNorm.items.length ? 'Sin cauciones válidas' : null,
    },
    caucionesUsd: {
      name: 'ArgentinaDatos · Cauciones USD',
      url: API.caucionesUsd,
      date: caucUsdNorm.updatedAt,
      validCount: caucUsdNorm.items.length,
      excludedCount: caucUsdNorm.excludedCount,
      reason: caucUsdRes.status === 'rejected' ? 'API sin respuesta' : !caucUsdNorm.items.length ? 'Sin cauciones válidas' : null,
    },
  };

  const payload = {
    letras: letrasNorm.items,
    bonosCer: cerNorm.items,
    caucionesArs: caucArsNorm.items,
    caucionesUsd: caucUsdNorm.items,
    bestPf,
    topBanks: banks.slice(0, 5),
    bestMmArs,
    bestMmUsd,
    holidays,
    sources,
    updatedAt,
  };

  setCached('alternatives', payload);
  return { ...payload, fromCache: false, cachedAt: Date.now() };
}
