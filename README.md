# Turon Tour B2C Sales Command Center

Первая версия продукта для руководителя отдела B2C-продаж Turon Tour.

Цель продукта: сокращать время от появления коммерческого отклонения до конкретного управленческого действия РОПа.

Основной цикл:

`Outcome -> Forecast -> Exception -> Diagnosis -> Object -> Action`

## Что находится в репозитории

- `index.html`, `styles.css`, `app.js` - интерактивный прототип первого экрана РОПа;
- `data/dashboard.json` - обезличенный демонстрационный срез, восстановленный из текущих Excel-файлов;
- `docs/01-source-audit.md` - аудит текущих файлов, формул и качества данных;
- `docs/02-domain-and-data-contract.md` - canonical funnel, словарь сущностей и data contract;
- `docs/03-kpi-alerts-forecast.md` - KPI, forecast и deterministic alerts;
- `docs/04-dashboard-and-mvp.md` - IA, спецификация первого экрана, drill-down и MVP scope.

## Локальный запуск

```bash
python -m http.server 8080
```

Открыть `http://localhost:8080`.

## Статус данных

Прототип использует только агрегаты. Исходные Excel/PDF и персональные данные клиентов в репозиторий не добавляются.

Текущий July 2026 срез содержит data-quality ограничения. Поэтому некоторые значения показаны как `минимум`, `не рассчитано` или `требует подтверждения`, а не как ложные точные цифры.

