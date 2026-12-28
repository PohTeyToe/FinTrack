import { useCallback, useLayoutEffect, useState } from 'react';

export const motionQuery = '(prefers-reduced-motion: no-preference)';

// Only a deliberate choice belongs in the calendar. Leaving during the run
// should open Holdings on the latest day, never on an intermediate frame.
export function useMonthPlayback(auto: boolean, enabled: boolean, last: number, saved: number | null) {
  const [choice, setChoice] = useState(saved);
  const [step, setStep] = useState<number | 'done' | null>(auto ? 0 : null);
  const [media] = useState(() => window.matchMedia?.(motionQuery));
  const [motion, setMotion] = useState(media?.matches);
  const canPlay = enabled && motion && last > 0;
  const playing = canPlay && typeof step === 'number';
  const index = Math.min(playing ? step : choice ?? last, last);

  useLayoutEffect(() => {
    const update = () => setMotion(media.matches);
    media?.addEventListener?.('change', update);
    return () => media?.removeEventListener?.('change', update);
  }, [media]);

  const choose = useCallback((day: number) => {
    setStep(null);
    setChoice(day);
  }, []);

  useLayoutEffect(() => {
    // Reduced motion and single-day months go straight to the same answer.
    if (!canPlay && step !== null) setStep(enabled ? 'done' : null);
    if (!playing) return;
    const stop = () => choose(index);
    window.addEventListener('keydown', stop, true);
    return () => window.removeEventListener('keydown', stop, true);
  }, [canPlay, enabled, playing, step, choose, index]);

  const play = () => {
    setChoice(null);
    setStep(0);
  };
  // The wall calls back after the green and the count have reached this day.
  const advance = useCallback(() => {
    setStep(i => typeof i !== 'number' ? i : i < last ? i + 1 : 'done');
  }, [last]);

  return {
    index, choice, choose, play, finished: enabled && step === 'done',
    advance: playing ? advance : undefined,
    replay: canPlay && !playing ? play : undefined,
  };
}
