#!/usr/bin/env python3
"""Сборка датасета для системы РОПа из месячных Excel-отчётов Turon Tour.

Считает то, чего в исходных файлах нет в готовом виде: маржу по партнёрам и
направлениям, прибыль на бронь по менеджерам, сквозную динамику месяцев,
отдачу от рекламы и сверку зарплатного блока с суммой строк.

Направления и партнёры в исходниках написаны в трёх алфавитах и разном
регистре, поэтому приводятся к канонической форме — иначе одно направление
разваливается на несколько строк, и маржа по нему считается неверно.

Запуск:
    python3 scripts/build_rop_dataset.py <файл.xlsx> [--out data/rop.json]
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

from build_funnel_dataset import AD_SPEND, MANAGERS, PAYROLL, PERIODS, norm, read_bookings

DESTINATIONS = {
    "Турция": ["turkiya", "turkiya antalya", "turkiya eks", "turkiya fethiye", "bodrum",
               "турция", "турция - анталья", "турция анталья", "турция эсккурсионный"],
    "Батуми + Ризе": ["batumi + rize", "batumi+rize", "батуми + ризе", "трабзон + батуми"],
    "Вьетнам": ["vietnam", "вьетнам"],
    "Шарм-эль-Шейх": ["sharm", "шарм-эль-шейх"],
    "Грузия": ["грузия"],
    "Китай": ["hitoy", "xitoy", "xitoy haynan", "хайнань"],
    "Таиланд": ["таиланд"],
    "Дубай": ["dubai", "дубай"],
    "Малайзия": ["malaysia"],
    "Бали": ["bali", "bali + singapore"],
    "Чехия": ["чехия"],
    "Санкт-Петербург": ["санкт петербург"],
    "Нафталан": ["naftalan"],
    "Узбекистан": ["uzbekistan"],
    "Иссык-Куль": ["issyk kol"],
    "Умра": ["umra"],
    "Визовые услуги": ["viza xizmati"],
}

SUPPLIERS = {
    "Turon (свой продукт)": ["turon"],
    "Individual (свой подбор)": ["individual", "individual + easybooking", "individual(l tour)",
                                 "indvidual(four tour)"],
    "Asialuxe": ["asialuxe", "asialuxe + l tour"],
    "Prestige": ["prestige"],
    "Kazunion": ["kazunion"],
    "Easybooking": ["easybooking"],
    "Kompas": ["kompas"],
    "Pegas": ["pegas"],
    "Crystal Bay": ["crystal bay"],
    "Fun & Sun": ["fun&sun", "fun & sun"],
    "Flykhiva": ["flykhiva", "flykhiva + kompas"],
    "Batik": ["batik", "batik + incoming"],
    "Centrum Holidays": ["centrum", "centrum holidays"],
    "Avia + Ratehawk": ["avia + ratehawk"],
    "Velvek": ["velvek"],
    "Izel": ["izel"],
    "Selfie": ["selfie"],
    "Etihad": ["etihad"],
    "Malva": ["malva"],
    "Vipturkey": ["vipturkey"],
    "Bilet": ["bilet"],
    "Не указан": ["-", ""],
}


def build_lookup(groups):
    return {alias: canonical for canonical, aliases in groups.items() for alias in aliases}


DEST_LOOKUP = build_lookup(DESTINATIONS)
SUPPLIER_LOOKUP = build_lookup(SUPPLIERS)


def canonical(value, lookup):
    key = norm(value)
    if key in lookup:
        return lookup[key]
    return value.strip().title() if value else "Не указан"


def safe_div(a, b):
    return a / b if b else None


def group(bookings, key):
    """Сводка по измерению: брони, туристы, оборот, прибыль, маржа."""
    buckets = defaultdict(
        lambda: {"bookings": 0, "travellers": 0, "revenue": 0.0, "profit": 0.0, "unconfirmed": 0}
    )
    for b in bookings:
        row = buckets[b[key]]
        row["bookings"] += 1
        row["travellers"] += b["travellers"]
        row["revenue"] += b["value"] or 0
        row["profit"] += b["profit"] or 0
        if b["profit"] is None:
            row["unconfirmed"] += 1
    result = []
    for name, row in buckets.items():
        # Если по всем броням строки прибыль не подтверждена, маржа не «ноль»,
        # а «не посчитана» — иначе строка врёт про убыточность.
        confirmed = row["bookings"] - row["unconfirmed"]
        result.append({
            "name": name,
            **{k: round(v, 2) for k, v in row.items()},
            "margin": safe_div(row["profit"], row["revenue"]) if confirmed else None,
            "profitPerBooking": safe_div(row["profit"], row["bookings"]) if confirmed else None,
        })
    return sorted(result, key=lambda r: -r["revenue"])


def build(path: Path):
    bookings, quality = read_bookings(path)
    for b in bookings:
        b["destination"] = canonical(b["destination"], DEST_LOOKUP)
        b["supplier"] = canonical(b["supplier"], SUPPLIER_LOOKUP)

    periods = []
    for meta in PERIODS.values():
        pid = meta["id"]
        rows = [b for b in bookings if b["period"] == pid]

        revenue = sum(b["value"] or 0 for b in rows)
        profit = sum(b["profit"] or 0 for b in rows)
        cost = sum(b["cost"] or 0 for b in rows)
        travellers = sum(b["travellers"] for b in rows)
        clientPaid = sum(b["paid"] or 0 for b in rows)
        clientDebt = sum(b["debt"] or 0 for b in rows)
        supplierPaid = sum(b["supplierPaid"] or 0 for b in rows)

        # Брони без подтверждённой себестоимости не участвуют в марже:
        # включать их значило бы показывать прибыль там, где её не считали.
        unconfirmed = [b for b in rows if b["profit"] is None]

        for b in rows:
            if (b["debt"] or 0) < 0:
                quality.append({
                    "period": pid,
                    "manager": b["manager"],
                    "severity": "medium",
                    "title": "Отрицательный долг клиента",
                    "detail": f"{b['client']}: долг ${b['debt']:,.0f}".replace(",", " ")
                              + " — в отчёте это уменьшает общую задолженность вместо того, чтобы её увеличить.",
                })

        managers = []
        for mid, meta_m in MANAGERS.items():
            own = [b for b in rows if b["manager"] == mid]
            if not own:
                continue
            own_revenue = sum(b["value"] or 0 for b in own)
            own_profit = sum(b["profit"] or 0 for b in own)
            payroll = PAYROLL[pid]["rows"].get(mid)
            # Блок зарплаты в Excel живёт отдельно от строк и может разойтись
            # с ними — в июле разошёлся у троих. Считаем расхождение явно.
            mismatch = None
            if payroll and abs(payroll["profit"] - own_profit) > 1:
                delta = payroll["profit"] - own_profit
                mismatch = {"blockProfit": payroll["profit"], "rowProfit": round(own_profit, 2),
                            "delta": round(delta, 2), "commissionDelta": round(delta / 2, 2)}
            managers.append({
                "id": mid,
                "name": meta_m["name"],
                "bookings": len(own),
                "travellers": sum(b["travellers"] for b in own),
                "revenue": round(own_revenue, 2),
                "profit": round(own_profit, 2),
                "margin": safe_div(own_profit, own_revenue),
                "avgCheck": safe_div(own_revenue, len(own)),
                "profitPerBooking": safe_div(own_profit, len(own)),
                "payroll": payroll,
                "payrollMismatch": mismatch,
            })

        ads = AD_SPEND[pid]
        paying = [m for m in managers if m["payroll"] and m["payroll"]["target_cost"]]
        periods.append({
            "id": pid,
            "label": meta["label"],
            "finance": {
                "revenue": round(revenue, 2),
                "cost": round(cost, 2),
                "profit": round(profit, 2),
                "margin": safe_div(profit, revenue),
                "bookings": len(rows),
                "travellers": travellers,
                "avgCheck": safe_div(revenue, len(rows)),
                "profitPerBooking": safe_div(profit, len(rows)),
                "clientPaid": round(clientPaid, 2),
                "clientDebt": round(clientDebt, 2),
                "supplierPaid": round(supplierPaid, 2),
                "supplierDebt": round(cost - supplierPaid, 2),
                "unconfirmed": {"bookings": len(unconfirmed),
                                "revenue": round(sum(b["value"] or 0 for b in unconfirmed), 2)},
            },
            "ads": {
                "spend": ads,
                "costPerSale": safe_div(ads, len(rows)),
                "romi": safe_div(profit, ads),
                "sharePerManager": round(ads / len(paying) / 2, 2) if paying else None,
                "payingManagers": len(paying),
            },
            "managers": sorted(managers, key=lambda m: -m["profit"]),
            "destinations": group(rows, "destination"),
            "suppliers": group(rows, "supplier"),
            "quality": [q for q in quality if q["period"] == pid],
        })

    return {
        "meta": {
            "title": "Система продаж Turon Tour",
            "currency": "USD",
            "generatedFrom": path.name,
            "generator": "scripts/build_rop_dataset.py",
            "adNote": "Колонка «общий таргет» в Excel — расходы на рекламу Instagram. "
                      "Instagram сейчас единственный платный канал, остальные обращения органические.",
            "marginNote": "Брони без подтверждённой себестоимости в расчёт прибыли и маржи не включены.",
        },
        "periods": periods,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, default=Path("data/rop.json"))
    args = parser.parse_args()

    data = build(args.source)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{args.out}: {len(data['periods'])} периодов")
    for p in data["periods"]:
        f = p["finance"]
        print(f"  {p['label']}: {f['bookings']} брон, ${f['revenue']:,.0f}, "
              f"прибыль ${f['profit']:,.0f}, маржа {f['margin']:.1%}, ROMI {p['ads']['romi']:.1f}x")


if __name__ == "__main__":
    main()
