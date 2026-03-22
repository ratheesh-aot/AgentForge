import { useState, useEffect, useCallback } from 'react';
import { sessionsApi } from '../lib/api';
import type { Session, SessionStatsPayload } from '@shared/types';
import { useWebSocket } from './useWebSocket';

export function useSessions() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const { subscribe } = useWebSocket();

  const fetchSessions = useCallback(async () => {
    try {
      setLoading(true);
      const data = await sessionsApi.getAll();
      setSessions(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Update session status from WebSocket
  useEffect(() => {
    return subscribe<{ sessionId: string; status: string }>('session:status', (payload) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === payload.sessionId
            ? { ...s, status: payload.status as Session['status'] }
            : s,
        ),
      );
    });
  }, [subscribe]);

  // Update stats
  useEffect(() => {
    return subscribe<SessionStatsPayload>('session:stats', (payload) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === payload.sessionId
            ? { ...s, tokens_used: payload.tokens, cost_estimate: payload.cost, current_round: payload.round }
            : s,
        ),
      );
    });
  }, [subscribe]);

  return { sessions, loading, refetch: fetchSessions };
}

export function useSession(sessionId: string | null) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
  const { subscribe } = useWebSocket();

  const fetchSession = useCallback(async () => {
    if (!sessionId) return;
    try {
      setLoading(true);
      const data = await sessionsApi.getById(sessionId);
      setSession(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    return subscribe<{ sessionId: string; status: string }>('session:status', (payload) => {
      if (payload.sessionId === sessionId) {
        setSession((prev) =>
          prev ? { ...prev, status: payload.status as Session['status'] } : prev,
        );
      }
    });
  }, [subscribe, sessionId]);

  useEffect(() => {
    return subscribe<SessionStatsPayload>('session:stats', (payload) => {
      if (payload.sessionId === sessionId) {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                tokens_used: payload.tokens,
                cost_estimate: payload.cost,
                current_round: payload.round,
              }
            : prev,
        );
      }
    });
  }, [subscribe, sessionId]);

  const start = useCallback(async () => {
    if (!sessionId) return;
    await sessionsApi.start(sessionId);
    await fetchSession();
  }, [sessionId, fetchSession]);

  const pause = useCallback(async () => {
    if (!sessionId) return;
    await sessionsApi.pause(sessionId);
    await fetchSession();
  }, [sessionId, fetchSession]);

  const resume = useCallback(async () => {
    if (!sessionId) return;
    await sessionsApi.resume(sessionId);
    await fetchSession();
  }, [sessionId, fetchSession]);

  const stop = useCallback(async () => {
    if (!sessionId) return;
    await sessionsApi.stop(sessionId);
    await fetchSession();
  }, [sessionId, fetchSession]);

  const kill = useCallback(async () => {
    if (!sessionId) return;
    await sessionsApi.kill(sessionId);
    await fetchSession();
  }, [sessionId, fetchSession]);

  const postMessage = useCallback(
    async (content: string, toAgent?: string) => {
      if (!sessionId) return;
      await sessionsApi.postMessage(sessionId, content, toAgent || 'ceo');
    },
    [sessionId],
  );

  return { session, loading, refetch: fetchSession, start, pause, resume, stop, kill, postMessage };
}
