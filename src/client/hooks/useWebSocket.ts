import { useEffect, useState, useCallback } from 'react';
import { wsClient } from '../lib/websocket';
import type { WsEventType } from '@shared/types';

export function useWebSocket() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    wsClient.connect((isConnected) => setConnected(isConnected));
    return () => {
      // Don't disconnect on unmount — keep single connection
    };
  }, []);

  const subscribe = useCallback(
    <T>(type: WsEventType | '*', handler: (payload: T) => void) => {
      return wsClient.on<T>(type, handler);
    },
    [],
  );

  return { connected, subscribe };
}
