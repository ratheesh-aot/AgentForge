import { v4 as uuidv4 } from 'uuid';
import { messageQueries } from '../database/queries';
import type {
  Message,
  MessageStatus,
  NewMessage,
} from '../../shared/types';
import { estimateTokens, selectContextForAgent } from './prompt-builder';

export class MessagePool {
  insert(msg: Omit<NewMessage, 'id'>): Message {
    const id = `msg-${uuidv4()}`;
    return messageQueries.insert({ ...msg, id });
  }

  insertApproved(msg: Omit<NewMessage, 'id'> & { status?: MessageStatus }): Message {
    const id = `msg-${uuidv4()}`;
    return messageQueries.insertApproved({ ...msg, id });
  }

  updateStatus(
    id: string,
    status: MessageStatus,
    moderatedBy?: string,
    reason?: string,
  ): void {
    messageQueries.updateStatus(id, status, moderatedBy, reason);
  }

  updateToAgent(id: string, toAgent: string): void {
    messageQueries.updateToAgent(id, toAgent);
  }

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
    return messageQueries.getBySession(sessionId, filters);
  }

  getTempInbox(sessionId: string): Message[] {
    return messageQueries.getTempInbox(sessionId);
  }

  getApproved(sessionId: string, limit = 200): Message[] {
    return messageQueries.getApproved(sessionId, limit);
  }

  getThread(parentId: string): Message[] {
    return messageQueries.getThread(parentId);
  }

  countBySession(sessionId: string): number {
    return messageQueries.countBySession(sessionId);
  }

  buildContextForAgent(
    sessionId: string,
    agentName: string,
    maxTokens: number,
  ): Message[] {
    const allApproved = this.getApproved(sessionId, 500);
    const relevant = selectContextForAgent(allApproved, agentName);

    // Trim from oldest to fit maxTokens
    let tokens = 0;
    const result: Message[] = [];
    for (let i = relevant.length - 1; i >= 0; i--) {
      const t = estimateTokens(JSON.stringify(relevant[i]));
      if (tokens + t > maxTokens) break;
      tokens += t;
      result.unshift(relevant[i]);
    }
    return result;
  }
}

export const messagePool = new MessagePool();
