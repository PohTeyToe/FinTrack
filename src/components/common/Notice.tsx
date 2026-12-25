import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { useStore } from 'react-redux';
import { replaceState, RootState } from '../../store/store';

type Announce = (text: string, change: () => void) => void;

// Without a provider the change is still made, just not announced
const NoticeContext = createContext<Announce>((_, change) => change());

/** Makes a change and says what happened, with a button to undo it */
export const useNotice = () => useContext(NoticeContext);

const SHOWN_FOR_MS = 10_000;

export const NoticeProvider = ({ children }: { children: ReactNode }) => {
  const store = useStore<RootState>();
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
      <div role="status" className="fixed inset-x-4 bottom-4 z-50 flex justify-center pointer-events-none">
        {notice && (
          <div className="pointer-events-auto flex items-center gap-4 px-4 py-3 bg-dark-600 border border-dark-400 rounded-xl shadow-xl shadow-black/40 text-sm text-white animate-slide-up">
            <span className="min-w-0 [overflow-wrap:anywhere]">{notice.text}</span>
            <button
              onClick={() => store.dispatch(replaceState(notice.before))}
              className="font-semibold text-accent-light hover:text-white transition-colors"
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
};
