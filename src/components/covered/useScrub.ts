import { MouseEvent, PointerEvent, useEffect, useRef } from 'react';

interface Pull {
  id: number;
  x: number;
  y: number;
  start: number;
  day: number;
  left: number;
  step: number;
  active: boolean;
}

/** Grab the date anywhere on its handle. A tap on the ruler seeks to that day. */
export function useScrub(index: number, last: number, change: (day: number) => void) {
  const track = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pull = useRef<Pull | null>(null);

  function release() {
    cursor.current?.style.removeProperty('transform');
    pull.current = null;
  }

  useEffect(() => {
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, []);

  function move(e: PointerEvent, p: Pull) {
    const position = Math.max(0, Math.min(last, (e.clientX - p.left) / p.step));
    cursor.current!.style.transform = `translate3d(${position * p.step}px,0,0)`;
    const day = Math.round(position);
    if (day === p.day) return;
    p.day = day;
    change(day);
  }

  return {
    track, cursor, input,
    handlers: {
      onKeyDownCapture(e: React.KeyboardEvent) {
        e.currentTarget.removeAttribute('data-pointer');
      },
      onBlurCapture(e: React.FocusEvent) {
        e.currentTarget.removeAttribute('data-pointer');
      },
      onMouseDown(e: MouseEvent) { e.preventDefault(); },
      onPointerDown(e: PointerEvent) {
        if (!last || e.button !== 0 || pull.current || e.isPrimary === false) return;
        const { left, width } = track.current!.getBoundingClientRect();
        const step = width / last;
        if (!step) return;
        e.currentTarget.setAttribute('data-pointer', '');
        const relative = cursor.current!.contains(e.target as Node);
        const p = pull.current = {
          id: e.pointerId, x: e.clientX, y: e.clientY, start: index, day: index,
          left: relative ? e.clientX - index * step : left, step, active: e.pointerType === 'mouse',
        };
        e.currentTarget.setPointerCapture?.(p.id);
        if (p.active) {
          input.current?.focus({ preventScroll: true });
          move(e, p);
        }
      },
      onPointerMove(e: PointerEvent) {
        const p = pull.current;
        if (p?.id !== e.pointerId) return;
        if (e.pointerType === 'mouse' && !e.buttons) return release();
        if (!p.active) {
          const dx = Math.abs(e.clientX - p.x);
          const dy = Math.abs(e.clientY - p.y);
          if (dy > 6 && dy >= dx) return release();
          if (dx < 4) return;
          p.active = true;
          input.current?.focus({ preventScroll: true });
        }
        move(e, p);
      },
      onPointerUp(e: PointerEvent) {
        const p = pull.current;
        if (p?.id !== e.pointerId) return;
        move(e, p);
        release();
      },
      onPointerCancel(e: PointerEvent) {
        const p = pull.current;
        if (p?.id !== e.pointerId) return;
        if (p.day !== p.start) change(p.start);
        release();
      },
      onLostPointerCapture(e: PointerEvent) {
        if (e.target === e.currentTarget && e.pointerId === pull.current?.id) release();
      },
    },
  };
}
