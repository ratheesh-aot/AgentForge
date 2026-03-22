import { useState, useEffect, useCallback, useRef } from 'react';
import { sessionsApi } from '../lib/api';
import type { Message } from '@shared/types';
import { useWebSocket } from './useWebSocket';

export function usePool(sessionId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const { subscribe } = useWebSocket();
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;

  const fetchMessages = useCallback(async () => {
    if (!sessionId) return;
    try {
      setLoading(true);
      const data = await sessionsApi.getMessages(sessionId);
      setMessages(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    setMessages([]);
    fetchMessages();
  }, [fetchMessages]);

  // Receive new messages via WebSocket
  useEffect(() => {
    return subscribe<Message>('pool:message', (msg) => {
      if (msg.session_id === sessionIdRef.current) {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === msg.id);
          if (exists) {
            return prev.map((m) => (m.id === msg.id ? msg : m));
          }
          return [...prev, msg];
        });
      }
    });
  }, [subscribe]);

  // Handle moderation updates
  useEffect(() => {
    return subscribe<{ message_id: string; decision: string; reason?: string }>(
      'pool:moderation',
      (payload) => {
        if (payload.decision === 'reject') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === payload.message_id
                ? { ...m, status: 'rejected' as const, moderation_reason: payload.reason || null }
                : m,
            ),
          );
        }
      },
    );
  }, [subscribe]);

  return { messages, loading, refetch: fetchMessages };
}
