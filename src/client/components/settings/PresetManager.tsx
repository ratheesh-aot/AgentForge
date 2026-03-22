import React, { useState, useEffect } from 'react';
import type { ProviderPreset, CreatePresetInput } from '@shared/types';
import { presetsApi } from '../../lib/api';
import { PresetForm } from './PresetForm';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

export function PresetManager() {
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<ProviderPreset | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProviderPreset | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; latencyMs: number; error?: string }>>({});

  const fetchPresets = () => presetsApi.getAll().then(setPresets).catch(() => {});

  useEffect(() => { fetchPresets(); }, []);

  const handleTest = async (preset: ProviderPreset) => {
    setTesting(preset.id);
    try {
      const result = await presetsApi.test(preset.id);
      setTestResults(r => ({ ...r, [preset.id]: result }));
    } catch {
      setTestResults(r => ({ ...r, [preset.id]: { ok: false, latencyMs: 0, error: 'Failed' } }));
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-200">Provider Presets</h3>
        <Button size="sm" variant="primary" onClick={() => setShowCreate(true)}>+ New Preset</Button>
      </div>

      <div className="space-y-2">
        {presets.map(preset => {
          const result = testResults[preset.id];
          return (
            <div key={preset.id} className="bg-gray-800 border border-gray-700 rounded p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-100">{preset.name}</span>
                    {preset.is_default && <Badge color="blue">Default</Badge>}
                    {preset.is_local && <Badge color="gray">Local</Badge>}
                    {preset.requires_proxy && <Badge color="yellow">Proxy</Badge>}
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {preset.model} · {preset.estimated_context_window.toLocaleString()} tokens
                  </div>
                  {preset.description && (
                    <div className="text-xs text-gray-500 mt-0.5">{preset.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {result && (
                    <span className={`text-xs ${result.ok ? 'text-green-400' : 'text-red-400'}`}>
                      {result.ok ? `✓ ${result.latencyMs}ms` : `✗ ${result.error}`}
                    </span>
                  )}
                  <Button size="sm" variant="ghost" loading={testing === preset.id} onClick={() => handleTest(preset)}>
                    Test
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(preset)}>Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(preset)}>✕</Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="New Preset" size="lg">
        <PresetForm
          onSubmit={async (input: CreatePresetInput) => {
            await presetsApi.create(input);
            await fetchPresets();
            setShowCreate(false);
          }}
          onCancel={() => setShowCreate(false)}
        />
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Edit ${editing?.name}`} size="lg">
        {editing && (
          <PresetForm
            preset={editing}
            onSubmit={async (input: CreatePresetInput) => {
              await presetsApi.update(editing.id, input);
              await fetchPresets();
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete Preset" size="sm">
        <p className="text-sm text-gray-300 mb-4">
          Delete preset <strong>{confirmDelete?.name}</strong>? Agents using it will be affected.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
          <Button variant="danger" onClick={async () => {
            if (confirmDelete) {
              try {
                await presetsApi.delete(confirmDelete.id);
                await fetchPresets();
              } catch (err) {
                alert(String(err));
              }
              setConfirmDelete(null);
            }
          }}>Delete</Button>
        </div>
      </Modal>
    </div>
  );
}
