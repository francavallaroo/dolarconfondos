/* ==========================================================
   Gráficos dinámicos con Chart.js (adaptativos claro/oscuro)
   ========================================================== */

import { ars } from './config.js';

const instances = {};

function formatYAxisTick(val, minVal, maxVal) {
  const span = Math.max(Math.abs(maxVal - minVal), 1);
  if (Math.abs(val) >= 1e6) {
    const decimals = span < 5e4 ? 3 : span < 2e5 ? 2 : 1;
    return '$' + (val / 1e6).toLocaleString('es-AR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }) + 'M';
  }
  if (Math.abs(val) >= 1e3) {
    return '$' + Math.round(val / 1e3).toLocaleString('es-AR') + 'k';
  }
  return '$' + Math.round(val).toLocaleString('es-AR');
}

function getPalette() {
  const dark = document.documentElement.classList.contains('dark');
  return {
    text: dark ? '#CBD5E1' : '#334155',
    muted: dark ? '#94A3B8' : '#64748B',
    grid: dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
    tooltipBg: dark ? '#0F172A' : '#0F172A',
    em: dark ? '#34D399' : '#059669',
    emFill: dark ? 'rgba(52, 211, 153, 0.14)' : 'rgba(5, 150, 105, 0.12)',
    sky: dark ? '#38BDF8' : '#0284C7',
    skyFill: dark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.10)',
    slate: dark ? '#64748B' : '#94A3B8',
  };
}

function destroyChart(key) {
  if (instances[key]) {
    instances[key].destroy();
    instances[key] = null;
  }
}

export function renderPesosChart(canvasId, { amount, mmName, mmTna, pfName, pfTna }) {
  const el = document.getElementById(canvasId);
  if (!el || typeof Chart === 'undefined') return;
  destroyChart('pesos');

  const p = getPalette();
  const days = 30;
  const labels = [];
  const mmData = [];
  const pfData = [];
  const cashData = [];

  for (let d = 0; d <= days; d += 2) {
    labels.push(d === 0 ? 'Hoy' : `Día ${d}`);
    mmData.push(Math.round(amount * Math.pow(1 + mmTna / 365, d)));
    pfData.push(Math.round(amount * (1 + (pfTna * d) / 365)));
    cashData.push(Math.round(amount));
  }

  instances.pesos = new Chart(el, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: mmName,
          data: mmData,
          borderColor: p.em,
          backgroundColor: p.emFill,
          fill: true,
          tension: 0.3,
          borderWidth: 2.5,
          pointRadius: 2.5,
          pointHoverRadius: 5,
        },
        {
          label: `Plazo fijo (${pfName})`,
          data: pfData,
          borderColor: p.sky,
          backgroundColor: 'transparent',
          tension: 0.15,
          borderWidth: 2.2,
          borderDash: [6, 4],
          pointRadius: 2,
          pointHoverRadius: 5,
        },
        {
          label: 'Sin interés',
          data: cashData,
          borderColor: p.slate,
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderDash: [3, 4],
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: p.text,
            usePointStyle: true,
            boxWidth: 8,
            padding: 16,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 12, weight: '600' },
          },
        },
        tooltip: {
          backgroundColor: p.tooltipBg,
          padding: 12,
          cornerRadius: 10,
          titleFont: { family: '"Plus Jakarta Sans", sans-serif', weight: '700' },
          bodyFont: { family: '"Plus Jakarta Sans", sans-serif' },
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${ars(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: p.muted,
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 7,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 },
          },
        },
        y: {
          grid: { color: p.grid },
          ticks: {
            color: p.muted,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 },
            callback: function (val) {
              return formatYAxisTick(val, this.min, this.max);
            },
          },
        },
      },
    },
  });
}

export function renderSimChart(canvasId, { amount, horizon, mmName, mmTna, pfName, pfTna }) {
  const el = document.getElementById(canvasId);
  if (!el || typeof Chart === 'undefined') return;
  destroyChart('sim');

  const p = getPalette();
  const steps = horizon <= 30 ? 10 : horizon <= 90 ? 12 : 12;
  const labels = [];
  const mmData = [];
  const pfData = [];
  const baseData = [];

  for (let i = 0; i <= steps; i++) {
    const d = Math.round((horizon * i) / steps);
    labels.push(d === 0 ? 'Hoy' : `${d}d`);
    mmData.push(Math.round(amount * Math.pow(1 + mmTna / 365, d)));
    // Plazo fijo con renovación mensual compuesta cada 30 días
    const fullMonths = Math.floor(d / 30);
    const remDays = d % 30;
    const pfVal =
      amount *
      Math.pow(1 + (pfTna * 30) / 365, fullMonths) *
      (1 + (pfTna * remDays) / 365);
    pfData.push(Math.round(pfVal));
    baseData.push(Math.round(amount));
  }

  instances.sim = new Chart(el, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: `Money Market (${mmName})`,
          data: mmData,
          borderColor: p.em,
          backgroundColor: p.emFill,
          fill: true,
          tension: 0.3,
          borderWidth: 2.5,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
        {
          label: `Plazo fijo renovado (${pfName})`,
          data: pfData,
          borderColor: p.sky,
          backgroundColor: p.skyFill,
          fill: false,
          tension: 0.25,
          borderWidth: 2.2,
          borderDash: [6, 4],
          pointRadius: 2.5,
          pointHoverRadius: 5,
        },
        {
          label: 'Capital inicial',
          data: baseData,
          borderColor: p.slate,
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderDash: [3, 4],
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: p.text,
            usePointStyle: true,
            boxWidth: 8,
            padding: 16,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 12, weight: '600' },
          },
        },
        tooltip: {
          backgroundColor: p.tooltipBg,
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${ars(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: p.muted,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 },
          },
        },
        y: {
          grid: { color: p.grid },
          ticks: {
            color: p.muted,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 },
            callback: function (val) {
              return formatYAxisTick(val, this.min, this.max);
            },
          },
        },
      },
    },
  });
}

export function renderInvestmentSimChart(
  canvasId,
  { amount, horizon, currency, fundName, fundAnnualRate, monthlyInflation, isTna = false }
) {
  const el = document.getElementById(canvasId);
  if (!el || typeof Chart === 'undefined') return;
  destroyChart('inv');

  const p = getPalette();
  const isUsd = currency === 'USD';
  const fmtVal = (v) =>
    isUsd
      ? 'US$ ' + Math.round(v).toLocaleString('es-AR')
      : ars(v);

  const steps = horizon <= 30 ? 10 : 12;
  const labels = [];
  const fundData = [];
  const idleNominalData = [];
  const idleRealData = [];

  for (let i = 0; i <= steps; i++) {
    const d = Math.round((horizon * i) / steps);
    labels.push(d === 0 ? 'Hoy' : `${d}d`);
    const years = d / 365;
    const months = d / (365 / 12);
    const projected = isTna
      ? amount * Math.pow(1 + Math.max(fundAnnualRate, -0.95) / 365, d)
      : amount * Math.pow(1 + Math.max(fundAnnualRate, -0.95), years);
    fundData.push(Math.round(projected));
    idleNominalData.push(Math.round(amount));
    if (monthlyInflation > 0) {
      idleRealData.push(
        Math.round(amount / Math.pow(1 + monthlyInflation, months))
      );
    }
  }

  const datasets = [
    {
      label: fundName,
      data: fundData,
      borderColor: p.em,
      backgroundColor: p.emFill,
      fill: true,
      tension: 0.3,
      borderWidth: 2.5,
      pointRadius: 3,
      pointHoverRadius: 5,
    },
    {
      label: isUsd ? 'Dólares quietos (sin rendir)' : 'Plata quieta (nominal)',
      data: idleNominalData,
      borderColor: p.slate,
      backgroundColor: 'transparent',
      borderWidth: 1.8,
      borderDash: [5, 4],
      pointRadius: 0,
    },
  ];

  if (idleRealData.length) {
    datasets.push({
      label: isUsd
        ? 'Poder de compra real (inflación EE.UU. est.)'
        : 'Poder de compra real (sin invertir)',
      data: idleRealData,
      borderColor: '#F59E0B',
      backgroundColor: 'rgba(245, 158, 11, 0.08)',
      fill: true,
      tension: 0.25,
      borderWidth: 2.2,
      borderDash: [6, 3],
      pointRadius: 2,
      pointHoverRadius: 5,
    });
  }

  instances.inv = new Chart(el, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: p.text,
            usePointStyle: true,
            boxWidth: 8,
            padding: 14,
            font: {
              family: '"Plus Jakarta Sans", sans-serif',
              size: 12,
              weight: '600',
            },
          },
        },
        tooltip: {
          backgroundColor: p.tooltipBg,
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${fmtVal(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: p.muted,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 },
          },
        },
        y: {
          grid: { color: p.grid },
          ticks: {
            color: p.muted,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 },
            callback: function (val) {
              const prefix = isUsd ? 'US$ ' : '$';
              const span = Math.max(Math.abs(this.max - this.min), 1);
              if (Math.abs(val) >= 1e6) {
                const dec = span < 5e4 ? 3 : span < 2e5 ? 2 : 1;
                return (
                  prefix +
                  (val / 1e6).toLocaleString('es-AR', {
                    minimumFractionDigits: dec,
                    maximumFractionDigits: dec,
                  }) +
                  'M'
                );
              }
              if (Math.abs(val) >= 1e3 && !isUsd) {
                return prefix + Math.round(val / 1e3).toLocaleString('es-AR') + 'k';
              }
              return prefix + Math.round(val).toLocaleString('es-AR');
            },
          },
        },
      },
    },
  });
}

export function destroyAllCharts() {
  Object.keys(instances).forEach(destroyChart);
}

export function resizeAllCharts() {
  Object.values(instances).forEach((chart) => {
    if (chart) chart.resize();
  });
}
