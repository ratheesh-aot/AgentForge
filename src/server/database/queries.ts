import { v4 as uuidv4 } from 'uuid';
import { getDb } from './connection';
import type {
  Agent,
  ProviderPreset,
  Session,
  Message,
  ExecutionLog,
  CreateAgentInput,
  CreatePresetInput,
  CreateSessionInput,
  NewMessage,
  MessageStatus,
  SessionStatus,
} from '../../shared/types';

// ── Helper ───────────────────────────────────────────────────

function parseJson<T>(val: string | null | undefined, fallback: T): T {
  if (!val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

function rowToPreset(row: Record<string, unknown>): ProviderPreset {
  return {
    id: row.id as string,
    name: row.name as string,
    description: row.description as string,
    model: row.model as string,
    env_vars: parseJson(row.env_vars as string, {}),
    cli_flags: parseJson(row.cli_flags as string, {}),
    is_local: Boolean(row.is_local),
    requires_proxy: Boolean(row.requires_proxy),
    proxy_url: row.proxy_url as string,
    estimated_context_window: row.estimated_context_window as number,
    cost_input_per_1k: row.cost_input_per_1k as number,
    cost_output_per_1k: row.cost_output_per_1k as number,
    is_default: Boolean(row.is_default),
    created_at: row.created_at as string,
  };
}

function rowToAgent(row: Record<string, unknown>): Agent {
  return {
    id: row.id as string,
    name: row.name as string,
    persona: row.persona as string,
    duties: row.duties as string,
    system_prompt: row.system_prompt as string,
    tools: parseJson(row.tools as string, []),
    working_dir: row.working_dir as string,
    is_ceo: Boolean(row.is_ceo),
    is_active: Boolean(row.is_active),
    max_tokens: row.max_tokens as number,
    provider_preset_id: row.provider_preset_id as string,
    model_override: row.model_override as string,
    env_override: parseJson(row.env_override as string, {}),
    cli_flags_override: parseJson(row.cli_flags_override as string, {}),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function rowToSession(row: Record<string, unknown>): Session {
  return {
    id: row.id as string,
    goal: row.goal as string,
    status: row.status as SessionStatus,
    agent_ids: parseJson(row.agent_ids as string, []),
    current_round: row.current_round as number,
    tokens_used: row.tokens_used as number,
    cost_estimate: row.cost_estimate as number,
    max_rounds: row.max_rounds as number,
    token_budget: row.token_budget as number,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    completed_at: row.completed_at as string | null,
    completion_summary: row.completion_summary as string | null,
  };
}

function rowToMessage(row: Record<string, unknown>): Message {
  return {
    id: row.id as string,
    session_id: row.session_id as string,
    from_agent: row.from_agent as string,
    to_agent: row.to_agent as string,
    type: row.type as Message['type'],
    status: row.status as MessageStatus,
    priority: row.priority as number,
    content: row.content as string,
    parent_id: row.parent_id as string | null,
    moderated_by: row.moderated_by as string | null,
    moderation_reason: row.moderation_reason as string | null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

// ── Provider Presets ─────────────────────────────────────────

export const presetQueries = {
  getAll(): ProviderPreset[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM provider_presets ORDER BY created_at ASC').all();
    return rows.map(r => rowToPreset(r as Record<string, unknown>));
  },

  getById(id: string): ProviderPreset | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM provider_presets WHERE id = ?').get(id);
    return row ? rowToPreset(row as Record<string, unknown>) : null;
  },

  getDefault(): ProviderPreset | null {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM provider_presets WHERE is_default = 1 LIMIT 1')
      .get();
    return row ? rowToPreset(row as Record<string, unknown>) : null;
  },

  create(input: CreatePresetInput): ProviderPreset {
    const db = getDb();
    const id = `preset-${uuidv4()}`;
    db.prepare(`
      INSERT INTO provider_presets
        (id, name, description, model, env_vars, cli_flags, is_local, requires_proxy, proxy_url,
         estimated_context_window, cost_input_per_1k, cost_output_per_1k, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.name,
      input.description || '',
      input.model,
      JSON.stringify(input.env_vars || {}),
      JSON.stringify(input.cli_flags || {}),
      input.is_local ? 1 : 0,
      input.requires_proxy ? 1 : 0,
      input.proxy_url || '',
      input.estimated_context_window || 200000,
      input.cost_input_per_1k || 0,
      input.cost_output_per_1k || 0,
      input.is_default ? 1 : 0,
    );
    return this.getById(id)!;
  },

  update(id: string, input: Partial<CreatePresetInput>): ProviderPreset | null {
    const db = getDb();
    const existing = this.getById(id);
    if (!existing) return null;
    const merged = { ...existing, ...input };
    db.prepare(`
      UPDATE provider_presets SET
        name = ?, description = ?, model = ?, env_vars = ?, cli_flags = ?,
        is_local = ?, requires_proxy = ?, proxy_url = ?,
        estimated_context_window = ?, cost_input_per_1k = ?, cost_output_per_1k = ?, is_default = ?
      WHERE id = ?
    `).run(
      merged.name,
      merged.description,
      merged.model,
      JSON.stringify(merged.env_vars),
      JSON.stringify(merged.cli_flags),
      merged.is_local ? 1 : 0,
      merged.requires_proxy ? 1 : 0,
      merged.proxy_url,
      merged.estimated_context_window,
      merged.cost_input_per_1k,
      merged.cost_output_per_1k,
      merged.is_default ? 1 : 0,
      id,
    );
    return this.getById(id);
  },

  delete(id: string): boolean {
    const db = getDb();
    const agents = db.prepare('SELECT id FROM agents WHERE provider_preset_id = ?').all(id);
    if (agents.length > 0) {
      throw new Error('Cannot delete preset: agents are still using it');
    }
    const result = db.prepare('DELETE FROM provider_presets WHERE id = ?').run(id);
    return result.changes > 0;
  },
};

// ── Agents ───────────────────────────────────────────────────

export const agentQueries = {
  getAll(): Agent[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM agents ORDER BY is_ceo DESC, name ASC').all();
    return rows.map(r => rowToAgent(r as Record<string, unknown>));
  },

  getById(id: string): Agent | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
    return row ? rowToAgent(row as Record<string, unknown>) : null;
  },

  getByName(name: string): Agent | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM agents WHERE name = ?').get(name);
    return row ? rowToAgent(row as Record<string, unknown>) : null;
  },

  getCeo(): Agent | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM agents WHERE is_ceo = 1 LIMIT 1').get();
    return row ? rowToAgent(row as Record<string, unknown>) : null;
  },

  getByIds(ids: string[]): Agent[] {
    if (ids.length === 0) return [];
    const db = getDb();
    const placeholders = ids.map(() => '?').join(',');
    const rows = db.prepare(`SELECT * FROM agents WHERE id IN (${placeholders})`).all(...ids);
    return rows.map(r => rowToAgent(r as Record<string, unknown>));
  },

  create(input: CreateAgentInput): Agent {
    const db = getDb();
    const id = `agent-${uuidv4()}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO agents
        (id, name, persona, duties, system_prompt, tools, working_dir, is_ceo, is_active,
         max_tokens, provider_preset_id, model_override, env_override, cli_flags_override,
         created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.name,
      input.persona,
      input.duties,
      input.system_prompt || '',
      JSON.stringify(input.tools || []),
      input.working_dir || '',
      input.is_ceo ? 1 : 0,
      input.is_active !== false ? 1 : 0,
      input.max_tokens || 4096,
      input.provider_preset_id,
      input.model_override || '',
      JSON.stringify(input.env_override || {}),
      JSON.stringify(input.cli_flags_override || {}),
      now,
      now,
    );
    return this.getById(id)!;
  },

  update(id: string, input: Partial<CreateAgentInput>): Agent | null {
    const db = getDb();
    const existing = this.getById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const merged = { ...existing, ...input };
    db.prepare(`
      UPDATE agents SET
        name = ?, persona = ?, duties = ?, system_prompt = ?, tools = ?, working_dir = ?,
        is_active = ?, max_tokens = ?, provider_preset_id = ?, model_override = ?,
        env_override = ?, cli_flags_override = ?, updated_at = ?
      WHERE id = ?
    `).run(
      merged.name,
      merged.persona,
      merged.duties,
      merged.system_prompt,
      JSON.stringify(merged.tools),
      merged.working_dir,
      merged.is_active ? 1 : 0,
      merged.max_tokens,
      merged.provider_preset_id,
      merged.model_override,
      JSON.stringify(merged.env_override),
      JSON.stringify(merged.cli_flags_override),
      now,
      id,
    );
    return this.getById(id);
  },

  delete(id: string): boolean {
    const db = getDb();
    const agent = this.getById(id);
    if (agent?.is_ceo) {
      throw new Error('Cannot delete the CEO agent');
    }
    const result = db.prepare('DELETE FROM agents WHERE id = ?').run(id);
    return result.changes > 0;
  },
};

// ── Sessions ─────────────────────────────────────────────────

export const sessionQueries = {
  getAll(): Session[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM sessions ORDER BY created_at DESC').all();
    return rows.map(r => rowToSession(r as Record<string, unknown>));
  },

  getById(id: string): Session | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    return row ? rowToSession(row as Record<string, unknown>) : null;
  },

  getRunning(): Session[] {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM sessions WHERE status IN ('running', 'paused')")
      .all();
    return rows.map(r => rowToSession(r as Record<string, unknown>));
  },

  create(input: CreateSessionInput): Session {
    const db = getDb();
    const id = `session-${uuidv4()}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO sessions (id, goal, status, agent_ids, max_rounds, token_budget, created_at, updated_at)
      VALUES (?, ?, 'created', ?, ?, ?, ?, ?)
    `).run(
      id,
      input.goal,
      JSON.stringify(input.agent_ids),
      input.max_rounds || 50,
      input.token_budget || 500000,
      now,
      now,
    );
    return this.getById(id)!;
  },

  updateStatus(id: string, status: SessionStatus, completionSummary?: string): void {
    const db = getDb();
    const now = new Date().toISOString();
    if (status === 'completed' || status === 'failed') {
      db.prepare(`
        UPDATE sessions SET status = ?, updated_at = ?, completed_at = ?, completion_summary = ?
        WHERE id = ?
      `).run(status, now, now, completionSummary || null, id);
    } else {
      db.prepare('UPDATE sessions SET status = ?, updated_at = ? WHERE id = ?').run(
        status,
        now,
        id,
      );
    }
  },

  incrementRound(id: string): void {
    const db = getDb();
    db.prepare('UPDATE sessions SET current_round = current_round + 1, updated_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      id,
    );
  },

  addTokens(id: string, tokens: number, costDelta: number): void {
    const db = getDb();
    db.prepare(
      'UPDATE sessions SET tokens_used = tokens_used + ?, cost_estimate = cost_estimate + ?, updated_at = ? WHERE id = ?',
    ).run(tokens, costDelta, new Date().toISOString(), id);
  },

  delete(id: string): boolean {
    const db = getDb();
    const result = db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return result.changes > 0;
  },
};

// ── Messages ─────────────────────────────────────────────────

export const messageQueries = {
  insert(msg: NewMessage & { id?: string }): Message {
    const db = getDb();
    const id = msg.id || `msg-${uuidv4()}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO messages
        (id, session_id, from_agent, to_agent, type, status, priority, content, parent_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'pending_moderation', ?, ?, ?, ?, ?)
    `).run(
      id,
      msg.session_id,
      msg.from_agent,
      msg.to_agent,
      msg.type,
      msg.priority || 5,
      msg.content,
      msg.parent_id || null,
      now,
      now,
    );
    return this.getById(id)!;
  },

  insertApproved(msg: NewMessage & { id?: string; status?: MessageStatus }): Message {
    const db = getDb();
    const id = msg.id || `msg-${uuidv4()}`;
    const now = new Date().toISOString();
    const status = msg.status || 'approved';
    db.prepare(`
      INSERT INTO messages
        (id, session_id, from_agent, to_agent, type, status, priority, content, parent_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      msg.session_id,
      msg.from_agent,
      msg.to_agent,
      msg.type,
      status,
      msg.priority || 5,
      msg.content,
      msg.parent_id || null,
      now,
      now,
    );
    return this.getById(id)!;
  },

  getById(id: string): Message | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    return row ? rowToMessage(row as Record<string, unknown>) : null;
  },

  getBySession(
    sessionId: string,
    filters?: {
      type?: string;
      status?: string;
      fromAgent?: string;
      toAgent?: string;
      limit?: number;
      offset?: number;
    },
  ): Message[] {
    const db = getDb();
    let sql = 'SELECT * FROM messages WHERE session_id = ?';
    const params: unknown[] = [sessionId];

    if (filters?.type) { sql += ' AND type = ?'; params.push(filters.type); }
    if (filters?.status) { sql += ' AND status = ?'; params.push(filters.status); }
    if (filters?.fromAgent) { sql += ' AND from_agent = ?'; params.push(filters.fromAgent); }
    if (filters?.toAgent) { sql += ' AND to_agent = ?'; params.push(filters.toAgent); }

    sql += ' ORDER BY created_at ASC';
    if (filters?.limit) { sql += ' LIMIT ?'; params.push(filters.limit); }
    if (filters?.offset) { sql += ' OFFSET ?'; params.push(filters.offset); }

    const rows = db.prepare(sql).all(...params);
    return rows.map(r => rowToMessage(r as Record<string, unknown>));
  },

  getTempInbox(sessionId: string): Message[] {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM messages WHERE session_id = ? AND status = 'pending_moderation' ORDER BY priority DESC, created_at ASC")
      .all(sessionId);
    return rows.map(r => rowToMessage(r as Record<string, unknown>));
  },

  getApproved(sessionId: string, limit = 200): Message[] {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM messages WHERE session_id = ? AND status IN ('approved','auto_approved','completed','in_progress') ORDER BY created_at ASC LIMIT ?")
      .all(sessionId, limit);
    return rows.map(r => rowToMessage(r as Record<string, unknown>));
  },

  getThread(parentId: string): Message[] {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM messages WHERE parent_id = ? AND status NOT IN ('rejected') ORDER BY created_at ASC")
      .all(parentId);
    return rows.map(r => rowToMessage(r as Record<string, unknown>));
  },

  updateStatus(
    id: string,
    status: MessageStatus,
    moderatedBy?: string,
    reason?: string,
  ): void {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE messages SET status = ?, moderated_by = ?, moderation_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(status, moderatedBy || null, reason || null, now, id);
  },

  updateToAgent(id: string, toAgent: string): void {
    const db = getDb();
    db.prepare('UPDATE messages SET to_agent = ?, updated_at = ? WHERE id = ?').run(
      toAgent,
      new Date().toISOString(),
      id,
    );
  },

  countBySession(sessionId: string): number {
    const db = getDb();
    const row = db
      .prepare('SELECT COUNT(*) as count FROM messages WHERE session_id = ?')
      .get(sessionId) as { count: number };
    return row.count;
  },
};

// ── Execution Log ─────────────────────────────────────────────

export const logQueries = {
  insert(entry: Omit<ExecutionLog, 'id' | 'created_at'>): void {
    const db = getDb();
    const id = `log-${uuidv4()}`;
    db.prepare(`
      INSERT INTO execution_log
        (id, session_id, agent_id, agent_name, round, prompt_tokens, completion_tokens,
         total_tokens, duration_ms, exit_code, raw_output, error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      entry.session_id,
      entry.agent_id,
      entry.agent_name,
      entry.round,
      entry.prompt_tokens,
      entry.completion_tokens,
      entry.total_tokens,
      entry.duration_ms,
      entry.exit_code,
      entry.raw_output,
      entry.error || null,
    );
  },

  getBySession(sessionId: string): ExecutionLog[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM execution_log WHERE session_id = ? ORDER BY created_at DESC')
      .all(sessionId);
    return rows as ExecutionLog[];
  },

  getSessionStats(sessionId: string) {
    const db = getDb();
    return db.prepare(`
      SELECT
        COUNT(*) as total_invocations,
        SUM(total_tokens) as total_tokens,
        SUM(prompt_tokens) as total_prompt_tokens,
        SUM(completion_tokens) as total_completion_tokens,
        AVG(duration_ms) as avg_duration_ms,
        SUM(CASE WHEN exit_code != 0 THEN 1 ELSE 0 END) as failures
      FROM execution_log WHERE session_id = ?
    `).get(sessionId);
  },

  getAgentStats(sessionId: string, agentId: string) {
    const db = getDb();
    return db.prepare(`
      SELECT
        COUNT(*) as invocations,
        SUM(total_tokens) as tokens_used,
        SUM(CASE WHEN exit_code != 0 THEN 1 ELSE 0 END) as failures
      FROM execution_log WHERE session_id = ? AND agent_id = ?
    `).get(sessionId, agentId);
  },
};
