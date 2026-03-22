import pino from 'pino';

const config = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cfg = require('../../../agentforge.config.json');
    return cfg.logging || {};
  } catch {
    return {};
  }
})();

export const logger = pino({
  level: config.level || process.env.LOG_LEVEL || 'info',
  transport: config.pretty
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
});

export function createLogger(module: string) {
  return logger.child({ module });
}
