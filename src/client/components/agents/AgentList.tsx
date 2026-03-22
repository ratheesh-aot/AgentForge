import React, { useState } from 'react';
import type { Agent, CreateAgentInput } from '@shared/types';
import { AgentCard } from './AgentCard';
import { AgentForm } from './AgentForm';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

interface AgentListProps {
  agents: Agent[];
  onCreate: (input: CreateAgentInput) => Promise<void>;
  onUpdate: (id: string, input: Partial<CreateAgentInput>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function AgentList({ agents, onCreate, onUpdate, onDelete }: AgentListProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Agent | null>(null);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-800">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Agents</span>
        <Button size="sm" variant="primary" onClick={() => setShowCreate(true)}>
          + New
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {agents.length === 0 ? (
          <p className="text-xs text-gray-500 text-center py-4">No agents yet</p>
        ) : (
          agents.map(agent => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onEdit={() => setEditing(agent)}
              onDelete={agent.is_ceo ? undefined : () => setConfirmDelete(agent)}
            />
          ))
        )}
      </div>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Agent"
        size="lg"
      >
        <AgentForm
          onSubmit={async (input) => {
            await onCreate(input);
            setShowCreate(false);
          }}
          onCancel={() => setShowCreate(false)}
        />
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.name}`}
        size="lg"
      >
        {editing && (
          <AgentForm
            agent={editing}
            onSubmit={async (input) => {
              await onUpdate(editing.id, input);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete Agent"
        size="sm"
      >
        <p className="text-sm text-gray-300 mb-4">
          Are you sure you want to delete <strong>{confirmDelete?.name}</strong>? This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (confirmDelete) {
                await onDelete(confirmDelete.id);
                setConfirmDelete(null);
              }
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
