import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage, Server } from 'http';
import type { WsEvent, WsEventType } from '../../shared/types';
import { createLogger } from './logger';

const log = createLogger('broadcaster');

class Broadcaster {
  private wss: WebSocketServer | null = null;
  private clients = new Set<WebSocket>();

  attach(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      log.info({ ip: req.socket.remoteAddress }, 'WebSocket client connected');
      this.clients.add(ws);

      ws.on('close', () => {
        this.clients.delete(ws);
        log.info('WebSocket client disconnected');
      });

      ws.on('error', (err) => {
        log.warn({ err: err.message }, 'WebSocket error');
        this.clients.delete(ws);
      });

      ws.on('message', (data) => {
        // Client messages are handled by the message route
        log.debug({ data: data.toString().slice(0, 100) }, 'WS message received (handled by routes)');
      });

      // Send a welcome ping
      ws.send(JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() }));
    });

    log.info('WebSocket server attached');
  }

  broadcast<T = unknown>(type: WsEventType, payload: T): void {
    const event: WsEvent<T> = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };
    const data = JSON.stringify(event);

    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(data);
        } catch (err) {
          log.warn({ err }, 'Failed to send to client');
          this.clients.delete(client);
        }
      }
    }
  }

  getClientCount(): number {
    return this.clients.size;
  }
}

export const broadcaster = new Broadcaster();
