import React, { useState, useEffect } from 'react';
import type { Session, Agent, CreateSessionInput } from '@shared/types';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { agentsApi, sessionsApi } from '../../lib/api';

interface SessionControlsProps {
  session: Session | null;
  onSessionCreated: (session: Session) => void;
  onStart: () => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onStop: () => Promise<void>;
  onKill: () => Promise<void>;
}

export function SessionControls({
  session,
  onSessionCreated,
  onStart,
  onPause,
  onResume,
  onStop,
  onKill,
}: SessionControlsProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [form, setForm] = useState<CreateSessionInput>({
    goal: '',
    agent_ids: [],
    max_rounds: 50,
    token_budget: 500000,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    if (showCreate) {
      agentsApi.getAll().then(data => {
        setAgents(data);
        // Pre-select all active non-CEO agents
        const active = data.filter(a => a.is_active && !a.is_ceo).map(a => a.id);
        setForm(f => ({ ...f, agent_ids: active }));
      }).catch(() => {});
    }
  }, [showCreate]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.goal.trim()) { setError('Goal is required'); return; }
    if (form.agent_ids.length === 0) { setError('Select at least one agent'); return; }
    setLoading(true);
    setError(null);
    try {
      const session = await sessionsApi.create(form);
      onSessionCreated(session);
      setShowCreate(false);
      setForm({ goal: '', agent_ids: [], max_rounds: 50, token_budget: 500000 });
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const action = async (label: string, fn: () => Promise<void>) => {
    setActionLoading(label);
    try { await fn(); } finally { setActionLoading(null); }
  };

  const nonCeoAgents = agents.filter(a => !a.is_ceo && a.is_active);

  return (
    <div className="flex flex-col gap-2 p-3 border-b border-gray-800">
      {!session && (
        <Button variant="primary" onClick={() => setShowCreate(true)} className="w-full justify-center">
          + New Session
        </Button>
      )}

      {session && (
        <div className="flex gap-1.5 flex-wrap">
          {session.status === 'created' && (
            <Button
              variant="success"
              size="sm"
              loading={actionLoading === 'start'}
              onClick={() => action('start', onStart)}
            >
              ▶ Start
            </Button>
          )}
          {session.status === 'running' && (
            <>
              <Button
                variant="secondary"
                size="sm"
                loading={actionLoading === 'pause'}
                onClick={() => action('pause', onPause)}
              >
                ⏸ Pause
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={actionLoading === 'stop'}
                onClick={() => action('stop', onStop)}
              >
                ⏹ Stop
              </Button>
            </>
          )}
          {session.status === 'paused' && (
            <>
              <Button
                variant="success"
                size="sm"
                loading={actionLoading === 'resume'}
                onClick={() => action('resume', onResume)}
              >
                ▶ Resume
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={actionLoading === 'stop'}
                onClick={() => action('stop', onStop)}
              >
                ⏹ Stop
              </Button>
            </>
          )}
          <Button
            variant="danger"
            size="sm"
            loading={actionLoading === 'kill'}
            onClick={() => action('kill', onKill)}
          >
            ✕ Kill
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowCreate(true)}
          >
            + New
          </Button>
        </div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New Session" size="lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1">Goal *</label>
            <textarea
              className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500 resize-none"
              rows={3}
              value={form.goal}
              onChange={e => setForm(f => ({ ...f, goal: e.target.value }))}
              placeholder="Describe what you want the agents to accomplish..."
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">Select Agents *</label>
            {nonCeoAgents.length === 0 ? (
              <p className="text-xs text-gray-500">No active agents. Create agents first.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {nonCeoAgents.map(agent => (
                  <label key={agent.id} className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer hover:text-gray-100">
                    <input
                      type="checkbox"
                      checked={form.agent_ids.includes(agent.id)}
                      onChange={e => {
                        setForm(f => ({
                          ...f,
                          agent_ids: e.target.checked
                            ? [...f.agent_ids, agent.id]
                            : f.agent_ids.filter(id => id !== agent.id),
                        }));
                      }}
                      className="rounded border-gray-600 bg-gray-800"
                    />
                    <span className="font-medium">{agent.name}</span>
                    <span className="text-gray-500 text-xs truncate">{agent.duties.slice(0, 60)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Max Rounds</label>
              <input
                type="number"
                className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
                value={form.max_rounds}
                onChange={e => setForm(f => ({ ...f, max_rounds: parseInt(e.target.value) || 50 }))}
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Token Budget</label>
              <input
                type="number"
                className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
                value={form.token_budget}
                onChange={e => setForm(f => ({ ...f, token_budget: parseInt(e.target.value) || 500000 }))}
              />
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-400 bg-red-900/20 border border-red-800 rounded p-2">{error}</div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={loading}>Create Session</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
