# Study Companion — Frontend

React 19 + Vite single-page app for Study Companion. It provides:

- the AI tutor chat, with streamed answers and thumbs up/down feedback
- file and subject management
- quizzes and spaced-repetition flashcards
- the study overview (streaks, badges)
- the landing and pricing page
- account and auth screens

It talks to the FastAPI backend in the sibling `Study Companion/` repo over REST, plus Server-Sent Events for chat. Authentication uses an HttpOnly session cookie.

## Prerequisites

- Node.js ^20.19.0 or >=22.12.0 (Vite 8's requirement)
- The backend running locally (see `../Study Companion/README.md`). The app has nothing to talk to without it.

## Setup

```bash
npm install
cp .env.example .env
```

`.env` variables:

| Variable | Required | Notes |
|---|---|---|
| `VITE_BACKEND_URL` | Yes | Defaults to `http://localhost:8000` if unset |
| `VITE_GOOGLE_CLIENT_ID` | Optional | Only needed for "Sign in with Google" |

## Running

```bash
npm run dev
```

The app opens on `http://localhost:5173` by default. The backend's CORS config only allows exactly that origin, so keep the default port unless you also change it in the backend's `main.py`.

## Testing

```bash
npm test
```

This runs the Vitest suite: 7 files, 38 tests covering the streaming chat client, session-expiry handling, the chat view (rendered through `ChatRoute`, including switching chats, new-chat URLs and the daily-limit message), chat citation rendering, message feedback, the usage meter and the admin page. The tests use React Testing Library and jsdom, and need no backend or network access because everything is mocked.

GitHub Actions runs `npm ci`, the tests and the production build on every push and pull request (`.github/workflows/tests.yml`). Lint isn't part of that run yet, because it still fails.

## Other scripts

```bash
npm run lint     # ESLint — currently fails with 52 problems, mostly unused `React` imports
npm run build    # Production build (one ~1.4 MB JS chunk; no code splitting yet)
npm run preview  # Preview the production build locally
```

## Project layout

- `src/App.jsx`: the route table, plus the bridge that turns any 401/403 into "session expired" handling
- `src/pages/`: public and auth pages (Landing, Login, Signup, VerifyEmail, ForgotPassword, ResetPassword, Setup)
- `src/layouts/AppLayout.jsx`: the authenticated `/dashboard/*` shell (sidebar, top bar, shared hooks)
- `src/pages/dashboard/`: route wrappers for each dashboard route, listed below
- `src/components/`: feature components (chat, quizzes, flashcards, file manager, sidebar, …)
- `src/components/ui/`: the in-house primitive kit (Button, Card, Modal, Toast, …)
- `src/services/api.js`: every backend call in one place; `ApiError.js` normalises error shapes
- `src/context/`: auth and notification providers
- `src/hooks/`: file-manager, settings and theme hooks
- `src/index.css`: Tailwind v4 import, design tokens (`@theme`) and legacy component CSS

Dashboard routes:

| Route | Shows |
|---|---|
| `/dashboard/overview` | Study overview |
| `/dashboard/chat?session=<id>` | AI tutor chat |
| `/dashboard/assessments?view=quizzes\|flashcards&quiz=<id>` | Quizzes and flashcards |
| `/dashboard/library` | Files and subjects |
| `/dashboard/settings` | Theme and language |
