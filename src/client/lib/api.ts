import type {
  Agent,
  ProviderPreset,
  Session,
  Message,
  CreateAgentInput,
  CreatePresetInput,
  CreateSessionInput,
  HealthResult,
} from '@shared/types';

const BASE = '/api';

async function request<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json.data ?? json;
}

// ── Agents ───────────────────────────────────────────────────

export const agentsApi = {
  getAll: () => request<Agent[]>('/agents'),
  getById: (id: string) => request<Agent>(`/agents/${id}`),
  getCeo: () => request<Agent>('/agents/ceo'),
  create: (input: CreateAgentInput) =>
    request<Agent>('/agents', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: Partial<CreateAgentInput>) =>
    request<Agent>(`/agents/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  updateCeo: (input: Partial<CreateAgentInput>) =>
    request<Agent>('/agents/ceo', { method: 'PUT', body: JSON.stringify(input) }),
  delete: (id: string) =>
    request<{ message: string }>(`/agents/${id}`, { method: 'DELETE' }),
};

// ── Presets ──────────────────────────────────────────────────

export const presetsApi = {
  getAll: () => request<ProviderPreset[]>('/presets'),
  getById: (id: string) => request<ProviderPreset>(`/presets/${id}`),
  create: (input: CreatePresetInput) =>
    request<ProviderPreset>('/presets', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: Partial<CreatePresetInput>) =>
    request<ProviderPreset>(`/presets/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  delete: (id: string) =>
    request<{ message: string }>(`/presets/${id}`, { method: 'DELETE' }),
  test: (id: string) => request<HealthResult>(`/presets/${id}/test`, { method: 'POST' }),
};

// ── Sessions ─────────────────────────────────────────────────

export const sessionsApi = {
  getAll: () => request<Session[]>('/sessions'),
  getById: (id: string) => request<Session>(`/sessions/${id}`),
  create: (input: CreateSessionInput) =>
    request<Session>('/sessions', { method: 'POST', body: JSON.stringify(input) }),
  delete: (id: string) =>
    request<{ message: string }>(`/sessions/${id}`, { method: 'DELETE' }),
  start: (id: string) =>
    request<{ message: string; data: Session }>(`/sessions/${id}/start`, { method: 'POST' }),
  pause: (id: string) =>
    request<{ message: string }>(`/sessions/${id}/pause`, { method: 'POST' }),
  resume: (id: string) =>
    request<{ message: string }>(`/sessions/${id}/resume`, { method: 'POST' }),
  stop: (id: string) =>
    request<{ message: string }>(`/sessions/${id}/stop`, { method: 'POST' }),
  kill: (id: string) =>
    request<{ message: string }>(`/sessions/${id}/kill`, { method: 'POST' }),
  getMessages: (
    id: string,
    filters?: Record<string, string | number | undefined>,
  ) => {
    const params = new URLSearchParams();
    if (filters) {
      for (const [k, v] of Object.entries(filters)) {
        if (v !== undefined) params.set(k, String(v));
      }
    }
    const qs = params.toString();
    return request<Message[]>(`/sessions/${id}/messages${qs ? `?${qs}` : ''}`);
  },
  postMessage: (
    id: string,
    content: string,
    toAgent = 'ceo',
    type = 'user_command',
  ) =>
    request<{ message: string }>(`/sessions/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, to_agent: toAgent, type }),
    }),
  getStats: (id: string) => request<unknown>(`/sessions/${id}/stats`),
};

// ── Health ────────────────────────────────────────────────────

export const healthApi = {
  check: () =>
    request<{ status: string; timestamp: string; wsClients: number }>('/health'),
  providers: () => request<HealthResult[]>('/health/providers'),
};
