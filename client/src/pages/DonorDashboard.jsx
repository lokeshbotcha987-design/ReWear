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
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h2 mb-1">Donor Dashboard</h1>
          <p className="text-muted mb-0 small">Track your donations from listing through distribution.</p>
        </div>
        <Link className="btn btn-rw" to="/donate">
          + New Donation
        </Link>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4">
          <div className="rw-stat-card">
            <div className="rw-stat-value">{donations.length}</div>
            <div className="small text-muted">Donations offered</div>
          </div>
        </div>
        <div className="col-6 col-md-4">
          <div className="rw-stat-card">
            <div className="rw-stat-value">{totalListed}</div>
            <div className="small text-muted">Items listed</div>
          </div>
        </div>
        <div className="col-12 col-md-4">
          <div className="rw-stat-card">
            <div className="rw-stat-value">{totalDistributed}</div>
            <div className="small text-muted">Items distributed</div>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="rw-card p-3">
        <h2 className="h5 mb-3">My donations</h2>
        {loading ? (
          <p className="text-muted mb-0">Loading…</p>
        ) : donations.length === 0 ? (
          <div className="text-center py-4">
            <p className="text-muted mb-3">You haven’t offered any donations yet.</p>
            <Link className="btn btn-rw-outline" to="/donate">
              List your first donation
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
