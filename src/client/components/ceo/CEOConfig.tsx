import React, { useState, useEffect } from 'react';
import type { Agent, ProviderPreset, CreateAgentInput } from '@shared/types';
import { agentsApi, presetsApi } from '../../lib/api';
import { Button } from '../ui/Button';

export function CEOConfig() {
  const [ceo, setCeo] = useState<Agent | null>(null);
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [form, setForm] = useState<Partial<CreateAgentInput>>({});
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([agentsApi.getCeo(), presetsApi.getAll()])
      .then(([ceoData, presetsData]) => {
        setCeo(ceoData);
        setPresets(presetsData);
        setForm({
          persona: ceoData.persona,
          duties: ceoData.duties,
          provider_preset_id: ceoData.provider_preset_id,
          model_override: ceoData.model_override,
          max_tokens: ceoData.max_tokens,
        });
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await agentsApi.updateCeo(form);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  if (!ceo) return <div className="text-xs text-gray-500 p-4">Loading CEO config...</div>;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div>
        <label className="block text-xs text-gray-400 mb-1">CEO Persona</label>
        <textarea
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 resize-none"
          rows={4}
          value={form.persona || ''}
          onChange={e => setForm(f => ({ ...f, persona: e.target.value }))}
        />
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">CEO Duties</label>
        <textarea
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 resize-none"
          rows={3}
          value={form.duties || ''}
          onChange={e => setForm(f => ({ ...f, duties: e.target.value }))}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Provider Preset</label>
          <select
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.provider_preset_id || ''}
            onChange={e => setForm(f => ({ ...f, provider_preset_id: e.target.value }))}
          >
            {presets.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Max Tokens</label>
          <input
            type="number"
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.max_tokens || 8192}
            onChange={e => setForm(f => ({ ...f, max_tokens: parseInt(e.target.value) || 8192 }))}
          />
        </div>
      </div>

      {error && (
        <div className="text-sm text-red-400 bg-red-900/20 border border-red-800 rounded p-2">{error}</div>
      )}

      <div className="flex items-center gap-2">
        <Button variant="primary" type="submit" loading={loading}>Save CEO Config</Button>
        {saved && <span className="text-xs text-green-400">✓ Saved</span>}
      </div>
    </form>
  );
}
