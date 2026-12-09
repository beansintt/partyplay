import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <div className="font-display text-7xl font-bold text-lime">404</div>
      <p className="mt-4 text-muted">That page wandered off the map.</p>
      <Link to="/" className="btn-primary mt-8">Back home</Link>
    </div>
  );
}
