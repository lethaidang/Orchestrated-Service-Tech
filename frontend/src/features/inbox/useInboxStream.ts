import { useEffect, useEffectEvent, useState } from 'react';
import { getToken } from '../../shared/api/session';
import { readServerEvents } from './serverEvents';
import type { InboxEvent } from './types';

const RECONNECT_MS = 3000;

interface InboxStreamOptions {
  enabled: boolean;
  onEvent: (event: InboxEvent) => void;
  onConnected: () => void;
  onDisconnected: () => void;
  onReconnect: () => void;
  onUnauthorized: () => void;
}

/** Nhận tin trực tiếp. Dùng fetch thay cho EventSource vì EventSource không gửi được header đăng nhập. */
export function useInboxStream({ enabled, ...handlers }: InboxStreamOptions) {
  const [isLive, setIsLive] = useState(false);
  const onEvent = useEffectEvent(handlers.onEvent);
  const onConnected = useEffectEvent(handlers.onConnected);
  const onDisconnected = useEffectEvent(handlers.onDisconnected);
  const onReconnect = useEffectEvent(handlers.onReconnect);
  const onUnauthorized = useEffectEvent(handlers.onUnauthorized);

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = async () => {
      try {
        const response = await fetch('/api/v1/inbox/stream', {
          headers: { 'x-staff-token': getToken() },
          signal: abort.signal,
        });
        if (response.status === 401) return onUnauthorized();
        if (!response.ok || !response.body) throw new Error(`stream ${response.status}`);
        setIsLive(true);
        onConnected();
        await readServerEvents(response.body, (event) => onEvent(event as InboxEvent));
        throw new Error('stream closed');
      } catch {
        if (abort.signal.aborted) return;
        setIsLive(false);
        onDisconnected();
        retryTimer = setTimeout(() => {
          onReconnect();
          void connect();
        }, RECONNECT_MS);
      }
    };

    void connect();
    return () => {
      abort.abort();
      clearTimeout(retryTimer);
      setIsLive(false);
    };
  }, [enabled]);

  return isLive;
}
