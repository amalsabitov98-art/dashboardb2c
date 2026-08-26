/* Воронка продаж Turon Tour.
   Один датасет, два экрана: РОП видит команду, менеджер — только себя. */

const state = {
  data: null,
  role: "rop",
  period: null,
  manager: null,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const money0 = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("ru-RU");

const fmtMoney = (v) => (v === null || v === undefined ? "—" : money0.format(v));
const fmtPct = (v, digits = 0) =>
  v === null || v === undefined
    ? "—"
    : new Intl.NumberFormat("ru-RU", { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);

const STAGE_COLORS = ["var(--stage-1)", "var(--stage-2)", "var(--stage-3)", "var(--stage-4)", "var(--stage-5)"];
const CAT_COLORS = ["var(--cat-1)", "var(--cat-2)", "var(--cat-3)", "var(--cat-4)", "var(--cat-5)", "var(--cat-6)"];

/* Цвет закреплён за менеджером, а не за его местом в рейтинге:
   фильтр не должен перекрашивать оставшихся. */
const managerColor = (id) => {
  const order = state.data.managers.map((m) => m.id);
  return CAT_COLORS[order.indexOf(id) % CAT_COLORS.length];
};

const managerName = (id) => state.data.managers.find((m) => m.id === id)?.name ?? id;

/* --- Модель воронки -------------------------------------------------------
   Этапы меряются достижением, а не текущим положением карточки: лид,
   доехавший до офиса и потом потерянный, всё равно прошёл этап «офис». */

const reachedInProgress = (l) => l.firstResponseMin !== null || l.stage === "won";
const reachedOffice = (l) => l.visitedOffice || l.stage === "won";
const isWon = (l) => l.stage === "won";

function funnelSteps(leads) {
  const inProgress = leads.filter(reachedInProgress);
  const office = leads.filter(reachedOffice);
  const won = leads.filter(isWon);
  return [
    { id: "new", label: "Новый лид", hint: "Заявка заведена", leads },
    { id: "in_progress", label: "В обработке", hint: "Дозвонились, ведём диалог", leads: inProgress },
    { id: "office", label: "Приехал в офис", hint: "Встреча состоялась", leads: office },
    { id: "won", label: "Продажа", hint: "Бронь оплачена", leads: won },
  ];
}

/* Потенциал этапа — сумма чеков лидов, которые до него дошли. */
const sumValue = (leads) => leads.reduce((acc, l) => acc + (l.value || 0), 0);
const sumProfit = (leads) => leads.reduce((acc, l) => acc + (l.profit || 0), 0);

function scopedLeads() {
  return state.data.leads.filter(
    (l) => l.period === state.period && (state.role === "rop" || l.manager === state.manager)
  );
}

/* --- Тултип ---------------------------------------------------------------- */

const tooltip = () => $("#tooltip");

function bindTooltip(el, html) {
  const show = (event) => {
    const tip = tooltip();
    tip.innerHTML = html;
    tip.classList.remove("is-hidden");
    const rect = tip.getBoundingClientRect();
    const x = Math.min(event.clientX + 14, window.innerWidth - rect.width - 12);
    const y = Math.min(event.clientY + 14, window.innerHeight - rect.height - 12);
    tip.style.left = `${Math.max(12, x)}px`;
    tip.style.top = `${Math.max(12, y)}px`;
  };
  const hide = () => tooltip().classList.add("is-hidden");
  el.classList.add("hit");
  el.addEventListener("mousemove", show);
  el.addEventListener("mouseleave", hide);
  // Клавиатура показывает то же, что и наведение.
  el.tabIndex = 0;
  el.addEventListener("focus", (e) => {
    const box = el.getBoundingClientRect();
    show({ clientX: box.left + box.width / 2, clientY: box.bottom });
  });
  el.addEventListener("blur", hide);
}

/* --- KPI ------------------------------------------------------------------- */

function renderKpi() {
  const leads = scopedLeads();
  const steps = funnelSteps(leads);
  const won = steps[3].leads;
  const conv = leads.length ? won.length / leads.length : null;
  const profit = sumProfit(won);
  const revenue = sumValue(won);
  const lost = leads.filter((l) => l.stage === "lost");
  const openLeads = leads.filter((l) => !["won", "lost"].includes(l.stage));

  const cards = [
    { label: "Лидов за период", value: num.format(leads.length), note: "Смоделировано — нужен ввод лидов", modelled: true },
    { label: "Продаж", value: num.format(won.length), note: "Факт из Excel" },
    { label: "Конверсия лид → продажа", value: fmtPct(conv, 1), note: conv >= 0.25 ? "Выше ориентира 25%" : "Ниже ориентира 25%", tone: conv >= 0.25 ? "good" : "bad" },
    { label: "Оборот по продажам", value: fmtMoney(revenue), note: "Факт из Excel" },
    { label: "Прибыль", value: fmtMoney(profit), note: revenue ? `Маржа ${fmtPct(profit / revenue, 1)}` : "—" },
    { label: "Прибыль на один лид", value: leads.length ? fmtMoney(Math.round(profit / leads.length)) : "—", note: `${openLeads.length} в работе, ${lost.length} потеряно` },
  ];

  $("#kpiRow").innerHTML = cards
    .map(
      (c) => `
      <div class="kpi${c.modelled ? " modelled" : ""}">
        <span>${c.label}</span>
        <strong>${c.value}</strong>
        <small class="${c.tone ?? ""}">${c.note}</small>
      </div>`
    )
    .join("");
}

/* --- Воронка --------------------------------------------------------------- */

function renderFunnel() {
  const leads = scopedLeads();
  const steps = funnelSteps(leads);
  const top = steps[0].leads.length || 1;
  const host = $("#funnelChart");
  host.innerHTML = "";

  steps.forEach((step, i) => {
    const count = step.leads.length;
    const width = (count / top) * 100;
    const value = sumValue(step.leads);

    const row = document.createElement("div");
    row.className = "stage-bar";
    // Метка внутри полосы только если помещается, иначе — за её концом.
    const inside = width > 22;
    row.innerHTML = `
      <div class="stage-bar-label">${step.label}<small>${step.hint}</small></div>
      <div class="stage-bar-track">
        <div class="stage-bar-fill" style="width:${width}%;background:${STAGE_COLORS[i]}"></div>
        <div class="stage-bar-value ${inside ? "inside" : "outside"}"
             style="${inside ? `left:calc(${width}% - 10px);transform:translate(-100%,-50%)` : `left:calc(${width}% + 10px)`}">
          ${num.format(count)}
        </div>
      </div>
      <div class="stage-bar-side">${fmtMoney(value)}<small>потенциал этапа</small></div>`;
    bindTooltip(
      row,
      `<strong>${step.label}</strong>
       <div>Дошло лидов: <b>${num.format(count)}</b></div>
       <div>Доля от входа: <b>${fmtPct(count / top, 1)}</b></div>
       <div>Сумма чеков: <b>${fmtMoney(value)}</b></div>`
    );
    host.appendChild(row);

    const next = steps[i + 1];
    if (!next) return;
    const nextCount = next.leads.length;
    const conv = count ? nextCount / count : 0;
    const lostMoney = value - sumValue(next.leads);
    const tone = conv >= 0.6 ? "" : conv >= 0.4 ? "leak" : "leak-critical";

    const drop = document.createElement("div");
    drop.className = "stage-drop";
    drop.innerHTML = `
      <div class="stage-drop-text ${tone}">переход <b>${fmtPct(conv, 0)}</b></div>
      <div class="stage-drop-line"></div>
      <div class="stage-drop-money">−${fmtMoney(lostMoney)}</div>`;
    host.appendChild(drop);
  });

  // Табличная версия — тот же набор чисел без опоры на цвет.
  $("#funnelTable").innerHTML = `
    <table>
      <thead><tr><th>Этап</th><th>Дошло лидов</th><th>Доля от входа</th><th>Переход дальше</th><th>Потенциал</th></tr></thead>
      <tbody>
        ${steps
          .map((s, i) => {
            const next = steps[i + 1];
            const conv = next && s.leads.length ? next.leads.length / s.leads.length : null;
            return `<tr>
              <td>${s.label}</td>
              <td>${num.format(s.leads.length)}</td>
              <td>${fmtPct(s.leads.length / top, 1)}</td>
              <td>${conv === null ? "—" : fmtPct(conv, 0)}</td>
              <td>${fmtMoney(sumValue(s.leads))}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>`;

  const worst = steps
    .slice(0, 3)
    .map((s, i) => ({ from: s.label, to: steps[i + 1].label, conv: s.leads.length ? steps[i + 1].leads.length / s.leads.length : 1 }))
    .sort((a, b) => a.conv - b.conv)[0];
  $("#funnelTitle").textContent =
    state.role === "manager" ? `Моя воронка — ${managerName(state.manager)}` : "Воронка команды";
  $("#funnel .panel-heading p").textContent = worst
    ? `Самый узкий переход: ${worst.from} → ${worst.to} (${fmtPct(worst.conv, 0)})`
    : "";
}

/* --- Текущий пайплайн ------------------------------------------------------ */

function renderPipeline() {
  const leads = scopedLeads();
  const openStages = [
    { id: "new", label: "Новый лид", color: "var(--stage-1)" },
    { id: "no_answer", label: "Не поднял трубку", color: "var(--st-serious)" },
    { id: "in_progress", label: "В обработке", color: "var(--stage-3)" },
    { id: "office", label: "Приехал в офис", color: "var(--stage-4)" },
    { id: "rework", label: "Обработать заново", color: "var(--st-warning)" },
    { id: "lost", label: "Потерянный", color: "var(--st-critical)" },
  ];

  $("#pipelineList").innerHTML = openStages
    .map((s) => {
      const rows = leads.filter((l) => l.stage === s.id);
      return `<div class="stage-list-row">
        <span class="stage-dot" style="background:${s.color}"></span>
        <span class="name">${s.label}</span>
        <span class="count">${num.format(rows.length)}</span>
        <span class="money">${fmtMoney(sumValue(rows))}</span>
      </div>`;
    })
    .join("");
}

/* --- Скорость реакции ------------------------------------------------------ */

function renderSla() {
  const leads = scopedLeads();
  const answered = leads.filter((l) => l.firstResponseMin !== null);
  const median = (arr) => {
    if (!arr.length) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const med = median(answered.map((l) => l.firstResponseMin));

  const buckets = [
    { label: "до 15 мин", test: (v) => v <= 15 },
    { label: "15 — 60 мин", test: (v) => v > 15 && v <= 60 },
    { label: "1 — 4 часа", test: (v) => v > 60 && v <= 240 },
    { label: "больше 4 часов", test: (v) => v > 240 },
  ];
  const noAnswer = leads.length - answered.length;
  const max = Math.max(...buckets.map((b) => answered.filter((l) => b.test(l.firstResponseMin)).length), noAnswer, 1);

  const bars = buckets
    .map((b) => {
      const n = answered.filter((l) => b.test(l.firstResponseMin)).length;
      const won = answered.filter((l) => b.test(l.firstResponseMin) && isWon(l)).length;
      return `<div class="sla-bar">
        <span>${b.label}</span>
        <div class="track"><b style="width:${(n / max) * 100}%;background:var(--stage-3)"></b></div>
        <div class="val">${num.format(n)} · ${n ? fmtPct(won / n, 0) : "—"}</div>
      </div>`;
    })
    .join("");

  $("#slaBlock").innerHTML = `
    <div class="sla-figure"><strong>${med === null ? "—" : `${num.format(med)} мин`}</strong><span>медиана до первого ответа</span></div>
    <div class="sla-bars">
      ${bars}
      <div class="sla-bar">
        <span>не дозвонились</span>
        <div class="track"><b style="width:${(noAnswer / max) * 100}%;background:var(--st-critical)"></b></div>
        <div class="val">${num.format(noAnswer)} · 0 %</div>
      </div>
    </div>
    <p class="sla-note">Вторая цифра в строке — конверсия в продажу для лидов этой группы. ${
      noAnswer
        ? `${num.format(noAnswer)} лидов не получили ни одного ответа — это ${fmtMoney(
            sumValue(leads.filter((l) => l.firstResponseMin === null))
          )} нетронутого потенциала.`
        : "Все лиды получили ответ."
    }</p>`;
}

/* --- Команда (только РОП) --------------------------------------------------- */

function renderTeam() {
  const leads = state.data.leads.filter((l) => l.period === state.period);
  const managers = state.data.managers.filter((m) => leads.some((l) => l.manager === m.id));

  const rows = managers
    .map((m) => {
      const own = leads.filter((l) => l.manager === m.id);
      const steps = funnelSteps(own);
      const [all, inProgress, office, won] = steps.map((s) => s.leads.length);
      return {
        m,
        all,
        answerRate: all ? inProgress / all : 0,
        toOffice: inProgress ? office / inProgress : 0,
        close: office ? won / office : 0,
        total: all ? won / all : 0,
        won,
        profit: sumProfit(steps[3].leads),
      };
    })
    .sort((a, b) => b.total - a.total);

  const avg = (key) => rows.reduce((acc, r) => acc + r[key], 0) / (rows.length || 1);
  const cls = (v, base) => (v < base * 0.75 ? "cell-bad" : v > base * 1.15 ? "cell-good" : "");

  $("#teamTable").innerHTML = `
    <thead><tr>
      <th>Менеджер</th><th>Лидов</th><th>Дозвон</th><th>→ Офис</th><th>Закрытие</th><th>Лид → продажа</th><th>Продаж</th><th>Прибыль</th>
    </tr></thead>
    <tbody>
      ${rows
        .map(
          (r) => `<tr>
            <td><span class="cell-name"><i style="background:${managerColor(r.m.id)}"></i>${r.m.name}</span></td>
            <td>${num.format(r.all)}</td>
            <td class="${cls(r.answerRate, avg("answerRate"))}">${fmtPct(r.answerRate, 0)}</td>
            <td class="${cls(r.toOffice, avg("toOffice"))}">${fmtPct(r.toOffice, 0)}</td>
            <td class="${cls(r.close, avg("close"))}">${fmtPct(r.close, 0)}</td>
            <td class="${cls(r.total, avg("total"))}">${fmtPct(r.total, 1)}</td>
            <td>${num.format(r.won)}</td>
            <td>${fmtMoney(r.profit)}</td>
          </tr>`
        )
        .join("")}
      <tr>
        <td class="cell-muted">Среднее по команде</td>
        <td class="cell-muted">${num.format(Math.round(avg("all")))}</td>
        <td class="cell-muted">${fmtPct(avg("answerRate"), 0)}</td>
        <td class="cell-muted">${fmtPct(avg("toOffice"), 0)}</td>
        <td class="cell-muted">${fmtPct(avg("close"), 0)}</td>
        <td class="cell-muted">${fmtPct(avg("total"), 1)}</td>
        <td class="cell-muted">${num.format(rows.reduce((a, r) => a + r.won, 0))}</td>
        <td class="cell-muted">${fmtMoney(rows.reduce((a, r) => a + r.profit, 0))}</td>
      </tr>
    </tbody>`;

  const weakest = [...rows].sort((a, b) => a.answerRate - b.answerRate)[0];
  $("#teamHint").textContent = weakest
    ? `Красным отмечено отставание больше чем на четверть от среднего по команде. Самый слабый дозвон — ${weakest.m.name}: ${fmtPct(
        weakest.answerRate,
        0
      )} против ${fmtPct(avg("answerRate"), 0)} по команде.`
    : "";
}

/* --- Очередь менеджера ------------------------------------------------------ */

function renderQueue() {
  const leads = scopedLeads().filter((l) => !["won", "lost"].includes(l.stage));
  const stageLabel = Object.fromEntries(state.data.stages.map((s) => [s.id, s.label]));

  // Приоритет = деньги × срочность этапа × сколько мы уже молчим.
  const stageWeight = { office: 3, in_progress: 2.2, rework: 1.4, no_answer: 1.2, new: 2.6 };
  const scored = leads
    .map((l) => ({ ...l, score: (l.value || 0) * (stageWeight[l.stage] ?? 1) * (1 + l.daysInStage / 7) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const priority = (l) => {
    if (l.stage === "new" || l.daysInStage >= 14) return "hot";
    return l.daysInStage >= 5 ? "warm" : "cold";
  };
  const priorityLabel = { hot: "СРОЧНО", warm: "СЕГОДНЯ", cold: "МОЖНО ЖДАТЬ" };

  $("#queueCount").textContent = `${leads.length} КАРТОЧЕК В РАБОТЕ`;
  $("#queueTable").innerHTML = `
    <thead><tr>
      <th>Приоритет</th><th>Лид</th><th>Этап</th><th>Направление</th><th>Чек</th><th>Дней без движения</th><th>Касаний</th>
    </tr></thead>
    <tbody>
      ${scored
        .map((l) => {
          const p = priority(l);
          return `<tr>
            <td><span class="priority ${p}">${priorityLabel[p]}</span></td>
            <td>${l.client}</td>
            <td>${stageLabel[l.stage]}</td>
            <td class="cell-muted">${l.destination}</td>
            <td>${fmtMoney(l.value)}</td>
            <td class="${l.daysInStage >= 7 ? "cell-bad" : ""}">${l.daysInStage}</td>
            <td>${l.touches}</td>
          </tr>`;
        })
        .join("")}
    </tbody>`;
}

/* --- Потери и источники ----------------------------------------------------- */

function renderLosses() {
  const leads = scopedLeads();
  const lost = leads.filter((l) => l.stage === "lost");
  const labels = Object.fromEntries(state.data.lostReasons.map((r) => [r.id, r.label]));

  const rows = state.data.lostReasons
    .map((r) => {
      const own = lost.filter((l) => l.lostReason === r.id);
      return { label: r.label, count: own.length, value: sumValue(own) };
    })
    .filter((r) => r.count)
    .sort((a, b) => b.count - a.count);

  const max = Math.max(...rows.map((r) => r.count), 1);
  // Одна серия — один цвет; длина полосы уже кодирует величину.
  $("#lossChart").innerHTML = rows
    .map((r) => {
      const id = `loss-${r.label}`;
      return `<div class="bar-row" data-tip="${encodeURIComponent(
        `<strong>${r.label}</strong><div>Лидов: <b>${num.format(r.count)}</b></div><div>Упущено: <b>${fmtMoney(r.value)}</b></div><div>Доля потерь: <b>${fmtPct(
          r.count / (lost.length || 1),
          0
        )}</b></div>`
      )}" id="${id}">
        <span class="bar-label">${r.label}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(r.count / max) * 100}%;background:var(--stage-3)"></div></div>
        <span class="bar-value"><b>${num.format(r.count)}</b> · ${fmtMoney(r.value)}</span>
      </div>`;
    })
    .join("");

  $("#lossTable").innerHTML = `
    <table><thead><tr><th>Причина</th><th>Лидов</th><th>Доля</th><th>Упущено</th></tr></thead>
    <tbody>${rows
      .map(
        (r) =>
          `<tr><td>${r.label}</td><td>${num.format(r.count)}</td><td>${fmtPct(r.count / (lost.length || 1), 0)}</td><td>${fmtMoney(
            r.value
          )}</td></tr>`
      )
      .join("")}</tbody></table>`;

  // Источники
  const srcRows = state.data.sources
    .map((s) => {
      const own = leads.filter((l) => l.source === s.id);
      const won = own.filter(isWon);
      return { label: s.label, count: own.length, conv: own.length ? won.length / own.length : 0, profit: sumProfit(won) };
    })
    .filter((r) => r.count)
    .sort((a, b) => b.count - a.count);

  const srcMax = Math.max(...srcRows.map((r) => r.count), 1);
  $("#sourceChart").innerHTML = srcRows
    .map(
      (r) => `<div class="bar-row" data-tip="${encodeURIComponent(
        `<strong>${r.label}</strong><div>Лидов: <b>${num.format(r.count)}</b></div><div>Конверсия: <b>${fmtPct(
          r.conv,
          1
        )}</b></div><div>Прибыль: <b>${fmtMoney(r.profit)}</b></div>`
      )}">
        <span class="bar-label">${r.label}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(r.count / srcMax) * 100}%;background:var(--stage-3)"></div></div>
        <span class="bar-value"><b>${num.format(r.count)}</b> · ${fmtPct(r.conv, 0)}</span>
      </div>`
    )
    .join("");

  $("#sourceTable").innerHTML = `
    <table><thead><tr><th>Источник</th><th>Лидов</th><th>Конверсия</th><th>Прибыль</th></tr></thead>
    <tbody>${srcRows
      .map((r) => `<tr><td>${r.label}</td><td>${num.format(r.count)}</td><td>${fmtPct(r.conv, 1)}</td><td>${fmtMoney(r.profit)}</td></tr>`)
      .join("")}</tbody></table>`;

  $$("[data-tip]").forEach((el) => bindTooltip(el, decodeURIComponent(el.dataset.tip)));
}

/* --- Таргет и комиссия ------------------------------------------------------ */

function renderPayroll() {
  const period = state.data.periods.find((p) => p.id === state.period);
  $("#payrollNote").textContent = `Расчёт из Excel: комиссия 50% от прибыли минус вычет таргета. ${period.targetNote}`;

  const line = (label, value) => `<div class="row"><span>${label}</span><b>${value}</b></div>`;

  if (state.role === "manager") {
    const p = state.data.managers.find((m) => m.id === state.manager)?.payroll?.[state.period];
    $("#payrollTitle").textContent = "Моя зарплата за период";
    if (!p) {
      $("#payrollBody").innerHTML = `<p class="microcopy">За этот период расчёта по менеджеру в отчёте нет.</p>`;
      return;
    }
    // Ступени берутся из фактического разброса выплат по команде.
    const all = state.data.managers
      .map((m) => m.payroll?.[state.period]?.payout)
      .filter((v) => v !== undefined && v !== null)
      .sort((a, b) => a - b);
    const nextStep = all.find((v) => v > p.payout);

    $("#payrollBody").innerHTML = `
      <div class="payout-hero"><span>К выплате</span><strong>${fmtMoney(p.payout)}</strong></div>
      <div class="payroll-grid">
        <div class="payroll-card">
          <h3>Как посчитано</h3>
          ${line("Продаж", num.format(p.sales))}
          ${line("Прибыль", fmtMoney(p.profit))}
          ${line("Комиссия 50%", fmtMoney(p.commission))}
          ${line("Вычет таргета", `−${fmtMoney(p.target_cost)}`)}
          <div class="row total"><span>К выплате</span><b>${fmtMoney(p.payout)}</b></div>
        </div>
        <div class="payroll-card">
          <h3>Что даст рост</h3>
          ${line("Прибыль на одну продажу", fmtMoney(Math.round(p.profit / (p.sales || 1))))}
          ${line("Одна такая продажа сверху", `+${fmtMoney(Math.round(p.profit / (p.sales || 1) / 2))} к выплате`)}
          ${nextStep ? line("До следующего результата в команде", `+${fmtMoney(Math.round(nextStep - p.payout))}`) : line("Позиция в команде", "Лучший результат периода")}
        </div>
      </div>`;
    return;
  }

  $("#payrollTitle").textContent = "Таргет и комиссия команды";
  const rows = state.data.managers
    .map((m) => ({ m, p: m.payroll?.[state.period] }))
    .filter((r) => r.p)
    .sort((a, b) => b.p.payout - a.p.payout);

  $("#payrollBody").innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>Менеджер</th><th>Продаж</th><th>Прибыль</th><th>Комиссия 50%</th><th>Вычет таргета</th><th>К выплате</th><th>Прибыль на продажу</th></tr></thead>
      <tbody>
        ${rows
          .map(
            ({ m, p }) => `<tr>
              <td><span class="cell-name"><i style="background:${managerColor(m.id)}"></i>${m.name}</span></td>
              <td>${num.format(p.sales)}</td>
              <td>${fmtMoney(p.profit)}</td>
              <td>${fmtMoney(p.commission)}</td>
              <td>−${fmtMoney(p.target_cost)}</td>
              <td><b>${fmtMoney(p.payout)}</b></td>
              <td class="cell-muted">${fmtMoney(Math.round(p.profit / (p.sales || 1)))}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table></div>`;
}

/* --- Качество данных -------------------------------------------------------- */

function renderQuality() {
  const issues = state.data.dataQuality.filter(
    (q) => q.period === state.period && (state.role === "rop" || q.manager === state.manager)
  );
  const host = $("#qualityList");
  if (!issues.length) {
    host.innerHTML = `<p class="microcopy">${
      state.role === "manager" ? "В твоих сделках за период проблем не найдено." : "За этот период проблем не найдено."
    }</p>`;
    return;
  }
  host.innerHTML = issues
    .map(
      (q) => `<div class="attention-row">
        <span class="severity ${q.severity === "high" ? "critical" : "medium"}">${q.severity === "high" ? "КРИТИЧНО" : "СРЕДНЕ"}</span>
        <div class="attention-title"><strong>${q.title}</strong><small>${q.detail}</small></div>
      </div>`
    )
    .join("");
}

/* --- Оркестрация ------------------------------------------------------------ */

function applyRoleVisibility() {
  $$("[data-role]").forEach((el) => el.classList.toggle("is-hidden", el.dataset.role !== state.role));
  $("#managerFilterWrap").classList.toggle("is-hidden", state.role !== "manager");
  $("#navRoleLabel").textContent = state.role === "rop" ? "Экран РОПа" : `Экран менеджера`;
  $("#pageEyebrow").textContent = state.role === "rop" ? "РУКОВОДИТЕЛЬ ОТДЕЛА ПРОДАЖ" : "МЕНЕДЖЕР ПО ПРОДАЖАМ";
  $("#pageTitle").textContent = state.role === "rop" ? "Где теряются сделки" : "Мой день и мои деньги";
}

function render() {
  applyRoleVisibility();
  $("#navPeriodLabel").textContent = state.data.periods.find((p) => p.id === state.period).label;
  renderKpi();
  renderFunnel();
  renderPipeline();
  renderSla();
  renderLosses();
  renderPayroll();
  renderQuality();
  if (state.role === "rop") renderTeam();
  else renderQueue();
}

function bindControls() {
  $("#roleFilter").addEventListener("change", (e) => {
    state.role = e.target.value;
    render();
  });
  $("#periodFilter").addEventListener("change", (e) => {
    state.period = e.target.value;
    populateManagers();
    render();
  });
  $("#managerFilter").addEventListener("change", (e) => {
    state.manager = e.target.value;
    render();
  });

  $$("[data-table-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const table = document.getElementById(btn.dataset.tableToggle);
      const chart = table.previousElementSibling;
      const showTable = table.classList.contains("is-hidden");
      table.classList.toggle("is-hidden", !showTable);
      chart.classList.toggle("is-hidden", showTable);
      btn.textContent = showTable ? "Графиком" : "Таблицей";
    });
  });

  const closePolicy = () => {
    $("#policyDrawer").classList.remove("open");
    $("#policyDrawer").setAttribute("aria-hidden", "true");
    $("#policyBackdrop").classList.add("is-hidden");
  };
  $("#openDataPolicy").addEventListener("click", () => {
    $("#policyDrawer").classList.add("open");
    $("#policyDrawer").setAttribute("aria-hidden", "false");
    $("#policyBackdrop").classList.remove("is-hidden");
  });
  $("#policyClose").addEventListener("click", closePolicy);
  $("#policyBackdrop").addEventListener("click", closePolicy);
  document.addEventListener("keydown", (e) => e.key === "Escape" && closePolicy());
}

/* Менеджеры зависят от периода: в мае Шахнозы и Мадины ещё не было. */
function populateManagers() {
  const present = state.data.managers.filter((m) => state.data.leads.some((l) => l.period === state.period && l.manager === m.id));
  $("#managerFilter").innerHTML = present.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
  if (!present.some((m) => m.id === state.manager)) state.manager = present[0]?.id ?? null;
  $("#managerFilter").value = state.manager;
}

async function init() {
  const response = await fetch("data/funnel.json");
  if (!response.ok) throw new Error(`Не удалось загрузить данные: ${response.status}`);
  state.data = await response.json();

  state.period = state.data.periods[state.data.periods.length - 1].id;
  $("#periodFilter").innerHTML = [...state.data.periods]
    .reverse()
    .map((p) => `<option value="${p.id}">${p.label}</option>`)
    .join("");
  $("#periodFilter").value = state.period;
  populateManagers();

  $("#dataNote").textContent = `${state.data.meta.factNote} Верхние этапы воронки смоделированы.`;
  $("#policyFact").textContent = state.data.meta.factNote;
  $("#policyModel").textContent = state.data.meta.modelNote;

  bindControls();
  render();
}

init().catch((error) => {
  document.body.innerHTML = `<div class="load-error">
    <h1>Дашборд не загрузился</h1>
    <p>${error.message}</p>
    <p>Страница читает <code>data/funnel.json</code> по сети, поэтому её нужно открывать через веб-сервер, а не как локальный файл.</p>
  </div>`;
});
