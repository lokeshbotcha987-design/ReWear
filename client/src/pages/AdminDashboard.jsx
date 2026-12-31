import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatDate, formatLabel } from '../api.js';
import LocationPicker from '../components/LocationPicker.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const ORG_TYPE_BADGE = {
  orphanage: { label: 'Orphanage', cls: 'rw-pill-orphanage' },
  old_age_home: { label: 'Old-Age Home', cls: 'rw-pill-old-age' },
  community_shelter: { label: 'Community Shelter', cls: 'rw-pill-shelter' },
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'verified', label: 'Verified' },
  { key: 'rejected', label: 'Rejected' },
];

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [rejectTargetId, setRejectTargetId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [busyId, setBusyId] = useState(null);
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

  const organizations = overview?.organizations || [];
  const pendingOrgs = useMemo(
    () => organizations.filter((o) => o.verification_status === 'pending'),
    [organizations]
  );

  const counts = useMemo(() => {
    const c = { all: organizations.length, pending: 0, verified: 0, rejected: 0 };
    for (const o of organizations) {
      c[o.verification_status] = (c[o.verification_status] || 0) + 1;
    }
    return c;
  }, [organizations]);

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.filter((o) => {
      if (filter !== 'all' && o.verification_status !== filter) return false;
      if (!q) return true;
      return (
        String(o.name || '').toLowerCase().includes(q) ||
        String(o.registration_number || '').toLowerCase().includes(q) ||
        String(o.contact_email || '').toLowerCase().includes(q)
      );
    });
  }, [organizations, filter, search]);

  async function reviewOrg(id, status, reason = '') {
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      await apiRequest(`/api/admin/organizations/${id}/review`, {
        method: 'PATCH',
        body: { status, rejectionReason: reason },
      });
      setNotice(
        status === 'verified'
          ? 'Organization accepted and verified! They can now post clothing needs and receive donations.'
          : 'Organization marked as rejected.'
      );
      setRejectTargetId(null);
      setRejectionReason('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function addPointForOrg(e) {
    e.preventDefault();
    setError('');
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
            <h1 className="h2 mb-1 text-white">Admin — Organization Approvals</h1>
            <p className="mb-0 small" style={{ opacity: 0.92 }}>
              Accept or reject pending orphanages, old-age homes &amp; shelters, add collection points, and moderate listings.
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-light btn-sm fw-semibold text-dark" onClick={load}>
          Refresh list
        </button>
      </div>

      {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}
      {notice && <div className="alert alert-success py-2 small" role="status">{notice}</div>}

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="rw-stat-card rw-stat-card-cloth rw-stat-card-clay">
            <div className="rw-stat-value">{counts.pending}</div>
            <div className="small text-muted">Awaiting approval</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="rw-stat-card rw-stat-card-cloth">
            <div className="rw-stat-value">{counts.verified}</div>
            <div className="small text-muted">Verified homes &amp; orgs</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="rw-stat-card rw-stat-card-cloth rw-stat-card-indigo">
            <div className="rw-stat-value">{impact.items_accepted ?? 0}</div>
            <div className="small text-muted">Garments accepted</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="rw-stat-card rw-stat-card-cloth">
            <div className="rw-stat-value">{impact.items_distributed ?? 0}</div>
            <div className="small text-muted">Garments distributed</div>
          </div>
        </div>
      </div>

      {/* Prominent Pending Organization Approval Queue */}
      <section className="rw-card p-4 mb-4" aria-labelledby="pending-queue-heading">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 id="pending-queue-heading" className="h4 mb-0">
              Pending Approval Queue ({pendingOrgs.length})
            </h2>
            <p className="small text-muted mb-0">
              Review registration details before accepting an organization onto the platform.
            </p>
          </div>
        </div>

        {pendingOrgs.length === 0 ? (
          <div className="alert alert-success border-0 bg-success-subtle text-success-emphasis small mb-0">
            All caught up — no organizations are waiting for approval right now.
          </div>
        ) : (
          <div className="row g-3">
            {pendingOrgs.map((org) => {
              const typeMeta = ORG_TYPE_BADGE[org.organization_type] || {
                label: formatLabel(org.organization_type || 'community_shelter'),
                cls: 'rw-pill-shelter',
              };
              const isRejecting = rejectTargetId === org.id;
              return (
                <div className="col-md-6" key={org.id}>
                  <article className="border rounded-3 p-3 h-100 d-flex flex-column bg-light">
                    <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                      <span className={`badge rounded-pill px-2 py-1 ${typeMeta.cls}`}>
                        {typeMeta.label}
                      </span>
                      <StatusBadge status={org.verification_status} />
                    </div>
                    <h3 className="h5 mb-1">{org.name}</h3>
                    <div className="small text-muted mb-2">
                      <div><strong>Reg #:</strong> {org.registration_number}</div>
                      <div><strong>Email:</strong> {org.contact_email}</div>
                      {org.contact_phone && <div><strong>Phone:</strong> {org.contact_phone}</div>}
                      <div><strong>Submitted:</strong> {formatDate(org.created_at)}</div>
                    </div>
                    {org.description && (
                      <p className="small mb-3">{org.description}</p>
                    )}

                    <div className="mt-auto">
                      {!isRejecting ? (
                        <div className="d-flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn btn-rw btn-sm rw-touch-btn px-3"
                            disabled={busyId === org.id}
                            onClick={() => reviewOrg(org.id, 'verified')}
                          >
                            {busyId === org.id ? 'Accepting…' : '✓ Accept & Verify'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm rw-touch-btn px-3"
                            disabled={busyId === org.id}
                            onClick={() => {
                              setRejectTargetId(org.id);
                              setRejectionReason('');
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <div className="d-grid gap-2">
                          <input
                            className="form-control form-control-sm"
                            placeholder="Optional rejection reason shown to the organization"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                          />
                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={busyId === org.id}
                              onClick={() => reviewOrg(org.id, 'rejected', rejectionReason)}
                            >
                              Confirm Reject
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              onClick={() => {
                                setRejectTargetId(null);
                                setRejectionReason('');
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* All Organizations Directory */}
      <section className="rw-card p-3 p-md-4 mb-4" aria-labelledby="all-orgs-heading">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 id="all-orgs-heading" className="h5 mb-0">All Organizations ({filteredOrgs.length})</h2>
          <input
            type="search"
            className="form-control form-control-sm"
            style={{ maxWidth: 260 }}
            placeholder="Search name, reg # or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search organizations"
          />
        </div>

        <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter organizations by status">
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
                <span>{f.label}</span>
                <span className="opacity-75">({counts[f.key] ?? 0})</span>
              </button>
            );
          })}
        </div>

        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Organization</th>
                <th>Type</th>
                <th>Reg #</th>
                <th>Points</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrgs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted small py-3">
                    No organizations match this filter.
                  </td>
                </tr>
              ) : (
                filteredOrgs.map((org) => {
                  const typeMeta = ORG_TYPE_BADGE[org.organization_type] || {
                    label: formatLabel(org.organization_type || 'community_shelter'),
                    cls: 'rw-pill-shelter',
                  };
                  return (
                    <tr key={org.id}>
                      <td>
                        <div className="fw-semibold">{org.name}</div>
                        <div className="small text-muted">{org.contact_email}</div>
                        {org.rejection_reason && (
                          <div className="small text-danger">Reason: {org.rejection_reason}</div>
                        )}
                      </td>
                      <td>
                        <span className={`badge rounded-pill px-2 py-1 ${typeMeta.cls}`}>
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="small">{org.registration_number}</td>
                      <td>{org.point_count}</td>
                      <td><StatusBadge status={org.verification_status} /></td>
                      <td className="text-end">
                        <div className="d-flex justify-content-end gap-2">
                          {org.verification_status !== 'verified' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-rw"
                              disabled={busyId === org.id}
                              onClick={() => reviewOrg(org.id, 'verified')}
                            >
                              Accept
                            </button>
                          )}
                          {org.verification_status === 'pending' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              disabled={busyId === org.id}
                              onClick={() => {
                                setRejectTargetId(org.id);
                                setRejectionReason('');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                            >
                              Reject
                            </button>
                          )}
                          {org.verification_status === 'verified' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-rw-outline"
                              onClick={() => setPointTargetOrgId(org.id)}
                            >
                              + Point
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {pointTargetOrgId && (
        <form onSubmit={addPointForOrg} className="rw-card p-4 mb-4 d-grid gap-3 border-success">
          <div className="d-flex justify-content-between align-items-center">
            <h3 className="h5 mb-0">Add collection point for Org #{pointTargetOrgId}</h3>
            <button type="button" className="btn-close" aria-label="Close form" onClick={() => setPointTargetOrgId(null)} />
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

      <div className="rw-card p-3 p-md-4">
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
