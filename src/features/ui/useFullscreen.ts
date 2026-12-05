import { useEffect, useState, type RefObject } from 'react';

export function useFullscreen(target: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const onChange = () => setActive(document.fullscreenElement === target.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [target]);
  const toggle = () => {
    const request = active
      ? document.exitFullscreen()
      : target.current!.requestFullscreen();
    void request.catch(() => undefined);
  };
  return { supported: Boolean(document.fullscreenEnabled), active, toggle };
}
