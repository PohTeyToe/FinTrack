import { MouseEvent, PointerEvent, useEffect, useRef } from 'react';
import { useSize } from '../../hooks/useSize';

interface Pull {
  id: number;
  x: number;
  y: number;
  start: number;
  day: number;
  lastTurn: number;
  surface: Element;
  left: number;
  step: number;
  chart: boolean;
  active: boolean;
  paper: HTMLElement | null;
}

/** Grabbing paper or the date moves it by the distance dragged. A tap on the graph seeks. */
export function useScrub(index: number, last: number, change: (day: number) => void, stop?: () => void) {
  const [track, { width: trackWidth }] = useSize<HTMLDivElement>({ width: 320, height: 100 });
  const cursor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pull = useRef<Pull | null>(null);
  const dragged = useRef(false);

  function release() {
    if (!pull.current) return;
    pull.current.surface.removeAttribute('data-fast');
    pull.current.paper?.removeAttribute('data-held');
    pull.current.paper?.style.removeProperty('transform');
    cursor.current?.style.removeProperty('transform');
    pull.current = null;
  }

  useEffect(() => {
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, []);

  function move(e: PointerEvent, p: Pull) {
    const position = Math.max(0, Math.min(last, (e.clientX - p.left) / p.step));
    // Only the grip needs sub-day precision. Reprice and move paper on whole days.
    cursor.current!.style.transform = `translate3d(${position * p.step}px,0,0)`;
    const day = Math.round(position);
    if (day === p.day) return;
    // At a flick, several stamps would still be mid-air by the next change of day.
    // Keep up with the hand, then resume full stamp motion as the pull slows.
    p.surface.toggleAttribute('data-fast', e.timeStamp - p.lastTurn < 125);
    p.lastTurn = e.timeStamp;
    p.day = day;
    change(day);
  }

  function take(e: PointerEvent, p: Pull) {
    p.active = true;
    e.currentTarget.setPointerCapture?.(p.id);
    input.current?.focus({ preventScroll: true });
    move(e, p);
  }

  return {
    track, trackWidth, cursor, input,
    handlers: {
      onKeyDownCapture(e: React.KeyboardEvent) {
        e.currentTarget.removeAttribute('data-pointer');
      },
      onBlurCapture(e: React.FocusEvent) {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
          e.currentTarget.removeAttribute('data-pointer');
        }
      },
      onMouseDown(e: MouseEvent) {
        // Keep the range focused when the browser follows pointerdown with mousedown.
        if ((e.target as Element).closest('.time-chart')) e.preventDefault();
      },
      onPointerDown(e: PointerEvent) {
        const target = e.target as HTMLElement;
        if (!last || e.button !== 0 || pull.current || e.isPrimary === false ||
          !target.closest('.paper-wall, .time-chart')) return;
        const { left, width } = track.current!.getBoundingClientRect();
        const step = width / last;
        if (!step) return;
        stop?.();
        dragged.current = false;
        const chart = !!target.closest('.time-chart');
        const relative = !chart || cursor.current!.contains(target);
        e.currentTarget.setAttribute('data-pointer', '');
        const paper = target.closest('.paper')?.querySelector<HTMLElement>('.paper-face') ?? null;
        paper?.setAttribute('data-held', '');
        const p = pull.current = {
          id: e.pointerId, x: e.clientX, y: e.clientY, start: index,
          day: index, lastTurn: -Infinity, surface: e.currentTarget, paper,
          left: relative ? e.clientX - index * step : left, step, chart, active: false,
        };
        if (chart && e.pointerType === 'mouse') take(e, p);
        else if (!chart && e.pointerType === 'mouse') {
          // Preserve a tap on its button, even when the pointer leaves before the first move.
          (target.closest('button') ?? e.currentTarget).setPointerCapture?.(p.id);
        }
      },
      onPointerMove(e: PointerEvent) {
        const p = pull.current;
        if (p?.id !== e.pointerId) return;
        // A mouse released outside the window may return without a pointerup.
        if (e.pointerType === 'mouse' && !e.buttons) return release();
        if (p.paper) {
          // Give immediately under the finger, with resistance before a long pull leaves the desk.
          const dx = 44 * Math.tanh((e.clientX - p.x) / 44);
          p.paper.style.transform = `translate3d(${dx}px,-4px,0) rotate(${dx / 9}deg)`;
        }
        if (p.active) return move(e, p);
        const distance = Math.abs(e.clientX - p.x);
        if (distance > 6 && distance > Math.abs(e.clientY - p.y)) take(e, p);
      },
      onPointerUp(e: PointerEvent) {
        const p = pull.current;
        if (p?.id !== e.pointerId) return;
        if (p.active) move(e, p);
        else if (p.chart && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 7) {
          input.current?.focus({ preventScroll: true });
          move(e, p);
        }
        dragged.current = p.active;
        release();
      },
      onPointerCancel(e: PointerEvent) {
        const p = pull.current;
        if (p?.id !== e.pointerId) return;
        if (p.active) change(p.start);
        release();
      },
      onLostPointerCapture(e: PointerEvent) {
        if (e.target === e.currentTarget && e.pointerId === pull.current?.id) release();
      },
      onClickCapture(e: MouseEvent) {
        if (dragged.current && e.detail && (e.target as Element).closest('.paper-wall')) e.stopPropagation();
        dragged.current = false;
      },
    },
  };
}
