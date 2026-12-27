import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { usePinned } from '../../hooks/usePinned';
import { useToday } from '../../hooks/useToday';
import { priceHistory, sampleDates } from '../../data/sampleData';
import { RootState } from '../../store/store';
import { removeFromWatchlist } from '../../store/watchlistSlice';
import { formatCurrency, formatPercent, parseDay } from '../../utils/formatters';
import { keepFocus } from '../../utils/keepFocus';
import { shortDay } from '../../utils/shortDay';
import { Button, useNotice } from '../common';
import { StockMiniChart } from '../charts';
import { AddStockModal } from '../portfolio';
import DragStrip from '../strip/DragStrip';
import MoreBelow from '../strip/MoreBelow';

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
  const today = useToday();
  const dates = useMemo(() => sampleDates(parseDay(today), '1M'), [today]);

  // The close the move is counted from. The one before the latest gives the day's own move.
  const lastChoice = dates.length - 2;
  const [chosen, setChosen] = useState<number | null>(null);
  const from = Math.min(chosen ?? lastChoice, lastChoice);
  const isLatest = from === lastChoice;

  const ranked = useMemo(() => items
    .map((item) => {
      const prices = priceHistory(item.symbol).slice(-dates.length);
      if (prices[from]) return { item, prices, move: (item.currentPrice / prices[from] - 1) * 100 };
      // Without a history there is only the day's own move
      return { item, prices: [], move: isLatest ? item.dailyChangePercent : null };
    })
    .sort((a, b) => (b.move ?? -Infinity) - (a.move ?? -Infinity)), [items, dates, from, isLatest]);
  const moved = ranked.filter((row): row is typeof row & { move: number } => row.move !== null);
  const drawn = moved.filter(({ prices }) => prices.length > 0);
  const list = useGlide(ranked.map(({ item }) => item.id).join());

  const latest = dates[dates.length - 1];
  // On a weekend the latest prices are from Friday
  const isToday = isLatest && latest === today;
  const when = isToday ? 'today' : isLatest ? 'latest trading day' : `since ${shortDay(dates[from])}`;
  const said = (move: number) => (move === 0 ? 'unchanged' : `${move > 0 ? 'up' : 'down'} ${formatPercent(Math.abs(move), false)}`);
  const leader = moved[0];
  const trailer = moved[moved.length - 1];
  const widest = Math.max(...moved.map(({ move }) => Math.abs(move)), 0.01);
  const up = moved.filter(({ move }) => move > 0).length;
  const down = moved.filter(({ move }) => move < 0).length;
  const average = moved.length ? moved.reduce((sum, { move }) => sum + move, 0) / moved.length : 0;

  const section = useRef<HTMLElement>(null);
  const under = usePinned(section, '.watch-row', `${ranked.length} ${from}`);

  return (
    <section ref={section} className="hero" aria-label="Watched stocks">
      <div className="hero-head is-stacked">
        <h2 className="headline">
          {!ranked.length ? 'You are not watching any stocks.' : !leader ? 'No history for this day.' : (
            <>
              <b>{leader.item.symbol}</b>{' '}
              {moved.length === 1 ? 'is' : leader.move < 0 ? 'fell the least,' : 'leads your watchlist,'} <span className="whitespace-nowrap">{said(leader.move)}{isLatest && !isToday && '.'}</span>{' '}
              {(isToday || !isLatest) && <span className="whitespace-nowrap">{when}.</span>}
            </>
          )}
        </h2>
        <Button size="lg" data-add onClick={onAddStock}>Add to Watchlist</Button>
      </div>
      <p className="hero-note">
        {moved.length > 1
          ? `${isLatest && !isToday ? `On the latest trading day, ${shortDay(latest)}. ` : ''}${trailer.item.symbol} is last, ${said(trailer.move)}. Made-up prices, every weekday.`
          : ranked.length ? 'Add another stock to give it some company.' : 'Pick from twelve stocks at made-up prices.'}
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
          <ol ref={list} className="watch-rows" aria-label="Best move first">
            {ranked.map(({ item, move }) => (
              <li
                key={item.id}
                data-id={item.id}
                className="watch-row"
                onMouseEnter={() => setFocused(item.symbol)}
                onMouseLeave={() => setFocused(null)}
              >
                <div className="watch-name min-w-0">
                  <p className="text-lg font-extrabold leading-tight">{item.symbol}</p>
                  <p className="narrow truncate text-sm sm:[font-stretch:100%]">{item.name}</p>
                </div>
                {/* Gains grow to the right of the middle line, losses to the left */}
                <div className="watch-bar" aria-hidden="true">
                  {move !== null && move !== 0 && (
                    <span data-side={move > 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(move) / widest) * 50}%` }} />
                  )}
                </div>
                <div className="watch-month">
                  <StockMiniChart symbol={item.symbol} className="h-5 w-20 lg:h-9 lg:w-28" />
                </div>
                <p className="hidden text-right font-semibold lg:block">{formatCurrency(item.currentPrice)}</p>
                <div className="watch-move text-right">
                  {move === null ? (
                    <p className="text-sm">No history for this day</p>
                  ) : (
                    <p className="narrow text-xl font-extrabold leading-tight">{formatPercent(move)}</p>
                  )}
                  <p className="text-sm lg:hidden">{formatCurrency(item.currentPrice)}</p>
                  {move !== null && <p className="hidden text-sm lg:block">{when}</p>}
                </div>
                <div className="watch-actions flex">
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
                    onClick={(event) => keepFocus(event.currentTarget, () =>
                      announce(`Removed ${item.symbol} from your watchlist.`, () => dispatch(removeFromWatchlist(item.id))))}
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

          <MoreBelow count={under} name={['stock', 'stocks']} />
          <div className="hero-card no-play">
            <div className="worth">
              <p>{isLatest ? `Moves over the latest trading day, ${shortDay(latest)}.` : `Moves since the ${shortDay(dates[from])} close.`}</p>
              <p className="hidden text-muted sm:block">Drag to count from another day.</p>
            </div>
            <dl className="sums">
              <div><dt>Watching</dt><dd>{ranked.length} {ranked.length === 1 ? 'stock' : 'stocks'}</dd></div>
              <div><dt>Gainers / Losers</dt><dd>{up} up, {down} down</dd></div>
              <div><dt>{isLatest ? 'Avg. Day Change' : 'Avg. Change'}</dt><dd>{formatPercent(average)}</dd></div>
            </dl>
            <DragStrip
              count={dates.length - 1}
              beyond={1}
              labelRoom={62}
              index={from}
              onChange={(next) => { setTouched(true); setChosen(next); }}
              label="Compare since"
              valueText={leader ? `${isToday ? 'Today' : isLatest ? 'Latest trading day' : `Since ${shortDay(dates[from])}`}: ${moved.map(({ item, move }) => `${item.symbol} ${formatPercent(move)}`).join(', ')}` : ''}
              knob={isToday ? 'Today' : isLatest ? 'Latest' : shortDay(dates[from])}
              ticks={dates.slice(0, -1).map((date, index) => ({ index, text: shortDay(date) })).filter(({ index }) => index % 5 === 0)}
              hint={touched ? undefined : 'Drag back in time'}
              className="day-strip race-strip"
            >
              {({ x, width, floor }) => {
                const moves = drawn.map(({ prices }) => prices.map((price) => (price / prices[from] - 1) * 100));
                const high = Math.max(0.5, ...moves.flat());
                const low = Math.min(-0.5, ...moves.flat());
                const y = (move: number) => TOP + ((high - move) / (high - low)) * (floor - TOP - 6);
                const end = dates.length - 1;
                // Where there is no room for every name, the first and the last keep theirs
                const fit = Math.max(2, Math.floor((floor - TOP) / LABEL_HEIGHT) + 1);
                const named = drawn.map((_, i) => i).filter((i) => i < Math.ceil(fit / 2) || i >= drawn.length - Math.floor(fit / 2));
                const labels = spread(named.map((i) => y(drawn[i].move)), TOP, floor);
                const path = (line: number[], a: number, b: number) =>
                  line.slice(a, b + 1).map((move, i) => `${i ? 'L' : 'M'}${x(a + i).toFixed(1)} ${y(move).toFixed(1)}`).join('');
                return (
                  <>
                    <line x1={0} x2={width} y1={y(0)} y2={y(0)} className="strip-zero" />
                    {drawn.map(({ item, move }, i) => (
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
