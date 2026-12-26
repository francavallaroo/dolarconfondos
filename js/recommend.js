/* ==========================================================
   Motor único y puro de recomendación de inversiones (sin DOM)
   Usado por el Asistente (wizard.js) y el Comparador (ui.js).
   ========================================================== */

import { INVESTMENT_PARAMS } from './config.js';

const MS_PER_DAY = 86400000;
const DAYS_PER_MONTH = 365 / 12;

export function isCerTooShortForAnnualizedTir(
  daysToMaturity,
  minDays = INVESTMENT_PARAMS.minCerDaysToMaturity || 60
) {
  return !(Number.isFinite(daysToMaturity) && daysToMaturity >= minDays);
}

/* ---------- Utilidades puras de fecha y calendario hábil ---------- */
export function parseIsoDate(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isFinite(d.getTime()) ? d : null;
}

export function toIsoDate(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(iso, days) {
  const d = parseIsoDate(iso);
  if (!d) return null;
  return toIsoDate(new Date(d.getTime() + Math.round(days) * MS_PER_DAY));
}

export function daysBetweenIso(startIso, endIso) {
  const a = parseIsoDate(startIso);
  const b = parseIsoDate(endIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

export function buildHolidaySet(holidays = []) {
  const set = new Set();
  for (const h of holidays || []) {
    const iso = typeof h === 'string' ? h.slice(0, 10) : String((h && h.fecha) || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) set.add(iso);
  }
  return set;
}

export function isBusinessDay(iso, holidaySet = new Set()) {
  const d = parseIsoDate(iso);
  if (!d) return false;
  const wd = d.getUTCDay(); // 0=dom, 6=sáb
  if (wd === 0 || wd === 6) return false;
  return !holidaySet.has(iso.slice(0, 10));
}

export function nextBusinessDay(iso, holidaySet = new Set()) {
  let cur = String(iso || '').slice(0, 10);
  if (!parseIsoDate(cur)) return null;
  for (let i = 0; i < 30; i++) {
    if (isBusinessDay(cur, holidaySet)) return cur;
    cur = addDaysIso(cur, 1);
  }
  return cur;
}

export function countBusinessDaysBetween(startIso, endIso, holidaySet = new Set()) {
  const s = String(startIso || '').slice(0, 10);
  const e = String(endIso || '').slice(0, 10);
  if (!parseIsoDate(s) || !parseIsoDate(e)) return null;
  if (e <= s) return 0;
  let count = 0;
  let cur = addDaysIso(s, 1);
  let guard = 0;
  while (cur && cur <= e && guard < 1000) {
    if (isBusinessDay(cur, holidaySet)) count++;
    cur = addDaysIso(cur, 1);
    guard++;
  }
  return count;
}

export function checkDailyFreshness(dateIso, asOfIso, holidaySet, maxBusinessDays = 5) {
  if (!dateIso) {
    // Regla: si una API no informa fecha, NO inventarla ni descartar el dato
    return {
      ok: true,
      missing: true,
      ageBusinessDays: null,
      dateLabel: 'fecha no informada',
      reason: 'La fuente no informa fecha de actualización.',
    };
  }
  const iso = String(dateIso).slice(0, 10);
  if (!parseIsoDate(iso)) {
    return {
      ok: true,
      missing: true,
      ageBusinessDays: null,
      dateLabel: 'fecha no informada',
      reason: 'Formato de fecha no reconocible en la fuente.',
    };
  }
  const age = countBusinessDaysBetween(iso, asOfIso, holidaySet);
  const [y, m, d] = iso.split('-');
  const dateLabel = `${d}/${m}/${y}`;
  if (age != null && age > maxBusinessDays) {
    return {
      ok: false,
      missing: false,
      ageBusinessDays: age,
      dateLabel,
      reason: `Dato desactualizado (${age} días hábiles, máximo ${maxBusinessDays}).`,
    };
  }
  return {
    ok: true,
    missing: false,
    ageBusinessDays: age,
    dateLabel,
    reason: null,
  };
}

function fmtShortDate(iso) {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!m) return String(iso);
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
}

function getMinAmountInfo(currency, key) {
  const entry = INVESTMENT_PARAMS.minAmounts?.[currency]?.[key];
  if (!entry || entry.value == null) {
    return { value: null, display: 'consultar', source: entry?.source || 'No confirmado' };
  }
  return { value: entry.value, display: entry.value, source: entry.source || '' };
}

function pctLabel(rate) {
  return (rate * 100).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + '%';
}

/* ---------- Motor principal ---------- */
export function recommendInvestments({
  currency = 'ARS',
  totalAmount = 0,
  liquidMode = 'none', // 'none' | 'partial' | 'all'
  liquidAmount: rawLiquidAmount = 0,
  horizonMode = 'days', // 'days' | 'date'
  horizonDays: rawHorizonDays = 90,
  targetDate: rawTargetDate = '',
  alycFee = INVESTMENT_PARAMS.defaultAlycFee,
  caucionFeeAnnual = null,
  asOfDate = toIsoDate(new Date()),
  holidays = [],
  data = {},
} = {}) {
  const isUsd = currency === 'USD';
  const cur = isUsd ? 'USD' : 'ARS';
  const asOfIso = String(asOfDate || toIsoDate(new Date())).slice(0, 10);
  const holidaySet = buildHolidaySet(holidays || data.alternatives?.holidays || []);
  const maxBizAge = INVESTMENT_PARAMS.maxBusinessDaysAge;
  const minExtraRatio = INVESTMENT_PARAMS.minExtraRatioVsMm;

  const total = Math.max(0, Number(totalAmount) || 0);
  let liquidAmount = 0;
  if (liquidMode === 'all') {
    liquidAmount = total;
  } else if (liquidMode === 'partial') {
    liquidAmount = Math.max(0, Math.min(total, Number(rawLiquidAmount) || 0));
  }
  const investAmount = Math.max(0, total - liquidAmount);

  // Horizonte efectivo (días corridos y fecha objetivo exacta)
  // Regla: si el usuario eligió una fecha pasada o inválida, avisar y NO calcular con 90 días
  let horizonDays = null;
  let targetDate = null;
  let invalidHorizon = false;
  let invalidHorizonReason = null;

  if (horizonMode === 'date') {
    const parsedTarget = parseIsoDate(rawTargetDate);
    if (!parsedTarget) {
      invalidHorizon = true;
      invalidHorizonReason = 'La fecha elegida no es válida. Elegí una fecha futura.';
    } else {
      const isoTarget = rawTargetDate.slice(0, 10);
      const diff = daysBetweenIso(asOfIso, isoTarget);
      if (diff <= 0) {
        invalidHorizon = true;
        invalidHorizonReason = `La fecha elegida (${fmtShortDate(isoTarget)}) ya pasó o es hoy. Elegí una fecha futura.`;
      } else {
        targetDate = isoTarget;
        horizonDays = diff;
      }
    }
  } else {
    const parsedDays = Math.round(Number(rawHorizonDays));
    if (!Number.isFinite(parsedDays) || parsedDays <= 0) {
      invalidHorizon = true;
      invalidHorizonReason = 'El plazo en días debe ser mayor a 0.';
    } else {
      horizonDays = parsedDays;
      targetDate = addDaysIso(asOfIso, horizonDays);
    }
  }

  const alternatives = data.alternatives || null;
  const inflation = data.inflation || null;
  const funds = Array.isArray(data.funds) ? data.funds : [];
  const srcMeta = (alternatives && alternatives.sources) || {};

  const warnings = [];
  const rejected = [];
  const riskAlternatives = [];
  const eligible = [];
  const sources = [];

  if (invalidHorizon) {
    warnings.push(invalidHorizonReason);
    return {
      currency: cur,
      asOfDate: asOfIso,
      targetDate: null,
      horizonDays: null,
      invalidHorizon: true,
      liquidMode,
      totalAmount: total,
      liquidAmount,
      investAmount,
      allocation: [],
      primary: null,
      eligible: [],
      rejected: [],
      riskAlternatives: [],
      warnings,
      sources: [],
      inflationSummary: null,
      notWorthOpeningAccount: false,
      totals: {
        gainNet: 0,
        finalNet: total,
        gainPerDay: 0,
        gainPerMonth: 0,
        realFinal: null,
      },
      disclaimer: 'Información orientativa y educativa, no constituye asesoramiento financiero.',
    };
  }

  // Fecha de cobro efectiva debe ser <= targetDate (0 días de margen extra)
  const targetIsBusinessDay = isBusinessDay(targetDate, holidaySet);

  if (!targetIsBusinessDay) {
    warnings.push(
      `La fecha objetivo (${fmtShortDate(targetDate)}) cae fin de semana o feriado: solo incluimos opciones que se acreditan antes de esa fecha.`
    );
  }

  // Inflación: mensual (SIN regla de 5 días hábiles, SIN respaldo 1,5%)
  let inflationSummary = null;
  if (!isUsd) {
    if (inflation && Number.isFinite(inflation.monthlyRate) && inflation.monthlyRate > -0.5) {
      inflationSummary = {
        monthlyRate: inflation.monthlyRate,
        annualRate: Math.pow(1 + inflation.monthlyRate, 12) - 1,
        label: inflation.label || 'mes no informado',
        fecha: inflation.fecha || null,
        isAssumption: false,
        source: inflation.source || 'ArgentinaDatos (IPC mensual)',
        url: inflation.url || null,
      };
      sources.push({
        id: 'inflacion',
        label: 'Inflación mensual (IPC)',
        name: inflationSummary.source,
        dateLabel: inflationSummary.label,
        isMonthly: true,
        isAssumption: false,
      });
    } else {
      warnings.push('No hay dato de inflación mensual disponible: no se muestra comparación en términos reales.');
    }
  } else {
    const a = INVESTMENT_PARAMS.assumptions.usdInflationAnnualEst;
    inflationSummary = {
      monthlyRate: Math.pow(1 + a.value, 1 / 12) - 1,
      annualRate: a.value,
      label: a.label,
      fecha: a.date,
      isAssumption: true,
      source: a.source,
      url: null,
    };
    sources.push({
      id: 'inflacion-usd',
      label: 'Inflación EE.UU. (supuesto)',
      name: a.source,
      dateLabel: a.date ? fmtShortDate(a.date) : 'supuesto',
      isMonthly: false,
      isAssumption: true,
    });
  }

  const calcReal = (nominal, days) => {
    if (!inflationSummary || !(inflationSummary.monthlyRate > 0) || !(days > 0)) return null;
    return nominal / Math.pow(1 + inflationSummary.monthlyRate, days / DAYS_PER_MONTH);
  };

  /* ---------- Evaluar Money Market (para tramo disponible Y compite por el resto) ---------- */
  const mmRaw = alternatives ? (isUsd ? alternatives.bestMmUsd : alternatives.bestMmArs) : null;
  const mmMeta = srcMeta.mm || {};
  const mmFresh = checkDailyFreshness(mmRaw?.fecha || mmMeta.date || null, asOfIso, holidaySet, maxBizAge);
  let mmOptionForInvest = null;
  let mmOptionForLiquid = null;
  let mmTna = 0;

  if (mmRaw && mmRaw.tna > 0) {
    if (!mmFresh.ok) {
      rejected.push({
        id: 'mm',
        name: isUsd ? 'Money Market USD' : 'Money Market (mediana de fondos grandes)',
        reason: `Excluido por fecha: ${mmFresh.reason}`,
      });
      warnings.push(`Money Market excluido: ${mmFresh.reason}`);
    } else {
      mmTna = mmRaw.tna;
      if (mmFresh.missing) {
        warnings.push('Money Market: la fuente no informa fecha de actualización.');
      }
      sources.push({
        id: 'mm',
        label: isUsd ? 'Money Market USD' : 'Money Market ARS (mediana)',
        name: mmMeta.name || 'ArgentinaDatos · FCI Money Market',
        dateLabel: mmFresh.dateLabel,
        note: isUsd
          ? 'Fondo de mercado de dinero en USD.'
          : 'Mediana de los fondos grandes, no la tasa de una billetera en particular.',
      });

      const mmMin = getMinAmountInfo(cur, 'mm');
      const buildMm = (amt, days, idSuffix = '') => {
        const finalNet = amt * Math.pow(1 + mmTna / 365, days);
        const gainNet = finalNet - amt;
        return {
          id: `mm${idSuffix}`,
          kind: 'mm',
          name: isUsd
            ? `Money Market USD (${mmRaw.base})`
            : 'Money Market (mediana de fondos grandes)',
          provider: isUsd ? mmRaw.brand || 'FCI USD' : 'Billetera o FCI Money Market',
          shortProvider: isUsd ? mmRaw.brand || 'un FCI USD' : 'tu billetera o banco',
          rateText: `TNA ${pctLabel(mmTna)} · TEA ${pctLabel(Math.pow(1 + mmTna / 365, 365) - 1)}`,
          tna: mmTna,
          liq: isUsd ? 'T+0 / T+1' : 'T+0 (en el día)',
          risk: 'Muy bajo',
          needsAlyc: false,
          feeTotal: 0,
          amount: amt,
          days,
          finalNet,
          gainNet,
          gainPerDay: days > 0 ? gainNet / days : 0,
          gainPerMonth: days > 0 ? (gainNet / days) * DAYS_PER_MONTH : 0,
          realFinal: calcReal(finalNet, days),
          fixedDays: 0,
          estimatedDays: days,
          isFullyFixed: false,
          rateBasis: 'Estimación (la tasa diaria puede cambiar en cualquier momento)',
          minAmount: mmMin.value,
          minAmountDisplay: mmMin.display,
          dateLabel: mmFresh.dateLabel,
          source: mmMeta.name || 'ArgentinaDatos · FCI Money Market',
          why: isUsd
            ? 'Liquidez diaria en dólares sin comisiones de ALyC.'
            : 'Es la mediana de los fondos grandes (no la tasa de una billetera en particular). Podés retirar cuando quieras sin penalidad.',
          risks: 'La tasa no es fija: puede subir o bajar día a día según el mercado.',
        };
      };

      if (liquidAmount > 0) {
        mmOptionForLiquid = buildMm(liquidAmount, horizonDays, '-liquid');
      }
      if (investAmount > 0) {
        if (mmMin.value != null && investAmount < mmMin.value) {
          rejected.push({
            id: 'mm',
            name: isUsd ? 'Money Market USD' : 'Money Market',
            reason: `El mínimo confirmado (${mmMin.value}) es mayor al monto a invertir.`,
          });
        } else {
          mmOptionForInvest = buildMm(investAmount, horizonDays);
          eligible.push(mmOptionForInvest);
        }
      }
    }
  } else if (alternatives) {
    warnings.push(
      `No se pudo obtener tasa válida de Money Market en ${cur}${mmMeta.reason ? ` (${mmMeta.reason})` : ''}.`
    );
  }

  /* ---------- Evaluar resto de instrumentos para investAmount ---------- */
  if (investAmount > 0 && alternatives) {
    if (!isUsd) {
      // 1. Plazo Fijo tradicional (solo si plazo >= 30 días)
      const pf = alternatives.bestPf;
      const pfMeta = srcMeta.pf || {};
      if (pf && pf.tna > 0) {
        const pfFresh = checkDailyFreshness(pf.fecha || pfMeta.date || null, asOfIso, holidaySet, maxBizAge);
        const pfMin = getMinAmountInfo('ARS', 'pf');
        if (pfFresh.missing) {
          warnings.push('Plazo fijo: la API no informa fecha de actualización (se muestra con "fecha no informada").');
        }
        sources.push({
          id: 'pf',
          label: 'Plazo Fijo bancario',
          name: pfMeta.name || 'ArgentinaDatos · Tasas Plazo Fijo (BCRA)',
          dateLabel: pfFresh.dateLabel,
          dateMissing: pfFresh.missing,
        });

        if (horizonDays < 30) {
          rejected.push({
            id: 'pf',
            name: `Plazo Fijo (${pf.name})`,
            reason: `Requiere al menos 30 días y tu plazo es de ${horizonDays} días.`,
          });
        } else if (pfMin.value != null && investAmount < pfMin.value) {
          rejected.push({
            id: 'pf',
            name: `Plazo Fijo (${pf.name})`,
            reason: `El mínimo confirmado ($${pfMin.value.toLocaleString('es-AR')}) es mayor al monto a invertir.`,
          });
        } else if (!pfFresh.ok) {
          rejected.push({
            id: 'pf',
            name: `Plazo Fijo (${pf.name})`,
            reason: `Excluido por fecha: ${pfFresh.reason}`,
          });
        } else {
          // Simular SOLO tramos enteros de 30 días validando cada cobro contra feriados/fines de semana
          let pfStart = asOfIso;
          let pfValue = investAmount;
          let pfTranches = 0;
          let firstSettle = null;
          let lastSettle = asOfIso;
          let firstTrancheGain = 0;

          while (true) {
            const rawMat = addDaysIso(pfStart, 30);
            const settle = nextBusinessDay(rawMat, holidaySet);
            if (!settle || settle > targetDate) break;
            const trancheGain = pfValue * ((pf.tna * 30) / 365);
            if (pfTranches === 0) {
              firstSettle = settle;
              firstTrancheGain = trancheGain;
            }
            pfValue += trancheGain;
            pfTranches++;
            lastSettle = settle;
            pfStart = settle;
          }

          if (pfTranches === 0) {
            const firstRawMat = addDaysIso(asOfIso, 30);
            const firstWouldSettle = nextBusinessDay(firstRawMat, holidaySet);
            rejected.push({
              id: 'pf',
              name: `Plazo Fijo (${pf.name})`,
              reason: `El primer tramo de 30 días se acreditaría el ${fmtShortDate(firstWouldSettle)} (por fin de semana/feriado), después de tu fecha (${fmtShortDate(targetDate)}).`,
            });
          } else {
            const placedDays = daysBetweenIso(asOfIso, lastSettle);
            const remDays = Math.max(0, daysBetweenIso(lastSettle, targetDate));
            const finalGross =
              remDays > 0 && mmTna > 0
                ? pfValue * Math.pow(1 + mmTna / 365, remDays)
                : pfValue;
            const gainNet = finalGross - investAmount;
            const estimatedGain = Math.max(0, gainNet - firstTrancheGain);
            const noClientNote =
              pf.tnaNoClientes != null
                ? Math.abs(pf.tnaNoClientes - pf.tna) > 0.001
                  ? ` Admite no clientes (${pctLabel(pf.tnaNoClientes)} TNA).`
                  : ` Admite no clientes (misma tasa TNA ${pctLabel(pf.tnaNoClientes)}).`
                : ' Verificar si admite no clientes.';
            const basisParts = [
              `Tasa fija en el primer tramo de 30d (cobra el ${fmtShortDate(firstSettle)})`,
            ];
            if (pfTranches > 1) {
              basisParts.push(`${pfTranches - 1} renovación(es) entera(s) de 30d estimadas`);
            }
            if (remDays > 0) {
              basisParts.push(
                mmTna > 0
                  ? `${remDays}d sobrantes estimados en Money Market (${pctLabel(mmTna)} TNA)`
                  : `${remDays}d sobrantes sin rendimiento`
              );
            }
            eligible.push({
              id: 'pf',
              kind: 'pf',
              name: `Plazo Fijo en ${pf.name}`,
              provider: pf.name,
              shortProvider: pf.name,
              rateText: `TNA ${pctLabel(pf.tna)}${noClientNote ? ' (clientes)' : ''}`,
              tna: pf.tna,
              tnaNoClientes: pf.tnaNoClientes,
              liq: 'Inmovilizado 30 días por tramo',
              risk: 'Bajo',
              needsAlyc: false,
              feeTotal: 0,
              amount: investAmount,
              days: horizonDays,
              tranches: pfTranches,
              finalNet: finalGross,
              gainNet,
              gainPerDay: gainNet / horizonDays,
              gainPerMonth: (gainNet / horizonDays) * DAYS_PER_MONTH,
              realFinal: calcReal(finalGross, horizonDays),
              fixedDays: 30,
              fixedGain: firstTrancheGain,
              estimatedDays: Math.max(0, horizonDays - 30),
              estimatedGain,
              placedDays,
              remMmDays: remDays,
              lastSettleDate: lastSettle,
              isFullyFixed: pfTranches === 1 && remDays === 0,
              rateBasis: basisParts.join('; '),
              minAmount: pfMin.value,
              minAmountDisplay: pfMin.display,
              dateLabel: pfFresh.dateLabel,
              dateMissing: pfFresh.missing,
              source: pfMeta.name || 'ArgentinaDatos · Tasas Plazo Fijo (BCRA)',
              why: `Sin comisiones ni broker.${noClientNote}`,
              risks: 'No podés retirar la plata antes de los 30 días. Si renovás, la tasa futura puede cambiar.',
            });
          }
        }
      }

      // 2. Caución bursátil ARS
      const caucMeta = srcMeta.caucionesArs || {};
      const caucFresh = checkDailyFreshness(caucMeta.date || null, asOfIso, holidaySet, maxBizAge);
      if (alternatives.caucionesArs?.length) {
        if (!caucFresh.ok) {
          rejected.push({
            id: 'caucion',
            name: 'Caución bursátil ARS',
            reason: `Excluida por fecha: ${caucFresh.reason}`,
          });
          warnings.push(`Cauciones ARS excluidas: ${caucFresh.reason}`);
        } else {
          sources.push({
            id: 'caucionesArs',
            label: 'Cauciones ARS',
            name: caucMeta.name || 'ArgentinaDatos · Cauciones ARS',
            dateLabel: caucFresh.dateLabel,
          });
          const caucMin = getMinAmountInfo('ARS', 'caucion');
          if (caucMin.value != null && investAmount < caucMin.value) {
            rejected.push({
              id: 'caucion',
              name: 'Caución bursátil ARS',
              reason: `El mínimo confirmado ($${caucMin.value.toLocaleString('es-AR')}) es mayor al monto a invertir.`,
            });
          } else {
            const caucPool = alternatives.caucionesArs.filter((c) => {
              if (!(c.tna > 0) || !(c.plazo > 0)) return false;
              const matIso = c.fechaVencimiento ? c.fechaVencimiento.slice(0, 10) : addDaysIso(asOfIso, c.plazo);
              const settleIso = nextBusinessDay(matIso, holidaySet);
              return settleIso && settleIso <= targetDate;
            });
            const caucLiquid = caucPool.filter((c) => c.monto >= 5e6);
            const finalPool = caucLiquid.length ? caucLiquid : caucPool;
            const cauc = [...finalPool].sort(
              (a, b) => Math.abs(a.plazo - horizonDays) - Math.abs(b.plazo - horizonDays)
            )[0];
            if (!cauc) {
              rejected.push({
                id: 'caucion',
                name: 'Caución bursátil ARS',
                reason: `Ninguna caución disponible se acredita antes del ${fmtShortDate(targetDate)}.`,
              });
            } else {
              // Solo renovaciones enteras que se cobren <= targetDate; el resto va a Money Market como estimación
              let cStart = asOfIso;
              let cValue = investAmount;
              let rolls = 0;
              let lastSettle = asOfIso;
              let firstRollGain = 0;
              while (true) {
                const rawMat =
                  rolls === 0 && cauc.fechaVencimiento
                    ? cauc.fechaVencimiento.slice(0, 10)
                    : addDaysIso(cStart, cauc.plazo);
                const settle = nextBusinessDay(rawMat, holidaySet);
                if (!settle || settle > targetDate) break;
                const rGain = cValue * ((cauc.tna * cauc.plazo) / 365);
                if (rolls === 0) firstRollGain = rGain;
                cValue += rGain;
                rolls++;
                lastSettle = settle;
                cStart = settle;
              }
              const placedDays = rolls * cauc.plazo;
              const remDays = Math.max(0, daysBetweenIso(lastSettle, targetDate));
              const feeTotal =
                caucionFeeAnnual != null
                  ? investAmount * Math.max(0, caucionFeeAnnual) * (placedDays / 365)
                  : alycFee > 0
                  ? investAmount * alycFee * (placedDays / 30)
                  : 0;
              const finalGross =
                remDays > 0 && mmTna > 0
                  ? cValue * Math.pow(1 + mmTna / 365, remDays)
                  : cValue;
              const finalNet = finalGross - feeTotal;
              const gainNet = finalNet - investAmount;
              const fixedDays = Math.min(cauc.plazo, placedDays);
              const basisParts = [`Tasa fija el primer tramo (${fixedDays}d)`];
              if (rolls > 1) basisParts.push(`${rolls - 1} renovación(es) entera(s) estimada(s)`);
              if (remDays > 0) {
                basisParts.push(
                  mmTna > 0
                    ? `${remDays}d sobrantes estimados en Money Market (${pctLabel(mmTna)} TNA)`
                    : `${remDays}d sobrantes sin rendimiento`
                );
              }
              eligible.push({
                id: 'caucion',
                kind: 'caucion',
                name: `Caución bursátil (${cauc.plazo}d)`,
                provider: 'una ALyC (broker)',
                shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
                plazo: cauc.plazo,
                maturity: cauc.fechaVencimiento,
                rateText: `TNA ${pctLabel(cauc.tna)}`,
                tna: cauc.tna,
                liq: `Al vencimiento (${cauc.plazo}d)`,
                risk: 'Muy bajo',
                needsAlyc: true,
                feeTotal,
                amount: investAmount,
                days: horizonDays,
                rolls,
                placedDays,
                remMmDays: remDays,
                lastSettleDate: lastSettle,
                finalNet,
                gainNet,
                gainPerDay: gainNet / horizonDays,
                gainPerMonth: (gainNet / horizonDays) * DAYS_PER_MONTH,
                realFinal: calcReal(finalNet, horizonDays),
                fixedDays,
                fixedGain: firstRollGain,
                estimatedDays: Math.max(0, horizonDays - fixedDays),
                estimatedGain: Math.max(0, finalGross - investAmount - firstRollGain),
                isFullyFixed: rolls === 1 && remDays === 0,
                rateBasis: basisParts.join('; '),
                minAmount: caucMin.value,
                minAmountDisplay: caucMin.display,
                dateLabel: caucFresh.dateLabel,
                source: caucMeta.name || 'ArgentinaDatos · Cauciones ARS',
                why: 'Garantizada por BYMA (colocación bursátil a tasa fija).',
                risks: 'El dinero queda inmovilizado hasta vencer. Si renovás, la tasa puede variar y la comisión pesa más en plazos cortos.',
              });
            }
          }
        }
      }

      // 3. LECAP / BONCAP (SIN margen de días extra: cobro <= targetDate)
      const letrasMeta = srcMeta.letras || {};
      const letrasFresh = checkDailyFreshness(letrasMeta.date || null, asOfIso, holidaySet, maxBizAge);
      if (alternatives.letras?.length) {
        if (!letrasFresh.ok) {
          rejected.push({
            id: 'lecap',
            name: 'LECAP / BONCAP',
            reason: `Excluidas por fecha: ${letrasFresh.reason}`,
          });
          warnings.push(`LECAPs excluidas: ${letrasFresh.reason}`);
        } else {
          sources.push({
            id: 'letras',
            label: 'LECAPs / BONCAPs',
            name: letrasMeta.name || 'ArgentinaDatos · LECAPs y BONCAPs',
            dateLabel: letrasFresh.dateLabel,
          });
          const lecapMin = getMinAmountInfo('ARS', 'lecap');
          if (lecapMin.value != null && investAmount < lecapMin.value) {
            rejected.push({
              id: 'lecap',
              name: 'LECAP / BONCAP',
              reason: `El mínimo confirmado ($${lecapMin.value.toLocaleString('es-AR')}) es mayor al monto a invertir.`,
            });
          } else {
            const eligibleLetras = [];
            let nearestLate = null;
            for (const l of alternatives.letras) {
              const settleIso = nextBusinessDay(l.maturity, holidaySet);
              const daysToMaturity = daysBetweenIso(asOfIso, l.maturity);
              if (settleIso && settleIso <= targetDate) {
                if (daysToMaturity > 0) eligibleLetras.push({ ...l, settleIso, daysToMaturity });
              } else if (settleIso) {
                if (!nearestLate || settleIso < nearestLate.settleIso) {
                  nearestLate = { ...l, settleIso };
                }
              }
            }

            if (!eligibleLetras.length) {
              const detail = nearestLate
                ? `La más cercana (${nearestLate.ticker}) vence/se acredita el ${fmtShortDate(nearestLate.settleIso)}, después de tu fecha (${fmtShortDate(targetDate)}).`
                : `Ninguna vence antes del ${fmtShortDate(targetDate)}.`;
              rejected.push({
                id: 'lecap',
                name: nearestLate ? `LECAP ${nearestLate.ticker}` : 'LECAP / BONCAP',
                reason: `${detail} Sin margen de días extra para evitar riesgo de precio.`,
              });
            } else {
              // Interés calculado hasta el VENCIMIENTO (maturity), NO hasta el cobro (settleIso)
              // Días sobrantes desde el cobro efectivo hasta targetDate van a Money Market como estimación
              const scored = eligibleLetras.map((l) => {
                const feeTotal = investAmount * alycFee; // solo compra (mantiene a vencimiento)
                const baseGross = investAmount * Math.pow(1 + l.tea, l.daysToMaturity / 365);
                const fixedGain = baseGross - investAmount;
                const remDays = Math.max(0, daysBetweenIso(l.settleIso, targetDate));
                const finalGross =
                  remDays > 0 && mmTna > 0
                    ? baseGross * Math.pow(1 + mmTna / 365, remDays)
                    : baseGross;
                const estimatedGain = finalGross - baseGross;
                const finalNet = finalGross - feeTotal;
                const gainNet = finalNet - investAmount;
                return { l, feeTotal, fixedGain, remDays, estimatedGain, finalNet, gainNet };
              });
              scored.sort((a, b) => b.gainNet - a.gainNet);
              const best = scored[0];
              const l = best.l;
              eligible.push({
                id: 'lecap',
                kind: 'lecap',
                name: `LECAP ${l.ticker}`,
                ticker: l.ticker,
                maturity: l.maturity,
                settleDate: l.settleIso,
                provider: 'una ALyC (broker)',
                shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
                rateText: `TNA ${pctLabel(l.tna)} · TEA ${pctLabel(l.tea)}`,
                tna: l.tna,
                tea: l.tea,
                liq: `Vence ${fmtShortDate(l.maturity)} (${l.daysToMaturity}d) · cobra ${fmtShortDate(l.settleIso)}`,
                risk: 'Bajo (a vencimiento)',
                needsAlyc: true,
                feeTotal: best.feeTotal,
                amount: investAmount,
                days: horizonDays,
                finalNet: best.finalNet,
                gainNet: best.gainNet,
                gainPerDay: best.gainNet / horizonDays,
                gainPerMonth: (best.gainNet / horizonDays) * DAYS_PER_MONTH,
                realFinal: calcReal(best.finalNet, horizonDays),
                fixedDays: l.daysToMaturity,
                fixedGain: best.fixedGain,
                estimatedDays: best.remDays,
                estimatedGain: best.estimatedGain,
                isFullyFixed: best.remDays === 0,
                rateBasis:
                  best.remDays === 0
                    ? `Tasa fija hasta el vencimiento (${fmtShortDate(l.maturity)}, ${l.daysToMaturity}d)`
                    : `Tasa fija hasta el vencimiento (${fmtShortDate(l.maturity)}, ${l.daysToMaturity}d); los ${best.remDays}d desde el cobro (${fmtShortDate(l.settleIso)}) son estimación en Money Market (${pctLabel(mmTna)} TNA)`,
                minAmount: lecapMin.value,
                minAmountDisplay: lecapMin.display,
                dateLabel: letrasFresh.dateLabel,
                source: letrasMeta.name || 'ArgentinaDatos · LECAPs y BONCAPs',
                why: 'Tasa fija en pesos si la mantenés hasta el vencimiento, con cobro antes de tu fecha objetivo.',
                risks: 'Riesgo soberano/Tesoro. Si decidís venderla antes del vencimiento, su precio en el mercado puede haber bajado.',
              });
            }
          }
        }
      }

      // 4. Alternativas con riesgo (NUNCA recomendación principal): Bono CER y FCIs
      const cerMeta = srcMeta.bonosCer || {};
      const cerFresh = checkDailyFreshness(cerMeta.date || null, asOfIso, holidaySet, maxBizAge);
      if (cerMeta.excludedOutliers?.length) {
        const minCerDays = INVESTMENT_PARAMS.minCerDaysToMaturity || 60;
        warnings.push(
          `Bonos/LECER excluidos por vencer en menos de ${minCerDays} días (el rezago del índice CER distorsiona la TIR real anualizada): ${cerMeta.excludedOutliers.join(', ')}.`
        );
      }
      if (alternatives.bonosCer?.length && cerFresh.ok) {
        sources.push({
          id: 'bonosCer',
          label: 'Bonos CER',
          name: cerMeta.name || 'ArgentinaDatos · Bonos CER',
          dateLabel: cerFresh.dateLabel,
        });
        const cerPool = alternatives.bonosCer.filter((b) => b.volume >= 500000);
        const cer = [...(cerPool.length ? cerPool : alternatives.bonosCer)].sort(
          (a, b) => Math.abs(daysBetweenIso(asOfIso, a.maturity) - horizonDays) - Math.abs(daysBetweenIso(asOfIso, b.maturity) - horizonDays)
        )[0];
        if (cer) {
          const cerMin = getMinAmountInfo('ARS', 'cer');
          riskAlternatives.push({
            id: 'cer',
            kind: 'cer',
            name: `Bono CER ${cer.ticker}`,
            ticker: cer.ticker,
            maturity: cer.maturity,
            provider: 'una ALyC (broker)',
            rateText: `Inflación + ${pctLabel(cer.tirReal)} TIR real`,
            liq: 'T+1 (precio de mercado variable)',
            risk: 'Moderado',
            minAmountDisplay: cerMin.display,
            dateLabel: cerFresh.dateLabel,
            source: cerMeta.name || 'ArgentinaDatos · Bonos CER',
            why: 'Ajusta por inflación (CER). Puede cubrirte si la inflación acelera.',
            risks: 'No es tasa fija ni se garantiza su precio si vendés antes del vencimiento; si la inflación baja, puede rendir menos que una LECAP.',
          });
        }
      } else if (alternatives.bonosCer?.length && !cerFresh.ok) {
        warnings.push(`Bonos CER excluidos: ${cerFresh.reason}`);
      }

      const highFci = funds
        .filter((f) => f.currency === 'ARS' && f.category !== 'mercadoDinero' && f.estAnnual != null)
        .sort((a, b) => b.estAnnual - a.estAnnual)[0];
      if (highFci) {
        const fciFresh = checkDailyFreshness(highFci.fecha || null, asOfIso, holidaySet, maxBizAge);
        if (fciFresh.ok) {
          riskAlternatives.push({
            id: 'fci-ars',
            kind: 'fci',
            name: highFci.base,
            provider: highFci.manager,
            rateText: `Referencia últimos 12m: ${pctLabel(highFci.estAnnual)} (no garantizado)`,
            liq: highFci.rescue,
            risk: highFci.category === 'rentaFija' ? 'Moderado' : 'Alto',
            minAmountDisplay: getMinAmountInfo('ARS', 'fci').display,
            dateLabel: fciFresh.dateLabel,
            source: 'ArgentinaDatos · FCIs',
            why: 'Diversificación en bonos o acciones administrada por profesionales.',
            risks: 'Puede tener caídas fuertes en el corto plazo. El rendimiento de los últimos 12 meses no garantiza el próximo período.',
          });
        }
      }
    } else {
      // USD: Caución USD
      const caucMeta = srcMeta.caucionesUsd || {};
      const caucFresh = checkDailyFreshness(caucMeta.date || null, asOfIso, holidaySet, maxBizAge);
      if (alternatives.caucionesUsd?.length) {
        if (!caucFresh.ok) {
          rejected.push({
            id: 'caucion-usd',
            name: 'Caución en USD',
            reason: `Excluida por fecha: ${caucFresh.reason}`,
          });
          warnings.push(`Cauciones USD excluidas: ${caucFresh.reason}`);
        } else {
          sources.push({
            id: 'caucionesUsd',
            label: 'Cauciones USD',
            name: caucMeta.name || 'ArgentinaDatos · Cauciones USD',
            dateLabel: caucFresh.dateLabel,
          });
          const caucMin = getMinAmountInfo('USD', 'caucion');
          if (caucMin.value != null && investAmount < caucMin.value) {
            rejected.push({
              id: 'caucion-usd',
              name: 'Caución en USD',
              reason: `El mínimo confirmado (US$ ${caucMin.value}) es mayor al monto a invertir.`,
            });
          } else {
            const pool = alternatives.caucionesUsd.filter((c) => {
              if (!(c.tna > 0) || !(c.plazo > 0)) return false;
              const matIso = c.fechaVencimiento ? c.fechaVencimiento.slice(0, 10) : addDaysIso(asOfIso, c.plazo);
              const settleIso = nextBusinessDay(matIso, holidaySet);
              return settleIso && settleIso <= targetDate;
            });
            const liquid = pool.filter((c) => c.monto >= 50000);
            const cauc = [...(liquid.length ? liquid : pool)].sort(
              (a, b) => Math.abs(a.plazo - horizonDays) - Math.abs(b.plazo - horizonDays)
            )[0];
            if (!cauc) {
              rejected.push({
                id: 'caucion-usd',
                name: 'Caución en USD',
                reason: `Ninguna caución en USD se acredita antes del ${fmtShortDate(targetDate)}.`,
              });
            } else {
              // Solo renovaciones enteras que se cobren <= targetDate; el resto va a Money Market USD
              let cStart = asOfIso;
              let cValue = investAmount;
              let rolls = 0;
              let lastSettle = asOfIso;
              let firstRollGain = 0;
              while (true) {
                const rawMat =
                  rolls === 0 && cauc.fechaVencimiento
                    ? cauc.fechaVencimiento.slice(0, 10)
                    : addDaysIso(cStart, cauc.plazo);
                const settle = nextBusinessDay(rawMat, holidaySet);
                if (!settle || settle > targetDate) break;
                const rGain = cValue * ((cauc.tna * cauc.plazo) / 365);
                if (rolls === 0) firstRollGain = rGain;
                cValue += rGain;
                rolls++;
                lastSettle = settle;
                cStart = settle;
              }
              const placedDays = rolls * cauc.plazo;
              const remDays = Math.max(0, daysBetweenIso(lastSettle, targetDate));
              const feeTotal =
                caucionFeeAnnual != null
                  ? investAmount * Math.max(0, caucionFeeAnnual) * (placedDays / 365)
                  : alycFee > 0
                  ? investAmount * alycFee * (placedDays / 30)
                  : 0;
              const finalGross =
                remDays > 0 && mmTna > 0
                  ? cValue * Math.pow(1 + mmTna / 365, remDays)
                  : cValue;
              const finalNet = finalGross - feeTotal;
              const gainNet = finalNet - investAmount;
              const fixedDays = Math.min(cauc.plazo, placedDays);
              const basisParts = [`Tasa fija el primer tramo (${fixedDays}d)`];
              if (rolls > 1) basisParts.push(`${rolls - 1} renovación(es) entera(s) estimada(s)`);
              if (remDays > 0) {
                basisParts.push(
                  mmTna > 0
                    ? `${remDays}d sobrantes estimados en Money Market USD (${pctLabel(mmTna)} TNA)`
                    : `${remDays}d sobrantes sin rendimiento`
                );
              }
              eligible.push({
                id: 'caucion-usd',
                kind: 'caucion-usd',
                name: `Caución en USD (${cauc.plazo}d)`,
                provider: 'una ALyC (broker)',
                shortProvider: 'una ALyC (Balanz, IOL, Cocos, etc.)',
                plazo: cauc.plazo,
                maturity: cauc.fechaVencimiento,
                rateText: `TNA ${pctLabel(cauc.tna)}`,
                tna: cauc.tna,
                liq: `Al vencimiento (${cauc.plazo}d)`,
                risk: 'Muy bajo',
                needsAlyc: true,
                feeTotal,
                amount: investAmount,
                days: horizonDays,
                rolls,
                placedDays,
                remMmDays: remDays,
                lastSettleDate: lastSettle,
                finalNet,
                gainNet,
                gainPerDay: gainNet / horizonDays,
                gainPerMonth: (gainNet / horizonDays) * DAYS_PER_MONTH,
                realFinal: calcReal(finalNet, horizonDays),
                fixedDays,
                fixedGain: firstRollGain,
                estimatedDays: Math.max(0, horizonDays - fixedDays),
                estimatedGain: Math.max(0, finalGross - investAmount - firstRollGain),
                isFullyFixed: rolls === 1 && remDays === 0,
                rateBasis: basisParts.join('; '),
                minAmount: caucMin.value,
                minAmountDisplay: caucMin.display,
                dateLabel: caucFresh.dateLabel,
                source: caucMeta.name || 'ArgentinaDatos · Cauciones USD',
                why: 'Tasa fija en dólares garantizada por BYMA.',
                risks: 'En USD las tasas son bajas: la comisión de ALyC puede comerse toda la ganancia.',
              });
            }
          }
        }
      }

      // Alternativa con riesgo USD: FCI renta fija/mixta
      const rfUsd = funds
        .filter((f) => f.currency === 'USD' && f.category !== 'mercadoDinero' && f.estAnnual != null)
        .sort((a, b) => b.estAnnual - a.estAnnual)[0];
      if (rfUsd) {
        const fciFresh = checkDailyFreshness(rfUsd.fecha || null, asOfIso, holidaySet, maxBizAge);
        if (fciFresh.ok) {
          riskAlternatives.push({
            id: 'fci-usd-rf',
            kind: 'fci',
            name: rfUsd.base,
            provider: rfUsd.manager,
            rateText: `Referencia últimos 12m: ${pctLabel(rfUsd.estAnnual)} (no garantizado)`,
            liq: rfUsd.rescue,
            risk: 'Moderado',
            minAmountDisplay: getMinAmountInfo('USD', 'fci').display,
            dateLabel: fciFresh.dateLabel,
            source: 'ArgentinaDatos · FCIs',
            why: 'Busca rendir más que un Money Market en dólares.',
            risks: 'Invierte en bonos en USD y puede tener meses negativos.',
          });
        }
      }
    }
  }

  /* ---------- Elegir recomendación principal y construir explicación ---------- */
  eligible.sort((a, b) => b.gainNet - a.gainNet);
  let primary = eligible[0] || null;
  let notWorthOpeningAccount = false;

  if (primary && primary.needsAlyc && mmOptionForInvest) {
    const extraVsMm = primary.gainNet - mmOptionForInvest.gainNet;
    if (extraVsMm <= 0) {
      primary = mmOptionForInvest;
    } else if (extraVsMm < investAmount * minExtraRatio) {
      const skipped = primary;
      notWorthOpeningAccount = true;
      primary = mmOptionForInvest;
      const extraText =
        cur === 'USD'
          ? `+US$ ${extraVsMm.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : `+$${Math.round(extraVsMm).toLocaleString('es-AR')}`;
      warnings.push(
        `La mejora neta de ${skipped.name} sobre Money Market (${extraText}) es menor al ${(minExtraRatio * 100).toLocaleString('es-AR')}%: dejamos Money Market como principal. Si ya tenés cuenta en una ALyC, podés considerar ${skipped.name}.`
      );
    }
  }

  // Agregar las elegibles no ganadoras a "por qué no las otras"
  if (primary) {
    for (const opt of eligible) {
      if (opt.id === primary.id) continue;
      const diff = opt.gainNet - primary.gainNet;
      if (diff > 0 && opt.needsAlyc && notWorthOpeningAccount && primary.kind === 'mm') {
        const diffText =
          cur === 'USD'
            ? `+US$ ${diff.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : `+$${Math.round(diff).toLocaleString('es-AR')}`;
        rejected.unshift({
          id: opt.id,
          name: opt.name,
          gainNet: opt.gainNet,
          isAlternative: true,
          reason: `Rinde ${diffText} más que Money Market, pero es menos del ${(minExtraRatio * 100).toLocaleString('es-AR')}% del monto: solo conviene si ya tenés cuenta en una ALyC.`,
        });
      } else {
        const loss = primary.gainNet - opt.gainNet;
        rejected.unshift({
          id: opt.id,
          name: opt.name,
          gainNet: opt.gainNet,
          reason: `Rinde menos neta de comisiones (−${Math.round(loss).toLocaleString('es-AR')} ${cur} frente a ${primary.name}).`,
        });
      }
    }
  }

  // Asignación exacta que siempre suma totalAmount
  const allocation = [];
  if (liquidAmount > 0 && mmOptionForLiquid) {
    allocation.push({
      bucket: 'disponible',
      label: 'Siempre disponible',
      amount: liquidAmount,
      option: mmOptionForLiquid,
    });
  }
  if (investAmount > 0 && primary) {
    allocation.push({
      bucket: 'plazo',
      label: `Para ${horizonDays} días (hasta ${fmtShortDate(targetDate)})`,
      amount: investAmount,
      option: primary,
    });
  }

  // Si liquidMode === 'all', la recomendación principal es el tramo disponible
  const headlineOption = investAmount > 0 ? primary : mmOptionForLiquid;
  const totalGainNet = allocation.reduce((s, a) => s + a.option.gainNet, 0);
  const totalFinalNet = allocation.reduce((s, a) => s + a.option.finalNet, 0);

  // Aviso claro cuando la ganancia neta proyectada es muy chica (o negativa)
  const smallGainRatio = INVESTMENT_PARAMS.smallGainRatio ?? 0.002;
  let smallGain = false;
  if (headlineOption && total > 0) {
    if (totalGainNet <= 0) {
      smallGain = true;
      warnings.push(
        'La ganancia neta proyectada es nula o negativa: con estos datos y comisiones no te conviene inmovilizar la plata.'
      );
    } else if (totalGainNet < total * smallGainRatio) {
      smallGain = true;
      warnings.push(
        `La ganancia neta proyectada es muy chica (menos del ${(smallGainRatio * 100).toLocaleString('es-AR')}% del monto total): evaluá si vale la pena inmovilizar la plata o hacer el trámite.`
      );
    }
  }

  return {
    currency: cur,
    asOfDate: asOfIso,
    targetDate,
    horizonDays,
    liquidMode,
    totalAmount: total,
    liquidAmount,
    investAmount,
    allocation,
    primary: headlineOption,
    eligible,
    rejected,
    riskAlternatives,
    warnings,
    sources,
    inflationSummary,
    notWorthOpeningAccount,
    smallGain,
    totals: {
      gainNet: totalGainNet,
      finalNet: totalFinalNet,
      gainPerDay: horizonDays > 0 ? totalGainNet / horizonDays : 0,
      gainPerMonth: horizonDays > 0 ? (totalGainNet / horizonDays) * DAYS_PER_MONTH : 0,
      realFinal: calcReal(totalFinalNet, horizonDays),
    },
    disclaimer: 'Información orientativa y educativa, no constituye asesoramiento financiero.',
  };
}
