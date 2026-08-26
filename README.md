# Turon Tour B2C Sales Command Center

Первая версия продукта для руководителя отдела B2C-продаж Turon Tour.

Цель продукта: сокращать время от появления коммерческого отклонения до конкретного управленческого действия РОПа.

Основной цикл:

`Outcome -> Forecast -> Exception -> Diagnosis -> Object -> Action`

## Что находится в репозитории

- `index.html`, `styles.css`, `app.js` - интерактивный прототип первого экрана РОПа;
- `rop.html`, `rop.css`, `rop.js` - система продаж для РОПа: семь экранов на данных из Excel;
- `funnel.html`, `funnel.css`, `funnel.js` - воронка продаж: один экран, фильтры по периоду и менеджеру;
- `scripts/build_rop_dataset.py` - разбор Excel в датасет системы РОПа;
- `scripts/build_funnel_dataset.py` - разбор месячных Excel-отчётов в датасет воронки;
- `data/dashboard.json` - обезличенный демонстрационный срез, восстановленный из текущих Excel-файлов;
- `data/rop.json` - агрегаты по менеджерам, партнёрам, направлениям, рекламе и деньгам;
- `data/funnel.json` - лиды и бронирования для экрана воронки;
- `docs/01-source-audit.md` - аудит текущих файлов, формул и качества данных;
- `docs/02-domain-and-data-contract.md` - canonical funnel, словарь сущностей и data contract;
- `docs/03-kpi-alerts-forecast.md` - KPI, forecast и deterministic alerts;
- `docs/04-dashboard-and-mvp.md` - IA, спецификация первого экрана, drill-down и MVP scope.

## Локальный запуск

```bash
python -m http.server 8080
```

Открыть `http://localhost:8080` - финансовый обзор, `http://localhost:8080/funnel.html` - воронка.

## Публикация

GitHub Pages в этом репозитории раздаёт корень ветки `main`, поэтому отдельный
воркфлоу не нужен: страницы уходят в прод сразу после слияния в `main`.

- система продаж (РОП) - `https://amalsabitov98-art.github.io/dashboardb2c/rop.html`
- воронка продаж - `https://amalsabitov98-art.github.io/dashboardb2c/funnel.html`
- финансовый обзор - `https://amalsabitov98-art.github.io/dashboardb2c/`

Файл `.nojekyll` отключает обработку Jekyll, чтобы служебные каталоги отдавались
как есть.

## Пересборка датасетов

```bash
pip install openpyxl
PYTHONPATH=scripts python3 scripts/build_rop_dataset.py <файл.xlsx> --out data/rop.json
python3 scripts/build_funnel_dataset.py <файл.xlsx> --out data/funnel.json
```

Экран РОПа считается целиком из Excel: маржа по партнёрам и направлениям,
прибыль на бронь, динамика месяцев, отдача от рекламы, взаиморасчёты и сверка
зарплатного блока с суммой строк. Направления и партнёры приводятся к единому
написанию - в исходниках они записаны в трёх алфавитах.

Колонка `общий таргет` в Excel - это расходы на рекламу Instagram за месяц.
Она делится поровну на старших менеджеров, каждый платит половину своей доли.

Продажи, прибыль, менеджеры, направления, таргет и комиссия берутся из Excel как
есть. Этапы до продажи в исходных файлах отсутствуют, поэтому достраиваются
моделью и помечены флагом `modelled` - их заменяет выгрузка из CRM.

## Статус данных

Прототип использует только агрегаты. Исходные Excel/PDF и персональные данные клиентов в репозиторий не добавляются.

Текущий July 2026 срез содержит data-quality ограничения. Поэтому некоторые значения показаны как `минимум`, `не рассчитано` или `требует подтверждения`, а не как ложные точные цифры.

