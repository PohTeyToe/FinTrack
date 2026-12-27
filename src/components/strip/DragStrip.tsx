import { KeyboardEvent, PointerEvent, ReactNode, useRef } from 'react';
import { useSize } from '../../hooks/useSize';

export interface StripScale {
  /** Horizontal position of a point */
  x: (index: number) => number;
  width: number;
  /** Distance between two points, or the whole width when there is only one */
  step: number;
  /** Bottom of the drawing, above the dates */
  floor: number;
}

interface DragStripProps {
  count: number;
  index: number;
  onChange: (index: number) => void;
  /** Name of the slider and what it says at this point, for screen readers */
  label: string;
  valueText: string;
  /** Text on the knob */
  knob: ReactNode;
  knobWidth?: number;
  /** Space before the first point. A knob wider than this stops at the edge while its line goes on */
  inset?: number;
  ticks: { index: number; text: string }[];
  /** Shown beside the knob until it is first moved */
  hint?: string;
  /** Points to the right that are drawn but can't be chosen, and pixels kept free after them */
  beyond?: number;
  labelRoom?: number;
  /** Follow a mouse that is only passing over, and call this when it leaves */
  onHoverEnd?: () => void;
  className?: string;
  /** Called on every press, also one that leaves the point as it is */
  onPress?: () => void;
  /** SVG drawn behind the hand */
  children: (scale: StripScale) => ReactNode;
}

const AXIS = 40;
const TICK_ROOM = 56;
/** How far a finger moves before it is clear whether it drags or scrolls */
const SLOP = 8;

interface Press {
  id: number;
  x: number;
  y: number;
  /** Where the knob was, in case the browser takes the gesture over */
  from: number;
  dragging: boolean;
}

/**
 * A chart you drag. A press anywhere moves the knob there, so a thumb never has to hit a small target.
 * A finger has to tap or move sideways, because it may only be scrolling the page. A range input inside
 * carries the keyboard and screen readers.
 */
const DragStrip = ({
  count, index, onChange, label, valueText, knob, knobWidth = 80, inset = knobWidth / 2, ticks, hint, onHoverEnd, onPress, beyond = 0, labelRoom = 0,
  className = '', children,
}: DragStripProps) => {
  const [ref, { width, height }] = useSize<HTMLDivElement>({ width: 1000, height: 160 });
  const input = useRef<HTMLInputElement>(null);
  const press = useRef<Press | null>(null);
  const last = count - 1;
  const span = width - inset - Math.max(inset, labelRoom);
  const x = (i: number) => inset + (last + beyond > 0 ? i / (last + beyond) : 0.5) * span;

  const knobLeft = Math.max(0, Math.min(width - knobWidth, x(index) - knobWidth / 2));

  const moveTo = (event: PointerEvent) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left - inset) / span;
    const next = Math.max(0, Math.min(last, Math.round(share * (last + beyond))));
    if (next !== index) onChange(next);
  };
  const take = (event: PointerEvent) => {
    if (press.current) press.current.dragging = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    input.current?.focus({ preventScroll: true });
    moveTo(event);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || press.current) return;
    onPress?.();
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: index, dragging: false };
    if (event.pointerType === 'mouse') take(event);
  };
  const onPointerMove = (event: PointerEvent) => {
    const now = press.current;
    if (!now) {
      if (onHoverEnd && event.pointerType === 'mouse') moveTo(event);
      return;
    }
    if (now.id !== event.pointerId) return;
    if (now.dragging) return moveTo(event);
    const [dx, dy] = [Math.abs(event.clientX - now.x), Math.abs(event.clientY - now.y)];
    if (dx > SLOP && dx > dy) take(event);
  };
  const onPointerUp = (event: PointerEvent) => {
    const now = press.current;
    if (now?.id !== event.pointerId) return;
    const still = Math.hypot(event.clientX - now.x, event.clientY - now.y) <= SLOP;
    if (!now.dragging && still) take(event);
    press.current = null;
  };
  const onPointerCancel = (event: PointerEvent) => {
    const now = press.current;
    if (now?.id !== event.pointerId) return;
    if (now.dragging && now.from !== index) onChange(now.from);
    press.current = null;
  };

  // A chart in a grid of dates also answers the keys people try first on one
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { PageUp: 7, PageDown: -7 }[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(Math.max(0, Math.min(last, index + step)));
  };

  return (
    <div
      ref={ref}
      className={`strip ${className}`}
      // Otherwise the browser takes the focus away from the slider again after the press
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      // Taking a finger over from the drawing inside also says so, for the drawing
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget && event.pointerId === press.current?.id) press.current = null;
      }}
      onPointerLeave={(event) => { if (!press.current && event.pointerType === 'mouse') onHoverEnd?.(); }}
    >
      <input
        ref={input}
        type="range"
        min={0}
        max={last}
        value={index}
        onChange={(event) => onChange(Number(event.target.value))}
        onKeyDown={onKeyDown}
        aria-label={label}
        aria-valuetext={valueText}
      />
      <svg width={width} height={height} aria-hidden="true">
        {children({ x, width, step: last + beyond > 0 ? span / (last + beyond) : span, floor: height - AXIS })}
        {ticks.map(({ index: i, text }) =>
          Math.abs(x(i) - knobLeft - knobWidth / 2) < knobWidth / 2 + TICK_ROOM / 2 || (hint && index === last && x(i) > x(last) - knobWidth / 2 - 175 && x(i) < x(last)) ? null : (
            <text key={i} x={x(i)} y={height - 10} textAnchor="middle" className="strip-tick">{text}</text>
          )
        )}
        <line x1={x(index)} x2={x(index)} y1={0} y2={height - 28} className="strip-hand" />
      </svg>
      {hint && index === last && width > 270 && (
        <span className="strip-hint" style={{ right: width - x(last) + knobWidth / 2 + 10 }} aria-hidden="true">{hint} →</span>
      )}
      <span
        className={`strip-knob ${hint ? 'is-new' : ''}`}
        style={{ transform: `translateX(${knobLeft}px)`, width: knobWidth }}
        aria-hidden="true"
      >
        <i>‹</i>{knob}<i>›</i>
      </span>
    </div>
  );
};

export default DragStrip;
