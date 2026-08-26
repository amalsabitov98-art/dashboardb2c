# 04. Information Architecture, Dashboard v1 and MVP

## 1. Information architecture

| Section | Primary question | v1 purpose |
| --- | --- | --- |
| Overview | What is happening and what needs action? | command center |
| Attention | What requires intervention now? | prioritized exception queue |
| Funnel | Where is commercial conversion leaking? | cohort conversion, velocity, ageing |
| Pipeline | Which active leads are at risk or unmanaged? | action table |
| Team | Which manager has what type of problem? | Result + Efficiency + Discipline |
| Forecast | Will the target be reached and why? | target, pace, forecast and drivers |
| Sources | Which channels produce qualified and profitable demand? | quality, SLA, conversion, GP/Lead |
| Lost Sales | Why are opportunities lost? | structured root cause and controllability |

Travel dimensions (`product`, `destination`, `departure`, `travellers`) are cross-cutting filters and drill dimensions. Do not create a separate giant Travel Analytics section.

No separate Reports section in v1. Primary screens may export their current filtered view later.

## 2. Overview hierarchy

Reading order:

1. `Target / Actual / Forecast / Gap / Required Pace`;
2. `Attention Required`;
3. `Funnel Health` and `Team Exceptions`;
4. `Business Drivers / What Changed` when data supports it.

### First 5 seconds

The ROP must understand:

- on-track/off-track;
- forecast or why it is unavailable;
- size of gap;
- number of critical/high issues.

### First 30 seconds

The ROP must understand:

- main forecast/performance drivers;
- biggest funnel problem;
- operational backlog;
- manager/source requiring attention.

### First 2 minutes

The ROP must be able to open an issue, inspect segment/manager, reach concrete lead/booking objects and choose an action.

## 3. Block specifications

### Block 1 - Sales Outcome & Pace

- **Question:** Where are we relative to plan?
- **Metrics:** target, actual, attainment, gap, required pace, trailing pace, weekly contribution; secondary bookings/revenue/margin.
- **Layout:** dominant horizontal comparison, not six equal KPI cards.
- **Visual:** progress/bullet comparison and compact trend.
- **Drill:** daily trend -> product/destination/manager contribution.
- **Actions:** set recovery focus; review target version.
- **Empty:** `Target not configured` with one setup action.
- **Loading:** stable skeleton preserving hierarchy.
- **Error/data quality:** `Actual is incomplete` with missing-record count and minimum-value notation.

### Block 2 - Forecast

- **Question:** If nothing changes, where will the period end?
- **Metrics:** expected, target gap, range if calibrated, change from previous snapshot, current/required pace.
- **Layout:** one expected outcome plus drivers.
- **Visual:** range band or compact trajectory; no gauge.
- **Drill:** driver -> segment/manager -> leads.
- **Actions:** change priorities, manager override with mandatory reason.
- **Empty:** `Forecast unavailable: daily GP/open pipeline history required`.
- **Error:** stale or low-confidence snapshot labeled explicitly.

### Block 3 - Attention Required

- **Question:** What needs my intervention now?
- **Metrics:** critical/high count, economic impact when known, objects affected.
- **Layout:** prioritized rows with severity, issue, evidence, objects, economic context.
- **Visual:** action queue, not cards.
- **Drill:** issue -> explanation -> manager/segment -> objects -> activity timeline.
- **Actions:** assign, reassign, comment, schedule, acknowledge, resolve, escalate.
- **Empty:** `No material exceptions under current rules`.
- **Error:** rules/data freshness indicator.

### Block 4 - Funnel Health

- **Question:** Where is result being lost?
- **Metrics:** transition conversion, baseline/plan delta, entered, converted, leakage, median/p90 duration.
- **Layout:** compact diagnostic table.
- **Visual:** horizontal stage rows/bars; no decorative funnel.
- **Drill:** transition -> source/product/manager contributors -> leads.
- **Actions:** inspect stage, assign root-cause review.
- **Empty:** show required events, not zero conversion.
- **Error:** cohort maturity or sample warning.

### Block 5 - Team Health

- **Question:** Which manager has what type of problem?
- **Metrics:** Result (bookings, GP, target), Efficiency (conversion, GP/Lead, cycle), Discipline (SLA, next step, overdue, data completeness).
- **Layout:** diagnostic table; no podium.
- **Visual:** status/delta cells and concise main deviation.
- **Drill:** manager -> metric -> stage/segment -> leads.
- **Actions:** coaching, rebalance leads/workload.
- **Empty:** preserve Result while marking Efficiency/Discipline `data unavailable`.
- **Error:** sample/mix warning.

### Block 6 - Business Drivers / What Changed

- **Question:** What is moving the result?
- **Metrics:** forecast change, pipeline movement, source/product/destination GP and conversion contribution.
- **Layout:** top positive/negative drivers.
- **Visual:** waterfall only when snapshot history exists; otherwise ranked contribution table.
- **Drill:** driver -> records.
- **Priority:** SHOULD; do not fake before history exists.

## 4. Global filters

Default visible filters:

- period (month/week/custom);
- manager;
- source;
- product type;
- destination.

Contextual filters inside relevant screens:

- funnel stage;
- booking/payment status;
- lost reason;
- departure month;
- risk state.

Every screen shows active filter context. Cohort metrics must display cohort definition and maturity.

## 5. Drill-down map

| Starting signal | Diagnosis | Segment | Owner | Object/action |
| --- | --- | --- | --- | --- |
| Target gap | outcome by day | product/destination/source | manager | bookings/leads and recovery action |
| Forecast deterioration | driver waterfall | stage/product/source | manager | impacted leads/offers |
| Offer -> Booking drop | transition delta | source/product/destination | manager | failed offers and timelines |
| Qualification drop | source quality | campaign/product | manager | created leads |
| SLA breach | channel/queue | source | manager | untouched leads and reassign |
| No next step | discipline rate | stage/product | manager | leads and schedule action |
| Margin deterioration | booking economics | product/destination/supplier | manager | bookings and cost lines |
| Customer payment risk | ageing/due bucket | product/departure | manager | bookings and payment timeline |
| Lost reason spike | controllability/category | product/destination/source | manager | lost leads and activities |

## 6. Weekly management layer

Weekly view contains:

- weekly target and actual for one chosen outcome metric;
- weekly gap and pace;
- contribution to monthly target;
- change vs previous comparable week;
- alerts created/resolved this week;
- stage conversion and backlog trend as diagnostics.

Do not sum Leads + Qualified + Meetings + Sales into one weekly total.

## 7. Data gaps

| Requirement | Есть сейчас | Нет | Где брать | Priority |
| --- | --- | --- | --- | --- |
| Booking economics | value, some cost/GP/payment totals | typed complete costs and payment history | booking/payment entry | Must |
| Stable IDs | none | lead, customer, booking, payment IDs | system-generated | Must |
| Stage history | no | entry/exit events | CRM workflow | Must |
| Activity history | daily aggregate only | object-level human/automation events | channel/manager logging | Must |
| Next action | no | type, due, owner, status | manager workflow | Must |
| Lost reasons | no | structured reason + stage/comment | close-lost workflow | Must |
| Source attribution | placeholder sheet | source/campaign per lead | intake/integrations | Must |
| Manager lead allocation | no | ownership history | assignment events | Must |
| Open pipeline | no | active leads/offers/value/expected GP | lead/offer model | Must |
| Forecast history | no | daily snapshots and final actual | forecast service | Should after event foundation |
| Marketing cost | placeholder zeros | spend by source/campaign | marketing platforms/finance | Should |
| Product/destination taxonomy | free text | canonical dictionaries/aliases | governed master data | Must |
| Customer payment due date | no | due schedule | booking/payment terms | Must if payment alerts included |
| Supplier payment due date | no | payable schedule | booking/finance | Should/Must if fulfilment risk |
| Cancellation events | only fields implied | event time/reason | booking workflow | Must |
| Availability | no | offer/product availability event | supplier/inventory process | Should |
| Repeat customer identity | names only | deduplicated customer ID | customer model | Later |

## 8. MVP scope

### MUST HAVE

- Overview with Target/Actual/Gap/Required Pace;
- basic forecast state and data-readiness handling;
- Attention Required;
- deterministic alerts;
- stage history and cohort-safe funnel diagnostics;
- Pipeline action table;
- next actions and overdue/no-next-step logic;
- manager Result/Efficiency/Discipline scorecard;
- source quality;
- structured lost reasons;
- booking economics and payment balances;
- drill-down to lead/booking;
- global period/manager/source/product/destination filters;
- data-quality states and audit history.

### SHOULD HAVE

- forecast snapshot change/history;
- pipeline movement waterfall;
- alert economic impact;
- stage-duration statistical baselines;
- manager trend/persistence;
- deeper destination/product economics;
- exports of current filtered view.

### LATER

- calibrated probability-to-book;
- normalized manager expected performance;
- scenario planning;
- anomaly detection/root-cause decomposition;
- natural-language analytics;
- conversation intelligence;
- prescriptive recommendations.

### DO NOT BUILD

- generic AI chatbot;
- decorative pie-chart dashboard;
- speedometer gauges;
- revenue-only leaderboard;
- opaque Pipeline Health score;
- activity vanity metrics;
- charts without drill-down;
- generic CRM replacement;
- tour-operator back office;
- supplier contracting;
- itinerary builder;
- accounting/HR/payroll system.

## 9. READY FOR DESIGN

- exception-first Overview hierarchy;
- canonical lead and financial lifecycles;
- entity boundaries and required audit events;
- KPI formulas and cohort rules;
- deterministic alert library and lifecycle;
- drill-down pattern;
- navigation and first-screen blocks;
- July 2026 aggregate prototype with explicit data-quality states.

## 10. NEEDS BUSINESS CONFIRMATION

1. Primary target metric: GP, booking value, bookings or another governed metric.
2. Whether July `40 x 250 = 10,000` is GP target despite the sheet labeling it revenue.
3. Exact qualified-lead checklist.
4. Channel-specific first-response SLAs.
5. Stage-age thresholds by product type.
6. Whether payment/cancellation ownership belongs to ROP.
7. Supplier outstanding: booking gross unpaid vs net supplier account balance.
8. Selling-day calendar and weekly target allocation.
9. Canonical product/destination dictionaries.
10. Manager commission logic and governance; it is not part of core dashboard until clarified.

## 11. DATA NOT CURRENTLY AVAILABLE

- lead-to-booking identity linkage;
- stage events and time in stage;
- meaningful human activity timeline;
- next actions and due dates;
- source/campaign attribution at lead level;
- structured lost reasons;
- offer versions and availability;
- open pipeline expected GP;
- daily GP and forecast snapshots;
- calibrated historical baselines;
- marketing spend by source/campaign;
- payment and cancellation events;
- manager lead mix for fair performance comparison.

