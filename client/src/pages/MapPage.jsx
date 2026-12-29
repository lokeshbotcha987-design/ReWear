import { useEffect, useMemo, useState } from 'react';
import { apiRequest, formatLabel } from '../api.js';
import CollectionMap, { ORG_TYPE_META } from '../components/CollectionMap.jsx';

const FILTERS = [
  { key: 'all', label: 'All homes & points', dotColor: null },
  { key: 'orphanage', label: 'Orphanages', dotColor: ORG_TYPE_META.orphanage.color },
  { key: 'old_age_home', label: 'Old-Age Homes', dotColor: ORG_TYPE_META.old_age_home.color },
  { key: 'community_shelter', label: 'Community Shelters', dotColor: ORG_TYPE_META.community_shelter.color },
];

export default function MapPage() {
  const [points, setPoints] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/organizations/public/collection-points')
      .then((d) => setPoints(d.points || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c = { all: points.length, orphanage: 0, old_age_home: 0, community_shelter: 0 };
    for (const pt of points) {
      const k = pt.organization_type || 'community_shelter';
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [points]);

  const filteredPoints = useMemo(() => {
    if (filter === 'all') return points;
    return points.filter((pt) => (pt.organization_type || 'community_shelter') === filter);
  }, [points, filter]);

  return (
    <div className="container py-4">
      <div className="rw-cloth-banner mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="d-flex align-items-center gap-3">
          <span className="rw-cloth-icon-badge" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </span>
          <div>
            <h1 className="h2 mb-1 text-white">Orphanages, Old-Age Homes &amp; Drop-off Map</h1>
            <p className="mb-0 small" style={{ opacity: 0.92 }}>
              Find verified orphanages, old-age homes, and shelters accepting clean clothing donations near you.
            </p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {/* Interactive type filter bar & legend */}
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3" role="group" aria-label="Filter map by organization type">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={active}
              className={`rw-filter-pill ${active ? 'rw-filter-pill-active' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.dotColor && (
                <span
                  className="rw-pin-dot"
                  style={{ backgroundColor: f.dotColor }}
                  aria-hidden="true"
                />
              )}
              <span>{f.label}</span>
              <span className="opacity-75">({counts[f.key] ?? 0})</span>
            </button>
          );
        })}
      </div>

      <div className="row g-4">
        <div className="col-lg-8">
          <div className="rw-card p-2" role="region" aria-label="Verified orphanages, old-age homes, and collection points map">
            {loading ? (
              <div className="text-center py-5 text-muted">Loading map…</div>
            ) : (
              <CollectionMap points={filteredPoints} />
            )}
          </div>
          <div className="d-flex flex-wrap gap-3 small text-muted mt-2 px-1" aria-label="Map pin legend">
            {Object.entries(ORG_TYPE_META).map(([key, meta]) => (
              <span key={key} className="d-inline-flex align-items-center gap-1">
                <span className="rw-pin-dot" style={{ backgroundColor: meta.color }} aria-hidden="true" />
                <span>{meta.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="rw-card p-3" style={{ maxHeight: 496, overflowY: 'auto' }}>
            <h2 className="h5 mb-3">
              {FILTERS.find((f) => f.key === filter)?.label} ({filteredPoints.length})
            </h2>
            {filteredPoints.length === 0 ? (
              <p className="text-muted small mb-0">No locations match this filter yet.</p>
            ) : (
              <div className="d-grid gap-3">
                {filteredPoints.map((pt) => {
                  const typeKey = pt.organization_type || 'community_shelter';
                  const meta = ORG_TYPE_META[typeKey] || ORG_TYPE_META.community_shelter;
                  return (
                    <div className="border-bottom pb-2" key={pt.id}>
                      <span className={`badge rounded-pill px-2 py-1 mb-1 ${meta.pillClass}`}>
                        {meta.label}
                      </span>
                      <div className="fw-semibold">{pt.organization_name}</div>
                      <div className="small text-success fw-semibold">{pt.name}</div>
                      <div className="small text-muted">{pt.address}</div>
                      <div className="small text-muted">Hours: {pt.hours}</div>
                      <div className="small mt-1">
                        Accepts: {pt.accepted_conditions.map(formatLabel).join(', ')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
