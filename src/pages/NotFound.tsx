import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="min-h-[calc(100svh-68px)] bg-table">
    <div className="page pt-3">
      <div className="empty-slip">
        <h1 className="display text-4xl sm:text-6xl">Page not found</h1>
        <p>There is nothing at this address.</p>
        <Link to="/" className="link">Go to the dashboard →</Link>
      </div>
    </div>
  </div>
);

export default NotFound;
