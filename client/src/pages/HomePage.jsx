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
      <section className="rw-hero p-4 p-md-5 mb-4" aria-labelledby="hero-heading">
        <div className="row align-items-center g-4">
          <div className="col-lg-7">
            <span className="badge bg-white text-dark rounded-pill px-3 py-2 mb-3 fw-semibold">
              Verified District Clothing Donation Pilot
            </span>
            <h1 id="hero-heading" className="display-5 fw-bold mb-3">
              Match wearable clothes to verified local needs.
            </h1>
            <p className="lead mb-4" style={{ opacity: 0.94 }}>
              Organizations post exact clothing needs. Donors list multi-item bundles, see ranked matches within 25 km, and track every garment through inspection, sorting, and distribution.
            </p>
            <div className="d-flex flex-wrap gap-2">
              {user ? (
                <Link
                  className="btn btn-light btn-lg fw-semibold text-dark d-inline-flex align-items-center gap-2"
                  to={dashboardPathForRole(user.role)}
                >
                  <span>Open my dashboard</span>
                </Link>
              ) : (
                <>
                  <Link className="btn btn-rw-accent btn-lg px-4 d-inline-flex align-items-center gap-2" to="/register">
                    <span>Start donating</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>
                  <Link className="btn btn-outline-light btn-lg px-4" to="/map">
                    View drop-off map
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="col-lg-5">
            <div className="bg-white bg-opacity-10 rounded-4 p-4 border border-white border-opacity-25">
              <h2 className="h5 fw-semibold mb-3 text-white">One complete donation loop</h2>
              <ol className="list-unstyled mb-0 d-grid gap-3">
                {[
                  'Verified organization posts a specific clothing need',
                  'Donor lists items & picks a top-scoring match (≥ 50/100)',
                  'Drop off at the collection point or request volunteer pickup',
                  'Organization inspects, sorts & records distribution counts',
                  'Donor tracks the full status timeline to Distributed',
                ].map((step, idx) => (
                  <li className="d-flex align-items-start gap-2" key={step}>
                    <span className="rw-step-num" aria-hidden="true">{idx + 1}</span>
                    <span className="small lh-sm pt-1">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Safety Proof Strip */}
      <section className="rw-trust-strip p-3 p-md-4 mb-4" aria-label="Platform trust and privacy guarantees">
        <div className="row g-3">
          <div className="col-md-4 d-flex align-items-start gap-3">
            <span className="rw-icon-box" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <div>
              <div className="fw-semibold">Admin-verified organizations</div>
              <div className="small text-muted">Only verified organizations can post needs or receive donations.</div>
            </div>
          </div>
          <div className="col-md-4 d-flex align-items-start gap-3">
            <span className="rw-icon-box rw-icon-box-clay" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <div>
              <div className="fw-semibold">Privacy-first records</div>
              <div className="small text-muted">No recipient names or photos stored — counts, dates, and programs only.</div>
            </div>
          </div>
          <div className="col-md-4 d-flex align-items-start gap-3">
            <span className="rw-icon-box" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="m16 10-5 5-3-3" />
              </svg>
            </span>
            <div>
              <div className="fw-semibold">Transparent 100-point matching</div>
              <div className="small text-muted">Size (30), distance (30), quantity (25), and waiting time (15).</div>
            </div>
          </div>
        </div>
      </section>

      {/* Impact Stats */}
      <section className="row g-3 mb-5" aria-label="Live platform impact summary">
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

      {/* Open Needs */}
      <section className="mb-5" aria-labelledby="open-needs-heading">
        <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
          <div>
            <h2 id="open-needs-heading" className="h3 mb-1">Open clothing needs</h2>
            <p className="text-muted mb-0 small">Posted by admin-verified organizations in the district.</p>
          </div>
          <Link className="btn btn-sm btn-rw-outline rw-touch-btn d-inline-flex align-items-center px-3" to="/map">
            Explore collection points
          </Link>
        </div>

        {needs.length === 0 ? (
          <div className="rw-card p-4 text-center text-muted">
            No open needs loaded yet. Connect the Supabase <code>DATABASE_URL</code> on Render to display live district needs, or sign in once configured.
          </div>
        ) : (
          <div className="row g-3">
            {needs.map((need) => (
              <div className="col-md-6 col-lg-4" key={need.id}>
                <article className="rw-card rw-card-interactive p-3 h-100 d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <span className="badge rw-soft-pill px-2 py-1">{formatLabel(need.category)}</span>
                    <span className="badge rw-accent-pill px-2 py-1">{need.remaining_qty} needed</span>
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
                      className="btn btn-sm btn-rw rw-touch-btn d-inline-flex align-items-center justify-content-center w-100"
                      to={user?.role === 'donor' ? '/donate' : '/register'}
                    >
                      Offer matching clothes
                    </Link>
                  </div>
                </article>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
