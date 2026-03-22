import path from 'path';
import type {
  Session,
  Agent,
  ProviderPreset,
  AgentStatus,
} from '../../shared/types';
import { AgentRunner } from './agent-runner';
import { CeoAgent } from './ceo-agent';
import { messagePool } from './message-pool';
import { applyAutoApprovals } from './moderation';
import { CircuitBreaker, AgentState } from './circuit-breaker';
import { sessionManager } from './session-manager';
import { agentQueries, presetQueries, logQueries } from '../database/queries';
import {
  buildAgentSystemPrompt,
  buildAgentUserMessage,
  selectContextForAgent,
} from './prompt-builder';
import { broadcaster } from '../infrastructure/broadcaster';
import { config } from '../config';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('orchestrator');

interface AgentRuntimeState {
  status: AgentStatus;
  tokenUsed: number;
  consecutiveFailures: number;
  disabled: boolean;
  invocationCount: number;
}

class Orchestrator {
  private sessions = new Map<
    string,
    {
      timer: NodeJS.Timeout | null;
      stopRequested: boolean;
      pauseRequested: boolean;
      agentStates: Map<string, AgentRuntimeState>;
      userMessageQueue: Array<{ content: string; toAgent: string; type: string }>;
    }
  >();

  private runner = new AgentRunner();
  private ceoAgent = new CeoAgent();
  private breaker = new CircuitBreaker();

  startSession(sessionId: string): void {
    if (this.sessions.has(sessionId)) {
      log.warn({ sessionId }, 'Session already running');
      return;
    }

    const session = sessionManager.getById(sessionId);
    if (!session) throw new Error(`Session ${sessionId} not found`);

    sessionManager.updateStatus(sessionId, 'running');
    broadcaster.broadcast('session:status', { sessionId, status: 'running' });

    const agentStates = new Map<string, AgentRuntimeState>();
    for (const agentId of session.agent_ids) {
      agentStates.set(agentId, {
        status: 'idle',
        tokenUsed: 0,
        consecutiveFailures: 0,
        disabled: false,
        invocationCount: 0,
      });
    }

    const state = {
      timer: null as NodeJS.Timeout | null,
      stopRequested: false,
      pauseRequested: false,
      agentStates,
      userMessageQueue: [] as Array<{ content: string; toAgent: string; type: string }>,
    };

    this.sessions.set(sessionId, state);
    log.info({ sessionId }, 'Orchestrator started');

    this.scheduleNextTick(sessionId);
  }

  stopSession(sessionId: string): void {
    const state = this.sessions.get(sessionId);
    if (state) {
      state.stopRequested = true;
    }
  }

  pauseSession(sessionId: string): void {
    const state = this.sessions.get(sessionId);
    if (state) {
      state.pauseRequested = true;
    }
  }

  resumeSession(sessionId: string): void {
    const state = this.sessions.get(sessionId);
    if (state) {
      state.pauseRequested = false;
      this.scheduleNextTick(sessionId);
      return;
    }
    // If not in memory (e.g. after restart), re-initialize
    this.startSession(sessionId);
  }

  killSession(sessionId: string): void {
    const state = this.sessions.get(sessionId);
    if (state) {
      if (state.timer) clearTimeout(state.timer);
      this.sessions.delete(sessionId);
    }
    sessionManager.updateStatus(sessionId, 'failed', 'Force killed');
    broadcaster.broadcast('session:status', { sessionId, status: 'failed' });
  }

  postUserMessage(
    sessionId: string,
    content: string,
    toAgent: string,
    type: string,
  ): void {
    const state = this.sessions.get(sessionId);
    if (state) {
      state.userMessageQueue.push({ content, toAgent, type });
    } else {
      // Session not running — insert directly as approved
      messagePool.insertApproved({
        session_id: sessionId,
        from_agent: 'user',
        to_agent: toAgent,
        type: 'user_command',
        priority: 10,
        content,
        parent_id: null,
      });
    }
  }

  isRunning(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  getAgentStatus(sessionId: string): Record<string, AgentStatus> {
    const state = this.sessions.get(sessionId);
    if (!state) return {};
    const result: Record<string, AgentStatus> = {};
    for (const [agentId, agentState] of state.agentStates) {
      result[agentId] = agentState.status;
    }
    return result;
  }

  private scheduleNextTick(sessionId: string): void {
    const state = this.sessions.get(sessionId);
    if (!state) return;

    state.timer = setTimeout(() => {
      void this.tick(sessionId);
    }, config.orchestrator.tickIntervalMs);
  }

  private async tick(sessionId: string): Promise<void> {
    const state = this.sessions.get(sessionId);
    if (!state) return;

    const session = sessionManager.getById(sessionId);
    if (!session) {
      this.sessions.delete(sessionId);
      return;
    }

    // Handle pause
    if (state.pauseRequested) {
      sessionManager.updateStatus(sessionId, 'paused');
      broadcaster.broadcast('session:status', { sessionId, status: 'paused' });
      if (state.timer) clearTimeout(state.timer);
      this.sessions.delete(sessionId);
      log.info({ sessionId }, 'Session paused');
      return;
    }

    // Handle stop
    if (state.stopRequested) {
      sessionManager.updateStatus(sessionId, 'completed', 'Stopped by user');
      broadcaster.broadcast('session:status', { sessionId, status: 'completed' });
      if (state.timer) clearTimeout(state.timer);
      this.sessions.delete(sessionId);
      log.info({ sessionId }, 'Session stopped');
      return;
    }

    const roundStart = Date.now();
    log.info({ sessionId, round: session.current_round }, 'Starting round');

    try {
      await this.executeRound(session, state);
    } catch (err) {
      log.error({ sessionId, err }, 'Round execution error');
    }

    // Check if still running
    const freshState = this.sessions.get(sessionId);
    if (freshState && !freshState.stopRequested && !freshState.pauseRequested) {
      const updatedSession = sessionManager.getById(sessionId);
      if (updatedSession?.status === 'running') {
        this.scheduleNextTick(sessionId);
      }
    }

    broadcaster.broadcast('session:round', {
      sessionId,
      round: session.current_round,
      durationMs: Date.now() - roundStart,
    });
  }

  private async executeRound(
    session: Session,
    state: {
      agentStates: Map<string, AgentRuntimeState>;
      userMessageQueue: Array<{ content: string; toAgent: string; type: string }>;
      stopRequested: boolean;
      pauseRequested: boolean;
    },
  ): Promise<void> {
    const { sessionId } = { sessionId: session.id };

    // ── Phase 1: Ingest user messages ──────────────────────────
    while (state.userMessageQueue.length > 0) {
      const userMsg = state.userMessageQueue.shift()!;

      // Check for system commands
      if (userMsg.content.startsWith('/')) {
        this.handleSystemCommand(session.id, userMsg.content, state);
        continue;
      }

      messagePool.insertApproved({
        session_id: session.id,
        from_agent: 'user',
        to_agent: userMsg.toAgent || 'ceo',
        type: 'user_command',
        priority: 10,
        content: userMsg.content,
        parent_id: null,
      });
    }

    // Auto-approve eligible temp inbox messages
    const autoApproved = applyAutoApprovals(session.id);
    for (const msg of autoApproved) {
      broadcaster.broadcast('pool:message', msg);
    }

    // ── Phase 2: CEO Planning ──────────────────────────────────
    const ceo = agentQueries.getCeo();
    if (!ceo || !ceo.is_active) {
      log.error('No active CEO agent found');
      return;
    }

    const ceoPreset = presetQueries.getById(ceo.provider_preset_id);
    if (!ceoPreset) {
      log.error('CEO preset not found');
      return;
    }

    const allAgents = agentQueries.getByIds(session.agent_ids);
    const nonCeoAgents = allAgents.filter(a => !a.is_ceo && a.is_active);

    const agentStatuses: Record<string, string> = {};
    for (const agent of allAgents) {
      const agentState = state.agentStates.get(agent.id);
      agentStatuses[agent.id] = agentState?.status || 'idle';
    }

    const recentMessages = messagePool.getApproved(session.id, 50);
    const ceoResult = await this.ceoAgent.plan(
      ceo,
      ceoPreset,
      session,
      allAgents,
      recentMessages,
      agentStatuses,
    );

    // Log CEO invocation
    logQueries.insert({
      session_id: session.id,
      agent_id: ceo.id,
      agent_name: ceo.name,
      round: session.current_round,
      prompt_tokens: ceoResult.usage.promptTokens,
      completion_tokens: ceoResult.usage.completionTokens,
      total_tokens: ceoResult.usage.totalTokens,
      duration_ms: ceoResult.durationMs,
      exit_code: 0,
      raw_output: ceoResult.raw,
      error: null,
    });

    sessionManager.addTokens(
      session.id,
      ceoResult.usage.totalTokens,
      this.estimateCost(ceoResult.usage, ceoPreset),
    );

    // Insert CEO's pool messages
    for (const ceoMsg of ceoResult.response.pool_messages) {
      const msg = messagePool.insertApproved({
        session_id: session.id,
        from_agent: 'ceo',
        to_agent: ceoMsg.to,
        type: ceoMsg.type as never,
        priority: 8,
        content: ceoMsg.content,
        parent_id: null,
      });
      broadcaster.broadcast('pool:message', msg);
    }

    // Check if CEO declares session complete
    if (ceoResult.response.session_status === 'completed') {
      sessionManager.updateStatus(
        session.id,
        'completed',
        ceoResult.response.completion_summary,
      );
      broadcaster.broadcast('session:status', {
        sessionId: session.id,
        status: 'completed',
        summary: ceoResult.response.completion_summary,
      });
      this.sessions.delete(session.id);
      log.info({ sessionId: session.id }, 'Session completed by CEO');
      return;
    }

    if (ceoResult.response.session_status === 'failed') {
      sessionManager.updateStatus(session.id, 'failed', ceoResult.response.completion_summary);
      broadcaster.broadcast('session:status', { sessionId: session.id, status: 'failed' });
      this.sessions.delete(session.id);
      return;
    }

    // ── Phase 3: Agent Execution ───────────────────────────────
    const dispatch = ceoResult.response.dispatch || [];
    const maxConcurrent = config.orchestrator.maxConcurrentAgents;

    // Build batches for concurrency control
    const batches: typeof dispatch[] = [];
    for (let i = 0; i < dispatch.length; i += maxConcurrent) {
      batches.push(dispatch.slice(i, i + maxConcurrent));
    }

    for (const batch of batches) {
      const agentPromises = batch.map(async (dispatchItem) => {
        const agent = nonCeoAgents.find(
          a => a.name.toLowerCase() === dispatchItem.agent.toLowerCase(),
        );

        if (!agent) {
          log.warn({ agentName: dispatchItem.agent }, 'Dispatched agent not found');
          return;
        }

        const agentState = state.agentStates.get(agent.id);
        if (!agentState || agentState.disabled) {
          log.warn({ agentName: agent.name }, 'Agent is disabled, skipping dispatch');
          return;
        }

        agentState.status = 'running';
        broadcaster.broadcast('agent:status', {
          agentId: agent.id,
          agentName: agent.name,
          status: 'running',
          round: session.current_round,
        });

        const preset = presetQueries.getById(agent.provider_preset_id);
        if (!preset) {
          log.error({ agentId: agent.id }, 'Preset not found for agent');
          agentState.status = 'failed';
          agentState.consecutiveFailures++;
          return;
        }

        // Set up working directory
        const workDir = path.resolve(
          process.cwd(),
          config.workspaces.root,
          `session_${session.id}`,
          `agent_${agent.id}`,
        );

        const agentWithWorkDir: Agent = { ...agent, working_dir: workDir };

        const systemPrompt = buildAgentSystemPrompt(agentWithWorkDir, preset.is_local);
        const contextMessages = messagePool.buildContextForAgent(
          session.id,
          agent.name,
          Math.floor(preset.estimated_context_window * 0.5),
        );

        const freshSession = sessionManager.getById(session.id)!;
        const userMessage = buildAgentUserMessage(
          dispatchItem.task,
          contextMessages,
          freshSession,
          preset,
        );

        let result;
        try {
          result = await this.runner.invokeWithRetry(
            agentWithWorkDir,
            preset,
            systemPrompt,
            userMessage,
          );
        } catch (err) {
          log.error({ agent: agent.name, err }, 'Agent invocation threw');
          agentState.status = 'failed';
          agentState.consecutiveFailures++;
          return;
        }

        // Log invocation
        logQueries.insert({
          session_id: session.id,
          agent_id: agent.id,
          agent_name: agent.name,
          round: session.current_round,
          prompt_tokens: result.usage.promptTokens,
          completion_tokens: result.usage.completionTokens,
          total_tokens: result.usage.totalTokens,
          duration_ms: result.durationMs,
          exit_code: result.exitCode,
          raw_output: result.raw.slice(0, 10000),
          error: result.exitCode !== 0 ? result.stderr.slice(0, 1000) : null,
        });

        sessionManager.addTokens(
          session.id,
          result.usage.totalTokens,
          this.estimateCost(result.usage, preset),
        );
        agentState.tokenUsed += result.usage.totalTokens;
        agentState.invocationCount++;

        if (result.parsed === null || result.exitCode !== 0) {
          agentState.consecutiveFailures++;
          agentState.status = 'failed';
          broadcaster.broadcast('agent:status', {
            agentId: agent.id,
            agentName: agent.name,
            status: 'failed',
            round: session.current_round,
          });

          // Post failure message to pool
          messagePool.insert({
            session_id: session.id,
            from_agent: agent.name,
            to_agent: 'ceo',
            type: 'status',
            priority: 8,
            content: `Agent invocation failed. Exit code: ${result.exitCode}. Error: ${result.stderr.slice(0, 200)}`,
            parent_id: null,
          });
          return;
        }

        agentState.consecutiveFailures = 0;
        agentState.status =
          result.parsed.status === 'blocked'
            ? 'blocked'
            : result.parsed.status === 'done'
            ? 'idle'
            : 'running';

        broadcaster.broadcast('agent:status', {
          agentId: agent.id,
          agentName: agent.name,
          status: agentState.status,
          round: session.current_round,
        });

        // Insert agent messages into temp inbox
        for (const agentMsg of result.parsed.messages) {
          const msg = messagePool.insert({
            session_id: session.id,
            from_agent: agent.name,
            to_agent: agentMsg.to,
            type: agentMsg.type,
            priority: agentMsg.priority || 5,
            content: agentMsg.content,
            parent_id: agentMsg.parent_id || null,
          });
          log.debug({ msgId: msg.id, from: agent.name, to: agentMsg.to }, 'Message queued for moderation');
        }
      });

      await Promise.allSettled(agentPromises);
    }

    // ── Phase 4: CEO Moderation ────────────────────────────────
    const autoApproved2 = applyAutoApprovals(session.id);
    for (const msg of autoApproved2) {
      broadcaster.broadcast('pool:message', msg);
    }

    const tempInbox = messagePool.getTempInbox(session.id);
    if (tempInbox.length > 0) {
      const moderationResult = await this.ceoAgent.moderate(ceo, ceoPreset, tempInbox);

      logQueries.insert({
        session_id: session.id,
        agent_id: ceo.id,
        agent_name: `${ceo.name} (moderation)`,
        round: session.current_round,
        prompt_tokens: moderationResult.usage.promptTokens,
        completion_tokens: moderationResult.usage.completionTokens,
        total_tokens: moderationResult.usage.totalTokens,
        duration_ms: moderationResult.durationMs,
        exit_code: 0,
        raw_output: moderationResult.raw,
        error: null,
      });

      sessionManager.addTokens(
        session.id,
        moderationResult.usage.totalTokens,
        this.estimateCost(moderationResult.usage, ceoPreset),
      );

      // Apply moderation decisions
      const decidedIds = new Set(
        moderationResult.response.moderation.map(d => d.message_id),
      );

      for (const decision of moderationResult.response.moderation) {
        broadcaster.broadcast('pool:moderation', decision);

        if (decision.decision === 'approve') {
          messagePool.updateStatus(decision.message_id, 'approved', 'ceo');
          const msg = messagePool.getBySession(session.id, { limit: 1 })[0];
          if (msg) broadcaster.broadcast('pool:message', msg);
        } else if (decision.decision === 'reject') {
          messagePool.updateStatus(
            decision.message_id,
            'rejected',
            'ceo',
            decision.reason,
          );
        } else if (decision.decision === 'redirect') {
          if (decision.redirect_to) {
            messagePool.updateToAgent(decision.message_id, decision.redirect_to);
          }
          messagePool.updateStatus(decision.message_id, 'approved', 'ceo', decision.reason);
        }
      }

      // Auto-approve anything the CEO didn't decide on
      for (const msg of tempInbox) {
        if (!decidedIds.has(msg.id)) {
          messagePool.updateStatus(msg.id, 'approved', 'system', 'Auto-approved (CEO did not decide)');
          broadcaster.broadcast('pool:message', msg);
        }
      }
    }

    // ── Phase 5: Bookkeeping ──────────────────────────────────
    sessionManager.incrementRound(session.id);

    // Circuit breaker check
    const updatedSession = sessionManager.getById(session.id)!;
    const agentStateMap = new Map<string, AgentState>();
    for (const [agentId, agentState] of state.agentStates) {
      agentStateMap.set(agentId, {
        tokenUsed: agentState.tokenUsed,
        consecutiveFailures: agentState.consecutiveFailures,
        disabled: agentState.disabled,
      });
    }

    const poolCount = messagePool.countBySession(session.id);
    const breakerResult = this.breaker.check(updatedSession, agentStateMap, poolCount);

    if (breakerResult.tripped) {
      if (breakerResult.action === 'stop_session') {
        sessionManager.updateStatus(session.id, 'failed', breakerResult.reason);
        broadcaster.broadcast('session:status', {
          sessionId: session.id,
          status: 'failed',
          reason: breakerResult.reason,
        });
        this.sessions.delete(session.id);
        log.warn({ sessionId: session.id, reason: breakerResult.reason }, 'Circuit breaker tripped');
      } else if (breakerResult.action === 'disable_agent' && breakerResult.agentId) {
        const agentState = state.agentStates.get(breakerResult.agentId);
        if (agentState) {
          agentState.disabled = true;
          agentState.status = 'disabled';
          broadcaster.broadcast('agent:status', {
            agentId: breakerResult.agentId,
            agentName: breakerResult.agentId,
            status: 'disabled' as AgentStatus,
            round: updatedSession.current_round,
          });

          // Notify CEO
          messagePool.insertApproved({
            session_id: session.id,
            from_agent: 'system',
            to_agent: 'ceo',
            type: 'status',
            priority: 9,
            content: `Agent disabled: ${breakerResult.reason}`,
            parent_id: null,
          });
        }
      }
    }

    // Broadcast stats
    broadcaster.broadcast('session:stats', {
      sessionId: session.id,
      tokens: updatedSession.tokens_used,
      cost: updatedSession.cost_estimate,
      round: updatedSession.current_round,
    });
  }

  private handleSystemCommand(
    sessionId: string,
    command: string,
    state: { stopRequested: boolean; pauseRequested: boolean; [key: string]: unknown },
  ): void {
    const parts = command.split(' ');
    const cmd = parts[0].toLowerCase();

    switch (cmd) {
      case '/stop':
        state.stopRequested = true;
        broadcaster.broadcast('session:status', { sessionId, status: 'stopping' });
        break;
      case '/pause':
        state.pauseRequested = true;
        break;
      case '/kill':
        this.killSession(sessionId);
        break;
      case '/resume':
        state.pauseRequested = false;
        break;
      default:
        // Unknown command — pass through as info message
        messagePool.insertApproved({
          session_id: sessionId,
          from_agent: 'user',
          to_agent: 'ceo',
          type: 'user_command',
          priority: 9,
          content: command,
          parent_id: null,
        });
    }
  }

  private estimateCost(
    usage: { promptTokens: number; completionTokens: number },
    preset: ProviderPreset,
  ): number {
    return (
      (usage.promptTokens / 1000) * preset.cost_input_per_1k +
      (usage.completionTokens / 1000) * preset.cost_output_per_1k
    );
  }

  // Clean shutdown — kill all running sessions
  shutdownAll(): void {
    for (const [sessionId, state] of this.sessions) {
      if (state.timer) clearTimeout(state.timer);
      sessionManager.updateStatus(sessionId, 'paused');
    }
    this.sessions.clear();
    log.info('All sessions shut down');
  }
}

export const orchestrator = new Orchestrator();
