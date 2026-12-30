import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatDate, formatLabel } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

export default function DonorDashboard() {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/donations/mine')
      .then((d) => setDonations(d.donations || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const totalListed = donations.reduce((s, d) => s + (d.total_listed || 0), 0);
  const totalDistributed = donations.reduce((s, d) => s + (d.total_distributed || 0), 0);

  return (
    <div className="container py-4">
      <div className="rw-cloth-banner mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div className="d-flex align-items-center gap-3">
          <span className="rw-cloth-icon-badge" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />
            </svg>
          </span>
          <div>
            <h1 className="h2 mb-1 text-white">Donor Dashboard</h1>
            <p className="mb-0 small" style={{ opacity: 0.92 }}>
              Share clean garments with verified orphanages, old-age homes, and shelters — track every step.
            </p>
          </div>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link className="btn btn-rw-accent rw-touch-btn d-inline-flex align-items-center" to="/donate">
            + New Donation
          </Link>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4">
          <div className="rw-stat-card rw-stat-card-cloth d-flex align-items-center gap-3">
            <span className="rw-icon-box" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />
              </svg>
            </span>
            <div>
              <div className="rw-stat-value">{donations.length}</div>
              <div className="small text-muted">Bundles offered</div>
            </div>
          </div>
        </div>
        <div className="col-6 col-md-4">
          <div className="rw-stat-card rw-stat-card-cloth rw-stat-card-clay d-flex align-items-center gap-3">
            <span className="rw-icon-box rw-icon-box-clay" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="8" width="18" height="4" rx="1" />
                <rect x="3" y="14" width="18" height="4" rx="1" />
                <path d="M5 8V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2" />
              </svg>
            </span>
            <div>
              <div className="rw-stat-value">{totalListed}</div>
              <div className="small text-muted">Garments listed</div>
            </div>
          </div>
        </div>
        <div className="col-12 col-md-4">
          <div className="rw-stat-card rw-stat-card-cloth rw-stat-card-indigo d-flex align-items-center gap-3">
            <span className="rw-icon-box" style={{ backgroundColor: '#e8f0f8', color: '#1f446b' }} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </span>
            <div>
              <div className="rw-stat-value">{totalDistributed}</div>
              <div className="small text-muted">Garments distributed</div>
            </div>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="rw-card p-3 mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="d-flex align-items-center gap-3">
          <img
            src="/images/donation-bundle.jpg"
            alt="Clean folded clothes arranged inside a donation box"
            className="rw-dash-photo"
            loading="lazy"
          />
          <div>
            <div className="fw-semibold">Ready to pack your next bundle?</div>
            <div className="small text-muted">
              Fold clean, wearable clothes by category so orphanages and old-age homes can sort quickly.
            </div>
          </div>
        </div>
        <Link className="btn btn-sm btn-rw-outline rw-touch-btn d-inline-flex align-items-center px-3" to="/rules">
          Acceptance rules
        </Link>
      </div>

      <div className="rw-card p-3">
        <h2 className="h5 mb-3">My clothing donations</h2>
        {loading ? (
          <p className="text-muted mb-0">Loading…</p>
        ) : donations.length === 0 ? (
          <div className="text-center py-4">
            <p className="text-muted mb-3">You haven’t offered any donations yet.</p>
            <Link className="btn btn-rw-outline" to="/donate">
              List your first clothing bundle
            </Link>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Donation</th>
                  <th>Organization</th>
                  <th>Delivery</th>
                  <th>Items</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="fw-semibold">{d.title}</div>
                      <div className="small text-muted">{d.need_title}</div>
                    </td>
                    <td>{d.organization_name || '—'}</td>
                    <td className="small">{formatLabel(d.delivery_method)}</td>
                    <td className="small">
                      {d.total_listed} listed
                      {d.total_accepted > 0 && ` · ${d.total_accepted} accepted`}
                      {d.total_distributed > 0 && ` · ${d.total_distributed} distributed`}
                    </td>
                    <td>
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="small text-muted">{formatDate(d.updated_at)}</td>
                    <td className="text-end">
                      <Link className="btn btn-sm btn-rw-outline" to={`/donations/${d.id}`}>
                        Track
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
