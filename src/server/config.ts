import fs from 'fs';
import path from 'path';

export interface AppConfig {
  server: {
    port: number;
    host: string;
  };
  claude: {
    binary: string;
    dangerouslySkipPermissions: boolean;
  };
  database: {
    path: string;
  };
  workspaces: {
    root: string;
  };
  orchestrator: {
    tickIntervalMs: number;
    maxConcurrentAgents: number;
  };
  safety: {
    maxRounds: number;
    tokenBudget: number;
    agentTokenBudget: number;
    agentTimeoutMs: number;
    maxConsecutiveFailures: number;
    maxPoolMessages: number;
  };
  moderation: {
    autoApproveTypes: string[];
    requireCeoModeration: string[];
  };
  logging: {
    level: string;
    pretty: boolean;
  };
}

function interpolate(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_, key) => {
    return process.env[key] || '';
  });
}

function interpolateDeep(obj: unknown): unknown {
  if (typeof obj === 'string') {
    return interpolate(obj);
  }
  if (Array.isArray(obj)) {
    return obj.map(interpolateDeep);
  }
  if (obj && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = interpolateDeep(value);
    }
    return result;
  }
  return obj;
}

const defaultConfig: AppConfig = {
  server: { port: 3001, host: 'localhost' },
  claude: { binary: 'claude', dangerouslySkipPermissions: true },
  database: { path: './data/agentforge.db' },
  workspaces: { root: './workspaces' },
  orchestrator: { tickIntervalMs: 2000, maxConcurrentAgents: 3 },
  safety: {
    maxRounds: 50,
    tokenBudget: 500000,
    agentTokenBudget: 50000,
    agentTimeoutMs: 120000,
    maxConsecutiveFailures: 3,
    maxPoolMessages: 500,
  },
  moderation: {
    autoApproveTypes: ['status', 'user_command'],
    requireCeoModeration: ['action', 'query', 'directive'],
  },
  logging: { level: 'info', pretty: true },
};

function loadConfig(): AppConfig {
  const configPath = path.resolve(process.cwd(), 'agentforge.config.json');
  if (!fs.existsSync(configPath)) {
    return defaultConfig;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const merged = deepMerge(defaultConfig, raw);
    return interpolateDeep(merged) as AppConfig;
  } catch {
    return defaultConfig;
  }
}

function deepMerge<T extends object>(base: T, override: Partial<T>): T {
  const result = { ...base };
  for (const key in override) {
    const val = override[key];
    if (val && typeof val === 'object' && !Array.isArray(val) && key in base && base[key] && typeof base[key] === 'object') {
      (result as Record<string, unknown>)[key] = deepMerge(
        base[key] as object,
        val as Partial<object>
      );
    } else if (val !== undefined) {
      (result as Record<string, unknown>)[key] = val;
    }
  }
  return result;
}

export const config = loadConfig();
