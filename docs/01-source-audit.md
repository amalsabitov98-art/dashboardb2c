# 01. Current State Audit

## 1. Evidence policy

В спецификации используются три статуса:

- **Source-derived fact** - напрямую подтверждается Excel или PDF;
- **Product recommendation** - предлагаемое решение на основании blueprint и продуктовой логики;
- **Needs business confirmation** - решение нельзя зафиксировать без РОПа или владельца процесса.

Источники:

1. `Turon_Tur_Sotuv_Varonkasi_Formulali (2).xlsx` - план, ежедневный monitoring, текущая funnel, manager/source-заготовки.
2. `Отчеты.xlsx` (загружен под техническим именем) - бронирования и экономика за май-июль 2026.
3. `Доказательный продуктовый blueprint...pdf` - основной research input.
4. `Глубокое исследование...pdf` - правила доказательности, фиксации assumptions и data gaps.

## 2. Reconciled monthly facts

| Период | Confirmed bookings | Travellers | Booking value | Direct cost | Gross profit | Margin | Customer outstanding | Supplier outstanding, net |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Май 2026 | 26 | 95 | $127,732 | $119,579.20 | $8,152 | 6.38% | $0 | $4,597.00 |
| Июнь 2026 | 27 | 85 | $93,949 | $88,502.00 | $5,417 | 5.77% | $0 | $9,945.10 |
| Июль 2026 | 52 | 163 | $206,271 | минимум $186,247 | минимум $13,144 | минимум 6.37% | $8,820 | $13,062.00 |

### Reconciliation notes

- **Source-derived fact:** в мае две себестоимости сохранены как текст с запятой (`4548,5`, `5120,7`). Excel `SUM` их игнорирует. После числового преобразования direct cost = $119,579.20, а не $109,910.
- **Source-derived fact:** июль содержит 53 клиентские строки, но одна строка не имеет booking value/direct cost/GP, при этом содержит 4 туристов и $1,200 оплаты. Она исключена из confirmed bookings. Поэтому корректный подтвержденный срез: 52 bookings и 163 travellers, а не 53/167.
- **Source-derived fact:** если включить неполную июльскую строку, формула outstanding создает отрицательный долг `-$1,200`, из-за чего сырой total падает с $8,820 до $7,620.
- **Source-derived fact:** в июле две подтвержденные продажи на $6,700 не имеют direct cost и GP; еще одна продажа на $2,970 имеет direct cost, но пустой GP. Поэтому July GP и Margin являются нижней границей, а не финальным экономическим результатом.
- **Source-derived fact:** supplier outstanding в таблице является net difference `Direct Cost - Supplier Paid`. В июле отдельно существует supplier overpayment/credit $196. Gross unpaid by booking = $13,258, net outstanding = $13,062.
- **Needs business confirmation:** какую трактовку использовать для supplier balance в управленческом блоке: net account balance или сумма положительных unpaid amounts по booking.

## 3. Current funnel snapshot

`Kunlik Monitoring` содержит данные только за часть июля и нули после 14 июля:

| Signal | Plan | Fact snapshot | Current formula | Audit conclusion |
| --- | ---: | ---: | --- | --- |
| Leads | 600 | 123 | сумма дневных leads | KEEP as volume, add source/event identity |
| Qualified leads | 270 | 27 | сумма дневных qualified | IMPROVE definition and store `qualified_at` |
| Meetings | 65 | 32 | сумма office meetings | REPLACE as funnel stage; KEEP as activity |
| Sales | 40 | 21 | сумма дневных sales | IMPROVE: split `booked_at` and `paid_in_full_at` |
| Lead -> Qualified | 45.0% | 22.0% | qualified / leads | KEEP only with explicit cohort/period logic |
| Meeting -> Sale | 61.5% | 65.6% | sales / meetings | REMOVE as canonical funnel conversion |
| Lead -> Sale | 6.7% | 17.1% | period sales / period leads | REPLACE with cohort-safe metric |

**Source-derived fact:** 32 meetings при 27 qualified leads подтверждают, что Meeting не является последовательным funnel stage. Это activity/event и может происходить для старых лидов или несколько раз.

**Source-derived fact:** funnel snapshot и final booking report имеют разные временные границы. Их нельзя объединять в одну историческую conversion без lead identity и stage history.

## 4. Element-by-element audit

| Current element | Где находится | Как считается | Business meaning | Проблема | Решение |
| --- | --- | --- | --- | --- | --- |
| Monthly plan/fact | Varonka sheet | Plan vs monthly sums | контроль выполнения | mixing funnel metrics and economics | **IMPROVE** - separate outcome, pace, funnel, economics |
| Weekly plan | Plan Fakt | сумма leads + qualified + meetings + sales | weekly control | складываются несопоставимые units | **REPLACE** - weekly target only for one target metric plus diagnostic KPIs |
| Daily monitoring | Kunlik Monitoring | manual daily counts | operational rhythm | no lead IDs, no source, no manager, many zeros | **IMPROVE** - event-backed aggregates |
| Qualified lead | Daily monitoring | manually entered count | real interest | definition not operational | **IMPROVE** - explicit boolean criteria and `qualified_at` |
| Meeting | Daily monitoring | manual count | office meeting | incorrectly treated as stage surrogate | **KEEP** as activity; **REMOVE** from canonical stage chain |
| Sales | Daily monitoring | daily count | booking/sale | mixed with paid-in-full semantics | **REPLACE** with Booking and Payment Status |
| Conversion | Varonka | period totals division | funnel health | no cohort logic; denominator mismatch | **REPLACE** with stage-entry/created/closed cohorts |
| Manager rating | Menejerlar Reytingi | rank by sales amount | manager performance | empty data; absolute leaderboard; no context | **REPLACE** with Result + Efficiency + Discipline scorecard |
| Source analysis | Lid Manbai Tahlili | manual source counts | channel quality | empty; ROI uses revenue, not GP | **IMPROVE** - GP/Lead, qualification, conversion, SLA; marketing cost optional |
| Booking value | Reports | package total | gross commercial value | mostly reliable | **KEEP** with currency and booking identity |
| Direct cost | Reports | package net cost | cost of sale | text numbers and missing values | **IMPROVE** - typed decimal, required before financial close |
| Gross profit | Reports | value - direct cost | economic contribution | some formulas/manual values missing | **KEEP** as derived, block finalization if inputs absent |
| Customer paid | Reports | current total | collected cash | history is lost | **IMPROVE** - derive from PaymentEvent |
| Customer outstanding | Reports | value - paid | receivable | negative value possible on incomplete booking | **IMPROVE** - typed status and reconciliation rules |
| Supplier paid | Reports | current total | supplier settlement | history is lost, overpayment possible | **IMPROVE** - outbound PaymentEvent + supplier balance |
| Manager commission | Side formulas | GP / 2 minus target expense | payout | hardcoded row lists and inconsistent assignments | **REPLACE** with governed commission rules outside core v1 dashboard |
| Manual `+150` | July manager formula | embedded literal | unexplained adjustment | invisible and unauditable | **REPLACE** with ManualAdjustment entity |
| Dates | Reports | mixed text/Excel dates | booking/departure timing | ambiguous day/month interpretation | **REPLACE** with ISO timestamp/date input validation |
| Destination/product | Reports | free text | travel mix | aliases and spelling variants fragment analysis | **IMPROVE** with canonical taxonomy and aliases |
| Lost reasons | absent | not captured | loss diagnosis | impossible to separate price, availability, process | **ADD** structured taxonomy |
| Next action | absent | not captured | execution control | stored in manager memory | **ADD** type, due date, owner and completion |
| Stage history | absent | not captured | cohort/velocity | correct funnel analytics impossible | **ADD** immutable stage events |
| Alerts | absent | not captured | management by exception | dashboard remains passive | **ADD** deterministic alert history |

## 5. Main data-quality findings

1. Monetary columns are not consistently typed.
2. Booking rows and side calculations duplicate logic.
3. Formulas enumerate row numbers instead of using entity identity.
4. A manual `+150` adjustment is embedded in a July manager-profit formula.
5. Manager side totals do not fully reconcile to booking-level GP in July.
6. Customer debt can become negative when booking value is missing.
7. Dates mix ISO-like Excel values, `dd/mm`, `dd.mm.yyyy` and malformed values.
8. Manager, destination and supplier names are case/spelling variants.
9. Source data is absent from booking records.
10. Lead and booking datasets cannot be joined because no stable lead/booking IDs exist.

## 6. Audit decision

The current Excel model is valid evidence of business terminology and management habits, but it is not a safe production data model. The product must preserve its useful economic fields while replacing manual totals, row-address formulas and activity-as-stage funnel logic.

