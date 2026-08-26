# 03. KPI, Alert and Forecast Specification

## 1. KPI hierarchy

### Level 1 - Executive signals

Maximum 5-8 signals on Overview:

1. Target / Actual / Attainment;
2. Forecast vs Target;
3. Gap + Required Pace vs Current Pace;
4. Gross Profit / Margin;
5. Bookings;
6. Core Funnel Health;
7. Pipeline Coverage;
8. Attention Required with economic impact.

`Attention Required` is an action block, not a decorative KPI card.

### Level 2 - Diagnostic

Stage conversion, qualification, lead-to-booking, stage duration, source quality, manager efficiency, response SLA, GP/booking, GP/lead, lost reasons, ageing and no-next-step rate.

### Level 3 - Operational

Concrete leads/bookings: unanswered, overdue, stale, stuck, hot idle, no-next-step, payment risk, cancellation risk and data-quality exceptions.

## 2. KPI dictionary

| KPI | Business meaning | Exact formula | Period/cohort logic | Edge cases |
| --- | --- | --- | --- | --- |
| Target Actual | realized result for target metric | `SUM(metric for qualifying records in period)` | booked_at for bookings; payment time for cash; target metric must be explicit | cancelled/reversed records excluded or netted by policy |
| Target Attainment | plan completion | `Actual / Target` | same metric, currency and period | target 0 -> N/A |
| Gap | remaining target | `Target - Actual` | same period | can be negative when over target |
| Remaining Gap | work still required | `MAX(Target - Actual, 0)` | same period | zero above target |
| Required Daily Pace | daily result needed | `Remaining Gap / Remaining Selling Days` | configured selling calendar | 0 days -> N/A/period closed |
| Current Pace | recent execution speed | `Actual over trailing N selling days / N` | default trailing 7 selling days | show window and missing days |
| Weekly Pace | contribution to month | `Actual in week` plus `weekly actual / weekly target` | ISO/business week intersected with month | do not sum heterogeneous funnel counts |
| Booking Value | commercial volume | `SUM(booking_value)` | booked cohort | currency normalization required |
| Gross Profit | economic contribution | `SUM(booking_value - confirmed direct_cost)` | booked cohort | pending costs -> value is incomplete/minimum |
| Margin | economic quality | `Gross Profit / Booking Value` | same filtered booking set | pending cost -> incomplete flag |
| Bookings | confirmed sales count | `COUNT(DISTINCT booking_id)` | booked_at in period | incomplete/pre-booking deposit excluded |
| Travellers | passenger/customer volume | `SUM(travellers_count)` | same booking set | cancelled policy explicit |
| Average Booking Value | ticket/mix | `Booking Value / Bookings` | same booking set | zero bookings -> N/A |
| GP / Booking | profit quality | `Gross Profit / Bookings` | same booking set | pending cost -> incomplete |
| GP / Traveller | group-size normalized economics | `Gross Profit / Travellers` | same booking set | zero travellers -> N/A |
| Customer Outstanding | receivable | `SUM(MAX(booking_value - confirmed inbound payments + refunds, 0))` | active bookings as-of snapshot | overpayment shown separately |
| Supplier Outstanding | payable | `SUM(MAX(direct_cost - confirmed outbound supplier payments, 0))` | active bookings as-of snapshot | supplier credit shown separately; net account balance optional |
| Lead -> Qualified | demand quality | `leads first entering QUALIFIED / leads created` | created cohort with maturity window | open/unmatured cohort labeled |
| Qualified -> Offer | execution/fit | `qualified leads entering OFFER / leads entering QUALIFIED` | stage-entry cohort | stage skips separately reported |
| Offer -> Booking | offer effectiveness | `offered leads eventually BOOKED / leads entering OFFER` | stage-entry cohort with maturity | open cohort separated |
| Lead -> Booking | end-to-end conversion | `created leads eventually BOOKED / created leads` | created cohort | never divide period sales by unrelated period leads |
| Median Stage Duration | typical stage time | median(`exited_at - entered_at`) | stage-entry cohort | open leads use ageing, not completed duration |
| p90 Stage Duration | long-tail process | p90(`exited_at - entered_at`) | sufficient sample by stage/product | low sample -> N/A |
| First Human Response | speed to meaningful contact | first meaningful human outbound/response time - lead created_at | created cohort, channel-specific | automation excluded |
| Response SLA | process compliance | `leads responded within configured SLA / eligible leads` | created cohort | SLA thresholds need validation |
| No Next Step Rate | pipeline controllability | `active leads without future active NextAction / active leads` | current snapshot | stages exempted only by explicit rule |
| Overdue Follow-up Rate | execution discipline | `active overdue NextActions / active leads requiring follow-up` | current snapshot | completed/cancelled actions excluded |
| Pipeline Coverage | expected active opportunity vs gap | `Expected GP from period-fit active pipeline / Remaining Gap` | target period fit | gap <= 0 -> coverage N/A/secured |
| Cancellation Rate | won result reversal | `cancelled confirmed bookings / confirmed bookings` | booked cohort or cancellation period, labeled | both views must not be mixed |
| Source Qualification | source quality | `qualified created leads / created leads by source` | created cohort | duplicates/spam shown separately |
| Source GP / Lead | end-to-end source economics | `GP from attributable bookings / leads created by source` | mature created cohort | attribution and maturity required |
| Forecast Error | model quality | `ABS(forecast - final actual)` | stored snapshot at days-to-close | final actual required |
| Forecast Bias | systematic over/under estimate | `forecast - final actual` | snapshot history | segment and horizon tracked |

## 3. Current metrics that must not be presented as valid KPI

- July `Sales / July Leads` from two independent files.
- `Meeting -> Sale` as stage conversion.
- Source ROI `(Revenue - Spend) / Spend` presented as profit ROI.
- Final July margin without an incomplete-cost warning.
- Manager efficiency when manager lead allocation and stage history are absent.
- Forecast probability before historical calibration.

## 4. Forecast v1

No ML in v1.

### Component A - Run Rate

`Forecast_RR = Actual + Trailing Pace x Remaining Selling Days`

Default trailing window: 7 selling days. If weekday seasonality is material, use same-weekday adjustment.

### Component B - Historical Pacing

`Forecast_HP = Actual / Historical Share Completed at Same Selling-Day Index`

Requires at least 6-12 comparable months and consistent target metric.

### Component C - Current Pipeline

`Forecast_Pipeline = Actual + SUM(Expected GP of period-fit active leads x calibrated probability)`

Until probabilities are calibrated, use transparent stage baselines approved by business and label them as rules, not AI.

### Component D - Future Lead Inflow

For short-cycle B2C travel:

`Expected future wins = expected remaining leads x qualification rate x booking conversion x GP/booking`

This component is disabled until stable lead history exists.

### MVP output

- Expected;
- Target;
- Gap;
- Required Pace;
- Current Pace;
- Change since previous snapshot;
- top drivers;
- data confidence.

For current supplied files, forecast must render an empty/data-required state because daily GP history, open pipeline and forecast snapshots do not exist.

## 5. Alert severity

Transparent model:

`Severity = Urgency x Economic Impact x Recoverability x Confidence`

No magic AI score. Each component and rule version must be inspectable.

Suggested levels:

- **Critical:** immediate preventable loss/target risk with high impact or compliance breach;
- **High:** material recoverable risk requiring action in current management cycle;
- **Medium:** meaningful deterioration or data quality issue requiring scheduled review;
- **Low/Info:** not shown in default Attention queue.

## 6. Deterministic alert catalog

| Alert | Trigger v1 | Severity | Explanation | Drill-down | Management action |
| --- | --- | --- | --- | --- | --- |
| New lead untouched | no meaningful human activity after channel SLA | Critical/High | inbound demand not processed | source -> manager -> leads | reassign/capacity fix |
| First response SLA breach | first human response > configured threshold | High | early process failure | channel -> manager -> leads | routing/coaching |
| Unanswered hot lead | qualified/high intent with failed contact and no recovery action | Critical | high opportunity cost | lead | immediate intervention |
| No next step | active lead has no future active action | High | pipeline not manageable | manager -> leads | assign actions |
| Overdue follow-up | due_at < now and action active | Medium/High | broken execution commitment | manager -> leads | clear backlog |
| Stale hot lead | inactivity > stage/product threshold | High | preventable cooling | leads | recovery outreach |
| Abnormal stage ageing | age > max(business SLA, historical p80/p90) | High | bottleneck | stage -> manager -> leads | process review |
| Conversion drop | rolling cohort conversion materially below baseline with sufficient sample | High | systemic deterioration | stage -> source/manager/product -> leads | root-cause review |
| Manager conversion drop | manager below own/team baseline, persistent, sufficient sample | High | coaching candidate | manager -> stage -> leads | coaching |
| Response SLA drop | SLA compliance below threshold | High | capacity/routing problem | channel -> manager | rebalance |
| New lead backlog spike | untouched count and age rising | Critical | current demand at risk | source -> manager | reassign capacity |
| Required pace unachievable | required pace > historical p90 achievable pace | Critical | target miss risk | forecast drivers | recovery plan |
| Pipeline coverage low | expected period-fit pipeline / gap below approved threshold | High | insufficient opportunity | stage/source -> leads | acquisition/revival |
| Forecast deteriorated | snapshot delta below material threshold | Critical/High | direct target risk | driver waterfall -> objects | change priorities |
| High-value slipping | expected booking date moved beyond period | High | forecast loss | leads/offers | intervention |
| Source qualification collapse | source qualification below baseline | Medium/High | lead-quality shift | source/campaign -> leads | marketing escalation |
| Source GP/Lead collapse | mature source GP/Lead declines materially | High | economics worsening | source -> funnel -> product | targeting/offer change |
| Abnormal lost rate | rolling mature-cohort lost rate spike | High | funnel failure | reason/stage/manager | diagnosis |
| No availability spike | loss reason mix anomaly | High | inventory/product issue | destination/product -> leads | redirect focus |
| Margin deterioration | margin below floor/baseline | High | bad revenue quality | manager/product/bookings | pricing/discount review |
| Customer payment risk | overdue customer balance by due date/amount | Medium/High | cash/booking risk | manager -> bookings | collection action |
| Supplier payment risk | payable approaching operational deadline | Medium/High | fulfilment risk | supplier -> bookings | settlement/escalation |
| Cancellation spike | cancellation rate above baseline | High | won result reversing | product/source/manager | diagnose quality |
| Data hygiene deterioration | required-field missing rate above threshold | Medium | analytics/forecast unreliable | manager -> records | enforce completion |
| Manual adjustment present | unapproved adjustment or missing reason | High | hidden economics change | adjustment -> object | approve/reverse |

Rule: an alert is unfinished without both drill-down and plausible action.

## 7. Current source-derived alerts for prototype

| Severity | Issue | Evidence | Economic context | Action |
| --- | --- | --- | --- | --- |
| Critical | July profitability incomplete | 2 bookings ($6,700 value) lack direct cost; 1 booking ($2,970) lacks GP | actual GP is at least $13,144 | complete cost/GP before final reporting |
| High | Customer outstanding | 4 confirmed July bookings | $8,820 | assign collection actions and due dates |
| High | Supplier outstanding | 6 positive unpaid booking balances; one $196 credit | $13,062 net | reconcile supplier payments |
| High | Qualification below plan | 22.0% vs 45.0%, partial July snapshot | -23.0 pp | inspect definition/source mix; do not infer cause yet |
| High | Hidden manual adjustment | `+150` in manager formula | manager payout/profit attribution risk | create governed ManualAdjustment |
| High | Funnel not cohort-safe | no lead IDs/stage history | conversion decisions unreliable | start event capture |
| Medium | Source and manager funnel diagnostics empty | source/manager sheets contain zeros/placeholders | diagnosis unavailable | connect lead assignment and source |

## 8. Alert lifecycle

`open -> acknowledged -> in_progress -> resolved | dismissed`

Resolution stores action, actor and time. Repeated rule breach creates a new alert occurrence or increments a linked recurrence according to rule configuration; history is never overwritten.

