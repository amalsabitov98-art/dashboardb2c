/* Система продаж Turon Tour — экран РОПа.
   Семь экранов, все считаются из месячного Excel: воронка сюда не входит,
   она живёт отдельно и появится, когда начнут записывать обращения. */

const state = { data: null, period: null, screen: "summary" };

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("ru-RU");

const fmtMoney = (v) => (v === null || v === undefined ? "—" : money.format(Math.round(v)));
const fmtPct = (v, digits = 1) =>
  v === null || v === undefined
    ? "—"
    : new Intl.NumberFormat("ru-RU", { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
const fmtX = (v) =>
  v === null || v === undefined
    ? "—"
    : `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v)}×`;

const period = () => state.data.periods.find((p) => p.id === state.period);
const periodIndex = () => state.data.periods.findIndex((p) => p.id === state.period);
const previous = () => (periodIndex() > 0 ? state.data.periods[periodIndex() - 1] : null);

/* Изменение к прошлому месяцу. Направление «хорошо/плохо» задаётся явно:
   рост долга — это не то же самое, что рост прибыли. */
function delta(current, prev, { higherIsBetter = true, neutral = false } = {}) {
  if (prev === null || prev === undefined || !prev || current === null || current === undefined) return "";
  const change = (current - prev) / Math.abs(prev);
  const good = higherIsBetter ? change >= 0 : change < 0;
  const tone = neutral || Math.abs(change) < 0.005 ? "" : good ? "up" : "down";
  const sign = change >= 0 ? "+" : "−";
  return `<em class="${tone}">${sign}${fmtPct(Math.abs(change), 1)} к прошлому месяцу</em>`;
}

const kpi = (label, value, extra = "") => `<div class="kpi"><span>${label}</span><strong>${value}</strong>${extra}</div>`;

/* Мини-график: три месяца, одна серия, один цвет. */
function trend(title, subtitle, pick, format) {
  const values = state.data.periods.map((p) => ({ label: p.label.split(" ")[0], value: pick(p), id: p.id }));
  const max = Math.max(...values.map((v) => Math.abs(v.value || 0))) || 1;
  return `<div class="trend">
    <h3>${title}</h3>
    <p>${subtitle}</p>
    <div class="trend-bars">
      ${values
        .map(
          (v) => `<div class="trend-bar${v.id === state.period ? " now" : ""}">
            <span>${v.label}</span>
            <div class="track"><b style="width:${(Math.abs(v.value || 0) / max) * 100}%"></b></div>
            <span class="val">${format(v.value)}</span>
          </div>`
        )
        .join("")}
    </div>
  </div>`;
}

/* Ячейка с полосой: длина показывает величину, число остаётся читаемым. */
const barCell = (value, max, text) =>
  `<div class="cell-bar"><i style="width:${Math.max((Math.abs(value || 0) / (max || 1)) * 60, 2)}px"></i>${text}</div>`;

/* --- 01 Итоги ---------------------------------------------------------------- */

function renderSummary() {
  const p = period();
  const f = p.finance;
  const prev = previous()?.finance;

  $("#summaryKpi").innerHTML =
    kpi("Оборот", fmtMoney(f.revenue), delta(f.revenue, prev?.revenue)) +
    kpi("Прибыль", fmtMoney(f.profit), delta(f.profit, prev?.profit)) +
    kpi("Маржа", fmtPct(f.margin), delta(f.margin, prev?.margin)) +
    kpi("Средний чек", fmtMoney(f.avgCheck), delta(f.avgCheck, prev?.avgCheck));

  $("#trendGrid").innerHTML =
    trend("Оборот", "май → июль", (x) => x.finance.revenue, fmtMoney) +
    trend("Прибыль", "май → июль", (x) => x.finance.profit, fmtMoney) +
    trend("Маржа", "прибыль к обороту", (x) => x.finance.margin, (v) => fmtPct(v)) +
    trend("Средний чек", "оборот на бронь", (x) => x.finance.avgCheck, fmtMoney);

  $("#insights").innerHTML = insights().map(
    (i) => `<div class="item"><span class="tag ${i.tone}">${i.tag}</span><div><strong>${i.title}</strong><p>${i.text}</p></div></div>`
  ).join("");
}

/* Наблюдения выводятся из данных периода, а не записаны руками. */
function insights() {
  const p = period();
  const out = [];

  const suppliers = p.suppliers.filter((s) => s.margin !== null && s.revenue > 5000);
  const worst = [...suppliers].sort((a, b) => a.margin - b.margin)[0];
  const best = [...suppliers].sort((a, b) => b.margin - a.margin)[0];
  if (worst && best && worst.name !== best.name) {
    out.push({
      tone: "warn", tag: "ПАРТНЁРЫ",
      title: `${worst.name} работает на ${fmtPct(worst.margin)}, ${best.name} — на ${fmtPct(best.margin)}`,
      text: `При обороте ${fmtMoney(worst.revenue)} партнёр ${worst.name} приносит ${fmtMoney(worst.profit)}. У ${best.name} с оборота ${fmtMoney(best.revenue)} выходит ${fmtMoney(best.profit)}. Повод пересмотреть условия.`,
    });
  }

  const ranked = p.managers.filter((m) => m.bookings >= 3);
  const topVolume = [...ranked].sort((a, b) => b.bookings - a.bookings)[0];
  const topYield = [...ranked].sort((a, b) => b.profitPerBooking - a.profitPerBooking)[0];
  if (topVolume && topYield && topVolume.id !== topYield.id) {
    out.push({
      tone: "info", tag: "МЕНЕДЖЕРЫ",
      title: `Больше всего сделок — ${topVolume.name}, больше всего отдачи со сделки — ${topYield.name}`,
      text: `${topVolume.name}: ${topVolume.bookings} брон по ${fmtMoney(topVolume.profitPerBooking)} прибыли, средний чек ${fmtMoney(topVolume.avgCheck)}. ${topYield.name}: ${topYield.bookings} брон по ${fmtMoney(topYield.profitPerBooking)}, чек ${fmtMoney(topYield.avgCheck)}. Разница в размере сделок, а не в старании — проверьте, как распределяются заявки.`,
    });
  }

  out.push({
    tone: "good", tag: "РЕКЛАМА",
    title: `Каждый доллар рекламы стоит против ${fmtX(p.ads.romi)} прибыли`,
    text: `Потрачено ${fmtMoney(p.ads.spend)}, получено ${fmtMoney(p.finance.profit)} прибыли — ${fmtMoney(p.ads.costPerSale)} на одну продажу. Часть продаж приходит органически, поэтому настоящая отдача ниже — точную даст поле «источник» в карточке лида.`,
  });

  const f = p.finance;
  if (f.supplierDebt > 0) {
    out.push({
      tone: f.supplierDebt / f.revenue > 0.06 ? "bad" : "info", tag: "ДЕНЬГИ",
      title: `Долг партнёрам ${fmtMoney(f.supplierDebt)} — это ${fmtPct(f.supplierDebt / f.revenue)} оборота`,
      text: `Клиенты должны ${fmtMoney(f.clientDebt)}. При марже ${fmtPct(f.margin)} кассовый разрыв съедает результат быстрее, чем просадка продаж.`,
    });
  }

  if (f.unconfirmed.bookings) {
    out.push({
      tone: "warn", tag: "ДАННЫЕ",
      title: `${f.unconfirmed.bookings} брон на ${fmtMoney(f.unconfirmed.revenue)} без подтверждённой прибыли`,
      text: "Эти брони дают оборот, но не дают прибыль, поэтому занижают маржу периода. Пока себестоимость не проставлена, результат месяца неточен.",
    });
  }

  return out;
}

/* --- 02 Менеджеры ------------------------------------------------------------ */

function renderManagers() {
  const p = period();
  const rows = p.managers;
  const teamProfitPerBooking = p.finance.profitPerBooking;
  const maxYield = Math.max(...rows.map((m) => m.profitPerBooking || 0), 1);

  const best = [...rows].sort((a, b) => (b.profitPerBooking || 0) - (a.profitPerBooking || 0))[0];
  $("#managersKpi").innerHTML =
    kpi("Менеджеров в периоде", num.format(rows.length)) +
    kpi("Прибыль на бронь по отделу", fmtMoney(teamProfitPerBooking)) +
    kpi("Лучшая отдача", best ? fmtMoney(best.profitPerBooking) : "—", `<em>${best ? best.name : ""}</em>`) +
    kpi("Средний чек по отделу", fmtMoney(p.finance.avgCheck));

  $("#managersTable").innerHTML = `
    <thead><tr>
      <th>Менеджер</th><th>Броней</th><th>Туристов</th><th>Оборот</th><th>Средний чек</th>
      <th>Прибыль</th><th>Маржа</th><th>Прибыль на бронь</th>
    </tr></thead>
    <tbody>
      ${rows
        .map((m) => {
          const rel = m.profitPerBooking / teamProfitPerBooking;
          const cls = rel < 0.75 ? "bad" : rel > 1.25 ? "good" : "";
          return `<tr>
            <td>${m.name}</td>
            <td>${num.format(m.bookings)}</td>
            <td class="dim">${num.format(m.travellers)}</td>
            <td>${fmtMoney(m.revenue)}</td>
            <td>${fmtMoney(m.avgCheck)}</td>
            <td class="money">${fmtMoney(m.profit)}</td>
            <td>${fmtPct(m.margin)}</td>
            <td class="${cls}">${barCell(m.profitPerBooking, maxYield, fmtMoney(m.profitPerBooking))}</td>
          </tr>`;
        })
        .join("")}
      <tr class="total">
        <td>Отдел</td>
        <td>${num.format(p.finance.bookings)}</td>
        <td>${num.format(p.finance.travellers)}</td>
        <td>${fmtMoney(p.finance.revenue)}</td>
        <td>${fmtMoney(p.finance.avgCheck)}</td>
        <td>${fmtMoney(p.finance.profit)}</td>
        <td>${fmtPct(p.finance.margin)}</td>
        <td>${fmtMoney(teamProfitPerBooking)}</td>
      </tr>
    </tbody>`;

  $("#managersCaption").textContent =
    "Отклонение больше чем на четверть от среднего по отделу отмечено цветом. Если менеджеры не выбирают, какие заявки к ним попадают, эта колонка измеряет распределение потока, а не человека — поэтому средний чек стоит рядом.";

  const payroll = rows.filter((m) => m.payroll);
  $("#payrollTable").innerHTML = `
    <thead><tr>
      <th>Менеджер</th><th>Продаж</th><th>Прибыль по строкам</th><th>Прибыль в блоке ЗП</th>
      <th>Комиссия 50%</th><th>Доля рекламы</th><th>К выплате</th><th>Сверка</th>
    </tr></thead>
    <tbody>
      ${payroll
        .map((m) => {
          const mm = m.payrollMismatch;
          const check = mm
            ? `<span class="${mm.delta > 0 ? "bad" : "warn"}">${mm.delta > 0 ? "переплата" : "недоплата"} ${fmtMoney(Math.abs(mm.commissionDelta))}</span>`
            : `<span class="good">сходится</span>`;
          return `<tr>
            <td>${m.name}</td>
            <td>${num.format(m.payroll.sales)}</td>
            <td>${fmtMoney(m.profit)}</td>
            <td class="${mm ? "warn" : "dim"}">${fmtMoney(m.payroll.profit)}</td>
            <td>${fmtMoney(m.payroll.commission)}</td>
            <td class="dim">${m.payroll.target_cost ? `−${fmtMoney(m.payroll.target_cost)}` : "—"}</td>
            <td class="money">${fmtMoney(m.payroll.payout)}</td>
            <td>${check}</td>
          </tr>`;
        })
        .join("")}
    </tbody>`;
}

/* --- 03/04 Партнёры и направления --------------------------------------------- */

function renderGroupTable(target, rows, nameHeader, tailLabel) {
  const totals = rows.reduce(
    (acc, r) => ({ bookings: acc.bookings + r.bookings, revenue: acc.revenue + r.revenue, profit: acc.profit + r.profit }),
    { bookings: 0, revenue: 0, profit: 0 }
  );

  // Маржа по одной броне — это не показатель партнёра, а случайность.
  // Мелочь уходит в свёрнутый хвост, чтобы не занимать верх таблицы.
  const threshold = totals.revenue * 0.03;
  const main = rows.filter((r) => r.revenue >= threshold);
  const tail = rows.filter((r) => r.revenue < threshold);

  const maxRevenue = Math.max(...main.map((r) => r.revenue), 1);
  const ranked = [...main].sort((a, b) => (b.margin ?? -1) - (a.margin ?? -1));

  const row = (r) => {
    const cls = r.margin === null ? "dim" : r.margin < 0.05 ? "bad" : r.margin > 0.075 ? "good" : "";
    const note = r.unconfirmed ? ` <span class="dim">(${r.unconfirmed} без прибыли)</span>` : "";
    return `<tr>
      <td>${r.name}${note}</td>
      <td>${num.format(r.bookings)}</td>
      <td class="dim">${num.format(r.travellers)}</td>
      <td>${barCell(r.revenue, maxRevenue, fmtMoney(r.revenue))}</td>
      <td class="money">${fmtMoney(r.profit)}</td>
      <td class="${cls}">${fmtPct(r.margin)}</td>
    </tr>`;
  };

  const tailTotals = tail.reduce(
    (acc, r) => ({
      bookings: acc.bookings + r.bookings,
      travellers: acc.travellers + r.travellers,
      revenue: acc.revenue + r.revenue,
      profit: acc.profit + r.profit,
    }),
    { bookings: 0, travellers: 0, revenue: 0, profit: 0 }
  );

  const tailRows = tail.length
    ? `<tr class="tail-toggle"><td colspan="6">
         <button type="button">+ ${tailLabel} (${tail.length}) · ${fmtMoney(tailTotals.revenue)} оборота, ${fmtMoney(tailTotals.profit)} прибыли</button>
       </td></tr>` +
      [...tail].sort((a, b) => (b.margin ?? -1) - (a.margin ?? -1)).map((r) => row(r).replace("<tr>", '<tr class="tail-row" hidden>')).join("")
    : "";

  $(target).innerHTML = `
    <thead><tr>
      <th>${nameHeader}</th><th>Броней</th><th>Туристов</th><th>Оборот</th><th>Прибыль</th><th>Маржа</th>
    </tr></thead>
    <tbody>
      ${ranked.map(row).join("")}
      ${tailRows}
      <tr class="total">
        <td>Всего</td>
        <td>${num.format(totals.bookings)}</td>
        <td></td>
        <td>${fmtMoney(totals.revenue)}</td>
        <td>${fmtMoney(totals.profit)}</td>
        <td>${fmtPct(totals.profit / totals.revenue)}</td>
      </tr>
    </tbody>`;
}

/* --- 05 Реклама ---------------------------------------------------------------- */

function renderAds() {
  const p = period();
  const a = p.ads;
  const prev = previous()?.ads;

  $("#adsKpi").innerHTML =
    kpi("Потрачено на Instagram", fmtMoney(a.spend), delta(a.spend, prev?.spend, { neutral: true })) +
    kpi("Отдача (ROMI)", fmtX(a.romi), delta(a.romi, prev?.romi)) +
    kpi("Стоимость продажи", fmtMoney(a.costPerSale), delta(a.costPerSale, prev?.costPerSale, { higherIsBetter: false })) +
    kpi("Потолок на продажу", fmtMoney(p.finance.profitPerBooking), "<em>средняя прибыль с брони</em>");

  $("#adsNote").textContent = state.data.meta.adNote;

  $("#adsTrend").innerHTML =
    trend("Расход", "на рекламу за месяц", (x) => x.ads.spend, fmtMoney) +
    trend("Прибыль", "за тот же месяц", (x) => x.finance.profit, fmtMoney) +
    trend("ROMI", "прибыль на доллар рекламы", (x) => x.ads.romi, fmtX) +
    trend("Стоимость продажи", "расход на одну бронь", (x) => x.ads.costPerSale, fmtMoney);

  $("#adsSplit").innerHTML = `<div class="split">
    <div><span>Расход за месяц</span><strong>${fmtMoney(a.spend)}</strong><small>колонка «общий таргет» в Excel</small></div>
    <div><span>Делится на</span><strong>${num.format(a.payingManagers)} чел.</strong><small>старшие менеджеры</small></div>
    <div><span>Доля менеджера</span><strong>${fmtMoney(a.sharePerManager)}</strong><small>половина доли, вторую платит компания</small></div>
    <div><span>Всего с менеджеров</span><strong>${fmtMoney(a.sharePerManager * a.payingManagers)}</strong><small>вычитается из комиссии</small></div>
  </div>`;
}

/* --- 06 Деньги ------------------------------------------------------------------ */

function renderMoney() {
  const p = period();
  const f = p.finance;
  const prev = previous()?.finance;

  $("#moneyKpi").innerHTML =
    kpi("Получено от клиентов", fmtMoney(f.clientPaid), delta(f.clientPaid, prev?.clientPaid)) +
    kpi("Оплачено партнёрам", fmtMoney(f.supplierPaid)) +
    kpi("Долг партнёрам", fmtMoney(f.supplierDebt), delta(f.supplierDebt, prev?.supplierDebt, { higherIsBetter: false })) +
    kpi("Долг клиентов", fmtMoney(f.clientDebt), delta(f.clientDebt, prev?.clientDebt, { higherIsBetter: false }));

  $("#moneyTrend").innerHTML =
    trend("Долг партнёрам", "на конец месяца", (x) => x.finance.supplierDebt, fmtMoney) +
    trend("Долг клиентов", "на конец месяца", (x) => x.finance.clientDebt, fmtMoney) +
    trend("Долг к обороту", "доля оборота", (x) => x.finance.supplierDebt / x.finance.revenue, (v) => fmtPct(v)) +
    trend("Оборот", "для сравнения", (x) => x.finance.revenue, fmtMoney);
}

/* --- 07 Качество данных ---------------------------------------------------------- */

function renderQuality() {
  const p = period();
  const items = [...p.quality];

  p.managers.filter((m) => m.payrollMismatch).forEach((m) => {
    const mm = m.payrollMismatch;
    items.push({
      severity: "high",
      title: "Блок зарплаты не сходится со строками",
      detail: `${m.name}: по строкам прибыль ${fmtMoney(mm.rowProfit)}, в блоке ${fmtMoney(mm.blockProfit)}. Комиссия отличается на ${fmtMoney(Math.abs(mm.commissionDelta))} — ${mm.delta > 0 ? "переплата" : "недоплата"}.`,
    });
  });

  $("#qualityList").innerHTML = items.length
    ? items
        .map(
          (q) => `<div class="item">
            <span class="tag ${q.severity === "high" ? "bad" : "warn"}">${q.severity === "high" ? "КРИТИЧНО" : "СРЕДНЕ"}</span>
            <div><strong>${q.title}</strong><p>${q.detail}</p></div>
          </div>`
        )
        .join("")
    : `<div class="item"><span class="tag good">ЧИСТО</span><div><strong>За этот период проблем не найдено</strong><p>Все денежные поля числовые, прибыль проставлена везде.</p></div></div>`;
}

/* --- Оркестрация -------------------------------------------------------------------- */

const SCREENS = {
  summary: { kicker: "ИТОГИ", title: "Итоги месяца", sub: "Оборот, прибыль и маржа в динамике, плюс то, на что стоит посмотреть в первую очередь." },
  managers: { kicker: "КОМАНДА", title: "Менеджеры", sub: "Сколько денег приносит одна сделка у каждого — и сходится ли начисленная зарплата с фактом." },
  suppliers: { kicker: "ЗАКУПКА", title: "Партнёры", sub: "Кто из туроператоров действительно зарабатывает вам деньги, а кто только оборот." },
  destinations: { kicker: "ПРОДУКТ", title: "Направления", sub: "Маржа по направлениям после приведения написаний к единому виду." },
  ads: { kicker: "ПРИВЛЕЧЕНИЕ", title: "Реклама", sub: "Сколько стоит привлечение и сколько оно возвращает." },
  money: { kicker: "КАССА", title: "Деньги", sub: "Взаиморасчёты с клиентами и партнёрами: чем опаснее разрыв, тем ниже маржа." },
  quality: { kicker: "ДОСТОВЕРНОСТЬ", title: "Качество данных", sub: "Всё, что мешает доверять цифрам этого периода." },
};

function render() {
  const meta = SCREENS[state.screen];
  $("#screenKicker").textContent = meta.kicker;
  $("#screenTitle").textContent = meta.title;
  $("#screenSub").textContent = meta.sub;
  $$(".screen").forEach((s) => s.classList.toggle("active", s.dataset.screen === state.screen));
  $$("#rail button").forEach((b) => b.classList.toggle("active", b.dataset.screen === state.screen));

  const p = period();
  $("#railNote").textContent = `${p.label}. Источник — месячный отчёт в Excel.`;
  $("#footNote").textContent = `${state.data.meta.marginNote} ${state.data.meta.adNote} Воронка и конверсия считаются отдельно и появятся, когда начнут записываться обращения.`;

  renderSummary();
  renderManagers();
  renderGroupTable("#suppliersTable", p.suppliers, "Партнёр", "Прочие партнёры");
  renderGroupTable("#destinationsTable", p.destinations, "Направление", "Прочие направления");
  renderAds();
  renderMoney();
  renderQuality();
}

async function init() {
  const response = await fetch("data/rop.json");
  if (!response.ok) throw new Error(`Не удалось загрузить данные: ${response.status}`);
  state.data = await response.json();

  state.period = state.data.periods[state.data.periods.length - 1].id;
  $("#periodFilter").innerHTML = [...state.data.periods]
    .reverse()
    .map((p) => `<option value="${p.id}">${p.label}</option>`)
    .join("");

  $("#periodFilter").addEventListener("change", (e) => {
    state.period = e.target.value;
    render();
  });
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest(".tail-toggle button");
    if (!toggle) return;
    const body = toggle.closest("tbody");
    const open = body.querySelector(".tail-row")?.hidden;
    body.querySelectorAll(".tail-row").forEach((r) => (r.hidden = !open));
    toggle.textContent = toggle.textContent.replace(open ? "+" : "−", open ? "−" : "+");
  });
  $("#rail").addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    state.screen = button.dataset.screen;
    render();
  });

  render();
}

init().catch((error) => {
  document.body.innerHTML = `<div class="error">
    <h1>Дашборд не загрузился</h1>
    <p>${error.message}</p>
    <p>Страница читает <code>data/rop.json</code> по сети, поэтому её нужно открывать через веб-сервер, а не как локальный файл.</p>
  </div>`;
});
