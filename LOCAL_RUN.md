# Локальный запуск и перезапуск с нуля

Для запуска нужны только Docker и Docker Compose v2. Node.js и pnpm нужны только для разработки и тестов
вне контейнеров. Свободные порты по умолчанию: `3000`, `3001`, `3002`, `3003`, `5432`.

При первом старте контейнер `api` сам применяет миграции и создаёт демо-данные (`Demo Studio`).

После запуска доступны:

| Сервис                                         | Адрес                          |
| ---------------------------------------------- | ------------------------------ |
| Web (админка, публичное бронирование, кабинет) | http://localhost:3001          |
| API / Swagger UI                               | http://localhost:3000/api/docs |
| Документация                                   | http://localhost:3002/docs     |
| Внешняя система (mock-external)                | http://localhost:3003          |

Вход в админку: телефон `+7 900 000-00-01`, тестовый код `0000`.

## Linux

Проверено 26.12.2026: **Ubuntu 26.04.1 LTS (x86_64, kernel 7.0.0-48-generic), Docker 29.8.2,
Docker Compose v5.5.1**.

### 1. Первый запуск

1. Перейти в корень репозитория:

   ```bash
   cd /path/to/test-booking
   ```

2. Создать `.env` из шаблона:

   ```bash
   cp .env.example .env
   ```

3. Собрать образы и запустить сервисы в фоне:

   ```bash
   docker compose up --build -d
   ```

4. Дождаться статуса `healthy` у `api` и `postgres` (повторить через несколько секунд):

   ```bash
   docker compose ps
   ```

5. Проверить API:

   ```bash
   curl -s http://localhost:3000/api/health
   ```

   Ожидается `200` и JSON вида `{"status":"ok","database":"up",...}`.

### 2. Остановка (данные сохраняются)

Остановить сервисы:

```bash
docker compose down
```

Запустить снова без пересборки и без потери данных:

```bash
docker compose up -d
```

### 3. Перезапуск с нуля

Удалить контейнеры и volume с БД, затем пересобрать и запустить заново (миграции и seed применятся
автоматически):

```bash
docker compose down -v
docker compose up --build -d
docker compose ps
curl -s http://localhost:3000/api/health
```

Проверить, что демо-бизнес создан заново:

```bash
curl -s http://localhost:3000/api/public/businesses/demo-studio
```

### 4. Полезные команды

```bash
docker compose logs -f api    # логи API
docker compose restart api    # перезапустить API
docker compose stop           # остановить контейнеры
docker compose start          # запустить остановленные
```

## Windows (PowerShell)

Нужен Docker Desktop с Linux-контейнерами (WSL 2). В текущей Linux-среде эти команды не
проверялись. В PowerShell используйте `curl.exe`, потому что `curl` — это алиас `Invoke-WebRequest`.

### 1. Первый запуск

1. Перейти в корень репозитория:

   ```powershell
   cd C:\path\to\test-booking
   ```

2. Создать `.env` из шаблона:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Собрать образы и запустить сервисы в фоне:

   ```powershell
   docker compose up --build -d
   ```

4. Дождаться статуса `healthy` у `api` и `postgres`:

   ```powershell
   docker compose ps
   ```

5. Проверить API:

   ```powershell
   curl.exe -s http://localhost:3000/api/health
   ```

6. При желании открыть web в браузере:

   ```powershell
   Start-Process http://localhost:3001
   ```

### 2. Остановка (данные сохраняются)

```powershell
docker compose down
```

Запустить снова без потери данных:

```powershell
docker compose up -d
```

### 3. Перезапуск с нуля

```powershell
docker compose down -v
docker compose up --build -d
docker compose ps
curl.exe -s http://localhost:3000/api/health
```

Проверить демо-бизнес:

```powershell
curl.exe -s http://localhost:3000/api/public/businesses/demo-studio
```

### 4. Полезные команды

```powershell
docker compose logs -f api
docker compose restart api
docker compose stop
docker compose start
```

## macOS (Apple Silicon и Intel)

Нужен Docker Desktop for Mac; перед командами приложение Docker должно быть запущено. В текущей
Linux-среде эти команды не проверялись.

### 1. Первый запуск

1. Перейти в корень репозитория:

   ```bash
   cd ~/path/to/test-booking
   ```

2. Создать `.env` из шаблона:

   ```bash
   cp .env.example .env
   ```

3. Собрать образы и запустить сервисы в фоне:

   ```bash
   docker compose up --build -d
   ```

4. Дождаться статуса `healthy` у `api` и `postgres`:

   ```bash
   docker compose ps
   ```

5. Проверить API:

   ```bash
   curl -s http://localhost:3000/api/health
   ```

6. При желании открыть web в браузере:

   ```bash
   open http://localhost:3001
   ```

### 2. Остановка (данные сохраняются)

```bash
docker compose down
```

Запустить снова без потери данных:

```bash
docker compose up -d
```

### 3. Перезапуск с нуля

```bash
docker compose down -v
docker compose up --build -d
docker compose ps
curl -s http://localhost:3000/api/health
```

Проверить демо-бизнес:

```bash
curl -s http://localhost:3000/api/public/businesses/demo-studio
```

### 4. Полезные команды

```bash
docker compose logs -f api
docker compose restart api
docker compose stop
docker compose start
```

## Если порт занят

Измените нужный порт в `.env` (`API_PORT`, `WEB_PORT`, `DOCS_PORT`, `MOCK_EXTERNAL_PORT`,
`POSTGRES_PORT`) и перезапустите:

```bash
docker compose down -v
docker compose up --build -d
```
