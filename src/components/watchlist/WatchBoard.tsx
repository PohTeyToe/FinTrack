import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { priceHistory, sampleDates } from '../../data/sampleData';
import { RootState } from '../../store/store';
import { removeFromWatchlist } from '../../store/watchlistSlice';
import { formatCurrency, formatPercent, parseDay, toDayString } from '../../utils/formatters';
import { shortDay } from '../../utils/shortDay';
import { Button, useNotice } from '../common';
import { StockMiniChart } from '../charts';
import { AddStockModal } from '../portfolio';
import DragStrip from '../strip/DragStrip';

const TOP = 14;
const LABEL_HEIGHT = 15;

const stillness = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Rows that change places glide there instead of jumping */
const useGlide = (order: string) => {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const before = tops.current;
    tops.current = new Map();
    for (const row of Array.from(list.current?.children ?? []) as HTMLElement[]) {
      const id = row.dataset.id!;
      const from = before.get(id);
      tops.current.set(id, row.offsetTop);
      if (from !== undefined && from !== row.offsetTop && row.animate && !stillness()) {
        row.animate([{ transform: `translateY(${from - row.offsetTop}px)` }, { transform: 'none' }], {
          duration: 260,
          easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
        });
      }
    }
  }, [order]);
  return list;
};

/** Labels in order down the right side, pushed apart where lines end close together */
const spread = (wanted: number[], low: number, high: number) => {
  const placed: number[] = [];
  wanted.forEach((y, i) => { placed[i] = Math.max(y, i ? placed[i - 1] + LABEL_HEIGHT : low); });
  for (let i = placed.length - 1; i >= 0; i--) {
    placed[i] = Math.min(placed[i], i === placed.length - 1 ? high : placed[i + 1] - LABEL_HEIGHT);
  }
  return placed;
};

const WatchBoard = ({ onAddStock }: { onAddStock: () => void }) => {
  const items = useSelector((state: RootState) => state.watchlist.items);
  const dispatch = useDispatch();
  const announce = useNotice();
  const [symbolToAdd, setSymbolToAdd] = useState<string>();
  const [focused, setFocused] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const today = toDayString(new Date());
  const dates = useMemo(() => sampleDates(parseDay(today), '1M'), [today]);

  // The close the move is counted from. The one before the latest gives the day's own move.
  const lastChoice = dates.length - 2;
  const [chosen, setChosen] = useState<number | null>(null);
  const from = Math.min(chosen ?? lastChoice, lastChoice);
  const isToday = from === lastChoice;

  const ranked = useMemo(() => items
    .map((item) => {
      const prices = priceHistory(item.symbol).slice(-dates.length);
      return { item, prices, move: (item.currentPrice / prices[from] - 1) * 100 };
    })
    .sort((a, b) => b.move - a.move), [items, dates, from]);
  const list = useGlide(ranked.map(({ item }) => item.id).join());

  const when = isToday ? 'today' : `since ${shortDay(dates[from])}`;
  const said = (move: number) => (move === 0 ? 'unchanged' : `${move > 0 ? 'up' : 'down'} ${formatPercent(Math.abs(move), false)}`);
  const leader = ranked[0];
  const trailer = ranked[ranked.length - 1];
  const widest = Math.max(...ranked.map(({ move }) => Math.abs(move)), 0.01);
  const up = ranked.filter(({ move }) => move > 0).length;
  const down = ranked.filter(({ move }) => move < 0).length;
  const average = ranked.length ? ranked.reduce((sum, { move }) => sum + move, 0) / ranked.length : 0;

  return (
    <section className="hero" aria-label="Watched stocks">
      <div className="hero-head is-stacked">
        <h2 className="headline">
          {!leader ? 'You are not watching any stocks.' : (
            <>
              <b>{leader.item.symbol}</b>{' '}
              {ranked.length === 1 ? 'is' : leader.move < 0 ? 'fell the least,' : 'leads your watchlist,'} <span className="whitespace-nowrap">{said(leader.move)}</span>{' '}
              <span className="whitespace-nowrap">{when}.</span>
            </>
          )}
        </h2>
        <Button size="lg" onClick={onAddStock}>Add to Watchlist</Button>
      </div>
      <p className="hero-note">
        {ranked.length > 1
          ? `${trailer.item.symbol} is last, ${said(trailer.move)}. Best move first, at sample prices.`
          : leader ? 'Add another stock to give it some company.' : 'Pick from twelve stocks at sample prices.'}
      </p>

      {ranked.length === 0 ? (
        <>
        <div className="empty-slip is-short">
          <p className="empty-figure">Your watchlist is empty</p>
          <p>Each stock you add gets its own strip here, ordered by how it moved.</p>
          <button type="button" className="link" onClick={onAddStock}>Add stocks you want to track →</button>
        </div>
        <div className="watch-ghosts" aria-hidden="true"><i /><i /><i /></div>
        </>
      ) : (
        <>
          <ol ref={list} className="watch-rows" aria-label={`Best move ${when} first`}>
            {ranked.map(({ item, move }) => (
              <li
                key={item.id}
                data-id={item.id}
                className="watch-row"
                onMouseEnter={() => setFocused(item.symbol)}
                onMouseLeave={() => setFocused(null)}
              >
                <span
                  className="watch-ink"
                  style={{ transform: `scaleX(${Math.abs(move) / widest})`, background: move >= 0 ? '#84e3ad' : '#ff9fc6' }}
                />
                <div className="min-w-0">
                  <p className="text-lg font-extrabold leading-tight">{item.symbol}</p>
                  <p className="narrow truncate text-sm sm:[font-stretch:100%]">{item.name}</p>
                </div>
                <div className="hidden text-center md:block">
                  <StockMiniChart symbol={item.symbol} className="h-9 w-28" />
                </div>
                <p className="hidden text-right font-semibold sm:block">{formatCurrency(item.currentPrice)}</p>
                <div className="text-right">
                  <p className="narrow text-xl font-extrabold leading-tight">{formatPercent(move)}</p>
                  <p className="text-sm sm:hidden">{formatCurrency(item.currentPrice)}</p>
                  <p className="hidden text-sm sm:block">{when}</p>
                </div>
                <div className="flex">
                  <button
                    type="button"
                    onClick={() => setSymbolToAdd(item.symbol)}
                    aria-label={`Add ${item.symbol} to portfolio`}
                    title="Add to portfolio"
                    className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink hover:text-paper"
                  >
                    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden="true">
                      <path d="M8 2v12M2 8h12" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => announce(`Removed ${item.symbol} from your watchlist.`, () => dispatch(removeFromWatchlist(item.id)))}
                    aria-label={`Remove ${item.symbol} from watchlist`}
                    title="Remove from watchlist"
                    className="remove"
                  >
                    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden="true">
                      <path d="M3 3l10 10M13 3L3 13" />
                    </svg>
                  </button>
                </div>
              </li>
            ))}
          </ol>

          <div className="hero-card">
            <div className="worth">
              <p>{isToday ? 'Moves over the latest trading day.' : `Moves since the ${shortDay(dates[from])} close.`}</p>
              <p className="hidden text-muted sm:block">Drag to count from another day.</p>
            </div>
            <dl className="sums">
              <div><dt>Watching</dt><dd>{ranked.length} {ranked.length === 1 ? 'stock' : 'stocks'}</dd></div>
              <div><dt>Gainers / Losers</dt><dd>{up} up, {down} down</dd></div>
              <div><dt>{isToday ? 'Avg. Day Change' : 'Avg. Change'}</dt><dd>{formatPercent(average)}</dd></div>
            </dl>
            <DragStrip
              count={dates.length - 1}
              beyond={1}
              labelRoom={62}
              index={from}
              onChange={(next) => { setTouched(true); setChosen(next); }}
              label="Compare since"
              valueText={leader ? `${isToday ? 'Today' : `Since ${shortDay(dates[from])}`}: ${ranked.map(({ item, move }) => `${item.symbol} ${formatPercent(move)}`).join(', ')}` : ''}
              knob={isToday ? 'Today' : shortDay(dates[from])}
              ticks={dates.slice(0, -1).map((date, index) => ({ index, text: shortDay(date) })).filter(({ index }) => index % 5 === 0)}
              hint={touched ? undefined : 'Drag back in time'}
              className="day-strip race-strip"
            >
              {({ x, width, floor }) => {
                const moves = ranked.map(({ prices }) => prices.map((price) => (price / prices[from] - 1) * 100));
                const high = Math.max(0.5, ...moves.flat());
                const low = Math.min(-0.5, ...moves.flat());
                const y = (move: number) => TOP + ((high - move) / (high - low)) * (floor - TOP - 6);
                const end = dates.length - 1;
                // Where there is no room for every name, the first and the last keep theirs
                const fit = Math.max(2, Math.floor((floor - TOP) / LABEL_HEIGHT) + 1);
                const named = ranked.map((_, i) => i).filter((i) => i < Math.ceil(fit / 2) || i >= ranked.length - Math.floor(fit / 2));
                const labels = spread(named.map((i) => y(ranked[i].move)), TOP, floor);
                const path = (line: number[], a: number, b: number) =>
                  line.slice(a, b + 1).map((move, i) => `${i ? 'L' : 'M'}${x(a + i).toFixed(1)} ${y(move).toFixed(1)}`).join('');
                return (
                  <>
                    <line x1={0} x2={width} y1={y(0)} y2={y(0)} className="strip-zero" />
                    {ranked.map(({ item, move }, i) => (
                      <g key={item.id} opacity={focused && focused !== item.symbol ? 0.22 : 1} className={move >= 0 ? 'text-gain' : 'text-loss'}>
                        <path d={path(moves[i], 0, from)} className="strip-line-later" />
                        <path d={path(moves[i], from, end)} fill="none" stroke="currentColor" strokeWidth={focused === item.symbol ? 4.5 : 3} strokeLinejoin="round" />
                        {named.includes(i) && (
                          <text x={x(end) + 8} y={labels[named.indexOf(i)] + 4} className="race-label" fill="currentColor">{item.symbol}</text>
                        )}
                      </g>
                    ))}
                    <circle cx={x(from)} cy={y(0)} r={7} className="strip-dot" />
                  </>
                );
              }}
            </DragStrip>
          </div>
        </>
      )}

      <AddStockModal isOpen={symbolToAdd !== undefined} onClose={() => setSymbolToAdd(undefined)} symbol={symbolToAdd} />
    </section>
  );
};

export default WatchBoard;
