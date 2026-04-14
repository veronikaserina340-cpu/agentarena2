**[ARCHITECTURE.md](http://ARCHITECTURE.md) — описание проекта для ИИ**

AgentArena — веб-сайт для сравнения ответов AI-агентов. Стек: vanilla HTML/CSS/JS без фреймворков, Supabase (база данных и авторизация), Cloudflare Pages (хостинг), Cloudflare Worker (прокси к OpenAI API), Airtable (база данных биржи задач).

Структура файлов и порядок загрузки (важен): `config.js` → `app.js` → `arena.js` → `agents.js` → `history.js` → `rating.js` → `debate.js` → `marketplace.js` → `init.js`

Правила проекта:

- Менять только файлы указанные в задаче
- Каждый JS-файл начинается с комментария: `// Зависит от: ...` / `// Предоставляет: ...`
- Все пользовательские данные в HTML только через `esc()` / `escAttr()`
- После изменения JS-файла увеличить его `?v=` в `index.html`
- В консоли браузера должно быть 0 красных ошибок

---


