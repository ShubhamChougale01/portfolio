# Portfolio Frontend

React 18 + TypeScript + Vite single-page portfolio, styled with Tailwind CSS and shadcn/ui, with an AI chatbot sidebar and a contact form.

## Prerequisites
- Node.js >= 20.19

## Setup

```bash
cd frontend
npm install
```

## Usage

```bash
npm run dev
```

Runs at `http://localhost:8080` (configured in `vite.config.ts`). Requires the Django backend running at `http://localhost:8000` (see `../backend_p/README.md`) for the chatbot and contact form to work.

Other scripts:
```bash
npm run build       # production build
npm run build:dev   # development-mode build
npm run preview      # preview a production build locally
npm run lint         # eslint
```

## Backend URL
Set in `src/lib/api.ts`: `VITE_API_URL` if defined at build time, otherwise `http://localhost:8000` on localhost and the Render service everywhere else.

## Structure
```
src/
├── components/   # Header, Hero, About, Projects, Skills, Contact, AIChatbot
├── pages/        # Index page — assembles all sections
├── hooks/        # Custom React hooks (focus trap, toast)
└── lib/          # Utility functions and API clients
```

## Deployment
Deploys to Vercel with `frontend/` as the root directory. `vercel.json` sends unknown URLs to the app, which shows its own 404 page.

---
MIT License
