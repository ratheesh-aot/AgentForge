import { Router, Request, Response } from 'express';
import { presetQueries } from '../database/queries';
import { checkPresetHealth } from '../infrastructure/health-check';
import { broadcaster } from '../infrastructure/broadcaster';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    wsClients: broadcaster.getClientCount(),
  });
});

router.get('/providers', async (_req: Request, res: Response) => {
  try {
    const presets = presetQueries.getAll();
    const results = await Promise.allSettled(presets.map(p => checkPresetHealth(p)));
    const healthResults = results.map((r, i) =>
      r.status === 'fulfilled'
        ? r.value
        : { presetId: presets[i].id, presetName: presets[i].name, ok: false, latencyMs: 0, error: 'Check failed' },
    );
    res.json({ data: healthResults });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
