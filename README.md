# Turon Tour B2C Sales Command Center

Первая версия продукта для руководителя отдела B2C-продаж Turon Tour.

Цель продукта: сокращать время от появления коммерческого отклонения до конкретного управленческого действия РОПа.

Основной цикл:

`Outcome -> Forecast -> Exception -> Diagnosis -> Object -> Action`

## Что находится в репозитории

- `index.html`, `styles.css`, `app.js` - интерактивный прототип первого экрана РОПа;
- `funnel.html`, `funnel.css`, `funnel.js` - воронка продаж: экран РОПа и рабочее место менеджера;
- `scripts/build_funnel_dataset.py` - разбор месячных Excel-отчётов в датасет воронки;
- `data/dashboard.json` - обезличенный демонстрационный срез, восстановленный из текущих Excel-файлов;
- `data/funnel.json` - лиды и бронирования для экрана воронки;
- `docs/01-source-audit.md` - аудит текущих файлов, формул и качества данных;
- `docs/02-domain-and-data-contract.md` - canonical funnel, словарь сущностей и data contract;
- `docs/03-kpi-alerts-forecast.md` - KPI, forecast и deterministic alerts;
- `docs/04-dashboard-and-mvp.md` - IA, спецификация первого экрана, drill-down и MVP scope;
- `docs/05-funnel-dashboard.md` - воронка: модель этапов, экран РОПа, экран менеджера.

## Локальный запуск

```bash
python -m http.server 8080
```

Открыть `http://localhost:8080` - финансовый обзор, `http://localhost:8080/funnel.html` - воронка.

## Публикация

GitHub Pages в этом репозитории раздаёт корень ветки `main`, поэтому отдельный
воркфлоу не нужен: страницы уходят в прод сразу после слияния в `main`.

- финансовый обзор - `https://amalsabitov98-art.github.io/dashboardb2c/`
- воронка продаж - `https://amalsabitov98-art.github.io/dashboardb2c/funnel.html`

Файл `.nojekyll` отключает обработку Jekyll, чтобы служебные каталоги отдавались
как есть.

## Пересборка датасета воронки

```bash
pip install openpyxl
python3 scripts/build_funnel_dataset.py <файл.xlsx> --out data/funnel.json
```

Продажи, прибыль, менеджеры, направления, таргет и комиссия берутся из Excel как
есть. Этапы до продажи в исходных файлах отсутствуют, поэтому достраиваются
моделью и помечены флагом `modelled` - их заменяет выгрузка из CRM.

## Статус данных

Прототип использует только агрегаты. Исходные Excel/PDF и персональные данные клиентов в репозиторий не добавляются.

Текущий July 2026 срез содержит data-quality ограничения. Поэтому некоторые значения показаны как `минимум`, `не рассчитано` или `требует подтверждения`, а не как ложные точные цифры.

