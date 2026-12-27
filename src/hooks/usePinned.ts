import { RefObject, useEffect, useState } from 'react';

/** Height of the band above the pinned chart that says how much is under it */
export const BAND = 36;
/** The orange rim around the chart, which covers what is under it too */
const RIM = 8;

/**
 * Keeps slips readable above the chart that stays at the bottom of the screen. A slip whose text would
 * be cut through is left out and counted as one more below. Also tells the page how tall the chart
 * is, so that a slip reached by keyboard scrolls clear of it.
 *
 * A slip that holds the keyboard focus is never left out: it scrolls clear, and stays visible if it can't.
 *
 * A slip marks the part that must be whole with data-text. Without a mark all of it must be.
 */
export const usePinned = (section: RefObject<HTMLElement>, slips: string, layout: unknown) => {
  const [more, setMore] = useState(0);

  useEffect(() => {
    const root = section.current;
    const card = root?.querySelector<HTMLElement>('.hero-card');
    if (!root || !card) return;
    // On a low screen only the strip stays, see index.css
    const pinned = () => (card.offsetHeight ? card : card.querySelector<HTMLElement>('.strip')!);

    const check = () => {
      const top = pinned().getBoundingClientRect().top;
      const papers = Array.from(root.querySelectorAll<HTMLElement>(slips));
      const boxes = papers.map((paper) => ({
        bottom: paper.getBoundingClientRect().bottom,
        text: (paper.querySelector('[data-text]') ?? paper).getBoundingClientRect().bottom,
        date: paper.querySelector('.paper-date')?.getBoundingClientRect().bottom ?? 0,
      }));
      const covered = boxes.some(({ text }) => text > top - RIM);
      const edge = top - (covered ? BAND : RIM);
      let under = 0;
      papers.forEach((paper, i) => {
        const isFocused = paper.contains(document.activeElement) && document.activeElement!.matches(':focus-visible');
        const cut = isFocused ? '' : boxes[i].text > edge ? 'text' : boxes[i].date > edge ? 'date' : boxes[i].bottom > edge + 6 ? 'foot' : '';
        if (cut === 'text') under++;
        if ((paper.dataset.cut ?? '') !== cut) paper.dataset.cut = cut;
      });
      setMore(under);
    };

    // The browser scrolls a focused button into view, but knows nothing of the chart in front of it
    const clear = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const paper = target.closest<HTMLElement>(slips);
      if (paper && target.matches(':focus-visible')) {
        const { top, bottom } = paper.getBoundingClientRect();
        const over = bottom - (pinned().getBoundingClientRect().top - BAND - 8);
        if (over > 0) window.scrollBy({ top: over, behavior: 'instant' });
        else if (top < 16) window.scrollBy({ top: top - 16, behavior: 'instant' });
      }
      check();
    };

    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(check);
    };
    const measure = () => {
      root.style.setProperty('--pinned', `${pinned().offsetHeight}px`);
      soon();
    };
    measure();
    root.addEventListener('focusin', clear);
    root.addEventListener('focusout', soon);
    root.addEventListener('transitionend', soon); // papers glide to a new place
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    observer.observe(card.querySelector('.strip')!);
    // A message docking at the bottom moves the chart without a scroll, see Notice
    const docking = new MutationObserver(soon);
    docking.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('focusin', clear);
      root.removeEventListener('focusout', soon);
      root.removeEventListener('transitionend', soon);
      observer.disconnect();
      docking.disconnect();
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', measure);
    };
  }, [section, slips, layout]);

  return more;
};
