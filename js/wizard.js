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

/* ==========================================================
   ARMADOR DE OPCIONES DE INVERSIÓN (reusa datos reales)
   Filtrado por: ¿la necesitás todos los días? + ¿riesgo bajo o alto?
   ========================================================== */
function buildInvOptions(state, { daily = false, riskPref = 'bajo' } = {}) {
  const { currency, amountArs, amountUsd, inflation, funds, alycFee, alternatives } =
    state.inv;
  if (!alternatives) return [];
  const isUsd = currency === 'USD';
  const amount = isUsd ? amountUsd : amountArs;
  if (!(amount > 0)) return [];

  // Si la necesita todos los días miramos proyección a 30 días; si puede dejarla quieta, 90 días
  const refDays = daily ? 30 : 90;
  const options = [];

  if (!isUsd) {
    // 1. Money Market (T+0, liquidez diaria) — siempre relevante en riesgo bajo o si necesita liquidez diaria
    const mm = alternatives.bestMmArs;
    if (mm && mm.tna > 0) {
      const finalNet = amount * Math.pow(1 + mm.tna / 365, refDays);
      options.push({
        id: 'mm',
        name: 'Billetera virtual (Money Market)',
        provider: 'Mercado Pago / Ualá / Personal Pay',
        shortProvider: 'una billetera virtual',
        rateText: `TNA ${pct2(mm.tna)}`,
        liq: 'T+0 (en el día)',
        risk: 'Muy bajo',
        dailyOk: true,
        riskTier: 'bajo',
        needsAlyc: false,
        feeTotal: 0,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    // 2. Caución bursátil ARS (riesgo muy bajo; nunca es "disponible todos los días" porque inmoviliza hasta vencer)
    const caucAll = (alternatives.caucionesArs || []).filter((c) => c.plazo <= 60);
    const caucLiquid = caucAll.filter((c) => c.monto >= 5e6);
    const caucPool = caucLiquid.length ? caucLiquid : caucAll.filter((c) => c.monto > 0);
    const cauc = [...caucPool].sort(
      (a, b) => Math.abs(a.plazo - 30) - Math.abs(b.plazo - 30)
    )[0];
    if (!daily && cauc && cauc.tna > 0) {
      const rolls = Math.max(1, Math.round(refDays / cauc.plazo));
      const grossFactor = Math.pow(1 + (cauc.tna * cauc.plazo) / 365, refDays / cauc.plazo);
      const feeRatio = alycFee > 0 ? Math.min(alycFee * (refDays <= 35 ? 1 : rolls * 0.5), 0.02) : 0;
      const feeTotal = amount * feeRatio;
      const finalNet = amount * grossFactor - feeTotal;
      options.push({
        id: 'caucion',
        name: `Caución bursátil (${cauc.plazo} días)`,
        provider: 'una ALyC (broker)',
        shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
        plazo: cauc.plazo,
        maturity: cauc.fechaVencimiento,
        rateText: `TNA ${pct2(cauc.tna)}`,
        liq: `Al vencimiento (${cauc.plazo}d)`,
        risk: 'Muy bajo',
        dailyOk: false,
        riskTier: 'bajo',
        needsAlyc: true,
        feeTotal,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    if (!daily) {
      // 3. Plazo Fijo bancario (inmovilizado 30d, riesgo bajo)
      const pf = alternatives.bestPf;
      if (pf && pf.tna > 0) {
        const fullMonths = Math.floor(refDays / 30);
        const remDays = refDays % 30;
        const finalNet =
          amount *
          Math.pow(1 + (pf.tna * 30) / 365, fullMonths) *
          (1 + (pf.tna * remDays) / 365);
        options.push({
          id: 'pf',
          name: `Plazo Fijo en ${pf.name}`,
          provider: pf.name,
          shortProvider: pf.name,
          rateText: `TNA ${pct2(pf.tna)}`,
          liq: 'Inmovilizado 30 días',
          risk: 'Bajo',
          dailyOk: false,
          riskTier: 'bajo',
          needsAlyc: false,
          feeTotal: 0,
          finalNet,
          gainNet: finalNet - amount,
          refDays,
        });
      }

      // 4. LECAP / BONCAP (calcula solo hasta vencimiento si vence antes de refDays)
      const letra = [...(alternatives.letras || [])].sort(
        (a, b) => Math.abs(a.days - refDays) - Math.abs(b.days - refDays)
      )[0];
      if (letra) {
        const maturesEarly = letra.days < refDays;
        const calcDays = maturesEarly ? letra.days : refDays;
        const holdsToMaturity = letra.days <= refDays + 7;
        const feeTotal = amount * alycFee * (holdsToMaturity ? 1 : 2);
        const finalNet = amount * Math.pow(1 + letra.tea, calcDays / 365) - feeTotal;
        options.push({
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
          dailyOk: false,
          riskTier: 'ambos',
          needsAlyc: true,
          feeTotal,
          finalNet,
          gainNet: finalNet - amount,
          refDays: calcDays,
          noteExtra: maturesEarly
            ? `Calculado solo hasta su vencimiento (${letra.days}d); después deberías reinvertir.`
            : '',
        });
      }

      // 5. Bono CER (riesgo moderado: ajusta por inflación pero su precio varía día a día)
      if (riskPref === 'alto') {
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
          options.push({
            id: 'cer',
            name: `Bono CER ${cer.ticker}`,
            provider: 'una ALyC (broker)',
            shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
            ticker: cer.ticker,
            maturity: cer.maturity,
            rateText: `Inflación + ${pct2(cer.tirReal)} TIR real`,
            liq: 'T+1 (precio varía)',
            risk: 'Moderado',
            dailyOk: false,
            riskTier: 'alto',
            needsAlyc: true,
            feeTotal,
            finalNet,
            gainNet: finalNet - amount,
            refDays,
          });
        }

        // 6. Mejor FCI moderado/alto en ARS si ya está cargado
        const highFci = (funds || [])
          .filter((f) => f.currency === 'ARS' && f.category !== 'mercadoDinero' && f.estAnnual > 0)
          .sort((a, b) => b.estAnnual - a.estAnnual)[0];
        if (highFci) {
          const finalNet = amount * Math.pow(1 + highFci.estAnnual, refDays / 365);
          options.push({
            id: 'fci-ars',
            name: `${highFci.base}`,
            provider: highFci.manager,
            shortProvider: highFci.manager,
            rateText: `Rindió ${pct(highFci.estAnnual)} en 12m`,
            liq: highFci.rescue,
            risk: highFci.category === 'rentaFija' ? 'Moderado' : 'Alto',
            dailyOk: false,
            riskTier: 'alto',
            needsAlyc: false,
            feeTotal: 0,
            finalNet,
            gainNet: finalNet - amount,
            refDays,
          });
        }
      }
    }
  } else {
    // USD
    const caucUsdAll = (alternatives.caucionesUsd || []).filter((c) => c.plazo <= 60);
    const caucUsdLiquid = caucUsdAll.filter((c) => c.monto >= 50000);
    const caucUsdPool = caucUsdLiquid.length ? caucUsdLiquid : caucUsdAll.filter((c) => c.monto > 0);
    const caucUsd = [...caucUsdPool].sort(
      (a, b) => Math.abs(a.plazo - 30) - Math.abs(b.plazo - 30)
    )[0];
    if (!daily && caucUsd && caucUsd.tna > 0) {
      const feeTotal = amount * (alycFee > 0 ? Math.min(alycFee, 0.01) : 0);
      const finalNet = amount * Math.pow(1 + caucUsd.tna / 365, refDays) - feeTotal;
      options.push({
        id: 'caucion-usd',
        name: `Caución en USD (${caucUsd.plazo} días)`,
        provider: 'una ALyC (broker)',
        shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
        plazo: caucUsd.plazo,
        maturity: caucUsd.fechaVencimiento,
        rateText: `TNA ${pct2(caucUsd.tna)}`,
        liq: `Al vencimiento (${caucUsd.plazo}d)`,
        risk: 'Muy bajo',
        dailyOk: false,
        riskTier: 'bajo',
        needsAlyc: true,
        feeTotal,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }

    const mmUsd = (funds || []).find((f) => f.currency === 'USD' && f.estAnnual > 0);
    if (mmUsd) {
      const finalNet =
        mmUsd.category === 'mercadoDinero'
          ? amount * Math.pow(1 + mmUsd.estAnnual / 365, refDays)
          : amount * Math.pow(1 + mmUsd.estAnnual, refDays / 365);
      options.push({
        id: 'fci-usd',
        name: `${mmUsd.base}`,
        provider: mmUsd.manager,
        shortProvider: mmUsd.manager,
        rateText:
          mmUsd.category === 'mercadoDinero'
            ? `TNA ${pct2(mmUsd.estAnnual)}`
            : `${pct2(mmUsd.estAnnual)} últimos 12m`,
        liq: mmUsd.rescue,
        risk: mmUsd.category === 'mercadoDinero' ? 'Muy bajo' : 'Moderado',
        dailyOk: mmUsd.category === 'mercadoDinero',
        riskTier: mmUsd.category === 'mercadoDinero' ? 'bajo' : 'alto',
        needsAlyc: false,
        feeTotal: 0,
        finalNet,
        gainNet: finalNet - amount,
        refDays,
      });
    }
  }

  // Filtrar según las 2 respuestas del cliente
  const filtered = daily
    ? options.filter((o) => o.dailyOk)
    : riskPref === 'bajo'
    ? options.filter((o) => o.riskTier !== 'alto')
    : options;

  return (filtered.length ? filtered : options).sort((a, b) => b.gainNet - a.gainNet);
}

/* ==========================================================
   RENDER WIZARD: INVERSIONES (flujo simple de 2 preguntas)
   ========================================================== */
export function renderInvWizard(
  state,
  { onSetCurrency, onSetDaily, onSetRiskPref, onSetChoice, onSetAmount }
) {
  const el = $('inv-wizard');
  if (!el) return;

  const { currency, amountArs, amountUsd } = state.inv;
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
  const readyForResult = daily === true || (daily === false && riskPref != null);
  const options = readyForResult
    ? buildInvOptions(state, { daily: Boolean(daily), riskPref: riskPref || 'bajo' })
    : [];
  const refDays = daily ? 30 : 90;

  const activeOption =
    options.find((o) => o.id === wiz.pickedId) || options[0] || null;
  const alternatives = activeOption
    ? options.filter((o) => o.id !== activeOption.id).slice(0, 3)
    : [];

  let riskStepHtml = '';
  if (daily === false) {
    riskStepHtml = `
      <div class="mt-4 pt-4 border-t border-line">
        <p class="text-sm font-bold text-ink mb-2">¿Qué nivel de riesgo preferís?</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button type="button" data-wiz-risk="bajo" class="choice-btn rounded-xl p-3.5 text-left ${
            riskPref === 'bajo' ? 'is-active' : ''
          }">
            <b class="block text-sm">Riesgo bajo</b>
            <span class="text-xs opacity-85">Prefiero tranquilidad y tasa predecible (Plazo Fijo, Caución, LECAP)</span>
          </button>
          <button type="button" data-wiz-risk="alto" class="choice-btn rounded-xl p-3.5 text-left ${
            riskPref === 'alto' ? 'is-active' : ''
          }">
            <b class="block text-sm">Riesgo medio / alto</b>
            <span class="text-xs opacity-85">Acepto subas y bajas para buscar ganar más (Bonos CER, FCIs)</span>
          </button>
        </div>
      </div>`;
  }

  let resultHtml = '';
  if (readyForResult) {
    if (!state.inv.alternatives) {
      resultHtml = `<div class="sk h-28 mt-5"></div>`;
    } else if (!activeOption || !(amount > 0)) {
      resultHtml = `<p class="text-sm text-mute mt-4">Ingresá un monto mayor a 0 para ver tu recomendación.</p>`;
    } else {
      const isHave = wiz.hasAccount === 'yes';
      const isDontHave = wiz.hasAccount === 'no';

      const stepsHtml = isHave
        ? `<div class="mt-4 p-4 rounded-xl bg-[var(--bg-elevated)] border border-line">
            <div class="text-xs font-bold uppercase tracking-wide text-em mb-2">Cómo invertir ${fmtMoney(amount, currency)} hoy en ${esc(activeOption.provider)}</div>
            <ol class="list-decimal pl-5 space-y-1.5 text-sm text-ink leading-relaxed">
              ${getInvestmentSteps(activeOption, amount, currency).map((s) => `<li>${s}</li>`).join('')}
            </ol>
          </div>`
        : '';

      const altsHtml = isDontHave
        ? `<div class="mt-4">
            <p class="text-sm font-bold text-ink mb-2">No pasa nada. Otras opciones para vos hoy:</p>
            <div class="space-y-2">
              ${alternatives
                .map(
                  (alt) => `<div class="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-line flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-bold text-sm text-ink">${esc(alt.name)}</div>
                      <div class="text-xs text-mute num">${esc(alt.rateText)} · ${esc(alt.liq)} · Riesgo ${esc(alt.risk)}</div>
                    </div>
                    <div class="flex items-center gap-3 shrink-0">
                      <span class="font-extrabold text-sm num text-em">+${fmtMoney(alt.gainNet, currency)}</span>
                      <button type="button" data-wiz-pick="${esc(alt.id)}" class="btn-ghost px-3 py-1.5 rounded-lg text-xs font-bold">Tengo esta</button>
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>`
        : '';

      const optDays = activeOption.refDays || refDays;
      const monthlyInf = isUsd
        ? Math.pow(1 + 0.028, 1 / 12) - 1
        : state.inv.inflation
        ? state.inv.inflation.monthlyRate
        : 0;
      const realValue =
        monthlyInf > 0
          ? activeOption.finalNet / Math.pow(1 + monthlyInf, optDays / 30)
          : null;
      const beatsInf = realValue != null && realValue >= amount;
      const infLineHtml =
        realValue != null
          ? `<div class="mt-3 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium ${
              beatsInf
                ? 'bg-[var(--bg-elevated)] border border-line text-ink'
                : 'alert-amber'
            }">
              En plata de hoy equivale a <b class="num">${fmtMoney(realValue, currency)}</b>:
              <b>${beatsInf ? 'le ganás a la inflación' : 'no le gana a la inflación (perdés poder de compra, pero menos que dejarla quieta)'}</b>
              <span class="opacity-75">(${isUsd ? 'inflación EE.UU. est. ~2,8% anual' : `proyectando ${pct(monthlyInf)} mensual`}).</span>
            </div>`
          : '';

      resultHtml = `
        <div class="mt-5 card-em p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span class="inline-block text-[11px] font-bold badge-em rounded-full px-2.5 py-0.5 mb-1.5">Te conviene hoy · ${
                daily ? 'disponible todos los días' : `riesgo ${riskPref === 'alto' ? 'moderado/alto' : 'bajo'}`
              }</span>
              <h3 class="text-lg sm:text-xl font-extrabold text-ink leading-snug">${esc(activeOption.name)}</h3>
              <p class="text-xs text-ink-2 mt-1 num">${esc(activeOption.rateText)} · Liquidez: ${esc(activeOption.liq)} · Riesgo: ${esc(activeOption.risk)}</p>
              ${activeOption.noteExtra ? `<p class="text-xs text-ink-2 mt-1">${esc(activeOption.noteExtra)}</p>` : ''}
            </div>
            <div class="text-left sm:text-right">
              <div class="text-xs text-mute">Ganancia estimada en ${optDays} días</div>
              <div class="text-2xl sm:text-3xl font-extrabold num text-em">+${fmtMoney(activeOption.gainNet, currency)}</div>
              <div class="text-xs text-ink-2 num">Total: <b>${fmtMoney(activeOption.finalNet, currency)}</b>${
                activeOption.feeTotal > 0 ? ` (comisión −${fmtMoney(activeOption.feeTotal, currency)})` : ''
              }</div>
            </div>
          </div>

          ${infLineHtml}

          <div class="mt-4 pt-4 border-t border-line">
            <p class="text-sm font-bold text-ink mb-2.5">¿Tenés cuenta en ${esc(activeOption.shortProvider)}?</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-wiz-has="yes" class="choice-btn px-4 py-2 rounded-xl text-sm font-bold ${isHave ? 'is-active' : ''}">Sí, tengo → decime cómo hago</button>
              <button type="button" data-wiz-has="no" class="choice-btn px-4 py-2 rounded-xl text-sm font-bold ${isDontHave ? 'is-active' : ''}">No tengo → mostrame otras</button>
            </div>
          </div>

          ${stepsHtml}
          ${altsHtml}
        </div>`;
    }
  }

  el.innerHTML = `
    <div class="flex items-center gap-2 mb-1">
      <span class="inline-block text-[11px] font-bold uppercase tracking-wide badge-em rounded-full px-2.5 py-0.5">Asistente rápido</span>
    </div>
    <h2 class="text-xl sm:text-2xl font-extrabold text-ink mb-4">¿Qué te conviene hacer con tu plata?</h2>

    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
      <div class="md:col-span-5">
        <div class="flex gap-1.5 mb-2">
          <button type="button" data-wiz-cur="ARS" class="chip px-3 py-1 rounded-full text-xs font-bold ${!isUsd ? 'is-active' : ''}">🇦🇷 Pesos</button>
          <button type="button" data-wiz-cur="USD" class="chip px-3 py-1 rounded-full text-xs font-bold ${isUsd ? 'is-active' : ''}">🇺🇸 Dólares</button>
        </div>
        <div class="flex gap-2 items-center">
          <span class="text-xl font-bold text-mute">${isUsd ? 'US$' : '$'}</span>
          <input id="wiz-inv-amount" inputmode="numeric" autocomplete="off" class="input-field w-full text-2xl font-bold num rounded-xl px-4 py-2.5" value="${amount > 0 ? Math.round(amount).toLocaleString('es-AR') : ''}" placeholder="1.500.000">
        </div>
      </div>

      <div class="md:col-span-7">
        <p class="text-sm font-bold text-ink mb-2">¿La necesitás disponible todos los días?</p>
        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" data-wiz-daily="true" class="choice-btn rounded-xl py-3 px-3 text-left ${
            daily === true ? 'is-active' : ''
          }">
            <b class="block text-sm">Sí, la uso</b>
            <span class="text-[11px] opacity-80">Para retirar en el día</span>
          </button>
          <button type="button" data-wiz-daily="false" class="choice-btn rounded-xl py-3 px-3 text-left ${
            daily === false ? 'is-active' : ''
          }">
            <b class="block text-sm">No, la dejo quieta</b>
            <span class="text-[11px] opacity-80">Quiero ganar más interés</span>
          </button>
        </div>
      </div>
    </div>

    ${riskStepHtml}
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
  el.querySelectorAll('[data-wiz-risk]').forEach((b) => {
    b.onclick = () => onSetRiskPref(b.dataset.wizRisk);
  });
  el.querySelectorAll('[data-wiz-has]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: b.dataset.wizHas, pickedId: activeOption?.id || null });
  });
  el.querySelectorAll('[data-wiz-pick]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: 'yes', pickedId: b.dataset.wizPick });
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
