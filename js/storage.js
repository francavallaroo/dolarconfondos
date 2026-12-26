/* ==========================================================
   Persistencia segura en localStorage
   ========================================================== */

const KEY = 'tpbp_prefs_v3';

const DEFAULTS = {
  theme: null, // null = respetar preferencia del sistema
  tab: 'dolar', // 'dolar' | 'inversiones'
  dMode: 'buy',
  dKind: 'all',
  dDir: 'p2u',
  dCalcAmount: 100000,
  dCalcSource: 'best', // 'best' o casa de dólar de referencia
  invCurrency: 'ARS', // 'ARS' | 'USD'
  invAmountArs: 1500000,
  invAmountUsd: 1000,
  invLiquidMode: 'none', // 'none' | 'partial' | 'all'
  invLiquidAmountArs: 500000,
  invLiquidAmountUsd: 200,
  invRisk: 'bajo', // 'bajo' | 'moderado' | 'alto'
  invHorizonMode: 'days', // 'days' | 'date'
  invHorizon: 90, // 30 | 90 | 180 | 365
  invTargetDate: '', // 'YYYY-MM-DD' cuando invHorizonMode === 'date'
  invAlycFee: 0.0025, // comisión estimada por operación en ALyC (0.25%)
  invSelectedFundKey: null,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(partial) {
  try {
    const current = loadPrefs();
    localStorage.setItem(KEY, JSON.stringify({ ...current, ...partial }));
  } catch {
    // localStorage no disponible o lleno
  }
}

/* ---------- Caché temporal en sessionStorage (5 min) ---------- */
const CACHE_PREFIX = 'tpbp_cache_v2_';
export const CACHE_TTL_MS = 5 * 60 * 1000;

export function getCached(name, ttlMs = CACHE_TTL_MS) {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + name);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || typeof entry.ts !== 'number') return null;
    if (Date.now() - entry.ts > ttlMs) {
      sessionStorage.removeItem(CACHE_PREFIX + name);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

export function setCached(name, data) {
  try {
    sessionStorage.setItem(
      CACHE_PREFIX + name,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // sessionStorage no disponible o lleno
  }
}

export function clearCache(name) {
  try {
    if (name) {
      sessionStorage.removeItem(CACHE_PREFIX + name);
    } else {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith(CACHE_PREFIX))
        .forEach((k) => sessionStorage.removeItem(k));
    }
  } catch {
    // ignorar
  }
}
