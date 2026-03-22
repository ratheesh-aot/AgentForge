import type { Message, MessageType } from '../../shared/types';
import { messagePool } from './message-pool';
import { config } from '../config';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('moderation');

export interface ModerationResult {
  autoApproved: Message[];
  needsReview: Message[];
}

export function autoModerate(messages: Message[]): ModerationResult {
  const autoApproveTypes = new Set(config.moderation.autoApproveTypes as MessageType[]);

  const autoApproved: Message[] = [];
  const needsReview: Message[] = [];

  for (const msg of messages) {
    if (autoApproveTypes.has(msg.type)) {
      autoApproved.push(msg);
    } else {
      needsReview.push(msg);
    }
  }

  return { autoApproved, needsReview };
}

export function applyAutoApprovals(sessionId: string): Message[] {
  const tempInbox = messagePool.getTempInbox(sessionId);
  const { autoApproved } = autoModerate(tempInbox);

  for (const msg of autoApproved) {
    messagePool.updateStatus(msg.id, 'auto_approved', 'system', 'Auto-approved by policy');
    log.debug({ msgId: msg.id, type: msg.type }, 'Auto-approved message');
  }

  return autoApproved;
}
