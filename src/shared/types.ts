// ============================================================
// Shared Types — AgentForge
// ============================================================

export type MessageType =
  | 'action'
  | 'information'
  | 'query'
  | 'result'
  | 'directive'
  | 'status'
  | 'user_command';

export type MessageStatus =
  | 'pending_moderation'
  | 'approved'
  | 'rejected'
  | 'auto_approved'
  | 'in_progress'
  | 'completed';

export type SessionStatus =
  | 'created'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed';

export type AgentStatus = 'idle' | 'running' | 'blocked' | 'failed' | 'disabled';

// ── Provider Preset ──────────────────────────────────────────

export interface ProviderPreset {
  id: string;
  name: string;
  description: string;
  model: string;
  env_vars: Record<string, string>;
  cli_flags: Record<string, string>;
  is_local: boolean;
  requires_proxy: boolean;
  proxy_url: string;
  estimated_context_window: number;
  cost_input_per_1k: number;
  cost_output_per_1k: number;
  is_default: boolean;
  created_at: string;
}

export type CreatePresetInput = Omit<ProviderPreset, 'id' | 'created_at'>;

// ── Agent ────────────────────────────────────────────────────

export interface Agent {
  id: string;
  name: string;
  persona: string;
  duties: string;
  system_prompt: string;
  tools: string[];
  working_dir: string;
  is_ceo: boolean;
  is_active: boolean;
  max_tokens: number;
  provider_preset_id: string;
  model_override: string;
  env_override: Record<string, string>;
  cli_flags_override: Record<string, string>;
  created_at: string;
  updated_at: string;
  // runtime (not persisted)
  status?: AgentStatus;
  preset?: ProviderPreset;
}

export type CreateAgentInput = Omit<
  Agent,
  'id' | 'created_at' | 'updated_at' | 'status' | 'preset'
>;

// ── Message ──────────────────────────────────────────────────

export interface Message {
  id: string;
  session_id: string;
  from_agent: string;
  to_agent: string;
  type: MessageType;
  status: MessageStatus;
  priority: number;
  content: string;
  parent_id: string | null;
  moderated_by: string | null;
  moderation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export type NewMessage = Omit<
  Message,
  'id' | 'status' | 'moderated_by' | 'moderation_reason' | 'created_at' | 'updated_at'
>;

// ── Session ──────────────────────────────────────────────────

export interface Session {
  id: string;
  goal: string;
  status: SessionStatus;
  agent_ids: string[];
  current_round: number;
  tokens_used: number;
  cost_estimate: number;
  max_rounds: number;
  token_budget: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  completion_summary: string | null;
}

export type CreateSessionInput = {
  goal: string;
  agent_ids: string[];
  max_rounds?: number;
  token_budget?: number;
};

// ── Execution Log ────────────────────────────────────────────

export interface ExecutionLog {
  id: string;
  session_id: string;
  agent_id: string;
  agent_name: string;
  round: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  duration_ms: number;
  exit_code: number;
  raw_output: string;
  error: string | null;
  created_at: string;
}

// ── Agent Response (parsed from CLI output) ──────────────────

export interface AgentMessage {
  to: string;
  type: MessageType;
  priority: number;
  content: string;
  parent_id?: string;
}

export interface AgentResponse {
  thinking: string;
  messages: AgentMessage[];
  files_created: string[];
  status: 'done' | 'in_progress' | 'blocked' | 'needs_input';
  block_reason?: string;
}

// ── CEO Planning Response ─────────────────────────────────────

export interface DispatchItem {
  agent: string;
  task: string;
  priority: number;
}

export interface CeoPoolMessage {
  to: string;
  type: MessageType;
  content: string;
}

export interface CeoPlanResponse {
  thinking: string;
  plan: string;
  dispatch: DispatchItem[];
  pool_messages: CeoPoolMessage[];
  session_status: 'running' | 'completed' | 'failed';
  completion_summary?: string;
}

// ── CEO Moderation Response ───────────────────────────────────

export interface ModerationDecision {
  message_id: string;
  decision: 'approve' | 'reject' | 'redirect';
  redirect_to?: string;
  reason?: string;
}

export interface CeoModerationResponse {
  moderation: ModerationDecision[];
}

// ── WebSocket Events ─────────────────────────────────────────

export type WsEventType =
  | 'pool:message'
  | 'pool:moderation'
  | 'agent:status'
  | 'agent:output'
  | 'session:round'
  | 'session:status'
  | 'session:stats'
  | 'session:error'
  | 'health:status';

export interface WsEvent<T = unknown> {
  type: WsEventType;
  payload: T;
  timestamp: string;
}

export interface AgentStatusPayload {
  agentId: string;
  agentName: string;
  status: AgentStatus;
  round: number;
}

export interface SessionRoundPayload {
  sessionId: string;
  round: number;
  durationMs: number;
  agentsInvoked: number;
  tokensUsed: number;
}

export interface SessionStatsPayload {
  sessionId: string;
  tokens: number;
  cost: number;
  round: number;
}

// ── API Response Wrappers ─────────────────────────────────────

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}

// ── Health ────────────────────────────────────────────────────

export interface HealthResult {
  presetId: string;
  presetName: string;
  ok: boolean;
  latencyMs: number;
  error?: string;
}
