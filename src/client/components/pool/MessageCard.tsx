import React, { useState } from 'react';
import type { Message } from '@shared/types';
import { Badge } from '../ui/Badge';

interface MessageCardProps {
  message: Message;
  onExpand?: (id: string) => void;
}

const typeColors: Record<string, string> = {
  action: 'purple',
  information: 'cyan',
  query: 'yellow',
  result: 'green',
  directive: 'red',
  status: 'gray',
  user_command: 'blue',
};

const statusColors: Record<string, string> = {
  pending_moderation: 'yellow',
  approved: 'green',
  auto_approved: 'green',
  rejected: 'red',
  in_progress: 'blue',
  completed: 'gray',
};

function formatTime(ts: string): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return ts;
  }
}

export function MessageCard({ message, onExpand }: MessageCardProps) {
  const [expanded, setExpanded] = useState(false);
  const isPending = message.status === 'pending_moderation';
  const isRejected = message.status === 'rejected';
  const isUser = message.from_agent === 'user';

  return (
    <div
      className={`
        rounded border px-3 py-2 text-sm transition-colors
        ${isPending ? 'border-yellow-700/50 bg-yellow-900/10 opacity-70' : ''}
        ${isRejected ? 'border-red-800/50 bg-red-900/10 opacity-50' : ''}
        ${!isPending && !isRejected ? 'border-gray-700/50 bg-gray-800/50' : ''}
        ${isUser ? 'border-blue-700/50 bg-blue-900/10' : ''}
      `}
    >
      <div className="flex items-center gap-2 mb-1 flex-wrap">
        <Badge color={typeColors[message.type] || 'gray'}>{message.type}</Badge>
        <span className="text-gray-400 text-xs font-medium">{message.from_agent}</span>
        <span className="text-gray-600 text-xs">→</span>
        <span className="text-gray-300 text-xs font-medium">{message.to_agent}</span>
        {isPending && <span className="text-xs text-yellow-500">⏳ pending</span>}
        {isRejected && <span className="text-xs text-red-400">✗ rejected</span>}
        <span className="ml-auto text-xs text-gray-500">{formatTime(message.created_at)}</span>
      </div>

      <div
        className={`text-gray-200 text-xs leading-relaxed cursor-pointer ${!expanded ? 'line-clamp-3' : ''}`}
        onClick={() => setExpanded(e => !e)}
      >
        {message.content}
      </div>

      {message.content.length > 200 && (
        <button
          onClick={() => setExpanded(e => !e)}
          className="text-xs text-gray-500 hover:text-gray-300 mt-1"
        >
          {expanded ? '▲ less' : '▼ more'}
        </button>
      )}

      {isRejected && message.moderation_reason && (
        <div className="mt-1 text-xs text-red-400 italic">Reason: {message.moderation_reason}</div>
      )}

      {onExpand && message.parent_id && (
        <button
          onClick={() => onExpand(message.parent_id!)}
          className="text-xs text-blue-400 hover:text-blue-300 mt-1"
        >
          View thread ↗
        </button>
      )}
    </div>
  );
}
