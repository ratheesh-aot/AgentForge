import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import { initDb, closeDb } from './database/connection';
import { broadcaster } from './infrastructure/broadcaster';
import { orchestrator } from './core/orchestrator';
import { sessionManager } from './core/session-manager';
import { config } from './config';
import { createLogger } from './infrastructure/logger';

import agentsRouter from './routes/agents';
import presetsRouter from './routes/presets';
import sessionsRouter from './routes/sessions';
import healthRouter from './routes/health';

const log = createLogger('server');

async function main() {
  // Init database
  initDb();
  sessionManager.recoverSessions();

  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // API routes
  app.use('/api/agents', agentsRouter);
  app.use('/api/presets', presetsRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/health', healthRouter);

  // Serve static frontend in production
  const clientDist = path.join(__dirname, '../../client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Attach WebSocket broadcaster
  broadcaster.attach(server);

  const port = config.server.port;
  const host = config.server.host;

  server.listen(port, () => {
    log.info({ port, host }, `AgentForge server running at http://${host}:${port}`);
    log.info('WebSocket available at ws://localhost:' + port + '/ws');
  });

  // Graceful shutdown
  const shutdown = () => {
    log.info('Shutting down gracefully...');
    orchestrator.shutdownAll();
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    setTimeout(() => {
      log.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
