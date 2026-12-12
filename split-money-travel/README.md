# Split Money Travel

Локальное статическое SPA для расчёта финансов в совместных поездках. Данные только в `localStorage`, без бэкенда.

После мержа в `main` GitHub Pages публикует приложение по адресу:

[https://wraggde1327.github.io/padel-irkutsk/split-money-travel/](https://wraggde1327.github.io/padel-irkutsk/split-money-travel/)

Локально: открыть `split-money-travel/index.html` или раздать папку статическим сервером.

## Возможности

- Несколько поездок, участники, визуальные связи (пара / семья) без влияния на расчёт
- Общак с равным пополнением и зелёной полоской «внесено / остаток»
- Расходы с общего или личного счёта, деление поровну или вручную (с проверкой суммы)
- Долги и возвраты: займы остаются парой людей, расходы по-прежнему схлопываются в переводы «кто кому должен»
- Единый курс валют (open.er-api.com → ЦБ РФ → Frankfurter, кеш офлайн, правка вручную) и запас на обмен, чтобы расчёт не уходил в минус на комиссию
- Суммы в счетах и итогах переключаются по нажатию: наша валюта → валюта поездки → доллар
- Экспорт / импорт JSON

## Тесты

```bash
node --test split-money-travel/test/money.test.mjs split-money-travel/test/calc.test.mjs split-money-travel/test/currency.test.mjs split-money-travel/test/store.test.mjs
node split-money-travel/test/e2e.mjs
```
