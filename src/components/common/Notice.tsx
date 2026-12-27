import { createContext, ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from 'react-redux';
import { replaceState, RootState, saving } from '../../store/store';

type Announce = (text: string, change: () => void) => void;

// Without a provider the change is still made, just not announced
const NoticeContext = createContext<Announce>((_, change) => change());

/** Makes a change and says what happened, with a button to undo it */
export const useNotice = () => useContext(NoticeContext);

const SHOWN_FOR_MS = 10_000;

export const NoticeProvider = ({ children }: { children: ReactNode }) => {
  const store = useStore<RootState>();
  const saved = useSyncExternalStore(saving.subscribe, saving.works);
  const [notice, setNotice] = useState<{ text: string; before: RootState } | null>(null);

  const announce = useCallback<Announce>((text, change) => {
    const before = store.getState();
    change();
    setNotice({ text, before });
  }, [store]);

  useEffect(() => {
    if (!notice) return;
    const close = () => setNotice(null);
    const timer = setTimeout(close, SHOWN_FOR_MS);
    // Undo brings back the whole earlier state, so it must not outlive the next change
    const unsubscribe = store.subscribe(close);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [notice, store]);

  // The note stands under the page instead of on it: whatever is fixed to the bottom moves up
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--dock', `${notice ? bar.current!.offsetHeight : 0}px`);
    return () => { root.removeProperty('--dock'); };
  }, [notice, saved]);

  const undo = () => {
    if (!notice) return;
    store.dispatch(replaceState(notice.before));
    document.getElementById('main')?.focus({ preventScroll: true }); // the button is gone
  };

  return (
    <NoticeContext.Provider value={announce}>
      {children}
      <div role="status">
        {notice && (
          <div ref={bar} className="notice">
            <div className="page flex items-center justify-between gap-5">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {notice.text}
                {!saved && ' This browser could not save it.'}
              </span>
              <button
                onClick={undo}
                className="-my-2 shrink-0 py-2 font-bold text-[#ffd22e] underline decoration-2 underline-offset-4 outline-[#ffd22e]"
              >
                Undo
              </button>
            </div>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
};
