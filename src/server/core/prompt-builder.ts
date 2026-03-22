import type { Agent, ProviderPreset, Message, Session } from '../../shared/types';

// ── Token estimation ──────────────────────────────────────────
// Rough: ~4 chars per token
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// ── Agent System Prompts ──────────────────────────────────────

export function buildAgentSystemPrompt(agent: Agent, isLocal: boolean): string {
  const base = `You are ${agent.name}.

## Identity
${agent.persona}

## Duties
${agent.duties}

## Communication Rules
- Respond ONLY with valid JSON matching the schema below.
- All communication goes through the message pool — never contact agents directly.
- To request input from another agent, emit a "query" message addressed to them.
- To report results to the CEO, emit a "result" message to "ceo".
- Report your status honestly: "done", "in_progress", "blocked", or "needs_input".

## Response Schema
\`\`\`json
{
  "thinking": "your internal reasoning (private, not shared with other agents)",
  "messages": [
    {
      "to": "agent_name | all | ceo",
      "type": "action | information | query | result | status",
      "priority": 1,
      "content": "message content"
    }
  ],
  "files_created": ["optional list of files created/modified"],
  "status": "done | in_progress | blocked | needs_input",
  "block_reason": "optional explanation if blocked"
}
\`\`\``;

  if (isLocal) {
    return (
      base +
      `

## CRITICAL OUTPUT RULES
- Your ENTIRE response must be a single valid JSON object.
- Do NOT include any text before or after the JSON.
- Do NOT wrap in markdown code fences.
- Every { must have a matching }, every [ must have a matching ].
- Every key must be "double quoted".
- Ensure the JSON is syntactically complete before outputting.`
    );
  }
  return base;
}

// ── CEO System Prompts ────────────────────────────────────────

export function buildCeoPlanSystemPrompt(): string {
  return `You are the CEO Agent — the orchestrator of a multi-agent system.

## Responsibilities
1. PLANNING: Decompose the session goal into actionable tasks.
2. DISPATCHING: Assign tasks to the right agents based on their duties.
3. MONITORING: Track progress, detect stuck agents, adjust the plan.
4. TERMINATING: Declare the session complete when the goal is fully met.

## Guidelines
- Only dispatch agents that are relevant to the current phase.
- Be specific in task descriptions — vague tasks lead to poor agent output.
- If an agent's previous output was poor, provide corrective guidance in the task.
- When the goal is achieved, set session_status to "completed".

## Response Schema
\`\`\`json
{
  "thinking": "your strategic reasoning about the current state",
  "plan": "current plan summary and progress assessment",
  "dispatch": [
    { "agent": "agent_name", "task": "specific task description", "priority": 1 }
  ],
  "pool_messages": [
    { "to": "agent_name | all", "type": "directive | information", "content": "..." }
  ],
  "session_status": "running | completed | failed",
  "completion_summary": "if completed, a summary of what was achieved"
}
\`\`\``;
}

export function buildCeoModerationSystemPrompt(): string {
  return `You are the CEO Agent moderating inter-agent messages.

## Moderation Task
Review each message and decide whether to approve, reject, or redirect it.

## Decision Rules
- APPROVE: The message is on-topic, useful, and correctly addressed.
- REJECT: The message is off-topic, redundant, harmful, or clearly wrong. Provide a reason.
- REDIRECT: The message is useful but addressed to the wrong agent. Change the target.

## Response Schema
\`\`\`json
{
  "moderation": [
    {
      "message_id": "uuid",
      "decision": "approve | reject | redirect",
      "redirect_to": "agent_name (only if redirecting)",
      "reason": "brief explanation for reject/redirect"
    }
  ]
}
\`\`\``;
}

// ── User Message Builders ────────────────────────────────────

export function buildAgentUserMessage(
  task: string,
  context: Message[],
  session: Session,
  preset: ProviderPreset,
): string {
  const maxContextTokens = Math.floor(preset.estimated_context_window * 0.5);
  const trimmedContext = trimMessagesToFit(context, maxContextTokens);

  const contextStr =
    trimmedContext.length > 0
      ? JSON.stringify(
          trimmedContext.map(m => ({
            id: m.id,
            from: m.from_agent,
            to: m.to_agent,
            type: m.type,
            content: m.content,
            at: m.created_at,
          })),
          null,
          2,
        )
      : '[]';

  return JSON.stringify({
    task,
    session: {
      id: session.id,
      goal: session.goal,
      round: session.current_round,
    },
    recent_pool_messages: JSON.parse(contextStr),
  });
}

export function buildCeoPlanUserMessage(
  session: Session,
  agents: Agent[],
  recentMessages: Message[],
  agentStatuses: Record<string, string>,
): string {
  const agentRoster = agents.map(a => ({
    name: a.name,
    duties: a.duties,
    status: agentStatuses[a.id] || 'idle',
    is_ceo: a.is_ceo,
  }));

  const maxContextTokens = 8000;
  const trimmedMessages = trimMessagesToFit(recentMessages, maxContextTokens);

  return JSON.stringify({
    session: {
      id: session.id,
      goal: session.goal,
      round: session.current_round,
      max_rounds: session.max_rounds,
      tokens_used: session.tokens_used,
      token_budget: session.token_budget,
    },
    available_agents: agentRoster,
    recent_pool_messages: trimmedMessages.map(m => ({
      id: m.id,
      from: m.from_agent,
      to: m.to_agent,
      type: m.type,
      status: m.status,
      content: m.content,
      at: m.created_at,
    })),
  });
}

export function buildCeoModerationUserMessage(messages: Message[]): string {
  return JSON.stringify({
    messages_to_moderate: messages.map(m => ({
      id: m.id,
      from: m.from_agent,
      to: m.to_agent,
      type: m.type,
      priority: m.priority,
      content: m.content,
    })),
  });
}

// ── Context Trimming ─────────────────────────────────────────

function trimMessagesToFit(messages: Message[], maxTokens: number): Message[] {
  let tokens = 0;
  const result: Message[] = [];

  // Work backwards: keep newest messages
  for (let i = messages.length - 1; i >= 0; i--) {
    const msgTokens = estimateTokens(JSON.stringify(messages[i]));
    if (tokens + msgTokens > maxTokens) break;
    tokens += msgTokens;
    result.unshift(messages[i]);
  }

  return result;
}

// ── Context Selection for Agent ───────────────────────────────

export function selectContextForAgent(
  allMessages: Message[],
  agentName: string,
): Message[] {
  // Include messages: addressed to this agent, from this agent, or to 'all'
  return allMessages.filter(
    m =>
      m.to_agent === agentName ||
      m.from_agent === agentName ||
      m.to_agent === 'all',
  );
}
