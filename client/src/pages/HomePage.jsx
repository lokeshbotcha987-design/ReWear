import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, dashboardPathForRole, formatLabel } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function HomePage() {
  const { user } = useAuth();
  const [impact, setImpact] = useState(null);
  const [needs, setNeeds] = useState([]);

  useEffect(() => {
    apiRequest('/api/organizations/public/impact')
      .then((d) => setImpact(d.impact))
      .catch(() => {});
    apiRequest('/api/needs?status=open')
      .then((d) => setNeeds((d.needs || []).slice(0, 6)))
      .catch(() => {});
  }, []);

  return (
    <div className="container py-4 py-md-5">
      <section className="rw-hero p-4 p-md-5 mb-4">
        <div className="row align-items-center g-4">
          <div className="col-lg-7">
            <span className="badge bg-white text-dark rounded-pill px-3 py-2 mb-3 fw-semibold">
              Community clothing donation pilot
            </span>
            <h1 className="display-5 fw-bold mb-3">
              Match wearable clothes to verified local needs.
            </h1>
            <p className="lead mb-4 opacity-90">
              Organizations post what they need. Donors list multi-item bundles, see ranked matches within 25 km, and track every garment through inspection, sorting, and distribution.
            </p>
            <div className="d-flex flex-wrap gap-2">
              {user ? (
                <Link className="btn btn-light btn-lg fw-semibold text-dark" to={dashboardPathForRole(user.role)}>
                  Open my dashboard
                </Link>
              ) : (
                <>
                  <Link className="btn btn-light btn-lg fw-semibold text-dark" to="/register">
                    Start donating
                  </Link>
                  <Link className="btn btn-outline-light btn-lg" to="/map">
                    View drop-off map
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="col-lg-5">
            <div className="bg-white bg-opacity-10 rounded-4 p-4 border border-white border-opacity-25">
              <h5 className="fw-semibold mb-3">The complete loop</h5>
              <ol className="mb-0 ps-3 d-grid gap-2">
                <li>Verified organization posts a specific clothing need</li>
                <li>Donor lists items &amp; picks a top-scoring match (≥ 50/100)</li>
                <li>Drop off at the collection point (or request volunteer pickup)</li>
                <li>Organization inspects, sorts, and records distribution counts</li>
                <li>Donor sees the full timeline to Distributed</li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      <section className="row g-3 mb-5">
        <div className="col-6 col-md-3">
          <div className="rw-stat-card h-100">
            <div className="rw-stat-value">{impact?.verified_organizations ?? 0}</div>
            <div className="text-muted small mt-1">Verified organizations</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="rw-stat-card h-100">
            <div className="rw-stat-value">{impact?.items_listed ?? 0}</div>
            <div className="text-muted small mt-1">Items listed</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="rw-stat-card h-100">
            <div className="rw-stat-value">{impact?.items_accepted ?? 0}</div>
            <div className="text-muted small mt-1">Items accepted</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="rw-stat-card h-100">
            <div className="rw-stat-value">{impact?.items_distributed ?? 0}</div>
            <div className="text-muted small mt-1">Items distributed</div>
          </div>
        </div>
      </section>

      <section className="mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
          <div>
            <h2 className="h3 mb-1">Open clothing needs</h2>
            <p className="text-muted mb-0 small">Posted by admin-verified organizations in the district.</p>
          </div>
          <Link className="btn btn-sm btn-rw-outline" to="/map">
            Explore collection points
          </Link>
        </div>

        {needs.length === 0 ? (
          <div className="rw-card p-4 text-center text-muted">
            No open needs posted yet. Verified organizations can post needs from their dashboard.
          </div>
        ) : (
          <div className="row g-3">
            {needs.map((need) => (
              <div className="col-md-6 col-lg-4" key={need.id}>
                <div className="rw-card p-3 h-100 d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <span className="badge rw-soft-pill">{formatLabel(need.category)}</span>
                    <span className="badge rw-accent-pill">{need.remaining_qty} needed</span>
                  </div>
                  <h3 className="h5 mb-1">{need.title}</h3>
                  <div className="text-muted small mb-2">{need.organization_name}</div>
                  <div className="small text-muted mb-3">
                    {formatLabel(need.age_group)} · Sizes: {need.preferred_sizes.join(', ')}
                    <br />
                    Accepts: {need.accepted_conditions.map(formatLabel).join(', ')}
                  </div>
                  <div className="mt-auto">
                    <Link
                      className="btn btn-sm btn-rw w-100"
                      to={user?.role === 'donor' ? '/donate' : '/register'}
                    >
                      Offer matching clothes
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
