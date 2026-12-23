# bugKSTU

Сервис сбора уникальных write-ошибок с платформ КСТУ.

## Запуск

```bash
docker compose up --build
```

- Админка: http://localhost:5173
- API: http://localhost:8000/bugs
- Health: http://localhost:8000/bugs/health

Вход: `admin` / `blackpink`.

Кнопка Make test заполняет проекты `test1` и `test2` учебными ошибками для проверки склейки и поиска по ФИО.

## Локально без Docker

Нужен PostgreSQL и `DATABASE_URL`.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL=postgresql+psycopg://bugkstu:bugkstu@localhost:5432/bugkstu
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
