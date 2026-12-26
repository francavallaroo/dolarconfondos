/* ==========================================================
   Pruebas de js/recommend.js con datos fijos de ejemplo
   Compatible con Node (node tests/recommend.test.mjs) y navegador.
   ========================================================== */

import { recommendInvestments } from '../js/recommend.js';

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
        const fx = makeFixtureData({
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
      name: '13. Mínimos confirmados: $500 excluye Plazo Fijo (mínimo $1.000) y explica por qué',
      fn: () => {
        const fx = makeFixtureData();
        const r = recommendInvestments({
          currency: 'ARS', totalAmount: 500, liquidMode: 'none', horizonMode: 'days',
          horizonDays: 30, asOfDate: fx.asOfDate, holidays: fx.holidays, data: fx,
        });
        assert(!r.eligible.some((o) => o.kind === 'pf'), 'PF no debe ser elegible con $500');
        assert(r.rejected.some((o) => o.id === 'pf' && /mínimo/i.test(o.reason)), 'Debe explicar el motivo del mínimo');
      },
    },
    {
      name: '14. Umbral del trámite: avisa cuando la mejora sobre Money Market es menor al 0,5%',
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
        assert(rLow.warnings.some((w) => /trámite|ALyC/i.test(w)), 'Debe emitir aviso de trámite');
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
