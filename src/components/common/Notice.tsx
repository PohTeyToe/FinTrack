import { createContext, ReactNode, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';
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

  return (
    <NoticeContext.Provider value={announce}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 top-3 z-50 flex justify-center">
        {notice && (
          <div className="notice">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {notice.text}
              {!saved && ' This browser could not save it.'}
            </span>
            <button
              onClick={() => store.dispatch(replaceState(notice.before))}
              className="-my-2 py-2 font-bold text-[#ffd22e] underline decoration-2 underline-offset-4 outline-[#ffd22e]"
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
};
