import type { AgentResponse, CeoPlanResponse, CeoModerationResponse } from '../../shared/types';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('response-parser');

// ── Claude CLI JSON output wrapper ────────────────────────────
interface CliJsonOutput {
  type?: string;
  subtype?: string;
  result?: string;
  is_error?: boolean;
  cost_usd?: number;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

function extractText(raw: string): string {
  // Try to parse the Claude CLI --output-format json wrapper
  try {
    const outer = JSON.parse(raw) as CliJsonOutput;
    if (outer.result) return outer.result;
  } catch {
    // not a JSON wrapper, use raw text
  }
  return raw;
}

function extractUsage(raw: string): { promptTokens: number; completionTokens: number } {
  try {
    const outer = JSON.parse(raw) as CliJsonOutput;
    return {
      promptTokens: outer.usage?.input_tokens || 0,
      completionTokens: outer.usage?.output_tokens || 0,
    };
  } catch {
    return { promptTokens: 0, completionTokens: 0 };
  }
}

// ── Level 1-5 JSON extraction ─────────────────────────────────

function level1(text: string): unknown | null {
  try {
    return JSON.parse(text.trim());
  } catch {
    return null;
  }
}

function level2(text: string): unknown | null {
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      return null;
    }
  }
  return null;
}

function level3(text: string): unknown | null {
  // Find first complete JSON object
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function level4Fallback(text: string): AgentResponse {
  return {
    thinking: text,
    messages: [
      {
        to: 'ceo',
        type: 'result',
        priority: 5,
        content: text.slice(0, 2000),
      },
    ],
    files_created: [],
    status: 'done',
  };
}

// ── Validation ────────────────────────────────────────────────

function isValidAgentResponse(obj: unknown): obj is AgentResponse {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  return (
    typeof r.thinking === 'string' &&
    Array.isArray(r.messages) &&
    typeof r.status === 'string'
  );
}

function isValidCeoPlanResponse(obj: unknown): obj is CeoPlanResponse {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  return (
    Array.isArray(r.dispatch) &&
    typeof r.session_status === 'string'
  );
}

function isValidCeoModerationResponse(obj: unknown): obj is CeoModerationResponse {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  return Array.isArray(r.moderation);
}

// ── Public API ────────────────────────────────────────────────

export interface ParseResult<T> {
  parsed: T | null;
  usage: { promptTokens: number; completionTokens: number };
  level: number;
}

export function parseAgentResponse(
  raw: string,
  isLocal = false,
): ParseResult<AgentResponse> {
  const usage = extractUsage(raw);
  const text = extractText(raw);

  const candidates = [level1(text), level2(text), level3(text)];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c !== null && isValidAgentResponse(c)) {
      log.debug({ level: i + 1 }, 'Parsed agent response');
      return { parsed: c, usage, level: i + 1 };
    }
  }

  if (isLocal) {
    log.warn('Using level-4 fallback for local model');
    return { parsed: level4Fallback(text), usage, level: 4 };
  }

  log.warn('Failed to parse agent response');
  return { parsed: null, usage, level: 5 };
}

export function parseCeoPlanResponse(raw: string): ParseResult<CeoPlanResponse> {
  const usage = extractUsage(raw);
  const text = extractText(raw);

  const candidates = [level1(text), level2(text), level3(text)];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c !== null && isValidCeoPlanResponse(c)) {
      return { parsed: c, usage, level: i + 1 };
    }
  }

  // Fallback: return a minimal valid response to keep things running
  log.warn('CEO plan parse failed — using empty dispatch fallback');
  return {
    parsed: {
      thinking: text,
      plan: 'Parse failed',
      dispatch: [],
      pool_messages: [],
      session_status: 'running',
    },
    usage,
    level: 4,
  };
}

export function parseCeoModerationResponse(raw: string): ParseResult<CeoModerationResponse> {
  const usage = extractUsage(raw);
  const text = extractText(raw);

  const candidates = [level1(text), level2(text), level3(text)];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c !== null && isValidCeoModerationResponse(c)) {
      return { parsed: c, usage, level: i + 1 };
    }
  }

  log.warn('CEO moderation parse failed — approving all');
  return {
    parsed: { moderation: [] },
    usage,
    level: 4,
  };
}
