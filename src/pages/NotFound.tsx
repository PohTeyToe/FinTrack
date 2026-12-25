import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="py-24 text-center">
    <h1 className="text-3xl font-bold text-white">Page not found</h1>
    <p className="text-gray-400 mt-2">There is nothing at this address.</p>
    <Link to="/" className="inline-block mt-6 text-accent-light hover:text-white transition-colors">
      Go to the dashboard →
    </Link>
  </div>
);

export default NotFound;
