/* ==========================================================
   Configuración, endpoints y utilidades de formato
   ========================================================== */

export const API = {
  dolares: 'https://dolarapi.com/v1/dolares',
  comparaUsd: 'https://api.comparadolar.ar/usd',
  comparaUsdt: 'https://api.comparadolar.ar/usdt',
  usdt: 'https://criptoya.com/api/usdt/ars/1',
  bancos: 'https://criptoya.com/api/bancostodos',
  inflacion: 'https://api.argentinadatos.com/v1/finanzas/indices/inflacion',
  fciU: 'https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/ultimo',
  fciP: 'https://api.argentinadatos.com/v1/finanzas/fci/mercadoDinero/penultimo',
  fciRfBase: 'https://api.argentinadatos.com/v1/finanzas/fci/rentaFija/',
  fciBase: 'https://api.argentinadatos.com/v1/finanzas/fci/',
  pf: 'https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo',
  letras: 'https://api.argentinadatos.com/v1/finanzas/letras',
  bonosCer: 'https://api.argentinadatos.com/v1/finanzas/bonos-cer',
  caucionesArs: 'https://api.argentinadatos.com/v1/finanzas/cauciones/ars',
  caucionesUsd: 'https://api.argentinadatos.com/v1/finanzas/cauciones/usd',
  feriados: (year) => `https://api.argentinadatos.com/v1/feriados/${year}`,
};

/* ---------- Parámetros editables del motor de inversión ----------
   Montos mínimos en `null` = no verificables automáticamente -> UI muestra "consultar".
   Actualizá estos valores y su `date` si cambian las condiciones de tu broker/banco. */
export const INVESTMENT_PARAMS = {
  maxBusinessDaysAge: 5, // Regla de frescura solo para datos diarios
  minExtraRatioVsMm: 0.005, // 0,5% neto sobre el tramo invertido para justificar abrir cuenta/ALyC
  smallGainRatio: 0.002, // 0,2% neto sobre el monto total: por debajo se avisa que la ganancia es muy chica
  minCerDaysToMaturity: 60, // Corte por rezago CER (~10 días hábiles + rezago IPC INDEC ≈ 45-60 días)
  horizonOptions: [30, 90, 180, 365],
  alycFeeOptions: [0, 0.0025, 0.005],
  defaultAlycFee: 0.0025,
  defaultCaucionFeeAnnual: {
    ARS: 0.01, // 1,0% anual prorrateado por días (supuesto editable)
    USD: 0.005, // 0,5% anual prorrateado por días (supuesto editable)
  },
  caucionFeeAnnualOptions: {
    ARS: [0, 0.005, 0.01, 0.02],
    USD: [0, 0.001, 0.005, 0.01],
  },
  fees: {
    mm: {
      value: 0,
      source: 'Sin comisión de entrada/salida (gastos incluidos en el VCP)',
      date: '2026-12-26',
    },
    pf: {
      value: 0,
      source: 'Plazo fijo tradicional sin comisión en homebanking',
      date: '2026-12-26',
    },
    alycDefault: {
      value: 0.0025, // 0,25% por operación (ej. compra de LECAP) — supuesto editable
      isAssumption: true,
      label: 'Supuesto editable (puede cambiar qué opción gana)',
      source:
        'Varía por ALyC. Para cauciones se usa tasa anual por moneda prorrateada por días (ref. web 26/12/2026: Balanz digital hasta 0,50% anual ARS / 0,10% USD; IOL ~1,8% anual ARS; PPI 2% + IVA anual ARS / hasta 1% + IVA USD). Revisar en tu broker.',
      date: '2026-12-26',
    },
    caucionAnnual: {
      ARS: 0.01,
      USD: 0.005,
      isAssumption: true,
      label: 'Supuesto editable anual prorrateado por días (puede cambiar qué opción gana)',
      source:
        'Ref. web 26/12/2026: Balanz digital hasta 0,50% anual ARS / 0,10% USD; IOL ~1,8% anual ARS; PPI 2% + IVA anual ARS / hasta 1% + IVA USD (+ derechos BYMA e IVA). Revisar en tu broker.',
      date: '2026-12-26',
    },
  },
  minAmounts: {
    ARS: {
      mm: { value: null, source: 'Varía según billetera/FCI', date: null },
      pf: {
        value: null,
        source:
          'No confirmado un mínimo único (el BCRA fija el plazo mínimo de 30 días, no el monto; cada banco define el suyo). Consultar en tu banco.',
        date: '2026-12-26',
      },
      caucion: { value: null, source: 'Varía según ALyC', date: null },
      lecap: { value: null, source: 'Varía según precio del VN y mínimo de la ALyC', date: null },
      cer: { value: null, source: 'Varía según precio del bono y mínimo de la ALyC', date: null },
      fci: { value: null, source: 'Varía según administradora/clase', date: null },
    },
    USD: {
      mm: { value: null, source: 'Varía según administradora/clase', date: null },
      caucion: { value: null, source: 'Varía según ALyC', date: null },
      fci: { value: null, source: 'Varía según administradora/clase', date: null },
    },
  },
  assumptions: {
    usdInflationAnnualEst: {
      value: 0.028,
      isAssumption: true,
      label: 'Supuesto: inflación EE.UU. ~2,8% anual',
      source: 'Supuesto orientativo interno (no proviene de API en vivo)',
      date: '2026-12-26',
    },
  },
};

export const REF_DOLLARS = [
  ['oficial', 'Oficial'],
  ['blue', 'Blue'],
  ['bolsa', 'MEP'],
  ['contadoconliqui', 'CCL'],
  ['cripto', 'Cripto'],
];

export const KINDS = {
  all: 'Todas',
  digital: 'Billeteras y exchanges',
  bank: 'Bancos',
};

export const OPEN247 = ['uala', 'reba']; // apps que informan dólar oficial 24/7

export const NAMES = {
  lemoncash: 'Lemon',
  binancep2p: 'Binance P2P',
  belo: 'Belo',
  buenbit: 'Buenbit',
  ripio: 'Ripio',
  fiwind: 'Fiwind',
  letsbit: 'Letsbit',
  satoshitango: 'SatoshiTango',
  decrypto: 'Decrypto',
  bitso: 'Bitso',
  cocoscrypto: 'Cocos Crypto',
  tiendacrypto: 'TiendaCrypto',
  argenbtc: 'ArgenBTC',
  eluter: 'Eluter',
  pluscrypto: 'Plus Crypto',
  nacion: 'Banco Nación',
  galicia: 'Galicia',
  santander: 'Santander',
  bbva: 'BBVA',
  macro: 'Banco Macro',
  provincia: 'Banco Provincia',
  ciudad: 'Banco Ciudad',
  icbc: 'ICBC',
  hsbc: 'HSBC',
  supervielle: 'Supervielle',
  patagonia: 'Banco Patagonia',
  hipotecario: 'Banco Hipotecario',
  brubank: 'Brubank',
  comafi: 'Comafi',
  piano: 'Banco Piano',
  bind: 'Banco Industrial',
  credicoop: 'Credicoop',
  itau: 'Itaú',
};

export const FUND_BRANDS = [
  [/mercado fondo/i, 'Mercado Pago'],
  [/ualintec|ual[áa]/i, 'Ualá'],
  [/fima/i, 'Banco Galicia'],
  [/super ahorro|santander/i, 'Santander'],
  [/naranja/i, 'Naranja X'],
  [/prex/i, 'Prex'],
  [/cocos/i, 'Cocos'],
  [/balanz/i, 'Balanz'],
  [/bbva/i, 'BBVA'],
  [/macro/i, 'Banco Macro'],
  [/galicia/i, 'Banco Galicia'],
  [/naci[óo]n/i, 'Banco Nación'],
  [/ita[úu]/i, 'Itaú'],
  [/brubank/i, 'Brubank'],
  [/lemon/i, 'Lemon'],
  [/ripio/i, 'Ripio'],
  [/iol|invertironline/i, 'IOL'],
  [/personal pay/i, 'Personal Pay'],
];

export const $ = (id) => document.getElementById(id);

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

export const ars = (n, d = 0) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(n);

export const usd = (n) =>
  'US$ ' +
  new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

export const pct = (n) =>
  (n * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + '%';

export const pct2 = (n) =>
  (n * 100).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + '%';

export const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

export const asRate = (v) => {
  const n = num(v);
  return n == null ? null : n > 3 ? n / 100 : n;
};

export const parseDigits = (el) => {
  const n = parseInt(String(el.value).replace(/\D/g, ''), 10) || 0;
  el.value = n ? n.toLocaleString('es-AR') : '';
  return n;
};

export const formatInputValue = (n) =>
  n > 0 ? Math.round(n).toLocaleString('es-AR') : '';

export const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

export const pretty = (k) =>
  NAMES[k.toLowerCase()] ||
  k.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const ageH = (x) => {
  const t = Date.parse(x.fechaActualizacion);
  return Number.isFinite(t) ? (Date.now() - t) / 36e5 : null;
};

export const isStaleRef = (x) => {
  const a = ageH(x);
  return a == null || a > 96;
};

export const formatDateShort = (iso) => {
  const t = new Date(iso);
  return Number.isFinite(t.getTime())
    ? t.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'sin fecha';
};

export const ymd = (d) =>
  `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(
    d.getDate()
  ).padStart(2, '0')}`;

export function arNow() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Argentina/Buenos_Aires',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .formatToParts(new Date())
    .reduce((o, x) => ((o[x.type] = x.value), o), {});
  return {
    wd: parts.weekday,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    min: (+parts.hour % 24) * 60 + +parts.minute,
  };
}

export const isUsdFund = (n) =>
  /d[óo]lar|usd|u\$s/i.test(n) && !/link/i.test(n);

export const skel = (n, h = 'h-16') =>
  Array.from({ length: n }, () => `<div class="sk ${h}"></div>`).join('');

export const errBox = (action, msg) =>
  `<div class="card p-6 text-center">
    <p class="font-bold text-ink">${esc(msg)}</p>
    <p class="text-mute text-sm mt-1">Puede ser tu conexión o que el servicio esté lento. No mostramos números inventados para no engañarte.</p>
    <button data-retry="${action}" class="btn-primary mt-4 px-5 py-2.5 rounded-xl font-bold text-sm">Reintentar</button>
  </div>`;
