/* ==========================================================
   Asistente guiado interactivo ("¿Qué hago con mi plata?")
   Un paso a la vez para Dólar e Inversiones
   ========================================================== */

import { $, INVESTMENT_PARAMS, arNow, ars, esc, pct2, usd } from './config.js';
import { recommendInvestments } from './recommend.js';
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
   RENDER WIZARD: INVERSIONES (3 preguntas · motor único)
   ========================================================== */
function fmtMinAmount(opt, currency) {
  if (opt.minAmount == null) return 'consultar';
  return fmtMoney(opt.minAmount, currency);
}

export function renderInvWizard(
  state,
  {
    onSetCurrency,
    onSetAmount,
    onSetLiquidMode,
    onSetLiquidAmount,
    onSetHorizon,
    onSetChoice,
  }
) {
  const el = $('inv-wizard');
  if (!el) return;

  const {
    currency,
    amountArs,
    amountUsd,
    liquidMode = 'none',
    liquidAmountArs = 500000,
    liquidAmountUsd = 200,
    horizonMode = 'days',
    horizon = 90,
    targetDate = '',
    alycFee,
    alternatives,
    inflation,
    funds,
  } = state.inv;

  const isUsd = currency === 'USD';
  const totalAmount = isUsd ? amountUsd : amountArs;
  const liquidAmount = isUsd ? liquidAmountUsd : liquidAmountArs;
  const wiz = state.inv.wizard || { hasAccount: null, pickedId: null };
  const asOfDate = arNow().date;
  const caucionFeeAnnual = INVESTMENT_PARAMS.defaultCaucionFeeAnnual?.[currency] ?? null;

  const rec = alternatives
    ? recommendInvestments({
        currency,
        totalAmount,
        liquidMode,
        liquidAmount,
        horizonMode,
        horizonDays: horizon,
        targetDate,
        alycFee,
        caucionFeeAnnual,
        asOfDate,
        holidays: alternatives.holidays || state.dollar?.holidays || [],
        data: { alternatives, inflation, funds },
      })
    : null;

  let resultHtml = '';
  if (!alternatives) {
    resultHtml = `<div class="sk h-32 mt-5"></div>`;
  } else if (!(totalAmount > 0)) {
    resultHtml = `<p class="text-sm text-mute mt-4">Ingresá un monto mayor a 0 para ver tu recomendación.</p>`;
  } else if (rec) {
    const primary = rec.primary;
    const isHave = wiz.hasAccount === 'yes';
    const isDontHave = wiz.hasAccount === 'no';

    const warningsHtml = rec.warnings.length
      ? `<div class="mt-4 space-y-1.5">${rec.warnings
          .map(
            (w) =>
              `<div class="alert-amber rounded-xl px-3.5 py-2 text-xs leading-relaxed">⚠ ${esc(w)}</div>`
          )
          .join('')}</div>`
      : '';

    if (rec.invalidHorizon) {
      resultHtml = `
        ${warningsHtml}
        <div class="mt-4 card-subtle p-4 text-sm text-ink-2">
          Elegí una fecha futura válida para ver tu recomendación. No calculamos con ningún plazo por defecto.
        </div>`;
    } else {
      // Solo en la pantalla: si los dos tramos van al mismo instrumento, mostrar una sola tarjeta
      const sameInstrument =
        rec.allocation.length === 2 &&
        rec.allocation[0].option.kind === rec.allocation[1].option.kind;
      const displayCards = sameInstrument
        ? [
            {
              label: 'Todo en el mismo lugar',
              amount: rec.allocation[0].amount + rec.allocation[1].amount,
              subNote: `Incluye ${fmtMoney(rec.allocation[0].amount, currency)} siempre disponible y ${fmtMoney(rec.allocation[1].amount, currency)} para ${rec.horizonDays} días (hasta ${fmtShortDate(rec.targetDate)}).`,
              option: rec.allocation[1].option,
            },
          ]
        : rec.allocation.map((a) => ({ ...a, subNote: null }));

      const allocationHtml = displayCards.length
        ? `<div class="grid grid-cols-1 sm:grid-cols-${displayCards.length > 1 ? '2' : '1'} gap-3 mt-3">
            ${displayCards
              .map(
                (a) => `<div class="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-line">
                  <div class="text-[11px] font-bold uppercase tracking-wide text-mute">${esc(a.label)}</div>
                  <div class="text-xl font-extrabold num text-ink mt-0.5">${fmtMoney(a.amount, currency)}</div>
                  <div class="text-sm font-bold text-em mt-0.5">${esc(a.option.name)}</div>
                  ${a.subNote ? `<div class="text-xs text-ink-2 mt-0.5">${esc(a.subNote)}</div>` : ''}
                  <div class="text-xs text-mute num mt-0.5">${esc(a.option.rateText)} · ${esc(a.option.liq)} · Mín.: ${esc(fmtMinAmount(a.option, currency))}</div>
                  <div class="text-[11px] text-ink-2 mt-1">${esc(a.option.rateBasis)}</div>
                </div>`
              )
              .join('')}
          </div>`
        : `<p class="text-sm text-ink-2 mt-2">No hay instrumentos elegibles con los datos y el plazo actuales.</p>`;

      const infHtml = rec.inflationSummary
        ? (() => {
            const rf = rec.totals.realFinal;
            const beats = rf != null && rf >= rec.totalAmount;
            const labelText = rec.inflationSummary.isAssumption
              ? rec.inflationSummary.label
              : `inflación de ${rec.inflationSummary.label} (${pct2(rec.inflationSummary.monthlyRate)} mensual)`;
            return rf != null
              ? `<div class="mt-3 px-3 py-2 rounded-xl text-xs font-medium ${
                  beats ? 'bg-[var(--bg-elevated)] border border-line text-ink' : 'alert-amber'
                }">
                  En plata de hoy equivale a <b class="num">${fmtMoney(rf, currency)}</b>:
                  <b>${beats ? 'le ganás a la inflación' : 'no le gana a la inflación'}</b>
                  <span class="opacity-80">(${esc(labelText)}).</span>
                </div>`
              : '';
          })()
        : '';

      const whyNotHtml = rec.rejected.length
        ? `<div class="mt-4 pt-3 border-t border-line">
            <h4 class="text-xs font-bold uppercase tracking-wide text-mute mb-1.5">Por qué no las otras</h4>
            <ul class="space-y-1 text-xs text-ink-2 list-disc pl-4 leading-relaxed">
              ${rec.rejected.map((r) => `<li><b>${esc(r.name)}:</b> ${esc(r.reason)}</li>`).join('')}
            </ul>
          </div>`
        : '';

      const riskBoxHtml = rec.riskAlternatives.length
        ? `<div class="mt-4 p-4 rounded-xl bg-[var(--bg-subtle)] border border-line">
            <div class="text-[11px] font-bold uppercase tracking-wide text-mute mb-1">Alternativa con riesgo (no es la recomendación principal)</div>
            <div class="space-y-2 mt-2">
              ${rec.riskAlternatives
                .map(
                  (ra) => `<div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-line">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <b class="text-sm text-ink">${esc(ra.name)}</b>
                      <span class="text-[11px] font-semibold badge-muted rounded-full px-2 py-0.5">Riesgo: ${esc(ra.risk)}</span>
                    </div>
                    <div class="text-xs text-mute num mt-0.5">${esc(ra.rateText)} · ${esc(ra.liq)} · Mín.: ${esc(ra.minAmountDisplay)}</div>
                    <p class="text-xs text-ink-2 mt-1">${esc(ra.why)} <b>Riesgo:</b> ${esc(ra.risks)}</p>
                  </div>`
                )
                .join('')}
            </div>
          </div>`
        : '';

      const stepsHtml =
        isHave && primary
          ? `<div class="mt-3 p-4 rounded-xl bg-[var(--bg-elevated)] border border-line">
              <div class="text-xs font-bold uppercase tracking-wide text-em mb-2">Cómo hacerlo hoy (${esc(primary.provider)})</div>
              <ol class="list-decimal pl-5 space-y-1.5 text-sm text-ink leading-relaxed">
                ${getInvestmentSteps(primary, primary.amount, currency).map((s) => `<li>${s}</li>`).join('')}
              </ol>
            </div>`
          : '';

      const sourcesHtml = rec.sources.length
        ? `<details class="mt-4 pt-3 border-t border-line text-xs text-mute">
            <summary class="flex justify-between items-center font-semibold text-ink-2 cursor-pointer">
              <span>Fuente y fecha de cada dato</span>
              <span class="chev transition-transform">⌄</span>
            </summary>
            <ul class="mt-2 space-y-1 list-disc pl-4">
              ${rec.sources
                .map(
                  (s) => `<li><b>${esc(s.label)}:</b> ${esc(s.name)} — <i>${esc(s.dateLabel)}</i>${
                    s.note ? ` (${esc(s.note)})` : ''
                  }</li>`
                )
                .join('')}
            </ul>
          </details>`
        : '';

      const isCaucion = primary && (primary.kind === 'caucion' || primary.kind === 'caucion-usd');
      const feeNote =
        primary && primary.needsAlyc
          ? isCaucion && caucionFeeAnnual != null
            ? `Usa un supuesto editable de comisión de caución (${(caucionFeeAnnual * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 })}% anual prorrateado por días; descontada: ${fmtMoney(primary.feeTotal, currency)}) que puede cambiar qué opción gana.`
            : `Usa un supuesto editable de comisión ALyC (${(alycFee * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 })}% por operación; descontada: ${fmtMoney(primary.feeTotal, currency)}) que puede cambiar qué opción gana. Podés ajustarlo abajo en el comparador.`
          : 'Sin comisión de ALyC.';

      resultHtml = `
        ${warningsHtml}
        <div class="mt-4 card-em p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span class="inline-block text-[11px] font-bold badge-em rounded-full px-2.5 py-0.5 mb-1.5">La opción que más proyecta hoy</span>
              <h3 class="text-lg sm:text-xl font-extrabold text-ink leading-snug">Qué hacer con tus ${fmtMoney(totalAmount, currency)}</h3>
              <p class="text-xs text-ink-2 mt-0.5">Plazo: ${rec.horizonDays} días (hasta ${fmtShortDate(rec.targetDate)}) · Total asignado: <b class="num">${fmtMoney(rec.liquidAmount + rec.investAmount, currency)}</b></p>
            </div>
            ${
              primary
                ? `<div class="text-left sm:text-right">
                    <div class="text-xs text-mute">Ganancia neta proyectada (${rec.horizonDays}d)</div>
                    <div class="text-2xl sm:text-3xl font-extrabold num text-em">+${fmtMoney(rec.totals.gainNet, currency)}</div>
                    <div class="text-xs text-ink-2 num">+${fmtMoney(rec.totals.gainPerDay, currency, 2)}/día · +${fmtMoney(rec.totals.gainPerMonth, currency)}/mes</div>
                  </div>`
                : ''
            }
          </div>

          ${allocationHtml}
          ${infHtml}

          ${
            primary
              ? `<div class="mt-4 pt-3 border-t border-line grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-ink-2 leading-relaxed">
                  <div><b class="text-ink">Por qué:</b> ${esc(primary.why)} ${esc(feeNote)}</div>
                  <div><b class="text-ink">Qué puede salir mal:</b> ${esc(primary.risks)}</div>
                </div>
                <div class="mt-3 pt-3 border-t border-line">
                  <p class="text-sm font-bold text-ink mb-2">Cómo hacerlo · ¿Tenés cuenta en ${esc(primary.shortProvider)}?</p>
                  <div class="flex flex-wrap gap-2">
                    <button type="button" data-wiz-has="yes" class="choice-btn px-4 py-2 rounded-xl text-xs sm:text-sm font-bold ${isHave ? 'is-active' : ''}">Sí, tengo → ver pasos</button>
                    <button type="button" data-wiz-has="no" class="choice-btn px-4 py-2 rounded-xl text-xs sm:text-sm font-bold ${isDontHave ? 'is-active' : ''}">No tengo</button>
                  </div>
                  ${stepsHtml}
                  ${isDontHave ? `<p class="text-xs text-ink-2 mt-2">Revisá las otras opciones de arriba o podés abrir cuenta gratis en billeteras o ALyCs reguladas por CNV.</p>` : ''}
                </div>`
              : ''
          }

          ${whyNotHtml}
          ${sourcesHtml}
          <p class="text-[11px] text-mute mt-3">${esc(rec.disclaimer)}</p>
        </div>
        ${riskBoxHtml}`;
    }
  }

  const horizonChips = INVESTMENT_PARAMS.horizonOptions;
  el.innerHTML = `
    <div class="flex items-center gap-2 mb-1">
      <span class="inline-block text-[11px] font-bold uppercase tracking-wide badge-em rounded-full px-2.5 py-0.5">Asistente rápido</span>
    </div>
    <h2 class="text-xl sm:text-2xl font-extrabold text-ink mb-4">¿Qué te conviene hacer con tu plata?</h2>

    <div class="space-y-4">
      <!-- Pregunta 1 -->
      <div>
        <div class="flex items-center justify-between gap-2 mb-2">
          <label for="wiz-inv-amount" class="text-sm font-bold text-ink">1. ¿Cuánta plata tenés?</label>
          <div class="flex gap-1.5">
            <button type="button" data-wiz-cur="ARS" class="chip px-3 py-1 rounded-full text-xs font-bold ${!isUsd ? 'is-active' : ''}">🇦🇷 Pesos</button>
            <button type="button" data-wiz-cur="USD" class="chip px-3 py-1 rounded-full text-xs font-bold ${isUsd ? 'is-active' : ''}">🇺🇸 Dólares</button>
          </div>
        </div>
        <div class="flex gap-2 items-center max-w-sm">
          <span class="text-xl font-bold text-mute">${isUsd ? 'US$' : '$'}</span>
          <input id="wiz-inv-amount" inputmode="numeric" autocomplete="off" class="input-field w-full text-2xl font-bold num rounded-xl px-4 py-2" value="${totalAmount > 0 ? Math.round(totalAmount).toLocaleString('es-AR') : ''}" placeholder="1.500.000">
        </div>
      </div>

      <!-- Pregunta 2 -->
      <div>
        <p class="text-sm font-bold text-ink mb-2">2. ¿Cuánto querés tener siempre disponible?</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" data-wiz-liq="none" class="chip px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold ${liquidMode === 'none' ? 'is-active' : ''}">Nada</button>
          <button type="button" data-wiz-liq="partial" class="chip px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold ${liquidMode === 'partial' ? 'is-active' : ''}">Una parte</button>
          <button type="button" data-wiz-liq="all" class="chip px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold ${liquidMode === 'all' ? 'is-active' : ''}">Todo</button>
        </div>
        ${
          liquidMode === 'partial'
            ? `<div class="flex gap-2 items-center max-w-xs mt-2.5">
                <span class="text-base font-bold text-mute">${isUsd ? 'US$' : '$'}</span>
                <input id="wiz-liq-amount" inputmode="numeric" autocomplete="off" class="input-field w-full text-lg font-bold num rounded-xl px-3 py-1.5" value="${liquidAmount > 0 ? Math.round(liquidAmount).toLocaleString('es-AR') : ''}" placeholder="500.000">
              </div>`
            : ''
        }
      </div>

      <!-- Pregunta 3 -->
      ${
        liquidMode !== 'all'
          ? `<div>
              <p class="text-sm font-bold text-ink mb-2">3. ¿Cuándo vas a necesitar el resto?</p>
              <div class="flex flex-wrap items-center gap-2">
                ${horizonChips
                  .map(
                    (h) =>
                      `<button type="button" data-wiz-h="${h}" class="chip px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold ${
                        horizonMode === 'days' && horizon === h ? 'is-active' : ''
                      }">${h === 365 ? '1 año' : `${h} días`}</button>`
                  )
                  .join('')}
                <button type="button" data-wiz-hmode="date" class="chip px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold ${
                  horizonMode === 'date' ? 'is-active' : ''
                }">Elegir fecha</button>
                ${
                  horizonMode === 'date'
                    ? `<input id="wiz-target-date" type="date" min="${asOfDate}" value="${esc(targetDate)}" class="input-field rounded-xl px-3 py-1.5 text-sm font-semibold">`
                    : ''
                }
              </div>
            </div>`
          : ''
      }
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
  const liqInput = $('wiz-liq-amount');
  if (liqInput) {
    liqInput.oninput = () => {
      const n = parseInt(String(liqInput.value).replace(/\D/g, ''), 10) || 0;
      onSetLiquidAmount(n);
    };
  }
  const dateInput = $('wiz-target-date');
  if (dateInput) {
    dateInput.onchange = () => {
      onSetHorizon({ mode: 'date', days: horizon, targetDate: dateInput.value });
    };
  }
  el.querySelectorAll('[data-wiz-cur]').forEach((b) => {
    b.onclick = () => onSetCurrency(b.dataset.wizCur);
  });
  el.querySelectorAll('[data-wiz-liq]').forEach((b) => {
    b.onclick = () => onSetLiquidMode(b.dataset.wizLiq);
  });
  el.querySelectorAll('[data-wiz-h]').forEach((b) => {
    b.onclick = () => onSetHorizon({ mode: 'days', days: Number(b.dataset.wizH), targetDate: '' });
  });
  el.querySelectorAll('[data-wiz-hmode]').forEach((b) => {
    b.onclick = () => onSetHorizon({ mode: 'date', days: horizon, targetDate });
  });
  el.querySelectorAll('[data-wiz-has]').forEach((b) => {
    b.onclick = () => onSetChoice({ hasAccount: b.dataset.wizHas, pickedId: rec?.primary?.id || null });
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
