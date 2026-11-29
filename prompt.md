
# Nexus AI: Full-Stack Generation Prompt

## 1. Project Vision & Core Principles

Your task is to create a complete, production-grade, full-stack conversational AI platform called "Nexus AI". This application is a supercharged alternative to platforms like ChatGPT, designed for power users, developers, and teams. It features a collaborative canvas, advanced memory management, a sophisticated Retrieval-Augmented Generation (RAG) pipeline, and multi-step agentic reasoning capabilities.

**Core Principles:**
- **Statefulness & Multi-Tenancy:** The backend must securely persist all user data, including conversations, uploaded documents, memories, and settings. Design with multi-tenancy in mind.
- **Intelligence & Adaptability:** Implement sophisticated, context-aware memory, reasoning, and retrieval mechanisms that learn and adapt to the conversation.
- **Modularity & Extensibility:** The architecture must allow for the seamless integration of new models (from providers like Google, OpenAI, Anthropic, and local Ollama instances), new tools (both local Python functions and remote MCP servers), and various data sources.
- **Observability & Reliability:** The backend should be designed for robust logging, tracing, and monitoring to debug complex AI interactions and ensure high availability. LangSmith integration is critical for this.
- **Scalability:** The architecture must be horizontally scalable to handle a growing number of users and concurrent, long-running agentic tasks.

## 2. Technology Stack

### Frontend
- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **UI Components:** **shadcn/ui** is the primary component library. Use its components (Button, Input, Card, Dialog, etc.) as the foundation. Draw inspiration from **Magic UI** for advanced animations and unique components. Use utility-first classes and CSS variables for theming.
- **Icons:** `lucide-react`
- **State Management:** React Hooks (`useState`, `useContext`, `useReducer`). No external state management libraries.
- **Theming:** `next-themes`
- **Markdown/Code:** `react-markdown`, `remark-gfm`, `react-syntax-highlighter`
- **Charts:** `recharts`
- **Animation:** `framer-motion`

### Backend
- **Framework:** Python with FastAPI
- **Architecture:** Microservices & Event-Driven
- **AI/LLM Frameworks:** LangChain and LangGraph (for agentic workflows)
- **Database (Relational):** PostgreSQL
- **Vector Database:** Weaviate (for its hybrid search capabilities)
- **Task Queue:** Celery
- **Cache / Message Broker:** Redis
- **Containerization:** Docker & Docker Compose
- **Observability:** LangSmith (for AI tracing), Prometheus & Grafana (for service monitoring)

## 3. High-Level File Structure

Propose and generate a logical file structure.

### Frontend (Next.js)
```
/
├── app/
│   ├── (main)/             # Main application layout
│   │   ├── layout.tsx
│   │   └── page.tsx        # Core client component orchestrating state
│   ├── (auth)/             # Authentication pages
│   │   └── page.tsx
│   └── api/                # API routes (if any needed on frontend)
├── components/
│   ├── chat/               # ChatView, ChatMessage, ChatInput, etc.
│   ├── core/               # CommandPalette, Modals, Panels
│   ├── layout/             # Sidebar, Header
│   ├── settings/           # Components for the SettingsPanel
│   └── ui/                 # shadcn/ui components
├── hooks/
│   ├── useConversations.ts
│   ├── useSettings.ts
│   └── useTools.ts
├── services/               # Client-side services (llmService, memoryService)
│   └── ...
├── types/
│   └── index.ts
├── lib/
│   ├── utils.ts
│   └── variants.ts         # Framer Motion variants
└── public/
```

### Backend (Python/FastAPI)
```
/
├── docker-compose.yml
├── services/
│   ├── api_gateway/
│   ├── auth_service/
│   ├── chat_service/       # Orchestrator with WebSockets
│   ├── memory_service/
│   ├── rag_service/
│   ├── agent_service/      # LangGraph implementation
│   └── embedding_service/
├── workers/                # Celery workers for async tasks
│   └── rag_ingestion.py
└── shared/                 # Shared utilities, Pydantic models, etc.
```

## 4. Frontend Implementation Details

Implement a frontend that matches the functionality of the provided React files, but adapted for Next.js and the specified backend. Use **shadcn/ui** components as the base for all UI elements.

### 4.1. Design System & Theming
- Implement the extensive theming system defined in the provided `index.html` CSS. Use CSS variables for all colors, fonts, radii, and animations, compatible with the shadcn/ui methodology.
- Create a theme provider using `next-themes` to manage theme state (`SettingsProvider`).
- All components must be built with Tailwind CSS and be fully responsive and accessible (ARIA attributes, keyboard navigation).
- The overall aesthetic should be clean, modern, and highly polished, using shadcn/ui as the base and drawing inspiration from Magic UI for unique animations.

### 4.2. Main Application (`app/(main)/page.tsx`)
- This will be the primary client component, using the custom hooks (`useConversations`, `useSettings`, `useTools`) to manage all application state.
- It will orchestrate the rendering of all views (Chat, Canvas, Graph, etc.), panels, and modals based on the current `viewMode`.
- It handles the logic for opening modals, passing props to children, and managing global keyboard shortcuts.

### 4.3. Core Components (Recreate from provided `.tsx` files)

**Layout:**
- **`Sidebar.tsx`:** A two-part component.
    - **Navigation Rail:** A fixed-width vertical bar with icons for main views (`Chat`, `Canvas`, `Graph`, `Memory`, `RAG`, `Settings`, `Tools`, `Automation`, `Prompt Engineering`). Also includes buttons for the Command Palette and User Profile. Use the `NavRailItem` style from the CSS.
    - **History Panel:** A collapsible panel (`w-64`) for managing conversations. It must include chat search, a list of conversations sorted by activity, full folder management (create, rename, delete, toggle), drag-and-drop for organization, context menus, and loading indicators.
- **`Header.tsx`:** Includes a button to toggle the History Panel, the Model Selector, Model Settings button, "New Chat" button, Focus Mode toggle, and a Light/Dark theme toggle.

**Main Views & Panels:**
- **`ChatView.tsx`:** The central chat interface.
    - For empty chats, display a welcome screen with `SuggestionCard`s in a `BentoGrid`. Handle the "needs setup" state if no model is selected.
    - Render a list of `ChatMessage` components.
    - Render the `ChatInput` component at the bottom.
- **`ChatMessage.tsx`:**
    - Display user/model icons with glow effects.
    - Render markdown content beautifully, with full support for:
        - **Tables:** with a custom wrapper for copy/export to CSV.
        - **Code Blocks:** with syntax highlighting, a copy button, language/filename display, and a "Run Code" button for Python.
        - **Charts:** Rendered from `json:chart` code blocks using `recharts`.
    - **Agentic/Thinking Display:** A collapsible `ThinkingDisplay` component to show `agenticTrace` or `thinkingContent` before the final response, using the step-by-step visualization styles provided.
    - Display source citations and a button to open the `SearchResultsPanel`.
    - Include hover toolbars with actions: Copy, Regenerate, Pin, Add to Canvas, etc.
- **`ChatInput.tsx`:**
    - An auto-resizing textarea with command popups: `/` for tools, `@` for agents, `#` for context.
    - Mode toggles for RAG, Agentic Reasoning, and Analyst Mode.
    - A `ContextIndicator` showing token count and linking to the `ContextViewer`.
- **`CanvasView.tsx`:** A Notion-like collaborative editor with editable blocks, AI actions on text selection, and drag-and-drop.
- **`GraphView.tsx`:** An interactive knowledge graph with pan/zoom, node selection, and a detail panel.
- **`MemoryPanel.tsx`, `RAGPanel.tsx`, `ToolsPanel.tsx`, `SettingsPanel.tsx`, `AutomationView.tsx`, `PromptEngineeringView.tsx`:** Implement these panels exactly as described in their respective `.tsx` files, connecting them to the backend API.

**Modals & Overlays:**
- Implement all modals using shadcn/ui's `Dialog` component as a base: `CommandPalette`, `ModelSelectorModal`, `ModelSettingsModal`, `UserProfileModal`.
- Implement all slide-in panels using a similar pattern: `SearchResultsPanel`, `ContextViewer`, `TokenizerPanel`, `HtmlPreviewPanel`.

**Authentication & Onboarding:**
- **`AuthPage.tsx`:** A polished sign-in/sign-up page (`app/(auth)/page.tsx`) with a bento grid showcasing features.
- **`OnboardingModal.tsx`:** A multi-step introductory tour for new users after their first sign-up.

## 5. Backend Implementation Details (Python & FastAPI)

Implement the backend architecture as detailed in `backend-plan.md`. This involves creating a set of microservices that communicate via REST APIs and a message broker.

### 5.1. Microservices & API
- Create separate FastAPI applications for each service.
- The **Chat Service** is the primary orchestrator and must manage persistent WebSocket connections for streaming responses and state updates to the frontend.

### 5.2. Service Deep Dive

- **Authentication Service:** Implement JWT-based user authentication.
- **Memory Service:** Implement short-term (Redis), long-term episodic (vector DB), and pinned (vector DB) memory stores.
- **RAG Service:**
    - Implement an async ingestion worker (Celery) using `unstructured-io` for parsing and a semantic chunking strategy.
    - Implement the advanced retrieval pipeline: query transformation, hybrid search (vector + BM25), and reranking.
- **Agent & Tool Service:**
    - Implement the agent using **LangGraph**. Define the `AgentState` and the reasoning loop with nodes for planning, retrieving, tool execution, and synthesis.
- **Automation Service:** Implement event-driven workflows that listen for triggers (e.g., `document_ready`) from Redis Pub/Sub and dispatch jobs to Celery workers.
- **Usage & Billing Service:** Track token usage by subscribing to events from other services.

### 5.3. Database Schema (PostgreSQL)
Define tables using Alembic for migrations: `users`, `conversations`, `messages`, `folders`, `memories`, `documents`, `canvas_blocks`, `python_tools`, `mcp_servers`, `automation_workflows`, `usage_logs`.

### 5.4. API Specification
- **REST API:** Define clear RESTful endpoints for all CRUD operations.
- **WebSocket API:** The `Chat Service` must expose a `/ws/chat/{conversation_id}` endpoint.
    - **Client -> Server:** `send_message`, `stop_generation`, `regenerate_message`, `update_canvas_block`.
    - **Server -> Client:** `stream_chunk`, `stream_end`, `source_found`, `agent_step`, `canvas_block_updated`, `error`.

## 6. Deployment & Configuration
- Provide a `docker-compose.yml` file to orchestrate all backend services (including Postgres, Redis, Weaviate) for local development.
- Provide `Dockerfile`s for each Python service.
- Use environment variables for all configuration (API keys, database URLs, etc.).

## 7. Final Instructions

- Generate all necessary configuration files (`package.json`, `tailwind.config.ts`, `next.config.mjs`, `requirements.txt`, etc.).
- The code must be production-quality: clean, well-structured, commented, and performant.
- Adhere strictly to the specified technology stack.
- Start by generating the complete file structure, then fill in the code for each file.
- Ensure the frontend is fully integrated with the backend API endpoints you define.
- The final output should be a complete, runnable, full-stack application.
