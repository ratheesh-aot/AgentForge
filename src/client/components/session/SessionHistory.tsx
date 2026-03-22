import React from 'react';
import type { Session } from '@shared/types';
import { Badge } from '../ui/Badge';

interface SessionHistoryProps {
  sessions: Session[];
  activeId: string | null;
  onSelect: (session: Session) => void;
}

const statusColors: Record<string, string> = {
  created: 'gray',
  running: 'blue',
  paused: 'yellow',
  completed: 'green',
  failed: 'red',
};

function formatDate(ts: string): string {
  try {
    return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return ts;
  }
}

export function SessionHistory({ sessions, activeId, onSelect }: SessionHistoryProps) {
  return (
    <div className="space-y-1">
      {sessions.length === 0 && (
        <p className="text-xs text-gray-500 text-center py-2">No sessions yet</p>
      )}
      {sessions.map(session => (
        <button
          key={session.id}
          onClick={() => onSelect(session)}
          className={`
            w-full text-left rounded px-2 py-2 transition-colors
            ${activeId === session.id
              ? 'bg-blue-900/30 border border-blue-700/50'
              : 'hover:bg-gray-800 border border-transparent'
            }
          `}
        >
          <div className="flex items-center gap-2 mb-0.5">
            <Badge color={statusColors[session.status] || 'gray'}>{session.status}</Badge>
            <span className="text-xs text-gray-400 ml-auto">{formatDate(session.created_at)}</span>
          </div>
          <p className="text-xs text-gray-300 line-clamp-2">{session.goal}</p>
          <div className="text-xs text-gray-500 mt-0.5">
            Round {session.current_round} · {session.tokens_used.toLocaleString()} tokens
          </div>
        </button>
      ))}
    </div>
  );
}
