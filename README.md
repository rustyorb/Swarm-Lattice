<div align="center">
  <h1>🐝 SwarmLattice</h1>
  <p><strong>Massively parallel, multi-provider agentic swarm orchestrator</strong></p>

  [![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
  [![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)](https://vitejs.dev/)
  [![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
  [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
</div>

<hr />

## Overview

SwarmLattice takes a single user prompt, uses an "L0 orchestrator" LLM call to decompose it into up to 50 atomic sub-tasks, runs each sub-task as an independent worker call (in parallel or as a dependency chain), and then synthesizes the collected worker outputs into one dense, cohesive artifact (Markdown, JSON, or CSV). Everything runs from a React SPA backed by a small Express API that proxies requests to the configured LLM provider.

## Features

- **Plan → Review → Execute pipeline** — the orchestrator produces a JSON plan of sub-tasks (`src/lib/orchestrator.ts`), which is shown for review (`PlanReview.tsx`) before the swarm executes.
- **Live swarm view** — real-time per-worker status, token usage, and logs while workers run (`SwarmLiveView.tsx`, `SwarmNodeGraph.tsx`).
- **Multi-provider support** — Gemini, OpenAI, Anthropic, OpenRouter, Venice AI, and local Ollama/LM Studio endpoints, configurable per-provider in the Settings modal (`SettingsModal.tsx`).
- **Worker tool sandbox** — server-side endpoints for web search (DuckDuckGo HTML scrape), web fetch (HTML → sanitized text via Cheerio), and a `vm`-based JS code sandbox (`server.ts`).
- **Synthesis engine** — combines successful worker payloads into a single exhaustive Markdown/JSON/CSV artifact, tracking accepted vs. rejected workers (`src/lib/synthesis.ts`).
- **Artifact viewer** — post-synthesis viewer with an in-line conversational assistant for rewriting/editing the artifact (`ArtifactViewer.tsx`).

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS 4, `lucide-react`, `motion`, `react-markdown`, D3 |
| Backend | Express 4 (dev: Vite middleware mode; prod: static file serving), `tsx` for TS execution |
| LLM integration | `@google/genai` (Gemini) + raw `fetch` proxies for OpenAI/Anthropic/OpenRouter/Venice AI/Ollama/LM Studio |
| Scraping/sandbox | `cheerio` (HTML parsing), Node's `vm` module (sandboxed code execution) |
| Language | TypeScript |
| Build | Vite (client bundle) + esbuild (bundles `server.ts` to `dist/server.cjs`) |

## Install

Requires Node.js.

```bash
npm install
```

## Configuration

Copy `.env.example` to `.env` and set a Gemini API key (used as the server-side fallback when no key is supplied from the UI):

```bash
cp .env.example .env
```

```dotenv
# Required for server-proxied Gemini calls if no per-request key is provided
GEMINI_API_KEY="your-gemini-api-key"

# URL this app is hosted at (used for self-referential links)
APP_URL="http://localhost:3000"
```

Other providers (OpenAI, Anthropic, OpenRouter, Venice AI, Ollama, LM Studio) don't need environment variables — configure their API keys and endpoints from the **Settings (⚙️)** icon in the running app; these are stored in the browser's `localStorage`.

## Usage

Start the dev server (Express + Vite middleware mode, with hot module reload):

```bash
npm run dev
```

Then open `http://localhost:3000`, open **Settings** to pick/configure an LLM provider and model, enter a macro-prompt, review the generated task plan, and let the swarm run.

### Production build

```bash
npm run build   # builds the client with Vite and bundles server.ts to dist/server.cjs
npm start        # runs the built server (node dist/server.cjs)
```

### Other scripts

| Script | Purpose |
|---|---|
| `npm run preview` | Preview the Vite production client build |
| `npm run lint` | Type-check the project with `tsc --noEmit` |
| `npm run clean` | Remove `dist/` and `server.js` |

## Project structure

```
.
├── server.ts                    # Express app: LLM proxy, model listing, and worker tool endpoints
├── index.html                   # Vite entry HTML
├── src/
│   ├── main.tsx                 # React entry point
│   ├── App.tsx                  # Top-level app/run state machine
│   ├── types.ts                 # Shared types (Plan, SubTask, WorkerState, Run, ProviderConfig, ...)
│   ├── components/
│   │   ├── PlanReview.tsx       # Review/approve the orchestrator's generated plan
│   │   ├── SwarmLiveView.tsx    # Live worker execution view
│   │   ├── SwarmNodeGraph.tsx   # Visual graph of the swarm's task/worker topology
│   │   ├── ArtifactViewer.tsx   # Final artifact viewer + inline AI editing
│   │   └── SettingsModal.tsx    # Provider/API-key/model configuration UI
│   └── lib/
│       ├── api.ts               # Client-side provider requests (proxy + local providers)
│       ├── orchestrator.ts      # L0 orchestrator: prompt → task plan
│       └── synthesis.ts         # Combines worker outputs into a final artifact
├── vite.config.ts
├── tsconfig.json
└── .env.example
```

## API endpoints (server.ts)

| Endpoint | Purpose |
|---|---|
| `POST /api/generate` | Proxies a chat/generation request to the selected cloud provider (Gemini, OpenAI, Anthropic, OpenRouter, Venice AI) |
| `POST /api/models` | Lists available models for a cloud provider |
| `POST /api/tools/search` | Worker tool: DuckDuckGo HTML search scrape |
| `POST /api/tools/fetch` | Worker tool: fetch a URL and return sanitized page text |
| `POST /api/tools/run_code` | Worker tool: run JS in a sandboxed `vm` context |

## Testing

No automated test suite is currently configured. `npm run lint` (TypeScript's `tsc --noEmit`) is the only available check.
