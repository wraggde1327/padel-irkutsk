# Падел-турнир, Иркутск

Telegram Mini App для месячного падел-турнира на трёх площадках: регистрация пар и одиночек, квалификация, три дивизиона, плей-офф, финалы офлайн.

Сейчас закрыты **этап 0** (макеты) и **этап 1** (каркас, вход, админка настроек).

## Что в репозитории

| Путь | Что это |
|---|---|
| `cursor_spec.md` | Полное ТЗ: стек, этапы, экраны, Prisma, API, оплата |
| `design/mockups` | Макеты шести экранов в рамке телефона (этап 0) |
| `design/PLAN.md` | План кадров |
| `design/tokens.md` | Цвета, кегли, цели касания → будущие CSS-переменные |
| `design/REVIEW.md` | Проверка макетов по §4 |
| `design/screens/` | Скриншоты светлой и тёмной темы |
| `demo/` | Кликабельный прототип на тестовых данных (не боевой код) |
| `apps/api/prisma/schema.prisma` | Схема БД (Prisma 6) |
| `tracker/` | Офлайн-трекер мини-турнира (падел/теннис), только браузер |
| `split-money-travel/` | Офлайн-SPA для финансов совместных поездок, только браузер |
| `.cursor/rules/project.mdc` | Правила для Cursor |

Клубы, партнёры и фамилии в макетах — заглушки. Реальные названия вносит администратор.

## Ссылки

| Что | URL |
|---|---|
| Постоянное демо (без сервера) | https://wraggde1327.github.io/padel-irkutsk/ |
| Трекер мини-турнира | https://wraggde1327.github.io/padel-irkutsk/tracker/ |
| Split Money Travel | https://wraggde1327.github.io/padel-irkutsk/split-money-travel/ |
| Код на GitHub | https://github.com/wraggde1327/padel-irkutsk |
| Живое приложение (API + БД) | временный туннель — спросите агента или поднимите `pnpm --filter api start` |

На Pages — только просмотр Mini App. Вход, запись и админка работают на живом API.

## Split Money Travel

Отдельное статическое приложение в `split-money-travel/` (HTML/CSS/JS, без бэкенда). Несколько поездок в `localStorage`, общак, личные расходы, долги и курсы валют. После мержа в `main` GitHub Actions копирует его в артефакт Pages как `/split-money-travel/`.

Открыть: [https://wraggde1327.github.io/padel-irkutsk/split-money-travel/](https://wraggde1327.github.io/padel-irkutsk/split-money-travel/)

```bash
node --test split-money-travel/test/money.test.mjs split-money-travel/test/calc.test.mjs split-money-travel/test/currency.test.mjs split-money-travel/test/store.test.mjs
node split-money-travel/test/e2e.mjs
```

## Трекер мини-турнира

Отдельное статическое приложение в `tracker/` (HTML/CSS/JS, без бэкенда). Данные только в `localStorage` браузера. После мержа в `main` GitHub Actions копирует его в артефакт Pages как `/tracker/`.

Открыть: [https://wraggde1327.github.io/padel-irkutsk/tracker/](https://wraggde1327.github.io/padel-irkutsk/tracker/)

Локально: `pnpm --filter web dev` → http://127.0.0.1:4174/tracker/ или просто открыть `tracker/index.html`.

Несколько турниров в одном браузере. Главная — список (открыть / переименовать / удалить / создать). Создание: формат → его настройки. Корты считаются сами (`игроков ÷ 4`), лишние сидят по очереди. Форматы: Наш/Свободный, американо, мексикано, эскалера, кинг (сумма очков 15/17/19/21, смешанный, парный Team). Карточка матча — две колонки (пара + компактное поле счёта; крутилка в нижнем шите). Геймы — сет до N с опциональным решающим. Режим счёта можно сменить после старта: старые круги не пересчитываются. Прошлые круги сворачиваются: по строке на корт, новый круг сверху. Турнир можно завершить из настроек (только чтение, в списке «Завершён», открыть снова). Настройки — шестерёнка в шапке. Экспорт и импорт JSON-файлом, без тихой перезаписи. Данные только в браузере, без бэкенда.

```bash
node --test tracker/test/logic.test.mjs tracker/test/formats.test.mjs tracker/test/fixed.test.mjs tracker/test/store.test.mjs
node tracker/test/e2e.mjs
```

## Вход

На главной / в профиле:

1. **Telegram** — из Mini App ID подтягивается сам; иначе код в бота.
2. **Телефон** — SMS с кодом.
3. **Email** — код на почту.
4. **Гостевой вход** — для тестов, без кода.

После Telegram / телефона / email нужно указать **имя, фамилию и телефон**. Пока профиль не заполнен, в турнир записаться нельзя.

Пока нет боевых SMS/email-провайдеров, при `ALLOW_DEV_LOGIN=true` код показывается на экране (и в логе API).

## Как запустить у себя

1. Скопируйте репозиторий (кнопка **Create repo** в Cursor).
2. Дальше локально:

```bash
# Postgres: docker compose up -d
# или локальный PostgreSQL 16 с DATABASE_URL из .env.example
cp .env.example .env
# в .env поставьте ALLOW_DEV_LOGIN=true и OWNER_TELEGRAM_ID=9009
pnpm install
pnpm --filter api exec prisma migrate dev --name init
pnpm --filter api db:seed
pnpm dev    # API :4822 и Mini App :4174
```

3. Откройте http://127.0.0.1:4174 → **Профиль** → тестовый вход:
   - **Игрок** — только приложение, без админки
   - **Админ** — чемпионаты, настройки, площадки, партнёры, жеребьёвка
   - **Владелец** — то же плюс назначение админов

Админка: http://127.0.0.1:4174/admin (после входа админом или владельцем). В проде `ALLOW_DEV_LOGIN=false`.

## Макеты (этап 0)

```bash
pnpm install
pnpm --filter mockups dev    # http://localhost:4821
pnpm --filter mockups build
```

На обзоре шесть телефонов рядом и переключатель темы. Один экран: `/?screen=home&theme=dark` (`home`, `register`, `matches`, `table`, `bracket`, `profile`).

## Демо-прототип

```bash
pnpm --filter padel-tma-demo dev
```

## Правила

- Секреты только в `.env`. Шаблон — `.env.example`.
- Интерфейс на русском. Названия клубов и спонсоров не выдумываем.
- Этап 1 не начинаем без «ок» по макетам.

Открытые вопросы к заказчику — `cursor_spec.md` §14. Пока работаем по допущениям A1–A14.
