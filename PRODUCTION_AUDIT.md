# Production Readiness Audit

Date: 2026-12-03. Scope: whole repo (Express server, React client, `backend/`).

Verdict: **not production ready.** It type-checks and builds cleanly, and the SSRF and OAuth code is better than average, but there is no real authentication and the server's Gemini key can be used by anyone who can reach the server.

## Fixed in this pass

| # | Issue | Fix |
|---|-------|-----|
| 1 | `npm start` ran `node server.ts` without `NODE_ENV=production`, so production booted the **Vite dev server** (and needs devDependencies) | `start` now sets `NODE_ENV=production` and serves `dist/`; `engines.node >= 22.18` (needed for native TS stripping) |
| 2 | No rate limiting. Anyone could hammer `/api/gemini/*` on your key, or use `?refresh=true` to make the server hammer upstream catalogs | Per-IP limiter: 20 req/min on `/api/gemini`, 120 req/min on other `/api` routes (env-configurable). `TRUST_PROXY` env for running behind a load balancer |
| 3 | Anthropic chat calls from the browser lacked `anthropic-dangerous-direct-browser-access`, so **Claude models failed on CORS** (model discovery had the header, chat didn't) | Header added to both Anthropic chat call sites |
| 4 | Malformed/oversized JSON bodies fell through to Express's default HTML error page | JSON error handler |
| 5 | No health check, no graceful shutdown (deploys cut streams mid-response) | `GET /healthz`, SIGTERM/SIGINT drain with 10s cap |
| 6 | Missing `X-Frame-Options`, `Permissions-Policy`, HSTS | Added (HSTS only in production) |

## Open: critical (blockers)

1. **Login is fake.** `AuthPage` accepts any email and any 4+ character password. `handleLogin` just sets `sessionStorage.nexus_session = '1'`. There's no user store, no password check, no session. Calling this "auth" is worse than having none, because it implies protection that doesn't exist. Either remove the screen or put a real identity provider in front (Clerk, Auth0, Supabase Auth, or your own with hashed passwords + httpOnly session cookies).
2. **Every `/api` route is unauthenticated.** Rate limiting caps the damage, but a stranger can still spend your Gemini quota, use your server as an MCP/HTTP proxy, and fetch arbitrary public URLs through it. Once #1 exists, require the session on all `/api/*` routes.
3. **User API keys live in `localStorage`** (OpenAI, Anthropic, OpenRouter). Any XSS, or any malicious npm dependency in the bundle, can read them. For a single user's self-hosted tool this is an accepted trade-off; for a multi-user product it is not. Proxy provider calls through the server, keyed per user, like Gemini already is.
4. **`backend/` is broken.** `main.py` is binary garbage, `config.py`/`database.py`/`schemas.py`/`security.py`/`routers/auth.py` are non-UTF-8 junk, and `models.py`, `chat.py`, `llm.py` are empty. Nothing references it. `docker-compose.yml` publishes Postgres (hardcoded `nexus_password`), Redis (no auth) and Weaviate (anonymous access) on all interfaces. Delete the directory or rewrite it; don't ship it as-is. (Not deleted here since it's your call.)

## Open: high

5. ~~**Code execution is dead.**~~ Fixed: runs in the browser via Pyodide (see feature table).
6. **All state is in `localStorage`** (~5 MB quota). Conversations with base64 images will hit `QuotaExceededError`. The save is wrapped in try/catch, so it **fails silently** and the user loses history on reload with no warning. At minimum, surface the error; properly, move to IndexedDB or a server DB.
7. **In-memory server state**: OAuth grants, pending flows, caches and the rate limiter all live in process memory. A restart logs every user out of their MCP servers, and you can't run more than one instance. Fine for one box; needs Redis or a DB to scale.
8. **DNS-rebinding gap in SSRF guard** (`server/mcp.ts`, `server/skills.ts`): the host is resolved and checked, then `fetch` resolves it *again*. A hostile DNS server can answer public first and `169.254.169.254` second. Fix by pinning the vetted IP (custom `undici` Agent with a `lookup` that only returns the checked address). The IPv6 check also misses some forms (NAT64 `64:ff9b::/96`, hex-form IPv4-mapped addresses).
9. **Thin tests.** 32 unit tests (`npm test`: context window, workflows, artifacts, knowledge base); no committed e2e tests and no CI. The SSRF validator, `sanitizeErrorMessage`, and the stream tool loop are exactly the kind of code that regresses silently.

## Open: medium

10. **Bundle size**: main chunk is 3.5 MB (1.2 MB gzipped), `ChatView` 1.4 MB. Likely full `react-syntax-highlighter` + `gpt-tokenizer` + `recharts` eagerly loaded. Lazy-load the highlighter languages and tokenizer.
11. **`npm audit`**: 3 moderate vulns via `react-syntax-highlighter` -> `refractor`/`prismjs`.
12. **`"@google/genai": "latest"`** in `package.json`. Pin it; `latest` means two deploys of the same commit can get different SDKs.
13. **No Content-Security-Policy.** Hard to add blind because of inline styles/scripts and third-party fetches from the browser, but it's the main defense for #3. Start with `Content-Security-Policy-Report-Only` and tighten.
14. **Model allowlist is a regex** (`^gemini-…$`), so callers can pick any Gemini model, including the most expensive. Restrict to the discovered list.
15. **No structured logging / error tracking.** `console.*` only. Add pino + Sentry (or similar) before real users show up.
16. **`App.tsx` is 1,236 lines**, `server.ts` 1,500+, `llmService.ts` 1,000+. Not a bug, but the stream tool loop is duplicated per provider and is where bugs will hide.

## Open: low / hygiene

- README claims "production-grade" and says keys are client-side "for security". Both are inaccurate; fix the copy.
- README banner is a `via.placeholder.com` image (that service is dead).
- `User-Agent: aistudio-build` on outbound calls; set your own.
- `prompt.md`, `backend-plan.md`, `metadata.json` look like scaffolding leftovers.
- No Dockerfile / deploy manifest for the Node app itself.

## Feature completeness (pass 2)

Tested in headless Chromium against the production build with the Gemini stream mocked, because this sandbox has no API keys and can't reach OpenRouter, skills.sh or Piston.

| Feature | Status | Notes |
|---|---|---|
| Chat: streaming, markdown, tables, code blocks | Works | Multi-turn history is sent correctly |
| Analyst charts (`json:chart`) | Works | Renders with Recharts |
| Persistence across reload | Works | localStorage, with the quota caveat (#6) |
| Upstream errors shown to user | Works | e.g. a 503 surfaces as a toast |
| All 10 views render | Works | No console errors or error-boundary crashes |
| Agents launch into chat | Works | System prompt, model and temperature applied |
| Tune / Canvas / Graph / memory summary | Wired | Call real models; not exercised live (no key) |
| **Mode toggles** (Web & Docs, Reasoning, Analyst, Orchestrator, MCP) | **Fixed** | First click was silently dropped (component declared inside render, remounted mid-click). Same bug in message action buttons, which also lost their `aria-label` |
| **Documents / knowledge base** | **Rebuilt** | Uploaded text was originally never sent to the model; then it was pasted in whole (60k-char cap) with a vague "cite the document name". Now documents are split into paragraph passages that keep their PDF page, ranked against the question with BM25 (follow-ups borrow the previous question; overview questions spread across every page; strong hits bring neighbouring passages), and sent as numbered passages with strict grounding rules. Knowledge bases under 24k chars go in whole. Answers carry clickable `[n]` chips (file, page, quoted passage on hover) and a sources trace showing which passages were cited. With files attached, Google web grounding is turned off for that answer so it can't override them. Limits: keyword ranking, not embeddings, so a question worded very differently from the document can miss; no OCR. Unit tests in `tests/knowledgeBase.test.ts` |
| **PDF / DOCX upload** | **Fixed** | Text extracted in the browser (pdf.js, mammoth), lazy-loaded so it doesn't grow the main bundle. Scanned/image-only PDFs, password-protected PDFs and corrupt files are rejected with a specific reason shown on the card. No OCR |
| **Re-index** | **Fixed (honest)** | Was a fake `setTimeout` "re-indexed" toast. Now explains docs are indexed on upload |
| **Pinned memories / long-term summary** | **Fixed** | Collected and shown in the UI but never sent to the model. Now included in the system prompt |
| **Workflows (Automations)** | **Fixed** | Enabled "On Document Upload" workflows now run when a document finishes extracting: Summarize, Extract Entities, Append to Canvas, chained in order; a failing step stops the run. Cards have an on/off switch and show the last run's result. Unit tests in `tests/workflowRunner.test.ts` |
| **Python code execution / Python tools** | **Fixed** | Replaced dead Piston with Pyodide (Python 3.14 in WebAssembly) in a Web Worker. Core runtime self-hosted at `/pyodide/`; numpy/pandas etc. load from the Pyodide CDN on first import. 30s time limit kills runaway code; each run gets a fresh namespace; tool-test arguments are passed as data, not spliced into source. Gap: Python tools are still not offered to the model as callable tools, only testable from the Tools panel |
| **Artifacts (HTML / SVG preview)** | **Rebuilt** | Old preview ran output through DOMPurify, which stripped `<style>` and `<script>`, so generated pages rendered as unstyled, dead markup. Now full pages, styled/scripted fragments and SVG become an artifact card in chat and open in a side panel (auto-opens when a reply finishes). Live sandboxed iframe (`allow-scripts`, no `allow-same-origin`, so it can't read API keys or the app DOM), Preview/Code tabs, desktop/tablet/phone widths, runtime error badge, reload, copy, download, open in new tab (still sandboxed), switcher across the conversation's artifacts. In-memory localStorage shim so apps using storage don't crash (nothing persists). Unit tests in `tests/artifacts.test.ts`. **Security-pass note:** srcdoc iframes inherit the app's CSP, so a strict CSP will break artifacts unless they move to a separate origin |
| **Chat code blocks, Python output, agent trace** | **Rebuilt on shadcn Code Block / Trace** | Code blocks follow the light/dark theme (were always dark). Python output shows stdout and stderr together (stderr used to hide prints made before a crash). **Fixed:** every code block remounted on any app re-render (each streaming chunk, a theme switch), wiping run output and collapse state; the markdown renderer map now keeps its identity |
| **Context window management** | **Fixed** | History is trimmed to a per-model budget (60% of the window, max 120k tokens, newest first, always user-first) at every provider entry point. Messages that fall out are folded into a rolling summary sent with the system prompt. Unit tests in `tests/contextWindow.test.ts` (`npm test`) |
| MCP built-in server | Works | `builtin://nexus-mcp` connects and lists tools |
| OpenRouter catalog, skills.sh search | Not verified | Hosts are blocked in this sandbox |

## Suggested order

1. Real auth + gate `/api` (#1, #2). Nothing else matters until this is done.
2. Decide on `backend/`: delete or rebuild (#4).
3. Fix code execution or hide the feature (#5); surface storage failures (#6).
4. Pin DNS in the SSRF guard (#8), add tests for it plus CI (#9).
5. Persistence/scaling (#7), bundle (#10), CSP (#13), observability (#15).
