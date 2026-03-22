import { Router, Request, Response } from 'express';
import { presetQueries } from '../database/queries';
import { checkPresetHealth } from '../infrastructure/health-check';
import type { CreatePresetInput } from '../../shared/types';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  try {
    const presets = presetQueries.getAll();
    res.json({ data: presets });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/:id', (req: Request, res: Response) => {
  try {
    const preset = presetQueries.getById(req.params.id);
    if (!preset) return res.status(404).json({ error: 'Preset not found' });
    res.json({ data: preset });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/', (req: Request, res: Response) => {
  try {
    const input = req.body as CreatePresetInput;
    if (!input.name) return res.status(400).json({ error: 'name is required' });
    if (!input.model) return res.status(400).json({ error: 'model is required' });
    const preset = presetQueries.create(input);
    res.status(201).json({ data: preset });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.put('/:id', (req: Request, res: Response) => {
  try {
    const preset = presetQueries.update(req.params.id, req.body as Partial<CreatePresetInput>);
    if (!preset) return res.status(404).json({ error: 'Preset not found' });
    res.json({ data: preset });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    presetQueries.delete(req.params.id);
    res.json({ message: 'Preset deleted' });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

router.post('/:id/test', async (req: Request, res: Response) => {
  try {
    const preset = presetQueries.getById(req.params.id);
    if (!preset) return res.status(404).json({ error: 'Preset not found' });
    const result = await checkPresetHealth(preset);
    res.json({ data: result });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
