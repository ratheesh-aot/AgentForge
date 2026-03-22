# AgentForge

**Local Multi-Agent Orchestration Platform powered by Claude Code CLI**

AgentForge lets you create, configure, and run multiple AI agents that collaborate through a structured message pool — all running locally on your machine.

## Features

- **Visual UI** — React-based dashboard for managing agents, sessions, and observing the message pool in real-time
- **CEO Agent** — A special orchestrator agent that plans tasks, dispatches work to sub-agents, and moderates communications
- **One-Shot Invocations** — Each agent interaction is a fresh Claude CLI process with injected context
- **Multi-Provider Support** — Claude Sonnet (subscription/API), Claude Opus, Ollama, LM Studio, DeepSeek
- **Safety Controls** — Round limits, token budgets, agent timeouts, consecutive failure breakers
- **Real-Time Updates** — WebSocket-based live pool view, agent status indicators, session stats
- **Persistent State** — SQLite database with WAL mode; sessions survive server restarts

## Prerequisites

- **Node.js 20+**
- **Claude Code CLI** (`claude` binary) — installed and authenticated
- For local models: **Ollama** or **LM Studio** + **LiteLLM** proxy

## Quick Start

```bash
# Install dependencies
npm install

# Start development server (backend + frontend)
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

The backend runs on port 3001 and the Vite dev server proxies to it.

## Configuration

Edit `agentforge.config.json` to customize:

```json
{
  "server": { "port": 3001 },
  "orchestrator": {
    "tickIntervalMs": 2000,
    "maxConcurrentAgents": 3
  },
  "safety": {
    "maxRounds": 50,
    "tokenBudget": 500000,
    "agentTimeoutMs": 120000
  }
}
```

## Usage

1. **Configure a preset** — Go to Settings → Presets. The default "Claude Sonnet (Subscription)" preset works if you have Claude CLI authenticated.

2. **Create agents** — Go to Agents tab → New Agent. Use templates (Researcher, Coder, etc.) or define custom personas and duties.

3. **Start a session** — Go to Session tab → New Session. Write your goal, select agents, and click Start.

4. **Watch the pool** — Messages flow in real-time. The CEO plans, dispatches, and moderates automatically.

5. **Interact** — Use the console to send messages or commands:
   - `/stop` — Stop after current round
   - `/pause` — Pause the session
   - `/resume` — Resume
   - `/kill` — Force kill
   - Type messages to direct at CEO or specific agents

## Architecture

```
Web UI (React + Vite + Tailwind)
         │ REST + WebSocket
Node.js Backend (Express)
         │
Orchestrator Event Loop
  ├── Phase 1: Ingest user messages
  ├── Phase 2: CEO Plans & Dispatches
  ├── Phase 3: Agents Execute (parallel)
  ├── Phase 4: CEO Moderates
  └── Phase 5: Bookkeeping + Circuit Breakers
         │
Claude CLI processes (one per invocation)
```

## Data Location

- Database: `./data/agentforge.db`
- Agent workspaces: `./workspaces/session_<id>/agent_<id>/`

## Production Build

```bash
npm run build
npm start
```
