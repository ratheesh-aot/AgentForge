-- Seed: Default Provider Presets
INSERT OR IGNORE INTO provider_presets (id, name, description, model, env_vars, cli_flags, is_local, requires_proxy, proxy_url, estimated_context_window, cost_input_per_1k, cost_output_per_1k, is_default) VALUES
(
  'preset-claude-sub',
  'Claude Sonnet (Subscription)',
  'Claude claude-sonnet-4-5 via Claude.ai subscription — no API key required',
  'claude-sonnet-4-5',
  '{}',
  '{}',
  0, 0, '', 200000, 0, 0, 1
),
(
  'preset-claude-api',
  'Claude Sonnet (API)',
  'Claude claude-sonnet-4-5 via Anthropic API key',
  'claude-sonnet-4-5',
  '{"ANTHROPIC_API_KEY": "${ANTHROPIC_API_KEY}"}',
  '{}',
  0, 0, '', 200000, 0.003, 0.015, 0
),
(
  'preset-claude-opus',
  'Claude Opus (API)',
  'Claude claude-opus-4-5 via Anthropic API key — most capable',
  'claude-opus-4-5',
  '{"ANTHROPIC_API_KEY": "${ANTHROPIC_API_KEY}"}',
  '{}',
  0, 0, '', 200000, 0.015, 0.075, 0
),
(
  'preset-ollama',
  'Ollama (Local)',
  'Local model via Ollama + LiteLLM proxy',
  'ollama/llama3',
  '{"ANTHROPIC_BASE_URL": "http://localhost:4000", "ANTHROPIC_API_KEY": "dummy"}',
  '{}',
  1, 1, 'http://localhost:4000', 8192, 0, 0, 0
),
(
  'preset-lmstudio',
  'LM Studio (Local)',
  'Local model via LM Studio + LiteLLM proxy',
  'lmstudio/local-model',
  '{"ANTHROPIC_BASE_URL": "http://localhost:4000", "ANTHROPIC_API_KEY": "dummy"}',
  '{}',
  1, 1, 'http://localhost:4000', 4096, 0, 0, 0
),
(
  'preset-deepseek',
  'DeepSeek API',
  'DeepSeek models via LiteLLM proxy',
  'deepseek/deepseek-chat',
  '{"ANTHROPIC_BASE_URL": "http://localhost:4000", "ANTHROPIC_API_KEY": "${DEEPSEEK_API_KEY}"}',
  '{}',
  0, 1, 'http://localhost:4000', 64000, 0.0001, 0.00028, 0
);

-- Seed: Default CEO Agent
INSERT OR IGNORE INTO agents (id, name, persona, duties, is_ceo, is_active, max_tokens, provider_preset_id, model_override) VALUES
(
  'agent-ceo',
  'CEO',
  'You are the Chief Executive Officer of a multi-agent AI system. You are strategic, decisive, and focused on achieving the session goal efficiently. You coordinate agents, ensure quality output, and recognize when objectives are complete.',
  'Plan and decompose the session goal into actionable tasks. Dispatch tasks to appropriate agents. Monitor progress and adapt the plan as needed. Moderate agent communications for quality and relevance. Declare session completion when the goal is achieved.',
  1,
  1,
  8192,
  'preset-claude-sub',
  ''
);
