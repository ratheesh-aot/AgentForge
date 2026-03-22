import React, { useRef, useEffect, useState } from 'react';
import type { Message, MessageType, MessageStatus } from '@shared/types';
import { MessageCard } from './MessageCard';

interface PoolViewProps {
  messages: Message[];
  loading?: boolean;
}

export function PoolView({ messages, loading }: PoolViewProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [filterType, setFilterType] = useState<string>('');
  const [filterAgent, setFilterAgent] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, autoScroll]);

  // Detect manual scroll
  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    setAutoScroll(atBottom);
  };

  // Get unique agents
  const agents = Array.from(
    new Set(messages.flatMap(m => [m.from_agent, m.to_agent])),
  ).filter(Boolean).sort();

  const filtered = messages.filter(m => {
    if (filterType && m.type !== filterType) return false;
    if (filterAgent && m.from_agent !== filterAgent && m.to_agent !== filterAgent) return false;
    if (filterStatus && m.status !== filterStatus) return false;
    return true;
  });

  const msgTypes: MessageType[] = ['action', 'information', 'query', 'result', 'directive', 'status', 'user_command'];
  const statuses: MessageStatus[] = ['pending_moderation', 'approved', 'auto_approved', 'rejected', 'in_progress', 'completed'];

  return (
    <div className="flex flex-col h-full">
      {/* Filters */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-800 flex-wrap">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide mr-1">Pool</span>
        <span className="text-xs text-gray-500">{filtered.length} msgs</span>

        <select
          className="ml-auto text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-1 text-gray-300"
          value={filterType}
          onChange={e => setFilterType(e.target.value)}
        >
          <option value="">All types</option>
          {msgTypes.map(t => <option key={t} value={t}>{t}</option>)}
        </select>

        <select
          className="text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-1 text-gray-300"
          value={filterAgent}
          onChange={e => setFilterAgent(e.target.value)}
        >
          <option value="">All agents</option>
          {agents.map(a => <option key={a} value={a}>{a}</option>)}
        </select>

        <select
          className="text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-1 text-gray-300"
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {statuses.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        {!autoScroll && (
          <button
            onClick={() => {
              setAutoScroll(true);
              bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="text-xs text-blue-400 hover:text-blue-300"
          >
            ↓ Jump to latest
          </button>
        )}
      </div>

      {/* Messages */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-2 space-y-1.5"
      >
        {loading && (
          <div className="text-center text-xs text-gray-500 py-4">Loading messages...</div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="text-center text-xs text-gray-500 py-8">
            {messages.length === 0 ? 'No messages yet. Start a session to see activity.' : 'No messages match filters.'}
          </div>
        )}

        {filtered.map(msg => (
          <MessageCard key={msg.id} message={msg} />
        ))}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
