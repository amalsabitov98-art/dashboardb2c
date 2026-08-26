# 02. Domain Model and Data Contract

## 1. Canonical sales funnel

Recommended buyer-state lifecycle:

`New Lead -> Contacted -> Qualified -> Offer / Quote -> Decision / Follow-up -> Booked`

Terminal state from any active stage:

`Active stage -> Lost`

Financial lifecycle after booking:

`Booked -> Partially Paid -> Paid in Full`

Cancellation is a separate booking state/event, not a backward lead stage.

### Stage definitions

| Stage | Operational definition | Entry event | Exit event |
| --- | --- | --- | --- |
| New Lead | inbound request accepted by the system | lead created | first meaningful human contact or disqualification |
| Contacted | meaningful two-way contact happened | human response recorded | qualification decision |
| Qualified | customer is reachable, has genuine travel/service intent, a relevant need and a plausible timing/budget path | qualification checklist passed | offer sent, lost or returned for missing information |
| Offer / Quote | concrete product/price proposal sent | offer version sent | follow-up/decision or loss |
| Decision / Follow-up | offer exists and a decision/follow-up is pending | next action scheduled or customer deciding | booked or lost |
| Booked | customer confirmed purchase and booking/prepayment condition is met | booking record created | remains won; financial status continues separately |
| Lost | active opportunity ended without booking | lost reason recorded | optional reopen creates a new controlled transition |

**Needs business confirmation:** exact qualified checklist. Recommended minimum:

1. meaningful two-way contact;
2. real product/travel intent;
3. destination/service and approximate timing known;
4. customer is eligible/reachable;
5. no obvious spam/duplicate/test lead.

Budget does not have to be final, but `budget_status` should be `known`, `unknown`, or `mismatch`.

## 2. Stage vs activity

Activities do not automatically change commercial state.

Activity types:

- call;
- Telegram message;
- Instagram message;
- website chat;
- email;
- office meeting;
- quote sent;
- follow-up;
- payment reminder;
- note.

`office meeting` is an activity. `quote sent` is both an activity and, only when a valid offer is stored, the event that can move the lead to `OFFER`.

For Instagram/Telegram, automated acknowledgment must be stored as `human_or_automation = automation` and must not satisfy First Human Response SLA.

## 3. Transition rules

- Every stage change writes one immutable `LeadStageEvent`.
- Current stage is derived from latest valid event and cached on Lead for fast reads.
- Skipped stages are allowed only with `transition_reason`.
- Backward transitions are allowed only with `transition_reason` and must be visible in health diagnostics.
- `BOOKED` requires `Booking.booking_value`, currency, travellers and `booked_at`.
- Financial close requires direct cost or an explicit `cost_status = pending`.
- `LOST` requires primary reason; `OTHER` additionally requires comment.
- Reopening a lost lead creates a new stage event; original lost history remains.

## 4. Entity dictionary

| Entity/metric | Definition | Formula/source | Created | Changed |
| --- | --- | --- | --- | --- |
| Lead | one commercial customer request/opportunity | intake/integration | first inbound request | owner, dimensions, stage cache |
| Contact | person or organization behind one or more leads | customer intake | first known identity | profile updates |
| Qualified Lead | lead passing approved qualification checklist | stage event | qualification decision | never overwritten; can re-qualify via new event |
| Meeting | physical office meeting | Activity | when held | outcome/notes only |
| Offer / Quote | versioned commercial proposal | Offer | when proposal saved/sent | new version, never silent overwrite |
| Follow-up | planned or completed continuation action | NextAction/Activity | scheduled/completed | status, due time, outcome |
| Booking | confirmed purchase tied to lead | Booking | booking confirmation | economics/payment/cancellation state |
| Paid in Full | payment status where confirmed customer payments cover booking amount | derived from payment events | when balance reaches zero | payment/refund events |
| Lost | terminal lead outcome without booking | stage event | loss recorded | optional reopen only via event |
| Booking Value | agreed package/service amount | booking field | booking | approved adjustment |
| Direct Cost | net/direct cost attributable to booking | booking cost lines | booking/cost confirmation | approved adjustment |
| Gross Profit | booking value - direct cost - directly attributable refunds/discount leakage if separately modeled | derived | calculated | input event changes |
| Margin | gross profit / booking value | derived | calculated | input event changes |
| Customer Paid | sum of inbound confirmed payments minus refunds | PaymentEvent | calculated | payment/refund |
| Customer Outstanding | max(booking value - customer paid, 0), while exposing overpayment separately | derived | calculated | payment/value changes |
| Source | normalized acquisition origin | lead intake | lead create | governed correction |
| Product Type | normalized travel/service type | lead/offer/booking | first known | governed correction/version |
| Destination | canonical country/city/route dimension | lead/offer/booking | first known | governed correction/version |
| Traveller | person included in a booking | Traveller/BookingTraveller | booking | controlled update |
| Manager | owner of commercial execution | Manager | onboarding | status/team changes |
| Activity | human or automated interaction | Activity | occurrence | correction only; audit preserved |
| Next Action | explicit future action with due date and owner | NextAction | planning | complete/reschedule/cancel |

## 5. Field status legend

- `R` - required;
- `O` - optional;
- `D` - derived/system;
- `C` - conditionally required.

## 6. Lead

| Field | Type | Status | Rule |
| --- | --- | --- | --- |
| lead_id | UUID | R | immutable |
| created_at | timestamptz | R | source event time |
| source_id | UUID | R | normalized source |
| source_detail / campaign_id | UUID/text | O | campaign/ad set/referral detail |
| manager_id | UUID | R | current owner; assignment history stored separately |
| customer_id | UUID | R | contact identity |
| product_type_id | UUID | C | required by qualification |
| destination_id | UUID | C | required when relevant to product |
| travel_start_date | date | O | ISO date |
| travellers_count | integer | C | > 0 before booking |
| budget_amount | decimal(18,2) | O | typed amount |
| budget_currency | char(3) | C | required with amount |
| budget_status | enum | R | unknown / known / mismatch |
| current_stage | enum | D | cache from stage history |
| qualified_at | timestamptz | D | first valid transition to QUALIFIED |
| lost_at | timestamptz | D | latest transition to LOST |
| booked_at | timestamptz | D | linked booking time |
| lost_reason_primary_id | UUID | C | required for LOST |
| lost_reason_secondary_id | UUID | O | optional detail |
| lost_comment | text | C | required for OTHER |
| next_action_type | enum | D | active NextAction cache |
| next_action_due_at | timestamptz | D | active NextAction cache |
| last_meaningful_activity_at | timestamptz | D | latest human meaningful activity |
| created_by / updated_by | UUID | R | audit |

## 7. LeadStageEvent

| Field | Type | Status | Rule |
| --- | --- | --- | --- |
| event_id | UUID | R | immutable |
| lead_id | UUID | R | foreign key |
| from_stage | enum/null | R | null only for initial creation |
| to_stage | enum | R | valid transition |
| entered_at | timestamptz | R | transition time |
| exited_at | timestamptz | D | next transition time |
| changed_at | timestamptz | R | audit write time |
| changed_by | UUID/system | R | actor |
| transition_reason | enum/text | C | required for skip/backward/reopen |

## 8. Activity

| Field | Type | Status | Rule |
| --- | --- | --- | --- |
| activity_id | UUID | R | immutable |
| lead_id | UUID | R | foreign key |
| manager_id | UUID | C | required for human manager action |
| activity_type | enum | R | call/message/meeting/quote/follow-up/reminder/note |
| channel | enum | R | phone/telegram/instagram/web/email/office/system |
| direction | enum | R | inbound/outbound/internal |
| occurred_at | timestamptz | R | event time |
| human_or_automation | enum | R | human/automation |
| meaningful | boolean | R | SLA and inactivity logic |
| outcome | enum/text | O | reached/no answer/meeting held/etc. |
| notes | text | O | access-controlled |

## 9. Offer

| Field | Type | Status | Rule |
| --- | --- | --- | --- |
| offer_id | UUID | R | immutable version |
| lead_id | UUID | R | foreign key |
| version_no | integer | R | monotonic per lead |
| created_at / sent_at | timestamptz | R/C | sent_at required for funnel entry |
| product_type_id / destination_id | UUID | R/C | normalized dimensions |
| offer_value | decimal(18,2) | R | agreed currency |
| expected_direct_cost | decimal(18,2) | O | if known |
| expected_gp | decimal(18,2) | D | value - expected cost |
| availability_status | enum | R | unknown/available/on_request/unavailable |
| valid_until | timestamptz | O | quote expiry |

## 10. Booking

| Field | Type | Status | Rule |
| --- | --- | --- | --- |
| booking_id | UUID | R | immutable business ID |
| lead_id | UUID | R | one won lead may link to controlled booking version |
| manager_id | UUID | R | owner at booking time |
| booked_at | timestamptz | R | booking event |
| product_type_id / destination_id | UUID | R/C | canonical dimensions |
| departure_at | timestamptz/date | O | product-dependent |
| travellers_count | integer | R | > 0 |
| booking_value | decimal(18,2) | R | no text-number input |
| currency | char(3) | R | ISO 4217 |
| direct_cost | decimal(18,2) | C | required for financial close |
| cost_status | enum | R | pending/confirmed/adjusted |
| gross_profit | decimal(18,2) | D | booking value - direct cost |
| margin | decimal(9,6) | D | GP / booking value |
| customer_paid | decimal(18,2) | D | payment events |
| customer_outstanding | decimal(18,2) | D | nonnegative balance |
| customer_credit | decimal(18,2) | D | overpayment separated |
| payment_status | enum | D | unpaid/partial/paid/refunded |
| supplier_paid | decimal(18,2) | D | outbound payment events |
| supplier_outstanding | decimal(18,2) | D | booking-level payable |
| cancelled_at | timestamptz | O | cancellation event |
| cancellation_reason_id | UUID | C | required if cancelled |

## 11. PaymentEvent

| Field | Type | Status | Rule |
| --- | --- | --- | --- |
| payment_id | UUID | R | immutable |
| booking_id | UUID | R | foreign key |
| amount | decimal(18,2) | R | positive amount; direction handles sign |
| currency | char(3) | R | ISO 4217 |
| paid_at | timestamptz | R | actual transaction time |
| payment_type | enum | R | deposit/balance/refund/supplier/commission/other |
| payment_direction | enum | R | inbound/outbound |
| counterparty_type / counterparty_id | enum/UUID | R/C | customer/supplier/agent |
| reference | text | O | receipt/bank reference |
| status | enum | R | pending/confirmed/reversed |

## 12. Manager, Target, Alert, ManualAdjustment, ForecastSnapshot

### Manager

`manager_id R`, `name R`, `status R`, `team_id O`, `hire_date O`. HR, payroll and employee administration are out of scope.

### Target

`target_id R`, `period_type R`, `period_start R`, `period_end R`, `target_metric R`, `target_value R`, `currency C`, `manager_id/team_id O`, `created_by R`, `version R`.

### Alert

`alert_id R`, `alert_type R`, `object_type R`, `object_id C`, `manager_id O`, `triggered_at R`, `severity R`, `economic_impact O`, `trigger_value R`, `baseline O`, `explanation R`, `status R`, `resolved_at O`, `resolution_action O`, `rule_version R`.

### ManualAdjustment

`adjustment_id R`, `object_type R`, `object_id R`, `field/metric R`, `amount_or_value R`, `reason R`, `created_by R`, `created_at R`, `approved_by O`.

### ForecastSnapshot

`snapshot_id R`, `forecast_date R`, `period_start/end R`, `target_metric R`, `system_forecast R`, `manager_override O`, `lower_bound O`, `upper_bound O`, `actual_final D`, `model_version R`, `drivers_json O`.

## 13. Lost reason taxonomy

Primary reasons:

1. Price / budget insufficient;
2. No suitable offer;
3. No availability;
4. Dates unsuitable;
5. Customer postponed;
6. Customer cancelled trip;
7. Competitor / bought elsewhere;
8. No response from customer;
9. Slow response from company;
10. Poor follow-up / manager error;
11. Visa issue;
12. Payment issue;
13. Spam / duplicate / not real demand;
14. Other + mandatory comment.

Each reason receives `controllability = controllable | partial | non_controllable` through governed configuration, not hardcoded UI text.

## 14. Data integrity rules

- Monetary fields are decimals, never locale-formatted strings.
- Dates are ISO date/timestamp values with explicit timezone where time matters.
- Booking cannot be financially complete while direct cost is missing.
- Payment totals are derived from immutable events.
- Negative outstanding is prohibited; overpayment is a separate credit.
- Manager/source/product/destination use IDs and canonical dictionaries, with alias mapping for imports.
- All corrections are auditable; no hidden literals inside formulas or ETL code.
- PII is not included in public analytics exports or this repository.

