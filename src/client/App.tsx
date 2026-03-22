import React, { useState, useEffect } from 'react';
import type { Session } from '@shared/types';

import { AgentList } from './components/agents/AgentList';
import { PoolView } from './components/pool/PoolView';
import { SessionControls } from './components/session/SessionControls';
import { SessionDashboard } from './components/session/SessionDashboard';
import { SessionHistory } from './components/session/SessionHistory';
import { CommandInput } from './components/console/CommandInput';
import { PresetManager } from './components/settings/PresetManager';
import { CEOConfig } from './components/ceo/CEOConfig';

import { useAgents } from './hooks/useAgents';
import { useSessions, useSession } from './hooks/useSession';
import { usePool } from './hooks/usePool';
import { useWebSocket } from './hooks/useWebSocket';

type ActiveTab = 'session' | 'agents' | 'ceo' | 'settings';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('session');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const { connected } = useWebSocket();

  const { agents, loading: agentsLoading, createAgent, updateAgent, deleteAgent } = useAgents();
  const { sessions, refetch: refetchSessions } = useSessions();
  const { session, start, pause, resume, stop, kill, postMessage, refetch: refetchSession } =
    useSession(activeSessionId);
  const { messages, loading: poolLoading } = usePool(activeSessionId);

  // Auto-select most recent session
  useEffect(() => {
    if (!activeSessionId && sessions.length > 0) {
      setActiveSessionId(sessions[0].id);
    }
  }, [sessions, activeSessionId]);

  const handleSessionCreated = (s: Session) => {
    setActiveSessionId(s.id);
    void refetchSessions();
  };

  const agentNames = agents.filter(a => !a.is_ceo).map(a => a.name);

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: 'session', label: 'Session' },
    { id: 'agents', label: 'Agents' },
    { id: 'ceo', label: 'CEO' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="h-screen bg-gray-950 text-gray-100 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-base font-bold text-gray-100">AgentForge</span>
          <div
            className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'}`}
            title={connected ? 'Connected' : 'Disconnected'}
          />
          {!connected && (
            <span className="text-xs text-red-400">Reconnecting...</span>
          )}
        </div>

        <nav className="flex gap-1">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                px-3 py-1 text-sm rounded transition-colors
                ${activeTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
                }
              `}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden">
        {activeTab === 'session' && (
          <>
            {/* Left Panel: Session Controls + History */}
            <div className="w-64 flex-shrink-0 flex flex-col border-r border-gray-800 overflow-hidden">
              <SessionControls
                session={session}
                onSessionCreated={handleSessionCreated}
                onStart={async () => { await start(); await refetchSessions(); }}
                onPause={async () => { await pause(); await refetchSessions(); }}
                onResume={async () => { await resume(); await refetchSessions(); }}
                onStop={async () => { await stop(); await refetchSessions(); }}
                onKill={async () => { await kill(); await refetchSessions(); }}
              />

              {session && (
                <div className="border-b border-gray-800">
                  <SessionDashboard session={session} />
                </div>
              )}

              <div className="flex-1 overflow-y-auto">
                <div className="px-3 py-2 border-b border-gray-800">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">History</span>
                </div>
                <div className="p-2">
                  <SessionHistory
                    sessions={sessions}
                    activeId={activeSessionId}
                    onSelect={(s) => {
                      setActiveSessionId(s.id);
                      void refetchSession();
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Center: Message Pool */}
            <div className="flex-1 flex flex-col overflow-hidden">
              <PoolView messages={messages} loading={poolLoading} />
              <CommandInput
                onSend={(content, toAgent) => void postMessage(content, toAgent)}
                agents={agentNames}
                disabled={!session || !['running'].includes(session.status)}
              />
            </div>

            {/* Right Panel: Agent Status */}
            <div className="w-56 flex-shrink-0 flex flex-col border-l border-gray-800 overflow-hidden">
              <div className="px-3 py-2 border-b border-gray-800">
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Agents</span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {agents.map(agent => {
                  const statusColors: Record<string, string> = {
                    idle: 'bg-gray-500',
                    running: 'bg-blue-500 animate-pulse',
                    blocked: 'bg-yellow-500',
                    failed: 'bg-red-500',
                    disabled: 'bg-red-700',
                  };
                  const status = agent.status || 'idle';
                  return (
                    <div key={agent.id} className="flex items-center gap-2 py-1">
                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${statusColors[status] || statusColors.idle}`} />
                      <span className="text-xs text-gray-300 truncate">{agent.name}</span>
                      {agent.is_ceo && (
                        <span className="text-xs text-purple-400 ml-auto">CEO</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'agents' && (
          <div className="flex-1 max-w-2xl mx-auto p-4 overflow-y-auto">
            <AgentList
              agents={agents}
              onCreate={async (input) => { await createAgent(input); }}
              onUpdate={async (id, input) => { await updateAgent(id, input); }}
              onDelete={deleteAgent}
            />
          </div>
        )}

        {activeTab === 'ceo' && (
          <div className="flex-1 max-w-2xl mx-auto p-4 overflow-y-auto">
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h2 className="text-base font-semibold text-gray-100 mb-4">CEO Agent Configuration</h2>
              <CEOConfig />
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="flex-1 max-w-3xl mx-auto p-4 overflow-y-auto">
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <PresetManager />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
