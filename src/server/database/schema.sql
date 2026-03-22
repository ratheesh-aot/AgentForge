-- AgentForge Database Schema
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

-- Provider Presets
CREATE TABLE IF NOT EXISTS provider_presets (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL,
  env_vars TEXT NOT NULL DEFAULT '{}',
  cli_flags TEXT NOT NULL DEFAULT '{}',
  is_local INTEGER NOT NULL DEFAULT 0,
  requires_proxy INTEGER NOT NULL DEFAULT 0,
  proxy_url TEXT NOT NULL DEFAULT '',
  estimated_context_window INTEGER NOT NULL DEFAULT 200000,
  cost_input_per_1k REAL NOT NULL DEFAULT 0,
  cost_output_per_1k REAL NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Agents
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  persona TEXT NOT NULL,
  duties TEXT NOT NULL,
  system_prompt TEXT NOT NULL DEFAULT '',
  tools TEXT NOT NULL DEFAULT '[]',
  working_dir TEXT NOT NULL DEFAULT '',
  is_ceo INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  max_tokens INTEGER NOT NULL DEFAULT 4096,
  provider_preset_id TEXT NOT NULL REFERENCES provider_presets(id),
  model_override TEXT NOT NULL DEFAULT '',
  env_override TEXT NOT NULL DEFAULT '{}',
  cli_flags_override TEXT NOT NULL DEFAULT '{}',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_agents_is_ceo ON agents(is_ceo);
CREATE INDEX IF NOT EXISTS idx_agents_preset ON agents(provider_preset_id);

-- Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  goal TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created' CHECK(status IN ('created','running','paused','completed','failed')),
  agent_ids TEXT NOT NULL DEFAULT '[]',
  current_round INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  cost_estimate REAL NOT NULL DEFAULT 0,
  max_rounds INTEGER NOT NULL DEFAULT 50,
  token_budget INTEGER NOT NULL DEFAULT 500000,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  completion_summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  from_agent TEXT NOT NULL,
  to_agent TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('action','information','query','result','directive','status','user_command')),
  status TEXT NOT NULL DEFAULT 'pending_moderation' CHECK(status IN ('pending_moderation','approved','rejected','auto_approved','in_progress','completed')),
  priority INTEGER NOT NULL DEFAULT 5,
  content TEXT NOT NULL,
  parent_id TEXT REFERENCES messages(id),
  moderated_by TEXT,
  moderation_reason TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(session_id, status);
CREATE INDEX IF NOT EXISTS idx_messages_to_agent ON messages(session_id, to_agent);
CREATE INDEX IF NOT EXISTS idx_messages_parent ON messages(parent_id);

-- Execution Log
CREATE TABLE IF NOT EXISTS execution_log (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  agent_id TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  exit_code INTEGER NOT NULL DEFAULT 0,
  raw_output TEXT NOT NULL DEFAULT '',
  error TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_log_session ON execution_log(session_id);
CREATE INDEX IF NOT EXISTS idx_log_agent ON execution_log(agent_id);
