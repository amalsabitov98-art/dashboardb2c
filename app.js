const state = {
  data: null,
  period: "2026-07",
  manager: "all",
};

const $ = (selector) => document.querySelector(selector);

const money = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const moneyOne = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatMoney(value) {
  if (value === null || value === undefined) return "—";
  return Number.isInteger(value) ? money.format(value) : moneyOne.format(value);
}

function formatPercent(value, digits = 1) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("ru-RU", {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function selectedPeriod() {
  return state.data.periods[state.period];
}

function selectedManager(period) {
  if (state.manager === "all") return null;
  return period.team.find((manager) => manager.id === state.manager) ?? null;
}

function renderManagerOptions() {
  const period = selectedPeriod();
  const current = state.manager;
  const select = $("#managerFilter");
  select.innerHTML = '<option value="all">Все менеджеры</option>' + period.team
    .map((manager) => `<option value="${manager.id}">${manager.name}</option>`)
    .join("");
  state.manager = period.team.some((manager) => manager.id === current) ? current : "all";
  select.value = state.manager;
}

function renderSummary() {
  const period = selectedPeriod();
  const manager = selectedManager(period);
  const view = manager ?? period;
  const targetUsable = !manager && Number.isFinite(period.target);
  const actual = view.grossProfit;
  const isMinimum = !manager && period.profitIsMinimum;

  $("#grossProfit").textContent = `${isMinimum ? "≥ " : ""}${formatMoney(actual)}`;
  $("#primaryMetricLabel").textContent = `Валовая прибыль${isMinimum ? " · минимум" : ""}${manager ? ` · ${manager.name}` : ""}`;
  $("#bookingValue").textContent = formatMoney(view.bookingValue);
  $("#bookings").textContent = view.bookings.toLocaleString("ru-RU");
  $("#travellers").textContent = view.travellers.toLocaleString("ru-RU");
  $("#margin").textContent = `${isMinimum ? "≥ " : ""}${formatPercent(view.grossProfit / view.bookingValue, 2)}`;

  if (targetUsable) {
    const attainment = actual / period.target;
    const gap = actual - period.target;
    $("#attainment").textContent = `${isMinimum ? "≥ " : ""}${formatPercent(attainment, 0)}`;
    $("#targetProgress").style.width = `${Math.min(attainment * 100, 100)}%`;
    $("#targetCaption").textContent = `План ${formatMoney(period.target)}*`;
    $("#gapCaption").textContent = `${gap >= 0 ? "+" : ""}${formatMoney(gap)}`;
    $("#gapCaption").style.color = gap >= 0 ? "var(--success)" : "var(--danger)";
    $("#targetState").textContent = "ПЛАН НУЖНО ПОДТВЕРДИТЬ";
    $("#targetState").className = "state-chip";
  } else {
    $("#attainment").textContent = "ПЛАНА НЕТ";
    $("#targetProgress").style.width = "0%";
    $("#targetCaption").textContent = manager ? "План менеджера не задан" : "План не задан";
    $("#gapCaption").textContent = "—";
    $("#gapCaption").style.color = "var(--muted)";
    $("#targetState").textContent = "УТВЕРЖДЁННОГО ПЛАНА НЕТ";
    $("#targetState").className = "state-chip muted";
  }

  $("#customerOutstanding").textContent = manager ? "—" : formatMoney(period.customerOutstanding);
  $("#supplierOutstanding").textContent = manager ? "—" : formatMoney(period.supplierOutstanding);

  const confidenceLabels = { low: "НИЗКОЕ", medium: "СРЕДНЕЕ", high: "ВЫСОКОЕ" };
  const confidence = confidenceLabels[period.dataConfidence] ?? period.dataConfidence.toUpperCase();
  $(".banner-kicker").textContent = `ДОВЕРИЕ К ДАННЫМ · ${confidence}`;
  $("#dataNote").textContent = period.dataNote;
}

const severityLabels = { critical: "КРИТИЧНО", high: "ВАЖНО", medium: "СРЕДНЕ" };
const typeLabels = { data: "данные", payment: "платежи", model: "модель", economics: "экономика", funnel: "воронка" };

function alertRow(alert) {
  return `
    <button class="attention-row" type="button" data-alert-id="${alert.id}">
      <span class="severity ${alert.severity}">${severityLabels[alert.severity] ?? alert.severity.toUpperCase()}</span>
      <span class="attention-title"><strong>${alert.title}</strong><small>${alert.objects}</small></span>
      <span class="attention-impact"><strong>${alert.impact}</strong><small>${typeLabels[alert.type] ?? alert.type}</small></span>
      <span class="attention-arrow">›</span>
    </button>`;
}

function renderAttention() {
  const period = selectedPeriod();
  const alerts = period.alerts;
  $("#criticalCount").textContent = alerts.filter((alert) => alert.severity === "critical").length;
  $("#highCount").textContent = alerts.filter((alert) => alert.severity === "high").length;
  $("#attentionList").innerHTML = alerts.map(alertRow).join("");
}

function funnelRow(label, actual, plan, denominatorLabel) {
  const delta = actual - plan;
  return `
    <div class="funnel-row">
      <div class="funnel-row-header"><span>${label}</span><strong class="${delta < 0 ? "negative" : ""}">${formatPercent(actual, 1)} · ${delta >= 0 ? "+" : ""}${(delta * 100).toFixed(1).replace(".", ",")} п. п.</strong></div>
      <div class="funnel-track"><span style="width:${Math.min(actual * 100, 100)}%"></span></div>
      <div class="funnel-meta"><span>План ${formatPercent(plan, 1)}</span><span>${denominatorLabel}</span></div>
    </div>`;
}

function renderFunnel() {
  const snapshot = selectedPeriod().funnelSnapshot;
  if (!snapshot || state.manager !== "all") {
    $("#funnelContent").innerHTML = `
      <div class="empty-state">
        <div class="empty-symbol">∅</div>
        <strong>События воронки недоступны</strong>
        <p>${state.manager !== "all" ? "Нет привязки лидов к менеджеру." : "В этом периоде нет снимка этапов лидов."}</p>
      </div>`;
    return;
  }

  const qualification = snapshot.qualified / snapshot.leads;
  const qualificationPlan = snapshot.plan.qualified / snapshot.plan.leads;
  const leadToSale = snapshot.sales / snapshot.leads;
  const leadToSalePlan = snapshot.plan.sales / snapshot.plan.leads;
  $("#funnelContent").innerHTML =
    funnelRow("Лид → Квалифицирован", qualification, qualificationPlan, `${snapshot.qualified} / ${snapshot.leads}`) +
    funnelRow("Лид → Продажа · приближённо", leadToSale, leadToSalePlan, `${snapshot.sales} / ${snapshot.leads}`) +
    `<div class="funnel-warning">Данные заполнены по ${new Date(snapshot.throughDate).toLocaleDateString("ru-RU")}. Продажи и лиды не связаны единым идентификатором. Встреча (${snapshot.meetings}) считается активностью и не входит в основные этапы.</div>`;
}

function renderTeam() {
  const period = selectedPeriod();
  const rows = period.team.map((manager) => {
    const margin = manager.grossProfit / manager.bookingValue;
    const highlighted = state.manager === manager.id;
    const deviation = manager.dataIssue ? "Распределение прибыли и себестоимость" : "Нет данных о лидах и дисциплине";
    return `
      <tr${highlighted ? ' class="selected-row"' : ""}>
        <td><strong>${manager.name}</strong></td>
        <td>${formatMoney(manager.grossProfit)}</td>
        <td>${manager.bookings}</td>
        <td>${formatPercent(margin, 2)}</td>
        <td class="na">Нужны когорты лидов</td>
        <td class="na">Нужны активности</td>
        <td><span class="status-cell ${manager.dataIssue ? "issue" : ""}">${deviation}</span></td>
      </tr>`;
  });
  $("#teamTable").innerHTML = rows.join("");
}

function renderDrivers() {
  const period = selectedPeriod();
  $("#driversList").innerHTML = period.destinations.map((destination) => `
    <div class="driver">
      <span title="${destination.name}">${destination.name}</span>
      <strong>${formatMoney(destination.grossProfit)}</strong>
      <small>${destination.bookings} бронирований · сумма ${formatMoney(destination.bookingValue)}</small>
    </div>`).join("");
}

function findAlert(alertId) {
  for (const period of Object.values(state.data.periods)) {
    const alert = period.alerts.find((item) => item.id === alertId);
    if (alert) return alert;
  }
  return null;
}

function openDrawer(alertId) {
  const alert = findAlert(alertId);
  if (!alert) return;
  $("#drawerSeverity").textContent = `${severityLabels[alert.severity] ?? alert.severity.toUpperCase()} · ${(typeLabels[alert.type] ?? alert.type).toUpperCase()}`;
  $("#drawerSeverity").style.color = alert.severity === "critical" ? "var(--danger)" : "var(--warning)";
  $("#drawerTitle").textContent = alert.title;
  $("#drawerObjects").textContent = alert.objects;
  $("#drawerImpact").textContent = alert.impact;
  $("#drawerEvidence").textContent = alert.evidence;
  $("#drawerAction").textContent = alert.action;
  $("#drawerBackdrop").hidden = false;
  $("#detailDrawer").classList.add("open");
  $("#detailDrawer").setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  $("#detailDrawer").classList.remove("open");
  $("#detailDrawer").setAttribute("aria-hidden", "true");
  window.setTimeout(() => { $("#drawerBackdrop").hidden = true; }, 240);
}

function render() {
  renderSummary();
  renderAttention();
  renderFunnel();
  renderTeam();
  renderDrivers();
}

function bindEvents() {
  $("#periodFilter").addEventListener("change", (event) => {
    state.period = event.target.value;
    state.manager = "all";
    renderManagerOptions();
    render();
  });

  $("#managerFilter").addEventListener("change", (event) => {
    state.manager = event.target.value;
    render();
  });

  document.addEventListener("click", (event) => {
    const row = event.target.closest("[data-alert-id]");
    const direct = event.target.closest("[data-open-alert]");
    if (row) openDrawer(row.dataset.alertId);
    if (direct) openDrawer(direct.dataset.openAlert);
  });

  $("#closeDrawer").addEventListener("click", closeDrawer);
  $("#drawerBackdrop").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeDrawer(); });

  $("#openDataPolicy").addEventListener("click", () => $("#dataDialog").showModal());
  $("#openForecastRequirements").addEventListener("click", () => $("#dataDialog").showModal());
  $("#closeDataPolicy").addEventListener("click", () => $("#dataDialog").close());

  document.querySelectorAll("a.nav-item").forEach((item) => {
    item.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((nav) => nav.classList.remove("active"));
      item.classList.add("active");
    });
  });
}

async function init() {
  try {
    const response = await fetch("data/dashboard.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
    renderManagerOptions();
    bindEvents();
    render();
  } catch (error) {
    document.body.innerHTML = `
      <main class="load-error">
        <p class="eyebrow">ОШИБКА ЗАГРУЗКИ ДАННЫХ</p>
        <h1>Не удалось загрузить данные дашборда</h1>
        <p>Запустите проект через локальный HTTP-сервер. ${String(error)}</p>
      </main>`;
  }
}

init();
