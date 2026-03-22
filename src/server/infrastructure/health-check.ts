import { spawn } from 'child_process';
import type { ProviderPreset } from '../../shared/types';
import type { HealthResult } from '../../shared/types';
import { config } from '../config';
import { createLogger } from './logger';

const log = createLogger('health-check');

export async function checkPresetHealth(preset: ProviderPreset): Promise<HealthResult> {
  const start = Date.now();

  // If requires proxy, check reachability first
  if (preset.requires_proxy && preset.proxy_url) {
    try {
      const url = new URL(preset.proxy_url);
      const reachable = await checkHttpReachable(url.href);
      if (!reachable) {
        return {
          presetId: preset.id,
          presetName: preset.name,
          ok: false,
          latencyMs: Date.now() - start,
          error: `Proxy at ${preset.proxy_url} is not reachable`,
        };
      }
    } catch {
      return {
        presetId: preset.id,
        presetName: preset.name,
        ok: false,
        latencyMs: Date.now() - start,
        error: `Invalid proxy URL: ${preset.proxy_url}`,
      };
    }
  }

  // Run a minimal claude invocation
  return new Promise((resolve) => {
    const env: Record<string, string> = { ...process.env as Record<string, string> };
    for (const [k, v] of Object.entries(preset.env_vars)) {
      env[k] = v.replace(/\$\{([^}]+)\}/g, (_, key) => process.env[key] || '');
    }

    const args = [
      '--output-format', 'json',
      '--model', preset.model,
      '--max-tokens', '10',
      '-p', 'Reply with the single word: OK',
    ];

    const child = spawn(config.claude.binary, args, { env });
    let stdout = '';
    let stderr = '';

    const timer = setTimeout(() => {
      child.kill();
      resolve({
        presetId: preset.id,
        presetName: preset.name,
        ok: false,
        latencyMs: Date.now() - start,
        error: 'Health check timed out after 30s',
      });
    }, 30000);

    child.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    child.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });

    child.on('close', (code) => {
      clearTimeout(timer);
      const latencyMs = Date.now() - start;
      const ok = code === 0 && stdout.length > 0;
      log.info({ preset: preset.name, ok, latencyMs }, 'Health check complete');
      resolve({
        presetId: preset.id,
        presetName: preset.name,
        ok,
        latencyMs,
        error: ok ? undefined : (stderr.slice(0, 200) || `Exit code ${code}`),
      });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        presetId: preset.id,
        presetName: preset.name,
        ok: false,
        latencyMs: Date.now() - start,
        error: err.message,
      });
    });
  });
}

async function checkHttpReachable(url: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return response.status < 500;
  } catch {
    return false;
  }
}
