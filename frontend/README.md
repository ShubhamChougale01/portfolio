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

## Routes
The portfolio has four saved profiles. `/` shows the main one, and each keeps its own address:

| Profile | Look | Address | Code |
|---|---|---|---|
| 1 (main) | Signal: particles that change shape | `/profile-1` | `src/signal/` |
| 2 | Blueprint: technical drawings with a camera blur | `/profile-2` | `src/blueprint/` |
| 3 | Front page: a newspaper | `/profile-3` | `src/frontpage/` |
| 4 | Awake: Signal on near-black, with a cinematic finish | `/profile-4` | `src/awake/` (styles build on `src/signal/`) |

**To switch**, change `MAIN` in `src/site/profile.ts` to 1, 2, 3 or 4 and deploy. Or set `VITE_PROFILE` to the number in the hosting settings and redeploy. To try one locally: `VITE_PROFILE=3 npm run dev`.

Words, facts and links shared by all three live in `src/site/content.ts`; projects are in `src/data/projects.json`. The original portfolio stays at `/v1` (`src/pages/Index.tsx`).

`vercel.json` in this folder rewrites unknown paths to `index.html` so these addresses can be opened directly.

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
