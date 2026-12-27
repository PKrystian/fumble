import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const RESTORE_TIME = 4000;
const RETRY = 50;
const TAKEOVER = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;

export function useScrollMemory(
  scrollerId: string,
  keepsPosition: (from: string, to: string) => boolean,
): void {
  const { key, pathname, hash } = useLocation();
  const navigation = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const current = useRef({ key, pathname });

  useEffect(() => {
    const scroller = document.getElementById(scrollerId);
    if (!scroller) return;
    const remember = () => positions.current.set(current.current.key, scroller.scrollTop);
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => scroller.removeEventListener('scroll', remember);
  }, [scrollerId]);

  useLayoutEffect(() => {
    const previous = current.current;
    current.current = { key, pathname };
    if (previous.pathname === pathname || keepsPosition(previous.pathname, pathname))
      return;
    const scroller = document.getElementById(scrollerId);
    if (!scroller) return;
    const target = navigation === 'POP' && !hash ? (positions.current.get(key) ?? 0) : 0;
    scroller.scrollTop = target;
    scroller.scrollLeft = 0;
    if (!target) return;

    const deadline = Date.now() + RESTORE_TIME;
    const stop = () => {
      clearInterval(timer);
      for (const event of TAKEOVER) scroller.removeEventListener(event, stop);
    };
    const timer = setInterval(() => {
      if (Math.abs(scroller.scrollTop - target) > 1) scroller.scrollTop = target;
      if (Math.abs(scroller.scrollTop - target) <= 1 || Date.now() > deadline) stop();
    }, RETRY);
    for (const event of TAKEOVER)
      scroller.addEventListener(event, stop, { passive: true });
    return stop;
  }, [key, pathname, hash, navigation, scrollerId, keepsPosition]);
}
