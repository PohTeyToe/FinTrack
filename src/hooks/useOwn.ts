import { useCallback, useSyncExternalStore } from 'react';
import { books } from '../store/store';
import { useNotice } from '../components/common/Notice';

/** Which book is open: the example or the visitor's own */
export const useBook = () => useSyncExternalStore(books.subscribe, books.open);

/**
 * Adds something of the visitor's own. It never goes into the example: the first one opens their own
 * book, and taking it back closes that again.
 */
export const useOwn = () => {
  const announce = useNotice();
  return useCallback((text: string, change: () => void) => {
    const fromExample = books.open() === 'example';
    announce(fromExample ? `${text} This is your own page now.` : text, () => {
      if (fromExample) books.turnTo('mine');
      change();
    }, fromExample ? () => books.turnTo('example') : undefined);
  }, [announce]);
};
