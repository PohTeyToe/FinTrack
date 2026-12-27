import { KeyboardEvent, PointerEvent, ReactNode, useRef } from 'react';
import { useSize } from '../../hooks/useSize';

export interface StripScale {
  /** Horizontal position of a point */
  x: (index: number) => number;
  width: number;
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
  /** SVG drawn behind the hand */
  children: (scale: StripScale) => ReactNode;
}

const AXIS = 40;
const TICK_ROOM = 56;

/**
 * A chart you drag. Pressing anywhere moves the knob there, so a thumb never has to hit a small
 * target, and a range input inside carries the keyboard and screen readers.
 */
const DragStrip = ({
  count, index, onChange, label, valueText, knob, knobWidth = 80, inset = knobWidth / 2, ticks, hint, onHoverEnd, beyond = 0, labelRoom = 0,
  className = '', children,
}: DragStripProps) => {
  const [ref, { width, height }] = useSize<HTMLDivElement>({ width: 1000, height: 160 });
  const input = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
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
  const stop = () => { dragging.current = false; };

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
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        input.current?.focus({ preventScroll: true });
        moveTo(event);
      }}
      onPointerMove={(event) => {
        if (dragging.current || (onHoverEnd && event.pointerType === 'mouse')) moveTo(event);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      // A lifted finger also leaves, but the day it chose stays
      onPointerLeave={(event) => { if (!dragging.current && event.pointerType === 'mouse') onHoverEnd?.(); }}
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
        {children({ x, width, floor: height - AXIS })}
        {ticks.map(({ index: i, text }) =>
          Math.abs(x(i) - knobLeft - knobWidth / 2) < knobWidth / 2 + TICK_ROOM / 2 || (hint && index === last && x(i) > x(last) - knobWidth / 2 - 175 && x(i) < x(last)) ? null : (
            <text key={i} x={x(i)} y={height - 10} textAnchor="middle" className="strip-tick">{text}</text>
          )
        )}
        <line x1={x(index)} x2={x(index)} y1={0} y2={height - 28} className="strip-hand" />
      </svg>
      {hint && index === last && (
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
