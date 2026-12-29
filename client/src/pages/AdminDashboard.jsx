import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatDate } from '../api.js';
import LocationPicker from '../components/LocationPicker.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pointTargetOrgId, setPointTargetOrgId] = useState(null);
  const [pointForm, setPointForm] = useState({
    name: '',
    address: '',
    hours: 'Mon–Sat, 9:30 AM – 6:00 PM',
    latitude: 13.0827,
    longitude: 80.2707,
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await apiRequest('/api/admin/overview');
      setOverview(data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function reviewOrg(id, status) {
    setNotice('');
    try {
      await apiRequest(`/api/admin/organizations/${id}/review`, {
        method: 'PATCH',
        body: { status },
      });
      setNotice(`Organization marked ${status}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function addPointForOrg(e) {
    e.preventDefault();
    setNotice('');
    try {
      await apiRequest(`/api/admin/organizations/${pointTargetOrgId}/collection-points`, {
        method: 'POST',
        body: pointForm,
      });
      setNotice('Collection point added.');
      setPointTargetOrgId(null);
      setPointForm({ ...pointForm, name: '', address: '' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function clearReport(donationId) {
    await apiRequest(`/api/admin/donations/${donationId}/clear-report`, { method: 'PATCH' });
    await load();
  }

  const impact = overview?.impact || {};

  return (
    <div className="container py-4">
      <div className="rw-cloth-banner mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div className="d-flex align-items-center gap-3">
          <span className="rw-cloth-icon-badge" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </span>
          <div>
            <h1 className="h2 mb-1 text-white">Admin Dashboard</h1>
            <p className="mb-0 small" style={{ opacity: 0.92 }}>
              Verify orphanages, old-age homes &amp; shelters, manage collection points, and review listings.
            </p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}

      <div className="row g-3 mb-4">
        <div className="col-12 col-md-4">
          <div className="rw-stat-card rw-stat-card-cloth">
            <div className="rw-stat-value">{impact.verified_organizations ?? 0}</div>
            <div className="small text-muted">Verified homes &amp; orgs</div>
          </div>
        </div>
        <div className="col-6 col-md-4">
          <div className="rw-stat-card rw-stat-card-cloth rw-stat-card-clay">
            <div className="rw-stat-value">{impact.items_accepted ?? 0}</div>
            <div className="small text-muted">Garments accepted</div>
          </div>
        </div>
        <div className="col-6 col-md-4">
          <div className="rw-stat-card rw-stat-card-cloth rw-stat-card-indigo">
            <div className="rw-stat-value">{impact.items_distributed ?? 0}</div>
            <div className="small text-muted">Garments distributed</div>
          </div>
        </div>
      </div>

      <div className="rw-card p-3 mb-4">
        <h2 className="h5 mb-3">Organizations</h2>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Organization</th>
                <th>Reg #</th>
                <th>Points</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.organizations || []).map((org) => (
                <tr key={org.id}>
                  <td>
                    <div className="fw-semibold">{org.name}</div>
                    <div className="small text-muted">{org.contact_email}</div>
                  </td>
                  <td className="small">{org.registration_number}</td>
                  <td>{org.point_count}</td>
                  <td><StatusBadge status={org.verification_status} /></td>
                  <td className="text-end">
                    <div className="d-flex justify-content-end gap-2">
                      {org.verification_status !== 'verified' && (
                        <button type="button" className="btn btn-sm btn-rw" onClick={() => reviewOrg(org.id, 'verified')}>
                          Verify
                        </button>
                      )}
                      {org.verification_status === 'pending' && (
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => reviewOrg(org.id, 'rejected')}>
                          Reject
                        </button>
                      )}
                      {org.verification_status === 'verified' && (
                        <button type="button" className="btn btn-sm btn-rw-outline" onClick={() => setPointTargetOrgId(org.id)}>
                          + Point
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {pointTargetOrgId && (
        <form onSubmit={addPointForOrg} className="rw-card p-4 mb-4 d-grid gap-3 border-success">
          <div className="d-flex justify-content-between align-items-center">
            <h3 className="h5 mb-0">Add collection point for Org #{pointTargetOrgId}</h3>
            <button type="button" className="btn-close" onClick={() => setPointTargetOrgId(null)} />
          </div>
          <div className="row g-2">
            <div className="col-md-4">
              <input className="form-control" required placeholder="Point name" value={pointForm.name} onChange={(e) => setPointForm({ ...pointForm, name: e.target.value })} />
            </div>
            <div className="col-md-5">
              <input className="form-control" required placeholder="Address" value={pointForm.address} onChange={(e) => setPointForm({ ...pointForm, address: e.target.value })} />
            </div>
            <div className="col-md-3">
              <input className="form-control" placeholder="Hours" value={pointForm.hours} onChange={(e) => setPointForm({ ...pointForm, hours: e.target.value })} />
            </div>
          </div>
          <LocationPicker
            latitude={pointForm.latitude}
            longitude={pointForm.longitude}
            onChange={(c) => setPointForm({ ...pointForm, ...c })}
          />
          <div>
            <button type="submit" className="btn btn-rw">Save collection point</button>
          </div>
        </form>
      )}

      <div className="rw-card p-3">
        <h2 className="h5 mb-3">Reported listings ({overview?.reportedDonations?.length || 0})</h2>
        {(overview?.reportedDonations || []).length === 0 ? (
          <p className="text-muted small mb-0">No reported listings.</p>
        ) : (
          <div className="d-grid gap-2">
            {overview.reportedDonations.map((d) => (
              <div className="border rounded-3 p-3 d-flex flex-wrap justify-content-between align-items-center gap-2" key={d.id}>
                <div>
                  <div className="fw-semibold">{d.title}</div>
                  <div className="small text-danger">{d.report_reason}</div>
                  <div className="small text-muted">
                    Donor: {d.donor_name} · Reported {formatDate(d.reported_at)}
                  </div>
                </div>
                <div className="d-flex gap-2">
                  <Link className="btn btn-sm btn-rw-outline" to={`/donations/${d.id}`}>
                    Inspect
                  </Link>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => clearReport(d.id)}>
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
