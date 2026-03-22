import React, { useState, useEffect } from 'react';
import type { Agent, ProviderPreset, CreateAgentInput } from '@shared/types';
import { Button } from '../ui/Button';
import { presetsApi } from '../../lib/api';

interface AgentFormProps {
  agent?: Agent;
  onSubmit: (input: CreateAgentInput) => Promise<void>;
  onCancel: () => void;
}

const TEMPLATES = [
  {
    name: 'Researcher',
    persona: 'You are an expert researcher who excels at finding and synthesizing information from various sources.',
    duties: 'Research topics thoroughly, gather data, summarize findings, and present information in clear, structured formats.',
  },
  {
    name: 'Coder',
    persona: 'You are a skilled software engineer with expertise in multiple programming languages and best practices.',
    duties: 'Write clean, maintainable code, implement features, fix bugs, and review code for quality and security issues.',
  },
  {
    name: 'Reviewer',
    persona: 'You are a critical reviewer who provides thorough, constructive feedback on work products.',
    duties: 'Review code, documents, and plans for quality, completeness, accuracy, and potential issues.',
  },
  {
    name: 'Writer',
    persona: 'You are a professional writer who creates clear, engaging content for various audiences.',
    duties: 'Write documentation, reports, summaries, and other text content with clarity and appropriate style.',
  },
  {
    name: 'Analyst',
    persona: 'You are a data and business analyst who excels at interpreting information and drawing insights.',
    duties: 'Analyze data, identify patterns, draw conclusions, and provide actionable recommendations.',
  },
];

export function AgentForm({ agent, onSubmit, onCancel }: AgentFormProps) {
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<CreateAgentInput>({
    name: agent?.name || '',
    persona: agent?.persona || '',
    duties: agent?.duties || '',
    system_prompt: agent?.system_prompt || '',
    tools: agent?.tools || [],
    working_dir: agent?.working_dir || '',
    is_ceo: agent?.is_ceo || false,
    is_active: agent?.is_active !== false,
    max_tokens: agent?.max_tokens || 4096,
    provider_preset_id: agent?.provider_preset_id || '',
    model_override: agent?.model_override || '',
    env_override: agent?.env_override || {},
    cli_flags_override: agent?.cli_flags_override || {},
  });

  useEffect(() => {
    presetsApi.getAll().then(setPresets).catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.provider_preset_id && presets.length > 0) {
      const def = presets.find(p => p.is_default) || presets[0];
      setForm(f => ({ ...f, provider_preset_id: def.id }));
    }
  }, [presets, form.provider_preset_id]);

  const applyTemplate = (tpl: typeof TEMPLATES[0]) => {
    setForm(f => ({ ...f, name: tpl.name, persona: tpl.persona, duties: tpl.duties }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Name is required'); return; }
    if (!form.provider_preset_id) { setError('Provider preset is required'); return; }
    setLoading(true);
    setError(null);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!agent && (
        <div>
          <label className="block text-xs text-gray-400 mb-1.5">Quick Template</label>
          <div className="flex flex-wrap gap-1">
            {TEMPLATES.map(tpl => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="text-xs px-2 py-1 rounded bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors"
              >
                {tpl.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Name *</label>
          <input
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500"
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Researcher"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-400 mb-1">Provider Preset *</label>
          <select
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500"
            value={form.provider_preset_id}
            onChange={e => setForm(f => ({ ...f, provider_preset_id: e.target.value }))}
          >
            <option value="">Select preset...</option>
            {presets.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Persona *</label>
        <textarea
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500 resize-none"
          rows={3}
          value={form.persona}
          onChange={e => setForm(f => ({ ...f, persona: e.target.value }))}
          placeholder="Describe who this agent is..."
        />
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Duties *</label>
        <textarea
          className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500 resize-none"
          rows={3}
          value={form.duties}
          onChange={e => setForm(f => ({ ...f, duties: e.target.value }))}
          placeholder="What tasks does this agent handle..."
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Model Override</label>
          <input
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500"
            value={form.model_override}
            onChange={e => setForm(f => ({ ...f, model_override: e.target.value }))}
            placeholder="Leave blank to use preset default"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Max Tokens</label>
          <input
            type="number"
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-500"
            value={form.max_tokens}
            onChange={e => setForm(f => ({ ...f, max_tokens: parseInt(e.target.value) || 4096 }))}
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
            className="rounded border-gray-600 bg-gray-800"
          />
          Active
        </label>
      </div>

      {error && (
        <div className="text-sm text-red-400 bg-red-900/20 border border-red-800 rounded p-2">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel} type="button">Cancel</Button>
        <Button variant="primary" type="submit" loading={loading}>
          {agent ? 'Save Changes' : 'Create Agent'}
        </Button>
      </div>
    </form>
  );
}
