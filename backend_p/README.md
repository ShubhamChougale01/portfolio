# Portfolio Backend (Django)

Single Django project that powers the portfolio's contact form and AI chatbot. There is no separate FastAPI/RAG microservice — everything runs from this one app, served on port 8000.

## Features
- Django REST Framework API
- `/rag` — RAG-based chatbot endpoint (TF-IDF retrieval + FAISS + Groq LLM)
- `/api/contact/` — contact form submissions, stored in the database and emailed on
- Both endpoints are rate limited by IP
- CORS enabled for the Vercel-hosted frontend

## Setup

Requires Python 3.11 or newer.

```bash
cd backend_p
python -m venv venv
source venv/bin/activate      # venv\Scripts\activate on Windows
pip install -r requirements.txt
python manage.py migrate
```

Create a `.env` file in `backend_p/` (not committed — see `.gitignore`):

```env
GROQ_API_KEY=your_groq_api_key_here
DJANGO_SECRET_KEY=your_generated_secret_key
```

`DJANGO_SECRET_KEY` is required — there is no fallback, so the app raises
`ImproperlyConfigured` at startup if it is missing. Generate one with:

```bash
python manage.py shell -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

`ALLOWED_HOSTS` defaults to the Render host plus `localhost`/`127.0.0.1`; set
`DJANGO_ALLOWED_HOSTS` (comma-separated) when deploying to a different domain.
See `.env.example` for the full list.

### Production email

Set `RESEND_API_KEY` on Render. Free services there block the SMTP ports, so the
Gmail settings only work locally or on a paid instance. Without a verified domain,
Resend only delivers to the address its account was opened with, which must match
`CONTACT_NOTIFY_EMAIL`. Run `python check_email.py` to test a configuration.

### Production database

Without `DATABASE_URL` the app uses SQLite, which is only suitable locally. On
Render, set it to a hosted Postgres URL and make sure the build command runs both
`python manage.py migrate` and `python manage.py collectstatic --noinput`.

## Usage

```bash
python manage.py runserver
```

Runs at `http://localhost:8000`, where the frontend looks for it in dev (override with `VITE_API_URL`).

```bash
python manage.py test
```

## API

### POST /rag
- **Body:** `{ "question": "your question here", "history": [{ "role": "user", "content": "..." }] }` (`history` is optional)
- **Returns:** `{ "answer": "..." }`
- Retrieves relevant chunks from the resume PDF + project summaries via TF-IDF embeddings + FAISS, then asks Groq's `openai/gpt-oss-120b` model to answer using that context.

### POST /api/contact/
- **Body:** `{ "name": "...", "email": "...", "subject": "...", "message": "..." }`
- Saves the submission to the `ContactSubmission` model and emails it on.
- **Returns:** `{ "status": "success", "notified": true }`. `notified` is `false` when the email was not sent.

### GET /healthz
- **Returns:** `{ "status": "ok" }`. `.github/workflows/keep-alive.yml` pings it every 10 minutes so the free Render instance doesn't go to sleep. GitHub turns scheduled workflows off after 60 days without repository activity; re-enable it from the Actions tab.

### POST /api/chat
- Stub echo endpoint (`{"response": "You said: <message>"}`) — not used by the frontend.

## Configuration
- Knowledge base source: `api/static/Shubham_AI.pdf` (resume) + `frontend/src/data/projects.json`.
- The FAISS/TF-IDF index is rebuilt at process startup — replace the PDF or edit the JSON and restart to update the chatbot's knowledge.
- Groq API key is read from the `GROQ_API_KEY` environment variable; never commit it.

---
MIT License
