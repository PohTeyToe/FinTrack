import { RefObject, useEffect, useState } from 'react';

/** Height of the band above the pinned chart that says how much is under it */
const BAND = 36;

/**
 * Keeps slips readable above the chart that stays at the bottom of the screen. A slip whose text would
 * be cut through is left out and counted as one more below. Also tells the page how tall the chart
 * is, so that a slip reached by keyboard scrolls clear of it.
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
      }));
      const covered = boxes.some(({ text }) => text > top + 1);
      const edge = covered ? top - BAND : top + 1;
      let under = 0;
      papers.forEach((paper, i) => {
        const cut = boxes[i].text > edge ? 'text' : boxes[i].bottom > edge + 6 ? 'foot' : '';
        if (cut === 'text') under++;
        if ((paper.dataset.cut ?? '') !== cut) paper.dataset.cut = cut;
      });
      setMore(under);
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
      root.removeEventListener('transitionend', soon);
      observer.disconnect();
      docking.disconnect();
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', measure);
    };
  }, [section, slips, layout]);

  return more;
};
