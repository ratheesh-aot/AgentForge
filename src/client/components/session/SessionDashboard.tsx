import React from 'react';
import type { Session } from '@shared/types';
import { Badge } from '../ui/Badge';

interface SessionDashboardProps {
  session: Session;
}

const statusColors: Record<string, string> = {
  created: 'gray',
  running: 'blue',
  paused: 'yellow',
  completed: 'green',
  failed: 'red',
};

function ProgressBar({ value, max, color = 'blue' }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const colorMap: Record<string, string> = {
    blue: 'bg-blue-500',
    green: 'bg-green-500',
    yellow: 'bg-yellow-500',
    red: 'bg-red-500',
  };
  const barColor = pct > 80 ? 'red' : pct > 60 ? 'yellow' : color;

  return (
    <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-500 ${colorMap[barColor] || colorMap.blue}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-gray-800 rounded p-2">
      <div className="text-xs text-gray-400 mb-0.5">{label}</div>
      <div className="text-lg font-bold text-gray-100 leading-tight">{value}</div>
      {sub && <div className="text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

export function SessionDashboard({ session }: SessionDashboardProps) {
  const tokenPct = session.token_budget > 0
    ? ((session.tokens_used / session.token_budget) * 100).toFixed(1)
    : '0';
  const roundPct = session.max_rounds > 0
    ? ((session.current_round / session.max_rounds) * 100).toFixed(1)
    : '0';

  return (
    <div className="space-y-3 p-3">
      {/* Header */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-gray-400 mb-0.5">Goal</p>
          <p className="text-sm text-gray-100 line-clamp-2">{session.goal}</p>
        </div>
        <Badge color={statusColors[session.status] || 'gray'}>{session.status}</Badge>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          label="Round"
          value={session.current_round}
          sub={`of ${session.max_rounds} max`}
        />
        <StatCard
          label="Cost"
          value={`$${session.cost_estimate.toFixed(4)}`}
          sub="estimated"
        />
      </div>

      {/* Token usage */}
      <div>
        <div className="flex justify-between text-xs text-gray-400 mb-1">
          <span>Tokens</span>
          <span>{session.tokens_used.toLocaleString()} / {session.token_budget.toLocaleString()} ({tokenPct}%)</span>
        </div>
        <ProgressBar value={session.tokens_used} max={session.token_budget} />
      </div>

      {/* Round progress */}
      <div>
        <div className="flex justify-between text-xs text-gray-400 mb-1">
          <span>Rounds</span>
          <span>{session.current_round} / {session.max_rounds} ({roundPct}%)</span>
        </div>
        <ProgressBar value={session.current_round} max={session.max_rounds} />
      </div>

      {/* Completion summary */}
      {session.completion_summary && (
        <div className="bg-green-900/20 border border-green-800/50 rounded p-2">
          <p className="text-xs text-green-400 font-medium mb-1">Completion Summary</p>
          <p className="text-xs text-gray-300">{session.completion_summary}</p>
        </div>
      )}
    </div>
  );
}
