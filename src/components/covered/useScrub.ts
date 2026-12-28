import { MouseEvent, PointerEvent, useEffect, useRef } from 'react';
import { useSize } from '../../hooks/useSize';

interface HeldPaper {
  node: HTMLElement;
  transform: string;
  scale: number;
}

// A paper can be midway between slots when caught. Freeze its entire current pose,
// including the separate translate and scale used for small screens and short stacks.
function holdPaper(node: HTMLElement): HeldPaper {
  const style = getComputedStyle(node);
  const transform = style.transform === 'none' ? '' : style.transform;
  const scale = parseFloat(style.scale) || 1;
  const translate = style.translate;
  node.removeAttribute('data-dropping');
  node.setAttribute('data-held', '');
  node.style.translate = translate || 'none';
  node.style.scale = String(scale);
  node.style.transform = transform || 'none';
  return { node, transform, scale };
}

function follow({ node, transform, scale }: HeldPaper, dx: number, dy: number) {
  // Scale is applied outside the transform. Compensate so a pixel always moves a pixel.
  node.style.transform = `translate3d(${dx / scale}px,${dy / scale}px,0) ${transform}`;
  node.style.setProperty('--lean', `${2.5 * Math.tanh(dx / 42)}deg`);
}

const drops = new WeakMap<HTMLElement, number>();

function dropPaper({ node }: HeldPaper) {
  node.removeAttribute('data-held');
  node.setAttribute('data-dropping', '');
  for (const prop of ['translate', 'scale', 'transform', '--lean']) node.style.removeProperty(prop);
  // Once back at its slot it should use the regular stamp and travel delays again.
  // A tap or reduced motion can leave no transitionend event.
  window.clearTimeout(drops.get(node));
  drops.set(node, window.setTimeout(() => node.removeAttribute('data-dropping'), 280));
}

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
  paper: HeldPaper | null;
  undoPress: (() => void) | void;
}

/** Grabbing paper or the date moves it by the distance dragged. A tap on the graph seeks. */
export function useScrub(index: number, last: number, change: (day: number) => void, stop?: () => (() => void) | void) {
  const [track, { width: trackWidth }] = useSize<HTMLDivElement>({ width: 320, height: 100 });
  const cursor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pull = useRef<Pull | null>(null);
  const dragged = useRef(false);

  function release() {
    if (!pull.current) return;
    pull.current.surface.removeAttribute('data-fast');
    if (pull.current.paper) dropPaper(pull.current.paper);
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

  function cancel(p: Pull) {
    if (p.undoPress) p.undoPress();
    else if (p.active) change(p.start);
    release();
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
        const undoPress = stop?.();
        const { left, width } = track.current!.getBoundingClientRect();
        const step = width / last;
        if (!step) return;
        dragged.current = false;
        const chart = !!target.closest('.time-chart');
        const relative = !chart || cursor.current!.contains(target);
        e.currentTarget.setAttribute('data-pointer', '');
        const node = target.closest<HTMLElement>('.paper');
        const paper = node ? holdPaper(node) : null;
        const p = pull.current = {
          id: e.pointerId, x: e.clientX, y: e.clientY, start: index,
          day: index, lastTurn: -Infinity, surface: e.currentTarget, paper,
          left: relative ? e.clientX - index * step : left, step, chart, active: false, undoPress,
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
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        // Let the browser own a vertical gesture, even if the thumb wanders sideways later.
        if (!p.active && e.pointerType === 'touch' && Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) {
          return cancel(p);
        }
        if (p.paper) follow(p.paper, dx, dy);
        if (p.active) return move(e, p);
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) take(e, p);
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
        cancel(p);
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
