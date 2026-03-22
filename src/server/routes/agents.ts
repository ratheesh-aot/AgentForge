import { Router, Request, Response } from 'express';
import { agentQueries, presetQueries } from '../database/queries';
import type { CreateAgentInput } from '../../shared/types';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  try {
    const agents = agentQueries.getAll();
    // Attach preset info
    const presets = presetQueries.getAll();
    const presetMap = new Map(presets.map(p => [p.id, p]));
    const enriched = agents.map(a => ({ ...a, preset: presetMap.get(a.provider_preset_id) }));
    res.json({ data: enriched });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/ceo', (_req: Request, res: Response) => {
  try {
    const ceo = agentQueries.getCeo();
    if (!ceo) return res.status(404).json({ error: 'No CEO agent found' });
    const preset = presetQueries.getById(ceo.provider_preset_id);
    res.json({ data: { ...ceo, preset } });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.put('/ceo', (req: Request, res: Response) => {
  try {
    const ceo = agentQueries.getCeo();
    if (!ceo) return res.status(404).json({ error: 'No CEO agent found' });
    const updated = agentQueries.update(ceo.id, req.body as Partial<CreateAgentInput>);
    res.json({ data: updated });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/:id', (req: Request, res: Response) => {
  try {
    const agent = agentQueries.getById(req.params.id);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    const preset = presetQueries.getById(agent.provider_preset_id);
    res.json({ data: { ...agent, preset } });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/', (req: Request, res: Response) => {
  try {
    const input = req.body as CreateAgentInput;
    if (!input.name) return res.status(400).json({ error: 'name is required' });
    if (!input.persona) return res.status(400).json({ error: 'persona is required' });
    if (!input.duties) return res.status(400).json({ error: 'duties is required' });
    if (!input.provider_preset_id) return res.status(400).json({ error: 'provider_preset_id is required' });

    const preset = presetQueries.getById(input.provider_preset_id);
    if (!preset) return res.status(400).json({ error: 'Provider preset not found' });

    // Prevent creating another CEO
    if (input.is_ceo) {
      const existingCeo = agentQueries.getCeo();
      if (existingCeo) return res.status(400).json({ error: 'A CEO agent already exists' });
    }

    const agent = agentQueries.create(input);
    res.status(201).json({ data: agent });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

router.put('/:id', (req: Request, res: Response) => {
  try {
    const agent = agentQueries.update(req.params.id, req.body as Partial<CreateAgentInput>);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });
    res.json({ data: agent });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    agentQueries.delete(req.params.id);
    res.json({ message: 'Agent deleted' });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

export default router;
