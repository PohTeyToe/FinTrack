import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export const motionQuery = '(prefers-reduced-motion: no-preference)';

// Only a deliberate choice belongs in the calendar. Leaving during the run
// should open Holdings on the latest day, never on an intermediate frame.
export function useMonthPlayback(auto: boolean, enabled: boolean, last: number, saved: number | null) {
  const [choice, setChoice] = useState(saved);
  const [step, setStep] = useState<number | 'done' | null>(auto ? 0 : null);
  const [paused, setPaused] = useState(false);
  const [media] = useState(() => window.matchMedia?.(motionQuery));
  const [motion, setMotion] = useState(media?.matches);
  const canPlay = enabled && motion && last > 0;
  const playing = canPlay && typeof step === 'number';
  const index = Math.min(playing ? step : choice ?? last, last);
  const activatedAt = useRef(-Infinity);

  useLayoutEffect(() => {
    const update = () => setMotion(media.matches);
    media?.addEventListener?.('change', update);
    return () => media?.removeEventListener?.('change', update);
  }, [media]);

  useLayoutEffect(() => {
    // Reduced motion and single-day months go straight to the same answer.
    if (!canPlay && step !== null) setStep(enabled ? 'done' : null);
  }, [canPlay, enabled, step]);

  const choose = (day: number) => {
    setStep(null);
    setChoice(day);
  };
  const play = () => {
    setChoice(null);
    setPaused(false);
    setStep(0);
  };
  const toggle = () => {
    // One double press is one action, even when the button changes labels.
    const now = performance.now();
    if (now - activatedAt.current < 400) return;
    activatedAt.current = now;
    if (playing) setPaused(value => !value);
    else play();
  };
  // The wall calls back after the green and the count have reached this day.
  const advance = useCallback((finish: boolean) => {
    setStep(i => typeof i !== 'number' ? i : !finish && i < last ? i + 1 : 'done');
  }, [last]);

  return {
    index, choice, choose, play, paused: playing && paused,
    advance: playing ? advance : undefined,
    control: canPlay ? { label: playing ? paused ? 'Resume' : 'Pause' : 'Play again', toggle } : undefined,
    finished: enabled && step === 'done',
  };
}
