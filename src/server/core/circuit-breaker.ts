import type { Session } from '../../shared/types';
import { config } from '../config';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('circuit-breaker');

export interface AgentState {
  tokenUsed: number;
  consecutiveFailures: number;
  disabled: boolean;
}

export interface BreakerResult {
  tripped: boolean;
  reason?: string;
  action: 'stop_session' | 'disable_agent' | 'none';
  agentId?: string;
}

export class CircuitBreaker {
  check(
    session: Session,
    agentStates: Map<string, AgentState>,
    poolMessageCount: number,
  ): BreakerResult {
    const safety = config.safety;

    // Round limit
    if (session.current_round >= session.max_rounds) {
      log.warn({ sessionId: session.id, round: session.current_round }, 'Max rounds reached');
      return {
        tripped: true,
        reason: `Maximum rounds limit reached (${session.max_rounds})`,
        action: 'stop_session',
      };
    }

    // Session token budget
    if (session.tokens_used >= session.token_budget) {
      log.warn({ sessionId: session.id, tokens: session.tokens_used }, 'Token budget exhausted');
      return {
        tripped: true,
        reason: `Session token budget exhausted (${session.tokens_used}/${session.token_budget})`,
        action: 'stop_session',
      };
    }

    // Pool message limit
    if (poolMessageCount >= safety.maxPoolMessages) {
      log.warn({ count: poolMessageCount }, 'Pool message limit reached');
      return {
        tripped: true,
        reason: `Message pool limit reached (${poolMessageCount}/${safety.maxPoolMessages})`,
        action: 'stop_session',
      };
    }

    // Per-agent checks
    for (const [agentId, state] of agentStates) {
      if (state.disabled) continue;

      if (state.tokenUsed >= safety.agentTokenBudget) {
        log.warn({ agentId, tokens: state.tokenUsed }, 'Agent token budget exceeded');
        return {
          tripped: true,
          reason: `Agent ${agentId} token budget exceeded`,
          action: 'disable_agent',
          agentId,
        };
      }

      if (state.consecutiveFailures >= safety.maxConsecutiveFailures) {
        log.warn({ agentId, failures: state.consecutiveFailures }, 'Agent consecutive failures limit reached');
        return {
          tripped: true,
          reason: `Agent ${agentId} has ${state.consecutiveFailures} consecutive failures`,
          action: 'disable_agent',
          agentId,
        };
      }
    }

    return { tripped: false, action: 'none' };
  }
}
