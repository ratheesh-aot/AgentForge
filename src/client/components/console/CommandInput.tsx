import React, { useState, useRef } from 'react';
import { Button } from '../ui/Button';

interface CommandInputProps {
  onSend: (content: string, toAgent: string) => void;
  agents: string[];
  disabled?: boolean;
}

const COMMANDS = [
  { cmd: '/stop', desc: 'Stop the session after current round' },
  { cmd: '/pause', desc: 'Pause the session' },
  { cmd: '/resume', desc: 'Resume the session' },
  { cmd: '/kill', desc: 'Force kill the session immediately' },
  { cmd: '/status', desc: 'Get current session status' },
  { cmd: '/budget', desc: 'Show token budget usage' },
  { cmd: '/kick <agent>', desc: 'Remove agent from session' },
  { cmd: '/reset <agent>', desc: 'Clear agent pending messages' },
];

export function CommandInput({ onSend, agents, disabled }: CommandInputProps) {
  const [input, setInput] = useState('');
  const [toAgent, setToAgent] = useState('ceo');
  const [showHelp, setShowHelp] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const send = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    onSend(trimmed, toAgent);
    setInput('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      send();
    }
    if (e.key === 'Escape') {
      setInput('');
      setShowHelp(false);
    }
  };

  const isCommand = input.startsWith('/');

  return (
    <div className="border-t border-gray-800 bg-gray-900 p-2">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs text-gray-400">To:</span>
        <select
          className="text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-1 text-gray-300"
          value={toAgent}
          onChange={e => setToAgent(e.target.value)}
          disabled={disabled}
        >
          <option value="ceo">CEO</option>
          <option value="all">All</option>
          {agents.map(a => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <button
          onClick={() => setShowHelp(h => !h)}
          className="ml-auto text-xs text-gray-500 hover:text-gray-300"
        >
          {showHelp ? 'hide help' : '? help'}
        </button>
      </div>

      {showHelp && (
        <div className="mb-2 p-2 bg-gray-800 rounded text-xs space-y-1">
          {COMMANDS.map(c => (
            <div key={c.cmd} className="flex gap-2">
              <code className="text-blue-400 font-mono w-32 flex-shrink-0">{c.cmd}</code>
              <span className="text-gray-400">{c.desc}</span>
            </div>
          ))}
          <div className="text-gray-500 pt-1">Ctrl+Enter to send · Esc to clear</div>
        </div>
      )}

      <div className="flex gap-2">
        <textarea
          ref={inputRef}
          className={`
            flex-1 bg-gray-800 border rounded px-2 py-1.5 text-sm text-gray-100 resize-none
            focus:outline-none focus:border-blue-500 transition-colors
            ${isCommand ? 'border-blue-700 text-blue-300' : 'border-gray-700'}
            ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
          `}
          rows={2}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? 'Session not running...' : 'Type a message or /command... (Ctrl+Enter to send)'}
          disabled={disabled}
        />
        <Button
          variant="primary"
          size="sm"
          onClick={send}
          disabled={!input.trim() || disabled}
          className="self-end"
        >
          Send
        </Button>
      </div>
    </div>
  );
}
