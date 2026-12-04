# Nexus AI: Next-Gen Conversational Platform

![Nexus AI Banner](https://via.placeholder.com/1200x300.png?text=Nexus+AI+Platform)

**Nexus AI** is a production-grade, supercharged alternative to platforms like ChatGPT, designed for power users, developers, and teams. It unifies advanced large language models, a collaborative canvas, and agentic reasoning into a single, beautiful interface.

## 🚀 Features

### 🧠 Advanced Intelligence
*   **Multi-Model Support:** Seamlessly switch between Google Gemini (Flash/Pro), OpenAI (GPT-4o), Anthropic (Claude 3.5 Sonnet), and local models via Ollama.
*   **Agentic Reasoning:** Toggle "Reasoning Mode" to let the AI plan, execute tools, and synthesize answers step-by-step.
*   **Analyst Mode:** specialized data analysis agent that generates interactive charts and visualizations from your data.
*   **Retrieval-Augmented Generation (RAG):** Upload documents (PDF, DOCX, TXT, Markdown, CSV, code) to ground AI responses in your specific knowledge base. Text is extracted in the browser.

### 🎨 Collaborative Workspace
*   **Infinite Canvas:** A Notion-style block editor for drafting content, code, and ideas alongside your chat. AI can write directly to the canvas.
*   **Knowledge Graph:** Visualize the connections between messages, entities, and memories in an interactive 3D-force graph.
*   **Code Execution:** Run Python code snippets directly within the chat interface, in your browser via Pyodide (WebAssembly).

### ⚡️ Power User Tools
*   **Automations:** Build no-code workflows (e.g., "On Document Upload -> Summarize -> Add to Canvas") to streamline repetitive tasks.
*   **MCP Client:** Connect to Model Context Protocol (MCP) servers to extend the AI's capabilities with external tools.
*   **Prompt Engineering:** A dedicated environment to tune system prompts, few-shot examples, and model parameters.
*   **Memory Management:** View and edit the AI's short-term context and long-term episodic memory.

### 💎 Premium UX
*   **Beautiful Design:** Built with Tailwind CSS, featuring glassmorphism, smooth Framer Motion animations, and bento-grid layouts.
*   **Theming:** 6+ distinct theme families (Nexus, Solaris, Nordic, Forest, Retro, Cyberpunk) with light/dark modes.
*   **Keyboard First:** Command Palette (`Cmd+K`), shortcuts for navigation, and focus modes.

## 🛠️ Technology Stack

*   **Frontend:** React 19, TypeScript, Vite
*   **Styling:** Tailwind CSS, Framer Motion
*   **State Management:** React Context + LocalStorage (Persistence)
*   **AI SDKs:** Google GenAI SDK, OpenAI/Anthropic REST APIs
*   **Visualization:** Recharts, D3.js
*   **Utilities:** `gpt-tokenizer`, `react-markdown`, `react-syntax-highlighter`

## 🚀 Getting Started

### Prerequisites
*   Node.js 18+
*   API Keys for desired providers (Google Gemini, OpenAI, Anthropic, OpenRouter)

### Installation

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/yourusername/nexus-ai.git
    cd nexus-ai
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Start the development server:**
    ```bash
    npm run dev
    ```

4.  **Open in browser:**
    Navigate to `http://localhost:5173`

## ⚙️ Configuration

Nexus AI handles API keys client-side for security in this version.
1.  Click the **Settings** icon (or press `Cmd+K` -> "Settings").
2.  Navigate to the **Connections** tab.
3.  Enter your API Keys for the services you wish to use.
    *   *Note: Keys are stored locally in your browser's LocalStorage.*

## 🗺️ Roadmap & Backend

The current version operates as a "thick client" SPA. A comprehensive plan to migrate to a scalable Python/FastAPI microservices backend is available in [backend-plan.md](./backend-plan.md).

**Future Backend Goals:**
*   PostgreSQL & Vector DB (Weaviate) for persistent, multi-tenant storage.
*   Server-side RAG pipeline with Celery workers.
*   Shared collaboration sessions via WebSockets.
