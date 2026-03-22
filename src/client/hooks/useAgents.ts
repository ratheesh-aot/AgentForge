import { useState, useEffect, useCallback } from 'react';
import { agentsApi } from '../lib/api';
import type { Agent, AgentStatusPayload } from '@shared/types';
import { useWebSocket } from './useWebSocket';

export function useAgents() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { subscribe } = useWebSocket();

  const fetchAgents = useCallback(async () => {
    try {
      setLoading(true);
      const data = await agentsApi.getAll();
      setAgents(data);
      setError(null);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
  }, [fetchAgents]);

  // Update agent status from WebSocket
  useEffect(() => {
    return subscribe<AgentStatusPayload>('agent:status', (payload) => {
      setAgents((prev) =>
        prev.map((a) =>
          a.id === payload.agentId ? { ...a, status: payload.status } : a,
        ),
      );
    });
  }, [subscribe]);

  const createAgent = useCallback(
    async (input: Parameters<typeof agentsApi.create>[0]) => {
      const agent = await agentsApi.create(input);
      await fetchAgents();
      return agent;
    },
    [fetchAgents],
  );

  const updateAgent = useCallback(
    async (id: string, input: Parameters<typeof agentsApi.update>[1]) => {
      const agent = await agentsApi.update(id, input);
      await fetchAgents();
      return agent;
    },
    [fetchAgents],
  );

  const deleteAgent = useCallback(
    async (id: string) => {
      await agentsApi.delete(id);
      await fetchAgents();
    },
    [fetchAgents],
  );

  return {
    agents,
    loading,
    error,
    refetch: fetchAgents,
    createAgent,
    updateAgent,
    deleteAgent,
  };
}
