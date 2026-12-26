/* ==========================================================
   Pruebas de js/recommend.js con datos fijos de ejemplo
   Compatible con Node (node tests/recommend.test.mjs) y navegador.
   ========================================================== */

import { INVESTMENT_PARAMS } from '../js/config.js';
import { isCerTooShortForAnnualizedTir, recommendInvestments } from '../js/recommend.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function makeFixtureData({
  asOfDate = '2026-12-28',
  mmDate = '2026-12-23',
  letrasDate = '2026-12-26T02:24:52Z',
  letras = [],
  caucionesArs = [],
  caucDate = '2026-12-24T09:00:00Z',
  bestPf = { name: 'Banco Ejemplo', tna: 0.25, tnaNoClientes: 0.22, fecha: null },
  bonosCer = [],
  cerDate = '2026-12-26T02:25:13Z',
  inflation = { monthlyRate: 0.015, label: 'noviembre 2026', fecha: '2026-11-30', source: 'ArgentinaDatos (IPC mensual)' },
  holidays = [{ fecha: '2027-01-01', nombre: 'Año Nuevo' }],
} = {}) {
  return {
    asOfDate,
    holidays,
    alternatives: {
      bestMmArs: { base: 'Mediana Money Market', brand: 'Mediana 10 fondos', tna: 0.22, fecha: mmDate },
      bestMmUsd: { base: 'Money Market USD', brand: 'FCI USD', tna: 0.015, fecha: mmDate },
      bestPf,
      letras,
      bonosCer,
      caucionesArs,
      caucionesUsd: [],
      holidays,
      sources: {
        mm: { name: 'ArgentinaDatos · FCI Money Market', date: mmDate },
        pf: { name: 'ArgentinaDatos · Tasas Plazo Fijo (BCRA)', date: null, dateMissing: true },
        letras: { name: 'ArgentinaDatos · LECAPs y BONCAPs', date: letrasDate },
        bonosCer: { name: 'ArgentinaDatos · Bonos CER', date: cerDate },
        caucionesArs: { name: 'ArgentinaDatos · Cauciones ARS', date: caucDate },
        caucionesUsd: { name: 'ArgentinaDatos · Cauciones USD', date: caucDate },
      },
    },
    inflation,
    funds: [
      {
        base: 'Fondo Acciones Test',
        manager: 'Admin Test',
        currency: 'ARS',
        category: 'rentaVariable',
        rescue: 'T+2',
        estAnnual: 0.45,
        fecha: mmDate,
      },
    ],
  };
}

export function runTests() {
  const cases = [
    {
      name: '1. $1.500.000, todo disponible: solo money market',
      fn: () => {
        const fx = makeFixtureData();
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'all',
          horizonMode: 'days',
          horizonDays: 90,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        assert(r.liquidAmount === 1500000, 'liquidAmount debe ser 1500000');
        assert(r.investAmount === 0, 'investAmount debe ser 0');
        assert(r.allocation.length === 1, 'Solo debe haber 1 asignación');
        assert(r.allocation[0].option.kind === 'mm', 'La única asignación debe ser Money Market');
      },
    },
    {
      name: '2. $1.500.000, $500.000 disponibles, resto a 90 días: dos montos que suman $1.500.000',
      fn: () => {
        const fx = makeFixtureData({
          letras: [
            { ticker: 'S28F7', maturity: '2027-02-26', tna: 0.30, tea: 0.335, tem: 0.024 },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'partial',
          liquidAmount: 500000,
          horizonMode: 'days',
          horizonDays: 90,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        assert(r.allocation.length === 2, `Esperaba 2 asignaciones, obtuve ${r.allocation.length}`);
        const sum = r.allocation.reduce((s, a) => s + a.amount, 0);
        assert(sum === 1500000, `La suma debe ser 1500000, obtuve ${sum}`);
        assert(r.allocation[0].amount === 500000 && r.allocation[0].option.kind === 'mm', 'Primer tramo debe ser $500.000 en MM');
        assert(r.allocation[1].amount === 1000000, 'Segundo tramo debe ser $1.000.000');
      },
    },
    {
      name: '3. Plazo de 15 días: no aparece plazo fijo en elegibles',
      fn: () => {
        const fx = makeFixtureData();
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'none',
          horizonMode: 'days',
          horizonDays: 15,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        assert(!r.eligible.some((o) => o.kind === 'pf'), 'Plazo Fijo no debe ser elegible a 15 días');
        assert(r.rejected.some((o) => o.id === 'pf'), 'Plazo Fijo debe aparecer en rechazadas con motivo');
        assert(r.primary && r.primary.kind === 'mm', 'Money Market debe recomendarse si ninguna otra lo supera');
      },
    },
    {
      name: '4. LECAP que vence 1 día después del plazo: no se recomienda',
      fn: () => {
        // asOfDate 2026-12-28 + 30d = 2027-01-27. LECAP vence 2027-01-28 (1 día después).
        const fx = makeFixtureData({
          letras: [
            { ticker: 'LATE1', maturity: '2027-01-28', tna: 0.40, tea: 0.48, tem: 0.033 },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'none',
          horizonMode: 'days',
          horizonDays: 30,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        assert(!r.eligible.some((o) => o.kind === 'lecap'), 'LECAP tardía NO debe ser elegible');
        assert(r.rejected.some((o) => o.id === 'lecap' && o.name.includes('LATE1')), 'LECAP tardía debe figurar rechazada');
      },
    },
    {
      name: '5. Sin dato de inflación: no se muestra comparación contra inflación',
      fn: () => {
        const fx = makeFixtureData({ inflation: null });
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'none',
          horizonMode: 'days',
          horizonDays: 90,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        assert(r.inflationSummary === null, 'inflationSummary debe ser null');
        assert(r.totals.realFinal === null, 'realFinal debe ser null');
        assert(r.warnings.some((w) => /inflaci/i.test(w)), 'Debe avisar que no hay inflación');
      },
    },
    {
      name: '6. Asistente y comparador dan el mismo resultado con los mismos datos',
      fn: () => {
        const fx = makeFixtureData({
          letras: [
            { ticker: 'S28F7', maturity: '2027-02-26', tna: 0.31, tea: 0.34, tem: 0.025 },
          ],
          bonosCer: [
            { ticker: 'TZX27', maturity: '2027-03-31', tirReal: 0.08, volume: 1000000 },
          ],
        });
        const input = {
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'partial',
          liquidAmount: 300000,
          horizonMode: 'days',
          horizonDays: 90,
          alycFee: 0.0025,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        };
        const wizResult = recommendInvestments(input);
        const cmpResult = recommendInvestments(input);
        assert(JSON.stringify(wizResult) === JSON.stringify(cmpResult), 'Ambas llamadas deben ser 100% idénticas');
        assert(!wizResult.eligible.some((o) => o.kind === 'cer'), 'CER no debe entrar al ranking principal');
        assert(wizResult.riskAlternatives.some((o) => o.kind === 'cer'), 'CER debe ir en Alternativa con riesgo');
      },
    },
    {
      name: '7. Datos diarios > 5 días hábiles se excluyen; PF sin fecha se mantiene con aviso',
      fn: () => {
        const fx = makeFixtureData({
          asOfDate: '2026-12-28',
          letrasDate: '2026-12-15T12:00:00Z', // > 5 días hábiles
          letras: [
            { ticker: 'OLD1', maturity: '2027-01-15', tna: 0.40, tea: 0.48, tem: 0.033 },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1500000,
          liquidMode: 'none',
          horizonMode: 'days',
          horizonDays: 30,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        assert(!r.eligible.some((o) => o.kind === 'lecap'), 'LECAP vieja debe excluirse');
        assert(r.eligible.some((o) => o.kind === 'pf' && o.dateLabel === 'fecha no informada'), 'PF sin fecha debe mantenerse marcado');
        assert(r.warnings.some((w) => /fecha no informada/i.test(w)), 'Debe avisar sobre fecha no informada');
      },
    },
    {
      name: '8. Cálculo exacto de ganancia neta (Money Market y Plazo Fijo 30 días)',
      fn: () => {
        const fx = makeFixtureData({
          bestPf: { name: 'Banco Test', tna: 0.365, tnaNoClientes: 0.365, fecha: null },
        });
        const r = recommendInvestments({
          currency: 'ARS',
          totalAmount: 1000000,
          liquidMode: 'none',
          horizonMode: 'days',
          horizonDays: 30,
          asOfDate: fx.asOfDate,
          holidays: fx.holidays,
          data: fx,
        });
        const pf = r.eligible.find((o) => o.kind === 'pf');
        assert(pf, 'PF debe ser elegible a 30d');
        // 1.000.000 * (0.365 * 30 / 365) = 30.000 exactos
        assert(Math.abs(pf.gainNet - 30000) < 0.01, `PF gainNet esperado 30000, obtuve ${pf.gainNet}`);
        assert(pf.isFullyFixed === true && pf.estimatedDays === 0, 'PF a 30d debe ser totalmente tasa fija');
        assert(Math.abs(pf.gainPerDay - 1000) < 0.01, `gainPerDay esperado 1000, obtuve ${pf.gainPerDay}`);

        const mm = r.eligible.find((o) => o.kind === 'mm');
        const expectedMm = 1000000 * (Math.pow(1 + 0.22 / 365, 30) - 1);
        assert(Math.abs(mm.gainNet - expectedMm) < 0.01, `MM gainNet esperado ${expectedMm}, obtuve ${mm.gainNet}`);
      },
    },
    {
      name: '9. Comisiones ALyC se descuentan exactas de la ganancia neta',
      fn: () => {
        // asOfDate 2026-12-28 + 30d = 2027-01-27 (miércoles, hábil)
        const fx = makeFixtureData({
          letras: [
            { ticker: 'S27E7', maturity: '2027-01-27', tna: 0.30, tea: 0.365, tem: 0.026 },
          ],
        });
        const r0 = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, alycFee: 0, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const rFee = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, alycFee: 0.005, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const l0 = r0.eligible.find((o) => o.kind === 'lecap');
        const lF = rFee.eligible.find((o) => o.kind === 'lecap');
        assert(Math.abs(lF.feeTotal - 5000) < 0.01, `Comisión esperada 5000, obtuve ${lF.feeTotal}`);
        assert(Math.abs((l0.gainNet - lF.gainNet) - 5000) < 0.01, 'Diferencia neta debe ser exactamente la comisión');
      },
    },
    {
      name: '10. LECAP que vence JUSTO en la fecha objetivo es elegible y 100% tasa fija',
      fn: () => {
        // asOfDate 2026-12-28 + 30d = 2027-01-27 (miércoles, hábil)
        const fx = makeFixtureData({
          letras: [
            { ticker: 'EXACT', maturity: '2027-01-27', tna: 0.35, tea: 0.40, tem: 0.028 },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1500000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, alycFee: 0.0025, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const l = r.eligible.find((o) => o.kind === 'lecap');
        assert(l && l.ticker === 'EXACT', 'LECAP que vence justo en targetDate debe ser elegible');
        assert(l.isFullyFixed === true && l.estimatedDays === 0, 'Debe ser 100% tasa fija sin días estimados');
        assert(l.fixedDays === 30, `fixedDays esperado 30, obtuve ${l.fixedDays}`);
      },
    },
    {
      name: '11. Caución separa tramo tasa fija vs estimación por renovación y cobra comisión proporcional',
      fn: () => {
        // asOfDate 2026-12-29 + 90d = 2027-03-29 (lunes, hábil) -> entran 3 renovaciones enteras (90d)
        const fx = makeFixtureData({
          asOfDate: '2026-12-29',
          caucionesArs: [
            { plazo: 30, tna: 0.28, monto: 20000000, fechaVencimiento: '2027-01-27' },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 90, alycFee: 0.0025, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const c = r.eligible.find((o) => o.kind === 'caucion');
        assert(c, 'Caución 30d debe ser elegible para plazo 90d');
        assert(c.fixedDays === 30 && c.estimatedDays === 60, `Esperaba fixed=30/est=60, obtuve ${c.fixedDays}/${c.estimatedDays}`);
        assert(c.isFullyFixed === false, 'Con renovaciones no debe marcarse como 100% fija');
        // 0.25% * (90/30) = 0.75% = 7.500
        assert(Math.abs(c.feeTotal - 7500) < 0.01, `Comisión proporcional esperada 7500, obtuve ${c.feeTotal}`);
      },
    },
    {
      name: '12. Feriados: LECAP que vence en feriado y se acredita después de targetDate se excluye',
      fn: () => {
        // targetDate = 2027-01-01 (feriado Año Nuevo, viernes). Vence 2027-01-01 -> cobra lunes 2027-01-04 (> targetDate).
        const fx = makeFixtureData({
          asOfDate: '2026-12-28',
          holidays: [{ fecha: '2027-01-01', nombre: 'Año Nuevo' }],
          letras: [
            { ticker: 'HOL1', maturity: '2027-01-01', tna: 0.40, tea: 0.48, tem: 0.033 },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1500000, liquidMode: 'none', horizonMode: 'date',
          targetDate: '2027-01-01', asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(!r.eligible.some((o) => o.kind === 'lecap'), 'LECAP acreditada después del feriado debe excluirse');
        assert(r.rejected.some((o) => o.id === 'lecap' && o.name.includes('HOL1')), 'Debe figurar en rechazadas');
      },
    },
    {
      name: '13. Mínimos confirmados: con mínimo $1.000 excluye PF para $500; con "consultar" no excluye',
      fn: () => {
        const fx = makeFixtureData();
        const pfMinEntry = INVESTMENT_PARAMS.minAmounts.ARS.pf;
        const prev = pfMinEntry.value;
        try {
          pfMinEntry.value = 1000;
          const r = recommendInvestments({
            currency: 'ARS', totalAmount: 500, liquidMode: 'none', horizonMode: 'days',
            horizonDays: 30, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
          });
          assert(!r.eligible.some((o) => o.kind === 'pf'), 'PF no debe ser elegible con $500 cuando hay mínimo confirmado de $1.000');
          assert(r.rejected.some((o) => o.id === 'pf' && /mínimo/i.test(o.reason)), 'Debe explicar el motivo del mínimo');
        } finally {
          pfMinEntry.value = prev;
        }
        // Con "consultar" (value: null) NO excluye
        const rConsult = recommendInvestments({
          currency: 'ARS', totalAmount: 500, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const pfConsult = rConsult.eligible.find((o) => o.kind === 'pf');
        assert(pfConsult && pfConsult.minAmount === null && pfConsult.minAmountDisplay === 'consultar', 'Con mínimo en "consultar" no debe excluir PF');
      },
    },
    {
      name: '14. Umbral del trámite: si mejora < 0,5%, recomienda MM y deja la ALyC como alternativa con diferencia',
      fn: () => {
        // MM TNA 22%, LECAP TNA 23% a 30d con comisión 0%: mejora < 0.5%
        const fx = makeFixtureData({
          letras: [
            { ticker: 'LOWX', maturity: '2027-01-27', tna: 0.23, tea: 0.256, tem: 0.019 },
          ],
          bestPf: { name: 'Banco Bajo', tna: 0.15, tnaNoClientes: 0.15, fecha: null },
        });
        const rLow = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, alycFee: 0, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(rLow.notWorthOpeningAccount === true, 'Debe marcar notWorthOpeningAccount cuando mejora < 0.5%');
        assert(rLow.primary.kind === 'mm', `Debe recomendar Money Market como principal, obtuve ${rLow.primary.kind}`);
        assert(rLow.rejected.some((o) => o.id === 'lecap' && o.isAlternative === true && /\+\$/.test(o.reason)), 'LECAP debe aparecer como alternativa con la diferencia en plata');
        assert(rLow.warnings.some((w) => /Money Market|ALyC/i.test(w)), 'Debe emitir aviso de trámite');
      },
    },
    {
      name: '15. Dólares: usa Money Market USD, caución USD y marca inflación EE.UU. como supuesto',
      fn: () => {
        const fx = makeFixtureData();
        fx.alternatives.caucionesUsd = [
          { plazo: 30, tna: 0.04, monto: 100000, fechaVencimiento: '2027-01-27' },
        ];
        const r = recommendInvestments({
          currency: 'USD', totalAmount: 1000, liquidMode: 'partial', liquidAmount: 300,
          horizonMode: 'days', horizonDays: 90, alycFee: 0.0025,
          asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(r.currency === 'USD', 'Moneda debe ser USD');
        assert(r.inflationSummary && r.inflationSummary.isAssumption === true, 'Inflación EE.UU. debe marcarse como supuesto');
        assert(r.allocation.length === 2, 'Debe dividir en disponible + plazo');
        assert(r.allocation[0].amount + r.allocation[1].amount === 1000, 'La suma debe ser US$ 1.000');
        assert(r.primary.kind === 'mm', 'Con comisión 0,25%/30d (0,75% en 90d), MM USD debe ganar a caución 4% TNA');
      },
    },
    {
      name: '16. Caución: solo renovaciones enteras y sobrante a money market',
      fn: () => {
        // asOfDate 2026-12-28 + 50d = 2027-02-16. Caución 30d vence 2027-01-27 (miércoles).
        // 1 tramo entero (30d) + 20d sobrantes en MM (TNA 22%).
        const fx = makeFixtureData({
          caucionesArs: [
            { plazo: 30, tna: 0.28, monto: 20000000, fechaVencimiento: '2027-01-27' },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 50, alycFee: 0.0025, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const c = r.eligible.find((o) => o.kind === 'caucion');
        assert(c, 'Caución 30d debe ser elegible para plazo 50d');
        assert(c.rolls === 1, `Esperaba 1 renovación entera, obtuve ${c.rolls}`);
        assert(c.placedDays === 30, `placedDays esperado 30, obtuve ${c.placedDays}`);
        assert(c.remMmDays === 20, `remMmDays esperado 20, obtuve ${c.remMmDays}`);
        assert(c.fixedDays === 30 && c.estimatedDays === 20, `Esperaba fixed=30/est=20, obtuve ${c.fixedDays}/${c.estimatedDays}`);
        assert(c.isFullyFixed === false, 'Con sobrante en MM no debe marcarse como 100% fija');
        const expectedGross = 1000000 * (1 + (0.28 * 30) / 365) * Math.pow(1 + 0.22 / 365, 20);
        const expectedFee = 1000000 * 0.0025 * (30 / 30);
        assert(Math.abs(c.finalNet - (expectedGross - expectedFee)) < 0.01, `finalNet inesperado: ${c.finalNet}`);
      },
    },
    {
      name: '17. Plazo fijo: mínimo 30 días y el sobrante va a money market',
      fn: () => {
        // asOfDate 2026-12-28 + 45d = 2027-02-11. PF 30d cobra 2027-01-27 + 15d en MM.
        const fx = makeFixtureData({
          bestPf: { name: 'Banco Test', tna: 0.365, tnaNoClientes: 0.365, fecha: null },
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 45, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const pf = r.eligible.find((o) => o.kind === 'pf');
        assert(pf, 'PF debe ser elegible a 45d');
        assert(pf.tranches === 1, `Esperaba 1 tramo de 30d, obtuve ${pf.tranches}`);
        assert(pf.placedDays === 30 && pf.remMmDays === 15, `Esperaba placed=30/rem=15, obtuve ${pf.placedDays}/${pf.remMmDays}`);
        assert(pf.isFullyFixed === false && pf.estimatedDays === 15, 'Con sobrante en MM no debe ser 100% fijo');
        const expectedFinal = 1030000 * Math.pow(1 + 0.22 / 365, 15);
        assert(Math.abs(pf.finalNet - expectedFinal) < 0.01, `PF finalNet esperado ${expectedFinal}, obtuve ${pf.finalNet}`);
      },
    },
    {
      name: '18. Plazo fijo: 26/03/27 (Viernes Santo) se corre al lunes y queda excluido',
      fn: () => {
        // 2027-02-24 + 30d = 2027-03-26 (Viernes Santo) -> acredita 2027-03-29 (lunes) > targetDate
        const fx = makeFixtureData({
          asOfDate: '2027-02-24',
          mmDate: '2027-02-24',
          holidays: [{ fecha: '2027-03-26', nombre: 'Viernes Santo' }],
          bestPf: { name: 'Banco Test', tna: 0.30, tnaNoClientes: 0.28, fecha: null },
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'date',
          targetDate: '2027-03-26', asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(!r.eligible.some((o) => o.kind === 'pf'), 'PF que cae en Viernes Santo 26/03/27 debe excluirse');
        const rej = r.rejected.find((o) => o.id === 'pf');
        assert(rej && /29\/03\/27/.test(rej.reason), `Debe explicar que se acredita el 29/03/27, motivo: ${rej?.reason}`);
      },
    },
    {
      name: '19. Fecha pasada o inválida: avisa y NO calcula con 90 días',
      fn: () => {
        const fx = makeFixtureData({ asOfDate: '2026-12-28' });
        const rPast = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'date',
          targetDate: '2026-12-20', asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(rPast.invalidHorizon === true, 'Fecha pasada debe marcar invalidHorizon=true');
        assert(rPast.horizonDays === null && rPast.targetDate === null, 'No debe usar 90 días para fecha pasada');
        assert(rPast.allocation.length === 0, 'No debe devolver asignaciones para fecha pasada');
        assert(rPast.warnings.length > 0, 'Debe incluir aviso claro');

        const rBad = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'date',
          targetDate: 'fecha-invalida', asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(rBad.invalidHorizon === true && rBad.horizonDays === null, 'Fecha inválida debe marcar invalidHorizon=true');
      },
    },
    {
      name: '20. LECAP: interés fijo hasta el vencimiento, no hasta el cobro',
      fn: () => {
        // asOfDate 2026-12-28. Vence sábado 2027-01-09 (12d), cobra lunes 2027-01-11 (14d).
        // targetDate 2027-01-12 -> 1 día sobrante en MM desde el cobro.
        const fx = makeFixtureData({
          asOfDate: '2026-12-28',
          letras: [
            { ticker: 'WKND1', maturity: '2027-01-09', tna: 0.30, tea: 0.365, tem: 0.026 },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'date',
          targetDate: '2027-01-12', alycFee: 0, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const l = r.eligible.find((o) => o.kind === 'lecap');
        assert(l, 'LECAP que cobra el lunes 11/01 debe ser elegible para targetDate 12/01');
        assert(l.fixedDays === 12, `Interés fijo debe calcularse por 12d hasta vencimiento, obtuve ${l.fixedDays}`);
        assert(l.estimatedDays === 1, `Días sobrantes desde el cobro deben ser 1, obtuve ${l.estimatedDays}`);
        const expectedFixedGain = 1000000 * (Math.pow(1 + 0.365, 12 / 365) - 1);
        assert(Math.abs(l.fixedGain - expectedFixedGain) < 0.01, `fixedGain esperado ${expectedFixedGain}, obtuve ${l.fixedGain}`);
      },
    },
    {
      name: '21. CER: corte por días al vencimiento excluye títulos cortos (ej. X29E7 con 34d) y acepta >= 60d',
      fn: () => {
        assert(isCerTooShortForAnnualizedTir(34) === true, 'X29E7 (34d) debe excluirse por rezago CER (< 60d)');
        assert(isCerTooShortForAnnualizedTir(59) === true, '59 días debe excluirse (< 60d)');
        assert(isCerTooShortForAnnualizedTir(60) === false, '60 días debe aceptarse');
        assert(isCerTooShortForAnnualizedTir(95) === false, 'TZXM7 (95d) debe aceptarse');
      },
    },
    {
      name: '22. Ganancia muy chica: avisa claro cuando la ganancia neta es < 0,2% del monto',
      fn: () => {
        // USD MM 1% TNA a 30d: 1000 * ((1 + 0.01/365)^30 - 1) ≈ 0.82 USD (< 0.2% de 1000 = 2 USD)
        const fx = makeFixtureData();
        fx.alternatives.bestMmUsd = { base: 'MM USD', brand: 'FCI USD', tna: 0.01, fecha: '2026-12-23' };
        const r = recommendInvestments({
          currency: 'USD', totalAmount: 1000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(r.smallGain === true, 'Debe marcar smallGain=true cuando la ganancia es < 0,2%');
        assert(r.warnings.some((w) => /muy chica/i.test(w)), 'Debe emitir aviso claro de ganancia muy chica');
      },
    },
    {
      name: '23. Mismo instrumento en ambos tramos: el motor devuelve los 2 tramos que suman el total',
      fn: () => {
        // Plazo 15d -> PF excluido, sin LECAP ni caución -> ambos tramos van a Money Market
        const fx = makeFixtureData();
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1500000, liquidMode: 'partial', liquidAmount: 500000,
          horizonMode: 'days', horizonDays: 15, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(r.allocation.length === 2, `El motor debe seguir devolviendo 2 tramos, obtuve ${r.allocation.length}`);
        assert(r.allocation[0].option.kind === 'mm' && r.allocation[1].option.kind === 'mm', 'Ambos tramos deben ser MM');
        const sum = r.allocation.reduce((s, a) => s + a.amount, 0);
        assert(sum === 1500000, `La suma debe ser 1500000, obtuve ${sum}`);
      },
    },
    {
      name: '24. Caución: si el 3er tramo cae domingo (28/03/27), hace 2 renovaciones y cobra 5000',
      fn: () => {
        const fx = makeFixtureData({
          asOfDate: '2026-12-28',
          caucionesArs: [
            { plazo: 30, tna: 0.28, monto: 20000000, fechaVencimiento: '2027-01-27' },
          ],
        });
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1000000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 90, alycFee: 0.0025, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const c = r.eligible.find((o) => o.kind === 'caucion');
        assert(c, 'Caución 30d debe ser elegible');
        assert(c.rolls === 2 && c.placedDays === 60 && c.remMmDays === 30, `Esperaba 2 rolls/60d/30d MM, obtuve ${c.rolls}/${c.placedDays}/${c.remMmDays}`);
        assert(Math.abs(c.feeTotal - 5000) < 0.01, `Comisión esperada 5000, obtuve ${c.feeTotal}`);
      },
    },
    {
      name: '25. Plazo fijo 90d hasta 26/03/27 (Viernes Santo) con feriados reales: solo 2 tramos + 30d MM',
      fn: () => {
        const liveHolidays2027 = [
          { fecha: '2027-01-01', tipo: 'inamovible', nombre: 'Año nuevo' },
          { fecha: '2027-02-08', tipo: 'inamovible', nombre: 'Carnaval' },
          { fecha: '2027-02-09', tipo: 'inamovible', nombre: 'Carnaval' },
          { fecha: '2027-03-24', tipo: 'inamovible', nombre: 'Día de la Memoria' },
          { fecha: '2027-03-26', tipo: 'inamovible', nombre: 'Viernes Santo' },
        ];
        const fx = makeFixtureData({
          asOfDate: '2026-12-26',
          mmDate: '2026-12-23',
          holidays: liveHolidays2027,
          bestPf: { name: 'BANCO DE COMERCIO S.A.', tna: 0.2425, tnaNoClientes: 0.2425, fecha: null },
        });
        fx.alternatives.bestMmArs.tna = 0.1959;
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 1500000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 90, asOfDate: fx.asOfDate, holidays: liveHolidays2027, data: fx,
        });
        const pf = r.eligible.find((o) => o.kind === 'pf');
        assert(pf, 'PF debe ser elegible');
        assert(pf.tranches === 2, `Esperaba 2 tramos de PF (el 3ro cae Viernes Santo), obtuve ${pf.tranches}`);
        assert(pf.placedDays === 60 && pf.remMmDays === 30, `Esperaba 60d PF + 30d MM, obtuve ${pf.placedDays}/${pf.remMmDays}`);
        assert(/no clientes/i.test(pf.why), `Debe aclarar si admite no clientes, obtuve: ${pf.why}`);
      },
    },
    {
      name: '26. Comisión anual prorrateada en USD: caución USD 30d (1,5% TNA) rinde más que MM USD, pero si < 0,5% MM queda principal y caución como alternativa',
      fn: () => {
        const fx = makeFixtureData({
          asOfDate: '2026-12-26',
          mmDate: '2026-12-23',
          holidays: [{ fecha: '2027-03-26', nombre: 'Viernes Santo' }],
        });
        fx.alternatives.bestMmUsd = { base: 'Fima Premium Dólares', brand: 'Galicia', tna: 0.005, fecha: '2026-12-23' };
        fx.alternatives.caucionesUsd = [
          { plazo: 30, tna: 0.015, monto: 3058755, fechaVencimiento: '2027-01-27' },
        ];
        const r = recommendInvestments({
          currency: 'USD', totalAmount: 1000, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 90, caucionFeeAnnual: 0.005, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        const c = r.eligible.find((o) => o.kind === 'caucion-usd');
        assert(c, 'Caución USD debe ser elegible');
        const expectedFee = 1000 * 0.005 * (60 / 365);
        assert(Math.abs(c.feeTotal - expectedFee) < 0.01, `Comisión anual prorrateada esperada ${expectedFee}, obtuve ${c.feeTotal}`);
        assert(c.gainNet > r.eligible.find((o) => o.kind === 'mm').gainNet, 'Caución USD debe rendir más que MM USD con 0,5% anual prorrateado');
        assert(r.notWorthOpeningAccount === true, 'Como mejora < 0,5%, debe marcar notWorthOpeningAccount');
        assert(r.primary.kind === 'mm', `MM USD debe quedar como principal, obtuve ${r.primary.kind}`);
        assert(r.rejected.some((o) => o.id === 'caucion-usd' && o.isAlternative === true && /\+US\$/.test(o.reason)), 'Caución USD debe figurar como alternativa con diferencia en USD');
      },
    },
  ];

  const results = [];
  for (const c of cases) {
    try {
      c.fn();
      results.push({ name: c.name, ok: true });
    } catch (err) {
      results.push({ name: c.name, ok: false, error: err.message });
    }
  }
  return results;
}

// Ejecución directa en Node
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('recommend.test.mjs')) {
  const results = runTests();
  let failed = 0;
  for (const r of results) {
    if (r.ok) console.log(`PASS: ${r.name}`);
    else {
      failed++;
      console.error(`FAIL: ${r.name} — ${r.error}`);
    }
  }
  console.log(`\n${results.length - failed}/${results.length} pruebas pasaron.`);
  if (failed > 0) process.exit(1);
}
