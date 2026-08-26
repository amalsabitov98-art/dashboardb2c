/* Воронка продаж Turon Tour.
   Один экран: период и менеджер выбираются фильтрами, роли нет —
   РОП смотрит "Все менеджеры", менеджер выбирает себя. */

const state = { data: null, period: null, manager: "all" };

const $ = (sel) => document.querySelector(sel);

const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("ru-RU");
const pct = (v, digits = 0) =>
  new Intl.NumberFormat("ru-RU", { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v || 0);

/* Этап засчитывается по достижению, а не по текущему положению карточки:
   лид, доехавший до офиса и потом потерянный, всё равно прошёл офис.
   Иначе воронка показывала бы остаток незакрытых дел вместо конверсии. */
const reachedWork = (l) => l.firstResponseMin !== null || l.stage === "won";
const reachedOffice = (l) => l.visitedOffice || l.stage === "won";
const isWon = (l) => l.stage === "won";

const sumValue = (leads) => leads.reduce((acc, l) => acc + (l.value || 0), 0);
const sumProfit = (leads) => leads.reduce((acc, l) => acc + (l.profit || 0), 0);

function leadsFor(managerId) {
  return state.data.leads.filter(
    (l) => l.period === state.period && (managerId === "all" || l.manager === managerId)
  );
}

const scoped = () => leadsFor(state.manager);

/* --- KPI ------------------------------------------------------------------- */

function renderKpi() {
  const leads = scoped();
  const won = leads.filter(isWon);
  const revenue = sumValue(won);

  const cards = [
    { label: "Продаж", value: num.format(won.length) },
    { label: "Конверсия лид → продажа", value: leads.length ? pct(won.length / leads.length, 1) : "—" },
    { label: "Прибыль", value: money.format(sumProfit(won)) },
    { label: "Средний чек", value: won.length ? money.format(Math.round(revenue / won.length)) : "—" },
  ];

  $("#kpiRow").innerHTML = cards
    .map((c) => `<div class="kpi"><span>${c.label}</span><strong>${c.value}</strong></div>`)
    .join("");
}

/* --- Воронка ---------------------------------------------------------------- */

function renderFunnel() {
  const leads = scoped();
  const path = [
    { label: "Новый лид", leads, color: "var(--step-1)" },
    { label: "В обработке", leads: leads.filter(reachedWork), color: "var(--step-2)" },
    { label: "Приехал в офис", leads: leads.filter(reachedOffice), color: "var(--step-3)" },
    { label: "Продажа", leads: leads.filter(isWon), color: "var(--good)" },
  ];

  // Состояния карточек — это не ступени лестницы, поэтому идут отдельным блоком.
  const states = [
    { label: "Не поднял трубку", leads: leads.filter((l) => l.stage === "no_answer"), color: "var(--serious)" },
    { label: "Обработать заново", leads: leads.filter((l) => l.stage === "rework"), color: "var(--warning)" },
    { label: "Потерянный", leads: leads.filter((l) => l.stage === "lost"), color: "var(--critical)" },
  ];

  const top = path[0].leads.length || 1;

  const row = (item, width, caption) => `
    <div class="stage">
      <span class="stage-name">${item.label}</span>
      <div class="stage-track"><div class="stage-fill" style="width:${width}%;background:${item.color}"></div></div>
      <span class="stage-figure"><b>${num.format(item.leads.length)}</b><small>${caption}</small></span>
    </div>`;

  const pathRows = path
    .map((step, i) => {
      const prev = path[i - 1];
      const caption = prev
        ? `${pct(prev.leads.length ? step.leads.length / prev.leads.length : 0)} с прошлого`
        : "всего заявок";
      return row(step, (step.leads.length / top) * 100, caption);
    })
    .join("");

  const stateRows = states
    .map((s) => row(s, (s.leads.length / top) * 100, money.format(sumValue(s.leads))))
    .join("");

  $("#funnelChart").innerHTML = `${pathRows}
    <p class="stage-split">Сейчас в этих статусах</p>
    ${stateRows}`;

  // Подсказка над воронкой называет самый узкий переход.
  const worst = path
    .slice(1)
    .map((step, i) => ({ from: path[i].label, to: step.label, conv: path[i].leads.length ? step.leads.length / path[i].leads.length : 1 }))
    .sort((a, b) => a.conv - b.conv)[0];
  $("#funnelNote").textContent = worst ? `Самый узкий переход: ${worst.from} → ${worst.to} (${pct(worst.conv)})` : "";
}

/* --- Менеджеры --------------------------------------------------------------- */

function renderTeam() {
  const rows = state.data.managers
    .map((m) => {
      const own = leadsFor(m.id);
      const won = own.filter(isWon);
      return { id: m.id, name: m.name, leads: own.length, won: won.length, conv: own.length ? won.length / own.length : 0, profit: sumProfit(won) };
    })
    .filter((r) => r.leads)
    .sort((a, b) => b.conv - a.conv);

  $("#teamTable").innerHTML = `
    <thead><tr><th>Менеджер</th><th>Лидов</th><th>Продаж</th><th>Конверсия</th><th>Прибыль</th></tr></thead>
    <tbody>${rows
      .map(
        (r) => `<tr class="${r.id === state.manager ? "picked" : ""}">
          <td>${r.name}</td>
          <td>${num.format(r.leads)}</td>
          <td>${num.format(r.won)}</td>
          <td>${pct(r.conv, 1)}</td>
          <td class="money">${money.format(r.profit)}</td>
        </tr>`
      )
      .join("")}</tbody>`;
}

/* --- Требует внимания --------------------------------------------------------- */

function renderAttention() {
  const label = Object.fromEntries(state.data.stages.map((s) => [s.id, s.label]));
  const managers = Object.fromEntries(state.data.managers.map((m) => [m.id, m.name]));

  const rows = scoped()
    .filter((l) => !["won", "lost"].includes(l.stage))
    .sort((a, b) => b.daysInStage - a.daysInStage || b.value - a.value)
    .slice(0, 7);

  $("#attentionTable").innerHTML = `
    <thead><tr><th>Сделка</th><th>Менеджер</th><th>Этап</th><th>Направление</th><th>Чек</th><th>Дней без движения</th></tr></thead>
    <tbody>${rows
      .map(
        (l) => `<tr>
          <td>${l.client}</td>
          <td class="dim">${managers[l.manager]}</td>
          <td>${label[l.stage]}</td>
          <td class="dim">${l.destination}</td>
          <td class="money">${money.format(l.value)}</td>
          <td class="${l.daysInStage >= 14 ? "alert" : ""}">${l.daysInStage}</td>
        </tr>`
      )
      .join("")}</tbody>`;
}

/* --- Оркестрация --------------------------------------------------------------- */

function render() {
  renderKpi();
  renderFunnel();
  renderTeam();
  renderAttention();
}

/* Состав команды меняется от месяца к месяцу: в мае Шахнозы и Мадины ещё не было. */
function fillManagers() {
  const present = state.data.managers.filter((m) => leadsFor(m.id).length);
  $("#managerFilter").innerHTML =
    `<option value="all">Все менеджеры</option>` + present.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
  if (state.manager !== "all" && !present.some((m) => m.id === state.manager)) state.manager = "all";
  $("#managerFilter").value = state.manager;
}

async function init() {
  const response = await fetch("data/funnel.json");
  if (!response.ok) throw new Error(`Не удалось загрузить данные: ${response.status}`);
  state.data = await response.json();

  const periods = [...state.data.periods].reverse();
  state.period = periods[0].id;
  $("#periodFilter").innerHTML = periods.map((p) => `<option value="${p.id}">${p.label}</option>`).join("");

  $("#periodFilter").addEventListener("change", (e) => {
    state.period = e.target.value;
    fillManagers();
    render();
  });
  $("#managerFilter").addEventListener("change", (e) => {
    state.manager = e.target.value;
    render();
  });

  fillManagers();
  render();
}

init().catch((error) => {
  document.body.innerHTML = `<div class="error">
    <h1>Дашборд не загрузился</h1>
    <p>${error.message}</p>
    <p>Страница читает <code>data/funnel.json</code> по сети, поэтому её нужно открывать через веб-сервер, а не как локальный файл.</p>
  </div>`;
});
