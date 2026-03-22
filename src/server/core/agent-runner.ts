import { spawn } from 'child_process';
import type { Agent, ProviderPreset } from '../../shared/types';
import { parseAgentResponse } from './response-parser';
import type { AgentResponse } from '../../shared/types';
import { config } from '../config';
import { createLogger } from '../infrastructure/logger';

const log = createLogger('agent-runner');

export interface InvocationResult {
  content: string;
  parsed: AgentResponse | null;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number };
  durationMs: number;
  exitCode: number;
  raw: string;
  stderr: string;
  timedOut: boolean;
}

function resolveEnvVars(
  presetEnv: Record<string, string>,
  agentOverride: Record<string, string>,
): Record<string, string> {
  const merged = { ...presetEnv, ...agentOverride };
  const resolved: Record<string, string> = {};
  for (const [key, value] of Object.entries(merged)) {
    resolved[key] = value.replace(/\$\{([^}]+)\}/g, (_, k) => process.env[k] || '');
  }
  return resolved;
}

function buildCliArgs(
  agent: Agent,
  preset: ProviderPreset,
  systemPrompt: string,
  userMessage: string,
): string[] {
  const model = agent.model_override || preset.model;
  const args: string[] = [];

  if (config.claude.dangerouslySkipPermissions) {
    args.push('--dangerously-skip-permissions');
  }

  args.push('--output-format', 'json');
  args.push('--model', model);
  args.push('--max-tokens', String(agent.max_tokens));
  args.push('--system-prompt', systemPrompt);

  if (agent.working_dir) {
    args.push('--cwd', agent.working_dir);
  }

  // Additional preset CLI flags
  for (const [flag, value] of Object.entries(preset.cli_flags)) {
    if (value === 'true' || value === '') {
      args.push(`--${flag}`);
    } else {
      args.push(`--${flag}`, value);
    }
  }

  // Agent CLI flag overrides
  for (const [flag, value] of Object.entries(agent.cli_flags_override)) {
    if (value === 'true' || value === '') {
      args.push(`--${flag}`);
    } else {
      args.push(`--${flag}`, value);
    }
  }

  args.push('-p', userMessage);

  return args;
}

export class AgentRunner {
  async invoke(
    agent: Agent,
    preset: ProviderPreset,
    systemPrompt: string,
    userMessage: string,
  ): Promise<InvocationResult> {
    const startTime = Date.now();
    const resolvedEnv = resolveEnvVars(preset.env_vars, agent.env_override);
    const args = buildCliArgs(agent, preset, systemPrompt, userMessage);
    const binary = config.claude.binary;
    const timeoutMs = config.safety.agentTimeoutMs;

    log.debug({ agent: agent.name, model: agent.model_override || preset.model, args: args.slice(0, 6) }, 'Invoking agent');

    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const child = spawn(binary, args, {
        env: { ...process.env, ...resolvedEnv },
        cwd: agent.working_dir || process.cwd(),
      });

      const timer = setTimeout(() => {
        timedOut = true;
        log.warn({ agent: agent.name }, 'Agent invocation timed out — killing process');
        child.kill('SIGKILL');
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Date.now() - startTime;
        const exitCode = code ?? -1;

        if (timedOut) {
          const errorResult = level4Fallback(`Agent timed out after ${timeoutMs}ms`);
          resolve({
            content: errorResult.messages[0]?.content || '',
            parsed: errorResult,
            usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
            durationMs,
            exitCode: -1,
            raw: '',
            stderr: `Timeout after ${timeoutMs}ms`,
            timedOut: true,
          });
          return;
        }

        const { parsed, usage } = parseAgentResponse(stdout, preset.is_local);
        const totalTokens = (usage.promptTokens || 0) + (usage.completionTokens || 0);

        log.debug(
          {
            agent: agent.name,
            exitCode,
            durationMs,
            tokens: totalTokens,
            parseLevel: parsed ? 'ok' : 'failed',
          },
          'Agent invocation complete',
        );

        resolve({
          content: parsed?.messages?.[0]?.content || '',
          parsed,
          usage: { ...usage, totalTokens },
          durationMs,
          exitCode,
          raw: stdout,
          stderr,
          timedOut: false,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        const durationMs = Date.now() - startTime;
        log.error({ agent: agent.name, err: err.message }, 'Failed to spawn agent process');

        resolve({
          content: '',
          parsed: null,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
          durationMs,
          exitCode: -1,
          raw: '',
          stderr: err.message,
          timedOut: false,
        });
      });
    });
  }

  async invokeWithRetry(
    agent: Agent,
    preset: ProviderPreset,
    systemPrompt: string,
    userMessage: string,
  ): Promise<InvocationResult> {
    const first = await this.invoke(agent, preset, systemPrompt, userMessage);

    if (first.parsed !== null && first.exitCode === 0) {
      return first;
    }

    log.warn({ agent: agent.name, exitCode: first.exitCode }, 'First invocation failed — retrying');

    const retryMessage = JSON.stringify({
      error: 'Your previous response could not be parsed as valid JSON.',
      previous_stderr: first.stderr?.slice(0, 500) || '',
      instruction: 'Please respond with ONLY a valid JSON object matching the response schema. No other text.',
      original_message: userMessage,
    });

    const second = await this.invoke(agent, preset, systemPrompt, retryMessage);
    return second;
  }
}

function level4Fallback(text: string): AgentResponse {
  return {
    thinking: text,
    messages: [{ to: 'ceo', type: 'result', priority: 5, content: text }],
    files_created: [],
    status: 'blocked',
    block_reason: text,
  };
}
