import fs from 'fs';
import path from 'path';
import { sessionQueries, agentQueries } from '../database/queries';
import { messagePool } from './message-pool';
import type {
  Session,
  CreateSessionInput,
  SessionStatus,
} from '../../shared/types';
import { config } from '../config';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('session-manager');

class SessionManager {
  create(input: CreateSessionInput): Session {
    // Validate CEO is in the agent list
    const ceo = agentQueries.getCeo();
    if (!ceo) throw new Error('No CEO agent found. Please configure a CEO agent first.');

    // Ensure CEO is always in the session
    const agentIds = Array.from(new Set([ceo.id, ...input.agent_ids]));

    const session = sessionQueries.create({
      ...input,
      agent_ids: agentIds,
    });

    // Create workspace directories
    this.createWorkspaces(session.id, agentIds);

    // Post initial system message
    messagePool.insertApproved({
      session_id: session.id,
      from_agent: 'system',
      to_agent: 'all',
      type: 'directive',
      priority: 10,
      content: `Session started. Goal: ${session.goal}`,
      parent_id: null,
      status: 'approved',
    });

    log.info({ sessionId: session.id, goal: session.goal }, 'Session created');
    return session;
  }

  private createWorkspaces(sessionId: string, agentIds: string[]): void {
    const root = path.resolve(process.cwd(), config.workspaces.root);

    for (const agentId of agentIds) {
      const dir = path.join(root, `session_${sessionId}`, `agent_${agentId}`);
      fs.mkdirSync(dir, { recursive: true });
    }

    const shared = path.join(root, `session_${sessionId}`, 'shared');
    fs.mkdirSync(shared, { recursive: true });
  }

  getById(id: string): Session | null {
    return sessionQueries.getById(id);
  }

  getAll(): Session[] {
    return sessionQueries.getAll();
  }

  updateStatus(id: string, status: SessionStatus, completionSummary?: string): void {
    sessionQueries.updateStatus(id, status, completionSummary);
    log.info({ sessionId: id, status }, 'Session status updated');
  }

  incrementRound(id: string): void {
    sessionQueries.incrementRound(id);
  }

  addTokens(id: string, tokens: number, costDelta = 0): void {
    sessionQueries.addTokens(id, tokens, costDelta);
  }

  delete(id: string): boolean {
    return sessionQueries.delete(id);
  }

  // Recover sessions stuck in 'running' state after a restart
  recoverSessions(): void {
    const runningSessions = sessionQueries.getRunning();
    for (const session of runningSessions) {
      if (session.status === 'running') {
        log.warn({ sessionId: session.id }, 'Recovering running session to paused state');
        sessionQueries.updateStatus(session.id, 'paused');
      }
    }
  }
}

export const sessionManager = new SessionManager();
