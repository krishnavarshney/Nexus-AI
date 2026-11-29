# Nexus AI: Production-Grade Backend Architecture Plan

This document outlines the comprehensive backend architecture for Nexus AI, evolving it from the **current client-side React SPA** into a scalable, multi-tenant, production-grade conversational AI platform.

## 0. Current State (Client-Side MVP)

The current application ("Phase 0") is a robust React 19 Single Page Application.
-   **State:** Persisted in `localStorage` (Conversations, Settings, Tools, Automations).
-   **AI Logic:** Client-side calls to LLM APIs (Gemini, OpenAI, etc.) and Local Ollama.
-   **RAG:** Context-window injection of uploaded document text.
-   **Code Execution:** Calls public Piston API.
-   **Automations:** Client-side event listeners.

**The goal of this backend plan is to migrate these capabilities to a server-side architecture to enable true multi-tenancy, large-scale persistence, and heavy-duty processing.**

---

## 1. Vision & Core Principles

The vision is to create a supercharged alternative to platforms like ChatGPT, designed for power users, developers, and teams. The backend will serve as the intelligent, stateful engine.

- **Statefulness & Multi-Tenancy:** Securely persist user data, conversations, and knowledge bases, with clear data separation between users.
- **Intelligence & Adaptability:** Implement sophisticated, context-aware memory, reasoning, and retrieval mechanisms that learn and adapt.
- **Modularity & Extensibility:** Allow for seamless integration of new models, tools (local and remote), and data sources.
- **Observability & Reliability:** Ensure robust logging, tracing, and monitoring for debugging complex AI interactions and maintaining high availability.
- **Scalability:** Architect for horizontal scaling to handle a growing number of users and concurrent, long-running agentic tasks.

---

## 2. Technology Stack

-   **Backend Framework:** Python 3.11+ / **FastAPI** (async-first, with Pydantic)
-   **AI/LLM Frameworks:** **LangChain** & **LangGraph** (for agentic workflows)
-   **Database (Relational):** **PostgreSQL** (for transactional data like users, conversations, settings)
-   **Vector Database:** **Weaviate** (chosen for its excellent hybrid search capabilities)
-   **Task Queue:** **Celery**
-   **Cache / Message Broker:** **Redis**
-   **Containerization:** Docker, Docker Compose
-   **Orchestration (Production):** Kubernetes
-   **API Gateway:** Traefik or NGINX
-   **Observability:** **LangSmith** (for AI tracing), Prometheus, Grafana, OpenTelemetry

---

## 3. Core Architecture: Microservices & Event-Driven Design

We will adopt a hybrid microservices and event-driven architecture to ensure high cohesion, low coupling, and independent scalability. All services will be containerized with Docker and orchestrated with Kubernetes in production.

### Components:

1.  **API Gateway:** A single entry point for all frontend requests, handling routing, SSL termination, authentication (JWT validation), and rate limiting.
2.  **Authentication Service:** Manages user identity, registration, login (email/pass, OAuth), and JWT issuance/refresh.
3.  **Chat Service (Orchestrator):** The brain of the operation.
    - Manages WebSocket connections for real-time, bidirectional communication for both chat and canvas collaboration.
    - Orchestrates complex AI workflows by invoking other services. It does not contain business logic itself but rather sequences calls.
4.  **Memory Service:** The intelligent context engine for conversations. Manages the lifecycle of short-term, long-term (episodic), and semantic memory.
5.  **RAG Service:** Manages the entire Retrieval-Augmented Generation pipeline, from ingestion to retrieval.
6.  **Embedding Service:** A dedicated service for creating vector embeddings. This decouples the embedding model from the services that need it.
7.  **Agent & Tool Service:** The powerhouse for agentic behavior, built with **LangGraph**. Executes complex tasks by planning and using tools.
8.  **Automation Service:** Manages user-defined workflows. Listens for triggers (e.g., document uploads) and executes a sequence of actions by dispatching jobs to the task queue.
9.  **Usage & Billing Service:** A new service to track token usage and API calls per user, laying the groundwork for future billing and analytics.
10. **Task Queue & Workers (Celery & Redis):** Manages long-running asynchronous jobs like document ingestion, chunking, embedding, long-term memory summarization, and automation actions.
11. **Databases & Caching:** PostgreSQL (primary), Weaviate (vector), Redis (cache, broker, session store).
12. **Observability Stack:** LangSmith, Prometheus, Grafana for end-to-end monitoring.

---

## 4. Deep Dive: Core Functional Areas & Services

### 4.1. Authentication & User Management
- **Flow:** Signup/Login (email/pass, Google/GitHub OAuth), JWT access/refresh tokens in httpOnly cookies.
- **RBAC:** Roles (`user`, `admin`). Middleware for role-based endpoint protection.
- **Profiles:** Endpoints for user profiles (name, avatar) and preferences (theme, default model).

### 4.2. Workspace & Real-time Collaboration
- **Models:** `Conversation`, `Message`, `Folder`, and `CanvasBlock` model for granular canvas control.
- **Session Handling:** WebSocket-based sessions for real-time streaming. The Chat Service will handle `chat` channels and `canvas` channels.
- **Canvas Collaboration:** Changes to canvas blocks will emit WebSocket events (`canvas_block_updated`, `canvas_block_added`, etc.) to all connected clients for that conversation, enabling real-time collaborative editing.

### 4.3. Memory Service: Dynamic Context & Recall
This service provides the LLM with the most relevant information, overcoming fixed context window limitations.
-   **Short-Term Memory:** Last ~8 turns of conversation, cached in Redis.
-   **Long-Term (Episodic) Memory:** Periodically, conversation transcripts are chunked, embedded via the **Embedding Service**, and stored in Weaviate, tagged with conversation ID and timestamps.
-   **Pinned Memory (Semantic):** User-pinned items and AI-generated summaries are embedded and stored as high-signal facts.
-   **Workflow:** On a new message, the service performs a hybrid search on Weaviate for relevant memories, which are then condensed by a fast LLM (e.g., `gemini-2.5-flash`) into a concise context block for the final prompt.

### 4.4. RAG Service: Advanced Retrieval Pipeline
Builds a powerful, context-aware knowledge base for each conversation.
1.  **Ingestion (Async via Celery):**
    -   Receives file uploads, sends to a task queue.
    -   Worker uses `unstructured-io` libraries for robust parsing of various file types (PDF, DOCX, etc.).
    -   Employs **semantic chunking** (e.g., using `langchain_text_splitters`) to preserve meaning.
    -   Calls **Embedding Service** and stores vectors in **Weaviate**.
    -   After successful ingestion, it emits an event (e.g., `document_ready`) on a Redis Pub/Sub channel, which can be picked up by the **Automation Service**.
2.  **Advanced Retrieval Workflow:**
    -   **Query Transformation:** The user query is expanded into multiple perspectives using an LLM (sub-queries, HyDE).
    -   **Hybrid Search:** For each transformed query, Weaviate performs a hybrid search (vector similarity + BM25 keyword search).
    -   **Reranking:** The aggregated results are re-ranked by a powerful cross-encoder model (e.g., Cohere Rerank) for final relevance.

### 4.5. Agent & Tool Service (with LangGraph)
Executes complex, multi-step tasks using a stateful graph.
-   **LangGraph State (`AgentState`):**
    ```python
    from typing import TypedDict, Annotated, Sequence
    import operator
    from langchain_core.messages import BaseMessage

    class AgentState(TypedDict):
        messages: Annotated[Sequence[BaseMessage], operator.add]
        plan: str
        retrieved_docs: list
        tool_outputs: list
        user_info: dict # e.g., name, preferences
        num_steps: int
    ```
-   **Graph Nodes:**
    -   `planner`: An LLM call that examines the state and decides the next step (call a tool, retrieve docs, or finish).
    -   `retriever`: Calls the **RAG Service**.
    -   `tool_executor`: Executes tools like web search (Tavily), local Python code interpreter, or remote MCP servers.
    -   `response_synthesizer`: Final LLM call that synthesizes a comprehensive answer from the full context.
-   **Cyclical Flow:** The graph cycles between planning, acting (retrieving/tool use), and re-planning until it has sufficient information to synthesize a final response.

### 4.6. Automation Service
Manages the execution of user-defined, event-driven workflows.
- **Storage:** Workflows are defined by the user and stored in the PostgreSQL `automation_workflows` table.
- **Triggering:** The service subscribes to events from other services via Redis Pub/Sub (e.g., `document_ready` from RAG Service, `message_posted` from Chat Service).
- **Execution:**
    1. When a trigger event is matched, the service fetches the corresponding workflow.
    2. It creates a job for each action in the workflow sequence and dispatches it to a Celery task queue.
    3. **Celery Workers** execute the actions by calling the appropriate services (e.g., call Memory Service to summarize, call RAG Service to query, etc.). The output of one step is passed as input to the next.

### 4.7. Usage & Billing Service
Provides crucial monitoring of resource consumption.
- **Event-Driven:** Subscribes to `llm_call_completed` events from any service that interacts with an LLM (Chat, Agent, Memory, etc.).
- **Data Logging:** Each event contains `user_id`, `conversation_id`, `model_id`, `prompt_tokens`, `completion_tokens`. The service calculates the estimated cost based on the model and logs this data to the `usage_logs` table in PostgreSQL.
- **API:** Exposes an endpoint (`GET /api/v1/usage/summary`) for the frontend to display usage statistics to the user.

---

## 5. Security Considerations

A dedicated section to highlight security best practices is crucial for a production-grade application.
- **Authentication & Authorization:** All endpoints must be protected. Use JWTs with short-lived access tokens and secure refresh tokens.
- **Data Encryption:** All data at rest (PostgreSQL, Weaviate) and in transit (TLS 1.3) must be encrypted. Sensitive information like API keys should be encrypted in the database.
- **Input Sanitization:**
    - **Code Interpreter:** The Python code execution tool is a major security risk. It **must** run in a sandboxed environment (e.g., a separate, short-lived Docker container with no network access and restricted permissions) to prevent sandbox escapes.
    - **Prompt Injection:** Implement defenses against prompt injection where possible, such as using structured inputs and parameterizing prompts rather than simple string formatting.
- **API Security:** Implement rate limiting, CORS policies, and CSRF protection on the API Gateway.
- **Dependency Management:** Use tools like `pip-audit` or `Snyk` to scan for vulnerabilities in Python dependencies.

---

## 6. API Design & Contracts

- **Specification:** All endpoints will be documented via an **OpenAPI 3.1** spec.
- **Error Handling:** Use a standard error format (e.g., RFC 7807 problem+json).

### REST API Examples
```
// Auth & Users
POST /api/v1/auth/signup
POST /api/v1/auth/login
GET  /api/v1/users/me

// Conversations & Data
POST   /api/v1/conversations
GET    /api/v1/conversations/{id}
POST   /api/v1/conversations/{id}/documents/upload
POST   /api/v1/conversations/{id}/memory/generate-summary

// Canvas
GET    /api/v1/conversations/{id}/canvas/blocks
PUT    /api/v1/canvas/blocks/{block_id}

// Automations
GET    /api/v1/automations
POST   /api/v1/automations
PUT    /api/v1/automations/{id}

// Usage
GET /api/v1/usage/summary
```

### WebSocket API (`/ws/chat/{conversation_id}`)
- **Client -> Server:** `send_message`, `stop_generation`, `regenerate_message`, `update_canvas_block`.
- **Server -> Client:** `stream_chunk`, `stream_end`, `source_found`, `agent_step`, `canvas_block_updated`, `error`.

---

## 7. Data Models & Migrations (PostgreSQL)

- **Migrations:** Use Alembic for schema migrations.
- **Key Tables:**
    - `users`: id, email, hashed_password, name, avatar, role, settings_json
    - `conversations`: id, user_id, title, folder_id, model_config_json
    - `messages`: id, conversation_id, role, content, attachment_json, model_outputs_json
    - `folders`: id, user_id, name
    - `memories`: id, conversation_id, type, content
    - `documents`: id, conversation_id, name, type, size, status
    - `canvas_blocks`: id, conversation_id, type, content, position, meta_json  **(New)**
    - `python_tools`: id, user_id, name, description, code
    - `mcp_servers`: id, user_id, name, url, status
    - `automation_workflows`: id, user_id, name, trigger_json, nodes_json, edges_json **(New)**
    - `usage_logs`: id, user_id, conversation_id, model_id, prompt_tokens, completion_tokens, cost, created_at **(New)**

---

## 8. CI/CD & Deployment

- **CI (GitHub Actions):** Pipeline to lint, type-check, run tests, and build Docker images on every push.
- **CD:** Helm charts for deploying services to a Kubernetes cluster. Secrets managed via cloud provider's secret manager (e.g., AWS KMS, HashiCorp Vault).
- **Local Dev:** A `docker-compose.yml` file will orchestrate all backend services for easy local development.

---

## 9. Phased Implementation Roadmap

1.  **Phase 1: Core Scaffolding:**
    -   Setup FastAPI services, Docker Compose, CI pipeline.
    -   Implement Auth service with JWT.
    -   Define core PostgreSQL schemas (Users, Conversations, Messages) with Alembic migrations.
2.  **Phase 2: Basic Chat & Streaming:**
    -   Implement Chat Service with WebSocket endpoint.
    -   Create a model provider adapter for at least one service (e.g., Gemini).
    -   Enable basic message streaming and save conversations.
3.  **Phase 3: RAG & Memory Foundations:**
    -   Implement RAG Service with async ingestion worker (Celery).
    -   Setup Weaviate and Embedding Service.
    -   Implement basic retrieval endpoint.
    -   Implement Memory Service for pinned memories.
4.  **Phase 4: Agentic Workflows & Canvas:**
    -   Build the Agent & Tool Service with a basic LangGraph implementation.
    -   Integrate the agent with the RAG and Memory services. Add web search.
    -   Implement real-time updates for the Canvas via WebSockets.
5.  **Phase 5: Automations & Usage Tracking:**
    -   Build the **Automation Service**, including database models and event listeners.
    -   Implement the **Usage & Billing Service** and integrate token logging.
6.  **Phase 6: Advanced Features & Hardening:**
    -   Implement advanced retrieval (reranking, HyDE).
    -   Implement long-term memory generation.
    -   Integrate LangSmith for observability.
    -   Write comprehensive tests and set up monitoring dashboards.
