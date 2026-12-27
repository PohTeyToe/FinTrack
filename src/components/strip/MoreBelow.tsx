/** The edge above a pinned chart: how many slips are under it, and a way to them */
const MoreBelow = ({ count, name }: { count: number; name: [one: string, many: string] }) => (
  <div className="more-below" aria-hidden="true">
    {count > 0 && (
      <button type="button" tabIndex={-1} onClick={() => window.scrollBy({ top: window.innerHeight * 0.4 })}>
        {count} more {name[count === 1 ? 0 : 1]} ↓
      </button>
    )}
  </div>
);

export default MoreBelow;
