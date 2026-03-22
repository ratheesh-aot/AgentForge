import type {
  Agent,
  ProviderPreset,
  Message,
  Session,
  CeoPlanResponse,
  CeoModerationResponse,
} from '../../shared/types';
import { AgentRunner } from './agent-runner';
import {
  buildCeoPlanSystemPrompt,
  buildCeoModerationSystemPrompt,
  buildCeoPlanUserMessage,
  buildCeoModerationUserMessage,
} from './prompt-builder';
import {
  parseCeoPlanResponse,
  parseCeoModerationResponse,
} from './response-parser';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('ceo-agent');

export class CeoAgent {
  private runner = new AgentRunner();

  async plan(
    ceo: Agent,
    preset: ProviderPreset,
    session: Session,
    agents: Agent[],
    recentMessages: Message[],
    agentStatuses: Record<string, string>,
  ): Promise<{
    response: CeoPlanResponse;
    usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    durationMs: number;
    raw: string;
  }> {
    const systemPrompt = buildCeoPlanSystemPrompt();
    const userMessage = buildCeoPlanUserMessage(
      session,
      agents,
      recentMessages,
      agentStatuses,
    );

    log.info({ sessionId: session.id, round: session.current_round }, 'CEO planning');
    const result = await this.runner.invoke(ceo, preset, systemPrompt, userMessage);

    const { parsed, usage } = parseCeoPlanResponse(result.raw);
    const response = parsed || {
      thinking: 'Parse failed',
      plan: 'Could not parse CEO response',
      dispatch: [],
      pool_messages: [],
      session_status: 'running' as const,
    };

    const totalTokens = (result.usage.promptTokens || 0) + (result.usage.completionTokens || 0);

    return {
      response,
      usage: { ...result.usage, totalTokens },
      durationMs: result.durationMs,
      raw: result.raw,
    };
  }

  async moderate(
    ceo: Agent,
    preset: ProviderPreset,
    messages: Message[],
  ): Promise<{
    response: CeoModerationResponse;
    usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    durationMs: number;
    raw: string;
  }> {
    if (messages.length === 0) {
      return {
        response: { moderation: [] },
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        durationMs: 0,
        raw: '',
      };
    }

    const systemPrompt = buildCeoModerationSystemPrompt();
    const userMessage = buildCeoModerationUserMessage(messages);

    log.info({ count: messages.length }, 'CEO moderating messages');
    const result = await this.runner.invoke(ceo, preset, systemPrompt, userMessage);

    const { parsed, usage } = parseCeoModerationResponse(result.raw);
    const response = parsed || { moderation: [] };
    const totalTokens = (result.usage.promptTokens || 0) + (result.usage.completionTokens || 0);

    return {
      response,
      usage: { ...result.usage, totalTokens },
      durationMs: result.durationMs,
      raw: result.raw,
    };
  }
}
