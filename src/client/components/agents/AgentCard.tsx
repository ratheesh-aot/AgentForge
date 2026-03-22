import React from 'react';
import type { Agent } from '@shared/types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface AgentCardProps {
  agent: Agent;
  onEdit?: () => void;
  onDelete?: () => void;
  compact?: boolean;
}

const statusColors: Record<string, string> = {
  idle: 'gray',
  running: 'blue',
  blocked: 'yellow',
  failed: 'red',
  disabled: 'red',
};

const statusDot: Record<string, string> = {
  idle: 'bg-gray-400',
  running: 'bg-blue-400 animate-pulse',
  blocked: 'bg-yellow-400',
  failed: 'bg-red-400',
  disabled: 'bg-red-600',
};

export function AgentCard({ agent, onEdit, onDelete, compact = false }: AgentCardProps) {
  const status = agent.status || 'idle';

  return (
    <div className={`bg-gray-800 border border-gray-700 rounded-lg ${compact ? 'p-2' : 'p-3'} hover:border-gray-600 transition-colors`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${statusDot[status] || statusDot.idle}`} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-gray-100 truncate">{agent.name}</span>
              {agent.is_ceo && (
                <Badge color="purple">CEO</Badge>
              )}
              {!agent.is_active && (
                <Badge color="gray">Inactive</Badge>
              )}
            </div>
            {!compact && (
              <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{agent.duties}</p>
            )}
          </div>
        </div>

        {(onEdit || onDelete) && !compact && (
          <div className="flex gap-1 flex-shrink-0">
            {onEdit && (
              <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>
            )}
            {onDelete && !agent.is_ceo && (
              <Button size="sm" variant="ghost" onClick={onDelete}>✕</Button>
            )}
          </div>
        )}
      </div>

      {!compact && (
        <div className="mt-2 flex items-center gap-2">
          <Badge color={statusColors[status] || 'gray'}>{status}</Badge>
          {agent.preset && (
            <span className="text-xs text-gray-500 truncate">{agent.preset.name}</span>
          )}
        </div>
      )}
    </div>
  );
}
