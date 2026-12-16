<div align="center">

# Nexus AI

**A multi-model AI workspace: chat, live artifacts, documents, Python, workflows and tools in one interface.**

**[See it in action →](https://krishnavarshney.github.io/Nexus-AI/)**

![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?logo=typescript&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![Node 22.18+](https://img.shields.io/badge/Node-%3E%3D22.18-339933?logo=node.js&logoColor=white)
![Status: beta](https://img.shields.io/badge/status-beta-orange)

[Website](https://krishnavarshney.github.io/Nexus-AI/) · [Features](#features) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Configuration](#configuration) · [Architecture](#architecture) · [Project status](#project-status)

</div>

<p align="center">
  <img src="docs/screenshots/artifact.png" alt="Nexus AI generating an interactive dashboard, rendered live in the artifact panel next to the chat" width="100%">
</p>

## Why Nexus AI

Most chat UIs stop at text. Nexus AI treats the conversation as a workspace: the model can build a working web page you can click through, chart your data, read your PDFs, run Python, and trigger workflows. You can switch between Gemini, OpenAI, Anthropic, OpenRouter and local Ollama models without leaving the thread.

## Features

### Chat and models
- **Multi-provider:** Google Gemini (through the server, key stays server-side), OpenAI, Anthropic, OpenRouter's catalog, and local models through Ollama.
- **Streaming responses** with markdown, tables, syntax-highlighted code and response versions you can regenerate and compare.
- **Modes you toggle per message:** Reasoning (step-by-step with a visible trace), Analyst (interactive charts), Orchestrator, Web & Docs grounding, and MCP tools.
- **Context window management:** history is trimmed to each model's budget, and older messages are folded into a rolling summary, so long conversations keep working instead of erroring out.
- **Agents and tones:** saved personas with their own system prompt, model and temperature.

### Artifacts
- HTML pages, interactive apps and SVG graphics render **live in a side panel** as the model writes them.
- Preview and code views, desktop, tablet and phone widths, runtime error reporting, download, and open in a new tab.
- Runs in a sandboxed iframe with an opaque origin, so generated code can't read your API keys or touch the app.

### Knowledge base with citations
- Upload **PDF, DOCX, TXT, Markdown, CSV and code files**. Text is extracted in your browser (pdf.js and mammoth), keeping PDF page numbers; scanned or locked PDFs are rejected with a clear reason.
- With **Web & Docs** on, answers come from your files: the most relevant passages are retrieved for each question and the model cites them inline.
- Every claim gets a **citation chip** (file, page) that shows the exact passage on hover, plus a sources trace listing which passages were used and cited.
- **Pinned memories** and a long-term conversation summary are sent with every request, and you can view or edit both.

### Python in the browser
- Python 3 runs locally through **Pyodide** (WebAssembly) in a Web Worker. No server, no sandbox escape to your backend. Output appears right under the code block.
- Packages such as numpy and pandas load on first import; runaway code is stopped after 30 seconds.

### Automations
- No-code workflows: **On Document Upload → Summarize → Extract Entities → Append to Canvas**.
- Each workflow can be switched on or off and shows the result of its last run.

### Workspace
- **Canvas:** a block editor the model can write into.
- **Knowledge graph** of conversations, entities and memories.
- **Prompt engineering studio** for tuning system prompts, examples and parameters, plus a tokenizer view.
- **MCP client** for Model Context Protocol servers (OAuth supported), and a skills browser.
- **Command palette** (`Ctrl/Cmd + K`), focus mode (`Ctrl/Cmd + .`), new chat (`Ctrl/Cmd + Shift + N`).
- Multiple theme families with light and dark modes.

## Screenshots

| Start screen | Analyst mode |
|---|---|
| <img src="docs/screenshots/home.png" alt="Start screen with starter prompts" width="100%"> | <img src="docs/screenshots/analyst.png" alt="Analyst mode rendering a bar chart from the model's answer" width="100%"> |

## Quick start

**Requirements:** Node.js 22.18 or newer (the server runs TypeScript natively), and at least one model provider key.

```bash
git clone https://github.com/krishnavarshney/Nexus-AI.git
cd Nexus-AI
npm install            # or: bun install
cp .env.example .env   # then set GEMINI_API_KEY
npm run dev
```

Open **http://localhost:3000**. The dev server runs Express with Vite middleware, so the API and the UI share one port.

### Production build

```bash
npm run build   # bundles the client into dist/
npm start       # serves dist/ and the API with NODE_ENV=production
```

`GET /healthz` returns `200` for load balancer health checks, and the server drains open streams on `SIGTERM`.

## Configuration

### Server (`.env`)

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes, for Gemini | Used by `/api/gemini/*`. Never sent to the browser. |
| `PORT` | No | Defaults to `3000`. |
| `TRUST_PROXY` | No | Set (e.g. `1`) behind a reverse proxy so rate limiting sees real client IPs. |
| `RATE_LIMIT_WINDOW_MS` | No | Rate limit window. Default `60000`. |
| `RATE_LIMIT_GEMINI_MAX` | No | Requests per window per IP on Gemini routes. Default `20`. |
| `RATE_LIMIT_API_MAX` | No | Requests per window per IP on other API routes. Default `120`. |
| `GITHUB_TOKEN` | No | Raises GitHub rate limits for the skills browser. |
| `APP_URL` | No | Public URL, used for MCP OAuth redirects. |

### In the app

Keys for OpenAI, Anthropic and OpenRouter, and your Ollama URL, are entered under **Settings → Connections**. They are stored in your browser's localStorage and sent directly from the browser to each provider. That is fine for a personal, self-hosted setup. It is not appropriate for a shared deployment yet (see [Project status](#project-status)).

## Architecture

```
Browser (React 19 SPA)                         Node server (Express 5, server.ts)
├─ Chat, artifacts, canvas, graph, ...         ├─ /api/gemini/*   Gemini proxy, streaming over SSE
├─ Direct calls: OpenAI, Anthropic,            ├─ /api/mcp/*      MCP client, OAuth, SSRF-guarded fetch
│  OpenRouter, Ollama                          ├─ /api/skills/*   skills catalog
├─ Pyodide worker (Python)                     ├─ rate limiting, security headers, /healthz
├─ pdf.js / mammoth (document text)            └─ serves dist/ in production
└─ State in localStorage
```

| Area | Stack |
|---|---|
| UI | React 19, TypeScript, Vite 6, Tailwind CSS 4, shadcn/ui (incl. Trace and Code Block), Radix UI, Framer Motion |
| Server | Express 5 on Node 22 (native TypeScript) |
| Models | `@google/genai`, provider REST APIs |
| Rendering | react-markdown, react-syntax-highlighter, Recharts, D3 |
| In-browser compute | Pyodide, pdf.js, mammoth, gpt-tokenizer |

### Project layout

```
components/   UI views and panels (chat, artifacts, canvas, automations, settings, ...)
hooks/        state and orchestration (conversations, automations, tools, model catalog)
services/     model providers, context window, artifacts, documents, Python, workflows
server/       MCP, OAuth and skills routes used by server.ts
tests/        unit tests (node:test)
docs/         landing page (GitHub Pages), demo videos, screenshots
```

## Development

```bash
npm run lint    # type-check (tsc --noEmit)
npm test        # unit tests: context window, workflows, artifacts, knowledge base
npm run build   # production bundle
```

## Project status

Nexus AI is **beta software, built for personal and self-hosted use.** Before you expose it to other people, know these limits:

- **The login screen is not real authentication.** It does not verify anyone, and the API routes are open apart from per-IP rate limits. Put it behind your own auth or a private network.
- **Provider keys and history live in browser localStorage,** which has a size limit of a few MB and is readable by any script running on the page.
- **Server state (MCP OAuth sessions, caches, rate limits) is in memory,** so run a single instance.
- No OCR for scanned PDFs, and automations currently support one trigger (document upload).

The full list, with severity and suggested fixes, is in [PRODUCTION_AUDIT.md](./PRODUCTION_AUDIT.md). Authentication and hardening are the next milestone.

## Contributing

Issues and pull requests are welcome. Please run `npm run lint` and `npm test` before opening a PR, and include a screenshot for UI changes.
