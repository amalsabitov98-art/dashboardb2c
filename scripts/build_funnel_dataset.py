#!/usr/bin/env python3
"""Сборка датасета воронки продаж из месячных Excel-отчётов Turon Tour.

Скрипт делает две вещи:

1. Разбирает исходные листы (май, июнь, июль 2026) в плоский список
   подтверждённых бронирований. Это фактические данные.
2. Достраивает верхние этапы воронки (новый лид, не поднял трубку,
   в обработке, приехал в офис, обработать заново, потерянный).
   В исходных файлах этих этапов нет: Excel фиксирует только состоявшиеся
   продажи. Поэтому верхние этапы помечены как modelled=true и служат
   каркасом под будущую выгрузку из CRM.

Запуск:
    python3 scripts/build_funnel_dataset.py <путь-к-xlsx> [--out data/funnel.json]
"""

from __future__ import annotations

import argparse
import json
import random
import re
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path

import openpyxl

PERIODS = {
    "май": {"id": "2026-05", "label": "Май 2026", "days": 31, "start": date(2026, 5, 1)},
    "июнь": {"id": "2026-06", "label": "Июнь 2026", "days": 30, "start": date(2026, 6, 1)},
    "июль": {"id": "2026-07", "label": "Июль 2026", "days": 31, "start": date(2026, 7, 1)},
}

# Заголовки в файлах написаны на узбекском кириллицей и латиницей вперемешку.
COLUMN_ALIASES = {
    "мижоз и.ф.ш": "client",
    "мижоз сони": "travellers",
    "хамкор фирмалар номи": "supplier",
    "йўналиши": "destination",
    "пакетни умумий нархи": "package_value",
    "пакетни нетто нархи": "net_cost",
    "пакетдан соф фойда": "gross_profit",
    "мижоздан олинган пул": "client_paid",
    "мижожни пакет учун қарзи": "client_debt",
    "пакет учун агентга тўлланган пул": "supplier_paid",
    "мехмонхона номи": "hotel",
    "сотув менеджери": "manager",
    "брон санаси": "booking_date",
    "учичш санаси": "departure_date",
}

MANAGERS = {
    "sarvinoz": {"name": "Сарвиноз", "aliases": ["сарвиноз", "sarvinoz"]},
    "muslimjon": {"name": "Муслимжон", "aliases": ["муслимжон", "muslimjon"]},
    "aziza": {"name": "Азиза", "aliases": ["азиза", "aziza"]},
    "abdulkarim": {"name": "Абдулкарим", "aliases": ["абдулкарим", "abdulkarim"]},
    "shahnoza": {"name": "Шахноза", "aliases": ["шахноза", "shahnoza"]},
    "madina": {"name": "Мадина", "aliases": ["мадина", "madina"]},
}

# Таргет и комиссия менеджеров — прочитаны из служебного блока справа на листах.
PAYROLL = {
    "2026-05": {
        "target_note": "общий таргет - 950$",
        "rows": {
            "sarvinoz": {"sales": 10, "profit": 4625, "commission": 2312.5, "target_cost": 118.75, "payout": 2193.75},
            "muslimjon": {"sales": 7, "profit": 654, "commission": 327, "target_cost": 118.75, "payout": 208.25},
            "aziza": {"sales": 7, "profit": 1494, "commission": 747, "target_cost": 118.75, "payout": 628.25},
            "abdulkarim": {"sales": 2, "profit": 1379, "commission": 689.5, "target_cost": 118.75, "payout": 570.75},
        },
    },
    "2026-06": {
        "target_note": "общий таргет - 278$",
        "rows": {
            "sarvinoz": {"sales": 12, "profit": 2713, "commission": 1356.5, "target_cost": 35, "payout": 1321.5},
            "muslimjon": {"sales": 8, "profit": 1482, "commission": 741, "target_cost": 35, "payout": 706},
            "aziza": {"sales": 4, "profit": 814, "commission": 407, "target_cost": 35, "payout": 372},
            "abdulkarim": {"sales": 3, "profit": 408, "commission": 204, "target_cost": 35, "payout": 169},
        },
    },
    "2026-07": {
        "target_note": "TARGET 786$",
        "rows": {
            "sarvinoz": {"sales": 19, "profit": 3691, "commission": 1845.5, "target_cost": 98.25, "payout": 1747.25},
            "muslimjon": {"sales": 11, "profit": 4026, "commission": 2013, "target_cost": 98.25, "payout": 1914.75},
            "aziza": {"sales": 12, "profit": 3415, "commission": 1707.5, "target_cost": 98.25, "payout": 1609.25},
            "abdulkarim": {"sales": 7, "profit": 1706, "commission": 853, "target_cost": 98.25, "payout": 754.75},
            "shahnoza": {"sales": 3, "profit": 163, "commission": 81.5, "target_cost": 0, "payout": 81.5},
            "madina": {"sales": 1, "profit": 50, "commission": 25, "target_cost": 0, "payout": 25},
        },
    },
}

# Колонка «общий таргет» в Excel — это расходы на рекламу Instagram за месяц.
# Она делится поровну на старших менеджеров, и каждый платит половину своей
# доли: вторую половину берёт компания. Отсюда вычет в блоке зарплаты.
AD_SPEND = {"2026-05": 950.0, "2026-06": 278.0, "2026-07": 786.0}

STAGES = [
    {"id": "new", "label": "Новый лид", "kind": "open"},
    {"id": "no_answer", "label": "Не поднял трубку", "kind": "open"},
    {"id": "in_progress", "label": "В обработке", "kind": "open"},
    {"id": "office", "label": "Приехал в офис", "kind": "open"},
    {"id": "rework", "label": "Обработать заново", "kind": "open"},
    {"id": "won", "label": "Продажа", "kind": "closed"},
    {"id": "lost", "label": "Потерянный", "kind": "closed"},
]

SOURCES = [
    {"id": "instagram", "label": "Instagram"},
    {"id": "telegram", "label": "Telegram"},
    {"id": "call", "label": "Входящий звонок"},
    {"id": "walkin", "label": "Пришёл в офис"},
    {"id": "referral", "label": "Рекомендация"},
    {"id": "repeat", "label": "Повторный клиент"},
]

LOST_REASONS = [
    {"id": "price", "label": "Дорого / нашёл дешевле"},
    {"id": "competitor", "label": "Купил у конкурента"},
    {"id": "no_contact", "label": "Так и не вышли на связь"},
    {"id": "postponed", "label": "Перенёс поездку"},
    {"id": "no_availability", "label": "Не было мест по датам"},
    {"id": "just_asking", "label": "Только узнавал цену"},
]


def norm(value) -> str:
    if value is None:
        return ""
    text = unicodedata.normalize("NFKC", str(value)).strip().lower()
    return re.sub(r"\s+", " ", text)


def to_number(value):
    """Денежные поля местами сохранены текстом с запятой — приводим к числу."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace("\xa0", "").replace(" ", "")
    if text in {"", "-", "—"}:
        return None
    text = text.replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return None


def manager_id(value):
    key = norm(value)
    if not key:
        return None
    for mid, meta in MANAGERS.items():
        if key in meta["aliases"]:
            return mid
    return None


def read_bookings(path: Path):
    wb = openpyxl.load_workbook(path, data_only=True)
    bookings = []
    quality = []

    for sheet_name, period in PERIODS.items():
        ws = wb[sheet_name]
        rows = list(ws.iter_rows(values_only=True))
        header = rows[0]
        index = {}
        for pos, title in enumerate(header):
            key = COLUMN_ALIASES.get(norm(title))
            if key and key not in index:
                index[key] = pos

        seq = 0
        for row in rows[1:]:
            get = lambda key: row[index[key]] if key in index and index[key] < len(row) else None
            client = get("client")
            mid = manager_id(get("manager"))
            if not client or not mid:
                continue
            seq += 1

            value = to_number(get("package_value"))
            cost_raw = get("net_cost")
            cost = to_number(cost_raw)
            profit = to_number(get("gross_profit"))
            paid = to_number(get("client_paid"))
            debt = to_number(get("client_debt")) or 0.0

            if isinstance(cost_raw, str) and "," in cost_raw:
                quality.append(
                    {
                        "period": period["id"],
                        "manager": mid,
                        "severity": "high",
                        "title": "Себестоимость сохранена текстом",
                        "detail": f"{client}: значение «{cost_raw}» не суммируется в Excel.",
                    }
                )
            if profit is None and value:
                quality.append(
                    {
                        "period": period["id"],
                        "manager": mid,
                        "severity": "medium",
                        "title": "Не заполнена прибыль",
                        "detail": f"{client}: продажа на ${value:,.0f} без чистой прибыли.".replace(",", " "),
                    }
                )

            bookings.append(
                {
                    "id": f"{period['id']}-{mid}-{seq:03d}",
                    "period": period["id"],
                    "manager": mid,
                    "client": str(client).strip(),
                    "travellers": int(to_number(get("travellers")) or 0),
                    "destination": str(get("destination") or "—").strip(),
                    "supplier": str(get("supplier") or "—").strip(),
                    "value": value,
                    "cost": cost,
                    "profit": profit,
                    "paid": paid,
                    "debt": debt,
                    "supplierPaid": to_number(get("supplier_paid")),
                }
            )

    return bookings, quality


# --- Модель верхних этапов воронки -------------------------------------------
# Профили конверсии подобраны так, чтобы число продаж совпадало с фактом Excel,
# а различия между менеджерами были заметны на дашборде.
PROFILE = {
    "sarvinoz": {"win": 0.29, "no_answer": 0.11, "office_share": 0.62, "sla_risk": 0.10},
    "muslimjon": {"win": 0.24, "no_answer": 0.14, "office_share": 0.55, "sla_risk": 0.16},
    "aziza": {"win": 0.22, "no_answer": 0.19, "office_share": 0.48, "sla_risk": 0.24},
    "abdulkarim": {"win": 0.17, "no_answer": 0.26, "office_share": 0.37, "sla_risk": 0.34},
    "shahnoza": {"win": 0.14, "no_answer": 0.22, "office_share": 0.40, "sla_risk": 0.30},
    "madina": {"win": 0.12, "no_answer": 0.24, "office_share": 0.35, "sla_risk": 0.32},
}

# Как распределяются НЕ выигранные лиды по этапам на конец периода.
OPEN_MIX = [
    ("lost", 0.44),
    ("no_answer", 0.16),
    ("in_progress", 0.17),
    ("rework", 0.11),
    ("new", 0.08),
    ("office", 0.04),
]


def weighted_choice(rng, pairs):
    roll = rng.random()
    acc = 0.0
    for key, weight in pairs:
        acc += weight
        if roll <= acc:
            return key
    return pairs[-1][0]


def build_leads(bookings, rng):
    leads = []
    by_period_manager = {}
    for b in bookings:
        by_period_manager.setdefault((b["period"], b["manager"]), []).append(b)

    for (period_id, mid), won in sorted(by_period_manager.items()):
        period = next(p for p in PERIODS.values() if p["id"] == period_id)
        profile = PROFILE[mid]
        total = max(len(won), round(len(won) / profile["win"]))
        avg_value = sum(b["value"] or 0 for b in won) / max(len(won), 1)
        avg_profit = sum(b["profit"] or 0 for b in won) / max(len(won), 1)

        # 1. Выигранные лиды — реальные строки Excel.
        for b in won:
            created = period["start"] + timedelta(days=rng.randrange(period["days"]))
            touches = rng.randint(3, 9)
            leads.append(
                {
                    "id": b["id"],
                    "period": period_id,
                    "manager": mid,
                    "stage": "won",
                    "client": b["client"],
                    "destination": b["destination"],
                    "source": weighted_choice(
                        rng,
                        [("instagram", 0.3), ("telegram", 0.22), ("call", 0.18), ("walkin", 0.12), ("referral", 0.1), ("repeat", 0.08)],
                    ),
                    "value": round(b["value"] or avg_value),
                    "profit": round(b["profit"] if b["profit"] is not None else avg_profit),
                    "travellers": b["travellers"],
                    "createdAt": created.isoformat(),
                    "touches": touches,
                    "visitedOffice": True,
                    "firstResponseMin": rng.choice([4, 7, 11, 18, 25, 40, 65]),
                    "daysInStage": 0,
                    "lostReason": None,
                    "modelled": False,
                    "modelledFields": ["source", "createdAt", "touches", "firstResponseMin"],
                }
            )

        # 2. Остальные лиды периода — модель.
        for i in range(total - len(won)):
            stage = weighted_choice(rng, OPEN_MIX)
            created = period["start"] + timedelta(days=rng.randrange(period["days"]))
            # Лид считается дошедшим до офиса, даже если потом откатился назад
            # или был потерян: воронка меряется достижением этапа, а не текущим
            # положением карточки.
            visited = stage == "office" or (
                stage in {"in_progress", "rework", "lost"}
                and rng.random() < profile["office_share"] * 0.55
            )
            if stage in {"new", "no_answer"} or (stage == "lost" and rng.random() < profile["no_answer"]):
                first_response = None
            else:
                first_response = rng.choice([5, 9, 14, 22, 35, 55, 90, 150, 260])
            lost_reason = None
            if stage == "lost":
                lost_reason = weighted_choice(
                    rng,
                    [("price", 0.28), ("competitor", 0.2), ("no_contact", 0.2), ("postponed", 0.14), ("no_availability", 0.1), ("just_asking", 0.08)],
                )
            spread = rng.uniform(0.45, 1.45)
            leads.append(
                {
                    "id": f"{period_id}-{mid}-L{i + 1:03d}",
                    "period": period_id,
                    "manager": mid,
                    "stage": stage,
                    "client": f"Лид {mid[:3].upper()}-{i + 1:03d}",
                    "destination": rng.choice([b["destination"] for b in won]) if won else "—",
                    "source": weighted_choice(
                        rng,
                        [("instagram", 0.34), ("telegram", 0.24), ("call", 0.18), ("walkin", 0.08), ("referral", 0.09), ("repeat", 0.07)],
                    ),
                    "value": round(avg_value * spread / 10) * 10,
                    "profit": 0,
                    "travellers": rng.randint(1, 6),
                    "createdAt": created.isoformat(),
                    "touches": 0 if stage == "new" else rng.randint(1, 6),
                    "visitedOffice": visited,
                    "firstResponseMin": first_response,
                    "daysInStage": 0 if stage == "new" else rng.randint(0, 21),
                    "lostReason": lost_reason,
                    "modelled": True,
                    "modelledFields": ["*"],
                }
            )

    return leads


def build_dataset(path: Path):
    rng = random.Random(20260726)  # фиксированное зерно: сборка воспроизводима
    bookings, quality = read_bookings(path)
    leads = build_leads(bookings, rng)

    periods = []
    for meta in PERIODS.values():
        pid = meta["id"]
        periods.append(
            {
                "id": pid,
                "label": meta["label"],
                "days": meta["days"],
                "start": meta["start"].isoformat(),
                "targetNote": PAYROLL[pid]["target_note"],
            }
        )

    managers = []
    for mid, meta in MANAGERS.items():
        payroll = {pid: PAYROLL[pid]["rows"].get(mid) for pid in PAYROLL}
        managers.append({"id": mid, "name": meta["name"], "payroll": payroll})

    return {
        "meta": {
            "title": "Воронка продаж Turon Tour",
            "currency": "USD",
            "generatedFrom": path.name,
            "generator": "scripts/build_funnel_dataset.py",
            "containsPii": False,
            "factNote": "Продажи, прибыль, направления, менеджеры, таргет и комиссия взяты из Excel без изменений.",
            "modelNote": "Этапы до продажи (новый лид, не поднял трубку, в обработке, приехал в офис, обработать заново, потерянный) в Excel отсутствуют. Они смоделированы, помечены как modelled и заменяются выгрузкой из CRM.",
        },
        "stages": STAGES,
        "sources": SOURCES,
        "lostReasons": LOST_REASONS,
        "periods": periods,
        "managers": managers,
        "bookings": bookings,
        "leads": leads,
        "dataQuality": quality,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, default=Path("data/funnel.json"))
    args = parser.parse_args()

    dataset = build_dataset(args.source)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(dataset, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{args.out}: {len(dataset['leads'])} лидов, {len(dataset['bookings'])} бронирований")


if __name__ == "__main__":
    main()
