# kbtu_map_web

**Сайт:** https://map-main-kbtu.vercel.app — вход по почте `@kbtu.kz`.

**Campus Tap** — веб-приложение с картой главного корпуса КБТУ: этажи 0–5, поиск аудиторий, мест
и преподавателей (с поправкой на опечатки), маршрут от точки А до точки Б по лестнице или на лифте,
вход по почте `@kbtu.kz` и встроенная админ-панель (редактор этажей, преподаватели, роли).

- **backend/** — FastAPI (Python 3.12): данные кампуса, маршруты, поиск, пользователи и роли.
- **frontend/** — React 18 + Vite: интерфейс (карта на SVG, Material 3).
- **tools/** — описание планов этажей и генератор стартовых данных.
- `firestore.rules`, `firebase.json`, `.firebaserc` — правила доступа Firestore и привязка к проекту Firebase.

## Запуск (Docker, одной командой)

```bash
docker compose up --build
```

Сайт: http://localhost:8080. Остановить: `Ctrl + C` или `docker compose down`.

- Демо без Firebase (любая почта `@kbtu.kz`, вы сразу администратор, данные хранятся на этом сервере):
  `DEMO=true docker compose up --build`
- Другой порт: `PORT=3000 docker compose up --build`

Внутри два контейнера: `backend` (uvicorn, порт 8000 внутри сети) и `frontend` (nginx раздаёт
собранный React и проксирует `/api` на backend).

## Деплой: Vercel (сайт) + Render (API)

- **Render** — бэкенд по `render.yaml` (New → Blueprint → этот репозиторий). Переменная
  `CORS_ORIGINS` — адрес сайта на Vercel, например `https://campus-tap.vercel.app`.
  Демо-режим на Render не запустится (защита от `DEMO=true` на публичном сервере).
- **Vercel** — фронтенд: Root Directory `frontend`, переменная `VITE_API_URL` — адрес сервиса
  на Render, например `https://campus-tap-api.onrender.com`. Настройки сборки — в `frontend/vercel.json`.
- **Firebase** → Authentication → Settings → Authorized domains: добавить домен Vercel.
- Бесплатный Render засыпает через 15 минут без запросов: первый запрос после этого идёт ~30–60 с.

## Запуск для разработки

```bash
# терминал 1 — backend
cd backend
python -m venv .venv && .venv\Scripts\activate      # Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload                       # демо: set DEMO=true (PowerShell: $env:DEMO="true")

# терминал 2 — frontend
cd frontend
npm install
npm run dev                                         # http://localhost:5173, /api → localhost:8000
```

Тесты: `cd backend && pytest` (маршруты, поиск, API демо-режима) и `cd frontend && npx vitest run`.

## Структура

```
backend/app/
  main.py          приложение FastAPI, CORS, обработчик ошибок
  api/             маршруты /api/* (campus, navigation, users)
  core/            настройки, ошибки, проверка Firebase ID-токена
  db/              клиент Firestore (REST) и локальное хранилище SQLite (демо)
  migration/       стартовые планы этажей (seed/campus.json) и схема локальной БД
  schemas/         модели Pydantic: этаж, помещение, граф, маршрут, пользователь
  services/        кэш данных кампуса, алгоритм Дейкстры, поиск, проверка этажа, роли
frontend/src/
  components/      UI-компоненты: карта, карточка места, панель маршрута, админка
  context/         Auth / Campus / Ui — общее состояние
  pages/           вход, подтверждение почты, карта, поиск, админ-страницы
  services/        Firebase Auth, клиент API, тема Material 3, геометрия карты
  App.jsx, main.jsx, styles.css
```

API (всё под `/api`): `GET /config`, `POST /me`, `GET /campus`, `PUT /floors/{level}`,
`POST /floors/import-seed`, `POST /floors/check`, `PUT|DELETE /staff/{id}`, `POST /route`,
`GET /search`, `GET|PUT /history`, `GET /users`, `PATCH /users/{uid}`, `GET /health`. Документация: http://localhost:8000/docs
при запуске backend для разработки.

## Firebase

Проект `kbtu-map-app`, те же аккаунты и та же база, что и раньше.

- **Вход** (регистрация, подтверждение почты, сброс пароля) идёт в браузере через Firebase JS SDK.
- **Данные** (Firestore) читает и пишет backend, передавая ID-токен пользователя. Поэтому правила
  из `firestore.rules` по-прежнему действуют, а сервисный ключ не нужен. Backend сам проверяет токен
  (подпись Google, подтверждённая почта `@kbtu.kz`).
- Модель данных не изменилась:
  - `floors/L{n}` — этаж целиком: фигуры (`shapes`), точки (`nodes`), связи (`edges`);
  - `staff/{id}` — сотрудник и `roomId` его кабинета;
  - `users/{uid}` — профиль и роль (`student` / `admin`);
  - `recentRoutes/{uid}` — последние 10 маршрутов пользователя (`items`: откуда, куда, время).
    Доступ — только у самого пользователя. Пока правила с этим блоком не опубликованы,
    история хранится в браузере, а после публикации сама переносится в Firestore.
- Опубликовать правила: `firebase deploy --only firestore:rules` (или Firestore → Rules в консоли).
- **Первый администратор:** зарегистрируйтесь и подтвердите почту, затем в консоли Firestore:
  `users` → ваш документ → `role` = `admin`. Дальше админов назначают из приложения.
- Если в базе нет планов: Профиль → Админ-панель → «Восстановить исходные планы KBTU».

## Деканаты

Контакты деканатов (телефон, почта, Instagram, номера кабинетов) лежат в
`backend/app/migration/seed/deans.json`. Кабинет привязывается к карте **по номеру**, поэтому поиск
«ШИТиИ», «деканат шитии» и «264» открывает одно и то же место с контактами. Если деканат переехал,
поменяйте номер в `rooms` и перезапустите backend. Деканат без кабинета на карте (`rooms: []`,
есть `address`) показывается в поиске с адресом и контактами.

## Названия мест

Известные места (Ректор, Карьерный центр, Лаборатория Gamedev, Зал Независимости и т. д.) лежат в
`backend/app/migration/seed/places.json` и привязываются к помещениям **по номеру**. Название
подставляется при загрузке карты, только если у помещения его ещё нет — правка в редакторе важнее.
После сохранения этажа в редакторе названия записываются и в Firestore.

## Стартовые планы этажей

Описаны в `tools/floors_spec.py`. Генератор пишет `backend/app/migration/seed/campus.json`:

```bash
python tools/gen_seed.py
```

Номера и границы комнат перенесены по скриншотам низкого разрешения: их нужно проверить на месте
и поправить в редакторе. Лестницы связаны между этажами по ID (`A`, `B` — левое крыло, `C`, `D` —
правое, `E` — центр, `F`, `G` — углы нижнего корпуса, `H`, `I`, `J` — центр 1–2 этажа). Лифт добавляется
в редакторе с одинаковым ID на каждом этаже, после этого появляется маршрут «На лифте».
