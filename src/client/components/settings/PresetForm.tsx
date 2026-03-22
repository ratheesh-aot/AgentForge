import React, { useState } from 'react';
import type { ProviderPreset, CreatePresetInput } from '@shared/types';
import { Button } from '../ui/Button';
import { presetsApi } from '../../lib/api';

interface PresetFormProps {
  preset?: ProviderPreset;
  onSubmit: (input: CreatePresetInput) => Promise<void>;
  onCancel: () => void;
}

export function PresetForm({ preset, onSubmit, onCancel }: PresetFormProps) {
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; latencyMs: number; error?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<CreatePresetInput>({
    name: preset?.name || '',
    description: preset?.description || '',
    model: preset?.model || '',
    env_vars: preset?.env_vars || {},
    cli_flags: preset?.cli_flags || {},
    is_local: preset?.is_local || false,
    requires_proxy: preset?.requires_proxy || false,
    proxy_url: preset?.proxy_url || '',
    estimated_context_window: preset?.estimated_context_window || 200000,
    cost_input_per_1k: preset?.cost_input_per_1k || 0,
    cost_output_per_1k: preset?.cost_output_per_1k || 0,
    is_default: preset?.is_default || false,
  });

  const [envVarsText, setEnvVarsText] = useState(
    JSON.stringify(form.env_vars, null, 2),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let parsedEnv: Record<string, string>;
    try {
      parsedEnv = JSON.parse(envVarsText);
    } catch {
      setError('Environment variables must be valid JSON');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onSubmit({ ...form, env_vars: parsedEnv });
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    if (!preset) return;
    setTesting(true);
    setTestResult(null);
    try {
      const result = await presetsApi.test(preset.id);
      setTestResult(result);
    } catch {
      setTestResult({ ok: false, latencyMs: 0, error: 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Name *</label>
          <input
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Model *</label>
          <input
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.model}
            onChange={e => setForm(f => ({ ...f, model: e.target.value }))}
            placeholder="e.g. claude-sonnet-4-5"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Description</label>
        <input
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
          value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
        />
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Environment Variables (JSON)</label>
        <textarea
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-100 font-mono resize-none"
          rows={4}
          value={envVarsText}
          onChange={e => setEnvVarsText(e.target.value)}
          placeholder='{"ANTHROPIC_API_KEY": "${ANTHROPIC_API_KEY}"}'
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Context Window</label>
          <input
            type="number"
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.estimated_context_window}
            onChange={e => setForm(f => ({ ...f, estimated_context_window: parseInt(e.target.value) || 200000 }))}
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Cost/1K Input ($)</label>
          <input
            type="number"
            step="0.0001"
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.cost_input_per_1k}
            onChange={e => setForm(f => ({ ...f, cost_input_per_1k: parseFloat(e.target.value) || 0 }))}
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
          <input type="checkbox" checked={form.is_local} onChange={e => setForm(f => ({ ...f, is_local: e.target.checked }))} />
          Local model
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
          <input type="checkbox" checked={form.requires_proxy} onChange={e => setForm(f => ({ ...f, requires_proxy: e.target.checked }))} />
          Requires proxy
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
          <input type="checkbox" checked={form.is_default} onChange={e => setForm(f => ({ ...f, is_default: e.target.checked }))} />
          Default preset
        </label>
      </div>

      {form.requires_proxy && (
        <div>
          <label className="block text-xs text-gray-400 mb-1">Proxy URL</label>
          <input
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100"
            value={form.proxy_url}
            onChange={e => setForm(f => ({ ...f, proxy_url: e.target.value }))}
            placeholder="http://localhost:4000"
          />
        </div>
      )}

      {preset && (
        <div>
          <Button type="button" variant="secondary" size="sm" loading={testing} onClick={handleTest}>
            Test Connection
          </Button>
          {testResult && (
            <span className={`ml-2 text-xs ${testResult.ok ? 'text-green-400' : 'text-red-400'}`}>
              {testResult.ok ? `✓ ${testResult.latencyMs}ms` : `✗ ${testResult.error}`}
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="text-sm text-red-400 bg-red-900/20 border border-red-800 rounded p-2">{error}</div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" type="button" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit" loading={loading}>
          {preset ? 'Save Changes' : 'Create Preset'}
        </Button>
      </div>
    </form>
  );
}
