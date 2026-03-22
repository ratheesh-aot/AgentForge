import { Router, Request, Response } from 'express';
import { sessionQueries, logQueries } from '../database/queries';
import { sessionManager } from '../core/session-manager';
import { messagePool } from '../core/message-pool';
import { orchestrator } from '../core/orchestrator';
import type { CreateSessionInput } from '../../shared/types';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  try {
    const sessions = sessionQueries.getAll();
    res.json({ data: sessions });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/:id', (req: Request, res: Response) => {
  try {
    const session = sessionQueries.getById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json({ data: session });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/', (req: Request, res: Response) => {
  try {
    const input = req.body as CreateSessionInput;
    if (!input.goal) return res.status(400).json({ error: 'goal is required' });
    if (!Array.isArray(input.agent_ids) || input.agent_ids.length === 0) {
      return res.status(400).json({ error: 'agent_ids must be a non-empty array' });
    }
    const session = sessionManager.create(input);
    res.status(201).json({ data: session });
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    orchestrator.killSession(req.params.id);
    sessionManager.delete(req.params.id);
    res.json({ message: 'Session deleted' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Session actions
router.post('/:id/start', (req: Request, res: Response) => {
  try {
    const session = sessionQueries.getById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (!['created', 'paused'].includes(session.status)) {
      return res.status(400).json({ error: `Cannot start session in state: ${session.status}` });
    }
    orchestrator.startSession(req.params.id);
    res.json({ message: 'Session started', data: sessionQueries.getById(req.params.id) });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/:id/pause', (req: Request, res: Response) => {
  try {
    const session = sessionQueries.getById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.status !== 'running') {
      return res.status(400).json({ error: 'Session is not running' });
    }
    orchestrator.pauseSession(req.params.id);
    res.json({ message: 'Session pause requested' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/:id/resume', (req: Request, res: Response) => {
  try {
    const session = sessionQueries.getById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.status !== 'paused') {
      return res.status(400).json({ error: 'Session is not paused' });
    }
    orchestrator.resumeSession(req.params.id);
    sessionManager.updateStatus(req.params.id, 'running');
    res.json({ message: 'Session resumed' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/:id/stop', (req: Request, res: Response) => {
  try {
    orchestrator.stopSession(req.params.id);
    res.json({ message: 'Session stop requested' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/:id/kill', (req: Request, res: Response) => {
  try {
    orchestrator.killSession(req.params.id);
    res.json({ message: 'Session killed' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Messages
router.get('/:id/messages', (req: Request, res: Response) => {
  try {
    const { type, status, fromAgent, toAgent, limit, offset } = req.query;
    const messages = messagePool.getBySession(req.params.id, {
      type: type as string,
      status: status as string,
      fromAgent: fromAgent as string,
      toAgent: toAgent as string,
      limit: limit ? parseInt(limit as string) : undefined,
      offset: offset ? parseInt(offset as string) : undefined,
    });
    res.json({ data: messages });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/:id/messages', (req: Request, res: Response) => {
  try {
    const { content, to_agent, type } = req.body as {
      content: string;
      to_agent?: string;
      type?: string;
    };

    if (!content) return res.status(400).json({ error: 'content is required' });

    // System commands are intercepted by the orchestrator
    if (content.startsWith('/')) {
      orchestrator.postUserMessage(
        req.params.id,
        content,
        to_agent || 'ceo',
        type || 'user_command',
      );
      return res.json({ message: 'Command queued' });
    }

    orchestrator.postUserMessage(
      req.params.id,
      content,
      to_agent || 'ceo',
      type || 'user_command',
    );
    res.json({ message: 'Message queued' });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Stats
router.get('/:id/stats', (req: Request, res: Response) => {
  try {
    const session = sessionQueries.getById(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    const stats = logQueries.getSessionStats(req.params.id);
    const agentStatuses = orchestrator.getAgentStatus(req.params.id);
    res.json({
      data: {
        session,
        execution: stats,
        agentStatuses,
      },
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
