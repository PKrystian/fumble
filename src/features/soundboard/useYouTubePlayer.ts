import { useEffect, useState, type RefObject } from 'react';
import {
  listenToPlayer,
  playerMessage,
  subscribeToPlayer,
  type PlayerState,
} from './playerApi';

export function useYouTubePlayer(
  frame: RefObject<HTMLIFrameElement | null>,
  widgetId: number,
  attempt = 0,
) {
  const [state, setState] = useState<PlayerState>('loading');
  useEffect(() => {
    const timeout = setTimeout(() => setState('blocked'), 20000);
    const polling = setInterval(() => {
      listenToPlayer(frame.current!, widgetId);
    }, 250);
    let subscribed = false;
    const onMessage = (event: MessageEvent) => {
      const message = playerMessage(event, frame.current!, widgetId);
      if (!message) return;
      if (!subscribed) {
        subscribeToPlayer(frame.current!, widgetId);
        subscribed = true;
      }
      if (message === 'handshake') listenToPlayer(frame.current!, widgetId);
      else {
        clearTimeout(timeout);
        clearInterval(polling);
        setState(message);
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      clearTimeout(timeout);
      clearInterval(polling);
      window.removeEventListener('message', onMessage);
    };
  }, [frame, widgetId, attempt]);
  return [state, setState] as const;
}
