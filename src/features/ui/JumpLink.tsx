import type { AnchorHTMLAttributes, MouseEvent } from 'react';

interface JumpLinkProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href' | 'onClick'
> {
  target: string;
}

export function JumpLink({ target, ...props }: JumpLinkProps) {
  const jump = (event: MouseEvent) => {
    const section = document.getElementById(target);
    if (!section || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    window.history.replaceState(window.history.state, '', `#${target}`);
    if (!section.hasAttribute('tabindex')) section.tabIndex = -1;
    section.scrollIntoView({ block: 'start' });
    section.focus({ preventScroll: true });
  };
  return <a {...props} href={`#${target}`} onClick={jump} />;
}
