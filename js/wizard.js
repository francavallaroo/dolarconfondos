/* ==========================================================
   Asistente guiado interactivo ("¿Qué hago con mi plata?")
   Un paso a la vez para Dólar e Inversiones
   ========================================================== */

import { $, ars, esc, pct, pct2, usd } from './config.js';
import { is247, isItemOpen } from './ui.js';

function fmtMoney(amount, currency, dec = 0) {
  return currency === 'USD' ? usd(amount) : ars(amount, dec);
}

function fmtShortDate(iso) {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
}

/* ==========================================================
   GUÍAS PASO A PASO (en criollo)
   ========================================================== */
function getInvestmentSteps(option, amount, currency) {
  const amt = fmtMoney(amount, currency);
  if (option.id === 'pf') {
    return [
      `Entrá al homebanking o app de <b>${esc(option.provider)}</b>.`,
      `Andá a <b>Inversiones → Plazo Fijo → Tradicional</b>.`,
      `Ingresá <b>${amt}</b> y elegí <b>30 días</b> (renovación manual, para decidir cada mes).`,
      `Confirmá: no vas a poder tocar esa plata hasta que venza. Al día 30 te acreditan capital + interés.`,
    ];
  }
  if (option.id === 'mm') {
    return [
      `Abrí tu billetera o banco (ej. Mercado Pago, Ualá, Personal Pay o tu banco).`,
      `Ingresá <b>${amt}</b> y activá la cuenta remunerada / suscribí al <b>Fondo Money Market</b>.`,
      `Tu plata empieza a rendir día a día con interés compuesto.`,
      `Si necesitás usarla, la retirás en el día (<b>T+0</b>) sin penalidad.`,
    ];
  }
  if (option.id === 'lecap') {
    return [
      `Entrá a tu <b>ALyC / broker</b> (ej. Balanz, IOL, Cocos, PPI, Bull Market) con <b>${amt}</b> disponibles en pesos.`,
      `Buscá el ticker <b>${esc(option.ticker)}</b> en la sección <b>Letras / Bonos / Renta Fija</b>.`,
      `Comprá en <b>Contado Inmediato (CI)</b> o <b>24 hs (T+1)</b> mirando el precio de la punta vendedora.`,
      option.holdsToMaturity
        ? `Mantenela hasta el <b>${fmtShortDate(option.maturity)}</b> para cobrar la tasa fija acordada.`
        : `Si necesitás salir antes del <b>${fmtShortDate(option.maturity)}</b>, vendela en el mercado (su precio puede variar un poco).`,
    ];
  }
  if (option.id === 'caucion' || option.id === 'caucion-usd') {
    return [
      `Entrá a tu <b>ALyC / broker</b> con <b>${amt}</b> disponibles.`,
      `Buscá <b>Cauciones</b> (o "Caución colocadora").`,
      `Elegí el plazo de <b>${option.plazo} días</b> y cargá el monto <b>${amt}</b>.`,
      `Confirmá la orden: el día <b>${fmtShortDate(option.maturity)}</b> vuelven tu capital + interés a la cuenta.`,
    ];
  }
  if (option.id === 'cer') {
    return [
      `Entrá a tu <b>ALyC / broker</b> con <b>${amt}</b> disponibles en pesos.`,
      `Buscá el bono <b>${esc(option.ticker)}</b> (ajusta por inflación CER).`,
      `Compralo y tené en cuenta que su precio sube y baja día a día según expectativas de inflación.`,
      `Conviene si pensás dejarlo varios meses y querés cubrirte si la inflación acelera.`,
    ];
  }
  return [
    `Entrá a tu app, banco o ALyC donde esté <b>${esc(option.provider || option.name)}</b>.`,
    `Andá a <b>Inversiones → Fondos Comunes (FCI)</b>.`,
    `Suscribí <b>${amt}</b> y revisá el plazo de rescate (<b>${esc(option.liq)}</b>).`,
    `Podés ver tu saldo evolucionar y pedir el rescate cuando lo necesites.`,
  ];
}

function getDollarSteps(item, mode, amount) {
  const buying = mode === 'buy';
  const amtText = buying ? ars(amount) : usd(amount);
  const isCrypto = /usdt|cripto|digital/i.test(item.subType || '');
  const isBank = item.kind === 'bank';

  if (buying) {
    if (isCrypto) {
      return [
        `Abrí la app <b>${esc(item.name)}</b> y fondeá tu cuenta con <b>${amtText}</b> por transferencia (CVU/CBU).`,
        `Andá a <b>Comprar → USDT</b> (dólar digital, 1 a 1 con el dólar).`,
        `Revisá que te coticen cerca de <b>${ars(item.buy, 2)}</b> y confirmá.`,
        `Opera <b>24/7</b>, incluso fines de semana y feriados.`,
      ];
    }
    if (isBank) {
      return [
        `Entrá al homebanking de <b>${esc(item.name)}</b> (verificá horario: ${item.hours ? `${item.hours.open} a ${item.hours.close} hs` : 'hábil bancario'}).`,
        `Andá a <b>Dólares → Comprar dólares</b>.`,
        `Ingresá <b>${amtText}</b> (referencia actual: <b>${ars(item.buy, 2)}</b> por dólar).`,
        `Confirmá la operación y los dólares quedan en tu caja de ahorro en USD.`,
      ];
    }
    return [
      `Abrí <b>${esc(item.name)}</b> y transferí <b>${amtText}</b> desde tu banco o billetera.`,
      `Elegí <b>Comprar dólares (${esc(item.usdType || 'MEP')})</b>.`,
      `Revisá la cotización (~<b>${ars(item.buy, 2)}</b>) y confirmá.`,
      `Los dólares quedan acreditados en tu cuenta (MEP suele tardar 1 día hábil si hay parking; si no, en el día).`,
    ];
  }

  // Vendiendo dólares
  if (isCrypto) {
    return [
      `Abrí <b>${esc(item.name)}</b> con tus <b>${amtText}</b> (USDT).`,
      `Andá a <b>Vender → USDT por pesos</b>.`,
      `Confirmá cerca de <b>${ars(item.sell, 2)}</b> por dólar.`,
      `Transferí los pesos a tu cuenta bancaria o billetera (opera <b>24/7</b>).`,
    ];
  }
  return [
    `Abrí <b>${esc(item.name)}</b> con tus <b>${amtText}</b> disponibles.`,
    `Andá a <b>Dólares → Vender</b>.`,
    `Revisá que te paguen cerca de <b>${ars(item.sell, 2)}</b> por dólar y confirmá.`,
    `Los pesos se acreditan en tu cuenta para usar o transferir.`,
  ];
}

const DAYS_PER_MONTH = 365 / 12;

/* ==========================================================
   ARMADOR DE OPCIONES DE INVERSIÓN (escalera de 3 peldaños)
   1: Disponible siempre (T+0, muy bajo riesgo)
   2: Tasa fija / inmovilizada (90d, riesgo bajo, mismo plazo)
   3: Variable / riesgo moderado-alto (referencia, no garantizado)
   ========================================================== */
function buildInvTiers(state) {
  const { currency, amountArs, amountUsd, inflation, funds, alycFee, alternatives } =
    state.inv;
  if (!alternatives) return { tier1: [], tier2: [], tier3: [], mmRefDays: 30, refDays: 90 };
  const isUsd = currency === 'USD';
  const amount = isUsd ? amountUsd : amountArs;
  if (!(amount > 0)) return { tier1: [], tier2: [], tier3: [], mmRefDays: 30, refDays: 90 };

  const mmRefDays = 30;
  const refDays = 90;
  const tier1 = [];
  const tier2 = [];
  const tier3 = [];

  if (!isUsd) {
    const mm = alternatives.bestMmArs;
    const mmTna = mm && mm.tna > 0 ? mm.tna : 0;

    // Peldaño 1: Money Market (T+0)
    if (mm && mmTna > 0) {
      const final30 = amount * Math.pow(1 + mmTna / 365, mmRefDays);
      const final90 = amount * Math.pow(1 + mmTna / 365, refDays);
      tier1.push({
        id: 'mm',
        name: 'Billetera virtual (Money Market)',
        provider: 'Mercado Pago / Ualá / Personal Pay',
        shortProvider: 'una billetera virtual',
        rateText: `TNA ${pct2(mmTna)}`,
        liq: 'T+0 (en el día)',
        risk: 'Muy bajo',
        whyDiff: 'Cobrás menos tasa que inmovilizando, pero podés usar la plata hoy mismo sin penalidad.',
        needsAlyc: false,
        feeTotal: 0,
        finalNet: final30,
        gainNet: final30 - amount,
        final90,
        gain90: final90 - amount,
        refDays: mmRefDays,
      });
    }

    // Peldaño 2: Opciones de tasa fija / riesgo bajo (todas comparadas a 90 días)
    // 2a. Plazo Fijo bancario
    const pf = alternatives.bestPf;
    if (pf && pf.tna > 0) {
      const fullMonths = Math.floor(refDays / 30);
      const remDays = refDays % 30;
      const finalNet =
        amount *
        Math.pow(1 + (pf.tna * 30) / 365, fullMonths) *
        (1 + (pf.tna * remDays) / 365);
      const noClientNote =
        pf.tnaNoClientes && Math.abs(pf.tnaNoClientes - pf.tna) > 0.001
          ? `Si no sos cliente de ${pf.name}, la tasa informada para no clientes es ${pct2(pf.tnaNoClientes)} TNA.`
          : '';
      tier2.push({
        id: 'pf',
        name: `Plazo Fijo en ${pf.name}`,
        provider: pf.name,
        shortProvider: pf.name,
        rateText: `TNA ${pct2(pf.tna)}`,
        liq: 'Inmovilizado 30 días',
        risk: 'Bajo',
        whyDiff: 'Sin comisiones ni broker, pero no podés retirar la plata antes de los 30 días.',
        noteExtra: noClientNote,
        needsAlyc: false,
        feeTotal: 0,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    // 2b. Caución bursátil ARS (comisión proporcional al plazo)
    const caucAll = (alternatives.caucionesArs || []).filter((c) => c.plazo <= 60);
    const caucLiquid = caucAll.filter((c) => c.monto >= 5e6);
    const caucPool = caucLiquid.length ? caucLiquid : caucAll.filter((c) => c.monto > 0);
    const cauc = [...caucPool].sort(
      (a, b) => Math.abs(a.plazo - 30) - Math.abs(b.plazo - 30)
    )[0];
    if (cauc && cauc.tna > 0) {
      const grossFactor = Math.pow(1 + (cauc.tna * cauc.plazo) / 365, refDays / cauc.plazo);
      const feeRatio = alycFee > 0 ? alycFee * (refDays / 30) : 0;
      const feeTotal = amount * feeRatio;
      const finalNet = amount * grossFactor - feeTotal;
      tier2.push({
        id: 'caucion',
        name: `Caución bursátil (${cauc.plazo} días)`,
        provider: 'una ALyC (broker)',
        shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
        plazo: cauc.plazo,
        maturity: cauc.fechaVencimiento,
        rateText: `TNA ${pct2(cauc.tna)}`,
        liq: `Al vencimiento (${cauc.plazo}d)`,
        risk: 'Muy bajo',
        whyDiff: 'Garantizada por BYMA; el dinero queda colocado hasta vencer y paga comisión de ALyC.',
        noteExtra: feeTotal > 0 ? `Comisión proporcional al plazo (${pct2(alycFee)} cada 30d).` : '',
        needsAlyc: true,
        feeTotal,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    // 2c. LECAP / BONCAP (si vence antes de 90d, reinvierte los días restantes en MM para comparar justo)
    const letra = [...(alternatives.letras || [])].sort(
      (a, b) => Math.abs(a.days - refDays) - Math.abs(b.days - refDays)
    )[0];
    if (letra) {
      const maturesEarly = letra.days < refDays;
      const holdsToMaturity = letra.days <= refDays + 7;
      const feeTotal = amount * alycFee * (holdsToMaturity ? 1 : 2);
      const baseGross = maturesEarly
        ? amount * Math.pow(1 + letra.tea, letra.days / 365)
        : amount * Math.pow(1 + letra.tea, refDays / 365);
      const remDays = maturesEarly ? refDays - letra.days : 0;
      const finalGross =
        remDays > 0 && mmTna > 0
          ? baseGross * Math.pow(1 + mmTna / 365, remDays)
          : baseGross;
      const finalNet = finalGross - feeTotal;
      tier2.push({
        id: 'lecap',
        name: `LECAP ${letra.ticker}`,
        provider: 'una ALyC (broker)',
        shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
        ticker: letra.ticker,
        maturity: letra.maturity,
        holdsToMaturity,
        maturesEarly,
        rateText: `TNA ${pct2(letra.tna)} · TEA ${pct2(letra.tea)}`,
        liq: holdsToMaturity
          ? `Tasa fija al ${fmtShortDate(letra.maturity)} (${letra.days}d)`
          : 'T+1 (si vendés antes varía)',
        risk: holdsToMaturity ? 'Bajo (a vencimiento)' : 'Medio',
        whyDiff: holdsToMaturity
          ? 'Tasa fija si esperás al vencimiento; a diferencia del Plazo Fijo, podés venderla antes (a precio de mercado).'
          : 'Vence después de 90 días: si vendés antes, su precio puede subir o bajar.',
        noteExtra: maturesEarly
          ? `Para comparar justo a 90d, los ${remDays}d posteriores al vencimiento (${letra.days}d) se proyectan en Money Market (${pct2(mmTna)} TNA).`
          : '',
        needsAlyc: true,
        feeTotal,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    // Peldaño 3: Riesgo moderado / alto (variable, NO garantizado)
    const cerPool = (alternatives.bonosCer || []).filter((b) => b.volume >= 500000);
    const cer = [...(cerPool.length ? cerPool : alternatives.bonosCer || [])].sort(
      (a, b) => Math.abs(a.days - refDays) - Math.abs(b.days - refDays)
    )[0];
    if (cer) {
      const monthlyInf = inflation ? inflation.monthlyRate : 0.015;
      const annualInf = Math.pow(1 + monthlyInf, 12) - 1;
      const estAnnual = (1 + annualInf) * (1 + cer.tirReal) - 1;
      const feeTotal = amount * alycFee * (cer.days <= refDays + 7 ? 1 : 2);
      const finalNet = amount * Math.pow(1 + estAnnual, refDays / 365) - feeTotal;
      tier3.push({
        id: 'cer',
        name: `Bono CER ${cer.ticker}`,
        provider: 'una ALyC (broker)',
        shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
        ticker: cer.ticker,
        maturity: cer.maturity,
        rateText: `Inflación + ${pct2(cer.tirReal)} TIR real`,
        liq: 'T+1 (precio varía)',
        risk: 'Moderado',
        isVariable: true,
        whyDiff: 'Protege si la inflación sube, pero no es tasa fija: si necesitás venderlo antes, su precio puede caer.',
        noteExtra: `Escenario orientativo suponiendo inflación constante de ${pct(monthlyInf)}/mes. Si la inflación baja más rápido de lo esperado, puede rendir menos que una LECAP.`,
        needsAlyc: true,
        feeTotal,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    const highFci = (funds || [])
      .filter((f) => f.currency === 'ARS' && f.category !== 'mercadoDinero' && f.estAnnual > 0)
      .sort((a, b) => b.estAnnual - a.estAnnual)[0];
    if (highFci) {
      tier3.push({
        id: 'fci-ars',
        name: `${highFci.base}`,
        provider: highFci.manager,
        shortProvider: highFci.manager,
        rateText: `Últimos 12m: ${pct(highFci.estAnnual)} (no garantizado)`,
        liq: highFci.rescue,
        risk: highFci.category === 'rentaFija' ? 'Moderado' : 'Alto',
        isVariable: true,
        isPastOnly: true,
        pastAnnual: highFci.estAnnual,
        whyDiff: 'Invierte en bonos/acciones que pueden subir fuerte o bajar bastante en el corto plazo.',
        noteExtra: 'No proyectamos una ganancia fija a 90 días porque el rendimiento pasado de un fondo variable no predice el próximo trimestre.',
        needsAlyc: false,
        feeTotal: 0,
        finalNet: amount,
        gainNet: 0,
        refDays,
      });
    }
  } else {
    // USD: Peldaño 1 (Money Market USD directo desde alternatives, con fallback a funds)
    const mmUsdDirect = alternatives.bestMmUsd;
    const mmUsdFallback = (funds || []).find(
      (f) => f.currency === 'USD' && f.category === 'mercadoDinero' && f.estAnnual > 0
    );
    const mmUsd = mmUsdDirect || mmUsdFallback;
    if (mmUsd) {
      const rate = mmUsdDirect ? mmUsdDirect.tna : mmUsd.estAnnual;
      const manager = mmUsdDirect ? mmUsdDirect.brand || 'FCI USD' : mmUsd.manager;
      const final30 = amount * Math.pow(1 + rate / 365, mmRefDays);
      const final90 = amount * Math.pow(1 + rate / 365, refDays);
      tier1.push({
        id: 'fci-usd',
        name: `${mmUsd.base}`,
        provider: manager,
        shortProvider: manager,
        rateText: `TNA ${pct2(rate)}`,
        liq: mmUsdDirect ? 'T+0 / T+1' : mmUsd.rescue,
        risk: 'Muy bajo',
        whyDiff: 'Rendimiento en dólares de liquidez diaria, sin comisiones de ALyC.',
        needsAlyc: false,
        feeTotal: 0,
        finalNet: final30,
        gainNet: final30 - amount,
        final90,
        gain90: final90 - amount,
        refDays: mmRefDays,
      });
    }

    // Peldaño 2: Caución en USD (comisión proporcional al plazo)
    const caucUsdAll = (alternatives.caucionesUsd || []).filter((c) => c.plazo <= 60);
    const caucUsdLiquid = caucUsdAll.filter((c) => c.monto >= 50000);
    const caucUsdPool = caucUsdLiquid.length ? caucUsdLiquid : caucUsdAll.filter((c) => c.monto > 0);
    const caucUsd = [...caucUsdPool].sort(
      (a, b) => Math.abs(a.plazo - 30) - Math.abs(b.plazo - 30)
    )[0];
    if (caucUsd && caucUsd.tna > 0) {
      const grossFactor = Math.pow(
        1 + (caucUsd.tna * caucUsd.plazo) / 365,
        refDays / caucUsd.plazo
      );
      const feeRatio = alycFee > 0 ? alycFee * (refDays / 30) : 0;
      const feeTotal = amount * feeRatio;
      const finalNet = amount * grossFactor - feeTotal;
      tier2.push({
        id: 'caucion-usd',
        name: `Caución en USD (${caucUsd.plazo} días)`,
        provider: 'una ALyC (broker)',
        shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
        plazo: caucUsd.plazo,
        maturity: caucUsd.fechaVencimiento,
        rateText: `TNA ${pct2(caucUsd.tna)}`,
        liq: `Al vencimiento (${caucUsd.plazo}d)`,
        risk: 'Muy bajo',
        whyDiff: 'Tasa fija en dólares garantizada por BYMA. Ojo: con comisiones altas, la tasa en USD suele no alcanzar a cubrirlas.',
        noteExtra: feeTotal > 0 ? `Comisión proporcional al plazo (${pct2(alycFee)} cada 30d).` : '',
        needsAlyc: true,
        feeTotal,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    // Peldaño 3: FCI USD renta fija / mixta (referencia histórica)
    const rfUsd = (funds || [])
      .filter((f) => f.currency === 'USD' && f.category !== 'mercadoDinero' && f.estAnnual != null)
      .sort((a, b) => b.estAnnual - a.estAnnual)[0];
    if (rfUsd) {
      tier3.push({
        id: 'fci-usd-rf',
        name: `${rfUsd.base}`,
        provider: rfUsd.manager,
        shortProvider: rfUsd.manager,
        rateText: `Últimos 12m: ${pct2(rfUsd.estAnnual)} (no garantizado)`,
        liq: rfUsd.rescue,
        risk: 'Moderado',
        isVariable: true,
        isPastOnly: true,
        pastAnnual: rfUsd.estAnnual,
        whyDiff: 'Invierte en bonos en dólares: puede rendir más que un Money Market, pero también puede tener meses negativos.',
        noteExtra: 'No proyectamos ganancia fija porque su precio varía día a día.',
        needsAlyc: false,
        feeTotal: 0,
        finalNet: amount,
        gainNet: 0,
        refDays,
      });
    }
  }

  tier2.sort((a, b) => b.gainNet - a.gainNet);
  return { tier1, tier2, tier3, mmRefDays, refDays };
}

/* ==========================================================
   RENDER WIZARD: INVERSIONES (escalera breve y clara)
   ========================================================== */
export function renderInvWizard(
  state,
  { onSetCurrency, onSetDaily, onSetRiskPref, onSetChoice, onSetAmount }
) {
  const el = $('inv-wizard');
  if (!el) return;

  const { currency, amountArs, amountUsd, inflation } = state.inv;
  const isUsd = currency === 'USD';
  const amount = isUsd ? amountUsd : amountArs;

  const wiz = state.inv.wizard || {
    daily: null, // true | false | null
    riskPref: null, // 'bajo' | 'alto' | null
    hasAccount: null,
    pickedId: null,
  };

  const daily = wiz.daily;
  const riskPref = wiz.riskPref;
  // Nivel actual de la escalera: 0 = solo pregunta inicial, 1 = liquidez diaria, 2 = tasa fija 90d, 3 = variable/riesgo
  const activeTier = daily === true ? 1 : daily === false ? (riskPref === 'alto' ? 3 : 2) : 0;

  const { tier1, tier2, tier3, mmRefDays, refDays } = buildInvTiers(state);
  const mmOption = tier1[0] || null;
  const currentList = activeTier === 1 ? tier1 : activeTier === 2 ? tier2 : activeTier === 3 ? tier3 : [];

  const activeOption =
    currentList.find((o) => o.id === wiz.pickedId) || currentList[0] || null;
  const otherOptions = activeOption
    ? currentList.filter((o) => o.id !== activeOption.id)
    : [];

  let resultHtml = '';
  if (activeTier > 0) {
    if (!state.inv.alternatives) {
      resultHtml = `<div class="sk h-28 mt-5"></div>`;
    } else if (!(amount > 0)) {
      resultHtml = `<p class="text-sm text-mute mt-4">Ingresá un monto mayor a 0 para ver tu recomendación.</p>`;
    } else if (!activeOption) {
      resultHtml = `<div class="mt-4 p-4 rounded-xl bg-[var(--bg-subtle)] border border-line text-sm text-ink-2">
        No encontramos opciones cargadas para este escalón en ${isUsd ? 'dólares' : 'pesos'} ahora mismo.
        ${activeTier === 3 ? 'Probá desplegando el explorador de FCIs de abajo para cargar más fondos.' : 'Podés volver al escalón anterior.'}
      </div>`;
    } else {
      const optDays = activeOption.refDays || (activeTier === 1 ? mmRefDays : refDays);
      const isHave = wiz.hasAccount === 'yes';
      const isDontHave = wiz.hasAccount === 'no';

      // Diferencia real vs Money Market (en escalón 2)
      let deltaHtml = '';
      if (activeTier === 2 && mmOption && mmOption.gain90 != null && !activeOption.isPastOnly) {
        const diff = activeOption.gainNet - mmOption.gain90;
        const smallDiff = activeOption.needsAlyc && diff < amount * 0.005;
        if (diff > 0) {
          deltaHtml = `<p class="text-xs sm:text-sm text-ink mt-2">
            Vs. dejarla en la billetera virtual (T+0): ganás <b class="text-em num">+${fmtMoney(diff, currency)} más</b> en ${optDays} días.
            ${
              smallDiff
                ? `<span class="text-amber-700 dark:text-amber-400 font-semibold"> Ojo: es menos del 0,5% extra; si no tenés ALyC, puede no valer la pena el trámite.</span>`
                : ''
            }
          </p>`;
        } else {
          deltaHtml = `<p class="text-xs sm:text-sm text-amber-700 dark:text-amber-400 font-semibold mt-2">
            Con la comisión estimada, hoy no supera a la billetera virtual (${fmtMoney(diff, currency)} vs. T+0). Quedarte en liquidez diaria puede convenir más.
          </p>`;
        }
      }

      // Inflación + breakeven cambiario en pesos
      const monthlyInf = isUsd
        ? Math.pow(1 + 0.028, 1 / 12) - 1
        : inflation
        ? inflation.monthlyRate
        : 0;
      let infLineHtml = '';
      if (!activeOption.isPastOnly) {
        const realValue =
          monthlyInf > 0
            ? activeOption.finalNet / Math.pow(1 + monthlyInf, optDays / DAYS_PER_MONTH)
            : null;
        const beatsInf = realValue != null && realValue >= amount;
        const monthlyEquiv =
          amount > 0 && activeOption.finalNet > 0
            ? Math.pow(activeOption.finalNet / amount, DAYS_PER_MONTH / optDays) - 1
            : 0;
        if (realValue != null) {
          infLineHtml = `<div class="mt-3 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium ${
            beatsInf
              ? 'bg-[var(--bg-elevated)] border border-line text-ink'
              : 'alert-amber'
          }">
            En plata de hoy equivale a <b class="num">${fmtMoney(realValue, currency)}</b>:
            <b>${beatsInf ? 'le ganás a la inflación' : 'no le gana a la inflación (perdés poder de compra, pero menos que dejarla quieta)'}</b>.
            ${
              !isUsd
                ? `<span class="opacity-80"> Equivale a ~<b>${pct2(monthlyEquiv)} mensual</b>: en pesos te conviene si la inflación y el dólar suben menos que eso.</span>`
                : `<span class="opacity-75"> (inflación EE.UU. est. ~2,8% anual).</span>`
            }
          </div>`;
        }
      }

      // Comparación rápida con las otras opciones del mismo escalón
      const compareStripHtml = otherOptions.length
        ? `<div class="mt-4 pt-3 border-t border-line">
            <p class="text-xs font-bold uppercase tracking-wide text-mute mb-2">Otras opciones de este mismo escalón</p>
            <div class="space-y-2">
              ${otherOptions
                .map(
                  (alt) => `<div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-line flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-bold text-sm text-ink">${esc(alt.name)}</div>
                      <div class="text-xs text-mute num">${esc(alt.rateText)} · ${esc(alt.liq)} · Riesgo ${esc(alt.risk)}</div>
                      <div class="text-xs text-ink-2 mt-0.5">${esc(alt.whyDiff)}</div>
                    </div>
                    <div class="flex items-center gap-3 shrink-0">
                      <span class="font-extrabold text-sm num text-em">${
                        alt.isPastOnly ? `${pct(alt.pastAnnual)} 12m` : `+${fmtMoney(alt.gainNet, currency)}`
                      }</span>
                      <button type="button" data-wiz-pick="${esc(alt.id)}" class="btn-ghost px-3 py-1.5 rounded-lg text-xs font-bold">Elegir</button>
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>`
        : '';

      const stepsHtml = isHave
        ? `<div class="mt-4 p-4 rounded-xl bg-[var(--bg-elevated)] border border-line">
            <div class="text-xs font-bold uppercase tracking-wide text-em mb-2">Cómo invertir ${fmtMoney(amount, currency)} hoy en ${esc(activeOption.provider)}</div>
            <ol class="list-decimal pl-5 space-y-1.5 text-sm text-ink leading-relaxed">
              ${getInvestmentSteps(activeOption, amount, currency).map((s) => `<li>${s}</li>`).join('')}
            </ol>
          </div>`
        : '';

      const altsHtml = isDontHave
        ? otherOptions.length
          ? `<p class="mt-3 text-xs text-ink-2">No pasa nada: arriba podés tocar <b>"Elegir"</b> en cualquiera de las otras opciones que sí tengas.</p>`
          : `<p class="mt-3 text-xs text-ink-2">Podés abrir cuenta gratis en las principales billeteras o ALyCs reguladas por CNV, o probar el siguiente escalón.</p>`
        : '';

      // Botón natural para subir o bajar de escalón
      let ladderNavHtml = '';
      if (activeTier === 1) {
        ladderNavHtml = `
          <div class="mt-4 p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-line flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs sm:text-sm text-ink">
              <b>¿Podés dejarla quieta 30 a 90 días?</b> Hay opciones de tasa fija que suelen rendir más.
            </div>
            <button type="button" data-wiz-step="2" class="btn-primary px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shrink-0">Ver opciones con más tasa →</button>
          </div>`;
      } else if (activeTier === 2) {
        ladderNavHtml = `
          <div class="mt-4 p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-line flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs sm:text-sm text-ink">
              <b>¿Querés buscar más rendimiento aceptando riesgo?</b> (No es tasa fija: puede subir o bajar).
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" data-wiz-step="1" class="btn-ghost px-3 py-2 rounded-xl text-xs font-bold">← Disponible ya</button>
              <button type="button" data-wiz-step="3" class="btn-primary px-4 py-2 rounded-xl text-xs sm:text-sm font-bold">Ver con más riesgo →</button>
            </div>
          </div>`;
      } else if (activeTier === 3) {
        ladderNavHtml = `
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" data-wiz-step="1" class="btn-ghost px-3.5 py-2 rounded-xl text-xs font-bold">← Volver a disponible ya (T+0)</button>
            <button type="button" data-wiz-step="2" class="btn-ghost px-3.5 py-2 rounded-xl text-xs font-bold">← Volver a tasa fija (riesgo bajo)</button>
          </div>`;
      }

      const tierBadgeLabel =
        activeTier === 1
          ? 'Paso 1 · Disponible siempre (T+0)'
          : activeTier === 2
          ? `Paso 2 · Tasa fija (${optDays} días)`
          : 'Paso 3 · Más riesgo (no garantizado)';

      const rightStatHtml = activeOption.isPastOnly
        ? `<div class="text-left sm:text-right">
            <div class="text-xs text-mute">Referencia últimos 12 meses</div>
            <div class="text-2xl sm:text-3xl font-extrabold num text-em">${pct(activeOption.pastAnnual)}</div>
            <div class="text-xs text-ink-2">No garantizado en 90d</div>
          </div>`
        : `<div class="text-left sm:text-right">
            <div class="text-xs text-mute">Ganancia estimada en ${optDays} días</div>
            <div class="text-2xl sm:text-3xl font-extrabold num text-em">+${fmtMoney(activeOption.gainNet, currency)}</div>
            <div class="text-xs text-ink-2 num">Total: <b>${fmtMoney(activeOption.finalNet, currency)}</b>${
              activeOption.feeTotal > 0 ? ` (comisión −${fmtMoney(activeOption.feeTotal, currency)})` : ''
            }</div>
          </div>`;

      resultHtml = `
        <div class="mt-5 card-em p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <span class="inline-block text-[11px] font-bold badge-em rounded-full px-2.5 py-0.5 mb-1.5">${tierBadgeLabel}</span>
              <h3 class="text-lg sm:text-xl font-extrabold text-ink leading-snug">${esc(activeOption.name)}</h3>
              <p class="text-xs text-ink-2 mt-1 num">${esc(activeOption.rateText)} · Liquidez: ${esc(activeOption.liq)} · Riesgo: ${esc(activeOption.risk)}</p>
              <p class="text-xs sm:text-sm text-ink mt-1.5"><b>Qué implica:</b> ${esc(activeOption.whyDiff)}</p>
              ${activeOption.noteExtra ? `<p class="text-xs text-ink-2 mt-1">${esc(activeOption.noteExtra)}</p>` : ''}
            </div>
            ${rightStatHtml}
          </div>

          ${deltaHtml}
          ${infLineHtml}

          <div class="mt-4 pt-4 border-t border-line">
            <p class="text-sm font-bold text-ink mb-2.5">¿Tenés cuenta en ${esc(activeOption.shortProvider)}?</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-wiz-has="yes" class="choice-btn px-4 py-2 rounded-xl text-sm font-bold ${isHave ? 'is-active' : ''}">Sí, tengo → decime cómo hago</button>
              <button type="button" data-wiz-has="no" class="choice-btn px-4 py-2 rounded-xl text-sm font-bold ${isDontHave ? 'is-active' : ''}">No tengo → ver alternativas</button>
            </div>
          </div>

          ${stepsHtml}
          ${altsHtml}
          ${compareStripHtml}
        </div>
        ${ladderNavHtml}`;
    }
  }

  el.innerHTML = `
    <div class="flex items-center gap-2 mb-1">
      <span class="inline-block text-[11px] font-bold uppercase tracking-wide badge-em rounded-full px-2.5 py-0.5">Asistente rápido</span>
    </div>
    <h2 class="text-xl sm:text-2xl font-extrabold text-ink mb-4">¿Qué te conviene hacer con tu plata?</h2>

    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
      <div class="md:col-span-5">
        <div class="flex items-center justify-between gap-2 mb-2">
          <label for="wiz-inv-amount" class="text-sm font-bold text-ink">Tengo ahorrado</label>
          <div class="flex gap-1.5">
            <button type="button" data-wiz-cur="ARS" class="chip px-3 py-1 rounded-full text-xs font-bold ${!isUsd ? 'is-active' : ''}">🇦🇷 Pesos</button>
            <button type="button" data-wiz-cur="USD" class="chip px-3 py-1 rounded-full text-xs font-bold ${isUsd ? 'is-active' : ''}">🇺🇸 Dólares</button>
          </div>
        </div>
        <div class="flex gap-2 items-center">
          <span class="text-xl font-bold text-mute">${isUsd ? 'US$' : '$'}</span>
          <input id="wiz-inv-amount" inputmode="numeric" autocomplete="off" class="input-field w-full text-2xl font-bold num rounded-xl px-4 py-2.5" value="${amount > 0 ? Math.round(amount).toLocaleString('es-AR') : ''}" placeholder="2.000.000">
        </div>
      </div>

      <div class="md:col-span-7">
        <p class="text-sm font-bold text-ink mb-2">¿Necesitás tenerla siempre disponible?</p>
        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" data-wiz-daily="true" class="choice-btn rounded-xl py-3 px-3 text-left ${
            activeTier === 1 ? 'is-active' : ''
          }">
            <b class="block text-sm">Sí, siempre disponible</b>
            <span class="text-[11px] opacity-80">La saco cuando quiero</span>
          </button>
          <button type="button" data-wiz-daily="false" class="choice-btn rounded-xl py-3 px-3 text-left ${
            activeTier >= 2 ? 'is-active' : ''
          }">
            <b class="block text-sm">No, puedo dejarla quieta</b>
            <span class="text-[11px] opacity-80">Quiero ganar más interés</span>
          </button>
        </div>
      </div>
    </div>

    ${resultHtml}`;

  // Eventos
  const amtInput = $('wiz-inv-amount');
  if (amtInput) {
    amtInput.oninput = () => {
      const n = parseInt(String(amtInput.value).replace(/\D/g, ''), 10) || 0;
      onSetAmount(n);
    };
  }
  el.querySelectorAll('[data-wiz-cur]').forEach((b) => {
    b.onclick = () => onSetCurrency(b.dataset.wizCur);
  });
  el.querySelectorAll('[data-wiz-daily]').forEach((b) => {
    b.onclick = () => onSetDaily(b.dataset.wizDaily === 'true');
  });
  el.querySelectorAll('[data-wiz-step]').forEach((b) => {
    b.onclick = () => {
      const s = Number(b.dataset.wizStep);
      if (s === 1) onSetDaily(true);
      else if (s === 2) {
        if (daily !== false) onSetDaily(false);
        onSetRiskPref('bajo');
      } else if (s === 3) {
        if (daily !== false) onSetDaily(false);
        onSetRiskPref('alto');
      }
    };
  });
  el.querySelectorAll('[data-wiz-has]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: b.dataset.wizHas, pickedId: activeOption?.id || null });
  });
  el.querySelectorAll('[data-wiz-pick]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: null, pickedId: b.dataset.wizPick });
  });
}

/* ==========================================================
   RENDER WIZARD: DÓLAR
   ========================================================== */
export function renderDollarWizard(state, { onSetMode, onSetAmount, onSetChoice }) {
  const el = $('dolar-wizard');
  if (!el) return;

  const { mode, items, holidays } = state.dollar;
  const buying = mode === 'buy';
  const wiz = state.dollar.wizard || { amount: buying ? 1500000 : 1000, hasAccount: null, pickedKey: null };
  const amount = wiz.amount || 0;

  const openList = (items || [])
    .filter((x) => isItemOpen(x, holidays))
    .sort((a, b) => (buying ? a.buy - b.buy : b.sell - a.sell));

  const active =
    openList.find((x) => x.key === wiz.pickedKey) || openList[0] || null;
  const alternatives = active
    ? openList.filter((x) => x.key !== active.key).slice(0, 3)
    : [];

  let resultHtml = '';
  if (!openList.length) {
    resultHtml = `<p class="text-sm text-mute mt-4">Buscando las mejores opciones abiertas...</p>`;
  } else if (!active || !(amount > 0)) {
    resultHtml = `<p class="text-sm text-mute mt-4">Ingresá un monto para ver dónde te conviene operar hoy.</p>`;
  } else {
    const rate = buying ? active.buy : active.sell;
    const output = buying ? usd(rate > 0 ? amount / rate : 0) : ars(amount * rate, 2);
    const isHave = wiz.hasAccount === 'yes';
    const isDontHave = wiz.hasAccount === 'no';

    const stepsHtml = isHave
      ? `<div class="mt-4 p-4 rounded-xl bg-[var(--bg-elevated)] border border-line">
          <div class="text-xs font-bold uppercase tracking-wide text-em mb-2">Cómo ${buying ? 'comprar' : 'vender'} hoy en ${esc(active.name)}</div>
          <ol class="list-decimal pl-5 space-y-1.5 text-sm text-ink leading-relaxed">
            ${getDollarSteps(active, mode, amount).map((s) => `<li>${s}</li>`).join('')}
          </ol>
        </div>`
      : '';

    const altsHtml = isDontHave
      ? `<div class="mt-4">
          <p class="text-sm font-bold text-ink mb-2">Otras opciones abiertas hoy si no tenés ${esc(active.name)}:</p>
          <div class="space-y-2">
            ${alternatives
              .map((alt) => {
                const ar = buying ? alt.buy : alt.sell;
                const res = buying ? usd(ar > 0 ? amount / ar : 0) : ars(amount * ar, 0);
                return `<div class="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-line flex flex-wrap items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold text-sm text-ink">${esc(alt.name)}</div>
                    <div class="text-xs text-mute">${esc(alt.subType || '')}${is247(alt) ? ' · 24/7' : ''} · ${ars(ar, 2)}</div>
                  </div>
                  <div class="flex items-center gap-3 shrink-0">
                    <span class="font-extrabold text-sm num text-ink">${res}</span>
                    <button type="button" data-dwiz-pick="${esc(alt.key)}" class="btn-ghost px-3 py-1.5 rounded-lg text-xs font-bold">Tengo esta</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

    resultHtml = `
      <div class="mt-5 card-em p-4 sm:p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span class="inline-block text-[11px] font-bold badge-em rounded-full px-2.5 py-0.5 mb-1.5">${
              buying ? 'Te sale más barato hoy' : 'Te pagan más hoy'
            }${is247(active) ? ' · 24/7' : ''}</span>
            <h3 class="text-lg sm:text-xl font-extrabold text-ink leading-snug">${esc(active.name)}</h3>
            <p class="text-xs text-ink-2 mt-1">${esc(active.subType || '')} · Cotización: <b class="num">${ars(rate, 2)}</b></p>
          </div>
          <div class="text-left sm:text-right">
            <div class="text-xs text-mute">Te dan aproximadamente</div>
            <div class="text-2xl sm:text-3xl font-extrabold num text-em">${output}</div>
          </div>
        </div>

        <div class="mt-4 pt-4 border-t border-line">
          <p class="text-sm font-bold text-ink mb-2.5">¿Tenés cuenta en ${esc(active.name)}?</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-dwiz-has="yes" class="choice-btn px-4 py-2 rounded-xl text-sm font-bold ${isHave ? 'is-active' : ''}">Sí, tengo → decime cómo hago</button>
            <button type="button" data-dwiz-has="no" class="choice-btn px-4 py-2 rounded-xl text-sm font-bold ${isDontHave ? 'is-active' : ''}">No tengo → mostrame otras</button>
          </div>
        </div>

        ${stepsHtml}
        ${altsHtml}
      </div>`;
  }

  el.innerHTML = `
    <div class="flex items-center gap-2 mb-1">
      <span class="inline-block text-[11px] font-bold uppercase tracking-wide badge-em rounded-full px-2.5 py-0.5">Asistente rápido</span>
    </div>
    <h2 class="text-xl sm:text-2xl font-extrabold text-ink mb-4">¿Querés comprar o vender dólares?</h2>

    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
      <div class="md:col-span-6">
        <div class="grid grid-cols-2 gap-2">
          <button type="button" data-dwiz-mode="buy" class="choice-btn rounded-xl py-2.5 px-3 font-bold text-sm ${buying ? 'is-active' : ''}">Comprar dólares</button>
          <button type="button" data-dwiz-mode="sell" class="choice-btn rounded-xl py-2.5 px-3 font-bold text-sm ${!buying ? 'is-active' : ''}">Vender dólares</button>
        </div>
      </div>
      <div class="md:col-span-6">
        <label for="wiz-d-amount" class="block text-xs font-semibold text-mute mb-1">${buying ? '¿Cuántos pesos querés cambiar?' : '¿Cuántos dólares querés vender?'}</label>
        <div class="flex gap-2 items-center">
          <span class="text-xl font-bold text-mute">${buying ? '$' : 'US$'}</span>
          <input id="wiz-d-amount" inputmode="numeric" autocomplete="off" class="input-field w-full text-2xl font-bold num rounded-xl px-4 py-2" value="${amount > 0 ? Math.round(amount).toLocaleString('es-AR') : ''}">
        </div>
      </div>
    </div>

    ${resultHtml}`;

  const amtInput = $('wiz-d-amount');
  if (amtInput) {
    amtInput.oninput = () => {
      const n = parseInt(String(amtInput.value).replace(/\D/g, ''), 10) || 0;
      onSetAmount(n);
    };
  }
  el.querySelectorAll('[data-dwiz-mode]').forEach((b) => {
    b.onclick = () => onSetMode(b.dataset.dwizMode);
  });
  el.querySelectorAll('[data-dwiz-has]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: b.dataset.dwizHas, pickedKey: active?.key || null });
  });
  el.querySelectorAll('[data-dwiz-pick]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: 'yes', pickedKey: b.dataset.dwizPick });
  });
}
