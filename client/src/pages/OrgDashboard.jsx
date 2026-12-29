import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AGE_GROUP_OPTIONS,
  apiRequest,
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  formatDate,
  formatLabel,
  SIZE_OPTIONS,
} from '../api.js';
import LocationPicker from '../components/LocationPicker.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function OrgDashboard() {
  const [tab, setTab] = useState('donations');
  const [org, setOrg] = useState(null);
  const [points, setPoints] = useState([]);
  const [donations, setDonations] = useState([]);
  const [needs, setNeeds] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [distributions, setDistributions] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // New need form
  const [needForm, setNeedForm] = useState({
    title: '',
    category: 'shirt',
    ageGroup: 'adult',
    preferredSizes: ['M', 'L'],
    acceptedConditions: ['new', 'like_new', 'good'],
    quantityNeeded: 20,
    pointId: '',
    notes: '',
  });

  // New collection point form
  const [pointForm, setPointForm] = useState({
    name: '',
    address: '',
    hours: 'Mon–Sat, 9:30 AM – 6:00 PM',
    latitude: 13.0827,
    longitude: 80.2707,
  });

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const profile = await apiRequest('/api/organizations/me');
      setOrg(profile.organization);
      setPoints(profile.collectionPoints || []);
      if (profile.organization?.verification_status === 'verified') {
        const [donRes, needRes, invRes, distRes] = await Promise.all([
          apiRequest('/api/organizations/me/donations'),
          apiRequest('/api/needs/mine'),
          apiRequest('/api/organizations/me/inventory'),
          apiRequest('/api/organizations/me/distributions'),
        ]);
        setDonations(donRes.donations || []);
        setNeeds(needRes.needs || []);
        setInventory(invRes.inventory || []);
        setDistributions(distRes.distributions || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function toggleArray(list, value) {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  }

  async function createNeed(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/needs', {
        method: 'POST',
        body: {
          ...needForm,
          quantityNeeded: Number(needForm.quantityNeeded),
          pointId: needForm.pointId || null,
        },
      });
      setNeedForm({ ...needForm, title: '', notes: '' });
      setNotice('Need posted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function addPoint(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/organizations/me/collection-points', {
        method: 'POST',
        body: pointForm,
      });
      setPointForm({ ...pointForm, name: '', address: '' });
      setNotice('Collection point added.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateNeedStatus(needId, status) {
    await apiRequest(`/api/needs/${needId}/status`, { method: 'PATCH', body: { status } });
    await loadAll();
  }

  const isVerified = org?.verification_status === 'verified';

  return (
    <div className="container py-4">
      <div className="rw-cloth-banner mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div className="d-flex align-items-center gap-3">
          <span className="rw-cloth-icon-badge" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />
            </svg>
          </span>
          <div>
            <h1 className="h2 mb-1 text-white">{org?.name || 'Organization Dashboard'}</h1>
            <p className="mb-0 small" style={{ opacity: 0.92 }}>
              Manage clothing needs, incoming bundles, sorted inventory, and drop-off points.
            </p>
          </div>
        </div>
        {org && <StatusBadge status={org.verification_status} />}
      </div>

      {!isVerified && org && (
        <div className="alert alert-warning mb-4">
          <strong>Awaiting verification.</strong> An admin must verify your organization before you can post clothing needs, add collection points, or view incoming donations.
          {org.rejection_reason && <div className="small mt-1">Reason: {org.rejection_reason}</div>}
        </div>
      )}

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}

      {isVerified && (
        <>
          <ul className="nav nav-pills mb-4 gap-2">
            {[
              { id: 'donations', label: `Donations (${donations.length})` },
              { id: 'needs', label: `Needs (${needs.length})` },
              { id: 'inventory', label: `Inventory (${inventory.length})` },
              { id: 'distributions', label: `Distributions (${distributions.length})` },
              { id: 'points', label: `Collection Points (${points.length})` },
            ].map((t) => (
              <li className="nav-item" key={t.id}>
                <button
                  type="button"
                  className={`nav-link ${tab === t.id ? 'active bg-success' : 'bg-white border text-dark'}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              </li>
            ))}
          </ul>

          {tab === 'donations' && (
            <div className="rw-card p-3">
              {donations.length === 0 ? (
                <p className="text-muted mb-0">No donations received yet.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Bundle</th>
                        <th>Donor</th>
                        <th>Delivery</th>
                        <th>Counts</th>
                        <th>Status</th>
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
                          <td>{d.donor_name}</td>
                          <td className="small">{formatLabel(d.delivery_method)}</td>
                          <td className="small">
                            {d.total_listed} listed · {d.total_accepted} acc · {d.total_distributed} dist
                          </td>
                          <td>
                            <StatusBadge status={d.status} />
                          </td>
                          <td className="text-end">
                            <Link className="btn btn-sm btn-rw-outline" to={`/donations/${d.id}`}>
                              Manage
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'needs' && (
            <div className="row g-4">
              <div className="col-lg-5">
                <form onSubmit={createNeed} className="rw-card p-4 d-grid gap-3">
                  <h2 className="h5 mb-0">Post a clothing need</h2>
                  <input
                    className="form-control"
                    required
                    placeholder="Need title (e.g., Cotton shirts M/L)"
                    value={needForm.title}
                    onChange={(e) => setNeedForm({ ...needForm, title: e.target.value })}
                  />
                  <div className="row g-2">
                    <div className="col-6">
                      <select className="form-select" value={needForm.category} onChange={(e) => setNeedForm({ ...needForm, category: e.target.value })}>
                        {CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div className="col-6">
                      <select className="form-select" value={needForm.ageGroup} onChange={(e) => setNeedForm({ ...needForm, ageGroup: e.target.value })}>
                        {AGE_GROUP_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="small fw-semibold mb-1">Preferred sizes</div>
                    <div className="d-flex flex-wrap gap-2">
                      {SIZE_OPTIONS.map((s) => (
                        <label key={s} className="small d-flex align-items-center gap-1">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={needForm.preferredSizes.includes(s)}
                            onChange={() =>
                              setNeedForm({
                                ...needForm,
                                preferredSizes: toggleArray(needForm.preferredSizes, s),
                              })
                            }
                          />
                          {s}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="small fw-semibold mb-1">Accepted conditions</div>
                    <div className="d-flex flex-wrap gap-2">
                      {CONDITION_OPTIONS.map((c) => (
                        <label key={c.value} className="small d-flex align-items-center gap-1">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={needForm.acceptedConditions.includes(c.value)}
                            onChange={() =>
                              setNeedForm({
                                ...needForm,
                                acceptedConditions: toggleArray(needForm.acceptedConditions, c.value),
                              })
                            }
                          />
                          {c.label}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="row g-2">
                    <div className="col-5">
                      <label className="small fw-semibold">Qty needed</label>
                      <input
                        type="number"
                        min={1}
                        className="form-control"
                        value={needForm.quantityNeeded}
                        onChange={(e) => setNeedForm({ ...needForm, quantityNeeded: e.target.value })}
                      />
                    </div>
                    <div className="col-7">
                      <label className="small fw-semibold">Collection point</label>
                      <select
                        className="form-select"
                        value={needForm.pointId}
                        onChange={(e) => setNeedForm({ ...needForm, pointId: e.target.value })}
                      >
                        <option value="">Default point</option>
                        {points.filter((p) => p.is_active).map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-rw">
                    Post need
                  </button>
                </form>
              </div>
              <div className="col-lg-7">
                <div className="rw-card p-3">
                  <h2 className="h5 mb-3">Active &amp; past needs</h2>
                  <div className="d-grid gap-3">
                    {needs.map((n) => (
                      <div className="border rounded-3 p-3" key={n.id}>
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div>
                            <div className="fw-semibold">{n.title}</div>
                            <div className="small text-muted">
                              {formatLabel(n.category)} · {formatLabel(n.age_group)} · Sizes: {n.preferred_sizes.join(', ')}
                            </div>
                          </div>
                          <StatusBadge status={n.status} />
                        </div>
                        <div className="small mt-2">
                          Needed: <strong>{n.quantity_needed}</strong> · Pledged: <strong>{n.pledged_qty}</strong> · Accepted: <strong>{n.accepted_qty}</strong> · Remaining: <strong>{n.remaining_qty}</strong>
                        </div>
                        {n.status === 'open' && (
                          <div className="d-flex gap-2 mt-2">
                            <button type="button" className="btn btn-sm btn-outline-success" onClick={() => updateNeedStatus(n.id, 'fulfilled')}>
                              Mark fulfilled
                            </button>
                            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => updateNeedStatus(n.id, 'closed')}>
                              Close
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'inventory' && (
            <div className="rw-card p-3">
              <h2 className="h5 mb-3">Sorted inventory (computed from item counts)</h2>
              {inventory.length === 0 ? (
                <p className="text-muted mb-0">No sorted items in inventory yet.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Category</th>
                        <th>Size</th>
                        <th>Age</th>
                        <th>Condition</th>
                        <th>Accepted</th>
                        <th>Distributed</th>
                        <th>Available</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventory.map((row, idx) => (
                        <tr key={idx}>
                          <td className="fw-semibold">{formatLabel(row.category)}</td>
                          <td>{row.size}</td>
                          <td>{formatLabel(row.age_group)}</td>
                          <td>{formatLabel(row.condition)}</td>
                          <td>{row.total_accepted_qty}</td>
                          <td>{row.total_distributed_qty}</td>
                          <td className="fw-bold text-success">{row.available_qty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'distributions' && (
            <div className="rw-card p-3">
              <h2 className="h5 mb-3">Distribution records (counts, date &amp; program only)</h2>
              {distributions.length === 0 ? (
                <p className="text-muted mb-0">No distributions recorded yet.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Program</th>
                        <th>Date</th>
                        <th>Items given</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {distributions.map((dist) => (
                        <tr key={dist.id}>
                          <td className="fw-semibold">{dist.program_name}</td>
                          <td>{formatDate(dist.distribution_date)}</td>
                          <td className="fw-bold text-success">{dist.total_items}</td>
                          <td className="small text-muted">{dist.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'points' && (
            <div className="row g-4">
              <div className="col-lg-6">
                <form onSubmit={addPoint} className="rw-card p-4 d-grid gap-3">
                  <h2 className="h5 mb-0">Add collection point</h2>
                  <input
                    className="form-control"
                    required
                    placeholder="Point name (e.g., Main Desk)"
                    value={pointForm.name}
                    onChange={(e) => setPointForm({ ...pointForm, name: e.target.value })}
                  />
                  <input
                    className="form-control"
                    required
                    placeholder="Street address"
                    value={pointForm.address}
                    onChange={(e) => setPointForm({ ...pointForm, address: e.target.value })}
                  />
                  <input
                    className="form-control"
                    placeholder="Opening hours"
                    value={pointForm.hours}
                    onChange={(e) => setPointForm({ ...pointForm, hours: e.target.value })}
                  />
                  <LocationPicker
                    latitude={pointForm.latitude}
                    longitude={pointForm.longitude}
                    onChange={(c) => setPointForm({ ...pointForm, ...c })}
                    heightClass="rw-map-box"
                  />
                  <button type="submit" className="btn btn-rw">
                    Save collection point
                  </button>
                </form>
              </div>
              <div className="col-lg-6">
                <div className="rw-card p-3">
                  <h2 className="h5 mb-3">Active points</h2>
                  <div className="d-grid gap-3">
                    {points.filter((p) => p.is_active).map((pt) => (
                      <div className="border rounded-3 p-3" key={pt.id}>
                        <div className="fw-semibold">{pt.name}</div>
                        <div className="small text-muted">{pt.address}</div>
                        <div className="small text-muted">Hours: {pt.hours}</div>
                        <div className="small text-muted mt-1">
                          Pin: {Number(pt.latitude).toFixed(5)}, {Number(pt.longitude).toFixed(5)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
