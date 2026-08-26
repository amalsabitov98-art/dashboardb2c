#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Шаблон месячного отчёта Turon Tour с защитой от ошибок ввода.

Собирает две версии одного и того же файла: с узбекскими заголовками, как в
текущих отчётах, и с русскими. Отличаются только подписи и значения списков —
структура, формулы и проверки одинаковые.

Что закрывает шаблон (всё это встречалось в отчётах за май — июль 2026):

- себестоимость, сохранённая текстом с запятой, не попадала в сумму;
- прибыль, долг клиента и долг партнёру вводились руками и расходились;
- даты в четырёх форматах, возврат раньше вылета;
- один менеджер и одно направление в трёх написаниях;
- блок зарплаты вёлся отдельно от строк и разошёлся с ними у троих;
- отменённые брони просто удалялись, поэтому их никто не считал.

Запуск:
    python3 scripts/build_report_template.py [--outdir template]
"""

from __future__ import annotations

import argparse
from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

ROWS = 120                      # запас строк на месяц
FIRST = 2                       # первая строка данных
LAST = FIRST + ROWS - 1
TOTAL = LAST + 2                # строка итогов
JOURNAL = "Сентябрь"

HEAD_FILL = PatternFill("solid", fgColor="1F3864")
INPUT_FILL = PatternFill("solid", fgColor="FFF9E6")     # заполняет менеджер
CALC_FILL = PatternFill("solid", fgColor="EDF1F7")      # считается формулой
ERR_FILL = PatternFill("solid", fgColor="FFC7CE")
WARN_FILL = PatternFill("solid", fgColor="FFE699")
OK_FILL = PatternFill("solid", fgColor="E2EFDA")
THIN = Side(style="thin", color="BFBFBF")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

# ─────────────────────────── локали ───────────────────────────
# Ключи одинаковые, поэтому формулы и проверки пишутся один раз.

UZ = {
    "file": "turon_tour_шаблон.xlsx",
    "active": "Актив",
    "cancelled": "Бекор қилинган",
    "columns": {
        "no": "№", "booked": "Брон санаси", "client": "Мижоз И.Ф.Ш", "phone": "Телефон",
        "pax": "Мижоз сони", "supplier": "Хамкор фирма", "depart": "Учиш санаси",
        "return": "Қайтиш санаси", "destination": "Йўналиши", "hotel": "Мехмонхона номи",
        "transport": "Транспорт", "manager": "Сотув менеджери",
        "price": "Пакет умумий нархи ($)", "net": "Пакет нетто нархи ($)",
        "profit": "Соф фойда ($)", "paid": "Мижоздан олинган ($)",
        "debt": "Мижоз қарзи ($)", "agent": "Агентга тўланган ($)",
        "supplier_debt": "Хамкорга қарз ($)", "status": "Ҳолати", "reason": "Бекор сабаби",
    },
    "refs": {
        "managers": "Менежерлар", "destinations": "Йўналишлар", "suppliers": "Хамкорлар",
        "transport": "Транспорт", "status": "Ҳолати", "reason": "Бекор сабаби",
    },
    "transport": ["Бор", "Йўқ"],
    "reasons": ["Мижоз фикридан қайтди", "Тўламади", "Хамкор тасдиқламади",
                "Форс-мажор", "Саналарни ўзгартирди"],
    "payroll": ["Менеджер", "Сотув сони", "Фойда ($)", "Комиссия ($)",
                "Реклама улуши ($)", "Ойлик ($)"],
}

RU = {
    "file": "turon_tour_шаблон_RU.xlsx",
    "active": "Активна",
    "cancelled": "Отменена",
    "columns": {
        "no": "№", "booked": "Дата брони", "client": "ФИО клиента", "phone": "Телефон",
        "pax": "Кол-во туристов", "supplier": "Партнёр", "depart": "Дата вылета",
        "return": "Дата возврата", "destination": "Направление", "hotel": "Отель",
        "transport": "Транспорт", "manager": "Менеджер",
        "price": "Цена пакета ($)", "net": "Себестоимость ($)",
        "profit": "Прибыль ($)", "paid": "Оплачено клиентом ($)",
        "debt": "Долг клиента ($)", "agent": "Оплачено партнёру ($)",
        "supplier_debt": "Долг партнёру ($)", "status": "Статус", "reason": "Причина отмены",
    },
    "refs": {
        "managers": "Менеджеры", "destinations": "Направления", "suppliers": "Партнёры",
        "transport": "Транспорт", "status": "Статус", "reason": "Причина отмены",
    },
    "transport": ["Есть", "Нет"],
    "reasons": ["Клиент передумал", "Не оплатил", "Партнёр не подтвердил",
                "Форс-мажор", "Перенёс даты"],
    "payroll": ["Менеджер", "Продаж", "Прибыль ($)", "Комиссия ($)",
                "Доля рекламы ($)", "К выплате ($)"],
}

# Значения, одинаковые в обеих версиях: имена людей и названия мест не переводятся.
MANAGERS = ["Сарвиноз", "Муслимжон", "Азиза", "Абдулкарим", "Шахноза", "Мадина"]
DESTINATIONS = ["Турция", "Шарм-эль-Шейх", "Батуми + Ризе", "Вьетнам", "Грузия", "Таиланд",
                "Дубай", "Бали", "Малайзия", "Китай", "Чехия", "Санкт-Петербург",
                "Узбекистан", "Иссык-Куль", "Нафталан", "Умра", "Визовые услуги"]
SUPPLIERS = ["Turon (свой продукт)", "Individual (свой подбор)", "Asialuxe", "Prestige",
             "Kazunion", "Easybooking", "Kompas", "Pegas", "Crystal Bay", "Fun & Sun",
             "Flykhiva", "Batik", "Centrum Holidays", "Avia + Ratehawk", "Velvek",
             "Izel", "Selfie", "Etihad", "Malva", "Vipturkey", "Bilet"]

HINTS = {
    "booked": "Дата брони. Вводите датой, а не текстом: 05.09.2026.",
    "client": "Фамилия и имя клиента. Заполняется всегда — по этой ячейке строка считается заполненной.",
    "phone": "Необязательно. Единственное поле, по которому потом можно узнать повторного клиента.",
    "pax": "Количество туристов, целое число от 1 до 60.",
    "supplier": "Партнёр из списка. Нового добавьте на листе «Справочники».",
    "depart": "Дата вылета.",
    "return": "Дата возврата. Не может быть раньше вылета — файл не примет.",
    "destination": "Направление из списка. Одно название — одно написание.",
    "hotel": "Название отеля или GROUP.",
    "transport": "Выберите из списка.",
    "manager": "Менеджер из списка. Одно написание имени на весь файл.",
    "price": "Цена для клиента. Только число. Дробную часть отделяйте точкой, не запятой.",
    "net": "Себестоимость. Только число. Без неё прибыль не считается и месяц выходит неточным.",
    "profit": "Считается сама: цена минус себестоимость. Не редактируйте.",
    "paid": "Сколько клиент уже оплатил.",
    "debt": "Считается сама: цена минус оплата клиента. Отрицательной быть не может.",
    "agent": "Сколько уже перечислено партнёру.",
    "supplier_debt": "Считается сама: себестоимость минус оплата партнёру.",
    "status": "Отменённые брони не попадают в прибыль и в зарплату, но остаются видны.",
    "reason": "Заполняется только для отменённых броней.",
}

# (буква, ключ, ширина, вид, формула, числовой формат)
LAYOUT = [
    ("A", "no", 6, "calc", '=IF($C{r}<>"",ROW()-1,"")', "0"),
    ("B", "booked", 13, "date", None, "DD.MM.YYYY"),
    ("C", "client", 26, "text", None, None),
    ("D", "phone", 16, "text", None, "@"),
    ("E", "pax", 13, "int", None, "0"),
    ("F", "supplier", 24, "list", None, None),
    ("G", "depart", 13, "date", None, "DD.MM.YYYY"),
    ("H", "return", 13, "date", None, "DD.MM.YYYY"),
    ("I", "destination", 22, "list", None, None),
    ("J", "hotel", 24, "text", None, None),
    ("K", "transport", 12, "list", None, None),
    ("L", "manager", 17, "list", None, None),
    ("M", "price", 17, "money", None, "#,##0.00"),
    ("N", "net", 17, "money", None, "#,##0.00"),
    ("O", "profit", 15, "calc", '=IF(OR($M{r}="",$N{r}=""),"",$M{r}-$N{r})', "#,##0.00"),
    ("P", "paid", 18, "money", None, "#,##0.00"),
    ("Q", "debt", 15, "calc", '=IF(OR($M{r}="",$P{r}=""),"",$M{r}-$P{r})', "#,##0.00"),
    ("R", "agent", 18, "money", None, "#,##0.00"),
    ("S", "supplier_debt", 15, "calc", '=IF(OR($N{r}="",$R{r}=""),"",$N{r}-$R{r})', "#,##0.00"),
    ("T", "status", 16, "list", None, None),
    ("U", "reason", 24, "list", None, None),
]

LIST_SOURCE = {"supplier": "C", "destination": "B", "transport": "D",
               "manager": "A", "status": "E", "reason": "F"}


def header(cell, text, hint=None):
    cell.value = text
    cell.font = Font(name="Arial", size=9, bold=True, color="FFFFFF")
    cell.fill = HEAD_FILL
    cell.border = BOX
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    if hint:
        note = Comment(hint, "Шаблон")
        note.width, note.height = 300, 110
        cell.comment = note


def build_references(ws, lang):
    columns = [
        ("A", lang["refs"]["managers"], MANAGERS),
        ("B", lang["refs"]["destinations"], DESTINATIONS),
        ("C", lang["refs"]["suppliers"], SUPPLIERS),
        ("D", lang["refs"]["transport"], lang["transport"]),
        ("E", lang["refs"]["status"], [lang["active"], lang["cancelled"]]),
        ("F", lang["refs"]["reason"], lang["reasons"]),
    ]
    for letter, title, values in columns:
        header(ws[f"{letter}1"], title)
        for i, value in enumerate(values, start=2):
            cell = ws[f"{letter}{i}"]
            cell.value = value
            cell.font = Font(name="Arial", size=10)
            cell.border = BOX
        ws.column_dimensions[letter].width = max(len(title), *(len(v) for v in values)) + 3

    ws["H1"] = "Как пополнять справочники"
    ws["H1"].font = Font(name="Arial", size=11, bold=True)
    for i, line in enumerate([
        "Новое направление или партнёр — допишите в конец нужного столбца.",
        "Выпадающие списки в журнале расширены с запасом и подхватят строку сами.",
        "Не переименовывайте уже использованные значения: связь со старыми бронями потеряется.",
        "Пишите одно название одним способом. «Вьетнам» и «VIETNAM» — это две разные строки в отчёте.",
    ], start=3):
        ws[f"H{i}"] = "• " + line
        ws[f"H{i}"].font = Font(name="Arial", size=10)
    ws.column_dimensions["H"].width = 95


def build_journal(ws, lang):
    for letter, key, width, kind, formula, fmt in LAYOUT:
        header(ws[f"{letter}1"], lang["columns"][key], HINTS.get(key))
        ws.column_dimensions[letter].width = width
        for r in range(FIRST, LAST + 1):
            cell = ws[f"{letter}{r}"]
            cell.font = Font(name="Arial", size=10)
            cell.border = BOX
            if fmt:
                cell.number_format = fmt
            if kind == "calc":
                cell.value = formula.format(r=r)
                cell.fill = CALC_FILL
                cell.alignment = Alignment(horizontal="right")
            else:
                cell.fill = INPUT_FILL

    ws.row_dimensions[1].height = 34
    ws.freeze_panes = "C2"

    from openpyxl.worksheet.datavalidation import DataValidation

    def attach(dv, letters):
        ws.add_data_validation(dv)
        for letter in letters:
            dv.add(f"{letter}{FIRST}:{letter}{LAST}")

    attach(DataValidation(
        type="date", operator="between", formula1="DATE(2026,1,1)", formula2="DATE(2028,12,31)",
        allow_blank=True, showErrorMessage=True, errorTitle="Нужна дата",
        error="Введите дату в формате 05.09.2026. Текст вроде «17/07» отчёт прочитать не сможет."),
        ["B", "G"])

    attach(DataValidation(
        type="custom", formula1=f'=OR($H{FIRST}="",$G{FIRST}="",$H{FIRST}>=$G{FIRST})',
        allow_blank=True, showErrorMessage=True, errorTitle="Возврат раньше вылета",
        error="Дата возврата не может быть раньше даты вылета. Проверьте обе даты."),
        ["H"])

    attach(DataValidation(
        type="whole", operator="between", formula1="1", formula2="60",
        allow_blank=True, showErrorMessage=True, errorTitle="Нужно целое число",
        error="Количество туристов — целое число от 1 до 60."),
        ["E"])

    attach(DataValidation(
        type="decimal", operator="greaterThanOrEqual", formula1="0",
        allow_blank=True, showErrorMessage=True, errorTitle="Нужно число",
        error="Только число, без пробелов и запятых. Дробную часть отделяйте точкой: 4548.50"),
        ["M", "N", "P", "R"])

    for letter, key, *_ in LAYOUT:
        if key not in LIST_SOURCE:
            continue
        source = LIST_SOURCE[key]
        attach(DataValidation(
            type="list", formula1=f"=Справочники!${source}$2:${source}$60",
            allow_blank=True, showErrorMessage=True, errorTitle="Выберите из списка",
            error="Выберите значение из списка. Новое сначала добавьте на лист «Справочники»."),
            [letter])

    area = f"A{FIRST}:U{LAST}"
    for formula, fill in [
        (f'AND($C{FIRST}<>"",$N{FIRST}="")', ERR_FILL),
        (f'AND($C{FIRST}<>"",$M{FIRST}<>"",$N{FIRST}<>"",$N{FIRST}>$M{FIRST})', ERR_FILL),
        (f'AND($C{FIRST}<>"",$Q{FIRST}<>"",$Q{FIRST}<0)', ERR_FILL),
        (f'AND($C{FIRST}<>"",$L{FIRST}="")', WARN_FILL),
        (f'AND($T{FIRST}="{lang["cancelled"]}",$U{FIRST}="")', WARN_FILL),
    ]:
        ws.conditional_formatting.add(area, FormulaRule(formula=[formula], fill=fill, stopIfTrue=False))

    status_range = f"$T${FIRST}:$T${LAST}"
    ws[f"C{TOTAL}"] = f"ИТОГО (только {lang['active'].lower()})"
    ws[f"C{TOTAL}"].font = Font(name="Arial", size=10, bold=True)
    ws[f"L{TOTAL}"] = f'=COUNTIFS({status_range},"{lang["active"]}")'
    for col in ("E", "M", "N", "O", "P", "Q", "R", "S"):
        ws[f"{col}{TOTAL}"] = (f'=SUMIFS(${col}${FIRST}:${col}${LAST},'
                               f'{status_range},"{lang["active"]}")')
    for col in ("E", "L", "M", "N", "O", "P", "Q", "R", "S"):
        cell = ws[f"{col}{TOTAL}"]
        cell.font = Font(name="Arial", size=10, bold=True)
        cell.number_format = "0" if col in ("E", "L") else "#,##0.00"
        cell.border = BOX
        cell.fill = CALC_FILL

    ws[f"C{TOTAL + 1}"] = "Маржа"
    ws[f"C{TOTAL + 1}"].font = Font(name="Arial", size=10, bold=True)
    ws[f"M{TOTAL + 1}"] = f'=IF(M{TOTAL}=0,"",O{TOTAL}/M{TOTAL})'
    ws[f"M{TOTAL + 1}"].number_format = "0.0%"
    ws[f"M{TOTAL + 1}"].font = Font(name="Arial", size=10, bold=True)


def build_payroll(ws, lang):
    ws["A1"] = "Расчёт зарплаты за месяц"
    ws["A1"].font = Font(name="Arial", size=14, bold=True)
    ws["A2"] = "Всё считается из журнала. Руками заполняется только жёлтая ячейка с расходом на рекламу."
    ws["A2"].font = Font(name="Arial", size=10, color="595959")

    inputs = [
        ("A4", "D4", "Расход на рекламу Instagram за месяц, $", 0, "#,##0.00",
         "Заполняется руками — это единственное число, которого нет в журнале.\n"
         "Расход делится поровну на менеджеров, и каждый платит половину своей доли: "
         "вторую половину берёт компания."),
        ("A5", "D5", "Ставка комиссии от прибыли", 0.5, "0%", None),
        ("A6", "D6", "Менеджеров, делящих рекламу", 4, "0", None),
    ]
    for label_cell, value_cell, label, value, fmt, hint in inputs:
        ws[label_cell] = label
        ws[label_cell].font = Font(name="Arial", size=10, bold=True)
        cell = ws[value_cell]
        cell.value = value
        cell.fill = INPUT_FILL
        cell.border = BOX
        cell.number_format = fmt
        cell.font = Font(name="Arial", size=10, color="0000FF")
        if hint:
            note = Comment(hint, "Шаблон")
            note.width, note.height = 330, 120
            cell.comment = note

    for i, title in enumerate(lang["payroll"]):
        header(ws.cell(row=8, column=i + 1), title)
    ws.row_dimensions[8].height = 30

    managers = f"'{JOURNAL}'!$L${FIRST}:$L${LAST}"
    status = f"'{JOURNAL}'!$T${FIRST}:$T${LAST}"
    profit = f"'{JOURNAL}'!$O${FIRST}:$O${LAST}"
    active = lang["active"]

    for i in range(len(MANAGERS)):
        r = 9 + i
        ws.cell(row=r, column=1).value = f'=IF(Справочники!A{i + 2}="","",Справочники!A{i + 2})'
        ws.cell(row=r, column=2).value = f'=IF($A{r}="","",COUNTIFS({managers},$A{r},{status},"{active}"))'
        ws.cell(row=r, column=3).value = f'=IF($A{r}="","",SUMIFS({profit},{managers},$A{r},{status},"{active}"))'
        ws.cell(row=r, column=4).value = f'=IF($A{r}="","",$C{r}*$D$5)'
        ws.cell(row=r, column=5).value = f'=IF($A{r}="","",IF($D$6=0,0,IF($B{r}=0,0,$D$4/$D$6/2)))'
        ws.cell(row=r, column=6).value = f'=IF($A{r}="","",$D{r}-$E{r})'
        for col in range(1, 7):
            cell = ws.cell(row=r, column=col)
            cell.font = Font(name="Arial", size=10, bold=(col == 6))
            cell.border = BOX
            cell.fill = CALC_FILL
            if col == 2:
                cell.number_format = "0"
            elif col > 2:
                cell.number_format = "#,##0.00"

    total_row = 9 + len(MANAGERS) + 1
    ws[f"A{total_row}"] = "ИТОГО"
    for col, letter in enumerate("BCDEF", start=2):
        ws.cell(row=total_row, column=col).value = f"=SUM({letter}9:{letter}{9 + len(MANAGERS) - 1})"
    for col in range(1, 7):
        cell = ws.cell(row=total_row, column=col)
        cell.font = Font(name="Arial", size=10, bold=True)
        cell.border = BOX
        cell.fill = CALC_FILL
        if col == 2:
            cell.number_format = "0"
        elif col > 2:
            cell.number_format = "#,##0.00"

    # COUNTIFS с критерием "<>" по пустому диапазону ведёт себя неоднозначно,
    # поэтому проверки написаны через SUMPRODUCT с явными сравнениями.
    client = f"'{JOURNAL}'!$C${FIRST}:$C${LAST}"
    checks = [
        ("Прибыль по журналу равна сумме по менеджерам",
         f'=IF(ROUND(C{total_row},2)=ROUND(\'{JOURNAL}\'!O{TOTAL},2),"сходится",'
         f'"РАСХОЖДЕНИЕ "&TEXT(C{total_row}-\'{JOURNAL}\'!O{TOTAL},"#,##0.00"))'),
        ("Брони без себестоимости (прибыль не посчитана)",
         f'=SUMPRODUCT(({client}<>"")*(\'{JOURNAL}\'!$N${FIRST}:$N${LAST}=""))'),
        ("Брони без менеджера",
         f'=SUMPRODUCT(({client}<>"")*({managers}=""))'),
        ("Брони с долгом клиента меньше нуля",
         f'=SUMPRODUCT(({client}<>"")*(\'{JOURNAL}\'!$Q${FIRST}:$Q${LAST}<>"")'
         f'*(\'{JOURNAL}\'!$Q${FIRST}:$Q${LAST}<0))'),
        ("Отменённые брони без указанной причины",
         f'=SUMPRODUCT(({status}="{lang["cancelled"]}")'
         f'*(\'{JOURNAL}\'!$U${FIRST}:$U${LAST}=""))'),
    ]

    ws[f"A{total_row + 2}"] = "Проверка"
    ws[f"A{total_row + 2}"].font = Font(name="Arial", size=11, bold=True)
    for i, (label, formula) in enumerate(checks):
        r = total_row + 3 + i
        ws[f"A{r}"] = label
        ws[f"A{r}"].font = Font(name="Arial", size=10)
        cell = ws[f"D{r}"]
        cell.value = formula
        cell.font = Font(name="Arial", size=10, bold=True)
        cell.fill = OK_FILL
        cell.border = BOX
        cell.alignment = Alignment(horizontal="center")

    tail = total_row + 3 + len(checks) + 1
    ws[f"A{tail}"] = ("Все проверки должны показывать «сходится» и нули. "
                      "Любое другое значение — незакрытая строка в журнале.")
    ws[f"A{tail}"].font = Font(name="Arial", size=10, italic=True, color="C00000")

    for col, width in zip("ABCDEF", (46, 13, 15, 15, 18, 15)):
        ws.column_dimensions[col].width = width


def build_guide(ws):
    ws["A1"] = "Как заполнять отчёт"
    ws["A1"].font = Font(name="Arial", size=16, bold=True)

    blocks = [
        ("Что заполняете вы", [
            "Жёлтые ячейки в журнале — это ваш ввод. Серые считаются сами, их трогать не нужно.",
            "Строка считается заполненной, как только вписано имя клиента.",
            "Прибыль, долг клиента и долг партнёру больше не вводятся руками — они выводятся из цены,",
            "себестоимости и оплат. Именно поэтому они всегда сходятся.",
        ]),
        ("Что файл не даст сделать", [
            "Вписать в денежное поле текст или число с запятой — примет только число.",
            "Поставить дату возврата раньше даты вылета.",
            "Написать менеджера, направление, партнёра или статус мимо списка.",
            "Указать количество туристов не целым числом.",
        ]),
        ("Что файл подсветит красным", [
            "Строку без себестоимости — по ней не считается прибыль, и месяц выходит неточным.",
            "Строку, где себестоимость выше цены — продажа в убыток.",
            "Отрицательный долг клиента — обычно это опечатка в сумме оплаты.",
            "Строку без менеджера и отмену без причины — жёлтым.",
        ]),
        ("Отмены", [
            "Отменённую бронь не удаляйте. Поставьте в колонке статуса значение «отменена»",
            "и укажите причину. Такая бронь автоматически выпадает из итогов и из расчёта зарплаты,",
            "но остаётся видна — иначе непонятно, сколько сделок разваливается и почему.",
        ]),
        ("Зарплата", [
            "Лист «Зарплата» считается формулами из журнала. Руками вводится только расход на рекламу.",
            "Раньше этот блок вёлся отдельно и мог разойтись с фактом — в июле так и вышло у троих.",
            "Теперь расхождение невозможно, а блок «Проверка» внизу показывает состояние файла.",
        ]),
        ("Каждый новый месяц", [
            "Щёлкните правой кнопкой по ярлыку листа «Сентябрь» → «Переместить или скопировать» →",
            "поставьте галочку «Создать копию» → назовите лист новым месяцем и очистите жёлтые ячейки.",
            "Все проверки, формулы и списки скопируются вместе с листом.",
        ]),
        ("Одно правило, которое важнее остальных", [
            "Одно название пишется одним способом. «Вьетнам» и «VIETNAM» для отчёта — два разных",
            "направления, «Сарвиноз» и «SARVINOZ» — два разных человека. Ровно для этого сделаны",
            "выпадающие списки: выбирайте из них, а не печатайте руками.",
        ]),
    ]

    row = 3
    for title, lines in blocks:
        ws[f"A{row}"] = title
        ws[f"A{row}"].font = Font(name="Arial", size=12, bold=True, color="1F3864")
        row += 1
        for line in lines:
            ws[f"A{row}"] = line
            ws[f"A{row}"].font = Font(name="Arial", size=10)
            row += 1
        row += 1

    ws[f"A{row}"] = "Легенда"
    ws[f"A{row}"].font = Font(name="Arial", size=12, bold=True, color="1F3864")
    text_rows = list(range(3, row))
    row += 1
    for fill, label in [
        (INPUT_FILL, "жёлтый — заполняете вы"),
        (CALC_FILL, "серый — считается формулой, не редактировать"),
        (ERR_FILL, "красный — ошибка, строку нужно исправить"),
        (WARN_FILL, "оранжевый — заполнено не до конца"),
    ]:
        ws[f"A{row}"].fill = fill
        ws[f"A{row}"].border = BOX
        ws[f"B{row}"] = label
        ws[f"B{row}"].font = Font(name="Arial", size=10)
        row += 1

    ws.column_dimensions["A"].width = 12
    ws.column_dimensions["B"].width = 100
    for r in text_rows:
        if ws[f"A{r}"].value:
            ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
            ws[f"A{r}"].alignment = Alignment(horizontal="left")


def build(lang, outdir: Path) -> Path:
    wb = Workbook()
    build_guide(wb.active)
    wb.active.title = "Инструкция"
    build_references(wb.create_sheet("Справочники"), lang)
    build_journal(wb.create_sheet(JOURNAL), lang)
    build_payroll(wb.create_sheet("Зарплата"), lang)

    path = outdir / lang["file"]
    outdir.mkdir(parents=True, exist_ok=True)
    wb.save(path)
    return path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--outdir", type=Path, default=Path("template"))
    args = parser.parse_args()
    for lang in (UZ, RU):
        print("собрано:", build(lang, args.outdir))


if __name__ == "__main__":
    main()
