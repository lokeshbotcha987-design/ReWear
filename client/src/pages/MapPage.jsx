import { useEffect, useState } from 'react';
import { apiRequest, formatLabel } from '../api.js';
import CollectionMap from '../components/CollectionMap.jsx';

export default function MapPage() {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/organizations/public/collection-points')
      .then((d) => setPoints(d.points || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="container py-4">
      <div className="mb-3">
        <h1 className="h2 mb-1">Verified Collection Points</h1>
        <p className="text-muted mb-0">
          Drop off clean, wearable donations directly at any verified organization below.
        </p>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-4">
        <div className="col-lg-8">
          <div className="rw-card p-2" role="region" aria-label="Verified collection points map">
            {loading ? (
              <div className="text-center py-5 text-muted">Loading map…</div>
            ) : (
              <CollectionMap points={points} />
            )}
          </div>
        </div>
        <div className="col-lg-4">
          <div className="rw-card p-3" style={{ maxHeight: 496, overflowY: 'auto' }}>
            <h2 className="h5 mb-3">Drop-off directory ({points.length})</h2>
            {points.length === 0 ? (
              <p className="text-muted small mb-0">No active collection points yet.</p>
            ) : (
              <div className="d-grid gap-3">
                {points.map((pt) => (
                  <div className="border-bottom pb-2" key={pt.id}>
                    <div className="fw-semibold">{pt.organization_name}</div>
                    <div className="small text-success fw-semibold">{pt.name}</div>
                    <div className="small text-muted">{pt.address}</div>
                    <div className="small text-muted">Hours: {pt.hours}</div>
                    <div className="small mt-1">
                      Accepts: {pt.accepted_conditions.map(formatLabel).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
