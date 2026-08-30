# Study Companion — Frontend

React 19 + Vite single-page app for Study Companion: the AI tutor chat
(streamed responses), file/subject management, quizzes, flashcards, and
account/auth screens. Talks to the FastAPI backend in the sibling
`Study Companion/` repo over a plain REST API with an HttpOnly session
cookie.

## Prerequisites

- Node.js ^20.19.0 or >=22.12.0 (per Vite's requirement)
- The backend running locally (see `../Study Companion/README.md`) — this app has nothing to talk to without it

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

Opens on `http://localhost:5173` by default — the backend's CORS config
expects the frontend at exactly that origin, so keep the default port unless
you also update it on the backend.

## Testing

```bash
npm test
```

Runs the Vitest suite (component tests with React Testing Library + jsdom,
plus the streaming API client tests). No backend or network access required —
everything the tests need is mocked.

## Other scripts

```bash
npm run lint     # ESLint
npm run build    # Production build
npm run preview  # Preview the production build locally
```

## Project layout

- `src/pages/` — routed pages (landing, auth, dashboard tabs)
- `src/components/` — shared UI components (chat, sidebar, quiz/flashcard widgets, etc.)
- `src/services/api.js` — all backend HTTP calls in one place
- `src/context/` — auth and notification providers
